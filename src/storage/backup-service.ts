import { planImport } from '../domain/backup/plan';
import type { ImportPlan } from '../domain/backup/plan';
import type {
  BackupEnvelope,
  HistoryEntry,
  ImportCounts,
  ImportReport,
  TagMapping,
} from '../domain/backup/types';
import { parseBackupText, validateBackup } from '../domain/backup/validate';
import type { BackupImportMode } from '../domain/config/types';
import { SHARED_SETTINGS_ROOTS } from '../domain/config/types';
import { pickKeys } from '../domain/config/paths';
import { usedCoverIds } from '../domain/covers/cover';
import { createError } from '../domain/errors';
import type { TagPlayError } from '../domain/errors';
import { isJsonObject } from '../domain/json';
import type { JsonObject } from '../domain/json';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { TagPlayDb } from './db';
import { guard, guardResult } from './guard';
import { trimHistory } from './history-repository';

const BYTES_PER_MB = 1024 * 1024;

/**
 * Bridge to the settings store. The backup service never touches the ConfigStore directly, which keeps
 * it testable and lets the store apply its own validation/fallback to imported settings.
 */
export interface BackupSettingsPort {
  /** Current overrides, restricted to the roots shared with tagplay-android. */
  exportSharedOverrides(): JsonObject;
  /** Applies imported shared overrides. `replace` must keep web-only (`pwa`) overrides untouched. */
  importSharedOverrides(
    overrides: JsonObject,
    mode: 'merge' | 'replace',
  ): Promise<Result<{ applied: number; rejected: readonly TagPlayError[] }>>;
}

/** Live settings (pwa.backup.* and storage.historyMaxEntries). */
export interface BackupSettings {
  fileNamePrefix: string;
  maxImportFileMb: number;
  historyMaxEntries: number;
}

export interface BackupServiceDeps {
  db: TagPlayDb;
  getSettings: () => BackupSettings;
  settings: BackupSettingsPort;
  appVersion: string;
  now: () => Date;
  newId: () => string;
  /** Diagnostic hook (e.g. DiagnosticLogger.logError) for failures worth recording. */
  onIssue?: (issue: TagPlayError) => void;
}

/** A ready-to-save export: suggested file name plus JSON text. */
export interface BackupFile {
  fileName: string;
  content: string;
}

/** What an import would do - shown in the conflict dialog before anything is written. */
export interface ImportPreview {
  mode: BackupImportMode;
  sourcePlatform: BackupEnvelope['sourcePlatform'];
  exportedAt: string;
  incomingMappings: number;
  incomingHistory: number;
  /** Number of settings leaves contained in the backup (shared roots only). */
  incomingSettings: number;
  localMappings: number;
  localHistory: number;
  counts: ImportCounts;
  /** True when the import deletes existing local data (mode "replace" on a non-empty database). */
  destructive: boolean;
}

interface Snapshot {
  mappings: TagMapping[];
  history: HistoryEntry[];
}

/** Filesystem-safe UTC timestamp: 2026-11-30T09:05:07.000Z -> 20261130-090507 */
function fileStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
}

function countLeaves(obj: JsonObject): number {
  return Object.values(obj).reduce<number>(
    (sum, value) => sum + (isJsonObject(value) ? countLeaves(value) : 1),
    0,
  );
}

/**
 * Export/import of the canonical JSON v1 backup (mappings, history, shared settings).
 *
 * Safety guarantees:
 *  - Validate everything first; nothing is written when the file is invalid.
 *  - Mappings and history are written in ONE IndexedDB transaction (all or nothing).
 *  - If applying the settings fails afterwards, the database is restored from a snapshot taken before
 *    the import, so a half-applied import is never left behind.
 */
export class BackupService {
  private readonly deps: BackupServiceDeps;

  constructor(deps: BackupServiceDeps) {
    this.deps = deps;
  }

  /** Builds the backup envelope from the current database and settings. */
  exportBackup(): Promise<Result<BackupEnvelope>> {
    return guard(async () => {
      const snapshot = await this.readSnapshot();
      return {
        schemaVersion: 1 as const,
        exportedAt: this.deps.now().toISOString(),
        sourcePlatform: 'pwa' as const,
        appVersion: this.deps.appVersion,
        settingsOverrides: pickKeys(
          this.deps.settings.exportSharedOverrides(),
          SHARED_SETTINGS_ROOTS,
        ),
        mappings: snapshot.mappings.sort(
          (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
        ),
        history: snapshot.history.sort((a, b) => a.scannedAt.localeCompare(b.scannedAt)),
        ...(await this.exportCovers(snapshot.mappings)),
      };
    });
  }

  /** The cover images that mappings point to, embedded so the backup is self-contained (empty object omitted). */
  private async exportCovers(
    mappings: readonly TagMapping[],
  ): Promise<{ covers?: Record<string, string> }> {
    const ids = [...usedCoverIds(mappings.map((mapping) => mapping.visual))];
    if (ids.length === 0) return {};
    const rows = await this.deps.db.covers.bulkGet(ids);
    const covers: Record<string, string> = {};
    for (const row of rows) if (row !== undefined) covers[row.id] = row.dataUri;
    return Object.keys(covers).length > 0 ? { covers } : {};
  }

  /** Export as pretty-printed JSON with a timestamped file name (`<prefix>-YYYYMMDD-HHMMSS.json`). */
  async exportFile(): Promise<Result<BackupFile>> {
    const envelope = await this.exportBackup();
    if (!envelope.ok) return envelope;
    const { fileNamePrefix } = this.deps.getSettings();
    return ok({
      fileName: `${fileNamePrefix}-${fileStamp(this.deps.now())}.json`,
      content: JSON.stringify(envelope.value, null, 2),
    });
  }

  /** Parses and validates backup text; enforces `pwa.backup.maxImportFileMb`. */
  private decode(text: string): Result<BackupEnvelope> {
    const maxBytes = this.deps.getSettings().maxImportFileMb * BYTES_PER_MB;
    if (text.length > maxBytes) {
      return err(createError('ERR_BACKUP_TOO_LARGE', 'file exceeds the maximum import size'));
    }
    const parsed = parseBackupText(text);
    return parsed.ok ? validateBackup(parsed.value) : parsed;
  }

  /** Dry run: validates the file and reports what an import in `mode` would change. Writes nothing. */
  async previewImport(text: string, mode: BackupImportMode): Promise<Result<ImportPreview>> {
    const decoded = this.decode(text);
    if (!decoded.ok) return decoded;
    const snapshot = await guard(() => this.readSnapshot());
    if (!snapshot.ok) return snapshot;

    const plan = this.plan(snapshot.value, decoded.value, mode);
    const local = snapshot.value;
    return ok({
      mode,
      sourcePlatform: decoded.value.sourcePlatform,
      exportedAt: decoded.value.exportedAt,
      incomingMappings: decoded.value.mappings.length,
      incomingHistory: decoded.value.history.length,
      incomingSettings: countLeaves(
        pickKeys(decoded.value.settingsOverrides ?? {}, SHARED_SETTINGS_ROOTS),
      ),
      localMappings: local.mappings.length,
      localHistory: local.history.length,
      counts: plan.counts,
      destructive: mode === 'replace' && (local.mappings.length > 0 || local.history.length > 0),
    });
  }

  /** Imports backup text. All-or-nothing; see class comment for the guarantees. */
  async importBackup(text: string, mode: BackupImportMode): Promise<Result<ImportReport>> {
    const decoded = this.decode(text);
    if (!decoded.ok) return decoded;
    const envelope = decoded.value;

    // Read, plan and write in ONE transaction: a scan or an assignment between "read" and "write" can neither be
    // lost by the plan nor make a rollback drop rows that were added meanwhile.
    const applied = await guard(() => this.applyImport(envelope, mode));
    if (!applied.ok) return this.fail(applied.error);
    const { snapshot, plan, coversApplied } = applied.value;

    let settingsApplied = 0;
    let settingsRejected: readonly TagPlayError[] = [];
    if (envelope.settingsOverrides !== undefined) {
      // Only shared roots are accepted - a hand-edited backup must not inject web-only settings.
      const shared = pickKeys(envelope.settingsOverrides, SHARED_SETTINGS_ROOTS);
      const imported = await this.deps.settings.importSharedOverrides(
        shared,
        mode === 'replace' ? 'replace' : 'merge',
      );
      if (!imported.ok) return this.rollback(snapshot, imported.error);
      settingsApplied = imported.value.applied;
      settingsRejected = imported.value.rejected;
    }

    return ok({ mode, ...plan.counts, settingsApplied, settingsRejected, coversApplied });
  }

  private plan(snapshot: Snapshot, incoming: BackupEnvelope, mode: BackupImportMode): ImportPlan {
    return planImport({
      existingMappings: snapshot.mappings,
      existingHistoryIds: new Set(snapshot.history.map((entry) => entry.id)),
      incoming,
      mode,
      newId: this.deps.newId,
    });
  }

  /** Reads both tables (call inside a transaction for a consistent view). */
  private async readTables(): Promise<Snapshot> {
    const { db } = this.deps;
    return { mappings: await db.mappings.toArray(), history: await db.history.toArray() };
  }

  /** Consistent read of both tables in one transaction. */
  private readSnapshot(): Promise<Snapshot> {
    const { db } = this.deps;
    return db.transaction('r', db.mappings, db.history, () => this.readTables());
  }

  /**
   * Reads the current data, plans the import and writes the plan in a single read-write transaction. Any thrown
   * error aborts the whole transaction. Returns the snapshot (for a possible rollback) and the plan.
   */
  private applyImport(
    envelope: BackupEnvelope,
    mode: BackupImportMode,
  ): Promise<{ snapshot: Snapshot; plan: ImportPlan; coversApplied: number }> {
    const { db } = this.deps;
    return db.transaction('rw', db.mappings, db.history, db.covers, async () => {
      const snapshot = await this.readTables();
      const plan = this.plan(snapshot, envelope, mode);
      // Deletes first: in mode "replace" the unique tagKey index must be free before re-inserting.
      await db.mappings.bulkDelete(plan.mappingIdsToDelete);
      if (plan.clearHistory) await db.history.clear();
      await db.mappings.bulkPut(plan.mappingsToPut);
      await db.history.bulkPut(plan.historyToAdd);
      await trimHistory(db, this.deps.getSettings().historyMaxEntries);
      const coverRows = Object.entries(envelope.covers ?? {}).map(([id, dataUri]) => ({
        id,
        dataUri,
        createdAt: this.deps.now().toISOString(),
      }));
      await db.covers.bulkPut(coverRows);
      return { snapshot, plan, coversApplied: coverRows.length };
    });
  }

  /** Puts the database back to the state before the import (used when applying settings failed). */
  private async rollback(snapshot: Snapshot, cause: TagPlayError): Promise<Result<never>> {
    const { db } = this.deps;
    const restored = await guardResult(async () => {
      await db.transaction('rw', db.mappings, db.history, async () => {
        await db.mappings.clear();
        await db.history.clear();
        await db.mappings.bulkPut(snapshot.mappings);
        await db.history.bulkPut(snapshot.history);
      });
      return ok(undefined);
    });
    if (restored.ok) {
      this.deps.onIssue?.(cause);
      return err(cause);
    }
    // Worst case: report both problems so the user knows the local data may be inconsistent.
    const failure = createError(
      'ERR_STORAGE_UNAVAILABLE',
      `import failed (${cause.code}) and rollback failed (${String(restored.error.technicalDetail)})`,
    );
    this.deps.onIssue?.(failure);
    return err(failure);
  }

  /** Records a failed step in the diagnostics hook and returns it as a failed Result. */
  private fail(error: TagPlayError): Result<never> {
    this.deps.onIssue?.(error);
    return err(error);
  }
}

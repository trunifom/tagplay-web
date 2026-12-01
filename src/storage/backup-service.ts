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
import type { JsonObject, JsonValue } from '../domain/json';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { CoverRow, TagPlayDb } from './db';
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
  /** All current overrides (shared and web-only), taken before an import so it can be undone. */
  snapshotOverrides(): JsonObject;
  /** Puts the overrides of `snapshotOverrides` back (device-local secrets stay as they are). */
  restoreOverrides(overrides: JsonObject): Promise<Result<void>>;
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
  /** Largest safety copy kept for "undo last import", in MB; 0 switches the undo feature off. */
  undoMaxMb: number;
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

/** The snapshot an import keeps for rollback and undo: the tables plus the cover images. */
interface FullSnapshot extends Snapshot {
  covers: CoverRow[];
}

/** Key-value keys of the safety copy: the data itself and a tiny summary the UI can read cheaply. */
export const KV_IMPORT_UNDO = 'backup.undo';
export const KV_IMPORT_UNDO_INFO = 'backup.undoInfo';

/** What the UI shows about the last import that can still be undone. */
export interface UndoInfo {
  /** When the import happened (ISO). */
  createdAt: string;
  /** Number of mappings and history entries the undo brings back. */
  mappings: number;
  history: number;
}

interface UndoRecord {
  createdAt: string;
  mappings: TagMapping[];
  history: HistoryEntry[];
  covers: Record<string, string>;
  overrides: JsonObject;
}

function parseUndoRecord(value: JsonValue | undefined): UndoRecord | null {
  if (!isJsonObject(value)) return null;
  const { createdAt, mappings, history, covers, overrides } = value;
  if (
    typeof createdAt !== 'string' ||
    !Array.isArray(mappings) ||
    !Array.isArray(history) ||
    !isJsonObject(covers) ||
    !isJsonObject(overrides)
  ) {
    return null;
  }
  return {
    createdAt,
    mappings: mappings as unknown as TagMapping[],
    history: history as unknown as HistoryEntry[],
    covers: covers as Record<string, string>,
    overrides,
  };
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
 *  - If applying the settings fails afterwards, the database (mappings, history, covers) is restored from a
 *    snapshot taken before the import, so a half-applied import is never left behind. The settings are written
 *    in one commit by the config store, so they are applied completely or not at all.
 *  - A successful import keeps a safety copy (data, covers and all settings) in the key-value table, which
 *    `undoLastImport` restores. The copy is skipped when it would exceed `pwa.backup.undoMaxMb`.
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
    const overridesBefore = this.deps.settings.snapshotOverrides();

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

    const undoAvailable = await this.saveUndo(snapshot, overridesBefore);
    return ok({
      mode,
      ...plan.counts,
      settingsApplied,
      settingsRejected,
      coversApplied,
      undoAvailable,
    });
  }

  /** The last import that can be undone, or null. Reads only the small summary. */
  async undoInfo(): Promise<Result<UndoInfo | null>> {
    const row = await guard(() => this.deps.db.kv.get(KV_IMPORT_UNDO_INFO));
    if (!row.ok) return row;
    const value = row.value?.value;
    if (
      !isJsonObject(value) ||
      typeof value['createdAt'] !== 'string' ||
      typeof value['mappings'] !== 'number' ||
      typeof value['history'] !== 'number'
    ) {
      return ok(null);
    }
    return ok({
      createdAt: value['createdAt'],
      mappings: value['mappings'],
      history: value['history'],
    });
  }

  /**
   * Puts data, covers and settings back to the state before the last import and removes the safety copy.
   * Changes made after that import are lost. Errors: ERR_ACTION_UNAVAILABLE (nothing to undo),
   * ERR_STORAGE_UNAVAILABLE (database), or the settings error. The copy is kept when something failed.
   */
  async undoLastImport(): Promise<Result<UndoInfo>> {
    const { db } = this.deps;
    const row = await guard(() => db.kv.get(KV_IMPORT_UNDO));
    if (!row.ok) return this.fail(row.error);
    const record = parseUndoRecord(row.value?.value);
    if (record === null) {
      return err(createError('ERR_ACTION_UNAVAILABLE', 'there is no import to undo'));
    }
    const restored = await guard(() =>
      db.transaction('rw', db.mappings, db.history, db.covers, async () => {
        await db.mappings.clear();
        await db.history.clear();
        await db.covers.clear();
        await db.mappings.bulkPut(record.mappings);
        await db.history.bulkPut(record.history);
        await db.covers.bulkPut(
          Object.entries(record.covers).map(([id, dataUri]) => ({
            id,
            dataUri,
            createdAt: record.createdAt,
          })),
        );
      }),
    );
    if (!restored.ok) return this.fail(restored.error);
    const settings = await this.deps.settings.restoreOverrides(record.overrides);
    if (!settings.ok) return this.fail(settings.error);
    const removed = await guard(async () => {
      await db.kv.bulkDelete([KV_IMPORT_UNDO, KV_IMPORT_UNDO_INFO]);
    });
    if (!removed.ok) this.deps.onIssue?.(removed.error); // the undo itself worked; a stale copy is harmless
    return ok({
      createdAt: record.createdAt,
      mappings: record.mappings.length,
      history: record.history.length,
    });
  }

  /** Keeps the state before an import for "undo"; returns false when it was skipped (too large, off, failed). */
  private async saveUndo(snapshot: FullSnapshot, overrides: JsonObject): Promise<boolean> {
    const { db } = this.deps;
    const maxChars = this.deps.getSettings().undoMaxMb * BYTES_PER_MB;
    const createdAt = this.deps.now().toISOString();
    const covers: Record<string, string> = {};
    for (const row of snapshot.covers) covers[row.id] = row.dataUri;
    const record: UndoRecord = {
      createdAt,
      mappings: snapshot.mappings,
      history: snapshot.history,
      covers,
      overrides,
    };
    const json = JSON.stringify(record);
    const keep = maxChars > 0 && json.length <= maxChars;
    const stored = await guard(async () => {
      if (!keep) {
        await db.kv.bulkDelete([KV_IMPORT_UNDO, KV_IMPORT_UNDO_INFO]); // an older copy would be misleading
        return;
      }
      await db.kv.bulkPut([
        { key: KV_IMPORT_UNDO, value: JSON.parse(json) as JsonValue },
        {
          key: KV_IMPORT_UNDO_INFO,
          value: {
            createdAt,
            mappings: snapshot.mappings.length,
            history: snapshot.history.length,
          },
        },
      ]);
    });
    if (!stored.ok) {
      this.deps.onIssue?.(stored.error);
      // The new copy could not be written (e.g. quota). An older copy must not stay: "undo" would silently roll back
      // past this import and lose it. Best effort - if this fails too, nothing more can be done.
      const cleaned = await guard(() => db.kv.bulkDelete([KV_IMPORT_UNDO, KV_IMPORT_UNDO_INFO]));
      if (!cleaned.ok) this.deps.onIssue?.(cleaned.error);
      return false;
    }
    return keep;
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
  ): Promise<{ snapshot: FullSnapshot; plan: ImportPlan; coversApplied: number }> {
    const { db } = this.deps;
    return db.transaction('rw', db.mappings, db.history, db.covers, async () => {
      const snapshot: FullSnapshot = {
        ...(await this.readTables()),
        covers: await db.covers.toArray(),
      };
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
      if (mode === 'replace') await this.dropOrphanCovers();
      return { snapshot, plan, coversApplied: coverRows.length };
    });
  }

  /**
   * After a "replace" import the old tags are gone, and so is the use of their cover images; deleting only the
   * mappings would leave those images in the database for good (and in every later undo copy). Runs inside the
   * import transaction. Covers that a remaining mapping still shows stay.
   */
  private async dropOrphanCovers(): Promise<void> {
    const { db } = this.deps;
    const used = usedCoverIds((await db.mappings.toArray()).map((mapping) => mapping.visual));
    const stored = await db.covers.toCollection().primaryKeys();
    await db.covers.bulkDelete(stored.filter((id) => !used.has(id)));
  }

  /** Puts the database back to the state before the import (used when applying settings failed). */
  private async rollback(snapshot: FullSnapshot, cause: TagPlayError): Promise<Result<never>> {
    const { db } = this.deps;
    const restored = await guardResult(async () => {
      await db.transaction('rw', db.mappings, db.history, db.covers, async () => {
        await db.mappings.clear();
        await db.history.clear();
        await db.mappings.bulkPut(snapshot.mappings);
        await db.history.bulkPut(snapshot.history);
        await db.covers.clear();
        await db.covers.bulkPut(snapshot.covers);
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

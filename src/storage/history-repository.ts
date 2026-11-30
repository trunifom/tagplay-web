import type { ErrorCode } from '../domain/errors';
import type { HistoryEntry, ScanOutcome, TriggerSource } from '../domain/backup/types';
import { validateHistoryEntry } from '../domain/backup/validate';
import { ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { TagPlayDb } from './db';
import { guard, guardResult } from './guard';

/** Live limits for the scan history (storage.historyMaxEntries / storage.recordUnknownTagsInHistory). */
export interface HistorySettings {
  historyMaxEntries: number;
  recordUnknownTagsInHistory: boolean;
}

export interface HistoryRepositoryDeps {
  getSettings: () => HistorySettings;
  now: () => Date;
  newId: () => string;
}

export interface NewHistoryEntry {
  tagKey: string;
  mappingId: string | null;
  labelSnapshot: string;
  triggeredBy: TriggerSource;
  outcome: ScanOutcome;
  errorCode?: ErrorCode | null;
}

export interface HistoryListOptions {
  limit: number;
  offset?: number;
  /** Only rows of this tag. */
  tagKey?: string;
}

/**
 * Deletes the oldest history rows until at most `max` remain. Must run inside a transaction that
 * includes the `history` table (used by record() and by the backup import).
 */
export async function trimHistory(db: TagPlayDb, max: number): Promise<void> {
  const excess = (await db.history.count()) - max;
  if (excess <= 0) return;
  const oldest = await db.history.orderBy('scannedAt').limit(excess).primaryKeys();
  await db.history.bulkDelete(oldest);
}

/**
 * Chronological scan log (table `history`). The table is capped to `storage.historyMaxEntries`
 * (oldest rows are deleted in the same transaction as the insert) and unknown tags can be left out
 * via `storage.recordUnknownTagsInHistory`. Settings are read live on every call.
 */
export class HistoryRepository {
  private readonly db: TagPlayDb;
  private readonly deps: HistoryRepositoryDeps;

  constructor(db: TagPlayDb, deps: HistoryRepositoryDeps) {
    this.db = db;
    this.deps = deps;
  }

  /** Appends a row. Resolves to `null` when the row was intentionally skipped (unknown tag, setting off). */
  record(input: NewHistoryEntry): Promise<Result<HistoryEntry | null>> {
    return guardResult(async () => {
      const settings = this.deps.getSettings();
      if (input.outcome === 'unknown' && !settings.recordUnknownTagsInHistory) return ok(null);

      const checked = validateHistoryEntry({
        id: this.deps.newId(),
        tagKey: input.tagKey,
        mappingId: input.mappingId,
        labelSnapshot: input.labelSnapshot,
        triggeredBy: input.triggeredBy,
        outcome: input.outcome,
        errorCode: input.errorCode ?? null,
        scannedAt: this.deps.now().toISOString(),
      });
      if (!checked.ok) return checked;

      await this.db.transaction('rw', this.db.history, async () => {
        await this.db.history.add(checked.value);
        await trimHistory(this.db, settings.historyMaxEntries);
      });
      return ok(checked.value);
    });
  }

  /** Newest first. */
  list(options: HistoryListOptions): Promise<Result<HistoryEntry[]>> {
    return guard(async () => {
      const offset = options.offset ?? 0;
      if (options.tagKey !== undefined) {
        const rows = await this.db.history.where('tagKey').equals(options.tagKey).toArray();
        return rows
          .sort((a, b) => b.scannedAt.localeCompare(a.scannedAt))
          .slice(offset, offset + options.limit);
      }
      return this.db.history
        .orderBy('scannedAt')
        .reverse()
        .offset(offset)
        .limit(options.limit)
        .toArray();
    });
  }

  count(): Promise<Result<number>> {
    return guard(() => this.db.history.count());
  }

  clear(): Promise<Result<void>> {
    return guard(() => this.db.history.clear());
  }
}

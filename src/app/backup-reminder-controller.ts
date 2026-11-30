import type { SaveOutcome } from '../adapters/file-saver';
import { backupReminderStatus } from '../domain/backup/reminder';
import type { ReminderStatus } from '../domain/backup/reminder';
import { createError } from '../domain/errors';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { BackupFile } from '../storage/backup-service';
import type { KvRepository } from '../storage/kv-repository';

export const KV_LAST_BACKUP = 'backup.lastAt';
export const KV_FIRST_RUN = 'app.firstRunAt';
export const KV_SNOOZED_UNTIL = 'backup.reminderSnoozedUntil';

export interface BackupReminderDeps {
  kv: Pick<KvRepository, 'get' | 'set'>;
  /** Number of mappings (a reminder only makes sense when there is data). */
  countMappings: () => Promise<Result<number>>;
  getReminderDays: () => number;
  now: () => Date;
  exportFile: () => Promise<Result<BackupFile>>;
  save: (file: BackupFile) => Promise<Result<SaveOutcome>>;
}

export type ReminderListener = () => void;

const MS_PER_DAY = 86_400_000;

/**
 * Remembers when the last backup was saved and tells the UI when a new one is due. The date is stored only
 * after the file was really saved (a cancelled save dialog is not a backup).
 */
export class BackupReminderController {
  private readonly listeners = new Set<ReminderListener>();

  constructor(private readonly deps: BackupReminderDeps) {}

  subscribe(listener: ReminderListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of [...this.listeners]) listener();
  }

  /** Remembers the first start (the reference date until a backup exists). Call once at startup. */
  async init(): Promise<Result<void>> {
    const existing = await this.deps.kv.get(KV_FIRST_RUN);
    if (!existing.ok) return existing;
    if (existing.value !== null) return ok(undefined);
    return this.deps.kv.set(KV_FIRST_RUN, this.deps.now().toISOString());
  }

  async status(): Promise<Result<ReminderStatus>> {
    const [last, first, snoozed, count] = await Promise.all([
      this.deps.kv.get(KV_LAST_BACKUP),
      this.deps.kv.get(KV_FIRST_RUN),
      this.deps.kv.get(KV_SNOOZED_UNTIL),
      this.deps.countMappings(),
    ]);
    for (const read of [last, first, snoozed, count]) if (!read.ok) return read;
    // Stored dates are plain strings; anything else (damaged value) counts as "not set".
    const text = (value: Result<unknown>): string | null =>
      value.ok && typeof value.value === 'string' ? value.value : null;
    return ok(
      backupReminderStatus({
        reminderDays: this.deps.getReminderDays(),
        now: this.deps.now(),
        lastBackupAt: text(last),
        firstRunAt: text(first),
        snoozedUntil: text(snoozed),
        mappingCount: count.ok ? count.value : 0,
      }),
    );
  }

  /** Exports and saves a backup; resolves to what the save dialog did. */
  async backupNow(): Promise<Result<SaveOutcome>> {
    const file = await this.deps.exportFile();
    if (!file.ok) return file;
    const saved = await this.deps.save(file.value);
    if (saved.ok && saved.value === 'saved') await this.markBackedUp();
    return saved;
  }

  /** Records a saved backup (also called after an export from the backup panel). */
  async markBackedUp(): Promise<Result<void>> {
    const stored = await this.deps.kv.set(KV_LAST_BACKUP, this.deps.now().toISOString());
    if (!stored.ok) return stored;
    await this.deps.kv.set(KV_SNOOZED_UNTIL, null); // a fresh backup ends a snooze
    this.notify();
    return ok(undefined);
  }

  /** "Remind me tomorrow". */
  async snooze(days = 1): Promise<Result<void>> {
    if (days <= 0) {
      return err(createError('ERR_CONFIG_VALUE_OUT_OF_RANGE', 'snooze days must be positive'));
    }
    const until = new Date(this.deps.now().getTime() + days * MS_PER_DAY).toISOString();
    const stored = await this.deps.kv.set(KV_SNOOZED_UNTIL, until);
    if (!stored.ok) return stored;
    this.notify();
    return ok(undefined);
  }
}

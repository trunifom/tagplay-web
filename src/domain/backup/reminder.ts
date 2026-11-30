const MS_PER_DAY = 86_400_000;

export interface ReminderInput {
  /** storage.backupReminderDays (0 = never remind). */
  reminderDays: number;
  now: Date;
  /** ISO date of the last saved backup, or null when none was ever made. */
  lastBackupAt: string | null;
  /** ISO date of the first start of the app (the reference until a first backup exists). */
  firstRunAt: string | null;
  /** The user postponed the reminder until this ISO date. */
  snoozedUntil: string | null;
  /** Number of tag mappings: without any there is nothing to lose and no reminder. */
  mappingCount: number;
}

export type ReminderStatus =
  | { due: false }
  | {
      due: true;
      /** Whole days since the last backup (or since the first start when there is none). */
      daysSince: number;
      neverBackedUp: boolean;
    };

const parse = (iso: string | null): number | null => {
  if (iso === null) return null;
  const time = Date.parse(iso);
  return Number.isNaN(time) ? null : time;
};

/**
 * Decides whether to remind the user to export a backup. Browser storage can be cleared at any time (R-08), so
 * a regular backup is the real protection of the tag assignments. Pure and deterministic: the clock is passed in.
 */
export function backupReminderStatus(input: ReminderInput): ReminderStatus {
  if (input.reminderDays <= 0 || input.mappingCount <= 0) return { due: false };
  const nowMs = input.now.getTime();
  const snoozed = parse(input.snoozedUntil);
  if (snoozed !== null && snoozed > nowMs) return { due: false };

  const last = parse(input.lastBackupAt);
  const reference = last ?? parse(input.firstRunAt);
  if (reference === null) return { due: false };

  const daysSince = Math.max(0, Math.floor((nowMs - reference) / MS_PER_DAY));
  if (daysSince < input.reminderDays) return { due: false };
  return { due: true, daysSince, neverBackedUp: last === null };
}

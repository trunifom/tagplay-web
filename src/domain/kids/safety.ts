/**
 * Pure rules of the kids safety limits: a daily play-time budget and quiet hours. No clock, no storage -
 * everything is passed in so the rules are easy to test.
 */

/** Why the kids mode must rest right now. */
export type RestReason = 'quiet_hours' | 'daily_limit';

export interface KidsSafetySettings {
  /** Minutes of local playback per day; 0 = no limit. */
  dailyLimitMinutes: number;
  quietHoursEnabled: boolean;
  /** Full hour (0-23) when the quiet time begins. */
  quietStartHour: number;
  /** Full hour (0-23) when it ends (exclusive); may be smaller than the start (overnight). */
  quietEndHour: number;
}

/**
 * True when `hour` lies in the quiet window [start, end). The window may wrap over midnight (22 -> 7).
 * Equal start and end hours mean "no window" (nothing is quiet), never "always quiet".
 */
export function isQuietHour(hour: number, start: number, end: number): boolean {
  if (start === end) return false;
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

/** The local calendar day as `YYYY-MM-DD` (the key the play time is counted under). */
export function localDateKey(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The reason the kids mode must rest at `now` after `usedSeconds` of play today, or null when it may play. */
export function restReason(
  settings: KidsSafetySettings,
  now: Date,
  usedSeconds: number,
): RestReason | null {
  if (
    settings.quietHoursEnabled &&
    isQuietHour(now.getHours(), settings.quietStartHour, settings.quietEndHour)
  ) {
    return 'quiet_hours';
  }
  if (settings.dailyLimitMinutes > 0 && usedSeconds >= settings.dailyLimitMinutes * 60) {
    return 'daily_limit';
  }
  return null;
}

/** Seconds left in today's budget, or null without a limit. Never negative. */
export function remainingSeconds(settings: KidsSafetySettings, usedSeconds: number): number | null {
  if (settings.dailyLimitMinutes <= 0) return null;
  return Math.max(0, settings.dailyLimitMinutes * 60 - usedSeconds);
}

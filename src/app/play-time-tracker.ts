import type { PlayerEvent } from '../adapters/media-player';
import type { TagPlayError } from '../domain/errors';
import type { JsonValue } from '../domain/json';
import { localDateKey, remainingSeconds, restReason } from '../domain/kids/safety';
import type { KidsSafetySettings, RestReason } from '../domain/kids/safety';
import { ok } from '../domain/result';
import type { Result } from '../domain/result';

/** Where the day's counter lives in the key-value table. */
export const KV_PLAY_TIME = 'kids.playTime';

export interface PlayTimeStatus {
  usedSeconds: number;
  limitSeconds: number | null;
  remainingSeconds: number | null;
  rest: RestReason | null;
}

export interface PlayTimeTrackerDeps {
  getSettings: () => KidsSafetySettings;
  /** True while the kids view is active: only then time is counted and playback is stopped. */
  isKidsMode: () => boolean;
  kv: {
    get(key: string): Promise<Result<JsonValue | null>>;
    set(key: string, value: JsonValue): Promise<Result<void>>;
  };
  subscribe: (listener: (event: PlayerEvent) => void) => () => void;
  /** Stops local playback (rest time reached). */
  stopPlayback: () => void;
  /** Called after playback was stopped because of a rest reason (the UI shows a friendly hint). */
  onRest: (reason: RestReason) => void;
  /** Wall clock (day and hour) and a monotonic clock (elapsed time). */
  now: () => Date;
  nowMs: () => number;
  setIntervalFn?: (task: () => void, ms: number) => NonNullable<unknown>;
  clearIntervalFn?: (handle: NonNullable<unknown>) => void;
  onIssue?: (issue: TagPlayError) => void;
}

const TICK_MS = 1000;
/**
 * Longest stretch one tick may book. A hidden tab or a locked screen makes the browser slow the timer down to about
 * one tick per minute while the audio keeps playing; that time is real play time and must be counted (a smaller cap
 * would let the daily limit be sat out with the screen off). A tick later than this (frozen tab, suspended device)
 * still must not book hours.
 */
const MAX_TICK_SECONDS = 65;
const SAVE_EVERY_SECONDS = 10;

/**
 * Counts the local playback time of the kids mode per calendar day and enforces the safety limits: when the
 * daily budget is used up or quiet hours begin, playback is stopped and `onRest` fires; starting playback
 * during a rest time is stopped at once. Parent (advanced) use is never counted or stopped. The counter is
 * kept in the key-value table so it survives reloads and resets at midnight. YouTube plays outside of the
 * app and therefore is not counted (a start is still refused by the guard of the registry).
 */
export class PlayTimeTracker {
  private day = '';
  private seconds = 0;
  private timer: NonNullable<unknown> | null = null;
  private lastTickMs = 0;
  private unsavedSeconds = 0;
  private readonly deps: PlayTimeTrackerDeps;

  constructor(deps: PlayTimeTrackerDeps) {
    this.deps = deps;
    deps.subscribe((event) => {
      if (event.type === 'state') this.onStatus(event.snapshot.status);
    });
  }

  /** Loads today's counter (older days are dropped). A storage failure is reported and counting starts at 0. */
  async init(): Promise<void> {
    const stored = await this.deps.kv.get(KV_PLAY_TIME);
    if (!stored.ok) {
      this.deps.onIssue?.(stored.error);
      return;
    }
    const value = stored.value;
    if (
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value) &&
      value['date'] === localDateKey(this.deps.now()) &&
      typeof value['seconds'] === 'number' &&
      value['seconds'] >= 0
    ) {
      this.day = value['date'];
      this.seconds = value['seconds'];
    }
  }

  /** Today's play time, the limit and the rest reason (if any) right now. */
  status(): PlayTimeStatus {
    this.rollDay();
    const settings = this.deps.getSettings();
    return {
      usedSeconds: Math.floor(this.seconds),
      limitSeconds: settings.dailyLimitMinutes > 0 ? settings.dailyLimitMinutes * 60 : null,
      remainingSeconds: remainingSeconds(settings, this.seconds),
      rest: restReason(settings, this.deps.now(), this.seconds),
    };
  }

  /** The reason the kids mode must rest now, or null. (The caller decides whether kids mode is active.) */
  restReason(): RestReason | null {
    return this.status().rest;
  }

  /** Sets today's counter back to zero (a parent grants more time). */
  async reset(): Promise<Result<void>> {
    this.seconds = 0;
    this.unsavedSeconds = 0;
    this.day = localDateKey(this.deps.now());
    return this.save();
  }

  private rollDay(): void {
    const today = localDateKey(this.deps.now());
    if (this.day !== today) {
      this.day = today;
      this.seconds = 0;
      this.unsavedSeconds = 0;
    }
  }

  private onStatus(status: string): void {
    if (status !== 'playing') {
      this.stopTimer();
      return;
    }
    if (this.deps.isKidsMode()) {
      const reason = this.restReason();
      if (reason !== null) {
        this.stopTimer();
        this.deps.stopPlayback();
        this.deps.onRest(reason);
        return;
      }
    }
    this.startTimer();
  }

  private startTimer(): void {
    if (this.timer !== null) return;
    this.lastTickMs = this.deps.nowMs();
    const start = this.deps.setIntervalFn ?? ((task, ms) => globalThis.setInterval(task, ms));
    this.timer = start(() => {
      this.tick();
    }, TICK_MS);
  }

  private stopTimer(): void {
    if (this.timer === null) return;
    const clear =
      this.deps.clearIntervalFn ??
      ((handle: NonNullable<unknown>) => {
        globalThis.clearInterval(handle as number);
      });
    clear(this.timer);
    this.timer = null;
    if (this.unsavedSeconds > 0) void this.save();
  }

  /**
   * Books the time since the last tick and writes the counter. Call when the page is hidden or closed: a reload or a
   * killed tab would otherwise lose up to ten seconds of play per cycle. Never throws; a storage failure is reported.
   */
  async flush(): Promise<void> {
    if (this.timer !== null) this.book();
    if (this.unsavedSeconds > 0) await this.save();
  }

  /** Adds the time since the previous booking (kids mode only). */
  private book(): void {
    const nowMs = this.deps.nowMs();
    const elapsed = Math.min(MAX_TICK_SECONDS, Math.max(0, (nowMs - this.lastTickMs) / 1000));
    this.lastTickMs = nowMs;
    if (!this.deps.isKidsMode()) return;
    this.rollDay();
    this.seconds += elapsed;
    this.unsavedSeconds += elapsed;
  }

  private tick(): void {
    this.book();
    if (!this.deps.isKidsMode()) return;
    if (this.unsavedSeconds >= SAVE_EVERY_SECONDS) void this.save();
    const reason = this.restReason();
    if (reason !== null) {
      this.stopTimer();
      this.deps.stopPlayback();
      this.deps.onRest(reason);
    }
  }

  private async save(): Promise<Result<void>> {
    const pending = this.unsavedSeconds;
    this.unsavedSeconds = 0;
    const saved = await this.deps.kv.set(KV_PLAY_TIME, {
      date: this.day,
      seconds: Math.floor(this.seconds),
    });
    if (!saved.ok) {
      this.unsavedSeconds += pending; // not written: try again with the next save
      this.deps.onIssue?.(saved.error);
      return saved;
    }
    return ok(undefined);
  }
}

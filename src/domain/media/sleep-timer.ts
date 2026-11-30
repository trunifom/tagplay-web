import { createError } from '../errors';
import { err, ok } from '../result';
import type { Result } from '../result';

export type SleepTimerState =
  | { status: 'idle' }
  /** Counting down to `endsAtMs` (value of `nowMs()`). */
  | { status: 'running'; endsAtMs: number; durationMs: number; finishCurrentTrack: boolean }
  /** Time is up but the current track may finish first (`finishCurrentTrack`); `complete()` ends this state. */
  | { status: 'finishing' };

export type SleepTimerListener = (state: SleepTimerState) => void;

/** Timer seam: returns a function that cancels the scheduled task. */
export type SleepScheduler = (task: () => void, delayMs: number) => () => void;

export interface SleepTimerDeps {
  /** Monotonic clock in milliseconds. */
  nowMs: () => number;
  schedule: SleepScheduler;
  /**
   * Called when the time is up. With `finishCurrentTrack` the callee must let the current track end and
   * then call `complete()`; otherwise it should stop/pause playback right away.
   */
  onExpire: (info: { finishCurrentTrack: boolean }) => void;
}

const MS_PER_MINUTE = 60_000;
const MAX_MINUTES = 1440;

/**
 * Sleep timer for audio books ("Schlummermodus"). Starting a new timer replaces a running one. The state is
 * observable so the UI can show a countdown; the countdown itself is computed from the clock, so the UI
 * needs no timer of its own for correctness.
 */
export class SleepTimer {
  private readonly deps: SleepTimerDeps;
  private readonly listeners = new Set<SleepTimerListener>();
  private current: SleepTimerState = { status: 'idle' };
  private cancelScheduled: (() => void) | null = null;

  constructor(deps: SleepTimerDeps) {
    this.deps = deps;
  }

  state(): SleepTimerState {
    return this.current;
  }

  /** Milliseconds left, 0 when not running. */
  remainingMs(): number {
    return this.current.status === 'running'
      ? Math.max(0, this.current.endsAtMs - this.deps.nowMs())
      : 0;
  }

  subscribe(listener: SleepTimerListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Starts (or restarts) the timer for 1 to 1440 minutes. */
  start(minutes: number, finishCurrentTrack: boolean): Result<void> {
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_MINUTES) {
      return err(
        createError(
          'ERR_CONFIG_VALUE_OUT_OF_RANGE',
          `sleep timer minutes must be 1-${MAX_MINUTES}`,
        ),
      );
    }
    this.clearSchedule();
    const durationMs = minutes * MS_PER_MINUTE;
    this.cancelScheduled = this.deps.schedule(() => this.expire(finishCurrentTrack), durationMs);
    this.set({
      status: 'running',
      endsAtMs: this.deps.nowMs() + durationMs,
      durationMs,
      finishCurrentTrack,
    });
    return ok(undefined);
  }

  /** Cancels a running or finishing timer. */
  cancel(): void {
    this.clearSchedule();
    if (this.current.status !== 'idle') this.set({ status: 'idle' });
  }

  /** Called when the track that was allowed to finish has ended. */
  complete(): void {
    if (this.current.status === 'finishing') this.set({ status: 'idle' });
  }

  private expire(finishCurrentTrack: boolean): void {
    this.cancelScheduled = null;
    this.set(finishCurrentTrack ? { status: 'finishing' } : { status: 'idle' });
    this.deps.onExpire({ finishCurrentTrack });
  }

  private clearSchedule(): void {
    this.cancelScheduled?.();
    this.cancelScheduled = null;
  }

  private set(state: SleepTimerState): void {
    this.current = state;
    for (const listener of [...this.listeners]) listener(state);
  }
}

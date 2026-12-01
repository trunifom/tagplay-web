import type { TagPlayError } from '../errors';
import type { Result } from '../result';

export interface AttemptLimiterSettings {
  /** Wrong answers in a row before the gate locks. */
  maxFailedAttempts: number;
  lockoutSeconds: number;
}

/** What survives a reload: the wrong answers counted so far and the end of a running lock (clock of `nowMs`). */
export interface AttemptState {
  failures: number;
  lockedUntilMs: number;
}

/** Persistence port (key-value table). Without it the counter lives in memory only. */
export interface AttemptStore {
  load(): Promise<Result<AttemptState | null>>;
  save(state: AttemptState): Promise<Result<void>>;
}

/**
 * Brute-force protection for the parental gate: after `maxFailedAttempts` wrong answers in a row the gate is
 * locked for `lockoutSeconds`. A correct answer resets the counter.
 *
 * With a store the state survives a page reload (otherwise a child could reload after every few wrong answers and
 * guess a 4-digit PIN without limit). For that the injected clock must be a wall clock (epoch ms), not a monotonic
 * one that restarts with the page. Storage problems never break the gate: the counter keeps working in memory and
 * the problem goes to `onIssue`.
 */
export class AttemptLimiter {
  private failures = 0;
  private lockedUntilMs = 0;

  constructor(
    private readonly getSettings: () => AttemptLimiterSettings,
    private readonly nowMs: () => number,
    private readonly store?: AttemptStore,
    private readonly onIssue?: (error: TagPlayError) => void,
  ) {}

  /**
   * Loads the stored state. Call once before the first attempt. A damaged value is ignored (start clean); a lock
   * that would end later than one full lock period from now (clock was moved) is shortened to that period.
   */
  async restore(): Promise<void> {
    if (this.store === undefined) return;
    const loaded = await this.store.load();
    if (!loaded.ok) {
      this.onIssue?.(loaded.error);
      return;
    }
    const state = loaded.value;
    if (state === null || !isValidState(state)) return;
    const now = this.nowMs();
    const maxLock = this.getSettings().lockoutSeconds * 1000;
    this.failures = state.failures;
    this.lockedUntilMs =
      state.lockedUntilMs > now ? Math.min(state.lockedUntilMs, now + maxLock) : 0;
  }

  /** Milliseconds the gate stays locked (0 = open for attempts). */
  lockedForMs(): number {
    return Math.max(0, this.lockedUntilMs - this.nowMs());
  }

  recordFailure(): void {
    const { maxFailedAttempts, lockoutSeconds } = this.getSettings();
    this.failures += 1;
    if (this.failures >= maxFailedAttempts) {
      this.lockedUntilMs = this.nowMs() + lockoutSeconds * 1000;
      this.failures = 0;
    }
    this.persist();
  }

  recordSuccess(): void {
    const changed = this.failures !== 0 || this.lockedUntilMs !== 0;
    this.failures = 0;
    this.lockedUntilMs = 0;
    if (changed) this.persist();
  }

  /** Remaining wrong answers before the lock starts. */
  attemptsLeft(): number {
    return Math.max(0, this.getSettings().maxFailedAttempts - this.failures);
  }

  /** Writes the state in the background; the verdict of an attempt never waits for the disk. */
  private persist(): void {
    if (this.store === undefined) return;
    void this.store
      .save({ failures: this.failures, lockedUntilMs: this.lockedUntilMs })
      .then((saved) => {
        if (!saved.ok) this.onIssue?.(saved.error);
      });
  }
}

function isValidState(state: AttemptState): boolean {
  return (
    Number.isInteger(state.failures) &&
    state.failures >= 0 &&
    Number.isFinite(state.lockedUntilMs) &&
    state.lockedUntilMs >= 0
  );
}

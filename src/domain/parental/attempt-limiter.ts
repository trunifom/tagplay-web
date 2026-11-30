export interface AttemptLimiterSettings {
  /** Wrong answers in a row before the gate locks. */
  maxFailedAttempts: number;
  lockoutSeconds: number;
}

/**
 * Brute-force protection for the parental gate: after `maxFailedAttempts` wrong answers in a row the gate is
 * locked for `lockoutSeconds`. A correct answer resets the counter. The clock is injected (monotonic ms).
 */
export class AttemptLimiter {
  private failures = 0;
  private lockedUntilMs = 0;

  constructor(
    private readonly getSettings: () => AttemptLimiterSettings,
    private readonly nowMs: () => number,
  ) {}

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
  }

  recordSuccess(): void {
    this.failures = 0;
    this.lockedUntilMs = 0;
  }

  /** Remaining wrong answers before the lock starts. */
  attemptsLeft(): number {
    return Math.max(0, this.getSettings().maxFailedAttempts - this.failures);
  }
}

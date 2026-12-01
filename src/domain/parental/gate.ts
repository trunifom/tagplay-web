import type { ParentalGateType } from '../config/types';
import { createError } from '../errors';
import type { TagPlayError } from '../errors';
import { err, ok } from '../result';
import type { Result } from '../result';
import { AttemptLimiter } from './attempt-limiter';
import type { AttemptStore } from './attempt-limiter';
import { createMathChallenge, isCorrectAnswer } from './challenge';
import type { MathChallenge, RandomSource } from './challenge';
import { PIN_LENGTH, isValidPin } from './pin';
import type { PinHasher } from './pin';

/** What the dialog has to show. */
export type GateChallenge =
  /** No gate configured: the caller may proceed at once. */
  | { type: 'none' }
  | { type: 'hold'; durationMs: number }
  | { type: 'math'; question: string; math: MathChallenge }
  | { type: 'pin'; length: number };

/** The adult's reaction to a challenge. */
export type GateResponse =
  | { type: 'hold'; heldMs: number }
  | { type: 'math'; answer: string }
  | { type: 'pin'; pin: string };

export interface GateSettings {
  parentalGateType: ParentalGateType;
  pinHash: string | null;
  holdDurationMs: number;
  maxFailedAttempts: number;
  lockoutSeconds: number;
  mathMaxOperand: number;
  /** Minutes the advanced mode stays unlocked after success (0 = never remembered). */
  unlockSessionMinutes: number;
}

export interface ParentalGateDeps {
  getSettings: () => GateSettings;
  /** Monotonic clock for the unlock session. */
  nowMs: () => number;
  /** Wall clock (epoch ms) for the persisted lock; defaults to `nowMs` (then the lock cannot survive a reload). */
  wallMs?: () => number;
  /** Where the wrong-answer counter is kept across reloads (optional). */
  attempts?: AttemptStore;
  onIssue?: (error: TagPlayError) => void;
  random: RandomSource;
  hasher: PinHasher;
}

const fail = (detail: string) => err(createError('ERR_PARENTAL_GATE_FAILED', detail));

/**
 * Parental gate logic (Pflichtenheft 7.2): builds a challenge for the configured type, verifies the answer,
 * rate-limits wrong answers and remembers a successful unlock for a configurable time.
 *
 * Misconfiguration is never fatal and never silently weakens the gate: type `pin` without a stored hash falls
 * back to the maths challenge. Wrong answers, a locked gate and mismatching input all return
 * `ERR_PARENTAL_GATE_FAILED` with a technical detail for the diagnostic log.
 */
export class ParentalGate {
  private readonly limiter: AttemptLimiter;
  private unlockedUntilMs = 0;
  /** Restoring the stored counter; every attempt waits for it. */
  private readonly ready: Promise<void>;
  /** Attempts run strictly one after the other (see verify). */
  private attempts: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: ParentalGateDeps) {
    this.limiter = new AttemptLimiter(
      () => deps.getSettings(),
      deps.wallMs ?? deps.nowMs,
      deps.attempts,
      deps.onIssue,
    );
    this.ready = this.limiter.restore();
  }

  /** The type that is really used (pin without hash -> math_challenge). */
  effectiveType(): ParentalGateType {
    const { parentalGateType, pinHash } = this.deps.getSettings();
    return parentalGateType === 'pin' && pinHash === null ? 'math_challenge' : parentalGateType;
  }

  /** Builds a fresh challenge. Call again after a failure (the maths question changes every time). */
  challenge(): GateChallenge {
    const settings = this.deps.getSettings();
    switch (this.effectiveType()) {
      case 'none':
        return { type: 'none' };
      case 'hold_3s':
        return { type: 'hold', durationMs: settings.holdDurationMs };
      case 'pin':
        return { type: 'pin', length: PIN_LENGTH };
      case 'math_challenge': {
        const math = createMathChallenge(this.deps.random, settings.mathMaxOperand);
        return { type: 'math', question: math.question, math };
      }
    }
  }

  /**
   * Verifies a response. On success the unlock session starts.
   * Attempts are serialised: the hash check is asynchronous, and without the queue several attempts started at once
   * (double tap, key repeat) would all pass the lock check before the first wrong answer was counted.
   */
  verify(challenge: GateChallenge, response: GateResponse): Promise<Result<void>> {
    const run = this.attempts.then(() => this.verifyNow(challenge, response));
    this.attempts = run.catch(() => undefined);
    return run;
  }

  private async verifyNow(challenge: GateChallenge, response: GateResponse): Promise<Result<void>> {
    await this.ready;
    const lockedMs = this.limiter.lockedForMs();
    if (lockedMs > 0) return fail(`locked for ${Math.ceil(lockedMs / 1000)} s`);

    const passed = await this.check(challenge, response);
    if (!passed.ok) return passed;
    if (!passed.value) {
      this.limiter.recordFailure();
      return fail('wrong answer');
    }
    this.limiter.recordSuccess();
    this.unlock();
    return ok(undefined);
  }

  private async check(challenge: GateChallenge, response: GateResponse): Promise<Result<boolean>> {
    if (challenge.type === 'none') return ok(true);
    if (challenge.type === 'hold' && response.type === 'hold') {
      return ok(response.heldMs >= challenge.durationMs);
    }
    if (challenge.type === 'math' && response.type === 'math') {
      return ok(isCorrectAnswer(challenge.math, response.answer));
    }
    if (challenge.type === 'pin' && response.type === 'pin') {
      const { pinHash } = this.deps.getSettings();
      if (pinHash === null || !isValidPin(response.pin)) return ok(false);
      return ok(await this.deps.hasher.verify(response.pin, pinHash));
    }
    return fail('response does not match the challenge');
  }

  /** Milliseconds the gate is locked after too many wrong answers (0 = open). */
  lockedForMs(): number {
    return this.limiter.lockedForMs();
  }

  attemptsLeft(): number {
    return this.limiter.attemptsLeft();
  }

  /** True while a recent successful unlock is still valid (`unlockSessionMinutes`). */
  isUnlocked(): boolean {
    return this.deps.nowMs() < this.unlockedUntilMs;
  }

  /** Starts the unlock session (also used by the admin NFC tag, which bypasses the challenge). */
  unlock(): void {
    const minutes = this.deps.getSettings().unlockSessionMinutes;
    this.unlockedUntilMs = this.deps.nowMs() + minutes * 60_000;
  }

  /** Ends the unlock session, e.g. when the child mode is started again. */
  lock(): void {
    this.unlockedUntilMs = 0;
  }
}

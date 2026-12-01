import { webcrypto } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { Pbkdf2PinHasher } from '../../src/adapters/pin-hasher';
import type { CryptoLike } from '../../src/adapters/pin-hasher';
import { AttemptLimiter } from '../../src/domain/parental/attempt-limiter';
import type { AttemptState, AttemptStore } from '../../src/domain/parental/attempt-limiter';
import { createError } from '../../src/domain/errors';
import type { TagPlayError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import { createMathChallenge, isCorrectAnswer } from '../../src/domain/parental/challenge';
import { ParentalGate } from '../../src/domain/parental/gate';
import type { GateChallenge, GateSettings } from '../../src/domain/parental/gate';
import { PIN_LENGTH, isValidPin } from '../../src/domain/parental/pin';
import type { PinHasher } from '../../src/domain/parental/pin';
import { errorCode } from './db-helper';

describe('math challenge', () => {
  it('builds additions and non-negative subtractions within the operand range', () => {
    const seq = (values: number[]) => {
      let i = 0;
      return () => values[i++ % values.length] ?? 0;
    };
    // a=2, b=20 (max 20), then "< 0.5" -> addition
    expect(createMathChallenge(seq([0, 0.999, 0.1]), 20)).toEqual({
      question: '2 + 20',
      answer: 22,
    });
    // a=2, b=20, then ">= 0.5" -> subtraction, bigger first
    expect(createMathChallenge(seq([0, 0.999, 0.9]), 20)).toEqual({
      question: '20 - 2',
      answer: 18,
    });
    expect(createMathChallenge(seq([0.999, 0, 0.9]), 20)).toEqual({
      question: '20 - 2',
      answer: 18,
    });
  });

  it('never leaves the range for many random draws and clamps tiny operand limits', () => {
    for (let i = 0; i < 500; i += 1) {
      const c = createMathChallenge(Math.random, 9);
      expect(c.answer).toBeGreaterThanOrEqual(0);
      expect(c.answer).toBeLessThanOrEqual(18);
    }
    expect(createMathChallenge(() => 0.99, 1).answer).toBeGreaterThanOrEqual(0);
    // random() === 1 must not overflow the range
    expect(createMathChallenge(() => 1, 5).answer).toBeLessThanOrEqual(10);
  });

  it('checks answers strictly', () => {
    const c = { question: '1 + 1', answer: 2 };
    expect(isCorrectAnswer(c, ' 2 ')).toBe(true);
    for (const wrong of ['3', '', 'abc', '2.0', '-2', '02a', '12345']) {
      expect(isCorrectAnswer(c, wrong)).toBe(false);
    }
  });
});

describe('pin helpers', () => {
  it('accepts exactly four digits', () => {
    expect(PIN_LENGTH).toBe(4);
    expect(isValidPin('0123')).toBe(true);
    for (const bad of ['', '123', '12345', 'abcd', '12 4', '١٢٣٤'])
      expect(isValidPin(bad)).toBe(false);
  });
});

describe('attempt limiter', () => {
  let now: number;
  let limiter: AttemptLimiter;
  beforeEach(() => {
    now = 0;
    limiter = new AttemptLimiter(
      () => ({ maxFailedAttempts: 3, lockoutSeconds: 30 }),
      () => now,
    );
  });

  it('locks after the configured number of failures and unlocks by time', () => {
    expect(limiter.attemptsLeft()).toBe(3);
    limiter.recordFailure();
    limiter.recordFailure();
    expect(limiter.lockedForMs()).toBe(0);
    expect(limiter.attemptsLeft()).toBe(1);
    limiter.recordFailure();
    expect(limiter.lockedForMs()).toBe(30_000);
    now = 29_999;
    expect(limiter.lockedForMs()).toBe(1);
    now = 30_000;
    expect(limiter.lockedForMs()).toBe(0);
    expect(limiter.attemptsLeft()).toBe(3);
  });

  it('a success resets the counter', () => {
    limiter.recordFailure();
    limiter.recordFailure();
    limiter.recordSuccess();
    expect(limiter.attemptsLeft()).toBe(3);
  });
});

const fakeHasher = (): PinHasher => ({
  hash: (pin) => Promise.resolve(`h:${pin}`),
  verify: (pin, stored) => Promise.resolve(stored === `h:${pin}`),
});

describe('ParentalGate', () => {
  let settings: GateSettings;
  let now: number;
  let gate: ParentalGate;
  beforeEach(() => {
    now = 1000;
    settings = {
      parentalGateType: 'math_challenge',
      pinHash: null,
      holdDurationMs: 3000,
      maxFailedAttempts: 2,
      lockoutSeconds: 10,
      mathMaxOperand: 20,
      unlockSessionMinutes: 5,
    };
    gate = new ParentalGate({
      getSettings: () => settings,
      nowMs: () => now,
      random: () => 0, // 2 + 2
      hasher: fakeHasher(),
    });
  });

  it('builds a challenge for every type', () => {
    expect(gate.challenge()).toMatchObject({ type: 'math', question: '2 + 2' });
    settings.parentalGateType = 'none';
    expect(gate.challenge()).toEqual({ type: 'none' });
    settings.parentalGateType = 'hold_3s';
    expect(gate.challenge()).toEqual({ type: 'hold', durationMs: 3000 });
    settings.parentalGateType = 'pin';
    settings.pinHash = 'h:1234';
    expect(gate.challenge()).toEqual({ type: 'pin', length: 4 });
  });

  it('falls back to the maths challenge when type pin has no PIN', () => {
    settings.parentalGateType = 'pin';
    settings.pinHash = null;
    expect(gate.effectiveType()).toBe('math_challenge');
    expect(gate.challenge().type).toBe('math');
  });

  it('accepts the right answers and starts the unlock session', async () => {
    const c = gate.challenge();
    expect(gate.isUnlocked()).toBe(false);
    expect((await gate.verify(c, { type: 'math', answer: '4' })).ok).toBe(true);
    expect(gate.isUnlocked()).toBe(true);
    now += 5 * 60_000;
    expect(gate.isUnlocked()).toBe(false); // session over
  });

  it('with unlockSessionMinutes 0 the gate is never remembered', async () => {
    settings.unlockSessionMinutes = 0;
    await gate.verify(gate.challenge(), { type: 'math', answer: '4' });
    expect(gate.isUnlocked()).toBe(false);
  });

  it('lock() ends the session at once', async () => {
    await gate.verify(gate.challenge(), { type: 'math', answer: '4' });
    gate.lock();
    expect(gate.isUnlocked()).toBe(false);
    gate.unlock(); // admin tag path
    expect(gate.isUnlocked()).toBe(true);
  });

  it('passes without a gate, with a long enough hold and with the right PIN', async () => {
    expect((await gate.verify({ type: 'none' }, { type: 'math', answer: '' })).ok).toBe(true);
    const hold: GateChallenge = { type: 'hold', durationMs: 3000 };
    expect((await gate.verify(hold, { type: 'hold', heldMs: 2999 })).ok).toBe(false);
    expect((await gate.verify(hold, { type: 'hold', heldMs: 3000 })).ok).toBe(true);
    settings.pinHash = 'h:4711';
    const pin: GateChallenge = { type: 'pin', length: 4 };
    expect((await gate.verify(pin, { type: 'pin', pin: '4711' })).ok).toBe(true);
  });

  it('rejects wrong answers with ERR_PARENTAL_GATE_FAILED and locks after too many', async () => {
    const c = gate.challenge();
    const first = await gate.verify(c, { type: 'math', answer: '5' });
    expect(errorCode(first)).toBe('ERR_PARENTAL_GATE_FAILED');
    expect(gate.attemptsLeft()).toBe(1);
    await gate.verify(c, { type: 'math', answer: '6' });
    expect(gate.lockedForMs()).toBe(10_000);
    // Even the right answer is refused while locked.
    const locked = await gate.verify(c, { type: 'math', answer: '4' });
    expect(errorCode(locked)).toBe('ERR_PARENTAL_GATE_FAILED');
    expect(gate.isUnlocked()).toBe(false);
    now += 10_000;
    expect((await gate.verify(c, { type: 'math', answer: '4' })).ok).toBe(true);
  });

  it('refuses malformed PINs, missing hashes and mismatching response types', async () => {
    const pin: GateChallenge = { type: 'pin', length: 4 };
    settings.pinHash = 'h:4711';
    expect((await gate.verify(pin, { type: 'pin', pin: '47' })).ok).toBe(false);
    expect((await gate.verify(pin, { type: 'pin', pin: '0000' })).ok).toBe(false);
    settings.pinHash = null;
    expect((await gate.verify(pin, { type: 'pin', pin: '4711' })).ok).toBe(false);
    const mismatch = await gate.verify(pin, { type: 'hold', heldMs: 9999 });
    expect(errorCode(mismatch)).toBe('ERR_PARENTAL_GATE_FAILED');
    // A mismatch is a programming error, not a wrong answer: it does not count as an attempt.
    expect(gate.attemptsLeft()).toBeGreaterThan(0);
  });
});

describe('Pbkdf2PinHasher (real WebCrypto)', () => {
  const hasher = new Pbkdf2PinHasher(webcrypto as unknown as CryptoLike, () => 1000);

  it('hashes with a random salt and verifies the right PIN only', async () => {
    const a = await hasher.hash('1234');
    const b = await hasher.hash('1234');
    expect(a).not.toBe(b); // different salts
    expect(a.startsWith('pbkdf2-sha256$1000$')).toBe(true);
    expect(a).not.toContain('1234');
    expect(await hasher.verify('1234', a)).toBe(true);
    expect(await hasher.verify('1235', a)).toBe(false);
  });

  it('keeps old hashes valid when the iteration setting changes', async () => {
    const stored = await hasher.hash('2468');
    const other = new Pbkdf2PinHasher(webcrypto as unknown as CryptoLike, () => 5000);
    expect(await other.verify('2468', stored)).toBe(true);
  });

  it('never matches damaged stored values', async () => {
    for (const bad of [
      '',
      'plain',
      'md5$1000$AAAA$AAAA',
      'pbkdf2-sha256$x$AAAA$AAAA',
      'pbkdf2-sha256$0$AAAA$AAAA',
      'pbkdf2-sha256$1000$!!!$AAAA',
      'pbkdf2-sha256$1000$AAAA$!!!',
      'pbkdf2-sha256$1000$AAAA',
      'pbkdf2-sha256$1000$AAAA$AAAA', // valid base64, wrong hash
    ]) {
      expect(await hasher.verify('1234', bad)).toBe(false);
    }
  });
});

describe('Pbkdf2PinHasher: stored iteration counts are bounded', () => {
  const hasher = new Pbkdf2PinHasher(webcrypto as unknown as CryptoLike, () => 1000);
  it('refuses absurd counts at once instead of freezing the app', async () => {
    const started = performance.now();
    expect(await hasher.verify('1234', 'pbkdf2-sha256$2000000000$AAAA$AAAA')).toBe(false);
    expect(await hasher.verify('1234', 'pbkdf2-sha256$1000001$AAAA$AAAA')).toBe(false);
    expect(performance.now() - started).toBeLessThan(500);
  });
});

/** In-memory stand-in for the key-value table; `failLoad` / `failSave` simulate storage problems. */
interface MemoryStore {
  state: AttemptState | null;
  failLoad: boolean;
  failSave: boolean;
  saves: number;
  api: AttemptStore;
}

function memoryStore(initial: AttemptState | null = null): MemoryStore {
  const store: MemoryStore = {
    state: initial,
    failLoad: false,
    failSave: false,
    saves: 0,
    api: {
      load: () =>
        Promise.resolve(
          store.failLoad ? err(createError('ERR_STORAGE_UNAVAILABLE')) : ok(store.state),
        ),
      save: (next: AttemptState) => {
        store.saves += 1;
        if (store.failSave) return Promise.resolve(err(createError('ERR_STORAGE_UNAVAILABLE')));
        store.state = next;
        return Promise.resolve(ok(undefined));
      },
    },
  };
  return store;
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('attempt limiter: state that survives a reload', () => {
  const settings = () => ({ maxFailedAttempts: 3, lockoutSeconds: 30 });

  it('stores the counter and the lock, and a new instance (page reload) continues with them', async () => {
    const store = memoryStore();
    let now = 1_000_000;
    const first = new AttemptLimiter(settings, () => now, store.api);
    await first.restore();
    first.recordFailure();
    first.recordFailure();
    await flush();
    expect(store.state).toEqual({ failures: 2, lockedUntilMs: 0 });

    const second = new AttemptLimiter(settings, () => now, store.api); // reload
    await second.restore();
    expect(second.attemptsLeft()).toBe(1);
    second.recordFailure(); // third wrong answer -> lock
    await flush();
    expect(second.lockedForMs()).toBe(30_000);

    now += 10_000;
    const third = new AttemptLimiter(settings, () => now, store.api); // reload during the lock
    await third.restore();
    expect(third.lockedForMs()).toBe(20_000);

    now += 20_000;
    const fourth = new AttemptLimiter(settings, () => now, store.api); // reload after the lock ended
    await fourth.restore();
    expect(fourth.lockedForMs()).toBe(0);
  });

  it('writes only real changes: a success without anything to clear stores nothing', async () => {
    const store = memoryStore();
    const limiter = new AttemptLimiter(settings, () => 0, store.api);
    await limiter.restore();
    limiter.recordSuccess();
    await flush();
    expect(store.saves).toBe(0);
    limiter.recordFailure();
    limiter.recordSuccess();
    await flush();
    expect(store.state).toEqual({ failures: 0, lockedUntilMs: 0 });
  });

  it('shortens a lock that is longer than one lock period (clock was moved back)', async () => {
    const store = memoryStore({ failures: 0, lockedUntilMs: 99_000_000 });
    const limiter = new AttemptLimiter(settings, () => 1000, store.api);
    await limiter.restore();
    expect(limiter.lockedForMs()).toBe(30_000);
  });

  it('ignores damaged stored values and starts clean', async () => {
    for (const bad of [
      { failures: -1, lockedUntilMs: 0 },
      { failures: 1.5, lockedUntilMs: 0 },
      { failures: 1, lockedUntilMs: Number.NaN },
      { failures: 1, lockedUntilMs: -5 },
    ]) {
      const limiter = new AttemptLimiter(settings, () => 0, memoryStore(bad).api);
      await limiter.restore();
      expect(limiter.attemptsLeft()).toBe(3);
    }
  });

  it('keeps working in memory and reports when the storage fails', async () => {
    const issues: TagPlayError[] = [];
    const store = memoryStore();
    store.failLoad = true;
    store.failSave = true;
    const limiter = new AttemptLimiter(
      settings,
      () => 0,
      store.api,
      (issue) => issues.push(issue),
    );
    await limiter.restore();
    limiter.recordFailure();
    await flush();
    expect(limiter.attemptsLeft()).toBe(2);
    expect(issues.map((issue) => issue.code)).toEqual([
      'ERR_STORAGE_UNAVAILABLE',
      'ERR_STORAGE_UNAVAILABLE',
    ]);
  });

  it('works without a store and without an issue hook', async () => {
    const limiter = new AttemptLimiter(settings, () => 0);
    await limiter.restore();
    limiter.recordFailure();
    expect(limiter.attemptsLeft()).toBe(2);
    const quiet = new AttemptLimiter(settings, () => 0, memoryStore().api);
    await quiet.restore();
    const failing = memoryStore();
    failing.failLoad = true;
    failing.failSave = true;
    const silent = new AttemptLimiter(settings, () => 0, failing.api);
    await silent.restore();
    silent.recordFailure();
    await flush();
    expect(silent.attemptsLeft()).toBe(2);
  });
});

describe('ParentalGate: attempts survive a reload and run one after the other', () => {
  const gateSettings: GateSettings = {
    parentalGateType: 'pin',
    pinHash: 'h:4711',
    holdDurationMs: 3000,
    maxFailedAttempts: 3,
    lockoutSeconds: 30,
    mathMaxOperand: 20,
    unlockSessionMinutes: 5,
  };
  const pin: GateChallenge = { type: 'pin', length: 4 };
  const makeGate = (store: AttemptStore, wall: () => number) =>
    new ParentalGate({
      getSettings: () => gateSettings,
      nowMs: () => 0, // monotonic clock restarts with the page: must not matter for the lock
      wallMs: wall,
      attempts: store,
      random: () => 0,
      hasher: fakeHasher(),
    });

  it('a child cannot guess the PIN by reloading after every few wrong answers', async () => {
    const store = memoryStore();
    const wall = () => 5_000_000;
    for (let round = 0; round < 3; round += 1) {
      const gate = makeGate(store.api, wall); // "reload"
      await gate.verify(pin, { type: 'pin', pin: '0000' });
      await flush();
    }
    const reloaded = makeGate(store.api, wall);
    const result = await reloaded.verify(pin, { type: 'pin', pin: '4711' }); // even the right PIN
    expect(errorCode(result)).toBe('ERR_PARENTAL_GATE_FAILED');
    expect(reloaded.isUnlocked()).toBe(false);
    expect(reloaded.lockedForMs()).toBeGreaterThan(0);
  });

  it('parallel attempts cannot all pass the lock check before the first failure is counted', async () => {
    const store = memoryStore();
    const gate = makeGate(store.api, () => 1000);
    const results = await Promise.all(
      Array.from({ length: 8 }, () => gate.verify(pin, { type: 'pin', pin: '0000' })),
    );
    const detail = results.map((r) => (r.ok ? 'ok' : (r.error.technicalDetail ?? '')));
    expect(detail.filter((d) => d === 'wrong answer')).toHaveLength(3); // exactly the allowed attempts
    expect(detail.filter((d) => d.startsWith('locked'))).toHaveLength(5);
  });

  it('a failing attempt in the queue does not block the next one', async () => {
    const store = memoryStore();
    const gate = makeGate(store.api, () => 1000);
    const [bad, good] = await Promise.all([
      gate.verify(pin, { type: 'hold', heldMs: 1 }), // mismatching response type
      gate.verify(pin, { type: 'pin', pin: '4711' }),
    ]);
    expect(bad.ok).toBe(false);
    expect(good.ok).toBe(true);
  });
});

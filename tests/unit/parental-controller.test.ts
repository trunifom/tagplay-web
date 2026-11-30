import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ParentalController } from '../../src/app/parental-controller';
import type { ParentalGateType } from '../../src/domain/config/types';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import { ParentalGate } from '../../src/domain/parental/gate';
import type { GateSettings } from '../../src/domain/parental/gate';
import { errorCode } from './db-helper';

let kids: { parentalGateType: ParentalGateType; pinHash: string | null };
let setUiMode: ReturnType<typeof vi.fn>;
let setKidsSetting: ReturnType<typeof vi.fn>;
let controller: ParentalController;
let gate: ParentalGate;

beforeEach(() => {
  kids = { parentalGateType: 'math_challenge', pinHash: null };
  setUiMode = vi.fn(() => Promise.resolve(ok(undefined)));
  setKidsSetting = vi.fn(() => Promise.resolve(ok(undefined)));
  const gateSettings = (): GateSettings => ({
    ...kids,
    holdDurationMs: 3000,
    maxFailedAttempts: 3,
    lockoutSeconds: 10,
    mathMaxOperand: 20,
    unlockSessionMinutes: 10,
  });
  gate = new ParentalGate({
    getSettings: gateSettings,
    nowMs: () => 0,
    random: () => 0,
    hasher: { hash: () => Promise.resolve('h'), verify: () => Promise.resolve(true) },
  });
  controller = new ParentalController({
    gate,
    hasher: {
      hash: (pin) => Promise.resolve(`hash(${pin})`),
      verify: () => Promise.resolve(true),
    },
    getSettings: () => ({ kids }),
    setUiMode: setUiMode as never,
    setKidsSetting: setKidsSetting as never,
  });
});

describe('opening the advanced mode', () => {
  it('needs a correct answer; a wrong one keeps the kids mode', async () => {
    expect(controller.needsChallenge()).toBe(true);
    const c = controller.challenge();
    const wrong = await controller.unlock(c, { type: 'math', answer: '1' });
    expect(errorCode(wrong)).toBe('ERR_PARENTAL_GATE_FAILED');
    expect(setUiMode).not.toHaveBeenCalled();
    expect(controller.attemptsLeft()).toBe(2);
    const right = await controller.unlock(c, { type: 'math', answer: '4' });
    expect(right.ok).toBe(true);
    expect(setUiMode).toHaveBeenCalledWith('advanced');
  });

  it('does not ask again while the unlock session is valid', async () => {
    await controller.unlock(controller.challenge(), { type: 'math', answer: '4' });
    expect(controller.needsChallenge()).toBe(false);
    expect((await controller.openAdvanced()).ok).toBe(true);
  });

  it('openAdvanced refuses without a passed gate', async () => {
    const result = await controller.openAdvanced();
    expect(errorCode(result)).toBe('ERR_PARENTAL_GATE_FAILED');
    expect(setUiMode).not.toHaveBeenCalled();
  });

  it('a gate of type none opens directly', async () => {
    kids.parentalGateType = 'none';
    expect(controller.needsChallenge()).toBe(false);
    expect((await controller.openAdvanced()).ok).toBe(true);
  });

  it('the admin tag unlocks whatever the gate type is', async () => {
    kids.parentalGateType = 'hold_3s';
    expect((await controller.unlockWithAdminTag()).ok).toBe(true);
    expect(setUiMode).toHaveBeenCalledWith('advanced');
  });

  it('reports a failing mode switch', async () => {
    setUiMode.mockResolvedValueOnce(err(createError('ERR_DB_MIGRATION_FAILED')));
    const result = await controller.unlockWithAdminTag();
    expect(errorCode(result)).toBe('ERR_DB_MIGRATION_FAILED');
  });

  it('exposes the lock state of the gate', async () => {
    const c = controller.challenge();
    for (let i = 0; i < 3; i += 1) await controller.unlock(c, { type: 'math', answer: '0' });
    expect(controller.lockedForMs()).toBe(10_000);
  });
});

describe('kids mode', () => {
  it('starts the kids mode and locks the gate again', async () => {
    gate.unlock();
    expect((await controller.enterKidsMode()).ok).toBe(true);
    expect(setUiMode).toHaveBeenCalledWith('simple');
    expect(gate.isUnlocked()).toBe(false);
  });

  it('reports a failing mode switch', async () => {
    setUiMode.mockResolvedValueOnce(err(createError('ERR_DB_MIGRATION_FAILED')));
    expect(errorCode(await controller.enterKidsMode())).toBe('ERR_DB_MIGRATION_FAILED');
  });
});

describe('PIN and gate type management', () => {
  it('stores only the hash of a valid PIN', async () => {
    expect((await controller.setPin('1234')).ok).toBe(true);
    expect(setKidsSetting).toHaveBeenCalledWith('pinHash', 'hash(1234)');
    expect(JSON.stringify(setKidsSetting.mock.calls)).not.toContain('"1234"');
  });

  it('rejects invalid PINs without touching the settings', async () => {
    for (const bad of ['', '12', '12345', 'abcd']) {
      expect(errorCode(await controller.setPin(bad))).toBe('ERR_CONFIG_VALUE_OUT_OF_RANGE');
    }
    expect(setKidsSetting).not.toHaveBeenCalled();
  });

  it('passes storage failures on', async () => {
    setKidsSetting.mockResolvedValue(err(createError('ERR_STORAGE_QUOTA_EXCEEDED')));
    expect(errorCode(await controller.setPin('1234'))).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
    expect(errorCode(await controller.setGateType('hold_3s'))).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
    expect(errorCode(await controller.clearPin())).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
  });

  it('only allows the PIN gate when a PIN exists', async () => {
    expect(errorCode(await controller.setGateType('pin'))).toBe('ERR_CONFIG_SCHEMA_INVALID');
    kids.pinHash = 'hash';
    expect((await controller.setGateType('pin')).ok).toBe(true);
    expect(setKidsSetting).toHaveBeenCalledWith('parentalGateType', 'pin');
  });

  it('removing the PIN also leaves the PIN gate (no lock-out)', async () => {
    kids = { parentalGateType: 'pin', pinHash: 'hash' };
    expect((await controller.clearPin()).ok).toBe(true);
    expect(setKidsSetting).toHaveBeenNthCalledWith(1, 'parentalGateType', 'math_challenge');
    expect(setKidsSetting).toHaveBeenNthCalledWith(2, 'pinHash', null);
  });

  it('removing a PIN that is not the active gate only clears the hash', async () => {
    kids = { parentalGateType: 'hold_3s', pinHash: 'hash' };
    await controller.clearPin();
    expect(setKidsSetting).toHaveBeenCalledTimes(1);
    expect(setKidsSetting).toHaveBeenCalledWith('pinHash', null);
  });

  it('a failing fallback write stops before the hash is removed', async () => {
    kids = { parentalGateType: 'pin', pinHash: 'hash' };
    setKidsSetting.mockResolvedValueOnce(err(createError('ERR_STORAGE_QUOTA_EXCEEDED')));
    expect(errorCode(await controller.clearPin())).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
    expect(setKidsSetting).toHaveBeenCalledTimes(1);
  });
});

describe('without a remembered unlock session (unlockSessionMinutes = 0)', () => {
  function withoutSession(): ParentalController {
    const noSessionGate = new ParentalGate({
      getSettings: () => ({
        ...kids,
        holdDurationMs: 3000,
        maxFailedAttempts: 3,
        lockoutSeconds: 10,
        mathMaxOperand: 20,
        unlockSessionMinutes: 0,
      }),
      nowMs: () => 0,
      random: () => 0,
      hasher: { hash: () => Promise.resolve('h'), verify: () => Promise.resolve(true) },
    });
    return new ParentalController({
      gate: noSessionGate,
      hasher: { hash: () => Promise.resolve('h'), verify: () => Promise.resolve(true) },
      getSettings: () => ({ kids }),
      setUiMode: setUiMode as never,
      setKidsSetting: setKidsSetting as never,
    });
  }

  it('a correct answer still opens the advanced mode (parents are not locked out)', async () => {
    const parental = withoutSession();
    const result = await parental.unlock(parental.challenge(), { type: 'math', answer: '4' });
    expect(result.ok).toBe(true);
    expect(setUiMode).toHaveBeenCalledWith('advanced');
    expect(parental.needsChallenge()).toBe(true); // nothing is remembered: next time it asks again
  });

  it('the admin tag works as well', async () => {
    const parental = withoutSession();
    expect((await parental.unlockWithAdminTag()).ok).toBe(true);
    expect(setUiMode).toHaveBeenCalledWith('advanced');
  });
});

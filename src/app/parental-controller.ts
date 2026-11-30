import type { ParentalGateType, UiMode } from '../domain/config/types';
import { createError } from '../domain/errors';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { GateChallenge, GateResponse, ParentalGate } from '../domain/parental/gate';
import { isValidPin } from '../domain/parental/pin';
import type { PinHasher } from '../domain/parental/pin';

export interface ParentalControllerDeps {
  gate: Pick<
    ParentalGate,
    | 'challenge'
    | 'verify'
    | 'effectiveType'
    | 'isUnlocked'
    | 'unlock'
    | 'lock'
    | 'lockedForMs'
    | 'attemptsLeft'
  >;
  hasher: PinHasher;
  getSettings: () => { kids: { parentalGateType: ParentalGateType; pinHash: string | null } };
  /** Persists `ui.mode` (ConfigStore.setOverride('ui.mode', mode)). */
  setUiMode: (mode: UiMode) => Promise<Result<unknown>>;
  /** Persists a `kids.*` setting (ConfigStore.setOverride). */
  setKidsSetting: (
    key: 'parentalGateType' | 'pinHash',
    value: string | null,
  ) => Promise<Result<unknown>>;
}

/**
 * Orchestrates the switch between the simple (kids) and the advanced mode and the management of the gate
 * settings. All writes go through the ConfigStore, so every change is live and survives a restart.
 *
 * Rules:
 * - Simple -> advanced needs the gate (or a still valid unlock session, or the admin NFC tag).
 * - Advanced -> simple needs nothing and locks the gate again.
 * - A PIN can only be selected as gate type when a PIN hash exists (no accidental lock-out).
 */
export class ParentalController {
  constructor(private readonly deps: ParentalControllerDeps) {}

  /** True when a challenge is needed before the advanced mode may open. */
  needsChallenge(): boolean {
    return !this.deps.gate.isUnlocked() && this.deps.gate.effectiveType() !== 'none';
  }

  challenge(): GateChallenge {
    return this.deps.gate.challenge();
  }

  lockedForMs(): number {
    return this.deps.gate.lockedForMs();
  }

  attemptsLeft(): number {
    return this.deps.gate.attemptsLeft();
  }

  /** Verifies the response and, on success, opens the advanced mode. */
  async unlock(challenge: GateChallenge, response: GateResponse): Promise<Result<void>> {
    const verified = await this.deps.gate.verify(challenge, response);
    if (!verified.ok) return verified;
    // The gate was just passed: switch directly. Re-checking needsChallenge() would lock parents out when
    // pwa.parental.unlockSessionMinutes is 0 (no session is remembered).
    return this.switchToAdvanced();
  }

  /** Opens the advanced mode without a challenge (unlock session valid, no gate configured or admin tag). */
  async openAdvanced(): Promise<Result<void>> {
    if (this.needsChallenge())
      return err(createError('ERR_PARENTAL_GATE_FAILED', 'gate not passed'));
    return this.switchToAdvanced();
  }

  private async switchToAdvanced(): Promise<Result<void>> {
    const changed = await this.deps.setUiMode('advanced');
    return changed.ok ? ok(undefined) : changed;
  }

  /** Admin NFC tag: unlocks at once, whatever the gate type is (Pflichtenheft 7.2, item 4). */
  async unlockWithAdminTag(): Promise<Result<void>> {
    this.deps.gate.unlock();
    return this.switchToAdvanced();
  }

  /** Starts the kids mode and locks the gate again. */
  async enterKidsMode(): Promise<Result<void>> {
    this.deps.gate.lock();
    const changed = await this.deps.setUiMode('simple');
    return changed.ok ? ok(undefined) : changed;
  }

  /** Sets (or replaces) the PIN. Only the hash is stored. */
  async setPin(pin: string): Promise<Result<void>> {
    if (!isValidPin(pin)) {
      return err(createError('ERR_CONFIG_VALUE_OUT_OF_RANGE', 'PIN must have exactly 4 digits'));
    }
    const hash = await this.deps.hasher.hash(pin);
    const stored = await this.deps.setKidsSetting('pinHash', hash);
    return stored.ok ? ok(undefined) : stored;
  }

  /** Removes the PIN; a gate of type `pin` falls back to the maths challenge. */
  async clearPin(): Promise<Result<void>> {
    if (this.deps.getSettings().kids.parentalGateType === 'pin') {
      const fallback = await this.deps.setKidsSetting('parentalGateType', 'math_challenge');
      if (!fallback.ok) return fallback;
    }
    const cleared = await this.deps.setKidsSetting('pinHash', null);
    return cleared.ok ? ok(undefined) : cleared;
  }

  /** Selects the gate type; `pin` requires an existing PIN. */
  async setGateType(type: ParentalGateType): Promise<Result<void>> {
    if (type === 'pin' && this.deps.getSettings().kids.pinHash === null) {
      return err(
        createError('ERR_CONFIG_SCHEMA_INVALID', 'set a PIN before selecting the PIN gate'),
      );
    }
    const stored = await this.deps.setKidsSetting('parentalGateType', type);
    return stored.ok ? ok(undefined) : stored;
  }
}

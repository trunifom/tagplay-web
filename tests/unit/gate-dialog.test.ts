// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import type { Result } from '../../src/domain/result';
import type { GateChallenge } from '../../src/domain/parental/gate';
import { openParentalGateDialog } from '../../src/ui/simple/parental-gate-dialog';
import type { GateDialogDeps } from '../../src/ui/simple/parental-gate-dialog';
import { renderKidsSettingsPanel } from '../../src/ui/advanced/kids-settings-panel';
import type { KidsSettingsPanelDeps } from '../../src/ui/advanced/kids-settings-panel';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

describe('parental gate dialog', () => {
  let root: HTMLElement;
  let challenges: GateChallenge[];
  let unlock: ReturnType<typeof vi.fn<GateDialogDeps['unlock']>>;
  let onUnlocked: ReturnType<typeof vi.fn>;
  let locked: number;
  let left: number;
  let clock: number;
  let intervals: Array<() => void>;
  const cleared = vi.fn();

  const open = (first: GateChallenge) => {
    challenges = [first];
    const deps: GateDialogDeps = {
      challenge: () => challenges[Math.min(challenges.length - 1, 1)] ?? first,
      unlock,
      lockedForMs: () => locked,
      attemptsLeft: () => left,
      onUnlocked: onUnlocked as () => void,
      nowMs: () => clock,
      setIntervalFn: (task) => {
        intervals.push(task);
        return {};
      },
      clearIntervalFn: cleared,
    };
    return openParentalGateDialog(root, deps);
  };
  const message = () => root.querySelector('[role=alert]')?.textContent ?? '';

  beforeEach(() => {
    root = document.createElement('div');
    document.body.replaceChildren(root);
    unlock = vi.fn<GateDialogDeps['unlock']>(() => Promise.resolve(ok(undefined)));
    onUnlocked = vi.fn();
    locked = 0;
    left = 4;
    clock = 0;
    intervals = [];
    cleared.mockClear();
  });

  describe('math challenge', () => {
    const math: GateChallenge = {
      type: 'math',
      question: '14 + 7',
      math: { question: '14 + 7', answer: 21 },
    };

    it('asks the question and unlocks on the right answer', async () => {
      const dialog = open(math);
      expect(root.querySelector('[role=dialog]')?.getAttribute('aria-modal')).toBe('true');
      expect(root.textContent).toContain('Was ergibt 14 + 7?');
      const input = root.querySelector('input') as HTMLInputElement;
      expect(input.inputMode).toBe('numeric');
      input.value = '21';
      root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      await flush();
      expect(unlock).toHaveBeenCalledWith(math, { type: 'math', answer: '21' });
      expect(onUnlocked).toHaveBeenCalledTimes(1);
      expect(root.querySelector('[role=dialog]')).toBeNull();
      dialog.close(); // idempotent
    });

    it('a double submit is checked once; the second one is not counted as a wrong answer', async () => {
      let finish: (value: Awaited<ReturnType<GateDialogDeps['unlock']>>) => void = () => undefined;
      unlock.mockReset().mockReturnValue(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
      open(math);
      const input = root.querySelector('input') as HTMLInputElement;
      const form = root.querySelector('form') as HTMLFormElement;
      input.value = '21';
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      form.dispatchEvent(new Event('submit', { cancelable: true })); // Enter twice, the field is already empty
      expect(unlock).toHaveBeenCalledTimes(1);
      finish(ok(undefined));
      await flush();
      expect(onUnlocked).toHaveBeenCalledTimes(1);
    });

    it('can be used again after a rejected answer', async () => {
      unlock
        .mockReset()
        .mockResolvedValueOnce(err(createError('ERR_PARENTAL_GATE_FAILED', 'wrong answer')))
        .mockResolvedValueOnce(ok(undefined));
      open(math);
      const submit = (value: string): void => {
        (root.querySelector('input') as HTMLInputElement).value = value;
        root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      };
      submit('1');
      await flush();
      submit('21');
      await flush();
      expect(unlock).toHaveBeenCalledTimes(2);
      expect(onUnlocked).toHaveBeenCalledTimes(1);
    });

    it('shows the remaining attempts and asks a fresh question after a wrong answer', async () => {
      unlock.mockResolvedValueOnce(err(createError('ERR_PARENTAL_GATE_FAILED', 'wrong answer')));
      open(math);
      challenges.push({ type: 'math', question: '5 + 5', math: { question: '5 + 5', answer: 10 } });
      const input = root.querySelector('input') as HTMLInputElement;
      input.value = '1';
      root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      await flush();
      expect(message()).toBe('Leider falsch. Noch 4 Versuche.');
      expect(root.textContent).toContain('Was ergibt 5 + 5?');
      expect(onUnlocked).not.toHaveBeenCalled();
      expect((root.querySelector('input') as HTMLInputElement).value).toBe(''); // cleared
    });

    it('says how long to wait when the gate is locked and speaks of one attempt left in singular', async () => {
      unlock.mockResolvedValue(err(createError('ERR_PARENTAL_GATE_FAILED', 'locked for 30 s')));
      open(math);
      locked = 29_100;
      root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      await flush();
      expect(message()).toBe('Zu viele Versuche. Bitte 30 Sekunden warten.');
      locked = 0;
      left = 1;
      root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      await flush();
      expect(message()).toBe('Leider falsch. Noch 1 Versuch.');
      left = 0;
      root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      await flush();
      expect(message()).toBe('Leider falsch.');
    });

    it('shows a generic message for a mismatching response', async () => {
      unlock.mockResolvedValue(
        err(createError('ERR_PARENTAL_GATE_FAILED', 'response does not match the challenge')),
      );
      open(math);
      root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      await flush();
      expect(message()).toBe('Das hat nicht geklappt. Bitte erneut versuchen.');
    });
  });

  describe('pin challenge', () => {
    it('uses a masked numeric field limited to the PIN length', async () => {
      open({ type: 'pin', length: 4 });
      const input = root.querySelector('input') as HTMLInputElement;
      expect(input.type).toBe('password');
      expect(input.maxLength).toBe(4);
      input.value = '4711';
      root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      await flush();
      expect(unlock).toHaveBeenCalledWith({ type: 'pin', length: 4 }, { type: 'pin', pin: '4711' });
      expect(root.textContent).not.toContain('4711');
    });
  });

  describe('hold challenge', () => {
    const hold: GateChallenge = { type: 'hold', durationMs: 3000 };
    const button = () => root.querySelector('button') as HTMLButtonElement;
    const progress = () => root.querySelector('progress') as HTMLProgressElement;

    it('shows a progress bar while holding and unlocks after the full time', async () => {
      open(hold);
      button().dispatchEvent(new Event('pointerdown'));
      clock = 1500;
      intervals[0]?.();
      expect(progress().value).toBe(50);
      clock = 3000;
      intervals[0]?.();
      expect(progress().value).toBe(100);
      button().dispatchEvent(new Event('pointerup'));
      await flush();
      expect(unlock).toHaveBeenCalledWith(hold, { type: 'hold', heldMs: 3000 });
      expect(onUnlocked).toHaveBeenCalled();
      expect(cleared).toHaveBeenCalled();
    });

    it('a short press is only a hint and does not count as an attempt', async () => {
      open(hold);
      button().dispatchEvent(new Event('pointerdown'));
      clock = 500;
      button().dispatchEvent(new Event('pointerleave'));
      await flush();
      expect(unlock).not.toHaveBeenCalled();
      expect(message()).toBe('Zu kurz. Bitte länger halten.');
      expect(progress().value).toBe(0);
    });

    it('ignores a second pointerdown and a release without a press', () => {
      open(hold);
      button().dispatchEvent(new Event('pointerup')); // nothing happens
      button().dispatchEvent(new Event('pointerdown'));
      button().dispatchEvent(new Event('pointerdown'));
      expect(intervals).toHaveLength(1);
    });

    it('works with the keyboard (Space or Enter) and ignores key repeat and other keys', async () => {
      open(hold);
      button().dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
      expect(intervals).toHaveLength(0);
      button().dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
      button().dispatchEvent(new KeyboardEvent('keydown', { key: ' ', repeat: true }));
      expect(intervals).toHaveLength(1);
      clock = 3200;
      button().dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }));
      await flush();
      expect(unlock).toHaveBeenCalledWith(hold, { type: 'hold', heldMs: 3200 });
      open(hold);
      const second = root.querySelectorAll('button')[0] as HTMLButtonElement;
      second.dispatchEvent(new KeyboardEvent('keyup', { key: 'x' }));
    });

    it('losing the focus ends a hold without an answer, so a stale start time cannot unlock later', async () => {
      open(hold);
      button().dispatchEvent(new KeyboardEvent('keydown', { key: ' ' })); // Space held ...
      clock = 5000;
      button().dispatchEvent(new Event('blur')); // ... then Tab / screen change
      expect(cleared).toHaveBeenCalledTimes(1);
      expect(progress().value).toBe(0);
      clock = 5100;
      button().dispatchEvent(new Event('pointerdown')); // a short tap afterwards
      clock = 5200;
      button().dispatchEvent(new Event('pointerup'));
      await flush();
      expect(unlock).not.toHaveBeenCalled();
      expect(message()).toBe('Zu kurz. Bitte länger halten.');
      button().dispatchEvent(new Event('blur')); // nothing running: nothing happens
      expect(cleared).toHaveBeenCalledTimes(2); // only the stop of the (short) tap itself
    });

    it('uses the default clock and interval when none are injected', () => {
      vi.useFakeTimers();
      try {
        const deps: GateDialogDeps = {
          challenge: () => hold,
          unlock,
          lockedForMs: () => 0,
          attemptsLeft: () => 1,
          onUnlocked: onUnlocked as () => void,
        };
        const dialog = openParentalGateDialog(root, deps);
        (root.querySelector('button') as HTMLButtonElement).dispatchEvent(new Event('pointerdown'));
        vi.advanceTimersByTime(200);
        dialog.close(); // stops the interval, no timer is left behind
        expect(vi.getTimerCount()).toBe(0);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('closing', () => {
    it('Cancel and Escape close the dialog without unlocking; the hold timer is stopped', () => {
      open({ type: 'hold', durationMs: 3000 });
      (root.querySelector('button') as HTMLButtonElement).dispatchEvent(new Event('pointerdown'));
      const cancel = [...root.querySelectorAll('button')].find(
        (b) => b.textContent === 'Abbrechen',
      );
      cancel?.click();
      expect(root.querySelector('[role=dialog]')).toBeNull();
      expect(cleared).toHaveBeenCalled();
      expect(onUnlocked).not.toHaveBeenCalled();

      open({ type: 'pin', length: 4 });
      root.firstElementChild?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      expect(root.querySelector('[role=dialog]')).toBeNull();
    });

    it('ignores a late result after the dialog was closed', async () => {
      let finish: (value: Result<void>) => void = () => undefined;
      unlock.mockImplementation(
        () =>
          new Promise<Result<void>>((resolve) => {
            finish = resolve;
          }),
      );
      const dialog = open({
        type: 'math',
        question: '1 + 1',
        math: { question: '1 + 1', answer: 2 },
      });
      root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
      dialog.close();
      finish(ok(undefined));
      await flush();
      expect(onUnlocked).not.toHaveBeenCalled();
    });

    it('a "none" challenge confirms at once instead of showing a form', async () => {
      open({ type: 'none' });
      await flush();
      expect(unlock).toHaveBeenCalled();
      expect(onUnlocked).toHaveBeenCalled();
    });
  });
});

describe('kids settings panel', () => {
  let root: HTMLElement;
  let kids: ReturnType<KidsSettingsPanelDeps['getKids']>;
  const controller = {
    enterKidsMode: vi.fn(),
    setGateType: vi.fn(),
    setPin: vi.fn(),
    clearPin: vi.fn(),
  };
  const setKids = vi.fn();
  const mount = () =>
    renderKidsSettingsPanel(root, {
      controller,
      getKids: () => kids,
      setKids,
    });
  const status = () => root.querySelector('[role=status]')?.textContent ?? '';
  const alertBox = () => root.querySelector('[role=alert]') as HTMLElement;

  beforeEach(() => {
    root = document.createElement('div');
    kids = {
      parentalGateType: 'math_challenge',
      pinHash: null,
      blockExternalLinks: true,
      allowQuickTilesWithoutTag: true,
      lockButtonsMode: false,
      maxVolumePercent: 75,
    };
    for (const fn of [
      controller.enterKidsMode,
      controller.setGateType,
      controller.setPin,
      controller.clearPin,
      setKids,
    ]) {
      fn.mockReset();
      fn.mockResolvedValue(ok(undefined));
    }
  });

  it('shows the live values', () => {
    mount();
    expect((root.querySelector('select') as HTMLSelectElement).value).toBe('math_challenge');
    expect(root.textContent).toContain('Es ist noch keine PIN gesetzt.');
    expect(
      ([...root.querySelectorAll('input[type=checkbox]')] as HTMLInputElement[]).map(
        (c) => c.checked,
      ),
    ).toEqual([true, true, false]);
    expect(root.textContent).toContain('Maximale Lautstärke: 75 %');
    expect(
      [...root.querySelectorAll('button')].some(
        (b) => b.textContent === 'PIN entfernen' && !b.hidden,
      ),
    ).toBe(false);
  });

  it('starts the kids mode and reports a failure', async () => {
    mount();
    const start = root.querySelector('button') as HTMLButtonElement;
    start.click();
    await flush();
    expect(controller.enterKidsMode).toHaveBeenCalled();
    controller.enterKidsMode.mockResolvedValue(err(createError('ERR_STORAGE_UNAVAILABLE')));
    start.click();
    await flush();
    expect(alertBox().hidden).toBe(false);
  });

  it('changes the gate type and shows the result', async () => {
    mount();
    const select = root.querySelector('select') as HTMLSelectElement;
    select.value = 'hold_3s';
    select.dispatchEvent(new Event('change'));
    await flush();
    expect(controller.setGateType).toHaveBeenCalledWith('hold_3s');
    expect(status()).toBe('Gespeichert.');
  });

  it('shows a friendly error when the PIN gate is selected without a PIN and resets the select', async () => {
    controller.setGateType.mockResolvedValue(
      err(createError('ERR_CONFIG_SCHEMA_INVALID', 'set a PIN first')),
    );
    mount();
    const select = root.querySelector('select') as HTMLSelectElement;
    select.value = 'pin';
    select.dispatchEvent(new Event('change'));
    await flush();
    expect(alertBox().hidden).toBe(false);
    expect(alertBox().textContent).toBe('Eine Einstellung oder Eingabe ist ungültig.');
    expect(select.value).toBe('math_challenge'); // back to the stored value
  });

  it('saves and clears the PIN; the field is emptied and the PIN never shown', async () => {
    const handle = mount();
    const pin = root.querySelector('input[type=password]') as HTMLInputElement;
    pin.value = '1234';
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'PIN speichern')?.click();
    await flush();
    expect(controller.setPin).toHaveBeenCalledWith('1234');
    expect(pin.value).toBe('');
    expect(status()).toBe('Die PIN wurde gespeichert.');
    kids.pinHash = 'hash';
    handle.refresh();
    expect(root.textContent).toContain('Eine PIN ist gesetzt.');
    const clear = [...root.querySelectorAll('button')].find(
      (b) => b.textContent === 'PIN entfernen',
    );
    expect(clear?.hidden).toBe(false);
    clear?.click();
    await flush();
    expect(controller.clearPin).toHaveBeenCalled();
    expect(status()).toBe('Die PIN wurde entfernt.');
  });

  it('reports an invalid PIN', async () => {
    controller.setPin.mockResolvedValue(err(createError('ERR_CONFIG_VALUE_OUT_OF_RANGE')));
    mount();
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'PIN speichern')?.click();
    await flush();
    expect(alertBox().textContent).toContain('außerhalb');
  });

  it('toggles the options and the volume', async () => {
    mount();
    const boxes = [...root.querySelectorAll('input[type=checkbox]')] as HTMLInputElement[];
    boxes[2]!.checked = true;
    boxes[2]!.dispatchEvent(new Event('change'));
    await flush();
    expect(setKids).toHaveBeenCalledWith('lockButtonsMode', true);
    const range = root.querySelector('input[type=range]') as HTMLInputElement;
    range.value = '40';
    range.dispatchEvent(new Event('input'));
    expect(root.textContent).toContain('Maximale Lautstärke: 40 %');
    range.dispatchEvent(new Event('change'));
    await flush();
    expect(setKids).toHaveBeenCalledWith('maxVolumePercent', 40);
  });

  it('a failing save is shown and the control returns to the stored value', async () => {
    setKids.mockResolvedValue(err(createError('ERR_STORAGE_QUOTA_EXCEEDED')));
    mount();
    const box = root.querySelector('input[type=checkbox]') as HTMLInputElement;
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    await flush();
    expect(alertBox().hidden).toBe(false);
    expect(box.checked).toBe(true);
  });
});

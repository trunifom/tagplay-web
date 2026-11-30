// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SIMULATOR_PROFILES } from '../../src/adapters/tag-simulator-adapter';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import { renderSimulatorDrawer } from '../../src/ui/shared/simulator-drawer';
import type { SimulatorLike } from '../../src/ui/shared/simulator-drawer';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
};

function fakeSimulator(): SimulatorLike & {
  enabled: boolean;
  startResult: ReturnType<typeof ok> | ReturnType<typeof err>;
} {
  const sim = {
    enabled: true,
    startResult: ok(undefined) as ReturnType<typeof ok> | ReturnType<typeof err>,
    isSupported: () => sim.enabled,
    start: vi.fn(async () => sim.startResult as never),
    stop: vi.fn(),
    tapProfile: vi.fn(() => ok(undefined) as never),
    doubleTapProfile: vi.fn(() => ok(undefined) as never),
    tap: vi.fn(() => ok(undefined) as never),
    removeTag: vi.fn(() => ok(undefined) as never),
    triggerReadingError: vi.fn(() => ok(undefined) as never),
  };
  return sim;
}

let sim: ReturnType<typeof fakeSimulator>;
let root: HTMLElement;
let controller: ReturnType<typeof renderSimulatorDrawer>;

const button = (text: string, profile?: string): HTMLButtonElement => {
  const found = [...root.querySelectorAll('button')].find(
    (b) => b.textContent === text && (profile === undefined || b.dataset['profile'] === profile),
  );
  if (found === undefined) throw new Error(`no button ${text}`);
  return found;
};

beforeEach(async () => {
  document.body.replaceChildren();
  sim = fakeSimulator();
  root = document.createElement('div');
  document.body.append(root);
  controller = renderSimulatorDrawer(root, { simulator: sim, profiles: SIMULATOR_PROFILES });
  await flush();
});

describe('renderSimulatorDrawer', () => {
  it('lists every profile with its description and UID', () => {
    const items = root.querySelectorAll('li');
    expect(items).toHaveLength(SIMULATOR_PROFILES.length);
    expect(root.textContent).toContain('NTAG215 Sticker');
    expect(root.textContent).toContain('04:85:c8:5a:40:2b:80');
    expect(root.textContent).toContain('Random UID 08');
  });

  it('is clearly marked as a development tool', () => {
    expect(root.querySelector('summary')?.textContent).toContain('Tag-Simulator');
    expect(root.querySelector('summary')?.textContent).toContain('nur Entwicklung');
  });

  it('starts the simulator on render when the feature is on', () => {
    expect(sim.start).toHaveBeenCalled();
    expect(root.querySelector('details')?.hidden).toBe(false);
  });

  it('taps and double-taps the chosen profile', () => {
    button('Auflegen', 'tonie').click();
    button('Doppel-Tap', 'hotel_card').click();
    expect(sim.tapProfile).toHaveBeenCalledWith('tonie');
    expect(sim.doubleTapProfile).toHaveBeenCalledWith('hotel_card');
  });

  it('removes the tag and triggers a simulated readingerror', () => {
    button('Tag entfernen').click();
    button('readingerror auslösen').click();
    expect(sim.removeTag).toHaveBeenCalledOnce();
    expect(sim.triggerReadingError).toHaveBeenCalledOnce();
  });

  it('taps a custom UID from the form (Enter key submits too)', () => {
    const input = root.querySelector('input');
    if (input === null) throw new Error('no input');
    input.value = '04:AA:BB:CC:DD:EE:FF';
    root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(sim.tap).toHaveBeenCalledWith('04:AA:BB:CC:DD:EE:FF');
  });

  it('shows a friendly message when an action fails and clears it after a success', () => {
    vi.mocked(sim.tapProfile).mockReturnValueOnce(err(createError('ERR_NFC_UNSUPPORTED')));
    button('Auflegen', 'ntag215').click();
    const alert = root.querySelector<HTMLElement>('[role="alert"]');
    expect(alert?.hidden).toBe(false);
    expect(alert?.textContent).toContain('nicht unterstützt');
    button('Auflegen', 'ntag215').click();
    expect(alert?.hidden).toBe(true);
  });
});

describe('renderSimulatorDrawer: follows features.enableTagSimulator', () => {
  it('hides itself and stops the simulator when the feature is switched off', async () => {
    sim.enabled = false;
    await controller.refresh();
    expect(root.querySelector('details')?.hidden).toBe(true);
    expect(sim.stop).toHaveBeenCalled();
  });

  it('appears again and restarts when switched back on', async () => {
    sim.enabled = false;
    await controller.refresh();
    vi.mocked(sim.start).mockClear();
    sim.enabled = true;
    await controller.refresh();
    expect(root.querySelector('details')?.hidden).toBe(false);
    expect(sim.start).toHaveBeenCalledOnce();
  });

  it('shows an alert when the simulator cannot start', async () => {
    sim.startResult = err(createError('ERR_NFC_UNSUPPORTED'));
    await controller.refresh();
    expect(root.querySelector<HTMLElement>('[role="alert"]')?.hidden).toBe(false);
  });

  it('is not rendered visible at all when the feature is off from the start', async () => {
    document.body.replaceChildren();
    const off = fakeSimulator();
    off.enabled = false;
    const host = document.createElement('div');
    renderSimulatorDrawer(host, { simulator: off, profiles: SIMULATOR_PROFILES });
    await flush();
    expect(host.querySelector('details')?.hidden).toBe(true);
    expect(off.start).not.toHaveBeenCalled();
  });
});

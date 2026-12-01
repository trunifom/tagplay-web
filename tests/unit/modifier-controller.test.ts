import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerEvent, PlayerSnapshot } from '../../src/adapters/media-player';
import { ModifierController } from '../../src/app/modifier-controller';
import type { ModifierPlayer, ModifierSettings } from '../../src/app/modifier-controller';
import { ActionExecutorRegistry } from '../../src/domain/actions/registry';
import type { ExecutionContext } from '../../src/domain/actions/registry';
import type { UiMode } from '../../src/domain/config/types';
import { createError } from '../../src/domain/errors';
import type { SleepScheduler } from '../../src/domain/media/sleep-timer';
import { err, ok } from '../../src/domain/result';
import type { Result } from '../../src/domain/result';
import { errorCode } from './db-helper';

const ctx: ExecutionContext = { tagKey: 'uid:04112233445566', triggeredBy: 'nfc' };
const MIN = 60_000;

const snap = (status: PlayerSnapshot['status']): PlayerSnapshot => ({
  status,
  trackIndex: 0,
  trackCount: 1,
  title: 'x',
  subtitle: '',
  kind: 'audio',
  positionMs: 0,
  durationMs: 0,
  shuffled: false,
  repeatMode: 'off',
});

class FakePlayer implements ModifierPlayer {
  active = false;
  capEnabled = true;
  calls: string[] = [];
  private listener: (event: PlayerEvent) => void = () => undefined;
  subscribe(listener: (event: PlayerEvent) => void): () => void {
    this.listener = listener;
    return () => undefined;
  }
  isActive = () => this.active;
  status: PlayerSnapshot['status'] = 'playing';
  snapshot = () => snap(this.status);
  togglePause = vi.fn(async () => {
    this.calls.push('toggle');
    return ok(undefined);
  });
  pause = vi.fn(async () => {
    this.calls.push('pause');
    return ok(undefined);
  });
  next = vi.fn<() => Promise<Result<void>>>(async () => {
    this.calls.push('next');
    return ok(undefined);
  });
  previous = vi.fn(async () => {
    this.calls.push('previous');
    return ok(undefined);
  });
  stop = vi.fn(() => {
    this.calls.push('stop');
  });
  stopAfterCurrentTrack = vi.fn((enabled: boolean) => {
    this.calls.push(`stopAfter:${String(enabled)}`);
  });
  isVolumeCapEnabled = () => this.capEnabled;
  setVolumeCapEnabled = vi.fn((enabled: boolean) => {
    this.capEnabled = enabled;
  });
  emitStatus(status: PlayerSnapshot['status']): void {
    this.listener({ type: 'state', snapshot: snap(status) });
  }
  emitProgress(): void {
    this.listener({ type: 'progress', snapshot: snap('playing') });
  }
}

let player: FakePlayer;
let settings: ModifierSettings;
let now: number;
let scheduled: Array<{ at: number; task: () => void }>;
let uiModes: UiMode[];
let setUiModeResult: ReturnType<typeof ok> | ReturnType<typeof err>;
let controller: ModifierController;
let registry: ActionExecutorRegistry;

const advance = (ms: number): void => {
  now += ms;
  for (const entry of [...scheduled]) {
    if (entry.at <= now) {
      scheduled = scheduled.filter((e) => e !== entry);
      entry.task();
    }
  }
};
const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
};

beforeEach(() => {
  player = new FakePlayer();
  settings = {
    features: { enableModificationCards: true, enableAdminTag: true },
    media: { defaultSleepTimerMin: 30, sleepTimerFinishTrack: true },
    ui: { mode: 'advanced' },
  };
  now = 0;
  scheduled = [];
  uiModes = [];
  setUiModeResult = ok(undefined);
  const schedule: SleepScheduler = (task, delayMs) => {
    const entry = { at: now + delayMs, task };
    scheduled.push(entry);
    return () => {
      scheduled = scheduled.filter((e) => e !== entry);
    };
  };
  controller = new ModifierController({
    player,
    getSettings: () => settings,
    setUiMode: async (mode) => {
      uiModes.push(mode);
      return setUiModeResult as never;
    },
    nowMs: () => now,
    schedule,
  });
  registry = new ActionExecutorRegistry();
  controller.registerExecutors(registry);
});

describe('sleep timer card', () => {
  const sleepAction = (durationMinutes: number, finishCurrentTrack: boolean) =>
    ({ type: 'modifier_sleep_timer', durationMinutes, finishCurrentTrack }) as const;

  it('pauses playback when the time is up (finishCurrentTrack = false)', async () => {
    player.active = true;
    expect((await registry.execute(sleepAction(15, false), ctx)).ok).toBe(true);
    expect(controller.sleepTimer.state().status).toBe('running');
    advance(15 * MIN);
    await flush();
    expect(player.calls).toEqual(['pause']);
    expect(controller.sleepTimer.state().status).toBe('idle');
  });

  it('lets the current track finish (finishCurrentTrack = true) and completes when the player ends', async () => {
    player.active = true;
    await registry.execute(sleepAction(15, true), ctx);
    advance(15 * MIN);
    await flush();
    expect(player.calls).toEqual(['stopAfter:true']); // no pause: the track keeps playing
    expect(controller.sleepTimer.state().status).toBe('finishing');
    player.emitProgress(); // other events do not complete it
    expect(controller.sleepTimer.state().status).toBe('finishing');
    player.emitStatus('ended');
    expect(controller.sleepTimer.state().status).toBe('idle');
  });

  it('a new track loading while "finishing" ends the timer (the listener chose something else)', async () => {
    player.active = true;
    await registry.execute(sleepAction(1, true), ctx);
    advance(MIN);
    await flush();
    expect(controller.sleepTimer.state().status).toBe('finishing');
    player.emitStatus('loading');
    expect(controller.sleepTimer.state().status).toBe('idle');
  });

  it('a track that is still loading at expiry is stopped (pause() would let it start later)', async () => {
    player.active = true;
    player.status = 'loading';
    await registry.execute(sleepAction(1, false), ctx);
    advance(MIN);
    await flush();
    expect(player.calls).toEqual(['stop']);
    expect(controller.sleepTimer.state().status).toBe('idle');
  });

  it('also completes when playback is stopped while finishing', async () => {
    player.active = true;
    await registry.execute(sleepAction(1, true), ctx);
    advance(MIN);
    await flush();
    player.emitStatus('idle');
    expect(controller.sleepTimer.state().status).toBe('idle');
  });

  it('completes at once when nothing is playing at expiry', async () => {
    player.active = false;
    await registry.execute(sleepAction(1, true), ctx);
    advance(MIN);
    await flush();
    expect(player.calls).toEqual([]);
    expect(controller.sleepTimer.state().status).toBe('idle');
  });

  it('rejects invalid durations from a tampered action', async () => {
    expect(errorCode(await registry.execute(sleepAction(0, false), ctx))).toBe(
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    );
  });

  it('startSleepTimer() uses the configured defaults (live) or explicit values', () => {
    controller.startSleepTimer();
    expect(controller.sleepTimer.state()).toMatchObject({
      durationMs: 30 * MIN,
      finishCurrentTrack: true,
    });
    settings.media = { defaultSleepTimerMin: 45, sleepTimerFinishTrack: false };
    controller.startSleepTimer();
    expect(controller.sleepTimer.state()).toMatchObject({
      durationMs: 45 * MIN,
      finishCurrentTrack: false,
    });
    controller.startSleepTimer(5, true);
    expect(controller.sleepTimer.state()).toMatchObject({
      durationMs: 5 * MIN,
      finishCurrentTrack: true,
    });
  });
});

describe('playback control card', () => {
  const control = (command: 'toggle_pause' | 'stop' | 'next' | 'previous' | 'volume_cap_toggle') =>
    ({ type: 'modifier_playback_control', command }) as const;

  it('maps every command to the player', async () => {
    for (const command of ['toggle_pause', 'next', 'previous', 'stop'] as const) {
      expect((await registry.execute(control(command), ctx)).ok).toBe(true);
    }
    expect(player.calls).toEqual(['toggle', 'next', 'previous', 'stop']);
  });

  it('toggles the volume cap on and off', async () => {
    await registry.execute(control('volume_cap_toggle'), ctx);
    expect(player.capEnabled).toBe(false);
    await registry.execute(control('volume_cap_toggle'), ctx);
    expect(player.capEnabled).toBe(true);
  });

  it('passes player errors through', async () => {
    player.next.mockResolvedValueOnce(err(createError('ERR_MEDIA_CODEC_UNSUPPORTED')));
    expect(errorCode(await registry.execute(control('next'), ctx))).toBe(
      'ERR_MEDIA_CODEC_UNSUPPORTED',
    );
  });
});

describe('admin mode card', () => {
  const admin = { type: 'modifier_admin_mode' } as const;

  it('switches between the advanced and the simple mode', async () => {
    await registry.execute(admin, ctx);
    settings.ui.mode = 'simple';
    await registry.execute(admin, ctx);
    expect(uiModes).toEqual(['simple', 'advanced']);
  });

  it('is refused while features.enableAdminTag is off', async () => {
    settings.features.enableAdminTag = false;
    expect(errorCode(await registry.execute(admin, ctx))).toBe('ERR_ACTION_UNAVAILABLE');
    expect(uiModes).toEqual([]);
  });

  it('reports a failing mode switch', async () => {
    setUiModeResult = err(createError('ERR_STORAGE_QUOTA_EXCEEDED'));
    expect(errorCode(await registry.execute(admin, ctx))).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
  });
});

describe('feature gate for modification cards', () => {
  it('refuses sleep timer and playback control cards while features.enableModificationCards is off', async () => {
    settings.features.enableModificationCards = false;
    expect(
      errorCode(
        await registry.execute(
          { type: 'modifier_sleep_timer', durationMinutes: 5, finishCurrentTrack: false },
          ctx,
        ),
      ),
    ).toBe('ERR_ACTION_UNAVAILABLE');
    expect(
      errorCode(
        await registry.execute({ type: 'modifier_playback_control', command: 'stop' }, ctx),
      ),
    ).toBe('ERR_ACTION_UNAVAILABLE');
    expect(player.calls).toEqual([]);
    expect(controller.sleepTimer.state().status).toBe('idle');
  });

  it('does not gate the admin card with the modification-card flag', async () => {
    settings.features.enableModificationCards = false;
    expect((await registry.execute({ type: 'modifier_admin_mode' }, ctx)).ok).toBe(true);
  });
});

describe('registration', () => {
  it('reports a double registration', () => {
    expect(errorCode(controller.registerExecutors(registry))).toBe('ERR_CONFIG_SCHEMA_INVALID');
  });
});

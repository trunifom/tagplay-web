// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerEvent, PlayerSnapshot } from '../../src/adapters/media-player';
import { PlayTimeTracker, KV_PLAY_TIME } from '../../src/app/play-time-tracker';
import type { PlayTimeTrackerDeps } from '../../src/app/play-time-tracker';
import { ActionExecutorRegistry } from '../../src/domain/actions/registry';
import { createError } from '../../src/domain/errors';
import type { JsonValue } from '../../src/domain/json';
import {
  isQuietHour,
  localDateKey,
  remainingSeconds,
  restReason,
} from '../../src/domain/kids/safety';
import type { KidsSafetySettings } from '../../src/domain/kids/safety';
import { err, ok } from '../../src/domain/result';
import type { Result } from '../../src/domain/result';
import { renderKidsSettingsPanel } from '../../src/ui/advanced/kids-settings-panel';
import { feedbackFor, toneForError } from '../../src/ui/simple/scan-feedback';

const SETTINGS: KidsSafetySettings = {
  dailyLimitMinutes: 30,
  quietHoursEnabled: true,
  quietStartHour: 20,
  quietEndHour: 7,
};
const at = (hour: number, day = 10): Date => new Date(2026, 5, day, hour, 15, 0);

describe('isQuietHour', () => {
  it('handles a window inside one day', () => {
    expect(isQuietHour(13, 12, 14)).toBe(true);
    expect(isQuietHour(12, 12, 14)).toBe(true); // start is inclusive
    expect(isQuietHour(14, 12, 14)).toBe(false); // end is exclusive
    expect(isQuietHour(9, 12, 14)).toBe(false);
  });
  it('handles a window over midnight', () => {
    expect(isQuietHour(22, 20, 7)).toBe(true);
    expect(isQuietHour(3, 20, 7)).toBe(true);
    expect(isQuietHour(7, 20, 7)).toBe(false);
    expect(isQuietHour(12, 20, 7)).toBe(false);
  });
  it('treats equal hours as "no window", never as "always quiet"', () => {
    for (const hour of [0, 8, 23]) expect(isQuietHour(hour, 8, 8)).toBe(false);
  });
});

describe('restReason / remainingSeconds / localDateKey', () => {
  it('quiet hours win over the budget and only count when switched on', () => {
    expect(restReason(SETTINGS, at(21), 0)).toBe('quiet_hours');
    expect(restReason({ ...SETTINGS, quietHoursEnabled: false }, at(21), 0)).toBeNull();
    expect(restReason(SETTINGS, at(21), 99999)).toBe('quiet_hours');
  });
  it('stops exactly when the budget is used up; 0 means no limit', () => {
    expect(restReason(SETTINGS, at(12), 1799)).toBeNull();
    expect(restReason(SETTINGS, at(12), 1800)).toBe('daily_limit');
    expect(restReason({ ...SETTINGS, dailyLimitMinutes: 0 }, at(12), 999999)).toBeNull();
  });
  it('reports the remaining time, never negative', () => {
    expect(remainingSeconds(SETTINGS, 600)).toBe(1200);
    expect(remainingSeconds(SETTINGS, 5000)).toBe(0);
    expect(remainingSeconds({ ...SETTINGS, dailyLimitMinutes: 0 }, 5)).toBeNull();
  });
  it('uses the local calendar day', () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localDateKey(new Date(2026, 11, 31, 0, 0))).toBe('2026-12-31');
  });
});

describe('PlayTimeTracker', () => {
  let listener: (event: PlayerEvent) => void;
  let clock: Date;
  let nowMs: number;
  let task: (() => void) | null;
  let stored: JsonValue | null;
  let kidsMode: boolean;
  let settings: KidsSafetySettings;
  const stopPlayback = vi.fn();
  const onRest = vi.fn();
  const onIssue = vi.fn();
  const set = vi.fn<(key: string, value: JsonValue) => Promise<Result<void>>>();

  const state = (status: PlayerSnapshot['status']): PlayerEvent => ({
    type: 'state',
    snapshot: { status } as PlayerSnapshot,
  });
  const make = (patch: Partial<PlayTimeTrackerDeps> = {}) =>
    new PlayTimeTracker({
      getSettings: () => settings,
      isKidsMode: () => kidsMode,
      kv: {
        get: () => Promise.resolve(ok(stored)),
        set: (key, value) => set(key, value),
      },
      subscribe: (l) => {
        listener = l;
        return () => undefined;
      },
      stopPlayback,
      onRest,
      now: () => clock,
      nowMs: () => nowMs,
      setIntervalFn: (t) => {
        task = t;
        return 1;
      },
      clearIntervalFn: () => {
        task = null;
      },
      onIssue,
      ...patch,
    });
  const tick = (seconds: number): void => {
    nowMs += seconds * 1000;
    task?.();
  };

  beforeEach(() => {
    clock = at(12);
    nowMs = 0;
    task = null;
    stored = null;
    kidsMode = true;
    settings = { ...SETTINGS, quietHoursEnabled: false };
    stopPlayback.mockReset();
    onRest.mockReset();
    onIssue.mockReset();
    set.mockReset().mockResolvedValue(ok(undefined));
  });

  it('counts playing seconds in kids mode and stops playback when the budget is used up', async () => {
    const tracker = make();
    await tracker.init();
    listener(state('playing'));
    for (let i = 0; i < 29 * 60; i += 1) tick(1);
    expect(tracker.status()).toMatchObject({ usedSeconds: 1740, remainingSeconds: 60, rest: null });
    expect(stopPlayback).not.toHaveBeenCalled();
    for (let i = 0; i < 60; i += 1) tick(1);
    expect(stopPlayback).toHaveBeenCalledTimes(1);
    expect(onRest).toHaveBeenCalledWith('daily_limit');
    expect(tracker.status().rest).toBe('daily_limit');
    expect(task).toBeNull(); // the timer stopped
  });

  it('does not count outside kids mode and while not playing', async () => {
    const tracker = make();
    await tracker.init();
    kidsMode = false;
    listener(state('playing'));
    tick(4);
    expect(tracker.status().usedSeconds).toBe(0);
    kidsMode = true;
    listener(state('paused'));
    expect(task).toBeNull();
    tick(4);
    expect(tracker.status().usedSeconds).toBe(0);
  });

  it('does not book a very long gap as play time (frozen tab)', async () => {
    const tracker = make();
    await tracker.init();
    listener(state('playing'));
    tick(3600);
    expect(tracker.status().usedSeconds).toBe(65);
  });

  it('books a throttled background timer in full (one tick a minute while the audio keeps playing)', async () => {
    const tracker = make();
    await tracker.init();
    listener(state('playing'));
    for (let i = 0; i < 5; i += 1) tick(60);
    expect(tracker.status().usedSeconds).toBe(300);
  });

  it('flush books the time since the last tick and writes the counter at once', async () => {
    const tracker = make();
    await tracker.init();
    listener(state('playing'));
    tick(3);
    nowMs += 4000; // 4 s since the last tick, the page is being hidden
    await tracker.flush();
    expect(set).toHaveBeenLastCalledWith(KV_PLAY_TIME, { date: localDateKey(clock), seconds: 7 });
    set.mockClear();
    await tracker.flush(); // nothing new
    expect(set).not.toHaveBeenCalled();
  });

  it('flush does nothing while nothing is playing and counts nothing outside the kids mode', async () => {
    const tracker = make();
    await tracker.init();
    await tracker.flush();
    expect(set).not.toHaveBeenCalled();
    kidsMode = false;
    listener(state('playing'));
    nowMs += 4000;
    await tracker.flush();
    expect(tracker.status().usedSeconds).toBe(0);
  });

  it('a save that failed is retried with the next save, the seconds are not lost', async () => {
    const tracker = make();
    await tracker.init();
    listener(state('playing'));
    set.mockResolvedValueOnce(err(createError('ERR_STORAGE_UNAVAILABLE')));
    for (let i = 0; i < 10; i += 1) tick(1); // the 10th second triggers the failing save
    await Promise.resolve();
    await Promise.resolve();
    expect(onIssue).toHaveBeenCalledTimes(1);
    tick(1);
    await tracker.flush(); // the 10 unsaved seconds are still pending
    expect(set).toHaveBeenLastCalledWith(KV_PLAY_TIME, { date: localDateKey(clock), seconds: 11 });
  });

  it('stops playback that starts during quiet hours or with an empty budget', async () => {
    settings = SETTINGS;
    clock = at(21);
    const tracker = make();
    await tracker.init();
    listener(state('playing'));
    expect(stopPlayback).toHaveBeenCalledTimes(1);
    expect(onRest).toHaveBeenCalledWith('quiet_hours');
    expect(task).toBeNull();
    expect(tracker.restReason()).toBe('quiet_hours');
  });

  it('never stops a parent in advanced mode, even in quiet hours', async () => {
    settings = SETTINGS;
    clock = at(21);
    kidsMode = false;
    const tracker = make();
    await tracker.init();
    listener(state('playing'));
    expect(stopPlayback).not.toHaveBeenCalled();
  });

  it('keeps the counter across reloads for the same day and drops it on a new day', async () => {
    stored = { date: localDateKey(clock), seconds: 900 };
    const same = make();
    await same.init();
    expect(same.status().usedSeconds).toBe(900);

    stored = { date: '2020-01-01', seconds: 900 };
    const old = make();
    await old.init();
    expect(old.status().usedSeconds).toBe(0);

    stored = { nonsense: true };
    const broken = make();
    await broken.init();
    expect(broken.status().usedSeconds).toBe(0);
  });

  it('rolls over at midnight while the app stays open', async () => {
    const tracker = make();
    await tracker.init();
    listener(state('playing'));
    tick(4);
    expect(tracker.status().usedSeconds).toBe(4);
    clock = at(1, 11);
    expect(tracker.status().usedSeconds).toBe(0);
  });

  it('saves every few seconds and when playback stops; a failure is reported, not thrown', async () => {
    const tracker = make();
    await tracker.init();
    listener(state('playing'));
    for (let i = 0; i < 10; i += 1) tick(1);
    await Promise.resolve();
    expect(set).toHaveBeenCalledWith(KV_PLAY_TIME, { date: localDateKey(clock), seconds: 10 });
    tick(2);
    set.mockResolvedValueOnce(err(createError('ERR_STORAGE_UNAVAILABLE')));
    listener(state('paused'));
    await Promise.resolve();
    await Promise.resolve();
    expect(onIssue).toHaveBeenCalledTimes(1);
  });

  it('reports a failing load and starts at zero', async () => {
    const tracker = make({
      kv: {
        get: () => Promise.resolve(err(createError('ERR_STORAGE_UNAVAILABLE'))),
        set: () => Promise.resolve(ok(undefined)),
      },
    });
    await tracker.init();
    expect(onIssue).toHaveBeenCalledTimes(1);
    expect(tracker.status().usedSeconds).toBe(0);
  });

  it('reset gives the day back and persists it', async () => {
    const tracker = make();
    await tracker.init();
    listener(state('playing'));
    tick(5);
    expect((await tracker.reset()).ok).toBe(true);
    expect(tracker.status().usedSeconds).toBe(0);
    expect(set).toHaveBeenLastCalledWith(KV_PLAY_TIME, { date: localDateKey(clock), seconds: 0 });
    set.mockResolvedValueOnce(err(createError('ERR_STORAGE_UNAVAILABLE')));
    expect((await tracker.reset()).ok).toBe(false);
  });

  it('works with the real timer functions too', async () => {
    vi.useFakeTimers();
    try {
      const tracker = make({ setIntervalFn: undefined, clearIntervalFn: undefined });
      await tracker.init();
      listener(state('playing'));
      listener(state('playing')); // a second event must not start a second timer
      nowMs = 2000;
      await vi.advanceTimersByTimeAsync(1000);
      expect(tracker.status().usedSeconds).toBeGreaterThan(0);
      listener(state('idle'));
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('registry guards', () => {
  const audio = {
    type: 'local_audio',
    relativePath: 'a.mp3',
    fileName: 'a.mp3',
    fileSizeBytes: 1,
    mimeType: 'audio/mpeg',
    resumePlayback: true,
  } as const;
  const ctx = { tagKey: 'k', triggeredBy: 'nfc' } as const;

  it('refuses before the executor runs; the first refusal wins; null lets it pass', async () => {
    const registry = new ActionExecutorRegistry();
    const run = vi.fn(() => Promise.resolve(ok(undefined)));
    registry.register('local_audio', run);
    registry.addGuard(() => null);
    expect((await registry.execute(audio, ctx)).ok).toBe(true);
    registry.addGuard(() => createError('ERR_KIDS_QUIET_HOURS'));
    registry.addGuard(() => createError('ERR_KIDS_TIME_LIMIT'));
    run.mockClear();
    const refused = await registry.execute(audio, ctx);
    expect(refused.ok ? null : refused.error.code).toBe('ERR_KIDS_QUIET_HOURS');
    expect(run).not.toHaveBeenCalled();
  });
});

describe('kids feedback for the safety limits', () => {
  it('maps both refusals to the calm "rest" tone, never to a problem', () => {
    expect(toneForError('ERR_KIDS_QUIET_HOURS')).toBe('rest');
    expect(toneForError('ERR_KIDS_TIME_LIMIT')).toBe('rest');
    expect(toneForError('ERR_YT_BLOCKED_IN_KIDS_MODE')).toBe('blocked');
    expect(toneForError('ERR_MEDIA_FILE_NOT_FOUND')).toBe('problem');
    const outcome = {
      kind: 'error',
      error: createError('ERR_KIDS_TIME_LIMIT'),
      source: 'nfc',
    } as never;
    expect(feedbackFor(outcome)).toMatchObject({ tone: 'rest', icon: '😴', vibrate: false });
  });
});

describe('kids panel: play time', () => {
  let root: HTMLElement;
  const reset = vi.fn();
  const mount = (rest: 'quiet_hours' | 'daily_limit' | null, remaining: number | null) =>
    renderKidsSettingsPanel(root, {
      controller: {
        enterKidsMode: vi.fn(),
        setGateType: vi.fn(),
        setPin: vi.fn(),
        clearPin: vi.fn(),
      },
      getKids: () => ({
        parentalGateType: 'math_challenge',
        pinHash: null,
        blockExternalLinks: true,
        allowQuickTilesWithoutTag: true,
        lockButtonsMode: false,
        maxVolumePercent: 75,
      }),
      setKids: vi.fn(),
      playTime: {
        status: () => ({
          usedSeconds: 1500,
          limitSeconds: remaining === null ? null : 3000,
          remainingSeconds: remaining,
          rest,
        }),
        reset,
      },
    });

  beforeEach(() => {
    root = document.createElement('div');
    document.body.replaceChildren(root);
    reset.mockReset().mockResolvedValue(ok(undefined));
  });

  it("shows today's play time with the time left and resets it on request", async () => {
    mount(null, 900);
    expect(root.textContent).toContain('Heute 25 min gespielt. Noch 15 min übrig.');
    const button = [...root.querySelectorAll('button')].find(
      (b) => b.textContent === 'Spielzeit zurücksetzen',
    );
    button?.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(reset).toHaveBeenCalledTimes(1);
    expect(root.textContent).toContain('zurückgesetzt');
  });

  it('explains quiet hours, a used-up budget and the missing limit', () => {
    mount('quiet_hours', null);
    expect(root.textContent).toContain('Kein Tageslimit');
    expect(root.textContent).toContain('Ruhezeit');
    root.replaceChildren();
    mount('daily_limit', 0);
    expect(root.textContent).toContain('Tageslimit ist erreicht');
  });
});

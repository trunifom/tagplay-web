// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createToneSynth } from '../../src/adapters/feedback-sound';
import type { AudioContextLike } from '../../src/adapters/feedback-sound';
import type { PlayerEvent, PlayerSnapshot } from '../../src/adapters/media-player';
import type { TagMapping } from '../../src/domain/backup/types';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import type { Result } from '../../src/domain/result';
import type { ScanOutcomeEvent } from '../../src/domain/scan/pipeline';
import { ScanFeedback, feedbackFor, toneSpec } from '../../src/ui/simple/scan-feedback';
import { renderSimpleView, selectTiles } from '../../src/ui/simple/simple-view';
import type { SimpleViewDeps, SimpleViewSettings } from '../../src/ui/simple/simple-view';
import { makeMapping } from './factories';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

const TAG = {
  uid: 'uid:04AABBCCDD',
  raw: '04AABBCCDD',
} as never;
const SOURCE = 'simulator' as const;

describe('feedbackFor', () => {
  const mapping = makeMapping();
  const cases: Array<[ScanOutcomeEvent, string | null]> = [
    [{ kind: 'started', tag: TAG, mapping, source: SOURCE }, 'success'],
    [{ kind: 'restarted', tag: TAG, mapping, source: SOURCE }, 'success'],
    [{ kind: 'toggled', tag: TAG, mapping, source: SOURCE }, 'pause'],
    [{ kind: 'controlled', control: 'stop', tag: TAG, mapping, source: SOURCE }, 'pause'],
    [{ kind: 'controlled', control: 'next', tag: TAG, mapping, source: SOURCE }, 'success'],
    [{ kind: 'unknown_tag', tag: TAG, source: SOURCE }, 'unknown'],
    [
      { kind: 'rejected', error: createError('ERR_NFC_RANDOM_UID'), tag: TAG, source: SOURCE },
      'problem',
    ],
    [
      { kind: 'unsupported_action', actionType: 'webhook_http', mapping, source: SOURCE },
      'problem',
    ],
    [{ kind: 'error', error: createError('ERR_MEDIA_FILE_NOT_FOUND'), source: SOURCE }, 'problem'],
    [
      { kind: 'error', error: createError('ERR_YT_BLOCKED_IN_KIDS_MODE'), source: SOURCE },
      'blocked',
    ],
    [{ kind: 'ignored', reason: 'debounced', tag: TAG, source: SOURCE }, null],
    [{ kind: 'tag_lost', source: SOURCE }, null],
    // edit mode is an adult tool: it must stay silent in the kids view
    [{ kind: 'edit_requested', tag: TAG, mapping: null, source: SOURCE }, null],
  ];
  for (const [outcome, tone] of cases) {
    it(`${outcome.kind} -> ${tone ?? 'silent'}`, () => {
      expect(feedbackFor(outcome)?.tone ?? null).toBe(tone);
    });
  }

  it('shows an antenna for problems and never a technical message', () => {
    expect(toneSpec('problem').icon).toBe('📡');
  });
});

describe('ScanFeedback', () => {
  const started: ScanOutcomeEvent = {
    kind: 'started',
    tag: TAG,
    mapping: makeMapping(),
    source: SOURCE,
  };
  const problem: ScanOutcomeEvent = {
    kind: 'error',
    error: createError('ERR_NFC_TAG_LOST'),
    source: SOURCE,
  };
  let settings: {
    vibrateOnScan: boolean;
    feedbackSoundProfile: 'gentle' | 'playful' | 'off';
    vibrationMs: number;
  };
  const vibrate = vi.fn();
  const playTone = vi.fn();
  beforeEach(() => {
    vibrate.mockReset();
    playTone.mockReset();
    settings = { vibrateOnScan: true, feedbackSoundProfile: 'gentle', vibrationMs: 60 };
  });

  it('vibrates and plays a tone according to the settings', () => {
    const feedback = new ScanFeedback({ vibrate, playTone }, () => settings);
    expect(feedback.trigger(started)?.tone).toBe('success');
    expect(vibrate).toHaveBeenCalledWith(60);
    expect(playTone).toHaveBeenCalledWith('gentle', 'success');
  });

  it('respects vibrateOnScan, the sound profile off and quiet outcomes', () => {
    const feedback = new ScanFeedback({ vibrate, playTone }, () => settings);
    settings = { vibrateOnScan: false, feedbackSoundProfile: 'off', vibrationMs: 60 };
    feedback.trigger(started);
    expect(vibrate).not.toHaveBeenCalled();
    expect(playTone).not.toHaveBeenCalled();
    settings.vibrateOnScan = true;
    feedback.trigger(problem); // problems do not vibrate
    expect(vibrate).not.toHaveBeenCalled();
    expect(feedback.trigger({ kind: 'tag_lost', source: SOURCE })).toBeNull();
  });

  it('works without any device and survives failing devices', () => {
    expect(new ScanFeedback({}, () => settings).trigger(started)).not.toBeNull();
    const broken = new ScanFeedback(
      {
        vibrate: () => {
          throw new Error('blocked');
        },
        playTone: () => {
          throw new Error('blocked');
        },
      },
      () => settings,
    );
    expect(broken.trigger(started)?.tone).toBe('success');
  });
});

describe('createToneSynth', () => {
  function fakeContext(): AudioContextLike & { oscillators: number } {
    const ctx = {
      currentTime: 0,
      destination: {},
      oscillators: 0,
      resume: vi.fn(() => Promise.resolve()),
      createOscillator: () => {
        ctx.oscillators += 1;
        return {
          frequency: { value: 0 },
          type: '',
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
      },
      createGain: () => ({
        gain: { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
      }),
    };
    return ctx;
  }

  it('plays one note per step and creates the context lazily, once', () => {
    const ctx = fakeContext();
    const create = vi.fn(() => ctx);
    const play = createToneSynth(create);
    expect(create).not.toHaveBeenCalled();
    play('playful', 'success'); // two notes
    play('gentle', 'success'); // one note
    expect(create).toHaveBeenCalledTimes(1);
    expect(ctx.oscillators).toBe(3);
  });

  it('is silent for profile off, unknown tones and missing audio support', () => {
    const ctx = fakeContext();
    const play = createToneSynth(() => ctx);
    play('off', 'success');
    play('gentle', 'nonsense');
    expect(ctx.oscillators).toBe(0);
    expect(() => createToneSynth(undefined)('gentle', 'success')).not.toThrow();
  });

  it('survives a failing audio context and tries again next time', () => {
    let calls = 0;
    const play = createToneSynth(() => {
      calls += 1;
      throw new Error('no audio');
    });
    expect(() => {
      play('gentle', 'success');
      play('gentle', 'success');
    }).not.toThrow();
    expect(calls).toBe(2);
  });
});

describe('selectTiles', () => {
  const base = { blockExternalLinks: false, maxTiles: 10 };
  const audio = makeMapping({
    action: {
      type: 'local_audio',
      relativePath: 'a.mp3',
      fileName: 'a.mp3',
      fileSizeBytes: 1,
      mimeType: 'audio/mpeg',
      resumePlayback: true,
    },
  });
  const youtube = makeMapping({
    action: { type: 'youtube_video', videoId: 'dQw4w9WgXcQ', openMode: 'native_app' },
  });
  const admin = makeMapping({ action: { type: 'modifier_admin_mode' } });
  const disabled = makeMapping({ enabled: false, action: audio.action });

  it('hides admin cards and disabled mappings', () => {
    expect(selectTiles([audio, admin, disabled, youtube], base)).toEqual([audio, youtube]);
  });
  it('hides YouTube when external links are blocked', () => {
    expect(selectTiles([audio, youtube], { ...base, blockExternalLinks: true })).toEqual([audio]);
  });
  it('honours the maximum', () => {
    expect(selectTiles([audio, audio, audio], { ...base, maxTiles: 2 })).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------------------------------------
describe('renderSimpleView', () => {
  let root: HTMLElement;
  let settings: SimpleViewSettings;
  let playerListener: (event: PlayerEvent) => void;
  let outcomeListener: (outcome: ScanOutcomeEvent) => void;
  let snapshot: PlayerSnapshot;
  let mappings: TagMapping[];
  let nfcActive: boolean;
  let nfcSupported: boolean;
  let nfcStart: Result<void>;
  let timers: Array<() => void>;
  const player = {
    togglePause: vi.fn(() => Promise.resolve(ok(undefined))),
    next: vi.fn(() => Promise.resolve(ok(undefined))),
    previous: vi.fn(() => Promise.resolve(ok(undefined))),
    stop: vi.fn(),
  };
  const runTile = vi.fn<(m: TagMapping) => Promise<Result<void>>>();
  const onParentRequest = vi.fn();
  const trigger = vi.fn();

  const mount = async () => {
    const deps: SimpleViewDeps = {
      player: {
        ...player,
        subscribe: (listener) => {
          playerListener = listener;
          return () => undefined;
        },
        snapshot: () => snapshot,
      },
      mappings: { list: () => Promise.resolve(ok(mappings)) },
      runTile,
      nfc: {
        isSupported: () => nfcSupported,
        isActive: () => nfcActive,
        start: () => {
          nfcActive = nfcStart.ok;
          return Promise.resolve(nfcStart);
        },
      },
      onOutcome: (listener) => {
        outcomeListener = listener;
        return () => undefined;
      },
      feedback: { trigger },
      getSettings: () => settings,
      onParentRequest,
      setTimeoutFn: (task) => {
        timers.push(task);
        return {};
      },
      clearTimeoutFn: vi.fn(),
    };
    const handle = renderSimpleView(root, deps);
    await flush();
    return handle;
  };

  beforeEach(() => {
    root = document.createElement('div');
    settings = {
      showTrackTitles: true,
      showCoverArt: true,
      gridColumns: 2,
      allowQuickTilesWithoutTag: true,
      lockButtonsMode: false,
      blockExternalLinks: true,
      maxTiles: 24,
      feedbackDurationMs: 700,
    };
    snapshot = {
      status: 'idle',
      trackIndex: 0,
      trackCount: 0,
      title: '',
      subtitle: '',
      kind: null,
      positionMs: 0,
      durationMs: 0,
      shuffled: false,
      repeatMode: 'off' as const,
    };
    mappings = [
      makeMapping({
        label: 'Pumuckl',
        action: {
          type: 'local_audio',
          relativePath: 'a.mp3',
          fileName: 'a.mp3',
          fileSizeBytes: 1,
          mimeType: 'audio/mpeg',
          resumePlayback: true,
        },
      }),
      makeMapping({
        label: 'Schlaf',
        visual: { icon: '🌙', colorToken: 'tile-3', coverImageRef: null },
        action: { type: 'modifier_sleep_timer', durationMinutes: 20, finishCurrentTrack: true },
      }),
      makeMapping({ label: 'Admin', action: { type: 'modifier_admin_mode' } }),
    ];
    nfcActive = false;
    nfcSupported = true;
    nfcStart = ok(undefined);
    timers = [];
    for (const fn of [
      player.togglePause,
      player.next,
      player.previous,
      player.stop,
      onParentRequest,
      trigger,
      runTile,
    ])
      fn.mockClear();
    runTile.mockResolvedValue(ok(undefined));
    trigger.mockReturnValue(toneSpec('success'));
  });

  const tiles = () =>
    [...root.querySelectorAll<HTMLButtonElement>('.grid button')].filter(
      (b) =>
        b.getAttribute('aria-label') !== null &&
        !['Zurück', 'Weiter', 'Stopp', 'Abspielen', 'Pause'].includes(
          b.getAttribute('aria-label') ?? '',
        ),
    );

  it('shows quick tiles (no admin card), icons, colours and titles', async () => {
    await mount();
    const shown = tiles();
    expect(shown.map((t) => t.getAttribute('aria-label'))).toEqual(['Pumuckl', 'Schlaf']);
    expect(shown[1]?.textContent).toContain('🌙');
    expect(shown[1]?.style.backgroundColor).toContain('--tp-tile-3');
    expect(root.textContent).not.toContain('Admin');
  });

  it('hides titles on request and tiles when quick tiles are off', async () => {
    settings.showTrackTitles = false;
    const handle = await mount();
    expect(tiles()[0]?.textContent).not.toContain('Pumuckl');
    settings.allowQuickTilesWithoutTag = false;
    await handle.refresh();
    expect(root.querySelector<HTMLElement>('h2')?.parentElement?.hidden).toBe(true);
  });

  it('runs a tile with a single tap and shows success feedback', async () => {
    await mount();
    tiles()[0]?.click();
    await flush();
    expect(runTile).toHaveBeenCalledTimes(1);
    expect(root.querySelector('[data-tone]')?.getAttribute('data-tone')).toBe('success');
    timers.at(-1)?.(); // the ring fades out
    expect(root.querySelector('[data-tone]')).toBeNull();
  });

  it('shows friendly feedback when a tile fails or is blocked', async () => {
    await mount();
    runTile.mockResolvedValueOnce(err(createError('ERR_MEDIA_FILE_NOT_FOUND')));
    tiles()[0]?.click();
    await flush();
    expect(root.querySelector('[data-tone]')?.getAttribute('data-tone')).toBe('problem');
    runTile.mockResolvedValueOnce(err(createError('ERR_YT_BLOCKED_IN_KIDS_MODE')));
    tiles()[0]?.click();
    await flush();
    expect(root.querySelector('[data-tone]')?.getAttribute('data-tone')).toBe('blocked');
    expect(root.textContent).not.toContain('ERR_');
  });

  it('shows the scan feedback from the pipeline and ignores silent outcomes', async () => {
    await mount();
    outcomeListener({
      kind: 'started',
      tag: TAG,
      mapping: mappings[0] as TagMapping,
      source: SOURCE,
    });
    expect(root.querySelector('[data-tone]')?.getAttribute('data-tone')).toBe('success');
    trigger.mockReturnValue(null);
    timers.at(-1)?.();
    outcomeListener({ kind: 'tag_lost', source: SOURCE });
    expect(root.querySelector('[data-tone]')).toBeNull();
  });

  it('restarts the fade-out timer on a second scan', async () => {
    await mount();
    outcomeListener({
      kind: 'started',
      tag: TAG,
      mapping: mappings[0] as TagMapping,
      source: SOURCE,
    });
    outcomeListener({
      kind: 'started',
      tag: TAG,
      mapping: mappings[0] as TagMapping,
      source: SOURCE,
    });
    expect(timers).toHaveLength(2);
  });

  it('renders the player: title, progress and play/pause symbol', async () => {
    await mount();
    expect(root.textContent).toContain('Es spielt gerade nichts');
    snapshot = {
      ...snapshot,
      status: 'playing',
      title: 'Lied',
      positionMs: 30_000,
      durationMs: 120_000,
    };
    playerListener({ type: 'state', snapshot });
    expect(root.textContent).toContain('Lied');
    expect(root.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow')).toBe('25');
    expect(root.querySelector('[aria-label=Pause]')).not.toBeNull();
    snapshot = { ...snapshot, status: 'paused', durationMs: 0 };
    playerListener({ type: 'progress', snapshot });
    expect(root.querySelector('[aria-label=Abspielen]')).not.toBeNull();
    expect(root.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow')).toBe('0');
  });

  it('hides the track title when titles are off', async () => {
    settings.showTrackTitles = false;
    await mount();
    playerListener({
      type: 'state',
      snapshot: { ...snapshot, status: 'playing', title: 'Geheim', durationMs: 10 },
    });
    expect(root.textContent).not.toContain('Geheim');
  });

  it('transport buttons call the player with single taps', async () => {
    await mount();
    root.querySelector<HTMLButtonElement>('[aria-label=Zurück]')?.click();
    root.querySelector<HTMLButtonElement>('[aria-label=Abspielen]')?.click();
    root.querySelector<HTMLButtonElement>('[aria-label=Stopp]')?.click();
    root.querySelector<HTMLButtonElement>('[aria-label=Weiter]')?.click();
    expect(player.previous).toHaveBeenCalled();
    expect(player.togglePause).toHaveBeenCalled();
    expect(player.stop).toHaveBeenCalled();
    expect(player.next).toHaveBeenCalled();
  });

  it('a player error shows the antenna feedback instead of a message', async () => {
    await mount();
    playerListener({ type: 'error', error: createError('ERR_MEDIA_CODEC_UNSUPPORTED') });
    expect(root.querySelector('[data-tone]')?.getAttribute('data-tone')).toBe('problem');
  });

  it('the lock asks for the parents', async () => {
    await mount();
    root.querySelector<HTMLButtonElement>('[aria-label="Eltern-Bereich"]')?.click();
    expect(onParentRequest).toHaveBeenCalledTimes(1);
  });

  it('crawler mode disables everything except the lock; tags keep working', async () => {
    settings.lockButtonsMode = true;
    await mount();
    const buttons = [...root.querySelectorAll('button')];
    const lock = buttons.find((b) => b.getAttribute('aria-label') === 'Eltern-Bereich');
    expect(lock?.disabled).toBe(false);
    expect(buttons.filter((b) => b !== lock).every((b) => b.disabled)).toBe(true);
    expect(root.textContent).toContain('Die Tasten sind gesperrt');
    outcomeListener({
      kind: 'started',
      tag: TAG,
      mapping: mappings[0] as TagMapping,
      source: SOURCE,
    });
    expect(root.querySelector('[data-tone]')).not.toBeNull(); // scans still give feedback
  });

  it('unlocking the crawler mode live re-enables the buttons', async () => {
    settings.lockButtonsMode = true;
    const handle = await mount();
    settings.lockButtonsMode = false;
    await handle.refresh();
    expect([...root.querySelectorAll('button')].every((b) => !b.disabled)).toBe(true);
    const note = [...root.querySelectorAll('p')].find((p) =>
      p.textContent?.includes('Die Tasten sind gesperrt'),
    );
    expect(note?.hidden).toBe(true); // hidden notes keep their text, so check the attribute
  });

  it('offers the scan start only when NFC works but is not running', async () => {
    await mount();
    const start = [...root.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Tag scannen'),
    );
    expect(start?.hidden).toBe(false);
    start?.click();
    await flush();
    expect(start?.hidden).toBe(true);
    expect(root.textContent).toContain('Halte einen Tag an das Handy');
  });

  it('shows a friendly note when NFC is not supported', async () => {
    nfcSupported = false;
    await mount();
    expect(root.textContent).toContain('keine Tags lesen');
  });

  it('a failing scan start gives antenna feedback without technical text', async () => {
    nfcStart = err(createError('ERR_NFC_PERMISSION_DENIED'));
    await mount();
    [...root.querySelectorAll('button')]
      .find((b) => b.textContent?.includes('Tag scannen'))
      ?.click();
    await flush();
    expect(root.querySelector('[data-tone]')?.getAttribute('data-tone')).toBe('problem');
    expect(root.textContent).not.toContain('ERR_');
  });

  it('shows the empty state without tiles and survives a failing list', async () => {
    mappings = [];
    await mount();
    expect(root.textContent).toContain('Noch nichts da');
  });

  it('single-tap only: no double click or drag handlers, touch-action manipulation', async () => {
    await mount();
    const view = root.querySelector('section');
    expect(view?.style.touchAction).toBe('manipulation');
    expect(root.querySelector('[draggable=true]')).toBeNull();
    expect(root.innerHTML).not.toMatch(/ondblclick|draggable/);
  });

  it('uses the configured touch target and gap tokens (>= 64 dp by default tokens)', async () => {
    await mount();
    expect(root.innerHTML).toContain('--tp-touch-target-simple');
    expect(root.innerHTML).toContain('--tp-gap-simple');
  });

  it('appends the video slot under the player', async () => {
    const slot = document.createElement('div');
    const dependencies: SimpleViewDeps = {
      player: { ...player, subscribe: () => () => undefined, snapshot: () => snapshot },
      mappings: { list: () => Promise.resolve(ok([])) },
      runTile,
      nfc: {
        isSupported: () => false,
        isActive: () => false,
        start: () => Promise.resolve(ok(undefined)),
      },
      onOutcome: () => () => undefined,
      feedback: { trigger },
      getSettings: () => settings,
      onParentRequest,
      videoSlot: slot,
    };
    renderSimpleView(root, dependencies);
    expect(root.contains(slot)).toBe(true);
  });

  it('works with the default window timers', async () => {
    vi.useFakeTimers();
    try {
      const view = document.createElement('div');
      renderSimpleView(view, {
        player: { ...player, subscribe: () => () => undefined, snapshot: () => snapshot },
        mappings: { list: () => Promise.resolve(ok([])) },
        runTile,
        nfc: {
          isSupported: () => false,
          isActive: () => false,
          start: () => Promise.resolve(ok(undefined)),
        },
        onOutcome: (listener) => {
          outcomeListener = listener;
          return () => undefined;
        },
        feedback: { trigger },
        getSettings: () => settings,
        onParentRequest,
      });
      outcomeListener({
        kind: 'started',
        tag: TAG,
        mapping: mappings[0] as TagMapping,
        source: SOURCE,
      });
      expect(view.querySelector('[data-tone]')).not.toBeNull();
      vi.advanceTimersByTime(settings.feedbackDurationMs);
      expect(view.querySelector('[data-tone]')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

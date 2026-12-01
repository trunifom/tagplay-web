import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaSessionAdapter } from '../../src/adapters/media-session-adapter';
import type {
  MediaSessionDeps,
  MediaSessionLike,
  MediaSessionSettings,
  SessionPlayer,
} from '../../src/adapters/media-session-adapter';
import type { PlayerEvent, PlayerSnapshot } from '../../src/adapters/media-player';
import type { TagPlayError } from '../../src/domain/errors';

type Handler = (details: { seekOffset?: number; seekTime?: number }) => void;

class FakeSession implements MediaSessionLike {
  metadata: unknown = null;
  playbackState: 'none' | 'paused' | 'playing' = 'none';
  handlers = new Map<string, Handler | null>();
  positions: Array<{ duration: number; position: number; playbackRate: number }> = [];
  failAction: string | null = null;
  failPosition = false;

  setActionHandler(action: string, handler: Handler | null): void {
    if (this.failAction === action) throw new TypeError(`unsupported action ${action}`);
    this.handlers.set(action, handler);
  }
  setPositionState(state?: { duration: number; position: number; playbackRate: number }): void {
    if (this.failPosition) throw new TypeError('invalid position state');
    if (state !== undefined) this.positions.push(state);
  }
  call(action: string, details: { seekOffset?: number; seekTime?: number } = {}): void {
    this.handlers.get(action)?.(details);
  }
}

class FakePlayer implements SessionPlayer {
  listener: ((event: PlayerEvent) => void) | null = null;
  calls: string[] = [];
  unsubscribed = 0;
  subscribe(listener: (event: PlayerEvent) => void): () => void {
    this.listener = listener;
    return () => {
      this.unsubscribed += 1;
      this.listener = null;
    };
  }
  play = vi.fn(async () => {
    this.calls.push('play');
  });
  pause = vi.fn(async () => {
    this.calls.push('pause');
  });
  stop = vi.fn(() => {
    this.calls.push('stop');
  });
  next = vi.fn(async () => {
    this.calls.push('next');
  });
  previous = vi.fn(async () => {
    this.calls.push('previous');
  });
  seekBy = vi.fn((s: number) => {
    this.calls.push(`seekBy:${s}`);
  });
  seekTo = vi.fn((ms: number) => {
    this.calls.push(`seekTo:${ms}`);
  });
  emit(event: PlayerEvent): void {
    this.listener?.(event);
  }
}

const snap = (overrides: Partial<PlayerSnapshot> = {}): PlayerSnapshot => ({
  status: 'playing',
  trackIndex: 0,
  trackCount: 3,
  title: 'Folge 1',
  subtitle: 'Pumuckl',
  kind: 'audio',
  positionMs: 30_000,
  durationMs: 600_000,
  shuffled: false,
  repeatMode: 'off',
  ...overrides,
});

let session: FakeSession;
let player: FakePlayer;
let settings: MediaSessionSettings;
let issues: TagPlayError[];
let adapter: MediaSessionAdapter;

const build = (overrides: Partial<MediaSessionDeps> = {}): MediaSessionAdapter =>
  new MediaSessionAdapter({
    mediaSession: session,
    createMetadata: (init) => ({ ...init, kind: 'MediaMetadata' }),
    getSettings: () => settings,
    onIssue: (issue) => issues.push(issue),
    ...overrides,
  });

beforeEach(() => {
  session = new FakeSession();
  player = new FakePlayer();
  settings = { seekStepSeconds: 15, positionStateMinDurationSec: 5 };
  issues = [];
  adapter = build();
  adapter.attach(player);
});

describe('MediaSessionAdapter: action handlers', () => {
  it('registers every transport action', () => {
    expect([...session.handlers.keys()].sort()).toEqual(
      [
        'nexttrack',
        'pause',
        'play',
        'previoustrack',
        'seekbackward',
        'seekforward',
        'seekto',
        'stop',
      ].sort(),
    );
  });

  it('routes lock-screen buttons to the player', () => {
    session.call('play');
    session.call('pause');
    session.call('stop');
    session.call('nexttrack');
    session.call('previoustrack');
    expect(player.calls).toEqual(['play', 'pause', 'stop', 'next', 'previous']);
  });

  it('seeks by the configured step (read live) unless the system supplies an offset', () => {
    session.call('seekforward');
    session.call('seekbackward');
    settings.seekStepSeconds = 30;
    session.call('seekforward');
    session.call('seekbackward', { seekOffset: 5 });
    session.call('seekforward', { seekOffset: 7 });
    expect(player.calls).toEqual(['seekBy:15', 'seekBy:-15', 'seekBy:30', 'seekBy:-5', 'seekBy:7']);
  });

  it('seekto converts seconds to milliseconds and ignores a missing time', () => {
    session.call('seekto', { seekTime: 12.5 });
    session.call('seekto', {});
    expect(player.calls).toEqual(['seekTo:12500']);
  });

  it('reports actions the browser does not know (older Chrome) and keeps registering the rest', () => {
    const other = new FakeSession();
    other.failAction = 'seekto';
    build({ mediaSession: other }).attach(new FakePlayer());
    expect(issues).toHaveLength(1);
    expect(issues[0]?.technicalDetail).toContain('seekto');
    expect(other.handlers.has('nexttrack')).toBe(true);
  });
});

describe('MediaSessionAdapter: metadata and state', () => {
  it('shows the title and reflects the playback state', () => {
    player.emit({ type: 'state', snapshot: snap() });
    expect(session.metadata).toEqual({
      title: 'Folge 1',
      artist: 'Pumuckl',
      album: 'Pumuckl',
      kind: 'MediaMetadata',
    });
    expect(session.playbackState).toBe('playing');
    player.emit({ type: 'state', snapshot: snap({ status: 'paused' }) });
    expect(session.playbackState).toBe('paused');
    player.emit({ type: 'state', snapshot: snap({ status: 'idle', title: '' }) });
    expect(session.playbackState).toBe('none');
  });

  it('only rebuilds the metadata when the track changes', () => {
    const created: unknown[] = [];
    const counting = build({
      createMetadata: (init) => {
        created.push(init);
        return init;
      },
    });
    counting.attach(player);
    player.emit({ type: 'state', snapshot: snap() });
    player.emit({ type: 'state', snapshot: snap({ status: 'paused' }) });
    player.emit({ type: 'state', snapshot: snap({ trackIndex: 1, title: 'Folge 2' }) });
    expect(created).toHaveLength(2);
  });

  it('does not set metadata without a title or without MediaMetadata support', () => {
    player.emit({ type: 'state', snapshot: snap({ title: '' }) });
    expect(session.metadata).toBeNull();
    const plain = build({ createMetadata: undefined });
    plain.attach(player);
    player.emit({ type: 'state', snapshot: snap() });
    expect(session.metadata).toBeNull();
  });

  it('ignores player error events (the UI shows those)', () => {
    player.emit({ type: 'error', error: { code: 'ERR_MEDIA_CODEC_UNSUPPORTED' } as TagPlayError });
    expect(session.playbackState).toBe('none');
  });
});

describe('MediaSessionAdapter: position state', () => {
  it('publishes position and duration on progress events', () => {
    player.emit({ type: 'progress', snapshot: snap({ positionMs: 90_500 }) });
    expect(session.positions).toEqual([{ duration: 600, position: 90.5, playbackRate: 1 }]);
  });

  it('skips media shorter than pwa.media.positionStateMinDurationSec (live setting)', () => {
    player.emit({ type: 'progress', snapshot: snap({ durationMs: 4_000, positionMs: 1000 }) });
    expect(session.positions).toEqual([]);
    settings.positionStateMinDurationSec = 3;
    player.emit({ type: 'progress', snapshot: snap({ durationMs: 4_000, positionMs: 1000 }) });
    expect(session.positions).toHaveLength(1);
  });

  it('skips invalid values (unknown duration, position beyond the end)', () => {
    player.emit({ type: 'progress', snapshot: snap({ durationMs: 0 }) });
    player.emit({ type: 'progress', snapshot: snap({ durationMs: Number.NaN }) });
    player.emit({ type: 'progress', snapshot: snap({ positionMs: 700_000 }) });
    player.emit({ type: 'progress', snapshot: snap({ positionMs: -1 }) });
    expect(session.positions).toEqual([]);
  });

  it('survives browsers without setPositionState', () => {
    const noPosition = new FakeSession();
    (noPosition as { setPositionState?: unknown }).setPositionState = undefined;
    const a = build({ mediaSession: noPosition });
    const p = new FakePlayer();
    a.attach(p);
    expect(() => p.emit({ type: 'progress', snapshot: snap() })).not.toThrow();
  });

  it('reports a rejected position state instead of throwing', () => {
    session.failPosition = true;
    expect(() => player.emit({ type: 'progress', snapshot: snap() })).not.toThrow();
    expect(issues[0]?.technicalDetail).toContain('position state');
  });

  it('also updates the position on state events', () => {
    player.emit({ type: 'state', snapshot: snap({ positionMs: 1000 }) });
    expect(session.positions).toHaveLength(1);
  });
});

describe('MediaSessionAdapter: lifecycle', () => {
  it('detach() clears handlers, metadata and state and unsubscribes from the player', () => {
    player.emit({ type: 'state', snapshot: snap() });
    adapter.detach();
    expect([...session.handlers.values()].every((h) => h === null)).toBe(true);
    expect(session.metadata).toBeNull();
    expect(session.playbackState).toBe('none');
    expect(player.unsubscribed).toBe(1);
    player.emit({ type: 'state', snapshot: snap() }); // no longer connected
    expect(session.playbackState).toBe('none');
  });

  it('re-attaching replaces the previous binding', () => {
    const second = new FakePlayer();
    adapter.attach(second);
    expect(player.unsubscribed).toBe(1);
    session.call('play');
    expect(second.calls).toEqual(['play']);
    expect(player.calls).toEqual([]);
  });

  it('detaching a never-attached adapter is harmless', () => {
    expect(() => build().detach()).not.toThrow();
  });

  it('is a complete no-op in browsers without the Media Session API', () => {
    const unsupported = build({ mediaSession: undefined });
    expect(unsupported.isSupported()).toBe(false);
    expect(adapter.isSupported()).toBe(true);
    const p = new FakePlayer();
    expect(() => {
      unsupported.attach(p);
      unsupported.detach();
    }).not.toThrow();
    expect(p.listener).toBeNull();
  });

  it('works without an onIssue hook', () => {
    const quiet = new FakeSession();
    quiet.failAction = 'play';
    quiet.failPosition = true;
    const a = build({ mediaSession: quiet, onIssue: undefined });
    const p = new FakePlayer();
    expect(() => {
      a.attach(p);
      p.emit({ type: 'progress', snapshot: snap() });
    }).not.toThrow();
  });
});

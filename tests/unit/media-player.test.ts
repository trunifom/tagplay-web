import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaPlayer } from '../../src/adapters/media-player';
import type {
  MediaElementLike,
  PlayerEvent,
  PlayerSettings,
  PlayerTrack,
  PositionReport,
} from '../../src/adapters/media-player';
import { createError } from '../../src/domain/errors';
import type { TagPlayError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import { errorCode, unwrap } from './db-helper';

/** A scriptable HTMLMediaElement: tests decide when metadata arrives, when it plays, when it ends. */
class FakeMedia implements MediaElementLike {
  src = '';
  currentTime = 0;
  duration = Number.NaN;
  volume = 1;
  paused = true;
  error: { code: number } | null = null;
  playing = false;
  playCalls = 0;
  loadCalls = 0;
  removed: string[] = [];
  playResult: () => Promise<void> = () => Promise.resolve();
  private readonly listeners = new Map<string, Set<() => void>>();

  play(): Promise<void> {
    this.playCalls += 1;
    return this.playResult();
  }
  pause(): void {
    if (this.playing) {
      this.playing = false;
      this.paused = true;
      this.emit('pause');
    }
  }
  load(): void {
    this.loadCalls += 1;
  }
  removeAttribute(name: string): void {
    this.removed.push(name);
  }
  addEventListener(type: string, listener: () => void): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)?.add(listener);
  }
  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }
  listenerCount(): number {
    return [...this.listeners.values()].reduce((sum, set) => sum + set.size, 0);
  }
  emit(type: string): void {
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener();
  }
  /** Simulates the end of a track: browsers fire 'pause' first, then 'ended'. */
  end(): void {
    this.playing = false;
    this.paused = true;
    this.emit('pause');
    this.emit('ended');
  }
  /** Simulates the browser: metadata known, playback running. */
  startPlaying(durationSeconds = 100): void {
    this.duration = durationSeconds;
    this.emit('loadedmetadata');
    this.playing = true;
    this.paused = false;
    this.emit('playing');
  }
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
};

const track = (
  title: string,
  options: { fail?: TagPlayError; size?: number; kind?: 'audio' | 'video' } = {},
): PlayerTrack => ({
  title,
  subtitle: 'Album',
  kind: options.kind ?? 'audio',
  loadFile: async () =>
    options.fail === undefined
      ? ok(new File([new Uint8Array(options.size ?? 4)], `${title}.mp3`))
      : err(options.fail),
});

let element: FakeMedia;
let settings: PlayerSettings;
let positions: PositionReport[];
let events: PlayerEvent[];
let issues: TagPlayError[];
let urls: { created: string[]; revoked: string[] };
let intervals: Array<{ task: () => void; ms: number; handle: number; cleared: boolean }>;
let player: MediaPlayer;

beforeEach(() => {
  element = new FakeMedia();
  settings = { seekStepSeconds: 15, resumeSaveIntervalSec: 10, maxVolumePercent: 75 };
  positions = [];
  events = [];
  issues = [];
  urls = { created: [], revoked: [] };
  intervals = [];
  player = new MediaPlayer({
    element,
    url: {
      createObjectURL: () => {
        const url = `blob:track-${urls.created.length + 1}`;
        urls.created.push(url);
        return url;
      },
      revokeObjectURL: (url) => urls.revoked.push(url),
    },
    getSettings: () => settings,
    onPosition: (report) => positions.push(report),
    setIntervalFn: (task, ms) => {
      const entry = { task, ms, handle: intervals.length + 1, cleared: false };
      intervals.push(entry);
      return entry.handle;
    },
    clearIntervalFn: (handle) => {
      const entry = intervals.find((i) => i.handle === handle);
      if (entry !== undefined) entry.cleared = true;
    },
    onIssue: (issue) => issues.push(issue),
  });
  player.subscribe((event) => events.push(event));
});

/** Plays the queue until the track at `index` is the running one (the fake element needs "playing" each time). */
async function playThrough(count: number): Promise<void> {
  for (let i = 0; i < count; i += 1) {
    element.startPlaying(100);
    element.end();
    await flush();
  }
}

describe('MediaPlayer: repeat mode', () => {
  it('stops after the last track by default (repeat off)', async () => {
    await player.playQueue([track('A'), track('B')]);
    await playThrough(2);
    expect(player.snapshot().status).toBe('ended');
    expect(player.snapshot().repeatMode).toBe('off');
  });

  it('"one" plays the same track again without reloading the file', async () => {
    settings.repeatMode = 'one';
    await player.playQueue([track('A'), track('B')]);
    element.startPlaying(100);
    element.currentTime = 99;
    element.end();
    await flush();
    expect(element.currentTime).toBe(0);
    expect(element.playCalls).toBe(2); // the first start and the repeat
    expect(urls.created).toHaveLength(1); // same file, no reload
    expect(player.snapshot().trackIndex).toBe(0);
    // ... again and again
    element.startPlaying(100);
    element.end();
    await flush();
    expect(element.playCalls).toBe(3);
    expect(player.snapshot().trackIndex).toBe(0);
  });

  it('"all" continues with the next track and starts the queue over after the last one', async () => {
    settings.repeatMode = 'all';
    await player.playQueue([track('A'), track('B')]);
    await playThrough(1);
    expect(player.snapshot()).toMatchObject({ trackIndex: 1, title: 'B' });
    await playThrough(1);
    expect(player.snapshot()).toMatchObject({ trackIndex: 0, title: 'A' });
    expect(player.snapshot().status).not.toBe('ended');
  });

  it('"all" with a single track repeats that track', async () => {
    settings.repeatMode = 'all';
    await player.playQueue([track('A')]);
    element.startPlaying(100);
    element.end();
    await flush();
    expect(element.currentTime).toBe(0);
    expect(urls.created).toHaveLength(1);
  });

  it('the repeat setting is read live, at the moment a track ends', async () => {
    await player.playQueue([track('A'), track('B')]);
    element.startPlaying(100);
    settings.repeatMode = 'one';
    element.end();
    await flush();
    expect(player.snapshot().trackIndex).toBe(0);
  });

  it('the sleep timer ("finish this track") wins over repeat', async () => {
    settings.repeatMode = 'one';
    await player.playQueue([track('A'), track('B')]);
    element.startPlaying(100);
    player.stopAfterCurrentTrack(true);
    element.end();
    await flush();
    expect(player.snapshot().status).toBe('ended');
  });

  it('"next" wraps around at the end only with "repeat all"', async () => {
    await player.playQueue([track('A'), track('B')], 1);
    element.startPlaying(100);
    unwrap(await player.next());
    expect(player.snapshot().trackIndex).toBe(1); // repeat off: nothing happens
    settings.repeatMode = 'all';
    unwrap(await player.next());
    expect(player.snapshot().trackIndex).toBe(0);
  });

  it('"next" is harmless without a queue and with a single track', async () => {
    settings.repeatMode = 'all';
    expect((await player.next()).ok).toBe(true);
    await player.playQueue([track('A')]);
    element.startPlaying(100);
    unwrap(await player.next());
    expect(player.snapshot().trackIndex).toBe(0);
  });

  it('a tag can repeat although the general setting says off, and the buttons win again after clearing it', async () => {
    await player.playQueue([track('A'), track('B')], 0, 0, false, 'one');
    expect(player.snapshot().repeatMode).toBe('one');
    element.startPlaying(100);
    element.end();
    await flush();
    expect(player.snapshot().trackIndex).toBe(0); // repeated although settings.repeatMode is off
    player.setRepeatOverride(null);
    expect(player.snapshot().repeatMode).toBe('off');
    element.startPlaying(100);
    element.end();
    await flush();
    expect(player.snapshot().trackIndex).toBe(1); // general setting applies again
  });

  it('a tag can be played once although the general setting repeats', async () => {
    settings.repeatMode = 'all';
    await player.playQueue([track('A')], 0, 0, false, 'off');
    element.startPlaying(100);
    element.end();
    await flush();
    expect(player.snapshot().status).toBe('ended');
  });

  it('a new queue without its own repeat mode follows the general setting again', async () => {
    await player.playQueue([track('A')], 0, 0, false, 'one');
    await player.playQueue([track('B')]);
    expect(player.snapshot().repeatMode).toBe('off');
  });

  it('notifySettingsChanged() lets listeners redraw with the new repeat mode', async () => {
    await player.playQueue([track('A')]);
    events.length = 0;
    settings.repeatMode = 'all';
    player.notifySettingsChanged();
    const last = events.at(-1);
    expect(last?.type === 'state' && last.snapshot.repeatMode).toBe('all');
  });
});

describe('MediaPlayer: shuffle', () => {
  const names = (): string[] => {
    const seen: string[] = [];
    return seen;
  };
  void names;

  /** Plays the queue to the end and returns the titles in play order. */
  async function order(count: number): Promise<string[]> {
    const titles: string[] = [player.snapshot().title];
    for (let i = 1; i < count; i += 1) {
      element.startPlaying(100);
      element.end();
      await flush();
      titles.push(player.snapshot().title);
    }
    return titles;
  }

  const abc = (): PlayerTrack[] => [track('A'), track('B'), track('C'), track('D')];

  it('plays in the original order without shuffle', async () => {
    await player.playQueue(abc());
    expect(await order(4)).toEqual(['A', 'B', 'C', 'D']);
    expect(player.isShuffled()).toBe(false);
  });

  it('starts with the chosen track and plays the others in random order', async () => {
    const shufflePlayer = new MediaPlayer({
      element,
      url: { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined },
      getSettings: () => settings,
      random: () => 0, // Fisher-Yates with 0 rotates the list: deterministic
    });
    await shufflePlayer.playQueue(abc(), 2, 0, true);
    expect(shufflePlayer.isShuffled()).toBe(true);
    expect(shufflePlayer.snapshot()).toMatchObject({
      title: 'C',
      trackIndex: 0,
      trackCount: 4,
      shuffled: true,
    });
    const titles: string[] = [shufflePlayer.snapshot().title];
    for (let i = 1; i < 4; i += 1) {
      element.startPlaying(100);
      element.end();
      await flush();
      titles.push(shufflePlayer.snapshot().title);
    }
    expect([...titles].sort()).toEqual(['A', 'B', 'C', 'D']); // every track exactly once
    expect(titles[0]).toBe('C');
  });

  it('switching shuffle on keeps the running track and reorders the rest; off restores the order', async () => {
    await player.playQueue(abc(), 1); // playing B
    element.startPlaying(100);
    player.setShuffle(true);
    expect(player.snapshot()).toMatchObject({
      title: 'B',
      trackIndex: 0,
      shuffled: true,
      trackCount: 4,
    });
    player.setShuffle(false);
    expect(player.snapshot()).toMatchObject({ title: 'B', trackIndex: 1, shuffled: false });
    // the rest plays in the original order again
    element.end();
    await flush();
    expect(player.snapshot().title).toBe('C');
  });

  it('setShuffle to the current value does nothing; without a queue it only sets the flag', () => {
    events.length = 0;
    player.setShuffle(false);
    expect(events).toEqual([]);
    player.setShuffle(true);
    expect(player.isShuffled()).toBe(true);
    expect(player.snapshot().trackCount).toBe(0);
  });

  it('marks position reports of a shuffled queue (they are not resumable)', async () => {
    await player.playQueue(abc(), 0, 0, true);
    element.startPlaying(100);
    element.currentTime = 5;
    await player.pause();
    expect(positions.at(-1)?.shuffled).toBe(true);
  });

  it('stop() forgets the queue, so a later shuffle switch has nothing to reorder', async () => {
    await player.playQueue(abc());
    player.stop();
    player.setShuffle(true);
    expect(player.snapshot().trackCount).toBe(0);
  });

  it('uses Math.random when no random source is injected', async () => {
    const spy = vi.spyOn(Math, 'random').mockReturnValue(0);
    await player.playQueue(abc(), 0, 0, true);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('MediaPlayer: starting playback', () => {
  it('loads the file lazily, creates an object URL, caps the volume and calls play() right away', async () => {
    const result = await player.playQueue([track('Folge 1')]);
    expect(result.ok).toBe(true);
    expect(urls.created).toEqual(['blob:track-1']);
    expect(element.src).toBe('blob:track-1');
    expect(element.volume).toBe(0.75); // kids.maxVolumePercent
    expect(element.playCalls).toBe(1);
  });

  it('reports loading, then playing, with the track title', async () => {
    await player.playQueue([track('Folge 1'), track('Folge 2')]);
    expect(player.snapshot()).toMatchObject({
      status: 'loading',
      title: 'Folge 1',
      subtitle: 'Album',
      trackCount: 2,
      trackIndex: 0,
      kind: 'audio',
    });
    element.startPlaying(120);
    expect(player.snapshot()).toMatchObject({ status: 'playing', durationMs: 120_000 });
  });

  it('jumps to the resume position once the metadata is known', async () => {
    await player.playQueue([track('Folge 1')], 0, 42_000);
    element.startPlaying(100);
    expect(element.currentTime).toBe(42);
  });

  it('ignores a resume position beyond the end (file was replaced by a shorter one)', async () => {
    await player.playQueue([track('Folge 1')], 0, 500_000);
    element.startPlaying(100);
    expect(element.currentTime).toBe(0);
  });

  it('applies the resume position only once (not again on later metadata events)', async () => {
    await player.playQueue([track('Folge 1')], 0, 10_000);
    element.startPlaying(100);
    element.currentTime = 50;
    element.emit('loadedmetadata');
    expect(element.currentTime).toBe(50);
  });

  it('applies a resume position even before the duration is known', async () => {
    await player.playQueue([track('Folge 1')], 0, 10_000);
    element.duration = Number.NaN;
    element.emit('loadedmetadata');
    expect(element.currentTime).toBe(10);
  });

  it('starts at the requested queue index', async () => {
    await player.playQueue([track('A'), track('B'), track('C')], 2);
    expect(player.snapshot().title).toBe('C');
  });

  it('rejects an empty queue and an invalid start index', async () => {
    expect(errorCode(await player.playQueue([]))).toBe('ERR_MEDIA_FILE_NOT_FOUND');
    expect(errorCode(await player.playQueue([track('A')], 3))).toBe('ERR_MEDIA_FILE_NOT_FOUND');
    expect(errorCode(await player.playQueue([track('A')], -1))).toBe('ERR_MEDIA_FILE_NOT_FOUND');
  });
});

describe('MediaPlayer: pause, resume and position reports', () => {
  beforeEach(async () => {
    await player.playQueue([track('Folge 1')]);
    element.startPlaying(100);
  });

  it('reports the position on pause and toggles back to playing', async () => {
    element.currentTime = 33.4;
    unwrap(await player.togglePause());
    expect(player.snapshot().status).toBe('paused');
    expect(positions.at(-1)).toEqual({
      trackIndex: 0,
      positionMs: 33_400,
      finished: false,
      shuffled: false,
    });
    unwrap(await player.togglePause());
    expect(element.playCalls).toBe(2);
  });

  it('pause() on a paused or idle player is harmless', async () => {
    await player.pause();
    await player.pause();
    expect(player.snapshot().status).toBe('paused');
    const idle = new MediaPlayer({
      element: new FakeMedia(),
      url: URL,
      getSettings: () => settings,
    });
    expect((await idle.pause()).ok).toBe(true);
    expect((await idle.togglePause()).ok).toBe(true);
    expect((await idle.play()).ok).toBe(true);
  });

  it('saves the position every media.resumeSaveIntervalSec while playing and stops when paused', async () => {
    expect(intervals).toHaveLength(1);
    expect(intervals[0]?.ms).toBe(10_000);
    element.currentTime = 12;
    intervals[0]?.task();
    expect(positions.at(-1)).toEqual({
      trackIndex: 0,
      positionMs: 12_000,
      finished: false,
      shuffled: false,
    });
    await player.pause();
    expect(intervals[0]?.cleared).toBe(true);
  });

  it('uses the live interval setting for the next start', async () => {
    settings.resumeSaveIntervalSec = 3;
    await player.pause();
    await player.play();
    element.startPlaying(100);
    expect(intervals.at(-1)?.ms).toBe(3000);
  });

  it('works with the real setInterval when no timer seam is injected', async () => {
    vi.useFakeTimers();
    const realTimerPlayer = new MediaPlayer({
      element: new FakeMedia(),
      url: { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined },
      getSettings: () => ({ ...settings, resumeSaveIntervalSec: 1 }),
      onPosition: (r) => positions.push(r),
    });
    const el = (realTimerPlayer as unknown as { deps: { element: FakeMedia } }).deps.element;
    await realTimerPlayer.playQueue([track('A')]);
    el.startPlaying(100);
    const before = positions.length;
    vi.advanceTimersByTime(2500);
    expect(positions.length).toBe(before + 2);
    await realTimerPlayer.pause();
    vi.advanceTimersByTime(5000);
    expect(positions.length).toBe(before + 3); // one more from the pause report, no timer ticks afterwards
    vi.useRealTimers();
  });
});

describe('MediaPlayer: seeking', () => {
  beforeEach(async () => {
    await player.playQueue([track('Folge 1')]);
    element.startPlaying(100);
  });

  it('seeks by the configured step (read live) and clamps to the track', () => {
    element.currentTime = 50;
    player.seekForwardStep();
    expect(element.currentTime).toBe(65);
    settings.seekStepSeconds = 30;
    player.seekBackStep();
    expect(element.currentTime).toBe(35);
    player.seekBy(1000);
    expect(element.currentTime).toBe(100);
    player.seekBy(-1000);
    expect(element.currentTime).toBe(0);
  });

  it('seeks to an absolute position and clamps', () => {
    player.seekTo(42_500);
    expect(element.currentTime).toBe(42.5);
    player.seekTo(-5);
    expect(element.currentTime).toBe(0);
    player.seekTo(1e9);
    expect(element.currentTime).toBe(100);
  });

  it('does not clamp to the end while the duration is unknown', () => {
    element.duration = Number.NaN;
    player.seekTo(500_000);
    expect(element.currentTime).toBe(500);
  });

  it('emits progress events on seek and on timeupdate', () => {
    events.length = 0;
    player.seekTo(10_000);
    element.currentTime = 11;
    element.emit('timeupdate');
    expect(
      events
        .filter((e) => e.type === 'progress')
        .map((e) => (e.type === 'progress' ? e.snapshot.positionMs : 0)),
    ).toEqual([10_000, 11_000]);
  });
});

describe('MediaPlayer: queue navigation', () => {
  const queue = (): PlayerTrack[] => [track('A'), track('B'), track('C')];

  it('moves on to the next track when one ends and reports the finished one as position 0', async () => {
    await player.playQueue(queue());
    element.startPlaying(100);
    element.end();
    await flush();
    expect(player.snapshot().title).toBe('B');
    expect(positions.at(-1)).toMatchObject({ trackIndex: 0, positionMs: 0, finished: true });
    expect(urls.revoked).toEqual(['blob:track-1']);
    expect(urls.created).toEqual(['blob:track-1', 'blob:track-2']);
  });

  it('ends the queue after the last track', async () => {
    await player.playQueue([track('A')]);
    element.startPlaying(100);
    element.end();
    await flush();
    expect(player.snapshot().status).toBe('ended');
    expect(positions.at(-1)).toMatchObject({ finished: true });
    // play() restarts the ended track
    await player.play();
    expect(element.playCalls).toBe(2);
  });

  it('next() jumps ahead, reports the position and is a no-op at the end', async () => {
    await player.playQueue(queue());
    element.startPlaying(100);
    element.currentTime = 20;
    await player.next();
    expect(player.snapshot().title).toBe('B');
    expect(positions.some((p) => p.trackIndex === 0 && p.positionMs === 20_000)).toBe(true);
    await player.next();
    expect((await player.next()).ok).toBe(true);
    expect(player.snapshot().title).toBe('C');
  });

  it('previous() restarts a track that played longer than 3 s, otherwise goes back', async () => {
    await player.playQueue(queue(), 1);
    element.startPlaying(100);
    element.currentTime = 10;
    await player.previous();
    expect(element.currentTime).toBe(0);
    expect(player.snapshot().title).toBe('B');
    element.currentTime = 1;
    await player.previous();
    expect(player.snapshot().title).toBe('A');
  });

  it('previous() on the first track restarts it', async () => {
    await player.playQueue(queue());
    element.startPlaying(100);
    element.currentTime = 1;
    await player.previous();
    expect(player.snapshot().title).toBe('A');
    expect(element.currentTime).toBe(0);
  });

  it('previous()/next() before anything was played do nothing', async () => {
    expect((await player.previous()).ok).toBe(true);
    expect((await player.next()).ok).toBe(true);
    expect(player.snapshot().status).toBe('idle');
  });
});

describe('MediaPlayer: object URL and element cleanup', () => {
  it('revokes the previous URL when a new queue is loaded', async () => {
    await player.playQueue([track('A')]);
    await player.playQueue([track('B')]);
    expect(urls.revoked).toEqual(['blob:track-1']);
  });

  it('stop() reports the position, revokes the URL and detaches the source', async () => {
    await player.playQueue([track('A')]);
    element.startPlaying(100);
    element.currentTime = 7;
    player.stop();
    expect(positions.at(-1)).toMatchObject({ positionMs: 7000, finished: false });
    expect(urls.revoked).toEqual(['blob:track-1']);
    expect(element.removed).toContain('src');
    expect(element.loadCalls).toBeGreaterThan(0);
    expect(player.snapshot()).toMatchObject({ status: 'idle', trackCount: 0, title: '' });
    player.stop(); // idempotent: nothing more to revoke
    expect(urls.revoked).toEqual(['blob:track-1']);
  });

  it('dispose() stops, revokes and removes every listener from the element', async () => {
    await player.playQueue([track('A')]);
    expect(element.listenerCount()).toBeGreaterThan(0);
    player.dispose();
    expect(element.listenerCount()).toBe(0);
    expect(urls.revoked).toEqual(['blob:track-1']);
    events.length = 0;
    player.seekTo(1000); // listeners were cleared
    expect(events).toEqual([]);
  });

  it('ignores a load that finishes after stop() or after a newer load (no leaked URLs)', async () => {
    let releaseSlow: () => void = () => undefined;
    const slow: PlayerTrack = {
      title: 'slow',
      kind: 'audio',
      loadFile: () =>
        new Promise((resolve) => {
          releaseSlow = () => resolve(ok(new File(['x'], 'slow.mp3')));
        }),
    };
    const first = player.playQueue([slow]);
    await flush();
    const second = player.playQueue([track('fast')]);
    await second;
    releaseSlow();
    await first;
    expect(urls.created).toHaveLength(1); // only "fast" created a URL
    expect(player.snapshot().title).toBe('fast');

    let releaseSlow2: () => void = () => undefined;
    const slow2: PlayerTrack = {
      title: 'slow2',
      kind: 'audio',
      loadFile: () =>
        new Promise((resolve) => {
          releaseSlow2 = () => resolve(ok(new File(['x'], 's.mp3')));
        }),
    };
    const pending = player.playQueue([slow2]);
    await flush();
    player.stop();
    releaseSlow2();
    await pending;
    expect(urls.created).toHaveLength(1);
    expect(player.snapshot().status).toBe('idle');
  });
});

describe('MediaPlayer: errors are typed, never thrown', () => {
  it('reports a track that cannot be loaded and frees everything', async () => {
    const result = await player.playQueue([
      track('Broken', { fail: createError('ERR_MEDIA_FILE_NOT_FOUND') }),
    ]);
    expect(errorCode(result)).toBe('ERR_MEDIA_FILE_NOT_FOUND');
    expect(player.snapshot().status).toBe('error');
    expect(events.some((e) => e.type === 'error')).toBe(true);
    expect(urls.created).toEqual([]);
  });

  it('maps an autoplay refusal (NotAllowedError) and revokes the URL', async () => {
    element.playResult = () => Promise.reject(new DOMException('blocked', 'NotAllowedError'));
    expect(errorCode(await player.playQueue([track('A')]))).toBe('ERR_MEDIA_AUTOPLAY_BLOCKED');
    expect(urls.revoked).toEqual(['blob:track-1']);
    expect(player.snapshot().status).toBe('error');
  });

  it('treats an interrupted play() (AbortError) as normal', async () => {
    element.playResult = () => Promise.reject(new DOMException('interrupted', 'AbortError'));
    expect((await player.playQueue([track('A')])).ok).toBe(true);
    expect(player.snapshot().status).not.toBe('error');
  });

  it('maps media element errors: unsupported codec vs. everything else', async () => {
    await player.playQueue([track('A')]);
    element.error = { code: 4 };
    element.emit('error');
    expect(events.findLast((e) => e.type === 'error')).toMatchObject({
      error: { code: 'ERR_MEDIA_CODEC_UNSUPPORTED' },
    });
    await player.playQueue([track('B')]);
    element.error = { code: 3 };
    element.emit('error');
    expect(events.findLast((e) => e.type === 'error')).toMatchObject({
      error: { code: 'ERR_MEDIA_CODEC_UNSUPPORTED' },
    });
    await player.playQueue([track('C')]);
    element.error = { code: 2 };
    element.emit('error');
    expect(events.findLast((e) => e.type === 'error')).toMatchObject({
      error: { code: 'ERR_MEDIA_FILE_NOT_FOUND' },
    });
    element.error = null;
    element.emit('error');
    expect(events.findLast((e) => e.type === 'error')).toMatchObject({
      error: { code: 'ERR_MEDIA_FILE_NOT_FOUND' },
    });
  });

  it('a failing track does not break later playback', async () => {
    await player.playQueue([track('Broken', { fail: createError('ERR_MEDIA_FILE_NOT_FOUND') })]);
    expect((await player.playQueue([track('Good')])).ok).toBe(true);
    element.startPlaying(10);
    expect(player.snapshot().status).toBe('playing');
  });
});

describe('MediaPlayer: volume cap and listeners', () => {
  it('applies a changed kids.maxVolumePercent to the running element', async () => {
    await player.playQueue([track('A')]);
    settings.maxVolumePercent = 30;
    player.applyVolume();
    expect(element.volume).toBe(0.3);
    settings.maxVolumePercent = 100;
    player.applyVolume();
    expect(element.volume).toBe(1);
  });

  it('never exceeds the element maximum', () => {
    settings.maxVolumePercent = 500;
    player.applyVolume();
    expect(element.volume).toBe(1);
  });

  it('supports unsubscribe and isolates throwing listeners', async () => {
    const seen: PlayerEvent[] = [];
    const off = player.subscribe((e) => seen.push(e));
    player.subscribe(() => {
      throw new Error('ui bug');
    });
    await player.playQueue([track('A')]);
    off();
    const count = seen.length;
    element.startPlaying(10);
    expect(seen).toHaveLength(count);
    expect(issues.length).toBeGreaterThan(0);
  });

  it('works without onPosition and onIssue hooks', async () => {
    const bare = new MediaPlayer({
      element: new FakeMedia(),
      url: { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined },
      getSettings: () => settings,
      setIntervalFn: () => 1,
      clearIntervalFn: () => undefined,
    });
    bare.subscribe(() => {
      throw new Error('x');
    });
    await bare.playQueue([track('A')]);
    bare.stop();
    expect(bare.snapshot().status).toBe('idle');
  });
});

describe('MediaPlayer.isActive', () => {
  it('is true while loading, playing or paused and false when idle, ended or failed', async () => {
    expect(player.isActive()).toBe(false);
    await player.playQueue([track('A')]);
    expect(player.isActive()).toBe(true); // loading
    element.startPlaying(10);
    expect(player.isActive()).toBe(true); // playing
    element.end();
    await flush();
    expect(player.isActive()).toBe(false); // ended
    await player.playQueue([track('B', { fail: createError('ERR_MEDIA_FILE_NOT_FOUND') })]);
    expect(player.isActive()).toBe(false); // error
    await player.playQueue([track('C')]);
    element.startPlaying(10);
    await player.pause();
    expect(player.isActive()).toBe(true); // paused
    player.stop();
    expect(player.isActive()).toBe(false); // idle
  });
});

describe('MediaPlayer: sleep timer support and volume cap switch', () => {
  it('ends the queue after the current track instead of advancing (stopAfterCurrentTrack)', async () => {
    await player.playQueue([track('A'), track('B')]);
    element.startPlaying(100);
    player.stopAfterCurrentTrack(true);
    expect(player.isStoppingAfterTrack()).toBe(true);
    element.end();
    await flush();
    expect(player.snapshot()).toMatchObject({ status: 'ended', title: 'A' });
    expect(positions.at(-1)).toMatchObject({ finished: true });
    expect(player.isStoppingAfterTrack()).toBe(false); // wish fulfilled, next queue plays on
    expect(urls.created).toHaveLength(1); // B was never loaded
  });

  it('continues normally when the flag was switched off again', async () => {
    await player.playQueue([track('A'), track('B')]);
    element.startPlaying(100);
    player.stopAfterCurrentTrack(true);
    player.stopAfterCurrentTrack(false);
    element.end();
    await flush();
    expect(player.snapshot().title).toBe('B');
  });

  it('a new queue or stop() cancels a pending stop', async () => {
    await player.playQueue([track('A')]);
    player.stopAfterCurrentTrack(true);
    await player.playQueue([track('B'), track('C')]);
    expect(player.isStoppingAfterTrack()).toBe(false);
    player.stopAfterCurrentTrack(true);
    player.stop();
    expect(player.isStoppingAfterTrack()).toBe(false);
  });

  it('switches the volume cap on and off (applied at once, kept for later tracks)', async () => {
    await player.playQueue([track('A')]);
    expect(player.isVolumeCapEnabled()).toBe(true);
    expect(element.volume).toBe(0.75);
    player.setVolumeCapEnabled(false);
    expect(element.volume).toBe(1);
    await player.playQueue([track('B')]);
    expect(element.volume).toBe(1);
    player.setVolumeCapEnabled(true);
    expect(element.volume).toBe(0.75);
  });
});

describe('MediaPlayer: positions are not reported while a track is loading', () => {
  it('does not report 0 when a slow load is replaced (it would erase the saved resume point)', async () => {
    let release: (file: File) => void = () => undefined;
    const slow: PlayerTrack = {
      title: 'slow',
      subtitle: 'Album',
      kind: 'audio',
      loadFile: () =>
        new Promise((resolve) => {
          release = (file) => resolve(ok(file));
        }),
    };
    void player.playQueue([slow], 0, 300_000); // resume at 5:00, but the file is still being read
    await flush();
    positions.length = 0;
    await player.playQueue([track('fast')]); // another tag is scanned meanwhile
    expect(positions.some((p) => p.positionMs === 0 && !p.finished && p.trackIndex === 0)).toBe(
      false,
    );
    release(new File([new Uint8Array(1)], 'slow.mp3'));
  });

  it('stop() during loading reports nothing', async () => {
    let release: (file: File) => void = () => undefined;
    const slow: PlayerTrack = {
      title: 'slow',
      subtitle: 'Album',
      kind: 'audio',
      loadFile: () =>
        new Promise((resolve) => {
          release = (file) => resolve(ok(file));
        }),
    };
    void player.playQueue([slow]);
    await flush();
    positions.length = 0;
    player.stop();
    expect(positions).toEqual([]);
    release(new File([new Uint8Array(1)], 'slow.mp3'));
  });
});

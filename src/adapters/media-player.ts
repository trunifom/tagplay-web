import { mapDomError } from '../domain/error-mapper';
import { createError } from '../domain/errors';
import type { TagPlayError } from '../domain/errors';
import { shuffled } from '../domain/media/library';
import type { MediaKind } from '../domain/media/library';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';

/** The part of an HTMLMediaElement (audio or video) that is used. */
export interface MediaElementLike {
  src: string;
  currentTime: number;
  readonly duration: number;
  volume: number;
  readonly paused: boolean;
  readonly error: { code: number } | null;
  play(): Promise<void>;
  pause(): void;
  load(): void;
  removeAttribute(name: string): void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

/** What happens when a track ends: stop (`off`), play the same track again (`one`), start the queue over (`all`). */
export type RepeatMode = 'off' | 'one' | 'all';

/** Live settings (media.seekStepSeconds, media.resumeSaveIntervalSec, kids.maxVolumePercent, pwa.media.repeatMode). */
export interface PlayerSettings {
  seekStepSeconds: number;
  resumeSaveIntervalSec: number;
  maxVolumePercent: number;
  /** Read at the moment a track ends, so a change applies to the running queue. Missing = `off`. */
  repeatMode?: RepeatMode;
}

/** One playable item. The file is only read when the track is actually played (lazy). */
export interface PlayerTrack {
  title: string;
  /** Album / folder name, shown as "artist" line in the media session. */
  subtitle?: string;
  kind: MediaKind;
  loadFile(): Promise<Result<File>>;
}

export type PlayerStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';

export interface PlayerSnapshot {
  status: PlayerStatus;
  trackIndex: number;
  trackCount: number;
  title: string;
  subtitle: string;
  kind: MediaKind | null;
  positionMs: number;
  durationMs: number;
  /** The queue is played in random order. */
  shuffled: boolean;
  /** Live repeat setting (UI buttons and the lock screen follow it). */
  repeatMode: RepeatMode;
}

export type PlayerEvent =
  | { type: 'state'; snapshot: PlayerSnapshot }
  | { type: 'progress'; snapshot: PlayerSnapshot }
  | { type: 'error'; error: TagPlayError };

export type PlayerListener = (event: PlayerEvent) => void;

/** Reported for resume: when playing, on pause/stop/track change and every `resumeSaveIntervalSec`. */
export interface PositionReport {
  trackIndex: number;
  positionMs: number;
  /** True when the track played to its end (resume should start from the beginning next time). */
  finished: boolean;
  /** The queue is shuffled: `trackIndex` then refers to the random order, so it is not worth saving. */
  shuffled?: boolean;
}

export interface MediaPlayerDeps {
  element: MediaElementLike;
  url: Pick<typeof URL, 'createObjectURL' | 'revokeObjectURL'>;
  getSettings: () => PlayerSettings;
  onPosition?: (report: PositionReport) => void;
  setIntervalFn?: (task: () => void, ms: number) => NonNullable<unknown>;
  clearIntervalFn?: (handle: NonNullable<unknown>) => void;
  onIssue?: (issue: TagPlayError) => void;
  /** [0, 1) random source for shuffle; injectable for deterministic tests. */
  random?: () => number;
}

/** "Previous" restarts the current track when it already played longer than this (usual player behaviour). */
const RESTART_THRESHOLD_MS = 3000;
const PERCENT = 100;
const MS_PER_SECOND = 1000;
/** MediaError.code values (the DOM constants are not available outside a browser). */
const MEDIA_ERR_DECODE = 3;
const MEDIA_ERR_SRC_NOT_SUPPORTED = 4;

/**
 * Audio/video player on top of an HTMLMediaElement with a queue, resume reporting and cleanup:
 * - Files are turned into object URLs; the URL is revoked as soon as it is no longer needed
 *   (next track, stop, error, dispose), so memory is never leaked.
 * - Playback starts directly inside the user gesture that triggered it (a click or a Web NFC reading).
 * - The volume is capped at `kids.maxVolumePercent`.
 * - Repeat (off / one track / whole queue) is read live when a track ends; shuffle can be switched on and off
 *   while playing (the running track stays, the tracks still to come are reordered).
 * - Errors (missing file, unsupported codec, autoplay refusal) are reported as typed errors; the player
 *   never throws.
 */
export class MediaPlayer {
  private readonly deps: MediaPlayerDeps;
  private readonly listeners = new Set<PlayerListener>();
  /** The tracks in play order (the shuffled order while `shuffled` is on). */
  private queue: readonly PlayerTrack[] = [];
  /** The tracks in their original order, to restore it when shuffle is switched off. */
  private source: readonly PlayerTrack[] = [];
  private shuffleOn = false;
  /** Repeat mode of the running tag; `null` = follow the general setting (pwa.media.repeatMode). */
  private repeatOverride: RepeatMode | null = null;
  private index = -1;
  private status: PlayerStatus = 'idle';
  private objectUrl: string | null = null;
  /** Position to jump to once the metadata of the freshly loaded track is known (resume). */
  private pendingSeekMs = 0;
  /** Incremented for every load so a slow, outdated load can never overwrite a newer one. */
  private loadToken = 0;
  /** Sleep timer with "finish current track": the queue ends after the running track instead of advancing. */
  private stopAfterTrack = false;
  /** kids.maxVolumePercent is only applied while the cap is enabled (modifier card "volume cap toggle"). */
  private volumeCapEnabled = true;
  private timer: NonNullable<unknown> | null = null;
  private readonly handlers: Array<[string, () => void]>;

  constructor(deps: MediaPlayerDeps) {
    this.deps = deps;
    this.handlers = [
      ['loadedmetadata', () => this.onMetadata()],
      ['playing', () => this.onPlaying()],
      ['pause', () => this.onPause()],
      ['ended', () => void this.onEnded()],
      ['timeupdate', () => this.emit({ type: 'progress', snapshot: this.snapshot() })],
      ['durationchange', () => this.emit({ type: 'state', snapshot: this.snapshot() })],
      ['error', () => this.onElementError()],
    ];
    for (const [type, handler] of this.handlers) deps.element.addEventListener(type, handler);
  }

  subscribe(listener: PlayerListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  snapshot(): PlayerSnapshot {
    const track = this.queue[this.index];
    const { element } = this.deps;
    const duration = Number.isFinite(element.duration) ? element.duration : 0;
    return {
      status: this.status,
      trackIndex: this.index,
      trackCount: this.queue.length,
      title: track?.title ?? '',
      subtitle: track?.subtitle ?? '',
      kind: track?.kind ?? null,
      positionMs: this.index < 0 ? 0 : Math.round(element.currentTime * MS_PER_SECOND),
      durationMs: Math.round(duration * MS_PER_SECOND),
      shuffled: this.shuffleOn,
      repeatMode: this.repeatMode(),
    };
  }

  /** The repeat mode in effect: the running tag's own choice, else the general setting. */
  private repeatMode(): RepeatMode {
    return this.repeatOverride ?? this.deps.getSettings().repeatMode ?? 'off';
  }

  /**
   * Sets (or, with `null`, clears) the repeat mode of the running tag. A change the listener makes in the player
   * buttons clears it, so the buttons always win over what a tag asked for.
   */
  setRepeatOverride(mode: RepeatMode | null): void {
    this.repeatOverride = mode;
    this.emit({ type: 'state', snapshot: this.snapshot() });
  }

  /** True while something is loaded and not finished: loading, playing or paused (not idle/ended/error). */
  isActive(): boolean {
    return this.status === 'loading' || this.status === 'playing' || this.status === 'paused';
  }

  /**
   * Replaces the queue and starts at `startIndex`, jumping to `startPositionMs` (resume). With `shuffle` the
   * start track is played first and the others follow in random order. `repeatMode` is the tag's own repeat
   * behaviour (`null` = general setting).
   */
  async playQueue(
    tracks: readonly PlayerTrack[],
    startIndex = 0,
    startPositionMs = 0,
    shuffle = false,
    repeatMode: RepeatMode | null = null,
  ): Promise<Result<void>> {
    if (tracks.length === 0 || startIndex < 0 || startIndex >= tracks.length) {
      return err(createError('ERR_MEDIA_FILE_NOT_FOUND', 'nothing to play'));
    }
    this.reportPosition(false);
    this.stopAfterTrack = false;
    this.source = tracks;
    this.shuffleOn = shuffle;
    this.repeatOverride = repeatMode;
    if (shuffle) {
      const first = tracks[startIndex] as PlayerTrack;
      this.queue = [first, ...this.shuffleOthers(tracks, first)];
      return this.loadTrack(0, startPositionMs);
    }
    this.queue = tracks;
    return this.loadTrack(startIndex, startPositionMs);
  }

  /** True while the queue is played in random order. */
  isShuffled(): boolean {
    return this.shuffleOn;
  }

  /**
   * Switches random order on or off. The running track keeps playing; the tracks that follow are reordered
   * (on) or put back into the original order (off). Without a queue only the flag changes.
   */
  setShuffle(enabled: boolean): void {
    if (enabled === this.shuffleOn) return;
    this.shuffleOn = enabled;
    const current = this.queue[this.index];
    if (current !== undefined) {
      if (enabled) {
        this.queue = [current, ...this.shuffleOthers(this.source, current)];
        this.index = 0;
      } else {
        this.queue = this.source;
        this.index = Math.max(0, this.source.indexOf(current));
      }
    }
    this.emit({ type: 'state', snapshot: this.snapshot() });
  }

  /** Tells the player that a setting it reads live (repeat mode) changed, so listeners redraw. */
  notifySettingsChanged(): void {
    this.emit({ type: 'state', snapshot: this.snapshot() });
  }

  /** Resumes a paused track. */
  async play(): Promise<Result<void>> {
    if (this.status !== 'paused' && this.status !== 'ended') return ok(undefined);
    return this.startElement();
  }

  pause(): Promise<Result<void>> {
    if (this.status === 'playing') this.deps.element.pause();
    return Promise.resolve(ok(undefined));
  }

  /** Pause <-> play; a no-op while idle. */
  togglePause(): Promise<Result<void>> {
    return this.status === 'playing' ? this.pause() : this.play();
  }

  /** Relative seek in seconds (negative = back), clamped to the track. */
  seekBy(seconds: number): void {
    const { element } = this.deps;
    const duration = Number.isFinite(element.duration)
      ? element.duration
      : Number.POSITIVE_INFINITY;
    element.currentTime = Math.min(Math.max(element.currentTime + seconds, 0), duration);
    this.emit({ type: 'progress', snapshot: this.snapshot() });
  }

  /** Seek by `media.seekStepSeconds` (the step is read live). */
  seekForwardStep(): void {
    this.seekBy(this.deps.getSettings().seekStepSeconds);
  }

  seekBackStep(): void {
    this.seekBy(-this.deps.getSettings().seekStepSeconds);
  }

  seekTo(positionMs: number): void {
    const { element } = this.deps;
    const duration = Number.isFinite(element.duration)
      ? element.duration
      : Number.POSITIVE_INFINITY;
    element.currentTime = Math.min(Math.max(positionMs / MS_PER_SECOND, 0), duration);
    this.emit({ type: 'progress', snapshot: this.snapshot() });
  }

  /** Next track; at the end of the queue it starts over when "repeat all" is on, otherwise nothing happens. */
  async next(): Promise<Result<void>> {
    if (this.index < 0) return ok(undefined);
    if (this.index + 1 >= this.queue.length) {
      if (this.repeatMode() !== 'all' || this.queue.length < 2) return ok(undefined);
      this.reportPosition(false);
      return this.loadTrack(0, 0);
    }
    this.reportPosition(false);
    return this.loadTrack(this.index + 1, 0);
  }

  /** Restarts the current track when it already played a while, otherwise jumps to the previous one. */
  async previous(): Promise<Result<void>> {
    if (this.index < 0) return ok(undefined);
    const playedMs = this.deps.element.currentTime * MS_PER_SECOND;
    if (playedMs > RESTART_THRESHOLD_MS || this.index === 0) {
      this.seekTo(0);
      return ok(undefined);
    }
    this.reportPosition(false);
    return this.loadTrack(this.index - 1, 0);
  }

  /** Stops playback, reports the position for resume and releases the file. */
  stop(): void {
    if (this.index >= 0) this.reportPosition(false);
    this.stopAfterTrack = false;
    this.loadToken += 1; // invalidate loads that are still running
    this.stopTimer();
    this.deps.element.pause();
    this.releaseFile();
    this.queue = [];
    this.source = [];
    this.index = -1;
    this.setStatus('idle');
  }

  /** Stops and detaches from the media element (call when the player is no longer needed). */
  dispose(): void {
    this.stop();
    for (const [type, handler] of this.handlers)
      this.deps.element.removeEventListener(type, handler);
    this.listeners.clear();
  }

  /** True while the queue will stop after the current track (sleep timer). */
  isStoppingAfterTrack(): boolean {
    return this.stopAfterTrack;
  }

  /** Let the current track finish, then end the queue instead of continuing (used by the sleep timer). */
  stopAfterCurrentTrack(enabled: boolean): void {
    this.stopAfterTrack = enabled;
  }

  /** Switches the volume cap on or off and applies it at once. */
  setVolumeCapEnabled(enabled: boolean): void {
    this.volumeCapEnabled = enabled;
    this.applyVolume();
  }

  isVolumeCapEnabled(): boolean {
    return this.volumeCapEnabled;
  }

  /** Applies a changed volume cap (kids.maxVolumePercent) to the running element. */
  applyVolume(): void {
    const cap = this.volumeCapEnabled ? this.deps.getSettings().maxVolumePercent / PERCENT : 1;
    this.deps.element.volume = Math.min(1, cap);
  }

  // --- internals ---------------------------------------------------------------------------------

  private async loadTrack(index: number, startPositionMs: number): Promise<Result<void>> {
    const track = this.queue[index];
    if (track === undefined) return err(createError('ERR_MEDIA_FILE_NOT_FOUND', 'no such track'));
    const token = (this.loadToken += 1);
    this.stopTimer();
    this.index = index;
    this.setStatus('loading'); // before pause(): the resulting 'pause' event must not count as a user pause
    this.deps.element.pause();

    const file = await track.loadFile();
    if (token !== this.loadToken) return ok(undefined); // a newer load or stop() took over
    if (!file.ok) return this.fail(file.error);

    this.releaseFile();
    this.objectUrl = this.deps.url.createObjectURL(file.value);
    this.pendingSeekMs = startPositionMs;
    this.applyVolume();
    this.deps.element.src = this.objectUrl;
    return this.startElement();
  }

  /** `play()` is called right away (inside the user gesture); the browser starts as soon as data arrives. */
  private async startElement(): Promise<Result<void>> {
    try {
      await this.deps.element.play();
      return ok(undefined);
    } catch (error) {
      // "AbortError" = interrupted by a newer load/pause: not a failure.
      if ((error as { name?: unknown }).name === 'AbortError') return ok(undefined);
      // NotAllowedError here means "autoplay blocked" (no user activation yet), not a revoked folder permission.
      if ((error as { name?: unknown }).name === 'NotAllowedError') {
        return this.fail(
          createError(
            'ERR_MEDIA_AUTOPLAY_BLOCKED',
            error instanceof Error ? `${error.name}: ${error.message}` : String(error),
          ),
        );
      }
      return this.fail(mapDomError(error, 'media'));
    }
  }

  private fail(error: TagPlayError): Result<never> {
    this.stopTimer();
    this.releaseFile();
    this.setStatus('error');
    this.emit({ type: 'error', error });
    return err(error);
  }

  private onMetadata(): void {
    const { element } = this.deps;
    if (this.pendingSeekMs > 0) {
      const seconds = this.pendingSeekMs / MS_PER_SECOND;
      // Ignore a resume position beyond the end (file replaced by a shorter one): start from the beginning.
      if (!Number.isFinite(element.duration) || seconds < element.duration)
        element.currentTime = seconds;
      this.pendingSeekMs = 0;
    }
    this.emit({ type: 'state', snapshot: this.snapshot() });
  }

  private onPlaying(): void {
    this.setStatus('playing');
    this.startTimer();
  }

  private onPause(): void {
    if (this.status === 'loading' || this.status === 'ended' || this.status === 'idle') return;
    this.stopTimer();
    this.reportPosition(false);
    this.setStatus('paused');
  }

  /** Track finished: report it as finished, then continue with the next one (or end the queue). */
  private async onEnded(): Promise<void> {
    this.stopTimer();
    this.reportPosition(true);
    if (this.stopAfterTrack) {
      this.stopAfterTrack = false; // the sleep timer's wish is fulfilled
      this.setStatus('ended');
      return;
    }
    const repeat = this.repeatMode();
    // One track (or a queue of one under "repeat all") plays again without reloading the file.
    if (repeat === 'one' || (repeat === 'all' && this.queue.length === 1)) {
      this.deps.element.currentTime = 0;
      await this.startElement();
      return;
    }
    if (this.index + 1 < this.queue.length) {
      await this.loadTrack(this.index + 1, 0);
    } else if (repeat === 'all') {
      await this.loadTrack(0, 0);
    } else {
      this.setStatus('ended');
    }
  }

  private onElementError(): void {
    const code = this.deps.element.error?.code;
    const unsupported = code === MEDIA_ERR_DECODE || code === MEDIA_ERR_SRC_NOT_SUPPORTED;
    this.fail(
      createError(
        unsupported ? 'ERR_MEDIA_CODEC_UNSUPPORTED' : 'ERR_MEDIA_FILE_NOT_FOUND',
        `media element error ${String(code)}`,
      ),
    );
  }

  private startTimer(): void {
    this.stopTimer();
    const setIntervalFn =
      this.deps.setIntervalFn ?? ((task, ms) => globalThis.setInterval(task, ms));
    const everyMs = this.deps.getSettings().resumeSaveIntervalSec * MS_PER_SECOND;
    this.timer = setIntervalFn(() => {
      this.reportPosition(false);
    }, everyMs);
  }

  private stopTimer(): void {
    if (this.timer === null) return;
    const clearIntervalFn =
      this.deps.clearIntervalFn ?? ((handle) => globalThis.clearInterval(handle as number));
    clearIntervalFn(this.timer);
    this.timer = null;
  }

  private reportPosition(finished: boolean): void {
    if (this.index < 0 || this.deps.onPosition === undefined) return;
    // While a track is loading the element still reports 0 (resume position not yet applied): storing it
    // would erase the saved resume point.
    if (!finished && (this.status === 'loading' || this.status === 'error')) return;
    this.deps.onPosition({
      trackIndex: this.index,
      positionMs: finished ? 0 : Math.round(this.deps.element.currentTime * MS_PER_SECOND),
      finished,
      shuffled: this.shuffleOn,
    });
  }

  /** The tracks except `first`, in random order. */
  private shuffleOthers(tracks: readonly PlayerTrack[], first: PlayerTrack): PlayerTrack[] {
    const random = this.deps.random ?? ((): number => Math.random());
    return shuffled(
      tracks.filter((track) => track !== first),
      random,
    );
  }

  /** Revokes the object URL and detaches the source so the browser can free the file. */
  private releaseFile(): void {
    if (this.objectUrl !== null) {
      this.deps.url.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.deps.element.removeAttribute('src');
    this.deps.element.load();
  }

  private setStatus(status: PlayerStatus): void {
    this.status = status;
    this.emit({ type: 'state', snapshot: this.snapshot() });
  }

  private emit(event: PlayerEvent): void {
    for (const listener of [...this.listeners]) {
      try {
        listener(event);
      } catch (error) {
        this.deps.onIssue?.(mapDomError(error, 'config'));
      }
    }
  }
}

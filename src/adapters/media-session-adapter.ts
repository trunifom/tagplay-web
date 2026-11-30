import { createError } from '../domain/errors';
import type { TagPlayError } from '../domain/errors';
import type { PlayerEvent, PlayerSnapshot } from './media-player';

/** The part of `navigator.mediaSession` that is used. */
export interface MediaSessionLike {
  metadata: unknown;
  playbackState: 'none' | 'paused' | 'playing';
  setActionHandler(
    action: string,
    handler: ((details: { seekOffset?: number; seekTime?: number }) => void) | null,
  ): void;
  setPositionState?(state?: { duration: number; position: number; playbackRate: number }): void;
}

/** What the media session needs from the player. */
export interface SessionPlayer {
  subscribe(listener: (event: PlayerEvent) => void): () => void;
  play(): Promise<unknown>;
  pause(): Promise<unknown>;
  stop(): void;
  next(): Promise<unknown>;
  previous(): Promise<unknown>;
  seekBy(seconds: number): void;
  seekTo(positionMs: number): void;
}

/** Live settings (media.seekStepSeconds, pwa.media.positionStateMinDurationSec). */
export interface MediaSessionSettings {
  seekStepSeconds: number;
  positionStateMinDurationSec: number;
}

export interface MediaSessionDeps {
  /** `navigator.mediaSession`; undefined in browsers without the API. */
  mediaSession: MediaSessionLike | undefined;
  /** `(init) => new MediaMetadata(init)`; undefined without the API. */
  createMetadata: ((init: { title: string; artist: string; album: string }) => unknown) | undefined;
  getSettings: () => MediaSessionSettings;
  onIssue?: (issue: TagPlayError) => void;
}

const MS_PER_SECOND = 1000;
const ACTIONS = [
  'play',
  'pause',
  'stop',
  'seekbackward',
  'seekforward',
  'seekto',
  'previoustrack',
  'nexttrack',
] as const;

/**
 * Connects the player to the Media Session API so lock-screen and notification controls work, shows the
 * current title and keeps the position slider in sync.
 * - `setPositionState` is only used for media of at least `pwa.media.positionStateMinDurationSec`
 *   (very short clips make some browsers throw) and only with valid numbers.
 * - A browser that rejects an action handler or a position state does not break playback: the problem is
 *   reported through `onIssue` and everything else keeps working.
 */
export class MediaSessionAdapter {
  private readonly deps: MediaSessionDeps;
  private unsubscribe: (() => void) | null = null;
  private lastTitleKey = '';

  constructor(deps: MediaSessionDeps) {
    this.deps = deps;
  }

  isSupported(): boolean {
    return this.deps.mediaSession !== undefined;
  }

  /** Starts following `player`. Calling it again replaces the previous binding. */
  attach(player: SessionPlayer): void {
    const session = this.deps.mediaSession;
    if (session === undefined) return;
    if (this.unsubscribe !== null) this.detach(); // re-attach: clean up the previous binding first
    this.unsubscribe = player.subscribe((event) => {
      if (event.type === 'error') return;
      this.onSnapshot(event.snapshot, event.type === 'progress');
    });
    const handlers: Record<
      (typeof ACTIONS)[number],
      (d: { seekOffset?: number; seekTime?: number }) => void
    > = {
      play: () => void player.play(),
      pause: () => void player.pause(),
      stop: () => player.stop(),
      seekbackward: (d) =>
        player.seekBy(-(d.seekOffset ?? this.deps.getSettings().seekStepSeconds)),
      seekforward: (d) => player.seekBy(d.seekOffset ?? this.deps.getSettings().seekStepSeconds),
      seekto: (d) => {
        if (d.seekTime !== undefined) player.seekTo(d.seekTime * MS_PER_SECOND);
      },
      previoustrack: () => void player.previous(),
      nexttrack: () => void player.next(),
    };
    for (const action of ACTIONS) this.setHandler(session, action, handlers[action]);
  }

  /** Stops following the player and clears the system UI. */
  detach(): void {
    const session = this.deps.mediaSession;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.lastTitleKey = '';
    if (session === undefined) return;
    for (const action of ACTIONS) this.setHandler(session, action, null);
    session.metadata = null;
    session.playbackState = 'none';
  }

  private setHandler(
    session: MediaSessionLike,
    action: string,
    handler: ((details: { seekOffset?: number; seekTime?: number }) => void) | null,
  ): void {
    try {
      session.setActionHandler(action, handler);
    } catch (error) {
      // Older Chrome versions throw a TypeError for actions they do not know.
      this.deps.onIssue?.(
        createError(
          'ERR_MEDIA_CODEC_UNSUPPORTED',
          `media session action "${action}" is not supported: ${error instanceof Error ? error.message : String(error)}`,
        ),
      );
    }
  }

  private onSnapshot(snapshot: PlayerSnapshot, progressOnly: boolean): void {
    const session = this.deps.mediaSession;
    if (session === undefined) return;

    if (!progressOnly) {
      session.playbackState =
        snapshot.status === 'playing'
          ? 'playing'
          : snapshot.status === 'paused'
            ? 'paused'
            : 'none';
      // Metadata only changes with the track, not on every state event.
      const titleKey = `${snapshot.trackIndex}:${snapshot.title}`;
      if (
        snapshot.title !== '' &&
        titleKey !== this.lastTitleKey &&
        this.deps.createMetadata !== undefined
      ) {
        session.metadata = this.deps.createMetadata({
          title: snapshot.title,
          artist: snapshot.subtitle,
          album: snapshot.subtitle,
        });
        this.lastTitleKey = titleKey;
      }
    }
    this.updatePosition(session, snapshot);
  }

  private updatePosition(session: MediaSessionLike, snapshot: PlayerSnapshot): void {
    const duration = snapshot.durationMs / MS_PER_SECOND;
    const position = snapshot.positionMs / MS_PER_SECOND;
    const eligible =
      session.setPositionState !== undefined &&
      Number.isFinite(duration) &&
      duration > 0 &&
      duration >= this.deps.getSettings().positionStateMinDurationSec &&
      position >= 0 &&
      position <= duration;
    if (!eligible) return;
    try {
      session.setPositionState?.({ duration, position, playbackRate: 1 });
    } catch (error) {
      this.deps.onIssue?.(
        createError(
          'ERR_MEDIA_CODEC_UNSUPPORTED',
          `media session position state rejected: ${error instanceof Error ? error.message : String(error)}`,
        ),
      );
    }
  }
}

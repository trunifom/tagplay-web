import type { DirectoryPicker } from '../../adapters/fsa-adapter';
import { MediaPlayer } from '../../adapters/media-player';
import { MediaSessionAdapter } from '../../adapters/media-session-adapter';
import type { MediaSessionLike } from '../../adapters/media-session-adapter';
import { OpfsCache } from '../../adapters/opfs-cache';
import { MediaController } from '../media-controller';
import type { AppContext } from './context';

const BYTES_PER_MB = 1024 * 1024;

/**
 * Local media: folders (File System Access, read-only), OPFS cache, the one player and the Media Session
 * (lock screen controls). One `<video>` element plays both audio and video; the UI shows it only for video.
 */
export function createMediaStack(ctx: AppContext) {
  const { config, services, reportIssue } = ctx;

  const video = document.createElement('video');
  video.setAttribute('playsinline', '');
  let player: MediaPlayer | null = null;

  const opfsCache = new OpfsCache({
    getRoot:
      typeof navigator.storage.getDirectory === 'function'
        ? () => navigator.storage.getDirectory()
        : undefined,
    getSettings: () => ({
      enabled: config().pwa.media.opfsCacheEnabled,
      maxFileBytes: config().pwa.media.opfsCacheMaxFileMb * BYTES_PER_MB,
      totalLimitBytes: config().storage.pwaOpfsCacheLimitMb * BYTES_PER_MB,
    }),
  });

  const mediaController = new MediaController({
    roots: services.mediaHandles,
    mappings: services.mappings,
    createPlayer: ({ onPosition }) => {
      player = new MediaPlayer({
        element: video,
        url: URL,
        getSettings: () => ({
          seekStepSeconds: config().media.seekStepSeconds,
          resumeSaveIntervalSec: config().media.resumeSaveIntervalSec,
          maxVolumePercent: config().kids.maxVolumePercent,
          repeatMode: config().pwa.media.repeatMode,
        }),
        random: () => Math.random(),
        onPosition,
        onIssue: reportIssue,
      });
      return player;
    },
    // `showDirectoryPicker` is Chromium-only; the controller hides the feature without it.
    picker: (
      window as unknown as { showDirectoryPicker?: DirectoryPicker }
    ).showDirectoryPicker?.bind(window),
    cache: opfsCache,
    getSettings: () => config().pwa.media,
    now: () => new Date(),
    random: () => Math.random(),
    onIssue: reportIssue,
  });
  // The controller creates the player in its constructor; TypeScript cannot see that assignment.
  const mediaPlayer = player as MediaPlayer | null;
  if (mediaPlayer === null) throw new Error('media player was not created');

  const mediaSession = new MediaSessionAdapter({
    mediaSession: (navigator as unknown as { mediaSession?: MediaSessionLike }).mediaSession,
    createMetadata:
      typeof MediaMetadata === 'function' ? (init) => new MediaMetadata(init) : undefined,
    getSettings: () => ({
      seekStepSeconds: config().media.seekStepSeconds,
      positionStateMinDurationSec: config().pwa.media.positionStateMinDurationSec,
    }),
    onIssue: reportIssue,
  });
  mediaSession.attach({
    subscribe: (listener) => mediaPlayer.subscribe(listener),
    play: () => mediaPlayer.play(),
    pause: () => mediaPlayer.pause(),
    stop: () => {
      mediaPlayer.stop();
    },
    next: () => mediaPlayer.next(),
    previous: () => mediaPlayer.previous(),
    seekBy: (seconds) => {
      mediaPlayer.seekBy(seconds);
    },
    seekTo: (ms) => {
      mediaPlayer.seekTo(ms);
    },
  });

  return { video, mediaController, mediaPlayer, mediaSession, opfsCache };
}

export type MediaStack = ReturnType<typeof createMediaStack>;

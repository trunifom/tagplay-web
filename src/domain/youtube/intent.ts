import type {
  YouTubeMusicTrackAction,
  YouTubePlaylistAction,
  YouTubeVideoAction,
} from '../actions/tag-action';
import { createError } from '../errors';
import { err, ok } from '../result';
import type { Result } from '../result';
import { PLAYLIST_ID_PATTERN, VIDEO_ID_PATTERN } from './url-parser';
import type { ParsedYouTubeUrl, YouTubeService } from './url-parser';

/** What to open: a video, a playlist or a video inside a playlist. */
export interface YouTubeTarget {
  service: YouTubeService;
  videoId: string | null;
  playlistId: string | null;
  startSeconds: number | null;
}

/** The two ways to open a target: a plain web link and an Android intent link with browser fallback. */
export interface YouTubeLink {
  service: YouTubeService;
  /** Clean web URL (only v, list, t); also used as `browser_fallback_url`. */
  httpsUrl: string;
  /** `intent://...#Intent;package=...;end` for Android Chrome. */
  intentUri: string;
  packageName: string;
}

/** Android package names of the two apps (public identifiers, not configuration). */
export const YOUTUBE_PACKAGES: Record<YouTubeService, string> = {
  youtube: 'com.google.android.youtube',
  youtube_music: 'com.google.android.apps.youtube.music',
};

const HOSTS: Record<YouTubeService, string> = {
  youtube: 'www.youtube.com',
  youtube_music: 'music.youtube.com',
};

/** Converts a stored action into a target. */
export function targetFromAction(
  action: YouTubeVideoAction | YouTubeMusicTrackAction | YouTubePlaylistAction,
): YouTubeTarget {
  switch (action.type) {
    case 'youtube_video':
      return {
        service: 'youtube',
        videoId: action.videoId,
        playlistId: null,
        startSeconds: action.startSeconds ?? null,
      };
    case 'youtube_music_track':
      return {
        service: 'youtube_music',
        videoId: action.videoId,
        playlistId: action.playlistId ?? null,
        startSeconds: null,
      };
    case 'youtube_playlist':
      return {
        service: action.targetService,
        videoId: action.firstVideoId ?? null,
        playlistId: action.playlistId,
        startSeconds: null,
      };
  }
}

/** Converts a parsed (shared) link into a target. */
export function targetFromParsed(parsed: ParsedYouTubeUrl): YouTubeTarget {
  return {
    service: parsed.service,
    videoId: parsed.videoId,
    playlistId: parsed.playlistId,
    startSeconds: parsed.startSeconds,
  };
}

/** Path and query for a target, e.g. `/watch?v=ID&list=PL&t=90`. IDs are re-validated here (defence in depth). */
function pathAndQuery(target: YouTubeTarget): Result<string> {
  const { videoId, playlistId, startSeconds, service } = target;
  if (videoId !== null && !VIDEO_ID_PATTERN.test(videoId)) {
    return err(createError('ERR_YT_INVALID_URL', 'invalid video id'));
  }
  if (playlistId !== null && !PLAYLIST_ID_PATTERN.test(playlistId)) {
    return err(createError('ERR_YT_INVALID_URL', 'invalid playlist id'));
  }
  if (videoId === null && playlistId === null) {
    return err(createError('ERR_YT_INVALID_URL', 'no video or playlist id'));
  }
  if (videoId === null) return ok(`/playlist?list=${String(playlistId)}`);
  let path = `/watch?v=${videoId}`;
  if (playlistId !== null) {
    path += `&list=${playlistId}`;
    // Direct playlist start: YouTube honours playnext, YouTube Music needs only v + list.
    if (service === 'youtube') path += '&playnext=1';
  }
  if (startSeconds !== null) path += `&t=${startSeconds}`;
  return ok(path);
}

/**
 * Builds the links for a target. Chrome refuses to launch external apps without a fresh touch gesture,
 * so the intent link is meant for an `<a href>` the user taps (1-tap action card). The https URL is the
 * `browser_fallback_url`: if the app is not installed, Android opens it in the browser instead.
 * Everything that ends up in a URL is validated or percent-encoded, so stored data cannot inject
 * additional intent parameters.
 */
export function buildYouTubeLink(
  target: YouTubeTarget,
  options: { withBrowserFallback: boolean },
): Result<YouTubeLink> {
  const path = pathAndQuery(target);
  if (!path.ok) return path;
  const host = HOSTS[target.service];
  const packageName = YOUTUBE_PACKAGES[target.service];
  const httpsUrl = `https://${host}${path.value}`;
  const fallback = options.withBrowserFallback
    ? `S.browser_fallback_url=${encodeURIComponent(httpsUrl)};`
    : '';
  return ok({
    service: target.service,
    httpsUrl,
    intentUri: `intent://${host}${path.value}#Intent;package=${packageName};scheme=https;${fallback}end`,
    packageName,
  });
}

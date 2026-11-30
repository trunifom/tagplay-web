import { createError } from '../errors';
import { err, ok } from '../result';
import type { Result } from '../result';
import type { YouTubeTarget } from './intent';
import { PLAYLIST_ID_PATTERN, VIDEO_ID_PATTERN } from './url-parser';

/**
 * YouTube policy: an embedded player must be visible and at least 200 x 200 px. Hiding it or shrinking it
 * to play audio only is not allowed (Pflichtenheft 1.3). This is a policy constant, not a setting.
 */
export const MIN_EMBED_PX = 200;

export interface EmbedOptions {
  autoplay: boolean;
  /** youtube-nocookie.com instead of youtube.com. */
  privacyMode: boolean;
}

/** Rejects embed sizes below the YouTube minimum (ERR_CONFIG_VALUE_OUT_OF_RANGE). */
export function validateEmbedSize(
  widthPx: number,
  heightPx: number,
): Result<{ width: number; height: number }> {
  if (
    !Number.isFinite(widthPx) ||
    !Number.isFinite(heightPx) ||
    widthPx < MIN_EMBED_PX ||
    heightPx < MIN_EMBED_PX
  ) {
    return err(
      createError(
        'ERR_CONFIG_VALUE_OUT_OF_RANGE',
        `embedded player must be at least ${MIN_EMBED_PX}x${MIN_EMBED_PX} px`,
      ),
    );
  }
  return ok({ width: Math.round(widthPx), height: Math.round(heightPx) });
}

/**
 * Builds the iframe URL for a target: `/embed/<id>` for videos, `/embed/videoseries?list=` for playlists.
 * Only YouTube hosts are ever produced. Videos from YouTube Music play in the normal YouTube player.
 */
export function buildEmbedUrl(target: YouTubeTarget, options: EmbedOptions): Result<string> {
  const { videoId, playlistId, startSeconds } = target;
  if (videoId !== null && !VIDEO_ID_PATTERN.test(videoId)) {
    return err(createError('ERR_YT_INVALID_URL', 'invalid video id'));
  }
  if (playlistId !== null && !PLAYLIST_ID_PATTERN.test(playlistId)) {
    return err(createError('ERR_YT_INVALID_URL', 'invalid playlist id'));
  }
  if (videoId === null && playlistId === null) {
    return err(createError('ERR_YT_INVALID_URL', 'no video or playlist id'));
  }
  const host = options.privacyMode ? 'www.youtube-nocookie.com' : 'www.youtube.com';
  const params = new URLSearchParams();
  params.set('autoplay', options.autoplay ? '1' : '0');
  params.set('playsinline', '1');
  params.set('rel', '0');
  if (startSeconds !== null) params.set('start', String(startSeconds));
  if (videoId === null) {
    params.set('list', String(playlistId));
    return ok(`https://${host}/embed/videoseries?${params.toString()}`);
  }
  if (playlistId !== null) params.set('list', playlistId);
  return ok(`https://${host}/embed/${videoId}?${params.toString()}`);
}

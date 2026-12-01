import { createError } from '../errors';
import { err, ok } from '../result';
import type { Result } from '../result';

export type YouTubeService = 'youtube' | 'youtube_music';
export type YouTubeUrlKind = 'video' | 'playlist' | 'video_in_playlist';

export interface ParsedYouTubeUrl {
  service: YouTubeService;
  kind: YouTubeUrlKind;
  videoId: string | null;
  playlistId: string | null;
  startSeconds: number | null;
  /** Sanitized URL: only v, list and t are kept (si and tracking removed). */
  canonicalUrl: string;
}

export const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
export const PLAYLIST_ID_PATTERN = /^[A-Za-z0-9_-]{10,64}$/;

const MUSIC_HOST = 'music.youtube.com';
const SHORT_HOST = 'youtu.be';
const WEB_HOSTS: ReadonlySet<string> = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);
const ID_PATH_PREFIXES: ReadonlySet<string> = new Set(['shorts', 'embed', 'live']);
const NATIVE_SCHEME = 'vnd.youtube';
const NATIVE_URL = /^vnd\.youtube:(?:\/\/)?([A-Za-z0-9_-]{11})(?:[?&].*)?$/i;
const SCHEME = /^([a-z][a-z0-9+.-]*):/i;
const TIME_PATTERN = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
/** Longest start offset accepted (24 h). Larger values are nonsense (or overflow into "1e+23") and are dropped. */
export const MAX_START_SECONDS = 86_400;

const invalid = (detail: string): Result<never> => err(createError('ERR_YT_INVALID_URL', detail));

function parseStartSeconds(params: URLSearchParams): number | null {
  const raw = params.get('t') ?? params.get('start');
  const match = raw === null || raw === '' ? null : TIME_PATTERN.exec(raw);
  if (match === null) return null;
  const [, hours, minutes, seconds] = match;
  const total =
    Number(hours ?? 0) * SECONDS_PER_HOUR +
    Number(minutes ?? 0) * SECONDS_PER_MINUTE +
    Number(seconds ?? 0);
  // An implausible offset is ignored (the video starts at 0) instead of producing a broken link.
  return Number.isSafeInteger(total) && total <= MAX_START_SECONDS ? total : null;
}

function canonicalUrl(
  service: YouTubeService,
  videoId: string | null,
  playlistId: string | null,
  startSeconds: number | null,
): string {
  const host = service === 'youtube_music' ? MUSIC_HOST : 'www.youtube.com';
  if (videoId === null) return `https://${host}/playlist?list=${String(playlistId)}`;
  let url = `https://${host}/watch?v=${videoId}`;
  if (playlistId !== null) url += `&list=${playlistId}`;
  if (startSeconds !== null) url += `&t=${startSeconds}`;
  return url;
}

function build(
  service: YouTubeService,
  videoId: string | null,
  playlistId: string | null,
  startSeconds: number | null,
): Result<ParsedYouTubeUrl> {
  const kind: YouTubeUrlKind =
    videoId === null ? 'playlist' : playlistId === null ? 'video' : 'video_in_playlist';
  return ok({
    service,
    kind,
    videoId,
    playlistId,
    startSeconds,
    canonicalUrl: canonicalUrl(service, videoId, playlistId, startSeconds),
  });
}

/**
 * Parses YouTube/YouTube Music links (watch?v=, youtu.be, shorts, embed, live, playlist?list=, v+list).
 * Only schemes from `nfc.profiles.json` (allowedUrlSchemes) and known YouTube hosts are accepted;
 * `si` and other tracking parameters are removed. Every rejection is ERR_YT_INVALID_URL.
 */
export function parseYouTubeUrl(
  input: string,
  allowedSchemes: readonly string[],
): Result<ParsedYouTubeUrl> {
  const text = input.trim();
  const scheme = SCHEME.exec(text)?.[1]?.toLowerCase();
  if (scheme === undefined || !allowedSchemes.includes(scheme))
    return invalid('scheme not allowed');

  if (scheme === NATIVE_SCHEME) {
    const id = NATIVE_URL.exec(text)?.[1];
    return id === undefined
      ? invalid('invalid vnd.youtube link')
      : build('youtube', id, null, null);
  }

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return invalid('not a valid URL');
  }
  if (url.username !== '' || url.password !== '') return invalid('credentials in URL');

  const host = url.hostname.toLowerCase();
  const isShort = host === SHORT_HOST;
  const isMusic = host === MUSIC_HOST;
  if (!isShort && !isMusic && !WEB_HOSTS.has(host)) return invalid('host is not YouTube');

  const segments = url.pathname.split('/').filter((segment) => segment !== '');
  const [first, second] = segments;
  let videoId: string | null = null;
  if (isShort) {
    videoId = first ?? null;
  } else if (first === 'watch') {
    videoId = url.searchParams.get('v');
  } else if (first !== undefined && ID_PATH_PREFIXES.has(first)) {
    videoId = second ?? null;
  } else if (first !== 'playlist') {
    return invalid('unsupported YouTube path');
  }
  const playlistId = url.searchParams.get('list');

  if (videoId !== null && !VIDEO_ID_PATTERN.test(videoId)) return invalid('invalid video id');
  if (playlistId !== null && !PLAYLIST_ID_PATTERN.test(playlistId))
    return invalid('invalid playlist id');
  if (videoId === null && playlistId === null) return invalid('no video or playlist id');

  return build(
    isMusic ? 'youtube_music' : 'youtube',
    videoId,
    playlistId,
    parseStartSeconds(url.searchParams),
  );
}

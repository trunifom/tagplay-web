import { MAX_LABEL_LENGTH } from '../library/filter';
import type { ParsedYouTubeUrl } from './url-parser';

/** What YouTube's oEmbed endpoint tells us about a video or playlist (the parts TagPlay uses). */
export interface OEmbedInfo {
  /** Clean title, at most `MAX_LABEL_LENGTH` characters. */
  title: string;
  authorName: string | null;
}

const OEMBED_ENDPOINT = 'https://www.youtube.com/oembed';

/**
 * The oEmbed request URL for a parsed link. Videos use the plain watch URL (also for YouTube Music: the
 * oEmbed service only knows www.youtube.com) and playlists the playlist URL. Only whitelisted ids are sent;
 * nothing else about the user leaves the device.
 */
export function oembedRequestUrl(
  parsed: Pick<ParsedYouTubeUrl, 'videoId' | 'playlistId'>,
): string | null {
  let target: string;
  if (parsed.videoId !== null) target = `https://www.youtube.com/watch?v=${parsed.videoId}`;
  else if (parsed.playlistId !== null)
    target = `https://www.youtube.com/playlist?list=${parsed.playlistId}`;
  else return null;
  return `${OEMBED_ENDPOINT}?format=json&url=${encodeURIComponent(target)}`;
}

/**
 * Control characters, invisible formatting characters and the bidirectional overrides (U+202A-202E, U+2066-2069:
 * they can make a foreign title read backwards or hide text) are replaced by a space.
 */
const UNWANTED =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;

/**
 * Removes unwanted characters and collapses whitespace; shortens to the label limit with an ellipsis. The text is
 * cut by code points, never inside a surrogate pair (an emoji).
 */
export function cleanTitle(raw: string): string {
  const text = raw.replace(UNWANTED, ' ').replace(/\s+/g, ' ').trim();
  const chars = Array.from(text);
  if (chars.length <= MAX_LABEL_LENGTH) return text;
  return `${chars
    .slice(0, MAX_LABEL_LENGTH - 1)
    .join('')
    .trimEnd()}…`;
}

/** Validates the JSON of an oEmbed answer. Returns `null` for anything unusable (missing/empty title). */
export function parseOembedResponse(json: unknown): OEmbedInfo | null {
  if (typeof json !== 'object' || json === null) return null;
  const record = json as Record<string, unknown>;
  const title = typeof record['title'] === 'string' ? cleanTitle(record['title']) : '';
  if (title === '') return null;
  const author = typeof record['author_name'] === 'string' ? cleanTitle(record['author_name']) : '';
  return { title, authorName: author === '' ? null : author };
}

import { MAX_LABEL_LENGTH } from '../library/filter';
import type { ParsedYouTubeUrl } from './url-parser';

/** What YouTube's oEmbed endpoint tells us about a video or playlist (the parts TagPlay uses). */
export interface OEmbedInfo {
  /** Clean title, at most `MAX_LABEL_LENGTH` characters. */
  title: string;
  authorName: string | null;
}

export const OEMBED_ENDPOINT = 'https://www.youtube.com/oembed';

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

/** Removes control characters and collapses whitespace; shortens to the label limit with an ellipsis. */
export function cleanTitle(raw: string): string {
  const noControls = Array.from(raw, (char) => {
    const code = char.charCodeAt(0);
    return code < 32 || code === 127 ? ' ' : char;
  }).join('');
  const text = noControls.replace(/\s+/g, ' ').trim();
  return text.length <= MAX_LABEL_LENGTH
    ? text
    : `${text.slice(0, MAX_LABEL_LENGTH - 1).trimEnd()}…`;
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

import { createError } from '../errors';
import { err, ok } from '../result';
import type { Result } from '../result';

/**
 * Cover images (Pflichtenheft 7.1 "Cover- und Icon-First"). A mapping points to its cover with
 * `visual.coverImageRef`:
 *  - `cover:<id>`  an image stored on this device (and embedded in JSON backups),
 *  - `yt:<videoId>` the YouTube thumbnail (loaded from i.ytimg.com only while online and only when
 *    `media.fetchOEmbedMetadata` allows internet use),
 *  - `null`         no cover: the icon and colour of the tile are shown.
 */
export type CoverRef = { kind: 'stored'; id: string } | { kind: 'youtube'; videoId: string };

const STORED_PREFIX = 'cover:';
const YOUTUBE_PREFIX = 'yt:';
const ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

/** Longest accepted data URI (characters). A 256 px JPEG is about 20-40 kB, so this is generous but bounded. */
export const MAX_COVER_DATA_URI_LENGTH = 200_000;
/** Edge length (px) cover images are scaled down to before they are stored. */
export const COVER_MAX_EDGE_PX = 256;

const DATA_URI_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export const storedCoverRef = (id: string): string => `${STORED_PREFIX}${id}`;
export const youtubeCoverRef = (videoId: string): string => `${YOUTUBE_PREFIX}${videoId}`;

/** Parses a `coverImageRef`; anything that is not exactly one of the known forms yields `null`. */
export function parseCoverRef(ref: string | null | undefined): CoverRef | null {
  if (typeof ref !== 'string') return null;
  if (ref.startsWith(STORED_PREFIX)) {
    const id = ref.slice(STORED_PREFIX.length);
    return ID_PATTERN.test(id) ? { kind: 'stored', id } : null;
  }
  if (ref.startsWith(YOUTUBE_PREFIX)) {
    const videoId = ref.slice(YOUTUBE_PREFIX.length);
    return VIDEO_ID_PATTERN.test(videoId) ? { kind: 'youtube', videoId } : null;
  }
  return null;
}

/** The thumbnail URL of a YouTube video (the host is on the CSP image allow-list). */
export const youtubeThumbnailUrl = (videoId: string): string =>
  `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

/**
 * Checks that text is a small, base64 image data URI of an allowed type. Cover data comes from the user and
 * from imported files, so it is validated before it is stored or shown (no SVG: it could carry scripts).
 */
export function validateCoverDataUri(value: unknown): Result<string> {
  if (typeof value !== 'string' || value.length > MAX_COVER_DATA_URI_LENGTH) {
    return err(createError('ERR_CONFIG_VALUE_OUT_OF_RANGE', 'cover image missing or too large'));
  }
  if (!DATA_URI_PATTERN.test(value)) {
    return err(
      createError('ERR_CONFIG_SCHEMA_INVALID', 'cover image must be a jpeg, png or webp data URI'),
    );
  }
  return ok(value);
}

/** True for ids the repository may hand out / accept (also used when importing a backup). */
export const isValidCoverId = (id: string): boolean => ID_PATTERN.test(id);

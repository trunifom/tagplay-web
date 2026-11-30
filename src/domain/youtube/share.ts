import { createError } from '../errors';
import { MAX_LABEL_LENGTH } from '../library/filter';
import { err, ok } from '../result';
import type { Result } from '../result';
import { parseYouTubeUrl } from './url-parser';
import type { ParsedYouTubeUrl } from './url-parser';

/** The Web Share Target route declared in the manifest (`share_target.action`). */
export const SHARE_TARGET_PATH = '/share-target';

/** A YouTube link that was shared to the installed PWA. */
export interface ShareIntent {
  /** Title of the shared page, if the sharing app sent one. */
  title: string;
  parsed: ParsedYouTubeUrl;
}

const URL_IN_TEXT = /https:\/\/[^\s<>"']+/i;
/** Share sheets append the link to a sentence ("Watch this: https://..."); strip it for the title. */
const MAX_TITLE_LENGTH = MAX_LABEL_LENGTH;

export function isShareTargetPath(pathname: string): boolean {
  return pathname === SHARE_TARGET_PATH || pathname === `${SHARE_TARGET_PATH}/`;
}

/**
 * Reads the query of a Web Share Target request (`?title=&text=&url=`) and extracts a YouTube link.
 * Android apps are inconsistent: the link may be in `url` or only somewhere inside `text`. Tracking
 * parameters (`si`) are removed by the YouTube parser; only https links on YouTube hosts are accepted.
 * Anything else is ERR_YT_INVALID_URL (the user sees a friendly message, nothing is stored).
 */
export function parseShareParams(search: string): Result<ShareIntent> {
  const params = new URLSearchParams(search);
  const text = params.get('text') ?? '';
  const candidate = params.get('url') ?? URL_IN_TEXT.exec(text)?.[0];
  if (candidate === undefined) {
    return err(createError('ERR_YT_INVALID_URL', 'no link in the shared content'));
  }
  const parsed = parseYouTubeUrl(candidate, ['https']);
  if (!parsed.ok) return parsed;
  const sharedTitle = params.get('title') ?? '';
  const textTitle = text.replace(URL_IN_TEXT, '').trim();
  const title = (sharedTitle.trim() || textTitle).slice(0, MAX_TITLE_LENGTH);
  return ok({ title, parsed: parsed.value });
}

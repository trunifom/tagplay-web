import { createError } from '../domain/errors';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import { oembedRequestUrl, parseOembedResponse } from '../domain/youtube/oembed';
import type { OEmbedInfo } from '../domain/youtube/oembed';
import type { ParsedYouTubeUrl } from '../domain/youtube/url-parser';

/** The part of `fetch` that is used (injectable for tests). */
export type FetchLike = (
  url: string,
  init: { signal: AbortSignal; credentials: 'omit'; referrerPolicy: 'no-referrer' },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface OEmbedClientDeps {
  fetchFn: FetchLike;
  /** Live settings: `media.fetchOEmbedMetadata` and `pwa.youtube.oembedTimeoutMs`. */
  getSettings: () => { enabled: boolean; timeoutMs: number };
  isOnline?: () => boolean;
  /** Timer seam for the timeout (defaults to setTimeout/clearTimeout). */
  setTimeoutFn?: (task: () => void, ms: number) => unknown;
  clearTimeoutFn?: (handle: unknown) => void;
}

/**
 * Looks up the title of a YouTube link through YouTube's public oEmbed endpoint. This is the only place the app
 * contacts the internet for metadata, so it is controlled by `media.fetchOEmbedMetadata` (default on, switchable in the settings), sends no cookies
 * and no referrer, only a whitelisted video/playlist id, and gives up after a timeout. Every failure is a
 * typed error: offline -> ERR_YT_OFFLINE, anything else -> ERR_YT_OEMBED_FAILED. The caller treats both as
 * "enter the name by hand", never as a blocking problem.
 */
export class OEmbedClient {
  constructor(private readonly deps: OEmbedClientDeps) {}

  isEnabled(): boolean {
    return this.deps.getSettings().enabled;
  }

  async fetch(
    parsed: Pick<ParsedYouTubeUrl, 'videoId' | 'playlistId'>,
  ): Promise<Result<OEmbedInfo>> {
    const settings = this.deps.getSettings();
    if (!settings.enabled)
      return err(createError('ERR_YT_OEMBED_FAILED', 'metadata lookup is switched off'));
    const url = oembedRequestUrl(parsed);
    if (url === null)
      return err(createError('ERR_YT_OEMBED_FAILED', 'link has no video or playlist id'));
    if (this.deps.isOnline?.() === false)
      return err(createError('ERR_YT_OFFLINE', 'browser is offline'));

    const controller = new AbortController();
    const setTimer = this.deps.setTimeoutFn ?? ((task, ms) => globalThis.setTimeout(task, ms));
    const clearTimer =
      this.deps.clearTimeoutFn ?? ((handle) => globalThis.clearTimeout(handle as number));
    const timer = setTimer(() => {
      controller.abort();
    }, settings.timeoutMs);
    try {
      const response = await this.deps.fetchFn(url, {
        signal: controller.signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (!response.ok) {
        return err(createError('ERR_YT_OEMBED_FAILED', `oEmbed answered ${response.status}`));
      }
      const info = parseOembedResponse(await response.json());
      return info === null
        ? err(createError('ERR_YT_OEMBED_FAILED', 'oEmbed answer has no usable title'))
        : ok(info);
    } catch (error) {
      const name = (error as { name?: unknown }).name;
      if (name === 'AbortError')
        return err(createError('ERR_YT_OEMBED_FAILED', 'oEmbed timed out'));
      // fetch() rejects with a TypeError when there is no network or the request is blocked (CORS, CSP).
      if (name === 'TypeError') return err(createError('ERR_YT_OFFLINE', 'network request failed'));
      return err(
        createError('ERR_YT_OEMBED_FAILED', error instanceof Error ? error.message : String(error)),
      );
    } finally {
      clearTimer(timer);
    }
  }
}

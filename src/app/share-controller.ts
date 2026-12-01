import type { TagAction } from '../domain/actions/tag-action';
import type { TagMapping } from '../domain/backup/types';
import { createError } from '../domain/errors';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import { isShareTargetPath, parseShareParams } from '../domain/youtube/share';
import type { ShareIntent } from '../domain/youtube/share';
import type { NewMapping } from '../storage/mapping-repository';

export type ShareListener = (pending: ShareIntent | null) => void;

export interface ShareControllerDeps {
  mappings: { create(input: NewMapping): Promise<Result<TagMapping>> };
  /** Live setting pwa.share.enabled. */
  isEnabled: () => boolean;
  /** URL path the app is served under (Vite BASE_URL); default "/". */
  basePath?: string;
}

/** Display names used when the sharing app sent no title. */
const DEFAULT_LABEL = { youtube: 'YouTube', youtube_music: 'YouTube Music' } as const;

/**
 * Turns a shared link into the action a tag should trigger:
 * a video -> `youtube_video`, a YouTube Music video -> `youtube_music_track`, a playlist (or a video inside
 * a playlist on YouTube) -> `youtube_playlist`. The URL has already been cleaned by the parser.
 */
export function actionFromShare(share: ShareIntent): TagAction {
  const { service, videoId, playlistId, startSeconds } = share.parsed;
  if (service === 'youtube_music' && videoId !== null) {
    return { type: 'youtube_music_track', videoId, playlistId };
  }
  if (playlistId !== null) {
    return {
      type: 'youtube_playlist',
      playlistId,
      firstVideoId: videoId,
      targetService: service,
      shuffle: false,
      autoplayHint: true,
    };
  }
  // A shared link without playlist always has a video id (the parser guarantees one of the two).
  return {
    type: 'youtube_video',
    videoId: videoId as string,
    startSeconds,
    openMode: 'native_app',
  };
}

/**
 * Receives links shared to the installed PWA (Web Share Target) and assigns them to a tag. The flow is:
 * share a YouTube link to TagPlay -> the app shows "link ready" -> scan a new tag -> "assign now".
 * The pending share lives only in memory; nothing is stored until the user assigns it.
 */
export class ShareController {
  private readonly deps: ShareControllerDeps;
  private readonly listeners = new Set<ShareListener>();
  private current: ShareIntent | null = null;

  constructor(deps: ShareControllerDeps) {
    this.deps = deps;
  }

  pending(): ShareIntent | null {
    return this.current;
  }

  onPending(listener: ShareListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Handles the page URL at startup. Returns `ok(null)` for ordinary page loads and when sharing is
   * switched off; a share request with an unusable link returns the error to show. The share query is
   * removed from the address bar afterwards so a reload does not process it twice.
   */
  consumeLocation(
    location: { pathname: string; search: string },
    replaceUrl: (url: string) => void,
  ): Result<ShareIntent | null> {
    // Read the query first: `window.location` is a live object, and replaceUrl() changes it at once.
    const { pathname, search } = location;
    const basePath = this.deps.basePath ?? '/';
    if (!isShareTargetPath(pathname, basePath)) return ok(null);
    replaceUrl(basePath);
    if (!this.deps.isEnabled()) return ok(null);
    const share = parseShareParams(search);
    if (!share.ok) return share;
    this.set(share.value);
    return ok(share.value);
  }

  clear(): void {
    this.set(null);
  }

  /** Creates the mapping `tagKey -> shared link` and clears the pending share on success. */
  async assignTo(tagKey: string): Promise<Result<TagMapping>> {
    const share = this.current;
    if (share === null) return err(createError('ERR_YT_INVALID_URL', 'no shared link is waiting'));
    const created = await this.deps.mappings.create({
      tagKey,
      label: share.title || DEFAULT_LABEL[share.parsed.service],
      action: actionFromShare(share),
    });
    if (created.ok) this.set(null);
    return created;
  }

  private set(share: ShareIntent | null): void {
    this.current = share;
    for (const listener of [...this.listeners]) listener(share);
  }
}

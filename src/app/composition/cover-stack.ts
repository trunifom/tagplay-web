import { createBrowserImageEnv, resizeToCoverDataUri } from '../../adapters/image-resize';
import { OEmbedClient } from '../../adapters/oembed-client';
import type { TagAction } from '../../domain/actions/tag-action';
import { youtubeCoverRef } from '../../domain/covers/cover';
import { CoverService } from '../cover-service';
import type { AppContext } from './context';
import type { MediaStack } from './media-stack';

/** Directory part of a relative path: "Hoerspiele/Folge1.mp3" -> "Hoerspiele", "a.mp3" -> "". */
const directoryOf = (relativePath: string): string =>
  relativePath.slice(0, Math.max(0, relativePath.lastIndexOf('/')));

/**
 * Cover images and YouTube titles: the cover service (upload, resolve, clean up), the opt-in oEmbed client and
 * the rule that picks a cover when a tag is assigned (YouTube thumbnail reference or a cover.jpg next to the media).
 */
export function createCoverStack(ctx: AppContext, media: MediaStack) {
  const { config, services, reportIssue } = ctx;
  const imageEnv = createBrowserImageEnv();

  const service = new CoverService({
    covers: services.covers,
    mappings: services.mappings,
    resize: (file) =>
      resizeToCoverDataUri(file, imageEnv, {
        maxEdgePx: config().pwa.covers.maxEdgePx,
        jpegQuality: config().pwa.covers.jpegQuality,
      }),
    getSettings: () => ({
      youtubeThumbnails: config().pwa.covers.youtubeThumbnails,
      fetchMetadata: config().media.fetchOEmbedMetadata,
    }),
  });

  const oembed = new OEmbedClient({
    fetchFn: (url, init) => window.fetch(url, init),
    getSettings: () => ({
      enabled: config().media.fetchOEmbedMetadata,
      timeoutMs: config().pwa.youtube.oembedTimeoutMs,
    }),
    isOnline: () => navigator.onLine,
  });

  /**
   * The cover reference for a newly assigned action, or `null`. YouTube actions always get the thumbnail
   * reference (it is only loaded while the settings allow it); local media gets a copy of the folder's cover
   * image when `pwa.covers.autoFromFolder` is on. Failures are logged and never block the assignment.
   */
  async function coverRefFor(action: TagAction): Promise<string | null> {
    switch (action.type) {
      case 'youtube_video':
      case 'youtube_music_track':
        return youtubeCoverRef(action.videoId);
      case 'youtube_playlist':
        return action.firstVideoId ? youtubeCoverRef(action.firstVideoId) : null;
      case 'local_audio':
      case 'local_video':
      case 'local_folder_playlist': {
        if (!config().pwa.covers.autoFromFolder) return null;
        const folder =
          action.type === 'local_folder_playlist'
            ? action.relativeFolderPath
            : directoryOf(action.relativePath);
        const file = await media.mediaController.findCover(folder);
        if (file === null) return null;
        const stored = await service.addFromFile(file);
        if (stored.ok) return stored.value;
        reportIssue(stored.error);
        return null;
      }
      default:
        return null;
    }
  }

  return { service, oembed, coverRefFor };
}

export type CoverStack = ReturnType<typeof createCoverStack>;

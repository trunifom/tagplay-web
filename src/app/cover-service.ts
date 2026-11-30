import {
  parseCoverRef,
  storedCoverRef,
  usedCoverIds,
  youtubeThumbnailUrl,
} from '../domain/covers/cover';
import type { TagMapping } from '../domain/backup/types';
import { ok } from '../domain/result';
import type { Result } from '../domain/result';

export interface CoverServiceDeps {
  covers: {
    add(dataUri: string): Promise<Result<string>>;
    get(id: string): Promise<Result<string | null>>;
    removeUnused(usedIds: ReadonlySet<string>): Promise<Result<number>>;
  };
  mappings: { list(): Promise<Result<TagMapping[]>> };
  /** Scales an image file to a small JPEG data URI (adapters/image-resize with the live settings). */
  resize: (file: Blob) => Promise<Result<string>>;
  /** Live: YouTube thumbnails are shown only when both are on (they load from the internet). */
  getSettings: () => { youtubeThumbnails: boolean; fetchMetadata: boolean };
}

/**
 * Cover images for tiles and cards: stores uploaded or folder images, resolves a `coverImageRef` to something an
 * `<img>` can show, and removes images that no mapping uses any more. Resolving never fails: a missing or
 * disabled cover simply yields `null` and the UI shows the icon instead.
 */
export class CoverService {
  private readonly cache = new Map<string, string | null>();

  constructor(private readonly deps: CoverServiceDeps) {}

  /** Scales and stores an image file; resolves to the `coverImageRef` to save in the mapping. */
  async addFromFile(file: Blob): Promise<Result<string>> {
    const resized = await this.deps.resize(file);
    if (!resized.ok) return resized;
    const id = await this.deps.covers.add(resized.value);
    return id.ok ? ok(storedCoverRef(id.value)) : id;
  }

  /** What an `<img src>` can show for this reference, or `null` (no cover, unknown, offline-only and disabled). */
  async resolve(ref: string | null | undefined): Promise<string | null> {
    const parsed = parseCoverRef(ref);
    if (parsed === null) return null;
    if (parsed.kind === 'youtube') {
      const { youtubeThumbnails, fetchMetadata } = this.deps.getSettings();
      return youtubeThumbnails && fetchMetadata ? youtubeThumbnailUrl(parsed.videoId) : null;
    }
    const key = storedCoverRef(parsed.id);
    if (this.cache.has(key)) return this.cache.get(key) ?? null;
    const stored = await this.deps.covers.get(parsed.id);
    const dataUri = stored.ok ? stored.value : null;
    if (stored.ok) this.cache.set(key, dataUri); // a failing read is not cached: it may work next time
    return dataUri;
  }

  /** Deletes images no mapping points to. Returns how many were removed. */
  async collectGarbage(): Promise<Result<number>> {
    const mappings = await this.deps.mappings.list();
    if (!mappings.ok) return mappings;
    const removed = await this.deps.covers.removeUnused(
      usedCoverIds(mappings.value.map((mapping) => mapping.visual)),
    );
    if (removed.ok && removed.value > 0) this.cache.clear();
    return removed;
  }
}

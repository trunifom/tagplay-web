import { mapDomError } from '../domain/error-mapper';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';

/** The parts of the OPFS (Origin Private File System) handles that are used. */
export interface OpfsWritable {
  write(data: Blob): Promise<void>;
  close(): Promise<void>;
}
export interface OpfsFileHandle {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<OpfsWritable>;
}
export interface OpfsDirectory {
  getFileHandle(name: string, options?: { create?: boolean }): Promise<OpfsFileHandle>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<OpfsDirectory>;
  removeEntry(name: string): Promise<void>;
  values(): AsyncIterable<OpfsFileHandle | { readonly kind: 'directory'; readonly name: string }>;
}

/** Live settings: pwa.media.opfsCache* and storage.pwaOpfsCacheLimitMb, converted to bytes. */
export interface OpfsSettings {
  enabled: boolean;
  /** Only files up to this size are cached. */
  maxFileBytes: number;
  /** Total size of the cache; the oldest files are evicted to stay below it. */
  totalLimitBytes: number;
}

export interface OpfsCacheDeps {
  /** `() => navigator.storage.getDirectory()`; undefined in browsers without OPFS. */
  getRoot: (() => Promise<OpfsDirectory>) | undefined;
  getSettings: () => OpfsSettings;
}

export interface CacheUsage {
  files: number;
  bytes: number;
}

/** Name of the sub-directory inside the OPFS root that holds the cached media. */
const CACHE_DIRECTORY = 'media-cache';

/** FNV-1a 32-bit hash as 8 hex digits. Used to build short, filesystem-safe cache keys. */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Cache key for a media file. Size and modification time are part of the key, so a changed file is a new
 * entry and stale copies are never played. Two hashes (of different strings) make collisions negligible.
 */
export function cacheKeyFor(
  rootId: string,
  relativePath: string,
  size: number,
  lastModified: number,
): string {
  const identity = `${rootId}\n${relativePath}\n${size}\n${lastModified}`;
  return `${fnv1a(identity)}${fnv1a(identity.split('').reverse().join(''))}-${size}`;
}

/**
 * Optional OPFS cache for small, frequently played files. Playing from OPFS avoids re-reading the file via
 * the (slower, permission-gated) File System Access handle. Everything is best effort: a failing cache
 * never blocks playback, callers fall back to the original file.
 *
 * Eviction removes the oldest files first until the new file fits into `totalLimitBytes`.
 * Every write ends with `await writable.close()` (the flush).
 */
export class OpfsCache {
  private readonly deps: OpfsCacheDeps;

  constructor(deps: OpfsCacheDeps) {
    this.deps = deps;
  }

  isSupported(): boolean {
    return this.deps.getRoot !== undefined;
  }

  private async directory(): Promise<OpfsDirectory> {
    const getRoot = this.deps.getRoot;
    if (getRoot === undefined) throw new DOMException('OPFS is not available', 'NotSupportedError');
    return (await getRoot()).getDirectoryHandle(CACHE_DIRECTORY, { create: true });
  }

  /** The cached copy, or `null` when there is none (or the cache is off/unsupported). */
  async get(key: string): Promise<Result<File | null>> {
    if (!this.isSupported() || !this.deps.getSettings().enabled) return ok(null);
    try {
      const directory = await this.directory();
      try {
        return ok(await (await directory.getFileHandle(key)).getFile());
      } catch (error) {
        if ((error as { name?: unknown }).name === 'NotFoundError') return ok(null);
        throw error;
      }
    } catch (error) {
      return err(mapDomError(error, 'storage'));
    }
  }

  /**
   * Stores `file` and returns the cached copy. Resolves to `null` when the file is not cacheable
   * (cache disabled/unsupported, file larger than the per-file or total limit).
   */
  async put(key: string, file: File): Promise<Result<File | null>> {
    const settings = this.deps.getSettings();
    if (!this.isSupported() || !settings.enabled) return ok(null);
    if (file.size > settings.maxFileBytes || file.size > settings.totalLimitBytes) return ok(null);
    try {
      const directory = await this.directory();
      await this.evictFor(directory, file.size, settings.totalLimitBytes, key);
      const handle = await directory.getFileHandle(key, { create: true });
      const writable = await handle.createWritable();
      await writable.write(file);
      await writable.close(); // mandatory flush
      return ok(await handle.getFile());
    } catch (error) {
      await this.discard(key);
      return err(mapDomError(error, 'storage'));
    }
  }

  /** Removes a half-written entry. Best effort: the write error that led here is the one that is reported. */
  private async discard(key: string): Promise<void> {
    try {
      await (await this.directory()).removeEntry(key);
    } catch {
      // Nothing left to clean up (or the cache itself is broken); the caller already reports the real error.
    }
  }

  /** Number of cached files and their total size. */
  async usage(): Promise<Result<CacheUsage>> {
    if (!this.isSupported()) return ok({ files: 0, bytes: 0 });
    try {
      const entries = await this.listFiles(await this.directory());
      return ok({ files: entries.length, bytes: entries.reduce((sum, e) => sum + e.file.size, 0) });
    } catch (error) {
      return err(mapDomError(error, 'storage'));
    }
  }

  /** Deletes the whole cache. */
  async clear(): Promise<Result<void>> {
    if (!this.isSupported()) return ok(undefined);
    try {
      const directory = await this.directory();
      for (const entry of await this.listFiles(directory)) await directory.removeEntry(entry.name);
      return ok(undefined);
    } catch (error) {
      return err(mapDomError(error, 'storage'));
    }
  }

  private async listFiles(directory: OpfsDirectory): Promise<Array<{ name: string; file: File }>> {
    const files: Array<{ name: string; file: File }> = [];
    for await (const entry of directory.values()) {
      if (entry.kind === 'file') files.push({ name: entry.name, file: await entry.getFile() });
    }
    return files;
  }

  /** Removes the oldest cached files until `incomingBytes` fit below `limitBytes`. */
  private async evictFor(
    directory: OpfsDirectory,
    incomingBytes: number,
    limitBytes: number,
    keepKey: string,
  ): Promise<void> {
    const entries = (await this.listFiles(directory)).filter((entry) => entry.name !== keepKey);
    let total = entries.reduce((sum, entry) => sum + entry.file.size, 0);
    entries.sort((a, b) => a.file.lastModified - b.file.lastModified);
    for (const entry of entries) {
      if (total + incomingBytes <= limitBytes) break;
      await directory.removeEntry(entry.name);
      total -= entry.file.size;
    }
  }
}

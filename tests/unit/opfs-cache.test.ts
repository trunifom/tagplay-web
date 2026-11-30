import { beforeEach, describe, expect, it } from 'vitest';
import { OpfsCache, cacheKeyFor } from '../../src/adapters/opfs-cache';
import type { OpfsDirectory, OpfsFileHandle, OpfsSettings } from '../../src/adapters/opfs-cache';
import { errorCode, unwrap } from './db-helper';

/** In-memory OPFS: records write order and whether every writable was closed. */
class FakeOpfs {
  files = new Map<string, File>();
  log: string[] = [];
  failOn: 'write' | 'close' | 'remove' | 'root' | null = null;
  rootCalls = 0;

  root: OpfsDirectory = {
    getDirectoryHandle: async () => this.dir,
    getFileHandle: async () => {
      throw new Error('files live in the cache directory');
    },
    removeEntry: async () => undefined,
    // eslint-disable-next-line require-yield
    async *values() {
      return;
    },
  };

  dir: OpfsDirectory = {
    getDirectoryHandle: async () => this.dir,
    getFileHandle: async (name, options) => {
      if (!this.files.has(name) && options?.create !== true) {
        throw new DOMException('missing', 'NotFoundError');
      }
      return this.handle(name);
    },
    removeEntry: async (name) => {
      if (this.failOn === 'remove') throw new Error('remove failed');
      this.log.push(`remove:${name}`);
      this.files.delete(name);
    },
    values: () => this.entries(),
  };

  private async *entries(): AsyncGenerator<OpfsFileHandle> {
    for (const name of [...this.files.keys()]) yield this.handle(name);
  }

  private handle(name: string): OpfsFileHandle {
    return {
      kind: 'file',
      name,
      getFile: async () => this.files.get(name) as File,
      createWritable: async () => {
        let pending: Blob | null = null;
        return {
          write: async (data: Blob) => {
            if (this.failOn === 'write') throw new DOMException('disk full', 'QuotaExceededError');
            this.log.push(`write:${name}`);
            pending = data;
          },
          close: async () => {
            if (this.failOn === 'close') throw new Error('close failed');
            this.log.push(`close:${name}`);
            if (pending !== null) {
              const lastModified = this.files.size + 1; // monotonically increasing = "newer"
              this.files.set(name, new File([pending], name, { lastModified }));
            }
          },
        };
      },
    };
  }

  getRoot = async (): Promise<OpfsDirectory> => {
    this.rootCalls += 1;
    if (this.failOn === 'root') throw new Error('no opfs');
    return this.root;
  };
}

const MB = 1024 * 1024;
let opfs: FakeOpfs;
let settings: OpfsSettings;
let cache: OpfsCache;

const media = (name: string, bytes: number, lastModified = 1): File =>
  new File([new Uint8Array(bytes)], name, { type: 'audio/mpeg', lastModified });

beforeEach(() => {
  opfs = new FakeOpfs();
  settings = { enabled: true, maxFileBytes: 50 * MB, totalLimitBytes: 250 * MB };
  cache = new OpfsCache({ getRoot: opfs.getRoot, getSettings: () => settings });
});

describe('cacheKeyFor', () => {
  it('is stable, filesystem-safe and changes with every identity part', () => {
    const base = cacheKeyFor('root1', 'a/b.mp3', 100, 5);
    expect(base).toMatch(/^[0-9a-f]{16}-100$/);
    expect(cacheKeyFor('root1', 'a/b.mp3', 100, 5)).toBe(base);
    expect(cacheKeyFor('root2', 'a/b.mp3', 100, 5)).not.toBe(base);
    expect(cacheKeyFor('root1', 'a/c.mp3', 100, 5)).not.toBe(base);
    expect(cacheKeyFor('root1', 'a/b.mp3', 101, 5)).not.toBe(base);
    expect(cacheKeyFor('root1', 'a/b.mp3', 100, 6)).not.toBe(base); // a modified file is a new entry
  });
});

describe('OpfsCache.put / get', () => {
  it('stores a file, closes the writable AFTER writing (flush) and returns the cached copy', async () => {
    const cached = unwrap(await cache.put('k1', media('a.mp3', 10)));
    expect(cached?.size).toBe(10);
    expect(opfs.log).toEqual(['write:k1', 'close:k1']);
  });

  it('get() returns the cached copy or null', async () => {
    await cache.put('k1', media('a.mp3', 10));
    expect(unwrap(await cache.get('k1'))?.size).toBe(10);
    expect(unwrap(await cache.get('unknown'))).toBeNull();
  });

  it('removes the empty leftover of a failed write so it is never served as a cache hit', async () => {
    opfs.files.set('k1', new File([], 'k1')); // what getFileHandle(create) leaves behind in real OPFS
    opfs.failOn = 'write';
    expect(errorCode(await cache.put('k1', media('a.mp3', 10)))).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
    expect(opfs.files.has('k1')).toBe(false);
    expect(opfs.log).toContain('remove:k1');
  });

  it('skips files above the per-file limit (live setting)', async () => {
    settings.maxFileBytes = 5;
    expect(unwrap(await cache.put('big', media('big.mp3', 10)))).toBeNull();
    expect(opfs.files.size).toBe(0);
    settings.maxFileBytes = 50;
    expect(unwrap(await cache.put('big', media('big.mp3', 10)))).not.toBeNull();
  });

  it('skips files larger than the total limit', async () => {
    settings.totalLimitBytes = 5;
    expect(unwrap(await cache.put('big', media('big.mp3', 10)))).toBeNull();
  });

  it('does nothing when the cache is disabled', async () => {
    settings.enabled = false;
    expect(unwrap(await cache.put('k', media('a.mp3', 1)))).toBeNull();
    expect(unwrap(await cache.get('k'))).toBeNull();
    expect(opfs.rootCalls).toBe(0);
  });

  it('is a quiet no-op without OPFS support', async () => {
    const unsupported = new OpfsCache({ getRoot: undefined, getSettings: () => settings });
    expect(unsupported.isSupported()).toBe(false);
    expect(unwrap(await unsupported.put('k', media('a.mp3', 1)))).toBeNull();
    expect(unwrap(await unsupported.get('k'))).toBeNull();
    expect(unwrap(await unsupported.usage())).toEqual({ files: 0, bytes: 0 });
    expect(unwrap(await unsupported.clear())).toBeUndefined();
  });

  it('overwrites the same key without evicting itself', async () => {
    settings.totalLimitBytes = 20;
    await cache.put('k', media('a.mp3', 15));
    const again = unwrap(await cache.put('k', media('a.mp3', 15)));
    expect(again?.size).toBe(15);
    expect(opfs.files.size).toBe(1);
  });
});

describe('OpfsCache eviction', () => {
  it('removes the OLDEST files until the new one fits the total limit', async () => {
    settings.totalLimitBytes = 30;
    await cache.put('old', media('old.mp3', 10));
    await cache.put('mid', media('mid.mp3', 10));
    await cache.put('new', media('new.mp3', 10));
    opfs.log.length = 0;
    await cache.put('extra', media('extra.mp3', 15));
    expect(opfs.log.filter((l) => l.startsWith('remove:'))).toEqual(['remove:old', 'remove:mid']);
    expect([...opfs.files.keys()].sort()).toEqual(['extra', 'new']);
  });

  it('keeps everything when there is room', async () => {
    await cache.put('a', media('a.mp3', 10));
    await cache.put('b', media('b.mp3', 10));
    expect(opfs.files.size).toBe(2);
    expect(opfs.log.some((l) => l.startsWith('remove:'))).toBe(false);
  });
});

describe('OpfsCache usage / clear', () => {
  it('reports file count and size, and clear() empties the cache', async () => {
    await cache.put('a', media('a.mp3', 10));
    await cache.put('b', media('b.mp3', 20));
    expect(unwrap(await cache.usage())).toEqual({ files: 2, bytes: 30 });
    expect(unwrap(await cache.clear())).toBeUndefined();
    expect(unwrap(await cache.usage())).toEqual({ files: 0, bytes: 0 });
  });
});

describe('OpfsCache error handling (cache problems never throw)', () => {
  it('maps a full disk to ERR_STORAGE_QUOTA_EXCEEDED', async () => {
    opfs.failOn = 'write';
    expect(errorCode(await cache.put('k', media('a.mp3', 1)))).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
  });

  it('maps close() and root failures', async () => {
    opfs.failOn = 'close';
    expect(errorCode(await cache.put('k', media('a.mp3', 1)))).toBe('ERR_DB_MIGRATION_FAILED');
    opfs.failOn = 'root';
    expect(errorCode(await cache.get('k'))).toBe('ERR_DB_MIGRATION_FAILED');
    expect(errorCode(await cache.usage())).toBe('ERR_DB_MIGRATION_FAILED');
    expect(errorCode(await cache.clear())).toBe('ERR_DB_MIGRATION_FAILED');
  });

  it('maps a failing eviction', async () => {
    settings.totalLimitBytes = 10;
    await cache.put('old', media('old.mp3', 10));
    opfs.failOn = 'remove';
    expect(errorCode(await cache.put('new', media('new.mp3', 10)))).toBe('ERR_DB_MIGRATION_FAILED');
  });

  it('rethrows unexpected get() errors as typed errors (not as "missing")', async () => {
    opfs.dir.getFileHandle = async () => {
      throw new DOMException('locked', 'NotAllowedError');
    };
    expect(errorCode(await cache.get('k'))).toBe('ERR_DB_MIGRATION_FAILED');
  });
});

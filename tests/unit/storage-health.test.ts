import { describe, expect, it, vi } from 'vitest';
import { StorageHealth } from '../../src/storage/storage-health';
import type { StorageHealthSettings, StorageManagerLike } from '../../src/storage/storage-health';
import { errorCode, unwrap } from './db-helper';

const settings = (overrides: Partial<StorageHealthSettings> = {}): StorageHealthSettings => ({
  requestPersistentStorage: true,
  quotaWarnPercent: 80,
  ...overrides,
});

describe('StorageHealth.ensurePersistence', () => {
  it('reports "unsupported" when the browser lacks the API', async () => {
    for (const manager of [undefined, {}, { persisted: async () => false }]) {
      const health = new StorageHealth(manager, () => settings());
      expect(unwrap(await health.ensurePersistence())).toEqual({
        supported: false,
        persisted: false,
        requested: false,
      });
    }
  });

  it('does not ask again when storage is already persistent', async () => {
    const persist = vi.fn(async () => true);
    const health = new StorageHealth({ persisted: async () => true, persist }, () => settings());
    expect(unwrap(await health.ensurePersistence())).toEqual({
      supported: true,
      persisted: true,
      requested: false,
    });
    expect(persist).not.toHaveBeenCalled();
  });

  it('asks the browser when allowed and reports the answer', async () => {
    const granted = new StorageHealth(
      { persisted: async () => false, persist: async () => true },
      () => settings(),
    );
    const denied = new StorageHealth(
      { persisted: async () => false, persist: async () => false },
      () => settings(),
    );
    expect(unwrap(await granted.ensurePersistence())).toEqual({
      supported: true,
      persisted: true,
      requested: true,
    });
    expect(unwrap(await denied.ensurePersistence())).toEqual({
      supported: true,
      persisted: false,
      requested: true,
    });
  });

  it('never prompts when requestPersistentStorage is off (live setting)', async () => {
    const persist = vi.fn(async () => true);
    const current = settings({ requestPersistentStorage: false });
    const health = new StorageHealth({ persisted: async () => false, persist }, () => current);
    expect(unwrap(await health.ensurePersistence())).toEqual({
      supported: true,
      persisted: false,
      requested: false,
    });
    expect(persist).not.toHaveBeenCalled();
    current.requestPersistentStorage = true;
    expect(unwrap(await health.ensurePersistence()).requested).toBe(true);
  });

  it('turns browser exceptions into typed errors', async () => {
    const health = new StorageHealth(
      {
        persisted: async () => {
          throw new Error('denied');
        },
        persist: async () => true,
      },
      () => settings(),
    );
    expect(errorCode(await health.ensurePersistence())).toBe('ERR_DB_MIGRATION_FAILED');
  });
});

describe('StorageHealth.requestPersistence (explicit button)', () => {
  it('asks even when the automatic request is switched off', async () => {
    const persist = vi.fn(async () => true);
    const health = new StorageHealth({ persisted: async () => false, persist }, () =>
      settings({ requestPersistentStorage: false }),
    );
    expect(unwrap(await health.requestPersistence())).toEqual({
      supported: true,
      persisted: true,
      requested: true,
    });
    expect(persist).toHaveBeenCalledOnce();
  });

  it('handles unsupported, already persistent and failing browsers', async () => {
    expect(
      unwrap(await new StorageHealth(undefined, () => settings()).requestPersistence()).supported,
    ).toBe(false);
    const already = new StorageHealth(
      { persisted: async () => true, persist: async () => true },
      () => settings(),
    );
    expect(unwrap(await already.requestPersistence())).toEqual({
      supported: true,
      persisted: true,
      requested: false,
    });
    const failing = new StorageHealth(
      {
        persisted: async () => false,
        persist: async () => {
          throw new Error('x');
        },
      },
      () => settings(),
    );
    expect(errorCode(await failing.requestPersistence())).toBe('ERR_DB_MIGRATION_FAILED');
  });
});

describe('StorageHealth.getUsage', () => {
  const usage = (value: number, quota: number): StorageManagerLike => ({
    estimate: async () => ({ usage: value, quota }),
  });

  it('computes percent used', async () => {
    const result = unwrap(await new StorageHealth(usage(250, 1000), () => settings()).getUsage());
    expect(result).toEqual({
      supported: true,
      usageBytes: 250,
      quotaBytes: 1000,
      percentUsed: 25,
      warn: false,
    });
  });

  it('warns from quotaWarnPercent upwards (inclusive, live setting)', async () => {
    const current = settings({ quotaWarnPercent: 80 });
    const health = new StorageHealth(usage(800, 1000), () => current);
    expect(unwrap(await health.getUsage()).warn).toBe(true);
    current.quotaWarnPercent = 90;
    expect(unwrap(await health.getUsage()).warn).toBe(false);
  });

  it('handles an unknown quota and missing fields', async () => {
    const zero = unwrap(await new StorageHealth(usage(100, 0), () => settings()).getUsage());
    expect(zero).toMatchObject({ percentUsed: 0, warn: false });
    const empty = unwrap(
      await new StorageHealth({ estimate: async () => ({}) }, () => settings()).getUsage(),
    );
    expect(empty).toMatchObject({ supported: true, usageBytes: 0, quotaBytes: 0 });
  });

  it('reports "unsupported" without estimate()', async () => {
    for (const manager of [undefined, {}]) {
      const result = unwrap(await new StorageHealth(manager, () => settings()).getUsage());
      expect(result.supported).toBe(false);
    }
  });

  it('turns exceptions into typed errors (quota -> ERR_STORAGE_QUOTA_EXCEEDED)', async () => {
    const throwing = (error: Error): StorageManagerLike => ({
      estimate: async () => {
        throw error;
      },
    });
    expect(
      errorCode(await new StorageHealth(throwing(new Error('x')), () => settings()).getUsage()),
    ).toBe('ERR_DB_MIGRATION_FAILED');
    expect(
      errorCode(
        await new StorageHealth(throwing(new DOMException('x', 'QuotaExceededError')), () =>
          settings(),
        ).getUsage(),
      ),
    ).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
  });
});

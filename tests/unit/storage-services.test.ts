import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createConfigStore } from '../../src/domain/config/config-store';
import type { ConfigStore } from '../../src/domain/config/config-store';
import { DiagnosticLogger } from '../../src/domain/diagnostics/logger';
import { createStorageServices } from '../../src/storage/services';
import type { StorageServices } from '../../src/storage/services';
import { createTestDb, errorCode, makeClock, makeIds, unwrap } from './db-helper';
import type { TestDb } from './db-helper';
import { MemoryRepository, loadBundle } from './helpers';
import { makeEnvelope, makeMapping } from './factories';

/**
 * Integration test: real IndexedDB (fake-indexeddb) + real ConfigStore. Verifies that every limit is read
 * from the live configuration, i.e. GUI/settings changes apply without re-creating any service.
 */
let ctx: TestDb;
let store: ConfigStore;
let services: StorageServices;
let clock: ReturnType<typeof makeClock>;

beforeEach(async () => {
  ctx = createTestDb();
  clock = makeClock();
  store = await createConfigStore({
    project: loadBundle(),
    environment: 'prod',
    repository: new MemoryRepository(),
  });
  services = createStorageServices({
    db: ctx.db,
    store,
    appVersion: '9.9.9',
    now: clock.now,
    newId: makeIds('svc'),
    storageManager: {
      persisted: async () => false,
      persist: async () => true,
      estimate: async () => ({ usage: 90, quota: 100 }),
    },
  });
});

afterEach(async () => {
  await ctx.dispose();
});

describe('createStorageServices: live configuration', () => {
  it('caps the history at storage.historyMaxEntries and follows changes immediately', async () => {
    await store.setOverride('storage.historyMaxEntries', 50);
    for (let i = 0; i < 55; i += 1) {
      clock.advance(1000);
      await services.history.record({
        tagKey: 'uid:04112233445566',
        mappingId: null,
        labelSnapshot: `s${i}`,
        triggeredBy: 'nfc',
        outcome: 'success',
      });
    }
    expect(unwrap(await services.history.count())).toBe(50);
  });

  it('skips unknown tags when storage.recordUnknownTagsInHistory is switched off', async () => {
    await store.setOverride('storage.recordUnknownTagsInHistory', false);
    const result = await services.history.record({
      tagKey: 'uid:04112233445566',
      mappingId: null,
      labelSnapshot: '',
      triggeredBy: 'nfc',
      outcome: 'unknown',
    });
    expect(unwrap(result)).toBeNull();
  });

  it('uses pwa.backup.fileNamePrefix for exports', async () => {
    expect(unwrap(await services.backup.exportFile()).fileName).toMatch(
      /^tagplay-backup-\d{8}-\d{6}\.json$/,
    );
    await store.setOverride('pwa.backup.fileNamePrefix', 'familie');
    expect(unwrap(await services.backup.exportFile()).fileName).toMatch(/^familie-/);
  });

  it('exports the app version and the current shared settings', async () => {
    await store.setOverride('ui.mode', 'simple');
    await store.setOverride('pwa.history.pageSize', 20);
    const envelope = unwrap(await services.backup.exportBackup());
    expect(envelope.appVersion).toBe('9.9.9');
    expect(envelope.settingsOverrides).toEqual({ ui: { mode: 'simple' } });
  });

  it('enforces pwa.backup.maxImportFileMb on import', async () => {
    await store.setOverride('pwa.backup.maxImportFileMb', 1);
    const big = JSON.stringify(
      makeEnvelope({ mappings: [makeMapping({ label: 'x'.repeat(1_100_000) })] }),
    );
    expect(errorCode(await services.backup.importBackup(big, 'merge'))).toBe(
      'ERR_BACKUP_TOO_LARGE',
    );
  });

  it('applies imported settings to the live ConfigStore (and the backup carries them back)', async () => {
    const backup = {
      ...makeEnvelope(),
      settingsOverrides: { ui: { mode: 'simple' }, nfc: { debounceMs: 1500 } },
    };
    const report = unwrap(await services.backup.importBackup(JSON.stringify(backup), 'merge'));
    expect(report.settingsApplied).toBe(2);
    expect(store.getSnapshot().effective.ui.mode).toBe('simple');
    expect(store.getSnapshot().effective.nfc.debounceMs).toBe(1500);
  });

  it('warns about low storage from pwa.storage.quotaWarnPercent', async () => {
    expect(unwrap(await services.health.getUsage()).warn).toBe(true); // 90 % >= 80 %
    await store.setOverride('pwa.storage.quotaWarnPercent', 95);
    expect(unwrap(await services.health.getUsage()).warn).toBe(false);
  });

  it('only requests persistent storage when pwa.storage.requestPersistentStorage is on', async () => {
    await store.setOverride('pwa.storage.requestPersistentStorage', false);
    expect(unwrap(await services.health.ensurePersistence()).requested).toBe(false);
    await store.setOverride('pwa.storage.requestPersistentStorage', true);
    expect(unwrap(await services.health.ensurePersistence())).toMatchObject({
      requested: true,
      persisted: true,
    });
  });

  it('shares one database between mappings, history, media handles and backup', async () => {
    const created = unwrap(
      await services.mappings.create({
        tagKey: 'uid:04112233445566',
        label: 'A',
        action: { type: 'modifier_admin_mode' },
      }),
    );
    await services.history.record({
      tagKey: created.tagKey,
      mappingId: created.id,
      labelSnapshot: 'A',
      triggeredBy: 'nfc',
      outcome: 'success',
    });
    await services.mediaHandles.add({
      label: 'Ordner',
      kind: 'directory',
      handle: { kind: 'directory', name: 'x' },
    });
    const envelope = unwrap(await services.backup.exportBackup());
    expect(envelope.mappings).toHaveLength(1);
    expect(envelope.history).toHaveLength(1);
  });
});

describe('createStorageServices: defaults and diagnostics', () => {
  it('works with the default clock, id generator and without a browser storage manager', async () => {
    const plain = createStorageServices({ db: ctx.db, store, appVersion: '1' });
    const mapping = unwrap(
      await plain.mappings.create({
        tagKey: 'uid:04112233445566',
        label: 'A',
        action: { type: 'modifier_admin_mode' },
      }),
    );
    expect(mapping.id).toMatch(/^[0-9a-f-]{36}$/); // crypto.randomUUID()
    expect(unwrap(await plain.health.getUsage()).supported).toBe(false);
  });

  it('records import failures in the diagnostic logger', async () => {
    const logger = new DiagnosticLogger({ getLevel: () => 'debug' });
    const withLogger = createStorageServices({ db: ctx.db, store, appVersion: '1', logger });
    await ctx.db.open();
    ctx.db.close();
    expect(
      errorCode(await withLogger.backup.importBackup(JSON.stringify(makeEnvelope()), 'merge')),
    ).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(logger.getEntries().map((e) => e.code)).toEqual(['ERR_STORAGE_UNAVAILABLE']);
  });
});

describe('createStorageServices: erase', () => {
  it('deletes the whole database, and the services see an empty one afterwards', async () => {
    const other = createTestDb();
    try {
      const erasable = createStorageServices({
        db: other.db,
        store,
        appVersion: '1',
        now: clock.now,
        newId: makeIds('e'),
      });
      await other.db.mappings.put(makeMapping({ id: 'gone' }));
      await other.db.kv.put({ key: 'k', value: 1 });
      expect((await erasable.erase()).ok).toBe(true);
      expect(other.db.isOpen()).toBe(false);
      await other.db.open();
      expect(await other.db.mappings.count()).toBe(0);
      expect(await other.db.kv.count()).toBe(0);
    } finally {
      await other.dispose();
    }
  });

  it('reports a failing deletion as a storage error', async () => {
    const other = createTestDb();
    try {
      const erasable = createStorageServices({
        db: other.db,
        store,
        appVersion: '1',
        now: clock.now,
        newId: makeIds('f'),
      });
      vi.spyOn(other.db, 'delete').mockRejectedValue(new Error('blocked'));
      expect(errorCode(await erasable.erase())).toBe('ERR_STORAGE_UNAVAILABLE');
    } finally {
      await other.dispose();
    }
  });
});

import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { TagPlayDb } from '../../src/storage/db';

const NAME = 'tagplay-migration-test';

afterEach(async () => {
  await Dexie.delete(NAME);
});

describe('TagPlayDb schema', () => {
  it('declares all tables of the specification plus kv and covers', () => {
    const db = new TagPlayDb(NAME);
    expect(db.tables.map((t) => t.name).sort()).toEqual([
      'covers',
      'history',
      'kv',
      'mappings',
      'media_handles',
      'settings_overrides',
    ]);
    db.close();
  });

  it('migrates an existing v1 database to v2 without losing settings overrides', async () => {
    // Simulate a user who installed the app at P1-01 (schema v1) and now upgrades.
    const v1 = new Dexie(NAME);
    v1.version(1).stores({ settings_overrides: 'path' });
    await v1.table('settings_overrides').put({ path: 'nfc.debounceMs', value: 1500 });
    v1.close();

    const v2 = new TagPlayDb(NAME);
    await v2.open();
    expect(v2.verno).toBe(3);
    expect(await v2.settings_overrides.toArray()).toEqual([
      { path: 'nfc.debounceMs', value: 1500 },
    ]);
    expect(await v2.mappings.count()).toBe(0);
    v2.close();
  });

  it('enforces one mapping per tagKey through the unique index', async () => {
    const db = new TagPlayDb(NAME);
    const base = {
      label: 'a',
      action: { type: 'modifier_admin_mode' as const },
      enabled: true,
      createdAt: '2026-11-20T14:00:00Z',
      updatedAt: '2026-11-20T14:00:00Z',
    };
    await db.mappings.add({ ...base, id: '1', tagKey: 'uid:04112233445566' });
    await expect(
      db.mappings.add({ ...base, id: '2', tagKey: 'uid:04112233445566' }),
    ).rejects.toThrow();
    db.close();
  });
});

describe('TagPlayDb schema v3 (kv + covers)', () => {
  it('upgrades a v2 database without losing mappings, history or settings', async () => {
    const old = new Dexie(NAME);
    old.version(1).stores({ settings_overrides: 'path' });
    old.version(2).stores({
      settings_overrides: 'path',
      mappings: 'id, &tagKey, updatedAt, enabled',
      history: 'id, tagKey, scannedAt',
      media_handles: 'id, addedAt',
    });
    await old.table('settings_overrides').put({ path: 'nfc.debounceMs', value: 1500 });
    await old.table('mappings').put({
      id: 'm1',
      tagKey: 'uid:04112233445566',
      label: 'Alt',
      action: { type: 'modifier_admin_mode' },
      enabled: true,
      createdAt: '2026-11-20T14:00:00Z',
      updatedAt: '2026-11-20T14:00:00Z',
    });
    await old
      .table('history')
      .put({ id: 'h1', tagKey: 'uid:04112233445566', scannedAt: '2026-11-21T10:00:00Z' });
    old.close();

    const db = new TagPlayDb(NAME);
    await db.open();
    expect(db.verno).toBe(3);
    expect(await db.settings_overrides.count()).toBe(1);
    expect((await db.mappings.get('m1'))?.label).toBe('Alt');
    expect(await db.history.count()).toBe(1);
    await db.kv.put({ key: 'a', value: 1 });
    await db.covers.put({
      id: 'cover-0001',
      dataUri: 'data:image/png;base64,AA==',
      createdAt: '2026-11-30T09:00:00Z',
    });
    expect(await db.kv.count()).toBe(1);
    expect(await db.covers.count()).toBe(1);
    db.close();
  });
});

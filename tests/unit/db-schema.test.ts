import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { TagPlayDb } from '../../src/storage/db';

const NAME = 'tagplay-migration-test';

afterEach(async () => {
  await Dexie.delete(NAME);
});

describe('TagPlayDb schema', () => {
  it('declares all four tables of the specification', () => {
    const db = new TagPlayDb(NAME);
    expect(db.tables.map((t) => t.name).sort()).toEqual([
      'history',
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
    expect(v2.verno).toBe(2);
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

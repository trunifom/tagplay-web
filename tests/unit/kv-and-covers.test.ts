import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CoverRepository } from '../../src/storage/cover-repository';
import { KvRepository } from '../../src/storage/kv-repository';
import { createTestDb, errorCode, unwrap } from './db-helper';
import type { TestDb } from './db-helper';

let ctx: TestDb;
beforeEach(() => {
  ctx = createTestDb();
});
afterEach(async () => {
  await ctx.dispose();
});

describe('KvRepository', () => {
  it('stores, reads, overwrites and removes values', async () => {
    const kv = new KvRepository(ctx.db);
    expect(unwrap(await kv.get('lastBackupAt'))).toBeNull();
    unwrap(await kv.set('lastBackupAt', '2026-11-30T09:00:00Z'));
    expect(unwrap(await kv.get('lastBackupAt'))).toBe('2026-11-30T09:00:00Z');
    unwrap(await kv.set('lastBackupAt', { nested: [1, 2] }));
    expect(unwrap(await kv.get('lastBackupAt'))).toEqual({ nested: [1, 2] });
    unwrap(await kv.remove('lastBackupAt'));
    expect(unwrap(await kv.get('lastBackupAt'))).toBeNull();
  });

  it('lists keys by prefix', async () => {
    const kv = new KvRepository(ctx.db);
    await kv.set('playtime:2026-11-29', 10);
    await kv.set('playtime:2026-11-30', 20);
    await kv.set('other', 1);
    expect(unwrap(await kv.keys('playtime:')).sort()).toEqual([
      'playtime:2026-11-29',
      'playtime:2026-11-30',
    ]);
    expect(unwrap(await kv.keys('none:'))).toEqual([]);
  });

  it('returns typed errors for a closed database', async () => {
    const kv = new KvRepository(ctx.db);
    ctx.db.close();
    expect(errorCode(await kv.get('a'))).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await kv.set('a', 1))).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await kv.remove('a'))).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await kv.keys('a'))).toBe('ERR_STORAGE_UNAVAILABLE');
  });
});

describe('CoverRepository', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgo=';
  let counter = 0;
  const make = () =>
    new CoverRepository(ctx.db, {
      now: () => new Date('2026-11-30T09:00:00Z'),
      newId: () => `cover-id-${String((counter += 1)).padStart(4, '0')}`,
    });

  it('stores a valid image and reads it back', async () => {
    const covers = make();
    const id = unwrap(await covers.add(PNG));
    expect(unwrap(await covers.get(id))).toBe(PNG);
    expect(unwrap(await covers.get('missing-id'))).toBeNull();
  });

  it('rejects invalid images (type, encoding, size) without storing anything', async () => {
    const covers = make();
    expect(errorCode(await covers.add('data:image/svg+xml;base64,PHN2Zz4='))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
    expect(errorCode(await covers.add('https://example.org/a.png'))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
    expect(errorCode(await covers.add(`data:image/png;base64,${'A'.repeat(200_001)}`))).toBe(
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    );
    expect(await ctx.db.covers.count()).toBe(0);
  });

  it('refuses an id that violates the id format', async () => {
    const bad = new CoverRepository(ctx.db, { now: () => new Date(), newId: () => 'x' });
    expect(errorCode(await bad.add(PNG))).toBe('ERR_INTERNAL');
  });

  it('returns several covers at once and skips unknown ids', async () => {
    const covers = make();
    const a = unwrap(await covers.add(PNG));
    const b = unwrap(await covers.add(PNG.replace('iVBOR', 'iVBOS')));
    const many = unwrap(await covers.getMany([a, b, 'unknown-id']));
    expect(Object.keys(many).sort()).toEqual([a, b].sort());
  });

  it('removes one cover and cleans up unused ones', async () => {
    const covers = make();
    const a = unwrap(await covers.add(PNG));
    const b = unwrap(await covers.add(PNG));
    const c = unwrap(await covers.add(PNG));
    unwrap(await covers.remove(a));
    expect(unwrap(await covers.removeUnused(new Set([b])))).toBe(1);
    expect(unwrap(await covers.get(b))).toBe(PNG);
    expect(unwrap(await covers.get(c))).toBeNull();
  });

  it('returns typed errors for a closed database', async () => {
    const covers = make();
    ctx.db.close();
    expect(errorCode(await covers.add(PNG))).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await covers.get('a'))).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await covers.getMany(['a']))).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await covers.remove('a'))).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await covers.removeUnused(new Set()))).toBe('ERR_STORAGE_UNAVAILABLE');
  });
});

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MediaHandleRepository } from '../../src/storage/media-handle-repository';
import { createTestDb, errorCode, makeClock, makeIds, unwrap } from './db-helper';
import type { TestDb } from './db-helper';

let ctx: TestDb;
let clock: ReturnType<typeof makeClock>;
let repo: MediaHandleRepository;

/** Stand-in for a FileSystemDirectoryHandle (the real one is structured-cloneable too). */
const handle = { kind: 'directory', name: 'Hoerspiele' };

beforeEach(() => {
  ctx = createTestDb();
  clock = makeClock();
  repo = new MediaHandleRepository(ctx.db, { now: clock.now, newId: makeIds('mh') });
});

afterEach(async () => {
  await ctx.dispose();
});

describe('MediaHandleRepository', () => {
  it('stores a handle and returns the row with id and timestamp', async () => {
    const row = unwrap(await repo.add({ label: 'Hörspiele', kind: 'directory', handle }));
    expect(row).toMatchObject({
      id: 'mh-1',
      label: 'Hörspiele',
      kind: 'directory',
      addedAt: '2026-11-30T09:00:00.000Z',
    });
  });

  it('reads back an equal handle (structured clone through IndexedDB)', async () => {
    const row = unwrap(await repo.add({ label: 'x', kind: 'directory', handle }));
    const loaded = unwrap(await repo.get(row.id));
    expect(loaded?.handle).toEqual(handle);
    expect(loaded?.handle).not.toBe(handle);
  });

  it('returns null for unknown ids', async () => {
    expect(unwrap(await repo.get('missing'))).toBeNull();
  });

  it('lists in the order the folders were added', async () => {
    await repo.add({ label: 'first', kind: 'directory', handle });
    clock.advance(1000);
    await repo.add({ label: 'second', kind: 'file', handle });
    expect(unwrap(await repo.list()).map((r) => r.label)).toEqual(['first', 'second']);
  });

  it('removes handles and is idempotent', async () => {
    const row = unwrap(await repo.add({ label: 'x', kind: 'directory', handle }));
    expect(unwrap(await repo.remove(row.id))).toBe(true);
    expect(unwrap(await repo.remove(row.id))).toBe(false);
    expect(unwrap(await repo.list())).toEqual([]);
  });

  it('never throws: closed database -> typed errors', async () => {
    const row = unwrap(await repo.add({ label: 'x', kind: 'directory', handle }));
    await ctx.db.open();
    ctx.db.close();
    for (const result of await Promise.all([
      repo.add({ label: 'y', kind: 'directory', handle }),
      repo.get(row.id),
      repo.list(),
      repo.remove(row.id),
    ])) {
      expect(errorCode(result)).toBe('ERR_DB_MIGRATION_FAILED');
    }
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MappingRepository } from '../../src/storage/mapping-repository';
import type { NewMapping } from '../../src/storage/mapping-repository';
import { createTestDb, errorCode, makeClock, makeIds, unwrap } from './db-helper';
import type { TestDb } from './db-helper';

let ctx: TestDb;
let clock: ReturnType<typeof makeClock>;
let repo: MappingRepository;

const input = (overrides: Partial<NewMapping> = {}): NewMapping => ({
  tagKey: 'uid:04112233445566',
  label: 'Pumuckl',
  action: { type: 'modifier_admin_mode' },
  ...overrides,
});

beforeEach(() => {
  ctx = createTestDb();
  clock = makeClock();
  repo = new MappingRepository(ctx.db, { now: clock.now, newId: makeIds('map') });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await ctx.dispose();
});

describe('MappingRepository.create', () => {
  it('assigns id and timestamps and defaults to enabled', async () => {
    const mapping = unwrap(await repo.create(input()));
    expect(mapping).toMatchObject({
      id: 'map-1',
      tagKey: 'uid:04112233445566',
      enabled: true,
      createdAt: '2026-11-30T09:00:00.000Z',
      updatedAt: '2026-11-30T09:00:00.000Z',
    });
    expect(await ctx.db.mappings.count()).toBe(1);
  });

  it('stores optional blocks and the enabled flag', async () => {
    const mapping = unwrap(
      await repo.create(
        input({
          enabled: false,
          visual: { icon: 'a', colorToken: 'blue', coverImageRef: null },
          tagMeta: { techHint: 'NFC_A_NTAG', uidByteLength: 7, isSimulated: true },
        }),
      ),
    );
    expect(mapping.enabled).toBe(false);
    expect(mapping.visual?.colorToken).toBe('blue');
    expect(mapping.tagMeta?.isSimulated).toBe(true);
  });

  it('rejects invalid input without writing anything', async () => {
    expect(errorCode(await repo.create(input({ tagKey: 'not-a-key' })))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(errorCode(await repo.create(input({ label: '' })))).toBe('ERR_BACKUP_INVALID_JSON');
    expect(await ctx.db.mappings.count()).toBe(0);
  });

  it('rejects a second mapping for the same tag', async () => {
    await repo.create(input());
    const duplicate = await repo.create(input({ label: 'Other' }));
    expect(errorCode(duplicate)).toBe('ERR_CONFIG_SCHEMA_INVALID');
    expect(!duplicate.ok && duplicate.error.technicalDetail).toContain('already mapped');
    expect(await ctx.db.mappings.count()).toBe(1);
  });
});

describe('MappingRepository reads', () => {
  it('get/getByTagKey return the mapping or null', async () => {
    const created = unwrap(await repo.create(input()));
    expect(unwrap(await repo.get(created.id))).toEqual(created);
    expect(unwrap(await repo.getByTagKey(created.tagKey))).toEqual(created);
    expect(unwrap(await repo.get('missing'))).toBeNull();
    expect(unwrap(await repo.getByTagKey('uid:AAAAAAAA'))).toBeNull();
  });

  it('list sorts by label case-insensitively', async () => {
    await repo.create(input({ tagKey: 'uid:0000000A', label: 'zebra' }));
    await repo.create(input({ tagKey: 'uid:0000000B', label: 'Apfel' }));
    await repo.create(input({ tagKey: 'uid:0000000C', label: 'birne' }));
    expect(unwrap(await repo.list()).map((m) => m.label)).toEqual(['Apfel', 'birne', 'zebra']);
  });

  it('list filters by search text (label and tagKey) and by enabled', async () => {
    await repo.create(input({ tagKey: 'uid:0000000A', label: 'Pumuckl Folge 1' }));
    await repo.create(input({ tagKey: 'uid:0000000B', label: 'Benjamin', enabled: false }));
    expect(unwrap(await repo.list({ search: 'PUMUCKL' })).map((m) => m.label)).toEqual([
      'Pumuckl Folge 1',
    ]);
    expect(unwrap(await repo.list({ search: '0000000b' })).map((m) => m.label)).toEqual([
      'Benjamin',
    ]);
    expect(unwrap(await repo.list({ search: '   ' }))).toHaveLength(2);
    expect(unwrap(await repo.list({ enabledOnly: true })).map((m) => m.label)).toEqual([
      'Pumuckl Folge 1',
    ]);
    expect(unwrap(await repo.list({ search: 'nothing' }))).toEqual([]);
  });

  it('count reflects the table size', async () => {
    expect(unwrap(await repo.count())).toBe(0);
    await repo.create(input());
    expect(unwrap(await repo.count())).toBe(1);
  });
});

describe('MappingRepository.update', () => {
  it('applies a patch and bumps updatedAt', async () => {
    const created = unwrap(await repo.create(input()));
    clock.advance(60_000);
    const updated = unwrap(await repo.update(created.id, { label: 'Neu', enabled: false }));
    expect(updated).toMatchObject({ label: 'Neu', enabled: false, createdAt: created.createdAt });
    expect(updated.updatedAt).toBe('2026-11-30T09:01:00.000Z');
    expect(unwrap(await repo.get(created.id))).toEqual(updated);
  });

  it('fails for unknown ids', async () => {
    expect(errorCode(await repo.update('missing', { label: 'x' }))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
  });

  it('rejects invalid patches and leaves the stored mapping untouched', async () => {
    const created = unwrap(await repo.create(input()));
    expect(errorCode(await repo.update(created.id, { label: '' }))).toBe('ERR_BACKUP_INVALID_JSON');
    expect(unwrap(await repo.get(created.id))).toEqual(created);
  });

  it('moves a mapping to a free tagKey but refuses a taken one', async () => {
    const a = unwrap(await repo.create(input({ tagKey: 'uid:0000000A' })));
    await repo.create(input({ tagKey: 'uid:0000000B', label: 'B' }));
    expect(errorCode(await repo.update(a.id, { tagKey: 'uid:0000000B' }))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
    expect(unwrap(await repo.update(a.id, { tagKey: 'uid:0000000C' })).tagKey).toBe('uid:0000000C');
    expect(unwrap(await repo.update(a.id, { label: 'same tag key' })).tagKey).toBe('uid:0000000C');
  });
});

describe('MappingRepository.savePlaybackState', () => {
  const state = { lastPositionMs: 5000, lastPlayedAt: '2026-11-30T09:30:00Z' };

  it('stores the resume position WITHOUT touching updatedAt', async () => {
    const created = unwrap(await repo.create(input()));
    clock.advance(3_600_000);
    const saved = unwrap(await repo.savePlaybackState(created.id, state));
    expect(saved.playbackState).toEqual(state);
    expect(saved.updatedAt).toBe(created.updatedAt);
  });

  it('clears the state with null', async () => {
    const created = unwrap(await repo.create(input()));
    await repo.savePlaybackState(created.id, state);
    expect(unwrap(await repo.savePlaybackState(created.id, null)).playbackState).toBeNull();
  });

  it('fails for unknown ids and invalid states', async () => {
    expect(errorCode(await repo.savePlaybackState('missing', state))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
    const created = unwrap(await repo.create(input()));
    const bad = await repo.savePlaybackState(created.id, { lastPositionMs: -1, lastPlayedAt: 'x' });
    expect(errorCode(bad)).toBe('ERR_BACKUP_INVALID_JSON');
  });
});

describe('MappingRepository.delete', () => {
  it('deletes and is idempotent', async () => {
    const created = unwrap(await repo.create(input()));
    expect(unwrap(await repo.delete(created.id))).toBe(true);
    expect(unwrap(await repo.delete(created.id))).toBe(false);
    expect(unwrap(await repo.count())).toBe(0);
  });
});

describe('MappingRepository error handling', () => {
  it('never throws: a closed database yields typed errors for every method', async () => {
    const created = unwrap(await repo.create(input()));
    await ctx.db.open();
    ctx.db.close();
    const results = await Promise.all([
      repo.create(input({ tagKey: 'uid:0000000A' })),
      repo.get(created.id),
      repo.getByTagKey(created.tagKey),
      repo.list(),
      repo.count(),
      repo.update(created.id, { label: 'x' }),
      repo.savePlaybackState(created.id, null),
      repo.delete(created.id),
    ]);
    for (const result of results) expect(errorCode(result)).toBe('ERR_DB_MIGRATION_FAILED');
  });

  it('maps a full disk to ERR_STORAGE_QUOTA_EXCEEDED', async () => {
    vi.spyOn(ctx.db.mappings, 'add').mockRejectedValueOnce(
      new DOMException('full', 'QuotaExceededError'),
    );
    expect(errorCode(await repo.create(input()))).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
  });
});

describe('MappingRepository.saveFolderResume', () => {
  const folderAction = {
    type: 'local_folder_playlist' as const,
    relativeFolderPath: 'Hoerspiele/Pumuckl',
    sortMode: 'name',
    shuffle: false,
    resumeTrackIndex: 0,
    resumePositionMs: 0,
  };

  it('stores track index and position WITHOUT touching updatedAt', async () => {
    const created = unwrap(await repo.create(input({ action: folderAction })));
    clock.advance(3_600_000);
    const saved = unwrap(await repo.saveFolderResume(created.id, 3, 45_000));
    expect(saved.action).toMatchObject({ resumeTrackIndex: 3, resumePositionMs: 45_000 });
    expect(saved.updatedAt).toBe(created.updatedAt);
    expect(unwrap(await repo.get(created.id))).toEqual(saved);
  });

  it('fails for unknown ids, other action types and invalid values', async () => {
    expect(errorCode(await repo.saveFolderResume('missing', 1, 1))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
    const other = unwrap(await repo.create(input({ tagKey: 'uid:0000000A' })));
    const wrongType = await repo.saveFolderResume(other.id, 1, 1);
    expect(errorCode(wrongType)).toBe('ERR_CONFIG_SCHEMA_INVALID');
    expect(!wrongType.ok && wrongType.error.technicalDetail).toContain('not a folder playlist');
    const created = unwrap(
      await repo.create(input({ tagKey: 'uid:0000000B', action: folderAction })),
    );
    expect(errorCode(await repo.saveFolderResume(created.id, -1, 0))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    expect(errorCode(await repo.saveFolderResume(created.id, 0, -5))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
  });

  it('never throws: closed database -> typed error', async () => {
    const created = unwrap(await repo.create(input({ action: folderAction })));
    await ctx.db.open();
    ctx.db.close();
    expect(errorCode(await repo.saveFolderResume(created.id, 1, 1))).toBe(
      'ERR_DB_MIGRATION_FAILED',
    );
  });
});

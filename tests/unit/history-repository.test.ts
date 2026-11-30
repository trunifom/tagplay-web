import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HistoryRepository } from '../../src/storage/history-repository';
import type { HistorySettings, NewHistoryEntry } from '../../src/storage/history-repository';
import { createTestDb, errorCode, makeClock, makeIds, unwrap } from './db-helper';
import type { TestDb } from './db-helper';

let ctx: TestDb;
let clock: ReturnType<typeof makeClock>;
let settings: HistorySettings;
let repo: HistoryRepository;

const scan = (overrides: Partial<NewHistoryEntry> = {}): NewHistoryEntry => ({
  tagKey: 'uid:04112233445566',
  mappingId: 'map-1',
  labelSnapshot: 'Pumuckl',
  triggeredBy: 'nfc',
  outcome: 'success',
  ...overrides,
});

beforeEach(() => {
  ctx = createTestDb();
  clock = makeClock();
  settings = { historyMaxEntries: 500, recordUnknownTagsInHistory: true };
  repo = new HistoryRepository(ctx.db, {
    now: clock.now,
    newId: makeIds('h'),
    getSettings: () => settings,
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await ctx.dispose();
});

describe('HistoryRepository.record', () => {
  it('stores a row with id, timestamp and defaults', async () => {
    const entry = unwrap(await repo.record(scan()));
    expect(entry).toEqual({
      id: 'h-1',
      tagKey: 'uid:04112233445566',
      mappingId: 'map-1',
      labelSnapshot: 'Pumuckl',
      triggeredBy: 'nfc',
      outcome: 'success',
      errorCode: null,
      scannedAt: '2026-11-30T09:00:00.000Z',
    });
    expect(unwrap(await repo.count())).toBe(1);
  });

  it('stores error codes', async () => {
    const entry = unwrap(
      await repo.record(scan({ outcome: 'error', errorCode: 'ERR_YT_OFFLINE' })),
    );
    expect(entry?.errorCode).toBe('ERR_YT_OFFLINE');
  });

  it('records unknown tags when the setting is on', async () => {
    const entry = unwrap(await repo.record(scan({ outcome: 'unknown', mappingId: null })));
    expect(entry?.outcome).toBe('unknown');
  });

  it('skips unknown tags when recordUnknownTagsInHistory is off (live setting) but keeps other outcomes', async () => {
    settings.recordUnknownTagsInHistory = false;
    expect(unwrap(await repo.record(scan({ outcome: 'unknown', mappingId: null })))).toBeNull();
    expect(
      unwrap(await repo.record(scan({ outcome: 'error', errorCode: 'ERR_YT_OFFLINE' }))),
    ).not.toBeNull();
    expect(unwrap(await repo.count())).toBe(1);
  });

  it('rejects invalid rows without writing', async () => {
    expect(errorCode(await repo.record(scan({ tagKey: 'bad' })))).toBe('ERR_BACKUP_INVALID_JSON');
    expect(unwrap(await repo.count())).toBe(0);
  });

  it('caps the table at historyMaxEntries and deletes the OLDEST rows', async () => {
    settings.historyMaxEntries = 3;
    for (let i = 1; i <= 5; i += 1) {
      clock.advance(1000);
      await repo.record(scan({ labelSnapshot: `scan ${i}` }));
    }
    const rows = unwrap(await repo.list({ limit: 10 }));
    expect(rows.map((r) => r.labelSnapshot)).toEqual(['scan 5', 'scan 4', 'scan 3']);
  });

  it('applies a lowered historyMaxEntries on the next record (live setting)', async () => {
    for (let i = 1; i <= 4; i += 1) {
      clock.advance(1000);
      await repo.record(scan({ labelSnapshot: `scan ${i}` }));
    }
    settings.historyMaxEntries = 2;
    clock.advance(1000);
    await repo.record(scan({ labelSnapshot: 'scan 5' }));
    expect(unwrap(await repo.count())).toBe(2);
  });
});

describe('HistoryRepository.list', () => {
  beforeEach(async () => {
    for (let i = 1; i <= 5; i += 1) {
      clock.advance(1000);
      await repo.record(
        scan({ labelSnapshot: `scan ${i}`, tagKey: i % 2 === 0 ? 'uid:0000000A' : 'uid:0000000B' }),
      );
    }
  });

  it('returns the newest rows first and supports paging', async () => {
    expect(unwrap(await repo.list({ limit: 2 })).map((r) => r.labelSnapshot)).toEqual([
      'scan 5',
      'scan 4',
    ]);
    expect(unwrap(await repo.list({ limit: 2, offset: 2 })).map((r) => r.labelSnapshot)).toEqual([
      'scan 3',
      'scan 2',
    ]);
    expect(unwrap(await repo.list({ limit: 10, offset: 4 })).map((r) => r.labelSnapshot)).toEqual([
      'scan 1',
    ]);
  });

  it('filters by tag, newest first, with paging', async () => {
    const rows = unwrap(await repo.list({ limit: 10, tagKey: 'uid:0000000B' }));
    expect(rows.map((r) => r.labelSnapshot)).toEqual(['scan 5', 'scan 3', 'scan 1']);
    const paged = unwrap(await repo.list({ limit: 1, offset: 1, tagKey: 'uid:0000000B' }));
    expect(paged.map((r) => r.labelSnapshot)).toEqual(['scan 3']);
  });
});

describe('HistoryRepository.clear / errors', () => {
  it('clear removes everything', async () => {
    await repo.record(scan());
    expect(errorCode(await repo.clear())).toBeNull();
    expect(unwrap(await repo.count())).toBe(0);
  });

  it('never throws: closed database -> typed errors', async () => {
    await ctx.db.open();
    ctx.db.close();
    for (const result of await Promise.all([
      repo.record(scan()),
      repo.list({ limit: 5 }),
      repo.list({ limit: 5, tagKey: 'uid:0000000A' }),
      repo.count(),
      repo.clear(),
    ])) {
      expect(errorCode(result)).toBe('ERR_STORAGE_UNAVAILABLE');
    }
  });

  it('rolls back the insert when trimming fails (all or nothing)', async () => {
    settings.historyMaxEntries = 1;
    await repo.record(scan({ labelSnapshot: 'first' }));
    vi.spyOn(ctx.db.history, 'bulkDelete').mockRejectedValueOnce(new Error('boom'));
    clock.advance(1000);
    expect(errorCode(await repo.record(scan({ labelSnapshot: 'second' })))).toBe(
      'ERR_STORAGE_UNAVAILABLE',
    );
    expect(unwrap(await repo.list({ limit: 10 })).map((r) => r.labelSnapshot)).toEqual(['first']);
  });
});

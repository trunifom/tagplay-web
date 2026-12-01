import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import sample from '../../test-fixtures/backup-v1.sample.json';
import type { BackupEnvelope } from '../../src/domain/backup/types';
import { validateBackup } from '../../src/domain/backup/validate';
import { createError } from '../../src/domain/errors';
import type { TagPlayError } from '../../src/domain/errors';
import type { JsonObject } from '../../src/domain/json';
import { err, ok } from '../../src/domain/result';
import type { Result } from '../../src/domain/result';
import { BackupService } from '../../src/storage/backup-service';
import type { BackupSettings, BackupSettingsPort } from '../../src/storage/backup-service';
import { createTestDb, errorCode, makeClock, makeIds, unwrap } from './db-helper';
import type { TestDb } from './db-helper';
import { makeEnvelope, makeHistory, makeMapping } from './factories';

/** Records every call so tests can assert how the service talks to the settings store. */
class FakePort implements BackupSettingsPort {
  overrides: JsonObject = {};
  imports: Array<{ overrides: JsonObject; mode: 'merge' | 'replace' }> = [];
  failWith: TagPlayError | null = null;
  rejected: TagPlayError[] = [];
  applied = 3;
  /** Overrides the store currently holds (what snapshotOverrides returns). */
  current: JsonObject = {};
  restored: JsonObject[] = [];
  restoreFails: TagPlayError | null = null;

  snapshotOverrides(): JsonObject {
    return this.current;
  }

  restoreOverrides(overrides: JsonObject): Promise<Result<void>> {
    if (this.restoreFails !== null) return Promise.resolve(err(this.restoreFails));
    this.restored.push(overrides);
    return Promise.resolve(ok(undefined));
  }

  exportSharedOverrides(): JsonObject {
    return this.overrides;
  }

  importSharedOverrides(
    overrides: JsonObject,
    mode: 'merge' | 'replace',
  ): Promise<Result<{ applied: number; rejected: readonly TagPlayError[] }>> {
    this.imports.push({ overrides, mode });
    if (this.failWith !== null) return Promise.resolve(err(this.failWith));
    return Promise.resolve(ok({ applied: this.applied, rejected: this.rejected }));
  }
}

let ctx: TestDb;
let clock: ReturnType<typeof makeClock>;
let port: FakePort;
let settings: BackupSettings;
let issues: TagPlayError[];
let service: BackupService;

const text = (envelope: BackupEnvelope | Record<string, unknown>): string =>
  JSON.stringify(envelope);

/** Seeds the database directly (bypassing repositories) with the given rows. */
async function seed(mappings = [makeMapping()], history = [makeHistory()]): Promise<void> {
  await ctx.db.mappings.bulkPut(mappings);
  await ctx.db.history.bulkPut(history);
}

beforeEach(() => {
  ctx = createTestDb();
  clock = makeClock();
  port = new FakePort();
  settings = {
    fileNamePrefix: 'tagplay-backup',
    maxImportFileMb: 10,
    historyMaxEntries: 500,
    undoMaxMb: 25,
  };
  issues = [];
  service = new BackupService({
    db: ctx.db,
    now: clock.now,
    newId: makeIds('gen'),
    appVersion: '1.2.3',
    settings: port,
    getSettings: () => settings,
    onIssue: (issue) => issues.push(issue),
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await ctx.dispose();
});

describe('BackupService.exportBackup', () => {
  it('exports an empty database as a valid, minimal envelope', async () => {
    const envelope = unwrap(await service.exportBackup());
    expect(envelope).toMatchObject({
      schemaVersion: 1,
      sourcePlatform: 'pwa',
      appVersion: '1.2.3',
      exportedAt: '2026-11-30T09:00:00.000Z',
      mappings: [],
      history: [],
      settingsOverrides: {},
    });
    expect(validateBackup(envelope).ok).toBe(true);
  });

  it('exports mappings (oldest first), history (chronological) and shared settings', async () => {
    await seed(
      [
        makeMapping({ id: 'b', createdAt: '2026-11-22T00:00:00Z' }),
        makeMapping({ id: 'a', createdAt: '2026-11-21T00:00:00Z' }),
      ],
      [
        makeHistory({ id: 'h2', scannedAt: '2026-11-29T20:00:00Z' }),
        makeHistory({ id: 'h1', scannedAt: '2026-11-29T19:00:00Z' }),
      ],
    );
    port.overrides = { ui: { mode: 'simple' } };
    const envelope = unwrap(await service.exportBackup());
    expect(envelope.mappings.map((m) => m.id)).toEqual(['a', 'b']);
    expect(envelope.history.map((h) => h.id)).toEqual(['h1', 'h2']);
    expect(envelope.settingsOverrides).toEqual({ ui: { mode: 'simple' } });
  });

  it('never exports web-only settings, even if the port returns them', async () => {
    port.overrides = { ui: { mode: 'simple' }, pwa: { history: { pageSize: 20 } } };
    expect(unwrap(await service.exportBackup()).settingsOverrides).toEqual({
      ui: { mode: 'simple' },
    });
  });

  it('returns a typed error when the database cannot be read', async () => {
    await ctx.db.open();
    ctx.db.close();
    expect(errorCode(await service.exportBackup())).toBe('ERR_STORAGE_UNAVAILABLE');
  });
});

describe('BackupService.exportFile', () => {
  it('builds a timestamped file name from the configured prefix', async () => {
    settings.fileNamePrefix = 'family';
    clock.set('2026-11-30T09:05:07.999Z');
    const file = unwrap(await service.exportFile());
    expect(file.fileName).toBe('family-20261130-090507.json');
  });

  it('produces parseable, pretty-printed JSON that validates', async () => {
    await seed();
    const file = unwrap(await service.exportFile());
    expect(file.content).toContain('\n  ');
    expect(validateBackup(JSON.parse(file.content)).ok).toBe(true);
  });

  it('passes export errors through', async () => {
    await ctx.db.open();
    ctx.db.close();
    expect(errorCode(await service.exportFile())).toBe('ERR_STORAGE_UNAVAILABLE');
  });
});

describe('BackupService.importBackup: roundtrip and fixtures', () => {
  it('restores an exported backup 1:1 into an empty database (replace)', async () => {
    await seed(
      [
        makeMapping({ id: 'm1', visual: { icon: 'x', colorToken: 'blue', coverImageRef: null } }),
        makeMapping({ id: 'm2' }),
      ],
      [makeHistory({ id: 'h1', mappingId: 'm1' })],
    );
    const exported = unwrap(await service.exportFile());

    const other = createTestDb();
    try {
      const target = new BackupService({
        db: other.db,
        now: clock.now,
        newId: makeIds('t'),
        appVersion: '1',
        settings: new FakePort(),
        getSettings: () => settings,
      });
      const report = unwrap(await target.importBackup(exported.content, 'replace'));
      expect(report).toMatchObject({ mode: 'replace', mappingsAdded: 2, historyAdded: 1 });
      const again = unwrap(await target.exportBackup());
      const original = unwrap(await service.exportBackup());
      expect({ ...again, exportedAt: '', appVersion: '' }).toEqual({
        ...original,
        exportedAt: '',
        appVersion: '',
      });
    } finally {
      await other.dispose();
    }
  });

  it('imports the shared reference fixture and applies its settings', async () => {
    const report = unwrap(await service.importBackup(text(sample), 'merge'));
    expect(report).toMatchObject({ mappingsAdded: 1, settingsApplied: 3 });
    expect(await ctx.db.mappings.get('550e8400-e29b-41d4-a716-446655440000')).toMatchObject({
      label: 'Pumuckl Folge 1',
      tagKey: 'uid:E004035012345678',
    });
    expect(port.imports).toEqual([{ overrides: sample.settingsOverrides, mode: 'merge' }]);
  });

  it('does not touch settings when the backup contains none', async () => {
    unwrap(await service.importBackup(text(makeEnvelope({ mappings: [makeMapping()] })), 'merge'));
    expect(port.imports).toEqual([]);
  });

  it('only forwards shared settings roots to the settings store', async () => {
    const envelope = {
      ...makeEnvelope(),
      settingsOverrides: { ui: { mode: 'simple' }, pwa: { history: { pageSize: 20 } } },
    };
    unwrap(await service.importBackup(text(envelope), 'merge'));
    expect(port.imports[0]?.overrides).toEqual({ ui: { mode: 'simple' } });
  });

  it('maps the import mode for settings: replace -> replace, merge/overwrite -> merge', async () => {
    const envelope = { ...makeEnvelope(), settingsOverrides: { ui: { mode: 'simple' } } };
    for (const mode of ['replace', 'merge', 'overwrite'] as const) {
      unwrap(await service.importBackup(text(envelope), mode));
    }
    expect(port.imports.map((i) => i.mode)).toEqual(['replace', 'merge', 'merge']);
  });

  it('reports rejected settings values and the applied count without failing', async () => {
    const rejected = createError('ERR_CONFIG_VALUE_OUT_OF_RANGE', 'nfc.debounceMs: too small');
    port.rejected = [rejected];
    port.applied = 5;
    const envelope = { ...makeEnvelope(), settingsOverrides: { nfc: { debounceMs: 1 } } };
    const report = unwrap(await service.importBackup(text(envelope), 'merge'));
    expect(report.settingsApplied).toBe(5);
    expect(report.settingsRejected).toEqual([rejected]);
  });
});

describe('BackupService.importBackup: conflict resolution on a populated database', () => {
  const tagKey = 'uid:04AABBCCDDEEFF';

  it('merge: newer incoming wins, older is skipped, new tags are added, local-only stays', async () => {
    await seed(
      [
        makeMapping({
          id: 'local-new',
          tagKey: 'uid:00000001',
          label: 'local newer',
          updatedAt: '2026-11-25T00:00:00Z',
        }),
        makeMapping({
          id: 'local-old',
          tagKey: 'uid:00000002',
          label: 'local older',
          updatedAt: '2026-11-01T00:00:00Z',
        }),
        makeMapping({ id: 'local-only', tagKey: 'uid:00000003', label: 'only local' }),
      ],
      [],
    );
    const incoming = makeEnvelope({
      mappings: [
        makeMapping({
          tagKey: 'uid:00000001',
          label: 'incoming older',
          updatedAt: '2026-11-10T00:00:00Z',
        }),
        makeMapping({
          tagKey: 'uid:00000002',
          label: 'incoming newer',
          updatedAt: '2026-11-20T00:00:00Z',
        }),
        makeMapping({ tagKey, label: 'brand new' }),
      ],
    });
    const report = unwrap(await service.importBackup(text(incoming), 'merge'));
    expect(report).toMatchObject({
      mappingsAdded: 1,
      mappingsUpdated: 1,
      mappingsSkipped: 1,
      mappingsRemoved: 0,
    });
    const labels = (await ctx.db.mappings.toArray()).map((m) => m.label).sort();
    expect(labels).toEqual(['brand new', 'incoming newer', 'local newer', 'only local']);
  });

  it('overwrite: incoming always wins on conflicts', async () => {
    await seed(
      [makeMapping({ id: 'l', tagKey, label: 'local', updatedAt: '2026-11-25T00:00:00Z' })],
      [],
    );
    const incoming = makeEnvelope({
      mappings: [makeMapping({ tagKey, label: 'from backup', updatedAt: '2026-11-01T00:00:00Z' })],
    });
    const report = unwrap(await service.importBackup(text(incoming), 'overwrite'));
    expect(report.mappingsUpdated).toBe(1);
    expect(await ctx.db.mappings.get('l')).toMatchObject({ label: 'from backup' });
    expect(await ctx.db.mappings.count()).toBe(1);
  });

  it('replace: deletes all local mappings and history, then imports the backup', async () => {
    await seed([makeMapping(), makeMapping()], [makeHistory(), makeHistory()]);
    const incoming = makeEnvelope({
      mappings: [makeMapping({ label: 'only me' })],
      history: [makeHistory({ id: 'incoming-h' })],
    });
    const report = unwrap(await service.importBackup(text(incoming), 'replace'));
    expect(report).toMatchObject({ mappingsRemoved: 2, mappingsAdded: 1, historyAdded: 1 });
    expect((await ctx.db.mappings.toArray()).map((m) => m.label)).toEqual(['only me']);
    expect((await ctx.db.history.toArray()).map((h) => h.id)).toEqual(['incoming-h']);
  });

  it('replace may re-use a tagKey of a deleted local mapping (unique index freed first)', async () => {
    await seed([makeMapping({ id: 'old', tagKey })], []);
    const incoming = makeEnvelope({ mappings: [makeMapping({ id: 'new', tagKey })] });
    unwrap(await service.importBackup(text(incoming), 'replace'));
    expect((await ctx.db.mappings.toArray()).map((m) => m.id)).toEqual(['new']);
  });

  it('de-duplicates history by id and re-points rows to the final mapping id', async () => {
    await seed(
      [makeMapping({ id: 'local', tagKey, updatedAt: '2026-01-01T00:00:00Z' })],
      [makeHistory({ id: 'known' })],
    );
    const incoming = makeEnvelope({
      mappings: [makeMapping({ id: 'remote', tagKey, updatedAt: '2026-06-01T00:00:00Z' })],
      history: [makeHistory({ id: 'known' }), makeHistory({ id: 'fresh', mappingId: 'remote' })],
    });
    const report = unwrap(await service.importBackup(text(incoming), 'merge'));
    expect(report.historyAdded).toBe(1);
    expect((await ctx.db.history.get('fresh'))?.mappingId).toBe('local');
  });

  it('assigns a new id when an incoming id belongs to a different local mapping', async () => {
    await seed([makeMapping({ id: 'shared', tagKey: 'uid:00000001' })], []);
    const incoming = makeEnvelope({
      mappings: [makeMapping({ id: 'shared', tagKey: 'uid:00000002', label: 'other tag' })],
    });
    unwrap(await service.importBackup(text(incoming), 'merge'));
    expect(await ctx.db.mappings.count()).toBe(2);
    expect(await ctx.db.mappings.get('gen-1')).toMatchObject({ label: 'other tag' });
  });

  it('trims the history to historyMaxEntries after the import', async () => {
    settings.historyMaxEntries = 2;
    const history = [1, 2, 3, 4].map((n) =>
      makeHistory({ id: `h${n}`, scannedAt: `2026-11-0${n}T00:00:00Z` }),
    );
    unwrap(await service.importBackup(text(makeEnvelope({ history })), 'merge'));
    expect((await ctx.db.history.orderBy('scannedAt').toArray()).map((h) => h.id)).toEqual([
      'h3',
      'h4',
    ]);
  });
});

describe('BackupService.importBackup: invalid input changes nothing', () => {
  beforeEach(async () => {
    await seed();
  });

  async function expectUntouched(): Promise<void> {
    expect(await ctx.db.mappings.count()).toBe(1);
    expect(await ctx.db.history.count()).toBe(1);
    expect(port.imports).toEqual([]);
  }

  it('rejects text that is not JSON', async () => {
    expect(errorCode(await service.importBackup('{ not json', 'replace'))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    await expectUntouched();
  });

  it('rejects structurally invalid backups', async () => {
    expect(errorCode(await service.importBackup(text({ foo: 1 }), 'replace'))).toBe(
      'ERR_BACKUP_INVALID_JSON',
    );
    await expectUntouched();
  });

  it('rejects foreign schema versions', async () => {
    expect(
      errorCode(
        await service.importBackup(text({ ...makeEnvelope(), schemaVersion: 2 }), 'replace'),
      ),
    ).toBe('ERR_BACKUP_UNSUPPORTED_SCHEMA');
    await expectUntouched();
  });

  it('rejects files above pwa.backup.maxImportFileMb (live setting)', async () => {
    settings.maxImportFileMb = 1;
    const big = text(makeEnvelope({ mappings: [makeMapping({ label: 'x'.repeat(1_100_000) })] }));
    const result = await service.importBackup(big, 'replace');
    expect(errorCode(result)).toBe('ERR_BACKUP_TOO_LARGE');
    expect(!result.ok && result.error.technicalDetail).toContain('maximum import size');
    await expectUntouched();
  });
});

describe('BackupService.importBackup: atomicity and rollback', () => {
  const incoming = (): string =>
    text({
      ...makeEnvelope({ mappings: [makeMapping({ label: 'incoming' })] }),
      settingsOverrides: { ui: { mode: 'simple' } },
    });

  it('writes nothing when the database transaction fails midway', async () => {
    await seed();
    vi.spyOn(ctx.db.mappings, 'bulkPut').mockRejectedValueOnce(new Error('disk error'));
    const result = await service.importBackup(incoming(), 'replace');
    expect(errorCode(result)).toBe('ERR_STORAGE_UNAVAILABLE');
    // "replace" deletes first - the abort must have rolled that back as well.
    expect(await ctx.db.mappings.count()).toBe(1);
    expect(await ctx.db.history.count()).toBe(1);
    expect(port.imports).toEqual([]);
    expect(issues.map((i) => i.code)).toEqual(['ERR_STORAGE_UNAVAILABLE']);
  });

  it('restores the previous database when applying settings fails', async () => {
    const original = makeMapping({ id: 'orig', label: 'original' });
    await seed([original], [makeHistory({ id: 'orig-h' })]);
    port.failWith = createError('ERR_STORAGE_QUOTA_EXCEEDED', 'settings store full');

    const result = await service.importBackup(incoming(), 'replace');

    expect(errorCode(result)).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
    expect(await ctx.db.mappings.toArray()).toEqual([original]);
    expect((await ctx.db.history.toArray()).map((h) => h.id)).toEqual(['orig-h']);
    expect(issues.map((i) => i.code)).toEqual(['ERR_STORAGE_QUOTA_EXCEEDED']);
  });

  it('reports a combined error when the rollback itself fails', async () => {
    await seed();
    port.failWith = createError('ERR_STORAGE_QUOTA_EXCEEDED', 'settings store full');
    const realTransaction = ctx.db.transaction.bind(ctx.db) as (
      ...args: unknown[]
    ) => Promise<unknown>;
    let writes = 0;
    vi.spyOn(ctx.db, 'transaction').mockImplementation(((...args: unknown[]) => {
      if (args[0] === 'rw') {
        writes += 1;
        // 1st rw = apply plan (ok), 2nd rw = rollback (fails)
        if (writes === 2) return Promise.reject(new Error('rollback boom'));
      }
      return realTransaction(...args);
    }) as never);

    const result = await service.importBackup(incoming(), 'replace');

    expect(errorCode(result)).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(!result.ok && result.error.technicalDetail).toContain('rollback failed');
    expect(!result.ok && result.error.technicalDetail).toContain('ERR_STORAGE_QUOTA_EXCEEDED');
    expect(issues.at(-1)?.code).toBe('ERR_STORAGE_UNAVAILABLE');
  });

  it('returns a typed error when the current data cannot be read', async () => {
    await ctx.db.open();
    ctx.db.close();
    expect(errorCode(await service.importBackup(incoming(), 'merge'))).toBe(
      'ERR_STORAGE_UNAVAILABLE',
    );
  });

  it('works without an onIssue hook', async () => {
    const quiet = new BackupService({
      db: ctx.db,
      now: clock.now,
      newId: makeIds('q'),
      appVersion: '1',
      settings: port,
      getSettings: () => settings,
    });
    port.failWith = createError('ERR_CONFIG_SCHEMA_INVALID');
    expect(errorCode(await quiet.importBackup(incoming(), 'merge'))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
    await ctx.db.open();
    ctx.db.close();
    expect(errorCode(await quiet.importBackup(incoming(), 'merge'))).toBe(
      'ERR_STORAGE_UNAVAILABLE',
    );
  });
});

describe('BackupService.previewImport', () => {
  it('reports exactly what the real import then does, without writing', async () => {
    const tagKey = 'uid:04AABBCCDDEEFF';
    await seed(
      [makeMapping({ id: 'l', tagKey, updatedAt: '2026-01-01T00:00:00Z' }), makeMapping()],
      [makeHistory()],
    );
    const incoming = text({
      ...makeEnvelope({
        mappings: [makeMapping({ tagKey, updatedAt: '2026-06-01T00:00:00Z' }), makeMapping()],
        history: [makeHistory(), makeHistory()],
      }),
      settingsOverrides: {
        ui: { mode: 'simple', theme: 'dark' },
        nfc: { debounceMs: 1000 },
        pwa: { x: 1 },
      },
    });
    const before = await ctx.db.mappings.count();

    const preview = unwrap(await service.previewImport(incoming, 'merge'));

    expect(await ctx.db.mappings.count()).toBe(before);
    expect(preview).toMatchObject({
      mode: 'merge',
      sourcePlatform: 'pwa',
      exportedAt: '2026-11-30T09:00:00Z',
      incomingMappings: 2,
      incomingHistory: 2,
      incomingSettings: 3,
      localMappings: 2,
      localHistory: 1,
      destructive: false,
    });
    const report = unwrap(await service.importBackup(incoming, 'merge'));
    expect(preview.counts).toEqual({
      mappingsAdded: report.mappingsAdded,
      mappingsUpdated: report.mappingsUpdated,
      mappingsSkipped: report.mappingsSkipped,
      mappingsRemoved: report.mappingsRemoved,
      historyAdded: report.historyAdded,
    });
  });

  it('flags "replace" on a non-empty database as destructive (but not on an empty one)', async () => {
    const incoming = text(makeEnvelope());
    expect(unwrap(await service.previewImport(incoming, 'replace')).destructive).toBe(false);
    await seed([makeMapping()], []);
    expect(unwrap(await service.previewImport(incoming, 'replace')).destructive).toBe(true);
    expect(unwrap(await service.previewImport(incoming, 'merge')).destructive).toBe(false);
    await ctx.db.mappings.clear();
    await ctx.db.history.add(makeHistory());
    expect(unwrap(await service.previewImport(incoming, 'replace')).destructive).toBe(true);
  });

  it('counts zero settings when the backup has none', async () => {
    expect(
      unwrap(await service.previewImport(text(makeEnvelope()), 'merge')).incomingSettings,
    ).toBe(0);
  });

  it('returns validation and read errors', async () => {
    expect(errorCode(await service.previewImport('nope', 'merge'))).toBe('ERR_BACKUP_INVALID_JSON');
    await ctx.db.open();
    ctx.db.close();
    expect(errorCode(await service.previewImport(text(makeEnvelope()), 'merge'))).toBe(
      'ERR_STORAGE_UNAVAILABLE',
    );
  });
});

describe('BackupService: embedded cover images', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgo=';
  const withCover = (id: string, ref: string | null) =>
    makeMapping({ visual: { icon: '', colorToken: '', coverImageRef: ref ?? null }, label: id });

  it('exports only the covers that mappings use, as a self-contained backup', async () => {
    await ctx.db.covers.bulkPut([
      { id: 'used-cover-1', dataUri: PNG, createdAt: '2026-11-30T09:00:00Z' },
      { id: 'unused-cover', dataUri: PNG, createdAt: '2026-11-30T09:00:00Z' },
    ]);
    await seed(
      [
        withCover('a', 'cover:used-cover-1'),
        withCover('b', 'yt:dQw4w9WgXcQ'),
        withCover('c', 'cover:missing-cover'),
      ],
      [],
    );
    const envelope = unwrap(await service.exportBackup());
    expect(envelope.covers).toEqual({ 'used-cover-1': PNG });
  });

  it('"replace" removes cover images that no remaining tag shows (no orphans left behind)', async () => {
    await ctx.db.covers.put({
      id: 'old-cover-01',
      dataUri: PNG,
      createdAt: '2026-11-30T09:00:00Z',
    });
    await seed([withCover('old', 'cover:old-cover-01')], []);
    const incoming = makeEnvelope({
      mappings: [withCover('new', 'cover:kept-cover-1')],
      covers: { 'kept-cover-1': PNG },
    });
    unwrap(await service.importBackup(text(incoming), 'replace'));
    expect((await ctx.db.covers.toArray()).map((row) => row.id)).toEqual(['kept-cover-1']);
    // and the undo brings the old image back together with the old tag
    unwrap(await service.undoLastImport());
    expect((await ctx.db.covers.toArray()).map((row) => row.id)).toEqual(['old-cover-01']);
  });

  it('"merge" and "overwrite" keep every cover (the old tags stay)', async () => {
    await ctx.db.covers.put({
      id: 'old-cover-01',
      dataUri: PNG,
      createdAt: '2026-11-30T09:00:00Z',
    });
    await seed([withCover('old', 'cover:old-cover-01')], []);
    const incoming = makeEnvelope({ mappings: [withCover('new', null)] });
    unwrap(await service.importBackup(text(incoming), 'merge'));
    unwrap(await service.importBackup(text(incoming), 'overwrite'));
    expect((await ctx.db.covers.toArray()).map((row) => row.id)).toEqual(['old-cover-01']);
  });

  it('leaves the covers field out when no mapping has a stored cover', async () => {
    await seed([withCover('a', null)], []);
    expect(unwrap(await service.exportBackup()).covers).toBeUndefined();
  });

  it('imports valid covers, skips invalid ones and reports how many were stored', async () => {
    const envelope = makeEnvelope({
      mappings: [withCover('a', 'cover:good-cover-1')],
      covers: { 'good-cover-1': PNG },
    });
    const payload = {
      ...envelope,
      covers: {
        'good-cover-1': PNG,
        'bad-svg-001': 'data:image/svg+xml;base64,PHN2Zz4=',
        x: PNG, // id too short
        'not-a-uri-01': 'https://example.org/a.png',
      },
    };
    const report = unwrap(await service.importBackup(text(payload), 'merge'));
    expect(report.coversApplied).toBe(1);
    expect(await ctx.db.covers.count()).toBe(1);
    expect((await ctx.db.covers.get('good-cover-1'))?.dataUri).toBe(PNG);
  });

  it('survives a roundtrip: export, wipe, import', async () => {
    await ctx.db.covers.put({
      id: 'round-trip-1',
      dataUri: PNG,
      createdAt: '2026-11-30T09:00:00Z',
    });
    await seed([withCover('a', 'cover:round-trip-1')], []);
    const exported = unwrap(await service.exportFile()).content;
    await ctx.db.covers.clear();
    await ctx.db.mappings.clear();
    unwrap(await service.importBackup(exported, 'replace'));
    expect((await ctx.db.covers.get('round-trip-1'))?.dataUri).toBe(PNG);
  });

  it('ignores a covers field that is not an object', () => {
    const envelope = makeEnvelope();
    const result = validateBackup({ ...envelope, covers: ['a'] });
    expect(result.ok && result.value.covers).toBeUndefined();
  });
});

describe('BackupService: covers that are referenced but missing', () => {
  it('omits the covers field when no referenced image exists in the database', async () => {
    await ctx.db.mappings.put(
      makeMapping({ visual: { icon: '', colorToken: '', coverImageRef: 'cover:vanished-cover' } }),
    );
    expect(unwrap(await service.exportBackup()).covers).toBeUndefined();
  });
});

describe('BackupService: undo the last import', () => {
  const PNG = 'data:image/png;base64,iVBORw0KGgo=';
  const incomingText = (label = 'from backup'): string =>
    text(makeEnvelope({ mappings: [makeMapping({ tagKey: 'uid:0000AAAA', label })] }));

  it('keeps the old state of mappings, history, covers and settings and brings it back', async () => {
    await seed(
      [makeMapping({ id: 'old', tagKey: 'uid:0000BBBB', label: 'mine' })],
      [makeHistory()],
    );
    await ctx.db.covers.put({ id: 'old-cover-1', dataUri: PNG, createdAt: 'x' });
    port.current = { ui: { theme: 'dark' } };

    const imported = unwrap(await service.importBackup(incomingText(), 'replace'));
    expect(imported.undoAvailable).toBe(true);
    expect(await ctx.db.mappings.count()).toBe(1);
    expect(await ctx.db.mappings.get('old')).toBeUndefined();

    const info = unwrap(await service.undoInfo());
    expect(info).toMatchObject({ mappings: 1, history: 1 });

    const undone = unwrap(await service.undoLastImport());
    expect(undone).toMatchObject({ mappings: 1, history: 1 });
    expect(await ctx.db.mappings.get('old')).toMatchObject({ label: 'mine' });
    expect(await ctx.db.mappings.count()).toBe(1);
    expect(await ctx.db.history.count()).toBe(1);
    expect((await ctx.db.covers.toArray()).map((row) => row.id)).toEqual(['old-cover-1']);
    expect(port.restored).toEqual([{ ui: { theme: 'dark' } }]);
    // the copy is used up
    expect(unwrap(await service.undoInfo())).toBeNull();
    expect(errorCode(await service.undoLastImport())).toBe('ERR_ACTION_UNAVAILABLE');
  });

  it('only the latest import can be undone', async () => {
    unwrap(await service.importBackup(incomingText('first'), 'merge'));
    unwrap(await service.importBackup(incomingText('second'), 'overwrite'));
    unwrap(await service.undoLastImport());
    // back to the state after the first import
    expect((await ctx.db.mappings.toArray()).map((m) => m.label)).toEqual(['first']);
  });

  it('keeps no copy when the feature is off or the copy would be too large, and drops an older copy', async () => {
    unwrap(await service.importBackup(incomingText(), 'merge'));
    expect(unwrap(await service.undoInfo())).not.toBeNull();

    settings.undoMaxMb = 0;
    expect(
      unwrap(await service.importBackup(incomingText('again'), 'overwrite')).undoAvailable,
    ).toBe(false);
    expect(unwrap(await service.undoInfo())).toBeNull(); // the old copy would be misleading

    settings.undoMaxMb = 1;
    await ctx.db.mappings.put(
      makeMapping({ id: 'big', tagKey: 'uid:0000CCCC', label: 'x'.repeat(1_200_000) }),
    );
    expect(unwrap(await service.importBackup(incomingText('third'), 'merge')).undoAvailable).toBe(
      false,
    );
    expect(errorCode(await service.undoLastImport())).toBe('ERR_ACTION_UNAVAILABLE');
  });

  it('an import that fails leaves the old data (incl. covers) and creates no copy', async () => {
    await seed();
    await ctx.db.covers.put({ id: 'keep-cover-1', dataUri: PNG, createdAt: 'x' });
    port.failWith = createError('ERR_CONFIG_SCHEMA_INVALID');
    const failing = text(
      makeEnvelope({
        mappings: [makeMapping({ tagKey: 'uid:0000DDDD' })],
        settingsOverrides: { ui: { mode: 'simple' } },
        covers: { 'new-cover-1': PNG },
      }),
    );
    expect(errorCode(await service.importBackup(failing, 'replace'))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
    expect((await ctx.db.covers.toArray()).map((row) => row.id)).toEqual(['keep-cover-1']);
    expect(await ctx.db.mappings.count()).toBe(1);
    expect(unwrap(await service.undoInfo())).toBeNull();
  });

  it('keeps the copy when restoring the settings fails, so the undo can be retried', async () => {
    unwrap(await service.importBackup(incomingText(), 'merge'));
    port.restoreFails = createError('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await service.undoLastImport())).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(issues.at(-1)?.code).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(unwrap(await service.undoInfo())).not.toBeNull();
    port.restoreFails = null;
    expect((await service.undoLastImport()).ok).toBe(true);
  });

  it('reports a failing safety copy without failing the import', async () => {
    vi.spyOn(ctx.db.kv, 'bulkPut').mockRejectedValue(new Error('quota'));
    const report = unwrap(await service.importBackup(incomingText(), 'merge'));
    expect(report.undoAvailable).toBe(false);
    expect(issues.some((issue) => issue.code === 'ERR_STORAGE_UNAVAILABLE')).toBe(true);
    expect(await ctx.db.mappings.count()).toBe(1); // the import itself went through
  });

  it('drops an OLDER copy when the new one cannot be stored (undo must not roll back past the import)', async () => {
    unwrap(await service.importBackup(incomingText('first'), 'merge'));
    expect(unwrap(await service.undoInfo())).not.toBeNull();
    vi.spyOn(ctx.db.kv, 'bulkPut').mockRejectedValueOnce(new Error('quota'));
    expect(
      unwrap(await service.importBackup(incomingText('second'), 'overwrite')).undoAvailable,
    ).toBe(false);
    expect(unwrap(await service.undoInfo())).toBeNull();
    expect(errorCode(await service.undoLastImport())).toBe('ERR_ACTION_UNAVAILABLE');
  });

  it('reports it when the older copy cannot be dropped either', async () => {
    vi.spyOn(ctx.db.kv, 'bulkPut').mockRejectedValue(new Error('quota'));
    vi.spyOn(ctx.db.kv, 'bulkDelete').mockRejectedValue(new Error('locked'));
    const report = unwrap(await service.importBackup(incomingText(), 'merge'));
    expect(report.undoAvailable).toBe(false);
    expect(issues.filter((issue) => issue.code === 'ERR_STORAGE_UNAVAILABLE')).toHaveLength(2);
  });

  it('treats a damaged copy as "nothing to undo" and reports storage failures', async () => {
    await ctx.db.kv.put({ key: 'backup.undo', value: { createdAt: 5 } });
    expect(errorCode(await service.undoLastImport())).toBe('ERR_ACTION_UNAVAILABLE');
    await ctx.db.kv.put({ key: 'backup.undoInfo', value: 'nonsense' });
    expect(unwrap(await service.undoInfo())).toBeNull();
    await ctx.db.open();
    ctx.db.close();
    expect(errorCode(await service.undoInfo())).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await service.undoLastImport())).toBe('ERR_STORAGE_UNAVAILABLE');
  });

  it('reports a failing restore of the data', async () => {
    unwrap(await service.importBackup(incomingText(), 'merge'));
    vi.spyOn(ctx.db.covers, 'bulkPut').mockRejectedValue(new Error('disk'));
    expect(errorCode(await service.undoLastImport())).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(unwrap(await service.undoInfo())).not.toBeNull(); // still undoable
  });
});

describe('BackupService: undo cleanup', () => {
  it('still succeeds when the used-up safety copy cannot be removed (reported only)', async () => {
    unwrap(
      await service.importBackup(
        text(makeEnvelope({ mappings: [makeMapping({ tagKey: 'uid:0000EEEE' })] })),
        'merge',
      ),
    );
    vi.spyOn(ctx.db.kv, 'bulkDelete').mockRejectedValue(new Error('locked'));
    expect((await service.undoLastImport()).ok).toBe(true);
    expect(issues.some((issue) => issue.code === 'ERR_STORAGE_UNAVAILABLE')).toBe(true);
  });
});

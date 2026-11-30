import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TagPlayDb } from '../../src/storage/db';
import { DexieOverrideRepository, mapStorageError } from '../../src/storage/settings-repository';

let db: TagPlayDb;
let repo: DexieOverrideRepository;
let dbName: string;
let counter = 0;

beforeEach(() => {
  counter += 1;
  dbName = `tagplay-test-${counter}`;
  db = new TagPlayDb(dbName);
  repo = new DexieOverrideRepository(db);
});

afterEach(async () => {
  db.close();
  await TagPlayDb.delete(dbName);
  vi.restoreAllMocks();
});

describe('DexieOverrideRepository (IndexedDB settings_overrides)', () => {
  it('liefert ein leeres Objekt, wenn nichts gespeichert ist', async () => {
    expect(await repo.load()).toEqual({ ok: true, value: {} });
  });

  it('speichert und laedt Overrides verlustfrei (Roundtrip)', async () => {
    const overrides = {
      ui: { mode: 'simple', simple: { gridColumns: 3 } },
      kids: { pinHash: null },
      nfc: { debounceMs: 1500 },
    };
    const saved = await repo.save(overrides);
    expect(saved.ok).toBe(true);
    expect(await repo.load()).toEqual({ ok: true, value: overrides });
  });

  it('speichert pro Blatt eine Zeile in settings_overrides', async () => {
    await repo.save({ ui: { simple: { gridColumns: 3 } }, nfc: { debounceMs: 1500 } });
    const rows = await db.settings_overrides.orderBy('path').toArray();
    expect(rows).toEqual([
      { path: 'nfc.debounceMs', value: 1500 },
      { path: 'ui.simple.gridColumns', value: 3 },
    ]);
  });

  it('ersetzt den vorherigen Stand vollstaendig (auch Loeschungen)', async () => {
    await repo.save({ nfc: { debounceMs: 1500 }, ui: { mode: 'simple' } });
    await repo.save({ ui: { mode: 'advanced' } });
    expect(await repo.load()).toEqual({ ok: true, value: { ui: { mode: 'advanced' } } });
    await repo.save({});
    expect(await repo.load()).toEqual({ ok: true, value: {} });
  });

  it('ueberlebt ein erneutes Oeffnen der Datenbank', async () => {
    await repo.save({ nfc: { debounceMs: 1500 } });
    db.close();
    const reopened = new DexieOverrideRepository(new TagPlayDb(dbName));
    expect(await reopened.load()).toEqual({ ok: true, value: { nfc: { debounceMs: 1500 } } });
  });

  it('ignoriert Zeilen mit gefaehrlichen Pfaden beim Laden', async () => {
    await db.settings_overrides.bulkPut([
      { path: '__proto__.polluted', value: true },
      { path: 'nfc.debounceMs', value: 1500 },
    ]);
    expect(await repo.load()).toEqual({ ok: true, value: { nfc: { debounceMs: 1500 } } });
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('mappt QuotaExceededError beim Speichern auf ERR_STORAGE_QUOTA_EXCEEDED', async () => {
    vi.spyOn(db.settings_overrides, 'bulkPut').mockRejectedValueOnce(
      new DOMException('voll', 'QuotaExceededError'),
    );
    const result = await repo.save({ nfc: { debounceMs: 1500 } });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
  });

  it('liefert typisierte Fehler bei geschlossener Datenbank (kein Throw)', async () => {
    await db.open();
    db.close();
    const loaded = await repo.load();
    const saved = await repo.save({ nfc: { debounceMs: 1500 } });
    expect(loaded.ok).toBe(false);
    expect(saved.ok).toBe(false);
    if (!loaded.ok) expect(loaded.error.code).toBe('ERR_DB_MIGRATION_FAILED');
  });
});

describe('mapStorageError', () => {
  it('erkennt Quota-Fehler anhand des Namens', () => {
    expect(mapStorageError(new DOMException('x', 'QuotaExceededError')).code).toBe(
      'ERR_STORAGE_QUOTA_EXCEEDED',
    );
  });

  it('mappt alle uebrigen Fehler und Nicht-Error-Werte', () => {
    expect(mapStorageError(new Error('kaputt')).code).toBe('ERR_DB_MIGRATION_FAILED');
    expect(mapStorageError(new Error('kaputt')).technicalDetail).toContain('kaputt');
    expect(mapStorageError('text').technicalDetail).toContain('text');
  });
});

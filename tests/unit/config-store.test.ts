import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createConfigStore } from '../../src/domain/config/config-store';
import type { ConfigSnapshot, ConfigStore } from '../../src/domain/config/config-store';
import { PROFILE_KIND } from '../../src/domain/config/types';
import type { EnvironmentName, ProjectConfigBundle } from '../../src/domain/config/types';
import type { TagPlayError } from '../../src/domain/errors';
import { MemoryRepository, loadBundle } from './helpers';

const FIXED_NOW = new Date('2026-11-30T09:00:00.000Z');

let bundle: ProjectConfigBundle;
let repo: MemoryRepository;
let reported: TagPlayError[];

beforeEach(() => {
  bundle = loadBundle();
  repo = new MemoryRepository();
  reported = [];
});

function make(
  environment: EnvironmentName = 'prod',
  repository: MemoryRepository = repo,
): Promise<ConfigStore> {
  return createConfigStore({
    project: bundle,
    environment,
    repository,
    now: () => FIXED_NOW,
    onIssue: (issue) => reported.push(issue),
  });
}

describe('Initialisierung und Merge-Hierarchie', () => {
  it('liefert ohne Overrides die Defaults (+ env)', async () => {
    const store = await make('prod');
    const { effective, overrides, issues } = store.getSnapshot();
    expect(effective.nfc.debounceMs).toBe(2000);
    expect(effective.features.enableTagSimulator).toBe(false);
    expect(effective.debug.logLevel).toBe('warn');
    expect(overrides).toEqual({});
    expect(issues).toEqual([]);
  });

  it('wendet die Dev-Umgebung an', async () => {
    const store = await make('dev');
    expect(store.getSnapshot().effective.features.enableTagSimulator).toBe(true);
    expect(store.getSnapshot().effective.debug.logLevel).toBe('debug');
  });

  it('GUI-Overrides schlagen env und Defaults', async () => {
    repo = new MemoryRepository({
      debug: { logLevel: 'error' },
      nfc: { debounceMs: 3000 },
    });
    const store = await make('dev');
    const { effective } = store.getSnapshot();
    expect(effective.debug.logLevel).toBe('error');
    expect(effective.nfc.debounceMs).toBe(3000);
    expect(effective.features.enableTagSimulator).toBe(true);
  });

  it('faellt bei ungueltigen persistierten Werten pro Schluessel auf den Default zurueck', async () => {
    repo = new MemoryRepository({
      nfc: { debounceMs: 99999, sameTagPolicy: 'restart' },
      bogus: { a: 1 },
    });
    const store = await make();
    const snap = store.getSnapshot();
    expect(snap.effective.nfc.debounceMs).toBe(2000);
    expect(snap.effective.nfc.sameTagPolicy).toBe('restart');
    expect(snap.overrides).toEqual({ nfc: { sameTagPolicy: 'restart' } });
    expect(snap.issues.map((i) => i.code).sort()).toEqual([
      'ERR_CONFIG_SCHEMA_INVALID',
      'ERR_CONFIG_VALUE_OUT_OF_RANGE',
    ]);
    expect(reported).toHaveLength(2);
  });

  it('startet mit Defaults, wenn das Laden der Overrides scheitert', async () => {
    repo.failLoad = true;
    const store = await make();
    const snap = store.getSnapshot();
    expect(snap.effective.nfc.debounceMs).toBe(2000);
    expect(snap.issues.map((i) => i.code)).toEqual(['ERR_STORAGE_UNAVAILABLE']);
    expect(reported.map((i) => i.code)).toEqual(['ERR_STORAGE_UNAVAILABLE']);
  });

  it('arbeitet ohne onIssue-Callback', async () => {
    repo.failLoad = true;
    const store = await createConfigStore({
      project: bundle,
      environment: 'prod',
      repository: repo,
    });
    expect(store.getSnapshot().issues).toHaveLength(1);
  });
});

describe('setOverride und Live-Update', () => {
  it('wirkt sofort, persistiert und benachrichtigt Abonnenten', async () => {
    const store = await make();
    const listener = vi.fn<(s: ConfigSnapshot) => void>();
    store.subscribe(listener);

    const result = await store.setOverride('nfc.debounceMs', 1500);

    expect(result.ok).toBe(true);
    expect(store.getSnapshot().effective.nfc.debounceMs).toBe(1500);
    expect(repo.stored).toEqual({ nfc: { debounceMs: 1500 } });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]?.[0].effective.nfc.debounceMs).toBe(1500);
  });

  it('liefert einen neuen Snapshot (immutable) pro Aenderung', async () => {
    const store = await make();
    const before = store.getSnapshot();
    await store.setOverride('ui.mode', 'simple');
    const after = store.getSnapshot();
    expect(after).not.toBe(before);
    expect(before.effective.ui.mode).toBe('advanced');
    expect(after.effective.ui.mode).toBe('simple');
  });

  it('lehnt ungueltige Werte ab, ohne den Zustand zu aendern', async () => {
    const store = await make();
    const listener = vi.fn();
    store.subscribe(listener);

    const result = await store.setOverride('nfc.debounceMs', 100);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('ERR_CONFIG_VALUE_OUT_OF_RANGE');
    expect(store.getSnapshot().effective.nfc.debounceMs).toBe(2000);
    expect(repo.saveCalls).toBe(0);
    expect(listener).not.toHaveBeenCalled();
  });

  it('lehnt unbekannte und gefaehrliche Pfade ab', async () => {
    const store = await make();
    for (const path of ['nfc.nope', 'themes.light.primary', '__proto__.x', 'nfc.constructor']) {
      const result = await store.setOverride(path, 1);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('ERR_CONFIG_SCHEMA_INVALID');
    }
  });

  it('entfernt den Override, wenn der Wert dem Default entspricht', async () => {
    const store = await make();
    await store.setOverride('nfc.debounceMs', 1500);
    expect(store.isOverridden('nfc.debounceMs')).toBe(true);

    const result = await store.setOverride('nfc.debounceMs', 2000);

    expect(result.ok).toBe(true);
    expect(store.isOverridden('nfc.debounceMs')).toBe(false);
    expect(repo.stored).toEqual({});
  });

  it('rollt zurueck, wenn das Speichern scheitert', async () => {
    const store = await make();
    const listener = vi.fn();
    store.subscribe(listener);
    repo.failSave = true;

    const result = await store.setOverride('nfc.debounceMs', 1500);

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
    expect(store.getSnapshot().effective.nfc.debounceMs).toBe(2000);
    expect(listener).not.toHaveBeenCalled();
    expect(reported.map((i) => i.code)).toEqual(['ERR_STORAGE_QUOTA_EXCEEDED']);
  });

  it('serialisiert parallele Schreibzugriffe in Aufrufreihenfolge', async () => {
    const store = await make();
    const results = await Promise.all([
      store.setOverride('nfc.debounceMs', 1000),
      store.setOverride('nfc.debounceMs', 2500),
      store.setOverride('ui.mode', 'simple'),
    ]);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(store.getSnapshot().effective.nfc.debounceMs).toBe(2500);
    expect(store.getSnapshot().effective.ui.mode).toBe('simple');
    expect(repo.stored).toEqual({ nfc: { debounceMs: 2500 }, ui: { mode: 'simple' } });
  });

  it('bleibt nach einer abgewiesenen Aenderung benutzbar', async () => {
    const store = await make();
    await store.setOverride('nfc.debounceMs', 100);
    const ok = await store.setOverride('nfc.debounceMs', 1200);
    expect(ok.ok).toBe(true);
  });

  it('bleibt benutzbar, wenn das Repository unerwartet wirft', async () => {
    const store = await make();
    vi.spyOn(repo, 'save').mockRejectedValueOnce(new Error('boom'));
    await expect(store.setOverride('nfc.debounceMs', 1200)).rejects.toThrow('boom');
    const next = await store.setOverride('nfc.debounceMs', 1300);
    expect(next.ok).toBe(true);
  });
});

describe('subscribe', () => {
  it('beendet Benachrichtigungen nach unsubscribe', async () => {
    const store = await make();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    await store.setOverride('ui.mode', 'simple');
    unsubscribe();
    await store.setOverride('ui.mode', 'advanced');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('isoliert fehlerhafte Listener und meldet sie typisiert', async () => {
    const store = await make();
    const good = vi.fn();
    store.subscribe(() => {
      throw new Error('listener kaputt');
    });
    store.subscribe(() => {
      // Intentionally not an Error object: the store must also report arbitrary thrown values as typed errors.
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw 'kein Error-Objekt';
    });
    store.subscribe(good);

    const result = await store.setOverride('ui.mode', 'simple');

    expect(result.ok).toBe(true);
    expect(good).toHaveBeenCalledTimes(1);
    expect(reported.map((i) => i.technicalDetail)).toEqual([
      expect.stringContaining('listener kaputt'),
      expect.stringContaining('kein Error-Objekt'),
    ]);
  });
});

describe('Abweichungsmarkierung und Defaults', () => {
  it('isOverridden unterscheidet Blatt, Kategorie und unveraendert', async () => {
    const store = await make();
    await store.setOverride('nfc.debounceMs', 1500);
    expect(store.isOverridden('nfc.debounceMs')).toBe(true);
    expect(store.isOverridden('nfc')).toBe(true);
    expect(store.isOverridden('nfc.sameTagPolicy')).toBe(false);
    expect(store.isOverridden('ui')).toBe(false);
    expect(store.isOverridden('does.not.exist')).toBe(false);
  });

  it('getDefault liefert den Wert unterhalb der GUI-Ebene (inkl. env)', async () => {
    const store = await make('dev');
    await store.setOverride('debug.logLevel', 'error');
    expect(store.getDefault('debug.logLevel')).toBe('debug');
    expect(store.getDefault('nfc.debounceMs')).toBe(2000);
    expect(store.getDefault('nope')).toBeUndefined();
  });
});

describe('Reset', () => {
  async function seeded(): Promise<ConfigStore> {
    const store = await make();
    await store.setOverride('nfc.debounceMs', 1500);
    await store.setOverride('nfc.sameTagPolicy', 'restart');
    await store.setOverride('ui.mode', 'simple');
    return store;
  }

  it('setzt einen einzelnen Parameter zurueck', async () => {
    const store = await seeded();
    const result = await store.resetOverride('nfc.debounceMs');
    expect(result.ok).toBe(true);
    const { effective } = store.getSnapshot();
    expect(effective.nfc.debounceMs).toBe(2000);
    expect(effective.nfc.sameTagPolicy).toBe('restart');
    expect(repo.stored).toEqual({ nfc: { sameTagPolicy: 'restart' }, ui: { mode: 'simple' } });
  });

  it('setzt eine ganze Kategorie zurueck', async () => {
    const store = await seeded();
    const result = await store.resetOverride('nfc');
    expect(result.ok).toBe(true);
    const { effective } = store.getSnapshot();
    expect(effective.nfc.debounceMs).toBe(2000);
    expect(effective.nfc.sameTagPolicy).toBe('toggle_pause');
    expect(effective.ui.mode).toBe('simple');
    expect(repo.stored).toEqual({ ui: { mode: 'simple' } });
  });

  it('setzt alle Einstellungen zurueck und benachrichtigt', async () => {
    const store = await seeded();
    const listener = vi.fn();
    store.subscribe(listener);
    const result = await store.resetAll();
    expect(result.ok).toBe(true);
    expect(store.getSnapshot().overrides).toEqual({});
    expect(store.getSnapshot().effective.ui.mode).toBe('advanced');
    expect(repo.stored).toEqual({});
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('ist ein No-Op ohne Schreibzugriff, wenn nichts zurueckzusetzen ist', async () => {
    const store = await make();
    const listener = vi.fn();
    store.subscribe(listener);

    const leaf = await store.resetOverride('nfc.debounceMs');
    const all = await store.resetAll();

    expect(leaf.ok && all.ok).toBe(true);
    expect(repo.saveCalls).toBe(0);
    expect(listener).not.toHaveBeenCalled();
  });

  it('lehnt unbekannte Pfade ab', async () => {
    const store = await seeded();
    const result = await store.resetOverride('nfc.nope');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('ERR_CONFIG_SCHEMA_INVALID');
  });

  it('rollt bei Speicherfehlern zurueck', async () => {
    const store = await seeded();
    repo.failSave = true;
    const result = await store.resetAll();
    expect(result.ok).toBe(false);
    expect(store.getSnapshot().effective.ui.mode).toBe('simple');
  });
});

describe('Profil-Export und -Import', () => {
  it('exportiert nur die Abweichungen als Profil v1', async () => {
    const store = await make();
    await store.setOverride('ui.theme', 'kids_vibrant');
    expect(store.exportProfile()).toEqual({
      schemaVersion: 1,
      kind: PROFILE_KIND,
      exportedAt: '2026-11-30T09:00:00.000Z',
      overrides: { ui: { theme: 'kids_vibrant' } },
    });
  });

  it('nutzt ohne Uhr-Injektion die Systemzeit', async () => {
    const store = await createConfigStore({
      project: bundle,
      environment: 'prod',
      repository: repo,
    });
    expect(new Date(store.exportProfile().exportedAt).getTime()).not.toBeNaN();
  });

  it('exportiert eine Kopie, keine interne Referenz', async () => {
    const store = await make();
    await store.setOverride('ui.theme', 'dark');
    const profile = store.exportProfile();
    (profile.overrides['ui'] as Record<string, unknown>)['theme'] = 'light';
    expect(store.getSnapshot().overrides).toEqual({ ui: { theme: 'dark' } });
  });

  it('Roundtrip: Export aus Store A, Import in Store B ergibt gleiche effektive Config', async () => {
    const a = await make();
    await a.setOverride('ui.mode', 'simple');
    await a.setOverride('nfc.debounceMs', 1200);
    const profile = a.exportProfile();

    const b = await make('prod', new MemoryRepository());
    const result = await b.importProfile(JSON.parse(JSON.stringify(profile)), 'replace');

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual({ applied: 2, rejected: [] });
    expect(b.getSnapshot().effective).toEqual(a.getSnapshot().effective);
  });

  it('replace ersetzt, merge ergaenzt bestehende Overrides', async () => {
    const store = await make();
    await store.setOverride('ui.mode', 'simple');
    const profile = {
      schemaVersion: 1,
      kind: PROFILE_KIND,
      overrides: { nfc: { debounceMs: 1100 } },
    };

    await store.importProfile(profile, 'merge');
    expect(store.getSnapshot().overrides).toEqual({
      ui: { mode: 'simple' },
      nfc: { debounceMs: 1100 },
    });

    await store.importProfile(profile, 'replace');
    expect(store.getSnapshot().overrides).toEqual({ nfc: { debounceMs: 1100 } });
    expect(repo.stored).toEqual({ nfc: { debounceMs: 1100 } });
  });

  it('uebernimmt gueltige Werte und meldet verworfene im Bericht', async () => {
    const store = await make();
    const result = await store.importProfile(
      {
        schemaVersion: 1,
        kind: PROFILE_KIND,
        overrides: { nfc: { debounceMs: 99999, sameTagPolicy: 'ignore' }, junk: 1 },
      },
      'replace',
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.applied).toBe(1);
      expect(result.value.rejected.map((i) => i.code).sort()).toEqual([
        'ERR_CONFIG_SCHEMA_INVALID',
        'ERR_CONFIG_VALUE_OUT_OF_RANGE',
      ]);
    }
    expect(store.getSnapshot().effective.nfc.sameTagPolicy).toBe('ignore');
    expect(store.getSnapshot().effective.nfc.debounceMs).toBe(2000);
    expect(store.getSnapshot().issues).toHaveLength(2);
  });

  it('lehnt strukturell kaputte Profile ab, ohne den Zustand zu aendern', async () => {
    const store = await make();
    await store.setOverride('ui.mode', 'simple');
    const broken: unknown[] = [
      null,
      'text',
      [],
      {},
      { schemaVersion: 1, overrides: {} },
      { schemaVersion: 1, kind: 'other', overrides: {} },
      { schemaVersion: 1, kind: PROFILE_KIND },
      { schemaVersion: 1, kind: PROFILE_KIND, overrides: [] },
      { kind: PROFILE_KIND, overrides: {} },
    ];
    for (const raw of broken) {
      const result = await store.importProfile(raw, 'replace');
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.code).toBe('ERR_BACKUP_INVALID_JSON');
    }
    expect(store.getSnapshot().effective.ui.mode).toBe('simple');
  });

  it('lehnt fremde Schema-Versionen mit ERR_BACKUP_UNSUPPORTED_SCHEMA ab', async () => {
    const store = await make();
    const result = await store.importProfile(
      { schemaVersion: 2, kind: PROFILE_KIND, overrides: {} },
      'replace',
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('ERR_BACKUP_UNSUPPORTED_SCHEMA');
  });

  it('rollt bei Speicherfehlern zurueck', async () => {
    const store = await make();
    repo.failSave = true;
    const result = await store.importProfile(
      { schemaVersion: 1, kind: PROFILE_KIND, overrides: { ui: { mode: 'simple' } } },
      'replace',
    );
    expect(result.ok).toBe(false);
    expect(store.getSnapshot().effective.ui.mode).toBe('advanced');
  });
});

describe('device-local settings (the PIN hash never leaves the device)', () => {
  const HASH = 'pbkdf2-sha256$1000$c2FsdA==$aGFzaA==';

  async function storeWithPin() {
    const store = await createConfigStore({
      project: loadBundle(),
      environment: 'dev',
      repository: new MemoryRepository(),
    });
    expect((await store.setOverride('kids.pinHash', HASH)).ok).toBe(true);
    await store.setOverride('kids.maxVolumePercent', 50);
    return store;
  }

  it('is left out of an exported profile, other kids settings stay', async () => {
    const profile = (await storeWithPin()).exportProfile();
    expect(JSON.stringify(profile)).not.toContain('pbkdf2');
    expect(profile.overrides).toMatchObject({ kids: { maxVolumePercent: 50 } });
  });

  it('is ignored when a profile is imported (merge keeps the local hash)', async () => {
    const store = await storeWithPin();
    const result = await store.importProfile(
      {
        schemaVersion: 1,
        kind: 'tagplay-config-profile',
        overrides: { kids: { pinHash: 'pbkdf2-sha256$1$x$y', maxVolumePercent: 30 } },
      },
      'merge',
    );
    expect(result.ok && result.value.applied).toBe(1);
    expect(store.getSnapshot().effective.kids.pinHash).toBe(HASH);
    expect(store.getSnapshot().effective.kids.maxVolumePercent).toBe(30);
  });

  it('replace mode drops other settings but keeps the PIN of this device', async () => {
    const store = await storeWithPin();
    await store.importProfile(
      { schemaVersion: 1, kind: 'tagplay-config-profile', overrides: {} },
      'replace',
    );
    expect(store.getSnapshot().effective.kids.pinHash).toBe(HASH);
    expect(store.getSnapshot().effective.kids.maxVolumePercent).toBe(75);
  });

  it('replace mode on a device without PIN does not create one from the file', async () => {
    const store = await createConfigStore({
      project: loadBundle(),
      environment: 'dev',
      repository: new MemoryRepository(),
    });
    await store.importProfile(
      { schemaVersion: 1, kind: 'tagplay-config-profile', overrides: { kids: { pinHash: HASH } } },
      'replace',
    );
    expect(store.getSnapshot().effective.kids.pinHash).toBeNull();
  });
});

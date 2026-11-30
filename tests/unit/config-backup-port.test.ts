import { beforeEach, describe, expect, it } from 'vitest';
import { createConfigStore } from '../../src/domain/config/config-store';
import type { ConfigStore } from '../../src/domain/config/config-store';
import { createConfigBackupPort } from '../../src/storage/config-backup-port';
import { MemoryRepository, loadBundle } from './helpers';
import { errorCode, unwrap } from './db-helper';

let repo: MemoryRepository;
let store: ConfigStore;

beforeEach(async () => {
  repo = new MemoryRepository();
  store = await createConfigStore({ project: loadBundle(), environment: 'prod', repository: repo });
});

describe('createConfigBackupPort.exportSharedOverrides', () => {
  it('returns only the roots shared with tagplay-android', async () => {
    await store.setOverride('ui.mode', 'simple');
    await store.setOverride('pwa.history.pageSize', 20);
    expect(createConfigBackupPort(store).exportSharedOverrides()).toEqual({
      ui: { mode: 'simple' },
    });
  });

  it('is empty without overrides', () => {
    expect(createConfigBackupPort(store).exportSharedOverrides()).toEqual({});
  });
});

describe('createConfigBackupPort.importSharedOverrides', () => {
  it('merge: adds imported values and keeps existing overrides', async () => {
    await store.setOverride('nfc.sameTagPolicy', 'ignore');
    const result = unwrap(
      await createConfigBackupPort(store).importSharedOverrides(
        { ui: { mode: 'simple' } },
        'merge',
      ),
    );
    expect(result.applied).toBe(1);
    expect(store.getSnapshot().overrides).toEqual({
      nfc: { sameTagPolicy: 'ignore' },
      ui: { mode: 'simple' },
    });
  });

  it('replace: swaps all shared overrides but KEEPS the web-only (pwa) ones', async () => {
    await store.setOverride('nfc.sameTagPolicy', 'ignore');
    await store.setOverride('pwa.history.pageSize', 20);
    const result = unwrap(
      await createConfigBackupPort(store).importSharedOverrides(
        { ui: { mode: 'simple' } },
        'replace',
      ),
    );
    expect(result.applied).toBe(1); // the carried-over pwa value is not counted as imported
    expect(store.getSnapshot().overrides).toEqual({
      ui: { mode: 'simple' },
      pwa: { history: { pageSize: 20 } },
    });
  });

  it('reports values the store rejected (fallback to default) without failing', async () => {
    const result = unwrap(
      await createConfigBackupPort(store).importSharedOverrides(
        { nfc: { debounceMs: 1, sameTagPolicy: 'restart' } },
        'merge',
      ),
    );
    expect(result.applied).toBe(1);
    expect(result.rejected.map((e) => e.code)).toEqual(['ERR_CONFIG_VALUE_OUT_OF_RANGE']);
    expect(store.getSnapshot().effective.nfc.debounceMs).toBe(2000);
  });

  it('returns the store error when persisting fails', async () => {
    repo.failSave = true;
    const result = await createConfigBackupPort(store).importSharedOverrides(
      { ui: { mode: 'simple' } },
      'merge',
    );
    expect(errorCode(result)).toBe('ERR_STORAGE_QUOTA_EXCEEDED');
  });
});

describe('config backup port: the PIN hash stays on the device', () => {
  it('is not part of the exported shared overrides', async () => {
    const store = await createConfigStore({
      project: loadBundle(),
      environment: 'dev',
      repository: new MemoryRepository(),
    });
    await store.setOverride('kids.pinHash', 'pbkdf2-sha256$1000$c2FsdA==$aGFzaA==');
    await store.setOverride('kids.maxVolumePercent', 40);
    const exported = createConfigBackupPort(store).exportSharedOverrides();
    expect(JSON.stringify(exported)).not.toContain('pbkdf2');
    expect(exported).toMatchObject({ kids: { maxVolumePercent: 40 } });
  });
});

describe('config backup port: snapshot and restore (undo of an import)', () => {
  it('snapshots ALL overrides (shared and web-only) as a copy and restores them exactly', async () => {
    await store.setOverride('ui.mode', 'simple');
    await store.setOverride('pwa.history.pageSize', 20);
    const port = createConfigBackupPort(store);
    const snapshot = port.snapshotOverrides();
    expect(snapshot).toEqual({ ui: { mode: 'simple' }, pwa: { history: { pageSize: 20 } } });

    await port.importSharedOverrides({ nfc: { sameTagPolicy: 'ignore' } }, 'replace');
    expect(store.getSnapshot().overrides).not.toEqual(snapshot);
    expect(snapshot).toEqual({ ui: { mode: 'simple' }, pwa: { history: { pageSize: 20 } } }); // a copy

    expect((await port.restoreOverrides(snapshot)).ok).toBe(true);
    expect(store.getSnapshot().overrides).toEqual(snapshot);
  });

  it('keeps the PIN hash of this device when restoring', async () => {
    await store.setOverride('kids.pinHash', 'pbkdf2-sha256$1000$c2FsdA==$aGFzaA==');
    const port = createConfigBackupPort(store);
    const snapshot = port.snapshotOverrides();
    await store.setOverride('ui.mode', 'simple');
    expect((await port.restoreOverrides(snapshot)).ok).toBe(true);
    expect(store.getSnapshot().overrides).toMatchObject({
      kids: { pinHash: 'pbkdf2-sha256$1000$c2FsdA==$aGFzaA==' },
    });
    expect(store.getSnapshot().overrides).not.toHaveProperty('ui');
  });

  it('returns the store error when restoring fails', async () => {
    const port = createConfigBackupPort(store);
    repo.failSave = true;
    expect(errorCode(await port.restoreOverrides({ ui: { mode: 'simple' } }))).toBe(
      'ERR_STORAGE_QUOTA_EXCEEDED',
    );
  });
});

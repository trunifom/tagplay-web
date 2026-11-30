import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GENERATED_RELATIVE_PATH, readProjectConfig, syncConfig } from '../../scripts/sync-config';
import { REPO_ROOT } from './helpers';

let tmpRoot: string;

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tagplay-sync-'));
  fs.cpSync(path.join(REPO_ROOT, 'config'), path.join(tmpRoot, 'config'), { recursive: true });
  fs.cpSync(path.join(REPO_ROOT, 'schemas'), path.join(tmpRoot, 'schemas'), { recursive: true });
});

afterEach(() => {
  // Retries: Windows meldet beim Loeschen frisch gelesener Dateien gelegentlich kurz ENOTEMPTY.
  fs.rmSync(tmpRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

function editJson(file: string, mutate: (json: Record<string, unknown>) => void): void {
  const target = path.join(tmpRoot, file);
  const json = JSON.parse(fs.readFileSync(target, 'utf8')) as Record<string, unknown>;
  mutate(json);
  fs.writeFileSync(target, JSON.stringify(json, null, 2));
}

describe('syncConfig (Build-Sync aus config/)', () => {
  it('validiert die Projektdateien und schreibt das Bundle', () => {
    const result = syncConfig({ rootDir: tmpRoot });
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.written).toBe(true);

    const generated = JSON.parse(
      fs.readFileSync(path.join(tmpRoot, GENERATED_RELATIVE_PATH), 'utf8'),
    ) as Record<string, unknown>;
    expect(Object.keys(generated).sort()).toEqual([
      'appDefaults',
      'env',
      'featureFlags',
      'nfcProfiles',
      'uiThemes',
      'webDefaults',
    ]);
  });

  it('ist idempotent und schreibt unveraenderte Ausgabe nicht neu', () => {
    syncConfig({ rootDir: tmpRoot });
    const second = syncConfig({ rootDir: tmpRoot });
    expect(second.ok).toBe(true);
    expect(second.written).toBe(false);
  });

  it('bricht bei Schema-Verstoessen ab und schreibt nichts', () => {
    editJson('config/app.defaults.json', (json) => {
      delete json['storage'];
    });
    const result = syncConfig({ rootDir: tmpRoot });
    expect(result.ok).toBe(false);
    expect(result.written).toBe(false);
    expect(result.errors.some((e) => e.includes('storage'))).toBe(true);
    expect(fs.existsSync(path.join(tmpRoot, GENERATED_RELATIVE_PATH))).toBe(false);
  });

  it('bricht bei Verstoessen in env-Dateien ab', () => {
    editJson('config/env.prod.json', (json) => {
      json['nfc'] = { debounceMs: 100 };
    });
    const result = syncConfig({ rootDir: tmpRoot });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('env.prod.json'))).toBe(true);
  });

  it('bricht bei Verstoessen gegen das Schema im zusammengefuehrten Baum ab', () => {
    editJson('config/env.dev.json', (json) => {
      json['kids'] = { parentalGateType: 'retina' };
    });
    const result = syncConfig({ rootDir: tmpRoot });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('schema') && e.includes('parentalGateType'))).toBe(
      true,
    );
  });

  it('meldet ungueltiges JSON mit Dateinamen', () => {
    fs.writeFileSync(path.join(tmpRoot, 'config', 'ui.themes.json'), '{ kaputt');
    const result = syncConfig({ rootDir: tmpRoot });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('ui.themes.json'))).toBe(true);
  });

  it('meldet fehlende Dateien mit Dateinamen', () => {
    fs.rmSync(path.join(tmpRoot, 'config', 'env.dev.json'));
    const result = syncConfig({ rootDir: tmpRoot });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('env.dev.json'))).toBe(true);
  });

  it('meldet Dateien, deren Wurzel kein Objekt ist', () => {
    fs.writeFileSync(path.join(tmpRoot, 'config', 'features.flags.json'), '[1,2]');
    const result = syncConfig({ rootDir: tmpRoot });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('features.flags.json'))).toBe(true);
  });

  it('meldet ein fehlendes oder kaputtes Settings-Schema', () => {
    fs.rmSync(path.join(tmpRoot, 'schemas', 'settings.v1.schema.json'));
    const missing = syncConfig({ rootDir: tmpRoot });
    expect(missing.ok).toBe(false);
    expect(missing.errors.some((e) => e.includes('settings.v1.schema.json'))).toBe(true);

    fs.writeFileSync(path.join(tmpRoot, 'schemas', 'settings.v1.schema.json'), '{"type": 5}');
    const broken = syncConfig({ rootDir: tmpRoot });
    expect(broken.ok).toBe(false);
  });
});

describe('readProjectConfig', () => {
  it('liest die echten Projektdateien', () => {
    const read = readProjectConfig(path.join(REPO_ROOT, 'config'));
    expect(read.errors).toEqual([]);
    expect(read.bundle?.env.dev).toBeDefined();
  });

  it('liefert bundle=null, wenn Dateien fehlen', () => {
    const read = readProjectConfig(path.join(tmpRoot, 'nope'));
    expect(read.bundle).toBeNull();
    expect(read.errors.length).toBeGreaterThan(0);
  });
});

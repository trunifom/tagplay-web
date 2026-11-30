import { describe, expect, it } from 'vitest';
import {
  composeBase,
  composeLayered,
  toEffective,
  validateBundle,
} from '../../src/domain/config/project-config';
import { getAtPath, setAtPath } from '../../src/domain/config/paths';
import { cloneBundle, loadBundle } from './helpers';

describe('composeBase / composeLayered (Stufe 1 und 2)', () => {
  const bundle = loadBundle();

  it('fuehrt alle vier Default-Dateien in einem Baum zusammen', () => {
    const base = composeBase(bundle);
    expect(base['schemaVersion']).toBe(1);
    expect(getAtPath(base, 'nfc.debounceMs')).toBe(2000);
    expect(getAtPath(base, 'features.enableQrFallback')).toBe(true);
    expect(getAtPath(base, 'themes.kids_vibrant.primary')).toBe('#FF6D00');
    expect(getAtPath(base, 'layout.simpleModeMinTouchTargetDp')).toBe(72);
    expect(getAtPath(base, 'nfcProfiles.randomUidPrefixHex')).toBe('08');
  });

  it('entfernt die schemaVersion der Teil-Dateien', () => {
    const base = composeBase(bundle);
    expect(getAtPath(base, 'features.schemaVersion')).toBeUndefined();
    expect(getAtPath(base, 'nfcProfiles.schemaVersion')).toBeUndefined();
  });

  it('wendet env.dev bzw. env.prod ueber die Defaults', () => {
    const dev = composeLayered(bundle, 'dev');
    const prod = composeLayered(bundle, 'prod');
    expect(getAtPath(dev, 'features.enableTagSimulator')).toBe(true);
    expect(getAtPath(prod, 'features.enableTagSimulator')).toBe(false);
    expect(getAtPath(dev, 'debug.logLevel')).toBe('debug');
    expect(getAtPath(prod, 'debug.logLevel')).toBe('warn');
    // unberuehrte Defaults bleiben erhalten
    expect(getAtPath(prod, 'debug.showTagInspector')).toBe(true);
    expect(getAtPath(prod, 'features.enableQrFallback')).toBe(true);
  });

  it('toEffective liefert eine typisierte Sicht auf den Baum', () => {
    const effective = toEffective(composeLayered(bundle, 'prod'));
    expect(effective.nfc.debounceMs).toBe(2000);
    expect(effective.themes.dark.background).toBe('#141414');
  });
});

describe('validateBundle (Build-Sync-Regeln)', () => {
  it('akzeptiert die echten Projektdateien', () => {
    expect(validateBundle(loadBundle())).toEqual([]);
  });

  it('meldet falsche schemaVersion pro Datei', () => {
    const bundle = cloneBundle(loadBundle());
    setAtPath(bundle.featureFlags, 'schemaVersion', 2);
    setAtPath(bundle.uiThemes, 'schemaVersion', 3);
    const errors = validateBundle(bundle);
    expect(
      errors.some((e) => e.includes('features.flags.json') && e.includes('schemaVersion')),
    ).toBe(true);
    expect(errors.some((e) => e.includes('ui.themes.json'))).toBe(true);
  });

  it('meldet ungueltige Default-Werte', () => {
    const bundle = cloneBundle(loadBundle());
    setAtPath(bundle.appDefaults, 'nfc.debounceMs', 100);
    const errors = validateBundle(bundle);
    expect(errors.length).toBeGreaterThan(0);
    expect(
      errors.some((e) => e.includes('app.defaults.json') && e.includes('nfc.debounceMs')),
    ).toBe(true);
  });

  it('ordnet Fehler in Feature-Flags der Datei features.flags.json zu', () => {
    const bundle = cloneBundle(loadBundle());
    setAtPath(bundle.featureFlags, 'enableTagSimulator', 'yes');
    const errors = validateBundle(bundle);
    expect(
      errors.some((e) => e.startsWith('features.flags.json: features.enableTagSimulator')),
    ).toBe(true);
  });

  it('meldet ungueltige Werte und unbekannte Schluessel in env-Dateien', () => {
    const bundle = cloneBundle(loadBundle());
    setAtPath(bundle.env.dev, 'nfc.debounceMs', 100);
    setAtPath(bundle.env.prod, 'unknownRoot.x', 1);
    setAtPath(bundle.env.prod, 'themes.light.primary', '#000000');
    const errors = validateBundle(bundle);
    expect(errors.some((e) => e.includes('env.dev.json') && e.includes('nfc.debounceMs'))).toBe(
      true,
    );
    expect(errors.some((e) => e.includes('env.prod.json') && e.includes('unknownRoot'))).toBe(true);
    expect(errors.some((e) => e.includes('env.prod.json') && e.includes('themes'))).toBe(true);
  });

  it('meldet inkonsistente Debounce-Grenzen in nfc.profiles.json', () => {
    const bundle = cloneBundle(loadBundle());
    setAtPath(bundle.nfcProfiles, 'debounceBoundsMs.min', 6000);
    const errors = validateBundle(bundle);
    expect(errors.some((e) => e.includes('debounceBoundsMs'))).toBe(true);
  });

  it('meldet einen Default ausserhalb von min/max oder ohne Zahl', () => {
    for (const bad of [9999, 100, 'x']) {
      const bundle = cloneBundle(loadBundle());
      setAtPath(bundle.nfcProfiles, 'debounceBoundsMs.default', bad);
      expect(validateBundle(bundle).some((e) => e.includes('debounceBoundsMs'))).toBe(true);
    }
    const noMin = cloneBundle(loadBundle());
    setAtPath(noMin.nfcProfiles, 'debounceBoundsMs.min', 'x');
    expect(validateBundle(noMin).some((e) => e.includes('debounceBoundsMs'))).toBe(true);
    const noMax = cloneBundle(loadBundle());
    setAtPath(noMax.nfcProfiles, 'debounceBoundsMs.max', null);
    expect(validateBundle(noMax).some((e) => e.includes('debounceBoundsMs'))).toBe(true);
  });

  it('meldet fehlende themes/layout in ui.themes.json', () => {
    const bundle = cloneBundle(loadBundle());
    delete bundle.uiThemes['themes'];
    delete bundle.uiThemes['layout'];
    const errors = validateBundle(bundle);
    expect(errors).toContain('ui.themes.json: "themes" must be an object');
    expect(errors).toContain('ui.themes.json: "layout" must be an object');
  });

  it('meldet fehlende oder fehlerhafte Grenzen als Fehler', () => {
    const bundle = cloneBundle(loadBundle());
    delete bundle.nfcProfiles['debounceBoundsMs'];
    expect(validateBundle(bundle).some((e) => e.includes('debounceBoundsMs'))).toBe(true);
  });
});

describe('web-only settings (config/web.defaults.json)', () => {
  it('merges the pwa root into the base tree without its schemaVersion', () => {
    const base = composeBase(loadBundle());
    expect(getAtPath(base, 'pwa.diagnostics.logBufferSize')).toBe(500);
    expect(getAtPath(base, 'pwa.backup.defaultImportMode')).toBe('merge');
    expect(base['schemaVersion']).toBe(1);
  });

  it('requires schemaVersion 1 in web.defaults.json', () => {
    const bundle = cloneBundle(loadBundle());
    setAtPath(bundle.webDefaults, 'schemaVersion', 2);
    expect(validateBundle(bundle)).toContain('web.defaults.json: schemaVersion must be 1');
  });

  it('attributes invalid pwa defaults to web.defaults.json', () => {
    const bundle = cloneBundle(loadBundle());
    setAtPath(bundle.webDefaults, 'pwa.history.pageSize', 1);
    expect(
      validateBundle(bundle).some((e) => e.startsWith('web.defaults.json: pwa.history.pageSize')),
    ).toBe(true);
  });

  it('allows env files to override pwa values', () => {
    const bundle = cloneBundle(loadBundle());
    setAtPath(bundle.env.dev, 'pwa.history.pageSize', 20);
    expect(validateBundle(bundle)).toEqual([]);
  });
});

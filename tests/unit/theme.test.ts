// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { composeLayered, toEffective } from '../../src/domain/config/project-config';
import { applyTheme, resolveThemeName } from '../../src/ui/shared/theme';
import { renderStatus } from '../../src/ui/shared/status-view';
import type { ConfigSnapshot } from '../../src/domain/config/config-store';
import { loadBundle } from './helpers';

const effective = toEffective(composeLayered(loadBundle(), 'prod'));

describe('resolveThemeName', () => {
  it('loest "system" anhand der Farbpraeferenz auf', () => {
    expect(resolveThemeName('system', true)).toBe('dark');
    expect(resolveThemeName('system', false)).toBe('light');
  });
  it('reicht explizite Themes unveraendert durch', () => {
    expect(resolveThemeName('kids_vibrant', true)).toBe('kids_vibrant');
    expect(resolveThemeName('high_contrast', false)).toBe('high_contrast');
    expect(resolveThemeName('dark', false)).toBe('dark');
  });
});

describe('applyTheme (Live-Update aus der Config)', () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement('div');
  });

  it('schreibt Farb-Tokens aus ui.themes.json als CSS-Variablen', () => {
    applyTheme(root, effective, false);
    expect(root.dataset['theme']).toBe('light');
    expect(root.style.getPropertyValue('--tp-primary')).toBe('#1A73E8');
    expect(root.style.getPropertyValue('--tp-background')).toBe('#FFFFFF');
  });

  it('wechselt das Theme live und schreibt die Kachel-Palette', () => {
    const kids = { ...effective, ui: { ...effective.ui, theme: 'kids_vibrant' as const } };
    applyTheme(root, kids, false);
    expect(root.dataset['theme']).toBe('kids_vibrant');
    expect(root.style.getPropertyValue('--tp-primary')).toBe('#FF6D00');
    expect(root.style.getPropertyValue('--tp-tile-0')).toBe('#3B82F6');
    expect(root.style.getPropertyValue('--tp-tile-5')).toBe('#06B6D4');
  });

  it('entfernt Kachel-Tokens beim Wechsel auf ein Theme ohne Palette', () => {
    const kids = { ...effective, ui: { ...effective.ui, theme: 'kids_vibrant' as const } };
    applyTheme(root, kids, false);
    applyTheme(root, effective, false);
    expect(root.style.getPropertyValue('--tp-tile-0')).toBe('');
  });

  it('schreibt Layout-Tokens (Touch-Targets, Abstaende, Rundungen)', () => {
    applyTheme(root, effective, false);
    expect(root.style.getPropertyValue('--tp-touch-target-simple')).toBe('72px');
    expect(root.style.getPropertyValue('--tp-touch-target-advanced')).toBe('48px');
    expect(root.style.getPropertyValue('--tp-gap-simple')).toBe('16px');
    expect(root.style.getPropertyValue('--tp-radius-simple')).toBe('20px');
    expect(root.style.getPropertyValue('--tp-radius-advanced')).toBe('12px');
  });

  it('uebernimmt Simple-Mode-Einstellungen live (Touch-Target, Abstand, Skalierung)', () => {
    const custom = {
      ...effective,
      ui: {
        ...effective.ui,
        simple: {
          ...effective.ui.simple,
          minTouchTargetDp: 80,
          buttonGapDp: 12,
          buttonSizeScale: 1.5,
        },
      },
    };
    applyTheme(root, custom, false);
    expect(root.style.getPropertyValue('--tp-touch-target-simple')).toBe('80px');
    expect(root.style.getPropertyValue('--tp-gap-simple')).toBe('12px');
    expect(root.style.getPropertyValue('--tp-button-scale')).toBe('1.5');
  });

  it('beachtet animationsEnabled', () => {
    applyTheme(root, effective, false);
    expect(root.dataset['animations']).toBe('on');
    applyTheme(root, { ...effective, ui: { ...effective.ui, animationsEnabled: false } }, false);
    expect(root.dataset['animations']).toBe('off');
  });
});

describe('renderStatus', () => {
  const snapshot: ConfigSnapshot = {
    effective,
    overrides: { ui: { mode: 'simple' }, nfc: { debounceMs: 1500 } },
    issues: [],
  };

  it('zeigt Modus, Umgebung und Anzahl der Overrides', () => {
    const root = document.createElement('div');
    renderStatus(root, snapshot, 'dev');
    expect(root.textContent).toContain('TagPlay');
    expect(root.textContent).toContain('advanced');
    expect(root.textContent).toContain('dev');
    expect(root.textContent).toContain('2');
  });

  it('rendert Hinweise zu verworfenen Konfigurationswerten', () => {
    const root = document.createElement('div');
    renderStatus(
      root,
      {
        ...snapshot,
        issues: [
          {
            code: 'ERR_CONFIG_VALUE_OUT_OF_RANGE',
            category: 'config',
            recoverable: true,
            userMessageKey: 'error.ERR_CONFIG_VALUE_OUT_OF_RANGE',
            technicalDetail: 'nfc.debounceMs: 100',
          },
        ],
      },
      'prod',
    );
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('nfc.debounceMs');
  });

  it('ersetzt vorherigen Inhalt statt ihn anzuhaengen', () => {
    const root = document.createElement('div');
    renderStatus(root, snapshot, 'dev');
    renderStatus(root, snapshot, 'dev');
    expect(root.querySelectorAll('h1')).toHaveLength(1);
  });

  it('rendert technicalDetail=null ohne "null"', () => {
    const root = document.createElement('div');
    renderStatus(
      root,
      {
        ...snapshot,
        issues: [
          {
            code: 'ERR_CONFIG_SCHEMA_INVALID',
            category: 'config',
            recoverable: true,
            userMessageKey: 'error.ERR_CONFIG_SCHEMA_INVALID',
            technicalDetail: null,
          },
        ],
      },
      'prod',
    );
    expect(root.textContent).not.toContain('null');
  });
});

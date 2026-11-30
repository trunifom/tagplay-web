// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { composeLayered, toEffective } from '../../src/domain/config/project-config';
import { applyTheme, readableTextOn, resolveThemeName } from '../../src/ui/shared/theme';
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

describe('readableTextOn (accessible button text in every theme)', () => {
  const ratio = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

  it('picks white on dark colours and black on light colours', () => {
    expect(readableTextOn('#1A73E8')).toBe('#ffffff'); // light theme primary (4.5:1 with white)
    expect(readableTextOn('#0000FF')).toBe('#ffffff'); // high contrast primary
    expect(readableTextOn('#8AB4F8')).toBe('#000000'); // dark theme primary is light
    expect(readableTextOn('#FCC934')).toBe('#000000'); // dark theme warning
    expect(readableTextOn('#FF6D00')).toBe('#000000'); // kids theme orange: white would be only ~2.9:1
  });

  it('accepts colours without # and in any case; unparsable input falls back to a safe choice', () => {
    expect(readableTextOn('1a73e8')).toBe('#ffffff');
    expect(readableTextOn('#8ab4f8')).toBe('#000000');
    expect(['#ffffff', '#000000']).toContain(readableTextOn('not a colour'));
    expect(['#ffffff', '#000000']).toContain(readableTextOn(''));
  });

  it('every theme gets text colours on primary and warning with at least 4.5:1', () => {
    const luminance = (text: string): number => (text === '#ffffff' ? 1 : 0);
    for (const theme of ['light', 'dark', 'kids_vibrant', 'high_contrast'] as const) {
      const root = document.createElement('div');
      const config = structuredClone(effective);
      config.ui.theme = theme;
      applyTheme(root, config, false);
      for (const token of ['primary', 'warning'] as const) {
        const background = config.themes[theme][token];
        const text = root.style.getPropertyValue(`--tp-on-${token}`);
        expect(text, `${theme}/${token}`).toBe(readableTextOn(background));
        // Recompute the ratio independently from the chosen colour.
        const c = (shift: number): number => {
          const v = (parseInt(background.slice(1), 16) >> shift) & 0xff;
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        };
        const bgLum = 0.2126 * c(16) + 0.7152 * c(8) + 0.0722 * c(0);
        expect(ratio(bgLum, luminance(text)), `${theme}/${token}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

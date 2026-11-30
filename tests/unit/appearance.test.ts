// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { composeLayered, toEffective } from '../../src/domain/config/project-config';
import type { AccentSetting, EffectiveConfig, ThemeName } from '../../src/domain/config/types';
import {
  contrastRatio,
  ensureContrast,
  isHexColor,
  luminance,
  mix,
  readableTextOn,
} from '../../src/ui/shared/color';
import { ACCENT_PALETTES, accentSeed } from '../../src/ui/shared/palettes';
import { applyTheme } from '../../src/ui/shared/theme';
import { loadBundle } from './helpers';

const base = toEffective(composeLayered(loadBundle(), 'prod'));

function withAppearance(
  theme: ThemeName,
  patch: Partial<EffectiveConfig['pwa']['appearance']>,
): EffectiveConfig {
  return {
    ...base,
    ui: { ...base.ui, theme },
    pwa: { ...base.pwa, appearance: { ...base.pwa.appearance, ...patch } },
  };
}

describe('colour helpers', () => {
  it('recognises #RRGGBB only', () => {
    expect(isHexColor('#1a73E8')).toBe(true);
    for (const bad of ['1a73e8', '#fff', '#12345', '#GGGGGG', '', 'red']) {
      expect(isHexColor(bad), bad).toBe(false);
    }
  });

  it('computes WCAG luminance and contrast', () => {
    expect(luminance('#000000')).toBe(0);
    expect(luminance('#FFFFFF')).toBeCloseTo(1, 5);
    expect(luminance('not a colour')).toBe(0.18);
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contrastRatio('#777777', '#777777')).toBe(1);
  });

  it('mixes colours and leaves unusable input alone', () => {
    expect(mix('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(mix('#102030', '#FFFFFF', 0)).toBe('#102030');
    expect(mix('oops', '#FFFFFF', 0.5)).toBe('oops');
    expect(mix('#000000', 'oops', 0.5)).toBe('#000000');
  });

  it('keeps a colour that is good enough and darkens/lightens one that is not', () => {
    expect(ensureContrast('#0B7285', '#FFFFFF', 3)).toBe('#0B7285');
    const darker = ensureContrast('#FFD43B', '#FFFFFF', 3); // yellow on white is far below 3:1
    expect(contrastRatio(darker, '#FFFFFF')).toBeGreaterThanOrEqual(3);
    expect(luminance(darker)).toBeLessThan(luminance('#FFD43B'));
    const lighter = ensureContrast('#1B1B8F', '#141414', 3); // dark blue on a dark background
    expect(contrastRatio(lighter, '#141414')).toBeGreaterThanOrEqual(3);
    expect(luminance(lighter)).toBeGreaterThan(luminance('#1B1B8F'));
    expect(ensureContrast('nonsense', '#FFFFFF', 3)).toBe('nonsense');
  });

  it('picks white or black text, whichever reaches 4.5:1', () => {
    expect(readableTextOn('#0B3D91')).toBe('#ffffff');
    expect(readableTextOn('#FFD43B')).toBe('#000000');
  });
});

describe('accent seeds', () => {
  it('resolves theme, presets and custom colours', () => {
    expect(accentSeed('theme', '#112233')).toBeNull();
    expect(accentSeed('ocean', '#112233')).toBe(ACCENT_PALETTES.ocean);
    expect(accentSeed('custom', '#abcdef')).toBe('#ABCDEF');
    expect(accentSeed('custom', 'broken')).toBeNull();
  });
});

describe('applyTheme: accent, font size and readable font', () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement('div');
  });
  const css = (name: string) => root.style.getPropertyValue(name);

  it('keeps the theme colours by default', () => {
    applyTheme(root, withAppearance('light', {}), false);
    expect(css('--tp-primary')).toBe('#1A73E8');
    expect(css('--tp-surface')).toBe('#F8F9FA');
    expect(root.style.fontSize).toBe('');
    expect(root.style.fontFamily).toBe('');
  });

  it('guarantees readable buttons and visible accents for every preset in every theme', () => {
    const themes: ThemeName[] = ['light', 'dark', 'kids_vibrant', 'high_contrast'];
    const accents: AccentSetting[] = [
      ...(Object.keys(ACCENT_PALETTES) as AccentSetting[]),
      'custom',
    ];
    for (const theme of themes) {
      for (const accent of accents) {
        // the worst case for contrast: very light and very dark custom colours
        for (const custom of ['#FFE066', '#0A0A40', '#808080']) {
          applyTheme(root, withAppearance(theme, { accent, customAccent: custom }), false);
          const label = `${theme}/${accent}/${custom}`;
          const background = css('--tp-background');
          const primary = css('--tp-primary');
          expect(
            contrastRatio(primary, background),
            `${label} accent vs background`,
          ).toBeGreaterThanOrEqual(3);
          expect(
            contrastRatio(primary, css('--tp-on-primary')),
            `${label} button text`,
          ).toBeGreaterThanOrEqual(4.5);
          expect(
            contrastRatio(css('--tp-text-primary'), css('--tp-surface')),
            `${label} text on surface`,
          ).toBeGreaterThanOrEqual(7);
          expect(
            contrastRatio(css('--tp-text-secondary'), css('--tp-surface')),
            `${label} secondary text on surface`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('tints the surface faintly and uses the preset as the primary colour', () => {
    applyTheme(root, withAppearance('light', { accent: 'berry' }), false);
    expect(css('--tp-primary')).toBe(ACCENT_PALETTES.berry);
    expect(css('--tp-surface')).not.toBe('#F8F9FA');
    expect(contrastRatio(css('--tp-surface'), '#F8F9FA')).toBeLessThan(1.1);
  });

  it('never recolours the high-contrast theme', () => {
    applyTheme(root, withAppearance('high_contrast', { accent: 'sunset' }), false);
    expect(css('--tp-primary')).toBe('#0000FF');
    expect(css('--tp-surface')).toBe('#F0F0F0');
  });

  it('falls back to the theme colour for an unusable custom colour and resets cleanly', () => {
    applyTheme(root, withAppearance('light', { accent: 'custom', customAccent: 'broken' }), false);
    expect(css('--tp-primary')).toBe('#1A73E8');
    applyTheme(root, withAppearance('light', { accent: 'forest' }), false);
    applyTheme(root, withAppearance('light', { accent: 'theme' }), false);
    expect(css('--tp-primary')).toBe('#1A73E8');
    expect(css('--tp-surface')).toBe('#F8F9FA');
  });

  it('scales the text of the whole app', () => {
    applyTheme(root, withAppearance('light', { fontScale: 1.25 }), false);
    expect(root.style.fontSize).toBe('125%');
    applyTheme(root, withAppearance('light', { fontScale: 1 }), false);
    expect(root.style.fontSize).toBe('');
  });

  it('switches the readable font on and off', () => {
    applyTheme(root, withAppearance('light', { readableFont: true }), false);
    expect(root.style.fontFamily).toContain('Verdana');
    expect(root.style.letterSpacing).toBe('0.02em');
    expect(root.style.lineHeight).toBe('1.6');
    applyTheme(root, withAppearance('light', { readableFont: false }), false);
    expect(root.style.fontFamily).toBe('');
    expect(root.style.letterSpacing).toBe('');
    expect(root.style.lineHeight).toBe('');
  });
});

import type { EffectiveConfig, ThemeName, ThemeSetting } from '../../domain/config/types';
import { ensureContrast, mix, readableTextOn } from './color';
import { accentSeed } from './palettes';

export { readableTextOn };

const CSS_PREFIX = '--tp-';

/** Share of the accent that tints surfaces (cards): visible, but far from changing text contrast. */
const ACCENT_TINT = 0.06;

/** Wide, open letter shapes that ship with common systems (no font download, works offline). */
const READABLE_FONT = 'Verdana, Tahoma, "Segoe UI", "Trebuchet MS", sans-serif';

/** "textPrimary" -> "text-primary" */
function toKebab(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

export function resolveThemeName(setting: ThemeSetting, prefersDark: boolean): ThemeName {
  if (setting === 'system') return prefersDark ? 'dark' : 'light';
  return setting;
}

/**
 * Theme engine: writes the tokens from ui.themes.json + layout/simple-mode settings as
 * CSS variables. Called again on every config change (live update without restart).
 */
export function applyTheme(root: HTMLElement, config: EffectiveConfig, prefersDark: boolean): void {
  const themeName = resolveThemeName(config.ui.theme, prefersDark);
  const { tilePalette, ...colors } = config.themes[themeName];
  const set = (name: string, value: string): void => {
    root.style.setProperty(`${CSS_PREFIX}${name}`, value);
  };

  root.dataset['theme'] = themeName;
  root.dataset['animations'] = config.ui.animationsEnabled ? 'on' : 'off';

  for (const [token, value] of Object.entries(colors)) set(toKebab(token), value);

  const previousTiles = Number(root.dataset['tileCount'] ?? '0');
  for (let i = 0; i < previousTiles; i += 1) root.style.removeProperty(`${CSS_PREFIX}tile-${i}`);
  const tiles = tilePalette ?? [];
  tiles.forEach((color, i) => set(`tile-${i}`, color));
  root.dataset['tileCount'] = String(tiles.length);

  // Accent ("Farbwelt"): only the primary colour and a faint tint of the surfaces change. The seed is adapted
  // to the theme so that it keeps a contrast of at least 3:1 to the background (icons, outlines, large text);
  // the text on top of it is derived from the final colour (>= 4.5:1). The high-contrast theme is never tinted.
  const { appearance } = config.pwa;
  const seed =
    themeName === 'high_contrast' ? null : accentSeed(appearance.accent, appearance.customAccent);
  const primary = seed === null ? colors.primary : ensureContrast(seed, colors.background, 3);
  if (seed !== null) {
    set('primary', primary);
    set('surface', mix(colors.surface, primary, ACCENT_TINT));
  }

  set('on-primary', readableTextOn(primary));
  set('on-warning', readableTextOn(colors.warning));

  const { layout, ui } = config;
  set('touch-target-simple', `${ui.simple.minTouchTargetDp}px`);
  set('gap-simple', `${ui.simple.buttonGapDp}px`);
  set('button-scale', String(ui.simple.buttonSizeScale));
  set('touch-target-advanced', `${layout.advancedModeMinTouchTargetDp}px`);
  set('radius-simple', `${layout.borderRadiusSimpleDp}px`);
  set('radius-advanced', `${layout.borderRadiusAdvancedDp}px`);

  // Reading comfort: text size for the whole app (rem based) and an easier to read font.
  root.style.fontSize =
    appearance.fontScale === 1 ? '' : `${Math.round(appearance.fontScale * 100)}%`;
  if (appearance.readableFont) {
    root.style.fontFamily = READABLE_FONT;
    root.style.letterSpacing = '0.02em';
    root.style.lineHeight = '1.6';
  } else {
    root.style.removeProperty('font-family');
    root.style.removeProperty('letter-spacing');
    root.style.removeProperty('line-height');
  }
}

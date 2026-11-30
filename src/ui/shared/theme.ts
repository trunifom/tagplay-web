import type { EffectiveConfig, ThemeName, ThemeSetting } from '../../domain/config/types';

const CSS_PREFIX = '--tp-';

/** WCAG relative luminance of a #RRGGBB colour (0 = black, 1 = white); unparsable input counts as mid grey. */
function luminance(hex: string): number {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (match === null) return 0.18;
  const value = parseInt(match[1] as string, 16);
  const channel = (shift: number): number => {
    const c = ((value >> shift) & 0xff) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}

/**
 * Text colour that stays readable on `background` (WCAG AA, ratio >= 4.5): white where it is that readable,
 * otherwise black. Themes only define the background colours (primary, warning); this keeps button texts
 * accessible in every theme, including future ones, without extra tokens in the shared theme file.
 */
export function readableTextOn(background: string): '#ffffff' | '#000000' {
  const whiteRatio = 1.05 / (luminance(background) + 0.05);
  return whiteRatio >= 4.5 ? '#ffffff' : '#000000';
}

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

  set('on-primary', readableTextOn(colors.primary));
  set('on-warning', readableTextOn(colors.warning));

  const { layout, ui } = config;
  set('touch-target-simple', `${ui.simple.minTouchTargetDp}px`);
  set('gap-simple', `${ui.simple.buttonGapDp}px`);
  set('button-scale', String(ui.simple.buttonSizeScale));
  set('touch-target-advanced', `${layout.advancedModeMinTouchTargetDp}px`);
  set('radius-simple', `${layout.borderRadiusSimpleDp}px`);
  set('radius-advanced', `${layout.borderRadiusAdvancedDp}px`);
}

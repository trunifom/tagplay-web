import type { EffectiveConfig, ThemeName, ThemeSetting } from '../../domain/config/types';

const CSS_PREFIX = '--tp-';

/** "textPrimary" -> "text-primary" */
function toKebab(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

export function resolveThemeName(setting: ThemeSetting, prefersDark: boolean): ThemeName {
  if (setting === 'system') return prefersDark ? 'dark' : 'light';
  return setting;
}

/**
 * Theme-Engine: schreibt die Tokens aus ui.themes.json + Layout-/Simple-Mode-Einstellungen als
 * CSS-Variablen. Wird bei jeder Config-Aenderung erneut aufgerufen (Live-Update ohne Neustart).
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

  const { layout, ui } = config;
  set('touch-target-simple', `${ui.simple.minTouchTargetDp}px`);
  set('gap-simple', `${ui.simple.buttonGapDp}px`);
  set('button-scale', String(ui.simple.buttonSizeScale));
  set('touch-target-advanced', `${layout.advancedModeMinTouchTargetDp}px`);
  set('radius-simple', `${layout.borderRadiusSimpleDp}px`);
  set('radius-advanced', `${layout.borderRadiusAdvancedDp}px`);
}

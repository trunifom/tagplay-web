import type { AccentSetting } from '../../domain/config/types';
import { isHexColor } from './color';

/**
 * Accent presets of the web app (the "Farbwelt" in the settings). Each preset is only a seed colour: the theme
 * engine adapts it to the active theme so it always stays readable (see `applyTheme`). The shared themes in
 * config/ui.themes.json stay untouched, so tagplay-android is not affected.
 */
export const ACCENT_PALETTES: Readonly<Record<Exclude<AccentSetting, 'theme' | 'custom'>, string>> =
  {
    ocean: '#0B7285',
    forest: '#2F7D32',
    sunset: '#E8590C',
    berry: '#C2255C',
    slate: '#495057',
  };

/**
 * The seed colour of the accent setting: a preset, the user's own colour, or `null` when the theme's own
 * primary colour is used (also for an unusable custom colour).
 */
export function accentSeed(setting: AccentSetting, custom: string): string | null {
  if (setting === 'theme') return null;
  if (setting === 'custom') return isHexColor(custom) ? custom.toUpperCase() : null;
  return ACCENT_PALETTES[setting];
}

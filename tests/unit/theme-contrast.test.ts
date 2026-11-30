import { describe, expect, it } from 'vitest';
import { composeLayered, toEffective } from '../../src/domain/config/project-config';
import { loadBundle } from './helpers';

/**
 * WCAG AA guard for the colour themes (config/ui.themes.json): every text colour that is drawn on the page or
 * surface background must reach 4.5:1. A failing pair means a theme edit made something hard to read.
 */
const themes = toEffective(composeLayered(loadBundle(), 'prod')).themes;

function luminance(hex: string): number {
  const value = parseInt(hex.slice(1), 16);
  const channel = (shift: number): number => {
    const c = ((value >> shift) & 0xff) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
}

const ratio = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

const TEXT_TOKENS = ['textPrimary', 'textSecondary', 'error', 'success', 'warning'] as const;

describe('theme contrast (WCAG AA, 4.5:1)', () => {
  for (const [name, theme] of Object.entries(themes)) {
    for (const surface of ['background', 'surface'] as const) {
      for (const token of TEXT_TOKENS) {
        it(`${name}: ${token} on ${surface}`, () => {
          expect(ratio(theme[token], theme[surface])).toBeGreaterThanOrEqual(4.5);
        });
      }
    }
  }
});

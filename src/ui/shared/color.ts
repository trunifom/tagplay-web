/** Small colour helpers for the theme engine (all colours are `#RRGGBB`). Pure and free of the DOM. */

const HEX_PATTERN = /^#?([0-9a-f]{6})$/i;

/** True for a `#RRGGBB` colour (what the accent settings accept). */
export function isHexColor(value: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(value);
}

function parse(hex: string): [number, number, number] | null {
  const match = HEX_PATTERN.exec(hex.trim());
  if (match === null) return null;
  const value = parseInt(match[1] as string, 16);
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
}

function toHex(channels: readonly [number, number, number]): string {
  const part = (value: number): string =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, '0');
  return `#${part(channels[0])}${part(channels[1])}${part(channels[2])}`.toUpperCase();
}

/** WCAG relative luminance (0 = black, 1 = white); unparsable input counts as mid grey. */
export function luminance(hex: string): number {
  const rgb = parse(hex);
  if (rgb === null) return 0.18;
  const channel = (value: number): number => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

/** WCAG contrast ratio of two colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** `amount` (0-1) of `towards` mixed into `color`. Unparsable colours are returned unchanged. */
export function mix(color: string, towards: string, amount: number): string {
  const from = parse(color);
  const to = parse(towards);
  if (from === null || to === null) return color;
  return toHex([
    from[0] + (to[0] - from[0]) * amount,
    from[1] + (to[1] - from[1]) * amount,
    from[2] + (to[2] - from[2]) * amount,
  ]);
}

/**
 * Darkens `color` on a light background (or lightens it on a dark one) in small steps until its contrast
 * against `background` reaches `minRatio` (3 for icons, borders and large text, WCAG 1.4.11). The hue is
 * kept as long as possible; a colour that is already good enough is returned unchanged (normalised).
 */
export function ensureContrast(color: string, background: string, minRatio: number): string {
  const start = parse(color);
  if (start === null) return color;
  let result = toHex(start);
  const towards = luminance(background) > 0.5 ? '#000000' : '#FFFFFF';
  for (let step = 1; step <= 20 && contrastRatio(result, background) < minRatio; step += 1) {
    result = mix(color, towards, step * 0.05);
  }
  return result;
}

/**
 * Text colour that stays readable on `background` (WCAG AA, ratio >= 4.5): white where it is that readable,
 * otherwise black.
 */
export function readableTextOn(background: string): '#ffffff' | '#000000' {
  const whiteRatio = 1.05 / (luminance(background) + 0.05);
  return whiteRatio >= 4.5 ? '#ffffff' : '#000000';
}

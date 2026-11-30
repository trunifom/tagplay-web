/**
 * Minimal, dependency-free translation layer for the web app (German and English).
 *
 * Every text module declares its German source text and an English object of exactly the same shape through
 * `localized(de, en)`. The result behaves like the German object, but every property access reads from the
 * active language, so call sites (`T.save`, `T.saved(name)`, `T.types[type]`) need no change and the
 * compiler enforces that no English text is missing (see `Shape`). A language change takes effect after a
 * reload (the app reloads itself), so rendered text never mixes languages.
 */

import type { LanguageSetting } from '../../domain/config/types';

export type { LanguageSetting };

export type Language = Exclude<LanguageSetting, 'auto'>;

export const LANGUAGES: readonly Language[] = ['de', 'en'];

let active: Language = 'de';

/** The language texts are currently read in. */
export function getLanguage(): Language {
  return active;
}

/** Switches the language of all `localized` texts (used at start-up and by tests). */
export function setLanguage(language: Language): void {
  active = language;
}

/**
 * Resolves the setting to a language. "auto" follows the browser's preferred languages (the first one that
 * is German or English wins) and falls back to German, the language of the project.
 */
export function resolveLanguage(
  setting: LanguageSetting,
  browserLanguages: readonly string[],
): Language {
  if (setting !== 'auto') return setting;
  for (const tag of browserLanguages) {
    const base = tag.toLowerCase().split('-')[0];
    if (base === 'de') return 'de';
    if (base === 'en') return 'en';
  }
  return 'de';
}

/**
 * The type an English text object must have: the same keys as the German one, strings for strings and the
 * same call signature for functions (e.g. `(count: number) => string`).
 */
export type Shape<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => R
    : T extends readonly (infer U)[]
      ? readonly Shape<U>[]
      : { [K in keyof T]: Shape<T[K]> };

function isTable(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Returns an object that reads `de` or `en` depending on the active language. Nested objects are wrapped
 * lazily; functions and arrays are returned from the active side as they are. A key that is missing in the
 * English object at run time (only possible by bypassing the types) falls back to German.
 */
export function localized<T extends object>(de: T, en: Shape<T>): T {
  const english = en as unknown as Record<string, unknown>;
  const cache = new Map<string, unknown>();
  const pick = (key: string | symbol): unknown => {
    const source = active === 'en' ? english : (de as Record<string | symbol, unknown>);
    const fallback = (de as Record<string | symbol, unknown>)[key];
    const value = (source as Record<string | symbol, unknown>)[key] ?? fallback;
    if (typeof key === 'string' && isTable(fallback) && isTable(english[key])) {
      let child = cache.get(key);
      if (child === undefined) {
        child = localized(fallback, english[key] as never);
        cache.set(key, child);
      }
      return child;
    }
    return value;
  };
  return new Proxy(de, {
    get: (_target, key) => pick(key),
    has: (target, key) => key in target,
    ownKeys: (target) => Reflect.ownKeys(target),
    getOwnPropertyDescriptor: (target, key) => {
      const descriptor = Reflect.getOwnPropertyDescriptor(target, key);
      return descriptor === undefined
        ? undefined
        : { ...descriptor, value: pick(key), configurable: true, writable: false };
    },
  });
}

// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage } from '../../src/ui/shared/i18n';
import * as advancedTexts from '../../src/ui/advanced/texts';
import * as sharedStrings from '../../src/ui/shared/strings';
import * as simpleTexts from '../../src/ui/simple/texts';

/**
 * Every text object of the app must exist in both languages with the same shape (the compiler checks the keys;
 * this test checks the content): no empty text, no German left over in English, and (almost) nothing that is
 * just copied from German.
 */

afterEach(() => {
  setLanguage('de');
});

type Entry = [path: string, text: string];

const SAMPLE_ARGS: ReadonlyArray<readonly unknown[]> = [
  [3, 5, 'Example'],
  ['Example', 3, 5],
  [1, 1, 1],
  [0, 0, 0],
];

/** All texts of an object, functions called with sample arguments; an arbitrary but stable order. */
function collect(value: unknown, path: string, out: Entry[]): void {
  if (typeof value === 'string') {
    out.push([path, value]);
  } else if (typeof value === 'function') {
    for (const args of SAMPLE_ARGS) {
      try {
        const result: unknown = (value as (...a: unknown[]) => unknown)(...args);
        if (typeof result === 'string') {
          out.push([`${path}()`, result]);
          return;
        }
      } catch {
        // this argument set does not fit the function: try the next one
      }
    }
  } else if (Array.isArray(value)) {
    value.forEach((item: unknown, index) => {
      collect(item, `${path}[${index}]`, out);
    });
  } else if (typeof value === 'object' && value !== null) {
    for (const key of Object.keys(value)) {
      collect((value as Record<string, unknown>)[key], `${path}.${key}`, out);
    }
  }
}

function textsIn(modules: Record<string, unknown>[], language: 'de' | 'en'): Entry[] {
  setLanguage(language);
  const out: Entry[] = [];
  for (const module of modules) {
    for (const [name, value] of Object.entries(module)) {
      if (name.endsWith('_TEXT') || name === 'ERROR_MESSAGES') collect(value, name, out);
    }
  }
  return out;
}

const MODULES = [sharedStrings, advancedTexts, simpleTexts] as Record<string, unknown>[];

/** Texts that are legitimately the same in both languages (names, symbols, units, numbers). */
const SAME_IN_BOTH =
  /^(TagPlay|NFC|QR|YouTube|YouTube Music|YT Music|Web NFC|[\d\s%:./·•–—+\-−×→←↑↓…▶⏸⏹⏭⏮⚙]*|\p{Extended_Pictographic}+|OK|Status|Backup|Cover|Admin|Chrome|Android|Webhook|Standard|Info|Debug|Download|Player|Pause|Position|Start & Scan|Filter|Audio|Video|Playlist|Timer|Name|Name \(optional\)|Name [AZ]–[AZ]|Tag|Link|PIN|Simulator|Pink|Webhooks)$/u;

describe('all texts exist in German and English', () => {
  const de = textsIn(MODULES, 'de');
  const en = textsIn(MODULES, 'en');

  it('finds a plausible number of texts and the same set of keys in both languages', () => {
    expect(de.length).toBeGreaterThan(300);
    expect(en.map(([path]) => path)).toEqual(de.map(([path]) => path));
  });

  it('has no empty English text and no German leftovers (umlauts, ß)', () => {
    const problems = en
      .filter(([, text]) => text.trim() === '' || /[äöüÄÖÜß]/.test(text))
      .map(([path, text]) => `${path}: "${text}"`);
    expect(problems).toEqual([]);
  });

  it('has translated (almost) everything: identical texts are only names or symbols', () => {
    const deByPath = new Map(de);
    const copied = en
      .filter(([path, text]) => deByPath.get(path) === text && !SAME_IN_BOTH.test(text))
      .map(([path, text]) => `${path}: "${text}"`);
    expect(copied).toEqual([]);
  });
});

/** Calls every text function of the given object with every sample (singular, plural, zero) in `language`. */
function callAll(value: unknown, language: 'de' | 'en', results: string[]): void {
  if (typeof value === 'function') {
    for (const args of SAMPLE_ARGS) {
      try {
        const result: unknown = (value as (...a: unknown[]) => unknown)(...args);
        if (typeof result === 'string') results.push(result);
      } catch {
        // a sample that does not fit this function's parameter types
      }
    }
  } else if (typeof value === 'object' && value !== null) {
    for (const key of Object.keys(value)) {
      callAll((value as Record<string, unknown>)[key], language, results);
    }
  }
}

describe('text functions (plural forms)', () => {
  it('return non-empty strings for singular, plural and zero in both languages', () => {
    for (const language of ['de', 'en'] as const) {
      setLanguage(language);
      const results: string[] = [];
      for (const module of MODULES) {
        for (const [name, value] of Object.entries(module)) {
          if (name.endsWith('_TEXT') || name === 'ERROR_MESSAGES')
            callAll(value, language, results);
        }
      }
      expect(results.length).toBeGreaterThan(40);
      expect(results.filter((text) => text.trim() === '')).toEqual([]);
      if (language === 'en') expect(results.filter((text) => /[äöüÄÖÜß]/.test(text))).toEqual([]);
    }
  });
});

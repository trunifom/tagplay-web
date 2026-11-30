// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LanguageSetting } from '../../src/domain/config/types';
import { getLanguage, localized, resolveLanguage, setLanguage } from '../../src/ui/shared/i18n';
import { LANGUAGE_MIRROR_KEY, writeLanguageMirror } from '../../src/ui/shared/language-boot';
import { startLanguageSync } from '../../src/ui/shared/language-sync';

afterEach(() => {
  setLanguage('de');
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('resolveLanguage', () => {
  it('passes explicit languages through', () => {
    expect(resolveLanguage('de', ['en-US'])).toBe('de');
    expect(resolveLanguage('en', ['de-CH'])).toBe('en');
  });
  it('follows the first supported browser language when set to auto', () => {
    expect(resolveLanguage('auto', ['de-CH', 'en'])).toBe('de');
    expect(resolveLanguage('auto', ['fr-FR', 'en-GB', 'de'])).toBe('en');
    expect(resolveLanguage('auto', ['EN'])).toBe('en');
  });
  it('falls back to German for unknown or no languages', () => {
    expect(resolveLanguage('auto', ['fr-FR', 'it'])).toBe('de');
    expect(resolveLanguage('auto', [])).toBe('de');
  });
});

describe('localized', () => {
  const T = localized(
    {
      save: 'Speichern',
      saved: (name: string): string => `„${name}“ gespeichert`,
      types: { a: 'Eins', b: 'Zwei' },
      list: ['x'] as readonly string[],
    },
    {
      save: 'Save',
      saved: (name: string): string => `"${name}" saved`,
      types: { a: 'One', b: 'Two' },
      list: ['y'],
    },
  );

  it('reads German by default and English after switching, for strings, functions and nested objects', () => {
    expect(T.save).toBe('Speichern');
    expect(T.saved('A')).toBe('„A“ gespeichert');
    expect(T.types.a).toBe('Eins');
    setLanguage('en');
    expect(T.save).toBe('Save');
    expect(T.saved('A')).toBe('"A" saved');
    expect(T.types.a).toBe('One');
    expect(T.list).toEqual(['y']);
    setLanguage('de');
    expect(T.types.b).toBe('Zwei'); // switching back works too
  });

  it('behaves like a plain object for keys, spreading and "in"', () => {
    setLanguage('en');
    expect(Object.keys(T)).toEqual(['save', 'saved', 'types', 'list']);
    expect(Object.keys(T.types)).toEqual(['a', 'b']);
    expect({ ...T.types }).toEqual({ a: 'One', b: 'Two' });
    expect('save' in T).toBe(true);
    expect('missing' in T).toBe(false);
    expect((T as Record<string, unknown>)['missing']).toBeUndefined();
  });

  it('falls back to German for a key that is missing in English at run time', () => {
    const broken = localized({ a: 'Ja', b: 'Nein' }, { a: 'Yes' } as never);
    setLanguage('en');
    expect(broken.a).toBe('Yes');
    expect(broken.b).toBe('Nein');
  });
});

describe('startLanguageSync', () => {
  let setting: LanguageSetting;
  let listener: () => void;
  const reload = vi.fn();
  const doc = { documentElement: { lang: '' } };
  const start = (languages: readonly string[] = ['de-CH']) =>
    startLanguageSync({
      getSetting: () => setting,
      subscribe: (l) => {
        listener = l;
      },
      doc,
      languages,
      reload,
    });

  beforeEach(() => {
    setting = 'de';
    reload.mockReset();
    doc.documentElement.lang = '';
  });

  it('activates the configured language at start without reloading and mirrors it', () => {
    setting = 'en';
    start();
    expect(getLanguage()).toBe('en');
    expect(doc.documentElement.lang).toBe('en');
    expect(localStorage.getItem(LANGUAGE_MIRROR_KEY)).toBe('en');
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads once when the user changes the language while the app runs', () => {
    start();
    listener();
    expect(reload).not.toHaveBeenCalled(); // unchanged
    setting = 'en';
    listener();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(LANGUAGE_MIRROR_KEY)).toBe('en'); // the reload starts in English
  });

  it('resolves "auto" from the browser languages', () => {
    setting = 'auto';
    start(['en-GB']);
    expect(getLanguage()).toBe('en');
  });

  it('survives a browser that refuses to store the mirror (no reload loop)', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(writeLanguageMirror('en')).toBe(false);
    setting = 'en';
    start();
    expect(getLanguage()).toBe('en');
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('language mirror', () => {
  it('can be cleared and survives blocked storage', async () => {
    const { clearLanguageMirror } = await import('../../src/ui/shared/language-boot');
    writeLanguageMirror('en');
    expect(localStorage.getItem(LANGUAGE_MIRROR_KEY)).toBe('en');
    clearLanguageMirror();
    expect(localStorage.getItem(LANGUAGE_MIRROR_KEY)).toBeNull();
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => {
      clearLanguageMirror();
    }).not.toThrow();
  });
});

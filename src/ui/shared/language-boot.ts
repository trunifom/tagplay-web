import { resolveLanguage, setLanguage } from './i18n';
import type { LanguageSetting } from './i18n';

/** Browser-side mirror of `pwa.language`, readable synchronously before the configuration is loaded. */
export const LANGUAGE_MIRROR_KEY = 'tagplay.language';

const SETTINGS: readonly string[] = ['auto', 'de', 'en'];

/** Reads the mirrored setting; storage that is blocked or empty simply means "no mirror yet" (German). */
function readMirror(): LanguageSetting | null {
  try {
    const stored = localStorage.getItem(LANGUAGE_MIRROR_KEY);
    return stored !== null && SETTINGS.includes(stored) ? (stored as LanguageSetting) : null;
  } catch {
    // localStorage can be blocked (private mode, site data off): the configuration decides a moment later.
    return null;
  }
}

/** Remembers the setting for the next start; returns false when the browser refuses to store it. */
export function writeLanguageMirror(setting: LanguageSetting): boolean {
  try {
    localStorage.setItem(LANGUAGE_MIRROR_KEY, setting);
    return true;
  } catch {
    // Not fatal: the language then follows the configuration after it has loaded.
    return false;
  }
}

/** Forgets the mirror (after all local data was erased). */
export function clearLanguageMirror(): void {
  try {
    localStorage.removeItem(LANGUAGE_MIRROR_KEY);
  } catch {
    // Blocked storage has no mirror to forget.
  }
}

/**
 * Sets the language as early as possible (this module is the first import of main.ts), so that no module
 * reads a text in the wrong language while it is being set up. Without a mirror German stays active.
 */
const mirrored = readMirror();
if (mirrored !== null) setLanguage(resolveLanguage(mirrored, navigator.languages));

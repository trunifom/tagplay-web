import type { LanguageSetting } from '../../domain/config/types';
import { getLanguage, resolveLanguage, setLanguage } from './i18n';
import { writeLanguageMirror } from './language-boot';

export interface LanguageSyncDeps {
  /** The live value of `pwa.language`. */
  getSetting: () => LanguageSetting;
  /** Registers a listener for configuration changes. */
  subscribe: (listener: () => void) => void;
  /** The document whose `lang` attribute follows the language. */
  doc: { documentElement: { lang: string } };
  /** `navigator.languages`. */
  languages: readonly string[];
  /** Reloads the page (called when the user changes the language while the app runs). */
  reload: () => void;
}

/**
 * Keeps the interface language in line with `pwa.language`:
 * - at start-up the configured language is activated (the boot module may only know a stale mirror);
 * - when the user changes the setting later, the page reloads once, so that every rendered text and every
 *   module that read a text earlier picks up the new language (no half translated screens).
 * The setting is mirrored to localStorage so the next start knows the language before the configuration
 * has loaded. If the mirror cannot be written the start-up path above still gets the language right, so a
 * blocked storage never causes a reload loop.
 */
export function startLanguageSync(deps: LanguageSyncDeps): void {
  const apply = (live: boolean): void => {
    const setting = deps.getSetting();
    const wanted = resolveLanguage(setting, deps.languages);
    writeLanguageMirror(setting);
    deps.doc.documentElement.lang = wanted;
    if (wanted === getLanguage()) return;
    if (live) deps.reload();
    else setLanguage(wanted);
  };
  apply(false);
  deps.subscribe(() => {
    apply(true);
  });
}

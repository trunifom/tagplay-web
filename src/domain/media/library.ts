import { extensionOf } from './path';

export type MediaKind = 'audio' | 'video';

/** Live settings (pwa.media.*). */
export interface MediaTypeSettings {
  audioExtensions: readonly string[];
  videoExtensions: readonly string[];
}

/**
 * Decides whether a file is audio or video. The configured extension lists win; only files with an
 * unknown extension fall back to their MIME type. Everything else (images, text, ...) returns null.
 */
export function classifyFile(
  fileName: string,
  mimeType: string,
  settings: MediaTypeSettings,
): MediaKind | null {
  const extension = extensionOf(fileName);
  if (settings.audioExtensions.includes(extension)) return 'audio';
  if (settings.videoExtensions.includes(extension)) return 'video';
  if (extension !== '' && (mimeType.startsWith('audio/') || mimeType.startsWith('video/'))) {
    return mimeType.startsWith('audio/') ? 'audio' : 'video';
  }
  return null;
}

export type SortMode = 'name' | 'name_desc';

/** Case-insensitive "natural" order: "Folge 2" sorts before "Folge 10". */
const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });

/**
 * Sorts by `name` (natural order). `sortMode` comes from stored actions and may be anything a backup
 * contains, so unknown values fall back to ascending. Returns a new array.
 */
export function sortByName<T extends { name: string }>(items: readonly T[], sortMode: string): T[] {
  const direction = sortMode === 'name_desc' ? -1 : 1;
  return [...items].sort((a, b) => direction * collator.compare(a.name, b.name));
}

/** Fisher-Yates shuffle on a copy. `random` returns [0, 1) and is injectable for deterministic tests. */
export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
  }
  return copy;
}

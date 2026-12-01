import { SETTINGS_CATALOG } from './catalog';
import type { SettingEntry } from './catalog';

/**
 * How the settings are ARRANGED in the settings tab: groups, their order, which are shown at first and which
 * entries are hidden. This is the one file to edit to rearrange the screen - no UI code has to change:
 *
 * - order: the order of `groups` and of `entries` inside a group is the order on screen;
 * - `open`: the group is expanded at first (only one group stays open at a time while browsing);
 * - `level: 'expert'`: the group lives in the collapsed "For advanced users" area;
 * - `hidden`: catalogue paths that are not offered at all (they keep their default and stay searchable by
 *   nobody); `validateLayout` and its unit test make sure every catalogue entry is placed exactly once.
 *
 * What a setting IS (label, help, limits) stays in `catalog.ts`; reset areas (`CATEGORIES`) are separate.
 * Pure data and functions, no I/O.
 */

export type LayoutLevel = 'main' | 'expert';

export interface LayoutGroup {
  /** Stable id (also the key of the English texts in `catalog-texts.ts`). */
  id: string;
  level: LayoutLevel;
  /** German title and one-line description (English: `GROUP_EN`). */
  title: string;
  description: string;
  /** Expanded when the tab is opened. */
  open?: boolean;
  /** Catalogue paths, in display order. */
  entries: readonly string[];
}

export interface SettingsLayout {
  groups: readonly LayoutGroup[];
  /** Catalogue paths that are not shown. */
  hidden: readonly string[];
}

export const SETTINGS_LAYOUT: SettingsLayout = {
  groups: [
    {
      id: 'playback',
      level: 'main',
      title: 'Wiedergabe',
      description: 'Wiederholen, Zufall, erneut scannen, Fortsetzen und Schlummer-Timer.',
      open: true,
      entries: [
        'pwa.media.repeatMode',
        'pwa.media.shuffle',
        'nfc.sameTagPolicy',
        'nfc.pauseOnTagRemoved',
        'media.resumePlaybackDefault',
        'media.seekStepSeconds',
        'media.defaultSleepTimerMin',
        'media.sleepTimerFinishTrack',
        'pwa.modifiers.sleepTimerPresetsMin',
        'pwa.media.defaultSortMode',
        'pwa.tagEditor.showRemoveBehavior',
      ],
    },
    {
      id: 'scanning',
      level: 'main',
      title: 'Tags & Scannen',
      description: 'Wie Tags erkannt werden und welche Rückmeldung es gibt.',
      entries: [
        'nfc.debounceMs',
        'nfc.vibrateOnScan',
        'nfc.feedbackSoundProfile',
        'nfc.rejectRandomUid08',
        'pwa.share.enabled',
      ],
    },
    {
      id: 'appearance',
      level: 'main',
      title: 'Aussehen & Sprache',
      description: 'Farben, Schriftgröße, Sprache und Bewegungen.',
      entries: [
        'ui.theme',
        'pwa.language',
        'pwa.appearance.accent',
        'pwa.appearance.customAccent',
        'pwa.appearance.fontScale',
        'pwa.appearance.readableFont',
        'ui.animationsEnabled',
      ],
    },
    {
      id: 'kids_view',
      level: 'main',
      title: 'Kinderansicht',
      description: 'Größe und Anordnung der Kacheln und die Rückmeldung für Kinder.',
      entries: [
        'ui.simple.buttonSizeScale',
        'ui.simple.minTouchTargetDp',
        'ui.simple.buttonGapDp',
        'ui.simple.gridColumns',
        'ui.simple.showTrackTitles',
        'ui.simple.showCoverArt',
        'pwa.simple.feedbackDurationMs',
        'pwa.simple.vibrationMs',
        'pwa.simple.maxTiles',
      ],
    },
    {
      id: 'kids_safety',
      level: 'main',
      title: 'Spielzeit & Ruhezeit',
      description: 'Tageslimit und Ruhezeit für den Kindermodus.',
      entries: [
        'pwa.kidsSafety.dailyLimitMinutes',
        'pwa.kidsSafety.quietHoursEnabled',
        'pwa.kidsSafety.quietStartHour',
        'pwa.kidsSafety.quietEndHour',
      ],
    },
    {
      id: 'youtube',
      level: 'main',
      title: 'YouTube',
      description: 'Wie YouTube-Tags erscheinen und ob Titel nachgeladen werden.',
      entries: [
        'media.youtubeOpenMode',
        'pwa.youtube.playerMode',
        'pwa.youtube.autoOpenBrowser',
        'media.fetchOEmbedMetadata',
        'pwa.covers.youtubeThumbnails',
      ],
    },
    {
      id: 'library',
      level: 'main',
      title: 'Bibliothek & Cover',
      description: 'Sortierung der Bibliothek und Cover-Bilder.',
      entries: [
        'pwa.library.defaultSort',
        'pwa.library.pageSize',
        'pwa.covers.maxEdgePx',
        'pwa.covers.jpegQuality',
        'pwa.covers.autoFromFolder',
      ],
    },
    {
      id: 'data',
      level: 'main',
      title: 'Daten & Backup',
      description: 'Verlauf, Backup-Erinnerung und Import.',
      entries: [
        'storage.historyMaxEntries',
        'storage.recordUnknownTagsInHistory',
        'pwa.history.pageSize',
        'storage.backupReminderDays',
        'pwa.backup.defaultImportMode',
        'pwa.backup.confirmDestructiveImport',
        'storage.autoRelinkStrategy',
      ],
    },
    {
      id: 'x_media',
      level: 'expert',
      title: 'Medien-Technik',
      description: 'Ordner-Suche, Zwischenspeicher und Positionsspeicherung.',
      entries: [
        'media.resumeSaveIntervalSec',
        'media.pauseOnHeadsetUnplug',
        'pwa.media.folderScanMaxDepth',
        'pwa.media.folderScanMaxFiles',
        'pwa.media.positionStateMinDurationSec',
        'pwa.media.opfsCacheEnabled',
        'pwa.media.opfsCacheMaxFileMb',
        'storage.pwaOpfsCacheLimitMb',
      ],
    },
    {
      id: 'x_youtube',
      level: 'expert',
      title: 'YouTube-Technik',
      description: 'Player-Größe, Datenschutz-Modus und Ersatzwege.',
      entries: [
        'features.enableEmbeddedYouTubePlayer',
        'pwa.youtube.useIntentLinks',
        'pwa.youtube.openInBrowserFallback',
        'pwa.youtube.embedWidthPx',
        'pwa.youtube.embedHeightPx',
        'pwa.youtube.embedAutoplay',
        'pwa.youtube.embedPrivacyMode',
        'pwa.youtube.oembedTimeoutMs',
      ],
    },
    {
      id: 'x_storage',
      level: 'expert',
      title: 'Speicher-Technik',
      description: 'Dauerhafter Speicher, Warnschwelle und Importgrenzen.',
      entries: [
        'pwa.storage.requestPersistentStorage',
        'pwa.storage.quotaWarnPercent',
        'pwa.backup.maxImportFileMb',
        'pwa.backup.undoMaxMb',
      ],
    },
    {
      id: 'x_security',
      level: 'expert',
      title: 'Sicherheit',
      description: 'Webhooks, Admin-Tag und Elternsperre.',
      entries: [
        'features.enableWebhooks',
        'features.enableAdminTag',
        'pwa.webhooks.allowedHosts',
        'pwa.webhooks.confirmBeforeSend',
        'pwa.webhooks.maxTimeoutMs',
        'pwa.webhooks.allowInKidsMode',
        'pwa.parental.holdDurationMs',
        'pwa.parental.maxFailedAttempts',
        'pwa.parental.lockoutSeconds',
        'pwa.parental.mathMaxOperand',
        'pwa.parental.unlockSessionMinutes',
        'pwa.parental.pinHashIterations',
      ],
    },
    {
      id: 'x_input',
      level: 'expert',
      title: 'Eingabe & Funktionen',
      description: 'QR-Ersatz, Tag-Simulator und optionale Funktionen.',
      entries: [
        'nfc.presenceCheckDelayMs',
        'features.enableQrFallback',
        'features.enableTagSimulator',
        'features.enableModificationCards',
        'pwa.input.qrScanIntervalMs',
        'pwa.input.simulatorRemoveDelayMs',
        'pwa.input.simulatorDoubleTapGapMs',
      ],
    },
    {
      id: 'x_debug',
      level: 'expert',
      title: 'Diagnose',
      description: 'Protokoll und Tag-Inspektor für die Fehlersuche.',
      entries: ['debug.logLevel', 'debug.showTagInspector', 'features.enableDiagnosticLogExport'],
    },
  ],
  hidden: [],
};

/** A group with its entries resolved from the catalogue (hidden and unknown paths are left out). */
export interface ResolvedGroup extends Omit<LayoutGroup, 'entries'> {
  entries: SettingEntry[];
}

/** Resolves the layout against the catalogue, in layout order. Groups that end up empty are dropped. */
export function resolveLayout(
  layout: SettingsLayout = SETTINGS_LAYOUT,
  catalog: readonly SettingEntry[] = SETTINGS_CATALOG,
): ResolvedGroup[] {
  const byPath = new Map(catalog.map((entry) => [entry.path, entry]));
  const hidden = new Set(layout.hidden);
  const resolved: ResolvedGroup[] = [];
  for (const group of layout.groups) {
    const entries = group.entries
      .filter((path) => !hidden.has(path))
      .map((path) => byPath.get(path))
      .filter((entry): entry is SettingEntry => entry !== undefined);
    if (entries.length > 0) resolved.push({ ...group, entries });
  }
  return resolved;
}

/**
 * Checks a layout against the catalogue and returns human-readable problems (empty = fine): unknown paths,
 * paths placed twice, catalogue entries that are neither placed nor hidden, duplicate group ids.
 */
export function validateLayout(
  layout: SettingsLayout = SETTINGS_LAYOUT,
  catalog: readonly SettingEntry[] = SETTINGS_CATALOG,
): string[] {
  const problems: string[] = [];
  const known = new Set(catalog.map((entry) => entry.path));
  const placed = new Map<string, string>();
  const ids = new Set<string>();
  for (const group of layout.groups) {
    if (ids.has(group.id)) problems.push(`duplicate group id: ${group.id}`);
    ids.add(group.id);
    for (const path of group.entries) {
      if (!known.has(path)) problems.push(`unknown path in ${group.id}: ${path}`);
      const before = placed.get(path);
      if (before !== undefined) problems.push(`placed twice: ${path} (${before}, ${group.id})`);
      placed.set(path, group.id);
    }
  }
  for (const path of layout.hidden) {
    if (!known.has(path)) problems.push(`unknown hidden path: ${path}`);
    if (placed.has(path)) problems.push(`hidden and placed: ${path}`);
  }
  const hidden = new Set(layout.hidden);
  for (const path of known) {
    if (!placed.has(path) && !hidden.has(path)) problems.push(`not placed: ${path}`);
  }
  return problems;
}

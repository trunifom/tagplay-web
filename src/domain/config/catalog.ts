import type { JsonValue } from '../json';

/**
 * Catalogue of the settings the GUI offers (Pflichtenheft 6.2). It only describes *how* a setting is edited
 * (label, help text, control and bounds); the values, defaults and validation stay in the config engine.
 * A unit test checks that every entry exists in the defaults, has the matching type and that its bounds
 * agree with the constraints, so the catalogue cannot silently drift.
 *
 * Not listed on purpose: `ui.mode` and `kids.parentalGateType` / `kids.pinHash` (the "Kindersicherung" card
 * handles them with extra safety rules), `kids.*` flags (same card) and code-only groups (themes, layout,
 * nfcProfiles).
 */
export type CategoryId = 'design' | 'nfc' | 'media' | 'storage' | 'experts' | 'web';

export interface Choice {
  value: JsonValue;
  label: string;
}

export type Control =
  | { kind: 'boolean' }
  | { kind: 'choice'; options: readonly Choice[] }
  | { kind: 'number'; min: number; max: number; step: number; integer: boolean; unit?: string }
  /** A list of whole numbers, edited as comma separated text (e.g. sleep timer presets in minutes). */
  | { kind: 'intList'; min: number; max: number; unit?: string }
  /** A list of lower-case host names, edited as comma separated text; an empty list is allowed. */
  | { kind: 'hostList'; example: string }
  /** A colour as `#RRGGBB`, edited with the browser's colour picker. */
  | { kind: 'color' };

export interface SettingEntry {
  /** Dot path in the effective configuration, e.g. `nfc.debounceMs`. */
  path: string;
  category: CategoryId;
  label: string;
  help: string;
  control: Control;
}

export interface CategoryInfo {
  id: CategoryId;
  title: string;
  description: string;
  /** Config roots that "reset this category" clears (a prefix per root, e.g. `nfc`, `pwa.youtube`). */
  resetPaths: readonly string[];
  /** Experts-only area: collapsed by default. */
  expert?: boolean;
}

export const CATEGORIES: readonly CategoryInfo[] = [
  {
    id: 'design',
    title: 'Design & Bedienung',
    description: 'Farben, Größe der Tasten und Aussehen der Kinderansicht.',
    resetPaths: ['ui.theme', 'ui.animationsEnabled', 'ui.simple', 'pwa.appearance', 'pwa.language'],
  },
  {
    id: 'nfc',
    title: 'NFC-Verhalten',
    description: 'Wie Tags erkannt werden und welche Rückmeldung es gibt.',
    resetPaths: ['nfc'],
  },
  {
    id: 'media',
    title: 'Medien & Wiedergabe',
    description: 'Fortsetzen, Springen, Schlummer-Timer und YouTube.',
    resetPaths: ['media'],
  },
  {
    id: 'storage',
    title: 'Speicher, Verlauf & Backup',
    description: 'Wie viel gespeichert wird und wann an ein Backup erinnert wird.',
    resetPaths: ['storage'],
  },
  {
    id: 'experts',
    title: 'Funktionen & Diagnose',
    description: 'Schalter für optionale Funktionen und die Fehlersuche.',
    resetPaths: ['features', 'debug'],
    expert: true,
  },
  {
    id: 'web',
    title: 'Web-App (nur dieser Prototyp)',
    description: 'Einstellungen der Web-App. Sie gehören nicht zum Backup für die Android-App.',
    // Every web-only root except 'pwa.appearance', which is reset with the design category.
    resetPaths: ['pwa.storage', 'pwa.backup', 'pwa.history', 'pwa.diagnostics', 'pwa.input', 'pwa.media', 'pwa.youtube', 'pwa.tagEditor', 'pwa.library', 'pwa.covers', 'pwa.modifiers', 'pwa.share', 'pwa.kidsSafety', 'pwa.webhooks', 'pwa.parental', 'pwa.simple'],
    expert: true,
  },
];

const bool = (): Control => ({ kind: 'boolean' });
const int = (min: number, max: number, unit?: string, step = 1): Control => ({
  kind: 'number',
  min,
  max,
  step,
  integer: true,
  ...(unit === undefined ? {} : { unit }),
});
const num = (min: number, max: number, step: number): Control => ({
  kind: 'number',
  min,
  max,
  step,
  integer: false,
});
const choice = (...options: Array<[JsonValue, string]>): Control => ({
  kind: 'choice',
  options: options.map(([value, label]) => ({ value, label })),
});

export const SETTINGS_CATALOG: readonly SettingEntry[] = [
  // --- Design & Bedienung ------------------------------------------------------------------------------
  {
    path: 'ui.theme',
    category: 'design',
    label: 'Farbschema',
    help: 'System folgt dem Handy. „Kinder bunt“ und „Hoher Kontrast“ sind feste Schemata.',
    control: choice(
      ['system', 'Wie das Handy'],
      ['light', 'Hell'],
      ['dark', 'Dunkel'],
      ['kids_vibrant', 'Kinder bunt'],
      ['high_contrast', 'Hoher Kontrast'],
    ),
  },
  {
    path: 'pwa.language',
    category: 'design',
    label: 'Sprache / Language',
    help: 'Sprache der Oberfläche. Die App lädt sich nach dem Wechsel neu.',
    control: choice(['auto', 'Automatisch (Browser)'], ['de', 'Deutsch'], ['en', 'English']),
  },
  {
    path: 'pwa.appearance.accent',
    category: 'design',
    label: 'Farbwelt',
    help: 'Färbt Knöpfe und Akzente. Die Farbe wird automatisch so angepasst, dass Texte gut lesbar bleiben; „Hoher Kontrast“ bleibt unverändert.',
    control: choice(
      ['theme', 'Wie das Farbschema'],
      ['ocean', 'Meer'],
      ['forest', 'Wald'],
      ['sunset', 'Sonnenuntergang'],
      ['berry', 'Beere'],
      ['slate', 'Schiefer'],
      ['custom', 'Eigene Farbe'],
    ),
  },
  {
    path: 'pwa.appearance.customAccent',
    category: 'design',
    label: 'Eigene Farbe',
    help: 'Wird verwendet, wenn „Farbwelt“ auf „Eigene Farbe“ steht.',
    control: { kind: 'color' },
  },
  {
    path: 'pwa.appearance.fontScale',
    category: 'design',
    label: 'Schriftgröße',
    help: 'Vergrößert oder verkleinert alle Texte der App (1 = normal, 1,25 = 25 % größer).',
    control: num(0.85, 1.5, 0.05),
  },
  {
    path: 'pwa.appearance.readableFont',
    category: 'design',
    label: 'Gut lesbare Schrift',
    help: 'Breite, offene Buchstaben mit mehr Abstand; hilft z. B. bei Leseschwäche.',
    control: bool(),
  },
  {
    path: 'ui.animationsEnabled',
    category: 'design',
    label: 'Animationen',
    help: 'Schaltet Bewegungen und Übergänge ein oder aus.',
    control: bool(),
  },
  {
    path: 'ui.simple.buttonSizeScale',
    category: 'design',
    label: 'Tastengröße im Kindermodus',
    help: 'Faktor für die Größe der Kinder-Tasten (1,0 bis 1,5).',
    control: num(1, 1.5, 0.1),
  },
  {
    path: 'ui.simple.minTouchTargetDp',
    category: 'design',
    label: 'Mindest-Tippfläche (Kindermodus)',
    help: 'Kleinste Größe einer Taste. Empfohlen: 64 bis 80.',
    control: int(64, 120, 'dp'),
  },
  {
    path: 'ui.simple.buttonGapDp',
    category: 'design',
    label: 'Abstand zwischen Tasten (Kindermodus)',
    help: 'Mindestens 12, damit Kinderfinger nicht danebentippen.',
    control: int(12, 48, 'dp'),
  },
  {
    path: 'ui.simple.gridColumns',
    category: 'design',
    label: 'Spalten der Kacheln',
    help: 'Wie viele Kacheln nebeneinander stehen.',
    control: choice([2, '2 Spalten'], [3, '3 Spalten']),
  },
  {
    path: 'ui.simple.showTrackTitles',
    category: 'design',
    label: 'Titel im Kindermodus anzeigen',
    help: 'Aus = nur Symbole und Bilder (kein Lesen nötig).',
    control: bool(),
  },
  {
    path: 'ui.simple.showCoverArt',
    category: 'design',
    label: 'Cover im Kindermodus anzeigen',
    help: 'Zeigt Cover-Bilder, sobald welche vorhanden sind.',
    control: bool(),
  },

  // --- NFC ---------------------------------------------------------------------------------------------
  {
    path: 'nfc.debounceMs',
    category: 'nfc',
    label: 'Entprellzeit',
    help: 'So lange werden wiederholte Lesungen desselben Tags ignoriert (500 bis 5000 ms).',
    control: int(500, 5000, 'ms', 100),
  },
  {
    path: 'nfc.sameTagPolicy',
    category: 'nfc',
    label: 'Derselbe Tag nochmal',
    help: 'Was passiert, wenn der Tag erneut aufgelegt wird.',
    control: choice(
      ['toggle_pause', 'Pause / Weiter'],
      ['restart', 'Neu starten'],
      ['ignore', 'Ignorieren'],
    ),
  },
  {
    path: 'nfc.pauseOnTagRemoved',
    category: 'nfc',
    label: 'Pause beim Entfernen des Tags',
    help: 'Pausiert, wenn der Tag das Gerät verlässt (nur wo der Browser das meldet).',
    control: bool(),
  },
  {
    path: 'nfc.presenceCheckDelayMs',
    category: 'nfc',
    label: 'Verzögerung der Anwesenheitsprüfung',
    help: 'Wartezeit, bevor ein Tag als entfernt gilt.',
    control: int(0, 5000, 'ms', 50),
  },
  {
    path: 'nfc.vibrateOnScan',
    category: 'nfc',
    label: 'Vibration beim Scan',
    help: 'Kurze Vibration als Rückmeldung (wo das Gerät es erlaubt).',
    control: bool(),
  },
  {
    path: 'nfc.feedbackSoundProfile',
    category: 'nfc',
    label: 'Ton beim Scan',
    help: 'Sanfter oder verspielter Ton; „Aus“ schaltet ihn ab.',
    control: choice(['gentle', 'Sanft'], ['playful', 'Verspielt'], ['off', 'Aus']),
  },
  {
    path: 'nfc.rejectRandomUid08',
    category: 'nfc',
    label: 'Zufalls-UID (08) blockieren',
    help: 'Blockiert Karten mit wechselnder Nummer (z. B. Bankkarten). Dringend empfohlen.',
    control: bool(),
  },

  // --- Medien ------------------------------------------------------------------------------------------
  {
    path: 'media.resumePlaybackDefault',
    category: 'media',
    label: 'Wiedergabe fortsetzen',
    help: 'Neue Zuordnungen merken sich standardmäßig die Position.',
    control: bool(),
  },
  {
    path: 'media.resumeSaveIntervalSec',
    category: 'media',
    label: 'Position speichern alle',
    help: 'Wie oft die Position während des Abspielens gespeichert wird.',
    control: int(1, 120, 's'),
  },
  {
    path: 'media.seekStepSeconds',
    category: 'media',
    label: 'Sprungweite',
    help: 'Schrittgröße der Vor- und Zurück-Tasten.',
    control: int(1, 120, 's'),
  },
  {
    path: 'media.pauseOnHeadsetUnplug',
    category: 'media',
    label: 'Pause beim Abziehen des Kopfhörers',
    help: 'Im Web ohne Wirkung (Plattformverhalten), wichtig für die Android-App.',
    control: bool(),
  },
  {
    path: 'media.defaultSleepTimerMin',
    category: 'media',
    label: 'Standard-Schlummer-Timer',
    help: 'Dauer, wenn eine Karte keine eigene Dauer nennt.',
    control: int(1, 1440, 'min'),
  },
  {
    path: 'media.sleepTimerFinishTrack',
    category: 'media',
    label: 'Schlummer-Timer: Titel zu Ende spielen',
    help: 'Der aktuelle Titel läuft zu Ende, bevor die Wiedergabe stoppt.',
    control: bool(),
  },
  {
    path: 'media.youtubeOpenMode',
    category: 'media',
    label: 'YouTube öffnen',
    help: 'In der App öffnen oder als Player in TagPlay (braucht den Funktionsschalter).',
    control: choice(['native_app', 'In der YouTube-App'], ['embedded_iframe', 'Player in TagPlay']),
  },
  {
    path: 'media.fetchOEmbedMetadata',
    category: 'media',
    label: 'YouTube-Titel nachladen',
    help: 'Lädt Titel und Vorschaubild über das Internet (sonst nur Eingabe von Hand).',
    control: bool(),
  },

  // --- Speicher ----------------------------------------------------------------------------------------
  {
    path: 'storage.historyMaxEntries',
    category: 'storage',
    label: 'Verlauf: maximale Einträge',
    help: 'Ältere Einträge werden automatisch gelöscht (50 bis 2000).',
    control: int(50, 2000),
  },
  {
    path: 'storage.recordUnknownTagsInHistory',
    category: 'storage',
    label: 'Unbekannte Tags im Verlauf',
    help: 'Speichert auch Scans von Tags ohne Zuordnung.',
    control: bool(),
  },
  {
    path: 'storage.backupReminderDays',
    category: 'storage',
    label: 'Backup-Erinnerung',
    help: 'Nach so vielen Tagen erinnert die App an ein Backup (0 = nie).',
    control: int(0, 365, 'Tage'),
  },
  {
    path: 'storage.autoRelinkStrategy',
    category: 'storage',
    label: 'Automatisches Neuverknüpfen',
    help: 'Wie die App Dateien nach einem Umzug wiederfindet.',
    control: choice(['strict_then_size', 'Erst exakt, dann nach Größe'], ['ask_always', 'Immer fragen']),
  },
  {
    path: 'storage.pwaOpfsCacheLimitMb',
    category: 'storage',
    label: 'Zwischenspeicher: Gesamtgröße',
    help: 'Speicherplatz für schnelleren Start (0 = kein Zwischenspeicher).',
    control: int(0, 5000, 'MB'),
  },

  // --- Funktionen & Diagnose (Experten) ----------------------------------------------------------------
  {
    path: 'features.enableTagSimulator',
    category: 'experts',
    label: 'Tag-Simulator',
    help: 'Zeigt den Entwickler-Simulator zum Testen ohne echten Tag.',
    control: bool(),
  },
  {
    path: 'features.enableQrFallback',
    category: 'experts',
    label: 'QR-Code als Ersatz',
    help: 'Erlaubt das Scannen von QR-Codes, wenn NFC nicht verfügbar ist.',
    control: bool(),
  },
  {
    path: 'features.enableModificationCards',
    category: 'experts',
    label: 'Steuerkarten',
    help: 'Schlummer-Timer und Wiedergabe-Steuerkarten.',
    control: bool(),
  },
  {
    path: 'features.enableAdminTag',
    category: 'experts',
    label: 'Admin-Tag',
    help: 'Erlaubt einer Karte, zwischen Kindermodus und Erweitertem Modus zu wechseln.',
    control: bool(),
  },
  {
    path: 'features.enableWebhooks',
    category: 'experts',
    label: 'Webhooks',
    help: 'Erlaubt Tags, die eine Internet-Adresse aufrufen (z. B. Smart-Home). Standardmäßig aus; Details unter „Webhooks“ im Bereich Web-App.',
    control: bool(),
  },
  {
    path: 'features.enableEmbeddedYouTubePlayer',
    category: 'experts',
    label: 'Eingebetteter YouTube-Player',
    help: 'Erlaubt den sichtbaren Player in der YouTube-Karte.',
    control: bool(),
  },
  {
    path: 'features.enableDiagnosticLogExport',
    category: 'experts',
    label: 'Diagnoselog exportieren',
    help: 'Zeigt den Export des Diagnoselogs an.',
    control: bool(),
  },
  {
    path: 'debug.logLevel',
    category: 'experts',
    label: 'Log-Stufe',
    help: 'Wie ausführlich das Diagnoselog schreibt.',
    control: choice(['error', 'Nur Fehler'], ['warn', 'Warnungen'], ['info', 'Info'], ['debug', 'Debug']),
  },
  {
    path: 'debug.showTagInspector',
    category: 'experts',
    label: 'Tag-Inspektor',
    help: 'Zeigt die technischen Daten des zuletzt gescannten Tags.',
    control: bool(),
  },

  // --- Web-App -----------------------------------------------------------------------------------------
  {
    path: 'pwa.storage.requestPersistentStorage',
    category: 'web',
    label: 'Daten dauerhaft speichern',
    help: 'Bittet den Browser, die Daten nicht automatisch zu löschen.',
    control: bool(),
  },
  {
    path: 'pwa.storage.quotaWarnPercent',
    category: 'web',
    label: 'Speicherwarnung ab',
    help: 'Warnt, wenn so viel Prozent des Browser-Speichers belegt sind.',
    control: int(1, 99, '%'),
  },
  {
    path: 'pwa.backup.defaultImportMode',
    category: 'web',
    label: 'Standard-Importmodus',
    help: 'Vorauswahl beim Import eines Backups.',
    control: choice(
      ['merge', 'Zusammenführen'],
      ['overwrite', 'Überschreiben'],
      ['replace', 'Vollständig ersetzen'],
    ),
  },
  {
    path: 'pwa.backup.confirmDestructiveImport',
    category: 'web',
    label: 'Bestätigung vor „Vollständig ersetzen“',
    help: 'Fragt nach, bevor alle Daten ersetzt werden.',
    control: bool(),
  },
  {
    path: 'pwa.backup.maxImportFileMb',
    category: 'web',
    label: 'Größte Importdatei',
    help: 'Größere Dateien werden abgelehnt.',
    control: int(1, 100, 'MB'),
  },
  {
    path: 'pwa.backup.undoMaxMb',
    category: 'web',
    label: 'Import rückgängig: größte Sicherungskopie',
    help: 'Vor jedem Import wird der alte Stand zum Zurückholen aufgehoben, wenn er nicht größer ist. 0 schaltet das ab.',
    control: int(0, 200, 'MB'),
  },
  {
    path: 'pwa.history.pageSize',
    category: 'web',
    label: 'Verlauf: Einträge pro Seite',
    help: 'Wie viele Zeilen „Mehr laden“ nachlädt.',
    control: int(10, 500),
  },
  {
    path: 'pwa.input.qrScanIntervalMs',
    category: 'web',
    label: 'QR-Scan-Takt',
    help: 'Abstand zwischen zwei Kamerabildern, die geprüft werden.',
    control: int(50, 2000, 'ms', 50),
  },
  {
    path: 'pwa.input.simulatorRemoveDelayMs',
    category: 'web',
    label: 'Simulator: Entfernen nach',
    help: 'Zeit, nach der der simulierte Tag wieder verschwindet.',
    control: int(0, 10000, 'ms', 100),
  },
  {
    path: 'pwa.input.simulatorDoubleTapGapMs',
    category: 'web',
    label: 'Simulator: Abstand beim Doppel-Tap',
    help: 'Pause zwischen den zwei simulierten Lesungen.',
    control: int(0, 2000, 'ms', 50),
  },
  {
    path: 'pwa.media.opfsCacheEnabled',
    category: 'web',
    label: 'Zwischenspeicher nutzen',
    help: 'Kopiert kleine Dateien für schnelleren Start.',
    control: bool(),
  },
  {
    path: 'pwa.media.opfsCacheMaxFileMb',
    category: 'web',
    label: 'Zwischenspeicher: größte Datei',
    help: 'Größere Dateien werden nicht kopiert.',
    control: int(1, 500, 'MB'),
  },
  {
    path: 'pwa.media.folderScanMaxDepth',
    category: 'web',
    label: 'Ordner-Scan: maximale Tiefe',
    help: 'Wie viele Unterordner tief gesucht wird.',
    control: int(1, 16),
  },
  {
    path: 'pwa.media.folderScanMaxFiles',
    category: 'web',
    label: 'Ordner-Scan: maximale Dateien',
    help: 'Schutz vor riesigen Ordnern.',
    control: int(10, 20000),
  },
  {
    path: 'pwa.media.positionStateMinDurationSec',
    category: 'web',
    label: 'Positionsanzeige ab Dauer',
    help: 'Kürzere Titel zeigen keine Position auf dem Sperrbildschirm.',
    control: int(0, 600, 's'),
  },
  {
    path: 'pwa.media.defaultSortMode',
    category: 'web',
    label: 'Standard-Sortierung',
    help: 'Reihenfolge in Ordner-Playlists.',
    control: choice(['name', 'Name A–Z'], ['name_desc', 'Name Z–A']),
  },
  {
    path: 'pwa.media.repeatMode',
    category: 'web',
    label: 'Wiederholen',
    help: 'Was passiert, wenn ein Titel zu Ende ist: stoppen, den Titel immer wieder spielen oder die ganze Liste von vorn beginnen. Auch mit dem Wiederholen-Knopf im Player umschaltbar.',
    control: choice(
      ['off', 'Aus (am Ende stoppen)'],
      ['one', 'Einen Titel wiederholen'],
      ['all', 'Ganze Liste wiederholen'],
    ),
  },
  {
    path: 'pwa.media.shuffle',
    category: 'web',
    label: 'Zufallswiedergabe',
    help: 'Spielt Ordner-Playlists in zufälliger Reihenfolge. Auch mit dem Zufall-Knopf im Player umschaltbar (wirkt sofort auf die noch kommenden Titel).',
    control: bool(),
  },
  {
    path: 'pwa.tagEditor.showRemoveBehavior',
    category: 'web',
    label: 'Option „Beim Entfernen“ pro Tag anzeigen',
    help: 'Blendet im Tag-Fenster (Wiedergabe - erweitert) die Wahl ein, ob ein Tag beim Wegnehmen pausiert oder weiterspielt. Auf dem Handy selten nötig, darum standardmäßig aus. Hat ein Tag diese Option schon gesetzt, bleibt sie sichtbar.',
    control: bool(),
  },
  {
    path: 'pwa.youtube.playerMode',
    category: 'web',
    label: 'YouTube-Anzeige',
    help: 'Mit Player: Das Video läuft sichtbar direkt in TagPlay (auch YouTube Music). Nur Knopf: TagPlay zeigt nur den Knopf zum Öffnen in der YouTube-App.',
    control: choice(['embedded', 'Player in TagPlay + Knopf'], ['card', 'Nur Knopf zum Öffnen']),
  },
  {
    path: 'pwa.youtube.autoOpenBrowser',
    category: 'web',
    label: 'YouTube automatisch im Browser öffnen',
    help: 'Versucht beim Scannen sofort, den Link in einem neuen Browser-Tab zu öffnen. Android blockiert das oft, wenn es nicht direkt auf einen Fingertipp folgt; dann bleibt der Knopf.',
    control: bool(),
  },
  {
    path: 'pwa.youtube.useIntentLinks',
    category: 'web',
    label: 'Android-Intent-Links',
    help: 'Öffnet die YouTube-App direkt (mit Browser als Ersatz).',
    control: bool(),
  },
  {
    path: 'pwa.youtube.openInBrowserFallback',
    category: 'web',
    label: 'Browser als Ersatz',
    help: 'Öffnet den Browser, wenn die App fehlt.',
    control: bool(),
  },
  {
    path: 'pwa.youtube.embedWidthPx',
    category: 'web',
    label: 'Player-Breite',
    help: 'Mindestens 200 Pixel (YouTube-Vorgabe).',
    control: int(200, 1920, 'px', 10),
  },
  {
    path: 'pwa.youtube.embedHeightPx',
    category: 'web',
    label: 'Player-Höhe',
    help: 'Mindestens 200 Pixel (YouTube-Vorgabe).',
    control: int(200, 1080, 'px', 10),
  },
  {
    path: 'pwa.youtube.embedAutoplay',
    category: 'web',
    label: 'Player automatisch starten',
    help: 'Startet den eingebetteten Player sofort.',
    control: bool(),
  },
  {
    path: 'pwa.youtube.embedPrivacyMode',
    category: 'web',
    label: 'Datenschutz-Modus (nocookie)',
    help: 'Nutzt youtube-nocookie.com für den Player.',
    control: bool(),
  },
  {
    path: 'pwa.library.defaultSort',
    category: 'web',
    label: 'Bibliothek: Sortierung',
    help: 'Reihenfolge der Tags, wenn die Bibliothek geöffnet wird.',
    control: choice(
      ['name', 'Name A–Z'],
      ['name_desc', 'Name Z–A'],
      ['newest', 'Zuletzt hinzugefügt'],
      ['oldest', 'Älteste zuerst'],
      ['type', 'Nach Art'],
    ),
  },
  {
    path: 'pwa.library.pageSize',
    category: 'web',
    label: 'Bibliothek: Karten pro Seite',
    help: 'So viele Karten werden auf einmal gezeichnet; „Mehr anzeigen“ lädt weitere (hält die Liste auch bei vielen Tags flüssig).',
    control: int(20, 500),
  },
  {
    path: 'pwa.youtube.oembedTimeoutMs',
    category: 'web',
    label: 'YouTube-Titel: Zeitlimit',
    help: 'So lange wartet TagPlay auf den Titel (nur mit „YouTube-Titel nachladen“).',
    control: int(1000, 30000, 'ms', 500),
  },
  {
    path: 'pwa.covers.maxEdgePx',
    category: 'web',
    label: 'Cover: Bildgröße',
    help: 'Längste Kante gespeicherter Cover. Kleiner = weniger Speicher.',
    control: int(64, 512, 'px', 32),
  },
  {
    path: 'pwa.covers.jpegQuality',
    category: 'web',
    label: 'Cover: Bildqualität',
    help: 'JPEG-Qualität von 0,3 bis 0,95.',
    control: num(0.3, 0.95, 0.05),
  },
  {
    path: 'pwa.covers.autoFromFolder',
    category: 'web',
    label: 'Cover aus dem Ordner übernehmen',
    help: 'Beim Zuordnen wird cover.jpg, folder.jpg o. ä. aus dem Medienordner verwendet.',
    control: bool(),
  },
  {
    path: 'pwa.covers.youtubeThumbnails',
    category: 'web',
    label: 'YouTube-Vorschaubilder als Cover',
    help: 'Lädt das Vorschaubild von YouTube (braucht „YouTube-Titel nachladen“ bei den Medien).',
    control: bool(),
  },
  {
    path: 'pwa.modifiers.sleepTimerPresetsMin',
    category: 'web',
    label: 'Schlummer-Schnellwahl',
    help: 'Minuten, getrennt durch Komma, z. B. 15, 30, 45, 60.',
    control: { kind: 'intList', min: 1, max: 1440, unit: 'min' },
  },
  {
    path: 'pwa.share.enabled',
    category: 'web',
    label: 'Teilen aus anderen Apps',
    help: 'Nimmt Links an, die an TagPlay geteilt werden.',
    control: bool(),
  },
  {
    path: 'pwa.kidsSafety.dailyLimitMinutes',
    category: 'web',
    label: 'Kindermodus: Spielzeit pro Tag',
    help: 'Wie lange im Kindermodus pro Tag Medien von diesem Gerät laufen dürfen. 0 = unbegrenzt. YouTube spielt außerhalb der App und wird nicht mitgezählt.',
    control: int(0, 720, 'min', 5),
  },
  {
    path: 'pwa.kidsSafety.quietHoursEnabled',
    category: 'web',
    label: 'Kindermodus: Ruhezeit',
    help: 'In der Ruhezeit startet im Kindermodus nichts (z. B. nachts).',
    control: bool(),
  },
  {
    path: 'pwa.kidsSafety.quietStartHour',
    category: 'web',
    label: 'Ruhezeit beginnt um',
    help: 'Volle Stunde (0–23), z. B. 20 für 20:00 Uhr.',
    control: int(0, 23, 'Uhr'),
  },
  {
    path: 'pwa.kidsSafety.quietEndHour',
    category: 'web',
    label: 'Ruhezeit endet um',
    help: 'Volle Stunde (0–23), z. B. 7 für 7:00 Uhr. Darf kleiner sein als der Beginn (über Mitternacht).',
    control: int(0, 23, 'Uhr'),
  },
  {
    path: 'pwa.webhooks.allowedHosts',
    category: 'web',
    label: 'Webhooks: erlaubte Server',
    help: 'Nur diese Server (und ihre Unteradressen) dürfen aufgerufen werden, getrennt durch Komma. Leer = jeder Server (mit Rückfrage).',
    control: { kind: 'hostList', example: 'homeassistant.local, hooks.example.org' },
  },
  {
    path: 'pwa.webhooks.confirmBeforeSend',
    category: 'web',
    label: 'Webhooks: vor dem Senden fragen',
    help: 'Zeigt vor jedem Aufruf Server und Methode und wartet auf „Senden“.',
    control: bool(),
  },
  {
    path: 'pwa.webhooks.maxTimeoutMs',
    category: 'web',
    label: 'Webhooks: längste Wartezeit',
    help: 'Nach dieser Zeit wird ein Aufruf abgebrochen (die Zeit des einzelnen Tags wird darauf begrenzt).',
    control: int(1000, 60000, 'ms', 500),
  },
  {
    path: 'pwa.webhooks.allowInKidsMode',
    category: 'web',
    label: 'Webhooks im Kindermodus',
    help: 'Erlaubt Webhook-Tags auch, wenn die Kinderansicht aktiv ist. Standard: aus.',
    control: bool(),
  },
  {
    path: 'pwa.parental.holdDurationMs',
    category: 'web',
    label: 'Elternsperre: Haltedauer',
    help: 'So lange muss der Knopf gehalten werden.',
    control: int(500, 10000, 'ms', 100),
  },
  {
    path: 'pwa.parental.maxFailedAttempts',
    category: 'web',
    label: 'Elternsperre: Fehlversuche',
    help: 'Danach ist die Sperre kurz gesperrt.',
    control: int(1, 20),
  },
  {
    path: 'pwa.parental.lockoutSeconds',
    category: 'web',
    label: 'Elternsperre: Wartezeit nach Fehlversuchen',
    help: 'So lange ist das Entsperren nach zu vielen Fehlversuchen gesperrt.',
    control: int(5, 3600, 's'),
  },
  {
    path: 'pwa.parental.mathMaxOperand',
    category: 'web',
    label: 'Rechenaufgabe: größte Zahl',
    help: 'Größere Zahlen machen die Aufgabe schwerer.',
    control: int(5, 100),
  },
  {
    path: 'pwa.parental.unlockSessionMinutes',
    category: 'web',
    label: 'Entsperrt bleiben',
    help: 'So lange fragt die App nach dem Entsperren nicht erneut (0 = immer fragen).',
    control: int(0, 120, 'min'),
  },
  {
    path: 'pwa.parental.pinHashIterations',
    category: 'web',
    label: 'PIN-Schutz: Rechenschritte',
    help: 'Gilt nur für neu gesetzte PINs.',
    control: int(1000, 1000000, undefined, 1000),
  },
  {
    path: 'pwa.simple.feedbackDurationMs',
    category: 'web',
    label: 'Kinderansicht: Scan-Ring sichtbar für',
    help: 'Wie lange der Ring nach einem Scan zu sehen ist.',
    control: int(100, 3000, 'ms', 100),
  },
  {
    path: 'pwa.simple.vibrationMs',
    category: 'web',
    label: 'Kinderansicht: Vibrationsdauer',
    help: 'Länge der Vibration (nur mit „Vibration beim Scan“).',
    control: int(10, 500, 'ms', 10),
  },
  {
    path: 'pwa.simple.maxTiles',
    category: 'web',
    label: 'Kinderansicht: maximale Kacheln',
    help: 'Mehr Kacheln werden nicht angezeigt.',
    control: int(4, 100),
  },
];

/** Entries of one category in catalogue order. */
export function entriesOf(category: CategoryId): SettingEntry[] {
  return SETTINGS_CATALOG.filter((entry) => entry.category === category);
}

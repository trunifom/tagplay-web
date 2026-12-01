/** Texts of the advanced mode (tabs, library, history, inspector, help, settings, dialogs). */
import { localized } from '../shared/i18n';

export const TAB_TEXT = localized(
  {
    navLabel: 'Bereiche',
    tabs: {
      start: 'Start & Scan',
      library: 'Bibliothek',
      history: 'Verlauf & Diagnose',
      settings: 'Einstellungen & Daten',
    },
  } as const,
  {
    navLabel: 'Sections',
    tabs: {
      start: 'Start & Scan',
      library: 'Library',
      history: 'History & Diagnostics',
      settings: 'Settings & Data',
    },
  },
);

export const LIBRARY_TEXT = localized(
  {
    title: 'Bibliothek',
    searchLabel: 'Suchen',
    filterLabel: 'Filter',
    searchPlaceholder: 'Name, Datei oder Tag-Nummer',
    filters: {
      all: 'Alle',
      audio: 'Audio lokal',
      video: 'Video lokal',
      youtube_music: 'YouTube Music',
      youtube: 'YouTube',
      modifier: 'Steuerkarten',
      broken: 'Fehlerhafte Verknüpfung',
    },
    badges: {
      audio: 'Audio',
      playlist: 'Ordner',
      video: 'Video',
      youtube: 'YouTube',
      youtube_music: 'YT Music',
      youtube_playlist: 'Playlist',
      sleep: 'Timer',
      control: 'Steuerung',
      admin: 'Admin',
      webhook: 'Webhook',
    },
    count: (shown: number, total: number): string =>
      shown === total ? `${total} Tags` : `${shown} von ${total} Tags`,
    sortLabel: 'Sortieren',
    sorts: {
      name: 'Name A–Z',
      name_desc: 'Name Z–A',
      newest: 'Zuletzt hinzugefügt',
      oldest: 'Älteste zuerst',
      type: 'Nach Art',
    },
    select: 'Auswählen',
    selectDone: 'Fertig',
    selectAll: (n: number): string => `Alle ${n} auswählen`,
    selectNone: 'Keine',
    selectedCount: (n: number): string => (n === 1 ? '1 Tag ausgewählt' : `${n} Tags ausgewählt`),
    bulkEnable: 'Aktivieren',
    bulkDisable: 'Deaktivieren',
    bulkRemove: 'Löschen',
    bulkNone: 'Bitte zuerst Tags auswählen.',
    confirmRemoveMany: (n: number): string =>
      `${n} Tags wirklich löschen? Die Tags selbst bleiben unverändert.`,
    bulkEnabled: (n: number): string => `${n} Tags aktiviert.`,
    bulkDisabled: (n: number): string => `${n} Tags deaktiviert.`,
    bulkRemoved: (n: number): string => `${n} Tags gelöscht.`,
    more: (rest: number): string => `Mehr anzeigen (${rest} weitere)`,
    chooseCard: 'Auswählen',
    empty:
      'Noch keine Tags zugeordnet. Scanne auf „Start & Scan“ einen Tag und tippe auf „Jetzt zuordnen“.',
    noMatch: 'Nichts gefunden. Anderen Suchbegriff oder Filter probieren.',
    disabled: 'Aus',
    broken: 'Datei nicht erreichbar',
    play: 'Abspielen',
    edit: 'Bearbeiten',
    relink: 'Neu verknüpfen',
    reprogram: 'Neu zuordnen',
    remove: 'Löschen',
    confirmRemove: (label: string): string =>
      `„${label}“ wirklich löschen? Der Tag selbst bleibt unverändert.`,
    removeYes: 'Ja, löschen',
    removed: 'Gelöscht.',
    played: 'Gestartet.',
    loadFailed: 'Die Bibliothek konnte nicht geladen werden.',
    saved: 'Gespeichert.',
  } as const,
  {
    title: 'Library',
    searchLabel: 'Search',
    filterLabel: 'Filter',
    searchPlaceholder: 'Name, file or tag number',
    filters: {
      all: 'All',
      audio: 'Local audio',
      video: 'Local video',
      youtube_music: 'YouTube Music',
      youtube: 'YouTube',
      modifier: 'Control cards',
      broken: 'Broken link',
    },
    badges: {
      audio: 'Audio',
      playlist: 'Folder',
      video: 'Video',
      youtube: 'YouTube',
      youtube_music: 'YT Music',
      youtube_playlist: 'Playlist',
      sleep: 'Timer',
      control: 'Control',
      admin: 'Admin',
      webhook: 'Webhook',
    },
    count: (shown: number, total: number): string => {
      const noun = total === 1 ? 'tag' : 'tags';
      return shown === total ? `${total} ${noun}` : `${shown} of ${total} ${noun}`;
    },
    sortLabel: 'Sort',
    sorts: {
      name: 'Name A–Z',
      name_desc: 'Name Z–A',
      newest: 'Recently added',
      oldest: 'Oldest first',
      type: 'By type',
    },
    select: 'Select',
    selectDone: 'Done',
    selectAll: (n: number): string => `Select all ${n}`,
    selectNone: 'None',
    selectedCount: (n: number): string => (n === 1 ? '1 tag selected' : `${n} tags selected`),
    bulkEnable: 'Enable',
    bulkDisable: 'Disable',
    bulkRemove: 'Delete',
    bulkNone: 'Please select tags first.',
    confirmRemoveMany: (n: number): string =>
      `Really delete ${n} ${n === 1 ? 'tag' : 'tags'}? The tags themselves stay unchanged.`,
    bulkEnabled: (n: number): string => `${n} ${n === 1 ? 'tag' : 'tags'} enabled.`,
    bulkDisabled: (n: number): string => `${n} ${n === 1 ? 'tag' : 'tags'} disabled.`,
    bulkRemoved: (n: number): string => `${n} ${n === 1 ? 'tag' : 'tags'} deleted.`,
    more: (rest: number): string => `Show more (${rest} more)`,
    chooseCard: 'Select',
    empty: 'No tags assigned yet. Scan a tag under “Start & Scan” and tap “Assign now”.',
    noMatch: 'Nothing found. Try a different search term or filter.',
    disabled: 'Off',
    broken: 'File not reachable',
    play: 'Play',
    edit: 'Edit',
    relink: 'Relink',
    reprogram: 'Reassign',
    remove: 'Delete',
    confirmRemove: (label: string): string =>
      `Really delete “${label}”? The tag itself stays unchanged.`,
    removeYes: 'Yes, delete',
    removed: 'Deleted.',
    played: 'Started.',
    loadFailed: 'The library could not be loaded.',
    saved: 'Saved.',
  },
);

export const EDIT_TEXT = localized(
  {
    title: 'Tag bearbeiten',
    label: 'Name',
    enabled: 'Aktiv (reagiert auf den Tag)',
    icon: 'Symbol',
    color: 'Farbe',
    colorNames: ['Blau', 'Grün', 'Gelb', 'Pink', 'Violett', 'Türkis'],
    icons: ['🎵', '📚', '🎬', '📺', '🎶', '😴', '🌙', '⭐', '🐻', '🚗', '🦖', '🧸'],
    automatic: 'Automatisch',
    cover: 'Cover-Bild',
    coverChoose: 'Bild wählen',
    coverRemove: 'Bild entfernen',
    coverHint:
      'Das Bild wird verkleinert, nur auf diesem Gerät gespeichert und ins Backup übernommen.',
    coverYoutube: 'YouTube-Vorschaubild (automatisch)',
    coverNone: 'Kein Bild',
    coverFailed: 'Das Bild konnte nicht verwendet werden.',
    actionTitle: 'Was macht dieser Tag?',
    stepLook: 'Name und Aussehen',
    changeAction: 'Anderes zuordnen …',
    tagLabel: 'Tag',
    save: 'Speichern',
    cancel: 'Abbrechen',
  } as const,
  {
    title: 'Edit tag',
    label: 'Name',
    enabled: 'Active (reacts to the tag)',
    icon: 'Icon',
    color: 'Color',
    colorNames: ['Blue', 'Green', 'Yellow', 'Pink', 'Purple', 'Turquoise'],
    icons: ['🎵', '📚', '🎬', '📺', '🎶', '😴', '🌙', '⭐', '🐻', '🚗', '🦖', '🧸'],
    automatic: 'Automatic',
    cover: 'Cover image',
    coverChoose: 'Choose image',
    coverRemove: 'Remove image',
    coverHint: 'The image is downscaled, stored only on this device and included in the backup.',
    coverYoutube: 'YouTube thumbnail (automatic)',
    coverNone: 'No image',
    coverFailed: 'The image could not be used.',
    actionTitle: 'What does this tag do?',
    stepLook: 'Name and look',
    changeAction: 'Assign something else …',
    tagLabel: 'Tag',
    save: 'Save',
    cancel: 'Cancel',
  },
);

/** Per-tag playback options (repeat, random order) in the edit and assign dialogs. */
export const PLAY_OPTIONS_TEXT = localized(
  {
    title: 'Wiedergabe – erweitert',
    intro:
      'Gilt nur für diesen Tag. „Standard“ übernimmt die allgemeine Einstellung (Tab „Einstellungen“).',
    repeat: 'Wiederholen',
    shuffle: 'Reihenfolge',
    resetAll: 'Alles auf Standard',
    summaryDefault: 'Standard',
    summaryRepeatFile: { off: 'einmal', one: 'endlos', all: 'endlos' },
    summaryRepeatFolder: { off: 'einmal', one: 'Titel endlos', all: 'Playlist endlos' },
    summaryShuffle: { on: 'zufällig', off: 'der Reihe nach' },
    repeatHelpFile:
      'Soll der Titel nach dem Ende wieder von vorn beginnen? Beispiel: ein Einschlaflied endlos.',
    repeatHelpFolder:
      'Was passiert nach dem letzten Titel? Beispiel: „Ganze Playlist endlos“ spielt den Ordner immer wieder von vorn.',
    preset: 'Vorlage',
    presetHelp:
      'Eine Vorlage setzt mehrere Werte auf einmal. Du kannst sie danach einzeln anpassen. Beispiel: „Hörspiel“ spielt der Reihe nach, ohne Wiederholen, und pausiert beim erneuten Scannen.',
    presets: {
      default: 'Alles Standard',
      story: 'Hörspiel / Hörbuch',
      music: 'Musik-Playlist',
      lullaby: 'Einschlaflied',
      custom: 'Eigene Einstellung',
    },
    presetNotes: {
      story: 'Der Reihe nach, kein Wiederholen. Erneut scannen: Pause / Weiter.',
      music: 'Zufällige Reihenfolge, Playlist endlos. Erneut scannen: nächster Titel.',
      lullaby: 'Endlos, der Reihe nach. Erneut scannen: Stoppen.',
    },
    rescan: 'Erneut scannen',
    remove: 'Beim Entfernen',
    generalRescan: { toggle_pause: 'Pause / Weiter', restart: 'von vorn', ignore: 'nichts tun' },
    rescanChoices: {
      toggle_pause: 'Pause / Weiter',
      stop: 'Stoppen',
      restart: 'Von vorn starten',
      next: 'Nächster Titel',
      ignore: 'Nichts tun',
    },
    rescanHelpFile:
      'Gilt, wenn du denselben Tag erneut ans Handy hältst, während er läuft. Läuft nichts, startet er einfach. Beispiel: „Stoppen“ für ein Einschlaflied.',
    rescanHelpFolder:
      'Gilt, wenn du denselben Tag erneut ans Handy hältst, während er läuft. Läuft nichts, startet er einfach. Beispiel: „Nächster Titel“ springt in der Playlist weiter, auch bei zufälliger Reihenfolge.',
    generalRemove: { pause: 'pausieren', continue: 'weiterspielen' },
    removeChoices: { pause: 'Pausieren', continue: 'Weiterspielen' },
    removeHelp:
      'Was passiert, wenn du den Tag vom Handy nimmst? Das Handy muss das Entfernen melden können (nicht jeder Browser kann das). Legst du den Tag nach dem Pausieren wieder auf, geht es immer weiter.',
    summaryRescan: {
      toggle_pause: 'Pause/Weiter',
      stop: 'Stopp',
      restart: 'von vorn',
      next: 'nächster Titel',
      ignore: 'nichts',
    },
    summaryRemove: { pause: 'pausieren', continue: 'weiterspielen' },
    badgeRescan: {
      toggle_pause: '⏯ Scan: Pause/Weiter',
      stop: '⏹ Scan: Stopp',
      restart: '↺ Scan: von vorn',
      next: '⏭ Scan: nächster Titel',
      ignore: '🚫 Scan: nichts',
    },
    badgeRemove: { pause: '✋ Entfernen: Pause', continue: '▶ Entfernen: weiter' },
    generalRepeat: { off: 'aus', one: 'ein Titel', all: 'ganze Playlist' },
    generalRepeatFile: { off: 'aus', one: 'endlos', all: 'endlos' },
    generalShuffle: { on: 'zufällig', off: 'der Reihe nach' },
    standard: (current: string): string => `Standard (aktuell: ${current})`,
    repeatFile: {
      off: 'Einmal abspielen, dann stoppen',
      one: 'Endlos wiederholen',
      all: 'Endlos wiederholen',
    },
    repeatFolder: {
      off: 'Nach dem letzten Titel stoppen',
      one: 'Jeden Titel endlos wiederholen',
      all: 'Ganze Playlist endlos wiederholen',
    },
    shuffleOn: 'Zufällige Reihenfolge',
    shuffleOff: 'Immer der Reihe nach',
    shuffleHint:
      'Bei zufälliger Reihenfolge startet die Wiedergabe an einer zufälligen Stelle und merkt sich keine Position. Mit der Reihenfolge „der Reihe nach“ macht der Tag beim nächsten Auflegen dort weiter, wo er aufgehört hat.',
    badgeRepeat: { off: '⏹ Einmal', one: '🔂 Endlos', all: '🔁 Playlist endlos' },
    badgeShuffle: { on: '🔀 Zufall', off: '➡ Reihenfolge' },
  } as const,
  {
    title: 'Playback – advanced',
    intro: 'Only applies to this tag. “Default” follows the general setting (“Settings” tab).',
    repeat: 'Repeat',
    shuffle: 'Order',
    resetAll: 'Reset all to default',
    summaryDefault: 'default',
    summaryRepeatFile: { off: 'once', one: 'endless', all: 'endless' },
    summaryRepeatFolder: { off: 'once', one: 'track endless', all: 'playlist endless' },
    summaryShuffle: { on: 'random', off: 'in order' },
    repeatHelpFile:
      'Should the track start over after it ends? Example: a lullaby on endless repeat.',
    repeatHelpFolder:
      'What happens after the last track? Example: “Repeat the whole playlist endlessly” plays the folder over and over.',
    preset: 'Template',
    presetHelp:
      'A template sets several values at once. You can adjust them one by one afterwards. Example: “Audio play” plays in order, without repeat, and pauses when scanned again.',
    presets: {
      default: 'All default',
      story: 'Audio play / audiobook',
      music: 'Music playlist',
      lullaby: 'Lullaby',
      custom: 'Custom setting',
    },
    presetNotes: {
      story: 'In order, no repeat. Scan again: pause / resume.',
      music: 'Random order, playlist endless. Scan again: next track.',
      lullaby: 'Endless, in order. Scan again: stop.',
    },
    rescan: 'Scan again',
    remove: 'When removed',
    generalRescan: { toggle_pause: 'pause / resume', restart: 'start over', ignore: 'do nothing' },
    rescanChoices: {
      toggle_pause: 'Pause / Resume',
      stop: 'Stop',
      restart: 'Start over',
      next: 'Next track',
      ignore: 'Do nothing',
    },
    rescanHelpFile:
      'Applies when you hold the same tag to the phone again while it plays. If nothing plays, it simply starts. Example: “Stop” for a lullaby.',
    rescanHelpFolder:
      'Applies when you hold the same tag to the phone again while it plays. If nothing plays, it simply starts. Example: “Next track” skips ahead in the playlist, also in random order.',
    generalRemove: { pause: 'pause', continue: 'keep playing' },
    removeChoices: { pause: 'Pause', continue: 'Keep playing' },
    removeHelp:
      'What happens when you take the tag away from the phone? The phone has to report the removal (not every browser can). Putting the tag back after the pause always resumes.',
    summaryRescan: {
      toggle_pause: 'pause/resume',
      stop: 'stop',
      restart: 'start over',
      next: 'next track',
      ignore: 'nothing',
    },
    summaryRemove: { pause: 'pause', continue: 'keep playing' },
    badgeRescan: {
      toggle_pause: '⏯ Scan: pause/resume',
      stop: '⏹ Scan: stop',
      restart: '↺ Scan: start over',
      next: '⏭ Scan: next track',
      ignore: '🚫 Scan: nothing',
    },
    badgeRemove: { pause: '✋ Removed: pause', continue: '▶ Removed: keep playing' },
    generalRepeat: { off: 'off', one: 'one track', all: 'whole playlist' },
    generalRepeatFile: { off: 'off', one: 'endless', all: 'endless' },
    generalShuffle: { on: 'random', off: 'in order' },
    standard: (current: string): string => `Default (currently: ${current})`,
    repeatFile: { off: 'Play once, then stop', one: 'Repeat endlessly', all: 'Repeat endlessly' },
    repeatFolder: {
      off: 'Stop after the last track',
      one: 'Repeat every track endlessly',
      all: 'Repeat the whole playlist endlessly',
    },
    shuffleOn: 'Random order',
    shuffleOff: 'Always in order',
    shuffleHint:
      'In random order playback starts at a random track and does not remember a position. In “in order”, the tag continues next time where it stopped.',
    badgeRepeat: { off: '⏹ Once', one: '🔂 Endless', all: '🔁 Playlist endless' },
    badgeShuffle: { on: '🔀 Random', off: '➡ In order' },
  },
);

export const ASSIGN_TEXT = localized(
  {
    titleNew: 'Tag zuordnen',
    titleRelink: 'Neu verknüpfen',
    titleReprogram: 'Tag neu programmieren',
    stepAction: 'Aktion wählen',
    stepName: 'Name',
    currentAction: (summary: string): string => `Bisher: ${summary}`,
    labelHintReprogram: 'Leer lassen: der bisherige Name bleibt.',
    reprogrammed: (label: string): string => `„${label}“ wurde neu programmiert.`,
    tag: 'Tag',
    label: 'Name (optional)',
    labelHint: 'Ohne Namen wird einer aus der Datei oder dem Link gebildet.',
    type: 'Was soll der Tag tun?',
    types: {
      youtube: 'YouTube / YouTube Music Link',
      file: 'Lokale Datei (Audio oder Video)',
      folder: 'Lokaler Ordner als Playlist',
      sleep: 'Schlummer-Timer',
      control: 'Wiedergabe steuern',
      admin: 'Admin-Karte (Moduswechsel)',
      webhook: 'Webhook (Internet-Adresse aufrufen)',
    },
    webhookUrl: 'Adresse (https://…)',
    webhookHint:
      'Die Adresse wird mit dem Tag gespeichert und steht im Backup: Backup-Dateien deshalb vertraulich behandeln.',
    webhookMethod: 'Methode',
    webhookConfirm: 'Vor dem Senden fragen',
    webhookInvalid: 'Bitte eine Adresse mit https:// ohne Benutzername und Passwort eingeben.',
    youtubeUrl: 'Link',
    youtubeHint: 'Link aus YouTube oder YouTube Music einfügen.',
    titleLoading: 'Titel wird geladen …',
    titleFound: (title: string): string => `Titel gefunden: „${title}“`,
    titleOffline: 'Keine Internetverbindung: Bitte den Namen selbst eintragen.',
    titleFailed: 'Der Titel konnte nicht geladen werden: Bitte den Namen selbst eintragen.',
    chooseFile: 'Datei',
    chooseFolder: 'Ordner',
    keepCurrent: (path: string): string =>
      `Aktuell: ${path}. Das bleibt so, bis du über „Medienordner durchsuchen“ etwas anderes wählst.`,
    loadMedia: 'Medienordner durchsuchen',
    loading: 'Suche läuft …',
    noMedia:
      'Keine abspielbaren Dateien gefunden. Falls noch kein Medienordner gewählt ist: unter „Einstellungen & Daten“ → „Medienordner“ einen Ordner hinzufügen.',
    pickerUnsupported:
      'Dieser Browser kann keine Ordner auswählen, deshalb sind lokale Dateien hier nicht möglich. Nutze Chrome ab Version 132 auf Android (oder einen Computer) oder ordne einen YouTube-Link zu.',
    truncated: 'Der Ordner ist sehr groß, die Liste ist unvollständig.',
    rootFolder: '(Hauptordner)',
    minutes: 'Dauer in Minuten',
    finishTrack: 'Aktuellen Titel zu Ende spielen',
    command: 'Befehl',
    commands: {
      toggle_pause: 'Pause / Weiter',
      stop: 'Stopp',
      next: 'Nächster Titel',
      previous: 'Vorheriger Titel',
      volume_cap_toggle: 'Lautstärkegrenze an/aus',
    },
    adminInfo: 'Dieser Tag wechselt beim Auflegen zwischen Kindermodus und Erweitertem Modus.',
    save: 'Zuordnen',
    cancel: 'Abbrechen',
    saved: (label: string): string => `„${label}“ wurde zugeordnet.`,
    relinked: 'Die Verknüpfung wurde erneuert.',
    pickFirst: 'Bitte zuerst eine Datei oder einen Ordner wählen.',
    urlFirst: 'Bitte einen Link einfügen.',
  } as const,
  {
    titleNew: 'Assign tag',
    titleRelink: 'Relink',
    titleReprogram: 'Reprogram tag',
    stepAction: 'Choose action',
    stepName: 'Name',
    currentAction: (summary: string): string => `Currently: ${summary}`,
    labelHintReprogram: 'Leave empty: the current name stays.',
    tag: 'Tag',
    label: 'Name (optional)',
    labelHint: 'Without a name, one is derived from the file or the link.',
    type: 'What should the tag do?',
    types: {
      youtube: 'YouTube / YouTube Music link',
      file: 'Local file (audio or video)',
      folder: 'Local folder as playlist',
      sleep: 'Sleep timer',
      control: 'Control playback',
      admin: 'Admin card (mode switch)',
      webhook: 'Webhook (call an internet address)',
    },
    webhookUrl: 'Address (https://…)',
    webhookHint:
      'The address is stored with the tag and included in the backup: treat backup files as confidential.',
    webhookMethod: 'Method',
    webhookConfirm: 'Ask before sending',
    webhookInvalid: 'Please enter an address with https:// without username and password.',
    youtubeUrl: 'Link',
    youtubeHint: 'Paste a link from YouTube or YouTube Music.',
    titleLoading: 'Loading title …',
    titleFound: (title: string): string => `Title found: “${title}”`,
    titleOffline: 'No internet connection: please enter the name yourself.',
    titleFailed: 'The title could not be loaded: please enter the name yourself.',
    chooseFile: 'File',
    chooseFolder: 'Folder',
    keepCurrent: (path: string): string =>
      `Current: ${path}. It stays like this until you pick something else with “Search media folders”.`,
    loadMedia: 'Search media folders',
    loading: 'Searching …',
    noMedia:
      'No playable files found. If no media folder is chosen yet: add one under “Settings & Data” → “Media folders”.',
    pickerUnsupported:
      'This browser cannot pick folders, so local files are not possible here. Use Chrome 132 or later on Android (or a computer), or assign a YouTube link.',
    truncated: 'The folder is very large, the list is incomplete.',
    rootFolder: '(Main folder)',
    minutes: 'Duration in minutes',
    finishTrack: 'Finish the current track',
    command: 'Command',
    commands: {
      toggle_pause: 'Pause / Resume',
      stop: 'Stop',
      next: 'Next track',
      previous: 'Previous track',
      volume_cap_toggle: 'Volume limit on/off',
    },
    adminInfo: 'When placed on the device, this tag switches between kids mode and advanced mode.',
    save: 'Assign',
    cancel: 'Cancel',
    saved: (label: string): string => `“${label}” has been assigned.`,
    relinked: 'The link has been renewed.',
    reprogrammed: (label: string): string => `“${label}” has been reprogrammed.`,
    pickFirst: 'Please choose a file or a folder first.',
    urlFirst: 'Please paste a link.',
  },
);

export const HISTORY_TEXT = localized(
  {
    title: 'Verlauf',
    empty: 'Noch keine Scans.',
    more: 'Mehr laden',
    clear: 'Verlauf leeren',
    confirmClear: 'Den ganzen Verlauf löschen?',
    clearYes: 'Ja, leeren',
    cleared: 'Verlauf geleert.',
    unknownTag: 'Unbekannter Tag',
    loadFailed: 'Der Verlauf konnte nicht geladen werden.',
    cancel: 'Abbrechen',
    badges: { success: 'OK', unknown: 'Unbekannt', error: 'Fehler' },
    sources: { nfc: 'NFC', simulator: 'Simulator', qr: 'QR', quick_tile: 'Kachel' },
    relink: 'Datei neu verknüpfen',
    assign: 'Zuordnen',
    reprogram: 'Neu zuordnen',
    count: (shown: number, total: number): string => `${shown} von ${total} Einträgen`,
  } as const,
  {
    title: 'History',
    empty: 'No scans yet.',
    more: 'Load more',
    clear: 'Clear history',
    confirmClear: 'Delete the entire history?',
    clearYes: 'Yes, clear',
    cleared: 'History cleared.',
    unknownTag: 'Unknown tag',
    loadFailed: 'The history could not be loaded.',
    cancel: 'Cancel',
    badges: { success: 'OK', unknown: 'Unknown', error: 'Error' },
    sources: { nfc: 'NFC', simulator: 'Simulator', qr: 'QR', quick_tile: 'Tile' },
    relink: 'Relink file',
    assign: 'Assign',
    reprogram: 'Reassign',
    count: (shown: number, total: number): string =>
      `${shown} of ${total} ${total === 1 ? 'entry' : 'entries'}`,
  },
);

export const INSPECTOR_TEXT = localized(
  {
    title: 'Tag-Inspektor',
    none: 'Noch kein Tag gescannt. Lege einen Tag auf oder nutze den Simulator.',
    uid: 'UID (MSB zuerst)',
    uidLsb: 'UID (LSB zuerst)',
    length: 'Länge',
    bytes: (n: number): string => `${n} Bytes`,
    tech: 'Technik',
    random: 'Zufalls-UID',
    yes: 'Ja',
    no: 'Nein',
    stable: 'Die Nummer wirkt stabil.',
    randomNote:
      'Die Nummer beginnt mit 08 und hat 4 Bytes: das ist eine Zufalls-UID. Sie ändert sich bei jedem Kontakt (typisch für Bankkarten), daher ist die Karte als Tag ungeeignet.',
  } as const,
  {
    title: 'Tag inspector',
    none: 'No tag scanned yet. Place a tag on the device or use the simulator.',
    uid: 'UID (MSB first)',
    uidLsb: 'UID (LSB first)',
    length: 'Length',
    bytes: (n: number): string => `${n} ${n === 1 ? 'byte' : 'bytes'}`,
    tech: 'Technology',
    random: 'Random UID',
    yes: 'Yes',
    no: 'No',
    stable: 'The number looks stable.',
    randomNote:
      'The number starts with 08 and has 4 bytes: this is a random UID. It changes with every contact (typical for bank cards), so the card is unsuitable as a tag.',
  },
);

export const DIAGNOSTICS_TEXT = localized(
  {
    title: 'Diagnoselog',
    entries: (n: number): string => `${n} Einträge im Log`,
    export: 'Log exportieren',
    clear: 'Log leeren',
    exported: 'Das Log wurde gespeichert.',
    cleared: 'Das Log wurde geleert.',
    disabled: 'Der Export ist in den Einstellungen ausgeschaltet.',
    privacy:
      'Das Log enthält keine Nutzernamen oder Dateiinhalte; Tag-Nummern und Pfade sind unkenntlich gemacht.',
  } as const,
  {
    title: 'Diagnostic log',
    entries: (n: number): string => `${n} ${n === 1 ? 'entry' : 'entries'} in the log`,
    export: 'Export log',
    clear: 'Clear log',
    exported: 'The log has been saved.',
    cleared: 'The log has been cleared.',
    disabled: 'Export is turned off in the settings.',
    privacy: 'The log contains no user names or file contents; tag numbers and paths are obscured.',
  },
);

export const HELP_TEXT = localized(
  {
    title: 'Hilfe zu NFC und Tags',
    sections: [
      {
        title: 'Wo liegt die NFC-Antenne?',
        body: 'Meist auf der Rückseite oben in der Mitte, bei manchen Geräten nahe der Kamera. Den Tag ruhig auflegen und 1 bis 2 Sekunden warten. Hüllen aus Metall oder dicke Magnete stören.',
      },
      {
        title: 'Welche Tags gehen?',
        body: 'NTAG213/215/216-Sticker funktionieren im Browser am besten. Der Browser liest nur Tags mit NDEF-Format; Hotelkarten und Tonie-Figuren brauchen die Android-App.',
      },
      {
        title: 'Tonie-Figuren',
        body: 'Tonies (SLIX-L) lassen sich im Browser nicht lesen. Klopfmethode der Android-App: Figur flach auflegen und mit dem Finger leicht auf die Rückseite klopfen, bis sie erkannt wird.',
      },
      {
        title: 'Bankkarten und Zufalls-UID',
        body: 'Bank- und Kreditkarten ändern bei jedem Kontakt ihre Nummer (UID beginnt mit 08). TagPlay blockiert sie und sendet nie Daten an Karten. Bitte keine Bankkarten verwenden.',
      },
      {
        title: '125-kHz-Chips',
        body: 'Alte Schlüsselanhänger mit 125 kHz (LF) sind kein NFC und werden nicht erkannt. TagPlay arbeitet mit 13,56 MHz.',
      },
      {
        title: 'Es passiert nichts?',
        body: 'NFC am Handy einschalten, die Seite im Vordergrund lassen und auf „Scan starten“ tippen. Im Tag-Inspektor siehst du, was gelesen wurde. Als Ersatz gibt es den QR-Code und den Simulator.',
      },
    ],
  } as const,
  {
    title: 'Help for NFC and tags',
    sections: [
      {
        title: 'Where is the NFC antenna?',
        body: 'Usually on the back, at the top center; on some devices near the camera. Hold the tag steady and wait 1 to 2 seconds. Metal cases or thick magnets interfere.',
      },
      {
        title: 'Which tags work?',
        body: 'NTAG213/215/216 stickers work best in the browser. The browser only reads tags with NDEF format; hotel cards and Tonie figures need the Android app.',
      },
      {
        title: 'Tonie figures',
        body: 'Tonies (SLIX-L) cannot be read in the browser. Tap method of the Android app: place the figure flat and gently tap the back with a finger until it is recognized.',
      },
      {
        title: 'Bank cards and random UID',
        body: 'Bank and credit cards change their number on every contact (UID starts with 08). TagPlay blocks them and never sends data to cards. Please do not use bank cards.',
      },
      {
        title: '125 kHz chips',
        body: 'Old key fobs with 125 kHz (LF) are not NFC and are not recognized. TagPlay works with 13.56 MHz.',
      },
      {
        title: 'Nothing happens?',
        body: 'Turn on NFC on the phone, keep the page in the foreground and tap “Start scan”. The tag inspector shows what was read. As a fallback there are the QR code and the simulator.',
      },
    ],
  },
);

export const SETTINGS_TEXT = localized(
  {
    title: 'Einstellungen',
    intro:
      'Änderungen gelten sofort. Das graue (i) erklärt eine Einstellung; „geändert“ zeigt Abweichungen vom Standard. Einzelne Tags können davon abweichen (Tag bearbeiten → Wiedergabe – erweitert).',
    searchLabel: 'Einstellung suchen',
    searchPlaceholder: 'z. B. Wiederholen, Farbe, Backup …',
    noResults: (query: string): string => `Keine Einstellung gefunden für „${query}“.`,
    resultCount: (count: number): string =>
      count === 1 ? '1 Einstellung gefunden.' : `${count} Einstellungen gefunden.`,
    changedCount: (count: number): string => `${count} geändert`,
    resetGroup: 'Gruppe zurücksetzen',
    expertTitle: 'Für Fortgeschrittene',
    expertSummary: 'Technik, Sicherheit und Fehlersuche. Normalerweise nicht nötig.',
    changed: 'geändert',
    defaultValue: (value: string): string => `Standard: ${value}`,
    reset: 'Zurücksetzen',
    resetAll: 'Alle Einstellungen zurücksetzen',
    confirmResetAll:
      'Wirklich alle Einstellungen auf den Standard zurücksetzen? Zuordnungen und Verlauf bleiben erhalten.',
    confirmResetAllYes: 'Ja, zurücksetzen',
    resetDone: 'Zurückgesetzt.',
    saved: 'Gespeichert.',
    invalidList: 'Bitte ganze Zahlen mit Komma trennen, z. B. 15, 30, 45.',
    invalidHosts:
      'Bitte nur Server-Namen wie homeassistant.local angeben, getrennt durch Komma (ohne https://).',
    anyHost: 'jeder Server',
    invalidNumber: 'Bitte eine gültige Zahl eingeben.',
    outOfRange: (min: number, max: number): string => `Erlaubt sind Werte von ${min} bis ${max}.`,
    profileTitle: 'Einstellungsprofil',
    profileHint: 'Ein Profil enthält nur Einstellungen (keine Tags, keine Dateien).',
    profileExport: 'Profil exportieren',
    profileImport: 'Profil importieren',
    profileImportMode: 'Beim Import',
    profileMerge: 'Mit bestehenden Werten zusammenführen',
    profileReplace: 'Alle Werte ersetzen',
    profileExported: 'Das Profil wurde gespeichert.',
    profileImported: (applied: number, rejected: number): string =>
      rejected === 0
        ? `${applied} Einstellungen importiert.`
        : `${applied} Einstellungen importiert, ${rejected} ungültige Werte wurden übersprungen.`,
    profileInvalid: 'Die Datei ist kein gültiges Einstellungsprofil.',
    kidsNote:
      'Kindersicherung, PIN und Kindermodus findest du in der Karte „Kindersicherung“ weiter unten.',
  } as const,
  {
    title: 'Settings',
    intro:
      'Changes take effect immediately. The grey (i) explains a setting; “changed” shows deviations from the default. Single tags can deviate (edit tag → Playback – advanced).',
    searchLabel: 'Search settings',
    searchPlaceholder: 'e.g. repeat, color, backup …',
    noResults: (query: string): string => `No setting found for “${query}”.`,
    resultCount: (count: number): string =>
      count === 1 ? '1 setting found.' : `${count} settings found.`,
    changedCount: (count: number): string => `${count} changed`,
    resetGroup: 'Reset group',
    expertTitle: 'For advanced users',
    expertSummary: 'Technology, security and troubleshooting. Usually not needed.',
    changed: 'changed',
    defaultValue: (value: string): string => `Default: ${value}`,
    reset: 'Reset',
    resetAll: 'Reset all settings',
    confirmResetAll: 'Really reset all settings to the default? Assignments and history are kept.',
    confirmResetAllYes: 'Yes, reset',
    resetDone: 'Reset.',
    saved: 'Saved.',
    invalidList: 'Please separate whole numbers with commas, e.g. 15, 30, 45.',
    invalidHosts:
      'Please enter only server names like homeassistant.local, separated by commas (without https://).',
    anyHost: 'any server',
    invalidNumber: 'Please enter a valid number.',
    outOfRange: (min: number, max: number): string => `Allowed values are ${min} to ${max}.`,
    profileTitle: 'Settings profile',
    profileHint: 'A profile contains settings only (no tags, no files).',
    profileExport: 'Export profile',
    profileImport: 'Import profile',
    profileImportMode: 'On import',
    profileMerge: 'Merge with existing values',
    profileReplace: 'Replace all values',
    profileExported: 'The profile has been saved.',
    profileImported: (applied: number, rejected: number): string =>
      rejected === 0
        ? `${applied} ${applied === 1 ? 'setting' : 'settings'} imported.`
        : `${applied} ${applied === 1 ? 'setting' : 'settings'} imported, ${rejected} invalid ${rejected === 1 ? 'value was' : 'values were'} skipped.`,
    profileInvalid: 'The file is not a valid settings profile.',
    kidsNote:
      'You can find parental controls, PIN and kids mode in the “Parental controls” card further down.',
  },
);

export const RECENT_TEXT = localized(
  {
    title: 'Zuletzt verwendet',
    empty: 'Hier erscheinen die zuletzt gestarteten Tags.',
    play: 'Abspielen',
  } as const,
  {
    title: 'Recently used',
    empty: 'The tags you started most recently appear here.',
    play: 'Play',
  },
);

export const NOTICE_TEXT = localized(
  {
    backupNever:
      'Du hast noch kein Backup erstellt. Sichere deine Zuordnungen, falls der Browser Daten löscht.',
    backupDays: (days: number): string =>
      `Dein letztes Backup ist ${days} Tag${days === 1 ? '' : 'e'} alt. Jetzt sichern?`,
    backupNow: 'Jetzt sichern',
    backupLater: 'Morgen erinnern',
    backupSaved: 'Backup gespeichert. Danke!',
    backupCancelled: 'Speichern abgebrochen.',
    accessOne: 'Ein Medienordner braucht neue Freigabe, damit deine Hörspiele abspielen.',
    accessMany: (n: number): string =>
      `${n} Medienordner brauchen neue Freigabe, damit deine Hörspiele abspielen.`,
    accessRenew: 'Freigabe erneuern',
    accessDone: 'Fertig, die Ordner sind freigegeben.',
  } as const,
  {
    backupNever:
      'You have not created a backup yet. Back up your assignments in case the browser deletes data.',
    backupDays: (days: number): string =>
      `Your last backup is ${days} ${days === 1 ? 'day' : 'days'} old. Back up now?`,
    backupNow: 'Back up now',
    backupLater: 'Remind me tomorrow',
    backupSaved: 'Backup saved. Thank you!',
    backupCancelled: 'Saving cancelled.',
    accessOne: 'A media folder needs to be re-authorized so your audio stories can play.',
    accessMany: (n: number): string =>
      `${n} media folders need to be re-authorized so your audio stories can play.`,
    accessRenew: 'Renew access',
    accessDone: 'Done, the folders are authorized.',
  },
);

/** Texts of the privacy card. */
export const PRIVACY_TEXT = localized(
  {
    title: 'Datenschutz',
    intro:
      'TagPlay arbeitet auf diesem Gerät. Es gibt kein Konto, keine Werbung und keine Auswertung deiner Nutzung.',
    storedTitle: 'Was auf diesem Gerät gespeichert wird',
    storedItems: [
      'Deine Tag-Zuordnungen (Name, Aktion, Bild) und der Verlauf der Scans',
      'Deine Einstellungen und der Prüfwert der Eltern-PIN (nicht die PIN selbst)',
      'Cover-Bilder, die du ausgewählt hast',
      'Die Erlaubnis, deine Medienordner zu lesen (die Dateien selbst bleiben, wo sie sind)',
      'Die heutige Spielzeit im Kindermodus und die letzte Sicherungskopie vor einem Import',
    ],
    networkTitle: 'Wann TagPlay ins Internet geht',
    youtubePlayer: 'YouTube-Player in der App',
    youtubePlayerDetail:
      'Nur wenn du ihn benutzt, lädt die Seite den Player von YouTube. Dann sieht YouTube diese Anfrage.',
    youtubePrivacy: 'Datenschutz-Modus für den Player',
    youtubePrivacyDetail: 'Der Player kommt dann von youtube-nocookie.com (weniger Cookies).',
    titles: 'YouTube-Titel nachladen',
    titlesDetail:
      'Fragt bei youtube.com nur nach dem Titel des eingefügten Videos (ohne Cookies, ohne Absender).',
    thumbnails: 'YouTube-Vorschaubilder',
    thumbnailsDetail: 'Lädt das Vorschaubild von i.ytimg.com, wenn ein Tag ein YouTube-Video ist.',
    webhooks: 'Webhooks',
    webhooksDetail:
      'Nur wenn du Webhook-Tags angelegt hast: sendet eine Anfrage an die Adresse, die du eingegeben hast.',
    on: 'An',
    off: 'Aus',
    nothingElse:
      'Darüber hinaus verbindet sich TagPlay mit nichts. Musik und Videos von deinem Gerät verlassen es nie.',
    yourDataTitle: 'Deine Daten',
    eraseHint:
      'Hier löschst du alles, was TagPlay auf diesem Gerät gespeichert hat. Erstelle vorher ein Backup, wenn du etwas behalten willst.',
    eraseButton: 'Alle lokalen Daten löschen',
    eraseQuestion: 'Wirklich alle Daten von TagPlay auf diesem Gerät löschen?',
    eraseDetail:
      'Zuordnungen, Verlauf, Einstellungen, Cover und Ordner-Berechtigungen werden entfernt. Das lässt sich nicht rückgängig machen. Deine Musik- und Videodateien bleiben unberührt.',
    eraseYes: 'Ja, alles löschen',
    cancel: 'Abbrechen',
    erased: 'Alle Daten wurden gelöscht. Die App lädt neu.',
  } as const,
  {
    title: 'Privacy',
    intro:
      'TagPlay works on this device. There is no account, no advertising and no tracking of how you use it.',
    storedTitle: 'What is stored on this device',
    storedItems: [
      'Your tag assignments (name, action, picture) and the scan history',
      'Your settings and the check value of the parent PIN (not the PIN itself)',
      'Cover pictures you chose',
      'The permission to read your media folders (the files themselves stay where they are)',
      "Today's play time in kids mode and the last safety copy before an import",
    ],
    networkTitle: 'When TagPlay goes online',
    youtubePlayer: 'YouTube player in the app',
    youtubePlayerDetail:
      'Only when you use it, the page loads the player from YouTube. YouTube then sees that request.',
    youtubePrivacy: 'Privacy mode for the player',
    youtubePrivacyDetail: 'The player then comes from youtube-nocookie.com (fewer cookies).',
    titles: 'Fetch YouTube titles',
    titlesDetail:
      'Asks youtube.com only for the title of the video you pasted (no cookies, no referrer).',
    thumbnails: 'YouTube thumbnails',
    thumbnailsDetail: 'Loads the thumbnail from i.ytimg.com when a tag is a YouTube video.',
    webhooks: 'Webhooks',
    webhooksDetail: 'Only if you created webhook tags: sends a request to the address you entered.',
    on: 'On',
    off: 'Off',
    nothingElse:
      'Apart from that, TagPlay connects to nothing. Music and videos from your device never leave it.',
    yourDataTitle: 'Your data',
    eraseHint:
      'Here you delete everything TagPlay stored on this device. Create a backup first if you want to keep something.',
    eraseButton: 'Delete all local data',
    eraseQuestion: 'Really delete all TagPlay data on this device?',
    eraseDetail:
      'Assignments, history, settings, covers and folder permissions are removed. This cannot be undone. Your music and video files are not touched.',
    eraseYes: 'Yes, delete everything',
    cancel: 'Cancel',
    erased: 'All data was deleted. The app is reloading.',
  },
);

/** Texts of the advanced mode (tabs, library, history, inspector, help, settings, dialogs). */
export const TAB_TEXT = {
  navLabel: 'Bereiche',
  tabs: {
    start: 'Start & Scan',
    library: 'Bibliothek',
    history: 'Verlauf & Diagnose',
    settings: 'Einstellungen & Daten',
  },
} as const;

export const LIBRARY_TEXT = {
  title: 'Bibliothek',
  searchLabel: 'Suchen',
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
  remove: 'Löschen',
  confirmRemove: (label: string): string =>
    `„${label}“ wirklich löschen? Der Tag selbst bleibt unverändert.`,
  removeYes: 'Ja, löschen',
  removed: 'Gelöscht.',
  played: 'Gestartet.',
  loadFailed: 'Die Bibliothek konnte nicht geladen werden.',
  saved: 'Gespeichert.',
} as const;

export const EDIT_TEXT = {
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
  save: 'Speichern',
  cancel: 'Abbrechen',
} as const;

export const ASSIGN_TEXT = {
  titleNew: 'Tag zuordnen',
  titleRelink: 'Neu verknüpfen',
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
  loadMedia: 'Medienordner durchsuchen',
  loading: 'Suche läuft …',
  noMedia:
    'Keine abspielbaren Dateien gefunden. Medienordner unter „Einstellungen & Daten“ hinzufügen.',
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
} as const;

export const HISTORY_TEXT = {
  title: 'Verlauf',
  empty: 'Noch keine Scans.',
  more: 'Mehr laden',
  clear: 'Verlauf leeren',
  confirmClear: 'Den ganzen Verlauf löschen?',
  clearYes: 'Ja, leeren',
  cleared: 'Verlauf geleert.',
  unknownTag: 'Unbekannter Tag',
  loadFailed: 'Der Verlauf konnte nicht geladen werden.',
  badges: { success: 'OK', unknown: 'Unbekannt', error: 'Fehler' },
  sources: { nfc: 'NFC', simulator: 'Simulator', qr: 'QR', quick_tile: 'Kachel' },
  relink: 'Datei neu verknüpfen',
  count: (shown: number, total: number): string => `${shown} von ${total} Einträgen`,
} as const;

export const INSPECTOR_TEXT = {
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
} as const;

export const DIAGNOSTICS_TEXT = {
  title: 'Diagnoselog',
  entries: (n: number): string => `${n} Einträge im Log`,
  export: 'Log exportieren',
  clear: 'Log leeren',
  exported: 'Das Log wurde gespeichert.',
  cleared: 'Das Log wurde geleert.',
  disabled: 'Der Export ist in den Einstellungen ausgeschaltet.',
  privacy:
    'Das Log enthält keine Nutzernamen oder Dateiinhalte; Tag-Nummern und Pfade sind unkenntlich gemacht.',
} as const;

export const HELP_TEXT = {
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
} as const;

export const SETTINGS_TEXT = {
  title: 'Einstellungen',
  intro: 'Änderungen gelten sofort. Eine Markierung „geändert“ zeigt Abweichungen vom Standard.',
  changed: 'geändert',
  defaultValue: (value: string): string => `Standard: ${value}`,
  reset: 'Zurücksetzen',
  resetCategory: 'Bereich zurücksetzen',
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
  expertNote: 'Experten-Bereich: Änderungen können Funktionen ausschalten.',
} as const;

export const NOTICE_TEXT = {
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
} as const;

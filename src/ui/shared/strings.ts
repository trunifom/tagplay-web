import type { ErrorCode, TagPlayError } from '../../domain/errors';

/**
 * German user-facing messages for every error code (advanced mode: cause + what to do).
 * Typed as Record<ErrorCode, string> so adding a code without a message fails to compile.
 * The simple (kids) mode will use symbols instead of these texts (P1-07).
 */
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  ERR_NFC_UNSUPPORTED: 'NFC wird von diesem Gerät oder Browser nicht unterstützt.',
  ERR_NFC_DISABLED: 'NFC ist ausgeschaltet. Bitte in den Android-Einstellungen aktivieren.',
  ERR_NFC_PERMISSION_DENIED:
    'Der NFC-Zugriff wurde nicht erlaubt. Bitte die Berechtigung erteilen.',
  ERR_NFC_NON_NDEF_WEB:
    'Dieser Tag lässt sich im Browser nicht lesen (kein NDEF-Format). Nutze einen NTAG-Sticker oder die Android-App.',
  ERR_NFC_RANDOM_UID:
    'Diese Karte (z. B. eine Bankkarte) ändert bei jedem Kontakt ihre Nummer und kann nicht verwendet werden.',
  ERR_NFC_TAG_LOST: 'Der Tag wurde zu früh entfernt. Bitte erneut anhalten.',
  ERR_NFC_INTENT_BLOCKED_OS:
    'Das Betriebssystem blockiert den NFC-Start. Bitte die NFC-Einstellungen prüfen.',
  ERR_MEDIA_FILE_NOT_FOUND: 'Die Datei wurde nicht gefunden. Bitte neu verknüpfen.',
  ERR_MEDIA_PERMISSION_REVOKED:
    'Der Zugriff auf den Medienordner wurde entzogen. Bitte die Freigabe erneuern.',
  ERR_MEDIA_SAF_GRANT_LIMIT: 'Das Limit für Ordnerfreigaben ist erreicht.',
  ERR_MEDIA_SAMSUNG_EXT_STORAGE_BUG:
    'Auf diesem Samsung-Gerät ist der externe Speicher eingeschränkt.',
  ERR_MEDIA_CODEC_UNSUPPORTED: 'Dieses Dateiformat kann nicht abgespielt werden.',
  ERR_MEDIA_PICKER_ABORTED: 'Die Auswahl wurde abgebrochen.',
  ERR_YT_APP_NOT_INSTALLED:
    'Die YouTube-App ist nicht installiert. Der Link wird im Browser geöffnet.',
  ERR_YT_OFFLINE: 'Keine Internetverbindung.',
  ERR_YT_INVALID_URL: 'Dieser Link ist kein gültiger YouTube-Link.',
  ERR_YT_OEMBED_FAILED:
    'Titel und Vorschaubild konnten nicht geladen werden. Der Titel lässt sich von Hand eintragen.',
  ERR_YT_BLOCKED_IN_KIDS_MODE: 'Externe Links sind im Kindermodus gesperrt.',
  ERR_STORAGE_QUOTA_EXCEEDED:
    'Der Speicher ist voll. Bitte Platz schaffen oder alte Daten löschen.',
  ERR_BACKUP_INVALID_JSON: 'Die Datei ist kein gültiges TagPlay-Backup.',
  ERR_BACKUP_UNSUPPORTED_SCHEMA:
    'Dieses Backup stammt von einer neueren, nicht unterstützten Version.',
  ERR_BACKUP_PARTIAL_RELINK: 'Einige Dateien konnten nicht automatisch zugeordnet werden.',
  ERR_DB_MIGRATION_FAILED:
    'Auf die lokale Datenbank konnte nicht zugegriffen werden. Bitte die Seite neu laden.',
  ERR_CONFIG_SCHEMA_INVALID: 'Eine Einstellung oder Eingabe ist ungültig.',
  ERR_CONFIG_VALUE_OUT_OF_RANGE: 'Ein Wert liegt außerhalb des erlaubten Bereichs.',
  ERR_PARENTAL_GATE_FAILED: 'Die Elternsperre wurde nicht bestanden.',
  ERR_STORAGE_UNAVAILABLE:
    'Der lokale Speicher ist nicht verfügbar. Bitte die Browser-Einstellungen prüfen oder die Seite neu laden.',
  ERR_MEDIA_AUTOPLAY_BLOCKED:
    'Der Browser hat das automatische Abspielen blockiert. Bitte einmal auf Abspielen tippen.',
  ERR_NFC_INVALID_UID: 'Die gelesene Nummer ist ungültig. Bitte den Tag erneut auflegen.',
  ERR_ACTION_UNAVAILABLE:
    'Diese Aktion ist in den Einstellungen ausgeschaltet oder noch nicht verfügbar.',
  ERR_INTERNAL: 'Ein unerwarteter Fehler ist aufgetreten. Details stehen im Diagnoselog.',
  ERR_BACKUP_TOO_LARGE: 'Die Datei ist zu groß für den Import.',
  ERR_KIDS_QUIET_HOURS:
    'Der Kindermodus ist gerade in der Ruhezeit. Die Zeiten stehen in den Einstellungen (Web-App).',
  ERR_KIDS_TIME_LIMIT:
    'Die Spielzeit für heute ist aufgebraucht. Eltern können sie in der Kindersicherung zurücksetzen.',
  ERR_WEBHOOK_FAILED:
    'Der Webhook konnte nicht gesendet werden. Bitte Internetverbindung und Adresse prüfen.',
};

/** Message for a bare error code (e.g. from a stored history row). */
export function messageForCode(code: ErrorCode): string {
  return ERROR_MESSAGES[code];
}

/** Message for the UI; the technical detail is intentionally not shown here (it goes to the diagnostic log). */
export function messageForError(error: TagPlayError): string {
  return ERROR_MESSAGES[error.code];
}

/** Static UI texts of the backup panel (single place for later translation). */
export const BACKUP_TEXT = {
  title: 'Daten & Backup',
  storageTitle: 'Speicher',
  storageUnknown: 'Der Browser meldet keine Speicherauslastung.',
  storageUsed: (used: string, quota: string, percent: string): string =>
    `${used} von ${quota} belegt (${percent} %)`,
  storageWarn: 'Der Speicher wird knapp. Erstelle ein Backup und räume auf.',
  persistedYes: 'Dauerhaft gesichert: Der Browser löscht die Daten nicht automatisch.',
  persistedNo: 'Nicht dauerhaft gesichert: Der Browser könnte Daten bei Platzmangel löschen.',
  persistedUnsupported: 'Dauerhafte Speicherung wird von diesem Browser nicht unterstützt.',
  persistButton: 'Dauerhaften Speicher anfordern',
  exportTitle: 'Backup erstellen',
  exportHint:
    'Speichert alle Zuordnungen, den Verlauf und die gemeinsamen Einstellungen als JSON-Datei.',
  exportButton: 'Backup exportieren',
  exportDone: (fileName: string): string => `Backup gespeichert: ${fileName}`,
  exportCancelled: 'Speichern abgebrochen.',
  importTitle: 'Backup wiederherstellen',
  importHint: 'Wähle eine TagPlay-Backup-Datei (JSON, auch aus der Android-App).',
  importFileLabel: 'Backup-Datei auswählen',
  importModes: {
    merge: [
      'Zusammenführen',
      'Neue Zuordnungen hinzufügen; bei Konflikten gewinnt die neuere Version.',
    ],
    overwrite: ['Überschreiben', 'Neue hinzufügen; bei Konflikten gewinnt immer das Backup.'],
    replace: [
      'Vollständig ersetzen',
      'Alle vorhandenen Zuordnungen und den Verlauf löschen und durch das Backup ersetzen.',
    ],
  },
  previewTitle: 'Das passiert beim Import',
  previewAdded: (n: number): string => `${n} Zuordnung(en) werden hinzugefügt`,
  previewUpdated: (n: number): string => `${n} Zuordnung(en) werden aktualisiert`,
  previewSkipped: (n: number): string => `${n} Zuordnung(en) bleiben unverändert (lokal neuer)`,
  previewRemoved: (n: number): string => `${n} vorhandene Zuordnung(en) werden gelöscht`,
  previewHistory: (n: number): string => `${n} Verlaufseinträge werden übernommen`,
  previewSettings: (n: number): string => `${n} Einstellung(en) im Backup`,
  destructiveConfirm: 'Ich weiß, dass meine vorhandenen Daten gelöscht werden.',
  confirmButton: 'Jetzt importieren',
  cancelButton: 'Abbrechen',
  importDone: 'Import abgeschlossen.',
  importDoneSettingsRejected: (n: number): string =>
    `${n} ungültige Einstellung(en) wurden ignoriert.`,
  importCancelled: 'Import abgebrochen.',
  readFailed: 'Die Datei konnte nicht gelesen werden.',
} as const;

/** Static UI texts of the scan panel and the simulator drawer. */
export const SCAN_TEXT = {
  title: 'Start & Scan',
  nfcStart: 'NFC-Scan starten',
  nfcStop: 'NFC-Scan beenden',
  qrStart: 'QR-Code scannen',
  qrStop: 'QR-Scan beenden',
  idle: 'Bereit. Starte den Scan und halte dann einen Tag an die Rückseite deines Geräts.',
  nfcScanning: 'NFC-Scan läuft. Halte jetzt einen Tag an die Antenne (meist oben am Rücken).',
  qrScanning: 'Kamera aktiv. Halte einen TagPlay-QR-Code ins Bild.',
  nfcUnsupported:
    'Web NFC gibt es nur in Chrome auf Android (über HTTPS oder localhost). Nutze den QR-Code oder den Simulator.',
  noScanAvailable: 'Hier ist kein Scan möglich. Öffne TagPlay in Chrome auf Android.',
  resultTitle: 'Letztes Ergebnis',
  started: (label: string): string => `Gestartet: ${label}`,
  restarted: (label: string): string => `Neu gestartet: ${label}`,
  toggled: (label: string): string => `Pause/Weiter: ${label}`,
  unknownTag: (tagKey: string): string => `Neuer Tag erkannt: ${tagKey}`,
  assign: 'Jetzt zuordnen',
  ignoredDebounced: 'Derselbe Tag wurde gerade erst gelesen.',
  ignoredPolicy: 'Derselbe Tag noch einmal. Laut Einstellung wird er ignoriert.',
  ignoredDisabled: 'Diese Zuordnung ist deaktiviert.',
  unsupportedAction: (type: string): string =>
    `Die Aktion „${type}“ ist in dieser Version noch nicht verfügbar.`,
  tagLost: 'Tag entfernt.',
  simulatorTitle: 'Tag-Simulator',
  simulatorBadge: 'nur Entwicklung',
  simulatorHint:
    'Spielt Tags nach, ohne NFC-Hardware: Der Tag wird aufgelegt und verschwindet nach kurzer Zeit wieder.',
  simulatorTap: 'Auflegen',
  simulatorDoubleTap: 'Doppel-Tap',
  simulatorRemove: 'Tag entfernen',
  simulatorReadingError: 'readingerror auslösen',
  simulatorCustomLabel: 'Eigene UID',
  simulatorCustomPlaceholder: 'z. B. 04:85:C8:5A:40:2B:80',
  simulatorCustomTap: 'UID auflegen',
} as const;

/** Static UI texts of the media panel (folders and mini player). */
export const MEDIA_TEXT = {
  title: 'Medien',
  foldersTitle: 'Medienordner',
  foldersHint:
    'TagPlay liest Dateien aus diesen Ordnern. Der Zugriff ist rein lesend, es wird nichts verändert oder hochgeladen.',
  noFolders: 'Noch kein Ordner gewählt. Wähle den Ordner mit deinen Hörspielen und Videos.',
  addFolder: 'Medienordner wählen',
  pickerUnsupported:
    'Dein Browser kann keine Ordner auswählen. Nutze Chrome (ab Version 132) auf Android oder am Computer.',
  accessGranted: 'Zugriff erlaubt',
  accessPrompt: 'Zugriff abgelaufen',
  accessDenied: 'Zugriff gesperrt',
  accessUnknown: 'Zugriff nicht prüfbar',
  renewAccess: 'Zugriff erneuern',
  removeFolder: 'Entfernen',
  folderAdded: (name: string): string => `Ordner „${name}“ hinzugefügt.`,
  folderRemoved: 'Ordner entfernt.',
  accessRenewed: 'Zugriff erneuert.',
  playerTitle: 'Player',
  nothingPlaying: 'Es läuft gerade nichts.',
  statusLoading: 'Lädt …',
  statusPlaying: 'Spielt',
  statusPaused: 'Pausiert',
  statusEnded: 'Beendet',
  statusError: 'Fehler',
  previous: 'Vorheriger Titel',
  next: 'Nächster Titel',
  back: (seconds: number): string => `${seconds} Sekunden zurück`,
  forward: (seconds: number): string => `${seconds} Sekunden vor`,
  play: 'Abspielen',
  pause: 'Pause',
  position: 'Position',
} as const;

/** Static UI texts of the YouTube card. */
export const YOUTUBE_TEXT = {
  serviceYoutube: 'YouTube',
  serviceMusic: 'YouTube Music',
  open: (service: string): string => `In ${service} öffnen`,
  openInBrowser: 'Im Browser öffnen',
  close: 'Schließen',
  embedTitle: (title: string): string => `Eingebetteter Player: ${title}`,
  backgroundHint:
    'Ohne YouTube-Premium stoppt YouTube bei ausgeschaltetem Bildschirm. Für Hörspiele eignen sich lokale Dateien.',
} as const;

/** Static UI texts of the sleep timer card. */
export const SLEEP_TEXT = {
  title: 'Schlummermodus',
  hint: 'Pausiert die Wiedergabe nach der gewählten Zeit.',
  minutes: (n: number): string => `${n} Min`,
  finishTrack: 'Aktuellen Titel noch zu Ende spielen',
  cancel: 'Schlummermodus beenden',
  idle: 'Nicht aktiv',
  running: (remaining: string, finishTrack: boolean): string =>
    finishTrack ? `Noch ${remaining}, danach läuft der Titel zu Ende` : `Noch ${remaining}`,
  finishing: 'Zeit abgelaufen: der aktuelle Titel läuft noch zu Ende',
  startFailed: 'Der Schlummermodus konnte nicht gestartet werden.',
} as const;

/** Static UI texts of the share banner. */
export const SHARE_TEXT = {
  title: 'Geteilter Link bereit',
  untitled: 'Ohne Titel',
  serviceYoutube: 'YouTube',
  serviceMusic: 'YouTube Music',
  instruction:
    'Scanne jetzt einen neuen Tag und tippe auf „Jetzt zuordnen“, um den Link damit zu verbinden.',
  discard: 'Verwerfen',
  noPending: 'Es wartet kein geteilter Link auf eine Zuordnung.',
  assigned: (label: string) => `„${label}“ wurde dem Tag zugeordnet.`,
} as const;

/** Texts of the webhook confirmation dialog. */
export const WEBHOOK_TEXT = {
  title: 'Webhook senden?',
  question: (host: string, method: string): string =>
    `Dieser Tag möchte eine Anfrage (${method}) an ${host} senden.`,
  hint: 'Es werden keine Cookies oder persönlichen Daten mitgeschickt.',
  send: 'Senden',
  cancel: 'Abbrechen',
};

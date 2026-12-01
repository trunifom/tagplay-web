import type { ErrorCode, TagPlayError } from '../../domain/errors';
import { localized } from './i18n';

/**
 * German user-facing messages for every error code (advanced mode: cause + what to do).
 * Typed as Record<ErrorCode, string> so adding a code without a message fails to compile.
 * The simple (kids) mode will use symbols instead of these texts (P1-07).
 */
export const ERROR_MESSAGES = localized<Record<ErrorCode, string>>(
  {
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
  },
  {
    ERR_NFC_UNSUPPORTED: "This device or browser doesn't support NFC.",
    ERR_NFC_DISABLED: 'NFC is turned off. Please turn it on in the Android settings.',
    ERR_NFC_PERMISSION_DENIED: 'NFC access was not allowed. Please grant the permission.',
    ERR_NFC_NON_NDEF_WEB:
      "This tag can't be read in the browser (no NDEF format). Use an NTAG sticker or the Android app.",
    ERR_NFC_RANDOM_UID:
      'This card (e.g. a bank card) changes its number every time it is touched and cannot be used.',
    ERR_NFC_TAG_LOST: 'The tag was removed too soon. Please hold it there again.',
    ERR_NFC_INTENT_BLOCKED_OS:
      'The operating system is blocking NFC from starting. Please check the NFC settings.',
    ERR_MEDIA_FILE_NOT_FOUND: "The file wasn't found. Please link it again.",
    ERR_MEDIA_PERMISSION_REVOKED:
      'Access to the media folder was removed. Please renew the permission.',
    ERR_MEDIA_SAF_GRANT_LIMIT: 'The limit for folder permissions has been reached.',
    ERR_MEDIA_SAMSUNG_EXT_STORAGE_BUG: 'External storage is restricted on this Samsung device.',
    ERR_MEDIA_CODEC_UNSUPPORTED: "This file format can't be played.",
    ERR_MEDIA_PICKER_ABORTED: 'The selection was cancelled.',
    ERR_YT_APP_NOT_INSTALLED:
      'The YouTube app is not installed. The link will open in the browser.',
    ERR_YT_OFFLINE: 'No internet connection.',
    ERR_YT_INVALID_URL: "This link isn't a valid YouTube link.",
    ERR_YT_OEMBED_FAILED:
      "The title and preview image couldn't be loaded. You can enter the title by hand.",
    ERR_YT_BLOCKED_IN_KIDS_MODE: 'External links are blocked in kids mode.',
    ERR_STORAGE_QUOTA_EXCEEDED: 'Storage is full. Please free up space or delete old data.',
    ERR_BACKUP_INVALID_JSON: "This file isn't a valid TagPlay backup.",
    ERR_BACKUP_UNSUPPORTED_SCHEMA: 'This backup comes from a newer version that is not supported.',
    ERR_BACKUP_PARTIAL_RELINK: "Some files couldn't be assigned automatically.",
    ERR_DB_MIGRATION_FAILED: "The local database couldn't be accessed. Please reload the page.",
    ERR_CONFIG_SCHEMA_INVALID: 'A setting or entry is invalid.',
    ERR_CONFIG_VALUE_OUT_OF_RANGE: 'A value is outside the allowed range.',
    ERR_PARENTAL_GATE_FAILED: "The parental gate wasn't passed.",
    ERR_STORAGE_UNAVAILABLE:
      'Local storage is not available. Please check the browser settings or reload the page.',
    ERR_MEDIA_AUTOPLAY_BLOCKED: 'The browser blocked automatic playback. Please tap Play once.',
    ERR_NFC_INVALID_UID:
      'The number that was read is invalid. Please hold the tag against the device again.',
    ERR_ACTION_UNAVAILABLE: 'This action is turned off in the settings or not available yet.',
    ERR_INTERNAL: 'An unexpected error occurred. Details are in the diagnostic log.',
    ERR_BACKUP_TOO_LARGE: 'The file is too large to import.',
    ERR_KIDS_QUIET_HOURS:
      'Kids mode is currently in quiet hours. The times are in the settings (web app).',
    ERR_KIDS_TIME_LIMIT:
      "Today's play time is used up. Parents can reset it in the parental controls.",
    ERR_WEBHOOK_FAILED:
      "The webhook couldn't be sent. Please check the internet connection and the address.",
  },
);

const UNKNOWN_ERROR = localized(
  { text: 'Etwas ist schiefgelaufen. Einzelheiten stehen im Diagnose-Protokoll.' },
  { text: 'Something went wrong. Details are in the diagnostic log.' },
);

/**
 * Message for a bare error code (e.g. from a stored history row). The code may come from an imported backup or
 * from a newer version of the app, so an unknown code gets a general message instead of an empty line.
 */
export function messageForCode(code: string): string {
  return (ERROR_MESSAGES as Record<string, string | undefined>)[code] ?? UNKNOWN_ERROR.text;
}

/** Message for the UI; the technical detail is intentionally not shown here (it goes to the diagnostic log). */
export function messageForError(error: TagPlayError): string {
  return messageForCode(error.code);
}

/** Static UI texts of the backup panel (single place for later translation). */
export const BACKUP_TEXT = localized(
  {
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
    undoTitle: 'Letzten Import rückgängig machen',
    undoInfo: (when: string, mappings: number, history: number): string =>
      `Vor dem Import am ${when} wurde der alte Stand aufgehoben (${mappings} Zuordnung(en), ${history} Verlaufseinträge).`,
    undoWarning: 'Alle Änderungen seit diesem Import gehen verloren.',
    undoButton: 'Import rückgängig machen',
    undoConfirm: 'Ja, zurückholen',
    undoDone: 'Der Stand vor dem Import wurde wiederhergestellt.',
    undoKept: 'Der alte Stand wurde zum Rückgängigmachen aufgehoben.',
    undoSkipped:
      'Der alte Stand wurde nicht aufgehoben (zu groß oder in den Einstellungen ausgeschaltet). Rückgängigmachen ist nicht möglich.',
    importDoneSettingsRejected: (n: number): string =>
      `${n} ungültige Einstellung(en) wurden ignoriert.`,
    importCancelled: 'Import abgebrochen.',
    readFailed: 'Die Datei konnte nicht gelesen werden.',
  } as const,
  {
    title: 'Data & backup',
    storageTitle: 'Storage',
    storageUnknown: "The browser doesn't report storage usage.",
    storageUsed: (used: string, quota: string, percent: string): string =>
      `${used} of ${quota} used (${percent}%)`,
    storageWarn: 'Storage is running low. Create a backup and clean up.',
    persistedYes: "Permanently protected: the browser won't delete the data automatically.",
    persistedNo: 'Not permanently protected: the browser may delete data when space runs low.',
    persistedUnsupported: "This browser doesn't support permanent storage.",
    persistButton: 'Request permanent storage',
    exportTitle: 'Create backup',
    exportHint: 'Saves all assignments, the history and the shared settings as a JSON file.',
    exportButton: 'Export backup',
    exportDone: (fileName: string): string => `Backup saved: ${fileName}`,
    exportCancelled: 'Saving cancelled.',
    importTitle: 'Restore backup',
    importHint: 'Choose a TagPlay backup file (JSON, also from the Android app).',
    importFileLabel: 'Choose backup file',
    importModes: {
      merge: ['Merge', 'Add new assignments; if there is a conflict, the newer version wins.'],
      overwrite: ['Overwrite', 'Add new ones; if there is a conflict, the backup always wins.'],
      replace: [
        'Replace everything',
        'Delete all existing assignments and the history and replace them with the backup.',
      ],
    },
    previewTitle: 'This is what happens on import',
    previewAdded: (n: number): string =>
      `${n} ${n === 1 ? 'assignment' : 'assignments'} will be added`,
    previewUpdated: (n: number): string =>
      `${n} ${n === 1 ? 'assignment' : 'assignments'} will be updated`,
    previewSkipped: (n: number): string =>
      `${n} ${n === 1 ? 'assignment stays' : 'assignments stay'} unchanged (newer locally)`,
    previewRemoved: (n: number): string =>
      `${n} existing ${n === 1 ? 'assignment' : 'assignments'} will be deleted`,
    previewHistory: (n: number): string =>
      `${n} history ${n === 1 ? 'entry' : 'entries'} will be imported`,
    previewSettings: (n: number): string =>
      `${n} ${n === 1 ? 'setting' : 'settings'} in the backup`,
    destructiveConfirm: 'I understand that my existing data will be deleted.',
    confirmButton: 'Import now',
    cancelButton: 'Cancel',
    importDone: 'Import complete.',
    undoTitle: 'Undo last import',
    undoInfo: (when: string, mappings: number, history: number): string =>
      `The old state from before the import on ${when} was kept (${mappings} ${mappings === 1 ? 'assignment' : 'assignments'}, ${history} history ${history === 1 ? 'entry' : 'entries'}).`,
    undoWarning: 'All changes made since this import will be lost.',
    undoButton: 'Undo import',
    undoConfirm: 'Yes, restore',
    undoDone: 'The state before the import was restored.',
    undoKept: 'The old state was kept so the import can be undone.',
    undoSkipped:
      'The old state was not kept (too large or switched off in the settings). Undoing is not possible.',
    importDoneSettingsRejected: (n: number): string =>
      `${n} invalid ${n === 1 ? 'setting was' : 'settings were'} ignored.`,
    importCancelled: 'Import cancelled.',
    readFailed: "The file couldn't be read.",
  },
);

/** Static UI texts of the scan panel and the simulator drawer. */
export const SCAN_TEXT = localized(
  {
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
    stopped: (label: string): string => `Gestoppt: ${label}`,
    skipped: (label: string): string => `Nächster Titel: ${label}`,
    unknownTag: (tagKey: string): string => `Neuer Tag erkannt: ${tagKey}`,
    assign: 'Jetzt zuordnen',
    editMode: 'Bearbeiten-Modus: Tags nicht abspielen, sondern zum Zuordnen öffnen',
    editHint:
      'Bearbeiten-Modus an: Lege einen Tag auf, um ihn neu zuzuordnen oder zu programmieren. Es wird nichts abgespielt.',
    editNew: (tagKey: string): string => `Neuer Tag (${tagKey}) wird zum Zuordnen geöffnet.`,
    editKnown: (label: string): string => `„${label}“ wird zum Bearbeiten geöffnet.`,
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
  } as const,
  {
    title: 'Start & scan',
    nfcStart: 'Start NFC scan',
    nfcStop: 'Stop NFC scan',
    qrStart: 'Scan QR code',
    qrStop: 'Stop QR scan',
    idle: 'Ready. Start the scan, then hold a tag to the back of your device.',
    nfcScanning:
      'NFC scan running. Now hold a tag to the antenna (usually near the top of the back).',
    qrScanning: 'Camera active. Hold a TagPlay QR code in view.',
    nfcUnsupported:
      'Web NFC is only available in Chrome on Android (over HTTPS or localhost). Use the QR code or the simulator.',
    noScanAvailable: "Scanning isn't possible here. Open TagPlay in Chrome on Android.",
    resultTitle: 'Last result',
    started: (label: string): string => `Started: ${label}`,
    restarted: (label: string): string => `Restarted: ${label}`,
    toggled: (label: string): string => `Pause/Resume: ${label}`,
    stopped: (label: string): string => `Stopped: ${label}`,
    skipped: (label: string): string => `Next track: ${label}`,
    unknownTag: (tagKey: string): string => `New tag detected: ${tagKey}`,
    assign: 'Assign now',
    editMode: 'Edit mode: open tags for assigning instead of playing them',
    editHint:
      'Edit mode is on: hold a tag to the phone to assign or reprogram it. Nothing is played.',
    editNew: (tagKey: string): string => `New tag (${tagKey}) is opened for assigning.`,
    editKnown: (label: string): string => `“${label}” is opened for editing.`,
    ignoredDebounced: 'That same tag was just read.',
    ignoredPolicy: 'The same tag again. According to the settings, it is ignored.',
    ignoredDisabled: 'This assignment is turned off.',
    unsupportedAction: (type: string): string =>
      `The action "${type}" isn't available in this version yet.`,
    tagLost: 'Tag removed.',
    simulatorTitle: 'Tag simulator',
    simulatorBadge: 'development only',
    simulatorHint:
      'Simulates tags without NFC hardware: the tag is placed and disappears again after a short time.',
    simulatorTap: 'Place tag',
    simulatorDoubleTap: 'Double tap',
    simulatorRemove: 'Remove tag',
    simulatorReadingError: 'Trigger readingerror',
    simulatorCustomLabel: 'Custom UID',
    simulatorCustomPlaceholder: 'e.g. 04:85:C8:5A:40:2B:80',
    simulatorCustomTap: 'Place UID',
  },
);

/** Static UI texts of the media panel (folders and mini player). */
export const MEDIA_TEXT = localized(
  {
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
    shuffleOff: 'Zufall: aus',
    shuffleOn: 'Zufall: an',
    repeatOff: 'Wiederholen: aus',
    repeatAll: 'Wiederholen: ganze Liste',
    repeatOne: 'Wiederholen: ein Titel',
  } as const,
  {
    title: 'Media',
    foldersTitle: 'Media folders',
    foldersHint:
      'TagPlay reads files from these folders. Access is read-only; nothing is changed or uploaded.',
    noFolders: 'No folder chosen yet. Choose the folder with your audio stories and videos.',
    addFolder: 'Choose media folder',
    pickerUnsupported:
      "Your browser can't pick folders. Use Chrome (version 132 or later) on Android or on a computer.",
    accessGranted: 'Access allowed',
    accessPrompt: 'Access expired',
    accessDenied: 'Access blocked',
    accessUnknown: "Access can't be checked",
    renewAccess: 'Renew access',
    removeFolder: 'Remove',
    folderAdded: (name: string): string => `Folder "${name}" added.`,
    folderRemoved: 'Folder removed.',
    accessRenewed: 'Access renewed.',
    playerTitle: 'Player',
    nothingPlaying: 'Nothing is playing right now.',
    statusLoading: 'Loading …',
    statusPlaying: 'Playing',
    statusPaused: 'Paused',
    statusEnded: 'Finished',
    statusError: 'Error',
    previous: 'Previous track',
    next: 'Next track',
    shuffleOff: 'Shuffle: off',
    shuffleOn: 'Shuffle: on',
    repeatOff: 'Repeat: off',
    repeatAll: 'Repeat: whole list',
    repeatOne: 'Repeat: one track',
    back: (seconds: number): string => `Back ${seconds} ${seconds === 1 ? 'second' : 'seconds'}`,
    forward: (seconds: number): string =>
      `Forward ${seconds} ${seconds === 1 ? 'second' : 'seconds'}`,
    play: 'Play',
    pause: 'Pause',
    position: 'Position',
  },
);

/** Static UI texts of the YouTube card. */
export const YOUTUBE_TEXT = localized(
  {
    serviceYoutube: 'YouTube',
    serviceMusic: 'YouTube Music',
    open: (service: string): string => `In ${service} öffnen`,
    openInBrowser: 'Im Browser öffnen',
    close: 'Schließen',
    embedTitle: (title: string): string => `Eingebetteter Player: ${title}`,
    autoOpenBlocked:
      'Der Browser hat das automatische Öffnen blockiert. Tippe auf einen der Knöpfe, dann öffnet sich YouTube.',
    backgroundHint:
      'Ohne YouTube-Premium stoppt YouTube bei ausgeschaltetem Bildschirm. Für Hörspiele eignen sich lokale Dateien.',
  } as const,
  {
    serviceYoutube: 'YouTube',
    serviceMusic: 'YouTube Music',
    open: (service: string): string => `Open in ${service}`,
    openInBrowser: 'Open in browser',
    close: 'Close',
    embedTitle: (title: string): string => `Embedded player: ${title}`,
    autoOpenBlocked:
      'The browser blocked opening it automatically. Tap one of the buttons and YouTube opens.',
    backgroundHint:
      'Without YouTube Premium, YouTube stops when the screen is off. Local files work better for audio stories.',
  },
);

/** Static UI texts of the sleep timer card. */
export const SLEEP_TEXT = localized(
  {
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
  } as const,
  {
    title: 'Sleep timer',
    hint: 'Pauses playback after the chosen time.',
    minutes: (n: number): string => `${n} min`,
    finishTrack: 'Let the current track finish',
    cancel: 'Stop sleep timer',
    idle: 'Not active',
    running: (remaining: string, finishTrack: boolean): string =>
      finishTrack ? `${remaining} left, then the track finishes` : `${remaining} left`,
    finishing: 'Time is up: the current track will finish playing',
    startFailed: "The sleep timer couldn't be started.",
  },
);

/** Static UI texts of the share banner. */
export const SHARE_TEXT = localized(
  {
    title: 'Geteilter Link bereit',
    untitled: 'Ohne Titel',
    serviceYoutube: 'YouTube',
    serviceMusic: 'YouTube Music',
    instruction:
      'Scanne jetzt einen neuen Tag und tippe auf „Jetzt zuordnen“, um den Link damit zu verbinden.',
    discard: 'Verwerfen',
    noPending: 'Es wartet kein geteilter Link auf eine Zuordnung.',
    assigned: (label: string) => `„${label}“ wurde dem Tag zugeordnet.`,
  } as const,
  {
    title: 'Shared link ready',
    untitled: 'Untitled',
    serviceYoutube: 'YouTube',
    serviceMusic: 'YouTube Music',
    instruction: 'Now scan a new tag and tap "Assign now" to connect the link to it.',
    discard: 'Discard',
    noPending: 'No shared link is waiting for an assignment.',
    assigned: (label: string) => `"${label}" was assigned to the tag.`,
  },
);

/** Texts of the webhook confirmation dialog. */
export const WEBHOOK_TEXT = localized(
  {
    title: 'Webhook senden?',
    question: (host: string, method: string): string =>
      `Dieser Tag möchte eine Anfrage (${method}) an ${host} senden.`,
    hint: 'Es werden keine Cookies oder persönlichen Daten mitgeschickt.',
    send: 'Senden',
    cancel: 'Abbrechen',
  },
  {
    title: 'Send webhook?',
    question: (host: string, method: string): string =>
      `This tag wants to send a request (${method}) to ${host}.`,
    hint: 'No cookies or personal data are sent along.',
    send: 'Send',
    cancel: 'Cancel',
  },
);

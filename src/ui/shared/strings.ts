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
};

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

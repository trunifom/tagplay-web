# Persistenz und Backup (P1-03) - Playbook fuer KI-Agenten

Alle Module sind in src/storage/ (IndexedDB/Dexie) bzw. src/domain/backup/ (reine Logik). **Kein Modul wirft**: jede Operation liefert `Result<T, TagPlayError>`.

## Datenbank (Dexie, `TagPlayDb`)
| Tabelle | Schluessel / Indizes | Inhalt |
| --- | --- | --- |
| `settings_overrides` | `path` | GUI-Overrides, eine Zeile je Blatt (P1-01) |
| `mappings` | `id`, **`&tagKey` (unique)**, `updatedAt`, `enabled` | Tag -> Aktion |
| `history` | `id`, `tagKey`, `scannedAt` | Scan-Protokoll |
| `media_handles` | `id`, `addedAt` | gemerkte FSA-Handles (P1-05 nutzt sie) |

**Schema-Regel:** Eine bestehende `version(n)` nie aendern; immer `version(n+1)` ergaenzen, damit Nutzerdaten migriert werden (Test: `db-schema.test.ts`).

## Repositories (alle ohne Throw)
- `MappingRepository`: `create` (validiert, tagKey eindeutig), `get`, `getByTagKey`, `list({search, enabledOnly})`, `count`, `update` (re-validiert, bumpt `updatedAt`), `savePlaybackState` (bumpt `updatedAt` **nicht**), `delete` (idempotent).
- `HistoryRepository`: `record` (kappt in derselben Transaktion auf `storage.historyMaxEntries`, ueberspringt `unknown` wenn `recordUnknownTagsInHistory` aus), `list({limit, offset, tagKey})` neueste zuerst, `count`, `clear`.
- `MediaHandleRepository`: `add`, `get`, `list`, `remove`.
- `StorageHealth`: `ensurePersistence()` (beachtet `pwa.storage.requestPersistentStorage`), `requestPersistence()` (Button, fragt immer), `getUsage()` (inkl. Warnschwelle `pwa.storage.quotaWarnPercent`).
- `createStorageServices(...)` verdrahtet alles mit der **live** Config; nie Einstellungen cachen.

## Backup (JSON v1)
`BackupService.exportBackup/exportFile/previewImport/importBackup`.
1. **Validieren zuerst** (`validateBackup`): Schema, jede Aktion, eindeutige ids/tagKeys, Datumsformate; Groessenlimit `pwa.backup.maxImportFileMb`. Fehler: `ERR_BACKUP_INVALID_JSON` bzw. `ERR_BACKUP_UNSUPPORTED_SCHEMA`.
2. **Plan** (`planImport`, rein/ohne DB): Konflikte je `tagKey`.
   - `merge`: neuere `updatedAt` gewinnt. `overwrite`: Backup gewinnt. `replace`: alles loeschen, Backup uebernehmen.
   - Lokale ID bleibt bei Konflikt erhalten; kollidierende fremde IDs werden neu vergeben; History wird per ID dedupliziert und auf die finale Mapping-ID umgebogen.
3. **Atomar schreiben:** Mappings + History in **einer** Dexie-Transaktion (Loeschen vor Einfuegen wegen Unique-Index).
4. **Einstellungen danach** ueber `BackupSettingsPort`. Schlaegt das fehl -> **Rollback** der DB aus dem Snapshot; schlaegt auch das fehl -> `ERR_DB_MIGRATION_FAILED` mit beiden Ursachen.
5. **Nur geteilte Wurzeln** (`SHARED_SETTINGS_ROOTS`, ohne `pwa`) werden exportiert/importiert. `replace` behaelt vorhandene `pwa`-Overrides.

## Datei speichern
`saveTextFile` (src/adapters/file-saver.ts): bevorzugt `showSaveFilePicker`, **`await writable.close()` ist Pflicht** (Flush). Abbruch durch den Nutzer = `'cancelled'`, kein Fehler. Fallback: Download-Link, `revokeObjectURL` verzoegert.

## UI
`renderBackupPanel(root, deps)` (src/ui/shared/backup-panel.ts): Speicheranzeige, Export, gefuehrter Import (Vorschau, Modus, Bestaetigung bei `replace`). Fehlertexte nur ueber `messageForError` (src/ui/shared/strings.ts, `Record<ErrorCode, string>` - neue Codes brauchen einen Text, sonst Compile-Fehler). Technische Details nie anzeigen, nur loggen.

## Notbehelf-Codes (Risikoregister R-09)
Doppeltes Mapping fuer denselben Tag und unbekannte Mapping-ID: `ERR_CONFIG_SCHEMA_INVALID` mit `technicalDetail`.

## Tests
`createTestDb()` (tests/unit/db-helper.ts) liefert je Test eine isolierte fake-indexeddb-DB; `factories.ts` baut gueltige Testdaten; Abdeckung der Storage-Schicht: 100 %.

## Schema v3 (Erweiterungen nach P1-09)
- Tabelle `kv` (key, value): App-Zustand, kein Teil des Backups (`app.firstRunAt`, `backup.lastAt`, `backup.reminderSnoozedUntil`, spaeter Spielzeit). Zugriff nur ueber `KvRepository` (Result, nie werfen).
- Tabelle `covers` (id, dataUri, createdAt): Cover-Bilder als kleine, validierte Data-URIs (jpeg/png/webp, <= 200.000 Zeichen); Zugriff ueber `CoverRepository`.
- Regel: Neue Tabellen immer als neue Dexie-Version, bestehende Versionen nie aendern; Upgrade-Test in db-schema.test.ts.

## Import: Rollback und "rueckgaengig" (R-10)
- `importBackup`: validieren -> eine Dexie-Transaktion (lesen, planen, schreiben; liest zusaetzlich die Cover als Snapshot) -> Einstellungen (ein ConfigStore-Commit = alles oder nichts) -> bei Fehler `rollback` (Zuordnungen, Verlauf **und Cover** aus dem Snapshot) -> bei Erfolg `saveUndo`.
- `saveUndo` legt `backup.undo` (voller Stand inkl. Cover und aller Overrides) und `backup.undoInfo` (Datum, Zahlen) im KV ab, nur wenn die Groesse `pwa.backup.undoMaxMb` nicht uebersteigt; sonst wird eine aeltere Kopie geloescht (sie waere irrefuehrend). Fehler beim Speichern gehen nur ins Diagnoselog (`undoAvailable: false`), der Import bleibt gueltig.
- `undoLastImport`: eine Transaktion (Zuordnungen, Verlauf, Cover leeren und neu schreiben), dann `settings.restoreOverrides`; erst nach Erfolg werden die KV-Eintraege entfernt, bei einem Fehler bleibt die Kopie erhalten (Wiederholen moeglich). `undoInfo` liest nur die kleine Zusammenfassung (UI-Refresh darf nicht die ganze Kopie parsen).
- `createConfigBackupPort`: `snapshotOverrides` (Kopie aller Overrides) und `restoreOverrides` (`importProfile` im Modus replace; Geraete-Geheimnisse wie der PIN-Hash bleiben).
- Die Sicherungskopie ist Geraetezustand: nicht exportieren, nicht in Profile. Das Backup-Panel zeigt den Block nur, wenn `deps.backup.undoInfo` existiert.

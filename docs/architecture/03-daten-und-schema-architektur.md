# Daten- und Schema-Architektur (TagPlay Web)

## Überblick

```mermaid
flowchart TB
  subgraph UI["UI (src/ui/shared)"]
    P["BackupPanel"]
  end
  subgraph Domain["Domain (rein, ohne DOM/IndexedDB)"]
    V["validateBackup / validateMapping"]
    PL["planImport<br/>(Konfliktregeln)"]
  end
  subgraph Storage["Storage (src/storage)"]
    BS["BackupService"]
    MR["MappingRepository"]
    HR["HistoryRepository"]
    MH["MediaHandleRepository"]
    SH["StorageHealth"]
    PORT["ConfigBackupPort"]
  end
  DB[("IndexedDB 'tagplay'<br/>settings_overrides · mappings · history · media_handles")]
  CS["ConfigStore"]
  P --> BS
  P --> SH
  BS --> V --> PL
  BS --> DB
  MR --> DB
  HR --> DB
  MH --> DB
  BS --> PORT --> CS
  SH -.->|navigator.storage| Browser[(Browser)]
```

## Tabellen (Dexie-Schema v3)
| Tabelle | Primärschlüssel | Weitere Indizes | Hinweis |
| --- | --- | --- | --- |
| settings_overrides | path | - | ein Blatt je Zeile (P1-01) |
| mappings | id | **&tagKey (unique)**, updatedAt, enabled | ein Tag hat genau eine Zuordnung |
| history | id | tagKey, scannedAt | wird auf `storage.historyMaxEntries` gekappt |
| media_handles | id | addedAt | FSA-Handles (strukturell klonbar) |
| kv | key | - | App-Zustand als Schluessel/Wert: Backup-Erinnerung, Spielzeit (`kids.playTime`), Fehlversuche der Elternsperre (`parental.attempts`), Undo-Kopie des letzten Imports (`backup.undo`, `backup.undoInfo`) |
| covers | id | - | Cover-Bilder als Data-URI (`cover:<id>`), auf `pwa.covers.maxEdgePx` verkleinert |

Versionsregel: bestehende Versionen sind unveränderlich, jede Änderung ist eine neue `version(n+1)`. Der Test simuliert ein Update von v1 auf v2 mit vorhandenen Overrides; v3 (kv, covers) ist rein additiv.

## JSON v1 (kanonischer Austausch)
- `backup.v1.schema.json` ist der Vertrag. `validateBackup` prüft strenger als das Schema: jede Aktion (`validateTagAction`), eindeutige `id`/`tagKey`, ISO-Datumsformate mit Zeitzone, bekannte `triggeredBy`/`outcome`/`errorCode`-Werte.
- Export: Mappings (älteste zuerst), Verlauf (chronologisch), `settingsOverrides` nur der **geteilten Wurzeln**; `sourcePlatform: "pwa"`.
- Web-only-Einstellungen (`pwa.*`) sind bewusst nicht Teil des Backups (ADR-006).

## Import-Algorithmus (`planImport` + `BackupService`)
1. Text lesen (Größenlimit), JSON parsen, validieren. Nichts wird geschrieben, solange ein Schritt scheitert.
2. Konflikte je `tagKey` (Modus `merge`/`overwrite`/`replace`, siehe ADR-007). Lokale IDs bleiben bestehen, kollidierende IDs werden neu vergeben, History wird per ID dedupliziert und auf die endgültige Mapping-ID umgehängt.
3. **Eine** Transaktion über `mappings` und `history`: löschen -> (ggf. History leeren) -> `bulkPut` -> History kappen.
4. Einstellungen über den `BackupSettingsPort` (ConfigStore validiert, ungültige Werte -> Fallback + Bericht).
5. Fehler in Schritt 4 -> Rollback der Datenbank aus dem vorher gelesenen Snapshot.

## Fehlerabbildung
| Situation | Code |
| --- | --- |
| Kein JSON / strukturell falsch / zu groß | ERR_BACKUP_INVALID_JSON |
| schemaVersion != 1 | ERR_BACKUP_UNSUPPORTED_SCHEMA |
| Speicher voll (QuotaExceededError, auch in Dexie `inner`) | ERR_STORAGE_QUOTA_EXCEEDED |
| Sonstige IndexedDB-Fehler, Rollback fehlgeschlagen | ERR_DB_MIGRATION_FAILED |
| Doppelter tagKey, unbekannte Mapping-ID (Notbehelf, R-09) | ERR_CONFIG_SCHEMA_INVALID |

## Performance (Pflichtenheft 9.1)
`getByTagKey` nutzt den Unique-Index (Scan-Hot-Path, L02). Die Suche (L04) arbeitet im Speicher auf der geladenen Liste; die Messung mit 2.000 Tags liegt als Test vor (library-domain.test.ts, P1-08, < 50 ms). Export/Import (L03) laufen als je eine Transaktion.

## Import mit Rueckgaengig-Funktion
```mermaid
sequenceDiagram
  participant UI as Backup-Panel
  participant S as BackupService
  participant DB as IndexedDB
  participant C as ConfigStore
  UI->>S: importBackup(text, mode)
  S->>S: validieren (nichts geschrieben bei Fehler)
  S->>DB: Transaktion: Snapshot lesen, planen, schreiben
  S->>C: snapshotOverrides, dann importSharedOverrides (ein Commit)
  alt Einstellungen scheitern
    S->>DB: Rollback aus Snapshot (Zuordnungen, Verlauf, Cover)
    S-->>UI: Fehler
  else Erfolg
    S->>DB: kv backup.undo + backup.undoInfo (wenn klein genug)
    S-->>UI: Report (undoAvailable)
  end
  UI->>S: undoLastImport()
  S->>DB: Transaktion: alten Stand zurueckschreiben
  S->>C: restoreOverrides
  S->>DB: Kopie entfernen
```
Die Sicherungskopie liegt im KV-Speicher (nicht im Backup/Export) und ist auf `pwa.backup.undoMaxMb` begrenzt. Es gibt genau eine Kopie (der letzte Import), damit der Speicherbedarf beschraenkt bleibt.

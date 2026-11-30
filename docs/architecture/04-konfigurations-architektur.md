# Konfigurations-Architektur (TagPlay Web)

Umsetzung von ADR-002 (Dreistufiges Dual-Konfigurationssystem) in Task P1-01. Siehe auch ADR-003 (Validierung/Fallback) und ADR-004 (Build-Sync).

## Datenfluss

```mermaid
flowchart LR
  subgraph Build["Build / Dev-Start"]
    A["config/*.json<br/>(Defaults + env.dev/prod)"] -->|"sync-config: Ajv + Constraints"| B["src/generated/<br/>project-config.json"]
  end
  subgraph Runtime["Laufzeit (Browser)"]
    B --> C["composeLayered()<br/>Defaults < env"]
    D[("IndexedDB<br/>settings_overrides")] -->|"load + sanitize"| E["ConfigStore"]
    C --> E
    E -->|"subscribe (Live-Update)"| F["UI / Theme-Engine"]
    F -->|"setOverride / reset / import"| E
    E -->|"save (atomar)"| D
  end
```

## Bausteine
| Baustein | Pfad | Verantwortung |
| --- | --- | --- |
| Result / TagPlayError | src/domain/result.ts, errors.ts | Typisiertes Fehlermodell, Katalog deckungsgleich mit errors.v1.schema.json (per Test abgesichert) |
| ConfigMerger | src/domain/config/merge.ts | Deterministisches Deep-Merge, Arrays/Skalare ersetzen, gehaertet gegen Prototype Pollution |
| Pfad-Helfer | src/domain/config/paths.ts | get/set/delete per Punkt-Pfad, Blatt-Flattening, JSON-Gleichheit, tiefe Kopie |
| Constraints | src/domain/config/constraints.ts | Mini-JSON-Schema-Pruefung, EXTRA_CONSTRAINTS, dynamische Grenzen aus nfc.profiles.json |
| Sanitizer | src/domain/config/sanitize.ts | Prueft partielle Overrides gegen Referenz, Schema und Bereiche; verwirft Ungueltiges (Fallback) |
| Projekt-Komposition | src/domain/config/project-config.ts | composeBase/composeLayered, validateBundle (Build-Regeln), typisierte Sicht |
| ConfigStore | src/domain/config/config-store.ts | Reaktiver Store: Live-Updates, Reset, Profil-Export/-Import, serialisierte Schreibzugriffe |
| Override-Repository | src/storage/settings-repository.ts, db.ts | Dexie-Tabelle settings_overrides (eine Zeile je Blatt), atomares Speichern, Fehler-Mapping |
| Build-Sync | scripts/sync-config*.ts | Validierung + Erzeugung des Bundles, Vite-Plugin und CLI |
| Theme-Engine | src/ui/shared/theme.ts | Schreibt Tokens als CSS-Variablen (--tp-*) bei jeder Config-Aenderung |

Die Domaenenschicht kennt weder DOM noch IndexedDB; Persistenz kommt ueber das Interface `OverrideRepository`.

## Web-only Einstellungen (config/web.defaults.json)
Einstellungen, die nur die PWA betreffen (Backup-Dialog, Verlaufsseite, Log-Puffer, QR-/Simulator-Timing, Speicher-Warnung), liegen unter der Wurzel `pwa` in einer eigenen Datei. Sie sind per GUI aenderbar und stehen im Einstellungsprofil, werden aber bewusst nicht in das JSON-v1-Backup exportiert, damit der geteilte Vertrag mit tagplay-android unveraendert bleibt (ADR-006).

Zu den Web-only Einstellungen gehoert seit P1-05 auch `pwa.media.*` (Dateiendungen, Scan-Grenzen, OPFS-Cache, Positionsanzeige, Standard-Sortierung). Listen werden jetzt elementweise validiert (`items`, `minItems` im Constraint-Modell).

## Zusammengefuehrter Baum
`app.defaults.json` bildet die Wurzel (ui, kids, nfc, media, storage, debug). Hinzu kommen `features` (features.flags.json), `themes` und `layout` (ui.themes.json) sowie `nfcProfiles` (nfc.profiles.json). Danach folgt die env-Datei, zuletzt die GUI-Overrides. Per GUI aenderbar sind nur ui, kids, nfc, media, storage, debug und features.

## Kernregeln
1. **Fallback statt Abbruch:** Ungueltige gespeicherte/importierte Werte werden einzeln verworfen (Wert der unteren Ebene gilt) und als TagPlayError gemeldet (Pflichtenheft 9.2: "Sicherer Fallback auf Code-Default").
2. **Strikte Schreib-API:** `setOverride` weist Ungueltiges mit Result-Fehler ab; der Zustand bleibt unveraendert.
3. **Abweichung = Wert != Default:** Overrides gleich dem Default werden nicht gespeichert, dadurch ist die Markierung im GUI exakt.
4. **Atomar + Rollback:** Speichern in einer Dexie-Transaktion (clear + bulkPut); bei Fehlern bleibt Zustand und Datenbank unveraendert, Listener werden nicht benachrichtigt.
5. **Serialisierung:** Schreiboperationen laufen in einer Promise-Kette; keine Lost Updates bei schnellen GUI-Aenderungen.
6. **Invalide Code-Configs brechen den Build ab:** Der Build-Sync prueft Defaults und env-Dateien (inkl. unbekannter Schluessel).

## Profil-Format (Export/Import)
```json
{ "schemaVersion": 1, "kind": "tagplay-config-profile", "exportedAt": "2026-11-30T09:00:00.000Z",
  "overrides": { "ui": { "mode": "simple" } } }
```
`overrides` hat dieselbe Form wie `settingsOverrides` im Backup-Envelope (backup.v1.schema.json) und ist damit in P1-03 direkt im JSON-v1-Backup wiederverwendbar. Import: Modus `merge` oder `replace`; ungueltige Werte werden verworfen und im Bericht aufgefuehrt.

## Qualitaetsnachweise
Coverage-Gates in vite.config.ts: src/domain >= 95 %, src/storage 100 %, src/ui/shared >= 90 %. Erreicht in P1-01: 100 % (siehe docs/project-management/05-abnahmeprotokoll.md).

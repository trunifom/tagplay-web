# Config-Engine (P1-01) - Playbook fuer KI-Agenten

Single Source of Truth fuer alle anpassbaren Parameter. Magiewerte im Code sind verboten (Guardrail 5).

## Ebenen (hoeher gewinnt)
1. config/app.defaults.json, ui.themes.json, features.flags.json, nfc.profiles.json und die web-only Datei web.defaults.json (Wurzel `pwa`) -> `composeBase()`
2. config/env.dev.json bzw. env.prod.json (Auswahl ueber `import.meta.env.PROD`) -> `composeLayered()`
3. GUI-Overrides aus IndexedDB (Tabelle `settings_overrides`, eine Zeile pro Blatt) -> `ConfigStore`

Der zusammengefuehrte Baum ist `EffectiveConfig` (src/domain/config/types.ts). Teile aus features.flags.json liegen unter `features`, Themes unter `themes`/`layout`, NFC-Profile unter `nfcProfiles`.

## So benutzt du die Config
```ts
const store = await createConfigStore({ project: projectConfig, environment, repository });
store.getSnapshot().effective.nfc.debounceMs;          // lesen
store.subscribe((snapshot) => render(snapshot));         // Live-Updates
const r = await store.setOverride('nfc.debounceMs', 1500); // Result<ConfigSnapshot>
await store.resetOverride('nfc.debounceMs');            // Blatt ODER Kategorie ("nfc")
await store.resetAll();
store.isOverridden('nfc.debounceMs'); store.getDefault('nfc.debounceMs'); // Abweichungsmarkierung
store.exportProfile(); await store.importProfile(json, 'merge' | 'replace');
```
- Pfade sind Punkt-getrennt. Kein direktes Lesen von config/*.json im Anwendungscode - immer ueber den Store.
- Der Store ist mit `MemoryRepository` (tests/unit/helpers.ts) ohne IndexedDB testbar.

## Verbindliche Semantik
- **Grenzwert-Fallback beim Laden/Importieren:** ungueltige Werte werden pro Schluessel verworfen, es gilt der Wert der unteren Ebene; jeder verworfene Wert erscheint als `TagPlayError` in `snapshot.issues` (und im `onIssue`-Hook fuer den DiagnosticLogger ab P1-02).
- **`setOverride` ist strikt:** ungueltige Werte liefern `Err` (ERR_CONFIG_VALUE_OUT_OF_RANGE bzw. ERR_CONFIG_SCHEMA_INVALID), der Zustand bleibt unveraendert.
- **Overrides gleich Default werden entfernt** (keine falsche Abweichungsmarkierung).
- **Rollback:** schlaegt `repository.save` fehl, bleibt der alte Zustand; kein Listener-Aufruf.
- **Serialisierung:** Schreibzugriffe laufen nacheinander (keine Lost Updates).
- **Nur diese Wurzeln sind per GUI aenderbar:** ui, kids, nfc, media, storage, debug, features, pwa. Das JSON-v1-Backup enthaelt nur die geteilten Wurzeln (`SHARED_SETTINGS_ROOTS`, ohne `pwa`); das Einstellungsprofil enthaelt alle. themes, layout, nfcProfiles und schemaVersion sind code-only.
- Gefaehrliche Schluessel (`__proto__`, `constructor`, `prototype`) werden in Merge, Pfaden und Repository abgewiesen.

## Fehlercodes in diesem Modul
| Situation | Code |
| --- | --- |
| Typ/Struktur/unbekannter Schluessel | ERR_CONFIG_SCHEMA_INVALID |
| Wert ausserhalb Bereich/Enum | ERR_CONFIG_VALUE_OUT_OF_RANGE |
| Profil kein JSON-Objekt / falsche `kind` | ERR_BACKUP_INVALID_JSON |
| Profil mit fremder schemaVersion | ERR_BACKUP_UNSUPPORTED_SCHEMA |
| IndexedDB voll | ERR_STORAGE_QUOTA_EXCEEDED |
| Sonstige IndexedDB-Fehler | ERR_DB_MIGRATION_FAILED (Notbehelf, siehe Risikoregister R-06) |

## Wertebereiche (Quelle)
- Aus schemas/settings.v1.schema.json: ui.mode/theme, kids.parentalGateType, kids.maxVolumePercent (10-100), nfc.debounceMs, nfc.sameTagPolicy, storage.historyMaxEntries (50-2000), debug.logLevel.
- Aus EXTRA_CONSTRAINTS (Pflichtenheft 6.2): buttonSizeScale 1.0-1.5, gridColumns 2|3, minTouchTargetDp >= 64, buttonGapDp >= 12, alle Boolean-Typen, Enums fuer youtubeOpenMode/feedbackSoundProfile/autoRelinkStrategy, positive Ganzzahlen.
- Aus EXTRA_CONSTRAINTS fuer `pwa.*` (Web-only): Importmodus, Dateiname-Praefix (`^[A-Za-z0-9_-]{1,40}$`), Verlaufsseite 10-500, Log-Puffer 50-5000, Quota-Warnung 1-99 %, QR-Intervall 50-2000 ms usw.
- Dynamisch aus nfc.profiles.json: Grenzen von nfc.debounceMs (debounceBoundsMs.min/max).

## Bekannte Stolpersteine
- settings.v1.schema.json verlangt `ui.simple`, definiert es aber nicht unter `properties`; Ajv laeuft deshalb mit `strictRequired: false`. Schema nur in beiden Repos gemeinsam aendern.
- `src/generated/project-config.json` ist nicht eingecheckt; bei "Cannot find module ../generated/project-config.json" zuerst `npm run sync:config`.
- Vite-Config darf keine TS-Domaenenmodule importieren (nativer Config-Loader); der Sync laeuft deshalb als Kindprozess.

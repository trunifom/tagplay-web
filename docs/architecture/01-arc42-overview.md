# arc42 Architektur-Uebersicht (TagPlay Web - PWA-Prototyp)

## 1. Qualitaetsziele
1. Zuverlaessigkeit & Fehlerfreiheit: Typisiertes Result<T, TagPlayError>, >= 90 % Coverage im Domaenenkern.
2. Kindgerechte & intuitive UX: Dual-Design (Einfacher Modus >= 64-80 dp + Parental Gate vs. Erweiterter Modus).
3. Konfigurierbarkeit: 3-stufige Config-Hierarchie (Code-Defaults -> Env-Overrides -> GUI-Overrides).
4. Portabilitaet & Datenschutz: 100 % Local-First, verlustfreier JSON-v1-Austausch zwischen tagplay-web und tagplay-android.

## 2. Schichtentrennung
- Domain: Plattformunabhaengige Regeln (UID-Normalisierung, Debounce, Aktions-Routing, Config-Merge, Error-Mapping).
- Adapters / Platform: NFC, Dateisystem (FSA/OPFS bzw. SAF), Medienwiedergabe, externe Intents.
- Storage: Dexie/IndexedDB (App 1) bzw. Room/DataStore (App 2).
- UI: Simple/Kids Mode + Advanced Mode auf derselben Datenbasis.

## 3. Bausteinsicht (Stand P1-02)
- Domain: Result/TagPlayError, ErrorMapper, Config-Engine (ConfigMerger, Sanitizer, ConfigStore), NfcTagNormalizer, DebounceStateMachine, YouTubeUrlParser, TagAction/ActionExecutorRegistry, DiagnosticLogger - ohne DOM/IndexedDB-Abhaengigkeit. Siehe 05-error-handling-und-sicherheit.md.
- Storage: Dexie-DB `tagplay` (Schema v3: settings_overrides, mappings, history, media_handles, kv, covers), Repositories, BackupService (atomarer JSON-v1-Import mit Rollback), StorageHealth. Siehe 03-daten-und-schema-architektur.md.
- Adapters: Web NFC, QR (BarcodeDetector + Kamera), Tag-Simulator, Datei-Speichern; Domain-Pipeline `ScanPipeline` verbindet alle Eingaenge mit Mapping, Aktion und Verlauf. Siehe 06-tag-eingang-und-scan-pipeline.md.
- App-Schicht (src/app): MediaController verbindet FSA, OPFS-Cache, MediaPlayer, Media Session und Repositories (Resume). Siehe 07-lokale-medien.md.
- UI/shared: Medien-Panel, Scan-Panel, Simulator-Drawer, Backup-Panel, Theme-Engine (CSS-Variablen aus ui.themes.json) und Status-Shell; Kinderansicht (ui/simple) und Verwaltung mit vier Tabs (ui/advanced) siehe Kapitel 09 und 10.
- Build: Config-Sync (Ajv + Constraints) als Vite-Plugin/CLI, PWA ueber vite-plugin-pwa (generateSW).
- Detailsicht: 04-konfigurations-architektur.md

## Deployment
Die PWA ist statisch (`dist/`) und braucht kein Backend. Veroeffentlicht wird sie ueber GitHub Pages (`.github/workflows/pages.yml`, Quelle "GitHub Actions"); die Adresse folgt dem Muster `https://<Benutzer>.github.io/<Repository>/`. Weil Project Pages unter einem Unterpfad liegen, kennt der Build einen Basispfad (`BASE_PATH`, `src/pwa/base-path.ts`): Vite-`base`, Manifest-`start_url`/`scope`/`share_target.action` und die Share-Route der App folgen ihm; Icons im Manifest sind relativ. HTTPS ist Voraussetzung fuer Web NFC, Kamera und Service Worker (`localhost` zaehlt ebenfalls als sicher).

## 4. Technologie-Stand (P1-01)
Vite 8, TypeScript 6 (strict, noUncheckedIndexedAccess), Tailwind 4, Dexie 4, Vitest 5 + fake-indexeddb, ESLint 10 (typed), Prettier 3, vite-plugin-pwa 2. Exakte Versionen: package-lock.json.

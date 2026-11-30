# Changelog

## [Unreleased]
### Added
- P1-03: Dexie-Schema v2 (mappings mit Unique-tagKey, history, media_handles) inkl. Migration von v1; MappingRepository, HistoryRepository (Kappung auf historyMaxEntries), MediaHandleRepository, StorageHealth (persist/estimate, Warnschwelle).
- P1-03: JSON-v1-Backup: strenge Validierung, Konfliktmodi (Zusammenfuehren/Ueberschreiben/Ersetzen), Vorschau, atomarer Import mit Rollback, nur geteilte Einstellungs-Wurzeln; Datei speichern mit showSaveFilePicker + close() und Download-Fallback.
- P1-03: UI: Backup-Panel (Speicheranzeige, Export, gefuehrter Import mit Bestaetigung), deutsche Fehlertexte fuer alle Fehlercodes.
- P1-03: Doku: docs/ai-agents/06-persistence-and-backup.md, docs/user/05-backup-und-migration.md, docs/architecture/03-daten-und-schema-architektur.md, ADR-007; GitHub-README ueberarbeitet.
- Web-only Settings-Datei config/web.defaults.json (Wurzel `pwa`) inkl. Validierung (Build-Sync), Constraints, GUI-Override und Doku (ADR-006); DiagnosticLogger-Puffergroesse jetzt live aus `pwa.diagnostics.logBufferSize`.
- P1-02: Domaenenkern: NfcTagNormalizer (`normalizeTag`/`admitTag`: UID-Normalisierung, NfcV-Inversion, Random-UID-Block, techHint), DebounceStateMachine (Same-Tag-Policy, live aus der Config), YouTubeUrlParser (alle Formate, `si`-Bereinigung, Schema-/Host-Allowlist), TagAction-Union mit Validierung, ActionExecutorRegistry, ErrorMapper und DiagnosticLogger (Ringpuffer 500, Schwaerzung sensibler Daten, JSON-Export).
- P1-02: Alle Fixtures aus test-fixtures/ (nfc-uids, youtube-urls, backup-v1.sample) laufen als Tests; Vertragstest zwischen `ACTION_TYPES` und backup.v1.schema.json.
- P1-02: Doku: docs/ai-agents/05-domain-core.md, docs/user/04-medien-und-youtube.md, docs/user/07-fehlerbehebung-faq.md, docs/architecture/05-error-handling-und-sicherheit.md, ADR-005.
- P1-01: PWA-Geruest (Vite 8, TypeScript strict + noUncheckedIndexedAccess, Tailwind 4, vite-plugin-pwa mit Manifest und PNG-Icons), ESLint/Prettier/Vitest-Toolchain und Abnahme-Gate `npm run verify`.
- P1-01: Build-Sync `scripts/sync-config.ts` (Vite-Plugin + CLI): validiert config/*.json (JSON-Schema, Wertebereiche, Merge je Umgebung) und bricht bei Fehlern den Build ab.
- P1-01: Config-Engine in src/domain/config (Deep-Merge, Validierung mit Grenzwert-Fallback, reaktiver ConfigStore mit Reset je Parameter/Kategorie/alles sowie Profil-Export/-Import), Result/TagPlayError gemaess errors.v1.schema.json.
- P1-01: IndexedDB-Persistenz der GUI-Overrides (Dexie, Tabelle settings_overrides) und Theme-Engine (CSS-Variablen aus ui.themes.json, Live-Update).
- P1-01: Doku: docs/ai-agents/04-config-engine.md, docs/user/06-einstellungen-referenz.md, docs/architecture/04-konfigurations-architektur.md, ADR-003, ADR-004, docs/project-management/05-abnahmeprotokoll.md.
- docs/PFLICHTENHEFT.md (Master-Pflichtenheft) im Repository abgelegt.
- Git-Remote origin (https://github.com/trunifom/tagplay-web.git) verknuepft; Git-Workflow dokumentiert (nur lokale Commits, niemals pushen).
- Initiales Projekt-Grundgeruest, VS-Code-Konfiguration, geteilte JSON-Schemas v1, Projekt-Settingdateien (config/*.json), Test-Fixtures und 4-Saeulen-Dokumentation.

### Changed
- P1-02: `mapStorageError` nutzt den zentralen ErrorMapper; main.ts protokolliert Config-Probleme ueber den DiagnosticLogger statt per Konsole.

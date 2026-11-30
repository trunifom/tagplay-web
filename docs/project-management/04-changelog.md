# Changelog

## [Unreleased]
### Added
- P1-01: PWA-Geruest (Vite 8, TypeScript strict + noUncheckedIndexedAccess, Tailwind 4, vite-plugin-pwa mit Manifest und PNG-Icons), ESLint/Prettier/Vitest-Toolchain und Abnahme-Gate `npm run verify`.
- P1-01: Build-Sync `scripts/sync-config.ts` (Vite-Plugin + CLI): validiert config/*.json (JSON-Schema, Wertebereiche, Merge je Umgebung) und bricht bei Fehlern den Build ab.
- P1-01: Config-Engine in src/domain/config (Deep-Merge, Validierung mit Grenzwert-Fallback, reaktiver ConfigStore mit Reset je Parameter/Kategorie/alles sowie Profil-Export/-Import), Result/TagPlayError gemaess errors.v1.schema.json.
- P1-01: IndexedDB-Persistenz der GUI-Overrides (Dexie, Tabelle settings_overrides) und Theme-Engine (CSS-Variablen aus ui.themes.json, Live-Update).
- P1-01: Doku: docs/ai-agents/04-config-engine.md, docs/user/06-einstellungen-referenz.md, docs/architecture/04-konfigurations-architektur.md, ADR-003, ADR-004, docs/project-management/05-abnahmeprotokoll.md.
- docs/PFLICHTENHEFT.md (Master-Pflichtenheft) im Repository abgelegt.
- Git-Remote origin (https://github.com/trunifom/tagplay-web.git) verknuepft; Git-Workflow dokumentiert (nur lokale Commits, niemals pushen).
- Initiales Projekt-Grundgeruest, VS-Code-Konfiguration, geteilte JSON-Schemas v1, Projekt-Settingdateien (config/*.json), Test-Fixtures und 4-Saeulen-Dokumentation.

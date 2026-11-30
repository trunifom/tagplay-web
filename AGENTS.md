# AGENTS.md - TagPlay Web (PWA-Prototyp)

## Auftrag
Dieses Repository implementiert App 1 (Phase 1: Tasks P1-01 bis P1-09) gemaess docs/project-management/02-aufgabenplan-wbs.md und docs/PFLICHTENHEFT.md (falls dort abgelegt).

## Befehle (ab P1-01 aktiv)
- Typpruefung: npm run typecheck
- Lint & Format: npm run lint und npm run format:check
- Unit- & Integrationstests: npm run test:unit
- E2E-Tests: npm run test:e2e
- Gesamtpruefung (Abnahme-Gate): npm run verify

## Unveraenderliche Regeln
1. TypeScript strict: true und noUncheckedIndexedAccess: true; kein any.
2. Alle Fehler typisiert ueber Result<T, TagPlayError> (schemas/errors.v1.schema.json) - keine stummen catch {}.
3. Alle anpassbaren Parameter aus ConfigStore (config/*.json + env.*.json + IndexedDB-Overrides).
4. Chrome 132+ File System Access API nur mit mode: 'read' fuer Medienordner; relativePath rekursiv selbst bauen (nicht resolve()); bei showSaveFilePicker() zwingend await writable.close().
5. Web NFC readingerror (Non-NDEF) freundlich abfangen; 4-Byte-Random-UIDs (08) blockieren; keine versteckten YouTube-Embeds (< 200x200 px).
6. Nach jedem Task alle 4 Dokumentationen (AGENTS.md/docs/ai-agents, docs/user, docs/project-management, docs/architecture) synchronisieren.
7. Git: Niemals pushen (kein git push, auch nicht mit --force oder ueber Tools/API) - ausschliesslich lokal committen (nach jedem abgeschlossenen Task bzw. sinnvollen Teilschritt). Pushen macht immer der Mensch. Details: docs/ai-agents/03-git-workflow.md.

## Git-Server-Repository
- GitHub (remote origin): https://github.com/trunifom/tagplay-web.git
- Dieses Repo gehoert ausschliesslich zu tagplay-web. Das Schwesterprojekt tagplay-android (https://github.com/trunifom/tagplay-android.git) liegt in einem separaten Ordner und darf von hier aus weder committet noch veraendert noch gepusht werden. Vor jedem Commit: pwd und git remote -v pruefen.

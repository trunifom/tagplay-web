# AGENTS.md - TagPlay Web (PWA-Prototyp)

## Auftrag
Dieses Repository implementiert App 1 (Phase 1: Tasks P1-01 bis P1-09) gemaess docs/project-management/02-aufgabenplan-wbs.md und docs/PFLICHTENHEFT.md (verbindliche Spezifikation).

## Befehle
- Typpruefung: npm run typecheck
- Lint & Format: npm run lint und npm run format:check
- Unit- & Integrationstests: npm run test:unit
- E2E-Tests: npm run test:e2e
- Gesamtpruefung (Abnahme-Gate): npm run verify (typecheck, lint, format:check, test:unit mit Coverage-Schwellen, build); npm run verify:full zusaetzlich mit den Playwright-Suiten
- Offline-/Service-Worker-Test gegen den Produktions-Build: npm run test:e2e:offline
- Weitere Browser (Firefox, WebKit): npm run test:e2e:browsers (einmalig npx playwright install firefox webkit)
- Lighthouse gegen den Produktions-Build: npm run lighthouse (vorher npm run build, CHROME_PATH setzen)
- Formatieren: npm run format
- Unterpfad-Build (GitHub Pages): Umgebungsvariable BASE_PATH, z. B. BASE_PATH=/tagplay-web/ npm run build. Veroeffentlichung: .github/workflows/pages.yml (Details: docs/ai-agents/12-release-and-device-check.md)
- Config-Sync einzeln: npm run sync:config (validiert config/*.json und erzeugt src/generated/project-config.json; laeuft automatisch vor dev, build, typecheck und test:unit sowie als Vite-Plugin)
- Dev-Server: npm run dev (http://localhost:5173, fuer echte Web-NFC-Tests: adb reverse tcp:5173 tcp:5173)

## Projektstruktur
- src/domain/ - plattformfreier Kern (inkl. scan/pipeline.ts, nfc/tag-input.ts, backup/): Result/TagPlayError (errors.ts, result.ts), error-mapper.ts, config/ (Merge, Validierung, ConfigStore), nfc/ (Normalizer, Debounce), youtube/ (URL-Parser, Intent, Embed, Share), parental/ (Rechenaufgabe, Fehlversuch-Limit, PIN, ParentalGate), library/ (Suche, Filter, Tag-Inspektor), src/domain/config/catalog.ts (Katalog der GUI-Einstellungen), src/domain/config/settings-layout.ts (Anordnung der Einstellungs-Maske: Gruppen, Reihenfolge, ausgeblendete Eintraege), actions/ (TagAction, Registry, playback-options.ts: Wiederholen/Zufall pro Tag als optionale Zusatzfelder, siehe docs/ai-agents/08), diagnostics/ (DiagnosticLogger). Kein Zugriff auf DOM, IndexedDB oder fetch. Details: docs/ai-agents/05-domain-core.md
- src/storage/ - Dexie-DB (db.ts, Schema v3: + kv, covers), Repositories (Mappings, History, Media-Handles, Overrides), BackupService, StorageHealth, services.ts (Verdrahtung mit der Live-Config). Details: docs/ai-agents/06-persistence-and-backup.md
- src/adapters/ - Browser-Anbindung: file-saver.ts, pin-hasher.ts (PBKDF2), feedback-sound.ts, Tag-Eingaenge (web-nfc-adapter.ts, qr-barcode-adapter.ts, tag-simulator-adapter.ts, camera.ts, browser-capabilities.ts). Details: docs/ai-agents/07-tag-input-and-scan-pipeline.md
- src/app/ - Orchestrierung ueber Domaene und Adapter (media-controller.ts: lokale Medien; youtube-controller.ts, modifier-controller.ts, share-controller.ts: YouTube-Karte, Modifikationskarten, geteilte Links; parental-controller.ts: Moduswechsel und Elternsperre; library-controller.ts: Bibliothek, Zuordnen, Verlauf; webhook-controller.ts: Webhook-Tags, siehe docs/ai-agents/09; play-time-tracker.ts + domain/kids/safety.ts: Spielzeit-/Ruhezeit-Grenzen, siehe docs/ai-agents/10); src/app/composition/ - die Verdrahtung (context, media-stack, input-stack, action-stack, layout, library-views, advanced-view, kids-view), main.ts ruft sie nur auf. Details: docs/ai-agents/08-local-media.md, 09-youtube-and-modifiers.md, 10-kids-mode-and-parental-gate.md
- src/ui/shared/ - Theme-Engine (theme.ts, color.ts, palettes.ts: Farbwelt mit Kontrastgarantie), Status-Shell, Backup-Panel (backup-panel.ts), YouTube-Karte, Sleep-Timer-Panel, Share-Panel, Texte (strings.ts); src/pwa/manifest.ts (Manifest inkl. Share Target); src/ui/simple/ (Kinderansicht, Gate-Dialog, Feedback, Texte), src/ui/advanced/ (vier Tabs: Tab-Leiste, Bibliothek, Zuordnen-Dialog, Verlauf, Diagnose, Settings-GUI, Kindersicherungs-Karte). Details: docs/ai-agents/11-advanced-mode-and-settings.md. Details: docs/ai-agents/10-kids-mode-and-parental-gate.md.
- scripts/ - Build-Sync (sync-config.ts, CLI, Vite-Plugin), Icon-Generator (generate-icons.mjs, manuell: node scripts/generate-icons.mjs), e2e-browsers.mjs und lighthouse-check.mjs (hinter den npm-Skripten).
- tests/e2e/ - Playwright gegen den Dev-Server (npm run test:e2e, Browser: npx playwright install chromium); tests/e2e-prod/ - Playwright gegen den Produktions-Build (npm run test:e2e:offline). Details: docs/ai-agents/12-release-and-device-check.md
- tests/unit/ - Vitest (Konvention: eine Testdatei pro Modul, Fixtures aus test-fixtures/ und config/).
- Details zur Config-Engine: docs/ai-agents/04-config-engine.md

## Unveraenderliche Regeln
1. TypeScript strict: true und noUncheckedIndexedAccess: true; kein any.
2. Alle Fehler typisiert ueber Result<T, TagPlayError> (schemas/errors.v1.schema.json) - keine stummen catch {}.
3. Alle anpassbaren Parameter aus ConfigStore (config/*.json + env.*.json + IndexedDB-Overrides).
4. Chrome 132+ File System Access API nur mit mode: 'read' fuer Medienordner; relativePath rekursiv selbst bauen (nicht resolve()); bei showSaveFilePicker() zwingend await writable.close().
5. Web NFC readingerror (Non-NDEF) freundlich abfangen; 4-Byte-Random-UIDs (08) blockieren; keine versteckten YouTube-Embeds (< 200x200 px).
6. Nach jedem Task alle 4 Dokumentationen (AGENTS.md/docs/ai-agents, docs/user, docs/project-management, docs/architecture) synchronisieren.
7. Git: Niemals pushen (kein git push, auch nicht mit --force oder ueber Tools/API) - ausschliesslich lokal committen (nach jedem abgeschlossenen Task bzw. sinnvollen Teilschritt). Pushen macht immer der Mensch. Details: docs/ai-agents/03-git-workflow.md.
8. Web-only Einstellungen liegen in config/web.defaults.json (Wurzel `pwa`, nicht im geteilten Vertrag mit tagplay-android, nicht im JSON-v1-Backup). Geteilte Einstellungen weiterhin nur in app.defaults.json/features.flags.json.
9. Code-Kommentare sind englisch, Dokumentation ist deutsch. Jede neue Funktion/Klasse bekommt einen Kommentar zum Zweck und zu Fehlerverhalten. Sichtbare UI-Texte stehen in den Textmodulen als `localized(de, en)` (src/ui/shared/i18n.ts, siehe docs/ai-agents/11) - nie als Literale in Komponenten.
10. Neue oder geaenderte Einstellung = immer alle vier Schritte: (a) Wert in config/app.defaults.json bzw. config/features.flags.json, (b) Typ in src/domain/config/types.ts (EffectiveConfig), (c) Wertebereich im Schema oder in EXTRA_CONSTRAINTS (src/domain/config/constraints.ts), (d) Test + Eintrag in docs/user/06-einstellungen-referenz.md. Fuer das Einstellungs-GUI kommen dazu: Katalog-Eintrag (src/domain/config/catalog.ts, englische Texte in src/ui/advanced/catalog-texts.ts) und ein Platz in einer Gruppe von src/domain/config/settings-layout.ts (dort legt man auch Reihenfolge und Ausblenden fest; settings-layout.test.ts prueft, dass jeder Eintrag genau einmal platziert ist). Die geteilten Vertragsdateien (schemas/, config/, test-fixtures/) nie nur in einem der beiden Repos aendern.

## Git-Server-Repository
- GitHub (remote origin): https://github.com/trunifom/tagplay-web.git
- Dieses Repo gehoert ausschliesslich zu tagplay-web. Das Schwesterprojekt tagplay-android (https://github.com/trunifom/tagplay-android.git) liegt in einem separaten Ordner und darf von hier aus weder committet noch veraendert noch gepusht werden. Vor jedem Commit: pwd und git remote -v pruefen.

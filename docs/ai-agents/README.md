# Dokumentation fuer KI-Agenten (TagPlay Web - PWA-Prototyp)

Ergaenzung zu AGENTS.md fuer die Umsetzung von TagPlay Web - PWA-Prototyp (Phase 1: P1-01 bis P1-09).

## Dateien
- 01-coding-guardrails.md - Unveraenderliche Verbote & Sicherheitsregeln
- 02-definition-of-done.md - Verbindliche Abnahme-Checkliste pro Task
- 03-git-workflow.md - Git-Server-Repository, Commit-Pflicht, striktes Push-Verbot, Trennung der beiden Projekte
- 04-config-engine.md - ConfigStore-API, Merge-Hierarchie, Grenzwert-Fallback, Fehlercodes, Stolpersteine (ab P1-01)
- 05-domain-core.md - Normalizer, Debounce, YouTube-Parser, TagAction/Registry, ErrorMapper, DiagnosticLogger (ab P1-02)
- 06-persistence-and-backup.md - Dexie-Schema, Repositories, Backup-Import (Konflikte, Rollback), Datei speichern (ab P1-03)
- 07-tag-input-and-scan-pipeline.md - TagInputSource, Web NFC, Simulator, QR, ScanPipeline-Reihenfolge und Regeln (ab P1-04)
- 08-local-media.md - FSA (read-only), OPFS-Cache, Player, Media Session, Resume, Berechtigungen (ab P1-05)
- 09-youtube-and-modifiers.md - YouTube-Karte (Intent-Link, Embed-Policy), Modifikationskarten, Sleep-Timer, Share Target (ab P1-06)
- 10-kids-mode-and-parental-gate.md - Kinderansicht, Parental Gate (Rechnen/Halten/PIN/Admin-Tag), Krabblermodus, Feedback, Playwright (ab P1-07)
- 11-advanced-mode-and-settings.md - Vier Tabs, Bibliothek, Zuordnen, Verlauf, Tag-Inspektor, Settings-GUI und Katalog (ab P1-08)
- 12-release-and-device-check.md - Befehle (verify, e2e, offline), Archiv-Export, Geraetetest-Checkliste (P1-09)
- ../PFLICHTENHEFT.md - Verbindliche Gesamtspezifikation

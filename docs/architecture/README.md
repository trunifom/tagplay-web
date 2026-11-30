# Software-Architektur (TagPlay Web - PWA-Prototyp - arc42)

- 01-arc42-overview.md - Qualitaetsziele, Kontext, Bausteine & Laufzeitsicht
- adr/ADR-001-two-stage-shared-contract.md - Zweistufige App-Strategie & JSON v1
- 08-youtube-und-modifikationskarten.md - YouTube-Karte, Intent-Link, Embed-Policy, Sleep-Timer, Share Target
- adr/ADR-010-youtube-card-modifiers-share-target.md - 1-Tap-Karte, Modifikationskarten, Share Target
- 07-lokale-medien.md - FSA, OPFS, Player, Media Session, Berechtigungen, Grenzen
- adr/ADR-009-local-media-access-and-playback.md - read-only FSA, OPFS-Cache, Start-statt-Toggle
- 06-tag-eingang-und-scan-pipeline.md - Eingangsquellen, Pipeline, Sequenz, Web-NFC-Grenzen
- adr/ADR-008-input-abstraction-and-scan-pipeline.md - Eingabe-Abstraktion, zentrale Pipeline, markNotStarted
- 03-daten-und-schema-architektur.md - Datenbank-Schema, JSON v1, Import-Algorithmus, Fehlerabbildung
- adr/ADR-007-atomic-backup-import.md - Atomarer Import, Konfliktmodi, Rollback
- 04-konfigurations-architektur.md - Config-Engine: Datenfluss, Bausteine, Kernregeln, Profil-Format
- 05-error-handling-und-sicherheit.md - Result/TagPlayError, ErrorMapper, Sicherheitsregeln im Domaenenkern
- adr/ADR-006-web-only-settings-file.md - Web-only Einstellungen in config/web.defaults.json
- adr/ADR-005-tagaction-validation-and-registry.md - TagAction-Union, Registry, ErrorMapper
- adr/ADR-002-dual-configuration.md - Code-Settingdateien + GUI-Overrides
- adr/ADR-003-config-validation-and-fallback.md - Schema + Code-Constraints, Grenzwert-Fallback
- adr/ADR-004-build-sync-as-child-process.md - Build-Sync als Vite-Plugin mit Kindprozess

# Changelog

## [Unreleased]
### Fixed
- Review: Erweiterter Modus war mit `unlockSessionMinutes = 0` nie erreichbar (Gate bestanden, aber erneute Pruefung lehnte ab).
- Review: Resume-Position des abgeloesten Titels wurde auf das neue Mapping geschrieben; Position waehrend des Ladens (0) ueberschrieb den Resume-Punkt.
- Review: Fehlgeschlagener OPFS-Schreibvorgang hinterliess einen leeren Cache-Eintrag, der als Treffer geliefert wurde.
- Review: Doppelter Start von Web NFC / QR leckte Reader bzw. Timer; Stop waehrend des Starts und Codes nach dem Stoppen wurden nicht beachtet.
- Review: Schlummer-Timer blieb nach einem neuen Titel auf "finishing"; ladender Titel wurde bei Ablauf nicht gestoppt.
- Review: Titel geteilter Links (120) ueberstieg das Label-Limit der Bibliothek (80); abgelehnte Eingaben sprangen im fokussierten Feld nicht zurueck.
### Security
- Review: Der PIN-Hash verlaesst das Geraet nicht mehr (Backup, Einstellungsprofil, Import ignoriert ihn); PBKDF2-Iterationszahl aus gespeicherten Daten ist auf 1.000.000 begrenzt.
### Changed
- Review: Aktualisierung der Bibliothek/Verlauf-Ansichten gebuendelt und im Kindermodus ausgesetzt; Importgroesse wird vor dem Einlesen geprueft; alle Code-Kommentare sind englisch.
### Added
- Review: Bericht docs/project-management/07-code-review-bericht.md.
- Review: Content Security Policy fuer den Produktions-Build (src/pwa/csp.ts, per Vite-Plugin in index.html); Offline-Test prueft, dass die App ohne CSP-Verletzungen laeuft.
- P1-09: Offline-/PWA-Tests gegen den Produktions-Build (tests/e2e-prod, `npm run test:e2e:offline`): Manifest, Service Worker, Offline-Start, Share Target offline.
- P1-09: JSON-v1-Export aus dem echten App-Ablauf (tests/e2e/backup-export.spec.ts) mit Schema-Validierung; Archiv docs/project-management/archiv (Sample fuer Phase 2).
- P1-09: Realgeraete-Checkliste (docs/project-management/06-geraetetest-checkliste.md), `npm run verify:full`, Playbook 12.
### Fixed
- P1-09: Share Target: Beim Start ueber `/share-target?...` ging der geteilte Link verloren, weil `window.location` nach `history.replaceState` schon geleert war (Fehler "kein gueltiger YouTube-Link"). Pfad und Query werden jetzt vorher gelesen; Unit-Test mit Live-Objekt.
- P1-08: Erweiterter Modus mit vier Tabs (Start & Scan, Bibliothek, Verlauf & Diagnose, Einstellungen & Daten): barrierefreie Tab-Leiste (Pfeiltasten, Home/End), gemerkte Tab-Wahl.
- P1-08: Zuordnen-Dialog (YouTube-Link, lokale Datei, Ordner-Playlist, Schlummer-Timer, Wiedergabe-Steuerung, Admin-Karte; Re-Link fuer lokale Medien) mit MediaController.browse/fileAction/folderAction und LibraryController.
- P1-08: Bibliothek mit Echtzeit-Suche (< 50 ms bei 2000 Tags, per Test), Filter-Chips inkl. "Fehlerhafte Verknuepfung", Karten mit Abspielen, Bearbeiten (Name, aktiv, Symbol, Farbe), Neu verknuepfen und Loeschen mit Rueckfrage.
- P1-08: Verlauf mit Status-Badges, Paging und Reparatur-Knopf, Tag-Inspektor (MSB/LSB, Zufalls-UID-Analyse), Diagnoselog-Export, NFC-/Tonie-Hilfe, "Zuletzt verwendet"-Kacheln.
- P1-08: Settings-GUI aus einem Katalog (src/domain/config/catalog.ts, 6 Bereiche, 60+ Einstellungen): Live-Speichern, "geaendert"-Markierung mit Standardwert, Reset je Wert/Bereich/alles, Profil-Export/-Import (Merge/Ersetzen), Eingabepruefung mit Rueckfall auf den gespeicherten Wert.
- P1-08: Playwright: tests/e2e/advanced-mode.spec.ts (Simulation -> Zuordnung -> Bibliothek -> Verlauf -> Moduswechsel -> Settings -> Export -> Reset -> Import).
- P1-08: Doku: docs/ai-agents/11-advanced-mode-and-settings.md, docs/architecture/10-erweiterter-modus.md, ADR-012, docs/user/09-bibliothek-verlauf-und-einstellungen.md.
### Fixed
- P1-08: "Jetzt zuordnen" verschwand, sobald der Tag entfernt wurde (Simulator: nach 600 ms); die Zuordnung bleibt jetzt angeboten.
- P1-08: Ein Symbol, das nicht in der Auswahlliste steht (z. B. aus einem Backup), ging beim Bearbeiten verloren.
- P1-07: Parental Gate: Rechenaufgabe, Gedulds-Geste, 4-stellige PIN (PBKDF2-SHA256, nur Hash gespeichert), Admin-Tag; Fehlversuch-Sperre, Entsperr-Sitzung, Rueckfall auf Rechenaufgabe ohne PIN (kein Aussperren).
- P1-07: Kinderansicht (src/ui/simple): grosse Single-Tap-Kacheln, Symbole statt Text, Player mit Fortschrittsbalken, Scan-Ring mit Vibration und optionalem Ton, Krabblermodus, freundliche Fehler (Antenne/Schloss), Video im Kindermodus.
- P1-07: Karte "Kindersicherung" im Erweiterten Modus (Kindermodus starten, Sperrtyp, PIN, Link-Sperre, Kacheln, Krabblermodus, Lautstaerke); Moduswechsel live und dauerhaft (`ui.mode`).
- P1-07: Settings: pwa.parental.* und pwa.simple.* (Typen, Constraints, Tests); Coverage-Gates fuer src/ui/simple und src/ui/advanced.
- P1-07: Playwright-Suite (tests/e2e/kids-mode.spec.ts, `npm run test:e2e`) statt Platzhalter.
- P1-07: Doku: docs/ai-agents/10-kids-mode-and-parental-gate.md, docs/architecture/09-kindermodus-und-elternsperre.md, ADR-011, Nutzerdoku (Kindermodus, Einstellungen, FAQ).
### Changed
- P1-07: Admin-Karte (`modifier_admin_mode`) laeuft ueber den ParentalController (entsperrt ohne Frage, sperrt beim Zurueckwechseln das Gate wieder). Die YouTube-Karte erscheint in beiden Modi.
- P1-06: YouTube/YT-Music: Intent-URI-Builder (Paket je Dienst, Browser-Fallback, Playlist), Embed-Policy (>= 200x200 px, nocookie), YouTubeController mit 1-Tap-Karte, pausiert lokale Wiedergabe, Sperre im Kindermodus (ERR_YT_BLOCKED_IN_KIDS_MODE).
- P1-06: Modifikationskarten: SleepTimer (idle/running/finishing, Resume-sicher), ModifierController (Sleep-Timer, Wiedergabesteuerung, Admin-Modus-Umschaltung, Feature-Flags), Player: stopAfterCurrentTrack und Lautstaerkegrenze schaltbar.
- P1-06: Share Target: Manifest-share_target (GET /share-target), ShareController (Link wartet, "Jetzt zuordnen" legt Mapping an), Manifest als eigenes Modul (src/pwa/manifest.ts) mit Test.
- P1-06: UI: YouTube-Karte, Schlummer-Timer-Panel, Share-Banner; Verdrahtung in main.ts.
- P1-06: Settings: pwa.youtube.*, pwa.modifiers.sleepTimerPresetsMin, pwa.share.enabled (Typen, Constraints, Tests).
- P1-06: Doku: docs/ai-agents/09-youtube-and-modifiers.md, docs/architecture/08-youtube-und-modifikationskarten.md, ADR-010, Nutzerdoku (Medien/YouTube, Einstellungen, FAQ, Kindermodus).
- P1-05: Lokale Medien: File System Access strikt read-only (Picker, Berechtigungs-Zustandsmaschine, rekursiver Scan mit selbst gebautem relativePath ohne resolve(), Pfad-Validierung), OPFS-Cache (Limits, Verdraengung, close()), MediaPlayer (Queue, Resume, Lautstaerkegrenze, URL-Freigabe), Media Session API (Metadaten, Tasten, Positionsanzeige), MediaController mit Executoren fuer local_audio/local_video/local_folder_playlist, Resume-Speicherung ohne updatedAt-Aenderung.
- P1-05: UI: Medien-Panel (Ordnerverwaltung mit "Zugriff erneuern", Mini-Player mit Zeitleiste und Video-Bereich).
- P1-05: Settings: pwa.media.* (Endungen, Scan-Grenzen, Cache, Positionsanzeige, Sortierung); Constraint-Modell mit items/minItems.
- P1-05: Doku: docs/ai-agents/08-local-media.md, docs/architecture/07-lokale-medien.md, ADR-009, Nutzerdoku (Medien, Einstellungen, FAQ).
- P1-04: Tag-Eingang: TagInputSource-Abstraktion, WebNfcAdapter (NDEFReader, AbortController, readingerror -> ERR_NFC_NON_NDEF_WEB, Fehler-Mapping), TagSimulatorAdapter (6 Profile, Doppel-Tap, Entfernen, readingerror, eigene UID), QrBarcodeAdapter + Kamera (tagplay://uid/HEX), Browser-Feature-Erkennung.
- P1-04: ScanPipeline (normalisieren, Random-UID-Block, Entprellung, Lookup, Aktion, Verlauf, serialisiert, fehlertolerant) inkl. Outcomes fuer die UI.
- P1-04: UI: Scan-Panel (Start/Stopp, ehrliche Verfuegbarkeitshinweise, Ergebniskarte, "Jetzt zuordnen") und Simulator-Drawer (live per Feature-Flag).
- P1-04: Doku: docs/ai-agents/07-tag-input-and-scan-pipeline.md, docs/user/08-scannen-simulator-und-qr.md, docs/architecture/06-tag-eingang-und-scan-pipeline.md, ADR-008.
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

### Fixed
- P1-05: Stoppt oder endet die Wiedergabe, startete derselbe Tag beim naechsten Scan nicht neu, sondern schaltete Pause um bzw. wurde ignoriert; die Scan-Pipeline fragt jetzt playback.isActive() und startet neu.
- P1-05: Media-Session-attach() setzte beim ersten Aufruf unnoetig null-Handler; ein Fehler bei einem Handler wurde doppelt gemeldet.
- P1-05: Fehler-Mapper: TypeMismatchError und NotReadableError (Medien) -> ERR_MEDIA_FILE_NOT_FOUND.
- P1-04: Nach einem fehlgeschlagenen Start (unbekannter Tag, fehlende Datei, ...) togglte derselbe Tag beim naechsten Scan Pause/Weiter; die Entprellung merkt sich jetzt, ob wirklich etwas gestartet wurde (markNotStarted).
- P1-04: Abbruch des Speichern-Dialogs wird strukturell erkannt (DOMException erbt nicht ueberall von Error).
- P1-04: Vitest begrenzt die Parallelitaet (`maxWorkers: 8`); bei ueber 35 Testdateien fuehrten unbegrenzt viele jsdom-Worker zu Speicherdruck und sporadischen Worker-Start-Timeouts.

### Changed
- P1-02: `mapStorageError` nutzt den zentralen ErrorMapper; main.ts protokolliert Config-Probleme ueber den DiagnosticLogger statt per Konsole.

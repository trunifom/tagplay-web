# Abnahmeprotokoll (TagPlay Web - Phase 1)

## Nachtrag: Barrierefreiheits-Pruefung (axe-core)

- Datum: 2026-11-30
- Ergebnis: Alle Bildschirme (4 Tabs, Kinderansicht, Elternsperre-Dialog, Zuordnen-Dialog) bestehen die WCAG-2.1-A/AA-Regeln von axe-core in den Themes Hell, Dunkel, Kinder bunt und Hoher Kontrast (6 Playwright-Tests, 1180 Unit-Tests gesamt, 21 Browser-Tests gesamt).
- Gefundene und behobene Probleme: weisser Buttontext auf heller Primaerfarbe im dunklen Theme (2,1:1) und im Kinder-Theme, Warn-Badge weiss auf Gelb (1,55:1), aktiver Tab 4,27:1, Fortschrittsbalken ohne Namen, vier Theme-Farben unter 4,5:1.
- Grenze: Automatische Pruefungen finden nur einen Teil der Probleme. Screenreader-Test (TalkBack) und Bedienung mit grosser Schrift gehoeren in den Realgeraete-Test (Checkliste G, siehe 06-geraetetest-checkliste.md).

## P1-09 - Realgeraet-Check, Doku-Sync & JSON-Export

- Datum: 2026-11-30
- Status: **Teilweise abgeschlossen. Der Realgeraete-Test steht aus** (siehe unten). Alles, was ohne Hardware pruefbar ist, ist erledigt.

### Abnahmekriterium (WBS)
"npm run verify 100 % gruen, Abnahmeprotokoll erstellt" - erfuellt fuer die automatisierbaren Teile. Der Punkt "adb reverse-Test auf Chrome Android (NTAG, FSA, WebAPK)" ist **nicht** erfuellt: dafuer fehlt ein physisches Geraet in dieser Umgebung.

### Pruefergebnisse
| Pruefung | Ergebnis |
| --- | --- |
| `npm run verify` (tsc, ESLint, Prettier, Vitest + Coverage-Gates, Build) | gruen: 1106 Tests, Lines 99,9 %, Branches 97,8 % |
| `npm run test:e2e` (Dev-Server) | 15 Tests, alle bestanden (Edge-Kanal) |
| `npm run test:e2e:offline` (Produktions-Build) | 4 Tests, alle bestanden: Manifest (Name, standalone, Scope, Icons inkl. maskable, share_target), Offline-Start, Einstellungen offline aenderbar, Share Target offline |
| JSON-v1-Export | aus dem echten App-Ablauf erzeugt, gegen schemas/backup.v1.schema.json validiert; Archiv: docs/project-management/archiv/tagplay-web-export-v1-sample.json |

### Gefundener und behobener Fehler
Der Offline-Test deckte einen echten Fehler auf: Beim Oeffnen ueber `/share-target` wurde der geteilte Link nicht erkannt ("kein gueltiger YouTube-Link"), weil `window.location` nach dem Aufraeumen der Adresse schon leer war. Behoben und per Unit-Test mit Live-Objekt abgesichert. Die Unit-Tests mit einem Schnappschuss-Objekt hatten das nicht gezeigt.

### Doku-Sync (4 Saeulen)
- docs/ai-agents: Playbooks 01-12, README-Index, Definition of Done (verify:full, Checkliste)
- docs/user: Quickstart, Kindermodus, Medien/YouTube, Bibliothek/Verlauf/Einstellungen (09), Einstellungs-Referenz, FAQ; veraltete "folgt in P1-0x"-Hinweise entfernt
- docs/project-management: WBS, Changelog, Risikoregister R-05 bis R-17, Abnahmeprotokoll, Geraetetest-Checkliste, Archiv
- docs/architecture: arc42-Kapitel 01-10, ADR-001 bis ADR-012

### Offen (Aufgabe fuer die Projektleitung)
1. Realgeraete-Test nach docs/project-management/06-geraetetest-checkliste.md durchfuehren und die Tabellen ausfuellen.
2. Den Export vom Geraet als docs/project-management/archiv/tagplay-web-export-v1-real.json ablegen (Referenz fuer P2-03).
3. Abweichungen als Risiko oder Fehler eintragen (R-11, R-12, R-13, R-15, R-17 betroffen).
4. Entscheidung zu den offenen Punkten: Fehlerkatalog-Erweiterungen (Vorschlag: 08-vorschlag-fehlerkatalog.md), Cover-Bilder, die zwei PDFs in docs/ (noch nicht committed).

## P1-08 - UX 2: Erweiterter 4-Tab-Modus, Settings-GUI & Hilfe

- Datum: 2026-11-30
- Status: Umgesetzt, Abnahme durch Projektleitung ausstehend

### Abnahmekriterium (WBS)
"Vollstaendige Playwright-E2E-Suite gruen" - erfuellt: Simulation -> Zuordnung -> Bibliothek/Abspielen -> Verlauf/Inspektor -> Moduswechsel -> Settings -> Export -> Reset -> Import (advanced-mode.spec.ts) zusammen mit den Kindermodus-Tests (14 Tests, 3 Laeufe in Folge stabil).

### Pruefergebnisse (`npm run verify` und `npm run test:e2e`)
| Pruefung | Ergebnis |
| --- | --- |
| tsc, ESLint, Prettier | 0 Fehler |
| Vitest | 1105 Tests, alle bestanden |
| Coverage | Lines 99,9 %, Branches 97,8 %; Gates: src/ui/advanced und src/ui/simple >= 90 % |
| Playwright | 14 Tests (Edge-Kanal), alle bestanden |
| Build | erfolgreich |

### Nachweise
- Suche/Filter: alle Woerter, Dateiname/Link-ID/Tag-Nummer, Chips, 2000 Tags in < 50 ms (library-domain.test.ts)
- Defekte Verknuepfungen aus dem Verlauf, Reparatur ueber Re-Link (library-domain, library-controller, library-ui)
- Zuordnen: alle sechs Typen, Fehlermeldungen, doppeltes Absenden, Re-Link, Abbrechen (library-ui.test.ts, E2E)
- Katalog gegen die echte Config-Engine: Pfad, Typ, Grenzen, Optionen, Reset-Bereiche (catalog.test.ts)
- Settings-GUI: speichern, markieren, Eingabepruefung, Listen, Reset je Wert/Bereich/alles mit Rueckfrage, Profil-Export/-Import inkl. kaputter Dateien, Live-Update ohne Ueberschreiben von Eingaben (settings-panel.test.ts, E2E)
- Tabs: ARIA, Pfeiltasten, Home/End, gemerkte Wahl, blockierter Speicher (advanced-ui.test.ts, E2E)
- Tag-Inspektor, Diagnoselog, Hilfe (advanced-ui.test.ts)

### Nicht Teil dieses Tasks / bekannte Abweichungen
- (erledigt nach dem Review) Die Medienordner-Verwaltung liegt jetzt im Tab "Einstellungen & Daten".
- Cover-Bilder (`coverImageRef`) werden noch nicht geladen; Symbol und Farbe sind einstellbar.
- Echter Geraetetest, Offline-Test und JSON-Archivexport folgen in P1-09.

### Offene Entscheidungen
R-16 (Katalogpflege). Bugs aus den Tests: "Jetzt zuordnen" ging nach dem Entfernen des Tags verloren; unbekannte Symbole gingen beim Bearbeiten verloren (beide behoben, siehe Changelog).

## P1-07 - UX 1: Einfacher Modus (Kindermodus) & Parental Gate

- Datum: 2026-11-30
- Status: Umgesetzt, Abnahme durch Projektleitung ausstehend

### Abnahmekriterium (WBS)
"Testing-Library- & Playwright-Tests gruen" - erfuellt (jsdom-Komponententests mit echtem DOM sowie Playwright in Chromium mit Pixel-7-Profil).

### Pruefergebnisse (`npm run verify` und `npm run test:e2e`)
| Pruefung | Ergebnis |
| --- | --- |
| tsc, ESLint, Prettier | 0 Fehler |
| Vitest | 979 Tests, alle bestanden |
| Coverage | Lines 99,8 %, Branches 98,6 %; neue Gates: src/ui/simple und src/ui/advanced >= 90 % |
| Playwright | 8 Tests in Chromium (Edge-Kanal), alle bestanden, 3 Läufe in Folge stabil |
| Build | erfolgreich |

### Nachweise
- Gate-Logik: Rechenaufgabe, Fehlversuch-Sperre (auch richtige Antwort gesperrt), Entsperr-Sitzung, Rueckfall ohne PIN, nicht passende Antworttypen (parental-gate.test.ts)
- PIN: PBKDF2 mit echter WebCrypto, Salt, alte Hashes bleiben bei geaenderter Iterationszahl gueltig, beschaedigte Werte passen nie (parental-gate.test.ts)
- Controller: Moduswechsel, Admin-Tag, kein Aussperren (PIN-Gate ohne PIN, PIN entfernen), Speicherfehler (parental-controller.test.ts)
- Kinderansicht: Kacheln ohne Admin-/Netzwerkkarten, Single-Tap, Touch-Target-Token, Krabblermodus, Feedback je Ergebnis, Scan-Start (simple-mode.test.ts)
- Dialog: Rechnen, PIN (maskiert), Halten per Zeiger und Tastatur, Abbrechen/Escape, spaete Ergebnisse (gate-dialog.test.ts)
- End-to-End mit echtem ConfigStore: PIN setzen, Neustart, Sperre, Admin-Tag, YouTube-Block im Kindermodus (p107-integration.test.ts)
- Browser: Kinderansicht ohne Verwaltung, Tippflaechen >= 64 px, Gate falsch/richtig/abbrechen, Neustart, PIN-Gate, Krabblermodus, Halte-Geste (tests/e2e/kids-mode.spec.ts)

### Nicht Teil dieses Tasks
Echter Geraetetest mit NFC (P1-09), Erweiterter 4-Tab-Modus und Zuordnungs-GUI (P1-08), Cover-Bilder (coverImageRef, spaeter), Bildschirm-Pinning (nur Android-App).

### Offene Entscheidungen
R-14 (PIN-Staerke), R-15 (Web-NFC-Start braucht eine Beruehrung). Bekannt: In der Kinderansicht wird bei Fehlern kein technischer Text gezeigt; die Ursache steht im Diagnoselog.

## P1-06 - YouTube/YT-Music-Karte, Mod-Karten & Share Target

- Datum: 2026-11-30
- Status: Umgesetzt, Abnahme durch Projektleitung ausstehend

### Abnahmekriterium (WBS)
"Intent-URI-, Sleep-Timer- & Share-Parsing-Tests gruen" - erfuellt.

### Pruefergebnisse (`npm run verify`)
| Pruefung | Ergebnis |
| --- | --- |
| tsc, ESLint, Prettier | 0 Fehler |
| Vitest | 875 Tests, alle bestanden |
| Coverage | Lines 99,8 %, Branches 98,9 %; Gates unveraendert |
| Build | erfolgreich; dist/manifest.webmanifest enthaelt share_target, sw.js den Navigation-Fallback |

### Nachweise
- Intent-URI: Paket je Dienst, Fallback-URL kodiert, Playlist/playnext, Startzeit (youtube-links.test.ts)
- Embed-Policy: Mindestgroesse 200x200, nocookie, videoseries (youtube-links.test.ts, youtube-controller.test.ts)
- Sleep-Timer: Zustaende, Neustart, Abbruch, Ablauf mit/ohne "Titel zu Ende" (sleep-timer.test.ts, modifier-controller.test.ts, media-player.test.ts)
- Share-Parsing und Zuordnung: url/text, nur https, Fehlerfaelle, Mapping-Erzeugung (youtube-links.test.ts, share-controller.test.ts)
- Kindermodus-Sperre und Feature-Flags (youtube-controller.test.ts, modifier-controller.test.ts)
- UI: Karte, Timer-Panel (Countdown, Aufraeumen), Share-Banner, Manifest (p106-ui.test.ts)
- End-to-End mit echter IndexedDB: Simulator -> YouTube-Karte, Timer, Admin-Modus, geteilter Link -> Tag (p106-integration.test.ts)

### Nicht Teil dieses Tasks
Echter Geraetetest (Intent, Share aus der YouTube-App) auf Chrome Android (P1-09), PIN/Parental Gate fuer die Admin-Karte (P1-07), Zuordnungs-GUI (P1-08).

### Offene Entscheidungen
R-13 (Intent und Share nur auf Android-Chrome pruefbar). Hinweis: Das Test-Tool lief in der Bash-Shell nicht ("failed to find the runner"), PowerShell funktioniert.

## P1-05 - Lokale Medien (FSA + OPFS) & Media Session API

- Datum: 2026-11-30
- Status: Umgesetzt, Abnahme durch Projektleitung ausstehend

### Abnahmekriterium (WBS)
"Pfad-, Permission-, AbortError- & Cleanup-Tests gruen" - erfuellt.

### Pruefergebnisse (`npm run verify`)
| Pruefung | Ergebnis |
| --- | --- |
| tsc, ESLint, Prettier | 0 Fehler |
| Vitest | 776 Tests, alle bestanden |
| Coverage | Lines 99,9 %, Branches 99,0 %; Gates: Domaene >= 95 %, Storage 100 %, Adapter/App/UI >= 90 % |
| Build | erfolgreich |

### Nachweise
- Pfade: Konkatenation statt resolve() (Test beobachtet resolve), Traversal-Schutz, rekursiver Scan mit Tiefen-/Mengenlimit (fsa-adapter.test.ts, media-domain.test.ts)
- Permission: read-only-Deskriptor, granted/prompt/denied/unsupported, Geste-Pflicht, Fehler-Mapping (media-domain.test.ts, media-controller.test.ts)
- AbortError des Pickers = still (fsa-adapter.test.ts); AbortError bei play() = kein Fehler (media-player.test.ts)
- Cleanup: revokeObjectURL bei Trackwechsel/Stopp/Fehler/dispose, Listener-Entfernung, Rennschutz fuer veraltete Ladevorgaenge (media-player.test.ts); OPFS close() und Verdraengung (opfs-cache.test.ts)
- Media Session: Handler, Metadaten nur bei Trackwechsel, Positionsregeln, Fehlertoleranz (media-session-adapter.test.ts)
- Resume: Einzeldatei und Ordner, ohne updatedAt-Aenderung, kein Resume bei Shuffle (media-controller.test.ts, mapping-repository.test.ts)
- End-to-End mit echter IndexedDB: Simulator -> Wiedergabe -> Resume -> Neustart des Tags (media-integration.test.ts)

### Nicht Teil dieses Tasks
Echte Wiedergabe auf Chrome Android mit Dateien und Berechtigungs-Dialogen (P1-09), YouTube/Mod-Karten (P1-06), Zuordnungs-GUI (P1-08).

### Offene Entscheidungen
R-12 (Berechtigung/Hintergrundwiedergabe im Browser). Zwei Fehler wurden durch Tests gefunden und behoben (siehe Changelog "Fixed").

---

## P1-04 - Tag-Eingangs-Adapter (Web NFC, Simulator, QR)

- Datum: 2026-11-30
- Status: Umgesetzt, Abnahme durch Projektleitung ausstehend

### Abnahmekriterium (WBS)
"Mock-Tests fuer alle NDEFReader-Fehlerpfade gruen" - erfuellt.

### Pruefergebnisse (`npm run verify`)
| Pruefung | Ergebnis |
| --- | --- |
| tsc, ESLint, Prettier | 0 Fehler |
| Vitest | 584 Tests, alle bestanden |
| Coverage | Lines 100 %, Branches 99,7 %, Functions 100 % |
| Build | erfolgreich |

### Nachweise
- NDEFReader: Start/Stopp mit AbortController, Listener-Cleanup, Wiederanlauf, `NotSupportedError`, `InvalidStateError`, `NotAllowedError`, `NotReadableError`, unbekannte Fehler, Konstruktor-Fehler, `readingerror` ohne Payload, kein Schreib-API (web-nfc-adapter.test.ts)
- Simulator: Profile = gemeinsame Fixtures, Auflegen/Doppel-Tap/Entfernen/readingerror/eigene UID, Gating per Feature-Flag, deterministische Timer (tag-simulator.test.ts)
- QR + Kamera: Parser, Polling, Busy-Skip, Fremdcodes, Kamera-Freigabe in allen Pfaden (qr-and-camera.test.ts)
- Pipeline: komplette Verzweigungsmatrix, Reihenfolge, Fehlertoleranz, Regression markNotStarted (scan-pipeline.test.ts)
- End-to-End mit echter IndexedDB: Simulator -> Verlauf, Bankkarte blockiert, 7-Byte-08 erlaubt, Tonie-Inversion (scan-integration.test.ts)
- UI: Scan-Panel und Simulator-Drawer inkl. Barrierefreiheit (scan-panel.test.ts, simulator-drawer.test.ts)

### Nicht Teil dieses Tasks
Echter Geraetetest auf Chrome Android (P1-09), Executoren fuer Medien/YouTube (P1-05/P1-06), Zuordnungs-GUI (P1-08), Feedback in Kindermodus (P1-07).

### Offene Entscheidungen
R-11 (Hardware-Pruefung erst in P1-09). Fehlercodes: ungueltige UID liefert weiterhin ERR_NFC_UNSUPPORTED (R-09).

---

## P1-03 - Dexie-Persistenz, Verlauf & JSON-v1-Backup

- Datum: 2026-11-30
- Status: Umgesetzt, Abnahme durch Projektleitung ausstehend (P1-02 abgenommen)
- Voraussetzung (eigener Commit): Web-only Settingdatei config/web.defaults.json (ADR-006)

### Abnahmekriterium (WBS)
"fake-indexeddb CRUD-, Konflikt- & Rollback-Tests gruen" - erfuellt.

### Pruefergebnisse (`npm run verify`)
| Pruefung | Ergebnis |
| --- | --- |
| tsc, ESLint, Prettier | 0 Fehler |
| Vitest | 443 Tests, alle bestanden |
| Coverage | Storage-Schicht 100 % (Lines/Branches/Functions), gesamt Lines 100 %, Branches 99,6 % |
| Build | erfolgreich |

### Nachweise (Pflichtenheft 10.1/10.2)
- CRUD: mapping-repository, history-repository, media-handle-repository (je inkl. Fehlerpfade bei geschlossener DB und Quota)
- Migration v1 -> v2 ohne Datenverlust: db-schema.test.ts
- Konfliktloesung (merge/overwrite/replace, ID-Kollisionen, History-Dedup): backup-plan.test.ts, backup-service.test.ts
- Rollback: Transaktionsabbruch (nichts geschrieben), Settings-Fehler (DB wiederhergestellt), Rollback-Fehler (kombinierte Meldung)
- JSON-v1-Roundtrip und Referenz-Fixture: backup-service.test.ts, backup-validate.test.ts
- Datei speichern (close() nach write, Abbruch, Fallback): file-saver.test.ts
- UI-Panel (Export, Import-Dialog, Bestaetigung, Fehler, Barrierefreiheit): backup-panel.test.ts

### Nicht Teil dieses Tasks
Re-Linking lokaler Dateien (Android, P2-03), Medien-Berechtigungen (P1-05), Such-Performance-Messung mit 2.000 Tags in der echten UI (P1-08), Messung auf Realgeraet (P1-09).

### Offene Entscheidungen
R-09 (Notbehelf-Fehlercodes) und R-10 (Import nicht ueber beide Speicher hinweg transaktional).

---

## P1-02 - Domaenenkern, Error-Handling & DiagnosticLogger

- Datum: 2026-11-30
- Status: Umgesetzt, Abnahme durch Projektleitung ausstehend (P1-01 abgenommen)

### Abnahmekriterium (WBS)
"Alle test-fixtures bestanden, >= 90 % Coverage" - erfuellt.

### Pruefergebnisse (`npm run verify`)
| Pruefung | Ergebnis |
| --- | --- |
| `tsc --noEmit`, ESLint, Prettier | 0 Fehler |
| Vitest | 258 Tests, alle bestanden |
| Coverage `src/**` | Lines 100 %, Statements 99,8 %, Branches 99,6 %, Functions 100 % (Gate Domaene >= 95 %) |
| Fixtures | nfc-uids (5/5 inkl. EMV-Block und 7-Byte-`08`), youtube-urls (4/4), backup-v1.sample (Aktion gueltig) |
| Vertragstests | Fehlercodes = errors.v1.schema.json (P1-01); Aktionstypen = backup.v1.schema.json |

### Nachweise zu den Pflichtfaellen (Pflichtenheft 10.2)
1. UID-Normalisierung (NTAG, NfcV LSB->MSB, MIFARE 4 Byte, leere/invalide Eingaben): tests/unit/normalizer.test.ts
2. EMV-Schutz: 4-Byte `08` -> ERR_NFC_RANDOM_UID, 7-Byte `08` gueltig: normalizer.test.ts
3. Debounce und Same-Tag-Policy (ignore/toggle_pause/restart, anderer Tag sofort): debounce.test.ts
4. URL-Parsing inkl. `si`-Entfernung und Ablehnung unsicherer Schemata: youtube-url-parser.test.ts
Nicht Teil dieses Tasks: Konfigurations-Merge (P1-01), ConfigStore-Anbindung der Executoren (P1-05/P1-06), Web-NFC-Adapter (P1-04).

### Offene Entscheidungen
Siehe Risikoregister R-09 (Notbehelf-Fehlercodes, `sortMode`).

---

## P1-01 - PWA-Projektgeruest & Config-Engine

- Datum: 2026-11-30
- Status: Umgesetzt, Abnahme durch Projektleitung ausstehend

### Abnahmekriterium (WBS)
"Vitest >= 95 % Config-Merge, tsc & ESLint gruen" - erfuellt.

### Pruefergebnisse (`npm run verify`)
| Pruefung | Ergebnis |
| --- | --- |
| `tsc --noEmit` (strict, noUncheckedIndexedAccess) | 0 Fehler |
| ESLint (typed, no-explicit-any, no-empty ohne Ausnahme) | 0 Fehler, 0 Warnungen |
| Prettier `--check` | bestanden |
| Vitest (Node + jsdom, fake-indexeddb) | 143 Tests, 143 bestanden |
| Coverage `src/**` (Gate: domain >= 95 %, storage 100 %, ui/shared >= 90 %) | Statements 100 %, Branches 100 %, Functions 100 %, Lines 100 % |
| `vite build` inkl. PWA (Service Worker, Manifest, 12 Precache-Eintraege) | erfolgreich |
| Build-Sync Negativtest (env.prod.json mit debounceMs 100) | Build bricht mit Fehlermeldung ab (manuell geprueft) |
| Dev-Server-Smoke-Test (index.html, main.ts, Icon) | HTTP 200 |

### Nachweise zu den Vorgaben des Auftrags
- Merge-Hierarchie Defaults < env < GUI-Overrides, Grenzwert-Fallback, Reset (Parameter/Kategorie/alles), Profil-Export/-Import: tests/unit/config-store.test.ts, merge.test.ts, sanitize.test.ts
- Typisiertes Fehlermodell deckungsgleich mit errors.v1.schema.json: tests/unit/errors.test.ts
- IndexedDB-Persistenz inkl. Rollback und Quota-Mapping: tests/unit/settings-repository.test.ts
- Build-Sync gegen settings.v1.schema.json: tests/unit/sync-config.test.ts

### Nicht Teil von P1-01 (bewusst offen)
- Playwright-E2E (`npm run test:e2e` ist Platzhalter bis P1-07), Share-Target im Manifest (P1-06), Dexie-Tabellen mappings/history/media_handles (P1-03), DiagnosticLogger (P1-02), Realgeraete-Check (P1-09).
- Nicht manuell geprueft: Installation als PWA und Offline-Betrieb auf einem echten Chrome-Android-Geraet (Abnahme in P1-09).

### Offene Entscheidungen fuer die Projektleitung
Siehe Risikoregister R-05 (Schema-Luecken) und R-06 (fehlender generischer Storage-Fehlercode).

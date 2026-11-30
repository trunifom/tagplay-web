# Risikoregister

| Risiko | Auswirkung | Gegenmassnahme |
| --- | --- | --- |
| Tonie-Figuren im Privacy Mode unsichtbar | Hoch | Integrierte Kurzhilfe (Klopfmethode < 0,5 s) + klare Abgrenzung |
| EMV-Kreditkarten mit Random UID (08) | Mittel | Automatische Ablehnung (ERR_NFC_RANDOM_UID); striktes EMV-APDU-Verbot |
| Web-NFC-Beschraenkung auf NDEF im Vordergrund | Hoch | Tag-Simulator und QR-Fallback in App 1; volle Hardware-Unterstuetzung in App 2 |
| Android SAF 512-Grant-Limit | Hoch | Ordner-First (ACTION_OPEN_DOCUMENT_TREE) + DocumentsContract-Indexer |
| Android Developer Verification 2027 | Mittel | ADB fuer Entwicklung; kostenloser Limited Distribution Account (bis 20 Geraete) |
| R-05: settings.v1.schema.json ist unvollstaendig (ui.simple nicht definiert, viele Wertebereiche und Boolean-Typen fehlen) | Mittel | Zusaetzliche Constraints im Code (EXTRA_CONSTRAINTS, Pflichtenheft 6.2); Schema-Erweiterung nur gemeinsam in beiden Repos als Vorschlag an den Projektleiter |
| R-06 (geschlossen): Generischer Storage-Fehlercode fehlte | Niedrig | umgesetzt: ERR_STORAGE_UNAVAILABLE; Android muss das Schema spiegeln |
| R-09 (teilweise geschlossen): Katalog-Luecken (ungueltige UID, Aktion ohne Executor, interner Fehler) | Niedrig | umgesetzt (ERR_NFC_INVALID_UID, ERR_ACTION_UNAVAILABLE, ERR_INTERNAL); offen: sortMode-Werte im Pflichtenheft festschreiben |
| R-10: Backup-Import ist nicht ueber Datenbank und Einstellungs-Store hinweg transaktional | Niedrig | Rollback aus Snapshot (ADR-007); Fehler im Diagnoselog; Nutzerhinweis: vor Import "Vollstaendig ersetzen" ein Backup exportieren |
| R-11: Web NFC und BarcodeDetector sind nur in Chromium (Android) verfuegbar und konnten bisher nicht auf echter Hardware geprueft werden | Mittel | Feature-Erkennung mit ehrlichen Hinweisen, QR- und Simulator-Fallback, alle API-Fehlerpfade per Mock getestet; echter Geraetetest in P1-09 (adb reverse) |
| R-12: Medienordner-Berechtigung wird nach Browser-Neustart oft wieder zu "prompt"; Hintergrundwiedergabe bei ausgeschaltetem Bildschirm haengt von Browser/Geraet ab | Mittel | Zustandsmaschine mit 1-Tap "Zugriff erneuern", Berechtigungsanfrage beim NFC-Scan (Geste), Hilfetexte; Realgeraete-Pruefung in P1-09; Android-App (Foreground-Service) als Loesung fuer echte Hintergrundwiedergabe |
| R-07: Sehr junge Toolchain-Versionen (Vite 8, Vitest 5, TypeScript 6, ESLint 10, vite-plugin-pwa 2) | Niedrig | package-lock.json eingecheckt, Versionen im Abnahmeprotokoll dokumentiert; Updates nur ueber den Gate `npm run verify` |
| R-08: Browser kann IndexedDB-Daten (GUI-Overrides) bei Speicherdruck verwerfen | Mittel | storage.persist()/estimate() in P1-03; Einstellungsprofil-Export als manuelles Backup |
| R-13: Chrome startet Apps nur aus einer Beruehrung; Intent-Links und Web Share Target sind nur auf Android-Chrome mit installierter PWA verfuegbar und noch nicht auf echter Hardware geprueft | Mittel | 1-Tap-Karte mit Browser-Fallback, https-Link immer sichtbar, Share nur mit manuellem Zuordnen; Tests mit Fakes; Geraetetest in P1-09 |
| R-14: Eine 4-stellige PIN hat nur 10.000 Moeglichkeiten; wer die gespeicherten Daten des Browsers lesen kann, kann den Hash offline raten (der Hash wird seit dem Review nicht mehr in Backups/Profilen exportiert) | Niedrig | Schutz gegen Kinder, nicht gegen Angreifer: PBKDF2 mit Salt, Fehlversuch-Sperre, Hinweis in der Nutzerdoku; staerkerer Schutz mit Android-Kiosk (App 2, startLockTask) |
| R-15: Web NFC braucht nach dem Start der Seite eine Beruehrung (Nutzer-Geste); Kinder koennen den Scan nicht selbst starten, und im Browser laesst sich kein Bildschirm-Pinning erzwingen | Mittel | Grosser "Tag scannen starten"-Knopf in der Kinderansicht, Hilfetext; Geraetetest in P1-09; Kiosk/Screen Pinning kommt in der Android-App |
| R-16: Die Settings-GUI wird aus einem Katalog erzeugt; neue Einstellungen koennten dort vergessen werden | Niedrig | catalog.test.ts prueft gegen die echte Config-Engine (Pfad, Typ, Grenzen, Reset-Bereich); Regel im Playbook 11 |
| R-17: Realgeraete-Verhalten (Web NFC, FSA-Berechtigungen, Media Session im Sperrzustand, WebAPK, Intent/Share) ist noch nicht auf Hardware bestaetigt; Tests laufen mit Fakes und im Desktop-Browser | Mittel | Checkliste 06-geraetetest-checkliste.md; Ergebnisse als Risiko/Fehler nachtragen; JSON-Export vom Geraet als Referenz fuer P2-03 |

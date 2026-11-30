# Code-Review P1-01 bis P1-09

Datum: 2026-11-30. Umfang: unabhaengiges Review der kritischen Module (Scan-Pipeline und Eingabe-Adapter, Backup/Persistenz, Medien, Elternsperre, YouTube/Share/Modifier, Config, Verwaltungs-UI, main.ts) durch einen zweiten, nur lesenden Pruefer; jeder Fund wurde danach am Code verifiziert. Dazu: statische Pruefungen (innerHTML, leere catch, console, Schreibzugriffe, TODO), `npm audit`, Link-Check der Doku und Uebersetzung aller deutschen Code-Kommentare.

## Ergebnis der statischen Pruefungen
| Pruefung | Ergebnis |
| --- | --- |
| innerHTML / eval / new Function | keine Verwendung in src/ |
| leere catch-Bloecke | 11 Stellen, jede mit Begruendung (Speicher blockiert, Parser-Fehler wird zu Result, Cleanup-Best-Effort) |
| console.* | nur Startfehler und Service-Worker-Registrierung in main.ts |
| Schreibzugriffe auf Tags / APDU | keine; createWritable nur fuer Datei-Export und OPFS-Cache |
| FSA-Modus | nur `read`; eigener rekursiver relativePath, kein resolve() |
| npm audit (Produktion) | 0 Schwachstellen |
| Markdown-Links (57 Dateien) | 0 kaputte Links (ausser den Pflichtenheft-internen absoluten Pfaden) |
| Deutsche Code-Kommentare | in 27 Dateien ins Englische uebersetzt; nur Dokumentnamen ("Pflichtenheft") und deutsche UI-Texte bleiben |

## Verifizierte Funde und Umsetzung
| # | Schwere | Fund | Status |
| --- | --- | --- | --- |
| 1 | hoch | Mit `unlockSessionMinutes = 0` war der Erweiterte Modus nie erreichbar: nach dem bestandenen Gate pruefte `openAdvanced()` erneut und lehnte ab (auch Admin-Tag) | behoben (direkter Moduswechsel nach bestandenem Gate), Tests im ParentalController |
| 2 | mittel | Beim Start eines neuen Tags wurde die Position des abgeloesten Titels auf das **neue** Mapping geschrieben (`current` wurde vor `playQueue` ersetzt) | behoben (`startQueue`: erst abspielen, dann `current` setzen), Regressionstest |
| 3 | niedrig-mittel | Waehrend des Ladens gemeldete Position (0) ueberschrieb den Resume-Punkt | behoben (keine Meldung in Status loading/error), 2 Tests |
| 4 | mittel | Fehlgeschlagener OPFS-Schreibvorgang hinterliess einen leeren Eintrag, der als Cache-Treffer geliefert wurde | behoben (Eintrag wird entfernt; Treffer mit abweichender Groesse zaehlt als Fehlschlag), 2 Tests |
| 5 | mittel-niedrig | Doppelter Start (Web NFC / QR) erzeugte einen zweiten Reader bzw. Timer, der nicht mehr gestoppt werden konnte; Stop waehrend des Starts wurde ignoriert | behoben (geteilter Start, Stop gewinnt), 6 Tests |
| 6 | mittel (Sicherheit) | Der PIN-Hash stand in jedem Backup und Einstellungsprofil (4 Ziffern = offline sofort knackbar); ein importierter Hash haette eine fremde PIN einschleusen koennen; PBKDF2-Iterationszahl aus gespeicherten Daten war nicht begrenzt | behoben: `DEVICE_LOCAL_SETTINGS` (kids.pinHash) wird nie exportiert, beim Import ignoriert, bei "Ersetzen" behalten; Iterationen <= 1.000.000; 6 Tests |
| 7 | niedrig | QR-Adapter meldete Codes noch nach dem Stoppen | behoben, Test |
| 8 | niedrig-mittel | Jeder Scan loeste mehrere vollstaendige Neuladungen aus, auch im Kindermodus; aeltere Ladevorgaenge konnten neuere ueberschreiben | behoben: gebuendelte Aktualisierung (ein Nachlauf statt vieler), nicht im Kindermodus, Sequenz-Token in der Bibliothek, Test |
| 9 | niedrig | Autoplay-Sperre (NotAllowedError von play()) wurde als "Medienordner-Zugriff entzogen" gemeldet | teilweise: technicalDetail nennt die echte Ursache; ein eigener Fehlercode braucht eine Katalog-Erweiterung (R-09, Vorschlag fuer beide Repos) |
| 10 | niedrig | Schlummer-Timer: blieb nach einem neuen Titel dauerhaft "finishing"; pausierte nicht, wenn der Titel noch lud | behoben (neuer Titel beendet den Timer; ladender Titel wird gestoppt), 2 Tests |
| 11 | niedrig | Importgroesse wurde erst nach dem Einlesen geprueft; Snapshot und Import nicht in einer Transaktion | behoben: Groessenpruefung vor dem Lesen; Lesen, Planen und Schreiben laufen in einer Transaktion (nur die Rollback-Grenze der Einstellungen bleibt, R-10) |
| 12 | niedrig | Titel geteilter Links bis 120 Zeichen, Bibliothek erlaubt 80: Speichern danach unmoeglich | behoben (gemeinsame Konstante `MAX_LABEL_LENGTH`), Test |
| 13 | niedrig | Abgelehnte Eingabe sprang im fokussierten Feld nicht zurueck | behoben, Test |

## Zusaetzliche Haertung
- Content Security Policy fuer den Produktions-Build (src/pwa/csp.ts); Offline-Test prueft, dass keine Verletzung auftritt.

## Fazit
Der Code ist durchgaengig defensiv (Result-Typen, begruendete catch-Bloecke, Grenzwert-Fallback, atomarer Import, Freigabe aller Object-URLs). Die gefundenen Fehler lagen fast alle an **Grenzen zwischen Komponenten**, wo Zustand gelesen wird, nachdem er sich geaendert hat (Funde 1, 2, 3, 5, 7, 8 und der Share-Target-Fehler aus P1-09). Lehre fuer neue Arbeit: Reihenfolge von "Zustand setzen" und "Aktion ausloesen" explizit testen und bei Eingaben mit Lebenszyklus (Start/Stop) immer den parallelen Aufruf pruefen.

## Offen
- Rollback-Grenze beim Backup-Import (Einstellungen liegen nicht in der DB-Transaktion, R-10), Autoplay-Fehlercode (Fund 9, siehe 08-vorschlag-fehlerkatalog.md), echter Geraetetest (R-17).

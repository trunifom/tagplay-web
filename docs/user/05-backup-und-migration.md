# Backup und Migration

Alles, was du in TagPlay einrichtest, bleibt auf deinem Gerät. Mit einem Backup sicherst du es oder nimmst es auf ein neues Gerät mit. Das Backup-Format (JSON Version 1) ist dasselbe wie in der späteren Android-App.

Du findest alles im Bereich **Daten & Backup**.

## Was ist im Backup?
- alle Zuordnungen (Tag -> Aktion, Name, Symbol/Farbe, gemerkte Hörspiel-Position)
- der Verlauf (die zuletzt gescannten Tags)
- die gemeinsamen Einstellungen (Design, Kindersicherung, NFC, Medien, Speicher, Diagnose)

**Nicht** enthalten sind die reinen Web-App-Einstellungen (Abschnitt „App-Einstellungen“ in der [Einstellungs-Referenz](06-einstellungen-referenz.md)), keine Mediendateien und keine Passwörter. Mediendateien bleiben auf deinem Gerät.

## Backup erstellen (How-To)
1. Bereich **Daten & Backup** öffnen.
2. **Backup exportieren** tippen.
3. Speicherort wählen. Die Datei heißt z. B. `tagplay-backup-20261130-090507.json`.
   Der Dateiname-Anfang lässt sich in den App-Einstellungen ändern.

Tipp: Mache regelmäßig ein Backup, besonders wenn die Speicheranzeige „Nicht dauerhaft gesichert“ zeigt. Dann könnte der Browser Daten bei Platzmangel löschen.

## Backup wiederherstellen (How-To)
1. Bei **Backup wiederherstellen** die Datei auswählen.
2. TagPlay prüft die Datei und zeigt, **was passieren würde**, bevor etwas geändert wird.
3. Wähle, wie importiert wird:

| Modus | Bedeutung |
| --- | --- |
| **Zusammenführen** (Standard) | Neue Zuordnungen werden hinzugefügt. Gibt es einen Tag schon, gewinnt die **neuere** Version. |
| **Überschreiben** | Neue werden hinzugefügt. Gibt es einen Tag schon, gewinnt immer das **Backup**. |
| **Vollständig ersetzen** | Alle vorhandenen Zuordnungen und der Verlauf werden **gelöscht** und durch das Backup ersetzt. |

4. Bei „Vollständig ersetzen“ musst du das Löschen ausdrücklich bestätigen (abschaltbar in den App-Einstellungen).
5. **Jetzt importieren** tippen.

## Sicherheit beim Import (Erklärung)
- Eine ungültige oder beschädigte Datei wird abgelehnt, **ohne dass etwas verändert wird**.
- Der Import ist „ganz oder gar nicht“: Geht mittendrin etwas schief, bleibt alles wie vorher.
- Einzelne ungültige Einstellungswerte im Backup werden ignoriert (es gilt der Standard); du siehst einen Hinweis.
- Zu große Dateien werden abgelehnt (Standard: 10 MB, einstellbar).

## Import rückgängig machen
Hat ein Import nicht das gebracht, was du wolltest? Vor jedem Import hebt TagPlay den alten Stand auf (Zuordnungen, Verlauf, Cover und Einstellungen). Im Bereich **Daten & Backup** steht dann **Letzten Import rückgängig machen**:
1. **Import rückgängig machen** tippen.
2. Mit **Ja, zurückholen** bestätigen (Abbrechen tut nichts).
Danach ist alles wie vor dem Import. Gut zu wissen:
- Es geht nur der **letzte** Import; ein neuer Import ersetzt die Sicherungskopie.
- Was du **nach** dem Import geändert oder neu zugeordnet hast, geht beim Zurückholen verloren.
- Ist der alte Stand sehr groß (mehr als in den Einstellungen unter "Web-App", "Import rückgängig: größte Sicherungskopie" erlaubt, Standard 25 MB) oder ist die Funktion aus (0), wird er nicht aufgehoben; das steht dann in der Meldung nach dem Import. Exportiere in diesem Fall vorher ein Backup.
- Die Sicherungskopie liegt nur auf diesem Gerät und kommt nicht ins Backup.

## Auf ein anderes Gerät oder in die Android-App
Exportiere das Backup, kopiere die Datei auf das andere Gerät und importiere sie dort. In der Android-App ordnet TagPlay die Mediendateien anschließend automatisch deinem Medienordner zu.

## Häufige Meldungen
| Meldung | Bedeutung |
| --- | --- |
| „Die Datei ist kein gültiges TagPlay-Backup.“ | Falsche oder beschädigte Datei. |
| „Dieses Backup stammt von einer neueren, nicht unterstützten Version.“ | Bitte die App aktualisieren. |
| „Der Speicher ist voll.“ | Platz schaffen und erneut versuchen. |

## Was nicht im Backup steht
Die **Eltern-PIN** bleibt auf dem Geraet: Sie wird weder exportiert noch aus einer Datei uebernommen (auch nicht bei "Vollstaendig ersetzen" - die PIN dieses Geraetes bleibt erhalten). Nach einem Geraetewechsel setzt du die PIN in der Kindersicherung neu. Gleiches gilt fuer Einstellungsprofile.

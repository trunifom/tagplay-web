# Schnellstart (TagPlay Web - PWA-Prototyp)

(Wird waehrend der Umsetzung pro Feature-Task vervollstaendigt.)

> Aktueller Stand (Task P1-08): Die App ist installierbar, erkennt Tags (NFC, QR-Code, Simulator), spielt lokale Medien und oeffnet YouTube, hat Kindermodus mit Elternsperre sowie einen Erweiterten Modus mit Bibliothek, Verlauf und Einstellungen. Der Test auf echter Hardware folgt in P1-09.

## Auf dem Handy ausprobieren
Der einfachste Weg ist die veröffentlichte Version auf GitHub Pages (Link, Einrichtung, Installation): [10-installation-und-test-auf-dem-handy.md](10-installation-und-test-auf-dem-handy.md). Für die Entwicklung geht es auch per USB-Kabel:

Mit USB-Kabel: `adb reverse tcp:5173 tcp:5173`, dann `http://localhost:5173` in Chrome oeffnen. Die vollstaendige Pruefliste fuer einen Testlauf steht in `docs/project-management/06-geraetetest-checkliste.md`.

## App installieren
1. TagPlay in Chrome auf Android oeffnen.
2. Chrome-Menue -> "App installieren" bzw. "Zum Startbildschirm hinzufuegen".
3. Die App funktioniert danach auch offline.

## Ersten Tag scannen
Details: [08-scannen-simulator-und-qr.md](08-scannen-simulator-und-qr.md). Kurz: im Bereich **Start & Scan** auf **NFC-Scan starten** tippen und einen NTAG-Sticker an die Rueckseite halten. Ohne NFC geht es mit QR-Code oder dem Entwickler-Simulator.

## Erste Schritte
1. App oeffnen und NFC am Smartphone aktivieren.
2. Ersten NFC-Tag an die Antenne (meist oberer Ruecken / nahe Kamera) halten.
3. Auf **Jetzt zuordnen** tippen und eine lokale Datei, einen Ordner oder einen YouTube-/YouTube-Music-Link waehlen ([09-bibliothek-verlauf-und-einstellungen.md](09-bibliothek-verlauf-und-einstellungen.md)).
4. Optional unter **Einstellungen & Daten** den Kindermodus starten ([02-kindermodus-und-elternsperre.md](02-kindermodus-und-elternsperre.md)).

Alle Einstellungen und ihre Standardwerte findest du in [06-einstellungen-referenz.md](06-einstellungen-referenz.md).

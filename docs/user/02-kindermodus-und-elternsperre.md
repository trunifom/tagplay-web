# Kindermodus und Elternsperre (Parental Gate)

Der **Einfache Modus (Kindermodus)** ist fuer Kinder von etwa 3 bis 10 Jahren gemacht: grosse bunte Kacheln, Symbole statt Text, jede Funktion mit **einem einzigen Tipp**. Einstellungen, technische Nummern und Loeschfunktionen sind ausgeblendet.

> Stand: Kindermodus und Elternsperre sind umgesetzt (Task P1-07). Der Erweiterte Modus mit Bibliothek und Verlauf steht in [09-bibliothek-verlauf-und-einstellungen.md](09-bibliothek-verlauf-und-einstellungen.md).

## Tutorial: Kindermodus einrichten (2 Minuten)
1. Oeffne TagPlay (Erweiterter Modus). Die Karte **Kindersicherung** steht oben.
2. Waehle bei **Elternsperre**, wie du den Kindermodus wieder verlassen willst (siehe unten). Standard ist eine Rechenaufgabe.
3. Optional: setze eine **4-stellige PIN** und waehle dann die Elternsperre "4-stellige PIN".
4. Tippe auf **Kindermodus starten**. Das Kind sieht nur noch die grosse Kinderansicht.
5. Ab jetzt merkt sich TagPlay den Modus: auch nach einem Neustart startet die App im Kindermodus.

## Was das Kind sieht und kann
- **Scan-Ring:** Beim Auflegen eines Tags leuchtet ein Ring mit Symbol: gruen mit Abspielen-Symbol = los geht's, Pause-Symbol = pausiert, Fragezeichen = Tag noch nicht zugeordnet, **Antenne = bitte nochmal versuchen**, Schloss = gesperrt. Dazu gibt es eine kurze Vibration und (optional) einen sanften Ton.
- **Tag scannen starten:** Android verlangt einmal einen Tipp, bevor die App Tags lesen darf. Danach reicht das Auflegen.
- **Player:** Zurueck, Abspielen/Pause, Stopp, Weiter und ein dicker Fortschrittsbalken.
- **Meine Lieblinge:** grosse Kacheln fuer jeden aktiven Tag - antippen startet ihn auch ohne Tag (abschaltbar). Administrations- und Netzwerkkarten werden nie angezeigt.
- Kein Doppel-Tippen, kein Ziehen, keine versteckten Wischgesten.
- Das kleine **Schloss** oben rechts oeffnet den Eltern-Bereich.

## So kommen Eltern zurueck
Tippe auf das Schloss. Je nach Einstellung:
| Elternsperre | Ablauf |
| --- | --- |
| **Rechenaufgabe** (Standard) | Eine Aufgabe wie "14 + 7" loesen. Bei jedem Fehler kommt eine neue Aufgabe. |
| **Knopf gedrueckt halten** | 3 Sekunden gedrueckt halten (Fortschrittsbalken). Zu kurz zaehlt nicht als Fehlversuch. Mit der Tastatur: Leertaste halten. |
| **4-stellige PIN** | PIN eingeben. Die PIN wird nur als Pruefwert gespeichert. |
| **Keine** | Der Wechsel erfolgt sofort (nur fuer eigene Geraete ohne Kinderzugriff). |
| **Admin-Tag** | Ein als Admin-Karte eingerichteter Tag entsperrt sofort, ohne Frage. Der gleiche Tag wechselt auch wieder zurueck in den Kindermodus. |

- **Zu viele Fehlversuche:** Nach 5 falschen Antworten ist die Sperre 30 Sekunden zu (einstellbar). Auch die richtige Antwort gilt dann nicht. Ein Neuladen der Seite hebt die Sperre nicht auf: Zaehler und Wartezeit bleiben erhalten.
- **Entsperrt bleiben:** Nach erfolgreichem Entsperren fragt TagPlay 10 Minuten lang nicht erneut (einstellbar, 0 = immer fragen). "Kindermodus starten" sperrt wieder.
- **Elternsperre-Dauer 0:** Mit "Entsperrt bleiben = 0" fragt TagPlay bei jedem Wechsel; das Entsperren funktioniert trotzdem.
- **PIN vergessen?** Wechsle die Elternsperre ueber einen Admin-Tag oder oeffne TagPlay-Einstellungen im Browser (App-Daten). Ohne gesetzte PIN faellt die Sperre automatisch auf die Rechenaufgabe zurueck.

## Schutzfunktionen (Karte "Kindersicherung")
- **Maximale Lautstaerke** (10 bis 100 %, Standard 75 %).
- **Externe Links (YouTube) sperren** (Standard: an). Die Kinderansicht zeigt dann keine YouTube-Kacheln, und ein YouTube-Tag zeigt ein Schloss.
- **Kacheln auch ohne Tag antippen.**
- **Krabblermodus:** alle Tasten sind gesperrt, nur das Schloss bleibt. Tags funktionieren weiter. Gut fuer Babys, die auf dem Display herumtippen.

## Spielzeit und Ruhezeit
Damit nicht rund um die Uhr gespielt wird, gibt es zwei Grenzen, die **nur im Kindermodus** gelten (Eltern im Erweiterten Modus sind nie begrenzt):
- **Spielzeit pro Tag:** z. B. 45 Minuten. Zaehlt, solange im Kindermodus Musik oder Video von diesem Geraet laeuft. Ist die Zeit um, stoppt die Wiedergabe, und das Kind sieht ein Schlafgesicht mit "Jetzt ist Pause. Bis spaeter!". Um Mitternacht beginnt ein neuer Tag.
- **Ruhezeit:** z. B. 20 bis 7 Uhr. In dieser Zeit startet im Kindermodus nichts.
Einstellen: Einstellungen, Bereich "Web-App", Eintraege "Kindermodus: Spielzeit pro Tag", "Kindermodus: Ruhezeit" und die beiden Uhrzeiten. In der Karte "Kindersicherung" siehst du "Spielzeit heute" und kannst sie mit **Spielzeit zuruecksetzen** wieder freigeben (z. B. als Belohnung).

Gut zu wissen: YouTube laeuft ausserhalb der App und wird nicht mitgezaehlt; ein Start wird aber in der Ruhezeit oder bei aufgebrauchter Zeit verweigert. Die Grenzen sind eine Erziehungshilfe, kein Schutz gegen technisch versierte Kinder (Eltern-Sperre waehlen, siehe oben).

## Erklaerung: Warum so?
Kinder bekommen kurze, eindeutige Rueckmeldungen statt technischer Meldungen, und die Eltern-Sperre sitzt bewusst oben in der Ecke. Eine 4-stellige PIN ist nur ein Sichtschutz; den eigentlichen Schutz vor Raten bietet die Fehlversuch-Sperre.

## YouTube im Kindermodus (ab P1-06)
Im Einfachen Modus werden YouTube-Links gesperrt, solange "Externe Links blockieren" aktiv ist (Standard). Der Tag zeigt dann eine freundliche Meldung statt einer YouTube-Karte. Details: [04-medien-und-youtube.md](04-medien-und-youtube.md).

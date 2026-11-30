# Medien und YouTube

> Stand: Die Erkennung und Pruefung von YouTube-Links ist umgesetzt (Task P1-02). Das Zuordnen per Oberflaeche und die Wiedergabe folgen in P1-05 bis P1-08.

## Welche YouTube-Links funktionieren?
TagPlay erkennt diese Link-Arten und raeumt sie automatisch auf:

| Link-Art | Beispiel |
| --- | --- |
| Video | `https://www.youtube.com/watch?v=dQw4w9WgXcQ` |
| Kurzlink | `https://youtu.be/dQw4w9WgXcQ` |
| Shorts | `https://www.youtube.com/shorts/dQw4w9WgXcQ` |
| YouTube-Music-Titel | `https://music.youtube.com/watch?v=dQw4w9WgXcQ` |
| Playlist | `https://www.youtube.com/playlist?list=PL...` |
| Video in Playlist | `...watch?v=<ID>&list=<PLAYLIST>` |

- Tracking-Anhaenge wie `?si=...` werden entfernt. Die Startzeit (`t=90`, `t=1m30s`) und die Playlist bleiben erhalten.
- Aus Sicherheitsgruenden werden nur YouTube-Adressen mit `https` akzeptiert. Links anderer Seiten oder andere Link-Arten (zum Beispiel `javascript:` oder `file:`) werden abgelehnt.

## Gut zu wissen: Hintergrundwiedergabe
Mit kostenlosem YouTube bzw. YouTube Music stoppt die Wiedergabe, sobald der Bildschirm ausgeht. Fuer Hoerspiele bei ausgeschaltetem Display eignen sich lokale Dateien oder ein YouTube-Music-Premium-Abo. TagPlay umgeht diese Regeln nicht.

## Lokale Dateien und Ordner
Seit Task P1-05 kann TagPlay Musik, Hoerspiele und Videos von deinem Geraet abspielen. Nichts wird hochgeladen.

### Tutorial: Medienordner einrichten
1. Im Bereich **Medien** auf **Medienordner waehlen** tippen.
2. Den Ordner mit deinen Hoerspielen und Videos auswaehlen und den Zugriff erlauben.
3. Fertig: Der Ordner erscheint in der Liste. Du kannst mehrere Ordner hinzufuegen.

TagPlay hat nur **Lesezugriff**. Es wird nichts geaendert, verschoben oder geloescht.

### Erklaerung: Zugriff nach einem Neustart
Der Browser vergisst die Freigabe aus Sicherheitsgruenden oft nach einem Neustart. Dann steht beim Ordner **Zugriff abgelaufen** und es erscheint **Zugriff erneuern**. Ein Tipp darauf reicht. Beim Scannen eines Tags fragt der Browser ggf. selbst noch einmal.

### Was wird abgespielt?
| Zuordnung | Verhalten |
| --- | --- |
| Einzelne Datei | spielt die Datei; merkt sich die Position (Fortsetzen) |
| Ordner als Album | spielt alle Audiodateien nacheinander (Reihenfolge nach Name, "Folge 2" vor "Folge 10"), optional gemischt; merkt sich Titel und Position |
| Video | spielt im Player; Bildschirm bleibt im Browser |

Unterstuetzte Endungen (einstellbar): mp3, m4a, aac, ogg, oga, opus, wav, flac sowie mp4, m4v, webm, mov, ogv.

### Der Player
Titel, Zeitleiste, Vor-/Zurueck-Springen (Standard 15 Sekunden), naechster/vorheriger Titel und Pause. Auf dem Sperrbildschirm und in der Benachrichtigung erscheinen dieselben Tasten. Die Lautstaerke ist durch die **maximale Lautstaerke** der Kindersicherung begrenzt.

Scannst du denselben Tag erneut, wird pausiert bzw. fortgesetzt. Wurde die Wiedergabe beendet oder gestoppt, startet der Tag wieder von vorn bzw. an der gemerkten Stelle.

### Schnellerer Start (Cache)
Kleine, oft gespielte Dateien kopiert TagPlay in einen privaten Zwischenspeicher (nur fuer die App sichtbar). Groesse und Limits stellst du in den App-Einstellungen ein; der Cache laesst sich abschalten.

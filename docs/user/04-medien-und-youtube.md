# Medien und YouTube

> Stand: Link-Erkennung (P1-02), lokale Medien (P1-05) sowie die YouTube-Karte, Schlummer-Timer und Teilen-Funktion (P1-06) sind umgesetzt. Das Zuordnen geht ueber "Jetzt zuordnen" ([09-bibliothek-verlauf-und-einstellungen.md](09-bibliothek-verlauf-und-einstellungen.md)).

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

## YouTube per Tag starten
Wenn du einen Tag mit einem YouTube- oder YouTube-Music-Link scannst, erscheint eine **Karte**. Standardmaessig zeigt sie **den Player direkt in TagPlay** (das Video laeuft sichtbar in der Karte, auch bei YouTube-Music-Links) und darunter einen grossen Knopf ("In YouTube oeffnen"). Unter **Einstellungen & Daten** in der Gruppe **"Web-App (nur dieser Prototyp)"** wechselst du mit **"YouTube-Anzeige"** auf "Nur Knopf zum Oeffnen". Der Player startet nur, wenn der Browser das Abspielen ohne Fingertipp erlaubt; sonst tippst du auf den Play-Knopf im Player.

Optional kann TagPlay beim Scannen **sofort versuchen, den Link in einem neuen Browser-Tab zu oeffnen** ("YouTube automatisch im Browser oeffnen", standardmaessig aus). Android blockiert das oft, weil es nicht auf einen Fingertipp folgt. Dann zeigt die Karte den Hinweis "Der Browser hat das automatische Oeffnen blockiert" und die Knoepfe bleiben der sichere Weg.

Die Knoepfe der Karte:
- Auf Android oeffnet ein Tipp die YouTube-App. Ist sie nicht installiert, oeffnet sich stattdessen der Browser.
- Dazu gibt es immer einen zweiten Knopf "Im Browser oeffnen".
- Bereits laufende lokale Musik wird pausiert.
- Warum ein Tipp noetig ist: Android erlaubt Webseiten nicht, andere Apps ohne Beruehrung zu starten. Der Tag-Scan allein reicht dafuer nicht.
- Der Player in der Karte ist immer sichtbar und mindestens 200 x 200 Pixel gross (YouTube-Vorgabe; Groesse in den Einstellungen unten). YouTube-Music-Titel laufen dort als normales YouTube-Video; die Musik-App selbst laesst sich nicht einbetten.
- Im **Kindermodus** werden YouTube-Links gesperrt, wenn "Externe Links blockieren" aktiv ist (Standard).

## Links aus YouTube teilen
Tippe in der YouTube-App auf **Teilen** und waehle **TagPlay** (die App muss installiert sein). TagPlay zeigt oben "Geteilter Link bereit". Scanne danach einen neuen Tag und tippe auf **Jetzt zuordnen** - der Link ist nun mit dem Tag verbunden. "Verwerfen" loescht den wartenden Link wieder. Es wird nichts gespeichert, bevor du zuordnest.

## Schlummer-Timer und Steuerkarten
- **Schlummer-Timer:** Karte "Schlummer-Timer" mit Schnellwahl (Standard 15 / 30 / 45 / 60 Minuten), der Option "Aktuellen Titel zu Ende spielen" und einer Restzeit-Anzeige. Zum Beenden: "Abbrechen".
- **Steuerkarten (Tags):** ein Tag kann Pause/Weiter, Stopp, Naechster, Vorheriger, Lautstaerkegrenze an/aus oder einen Schlummer-Timer ausloesen.
- **Admin-Karte:** schaltet zwischen Einfachem und Erweitertem Modus um (nur wenn aktiviert). Ein PIN-Schutz folgt mit dem Kindermodus (P1-07).

## Gut zu wissen: Hintergrundwiedergabe
Mit kostenlosem YouTube bzw. YouTube Music stoppt die Wiedergabe, sobald der Bildschirm ausgeht. Fuer Hoerspiele bei ausgeschaltetem Display eignen sich lokale Dateien oder ein YouTube-Music-Premium-Abo. TagPlay umgeht diese Regeln nicht.

## Lokale Dateien und Ordner
Seit Task P1-05 kann TagPlay Musik, Hoerspiele und Videos von deinem Geraet abspielen. Nichts wird hochgeladen.

### Tutorial: Medienordner einrichten (Bereich "Einstellungen & Daten")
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

Unterstuetzte Endungen (einstellbar): Audio mp3, m4a, m4b (Hoerbuecher), aac, ogg, oga, opus, wav, wave, flac, weba, mka, 3gp, amr, mp2, mpga sowie Video mp4, m4v, webm, mov, ogv. Ob eine Datei wirklich laeuft, entscheidet dein Browser: Chrome auf Android spielt u. a. MP3, AAC/M4A, OGG/Opus, WAV und FLAC. Nicht unterstuetzt sind z. B. WMA und AIFF; dann erscheint "Dieses Dateiformat kann nicht abgespielt werden." (Dann die Datei einmal in MP3 oder M4A umwandeln.)

### Wiedergabe pro Tag einstellen (Wiederholen, Zufall, Erneut scannen)
In den Einstellungen legst du **allgemeine Standardwerte** fest (Gruppe "Wiedergabe": "Wiederholen", "Zufallswiedergabe", "Derselbe Tag nochmal"). **Jeder einzelne Tag** kann davon abweichen, z. B. ein Lieblingslied endlos wiederholen, waehrend alles andere nur einmal laeuft:
1. Bibliothek -> beim Tag **Bearbeiten** (oder beim Zuordnen eines neuen Tags).
2. Den Bereich **3 · Wiedergabe - erweitert** antippen (er klappt auf; hat der Tag schon eigene Werte, ist er von selbst offen und die Kopfzeile nennt "N eigene" sowie in einer Zeile, was eingestellt ist). Ein graues **(i)** neben der Bezeichnung erklaert das Feld mit einem Beispiel. **Alles auf Standard** setzt den Bereich zurueck. Waehlen:
   - **Vorlage** (ganz oben): setzt mehrere Werte auf einmal: *Hoerspiel / Hoerbuch* (der Reihe nach, kein Wiederholen, erneut scannen = Pause/Weiter), *Musik-Playlist* (zufaellig, Playlist endlos, erneut scannen = naechster Titel; nur Ordner), *Einschlaflied* (endlos, erneut scannen = Stoppen) oder *Alles Standard*. Danach kannst du jedes Feld einzeln aendern; dann steht dort *Eigene Einstellung*.
   - **Wiederholen:** *Standard* (folgt der allgemeinen Einstellung; die Auswahl nennt sie, z. B. "Standard (aktuell: aus)") - bei einer Datei: *Einmal abspielen* oder *Endlos wiederholen*; bei einem Ordner: *Nach dem letzten Titel stoppen*, *Jeden Titel endlos wiederholen* oder *Ganze Playlist endlos wiederholen*.
   - **Reihenfolge** (nur Ordner): *Standard*, *Zufaellige Reihenfolge* oder *Immer der Reihe nach* (gilt auch dann, wenn allgemein Zufall an ist).
   - **Erneut scannen:** Was passiert, wenn du **denselben Tag nochmals** ans Handy haeltst, waehrend er laeuft? *Standard* (allgemeine Einstellung), *Pause / Weiter*, *Stoppen*, *Von vorn starten* (ab Anfang, nicht ab der gemerkten Stelle), *Naechster Titel* (nur Ordner; springt in der Playlist weiter, auch bei Zufall) oder *Nichts tun*. Laeuft gerade nichts, startet der Tag einfach. Ein typisches Einschlaflied: *Stoppen*; eine Musik-Playlist: *Naechster Titel*.
   - **Beim Entfernen** (nur sichtbar, wenn unter Einstellungen "Option Beim Entfernen pro Tag anzeigen" an ist): *Pausieren* oder *Weiterspielen*, wenn der Tag vom Handy genommen wird. Hinweis: Web NFC meldet das Wegnehmen eines Tags nicht, am Handy hat das meist keine Wirkung. Legst du den Tag nach dem Pausieren wieder auf, geht es immer weiter.
3. **Speichern.** Die Aktion (Datei/Ordner) bleibt dabei unveraendert; es muss nichts neu eingerichtet werden.

In der Bibliothek zeigt die Karte eine Marke, wenn ein Tag abweicht (z. B. "Playlist endlos", "Zufall", "Scan: Stopp"). Die Knoepfe im Player haben immer Vorrang vor der Einstellung des Tags: wer dort "Wiederholen" antippt, bestimmt fuer die laufende Wiedergabe.

### Der Player
Titel, Zeitleiste, Vor-/Zurueck-Springen (Standard 15 Sekunden), naechster/vorheriger Titel und Pause. Darunter zwei Knoepfe fuer die **Wiedergabe-Art**:
- **Wiederholen** (Tippen schaltet weiter): *aus* (am Ende stoppt die Wiedergabe) -> *ganze Liste* (nach dem letzten Titel beginnt die Liste von vorn; "Naechster Titel" springt am Ende zurueck zum ersten) -> *ein Titel* (der aktuelle Titel laeuft immer wieder) -> *aus*.
- **Zufall** (an/aus): spielt die Titel einer Ordner-Playlist in zufaelliger Reihenfolge. Beim Einschalten bleibt der laufende Titel, nur die noch kommenden werden gemischt; beim Ausschalten gilt wieder die normale Reihenfolge. Bei Zufall merkt sich TagPlay keine Stelle in der Liste (die Reihenfolge ist jedes Mal anders).

Beide Knoepfe speichern ihre Wahl als Einstellung (Gruppe "Web-App": "Wiederholen" und "Zufallswiedergabe"), sie gilt also auch fuer den naechsten Tag. Ein Tag kann Zufall zusaetzlich fest eingestellt haben (aus der Android-App oder dem Backup). Der Schlummer-Timer mit "Aktuellen Titel zu Ende spielen" hat Vorrang vor dem Wiederholen: danach ist Schluss. Auf dem Sperrbildschirm und in der Benachrichtigung erscheinen dieselben Tasten. Die Lautstaerke ist durch die **maximale Lautstaerke** der Kindersicherung begrenzt.

Scannst du denselben Tag erneut, wird pausiert bzw. fortgesetzt. Wurde die Wiedergabe beendet oder gestoppt, startet der Tag wieder von vorn bzw. an der gemerkten Stelle.

### Schnellerer Start (Cache)
Kleine, oft gespielte Dateien kopiert TagPlay in einen privaten Zwischenspeicher (nur fuer die App sichtbar). Groesse und Limits stellst du in den App-Einstellungen ein; der Cache laesst sich abschalten.

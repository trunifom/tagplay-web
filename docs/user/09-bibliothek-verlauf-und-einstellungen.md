# Bibliothek, Verlauf und Einstellungen (Erweiterter Modus)

Der Erweiterte Modus hat vier Bereiche in der Leiste am unteren Rand. Die Wahl wird gemerkt.

## Tutorial: Einen Tag zuordnen
1. Bereich **Start & Scan**: NFC-Scan starten (oder den Simulator nutzen) und einen neuen Tag auflegen.
2. Die Karte zeigt "Neuer Tag erkannt". Tippe auf **Jetzt zuordnen** - auch wenn der Tag schon wieder weg ist.
3. Waehle, was der Tag tun soll:
   - **YouTube / YouTube Music Link**: Link einfuegen. Tracking-Anhaengsel werden entfernt.
   - **Lokale Datei**: "Medienordner durchsuchen" und eine Datei waehlen (vorher unter "Einstellungen & Daten" -> Karte "Medienordner" -> "Medienordner waehlen" einen Ordner hinzufuegen). Ist noch kein Ordner gewaehlt, bleibt die Liste leer und der Dialog sagt dir, was zu tun ist. Fehlt der Knopf "Medienordner waehlen" ganz, kann dein Browser keine Ordner auswaehlen (noetig: Chrome ab Version 132); dann geht nur ein YouTube-Link.
   - **Lokaler Ordner als Playlist**: einen Ordner mit Audiodateien waehlen.
   - **Schlummer-Timer**, **Wiedergabe steuern** oder **Admin-Karte**.
4. Optional einen Namen eingeben (sonst wird einer aus Datei oder Link gebildet) und **Zuordnen** tippen.
Ein geteilter YouTube-Link (Teilen-Funktion) wird beim Tippen auf "Jetzt zuordnen" sofort zugeordnet.

## Cover-Bilder und YouTube-Titel
- **Eigenes Bild:** Bibliothek -> **Bearbeiten** -> **Bild waehlen**. Das Bild wird verkleinert (Standard 256 px) und nur auf deinem Geraet gespeichert; es ist auch im Backup enthalten.
- **Automatisch:** Fuer YouTube-Tags wird das Vorschaubild genutzt (wird von YouTube geladen, nur wenn "YouTube-Titel nachladen" an ist). Bei lokalen Dateien und Ordnern uebernimmt TagPlay beim Zuordnen ein Bild namens *cover*, *folder*, *front* oder *album* (jpg, png, webp) aus dem Ordner.
- **Wo:** Bibliothek, "Zuletzt verwendet" und die Kacheln im Kindermodus (abschaltbar: "Cover im Kindermodus anzeigen").
- **Titel nachladen:** Fuegst du einen YouTube-Link ein, schlaegt TagPlay den Titel als Namen vor. Dabei wird **nur die Video-Nummer** an YouTube gesendet (ohne Cookies und ohne Herkunft). Ausschalten: Einstellungen -> Medien -> "YouTube-Titel nachladen". Ohne Internet traegst du den Namen selbst ein.

## Webhooks: Tag ruft eine Internet-Adresse auf
Ein Tag kann z. B. dein Licht ueber Home Assistant schalten. Das ist **standardmaessig aus**:
1. Einstellungen, "Für Fortgeschrittene" -> "Sicherheit": **Webhooks** einschalten.
2. Optional: unter "Web-App" bei "Webhooks: erlaubte Server" die Server eintragen, die erlaubt sein sollen (z. B. `homeassistant.local`). Leer heisst: jeder Server, aber immer mit Rueckfrage.
3. Tag auflegen, **Jetzt zuordnen**, Typ **Webhook**, Adresse mit `https://` eingeben, Methode waehlen (GET oder POST).
Beim Auflegen fragt TagPlay "Webhook senden?" und zeigt Server und Methode (nie die volle Adresse). **Senden** ruft sie auf; **Abbrechen** tut nichts. Die Rueckfrage kannst du pro Tag oder in den Einstellungen ausschalten.

Gut zu wissen:
- Es werden **keine** Cookies, Zugangsdaten oder persoenlichen Daten mitgeschickt; nur eine einfache Anfrage ohne Inhalt. Die Adresse selbst (oft mit einem geheimen Schluessel) steht im Backup: Backup-Dateien vertraulich behandeln.
- Ob der Server die Anfrage angenommen hat, kann die App nicht erkennen (Browser-Regel). Gemeldet werden nur Netzwerkfehler und Zeitueberschreitungen.
- In der Kinderansicht senden Webhook-Tags nichts, solange "Webhooks im Kindermodus" aus ist.

## Tags suchen, bearbeiten und neu programmieren
- **Tag auflegen statt suchen (Bearbeiten-Modus):** Im Bereich **Start & Scan** den Schalter **"Bearbeiten-Modus"** einschalten. Solange er an ist, spielt ein aufgelegter Tag **nichts ab**, sondern oeffnet sofort das Zuordnen-Fenster: bei einem neuen Tag "Tag zuordnen", bei einem bekannten "Tag neu programmieren" (mit "Bisher: ..." und seinem Namen). Dort waehlst du eine **beliebige neue Aktion** (YouTube-Link, Datei, Ordner, Schlummer-Timer, Steuerkarte, Admin-Karte, Webhook). Ein neuer Name ist optional; leer gelassen bleibt der bisherige. Der Modus ist nur fuer Erwachsene: er geht beim Wechsel in den Kindermodus automatisch aus, und in diesem Modus entstehen keine Verlaufseintraege.
- **In der Bibliothek:** Jede Karte hat **Neu zuordnen** (dasselbe Fenster). Die Suche findet Tags nach Name, Dateiname, Link-ID oder Tag-Nummer.
- **Im Verlauf:** Jeder gescannte Tag hat einen Knopf **Zuordnen** (noch ohne Aktion) bzw. **Neu zuordnen** (hat schon eine). So kannst du einen Tag, den du gerade versehentlich gelesen hast, gleich einrichten.

## Bibliothek
- **Suche** (waehrend du tippst): Name, Dateiname, Link-ID oder Tag-Nummer. Mehrere Woerter muessen alle vorkommen.
- **Filter**: Alle, Audio lokal, Video lokal, YouTube Music, YouTube, Steuerkarten, **Fehlerhafte Verknuepfung** (die Datei war beim letzten Scan nicht erreichbar).
- **Sortieren:** Name A–Z oder Z–A, zuletzt hinzugefuegt, aelteste zuerst oder nach Art (Audio, YouTube, Steuerkarten ...). Die Startreihenfolge stellst du unter "Bibliothek: Sortierung" ein.
- **Mehrere Tags auf einmal:** **Auswaehlen** tippen, Haken setzen (oder **Alle N auswaehlen** fuer alle Treffer von Suche und Filter), dann **Aktivieren**, **Deaktivieren** oder **Loeschen** (mit Rueckfrage). **Fertig** beendet den Auswahlmodus.
- **Viele Tags:** Die Liste zeigt zuerst 60 Karten; **Mehr anzeigen** (oder Weiterscrollen) laedt die naechsten. So bleibt sie auch mit Tausenden Tags flott.
- **Abspielen**: startet den Tag wie ein Scan (ohne den Tag aufzulegen).
- **Bearbeiten**: drei nummerierte Schritte. **1 · Was macht dieser Tag?** (Art, Datei/Ordner/Link, Tag-Nummer), **2 · Name und Aussehen** (Name, aktiv/inaktiv, Symbol, Farbe, Cover) und **3 · Wiedergabe - erweitert** (nur fuer Dateien, Videos und Ordner; einklappbar: Wiederholen, bei Ordnern Zufall; "Standard" = allgemeine Einstellung; die zugeklappte Kopfzeile fasst zusammen, was gilt). Der Knopf **Anderes zuordnen ...** oeffnet das Neu-Zuordnen-Fenster. Du kannst also z. B. nur den Zufallsmodus zusaetzlich einschalten, ohne die Playlist neu zu waehlen. Siehe auch Handbuch 04 ("Wiedergabe pro Tag einstellen").
- **Neu zuordnen** zeigt das Fenster **schon ausgefuellt** (gleiche Art, gleicher Link bzw. gleiche Datei/gleicher Ordner, gleiche Optionen): du aenderst nur, was du willst.
- **Neu verknuepfen** (nur lokale Medien): Datei oder Ordner neu waehlen, z. B. nach einem Umzug. Name und Tag bleiben.
- **Loeschen**: fragt nach. Der Tag selbst bleibt unveraendert und kann neu zugeordnet werden.

## Verlauf und Diagnose
- Chronologische Scans mit Badge **OK**, **Unbekannt** oder **Fehler**, Quelle (NFC, QR, Simulator, Kachel) und verstaendlicher Fehlermeldung. "Mehr laden" blaettert; "Verlauf leeren" fragt nach.
- Bei einer nicht erreichbaren Datei gibt es **Datei neu verknuepfen** direkt in der Zeile.
- **Tag-Inspektor**: Nummer des zuletzt gelesenen Tags (beide Byte-Reihenfolgen), Laenge, Technik und ein Hinweis, wenn es eine **Zufalls-UID** ist (z. B. Bankkarte - nicht verwendbar).
- **Diagnoselog**: Anzahl Eintraege, Export als Datei und Leeren. Das Log enthaelt keine Namen oder Dateiinhalte.
- **Hilfe**: Antennenposition, passende Tags, Tonie-Figuren, Bankkarten, 125-kHz-Chips, "Es passiert nichts?".

## Datenschutz
Ganz unten im Bereich **Einstellungen** erklärt die Karte **Datenschutz**, was TagPlay auf dem Gerät speichert und **wann es ins Internet geht**. Neben jeder Funktion (YouTube-Player, Titel nachladen, Vorschaubilder, Webhooks) steht, ob sie gerade **An** oder **Aus** ist; das folgt deinen Einstellungen. Sonst überträgt TagPlay nichts: Musik und Videos von deinem Gerät verlassen es nie, es gibt kein Konto und keine Auswertung.

**Alle lokalen Daten löschen** entfernt Zuordnungen, Verlauf, Einstellungen, Cover und Ordner-Berechtigungen von diesem Gerät (nach einer Rückfrage; die App lädt danach neu). Deine Musik- und Videodateien bleiben unberührt. Erstelle vorher ein Backup, wenn du etwas behalten willst.

## Sprache wechseln
Unter **Einstellungen, "Aussehen & Sprache", "Sprache / Language"**: **Deutsch**, **English** oder **Automatisch** (folgt der Sprache des Browsers). Nach dem Wechsel laedt sich die App einmal neu. Betroffen sind alle Texte der App; Namen, die du selbst vergeben hast, und automatisch erzeugte Namen aus der Zeit vor dem Wechsel (z. B. "YouTube-Video") bleiben, wie sie sind.

## Aussehen anpassen (Farbwelt, Schriftgroesse)
Unter **Einstellungen, "Aussehen & Sprache"**:
- **Farbwelt:** Meer, Wald, Sonnenuntergang, Beere, Schiefer oder **Eigene Farbe** (Farbwaehler bei "Eigene Farbe"). Die Farbe wird automatisch so angepasst, dass Knoepfe und Texte gut lesbar bleiben, auch im dunklen Farbschema. "Hoher Kontrast" bleibt immer unveraendert.
- **Schriftgroesse:** 1 ist normal, 1,25 macht alles 25 % groesser. Gilt fuer die ganze App.
- **Gut lesbare Schrift:** breite, offene Buchstaben mit mehr Abstand; hilft zum Beispiel bei Leseschwaeche.
Alles wirkt sofort. "Gruppe zuruecksetzen" bringt die Standardwerte der Gruppe zurueck. Die Einstellungen gelten nur fuer die Web-App und stehen nicht im Backup.

## Einstellungen und Daten
- Die Einstellungen sind nach Aufgaben in **Gruppen** geordnet: **Wiedergabe** (Wiederholen, Zufall, erneut scannen, Fortsetzen, Schlummer-Timer), **Tags & Scannen**, **Aussehen & Sprache**, **Kinderansicht**, **Spielzeit & Ruhezeit**, **YouTube**, **Bibliothek & Cover** und **Daten & Backup**. Technisches liegt im eingeklappten Bereich **Für Fortgeschrittene** (Medien-, YouTube- und Speicher-Technik, Sicherheit, Eingabe & Funktionen, Diagnose). Es ist immer nur eine Gruppe offen; die zugeklappte Gruppe nennt, was drin ist, und zeigt "N geändert", wenn etwas vom Standard abweicht.
- **Suche:** Das Feld "Einstellung suchen" findet Einstellungen nach Name, Erklärung und Gruppe (alle Wörter müssen passen); passende Gruppen öffnen sich von selbst, ein leeres Feld bringt die Ansicht zurück.
- **Hilfe:** Das graue **(i)** neben einer Einstellung erklärt sie; der Text klappt darunter auf.
- Die Reihenfolge und Zuordnung der Gruppen steht in `src/domain/config/settings-layout.ts` und kann dort angepasst werden (auch einzelne Einstellungen ausblenden).
- Aenderungen gelten **sofort** und werden gespeichert. Abweichungen vom Standard tragen die Markierung **geaendert** und zeigen den Standardwert.
- **Zuruecksetzen**: einzelne Einstellung, ganze Gruppe oder alle Einstellungen (mit Rueckfrage). Tag-Zuordnungen und Verlauf bleiben erhalten.
- **Ungueltige Eingaben** werden erklaert (z. B. "Erlaubt sind Werte von 500 bis 5000") und die Anzeige springt auf den gespeicherten Wert zurueck.
- **Einstellungsprofil**: exportieren oder importieren (*Zusammenfuehren* oder *Alle Werte ersetzen*). Es enthaelt nur Einstellungen, keine Tags und Dateien. Ungueltige Werte in einer Datei werden uebersprungen und gezaehlt.
- Oben: **Medienordner** (Ordner hinzufuegen, Zugriff erneuern, entfernen).
- Darunter: **Kindersicherung** (Kindermodus starten, Elternsperre, PIN) und **Daten & Backup**.

## Hinweise im Start-Bereich
- **Backup-Erinnerung:** Nach 30 Tagen ohne Backup (einstellbar unter "Speicher, Verlauf & Backup", 0 = nie) erscheint oben ein Hinweis mit **Jetzt sichern** und **Morgen erinnern**. Er verschwindet, sobald eine Backup-Datei gespeichert wurde. Ein abgebrochener Speichern-Dialog zaehlt nicht. Ohne Tags gibt es keine Erinnerung.
- **Medienordner brauchen Freigabe:** Chrome vergisst Ordner-Berechtigungen oft nach einem Neustart. Dann zeigt TagPlay "N Medienordner brauchen neue Freigabe" mit einem Knopf **Freigabe erneuern**, der alle Ordner nacheinander freigibt (der Browser fragt jeweils nach). Im Kindermodus gibt es dafuer einen grossen Knopf **Freigeben**.

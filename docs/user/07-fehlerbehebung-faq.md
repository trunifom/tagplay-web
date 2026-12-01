# Fehlerbehebung und FAQ

> Die Meldungen erscheinen in der App. Diese Seite erklaert, was sie bedeuten.

## NFC
| Meldung / Situation | Bedeutung | Was hilft |
| --- | --- | --- |
| "Diese Karte wird nicht unterstuetzt" (Zufalls-UID, Code `ERR_NFC_RANDOM_UID`) | Meist eine Bank- oder Kreditkarte. Sie meldet bei jedem Kontakt eine andere Nummer und kann nicht als Tag dienen. TagPlay liest nie Kartendaten. | Einen NTAG-Sticker oder eine andere Karte verwenden. |
| Tag wird nicht gelesen (Web NFC) | Web NFC kann nur Tags mit NDEF-Format lesen. Hotelkarten und Tonie-Figuren sind meist nicht NDEF. | NTAG-Sticker verwenden oder die native Android-App nutzen. |
| "NFC ist aus" | NFC ist am Geraet ausgeschaltet oder die Berechtigung fehlt. | In den Android-Einstellungen NFC einschalten. |

### Scannen im Browser
| Situation | Was hilft |
| --- | --- |
| Der Button "NFC-Scan starten" ist grau | Web NFC gibt es nur in Chrome auf Android ueber HTTPS oder localhost. Nutze den QR-Code oder den Simulator. |
| "Der NFC-Zugriff wurde nicht erlaubt" | Berechtigung im Browser erteilen und erneut tippen. |
| "NFC ist ausgeschaltet" | NFC in den Android-Einstellungen aktivieren. |
| Kamera-Zugriff fuer QR verweigert | Kamera-Berechtigung fuer die Seite erlauben. |
| Hotelkarte oder Tonie wird nicht erkannt | Der Browser liest nur NDEF-Tags. Nutze NTAG-Sticker oder die Android-App. |

### Medien
| Meldung | Bedeutung und Loesung |
| --- | --- |
| "Die Datei wurde nicht gefunden" | Die Datei wurde verschoben oder geloescht, oder der Ordner fehlt. Medienordner pruefen bzw. neu waehlen. |
| "Der Zugriff auf den Medienordner wurde entzogen" | Beim Ordner **Zugriff erneuern** tippen. |
| "Dieses Dateiformat kann nicht abgespielt werden" | Der Browser kennt das Format nicht. Datei in mp3/m4a/ogg umwandeln. |
| Button "Medienordner waehlen" fehlt | Dein Browser kann keine Ordner auswaehlen. Nutze Chrome ab Version 132. |
| Musik stoppt bei ausgeschaltetem Bildschirm | Browser-/Geraeteeinstellung: Akku-Optimierung fuer Chrome/TagPlay ausschalten. Lokale Dateien laufen am zuverlaessigsten. |

## Lokale Dateien: "Medienordner durchsuchen" findet nichts
| Meldung | Was zu tun ist |
| --- | --- |
| "Keine abspielbaren Dateien gefunden ... noch kein Medienordner gewaehlt" | Unter **Einstellungen & Daten** -> **Medienordner** -> **Medienordner waehlen** einen Ordner mit Musik auswaehlen und den Zugriff erlauben. Danach im Zuordnen-Dialog erneut "Medienordner durchsuchen". |
| "Dieser Browser kann keine Ordner auswaehlen" | Chrome ab Version 132 auf Android (oder ein Computer) nutzen; sonst nur YouTube-Links zuordnen. |

## Mehrfach-Scan
Haelt man denselben Tag laenger an das Geraet, loest er nicht mehrfach aus. Wie lange gewartet wird, stellst du bei "Entprellzeit" ein (Standard 2 Sekunden). Was beim erneuten Scan desselben Tags passiert (ignorieren, Pause umschalten, neu starten), legt "Gleicher Tag erneut" fest. Siehe [06-einstellungen-referenz.md](06-einstellungen-referenz.md).

## YouTube
| Meldung | Bedeutung |
| --- | --- |
| "Link nicht erkannt" (`ERR_YT_INVALID_URL`) | Der Link ist kein gueltiger YouTube-/YouTube-Music-Link. Details: [04-medien-und-youtube.md](04-medien-und-youtube.md). |
| "YouTube ist im Kindermodus gesperrt" (`ERR_YT_BLOCKED_IN_KIDS_MODE`) | Im Einfachen Modus sind externe Links blockiert. Eltern koennen das in den Einstellungen unter Kindersicherung aendern. |
| YouTube-App oeffnet sich nicht | Tippe auf den grossen Knopf der Karte (ein Scan allein darf keine App starten). Fehlt die App, nutze "Im Browser oeffnen". |
| Geteilter Link erscheint nicht | TagPlay muss als App installiert sein (Chrome: "Zum Startbildschirm hinzufuegen"). Das Teilen muss in den Einstellungen aktiv sein. |
| Admin- oder Steuerkarte tut nichts / Meldung zur Konfiguration | Die Funktion ist deaktiviert (Funktionsschalter "Modifikationskarten" bzw. "Admin-Tag"). |

## Weitere Meldungen
| Meldung | Bedeutung und Loesung |
| --- | --- |
| "Der lokale Speicher ist nicht verfuegbar" | Der Browser verweigert den Zugriff auf seinen Speicher (z. B. privates Fenster oder gesperrte Website-Daten). Browser-Einstellungen pruefen, Seite neu laden. |
| "Der Browser hat das automatische Abspielen blockiert" | Einmal auf Abspielen tippen (oder zuerst "Tag scannen starten"), danach klappt es. |
| "Die gelesene Nummer ist ungueltig" | Der Tag lieferte keine brauchbare Nummer. Erneut auflegen. |
| "Diese Aktion ist ausgeschaltet oder noch nicht verfuegbar" | Der Funktionsschalter dafuer ist aus (Einstellungen, "Für Fortgeschrittene", zum Beispiel "Sicherheit" oder "Eingabe & Funktionen"). |
| "Ein unerwarteter Fehler ist aufgetreten" | Details stehen im Diagnoselog (Verlauf & Diagnose). Bitte mit dem Log melden. |
| "Die Datei ist zu gross fuer den Import" | Die Backup-Datei ist groesser als erlaubt (Einstellung "Groesste Importdatei"). |

## Cover und Titel
| Frage | Antwort |
| --- | --- |
| "Das Bild konnte nicht verwendet werden" | Die Datei ist kein jpg/png/webp oder beschaedigt (max. 25 MB). Anderes Bild waehlen. |
| Kein Vorschaubild bei YouTube-Tags | "YouTube-Titel nachladen" und "YouTube-Vorschaubilder als Cover" muessen an sein; ohne Internet bleibt das Symbol. |
| Der Titel wurde nicht geladen | Ohne Internet oder bei Blockade: Namen selbst eintragen. Das Zuordnen funktioniert immer. |
| Datenschutz der Titel-Abfrage | Nur die Video-/Playlist-Nummer geht an youtube.com, ohne Cookies und Herkunft. Abschaltbar. |

## Hinweise und Erinnerungen
| Frage | Antwort |
| --- | --- |
| Warum erinnert mich TagPlay an ein Backup? | Der Browser kann lokale Daten bei Platzmangel loeschen. Ein Backup schuetzt deine Zuordnungen. Einstellbar unter "Speicher, Verlauf & Backup" (0 = nie). |
| Ich habe gesichert, aber der Hinweis kommt wieder | Das Datum wird nur gespeichert, wenn die Datei wirklich gespeichert wurde (nicht bei Abbruch des Dialogs). |
| "Medienordner brauchen neue Freigabe" | Chrome hat die Berechtigung vergessen. Auf **Freigabe erneuern** tippen und im Browser-Dialog "Erlauben" waehlen. |

## Bibliothek, Verlauf und Einstellungen
| Frage / Meldung | Antwort |
| --- | --- |
| "Jetzt zuordnen" fehlt | Die Karte erscheint nur nach einem unbekannten Tag. Den Tag erneut auflegen. |
| "Tag bereits zugeordnet" (Meldung "Eine Einstellung oder Eingabe ist ungueltig") | Dieser Tag hat schon eine Zuordnung. In der Bibliothek bearbeiten oder loeschen. |
| "Keine abspielbaren Dateien gefunden" | Zuerst unter "Einstellungen & Daten" -> Medienordner einen Ordner hinzufuegen und den Zugriff erlauben. |
| Eintrag "Datei nicht erreichbar" / "Fehlerhafte Verknuepfung" | Die Datei wurde verschoben oder der Zugriff entzogen. In der Bibliothek **Neu verknuepfen**. |
| "Erlaubt sind Werte von ... bis ..." | Der eingegebene Wert liegt ausserhalb des Bereichs; die Einstellung bleibt unveraendert. |
| "Die Datei ist kein gueltiges Einstellungsprofil" | Nur Profile verwenden, die TagPlay exportiert hat (Dateiendung .json). |
| Der Tag-Inspektor fehlt | In "Für Fortgeschrittene" -> "Diagnose" ist "Tag-Inspektor" ausgeschaltet. |

## Spielzeit und Ruhezeit
- **Das Kind sieht ein Schlafgesicht und nichts spielt:** Die Ruhezeit laeuft oder die Spielzeit fuer heute ist aufgebraucht. In der Karte "Kindersicherung" steht der Stand; **Spielzeit zuruecksetzen** gibt den Tag wieder frei, die Zeiten stehen unter "Web-App" in den Einstellungen.
- **Die Spielzeit steht auf 0, obwohl gespielt wurde:** Gezaehlt wird nur lokale Wiedergabe im Kindermodus (nicht YouTube, nicht im Erweiterten Modus). Um Mitternacht beginnt ein neuer Tag.

## Datenschutz und Löschen
- **Wie bekomme ich alles vom Gerät?** Einstellungen, Karte "Datenschutz", **Alle lokalen Daten löschen**. Danach ist TagPlay wie neu. Vorher ein Backup erstellen, falls nötig.
- **Wohin gehen Daten?** Nur bei den Funktionen, die in der Karte "Datenschutz" mit **An** markiert sind, und nur an die dort genannten Server.

## Webhooks
- **"Diese Aktion ist in den Einstellungen ausgeschaltet..."** beim Auflegen: "Webhooks" ist aus, die Kinderansicht ist aktiv (und "Webhooks im Kindermodus" aus) oder der Server steht nicht in "erlaubte Server".
- **"Der Webhook konnte nicht gesendet werden"**: keine Internetverbindung, falsche Adresse oder der Server antwortet nicht innerhalb der Wartezeit.
- **Nichts passiert, obwohl keine Meldung kommt:** Die App sieht nicht, ob der Server die Anfrage angenommen hat. Adresse im Browser oder in der Smart-Home-App pruefen.

## Kindermodus und Elternsperre
| Frage / Meldung | Antwort |
| --- | --- |
| "Leider falsch. Noch 2 Versuche." | Die Elternsperre wurde nicht bestanden; eine neue Aufgabe erscheint. |
| "Zu viele Versuche. Bitte 30 Sekunden warten." | Die Fehlversuch-Sperre ist aktiv. Warten, dann erneut versuchen. |
| "Zu kurz. Bitte laenger halten." | Beim Gedulds-Knopf die ganze Zeit gedrueckt halten (Standard 3 Sekunden). Zaehlt nicht als Fehlversuch. |
| Ich komme nicht mehr aus dem Kindermodus | Schloss oben rechts antippen. Mit Admin-Tag geht es sofort. Ohne PIN faellt die Sperre auf die Rechenaufgabe zurueck. |
| Die PIN-Sperre laesst sich nicht auswaehlen | Zuerst eine 4-stellige PIN speichern. |
| Das Kind sieht eine Antenne | Der Tag konnte nicht gelesen werden. Tag ruhig an die Geraeterueckseite halten und erneut versuchen. |
| Das Kind sieht ein Schloss | Die Aktion ist gesperrt (z. B. YouTube-Link bei aktiver Link-Sperre). |
| Tasten reagieren nicht | Der Krabblermodus ist an (Hinweis in der Kinderansicht). Ueber das Schloss in den Erweiterten Modus wechseln und ihn dort ausschalten. |
| Tags werden im Kindermodus nicht gelesen | Einmal "Tag scannen starten" tippen; Android verlangt dafuer eine Beruehrung. |

## Einstellungen
Wird ein gespeicherter Wert ungueltig (zum Beispiel ausserhalb des erlaubten Bereichs), nutzt TagPlay fuer diesen einen Wert wieder den Standard und zeigt einen Hinweis. Alles andere bleibt unveraendert.

## Diagnose
Im Erweiterten Modus kann das Diagnoselog (die letzten 500 Ereignisse) exportiert werden. Es enthaelt keine Dateiinhalte, Passwoerter oder Kartennummern.

# Fehlerbehebung und FAQ

> Die Meldungen erscheinen ab den UI-Tasks (P1-07/P1-08) in der App. Diese Seite erklaert schon jetzt, was sie bedeuten.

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

## Mehrfach-Scan
Haelt man denselben Tag laenger an das Geraet, loest er nicht mehrfach aus. Wie lange gewartet wird, stellst du bei "Entprellzeit" ein (Standard 2 Sekunden). Was beim erneuten Scan desselben Tags passiert (ignorieren, Pause umschalten, neu starten), legt "Gleicher Tag erneut" fest. Siehe [06-einstellungen-referenz.md](06-einstellungen-referenz.md).

## YouTube
| Meldung | Bedeutung |
| --- | --- |
| "Link nicht erkannt" (`ERR_YT_INVALID_URL`) | Der Link ist kein gueltiger YouTube-/YouTube-Music-Link. Details: [04-medien-und-youtube.md](04-medien-und-youtube.md). |

## Einstellungen
Wird ein gespeicherter Wert ungueltig (zum Beispiel ausserhalb des erlaubten Bereichs), nutzt TagPlay fuer diesen einen Wert wieder den Standard und zeigt einen Hinweis. Alles andere bleibt unveraendert.

## Diagnose
Im Erweiterten Modus kann das Diagnoselog (die letzten 500 Ereignisse) exportiert werden. Es enthaelt keine Dateiinhalte, Passwoerter oder Kartennummern.

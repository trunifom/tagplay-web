# Checkliste: Realgeraete-Test (P1-09)

Diese Punkte lassen sich nur mit einem echten Android-Smartphone pruefen (Chrome, NFC). Der Rest ist durch Vitest und Playwright abgedeckt. Bitte Ergebnis eintragen (OK / Fehler + Notiz) und das ausgefuellte Blatt im Abnahmeprotokoll (P1-09) vermerken.

## Vorbereitung
Einfachster Weg: die App von GitHub Pages installieren (Link und Einrichtung in [docs/user/10-installation-und-test-auf-dem-handy.md](../user/10-installation-und-test-auf-dem-handy.md)) und mit Schritt 4 weitermachen. Die Schritte 2 und 3 brauchst du nur fuer den USB-Weg.

1. Smartphone: Entwickleroptionen und USB-Debugging an, NFC an, Chrome ab Version 132.
2. PC: `npm run dev` starten. Telefon per USB verbinden und `adb reverse tcp:5173 tcp:5173` ausfuehren.
3. Im Chrome des Telefons `http://localhost:5173` oeffnen (Debugging: `chrome://inspect`). `localhost` zaehlt als sicherer Kontext, deshalb funktioniert Web NFC.
4. Material: ein NTAG213/215/216-Sticker (NDEF-formatiert), eine Bankkarte (nur Auflegen!), optional Hotelkarte oder Tonie, ein Ordner mit 2 bis 3 MP3-Dateien und 1 MP4.

## A. Tag-Eingang (Pflichtenheft 8.1)
| # | Pruefung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| A1 | "NFC-Scan starten" tippen, NTAG auflegen | Karte "Neuer Tag erkannt", UID als `uid:...` | |
| A2 | Denselben Tag sofort nochmal | "Derselbe Tag wurde gerade erst gelesen" (Entprellung) | |
| A3 | Bankkarte auflegen | Meldung "Bankkarte / Zufalls-UID", keine Aktion, es werden keine Daten gesendet | |
| A4 | Tag ohne NDEF (z. B. Hotelkarte) auflegen | Freundliche Meldung (NDEF), kein Absturz | |
| A5 | NFC am Telefon ausschalten, Scan starten | Hinweis "NFC ist ausgeschaltet" | |
| A6 | Tag-Inspektor nach A1 ansehen | UID MSB/LSB, Laenge, "Zufalls-UID: Nein" | |

## B. Medien (File System Access, Media Session)
| # | Pruefung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| B1 | "Medienordner waehlen", Ordner mit MP3 auswaehlen | Ordner erscheint, Zugriff "gewaehrt" | |
| B2 | Tag mit "Lokale Datei" zuordnen, Tag auflegen | Wiedergabe startet | |
| B3 | Mitten im Titel pausieren, Tag erneut auflegen | Pause/Weiter bzw. Neustart je nach Einstellung, Position wird fortgesetzt | |
| B4 | Ordner als Playlist zuordnen, auflegen | Titel laufen nacheinander | |
| B5 | Bildschirm sperren | Sperrbildschirm zeigt Titel und Tasten (Media Session); Wiedergabe laeuft weiter (oder stoppt, siehe R-12) | |
| B6 | Browser komplett schliessen und neu oeffnen | "Zugriff erneuern" erscheint, 1 Tap genuegt | |
| B7 | Datei verschieben, Tag auflegen | Fehler "Datei nicht gefunden", Bibliothek zeigt "Fehlerhafte Verknuepfung", "Neu verknuepfen" repariert | |

## C. YouTube, Teilen, Schlummer-Timer
| # | Pruefung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| C1 | YouTube-Tag auflegen | Karte mit Knopf "In YouTube oeffnen"; Tippen oeffnet die App (oder den Browser) | |
| C2 | In der YouTube-App "Teilen" -> TagPlay | TagPlay oeffnet "Geteilter Link bereit"; neuer Tag -> "Jetzt zuordnen" funktioniert | |
| C3 | Schlummer-Timer 1 Minute starten (mit "Titel zu Ende") | Nach Ablauf stoppt die Wiedergabe nach dem Titel | |

## D. PWA / WebAPK / Offline
| # | Pruefung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| D1 | Chrome-Menue "App installieren" | Installation als WebAPK, Symbol und Name "TagPlay" | |
| D2 | Flugmodus, App starten | App startet, Einstellungen und Bibliothek funktionieren | |
| D3 | Installierte App: NFC-Scan | Funktioniert wie im Browser (https oder localhost erforderlich) | |

## E. Kindermodus
| # | Pruefung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| E1 | "Kindermodus starten" | Grosse Kacheln, kein Menue; Tippflaechen bequem fuer Kinderfinger | |
| E2 | Tag auflegen | Ring, Vibration, optional Ton | |
| E3 | Schloss, Rechenaufgabe loesen | Rueckkehr in den Erweiterten Modus | |
| E4 | Krabblermodus an, Display wild antippen | Nichts passiert, Tag-Scan funktioniert | |
| E5 | Admin-Tag zuordnen und auflegen | Wechselt den Modus ohne Frage | |

## F. Backup
| # | Pruefung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| F1 | "Backup exportieren" | Datei wird gespeichert (Speichern-Dialog oder Download) | |
| F2 | Datei in tagplay-android importieren (Phase 2) bzw. in TagPlay Web "Zusammenfuehren" | Zuordnungen erscheinen | |
| F3 | Datei als `docs/project-management/archiv/tagplay-web-export-v1-real.json` ablegen | Dient als Referenz fuer P2-03 | |

## G. Barrierefreiheit
| # | Pruefung | Erwartung | Ergebnis |
| --- | --- | --- | --- |
| G1 | TalkBack einschalten, durch alle vier Bereiche wischen | Jedes Element hat einen verstaendlichen Namen, Tabs werden als "Tab 1 von 4" angesagt | |
| G2 | Schriftgroesse auf "Gross" stellen | Nichts wird abgeschnitten, Tasten bleiben bedienbar | |
| G3 | Kindermodus im hellen und im dunklen Design ansehen (Sonnenlicht) | Symbole und Ring sind gut erkennbar | |

Nach dem Test: Abweichungen als Risiko oder Fehler im Risikoregister bzw. Changelog erfassen.

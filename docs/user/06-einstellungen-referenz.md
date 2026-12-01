# Einstellungen - Referenz

Diese Seite beschreibt, wie Einstellungen in TagPlay funktionieren und welche es gibt (Diataxis: Erklaerung + Referenz).

> Stand: aktuell zum Code. Einstellungen, die nur die Android-App betreffen, sind in der Maske der Web-App nicht zu sehen.

## So funktionieren Einstellungen
TagPlay kombiniert drei Ebenen. Die hoehere Ebene gewinnt:

1. **Standardwerte** der App (fest eingebaut).
2. **Umgebungswerte** (Entwicklung oder Alltag) - in der Alltagsversion gelten strenge Standardwerte.
3. **Deine Aenderungen** - werden lokal im Browser gespeichert und wirken sofort, ohne Neustart.

Alles bleibt auf deinem Geraet. Es gibt kein Konto und keine Cloud.

### Ungueltige Werte
Liegt ein gespeicherter Wert ausserhalb des erlaubten Bereichs (zum Beispiel eine NFC-Entprellzeit von 100 ms statt mindestens 500 ms), ignoriert TagPlay nur diesen einen Wert und verwendet wieder den Standard. Alle anderen Einstellungen bleiben erhalten. Die App weist auf den verworfenen Wert hin.

### Zuruecksetzen, Export und Import
- Einzelne Einstellung, ganze Gruppe oder alles auf Standard zuruecksetzen (Bereich **Einstellungen & Daten**, siehe [09-bibliothek-verlauf-und-einstellungen.md](09-bibliothek-verlauf-und-einstellungen.md)).
- Geaenderte Einstellungen tragen die Markierung "geaendert" und zeigen den Standardwert.
- Einstellungsprofil als Datei exportieren und auf einem anderen Geraet importieren (*Zusammenfuehren* oder *Ersetzen*). Das Profil enthaelt nur deine Abweichungen, keine Tag-Zuordnungen und keine Passwoerter.

> Die Referenz unten ist nach Themen geordnet, die Maske der App nach Gruppen (siehe Handbuch 09). Mit dem Suchfeld oben in den Einstellungen findest du jede Einstellung unabhaengig von der Gruppe.

## Referenz der Standardwerte und Grenzen

### Design und Bedienung
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Modus (`ui.mode`) | advanced | simple, advanced |
| Farbschema (`ui.theme`) | system | system, light, dark, kids_vibrant, high_contrast (alle erreichen den Kontrast 4,5:1; "Hoher Kontrast" ist am besten lesbar) |
| Animationen | an | an/aus |
| Tastengroesse (`buttonSizeScale`) | 1.2 | 1.0 bis 1.5 |
| Mindest-Tippflaeche (`minTouchTargetDp`) | 72 | mind. 64 |
| Tastenabstand (`buttonGapDp`) | 16 | mind. 12 |
| Spalten (`gridColumns`) | 2 | 2 oder 3 |
| Titel anzeigen / Cover anzeigen | aus / an | an/aus |

### Kindersicherung
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Elternsperre (`parentalGateType`) | math_challenge | none, hold_3s, math_challenge, pin |
| Maximale Lautstaerke | 75 % | 10 bis 100 % |
| Externe Links blockieren | an | an/aus |
| Schnellkacheln ohne Tag | an | an/aus |
| Krabblermodus (Tasten sperren) | aus | an/aus |
| Hinweis auf Bildschirm-Fixierung (`enableScreenPinningPrompt`) | aus | an/aus (nur Android-App) |

### NFC
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Entprellzeit (`debounceMs`) | 2000 ms | 500 bis 5000 ms |
| Gleicher Tag erneut (`sameTagPolicy`) | toggle_pause | ignore, toggle_pause, restart. Jeder lokale Tag kann davon abweichen (Tag bearbeiten -> Wiedergabe - erweitert -> Erneut scannen: zusaetzlich *Stoppen* und *Naechster Titel*) |
| Vibration beim Scan | an | an/aus |
| Klangprofil | gentle | gentle, playful, off |
| Zufalls-UID `08` ablehnen | an | an/aus |
| Bei Tag-Entfernung pausieren (`pauseOnTagRemoved`) | aus | an/aus. Nur der Simulator meldet "Tag entfernt"; Web NFC liefert dieses Ereignis nicht. Nach dem Pausieren setzt derselbe Tag die Wiedergabe fort |
| Anwesenheitsverzoegerung (`presenceCheckDelayMs`) | 300 ms | 0 bis 5000 ms (reserviert fuer die Android-App) |
| System-Ton unterdruecken, Start-Alias (`suppressPlatformSound`, `backgroundLaunchAliasEnabled`) | an / an | an/aus (nur Android-App, in der Web-App ohne Wirkung) |

### Medien
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Position merken | an | an/aus |
| Speicherintervall | 10 s | 1 bis 120 s |
| Vor-/Zurueckspringen | 15 s | 1 bis 120 s |
| Standard-Schlummerzeit | 30 min | 1 bis 1440 min (24 h) |
| Bei Kopfhoerer-Trennung pausieren (`pauseOnHeadsetUnplug`) | an | an/aus |
| Schlummerzeit: Titel zu Ende spielen (`sleepTimerFinishTrack`) | an | an/aus |
| YouTube oeffnen | native_app | native_app, embedded_iframe |

### Speicher und Verlauf
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Verlaufseintraege (`historyMaxEntries`) | 500 | 50 bis 2000 |
| Unbekannte Tags im Verlauf | an | an/aus |
| Backup-Erinnerung | 30 Tage | 0 bis 365 (0 = aus) |
| Verknuepfung erneuern (`autoRelinkStrategy`) | strict_then_size | strict_then_size, ask_always |
| Cache-Limit (OPFS) | 250 MB | 0 bis 5000 MB |

### Diagnose und Experimentelles
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Log-Stufe | warn | error, warn, info, debug |
| Tag-Inspektor | an | an/aus |
| Diagnose-Log exportieren (`features.enableDiagnosticLogExport`) | an (Produktion: an) | an/aus |
| QR-Formate (`pwa.input.qrFormats`) | qr_code | Liste der BarcodeDetector-Formate; nur ueber Profil-Datei, nicht in der Einstellungsmaske |
| Tag-Simulator | nur Entwicklung | an/aus |
| QR-Fallback, Mod-Karten, Admin-Tag | an | an/aus |
| Webhooks, eingebetteter YouTube-Player | aus | an/aus |

### App-Einstellungen (nur Web-App)
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Dauerhaften Speicher anfordern (`pwa.storage.requestPersistentStorage`) | an | an/aus |
| Speicher-Warnung ab (`quotaWarnPercent`) | 80 % | 1 bis 99 % |
| Standard-Importmodus (`pwa.backup.defaultImportMode`) | merge | merge, overwrite, replace |
| Vor ersetzendem Import nachfragen | an | an/aus |
| Maximale Importdatei (`maxImportFileMb`) | 10 MB | 1 bis 100 MB |
| Dateiname-Praefix fuer Backups | tagplay-backup | Buchstaben, Ziffern, _ und -, 1 bis 40 Zeichen |
| Verlaufseintraege pro Seite | 50 | 10 bis 500 |
| Diagnose-Puffer (`logBufferSize`) | 500 Ereignisse | 50 bis 5000 |
| QR-Scan-Intervall | 250 ms | 50 bis 2000 ms |
| Simulator: Tag-Entfernen nach | 600 ms | 0 bis 10000 ms |
| Simulator: Doppel-Tap-Abstand | 150 ms | 0 bis 2000 ms |

### Medien-Einstellungen (nur Web-App)
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Audio-Endungen (`audioExtensions`) | mp3, m4a, m4b, aac, ogg, oga, opus, wav, wave, flac, weba, mka, 3gp, amr, mp2, mpga | Liste, mind. 1, je Endung 1 bis 8 Zeichen (klein, a-z, 0-9) |
| Video-Endungen (`videoExtensions`) | mp4, m4v, webm, mov, ogv | wie oben |
| Ordner-Scan: max. Tiefe | 4 | 1 bis 16 |
| Ordner-Scan: max. Dateien | 2000 | 10 bis 20000 |
| Zwischenspeicher (OPFS) nutzen | an | an/aus |
| Max. Dateigroesse im Zwischenspeicher | 50 MB | 1 bis 500 MB |
| Positionsanzeige ab Dauer (`positionStateMinDurationSec`) | 5 s | 0 bis 600 s |
| Standard-Sortierung (`defaultSortMode`) | name | name, name_desc |
| Wiederholen (`pwa.media.repeatMode`) | off | off (am Ende stoppen), one (ein Titel immer wieder), all (ganze Liste). Auch mit dem Wiederholen-Knopf im Player. Das ist der **Standard**; jeder lokale Tag kann es im Bearbeiten-Fenster pro Tag ueberschreiben |
| Zufallswiedergabe (`pwa.media.shuffle`) | aus | an/aus: Ordner-Playlists in zufaelliger Reihenfolge. Auch mit dem Zufall-Knopf im Player (wirkt sofort auf die kommenden Titel) |

Dazu gelten die allgemeinen Medien-Einstellungen (Vor-/Zurueckspringen, Speicherintervall) und `storage.pwaOpfsCacheLimitMb` (Gesamtgroesse des Zwischenspeichers, Standard 250 MB).

Diese Werte gehoeren nur zur Web-App; sie werden nicht in das Backup fuer die Android-App uebernommen, sind aber im Einstellungsprofil enthalten.

Hinweis: Die Entprell-Grenzen (500 bis 5000 ms) stammen aus den NFC-Profilen der App und koennen dort angepasst werden.

### YouTube, Steuerkarten und Teilen (nur Web-App)
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| YouTube-Anzeige (`pwa.youtube.playerMode`) | embedded | embedded (Player in TagPlay + Knopf), card (nur Knopf zum Oeffnen) |
| YouTube automatisch im Browser oeffnen (`pwa.youtube.autoOpenBrowser`) | aus | an/aus: versucht beim Scannen sofort einen neuen Tab; Android blockiert das oft, dann bleibt der Knopf |
| Intent-Links auf Android (`pwa.youtube.useIntentLinks`) | an | an/aus |
| Browser als Ausweichziel (`openInBrowserFallback`) | an | an/aus |
| Player-Breite (`embedWidthPx`) | 320 px | 200 bis 1920 |
| Player-Hoehe (`embedHeightPx`) | 240 px | 200 bis 1080 |
| Automatisch starten (`embedAutoplay`) | an | an/aus |
| Datenschutz-Modus youtube-nocookie (`embedPrivacyMode`) | an | an/aus |
| Schlummer-Schnellwahl in Minuten (`pwa.modifiers.sleepTimerPresetsMin`) | 15, 30, 45, 60 | Liste, jeder Wert 1 bis 1440 |
| Teilen aus anderen Apps annehmen (`pwa.share.enabled`) | an | an/aus |

Der eingebettete Player ist nur sichtbar und nie kleiner als 200 x 200 Pixel. Er erscheint ausserdem nur, wenn "Eingebetteter YouTube-Player" (Funktionsschalter) aktiv ist. Auch diese Werte sind nur in der Web-App gueltig und nicht im Android-Backup enthalten.

### Elternsperre und Kinderansicht (nur Web-App)
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Haltedauer der Gedulds-Geste (`pwa.parental.holdDurationMs`) | 3000 ms | 500 bis 10000 |
| Fehlversuche bis zur Sperre (`maxFailedAttempts`) | 5 | 1 bis 20 |
| Dauer der Sperre (`lockoutSeconds`) | 30 s | 5 bis 3600 |
| Groesster Wert der Rechenaufgabe (`mathMaxOperand`) | 20 | 5 bis 100 |
| Entsperrt bleiben (`unlockSessionMinutes`) | 10 min | 0 bis 120 (0 = immer fragen) |
| PIN-Hash: Rechenschritte (`pinHashIterations`) | 100000 | 1000 bis 1000000 (nur fuer neue PINs) |
| Scan-Ring sichtbar fuer (`pwa.simple.feedbackDurationMs`) | 700 ms | 100 bis 3000 |
| Vibrationsdauer (`vibrationMs`, nur mit "Vibration beim Scan") | 60 ms | 10 bis 500 |
| Maximale Zahl Kacheln (`maxTiles`) | 24 | 4 bis 100 |

Der Kindermodus nutzt ausserdem die Werte aus "Design und Bedienung" (Tippflaeche, Abstand, Spalten, Titel anzeigen) und "NFC" (Vibration, Ton-Profil gentle/playful/off). Aenderungen gelten sofort.

### Tag-Fenster (nur Web-App)
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Option "Beim Entfernen" pro Tag anzeigen (`pwa.tagEditor.showRemoveBehavior`) | aus | an/aus. Blendet im Tag-Fenster die Wahl ein, ob ein Tag beim Wegnehmen pausiert oder weiterspielt. Ein Tag, der sie schon gesetzt hat, zeigt sie immer. Web NFC meldet das Wegnehmen eines Tags nicht (nur der Simulator tut es), darum ist die Option am Handy meist ohne Wirkung |

### Cover und YouTube-Titel (nur Web-App)
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Bildgroesse der Cover (`pwa.covers.maxEdgePx`) | 256 px | 64 bis 512 |
| Bildqualitaet (`jpegQuality`) | 0,82 | 0,3 bis 0,95 |
| Cover aus dem Medienordner (`autoFromFolder`) | an | an/aus |
| YouTube-Vorschaubilder als Cover (`youtubeThumbnails`) | an | an/aus (braucht "YouTube-Titel nachladen") |
| Zeitlimit Titel-Abfrage (`pwa.youtube.oembedTimeoutMs`) | 6000 ms | 1000 bis 30000 |

"YouTube-Titel nachladen" (`media.fetchOEmbedMetadata`) ist standardmaessig **an** (Vorgabe des gemeinsamen Vertrags) und steuert sowohl die Titel-Abfrage als auch das Laden der Vorschaubilder von YouTube.

### Bibliothek (nur Web-App)
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Sortierung beim Oeffnen (`pwa.library.defaultSort`) | name | name, name_desc, newest, oldest, type |
| Karten pro Seite (`pwa.library.pageSize`) | 60 | 20 bis 500 |

### Webhooks (nur Web-App)
Webhooks sind nur nutzbar, wenn der Schalter "Webhooks" unter "Für Fortgeschrittene" -> "Sicherheit" an ist (Standard: aus).

| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Erlaubte Server (`pwa.webhooks.allowedHosts`) | leer = jeder Server | Server-Namen, kommagetrennt (ohne https://); Unteradressen sind mit erlaubt |
| Vor dem Senden fragen (`pwa.webhooks.confirmBeforeSend`) | an | an/aus |
| Laengste Wartezeit (`pwa.webhooks.maxTimeoutMs`) | 10000 ms | 1000 bis 60000 |
| Webhooks im Kindermodus (`pwa.webhooks.allowInKidsMode`) | aus | an/aus |

Die Server-Liste prueft nur die Adresse des Tags. Antwortet ein erlaubter Server mit einer Weiterleitung, folgt der Browser ihr (technisch nicht anders moeglich, siehe Risiko R-18). Die Rueckfrage "Senden?" gilt nach 60 Sekunden ohne Antwort als "Nein", damit ein vergessener Dialog nicht alle weiteren Scans blockiert.

### Kindersicherung: Spielzeit und Ruhezeit (nur Web-App)
Gilt nur im Kindermodus.

| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Spielzeit pro Tag (`pwa.kidsSafety.dailyLimitMinutes`) | 0 (unbegrenzt) | 0 bis 720 Minuten |
| Ruhezeit (`pwa.kidsSafety.quietHoursEnabled`) | aus | an/aus |
| Ruhezeit beginnt um (`pwa.kidsSafety.quietStartHour`) | 20 | 0 bis 23 |
| Ruhezeit endet um (`pwa.kidsSafety.quietEndHour`) | 7 | 0 bis 23 (darf kleiner sein: ueber Mitternacht; gleich = keine Ruhezeit) |

### Darstellung (nur Web-App)
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Farbwelt (`pwa.appearance.accent`) | theme (wie das Farbschema) | theme, ocean, forest, sunset, berry, slate, custom |
| Eigene Farbe (`pwa.appearance.customAccent`) | #1A73E8 | #RRGGBB (gilt bei Farbwelt "custom") |
| Schriftgroesse (`pwa.appearance.fontScale`) | 1 | 0,85 bis 1,5 |
| Gut lesbare Schrift (`pwa.appearance.readableFont`) | aus | an/aus |

### Sprache (nur Web-App)
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Sprache / Language (`pwa.language`) | de | auto (Browser), de, en |

### Backup: Import rückgängig (nur Web-App)
| Einstellung | Standard | Erlaubt |
| --- | --- | --- |
| Größte Sicherungskopie (`pwa.backup.undoMaxMb`) | 25 MB | 0 (aus) bis 200 |

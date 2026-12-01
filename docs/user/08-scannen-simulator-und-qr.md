# Tags scannen: NFC, QR-Code und Simulator

> Stand: Das Erkennen von Tags funktioniert (Task P1-04). Nach dem Erkennen startet die zugeordnete Aktion (Musik, YouTube, Steuerkarte). Unbekannte Tags ordnest du mit „Jetzt zuordnen“ zu (siehe 09-bibliothek-verlauf-und-einstellungen.md).

Du findest alles im Bereich **Start & Scan**.

## Tutorial: Den ersten Tag scannen
1. Öffne TagPlay in **Chrome auf Android** und schalte NFC am Gerät ein.
2. Tippe **NFC-Scan starten**. (Der Scan startet immer erst nach deinem Tippen. Das verlangt der Browser aus Sicherheitsgründen.)
3. Halte einen NFC-Sticker an die Rückseite des Geräts, meist oben nahe der Kamera.
4. TagPlay zeigt, was passiert ist. Bei einem neuen Tag erscheint **Neuer Tag erkannt** mit der Schaltfläche **Jetzt zuordnen**.

Tippe **NFC-Scan beenden**, wenn du fertig bist. Der Scan läuft nur, solange die Seite im Vordergrund geöffnet ist.

## Was kann der Browser lesen? (Erklärung)
Chrome kann über Web NFC nur Tags mit dem **NDEF-Format** lesen, zum Beispiel handelsübliche NTAG-Sticker. Nicht lesbar sind:
- **Hotelkarten** und andere Zutrittskarten (kein NDEF)
- **Tonie-Figuren** (ISO 15693)
- **Bank- und Kreditkarten**: Diese werden aus Sicherheitsgründen nie gelesen. Sie melden bei jedem Kontakt eine andere Nummer und werden abgelehnt.

Für Hotelkarten und Tonies gibt es später die native Android-App. Siehe auch [03-nfc-tags-und-tonie-hilfe.md](03-nfc-tags-und-tonie-hilfe.md).

## How-To: Ohne NFC scannen (QR-Code)
Wenn dein Gerät oder Browser kein Web NFC bietet, kannst du einen QR-Code statt des Tags nutzen:
1. Erzeuge einen QR-Code mit dem Inhalt `tagplay://uid/<HEX>`, zum Beispiel `tagplay://uid/0485C85A402B80`.
2. Tippe **QR-Code scannen** und erlaube den Kamerazugriff.
3. Halte den Code ins Bild. Fremde QR-Codes werden ignoriert.

Die Kamera wird nur während des Scans benutzt und beim Beenden sofort freigegeben.

## How-To: Entwickler-Simulator
Der **Tag-Simulator** ist ein Hilfsmittel für Entwicklung und Tests ohne NFC-Hardware. Er ist nur in der Entwicklungsversion sichtbar. In den Einstellungen kannst du ihn mit „Tag-Simulator“ ein- oder ausschalten.

| Schaltfläche | Wirkung |
| --- | --- |
| **Auflegen** | legt einen Beispiel-Tag auf (NTAG, Tonie, Hotelkarte, Bankkarte, ...) |
| **Doppel-Tap** | zwei schnelle Scans hintereinander (testet die Entprellung) |
| **Tag entfernen** | nimmt den Tag sofort wieder weg |
| **readingerror auslösen** | simuliert einen nicht lesbaren Tag |
| **Eigene UID** | legt eine selbst eingegebene UID auf |

Die Zeiten (wann der Tag wieder verschwindet, Abstand beim Doppel-Tap) stellst du unter „App-Einstellungen“ ein.

## Referenz: Ergebnisse nach einem Scan
| Anzeige | Bedeutung |
| --- | --- |
| Neuer Tag (...) wird zum Zuordnen geöffnet / "..." wird zum Bearbeiten geöffnet | Der **Bearbeiten-Modus** ist an: nichts wurde abgespielt, das Zuordnen-Fenster öffnet sich ([09](09-bibliothek-verlauf-und-einstellungen.md)) |
| Gestartet / Neu gestartet / Pause/Weiter | bekannter Tag wurde verarbeitet |
| Neuer Tag erkannt | noch keine Zuordnung vorhanden |
| „Derselbe Tag wurde gerade erst gelesen“ | Entprellung: zweiter Scan innerhalb der Entprellzeit |
| „Derselbe Tag noch einmal ... ignoriert“ | Einstellung „Gleicher Tag erneut“ steht auf „ignorieren“ |
| „Diese Zuordnung ist deaktiviert“ | die Zuordnung ist ausgeschaltet |
| Hinweis zu Bankkarte | Zufalls-UID wurde abgelehnt |
| Hinweis zu NDEF | der Tag ist im Browser nicht lesbar |

Relevante Einstellungen: Entprellzeit, „Gleicher Tag erneut“, „Pause beim Entfernen“, „Zufalls-UID 08 ablehnen“, QR-Scan-Intervall. Siehe [06-einstellungen-referenz.md](06-einstellungen-referenz.md).

# NFC-Tags, Hotelkarten und Tonie-Hilfe

- NTAG213 / 215 / 216 Sticker: Funktionieren in App 1 (PWA) und App 2 (Android). Nicht direkt auf Metall kleben.
- Tonie-Figuren (ICODE SLIX-L / ISO 15693): Funktionieren in App 2 (Android), sofern der Privacy Mode nicht aktiv ist. Wurde die Figur bereits auf einer Toniebox genutzt, ist sie fuer Smartphones unsichtbar (Abhilfe: Klopfmethode < 0,5 s auf der Toniebox oder dedizierter Reader).
- Alte Hotelkarten (13,56 MHz): MIFARE Classic/Ultralight/DESFire funktionieren in App 2 rein ueber die Chip-UID. Alte 125-kHz-Karten werden von Smartphone-Hardware nicht unterstuetzt.
- Kredit- und Bankkarten: Nutzen haeufig wechselnde Zufalls-UIDs (Praefix 08) und werden zum Schutz der Karte automatisch abgelehnt.

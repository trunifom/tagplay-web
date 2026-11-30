# Risikoregister

| Risiko | Auswirkung | Gegenmassnahme |
| --- | --- | --- |
| Tonie-Figuren im Privacy Mode unsichtbar | Hoch | Integrierte Kurzhilfe (Klopfmethode < 0,5 s) + klare Abgrenzung |
| EMV-Kreditkarten mit Random UID (08) | Mittel | Automatische Ablehnung (ERR_NFC_RANDOM_UID); striktes EMV-APDU-Verbot |
| Web-NFC-Beschraenkung auf NDEF im Vordergrund | Hoch | Tag-Simulator und QR-Fallback in App 1; volle Hardware-Unterstuetzung in App 2 |
| Android SAF 512-Grant-Limit | Hoch | Ordner-First (ACTION_OPEN_DOCUMENT_TREE) + DocumentsContract-Indexer |
| Android Developer Verification 2027 | Mittel | ADB fuer Entwicklung; kostenloser Limited Distribution Account (bis 20 Geraete) |

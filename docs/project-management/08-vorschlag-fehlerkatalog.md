# Vorschlag: Erweiterung des geteilten Fehlerkatalogs (beide Repos)

Status: **In der Web-App umgesetzt** (Schema, Katalog, Meldungen, Mapper, Tests). **tagplay-android muss die neun Codes (die sechs der ersten Fassung und `ERR_KIDS_QUIET_HOURS`, `ERR_KIDS_TIME_LIMIT`, `ERR_WEBHOOK_FAILED`) in seiner Kopie des Schemas ergaenzen** (nur neue Werte, Version bleibt v1). Urspruengliche Fassung: `schemas/errors.v1.schema.json` ist ein geteilter Vertrag mit tagplay-android und wurde in diesem Repo deshalb nicht veraendert. Die Web-App nutzt bis zur Entscheidung die unten genannten Notbehelfe.

## Luecken und Notbehelfe
| # | Situation | Notbehelf heute | Problem |
| --- | --- | --- | --- |
| 1 | IndexedDB nicht oeffenbar, Speicher-Schreibfehler allgemein (R-06) | ERR_DB_MIGRATION_FAILED mit technicalDetail | Meldung "Datenbank konnte nicht zugegriffen werden. Seite neu laden" passt nicht immer |
| 2 | Autoplay vom Browser blockiert (NotAllowedError bei play()) | ERR_MEDIA_PERMISSION_REVOKED, technicalDetail "autoplay blocked by the browser" | UI sagt "Zugriff auf den Medienordner entzogen" - falsche Handlungsanweisung |
| 3 | Ungueltige oder leere UID (R-09) | ERR_NFC_UNSUPPORTED | Meldung "NFC wird nicht unterstuetzt" ist irrefuehrend |
| 4 | Aktion ohne Executor / deaktivierte Funktion | ERR_CONFIG_SCHEMA_INVALID | nicht von echten Konfigurationsfehlern unterscheidbar |
| 5 | Unerwarteter interner Fehler (R-09) | je Kontext gemappt, sonst ERR_CONFIG_SCHEMA_INVALID | Ursache nur im Log |
| 6 | Datei zu gross fuer Import | ERR_BACKUP_INVALID_JSON | "kein gueltiges Backup" statt "Datei zu gross" |
| 7 | `local_folder_playlist.sortMode`: Pflichtenheft nennt die Werte nicht (R-09) | Web: `default`, `name`, `name_desc` | Android muss dieselben Werte kennen |

## Vorgeschlagene neue Codes
| Code | Kategorie | recoverable | i18n-Schluessel / Meldung (DE) |
| --- | --- | --- | --- |
| ERR_STORAGE_UNAVAILABLE | storage | ja | "Der lokale Speicher ist nicht verfuegbar. Bitte Browser-Einstellungen pruefen oder die Seite neu laden." |
| ERR_MEDIA_AUTOPLAY_BLOCKED | media | ja | "Der Browser hat das automatische Abspielen blockiert. Bitte einmal auf Abspielen tippen." |
| ERR_NFC_INVALID_UID | nfc | ja | "Die gelesene Nummer ist ungueltig. Bitte den Tag erneut auflegen." |
| ERR_ACTION_UNAVAILABLE | config | ja | "Diese Aktion ist in den Einstellungen ausgeschaltet oder noch nicht verfuegbar." |
| ERR_INTERNAL | config | nein | "Ein unerwarteter Fehler ist aufgetreten. Details stehen im Diagnoselog." |
| ERR_BACKUP_TOO_LARGE | backup | ja | "Die Datei ist zu gross fuer den Import." |
| ERR_KIDS_QUIET_HOURS | security | ja | "Der Kindermodus ist gerade in der Ruhezeit. Die Zeiten stehen in den Einstellungen (Web-App)." |
| ERR_KIDS_TIME_LIMIT | security | ja | "Die Spielzeit fuer heute ist aufgebraucht. Eltern koennen sie in der Kindersicherung zuruecksetzen." |
| ERR_WEBHOOK_FAILED | config | ja | "Der Webhook konnte nicht gesendet werden. Bitte Internetverbindung und Adresse pruefen." |

Zusaetzlich: `sortMode`-Werte (`default`, `name`, `name_desc`) im Pflichtenheft und im Backup-Schema festschreiben.

## Umsetzung (wenn zugestimmt wird)
1. Schema `errors.v1.schema.json` in **beiden** Repos gleichzeitig erweitern (Version bleibt v1: nur neue Werte).
2. Web: `ERROR_CATALOG`, `ERROR_MESSAGES` (typisiert, kompiliert nur vollstaendig) und `error-mapper` anpassen, Notbehelfe ersetzen; Test errors.test.ts gleicht Schema und Katalog ab.
3. Doku: docs/user/07-fehlerbehebung-faq.md, ai-agents/05-domain-core.md, Risiken R-06/R-09 schliessen.

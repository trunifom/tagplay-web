# Domaenenkern (P1-02) - Playbook fuer KI-Agenten

Alle Module liegen in src/domain/, sind plattformfrei (kein DOM, kein IndexedDB) und liefern `Result<T, TagPlayError>`. Sie werden gegen test-fixtures/ geprueft.

## Module und Verwendung
| Modul | Zweck | Einstieg |
| --- | --- | --- |
| nfc/normalizer.ts | UID-Normalisierung (`uid:<HEX>`), NfcV-Inversion, Random-UID-Erkennung, techHint | `normalizeTag(input, profiles)` dann `admitTag(tag, settings.nfc.rejectRandomUid08)` |
| nfc/debounce.ts | Entprellung + Same-Tag-Policy | `new DebounceStateMachine(() => ({debounceMs, sameTagPolicy}))`, `onScan(tagKey, nowMs)` |
| youtube/url-parser.ts | YouTube-/YT-Music-Links parsen und bereinigen | `parseYouTubeUrl(text, profiles.allowedUrlSchemes)` |
| actions/tag-action.ts | Diskriminierte Union `TagAction`, Validierung | `validateTagAction(raw)` (Backup-Import, Anlern-UI) |
| actions/registry.ts | Command-/Registry-Pattern | `registry.register(type, executor)`, `registry.execute(action, ctx)` |
| error-mapper.ts | Browser-/DOM-Fehler -> TagPlayError | `mapDomError(error, 'nfc' \| 'media' \| 'youtube' \| 'storage' \| 'config')` |
| diagnostics/logger.ts | Ringpuffer-Diagnoselog (500) | `new DiagnosticLogger({ getLevel })`, `logger.logError(err)`, `exportJson()` |

## Verbindliche Regeln
- **Random UID:** `normalizeTag` meldet `isRandomUid` (exakt `randomUidByteLength` Bytes UND Praefix `randomUidPrefixHex`, Standard 4 Byte + `08`). `admitTag` blockiert mit `ERR_NFC_RANDOM_UID` nur, wenn `nfc.rejectRandomUid08` aktiv ist. 7-Byte-UIDs mit `08` sind gueltig.
- **NfcV:** Inversion nur wenn `isRawAndroidBytes` UND `NfcV` in der techList UND Profil-Flag aktiv. Web NFC liefert bereits MSB-first.
- **Debounce:** anderer Tag startet immer sofort; gleicher Tag im Fenster wird unterdrueckt, jede Sichtung verlaengert das Fenster; danach gilt die Policy. `reset()` existiert, die Pipeline braucht es aber nicht: Nach einer Tag-Entfernung mit `pauseOnTagRemoved` merkt sie sich "pausiert durch Entfernen" und setzt beim naechsten Scan desselben Tags fort (auch bei Regel `ignore`). Toggle/Restart/Ignore gelten nur fuer `local_*`-Aktionen; alle anderen Aktionen laufen bei jedem Scan erneut (Admin-Karte!). Einstellungen immer ueber den Getter (live) lesen.
- **YouTube:** nur Schemata aus `allowedUrlSchemes` und die Hosts youtube.com, www./m./music.youtube.com, youtu.be. Ausgabe `canonicalUrl` enthaelt nur `v`, `list`, `t` (kein `si`). Jede Ablehnung = `ERR_YT_INVALID_URL`. Nie rohe Nutzer-URLs weiterreichen, immer `canonicalUrl`/IDs verwenden.
- **TagAction:** `validateTagAction` entfernt unbekannte Felder; Webhooks nur `https` ohne eingebettete Zugangsdaten; Secrets gehoeren nie in Aktionen oder Exporte (`credentialRef` verweist auf lokalen Speicher).
- **Registry:** Executor duerfen `Result` liefern oder werfen; die Registry faengt Exceptions ab, mappt sie nach Aktionskontext (media/youtube/config) und protokolliert sie. Pro Typ genau ein Executor.
- **Logger:** niemals Dateiinhalte, Passwoerter/PINs, Tokens oder Kartennummern loggen. Sensible Kontext-Schluessel und 13-19-stellige Zahlenfolgen werden automatisch geschwaerzt, UIDs (`uid:...`) nicht. Stufe kommt live aus `debug.logLevel`.

## Fehlerkatalog (erweitert nach dem Review)
Sechs Codes wurden ergaenzt (Vorschlag: docs/project-management/08-vorschlag-fehlerkatalog.md); **tagplay-android muss sie in seiner Kopie von schemas/errors.v1.schema.json spiegeln.**
- `ERR_STORAGE_UNAVAILABLE`: IndexedDB-Fehler ausser Quota (Fallback des Kontexts `storage`); `ERR_DB_MIGRATION_FAILED` ist nur noch fuer echte Migrationsfehler.
- `ERR_MEDIA_AUTOPLAY_BLOCKED`: `play()` wurde vom Browser abgelehnt (NotAllowedError); nicht mehr als "Ordnerzugriff entzogen" melden.
- `ERR_NFC_INVALID_UID`: leere oder ungueltige UID (statt ERR_NFC_UNSUPPORTED, das nur noch "NFC nicht verfuegbar" bedeutet).
- `ERR_ACTION_UNAVAILABLE`: Aktion ohne Executor oder per Funktionsschalter ausgeschaltet.
- `ERR_INTERNAL`: unerwartete Exception in einer Aktion (Fallback des Kontexts `config`).
- `ERR_BACKUP_TOO_LARGE`: Importdatei groesser als `pwa.backup.maxImportFileMb`.
- `ERR_WEBHOOK_FAILED`: Webhook-Anfrage scheiterte (Netzwerk/Zeitueberschreitung); `technicalDetail` nennt nur Host und Grund, nie die Adresse.
Offen bleibt nur: `sortMode` von `local_folder_playlist` ist im Pflichtenheft nicht aufgezaehlt (Web nutzt `default`, `name`, `name_desc`) und wird als nicht-leerer String geprueft; ungueltige Aktion beim Import -> `ERR_BACKUP_INVALID_JSON`.

## Erweiterungspunkte
Neue Aktionstypen: Typ in `TagAction`, Regeln in `FIELD_RULES` (tag-action.ts), Eintrag im backup.v1.schema.json (beide Repos!), Test. Der Test `tag-action.test.ts` vergleicht `ACTION_TYPES` mit dem Schema und schlaegt bei Abweichung fehl.

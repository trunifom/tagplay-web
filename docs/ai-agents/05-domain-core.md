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
- **Debounce:** anderer Tag startet immer sofort; gleicher Tag im Fenster wird unterdrueckt, jede Sichtung verlaengert das Fenster; danach gilt die Policy. Nach Stopp/Tag-Entfernung `reset()` aufrufen. Einstellungen immer ueber den Getter (live) lesen.
- **YouTube:** nur Schemata aus `allowedUrlSchemes` und die Hosts youtube.com, www./m./music.youtube.com, youtu.be. Ausgabe `canonicalUrl` enthaelt nur `v`, `list`, `t` (kein `si`). Jede Ablehnung = `ERR_YT_INVALID_URL`. Nie rohe Nutzer-URLs weiterreichen, immer `canonicalUrl`/IDs verwenden.
- **TagAction:** `validateTagAction` entfernt unbekannte Felder; Webhooks nur `https` ohne eingebettete Zugangsdaten; Secrets gehoeren nie in Aktionen oder Exporte (`credentialRef` verweist auf lokalen Speicher).
- **Registry:** Executor duerfen `Result` liefern oder werfen; die Registry faengt Exceptions ab, mappt sie nach Aktionskontext (media/youtube/config) und protokolliert sie. Pro Typ genau ein Executor.
- **Logger:** niemals Dateiinhalte, Passwoerter/PINs, Tokens oder Kartennummern loggen. Sensible Kontext-Schluessel und 13-19-stellige Zahlenfolgen werden automatisch geschwaerzt, UIDs (`uid:...`) nicht. Stufe kommt live aus `debug.logLevel`.

## Notbehelfe wegen Katalog-Luecken (siehe Risikoregister R-06/R-09)
- Ungueltige/leere UID -> `ERR_NFC_UNSUPPORTED`
- Aktion ohne registrierten Executor / Doppelregistrierung -> `ERR_CONFIG_SCHEMA_INVALID`
- Ungueltige Aktion beim Import -> `ERR_BACKUP_INVALID_JSON`
- `sortMode` von `local_folder_playlist` ist im Pflichtenheft nicht aufgezaehlt und wird nur als nicht-leerer String geprueft.

## Erweiterungspunkte
Neue Aktionstypen: Typ in `TagAction`, Regeln in `FIELD_RULES` (tag-action.ts), Eintrag im backup.v1.schema.json (beide Repos!), Test. Der Test `tag-action.test.ts` vergleicht `ACTION_TYPES` mit dem Schema und schlaegt bei Abweichung fehl.

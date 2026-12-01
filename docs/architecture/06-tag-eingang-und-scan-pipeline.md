# Tag-Eingang und Scan-Pipeline (TagPlay Web)

## Überblick

```mermaid
flowchart LR
  subgraph Quellen["Eingangsquellen (src/adapters)"]
    NFC["WebNfcAdapter<br/>NDEFReader"]
    QR["QrBarcodeAdapter<br/>BarcodeDetector + Kamera"]
    SIM["TagSimulatorAdapter<br/>(features.enableTagSimulator)"]
  end
  NFC & QR & SIM -->|"TagInputEvent<br/>tag / tag_lost / error"| P
  subgraph P["ScanPipeline (src/domain/scan)"]
    N["normalizeTag"] --> A["admitTag<br/>Random-UID-Block"] --> D["DebounceStateMachine"] --> L["Mapping-Lookup"] --> X["Executor / Playback"]
  end
  L -.-> DB[("IndexedDB")]
  X -.-> H["History schreiben"]
  P -->|"ScanOutcomeEvent"| UI["Scan-Panel · Feedback · Verlauf"]
```

Die Pipeline kennt keine Browser-APIs: Quellen liefern **rohe Beobachtungen**, die Domäne entscheidet. Dadurch sind Web NFC, QR und Simulator austauschbar und dieselben Regeln gelten für alle (und später auch für die Android-Quelle).

## Sequenz: bekannter Tag

```mermaid
sequenceDiagram
  participant S as Quelle
  participant P as ScanPipeline
  participant M as MappingRepository
  participant E as ActionExecutorRegistry
  participant H as HistoryRepository
  participant U as UI
  S->>P: tag(uid)
  P->>P: normalize + admit + debounce
  P->>M: getByTagKey(tagKey)
  M-->>P: mapping
  P->>E: execute(action)
  E-->>P: Result.ok
  P->>H: record(success)
  P-->>U: started(mapping)
```

## Verhalten und Entscheidungen
| Thema | Regel |
| --- | --- |
| Reihenfolge | Events laufen strikt nacheinander (Promise-Kette, nie rejectend) |
| Random UID | wird **vor** Entprellung und Lookup abgelehnt; Verlauf `error` + `ERR_NFC_RANDOM_UID` |
| Entprellung | je Sichtung verlängertes Zeitfenster; anderer Tag startet sofort |
| Misslungener Start | `markNotStarted()`: nächster Scan nach dem Fenster startet statt zu togglen (ADR-008) |
| Tag entfernt | `tag_lost`; optional Pause (`nfc.pauseOnTagRemoved` oder `removeMode` des zuletzt gelaufenen Tags); erneutes Auflegen setzt via Toggle fort |
| Regel pro Tag (Entscheidung) | Ein lokaler Tag kann ueber `rescanMode` (Pause/Weiter, Stoppen, Von vorn, Naechster Titel, Ignorieren) und `removeMode` (Pausieren, Weiterspielen) von den allgemeinen Einstellungen abweichen. Die Entprellung entscheidet zuerst allgemein, nach dem Lookup ersetzt die Tag-Regel das Ergebnis, aber nur bei einem echten Wiederholungs-Scan (es laeuft etwas); sonst startet der Tag. Nach einem Entfernen-Pausieren setzt der Tag immer fort. `stop` und `next` gibt es nur pro Tag, damit die geteilte Einstellung `nfc.sameTagPolicy` (drei Werte, Vertrag mit Android) unveraendert bleibt. `restart` beginnt jetzt wirklich von vorn (ohne gespeicherte Position) |
| Verlauf | Schreibfehler blockieren nie die Aktion |
| Nicht unterstützte Aktion | Outcome `unsupported_action` bis der Executor existiert (P1-05/P1-06) |

## Web NFC: Grenzen (Pflichtenheft 2.1)
Nur NDEF-Tags im Vordergrund von Chrome Android, Secure Context und Nutzer-Geste nötig. Nicht lesbare Tags (Hotelkarten, Tonies, Bankkarten) lösen `readingerror` ohne Nutzdaten aus und werden als `ERR_NFC_NON_NDEF_WEB` gemeldet. Es gibt im gesamten Code keinen Schreib- oder APDU-Pfad.

## QR-Fallback
`tagplay://uid/<HEX>`; die UID durchläuft dieselbe Pipeline. Die Kamera wird in jedem Fehler- und Stop-Pfad freigegeben (kein dauerhaft aktiver Kamera-Indikator). Fremde Codes erzeugen kein Event und werden nur als Längen-Debugeintrag protokolliert.

## Qualitätsnachweise
Alle Fehlerpfade des `NDEFReader`-Mappings, Simulator-Zeitverhalten (deterministischer Scheduler), QR-Polling, Kamera-Freigabe, die komplette Pipeline-Verzweigungsmatrix und ein End-to-End-Test mit echter IndexedDB (siehe `tests/unit/scan-*.test.ts`).

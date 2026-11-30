# Tag-Eingang und Scan-Pipeline (P1-04) - Playbook fuer KI-Agenten

## Bausteine
| Modul | Ort | Aufgabe |
| --- | --- | --- |
| `TagInputSource`, `TagInputEvent`, `TagInputEmitter` | src/domain/nfc/tag-input.ts | gemeinsame Abstraktion aller Eingaenge |
| `WebNfcAdapter` | src/adapters/web-nfc-adapter.ts | `NDEFReader`, AbortController, `readingerror` |
| `TagSimulatorAdapter`, `SIMULATOR_PROFILES` | src/adapters/tag-simulator-adapter.ts | Entwickler-Eingang ohne Hardware |
| `QrBarcodeAdapter`, `createCamera` | src/adapters/qr-barcode-adapter.ts, camera.ts | QR-Fallback `tagplay://uid/<HEX>` |
| `detectBrowserCapabilities` | src/adapters/browser-capabilities.ts | Feature-Erkennung (rein, `window` als Parameter) |
| `ScanPipeline` | src/domain/scan/pipeline.ts | UID -> Aktion -> Verlauf |
| `renderScanPanel`, `renderSimulatorDrawer` | src/ui/shared | GUI |

## Event-Modell
Eine Quelle meldet nur, **was sie beobachtet hat**: `tag` (rohe UID, optional `techList`/`isRawAndroidBytes`), `tag_lost`, `error`. Normalisieren, Random-UID-Block, Entprellung und Lookup passieren **ausschliesslich** in der Pipeline. Neue Quellen implementieren nur `TagInputSource` und werden mit `pipeline.attach(source)` verbunden.

## Pipeline-Reihenfolge (nicht aendern, ohne ADR-008 zu lesen)
1. `normalizeTag` (ungueltig -> Outcome `error`, kein Verlauf)
2. `admitTag` (Random-UID -> Outcome `rejected`, Verlauf `error` + `ERR_NFC_RANDOM_UID`)
3. `DebounceStateMachine` (`ignored: debounced | same_tag_policy`)
4. Mapping-Lookup (`unknown_tag` -> Verlauf `unknown`; deaktiviert -> `ignored: disabled`)
5. `toggle_pause` -> `playback.togglePause()`; sonst `executor.has()` -> `unsupported_action`, sonst `executor.execute()`
6. Verlauf schreiben (`success`/`error`), Outcome `started | restarted | toggled | error`

Regeln:
- **Events werden strikt nacheinander verarbeitet** (Promise-Kette); die Kette darf nie rejecten (sonst blockiert ein Fehler alle spaeteren Scans).
- **Fehler im Verlauf blockieren nie die Wiedergabe**: nur `onIssue`.
- **`markNotStarted()`**: Hat ein Scan nichts gestartet (unbekannt, deaktiviert, Aktion fehlgeschlagen, nicht unterstuetzt, Ausnahme), startet der naechste Scan desselben Tags nach dem Zeitfenster normal statt Pause umzuschalten.
- Outcomes sind die einzige Schnittstelle zur UI (Feedback, Toasts, Verlauf). UI nie direkt aus Adaptern aktualisieren.

## Web NFC (WebNfcAdapter)
- `start()` **nur aus einer Nutzer-Geste** (Button-Klick). Voraussetzung: `NDEFReader` vorhanden **und** Secure Context.
- Es wird nur `serialNumber` gelesen; es gibt **keine** Schreibmethode (Test sichert das ab).
- `readingerror` hat keine Nutzdaten -> `ERR_NFC_NON_NDEF_WEB` (freundlicher Hinweis, Hotelkarten/Tonies sind kein NDEF).
- `scan()`-Fehler: `NotSupportedError`/`InvalidStateError` -> `ERR_NFC_UNSUPPORTED`, `NotAllowedError` -> `ERR_NFC_PERMISSION_DENIED`, `NotReadableError` -> `ERR_NFC_DISABLED` (Mapping in `mapDomError(.., 'nfc')`).
- `stop()` ruft `abort()` und entfernt alle Listener; danach ist ein Neustart mit frischem Reader moeglich.

## Simulator
Nur aktiv bei `features.enableTagSimulator` (dev: an, prod: aus). Profile: NTAG215, Tonie (E00403..), Hotelkarte, Bankkarte (`08`), 7-Byte-`08`, unbekannter Tag; Aktionen: Auflegen, Doppel-Tap, Tag entfernen, `readingerror`, eigene UID. Zeiten kommen aus `pwa.input.simulatorRemoveDelayMs` / `simulatorDoubleTapGapMs` (live). Timer sind ueber `Scheduler` injizierbar (Tests laufen ohne echte Wartezeit).

## QR-Fallback
Format `tagplay://uid/<HEX>` (8-20 Hex-Zeichen, gerade Anzahl); `parseTagplayQr` liefert `null` fuer alles andere. Fremde QR-Codes erzeugen **kein** Event (nur `onIgnored`, in main.ts wird nur die Laenge geloggt - Datenschutz). Polling-Intervall und Formate aus `pwa.input.qrScanIntervalMs` / `qrFormats`; ein Tick wird uebersprungen, solange `detect()` laeuft. Die Kamera wird in `stop()` und bei fehlgeschlagenem Start immer freigegeben.

## Tests schreiben
Fakes: `FakeNdefReader` (web-nfc-adapter.test.ts), manueller Scheduler (tag-simulator.test.ts), Harness mit In-Memory-Fakes (scan-pipeline.test.ts), echte DB + Simulator (scan-integration.test.ts).

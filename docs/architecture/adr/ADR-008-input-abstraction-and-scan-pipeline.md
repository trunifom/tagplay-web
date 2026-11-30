# ADR-008: Gemeinsame Eingabe-Abstraktion und eine zentrale Scan-Pipeline

- Status: Akzeptiert (P1-04)
- Kontext: Tags kommen aus drei Quellen mit sehr unterschiedlicher Technik (Web NFC, QR-Kamera, Simulator); in App 2 kommt der native ReaderMode hinzu. Regeln wie UID-Normalisierung, Random-UID-Schutz, Entprellung und Same-Tag-Policy müssen überall identisch und testbar sein. Web NFC hat strikte Randbedingungen (Nutzer-Geste, NDEF, `readingerror` ohne Daten).
- Entscheidung:
  1. **Quellen beobachten nur** (`TagInputEvent`: `tag`, `tag_lost`, `error`) und implementieren `TagInputSource` (`start/stop/isActive/onEvent`). Alle Fachregeln liegen in der `ScanPipeline`.
  2. **Eine Pipeline, feste Reihenfolge:** normalisieren -> zulassen -> entprellen -> Mapping suchen -> Aktion -> Verlauf; jedes Ergebnis ist ein `ScanOutcomeEvent` (einzige Schnittstelle zur UI).
  3. **Serialisierung:** Events werden in einer nie rejectenden Promise-Kette verarbeitet; unerwartete Ausnahmen werden gemappt, gemeldet und blockieren spätere Scans nicht.
  4. **`markNotStarted()`:** Die Entprellung merkt, ob ein Scan wirklich etwas gestartet hat. Sonst würde nach einem Fehlschlag (unbekannter Tag, fehlende Datei) derselbe Tag beim nächsten Scan "Pause/Weiter" auslösen, obwohl nie etwas spielte. Dieser Fehler wurde durch einen Test aufgedeckt.
  5. **Abhängigkeiten injiziert** (Reader-Factory, Kamera, Timer, Uhr): keine Browser-Globals in Domäne oder Adaptern, alle Pfade ohne Hardware testbar. Feature-Erkennung (`detectBrowserCapabilities`) ist eine reine Funktion.
  6. **Datensparsamkeit:** nur die Seriennummer wird gelesen, kein Schreib-API existiert; fremde QR-Inhalte werden nicht protokolliert.
- Konsequenzen: Neue Quellen (z. B. native Android-Brücke) brauchen nur einen Adapter. Die Pipeline ist die Stelle, an der Performance (SLA L02, 300 ms) gemessen wird. Playback und Executoren werden per Port angebunden und kommen in P1-05/P1-06; bis dahin meldet die Pipeline `unsupported_action`.
- Verworfen: Regeln in jedem Adapter (Duplikate, Drift); Event-Bus ohne Reihenfolgegarantie (Race zwischen schnellen Scans); Debounce in den Adaptern (QR und Simulator bräuchten eigene Kopien).

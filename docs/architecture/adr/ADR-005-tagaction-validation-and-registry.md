# ADR-005: TagAction als validierte Union mit Registry und zentralem ErrorMapper

- Status: Akzeptiert (P1-02)
- Kontext: Aktionen kommen aus Backups (anderes Geraet/Plattform), der Anlern-UI und kuenftig Android-Importen und muessen sicher und einheitlich verarbeitet werden. Fehler treten als verschiedenste Browser-Exceptions auf.
- Entscheidung:
  1. `TagAction` ist eine Union mit Diskriminator `type` (spiegelt backup.v1.schema.json; Vertragstest vergleicht die Typlisten). Eingehende Daten laufen immer durch `validateTagAction` (deklarative Feldregeln, bereinigte Kopie, https-only Webhooks).
  2. Ausfuehrung ueber `ActionExecutorRegistry` (ein Executor je Typ). Die Registry wirft nie: Exceptions werden per ErrorMapper kontextabhaengig gemappt, protokolliert und als `Err` geliefert.
  3. `mapDomError` ist die einzige Stelle fuer Exception-zu-Code-Zuordnung (auch Dexie/Quota); `mapStorageError` delegiert dorthin.
  4. NFC-Zulassung getrennt von Normalisierung: `normalizeTag` bewertet nur (`isRandomUid`), `admitTag` entscheidet anhand der Einstellung `nfc.rejectRandomUid08`.
- Konsequenzen: Neue Aktionstypen brauchen Typ, Feldregeln, Schema-Eintrag (beide Repos) und Test. Fehlende Codes fuer Randfaelle erzwingen Notbehelfe (Risiko R-09). tagplay-android implementiert dieselben Regeln gegen dieselben Fixtures (Cross-App-Vertrag).
- Verworfen: Validierung per Ajv zur Laufzeit (Bundle-Groesse, siehe ADR-003); Vererbungshierarchie fuer Aktionen (schlechtere Serialisierbarkeit als Union).

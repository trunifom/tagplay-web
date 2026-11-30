# ADR-003: Konfigurations-Validierung mit Schema + Code-Constraints und Grenzwert-Fallback

- Status: Akzeptiert (P1-01)
- Kontext: Das geteilte settings.v1.schema.json deckt nur einen Teil der Einstellungen ab (z. B. fehlen Wertebereiche fuer buttonSizeScale oder gridColumns, `ui.simple` ist nicht definiert). Das Schema ist ein Vertrag mit tagplay-android und darf nicht einseitig geaendert werden. Zusaetzlich verlangt das Pflichtenheft (9.2) bei fehlerhaften Werten einen sicheren Fallback auf den Code-Default.
- Entscheidung:
  1. Wertpruefung kombiniert drei Quellen: (a) settings.v1.schema.json, (b) EXTRA_CONSTRAINTS im Code (Katalog Pflichtenheft 6.2), (c) dynamische Grenzen aus nfc.profiles.json (Entprellzeit). Alle werden von einer kleinen eigenen Schema-Teilmenge ausgewertet (type, enum, const, minimum, maximum) - kein Ajv im Browser-Bundle.
  2. Referenz fuer Schluessel und Typen ist der zusammengefuehrte Default-Baum; unbekannte Schluessel und code-only Bereiche (themes, layout, nfcProfiles) sind nicht ueberschreibbar.
  3. Beim Laden und Importieren werden ungueltige Werte pro Schluessel verworfen (Fallback) und als TagPlayError gemeldet; die schreibende API `setOverride` ist strikt und liefert einen Fehler.
  4. Ajv (JSON Schema 2020-12) laeuft nur im Build-Sync gegen den zusammengefuehrten Baum je Umgebung, mit `strictRequired: false` wegen der Schema-Luecke.
- Konsequenzen: Zwei Wahrheitsquellen fuer Bereiche (Schema + EXTRA_CONSTRAINTS) bis das Schema in beiden Repos erweitert wird (Risiko R-05). Jede Einstellung braucht Typ, Default und Constraint (AGENTS.md Regel 8). tagplay-android muss dieselben Bereiche umsetzen (Cross-App-Vertrag).
- Verworfene Alternativen: Schema einseitig erweitern (Vertragsbruch); Ajv zur Laufzeit (Bundle-Groesse, `new Function`); Clamping statt Fallback (verschleiert fehlerhafte Eingaben).

# ADR-002: Dreistufiges Dual-Konfigurationssystem (Code + GUI)

- Status: Akzeptiert
- Entscheidung: Effektive Einstellungen entstehen durch deterministisches Deep-Merging:
  1. Projekt-Defaults (config/app.defaults.json, ui.themes.json, features.flags.json, nfc.profiles.json)
  2. Umgebungs-Overrides (config/env.dev.json vs. config/env.prod.json)
  3. Laufzeit-Overrides aus dem GUI (IndexedDB in App 1 / Jetpack DataStore in App 2)
- Konsequenz: Aenderungen im GUI greifen sofort live, Abweichungen sind sichtbar und einzeln oder komplett zuruecksetzbar; invalide Code-Configs brechen den Build fruehzeitig ab.
- Umsetzung in App 1 (P1-01): siehe 04-konfigurations-architektur.md, ADR-003 (Validierung/Fallback) und ADR-004 (Build-Sync). Laufzeit-Overrides liegen in der Dexie-Tabelle `settings_overrides` (eine Zeile je ueberschriebenem Blatt).

# ADR-006: Eigene Settings-Datei fuer Web-only Einstellungen (config/web.defaults.json)

- Status: Akzeptiert (P1-03 Vorbereitung)
- Kontext: Der Auftrag verlangt moeglichst viele Einstellbarkeiten in Code-Setting-Dateien und im GUI. Viele Parameter der PWA (Backup-Dialog, Verlaufsseite, Log-Puffer, QR-/Simulator-Timing, Speicher-Warnung) gibt es in App 2 nicht. config/app.defaults.json und die Schemas sind ein geteilter Vertrag mit tagplay-android und duerfen nicht einseitig veraendert werden.
- Entscheidung: Neue Datei config/web.defaults.json mit Wurzel `pwa`. Sie wird wie die anderen Default-Dateien vom Build-Sync validiert und in den Default-Baum gemischt, ist per env.*.json und GUI ueberschreibbar und wird durch EXTRA_CONSTRAINTS typisiert/begrenzt. Das JSON-v1-Backup exportiert/importiert nur `SHARED_SETTINGS_ROOTS`; das Einstellungsprofil enthaelt alle Wurzeln.
- Konsequenzen: tagplay-android braucht die Datei nicht. Neue Web-only Einstellungen gehoeren ausschliesslich hierher. Ein Restore aus dem Backup stellt `pwa.*` nicht wieder her (dafuer das Einstellungsprofil nutzen).
- Verworfen: Erweiterung von app.defaults.json (Vertragsbruch); Konstanten im Code (nicht einstellbar, Magiewerte).

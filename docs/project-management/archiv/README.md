# Archiv: JSON-v1-Exporte

- **tagplay-web-export-v1-sample.json**: erzeugt von tests/e2e/backup-export.spec.ts (Playwright) ueber den echten Weg der App (Simulator-Tag -> "Jetzt zuordnen" -> Backup exportieren), gegen schemas/backup.v1.schema.json validiert. **Kein Export von einem echten Geraet**, sondern eine reproduzierbare Referenz fuer die Phase 2 (Cross-App-Import-Test P2-03).
- Neu erzeugen: `ARCHIVE_EXPORT=1 npx playwright test tests/e2e/backup-export.spec.ts` (PowerShell: `$env:ARCHIVE_EXPORT='1'`).
- **tagplay-web-export-v1-real.json** (noch nicht vorhanden): Export vom Realgeraet nach Checkliste F3 (docs/project-management/06-geraetetest-checkliste.md). Sobald vorhanden, ersetzt er das Sample als Referenz.

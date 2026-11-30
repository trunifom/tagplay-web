# Abnahme, Offline-Test und Geraetetest (P1-09)

## Befehle
| Befehl | Zweck |
| --- | --- |
| `npm run verify` | typecheck, lint, format:check, Vitest mit Coverage-Gates, Build |
| `npm run test:e2e` | Playwright gegen den Dev-Server (Kindermodus, Erweiterter Modus, Backup-Export, Barrierefreiheit mit axe) |
| `npm run test:e2e:offline` | Playwright gegen den **Produktions-Build** (`vite preview`): Manifest, Service Worker, Offline-Start, Share Target offline |
| `npm run verify:full` | alles zusammen |

Browser: `npx playwright install chromium` oder `PW_CHANNEL=msedge` / `chrome` (PowerShell: `$env:PW_CHANNEL='msedge'`).

## Regeln
1. **Offline-Tests laufen nur gegen den Build:** Im Dev-Server gibt es keinen Service Worker. Jeder Test startet in frischem Browser-Kontext; warten, bis `navigator.serviceWorker.controller` gesetzt ist (nach dem ersten Reload).
2. **Live-Objekte nicht cachen:** `window.location` aendert sich sofort bei `history.replaceState`. `ShareController.consumeLocation` liest Pfad und Query *vor* dem Aufraeumen (Fehler wurde vom Offline-Test gefunden; Unit-Test mit Live-Objekt vorhanden).
3. **JSON-Export:** Aenderungen am Backup-Format nur gemeinsam mit `schemas/backup.v1.schema.json` (Vorschlag an beide Repos). backup-export.spec.ts validiert mit Ajv.
4. **Archiv-Export** nie von Hand bearbeiten; neu erzeugen (siehe docs/project-management/archiv/README.md).
5. **Realgeraete-Punkte** stehen in docs/project-management/06-geraetetest-checkliste.md; ohne ausgefuellte Checkliste bleibt P1-09 "Geraetetest ausstehend".

## Stolpersteine
- Der Produktions-Build dauert ca. 45 s (PWA-Plugin); `reuseExistingServer` ist im Prod-Config aus, damit nie ein alter Build getestet wird.
- `showSaveFilePicker` existiert in Chromium und wuerde auf einen Menschen warten: in Tests per `addInitScript` entfernen.

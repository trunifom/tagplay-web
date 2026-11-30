# Abnahme, Offline-Test und Geraetetest (P1-09)

## Befehle
| Befehl | Zweck |
| --- | --- |
| `npm run verify` | typecheck, lint, format:check, Vitest mit Coverage-Gates, Build |
| `npm run test:e2e` | Playwright gegen den Dev-Server (Kindermodus, Erweiterter Modus, Backup-Export, Barrierefreiheit mit axe) |
| `npm run test:e2e:browsers` | dieselbe Dev-Server-Suite in **Firefox und WebKit** (Kompatibilitaetspruefung; einmalig `npx playwright install firefox webkit`; mit `PW_BROWSERS=chromium,firefox,webkit` auch alle zusammen) |
| `npm run lighthouse` | Lighthouse 12 gegen den Produktions-Build (zuerst `npm run build`; `CHROME_PATH` auf Chrome/Edge setzen). Mindestwerte: Performance 85, Barrierefreiheit 95, Best Practices 95, SEO 90 (Stand: 96/100/100/100). Die PWA-Kategorie gibt es seit Lighthouse 12 nicht mehr; Installierbarkeit, Service Worker und Offline-Start prueft `test:e2e:offline` |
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

## Weitere Browser (Firefox, WebKit)
- Zielplattform bleibt Chromium (Web NFC, File System Access nur dort); Firefox und WebKit pruefen, dass alles, was nicht daran haengt, auch in anderen Engines funktioniert (Layout, Dialoge, IndexedDB, Einstellungen, Backup, Sprache).
- Stand: alle Specs laufen in beiden Browsern; die axe-Audits (accessibility.spec.ts) werden in Firefox uebersprungen, weil axe-core dort "Page crashed" ausloest (die Pruefung ist engine-unabhaengig und laeuft in Chromium/WebKit). `retries` ist ausserhalb von reinem Chromium 1.
- Ein Fund dieser Pruefung: Layoutsprung im Zuordnen-Dialog verschluckte den Klick auf "Zuordnen" (jetzt behoben). Regel: Statuszeilen, die beim Verlassen eines Feldes erscheinen, bekommen reservierten Platz.
- Der Offline-/Service-Worker-Test (`test:e2e:offline`) bleibt Chromium-only (Installierbarkeit und Share Target gibt es so nur dort).

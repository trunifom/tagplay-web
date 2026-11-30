# Definition of Done (pro Task)

Ein Task gilt erst als abgeschlossen, wenn alle Punkte erfuellt sind:
- [ ] Schnittstellen, Fehlertypen (TagPlayError) und Unit-Tests nach Test-First-Prinzip erstellt.
- [ ] >= 90 % Line- und Branch-Coverage im Domaenenkern (100 % fuer CRUD, Rollback und Migrationen).
- [ ] Alle statischen Checks, Linter, Format-Pruefungen und Builds laufen mit 0 Fehlern durch.
- [ ] Alle 4 Dokumentationen synchronisiert (AGENTS.md/docs/ai-agents, docs/user, docs/project-management, docs/architecture).
- [ ] WBS-Status (docs/project-management/02-aufgabenplan-wbs.md) und Changelog aktualisiert.
- [ ] Ab P1-07: Oberflaechen-Aenderungen zusaetzlich mit Playwright (`npm run test:e2e`) geprueft.
- [ ] Vor der Phasenabnahme: `npm run verify:full` (inkl. Offline-Test gegen den Produktions-Build) gruen und die Realgeraete-Checkliste (docs/project-management/06-geraetetest-checkliste.md) ausgefuellt.

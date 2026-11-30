# Aufgabenplan (WBS) - Phase 1: TagPlay Web

| Task-ID | Aufgabe | Status | Abnahmekriterium |
| --- | --- | --- | --- |
| P1-01 | PWA-Projektgeruest (Vite/TS/Tailwind/PWA) & Config-Engine | Abgenommen | Vitest >= 95 % Config-Merge, tsc & ESLint gruen (erreicht: 100 % Lines/Branches, 143 Tests, siehe 05-abnahmeprotokoll.md) |
| P1-02 | Domaenenkern, Error-Handling & DiagnosticLogger | Abgenommen | Alle test-fixtures bestanden, >= 90 % Coverage (erreicht: 100 % Lines, 99,6 % Branches, 258 Tests, siehe 05-abnahmeprotokoll.md) |
| P1-03 | Dexie-Persistenz, Verlauf & JSON-v1-Backup | Umgesetzt - Abnahme ausstehend | fake-indexeddb CRUD-, Konflikt- & Rollback-Tests gruen (erreicht: Storage-Schicht 100 %, 443 Tests, siehe 05-abnahmeprotokoll.md) |
| P1-04 | Tag-Eingangs-Adapter (Web NFC, Simulator, QR) | Umgesetzt - Abnahme ausstehend | Mock-Tests fuer alle NDEFReader-Fehlerpfade gruen (erreicht: 584 Tests, alle Fehlertypen und Simulator, siehe 05-abnahmeprotokoll.md) |
| P1-05 | Lokale Medien (FSA + OPFS) & Media Session API | Umgesetzt - Abnahme ausstehend | Pfad-, Permission-, AbortError- & Cleanup-Tests gruen (erreicht: 776 Tests, siehe 05-abnahmeprotokoll.md) |
| P1-06 | YouTube/YT-Music-Karte, Mod-Karten & Share Target | Umgesetzt - Abnahme ausstehend | Intent-URI-, Sleep-Timer- & Share-Parsing-Tests gruen (erreicht: 875 Tests, siehe 05-abnahmeprotokoll.md) |
| P1-07 | UX 1: Einfacher Modus (Kindermodus) & Parental Gate | Umgesetzt - Abnahme ausstehend | Testing-Library- & Playwright-Tests gruen (erreicht: 979 Vitest- und 8 Playwright-Tests, siehe 05-abnahmeprotokoll.md) |
| P1-08 | UX 2: Erweiterter 4-Tab-Modus, Settings-GUI & Hilfe | Umgesetzt - Abnahme ausstehend | Vollstaendige Playwright-E2E-Suite gruen (erreicht: 1105 Vitest- und 14 Playwright-Tests, siehe 05-abnahmeprotokoll.md) |
| P1-09 | Realgeraet-Check (adb reverse), Doku-Sync & JSON-Export | Teilweise umgesetzt - Geraetetest ausstehend | npm run verify 100 % gruen (erreicht, 1106 Tests), Abnahmeprotokoll erstellt; Realgeraete-Checkliste (06-geraetetest-checkliste.md) muss noch ausgefuellt werden |

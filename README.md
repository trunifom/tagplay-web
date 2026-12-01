# TagPlay Web - Local-First NFC Media & Action Player (PWA-Prototyp)

TagPlay Web verwandelt passive 13,56-MHz-NFC-Tags (NTAG-Sticker, später auch Hotelkarten und Tonie-Figuren über die Android-App) in physische Auslöser für lokale Musik, Hörspiele, Videos und YouTube-Inhalte - **komplett lokal, ohne Konto, ohne Cloud, ohne Telemetrie**.

Dieser PWA-Prototyp (TypeScript / Vite) validiert das komplette UX-Konzept (Einfacher Kindermodus + Erweiterter Modus), das Dual-Konfigurationssystem (Code-Settingdateien + Live-GUI), lokale Medienwiedergabe, den Verlauf und das **JSON-v1-Backup-Format** für die Migration zur nativen App [tagplay-android](https://github.com/trunifom/tagplay-android).

## Projektstand (Phase 1)

| Task | Inhalt | Status |
| --- | --- | --- |
| P1-01 | PWA-Gerüst, Build-Sync, Config-Engine | abgenommen |
| P1-02 | Domänenkern (UID, Entprellung, YouTube-Parser, Aktionen), Fehlermodell, Diagnoselog | abgenommen |
| P1-03 | IndexedDB-Persistenz, Verlauf, JSON-v1-Backup mit Konfliktlösung | umgesetzt, Abnahme ausstehend |
| P1-04 | Tag-Eingang (Web NFC, Simulator, QR), Scan-Pipeline | umgesetzt, Abnahme ausstehend |
| P1-05 | Lokale Medien (File System Access read-only, OPFS-Cache), Player, Media Session | umgesetzt, Abnahme ausstehend |
| P1-06 | YouTube/YT-Music-Karte (Intent-Link), Schlummer-Timer & Steuerkarten, Share Target | umgesetzt, Abnahme ausstehend |
| P1-07 | Kindermodus (grosse Single-Tap-Oberflaeche, Krabblermodus) & Elternsperre (Rechnen, Halten, PIN, Admin-Tag) | umgesetzt, Abnahme ausstehend |
| P1-08 | Erweiterter Modus: vier Tabs, Bibliothek mit Suche, Zuordnen, Verlauf, Tag-Inspektor, Settings-GUI | umgesetzt, Abnahme ausstehend |
| P1-09 | Offline-Test, Doku-Sync, JSON-Export; Realgeräte-Test per Checkliste | teilweise, Gerätetest ausstehend |

Der aktuelle Fortschritt steht in [docs/project-management/02-aufgabenplan-wbs.md](docs/project-management/02-aufgabenplan-wbs.md).

## Was heute schon funktioniert
- **Installierbare PWA** mit Offline-Shell (Service Worker, Manifest, Icons).
- **Dreistufige Konfiguration:** `config/*.json` -> `env.dev/prod.json` -> GUI-Overrides (IndexedDB), live ohne Neustart, Reset pro Wert/Kategorie/alles, Profil-Export/-Import. Ungültige Werte fallen einzeln auf den Standard zurück.
- **Domänenkern:** UID-Normalisierung (`uid:<HEX>`, NfcV-Inversion), Blockade von Random-UIDs (EMV-Karten), Entprellung, YouTube-/YT-Music-Link-Parser, typisierte Aktionen, `Result<T, TagPlayError>`.
- **Persistenz:** Zuordnungen, Verlauf, Medien-Handles in IndexedDB (Dexie) mit Migration, Speicher-Anzeige und Schutz vor Browser-Eviction.
- **Tag-Eingang:** Web NFC (Chrome Android), QR-Code-Fallback und ein Entwickler-Simulator speisen eine gemeinsame Scan-Pipeline (UID-Normalisierung, Random-UID-Block, Entprellung, Mapping-Lookup, Verlauf). Alle Fehlerpfade sind getestet; der Test auf echter Hardware folgt in P1-09.
- **Lokale Medien:** Medienordner per File System Access (nur lesend), Audio/Video-Player mit Ordner-Playlists, Resume, Lautstaerkegrenze, Media-Session-Steuerung (Sperrbildschirm) und optionalem OPFS-Zwischenspeicher.
- **YouTube & Steuerkarten:** YouTube-/YT-Music-Tags zeigen eine 1-Tap-Karte (Android-Intent mit Browser-Fallback, optional sichtbarer Player >= 200x200 px), Schlummer-Timer und Wiedergabe-Steuerkarten, Links aus der YouTube-App teilen (Web Share Target).
- **Erweiterter Modus:** vier Bereiche (Start & Scan, Bibliothek, Verlauf & Diagnose, Einstellungen & Daten) mit Zuordnen-Dialog, Echtzeit-Suche, Tag-Inspektor und einer Settings-GUI mit Live-Speichern, Änderungs-Markierung, Reset und Profil-Export/-Import.
- **Kindermodus & Elternsperre:** Eine eigene Kinderansicht (Symbole, grosse Kacheln, Scan-Ring mit Vibration/Ton, Krabblermodus) und eine Elternsperre mit Rechenaufgabe, Gedulds-Geste, PIN oder Admin-Tag inklusive Fehlversuch-Sperre.
- **Backup:** Export/Import als JSON v1 mit Vorschau, Konfliktmodi *Zusammenführen / Überschreiben / Vollständig ersetzen*, atomarem Import und Rollback.

## Auf dem Smartphone ausprobieren (GitHub Pages)

Die App ist eine PWA: Sie läuft im Browser und wird über Chrome installiert (kein APK). Web NFC gibt es nur in **Chrome ab Version 132 auf Android**, und nur bei geöffneter App. Auf dem iPhone ist kein NFC-Zugriff im Browser möglich. Web NFC und Kamera brauchen eine sichere Adresse (`https://` oder `localhost`); GitHub Pages liefert sie.

**Einmalig einrichten**

1. Code hochladen: `git push -u origin main` (im Ordner `tagplay-web`).
2. Auf GitHub: Repository → **Settings** → **Pages** → **Build and deployment** → **Source: GitHub Actions**.
3. Reiter **Actions** → "Deploy to GitHub Pages" → die Schritte *build* und *deploy* müssen grün werden (1 bis 3 Minuten). Beim ersten Push vor Schritt 2 ggf. über **Run workflow** neu starten.
4. Der Link steht unter Settings → Pages ("Your site is live at …"):

   **https://trunifom.github.io/tagplay-web/**

   (Muster: `https://<Benutzer>.github.io/<Repository>/`.) GitHub Pages ist im kostenlosen Tarif nur für **öffentliche** Repositories verfügbar.

**Auf dem Handy**

1. NFC am Handy einschalten, Chrome öffnen, den Link aufrufen.
2. Chrome-Menü ⋮ → **App installieren**, dann TagPlay über das neue Symbol starten.
3. Im Reiter *Start & Scan* **NFC-Scan starten**, einen NTAG-Sticker an die Rückseite halten.
4. Ablauf der echten Tests: [docs/project-management/06-geraetetest-checkliste.md](docs/project-management/06-geraetetest-checkliste.md).

Die ausführliche Schritt-für-Schritt-Anleitung (mit Fehlerbehebung, Updates, USB-Weg ohne GitHub, Datenschutz) steht im Benutzerhandbuch: [docs/user/10-installation-und-test-auf-dem-handy.md](docs/user/10-installation-und-test-auf-dem-handy.md).

Der Veröffentlichungs-Workflow ist [.github/workflows/pages.yml](.github/workflows/pages.yml). Er baut mit `BASE_PATH=/<Repository>/`, weil GitHub Project Pages unter einem Unterpfad liegen. Lokal (`npm run dev`, `npm run build`) gilt weiter der Pfad `/`.

## Schnellstart

Voraussetzung: Node.js 20 oder neuer.

```bash
npm install
npm run verify   # Abnahme-Gate: typecheck, lint, format:check, Tests mit Coverage, Build
npm run dev      # http://localhost:5173
```

Für echte Web-NFC-Tests auf einem Android-Smartphone (Chrome) per USB, ohne GitHub (Details: [Anleitung](docs/user/10-installation-und-test-auf-dem-handy.md#7-alternative-test-per-usb-kabel-ohne-github)):

```bash
adb reverse tcp:5173 tcp:5173
```

Danach `http://localhost:5173` im Chrome des Smartphones öffnen (Debugging über `chrome://inspect`).

## Befehle

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Dev-Server mit Live-Reload |
| `npm run build` | Typecheck + Produktions-Build inkl. Service Worker |
| `npm run typecheck` | `tsc --noEmit` (strict, noUncheckedIndexedAccess) |
| `npm run lint` / `npm run format:check` | ESLint (typed) / Prettier |
| `npm run test:unit` | Vitest mit Coverage (Gates: Domäne >= 95 %, Storage 100 %) |
| `npm run sync:config` | validiert `config/*.json` und erzeugt das Bundle |
| `npm run test:e2e` | Playwright-Browsertests (einmalig `npx playwright install chromium`) |
| `npm run test:e2e:offline` | Playwright gegen den Produktions-Build (Service Worker, Offline-Start) |
| `npm run verify` | alles zusammen - muss immer 100 % grün sein |
| `npm run verify:full` | `verify` + beide Playwright-Suiten |
| `BASE_PATH=/tagplay-web/ npm run build` | Build für einen Unterpfad (GitHub Pages); ohne `BASE_PATH` gilt `/` (PowerShell: `$env:BASE_PATH='/tagplay-web/'`) |

## Konfiguration: Code und GUI

Alle anpassbaren Werte stehen in Settingdateien und sind zusätzlich im GUI änderbar (Live-Update, Reset auf Standard):

| Datei | Inhalt |
| --- | --- |
| `config/app.defaults.json` | geteilte Standardwerte (UI, Kindersicherung, NFC, Medien, Speicher, Diagnose) |
| `config/ui.themes.json` | Farbpaletten, Touch-Target-Größen, Rundungen |
| `config/features.flags.json` | Module ein/aus (Simulator, QR, Webhooks, ...) |
| `config/nfc.profiles.json` | Random-UID-Regeln, Tonie-Präfix, erlaubte URL-Schemata, Entprell-Grenzen |
| `config/web.defaults.json` | **nur Web:** Backup, Verlauf, Speicher, Diagnose-Puffer, QR/Simulator-Timing, Medien (Endungen, Scan, Cache) |
| `config/env.dev.json` / `env.prod.json` | Umgebungs-Overrides |

Ungültige Settingdateien brechen den Build sofort ab. Die Einstellungs-Referenz für Endnutzer: [docs/user/06-einstellungen-referenz.md](docs/user/06-einstellungen-referenz.md).

## Projektstruktur

```text
src/
  domain/      plattformfreier Kern: Config-Engine, NFC, YouTube, Aktionen, Backup-Logik, Fehler, Logger
  app/         Orchestrierung (MediaController)
  storage/     IndexedDB (Dexie): Repositories, BackupService, StorageHealth
  adapters/    Browser-Anbindung: Web NFC, QR + Kamera, Tag-Simulator, File System Access, OPFS, Player, Media Session, Datei speichern
  ui/shared/   Theme-Engine, Status-Shell, Scan-Panel, Medien-Panel, Simulator-Drawer, Backup-Panel, Texte
scripts/       Build-Sync (Vite-Plugin + CLI), Icon-Generator
tests/unit/    Vitest-Tests (fake-indexeddb, jsdom)
config/        Settingdateien (siehe oben)
schemas/       JSON-Schemas v1 (geteilter Vertrag mit tagplay-android)
test-fixtures/ geteilte Testdaten (UIDs, YouTube-Links, Backup)
docs/          vier Dokumentationen (siehe unten)
```

## Dokumentation (4 getrennte Zielgruppen)
- **KI-Agenten:** [AGENTS.md](AGENTS.md) und [docs/ai-agents/](docs/ai-agents/README.md)
- **Endnutzer** (Diátaxis): [docs/user/](docs/user/README.md)
- **Projektleitung:** [docs/project-management/](docs/project-management/README.md) (WBS, Risiken, Abnahme, Changelog)
- **Software-Architekten** (arc42 + ADRs): [docs/architecture/](docs/architecture/README.md)
- **Verbindliche Spezifikation:** [docs/PFLICHTENHEFT.md](docs/PFLICHTENHEFT.md)

## Qualität
TypeScript `strict`, `noUncheckedIndexedAccess`, kein `any`, keine stummen `catch {}`-Blöcke, Test-First, Coverage-Gates im Vitest-Lauf, Code-Kommentare englisch, Dokumentation deutsch.

## Sicherheit und Grenzen
Es wird **nie** auf Bestands-Tags geschrieben, **nie** werden EMV-Kommandos gesendet oder Kartendaten gelesen; 4-Byte-Random-UIDs (`08`) werden abgelehnt. Web NFC liest nur NDEF-Tags im Vordergrund von Chrome auf Android - Hotelkarten und Tonies lesen wir in der nativen Android-App.

## Git-Server-Repository
- GitHub: https://github.com/trunifom/tagplay-web.git (Branch `main`)
- Schwesterprojekt: https://github.com/trunifom/tagplay-android.git (eigenes Repository)
- KI-Agenten committen nur lokal und pushen nie; gepusht wird manuell ([docs/ai-agents/03-git-workflow.md](docs/ai-agents/03-git-workflow.md)).

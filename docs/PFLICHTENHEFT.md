# TagPlay — Master-Pflichtenheft, Projekt-Setup, Agent-Prompts & Installationsskript

- **Projektfamilie:** TagPlay (Local-First NFC-Medien- und Aktions-Player)
- **Repository 1 (App 1):** `tagplay-web` — Umfassender PWA-Prototyp (TypeScript / Vite)
- **Repository 2 (App 2):** `tagplay-android` — Produktive native Android-App (Kotlin / Jetpack Compose / Media3 / Room)
- **Entwicklungsumgebung:** Visual Studio Code (VS Code)
- **Dokumentzweck:** Vollständige, direkt umsetzbare Spezifikation für KI-Coding-Agenten, Projektleitung, Software-Architekten und Endnutzer
- **Stand:** November 2026

---

## Inhaltsverzeichnis

1. [Projektziel, Scope und unveränderliche Leitplanken](#1-projektziel-scope-und-unveränderliche-leitplanken)
2. [Hardware-Realität, Tag-Kompatibilität und Streaming-Rahmenbedingungen](#2-hardware-realität-tag-kompatibilität-und-streaming-rahmenbedingungen)
3. [Monorepo-/Dual-Repo-Struktur und VS-Code-Entwicklungsumgebung](#3-monorepo-dual-repo-struktur-und-vs-code-entwicklungsumgebung)
4. [Dokumentations-Architektur: Vier strikt getrennte Dokumentationen](#4-dokumentations-architektur-vier-strikt-getrennte-dokumentationen)
5. [Shared Core Contract: NFC-Normalisierung & JSON-Migrationsschema v1](#5-shared-core-contract-nfc-normalisierung--json-migrationsschema-v1)
6. [Konfigurierbarkeits-Architektur: Code-Settingdateien + GUI-Settings](#6-konfigurierbarkeits-architektur-code-settingdateien--gui-settings)
7. [UX-, Layout- und Design-Spezifikation (Einfacher vs. Erweiterter Modus)](#7-ux--layout--und-design-spezifikation-einfacher-vs-erweiterter-modus)
8. [Technische Detail-Spezifikation beider Apps](#8-technische-detail-spezifikation-beider-apps)
9. [Leistungsanforderungen, Error-Handling und Diagnoselog](#9-leistungsanforderungen-error-handling-und-diagnoselog)
10. [Test- und Qualitätssicherungs-Spezifikation](#10-test--und-qualitätssicherungs-spezifikation)
11. [Sequenzieller Implementierungs-Fahrplan für KI-Agenten](#11-sequenzieller-implementierungs-fahrplan-für-ki-agenten)
12. [Anhang A: Projektnamen-Vorschläge & GitHub-Repository-Setup](#12-anhang-a-projektnamen-vorschläge--github-repository-setup)
13. [Anhang B: Fertige LLM-Prompts für KI-Coding-Agenten in VS Code](#13-anhang-b-fertige-llm-prompts-für-ki-coding-agenten-in-vs-code)
14. [Anhang C: Windows-PowerShell-Skript zur automatischen Projekterstellung](#14-anhang-c-windows-powershell-skript-zur-automatischen-projekterstellung)

---

## 1. Projektziel, Scope und unveränderliche Leitplanken

### 1.1 Gesamtziel
**TagPlay** verwandelt passive 13,56-MHz-NFC-Objekte (Standard-NTAG-Sticker, entsperrte Tonie-Figuren, alte Hotel-Zimmerkarten, Zutrittskarten) rein lesend anhand ihrer Hardware-Seriennummer (UID) in physische Auslöser für digitale Medien und spätere Aktionen — vollständig **Local-First**, ohne Cloud-Zwang, ohne Benutzerkonto und ohne Telemetrie.

Jeder NFC-Tag lässt sich flexibel verknüpfen mit:
- einer einzelnen lokalen Audiodatei (Song oder Hörspiel mit automatischer Positions-Speicherung),
- einem lokalen Audio-/Hörspielordner als Album oder Playlist,
- einer einzelnen lokalen Videodatei (inkl. Vollbild und optional Picture-in-Picture),
- einem YouTube-Music-Song oder einer YouTube-Music-Playlist,
- einem YouTube-Video oder einer YouTube-Playlist,
- Modifikations- und Steuerungskarten (Schlummermodus/Sleep-Timer, Play/Pause, Stopp, Admin-Umschaltung),
- künftig erweiterbaren Aktionen (HTTPS-Webhooks, Home Assistant, Multi-Aktions-Routinen).

Zwei Leitprinzipien prägen beide Anwendungen:
1. **Exzellente User Experience (UX) für Kinder und Erwachsene:** Umschaltbares Design zwischen einem **Einfachen Modus (Kindermodus)** mit großen Touch-Targets, Cover-/Icon-Führung und Elternsperre (Parental Gate) sowie einem **Erweiterten Modus (Verwaltung/Pro)** mit Suche, Bibliothek, Verlauf, Tag-Inspektor und Diagnose.
2. **Maximale Konfigurierbarkeit (Code + GUI):** Alle fachlichen, visuellen und technischen Parameter lassen sich sowohl deklarativ in **Settingdateien im Projektcode (`config/*.json`)** als auch **direkt live im GUI** anpassen — inklusive Reset auf Code-Defaults und Profil-Export/-Import.

### 1.2 Abgrenzung der zwei eigenständigen Apps

| Kriterium | App 1: `tagplay-web` (PWA-Prototyp) | App 2: `tagplay-android` (Native Kotlin-App) |
| :--- | :--- | :--- |
| **Zweck** | Umfassender, alltagstauglicher Prototyp zur Validierung von UX, Kindermodus, Dual-Design, Config-System, lokalem Player, Verlauf & JSON-v1-Schema ohne App-Build-Hürde | Produktive, vollwertige Android-App mit vollständiger Hardware-, Hintergrund-, Medien- und Betriebssystemintegration |
| **Technologiestack** | TypeScript (`strict`), Vite, `vite-plugin-pwa`, Dexie.js 4.x (IndexedDB), Tailwind CSS, Vitest, Playwright | Kotlin 2.4.20+, Jetpack Compose 1.13 / Material 3 1.5, Jetpack Media3 1.12.0, Room 2.8.5 (KSP2 / Room-3-ready), `kotlinx.serialization` 1.11.0, AGP 9.5.x |
| **NFC-Erkennung** | Web NFC (`NDEFReader`) für NDEF-Tags (NTAG213/215/216) im Vordergrund + In-App-Simulator + QR-`BarcodeDetector`-Fallback | Nativer `NfcAdapter.enableReaderMode()` (NfcA/B/F/V inkl. Non-NDEF Hotelkarten & entsperrte Tonies) + abschaltbarer `ACTION_TECH_DISCOVERED`-Hintergrundstart |
| **Lokale Medien** | Chrome 132+ File System Access API (`mode: 'read'`) + OPFS-Cache + HTML5 Audio/Video + Media Session API | Android SAF (`ACTION_OPEN_DOCUMENT_TREE` + `DocumentsContract`) + Jetpack Media3 `MediaSessionService` / `ExoPlayer` |
| **YouTube / YT Music** | 1-Tap-Aktionskarte mit `intent://`-Link (wegen Chrome-Gestenpflicht für externe Apps) + optional sichtbarer IFrame-Player (mind. 200 x 200 px) | Direkter Start via `Intent.ACTION_VIEW` (`com.google.android.apps.youtube.music` / `com.google.android.youtube`) + oEmbed-Metadaten + Android Share Target (`ACTION_SEND`) |
| **Datenaustausch** | Exportiert & importiert kanonisches JSON-Schema v1 inkl. `relativePath` und Dateimetadaten | Importiert JSON-Schema v1 aus App 1 verlustfrei inkl. automatischem 3-Stufen-Re-Linking lokaler Mediendateien |

### 1.3 Unveränderliche Verbote & Guardrails (zwingend für alle KI-Agenten)
1. **Kein Auslesen von EMV-Kreditkarten-PANs und keine EMV-APDU-Kommandos (`SELECT PPSE`, `SELECT AID`, `GPO`, `READ RECORD`):** Wiederholte `GPO`-Befehle zählen den 2-Byte-Application-Transaction-Counter (ATC) hoch und sperren Zahlungskarten bei `0xFFFF` (65.535) dauerhaft und unumkehrbar. Zudem unterliegen PANs der DSGVO und PCI-DSS. Es wird ausschließlich `Tag.getId()` passiv gelesen; 4-Byte-UIDs mit führendem Byte `0x08` (ISO 14443-3 Random UID) werden automatisch abgelehnt (`ERR_NFC_RANDOM_UID`).
2. **Kein Schreibzugriff auf Bestands-Tags:** Tonie-Figuren, Hotelkarten und Fremdkarten werden strikt nur lesend verwendet.
3. **Kein Smartphone-Hack für den Tonie Privacy Mode:** Bereits auf einer regulären Toniebox genutzte ICODE-SLIX-L-Chips sind im Privacy Mode für Android-Smartphones physikalisch unsichtbar. Stattdessen bietet die App eine klare Kurzhilfe (inkl. Klopfmethode).
4. **Keine Unterstützung für 125-kHz-LF-RFID oder proprietäres LEGIC Prime:** Smartphone-Antennen arbeiten ausschließlich bei 13,56 MHz. Diese physikalische Grenze wird in der Hilfe klar erklärt.
5. **Keine Umgehung von YouTube-Richtlinien oder Premium-Sperren:** Kein versteckter Video-Player (bei Embed mindestens 200 x 200 px), keine Trennung von Audio- und Videospur, kein Audio-Extraktor.
6. **Kein `fallbackToDestructiveMigration()` in Produktionsbuilds** und **keine pauschalen Speicher-/Paket-Berechtigungen** (`READ_EXTERNAL_STORAGE`, `MANAGE_EXTERNAL_STORAGE`, `QUERY_ALL_PACKAGES`).
7. **Keine stummen Fehler (`catch {}`) und kein ungetesteter Produktivcode.**

---

## 2. Hardware-Realität, Tag-Kompatibilität und Streaming-Rahmenbedingungen

### 2.1 NFC-Tag-Kompatibilitätsmatrix

| Tag-Typ / Objekt | Standard & Frequenz | UID-Verhalten | App 1 (PWA / Web NFC) | App 2 (Native Kotlin) | Besondere Implementierungsregel |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **NTAG213 / 215 / 216 Sticker** | ISO 14443-3A (NFC Type 2), 13,56 MHz | 7-Byte statisch | Voll unterstützt (NDEF / `empty`) | Voll unterstützt (`NfcA`, Vorder- & Hintergrund) | Ideal für App-1-Realtests; Standard-Sticker nicht direkt auf Metall kleben |
| **Tonie-Figur (unbenutzt / entsperrt)** | NXP ICODE SLIX-L, ISO 15693 (`NfcV`), 13,56 MHz | 8-Byte statisch (`E0 04 03 ...`) | Nicht lesbar (`readingerror` ohne Payload) | Voll unterstützt (`NfcV`, Vorder- & Hintergrund) | Android `Tag.getId()` liefert LSB-first — zwingend byteweise auf MSB-first invertieren! |
| **Tonie-Figur (Privacy Mode aktiv)** | NXP ICODE SLIX-L (nach Kontakt mit Stock-Toniebox) | Unsichtbar | Unsichtbar | Unsichtbar | Hilfe-Screen mit Erklärung der Klopfmethode (unter 0,5 s antippen & abheben) anzeigen |
| **Alte Hotelkarten (13,56 MHz)** | MIFARE Classic 1K/4K, Ultralight, DESFire, LEGIC Advant | 4- oder 7-Byte (meist statisch) | Nicht lesbar ohne NDEF (`readingerror`) | Voll unterstützt via `Tag.getId()` (auch auf Non-NXP-Handys) | Keine Sektor-Authentifizierung durchführen; nur `Tag.getId()` über `NfcA`/`IsoDep` lesen |
| **EMV-Kredit- / Debitkarten & Wallets** | ISO 14443-4 (`IsoDep`), 13,56 MHz | Häufig 4-Byte Random UID (`0x08`) | Nicht lesbar (`readingerror`) | Erkennbar, bei `0x08` zwingend blockieren | Niemals EMV-APDUs senden; bei `0x08`-Präfix sofort verständliche Warnung anzeigen |
| **Alte Prox-Karten & LEGIC Prime** | 125 kHz LF-RFID (EM4100/HID) / proprietär | Nicht erreichbar | Hardware-Grenze | Hardware-Grenze | Hinweis im Hilfecenter; optional NTAG-Aufkleber empfehlen |

### 2.2 YouTube- & YouTube-Music-Tarife (Stand 2026)

| Tarif | Werbung | Hintergrundwiedergabe (Display aus) | Relevanz für TagPlay |
| :--- | :--- | :--- | :--- |
| **YouTube / YT Music Free** | Ja | Nein (Drittbrowser-Workarounds seit Jan. 2026 blockiert) | Wiedergabe pausiert beim Sperren des Bildschirms; für Hörspiele bei ausgeschaltetem Display lokale Dateien bevorzugen |
| **YouTube Premium Lite** (Update Feb. 2026) | Bei Musik & Shorts ja | Nur für reguläre Nicht-Musik-Videos | Schließt YouTube Music und Musikinhalte explizit aus |
| **YouTube Music Premium** | Nein (in YT Music) | Ja (in YT Music) | Vollständige Hintergrundwiedergabe für YouTube-Music-Tags |
| **YouTube Premium (Vollabo)** | Nein | Ja (YouTube & YT Music) | Uneingeschränkte Hintergrundwiedergabe für alle YouTube- und YT-Music-Tags |

---

## 3. Monorepo-/Dual-Repo-Struktur und VS-Code-Entwicklungsumgebung

### 3.1 Repository-Struktur für zwei getrennte GitHub-Projekte
Für die Arbeit auf GitHub werden **zwei eigenständige Repositories** (`tagplay-web` und `tagplay-android`) angelegt, die lokal über eine gemeinsame `TagPlay.code-workspace`-Datei in VS Code verwaltet werden können. Beide Repositories teilen identische Kopien des gemeinsamen Vertrags (`schemas/`, `config/`, `test-fixtures/`) und der 4-Säulen-Dokumentationsstruktur.

```text
TagPlay-Workspace/
├── PFLICHTENHEFT_TAGPLAY.md               # Zentrales Master-Pflichtenheft
├── TagPlay.code-workspace                 # VS-Code-Multi-Root-Workspace für beide Repos
│
├── tagplay-web/                           # REPOSITORY 1 (APP 1: PWA-Prototyp)
│   ├── AGENTS.md                          # Spezifische Agenten-Regeln für App 1
│   ├── README.md                          # Projekteinstieg & Links zu den 4 Dokus
│   ├── .editorconfig
│   ├── .gitignore
│   ├── .vscode/                           # extensions.json, settings.json, tasks.json
│   ├── .github/workflows/                 # CI (Typecheck, Lint, Vitest, Playwright, Build)
│   ├── schemas/                           # backup.v1, settings.v1, errors.v1 (JSON Schema)
│   ├── config/                            # app.defaults, ui.themes, features.flags, nfc.profiles, env.dev, env.prod
│   ├── test-fixtures/                     # nfc-uids.fixtures.json, youtube-urls.fixtures.json
│   ├── docs/
│   │   ├── PFLICHTENHEFT.md               # Verbindliche Spezifikation im Repo
│   │   ├── ai-agents/                     # DOKU 1: KI-Agenten-Playbooks & Regeln
│   │   ├── user/                          # DOKU 2: Endnutzerhandbuch (Diátaxis)
│   │   ├── project-management/            # DOKU 3: Charta, WBS, Risiken, Abnahme, Changelog
│   │   └── architecture/                  # DOKU 4: arc42, C4-Mermaid-Diagramme, ADRs
│   ├── public/icons/
│   ├── src/
│   │   ├── domain/                        # Normalizer, Debouncer, ActionRouter, ErrorModel, ConfigMerger
│   │   ├── adapters/                      # WebNfcAdapter, SimulatorAdapter, QrBarcodeAdapter, FsaAdapter, OpfsAdapter, MediaSessionAdapter
│   │   ├── storage/                       # Dexie DB, SettingsStore, BackupService, DiagnosticLogger
│   │   ├── ui/
│   │   │   ├── simple/                    # Einfacher Kindermodus + Parental Gate
│   │   │   ├── advanced/                  # Erweiterter 4-Tab-Modus + Inspektor + Settings
│   │   │   └── shared/                    # Player-Komponenten, Error-Feedback, Theme-Engine
│   │   └── sw.ts                          # Service Worker (Offline App Shell + Web Share Target)
│   └── tests/                             # unit/, integration/, e2e/
│
└── tagplay-android/                       # REPOSITORY 2 (APP 2: Native Android Kotlin)
    ├── AGENTS.md                          # Spezifische Agenten-Regeln für App 2
    ├── README.md
    ├── .editorconfig
    ├── .gitignore
    ├── .vscode/                           # extensions.json, settings.json, tasks.json
    ├── .github/workflows/                 # CI + signierte R8-Release-APK (GitHub Releases)
    ├── schemas/                           # Identischer Vertrag: backup.v1, settings.v1, errors.v1
    ├── config/                            # Identische Code-Settingdateien (per Gradle-Task nach assets/config)
    ├── test-fixtures/                     # Identische Test-Fixtures für Cross-App-Kompatibilität
    ├── docs/
    │   ├── PFLICHTENHEFT.md
    │   ├── ai-agents/                     # DOKU 1: KI-Agenten
    │   ├── user/                          # DOKU 2: Endnutzer (Diátaxis)
    │   ├── project-management/            # DOKU 3: Projektleitung (WBS, Risiken, Abnahme)
    │   └── architecture/                  # DOKU 4: Software-Architekten (arc42 + ADRs)
    ├── gradle/
    │   └── libs.versions.toml             # Zentraler Version Catalog
    └── app/
        ├── build.gradle.kts               # AGP 9.5 Built-in Kotlin, KSP2, syncSharedConfig
        ├── schemas/                       # Exportierte Room-JSON-Schemas (in Git committet)
        └── src/
            ├── main/
            │   ├── AndroidManifest.xml
            │   ├── assets/config/         # Automatisch synchronisierte JSON-Settingdateien
            │   ├── res/xml/nfc_tech_filter.xml
            │   └── java/com/tagplay/
            │       ├── domain/            # NfcTagNormalizer, Debouncer, TagAction, TagPlayError, ConfigRepository
            │       ├── nfc/               # ReaderModeController, BackgroundAliasManager, TagRemovalMonitor
            │       ├── media/             # TagPlayPlaybackService (Media3), SafMediaIndexer, RelinkEngine
            │       ├── external/          # YouTubeIntentDispatcher, OEmbedClient, ShareTargetParser
            │       ├── data/              # Room DB, DAOs, Migrations, DataStore, BackupManager
            │       └── ui/
            │           ├── theme/         # Material 3 + dynamische Tokens aus ui.themes.json
            │           ├── simple/        # Kindermodus, ParentalGate, LockTask-Steuerung
            │           └── advanced/      # Library, History, Inspector, Settings, Relink-Wizard
            ├── test/                      # JVM Unit-, Coroutines-, Turbine-, MockK- & Robolectric-Tests
            └── androidTest/               # Room MigrationTestHelper & Compose UI-Tests
```

### 3.2 VS-Code-Entwicklungsumgebung für beide Apps
- **App 1 (`tagplay-web`) in VS Code:** Node.js LTS, `npm` (oder `pnpm`), TypeScript Language Service, ESLint, Prettier, Vitest, Playwright. Für reale Web-NFC-Tests auf einem angeschlossenen Android-Smartphone leitet `adb reverse tcp:5173 tcp:5173` den lokalen Vite-Dev-Server direkt als Secure Context (`http://localhost:5173`) in Chrome für Android weiter; Debugging erfolgt über `chrome://inspect`.
- **App 2 (`tagplay-android`) in VS Code:**
  - Extension **Kotlin by JetBrains** (`jetbrains.kotlin-server`) für Code-Navigation, Refactoring und Diagnostik in VS Code.
  - **Verbindliche Build- & Prüf-Autorität bleibt die Gradle-CLI** im VS-Code-Terminal (`.vscode/tasks.json`), weil sie deterministisch und unabhängig von IDE-Plugin-Ständen arbeitet.
  - Lokale Voraussetzungen: **JDK 17** (Standard für AGP 9.5), Android SDK Command-Line Tools (`sdkmanager` für `platforms;android-37` bzw. `37.1` und `build-tools;36.0.0`) sowie `adb` (USB oder kabelloses **ADB Wi-Fi 2.0** unter Android 17). Android Studio (Rabbit 2 / 2026.2.2 Patch 1) bleibt rein optional für visuelle Compose-Previews oder Profiling.

**Verbindliche VS-Code-Tasks:**
- In `tagplay-web`: `pwa:verify-all` (`typecheck`, `lint`, `format:check`, `test:unit`, `test:e2e`, `build`), `pwa:dev`, `pwa:adb-reverse`.
- In `tagplay-android`: `android:check-all` (`syncSharedConfig`, `ktlintCheck`, `detekt`, `lintDebug`, `testDebugUnitTest`, `assembleDebug`), `android:install-debug`, `android:connected-tests`.

---

## 4. Dokumentations-Architektur: Vier strikt getrennte Dokumentationen

Gerade bei KI-gestützter Entwicklung gilt: Schnell generierter Code ohne dokumentiertes „Warum“, klare Verträge und aktuelle Anleitungen wird rasch unwartbar. Deshalb pflegt jedes Repository **vier strikt getrennte, zielgruppenspezifische Dokumentationen** als **Documentation-as-Code** direkt in Git.

**Verbindliche Regel für jeden KI-Agenten:** Kein Task gilt als abgeschlossen, bevor alle von der Änderung betroffenen Dokumente der vier Bereiche aktualisiert wurden.

| Zielgruppe | Speicherort im Repo | Methodischer Standard | Pflichtinhalte |
| :--- | :--- | :--- | :--- |
| **1. KI-Agenten** | `AGENTS.md`, `docs/ai-agents/` | `AGENTS.md`-Standard (nächstgelegenes Verzeichnis hat Vorrang) | Exakte Build-/Test-/Lint-Kommandos, Architektur- & Sicherheits-Guardrails, Schema-Verträge, Fehlercode-Referenz, Coding-Conventions, Definition of Done, Sync-Checkliste. |
| **2. Endnutzer (Eltern & Kinder)** | `docs/user/` | **Diátaxis** (Tutorials, How-To, Erklärungen, Referenz) | `01-quickstart.md`, `02-kindermodus-und-elternsperre.md`, `03-nfc-tags-und-tonie-hilfe.md` (Antennenposition, Tonie-Klopfmethode, Hotelkarten, Random UID `08`, 125-kHz-Grenze), `04-medien-und-youtube.md`, `05-backup-und-migration.md`, `06-einstellungen-referenz.md`, `07-fehlerbehebung-faq.md`. |
| **3. Projektleitung** | `docs/project-management/` | Klassisch-agile Projektsteuerung (WBS, Risiko- & Abnahmemanagement) | `01-projektcharta-und-scope.md`, `02-aufgabenplan-wbs.md` (Status aller Tasks), `03-risikoregister.md` (Tonie Privacy Mode, EMV Random UID, SAF 512-Limit, Android Developer Verification 2027), `04-abnahmeprotokoll.md`, `05-changelog.md`. |
| **4. Software-Architekten** | `docs/architecture/` | **arc42** (kompakt) + **C4-Diagramme** (Mermaid) + **ADRs** | `01-arc42-overview.md`, `02-bausteinsicht-c4.md`, `03-daten-und-schema-architektur.md`, `04-konfigurations-architektur.md`, `05-error-handling-und-sicherheit.md`, `adr/ADR-001` bis `ADR-008`. |

---

## 5. Shared Core Contract: NFC-Normalisierung & JSON-Migrationsschema v1

Beide Apps implementieren identische Domänenregeln und müssen dieselben Test-Fixtures aus `test-fixtures/` bestehen.

### 5.1 Kanonische Tag-Normalisierung (`tagKey`)
1. **Byte-Order-Korrektur (ISO 15693 / `NfcV` in App 2):** Android liefert `Tag.getId()` für `NfcV`-Tags in LSB-first-Reihenfolge (z. B. `E7210135320304E0`), während ISO 15693, iOS, Proxmark3 und NFC Tools MSB-first (`E0040332350121E7`) nutzen. Enthält `tag.techList` `android.nfc.tech.NfcV`, invertiert App 2 das `ByteArray` vor der Hex-Kodierung (`tag.id.reversedArray()`), sodass reguläre Tonie-SLIX-L-Chips einheitlich mit `E00403` beginnen.
2. **Bereinigung:** Alle Trennzeichen (`:`, `-`, Leerzeichen) entfernen und in Großbuchstaben umwandeln (z. B. Web NFC `00-11-22-33-44-55-66` wird zu `00112233445566`).
3. **Schlüsselbildung:** Präfix `uid:` voranstellen (`uid:E004035012345678`).
4. **Random-UID-Erkennung:** Ist die UID exakt 4 Byte (8 Hex-Zeichen) lang und beginnt mit `08` (ISO 14443-3 Random UID), wird `isRandomUid = true` gesetzt und der Anlernvorgang mit `ERR_NFC_RANDOM_UID` blockiert. 7-Byte-UIDs beginnend mit `08` werden ausdrücklich NICHT als 4-Byte-Random-UID verworfen.
5. **Chip-Klassifizierung (`techHint`):** Ableitung einer lesbaren Kategorie aus Byte-Länge, Präfix und `techList` (z. B. `ISO_15693_SLIX_L`, `NFC_A_NTAG`, `NFC_A_MIFARE_CLASSIC`, `ISO_DEP_CARD`).

### 5.2 Polymorphe Aktionen (`TagAction` — Command-/Registry-Pattern)
Alle Aktionen verwenden das Diskriminator-Feld `type` (TypeScript Discriminated Union in App 1; Kotlin `@Serializable sealed interface TagAction` mit `@SerialName` in App 2) und laufen über eine zentrale `ActionExecutorRegistry`:
- `local_audio` — Einzelne lokale Audiodatei (`relativePath`, `fileName`, `fileSizeBytes`, `mimeType`, `resumePlayback`, `platformHints`)
- `local_video` — Einzelne lokale Videodatei (gleiche Portabilitätsfelder + `preferredPiP`)
- `local_folder_playlist` — Lokaler Ordner als Album/Hörbuch (`relativeFolderPath`, `sortMode`, `shuffle`, `resumeTrackIndex`, `resumePositionMs`)
- `youtube_video` — YouTube-Video (`videoId`, `startSeconds`, `openMode`)
- `youtube_music_track` — YouTube-Music-Song (`videoId`, `playlistId` optional)
- `youtube_playlist` — YouTube- oder YouTube-Music-Playlist (`playlistId`, `firstVideoId` optional für direkten Watch-Start, `targetService`, `shuffle`, `autoplayHint`)
- `modifier_sleep_timer` — Modifikationskarte Schlummermodus (`durationMinutes`, `finishCurrentTrack`)
- `modifier_playback_control` — Steuerungskarte (`command`: `toggle_pause`, `stop`, `next`, `previous`, `volume_cap_toggle`)
- `modifier_admin_mode` — Admin-Karte zum schnellen Entsperren/Umschalten zwischen Einfachem und Erweitertem Modus
- `webhook_http` *(v2-ready via Feature-Flag)* — HTTPS-Webhook / Home-Assistant-Trigger (`url` strikt HTTPS, `method`, `timeoutMs`, `requiresConfirmation`, Referenz auf lokal gespeicherte Credentials — niemals Secrets auf Tags oder in unverschlüsselten JSON-Exports)

### 5.3 Referenzbeispiel `backup.v1.schema.json`

```json
{
  "schemaVersion": 1,
  "exportedAt": "2026-11-30T09:00:00Z",
  "sourcePlatform": "pwa",
  "appVersion": "1.0.0",
  "settingsOverrides": {
    "ui": {
      "mode": "simple",
      "theme": "kids_vibrant"
    },
    "nfc": {
      "debounceMs": 2000,
      "sameTagPolicy": "toggle_pause"
    }
  },
  "mappings": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "tagKey": "uid:E004035012345678",
      "label": "Pumuckl Folge 1",
      "visual": {
        "icon": "auto_stories",
        "colorToken": "amber",
        "coverImageRef": null
      },
      "tagMeta": {
        "techHint": "ISO_15693_SLIX_L",
        "uidByteLength": 8,
        "isSimulated": false
      },
      "action": {
        "type": "local_audio",
        "relativePath": "Hoerspiele/Pumuckl/folge_01.mp3",
        "fileName": "folge_01.mp3",
        "fileSizeBytes": 42819044,
        "mimeType": "audio/mpeg",
        "resumePlayback": true,
        "platformHints": {
          "pwaOrigin": "fsa_directory",
          "androidContentUri": null
        }
      },
      "playbackState": {
        "lastPositionMs": 314000,
        "lastPlayedAt": "2026-11-29T19:12:00Z"
      },
      "enabled": true,
      "createdAt": "2026-11-20T14:00:00Z",
      "updatedAt": "2026-11-29T19:12:00Z"
    },
    {
      "id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
      "tagKey": "uid:0485C85A402B80",
      "label": "Fokus-Playlist",
      "visual": {
        "icon": "queue_music",
        "colorToken": "blue",
        "coverImageRef": null
      },
      "tagMeta": {
        "techHint": "NFC_A_NTAG",
        "uidByteLength": 7,
        "isSimulated": false
      },
      "action": {
        "type": "youtube_playlist",
        "playlistId": "PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI",
        "firstVideoId": "dQw4w9WgXcQ",
        "targetService": "youtube_music",
        "shuffle": false,
        "autoplayHint": true
      },
      "playbackState": null,
      "enabled": true,
      "createdAt": "2026-11-21T09:30:00Z",
      "updatedAt": "2026-11-21T09:30:00Z"
    }
  ],
  "history": [
    {
      "id": "hist-001",
      "tagKey": "uid:E004035012345678",
      "mappingId": "550e8400-e29b-41d4-a716-446655440000",
      "labelSnapshot": "Pumuckl Folge 1",
      "triggeredBy": "nfc",
      "outcome": "success",
      "errorCode": null,
      "scannedAt": "2026-11-29T19:06:46Z"
    }
  ]
}
```

### 5.4 3-Stufen-Re-Linking beim Wechsel von App 1 nach App 2
Da Browser-`FileSystemFileHandle`-Objekte nicht direkt als Android-SAF-URIs übertragbar sind, löst App 2 importierte lokale Dateien gegen den einmalig ausgewählten SAF-Medien-Stammordner (`ACTION_OPEN_DOCUMENT_TREE`) in drei Stufen auf:
1. **Stufe 1 (Exakt):** Match auf `relativePath` im lokal gecachten SAF-`media_index`.
2. **Stufe 2 (Verschoben):** Match auf `fileName` + `fileSizeBytes` (robust gegen umbenannte Unterordner).
3. **Stufe 3 (Unsicher / Fehlend):** Markierung als `needs_confirmation` (bei reinem Namensmatch) oder `missing_file` im kompakten Re-Linking-Assistenten mit 1-Tap-Bestätigung oder manueller Neuauswahl.

---

## 6. Konfigurierbarkeits-Architektur: Code-Settingdateien + GUI-Settings

### 6.1 Dreistufige Konfigurations-Hierarchie (Single Source of Truth)
Die effektive Konfiguration entsteht in beiden Apps durch deterministisches Deep-Merging in fester Priorität (höhere Stufe überschreibt tiefere):
1. **Stufe 1 — Projekt-Default-Dateien (`config/*.json`):**
   - `app.defaults.json`: Fachliche & technische Standardwerte.
   - `ui.themes.json`: Farbpaletten (Light, Dark, Kids-Vibrant, High-Contrast), Touch-Target-Mindestgrößen, Button-Abstände, Rundungen.
   - `features.flags.json`: Ein-/Ausschalten ganzer Module (Simulator, QR-Fallback, Modifikationskarten, Admin-Tag, Webhooks, Embedded-YouTube, Diagnose-Export).
   - `nfc.profiles.json`: Random-UID-Regeln, ISO-15693-Inversion, Tonie-Präfix, erlaubte URL-Schemata, Debounce-Grenzen.
2. **Stufe 2 — Build-/Umgebungs-Overrides (`config/env.dev.json` vs. `config/env.prod.json`):**
   - Aktiviert z. B. im Debug-Build den In-App-Tag-Simulator und ausführliches Logging, während im Release-Build strikte Standardwerte gelten.
   - Ein automatischer Build-Schritt (Vite-Plugin in App 1; Gradle-Task `syncSharedConfig` in App 2) validiert alle JSON-Dateien gegen `schemas/settings.v1.schema.json` — invalide Settingdateien brechen den Build sofort ab.
3. **Stufe 3 — GUI-Benutzer-Overrides (Runtime-Persistenz):**
   - Gespeichert in IndexedDB (`settings_overrides` via Dexie) in App 1 bzw. **Jetpack DataStore** in App 2.
   - Reaktive Auslieferung über `ConfigStore` (`StateFlow<EffectiveAppConfig>` in Kotlin / reaktiver Store in TypeScript): Jede GUI-Änderung wirkt **sofort live ohne Neustart**.
   - Abweichungen gegenüber den Code-Defaults werden im GUI visuell markiert; einzelne Parameter, ganze Kategorien oder sämtliche Einstellungen lassen sich per 1-Tap zurücksetzen sowie als reines Einstellungsprofil (JSON) exportieren und importieren.

### 6.2 Vollständiger Einstellungs-Katalog (Code & GUI)

| Kategorie | Konfigurierbare Parameter (Beispiele) | Code-Datei | GUI |
| :--- | :--- | :--- | :--- |
| **1. Design & UX-Modus** | `ui.mode` (`simple` / `advanced`), `ui.theme` (`system` / `light` / `dark` / `kids_vibrant` / `high_contrast`), `buttonSizeScale` (1.0–1.5), `minTouchTargetDp` (72), `buttonGapDp` (16), `gridColumns` (2 oder 3), `showTrackTitles`, `showCoverArt`, `animationsEnabled` | Ja | Ja |
| **2. Kindersicherung & Kiosk** | `parentalGateType` (`none` / `hold_3s` / `math_challenge` / `pin`), `pinHash` (nur lokal gehasht), `blockExternalLinks`, `allowQuickTilesWithoutTag`, `lockButtonsMode` (Krabblermodus), `maxVolumePercent` (10–100), `enableScreenPinningPrompt` (App 2 `startLockTask()`) | Ja | Ja (hinter Parental Gate) |
| **3. NFC-Verhalten** | `debounceMs` (500–5000, Default 2000), `sameTagPolicy` (`ignore` / `toggle_pause` / `restart`), `pauseOnTagRemoved`, `presenceCheckDelayMs` (300), `suppressPlatformSound`, `backgroundLaunchAliasEnabled` (App 2), `vibrateOnScan`, `feedbackSoundProfile` (`gentle` / `playful` / `off`), `rejectRandomUid08` | Ja | Ja |
| **4. Medien & Wiedergabe** | `resumePlaybackDefault`, `resumeSaveIntervalSec` (10), `seekStepSeconds` (15), `pauseOnHeadsetUnplug`, `defaultSleepTimerMin` (30), `sleepTimerFinishTrack`, `youtubeOpenMode` (`native_app` / `embedded_iframe`), `fetchOEmbedMetadata` | Ja | Ja |
| **5. Speicher, Verlauf & Backup** | `historyMaxEntries` (50–2000, Default 500), `recordUnknownTagsInHistory`, `backupReminderDays` (30), `autoRelinkStrategy` (`strict_then_size` / `ask_always`), `pwaOpfsCacheLimitMb` (250) | Ja | Ja |
| **6. Feature-Flags & Diagnose** | `enableTagSimulator`, `enableQrFallback`, `enableModificationCards`, `enableAdminTag`, `enableWebhooks`, `enableEmbeddedYouTubePlayer`, `logLevel` (`error` / `warn` / `info` / `debug`), `showTagInspector` | Ja | Ja (Experten-Bereich) |

---

## 7. UX-, Layout- und Design-Spezifikation (Einfacher vs. Erweiterter Modus)

### 7.1 Einfacher Modus („Simple / Kids Mode“)
Gestaltet für selbstständige, frustfreie Bedienung durch Kinder (ca. 3–10 Jahre):
- **Große, fehlertolerante Touch-Targets:** Alle Bedienelemente nutzen mindestens **64–80 dp** (Zielgröße nahe 2 cm x 2 cm für Haupttasten) mit mindestens **12–16 dp** Abstand.
- **Kein Lesezwang (Cover- & Icon-First):** Große, farbcodierte Kacheln mit Coverbild oder eindeutigem Symbol; universelle Player-Tasten (Play/Pause, Zurück/Vor, Stopp) und eine fette, leicht ablesbare Fortschrittsleiste. Texttitel sind optional ausblendbar.
- **Ausschließlich Single-Taps:** Kein Doppel-Tap, kein Drag-and-Drop, keine versteckten Wischgesten. Hauptsteuerung liegt ergonomisch zentral/unten für kleine Hände; das unauffällige Eltern-Schloss sitzt bewusst oben in der Ecke.
- **Sofortiges multimodales Feedback:** Jeder NFC-Scan und jeder Tipp liefert unmittelbare visuelle (Puls/Farbring), haptische (kurze Vibration) und optional akustische Rückmeldung. Fehler erscheinen als freundliche visuelle Hinweise (z. B. Antennen-Symbol) statt technischer Fehlermeldungen.
- **Sicherheit ohne Ablenkung:** Keine Menüs, keine UIDs, keine Lösch-/Bearbeitungs-Buttons, optionale Sperre externer YouTube-Links, konfigurierbare Lautstärke-Obergrenze, optionaler **Krabblermodus** (sperrt Tasten, reagiert weiter auf NFC) sowie in App 2 optionales Android **Screen Pinning (`startLockTask()`)**.

### 7.2 Eltern-Sperre (Parental Gate)
Der Wechsel vom Einfachen Modus in den Erweiterten Modus oder die Einstellungen erfolgt über ein konfigurierbares **Parental Gate**:
1. **Rechenaufgabe (Standard):** Zufällige Aufgabe (z. B. `14 + 7 = ?`) oder ausgeschriebene Zahlenfolge.
2. **Gedulds-Geste:** 3 Sekunden gedrückt halten mit sichtbarem Fortschrittsring.
3. **4-stellige Eltern-PIN:** Lokal gehasht gespeichert.
4. **Admin-NFC-Tag (optional):** Auflegen einer als `modifier_admin_mode` registrierten Karte entsperrt sofort.

### 7.3 Erweiterter Modus („Advanced / Pro Mode“)
Material-3-Oberfläche (Light/Dark/High-Contrast, Dynamic Color in App 2) mit 4 klaren Tabs und kontextuellem Mini-Player:
1. **Start & Scan (Scan-First):** Ruhiger NFC-Status-Indikator mit Antennen-Hilfe, aktiver `MiniController`/Player (aufklappbar zum Vollbild-Audio-/Videoplayer), Schnellstart-Kacheln („Zuletzt verwendet“) sowie direkte 1-Tap-Aktionskarte für den zuletzt gescannten unbekannten Tag („Jetzt zuordnen“).
2. **Bibliothek:** Echtzeit-Suche (unter 50 ms), Filter-Chips (*Alle*, *Audio lokal*, *Video lokal*, *YouTube Music*, *YouTube*, *Mod-Karten*, *Fehlerhafte Verknüpfung*), kompakte Karten mit Aktions-Badge, Chiptyp, 1-Tap-Play und Bearbeiten/Löschen.
3. **Verlauf & Diagnose:** Chronologisches Scan-Protokoll mit Status-Badges (`success`, `unknown`, `error`) und 1-Tap-Fehlerreparatur („Datei neu verknüpfen“), **Tag-Inspektor** (Roh-UID, LSB/MSB, Byte-Länge, Tech-List, Random-UID-Analyse) sowie Tonie-/NFC-Kurzhilfe.
4. **Einstellungen & Daten:** Alle 6 Konfigurationskategorien, Medienordner-Verwaltung (FSA / SAF) + Re-Link-Assistent, JSON-Export/Import mit Konfliktlösungs-Dialog (*Zusammenführen* / *Überschreiben* / *Vollständig ersetzen*), Diagnose-Log-Export und direkter Umschalter in den Kindermodus.

---

## 8. Technische Detail-Spezifikation beider Apps

### 8.1 App 1: `tagplay-web` (Umfassender PWA-Prototyp)
- **Eingangs-Abstraktion (`TagInputSource`):**
  1. `WebNfcAdapter`: Nutzt `NDEFReader` ausschließlich im Top-Level Secure Context (HTTPS / `localhost`) nach expliziter Nutzer-Geste, mit `AbortController` (`scan({ signal })`) und sauberem Fehler-Mapping (`NotSupportedError`, `NotReadableError`, `NotAllowedError`, `InvalidStateError`, payload-freies `readingerror`).
  2. `TagSimulatorAdapter`: Ausklappbarer Developer Drawer (via `features.enableTagSimulator`) mit realistischen Profilen (NTAG215, Tonie `E00403...`, MIFARE-Hotelkarte, `08`-Random-UID, `readingerror`, Doppel-Tap, Tag-Entfernung).
  3. `QrBarcodeAdapter`: Kamerascan über die native `BarcodeDetector` API (Chrome Android 83+) für QR-Codes im Format `tagplay://uid/<HEX>`.
- **Lokaler Dateizugriff & Speicher (Chrome 132+ Android):**
  - `showDirectoryPicker({ mode: 'read' })` (strikt Least Privilege) mit eigener rekursiver Pfadbildung (`parentPath + "/" + entry.name`) statt `FileSystemDirectoryHandle.resolve()` (wegen opaker Android-Content-URIs).
  - Handles in IndexedDB (Dexie.js 4.x) mit `queryPermission({ mode: 'read' })` / `requestPermission({ mode: 'read' })` vor jedem Lesezugriff; `AbortError` bei Picker-Abbruch still abfangen; bei `showSaveFilePicker()` zwingend `await writable.close()` zum Disk-Flush aufrufen.
  - Ergänzender **OPFS-Cache** (`navigator.storage.getDirectory()`) für kleine, häufig gespielte Audiodateien per `getFile()` + `URL.createObjectURL()` (mit sauberem `URL.revokeObjectURL()`).
  - Anforderung von `navigator.storage.persist()` und Anzeige via `navigator.storage.estimate()` zum Schutz vor atomarer Best-Effort-Eviction.
- **Medien, YouTube & Web Share Target:**
  - HTML5 `<audio>`/`<video>` + **Media Session API** (`metadata`, `setActionHandler`, `setPositionState` ab 5 s Mediendauer); direkter Audiostart im `reading`-Callback dank Sticky User Activation.
  - YouTube / YT Music: 1-Tap-Aktionskarte mit `<a href="intent://...#Intent;package=...;scheme=https;S.browser_fallback_url=...;end">` (da Chrome externe App-Starts ohne frische Touch-Geste blockiert) + optional richtlinienkonformer sichtbarer IFrame-Player (mind. 200 x 200 px).
  - **Web Share Target Manifest (`manifest.json`):**

```json
{
  "name": "TagPlay",
  "short_name": "TagPlay",
  "start_url": "/",
  "scope": "/",
  "display": "standalone",
  "share_target": {
    "action": "/share-target",
    "method": "GET",
    "params": {
      "title": "title",
      "text": "text",
      "url": "url"
    }
  }
}
```

### 8.2 App 2: `tagplay-android` (Produktive native Android-App in Kotlin)

#### Verbindliche Toolchain & Bibliotheken (Stand Ende 2026)
- **AGP:** `9.5.x` mit **Built-in Kotlin** (kein separates `org.jetbrains.kotlin.android`-Plugin mehr), **Gradle** `9.6+`, **JDK** `17`
- **SDKs:** `minSdk = 30` (Android 11 für 512 persistente SAF-URI-Grants), `compileSdk = 37` (bzw. `37.1` bei Compose BOM `2026.11.01`), `targetSdk = 36/37`
- **Kotlin & Compiler:** Kotlin `2.4.20+`, KSP2 `2.3.x`
- **UI:** Jetpack Compose BOM `2026.11.01` (Compose 1.13, Material 3 1.5.0 mit zustandsbasierten `TextFieldState`-APIs; kein Material 2) — alternativ `2026.09.00` bei `compileSdk = 37`
- **Medien:** Jetpack Media3 `1.12.0` (`media3-exoplayer`, `media3-session`, `media3-ui-compose-material3` mit `MiniController` und `Player` Composable)
- **Persistenz & Serialisierung:** Room `2.8.5` (`androidx.room` + Room Gradle Plugin + KSP, ausschließlich `suspend`/Flow-DAOs für spätere Migration auf Room `3.0.3`), `kotlinx-serialization-json` `1.11.0`, Jetpack DataStore

#### Native NFC-Schicht (`enableReaderMode`, Tag-Entfernung & Hintergrund-Alias)

```kotlin
// Vordergrund: Aktivierung strikt in onResume(), Deaktivierung in onPause()
private val readerFlags =
    NfcAdapter.FLAG_READER_NFC_A or
    NfcAdapter.FLAG_READER_NFC_B or
    NfcAdapter.FLAG_READER_NFC_F or
    NfcAdapter.FLAG_READER_NFC_V or
    NfcAdapter.FLAG_READER_NFC_BARCODE or
    NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK or
    NfcAdapter.FLAG_READER_NO_PLATFORM_SOUNDS

private val readerCallback = object : NfcAdapter.ReaderCallback {
    override fun onTagDiscovered(tag: Tag) {
        val parsed = NfcTagNormalizer.normalize(tag)
        nfcBus.emitTagDiscovered(parsed)
    }
    // Ab Android 17 (API 37) nativ verfügbar:
    // override fun onTagLost(tag: Tag) { nfcBus.emitTagLost(NfcTagNormalizer.normalize(tag)) }
}

override fun onResume() {
    super.onResume()
    val options = Bundle().apply {
        putInt(
            NfcAdapter.EXTRA_READER_PRESENCE_CHECK_DELAY,
            configStore.current.nfc.presenceCheckDelayMs
        )
    }
    nfcAdapter?.enableReaderMode(this, readerCallback, readerFlags, options)
}

override fun onPause() {
    nfcAdapter?.disableReaderMode(this)
    super.onPause()
}
```

Auf Android 11–16 (API 30–36) erfolgt die optionale Tag-Entfernungserkennung über `NfcAdapter.ignore(tag, debounceMs, OnTagRemovedListener, handler)` bzw. Coroutine-Presence-Polling bis zur `TagLostException`. Eingehende Intents werden in `onCreate()`/`onNewIntent()` typsicher via `IntentCompat.getParcelableExtra(intent, NfcAdapter.EXTRA_TAG, Tag::class.java)` gelesen und danach konsumiert, um Rotations-Duplikate auszuschließen. Ab Android 16 prüft TagPlay `NfcAdapter.isTagIntentAllowed()` und verlinkt bei Bedarf direkt auf `ACTION_CHANGE_TAG_INTENT_PREFERENCE`.

```xml
<!-- AndroidManifest.xml (Kernauszug) -->
<uses-permission android:name="android.permission.NFC" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
<uses-permission android:name="android.permission.WAKE_LOCK" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-feature android:name="android.hardware.nfc" android:required="false" />

<queries>
    <package android:name="com.google.android.youtube" />
    <package android:name="com.google.android.apps.youtube.music" />
</queries>

<application ...>
    <activity
        android:name=".MainActivity"
        android:exported="true"
        android:launchMode="singleTop">
        <intent-filter>
            <action android:name="android.intent.action.MAIN" />
            <category android:name="android.intent.category.LAUNCHER" />
        </intent-filter>
    </activity>

    <!-- Laufzeit-abschaltbarer Hintergrundstart-Alias (inkl. Android-17-Schutz) -->
    <activity-alias
        android:name=".NfcBackgroundLaunchAlias"
        android:enabled="true"
        android:exported="true"
        android:permission="android.permission.DISPATCH_NFC_MESSAGE"
        android:targetActivity=".MainActivity">
        <intent-filter>
            <action android:name="android.nfc.action.TECH_DISCOVERED" />
        </intent-filter>
        <meta-data
            android:name="android.nfc.action.TECH_DISCOVERED"
            android:resource="@xml/nfc_tech_filter" />
    </activity-alias>

    <service
        android:name=".media.TagPlayPlaybackService"
        android:exported="true"
        android:foregroundServiceType="mediaPlayback">
        <intent-filter>
            <action android:name="androidx.media3.session.MediaSessionService" />
            <action android:name="android.media.browse.MediaBrowserService" />
        </intent-filter>
    </service>
</application>
```

```xml
<!-- res/xml/nfc_tech_filter.xml (vier getrennte tech-list Blöcke = ODER-Verknüpfung!) -->
<resources xmlns:xliff="urn:oasis:names:tc:xliff:document:1.2">
    <tech-list><tech>android.nfc.tech.NfcA</tech></tech-list>
    <tech-list><tech>android.nfc.tech.NfcB</tech></tech-list>
    <tech-list><tech>android.nfc.tech.NfcF</tech></tech-list>
    <tech-list><tech>android.nfc.tech.NfcV</tech></tech-list>
</resources>
```

#### SAF, Media3, YouTube, Share Target & Distribution 2026/2027
- **SAF Ordner-First (`ACTION_OPEN_DOCUMENT_TREE`):** Vermeidet das harte 512-Grant-Limit von `takePersistableUriPermission()`. Rekursive Indexierung zwingend direkt über `DocumentsContract.buildChildDocumentsUriUsingTree()` + `ContentResolver.query()` (10- bis 20-mal schneller als `DocumentFile`), eigene Sortierung im Code, Speicherung im Room-`media_index` und gezieltes Abfangen des Samsung-External-Storage-SAF-Fehlers.
- **Media3 Playback (`TagPlayPlaybackService`):** `ExoPlayer` mit `setAudioAttributes(attrs, true)`, `setHandleAudioBecomingNoisy(true)` und WakeLock; UI-Anbindung via `MediaController.Builder` in `onStart()` und `MediaController.releaseFuture()` in `onStop()` auf dem Main-Thread; automatische Hörspiel-Positions-Speicherung in Room; Video-PiP ab API 26.
- **YouTube, oEmbed & Android Share Target:** URL-Bereinigung (`?si=` entfernen, `v=`/`list=`/`t=` behalten), Playlist-Direktstart (`&playnext=1` für YouTube; `watch?v=<first>&list=<pl>` für YT Music), `ActivityNotFoundException`-Browser-Fallback. Optionaler oEmbed-Abruf (`https://www.youtube.com/oembed?url=...&format=json`; `music.youtube.com` vorher auf `www.youtube.com/watch?v=` umschreiben; bei HTTP 401 Thumbnail-Fallback `https://img.youtube.com/vi/<ID>/maxresdefault.jpg`). Bei `ACTION_SEND` mit `EXTRA_STREAM` (temporäre Leserechte — kein `takePersistableUriPermission()`) Abgleich von `DISPLAY_NAME` und `SIZE` gegen `media_index` mit Kopier-/Picker-Fallback.
- **CI/CD & Android Developer Verification (2026/2027):** GitHub Actions baut R8-optimierte (`isMinifyEnabled = true`, `isShrinkResources = true`) Release-APKs mit Base64-PKCS12-Keystore-Secrets für GitHub Releases / **Obtainium**. ADB-Installationen bleiben dauerhaft verifizierungsfrei; für bis zu 20 private/familiäre Geräte ist vor dem globalen Sideloading-Enforcement 2027 der kostenlose, ausweisfreie **Limited Distribution Account** in der Android Developer Console vorzusehen.

---

## 9. Leistungsanforderungen, Error-Handling und Diagnoselog

### 9.1 Verbindliche Leistungsziele (SLAs)

| ID | Kriterium | Zielwert (Mittelklasse-Android) |
| :--- | :--- | :--- |
| `/L01/` | Kaltstart bis Scan-Bereitschaft | maximal 1,5 s (In-Memory-UID-Index in unter 100 ms geladen) |
| `/L02/` | Tag-Erkennung bis Aktionsstart | maximal 300 ms ab `onTagDiscovered` / `reading` |
| `/L03/` | JSON-Export/-Import (1.000 Tags) | maximal 1,0 s inkl. Schema-Validierung |
| `/L04/` | Suche & Filterung (2.000 Tags) | unter 50 ms |
| `/L05/` | Energieverbrauch im Ruhezustand | Kein Hintergrundprozess ohne laufende Wiedergabe; `disableReaderMode()` zwingend in `onPause()` |

### 9.2 Typisierte Fehler-Taxonomie (`Result<T, TagPlayError>`)
Ungefangene Exceptions in UI- oder Callback-Threads sind verboten. Alle Fehlschläge werden auf kanonische Codes aus `schemas/errors.v1.schema.json` abgebildet:

| Code-Gruppe | Konkrete Fehlercodes | Technische Reaktion | Feedback im Einfachen Modus (Kind) | Feedback im Erweiterten Modus (Erwachsene) |
| :--- | :--- | :--- | :--- | :--- |
| **NFC** | `ERR_NFC_UNSUPPORTED`, `ERR_NFC_DISABLED`, `ERR_NFC_PERMISSION_DENIED`, `ERR_NFC_NON_NDEF_WEB`, `ERR_NFC_RANDOM_UID`, `ERR_NFC_TAG_LOST`, `ERR_NFC_INTENT_BLOCKED_OS` | Debounce zurücksetzen, Verlauf & Log schreiben, kein Absturz | Sanftes Symbol-Feedback (Antenne / Fragezeichen-Ton), kein Fachjargon | Klare Ursache + 1-Tap-Lösung (NFC-Settings, Launch via NFC, Tonie-Hilfe, Hinweis auf App 2) |
| **Medien / SAF / FSA** | `ERR_MEDIA_FILE_NOT_FOUND`, `ERR_MEDIA_PERMISSION_REVOKED`, `ERR_MEDIA_SAF_GRANT_LIMIT`, `ERR_MEDIA_SAMSUNG_EXT_STORAGE_BUG`, `ERR_MEDIA_CODEC_UNSUPPORTED`, `ERR_MEDIA_PICKER_ABORTED` | `AbortError` still verwerfen; `SecurityException` fangen; Tag als `broken` markieren | Freundliches „Datei fehlt“-Symbol; laufende Musik bleibt stabil | Diagnose + 1-Tap „Neu verknüpfen“ / „Ordner-Freigabe erneuern“ / Samsung-Fix-Hilfe |
| **YouTube & Netz** | `ERR_YT_APP_NOT_INSTALLED`, `ERR_YT_OFFLINE`, `ERR_YT_INVALID_URL`, `ERR_YT_OEMBED_FAILED`, `ERR_YT_BLOCKED_IN_KIDS_MODE` | Browser-Fallback (wenn erlaubt); oEmbed-Fehler blockiert Speichern nie | Ruhiges Offline-/Schloss-Symbol ohne Browser-Sprung | Fallback „Im Browser öffnen“ + direkt editierbares Titelfeld |
| **Speicher & Backup** | `ERR_STORAGE_QUOTA_EXCEEDED`, `ERR_BACKUP_INVALID_JSON`, `ERR_BACKUP_UNSUPPORTED_SCHEMA`, `ERR_BACKUP_PARTIAL_RELINK`, `ERR_DB_MIGRATION_FAILED` | Transaktionaler Rollback (niemals halben Import anwenden) | Nicht sichtbar (Elternbereich) | Präziser Schema-Fehler oder geführter 3-Stufen-Re-Linking-Assistent |
| **Konfiguration** | `ERR_CONFIG_SCHEMA_INVALID`, `ERR_CONFIG_VALUE_OUT_OF_RANGE`, `ERR_PARENTAL_GATE_FAILED` | Sicherer Fallback auf Code-Default + Eintrag im Diagnoselog | Bei Fehlversuch zurück zur Kinder-Ansicht | Warnbanner + 1-Tap „Auf Standard zurücksetzen“ |

Beide Apps führen ein datensparsames, ringpufferbegrenztes **Diagnoselog** (letzte 500 Ereignisse, exportierbar im Erweiterten Modus) — strikt ohne Dateiinhalte, Passwörter oder Zahlungsdaten.

---

## 10. Test- und Qualitätssicherungs-Spezifikation

### 10.1 Verbindliche Abdeckungsziele & Test-Stacks
- **Domänenkern (beide Apps):** Mindestens **90 % Line- und Branch-Coverage** (`NfcTagNormalizer`, `DebounceStateMachine`, `ActionRouter`, `YouTubeUrlParser`, `ConfigMerger`, `BackupValidator`, `RelinkEngine`, `ParentalGateLogic`, `ErrorMapper`).
- **Datenschicht & Migrationen:** 100 % Abdeckung für CRUD, Import-Konfliktlösung, Rollback und sämtliche Room-Migrationen.
- **App 1 Stack (`tagplay-web`):** Vitest + `fake-indexeddb`, Testing Library, Playwright (E2E inkl. mobilem Viewport), `tsc --noEmit`, ESLint, Prettier.
- **App 2 Stack (`tagplay-android`):** JUnit / `kotlin.test`, `kotlinx-coroutines-test`, Turbine (`StateFlow`), MockK, Robolectric, Room `MigrationTestHelper`, Jetpack Compose UI Testing (inkl. Prüfung von Touch-Targets mind. 64 dp im Simple Mode), `ktlintCheck`, `detekt`, Android `lintDebug`, R8-Release-Build-Check.

### 10.2 Verbindliche Pflicht-Testfälle (Shared Fixture Matrix)
1. **UID-Normalisierung:** NTAG 7-Byte (Bindestrich/Doppelpunkt/Kleinbuchstaben), ISO-15693-`NfcV` LSB-zu-MSB (`E7210135320304E0` -> `uid:E0040332350121E7`), MIFARE 4-Byte, leere/invalide Eingaben.
2. **EMV-Schutz:** 4-Byte-UID mit Präfix `08` -> `ERR_NFC_RANDOM_UID`; 7-Byte-UID mit Präfix `08` -> gültig.
3. **Debounce & Same-Tag-Policy:** Mehrfach-Scan innerhalb `debounceMs` unterdrückt; nach Ablauf korrektes Verhalten für `ignore`, `toggle_pause`, `restart`; anderer Tag startet ohne Verzögerung.
4. **URL-Parsing:** Alle YouTube-/YT-Music-Formate (`watch?v=`, `youtu.be/`, `/shorts/`, `music.youtube.com`, `playlist?list=`, kombiniertes `v=` + `list=`), Entfernen von `?si=` unter Erhalt von `&t=` und `&list=`, Ablehnung unsicherer Schemata (`javascript:`, `file:`).
5. **Konfigurations-Merge:** Korrekte Priorität `app.defaults.json` < `env.*.json` < GUI-Overrides; Fallback bei fehlerhaften Werten; partieller und vollständiger Reset.
6. **JSON-v1-Roundtrip & Re-Linking:** Echter Export aus App 1 importiert verlustfrei in App 2; 3-Stufen-Re-Linking; atomarer Rollback bei defektem JSON.
7. **Kindermodus & Parental Gate:** Simple Mode blockiert Bearbeiten/Löschen/Settings und externe Links; falsches Parental Gate blockt; korrektes Gate oder Admin-Tag entsperrt.
8. **Physisches Hardware-Testkit (Endabnahme):** (1) Leerer NTAG215, (2) NTAG215 mit NDEF-URL, (3) entsperrte Tonie-Figur + gesperrte Tonie-Figur im Privacy Mode, (4) alte 13,56-MHz-Hotelkarte (MIFARE Classic/Ultralight), (5) abgelaufene kontaktlose Bankkarte (Random UID `08`).

---

## 11. Sequenzieller Implementierungs-Fahrplan für KI-Agenten

### 11.1 Agent Execution Protocol (verbindlich für jeden Task)
1. **Kontext laden:** `AGENTS.md`, `docs/PFLICHTENHEFT.md`, `schemas/`, `config/` und relevante ADRs lesen.
2. **Test-First:** Schnittstellen, Fehlertypen (`TagPlayError`) und Unit-Tests vor der Implementierung anlegen.
3. **Implementieren:** Modular, ohne hartcodierte Magiewerte (alle anpassbaren Parameter über `ConfigStore`).
4. **Verifizieren:** Vollständigen Check-Task (`npm run verify` bzw. `./gradlew syncSharedConfig ktlintCheck detekt lintDebug testDebugUnitTest assembleDebug`) ausführen — 0 Fehler, 0 Lint-Violations, 100 % grüne Tests.
5. **Alle 4 Dokumentationen synchronisieren:** Änderungen in `AGENTS.md`/`docs/ai-agents/`, `docs/user/`, `docs/project-management/` (WBS & Changelog) und `docs/architecture/` (inkl. ADRs) nachführen.

### 11.2 Phase 1 — Repository 1: `tagplay-web` (PWA-Prototyp)

| Task-ID | Aufgabe | Konkrete Liefergegenstände | Abnahme-Gate |
| :--- | :--- | :--- | :--- |
| **P1-01** | PWA-Grundgerüst & Config-Engine | Vite + TypeScript (`strict`) + Tailwind + `vite-plugin-pwa`, Build-Sync aus `config/`, `ConfigMerger` & reaktiver `ConfigStore` (IndexedDB-Overrides, Reset, Profil-Export/-Import) | Vitest mind. 95 % Coverage für Config-Merge; `tsc` & ESLint grün |
| **P1-02** | Domänenkern & Error-Handling | `NfcTagNormalizer`, `DebounceStateMachine`, `YouTubeUrlParser`, `TagAction`, `ActionExecutorRegistry`, `TagPlayError`, `Result`, `DiagnosticLogger` | Vitest gegen alle `test-fixtures/` (mind. 90 % Branch-Coverage) |
| **P1-03** | Dexie-Persistenz, Verlauf & JSON-v1-Backup | Dexie.js-DB (`mappings`, `history`, `media_handles`, `settings_overrides`), `storage.persist()`/`estimate()`, `BackupService` (Export/Import, Konfliktlösung, Rollback) | Vitest + `fake-indexeddb`: CRUD-, Konflikt- & Rollback-Tests grün |
| **P1-04** | Tag-Eingangs-Adapter | `TagInputSource`, `WebNfcAdapter` (`NDEFReader`, `AbortController`, `readingerror`), `TagSimulatorAdapter` (Drawer), `QrBarcodeAdapter` (`BarcodeDetector`) | Unit-Tests mit gemocktem `NDEFReader` (alle Error-Typen) & Simulator |
| **P1-05** | Lokale Medien (FSA + OPFS) & Media Session | Chrome 132+ `showDirectoryPicker({ mode: 'read' })` mit eigenem `relativePath`-Aufbau, Permission-State-Machine, OPFS-Cache, HTML5 Audio/Video + Resume + Media Session API | Unit-Tests für Pfadauflösung, Permission-Handling, `AbortError` & ObjectURL-Cleanup |
| **P1-06** | YouTube/YT-Music, Mod-Karten & Share Target | 1-Tap-Intent-Karte (`intent://` + Fallback), optionaler IFrame-Player (mind. 200 x 200 px), Sleep-Timer-/Pause-/Admin-Karten, `manifest.json` `share_target` + Service Worker | Unit-Tests für Intent-URIs, Sleep-Timer (inkl. `finishCurrentTrack`) & Share-Parsing |
| **P1-07** | UX 1: Einfacher Modus (Kindermodus) & Parental Gate | Kids-Layout (64–80 dp Touch-Targets, Single-Tap, Cover/Icon-First, Krabblermodus, sofortiges Feedback), konfigurierbares Parental Gate (Mathe, 3s-Halten, PIN, Admin-Tag) | Testing-Library- & Playwright-Tests für Sperre & Kinder-Bedienung |
| **P1-08** | UX 2: Erweiterter Modus, Settings-GUI & Hilfe | 4-Tab-Verwaltungs-GUI, Bibliothek mit Suche/Filter, Verlauf & Tag-Inspektor, vollständiges Settings-GUI mit Default-Markierung & Reset, Tonie-/NFC-Hilfe | Playwright-E2E: Simulation -> Zuordnung -> Wiedergabe -> Moduswechsel -> Settings -> Export -> Reset -> Import |
| **P1-09** | PWA-Abnahme, Realgerät-Check & Doku-Sync | Offline-Test, `adb reverse`-Test auf Chrome Android (NTAG, FSA, WebAPK), Aktualisierung aller 4 Dokus, Archivierung eines realen JSON-v1-Exports für Phase 2 | `npm run verify` 100 % grün; Abnahmeprotokoll erstellt |

### 11.3 Phase 2 — Repository 2: `tagplay-android` (Native Kotlin-App)

| Task-ID | Aufgabe | Konkrete Liefergegenstände | Abnahme-Gate |
| :--- | :--- | :--- | :--- |
| **P2-01** | Android-Gerüst, Gradle-CLI & Config-Sync | AGP 9.5 + Built-in Kotlin 2.4.20 + KSP2 + Compose BOM + Media3 1.12.0 + Room 2.8.5 + `kotlinx.serialization` 1.11.0 + `ktlint`/`detekt`; Gradle-Task `syncSharedConfig` | `./gradlew syncSharedConfig ktlintCheck detekt assembleDebug` in VS Code grün |
| **P2-02** | Kotlin-Domänenkern, Error-Modell & ConfigStore | `NfcTagNormalizer` (inkl. `NfcV`-LSB-Inversion), `DebounceStateMachine`, `TagAction` (`sealed`), `TagPlayError` (`sealed`), `YouTubeUrlParser`, `ConfigRepository` (Assets + DataStore) | JUnit/Turbine/MockK gegen dieselben `test-fixtures/` (mind. 90 % Coverage) |
| **P2-03** | Room-DB, Schema-Export & Backup/Re-Link-Engine | Room-Entities (`tag_mappings`, `scan_history`, `saf_roots`, `media_index`), `suspend`/Flow-DAOs, `schemas/` in Git, `BackupManager` (JSON v1) & 3-Stufen-`RelinkEngine` | `MigrationTestHelper` & Cross-App-Import-Test mit dem realen JSON-Export aus P1-09 |
| **P2-04** | Native NFC-Schicht (ReaderMode & Alias) | `ReaderModeController` (`onResume`/`onPause`), `TagRemovalMonitor` (API 37 `onTagLost` + API 30–36 Fallback), `<activity-alias>` + `nfc_tech_filter.xml`, Android 16/17 (`isTagIntentAllowed`, `DISPATCH_NFC_MESSAGE`), Debug-Simulator | Unit-/Robolectric-Tests für `IntentCompat`, Rotationsschutz, Alias-Toggle & `0x08`-Block |
| **P2-05** | SAF-Ordnerindexer (`DocumentsContract`) | `ACTION_OPEN_DOCUMENT_TREE` + `takePersistableUriPermission()`, rekursiver `DocumentsContract`-Indexer + eigene Sortierung, Grant-Limit-Überwachung (unter 512), Samsung-SAF-Handling | Unit-/Robolectric-Tests mit gemocktem `ContentResolver`-Cursor & `SecurityException` |
| **P2-06** | Jetpack Media3 Playback-Engine | `TagPlayPlaybackService` (`MediaSessionService`, `mediaPlayback`), `ExoPlayer` (Audio-Focus, `BecomingNoisy`, WakeLock), `MediaController`-Lifecycle, Hörspiel-Resume, Sleep-Timer, Volume-Cap, Video-PiP | Unit-/Turbine-Tests für Playback-State, Resume, Sleep-Timer & Fehlerpfade |
| **P2-07** | YouTube/YT-Music-Intents, oEmbed & Share Target | `<queries>`, `YouTubeIntentDispatcher` (`&playnext=1`, Browser-Fallback), `OEmbedClient` (`music.youtube.com`-Rewrite + `maxresdefault.jpg`), `ACTION_SEND`-Receiver inkl. `EXTRA_STREAM`-Indexabgleich | Unit-Tests mit Mock-HTTP (200/400/401/404/Timeout), Intent-Check & `EXTRA_STREAM`-Fallback |
| **P2-08** | Compose-UI 1: Theme-Engine, Einfacher Modus & Parental Gate | Dynamische Tokens aus `ui.themes.json`, Material 3, Simple/Kids-Mode (mind. 64–80 dp Touch-Targets, Single-Tap, Cover-Kacheln, Krabblermodus), Parental Gate, optionales `startLockTask()` | Compose UI-Tests für Touch-Target-Größen, Parental-Gate-Sperre & Moduswechsel |
| **P2-09** | Compose-UI 2: Erweiterter Modus, Media3-UI & Settings | 4-Tab-UI, `media3-ui-compose-material3` `MiniController` & `Player`, Bibliothek, Verlauf, Tag-Inspektor, Re-Link-Assistent, vollständiges Settings-GUI (inkl. Reset & Profil-Export), Hilfe | Compose UI-Tests für Anlern-Flow, Suche/Filter, Live-Settings, Import-Dialog & Offline-Banner |
| **P2-10** | Hardware-Abnahme, CI/CD & Release 2026/2027 | GitHub Actions (Tests, Lint, R8-Release-APK mit Base64-Keystore), GitHub Releases / Obtainium, Limited-Distribution-Account-Checkliste, 5-Tag-Hardware-Abnahme, finaler Sync aller 4 Dokus | Signierte Release-APK erfolgreich auf Realgerät am 5-Tag-Kit abgenommen |

### 11.4 Phase 3 — Post-MVP Erweiterungen (architektonisch vorbereitet)
- **Smart-Home & Webhooks:** Home-Assistant-Trigger und HTTPS-Webhooks mit geschütztem lokalem Credential-Store und Ask-First-Bestätigung.
- **Multi-Aktions-Routinen:** Geordnete Aktionsketten pro Tag (z. B. Licht dimmen + Hörspiel starten + Sleep-Timer setzen).
- **Optionales NDEF-Schreiben:** Beschreiben leerer NTAG-Sticker mit eigener App-URI.
- **KMP-/iOS-Option:** Spätere Wiederverwendung des Kotlin-Domänenkerns und von Room 3.0 (`SQLiteDriver`) über Kotlin Multiplatform für iOS (Core NFC).

---

## 12. Anhang A: Projektnamen-Vorschläge & GitHub-Repository-Setup

### 12.1 Namensvorschläge

| Projektname | PWA-Projekt | Android-Projekt | Begründung |
| :--- | :--- | :--- | :--- |
| **TagPlay** *(Empfehlung)* | **TagPlay Web** | **TagPlay Android** | Verbindet „Tag“ (NFC-Chip/Figur/Karte) + „Play“ (Abspielen & Spielen). International verständlich, kurz, kindgerecht und offen für Musik, Videos & spätere Aktionen. |
| **TapPlay** | **TapPlay Web** | **TapPlay Android** | Fokus auf die Geste: „Tap“ (Anhalten/Antippen) + „Play“ (Starten). Sehr intuitiv für Kinder und Eltern. |
| **NFCPlay** | **NFCPlay Web** | **NFCPlay Android** | Maximal selbsterklärend auf den ersten Blick — jeder versteht sofort Technik und Zweck. |
| **TagBox** | **TagBox Web** | **TagBox Android** | Erinnert intuitiv an eine digitale Musik-/Hörspielbox, schließt aber Karten, Videos und Smart-Home-Tags nicht aus. |
| **KlangTag** | **KlangTag Web** | **KlangTag Android** | Sympathischer deutscher Name mit starkem Musik-/Hörspiel-Fokus. |

### 12.2 GitHub-Repository 1 (PWA-Prototyp)
- **Repository-Name:** `tagplay-web`
- **Projekttitel (README):** `TagPlay Web — Local-First NFC Media & Action Player (PWA Prototype)`
- **GitHub Description (Deutsch):**
  `Local-First NFC-Medien- & Aktions-Player als Progressive Web App (Prototyp). Verbindet NFC-Tags (Web NFC, Simulator & QR) mit lokalen Songs/Videos, YouTube & YouTube Music — mit Kindermodus, Elternsperre, Verlauf, Dual-Config und JSON-v1-Migration für die native Android-App.`
- **GitHub Description (Englisch):**
  `Local-first NFC media & action player PWA prototype for Chrome on Android. Trigger local audio/video, YouTube & YouTube Music via Web NFC, simulator or QR — featuring Kids Mode, Parental Gate, history, code+GUI settings, and JSON v1 backup migration to native Android.`
- **GitHub Topics:** `pwa`, `web-nfc`, `nfc`, `media-player`, `local-first`, `typescript`, `vite`, `indexeddb`, `kids-friendly`, `youtube-music`

### 12.3 GitHub-Repository 2 (Native Android-App in Kotlin)
- **Repository-Name:** `tagplay-android`
- **Projekttitel (README):** `TagPlay Android — Native Local-First NFC Media & Action Player (Kotlin)`
- **GitHub Description (Deutsch):**
  `Native Local-First Android-App (Kotlin, Jetpack Compose, Media3, Room) für passive 13,56-MHz-NFC-Tags (NTAG, Hotelkarten, entsperrte Tonie-Figuren). Spielt lokale Medien im Hintergrund & startet YouTube/YT Music direkt per Intent — mit Kindermodus, SAF-Ordnern, Dual-Config & JSON-v1-Import aus TagPlay Web.`
- **GitHub Description (Englisch):**
  `Native local-first Android NFC media & action player built with Kotlin, Jetpack Compose, Media3 & Room. Reads NDEF and non-NDEF 13.56 MHz tags (NTAG, hotel cards, unlocked Tonies) by UID to play local media or launch YouTube/YT Music — with Kids Mode, SAF folders & JSON v1 import.`
- **GitHub Topics:** `android`, `kotlin`, `jetpack-compose`, `nfc`, `media3`, `exoplayer`, `room-database`, `local-first`, `kids-mode`, `storage-access-framework`

*Hinweis beim Anlegen auf GitHub.com:* Beide Repositories ohne README, ohne `.gitignore` und ohne Lizenz anlegen, damit der lokale Erst-Commit des Setup-Skripts konfliktfrei gepusht werden kann.

---

## 13. Anhang B: Fertige LLM-Prompts für KI-Coding-Agenten in VS Code

### Prompt A — Start-Prompt für Repository 1 (`tagplay-web`)

```text
Du bist ein erfahrener Senior Frontend-Architekt, UX-Ingenieur und Test-Driven Developer. Deine Aufgabe ist die vollständige, fehlerfreie Umsetzung von „TagPlay Web“ (App 1: Umfassender Local-First PWA-Prototyp in TypeScript/Vite) direkt in diesem VS-Code-Projekt.

SCHRITT 1 — PFLICHTLEKTÜRE VOR DER ERSTEN CODEZEILE:
Lies zuerst vollständig:
1. `AGENTS.md`
2. `docs/PFLICHTENHEFT.md`
3. Alle JSON-Schemas in `schemas/` und alle Konfigurationsdateien in `config/`
4. Alle Test-Fixtures in `test-fixtures/`
5. Die Struktur in `docs/ai-agents/`, `docs/user/`, `docs/project-management/` und `docs/architecture/`

UNVERÄNDERLICHE LEITPLANKEN:
- Halte dich strikt an das kanonische JSON-v1-Schema (`schemas/backup.v1.schema.json`), die UID-Normalisierung (`uid:<UPPERCASE_HEX>`), das Fehlercode-Modell (`schemas/errors.v1.schema.json` mit typisiertem `Result<T, TagPlayError>`, keine stummen `catch {}`) und das Dual-Konfigurationssystem (`config/*.json` Code-Defaults + `env.*.json` + GUI-Overrides in IndexedDB mit Live-Update und Reset).
- Verbote: Niemals auf Bestands-Tags schreiben, niemals EMV-APDU-Kommandos senden, 4-Byte-UIDs mit Präfix `08` (Random UID) konsequent als `ERR_NFC_RANDOM_UID` ablehnen, keine versteckten YouTube-IFrames (< 200x200 px).
- UX-Anspruch: Entwickle sowohl den kindgerechten Einfachen Modus (64–80 dp Touch-Targets, Single-Tap, Cover/Icon-First, sofortiges multimodales Feedback, Krabblermodus, konfigurierbares Parental Gate) als auch den Erweiterten Verwaltungs-Modus sauber und intuitiv.
- Qualität: Test-First-Ansatz, >= 90 % Line- und Branch-Coverage im Domänenkern (Vitest + `fake-indexeddb`, Testing Library, Playwright), `tsc --noEmit` (strict), ESLint und Prettier müssen 100 % fehlerfrei sein.
- 4-Säulen-Dokumentationspflicht: Aktualisiere nach JEDEM abgeschlossenen Task alle betroffenen Dokumente in:
  (1) `AGENTS.md` / `docs/ai-agents/` (KI-Agenten),
  (2) `docs/user/` (Endnutzer nach Diátaxis),
  (3) `docs/project-management/` (WBS-Status & Changelog),
  (4) `docs/architecture/` (arc42 & ADRs).

VORGEHEN:
Arbeite die Tasks aus `docs/PFLICHTENHEFT.md` (Phase 1: P1-01 bis P1-09) strikt sequenziell ab.
Beginne JETZT ausschließlich mit Task **P1-01** (PWA-Projektgerüst, Build-Sync aus `config/`, typisierte Config-Engine inkl. Merge-Hierarchie, Reset & Unit-Tests).
Erstelle zuerst deinen kurzen Umsetzungsplan für P1-01, schreibe danach Tests + Implementierung, führe alle Prüfungen (Typecheck, Lint, Unit-Tests, Build) aus, aktualisiere die 4 Dokumentationen und präsentiere mir erst danach die vollständige Abnahme-Zusammenfassung für P1-01. Starte NICHT eigenmächtig mit P1-02, bevor P1-01 zu 100 % grün ist.
```

### Prompt B — Start-Prompt für Repository 2 (`tagplay-android`)

```text
Du bist ein erfahrener Senior Android-Architekt (Kotlin, Jetpack Compose, Media3, Room, Android NFC SDK) und Test-Driven Developer. Deine Aufgabe ist die vollständige, fehlerfreie Umsetzung von „TagPlay Android“ (App 2: Produktive native Local-First Android-App in Kotlin) in diesem VS-Code-Projekt mit Gradle-CLI als verbindlicher Build- und Prüf-Autorität.

SCHRITT 1 — PFLICHTLEKTÜRE VOR DER ERSTEN CODEZEILE:
Lies zuerst vollständig:
1. `AGENTS.md`
2. `docs/PFLICHTENHEFT.md`
3. Alle JSON-Schemas in `schemas/` und alle Konfigurationsdateien in `config/`
4. Alle Test-Fixtures in `test-fixtures/`
5. Die bestehenden Dokumente in `docs/ai-agents/`, `docs/user/`, `docs/project-management/` und `docs/architecture/`

UNVERÄNDERLICHE LEITPLANKEN:
- Moderner Android-Stack (Stand 2026): AGP 9.5.x mit Built-in Kotlin (kein separates `kotlin-android`-Plugin), Kotlin 2.4.20+, KSP2, Jetpack Compose / Material 3 (kein Material 2), Jetpack Media3 1.12.0 (`MediaSessionService`, `ExoPlayer`, `media3-ui-compose-material3`), Room 2.8.5 mit Room Gradle Plugin (`schemas/` in Git, ausschließlich `suspend`/Flow-DAOs für spätere Room-3-Kompatibilität), `kotlinx-serialization-json`, Jetpack DataStore.
- NFC-Regeln: `enableReaderMode()` in `onResume()`/`onPause()`, bei `android.nfc.tech.NfcV` (ISO 15693 / Tonies) `tag.id` zwingend von LSB-first auf MSB-first umkehren (`reversedArray()`), 4-Byte-UID mit Präfix `08` als `ERR_NFC_RANDOM_UID` blockieren, niemals EMV-APDUs senden, Hintergrundstart über abschaltbaren `<activity-alias>` (`ACTION_TECH_DISCOVERED` mit vier getrennten `<tech-list>`-ODER-Blöcken) inkl. Android-16 (`isTagIntentAllowed`) und Android-17 (`DISPATCH_NFC_MESSAGE`).
- Speicher & Medien: Ordner-First-SAF (`ACTION_OPEN_DOCUMENT_TREE`) zur Vermeidung des 512-Grant-Limits, schnelle rekursive Indexierung direkt über `DocumentsContract` (kein langsames `DocumentFile`), kein `READ_EXTERNAL_STORAGE`/`MANAGE_EXTERNAL_STORAGE`/`QUERY_ALL_PACKAGES`, kein `fallbackToDestructiveMigration()`, vollständige JSON-v1-Import-Kompatibilität inkl. 3-Stufen-Re-Linking aus `tagplay-web`.
- UX & Config: Identisches Dual-Konfigurationssystem (`config/*.json` via Gradle-Task in `assets/config/` + DataStore-Overrides im GUI) und Dual-UX (Einfacher Kindermodus mit >= 64–80 dp Touch-Targets, Parental Gate, Krabblermodus, optionalem `startLockTask()` vs. Erweiterter Modus).
- Qualität & Error-Handling: Typisiertes `Result<T, TagPlayError>`, keine ungefangenen Exceptions, >= 90 % Coverage im Domänenkern (JUnit, Coroutines-Test, Turbine, MockK, Robolectric, Room `MigrationTestHelper`, Compose UI-Tests), `ktlintCheck`, `detekt` und `lintDebug` fehlerfrei.
- 4-Säulen-Dokumentationspflicht: Nach JEDEM Task sind `AGENTS.md`/`docs/ai-agents/`, `docs/user/`, `docs/project-management/` und `docs/architecture/` synchron zu halten.

VORGEHEN:
Arbeite die Tasks aus `docs/PFLICHTENHEFT.md` (Phase 2: P2-01 bis P2-10) strikt der Reihe nach ab.
Beginne JETZT ausschließlich mit Task **P2-01** (Android-Gradle-Projektgerüst mit Version Catalog `gradle/libs.versions.toml`, AGP 9.5 Built-in Kotlin, KSP2, `ktlint`, `detekt` und Gradle-Task `syncSharedConfig` von `config/` nach `app/src/main/assets/config/`).
Führe nach der Umsetzung `./gradlew syncSharedConfig ktlintCheck detekt assembleDebug` im Terminal aus, aktualisiere alle 4 Dokumentationen und liefere mir eine vollständige Abnahme-Übersicht für P2-01, bevor P2-02 startet.
```

### Prompt C — Wiederverwendbarer Folge-Prompt für jeden weiteren Task (`P1-02`, `P2-02`, ...)

```text
Der vorherige Task ist abgenommen. Fahre nun ausschließlich mit dem nächsten Task **[TASK-ID, z. B. P1-02]** gemäß `docs/PFLICHTENHEFT.md` und `AGENTS.md` fort.
Halte das strikte Protokoll ein:
1. Relevante Dateien, Schemas, Configs und bestehende Tests lesen.
2. Zuerst Schnittstellen, Fehlertypen (`TagPlayError`) und Unit-Tests schreiben (Test-First).
3. Sauber und konfigurierbar implementieren (keine hartcodierten Werte).
4. Alle Prüfungen (`check-all` / Unit-Tests / Lint / Build) ausführen — 0 Fehler.
5. Alle 4 Dokumentationsbereiche (KI-Agenten, User, Projektleitung, Architektur inkl. WBS-Status & Changelog) aktualisieren und mir am Ende das Prüfergebnis zusammenfassen.
```

---

## 14. Anhang C: Windows-PowerShell-Skript zur automatischen Projekterstellung

Speichere den folgenden Code als **`setup-tagplay.ps1`** und führe ihn in PowerShell aus:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-tagplay.ps1
```

````powershell
<#
.SYNOPSIS
    Erstellt den lokalen Workspace fuer beide TagPlay-Projekte (tagplay-web & tagplay-android)
    inklusive Pflichtenheft (MD), allen 4 Dokumentations-Straengen, JSON-Schemas,
    Code-Settingdateien, Shared Test-Fixtures, VS-Code-Konfiguration und Git-Initialisierung.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\setup-tagplay.ps1
    powershell -ExecutionPolicy Bypass -File .\setup-tagplay.ps1 -RootDir "C:\Dev\TagPlay" -PwaRepoName "tapplay-web" -AndroidRepoName "tapplay-android"
#>

param(
    [string]$RootDir = ".\TagPlay-Workspace",
    [string]$PwaRepoName = "tagplay-web",
    [string]$AndroidRepoName = "tagplay-android",
    [switch]$SkipGitInit
)

$ErrorActionPreference = "Stop"

$ResolvedRoot = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($RootDir)
$PwaDir = Join-Path $ResolvedRoot $PwaRepoName
$AndroidDir = Join-Path $ResolvedRoot $AndroidRepoName
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Ensure-Dir {
    param([string]$Path)
    if (-not (Test-Path -LiteralPath $Path)) {
        New-Item -ItemType Directory -Path $Path -Force | Out-Null
    }
}

function Write-Utf8File {
    param(
        [string]$Path,
        [string]$Content
    )
    $parent = Split-Path -Path $Path -Parent
    if ($parent) { Ensure-Dir $parent }
    $normalized = $Content.Replace("`r`n", "`n")
    [System.IO.File]::WriteAllText($Path, $normalized, $Utf8NoBom)
}

Write-Host "=== TagPlay Projekt-Scaffolding startet ===" -ForegroundColor Cyan
Write-Host "Zielverzeichnis: $ResolvedRoot"
Write-Host "Repo 1 (PWA):    $PwaRepoName"
Write-Host "Repo 2 (Kotlin): $AndroidRepoName"

Ensure-Dir $ResolvedRoot
Ensure-Dir $PwaDir
Ensure-Dir $AndroidDir

# ==============================================================================
# 1. GEMEINSAME VERTRAGSDATEIEN (Schemas, Config-Dateien, Fixtures, Pflichtenheft)
# ==============================================================================

$PflichtenheftMd = @'
# Master-Pflichtenheft & Implementierungsspezifikation: TagPlay

- **Projektfamilie:** TagPlay (Local-First NFC-Medien- und Aktions-Player)
- **Repository 1 (App 1):** `tagplay-web` — Umfassender PWA-Prototyp (TypeScript / Vite)
- **Repository 2 (App 2):** `tagplay-android` — Produktive native Android-App (Kotlin / Compose / Media3 / Room)
- **Entwicklungsumgebung:** Visual Studio Code (VS Code)
- **Stand:** November 2026

## 1. Projektziel & unveränderliche Leitplanken
**TagPlay** verwandelt passive 13,56-MHz-NFC-Objekte (NTAG-Sticker, entsperrte Tonie-Figuren, alte Hotelkarten, Zutrittskarten) rein lesend anhand ihrer Hardware-UID in Auslöser für lokale Audios/Ordner/Videos, YouTube, YouTube Music, Modifikationskarten und spätere Webhooks — vollständig Local-First ohne Cloud-Zwang.

### Harte Verbote (Guardrails)
1. Niemals EMV-Kreditkarten-PANs auslesen oder EMV-APDUs (`SELECT PPSE`, `GPO`, `READ RECORD`) senden (ATC-Sperrrisiko bei 65.535, DSGVO, PCI-DSS). 4-Byte-UIDs mit Präfix `08` strikt als `ERR_NFC_RANDOM_UID` blockieren.
2. Niemals auf Bestands-Tags (Tonies, Hotelkarten, Fremdkarten) schreiben.
3. Keine Umgehung von YouTube-Richtlinien (Embed mind. 200x200 px, keine Audio/Video-Trennung).
4. Kein `fallbackToDestructiveMigration()` in Produktion; kein `READ_EXTERNAL_STORAGE` / `MANAGE_EXTERNAL_STORAGE` / `QUERY_ALL_PACKAGES`.
5. Keine stummen `catch {}` und kein ungetesteter Produktivcode.

## 2. Shared Core Contract
- **UID-Normalisierung (`tagKey`):** `NfcV` (ISO 15693 / Tonies) in Android byteweise invertieren (`reversedArray()` -> MSB-first `E00403...`); Trennzeichen entfernen; Großbuchstaben; Präfix `uid:`.
- **Polymorphe Aktionen (`TagAction`):** `local_audio`, `local_video`, `local_folder_playlist`, `youtube_video`, `youtube_music_track`, `youtube_playlist`, `modifier_sleep_timer`, `modifier_playback_control`, `modifier_admin_mode`, `webhook_http` (v2-ready).
- **Migration PWA -> Android:** JSON-Schema v1 + automatisches 3-Stufen-Re-Linking (`relativePath` -> `fileName` + `fileSizeBytes` -> Re-Link-Assistent).

## 3. Dual-Konfiguration (Code + GUI) & Dual-UX (Simple/Kids + Advanced)
- **Merge-Priorität:** `config/*.json` < `config/env.*.json` < GUI-Overrides (IndexedDB / Jetpack DataStore) mit Live-Update, Markierung geänderter Werte und Reset.
- **Einfacher Modus (Kindermodus):** Touch-Targets 64–80 dp, Abstand 16 dp, Cover/Icon-First, Single-Tap, sofortiges Feedback, Krabblermodus, Volume-Cap, konfigurierbares Parental Gate (Mathe / 3s-Halten / PIN / Admin-Tag), optionales `startLockTask()` in App 2.
- **Erweiterter Modus:** 4 Tabs (Start & Scan, Bibliothek, Verlauf & Tag-Inspektor, Einstellungen & Backup).

## 4. Qualität, Tests & 4-Säulen-Dokumentation
- **Coverage:** Mindestens 90 % Line- und Branch-Coverage im Domänenkern; 100 % für CRUD, Import-Rollback & Room-Migrationen.
- **Error-Handling:** Typisiertes `Result<T, TagPlayError>` aus `schemas/errors.v1.schema.json` + Ringpuffer-Diagnoselog (500 Einträge).
- **4 Dokumentationen (nach jedem Task synchron halten):** `AGENTS.md`/`docs/ai-agents/`, `docs/user/` (Diátaxis), `docs/project-management/` (WBS/Risiken/Abnahme), `docs/architecture/` (arc42/ADRs).

## 5. Sequenzieller Aufgabenplan
- **Phase 1 (`tagplay-web`):** P1-01 bis P1-09 (Gerüst & Config -> Domäne & Errors -> Dexie & Backup -> Web NFC/Simulator/QR -> FSA/OPFS & Media Session -> YouTube/Mod-Cards/Share -> Kids Mode & Parental Gate -> Advanced Mode & Settings -> Realgerät-Abnahme & JSON-Export).
- **Phase 2 (`tagplay-android`):** P2-01 bis P2-10 (AGP 9.5/Kotlin/Config-Sync -> Kotlin-Domäne & DataStore -> Room & RelinkEngine -> Native NFC ReaderMode/Alias/Android 16+17 -> SAF `DocumentsContract` -> Media3 `MediaSessionService` -> YouTube/oEmbed/Share -> Compose Simple Mode -> Compose Advanced Mode -> CI/CD R8-APK & 5-Tag-Abnahme).
'@

$AppDefaultsJson = @'
{
  "schemaVersion": 1,
  "ui": {
    "mode": "advanced",
    "theme": "system",
    "animationsEnabled": true,
    "simple": {
      "buttonSizeScale": 1.2,
      "minTouchTargetDp": 72,
      "buttonGapDp": 16,
      "gridColumns": 2,
      "showTrackTitles": false,
      "showCoverArt": true
    }
  },
  "kids": {
    "parentalGateType": "math_challenge",
    "pinHash": null,
    "blockExternalLinks": true,
    "allowQuickTilesWithoutTag": true,
    "lockButtonsMode": false,
    "maxVolumePercent": 75,
    "enableScreenPinningPrompt": false
  },
  "nfc": {
    "debounceMs": 2000,
    "sameTagPolicy": "toggle_pause",
    "pauseOnTagRemoved": false,
    "presenceCheckDelayMs": 300,
    "suppressPlatformSound": true,
    "backgroundLaunchAliasEnabled": true,
    "vibrateOnScan": true,
    "feedbackSoundProfile": "gentle",
    "rejectRandomUid08": true
  },
  "media": {
    "resumePlaybackDefault": true,
    "resumeSaveIntervalSec": 10,
    "seekStepSeconds": 15,
    "pauseOnHeadsetUnplug": true,
    "defaultSleepTimerMin": 30,
    "sleepTimerFinishTrack": true,
    "youtubeOpenMode": "native_app",
    "fetchOEmbedMetadata": true
  },
  "storage": {
    "historyMaxEntries": 500,
    "recordUnknownTagsInHistory": true,
    "backupReminderDays": 30,
    "autoRelinkStrategy": "strict_then_size",
    "pwaOpfsCacheLimitMb": 250
  },
  "debug": {
    "logLevel": "warn",
    "showTagInspector": true
  }
}
'@

$UiThemesJson = @'
{
  "schemaVersion": 1,
  "themes": {
    "light": {
      "primary": "#1A73E8",
      "background": "#FFFFFF",
      "surface": "#F8F9FA",
      "textPrimary": "#1B1C1D",
      "textSecondary": "#575B5F",
      "success": "#137333",
      "warning": "#B06000",
      "error": "#C5221F"
    },
    "dark": {
      "primary": "#8AB4F8",
      "background": "#141414",
      "surface": "#1E1F20",
      "textPrimary": "#FFFFFF",
      "textSecondary": "#A2A9B0",
      "success": "#81C995",
      "warning": "#FCC934",
      "error": "#F28B82"
    },
    "kids_vibrant": {
      "primary": "#FF6D00",
      "background": "#FFFDF7",
      "surface": "#FFF3E0",
      "textPrimary": "#1F2937",
      "textSecondary": "#4B5563",
      "success": "#16A34A",
      "warning": "#D97706",
      "error": "#DC2626",
      "tilePalette": ["#3B82F6", "#10B981", "#F59E0B", "#EC4899", "#8B5CF6", "#06B6D4"]
    },
    "high_contrast": {
      "primary": "#0000FF",
      "background": "#FFFFFF",
      "surface": "#F0F0F0",
      "textPrimary": "#000000",
      "textSecondary": "#111111",
      "success": "#006600",
      "warning": "#994C00",
      "error": "#B30000"
    }
  },
  "layout": {
    "simpleModeMinTouchTargetDp": 72,
    "simpleModeMinGapDp": 16,
    "advancedModeMinTouchTargetDp": 48,
    "borderRadiusSimpleDp": 20,
    "borderRadiusAdvancedDp": 12
  }
}
'@

$FeaturesFlagsJson = @'
{
  "schemaVersion": 1,
  "enableTagSimulator": false,
  "enableQrFallback": true,
  "enableModificationCards": true,
  "enableAdminTag": true,
  "enableWebhooks": false,
  "enableEmbeddedYouTubePlayer": false,
  "enableDiagnosticLogExport": true
}
'@

$NfcProfilesJson = @'
{
  "schemaVersion": 1,
  "randomUidByteLength": 4,
  "randomUidPrefixHex": "08",
  "iso15693ReverseByteOrderOnAndroid": true,
  "tonieSlixLPrefixHex": "E00403",
  "allowedUrlSchemes": ["https", "vnd.youtube"],
  "debounceBoundsMs": {
    "min": 500,
    "max": 5000,
    "default": 2000
  }
}
'@

$EnvDevJson = @'
{
  "features": {
    "enableTagSimulator": true,
    "enableDiagnosticLogExport": true
  },
  "debug": {
    "logLevel": "debug",
    "showTagInspector": true
  }
}
'@

$EnvProdJson = @'
{
  "features": {
    "enableTagSimulator": false
  },
  "debug": {
    "logLevel": "warn"
  }
}
'@

$ErrorsSchemaJson = @'
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "TagPlay Error Codes v1",
  "type": "object",
  "required": ["code", "category", "recoverable", "userMessageKey"],
  "properties": {
    "code": {
      "type": "string",
      "enum": [
        "ERR_NFC_UNSUPPORTED",
        "ERR_NFC_DISABLED",
        "ERR_NFC_PERMISSION_DENIED",
        "ERR_NFC_NON_NDEF_WEB",
        "ERR_NFC_RANDOM_UID",
        "ERR_NFC_TAG_LOST",
        "ERR_NFC_INTENT_BLOCKED_OS",
        "ERR_MEDIA_FILE_NOT_FOUND",
        "ERR_MEDIA_PERMISSION_REVOKED",
        "ERR_MEDIA_SAF_GRANT_LIMIT",
        "ERR_MEDIA_SAMSUNG_EXT_STORAGE_BUG",
        "ERR_MEDIA_CODEC_UNSUPPORTED",
        "ERR_MEDIA_PICKER_ABORTED",
        "ERR_YT_APP_NOT_INSTALLED",
        "ERR_YT_OFFLINE",
        "ERR_YT_INVALID_URL",
        "ERR_YT_OEMBED_FAILED",
        "ERR_YT_BLOCKED_IN_KIDS_MODE",
        "ERR_STORAGE_QUOTA_EXCEEDED",
        "ERR_BACKUP_INVALID_JSON",
        "ERR_BACKUP_UNSUPPORTED_SCHEMA",
        "ERR_BACKUP_PARTIAL_RELINK",
        "ERR_DB_MIGRATION_FAILED",
        "ERR_CONFIG_SCHEMA_INVALID",
        "ERR_CONFIG_VALUE_OUT_OF_RANGE",
        "ERR_PARENTAL_GATE_FAILED"
      ]
    },
    "category": {
      "type": "string",
      "enum": ["nfc", "media", "youtube", "storage", "backup", "config", "security"]
    },
    "recoverable": { "type": "boolean" },
    "userMessageKey": { "type": "string" },
    "technicalDetail": { "type": ["string", "null"] }
  }
}
'@

$BackupSchemaJson = @'
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "TagPlay Backup Envelope v1",
  "type": "object",
  "required": ["schemaVersion", "exportedAt", "sourcePlatform", "appVersion", "mappings"],
  "properties": {
    "schemaVersion": { "const": 1 },
    "exportedAt": { "type": "string", "format": "date-time" },
    "sourcePlatform": { "type": "string", "enum": ["pwa", "android"] },
    "appVersion": { "type": "string" },
    "settingsOverrides": { "type": "object" },
    "mappings": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["id", "tagKey", "label", "action", "enabled", "createdAt", "updatedAt"],
        "properties": {
          "id": { "type": "string" },
          "tagKey": { "type": "string", "pattern": "^(uid:[0-9A-F]{8,20}|ndef:.+)$" },
          "label": { "type": "string", "minLength": 1 },
          "enabled": { "type": "boolean" },
          "action": {
            "type": "object",
            "required": ["type"],
            "properties": {
              "type": {
                "type": "string",
                "enum": [
                  "local_audio",
                  "local_video",
                  "local_folder_playlist",
                  "youtube_video",
                  "youtube_music_track",
                  "youtube_playlist",
                  "modifier_sleep_timer",
                  "modifier_playback_control",
                  "modifier_admin_mode",
                  "webhook_http"
                ]
              }
            }
          },
          "createdAt": { "type": "string", "format": "date-time" },
          "updatedAt": { "type": "string", "format": "date-time" }
        }
      }
    },
    "history": { "type": "array" }
  }
}
'@

$SettingsSchemaJson = @'
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "TagPlay Settings v1",
  "type": "object",
  "required": ["schemaVersion", "ui", "kids", "nfc", "media", "storage", "debug"],
  "properties": {
    "schemaVersion": { "const": 1 },
    "ui": {
      "type": "object",
      "required": ["mode", "theme", "animationsEnabled", "simple"],
      "properties": {
        "mode": { "enum": ["simple", "advanced"] },
        "theme": { "enum": ["system", "light", "dark", "kids_vibrant", "high_contrast"] },
        "animationsEnabled": { "type": "boolean" }
      }
    },
    "kids": {
      "type": "object",
      "properties": {
        "parentalGateType": { "enum": ["none", "hold_3s", "math_challenge", "pin"] },
        "maxVolumePercent": { "type": "integer", "minimum": 10, "maximum": 100 }
      }
    },
    "nfc": {
      "type": "object",
      "properties": {
        "debounceMs": { "type": "integer", "minimum": 500, "maximum": 5000 },
        "sameTagPolicy": { "enum": ["ignore", "toggle_pause", "restart"] },
        "rejectRandomUid08": { "type": "boolean" }
      }
    },
    "media": { "type": "object" },
    "storage": {
      "type": "object",
      "properties": {
        "historyMaxEntries": { "type": "integer", "minimum": 50, "maximum": 2000 }
      }
    },
    "debug": {
      "type": "object",
      "properties": {
        "logLevel": { "enum": ["error", "warn", "info", "debug"] }
      }
    }
  }
}
'@

$NfcUidFixturesJson = @'
{
  "cases": [
    {
      "name": "NTAG215 hyphenated lowercase from Web NFC",
      "input": "04-85-c8-5a-40-2b-80",
      "techList": ["android.nfc.tech.NfcA", "android.nfc.tech.Ndef"],
      "isRawAndroidBytes": false,
      "expectedTagKey": "uid:0485C85A402B80",
      "expectedRandomUid": false,
      "expectedTechHint": "NFC_A_NTAG"
    },
    {
      "name": "Tonie ICODE SLIX-L raw Android NfcV LSB-first bytes",
      "input": "E7:21:01:35:32:03:04:E0",
      "techList": ["android.nfc.tech.NfcV"],
      "isRawAndroidBytes": true,
      "expectedTagKey": "uid:E0040332350121E7",
      "expectedRandomUid": false,
      "expectedTechHint": "ISO_15693_SLIX_L"
    },
    {
      "name": "Hotel MIFARE Classic 4-byte static UID",
      "input": "1a:2b:3c:4d",
      "techList": ["android.nfc.tech.NfcA", "android.nfc.tech.MifareClassic"],
      "isRawAndroidBytes": true,
      "expectedTagKey": "uid:1A2B3C4D",
      "expectedRandomUid": false,
      "expectedTechHint": "NFC_A_MIFARE_CLASSIC"
    },
    {
      "name": "EMV Credit Card 4-byte Random UID prefix 08 must be rejected",
      "input": "08:A1:B2:C3",
      "techList": ["android.nfc.tech.NfcA", "android.nfc.tech.IsoDep"],
      "isRawAndroidBytes": true,
      "expectedTagKey": "uid:08A1B2C3",
      "expectedRandomUid": true,
      "expectedError": "ERR_NFC_RANDOM_UID"
    },
    {
      "name": "7-byte UID starting with 08 must NOT be rejected as 4-byte random UID",
      "input": "08:11:22:33:44:55:66",
      "techList": ["android.nfc.tech.NfcA"],
      "isRawAndroidBytes": true,
      "expectedTagKey": "uid:08112233445566",
      "expectedRandomUid": false
    }
  ]
}
'@

$YouTubeFixturesJson = @'
{
  "cases": [
    {
      "name": "YouTube Music track with si tracking param",
      "input": "https://music.youtube.com/watch?v=dQw4w9WgXcQ&si=abc123XYZ",
      "expectedService": "youtube_music",
      "expectedVideoId": "dQw4w9WgXcQ",
      "expectedPlaylistId": null
    },
    {
      "name": "YouTube Music playlist",
      "input": "https://music.youtube.com/playlist?list=PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI&si=test",
      "expectedService": "youtube_music",
      "expectedVideoId": null,
      "expectedPlaylistId": "PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI"
    },
    {
      "name": "Short youtu.be link with start time and si param",
      "input": "https://youtu.be/dQw4w9WgXcQ?si=stripme&t=90",
      "expectedService": "youtube",
      "expectedVideoId": "dQw4w9WgXcQ",
      "expectedStartSeconds": 90
    },
    {
      "name": "Unsafe javascript URL must be rejected",
      "input": "javascript:alert(1)",
      "expectedError": "ERR_YT_INVALID_URL"
    }
  ]
}
'@

$EditorConfig = @'
root = true

[*]
charset = utf-8
end_of_line = lf
indent_style = space
indent_size = 2
insert_final_newline = true
trim_trailing_whitespace = true

[*.{kt,kts}]
indent_size = 4

[*.md]
trim_trailing_whitespace = false
'@

function Populate-SharedContractAndDocs {
    param(
        [string]$RepoPath,
        [string]$AppRole,
        [string]$PhaseLabel
    )

    Write-Utf8File (Join-Path $RepoPath "docs\PFLICHTENHEFT.md") $PflichtenheftMd
    Write-Utf8File (Join-Path $RepoPath "schemas\backup.v1.schema.json") $BackupSchemaJson
    Write-Utf8File (Join-Path $RepoPath "schemas\settings.v1.schema.json") $SettingsSchemaJson
    Write-Utf8File (Join-Path $RepoPath "schemas\errors.v1.schema.json") $ErrorsSchemaJson

    Write-Utf8File (Join-Path $RepoPath "config\app.defaults.json") $AppDefaultsJson
    Write-Utf8File (Join-Path $RepoPath "config\ui.themes.json") $UiThemesJson
    Write-Utf8File (Join-Path $RepoPath "config\features.flags.json") $FeaturesFlagsJson
    Write-Utf8File (Join-Path $RepoPath "config\nfc.profiles.json") $NfcProfilesJson
    Write-Utf8File (Join-Path $RepoPath "config\env.dev.json") $EnvDevJson
    Write-Utf8File (Join-Path $RepoPath "config\env.prod.json") $EnvProdJson

    Write-Utf8File (Join-Path $RepoPath "test-fixtures\nfc-uids.fixtures.json") $NfcUidFixturesJson
    Write-Utf8File (Join-Path $RepoPath "test-fixtures\youtube-urls.fixtures.json") $YouTubeFixturesJson
    Write-Utf8File (Join-Path $RepoPath ".editorconfig") $EditorConfig

    Write-Utf8File (Join-Path $RepoPath "docs\ai-agents\README.md") @"
# Dokumentation für KI-Agenten ($AppRole)

Ergänzt die Root-Datei ``AGENTS.md`` um Playbooks, Test-Checklisten und Fehlercode-Referenzen für $AppRole ($PhaseLabel).

## Verbindliche Arbeitsregeln
1. Vor jedem Task ``AGENTS.md``, ``docs/PFLICHTENHEFT.md``, ``schemas/`` und ``config/`` lesen.
2. Test-First arbeiten (mind. 90 % Coverage im Domänenkern).
3. Keine hartcodierten Magiewerte — alle anpassbaren Parameter kommen aus dem ``ConfigStore``.
4. Nach jedem Task alle 4 Dokumentationen synchronisieren.
"@

    Write-Utf8File (Join-Path $RepoPath "docs\user\README.md") @"
# Benutzerhandbuch ($AppRole)

Gegliedert nach Diátaxis für Eltern, Kinder und Alltagsnutzer:
- ``01-quickstart.md`` — Erste Schritte in 3 Minuten
- ``02-kindermodus-und-elternsperre.md`` — Einfacher Modus & Parental Gate
- ``03-nfc-tags-und-tonie-hilfe.md`` — Antennenposition, Hotelkarten, Tonie-Klopfmethode, Kreditkarten-Warnung
- ``04-medien-und-youtube.md`` — Lokale Ordner, Hintergrundwiedergabe & YouTube-Tarife
- ``05-backup-und-migration.md`` — JSON-v1-Export, Import & Gerätewechsel
- ``06-einstellungen-referenz.md`` — Alle GUI- und Projekt-Einstellungen
- ``07-fehlerbehebung-faq.md`` — Häufige Fragen & schnelle Hilfe
"@

    Write-Utf8File (Join-Path $RepoPath "docs\project-management\README.md") @"
# Projektleitungs-Dokumentation ($AppRole)

- ``01-projektcharta-und-scope.md`` — Ziele, Abgrenzung & Guardrails
- ``02-aufgabenplan-wbs.md`` — Laufender Task-Status ($PhaseLabel)
- ``03-risikoregister.md`` — Hardware-, Browser-, SAF- & Distributionsrisiken
- ``04-abnahmeprotokoll.md`` — Testnachweise & 5-Tag-Hardware-Abnahme
- ``05-changelog.md`` — Versionshistorie
"@

    Write-Utf8File (Join-Path $RepoPath "docs\project-management\03-risikoregister.md") @'
# Risikoregister

| Risiko | Auswirkung | Gegenmaßnahme |
| :--- | :--- | :--- |
| Tonie-Figuren im Privacy Mode unsichtbar | Hoch | Integrierte Hilfe zur Klopfmethode (unter 0,5 s) + Hinweis gegen Rückkontakt mit Stock-Toniebox |
| EMV-Kreditkarten mit Random UID (`08`) | Mittel | Automatische Erkennung & Ablehnung (`ERR_NFC_RANDOM_UID`); striktes Verbot von EMV-APDUs (ATC-Schutz) |
| Android SAF 512-Grant-Limit | Hoch | Ordner-First-Architektur (`ACTION_OPEN_DOCUMENT_TREE`) + `DocumentsContract`-Indexer |
| Android Developer Verification 2027 | Mittel | ADB für Entwicklung; kostenloser Limited Distribution Account (bis 20 Geräte, ohne Ausweis) für Familie |
'@

    Write-Utf8File (Join-Path $RepoPath "docs\architecture\README.md") @"
# Software-Architektur ($AppRole — arc42)

- ``01-arc42-overview.md`` — Qualitätsziele, Kontext & Randbedingungen
- ``02-bausteinsicht-c4.md`` — Komponenten- & Schichtendiagramme (Mermaid)
- ``03-daten-und-schema-architektur.md`` — JSON v1, Persistenz & 3-Stufen-Re-Linking
- ``04-konfigurations-architektur.md`` — Code-Defaults -> Env-Overrides -> GUI-Overrides
- ``05-error-handling-und-sicherheit.md`` — ``Result<T, TagPlayError>``, Datenschutz & Least Privilege
- ``adr/`` — Architecture Decision Records
"@

    Write-Utf8File (Join-Path $RepoPath "docs\architecture\adr\ADR-001-two-stage-and-shared-contract.md") @'
# ADR-001: Zweistufige Umsetzung (PWA -> Native Kotlin) mit geteiltem JSON-v1-Vertrag

- **Status:** Akzeptiert
- **Kontext:** Web NFC unterstützt ausschließlich NDEF-Tags im Vordergrund von Chrome Android, während Bestands-Tags (Hotelkarten, entsperrte Tonies) nativen Android-NFC-Zugriff erfordern.
- **Entscheidung:** Zwei eigenständige GitHub-Repositories (`tagplay-web` als umfassender PWA-Prototyp und `tagplay-android` als native Kotlin-App), gekoppelt über identische JSON-Schemas (`backup.v1`, `settings.v1`, `errors.v1`), identische UID-Normalisierung und 3-Stufen-Re-Linking lokaler Mediendateien.
'@
}

# ==============================================================================
# 2. REPOSITORY 1: tagplay-web (PWA-Prototyp)
# ==============================================================================

Write-Host "`n[1/2] Erstelle Repository 1: $PwaRepoName ..." -ForegroundColor Green

$PwaFolders = @(
    ".vscode", ".github\workflows", "schemas", "config", "test-fixtures",
    "docs\ai-agents", "docs\user", "docs\project-management", "docs\architecture\adr",
    "public\icons", "src\domain", "src\adapters", "src\storage",
    "src\ui\simple", "src\ui\advanced", "src\ui\shared",
    "tests\unit", "tests\integration", "tests\e2e"
)
foreach ($f in $PwaFolders) { Ensure-Dir (Join-Path $PwaDir $f) }

Populate-SharedContractAndDocs -RepoPath $PwaDir -AppRole "TagPlay Web (PWA-Prototyp)" -PhaseLabel "Phase 1: P1-01 bis P1-09"

Write-Utf8File (Join-Path $PwaDir "README.md") @"
# TagPlay Web — Local-First NFC Media & Action Player (PWA-Prototyp)

**TagPlay Web** ist der umfassende PWA-Prototyp (TypeScript / Vite) für Chrome auf Android und Desktop-Simulation. Er validiert das komplette UX-Konzept (inkl. Kindermodus & Parental Gate), das Dual-Konfigurationssystem (Code-Settingdateien + GUI), lokale Medienwiedergabe, Verlauf sowie das JSON-v1-Backup-Format für die Migration zu ``$AndroidRepoName``.

## Dokumentationen (4 getrennte Stränge)
- **Pflichtenheft:** [``docs/PFLICHTENHEFT.md``](docs/PFLICHTENHEFT.md)
- **Für KI-Agenten:** [``AGENTS.md``](AGENTS.md) & [``docs/ai-agents/README.md``](docs/ai-agents/README.md)
- **Für Endnutzer:** [``docs/user/README.md``](docs/user/README.md)
- **Für Projektleitung:** [``docs/project-management/README.md``](docs/project-management/README.md)
- **Für Software-Architekten:** [``docs/architecture/README.md``](docs/architecture/README.md)
"@

Write-Utf8File (Join-Path $PwaDir "AGENTS.md") @'
# AGENTS.md — TagPlay Web (PWA-Prototyp)

## Rolle & Ziel
Dieses Repository implementiert **App 1 (Phase 1: Tasks P1-01 bis P1-09)** gemäß `docs/PFLICHTENHEFT.md`.

## Befehle (ab P1-01 verfügbar)
- Typprüfung: `npm run typecheck`
- Lint & Format: `npm run lint` und `npm run format:check`
- Unit- & Integrationstests: `npm run test:unit`
- E2E-Tests: `npm run test:e2e`
- Gesamtprüfung: `npm run verify`

## Unveränderliche Regeln
1. TypeScript `strict: true` und `noUncheckedIndexedAccess: true`; kein `any`.
2. Alle Fehler typisiert über `Result<T, TagPlayError>` aus `schemas/errors.v1.schema.json` — keine stummen `catch {}`.
3. Alle konfigurierbaren Parameter stammen aus `ConfigStore` (`config/*.json` + `env.*.json` + IndexedDB-Overrides).
4. Chrome 132+ File System Access API nur mit `mode: 'read'` für Medienordner; `relativePath` rekursiv selbst bauen (nicht `resolve()`); bei `showSaveFilePicker()` zwingend `await writable.close()`.
5. Web NFC `readingerror` (Non-NDEF) freundlich abfangen; 4-Byte-Random-UIDs (`08`) blockieren; keine versteckten YouTube-Embeds (unter 200x200 px).
6. Nach jedem Task alle 4 Dokumentationen synchronisieren.
'@

Write-Utf8File (Join-Path $PwaDir "docs\project-management\02-aufgabenplan-wbs.md") @'
# Aufgabenplan (WBS) — Phase 1: TagPlay Web

| Task-ID | Aufgabe | Status | Abnahmekriterium |
| :--- | :--- | :--- | :--- |
| P1-01 | PWA-Projektgerüst (Vite/TS/Tailwind/PWA) & Config-Engine | Offen | Vitest >= 95 % Config-Merge, `tsc` & ESLint grün |
| P1-02 | Domänenkern, Error-Handling & DiagnosticLogger | Offen | Alle `test-fixtures/` bestanden, >= 90 % Coverage |
| P1-03 | Dexie-Persistenz, Verlauf & JSON-v1-Backup | Offen | `fake-indexeddb` CRUD-, Konflikt- & Rollback-Tests grün |
| P1-04 | Tag-Eingangs-Adapter (Web NFC, Simulator, QR) | Offen | Mock-Tests für alle `NDEFReader`-Fehlerpfade grün |
| P1-05 | Lokale Medien (FSA + OPFS) & Media Session API | Offen | Pfad-, Permission-, `AbortError`- & Cleanup-Tests grün |
| P1-06 | YouTube/YT-Music-Karte, Mod-Karten & Share Target | Offen | Intent-URI-, Sleep-Timer- & Share-Parsing-Tests grün |
| P1-07 | UX 1: Einfacher Modus (Kindermodus) & Parental Gate | Offen | Testing-Library- & Playwright-Tests grün |
| P1-08 | UX 2: Erweiterter 4-Tab-Modus, Settings-GUI & Hilfe | Offen | Vollständige Playwright-E2E-Suite grün |
| P1-09 | Realgerät-Check (`adb reverse`), Doku-Sync & JSON-Export | Offen | `npm run verify` 100 % grün, Abnahmeprotokoll erstellt |
'@

Write-Utf8File (Join-Path $PwaDir ".gitignore") @'
node_modules/
dist/
coverage/
playwright-report/
test-results/
.vite/
.env
.env.local
*.log
.DS_Store
Thumbs.db
'@

Write-Utf8File (Join-Path $PwaDir ".vscode\extensions.json") @'
{
  "recommendations": [
    "dbaeumer.vscode-eslint",
    "esbenp.prettier-vscode",
    "vitest.explorer",
    "ms-playwright.playwright",
    "bradlc.vscode-tailwindcss",
    "bierner.markdown-mermaid"
  ]
}
'@

Write-Utf8File (Join-Path $PwaDir ".vscode\settings.json") @'
{
  "editor.formatOnSave": true,
  "editor.defaultFormatter": "esbenp.prettier-vscode",
  "typescript.tsdk": "node_modules/typescript/lib",
  "json.schemas": [
    {
      "fileMatch": ["config/app.defaults.json"],
      "url": "./schemas/settings.v1.schema.json"
    }
  ]
}
'@

Write-Utf8File (Join-Path $PwaDir ".vscode\tasks.json") @'
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "pwa:verify-all",
      "type": "shell",
      "command": "npm run verify",
      "group": { "kind": "test", "isDefault": true }
    },
    {
      "label": "pwa:dev",
      "type": "shell",
      "command": "npm run dev"
    },
    {
      "label": "pwa:adb-reverse",
      "type": "shell",
      "command": "adb reverse tcp:5173 tcp:5173"
    }
  ]
}
'@

# ==============================================================================
# 3. REPOSITORY 2: tagplay-android (Native Kotlin Android-App)
# ==============================================================================

Write-Host "[2/2] Erstelle Repository 2: $AndroidRepoName ..." -ForegroundColor Green

$AndroidFolders = @(
    ".vscode", ".github\workflows", "schemas", "config", "test-fixtures",
    "docs\ai-agents", "docs\user", "docs\project-management", "docs\architecture\adr",
    "gradle", "app\schemas", "app\src\main\assets\config", "app\src\main\res\xml",
    "app\src\main\java\com\tagplay\domain",
    "app\src\main\java\com\tagplay\nfc",
    "app\src\main\java\com\tagplay\media",
    "app\src\main\java\com\tagplay\external",
    "app\src\main\java\com\tagplay\data",
    "app\src\main\java\com\tagplay\ui\theme",
    "app\src\main\java\com\tagplay\ui\simple",
    "app\src\main\java\com\tagplay\ui\advanced",
    "app\src\test\java\com\tagplay",
    "app\src\androidTest\java\com\tagplay"
)
foreach ($f in $AndroidFolders) { Ensure-Dir (Join-Path $AndroidDir $f) }

Populate-SharedContractAndDocs -RepoPath $AndroidDir -AppRole "TagPlay Android (Native Kotlin)" -PhaseLabel "Phase 2: P2-01 bis P2-10"

Write-Utf8File (Join-Path $AndroidDir "README.md") @"
# TagPlay Android — Native Local-First NFC Media & Action Player (Kotlin)

**TagPlay Android** ist die produktive native Android-App (Kotlin, Jetpack Compose, Jetpack Media3, Room, Android NFC SDK). Sie liest NDEF- und Non-NDEF-Bestands-Tags auf 13,56 MHz (NTAG, Hotelkarten, entsperrte Tonie-Figuren) rein lesend anhand der Hardware-UID, spielt lokale Medien im Hintergrund ab, startet YouTube & YouTube Music direkt per Intent und importiert JSON-v1-Backups aus ``$PwaRepoName`` verlustfrei.

## Dokumentationen (4 getrennte Stränge)
- **Pflichtenheft:** [``docs/PFLICHTENHEFT.md``](docs/PFLICHTENHEFT.md)
- **Für KI-Agenten:** [``AGENTS.md``](AGENTS.md) & [``docs/ai-agents/README.md``](docs/ai-agents/README.md)
- **Für Endnutzer:** [``docs/user/README.md``](docs/user/README.md)
- **Für Projektleitung:** [``docs/project-management/README.md``](docs/project-management/README.md)
- **Für Software-Architekten:** [``docs/architecture/README.md``](docs/architecture/README.md)
"@

Write-Utf8File (Join-Path $AndroidDir "AGENTS.md") @'
# AGENTS.md — TagPlay Android (Native Kotlin)

## Rolle & Ziel
Dieses Repository implementiert **App 2 (Phase 2: Tasks P2-01 bis P2-10)** gemäß `docs/PFLICHTENHEFT.md` in VS Code mit Gradle-CLI als verbindlicher Prüf-Autorität.

## Befehle (ab P2-01 verfügbar)
- Config-Sync & Build-Check: `./gradlew syncSharedConfig ktlintCheck detekt lintDebug testDebugUnitTest assembleDebug`
- Auf Gerät installieren: `./gradlew installDebug`
- Instrumentierte Tests (Room-Migrationen & Compose UI): `./gradlew connectedDebugAndroidTest`

## Unveränderliche Regeln
1. Stack: AGP 9.5.x mit Built-in Kotlin (kein separates `kotlin-android`-Plugin), Kotlin 2.4.20+, KSP2, Jetpack Compose / Material 3 (kein Material 2), Media3 1.12.0, Room 2.8.5 (nur `suspend`/Flow-DAOs, `schemas/` in Git, kein `fallbackToDestructiveMigration()`), `kotlinx.serialization`, Jetpack DataStore.
2. NFC: `enableReaderMode()` nur in `onResume()`/`onPause()`; `android.nfc.tech.NfcV` UID zwingend byteweise invertieren (`reversedArray()` -> MSB-first); 4-Byte-UID mit Präfix `08` als `ERR_NFC_RANDOM_UID` blockieren; niemals EMV-APDUs senden.
3. Hintergrundstart: Abschaltbarer `<activity-alias>` für `ACTION_TECH_DISCOVERED` mit vier getrennten `<tech-list>`-ODER-Blöcken, Android-16 `isTagIntentAllowed()` und Android-17 `DISPATCH_NFC_MESSAGE`.
4. SAF: Ordner-First (`ACTION_OPEN_DOCUMENT_TREE`), schnelle `DocumentsContract`-Abfragen statt `DocumentFile`, keine pauschalen Berechtigungen (`READ_EXTERNAL_STORAGE`/`MANAGE_EXTERNAL_STORAGE`/`QUERY_ALL_PACKAGES`).
5. Alle Fehler über `Result<T, TagPlayError>`, keine ungefangenen Exceptions, mind. 90 % Coverage im Domänenkern.
6. Nach jedem Task alle 4 Dokumentationen synchronisieren.
'@

Write-Utf8File (Join-Path $AndroidDir "docs\project-management\02-aufgabenplan-wbs.md") @'
# Aufgabenplan (WBS) — Phase 2: TagPlay Android

| Task-ID | Aufgabe | Status | Abnahmekriterium |
| :--- | :--- | :--- | :--- |
| P2-01 | Android-Gradle-Gerüst (AGP 9.5, Built-in Kotlin, KSP2, Catalog) & `syncSharedConfig` | Offen | `./gradlew syncSharedConfig ktlintCheck detekt assembleDebug` grün |
| P2-02 | Kotlin-Domänenkern (`NfcTagNormalizer` inkl. `NfcV`-Inversion, Debounce, `ConfigRepository`) | Offen | Alle `test-fixtures/` bestanden, >= 90 % Coverage |
| P2-03 | Room-DB, Schema-Export, `BackupManager` (JSON v1) & 3-Stufen-`RelinkEngine` | Offen | `MigrationTestHelper` & Cross-App-Import-Test grün |
| P2-04 | Native NFC-Schicht (`ReaderMode`, `TagRemovalMonitor`, Alias, Android 16/17, Simulator) | Offen | Unit-/Robolectric-Tests inkl. `08`-Block & Rotationsschutz grün |
| P2-05 | SAF-Ordnerindexer (`ACTION_OPEN_DOCUMENT_TREE`, `DocumentsContract`, unter 512 Guard) | Offen | Cursor-Mock- & `SecurityException`-Tests grün |
| P2-06 | Jetpack Media3 (`MediaSessionService`, `ExoPlayer`, Resume, Sleep-Timer, PiP) | Offen | Unit-/Turbine-Tests für Playback & Fehlerpfade grün |
| P2-07 | YouTube/YT-Music-Intents (`<queries>`), `OEmbedClient` & `ACTION_SEND` Share Target | Offen | Mock-HTTP- & `EXTRA_STREAM`-Tests grün |
| P2-08 | Compose-UI 1: Theme-Engine, Einfacher Kindermodus (>= 64–80 dp), Parental Gate, `startLockTask()` | Offen | Compose UI-Tests für Touch-Targets & Sperre grün |
| P2-09 | Compose-UI 2: Erweiterter 4-Tab-Modus, Media3-UI, Settings-GUI, Inspektor & Hilfe | Offen | Compose UI-Tests für Flows & Fehlerbanner grün |
| P2-10 | GitHub Actions (R8-APK), Obtainium/Limited-Distribution, 5-Tag-Abnahme & Doku-Sync | Offen | Signierte Release-APK auf Realgerät abgenommen |
'@

Write-Utf8File (Join-Path $AndroidDir "app\src\main\res\xml\nfc_tech_filter.xml") @'
<?xml version="1.0" encoding="utf-8"?>
<resources xmlns:xliff="urn:oasis:names:tc:xliff:document:1.2">
    <!-- Vier getrennte tech-list Bloecke = logisches ODER fuer alle 13,56-MHz-Basistechnologien -->
    <tech-list><tech>android.nfc.tech.NfcA</tech></tech-list>
    <tech-list><tech>android.nfc.tech.NfcB</tech></tech-list>
    <tech-list><tech>android.nfc.tech.NfcF</tech></tech-list>
    <tech-list><tech>android.nfc.tech.NfcV</tech></tech-list>
</resources>
'@

Write-Utf8File (Join-Path $AndroidDir ".gitignore") @'
.gradle/
build/
app/build/
local.properties
*.iml
.idea/
captures/
*.apk
*.aab
*.jks
*.keystore
keystore.properties
.DS_Store
Thumbs.db
'@

Write-Utf8File (Join-Path $AndroidDir ".vscode\extensions.json") @'
{
  "recommendations": [
    "jetbrains.kotlin-server",
    "vscjava.vscode-gradle",
    "redhat.vscode-xml",
    "bierner.markdown-mermaid"
  ]
}
'@

Write-Utf8File (Join-Path $AndroidDir ".vscode\settings.json") @'
{
  "editor.formatOnSave": true,
  "files.exclude": {
    "**/.gradle": true,
    "**/build": true
  },
  "json.schemas": [
    {
      "fileMatch": ["config/app.defaults.json"],
      "url": "./schemas/settings.v1.schema.json"
    }
  ]
}
'@

Write-Utf8File (Join-Path $AndroidDir ".vscode\tasks.json") @'
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "android:check-all",
      "type": "shell",
      "command": ".\\gradlew.bat syncSharedConfig ktlintCheck detekt lintDebug testDebugUnitTest assembleDebug",
      "group": { "kind": "test", "isDefault": true }
    },
    {
      "label": "android:install-debug",
      "type": "shell",
      "command": ".\\gradlew.bat installDebug"
    },
    {
      "label": "android:connected-tests",
      "type": "shell",
      "command": ".\\gradlew.bat connectedDebugAndroidTest"
    }
  ]
}
'@

# ==============================================================================
# 4. WORKSPACE-ROOT: Direkt zugaengliches Pflichtenheft + VS-Code-Workspace
# ==============================================================================

Write-Utf8File (Join-Path $ResolvedRoot "PFLICHTENHEFT_TAGPLAY.md") $PflichtenheftMd

$WorkspaceJson = @"
{
  "folders": [
    { "name": "1. TagPlay Web (PWA)", "path": "$PwaRepoName" },
    { "name": "2. TagPlay Android (Kotlin)", "path": "$AndroidRepoName" }
  ],
  "settings": {
    "files.eol": "\n"
  }
}
"@
Write-Utf8File (Join-Path $ResolvedRoot "TagPlay.code-workspace") $WorkspaceJson

# ==============================================================================
# 5. OPTIONAL: Git-Repositories lokal initialisieren
# ==============================================================================

if (-not $SkipGitInit) {
    $gitCmd = Get-Command git -ErrorAction SilentlyContinue
    if ($gitCmd) {
        foreach ($repo in @($PwaDir, $AndroidDir)) {
            if (-not (Test-Path (Join-Path $repo ".git"))) {
                Push-Location $repo
                try {
                    git init -b main | Out-Null
                    git add . | Out-Null
                    git commit -m "chore: initial TagPlay scaffold, shared v1 contract, configs and 4-pillar docs" | Out-Null
                    Write-Host "Git initialisiert & Erst-Commit erstellt in: $repo" -ForegroundColor Yellow
                } finally {
                    Pop-Location
                }
            }
        }
    } else {
        Write-Host "Hinweis: 'git' nicht im PATH gefunden — Git-Initialisierung uebersprungen." -ForegroundColor DarkYellow
    }
}

Write-Host "`n=== Fertig! ===" -ForegroundColor Cyan
Write-Host "Komplettes Pflichtenheft: $(Join-Path $ResolvedRoot 'PFLICHTENHEFT_TAGPLAY.md')"
Write-Host "VS-Code-Workspace:        $(Join-Path $ResolvedRoot 'TagPlay.code-workspace')"
Write-Host "`nNaechste Schritte:"
Write-Host "1. Auf GitHub.com die zwei leeren Repos '$PwaRepoName' und '$AndroidRepoName' anlegen."
Write-Host "2. Remote verknuepfen & pushen, z.B.:"
Write-Host "   cd `"$PwaDir`""
Write-Host "   git remote add origin https://github.com/<DEIN-USER>/$PwaRepoName.git"
Write-Host "   git push -u origin main"
Write-Host "3. Repo in VS Code oeffnen und Prompt A (fuer $PwaRepoName) bzw. spaeter Prompt B (fuer $AndroidRepoName) starten."
````
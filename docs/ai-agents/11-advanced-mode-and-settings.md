# Erweiterter Modus, Bibliothek, Verlauf und Settings-GUI (P1-08)

Leitfaden fuer KI-Agenten. Tests: library-domain, catalog, library-controller, library-ui (Bibliothek, Zuordnen, Verlauf), advanced-ui (Tabs, Zuletzt, Diagnose), settings-panel (Vitest) und tests/e2e/advanced-mode.spec.ts (Playwright).

## Aufbau des Erweiterten Modus (vier Tabs)
| Tab | Inhalt | Dateien |
| --- | --- | --- |
| Start & Scan | geteilter Link, Scan-Panel ("Jetzt zuordnen"), Simulator, "Zuletzt verwendet", Medien-Panel (nur Player: `part: 'player'`), Schlummer-Timer | scan-panel, recent-panel, media-panel |
| Bibliothek | Suche, Filter-Chips, Karten mit Abspielen/Bearbeiten/Neu verknuepfen/Loeschen | library-panel |
| Verlauf & Diagnose | Verlauf mit Status-Badges und Reparatur, Tag-Inspektor, Diagnoselog-Export, NFC-/Tonie-Hilfe | history-panel, diagnostics-panel |
| Einstellungen & Daten | Medienordner (`part: 'folders'`), Settings-GUI, Kindersicherung, Backup | media-panel, settings-panel, kids-settings-panel, backup-panel |

Das Medien-Panel wird in zwei Instanzen gerendert (`part: 'player'` im Start-Tab, `part: 'folders'` im Settings-Tab); beide teilen sich Controller und Player.

## Verdrahtung
Neue Panels und Controller werden in src/app/composition angeschlossen (nicht in main.ts). Reihenfolge in main.ts: Kontext -> Media/Input -> Actions -> Layout -> Library-Views -> Advanced-View -> Kids-View (die Kinderansicht merkt sich, wo das Video-Element liegt).

## Hinweise (Notices)
`createNoticeStack` (src/app/composition/notice-stack.ts) verbindet `BackupReminderController` (reine Regel in domain/backup/reminder.ts) und `MediaAccessMonitor` mit den Bannern aus ui/shared/notices.ts (gemeinsame Basis: ui/shared/banner.ts). Pruefungen laufen beim Start, bei Tabwechsel, wenn die Seite wieder sichtbar wird und nach einem Scan-Fehler ERR_MEDIA_PERMISSION_REVOKED. Berechtigungen duerfen nur innerhalb eines Klicks erneuert werden (`renewAll`).

## Cover und Titel
- Domaene: `domain/covers/cover.ts` (`parseCoverRef`: `cover:<id>` | `yt:<videoId>`, `validateCoverDataUri`, `fitWithin`, `pickCoverFileName`, `usedCoverIds`); `domain/youtube/oembed.ts`.
- Adapter: `adapters/image-resize.ts` (`resizeToCoverDataUri` mit austauschbarer `ImageEnv`, Qualitaet sinkt schrittweise bis <= 200.000 Zeichen), `adapters/oembed-client.ts` (Timeout, `credentials: omit`, `referrerPolicy: no-referrer`).
- App: `CoverService` (`addFromFile`, `resolve` mit Cache, `collectGarbage`), `MediaController.findCover` (nie ein Berechtigungsdialog), `createCoverStack` entscheidet beim Zuordnen ueber die Cover-Referenz.
- Regeln: Cover nur als jpeg/png/webp-Data-URI (kein SVG); `yt:`-Referenz wird immer gespeichert, angezeigt nur bei `pwa.covers.youtubeThumbnails && media.fetchOEmbedMetadata`; Backup-Feld `covers` ist eine optionale Erweiterung von JSON v1 (ungueltige Eintraege werden uebersprungen); nicht mehr genutzte Bilder raeumt `collectGarbage` nach jeder Bibliotheksaenderung auf.
- CSP: `img-src` erlaubt `data:`, `blob:` und `i.ytimg.com`; `connect-src` `www.youtube.com` (oEmbed).

## Bibliothek im Detail
- `sortLibrary` (domain/library/filter.ts) ist rein und aendert die Eingabe nie; Gleichstand faellt immer auf den Namen zurueck.
- Auswahlmodus: Auswahl lebt im Panel (`Set` von Ids), "Alle" waehlt alle Treffer der Suche (nicht nur die gezeichnete Seite); Sammelaktionen laufen ueber `LibraryController.setEnabledMany/removeMany` (alle Ids werden versucht, erster Fehler wird gemeldet, eine Benachrichtigung).
- Grosse Listen: statt Virtualisierung wird seitenweise gezeichnet (`pwa.library.pageSize`, IntersectionObserver laedt nach, Knopf als Rueckfall); Suche und Filter arbeiten weiter auf allen Mappings im Speicher.

## Bearbeiten-Modus und Neu zuordnen
- `ScanPipeline.setEditMode(on)` (nur Erweiterter Modus; `main.ts` schaltet ihn beim Wechsel in den Kindermodus aus): ein Scan liefert `{ kind: 'edit_requested', tag, mapping | null }`, fuehrt nichts aus, schreibt keinen Verlauf, ignoriert die Entprellung und pausiert beim `tag_lost` nicht. Random-UID-Karten werden weiter abgelehnt. `advanced-view.ts` oeffnet daraufhin `libraryViews.openAssign` (neuer Tag) bzw. `reprogram` (bekannter Tag).
- `openAssignDialog` hat drei Modi: `assign`, `relink` (nur Dateien/Ordner, Reparatur) und `reprogram` (alle Typen, zeigt "Bisher: ${actionSummary}", Namensfeld optional: leer = Name bleibt). `openAssign(tagKey, existing?, mode)` schliesst einen noch offenen Dialog zuerst (kein Stapeln beim Scannen mehrerer Tags). Bei `reprogram` ersetzt `library.relink` die Aktion, ein getippter anderer Name wird mit `library.edit` gesetzt.
- Bibliothek: Knopf "Neu zuordnen" (`deps.reprogram`, optional). Verlauf: `deps.assign`/`reprogram`/`findByTagKey` (optional) erzeugen "Zuordnen" bzw. "Neu zuordnen" je Eintrag (ein Scan aus der Vergangenheit kann inzwischen zugeordnet worden sein, daher Abfrage nach Tag-Schluessel).
- **Schritte:** Beide Dialoge sind nummeriert (`stepSection`): Bearbeiten = 1 Aktion, 2 Name/Aussehen, 3 Wiedergabe - erweitert; Zuordnen = 1 Aktion waehlen, 2 Name, 3 Wiedergabe - erweitert (beim Neu-Verknuepfen 1 und 2). `renderPlaybackOptions({ title })` bekommt den Titel mit Nummer vom Dialog; der Block ist ein `createDisclosure` (zu, solange nichts abweicht) mit Zusammenfassung, `helpField`-Feldern und "Alles auf Standard". Neue Felder werden als `OptionRow` ergaenzt (isDefault + summary). Ganz oben steht das Feld **Vorlage** (`playback-presets.ts`): `presetsFor(folder)`, `presetOptions(id, folder, current)` (setzt Wiederholen/Reihenfolge/Erneut scannen, behaelt "Beim Entfernen") und `matchPreset(options, folder)` (erkennt eine passende Kombination; sonst "custom", reine Standardwerte = "default"). Die Auswahl schreibt nur die Felder; jede weitere Aenderung berechnet die Vorlage neu. Neue Vorlage = Eintrag in `PRESETS` + `PLAYBACK_PRESET_IDS` + Texte `presets`/`presetNotes` (DE/EN) + Test. Der Block hat vier Felder: Wiederholen, Reihenfolge (nur Ordner), Erneut scannen (`next` nur bei Ordnern) und Beim Entfernen. Letzteres erscheint nur mit `GeneralPlayback.showRemove` (Einstellung `pwa.tagEditor.showRemoveBehavior`) oder wenn der Tag den Wert schon hat; ein versteckter Wert bleibt beim Speichern erhalten (`read()` gibt den Anfangswert zurueck). `GeneralPlayback` traegt ausserdem `rescan` (`nfc.sameTagPolicy`) und `pauseOnRemove` (`nfc.pauseOnTagRemoved`) fuer die "Standard (aktuell: ...)"-Texte; die Karten der Bibliothek zeigen Marken fuer alle vier Optionen.
- **Tag-Editor:** `library-panel.ts` `openEdit` zeigt Art/Ziel/Tag-Nummer und (nur mit `getGeneralPlayback`) den Block `renderPlaybackOptions` (`ui/advanced/playback-options.ts`, Texte `PLAY_OPTIONS_TEXT`); gesendet wird `playback` nur bei Aenderung, `LibraryController.edit` wendet es auf die **gespeicherte** Aktion an (Resume-Position bleibt). `openAssignDialog` nimmt `current` (Vorbelegung je Typ; Datei/Ordner bleiben ohne erneutes Lesen) und `getGeneralPlayback`; `youtubeUrlOf` baut den Link zurueck.
- Der Player zeigt "Wiederholen" und "Zufall" (`MediaPanelDeps.setPlayMode`, speichert `pwa.media.repeatMode`/`pwa.media.shuffle` ueber `configStore.setOverride`; der Zufall-Knopf ruft zusaetzlich `player.setShuffle`).

## Gemeinsame Bausteine fuer gefuehrte Oberflaechen (`ui/shared/help.ts`)
- `createHelpToggle(label, help)` liefert `{ button, panel, setOpen }`: das (i) kommt neben das Label, der Text darunter; kein Tooltip (Touch). `helpField(label, control, help?)` baut Label (per `for`/`id`), optional (i), Steuerelement und Hilfetext. `createDisclosure(title)` ist ein `<details>` mit Zusammenfassungszeile (`setSummary`) und Marke "N eigene" (`setCount`); `chipRow(texts)` zeigt kleine Marken. `uniqueId(prefix)` erzeugt DOM-Ids.
- Regeln: Hilfetexte hoechstens zwei Saetze plus Beispiel, immer in `localized(de,en)`-Modulen; Text nur per `textContent`; neue Formulare nutzen diese Bausteine statt eigener Hilfetexte unter jedem Feld.

## Einstellungs-Tab: Layout, Suche, Hilfe
- **Layout als Datei:** `src/domain/config/settings-layout.ts` (`SETTINGS_LAYOUT`) legt fest, WIE die Einstellungen angezeigt werden: Gruppen (`id`, `level: 'main' | 'expert'`, deutscher Titel/Beschreibung, `open`, `entries` in Anzeigereihenfolge) und `hidden` (nicht angezeigte Pfade). Reihenfolge, Gruppierung, Ein-/Ausblenden und welche Gruppe zuerst offen ist aendert man nur dort. `resolveLayout()` loest gegen den Katalog auf (unbekannte/versteckte Pfade fallen weg, leere Gruppen auch), `validateLayout()` meldet Fehler (unbekannter Pfad, doppelt, nicht platziert, doppelte Gruppen-Id). Was eine Einstellung IST (Label, Hilfe, Grenzen) bleibt im Katalog; `CATEGORIES`/`category` im Katalog gelten nur noch als Reset-Bereiche der Config-Engine und fuer Tests.
- **Englisch:** `GROUP_EN` (catalog-texts.ts) je Gruppen-Id, `groupText(group)`; der Test prueft, dass keine Gruppe fehlt oder uebrig ist.
- **Panel** (`settings-panel.ts`): jede Gruppe ist ein `createDisclosure` (Titel, Beschreibung als Zusammenfassung, Marke "N geaendert", "Gruppe zuruecksetzen" nur fuer die eigenen Eintraege der Gruppe). Technische Gruppen (`level: 'expert'`) liegen in der eingeklappten Gruppe "Fuer Fortgeschrittene". Pro Ebene ist immer nur eine Gruppe offen (`toggle`-Ereignis), ausser waehrend einer Suche. Jede Zeile hat ein (i) (`createHelpToggle`) statt eines Dauertexts.
- **Suche:** Feld "Einstellung suchen"; jedes Wort muss in Label, Hilfe, Pfad oder Gruppentitel vorkommen (`Row.searchText`, kleingeschrieben). Treffer blenden andere Zeilen und leere Gruppen aus und oeffnen die Gruppen (auch den Expertenbereich); ein leeres Feld stellt den vorherigen Offen-Zustand wieder her. Zaehlzeile `resultCount`/`noResults` (`aria-live`).
- **E2E:** Eine geschlossene Gruppe versteckt ihre Bedienelemente; Tests oeffnen sie wie ein Nutzer mit `openSettingsGroups(page, 'Gruppe', ...)` (`tests/e2e/settings-groups.ts`), einmal pro Seitenladen (ein Klick auf eine offene Gruppe schliesst sie).

## Bausteine
- **Domaene** `src/domain/library/filter.ts`: `searchLibrary` (alle Woerter muessen in Name, Tag-Schluessel, Aktionstyp oder Aktionstext vorkommen), `matchesFilter`, `brokenMappingIds` (letzter Scan je Mapping war ERR_MEDIA_FILE_NOT_FOUND/PERMISSION_REVOKED), `ACTION_BADGES`, `actionSummary`, `defaultLabel`. `inspector.ts`: `inspectTag` (MSB/LSB, Laenge, Zufalls-UID-Hinweis).
- **Katalog** `src/domain/config/catalog.ts`: beschreibt, wie jede Einstellung im GUI bearbeitet wird (Label, Hilfe, Control, Grenzen) und welche Pfade "Bereich zuruecksetzen" loescht. Der Test catalog.test.ts prueft gegen die echte Config-Engine: Pfad existiert, Typ passt, Grenzen/Optionen werden akzeptiert, jeder Eintrag gehoert genau einem Reset-Bereich.
- **App** `src/app/library-controller.ts`: `load`, `assign`, `edit`, `relink`, `remove`, `play` (Trigger `quick_tile`), Verlauf, `subscribe/notifyChanged`. `MediaController` hat neu `browse()`, `fileAction()`, `folderAction()` fuer den Zuordnen-Dialog.
- **UI** `src/ui/advanced/*`, gemeinsame DOM-Helfer `src/ui/shared/dom.ts`, Texte `src/ui/advanced/texts.ts`.

## Regeln (nicht verletzen)
1. **Neue Einstellung = Eintrag im Katalog** + Constraint + Default + Doku + **Platz im Layout** (`src/domain/config/settings-layout.ts`, sonst schlaegt `settings-layout.test.ts` fehl: jede Katalog-Einstellung steht in genau einer Gruppe oder in `hidden`) + Gruppentexte/Hilfe in DE und EN. Der Katalogtest und der Layouttest zeigen Abweichungen.
2. **Nur textContent**: Namen kommen von Nutzern, Dateien und Links.
3. **Nichts Ungueltiges in den Store:** Zahlen und Listen werden vor dem Speichern geprueft und springen bei Fehler auf den gespeicherten Wert zurueck. Das aktuell fokussierte Feld wird bei Live-Updates nicht ueberschrieben.
4. **Loeschen, Verlauf leeren und "Alles zuruecksetzen" fragen nach.** Zuordnungen und Verlauf bleiben beim Zuruecksetzen der Einstellungen erhalten.
5. **Zuordnen:** Tag-Schluessel eindeutig (Fehler ERR_CONFIG_SCHEMA_INVALID), Name leer = `defaultLabel`, max. 80 Zeichen. YouTube-Link nur ueber `parseYouTubeUrl` (erlaubte Schemata aus nfcProfiles), Tracking-Parameter werden entfernt.
6. **"Jetzt zuordnen"** bleibt nach dem Entfernen des Tags erhalten (nur `tag_lost` loescht es nicht). Ein wartender geteilter Link wird direkt zugeordnet, sonst oeffnet sich der Dialog.
7. **Neu verknuepfen** (Re-Link) gilt nur fuer lokale Medien und ersetzt nur die Aktion, nicht Name oder Tag.
8. **Tab-Wahl** wird in localStorage gemerkt (try/catch); alle Daten bleiben in IndexedDB.

## Playwright
- Der Simulator startet asynchron; Tests tippen "Auflegen" in `toPass` (siehe `scanNewTag`), dadurch koennen mehrere Verlaufszeilen entstehen.
- `showSaveFilePicker` wird per `addInitScript` entfernt, damit Exporte als Download ankommen.
- Rollen statt Labels nutzen (`getByRole('spinbutton', { name })`): Reset-Buttons tragen ebenfalls das Label der Einstellung.

## Lehren aus dem Review (docs/project-management/07-code-review-bericht.md)
- Reihenfolge zaehlt: erst die Aktion starten, die den alten Zustand meldet, dann den Zustand wechseln (siehe `MediaController.startQueue`).
- Geraetelokale Geheimnisse stehen in `DEVICE_LOCAL_SETTINGS` (src/domain/config/types.ts) und duerfen nie in Exporte.
- Start/Stop-Adapter: parallele `start()`-Aufrufe teilen sich einen Start; ein `stop()` waehrend des Starts gewinnt.
- Listen-Aktualisierungen buendeln (ein Nachlauf) statt pro Ereignis neu zu laden.

## Darstellung (Farbwelt, Schriftgroesse)
- `applyTheme` (ui/shared/theme.ts) liest `pwa.appearance`: `accentSeed` (palettes.ts) liefert die Grundfarbe, `ensureContrast(seed, background, 3)` (color.ts) dunkelt/hellt sie fuer das aktive Schema, `--tp-on-primary` wird aus der Endfarbe berechnet, `--tp-surface` wird um 6 % getoent. `high_contrast` wird nie veraendert.
- Schriftgroesse = `font-size` in Prozent auf `<html>` (alles ist rem-basiert); lesbare Schrift = Inline-`font-family`/`letter-spacing`/`line-height` auf `<html>`, beim Ausschalten wieder entfernt.
- Geteilte Themes (config/ui.themes.json) NICHT erweitern: neue Farbwelten sind reine Web-Voreinstellungen in palettes.ts.
- Neue `pwa`-Wurzel = in genau einen Bereich von `CATEGORIES[...].resetPaths` eintragen (Web-Bereich listet die Wurzeln einzeln auf, weil `pwa.appearance` zu "Design" gehoert).
- Neuer Steuertyp `color` (`#RRGGBB`, Farbwaehler); jeder neue Typ braucht Zweige in catalog.test.ts und settings-panel.ts.
- Tests: tests/unit/appearance.test.ts prueft Kontrast (Akzent >= 3:1, Knopftext >= 4,5:1, Text auf Flaeche >= 7 bzw. 4,5:1) fuer alle Voreinstellungen x alle Schemata x Extremfarben; tests/e2e/appearance.spec.ts prueft zusaetzlich axe, Neuladen und Zuruecksetzen.

## Sprachen (de/en)
- Regel: **Jeder sichtbare Text ist `localized(de, en)`** (src/ui/shared/i18n.ts). Das deutsche Objekt bleibt die Quelle; das englische muss dieselbe Form haben (Typ `Shape`, Funktionen mit gleicher Signatur). Aufrufstellen lesen `T.xyz` wie zuvor: das Proxy-Objekt liest beim Zugriff die aktive Sprache.
- Texte nie in Konstanten auf Modulebene "einfrieren" (z. B. `const label = T.save` ausserhalb von Funktionen): sie bleiben sonst in der Sprache des Ladezeitpunkts.
- Neue Einstellung = Eintrag in `ENTRY_EN` (catalog-texts.ts), bei `choice`-Steuerung auch in `OPTION_EN`, bei neuen Bereichen in `CATEGORY_EN`; tests/unit/catalog-texts.test.ts schlaegt sonst fehl.
- Fehlermeldungen: `ERROR_MESSAGES` ist ebenfalls `localized`; neue Fehlercodes brauchen beide Sprachen.
- Start: `language-boot.ts` (erster Import von main.ts) liest die gespiegelte Sprache aus localStorage; `language-sync.ts` setzt nach dem Laden die konfigurierte Sprache, setzt `<html lang>` und laedt bei einem spaeteren Wechsel neu (kein Reload, wenn localStorage gesperrt ist: kein Schleifenrisiko).
- Domaene und Adapter bleiben deutsch bzw. neutral (Domaenen-Texte wie Standardnamen von Zuordnungen werden beim Anlegen gespeichert). Datums- und Sortierfunktionen nutzen feste Locales.
- Tests: tests/unit/i18n.test.ts (Mechanik), tests/unit/i18n-completeness.test.ts (alle Textobjekte in beiden Sprachen, keine Umlaute im Englischen), E2E: tests/e2e/language.spec.ts.

## Datenschutz-Karte
- `ui/advanced/privacy-panel.ts` zeigt Text (PRIVACY_TEXT, localized) plus Live-An/Aus je Netzwerkfunktion; `PrivacySettings` kommt aus der Config (composition/advanced-view.ts: Player, Datenschutz-Modus, oEmbed, Thumbnails = Thumbnails-Schalter UND oEmbed, Webhooks).
- **Neue Netzwerkfunktion = neuer Eintrag in der Karte** (Label, Detail mit Host, Zustand) und Eintrag in der CSP-Doku; die Karte darf nie weniger nennen, als der Code tut.
- Loeschen: `services.erase()` (Dexie `db.delete()`, Result), davor OPFS-Cache leeren (Fehler nur melden) und `clearLanguageMirror()`, danach `location.reload()`. Rueckfrage ist ein alertdialog mit Fokus auf "Abbrechen".

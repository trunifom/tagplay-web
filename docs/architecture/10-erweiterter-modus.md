# Erweiterter Modus: Tabs, Bibliothek, Verlauf und Settings-GUI (TagPlay Web)

## Überblick

```mermaid
flowchart TB
  Main[main.ts] --> Tabs[Tab-Leiste]
  Tabs --> Start[Start & Scan]
  Tabs --> Lib[Bibliothek]
  Tabs --> Hist[Verlauf & Diagnose]
  Tabs --> Set[Einstellungen & Daten]
  Lib --> LC[LibraryController]
  Hist --> LC
  Start --> Assign[Zuordnen-Dialog]
  Lib --> Assign
  Hist --> Assign
  Assign --> MC[MediaController: browse, fileAction]
  Assign --> LC
  LC --> Maps[(MappingRepository)]
  LC --> Hist2[(HistoryRepository)]
  LC -->|run| Reg[ActionExecutorRegistry]
  Set --> Cat[Katalog catalog.ts]
  Set --> Store[(ConfigStore)]
  Cat -.beschreibt.-> Store
  Lib --> Filter[Domaene: searchLibrary, brokenMappingIds]
  Hist --> Insp[Domaene: inspectTag]
```

## Entscheidungen im Detail
- **Katalog statt handgebauter Formulare:** `SETTINGS_CATALOG` beschreibt Label, Hilfe, Control und Grenzen; das Panel erzeugt daraus alle Zeilen. Werte, Defaults und Validierung bleiben in der Config-Engine. Ein Test gleicht den Katalog mit der echten Engine ab, damit er nicht auseinanderlaeuft.
- **Eingabepruefung zweistufig:** Das Panel prueft Zahlen/Listen (verstaendliche Meldung), die Engine prueft nochmals (Defense in Depth). Nach jeder Aenderung liest das Panel alle Controls neu, sodass abgelehnte Werte zurueckspringen.
- **Live-Update ohne Eingabeverlust:** `store.subscribe` aktualisiert Controls; das fokussierte Feld bleibt unangetastet.
- **Bibliothek im Speicher gefiltert:** Alle Mappings werden einmal geladen, Suche/Filter laufen synchron (2000 Tags in Millisekunden). Der "kaputte Verknuepfung"-Status kommt aus dem Verlauf (letzter Scan je Mapping), nicht aus einer Dateipruefung beim Laden: das braucht keine Berechtigung und keine Geste.
- **Ein Zuordnen-Dialog fuer Neu und Re-Link:** gleicher Code, im Re-Link-Modus nur lokale Medien. Die Aktion wird ueber bestehende Bausteine gebaut (`parseYouTubeUrl`, `MediaController.fileAction`), die Validierung bleibt in `validateMapping`.
- **`LibraryController.subscribe`:** jede Aenderung (auch Import, Teilen) benachrichtigt alle Ansichten; Scans aktualisieren Verlauf, "Zuletzt" und Defekt-Markierungen.
- **Tab-Leiste unten** (Daumenreichweite), WAI-ARIA-Tabs mit Roving-Tabindex; Panels behalten ihren Zustand, weil sie nur versteckt werden.

## Neu programmieren (Entscheidung)
Bestehende Tags werden ueber denselben Zuordnen-Dialog neu belegt (Modus `reprogram`). Zum **Finden** gibt es drei Wege: die Suche der Bibliothek, "Zuordnen"/"Neu zuordnen" je Verlaufseintrag und den **Bearbeiten-Modus** der Scan-Pipeline: ein Scan wird dann nicht ausgefuehrt, sondern als `edit_requested` gemeldet. Das haelt die Pipeline UI-frei (die UI entscheidet, was ein Edit-Ereignis oeffnet) und verhindert, dass ein Test-Scan Wiedergabe oder Verlauf veraendert. Der Modus lebt nur im Speicher und wird beim Wechsel in den Kindermodus abgeschaltet.

## Grenzen
Cover-Bilder und Mehrfachauswahl/Sammelaktionen sind nicht Teil von P1-08. Das Medien-Panel ist in zwei Haelften geteilt (Player im Start-Tab, Ordner im Settings-Tab).

## Verdrahtung (Composition Root)
`main.ts` baut nur den AppContext (Config, Logger, Persistenz, Datei speichern) und ruft die Module in `src/app/composition` auf: `createMediaStack`, `createInputStack`, `createActionStack` (Controller, Registry, Scan-Pipeline), `createLayout` (Seitengeruest und Tabs), `createLibraryViews`, `mountAdvancedView`, `mountKidsView`. Jede Funktion bekommt nur, was sie braucht; neue Funktionen docken dort an, ohne main.ts zu vergroessern. Die Module sind reine Verdrahtung und werden durch die Playwright-Suiten abgedeckt (aus der Unit-Coverage ausgenommen).

## Hinweise im Alltag
- **Backup-Erinnerung:** Browser-Speicher kann geloescht werden (R-08). Der Hinweis nutzt eine reine Regel (`backupReminderStatus`: Tage seit letztem Backup bzw. erstem Start, Schlummerzeit, nur mit Daten). Das Datum wird erst nach erfolgreichem Speichern abgelegt (`kv`-Tabelle).
- **Medienzugriff:** Chrome behaelt File-System-Berechtigungen nicht zuverlaessig; Erneuern geht nur per Tipp. Der Monitor zeigt EINEN Hinweis fuer alle betroffenen Ordner und erneuert sie in einem Klick nacheinander. Die Kinderansicht hat eine grosse Variante, damit ein fehlgeschlagener Scan nicht ohne Erklaerung bleibt.

## Cover-Bilder
Entscheidung: **drei Quellen, eine Speicherform.** Ein eigenes Bild, das YouTube-Vorschaubild und das `cover.jpg` des Medienordners werden zu einer Referenz im Mapping (`visual.coverImageRef`). Eigene und Ordner-Bilder werden beim Zuordnen **einmal** in ein kleines JPEG (256 px) umgewandelt und in IndexedDB abgelegt: kein Dateizugriff und keine Berechtigung mehr beim Anzeigen, auch offline, und sie reisen als Data-URI im Backup mit (optionales Feld `covers`, abwaertskompatibel). YouTube-Vorschaubilder werden nicht gespeichert, sondern nur bei erlaubtem Internet von `i.ytimg.com` geladen. Verworfen: Bilder als Dateien im OPFS (nicht backup-faehig), Einbetten von ID3-Covern (Parser-Aufwand, geringer Zusatznutzen), Bilder ohne Groessenlimit.

## Webhook-Zuordnung
Der Zuordnen-Dialog bietet den Typ "Webhook" nur an, wenn `features.enableWebhooks` an ist (`deps.webhooks`, gesetzt in composition/library-views.ts). Die Ausfuehrung (Pruefkette, Rueckfrage, Fetch) liegt im `WebhookController`; Details und Sicherheitsrahmen in 05-error-handling-und-sicherheit.md.

## Darstellung: Farbwelt und Lesbarkeit
Die Theme-Engine setzt die Farben aus config/ui.themes.json als CSS-Variablen. Die Web-App ergaenzt eine **Farbwelt** (Voreinstellung oder eigene Farbe) ohne die geteilten Themes zu aendern: Die Grundfarbe wird je Schema auf mindestens 3:1 Kontrast zum Hintergrund gebracht (WCAG 1.4.11), der Knopftext aus der Endfarbe abgeleitet (4,5:1) und die Flaeche nur um 6 % getoent, so dass die Textkontraste der Schemata erhalten bleiben. Der Kontrastschutz liegt im Code (nicht in der Hoffnung auf passende Nutzerfarben) und ist fuer alle Kombinationen getestet. Schriftgroesse und eine gut lesbare Schrift wirken ueber `<html>` auf alle rem-basierten Masse. Details: docs/ai-agents/11-advanced-mode-and-settings.md.

## Mehrsprachigkeit
Die Uebersetzungsschicht ist bewusst klein: `localized(de, en)` ersetzt jedes Textobjekt durch einen Proxy, der beim Zugriff die aktive Sprache liest. Damit bleiben alle Aufrufstellen unveraendert, und fehlende englische Texte sind Compilerfehler. Die Sprache wird beim Start synchron aus einer localStorage-Spiegelung gesetzt (bevor Module Texte lesen) und nach dem Laden der Konfiguration abgeglichen; ein Wechsel zur Laufzeit laedt die Seite neu, statt Dutzende bereits gezeichnete Bereiche einzeln zu aktualisieren. Das haelt Code und Tests einfach und verhindert gemischtsprachige Bildschirme. Weitere Sprachen: Sprachcode in `LanguageSetting`/`Language` ergaenzen, ein Objekt je Textmodul und die Katalogtabellen erweitern.

## Gefuehrte Oberflaeche: Hilfe auf Wunsch, Details einklappbar (Entscheidung)
Erklaerungen stehen nicht mehr dauerhaft unter jedem Feld, sondern hinter einem schlichten (i)-Knopf (Progressive Disclosure): wer die Oberflaeche kennt, sieht weniger; wer unsicher ist, tippt auf das (i). Es ist bewusst kein Tooltip (Hover gibt es auf dem Handy nicht); der Text klappt unter dem Feld auf und der Knopf meldet seinen Zustand per `aria-expanded`. Selten gebrauchte Optionen liegen in einem einklappbaren Bereich, dessen Kopfzeile den Zustand in einer Zeile zusammenfasst ("Wiederholen: Standard · Zufall: an") und mit der Marke "N eigene" zeigt, dass etwas vom Standard abweicht. Die Bausteine sind gemeinsam (`src/ui/shared/help.ts`), damit Tag-Dialog, Zuordnen-Dialog und Einstellungen gleich aussehen und sich gleich verhalten.

## Einstellungen nach Aufgaben geordnet, Anordnung als Datei (Entscheidung)
Die Einstellungen waren nach technischer Herkunft gruppiert (Design, NFC, Medien, Speicher, Experten, "Web-App"): wer Wiederholen und Zufall suchte, fand sie in der Experten-Gruppe "Web-App", das Verhalten beim erneuten Scannen unter "NFC". Jetzt ist die Maske nach **Aufgaben** geordnet (Wiedergabe, Tags & Scannen, Aussehen, Kinderansicht, Spielzeit, YouTube, Bibliothek, Daten), Technisches liegt gesammelt im eingeklappten Bereich "Fuer Fortgeschrittene". Pro Ebene ist nur eine Gruppe offen, eine Zeile hat nur Name und Bedienelement (Erklaerung hinter dem (i)), und eine **Suche** findet jede der rund 95 Einstellungen. **Die Anordnung ist Daten, nicht Code:** `settings-layout.ts` legt Gruppen, Reihenfolge, Offen-Zustand und ausgeblendete Eintraege fest; ein Test stellt sicher, dass jede Katalog-Einstellung genau einmal platziert (oder bewusst versteckt) ist. Die Trennung "was ist die Einstellung" (Katalog, Vertrag mit der Config-Engine) und "wo steht sie" (Layout) erlaubt Umordnen ohne Risiko fuer Werte, Reset-Bereiche oder das Backup.

## Vorlagen statt vieler Einzelwerte (Entscheidung)
Wer einen Tag einrichtet, denkt in Anwendungsfaellen ("ein Hoerspiel", "Musik", "zum Einschlafen"), nicht in vier einzelnen Schaltern. Darum bietet der Bereich "Wiedergabe - erweitert" **Vorlagen**: ein Griff setzt zusammengehoerende Werte, die danach einzeln anpassbar bleiben (Vorlage ist Voreinstellung, keine Sperre). Die Vorlage wird nicht gespeichert, sondern aus den Werten abgeleitet (`matchPreset`); der Tag speichert weiter nur die Einzelwerte, damit aeltere Leser und das Backup unveraendert funktionieren. Vorlagen sind reine Daten in `playback-presets.ts` und lassen sich dort ohne Aenderung der Oberflaeche anpassen. "Beim Entfernen" ist bewusst nicht Teil einer Vorlage (Geraete-, nicht Anwendungsfall).

## Tag-Editor: nie ein leeres Formular (Entscheidung)
Ein bestehender Tag wird nie als leeres Formular gezeigt. Beide Tag-Fenster folgen demselben roten Faden in nummerierten Schritten (Aktion, Name/Aussehen, Wiedergabe - erweitert). Das Bearbeiten-Fenster nennt Art, Ziel und Tag-Nummer und bietet die Wiedergabe-Optionen (Wiederholen, Zufall) mit "Standard (aktuell: ...)" als erste Wahl, damit sichtbar bleibt, was ohne Abweichung gilt. Das Neu-Zuordnen-Fenster startet mit der bisherigen Aktion ausgefuellt; unveraendertes Ziel (Datei/Ordner) wird ohne erneutes Lesen uebernommen. Die Wiedergabe-Optionen umfassen auch "Erneut scannen" und (ausblendbar) "Beim Entfernen"; was ausgeblendet ist, aber schon gesetzt wurde, bleibt sichtbar und erhalten. Optionen werden auf die zuletzt gespeicherte Aktion angewendet, nicht auf die beim Oeffnen geladene Kopie, damit eine zwischenzeitlich gespeicherte Hoerposition nicht ueberschrieben wird.

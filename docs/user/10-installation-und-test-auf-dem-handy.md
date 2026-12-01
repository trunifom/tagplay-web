# TagPlay auf dem Handy installieren und testen (Schritt für Schritt)

Diese Anleitung führt dich vom Code auf deinem PC bis zur laufenden App auf deinem Android-Smartphone. Sie ist so geschrieben, dass du nichts voraussetzen musst: jeder Schritt sagt, **was** du tust, **wo** du klickst und **woran du siehst, dass es geklappt hat**.

Der Ablauf in einem Satz: Du lädst den Code zu GitHub hoch, GitHub baut daraus automatisch die App und veröffentlicht sie unter einer Internetadresse mit `https://`, und diese Adresse öffnest du in Chrome auf dem Handy und installierst sie.

> **Wichtig vorab:** TagPlay Web ist eine **PWA** (eine Web-App, die man wie eine App installiert). Sie ist **keine** native Android-App. NFC-Tags lesen funktioniert damit nur in **Chrome auf Android**, und nur, solange die App **im Vordergrund geöffnet** ist. Auf dem iPhone gibt es im Browser keinen NFC-Zugriff. Die native App `tagplay-android` ist ein getrenntes Projekt.

## Inhalt
1. [Was du brauchst](#1-was-du-brauchst)
2. [Teil A: Code zu GitHub hochladen](#2-teil-a-code-zu-github-hochladen)
3. [Teil B: GitHub Pages einschalten (einmalig)](#3-teil-b-github-pages-einschalten-einmalig)
4. [Teil C: Den Link für das Handy finden](#4-teil-c-den-link-für-das-handy-finden)
5. [Teil D: Auf dem Handy öffnen und installieren](#5-teil-d-auf-dem-handy-öffnen-und-installieren)
6. [Teil E: Der erste Test auf dem Handy](#6-teil-e-der-erste-test-auf-dem-handy)
7. [Alternative: Test per USB-Kabel ohne GitHub](#7-alternative-test-per-usb-kabel-ohne-github)
8. [Neue Version einspielen (Updates)](#8-neue-version-einspielen-updates)
9. [Deinstallieren und Daten löschen](#9-deinstallieren-und-daten-löschen)
10. [Wenn etwas nicht klappt](#10-wenn-etwas-nicht-klappt)
11. [Datenschutz und Sichtbarkeit des Repositories](#11-datenschutz-und-sichtbarkeit-des-repositories)

---

## 1. Was du brauchst

| Was | Wofür | Prüfen |
| --- | --- | --- |
| Ein **GitHub-Konto** mit dem Repository `tagplay-web` | Veröffentlichung der App | https://github.com/trunifom/tagplay-web im Browser aufrufen |
| **Git** auf dem PC | Code hochladen | In einer Konsole `git --version` |
| Ein **Android-Smartphone mit NFC** | Test mit echten Tags | Einstellungen → Verbundene Geräte → NFC (oder in der Suche "NFC") |
| **Chrome ab Version 132** auf dem Handy | Web NFC und Ordnerzugriff | Chrome → Menü ⋮ → Einstellungen → Über Chrome. Falls älter: im Play Store aktualisieren |
| **Internet** auf dem Handy (nur für die Installation) | Seite laden | WLAN oder Mobilfunk |
| 1 bis 3 **NFC-Sticker** (NTAG213, NTAG215 oder NTAG216) | Testen | Gibt es als Sticker oder Karten im Netz für wenige Franken/Euro |
| Optional: 2 bis 3 MP3-Dateien auf dem Handy | Musik-Test | Beliebige Dateien in einem Ordner, z. B. `Musik/TagPlayTest` |

**Kein Node.js nötig**, wenn du nur den GitHub-Weg gehst: GitHub baut die App selbst. Node.js 20 oder neuer brauchst du nur, wenn du die App selbst am PC starten willst (siehe [Abschnitt 7](#7-alternative-test-per-usb-kabel-ohne-github)).

Falls dein Repository **privat** ist, lies zuerst [Abschnitt 11](#11-datenschutz-und-sichtbarkeit-des-repositories): GitHub Pages ist im kostenlosen Tarif nur für öffentliche Repositories verfügbar.

---

## 2. Teil A: Code zu GitHub hochladen

Alle Änderungen liegen bisher **nur lokal** auf deinem PC (Commits). Sie sind noch nicht auf GitHub. Das änderst du jetzt.

1. Öffne eine Konsole (PowerShell oder Git Bash) im Ordner `tagplay-web`:
   ```bash
   cd C:\Users\trug\Documents\GitHub\NFC_TagPlay\tagplay-web
   ```
2. Prüfe, dass nichts Unfertiges herumliegt:
   ```bash
   git status
   ```
   Erwartet: `nothing to commit, working tree clean` (oder nur Dateien, die du bewusst nicht hochladen willst).
3. Prüfe das Ziel:
   ```bash
   git remote -v
   ```
   Erwartet: `origin  https://github.com/trunifom/tagplay-web.git`.
4. Hochladen:
   ```bash
   git push -u origin main
   ```
   Beim ersten Mal öffnet sich evtl. ein Anmeldefenster von GitHub (Browser oder "Git Credential Manager"). Melde dich an und bestätige.
5. Öffne https://github.com/trunifom/tagplay-web im Browser. Du siehst jetzt den neuesten Commit oben (Datum "now" oder "x minutes ago").

**Woran du siehst, dass es geklappt hat:** Im Repository erscheint oben bei den Dateien ein gelber Punkt (läuft) oder ein grüner Haken (fertig). Das sind die automatischen Prüfungen (Workflow "CI") und der Veröffentlichungs-Workflow ("Deploy to GitHub Pages").

> Beim allerersten Push schlägt der Veröffentlichungs-Workflow **mit Absicht fehl oder wartet**, solange du Teil B noch nicht gemacht hast. Das ist normal. Nach Teil B startest du ihn einfach noch einmal (siehe dort).

---

## 3. Teil B: GitHub Pages einschalten (einmalig)

GitHub Pages ist der Dienst, der die gebaute App unter einer `https://`-Adresse ausliefert. `https://` ist Pflicht, denn **Web NFC und die Kamera funktionieren nur auf sicheren Seiten**.

1. Öffne dein Repository: https://github.com/trunifom/tagplay-web
2. Klicke oben auf den Reiter **Settings** (Zahnrad). *Wenn du den Reiter nicht siehst, bist du nicht als Besitzer angemeldet.*
3. Klicke links in der Seitenleiste auf **Pages** (unter "Code and automation").
4. Suche den Abschnitt **Build and deployment**.
5. Stelle bei **Source** auf **GitHub Actions** um (nicht "Deploy from a branch").
   - Es gibt dafür keinen Speichern-Knopf; die Auswahl gilt sofort.
6. Falls der Workflow beim ersten Push schon fehlgeschlagen ist, starte ihn neu:
   1. Reiter **Actions**.
   2. Links **Deploy to GitHub Pages** anklicken.
   3. Rechts **Run workflow** → Branch `main` → grüner Knopf **Run workflow**.
7. Warte 1 bis 3 Minuten. Der Lauf zeigt zwei Schritte: **build** (die App wird gebaut) und **deploy** (sie wird veröffentlicht). Beide müssen einen grünen Haken bekommen.

**Falls `deploy` mit der Meldung "Branch main is not allowed to deploy to github-pages" fehlschlägt:**
Settings → **Environments** → **github-pages** → bei "Deployment branches and tags" muss `main` erlaubt sein (Einstellung "Selected branches and tags" → `main` hinzufügen, oder "No restriction"). Danach den Workflow neu starten.

**Falls im Pages-Menü "Source" gar nicht wählbar ist oder eine Meldung über ein privates Repository erscheint:** siehe [Abschnitt 11](#11-datenschutz-und-sichtbarkeit-des-repositories).

---

## 4. Teil C: Den Link für das Handy finden

Der Link folgt immer diesem Muster:

```
https://<GitHub-Benutzername>.github.io/<Repository-Name>/
```

Für dieses Projekt also:

```
https://trunifom.github.io/tagplay-web/
```

So prüfst du den Link:

1. Settings → **Pages**. Oben steht ein Kasten **"Your site is live at …"** mit der Adresse. Diese Adresse ist verbindlich. Der Pfeil/Knopf **Visit site** öffnet sie.
2. Oder im Reiter **Actions** den letzten grünen Lauf von "Deploy to GitHub Pages" öffnen: beim Schritt **deploy** steht der Link ebenfalls.
3. Öffne den Link zuerst **am PC**. Du solltest die TagPlay-Oberfläche sehen (Reiter "Start & Scan", "Bibliothek" …).

**Wichtig:** Der Link endet mit `/`. Ohne den Schrägstrich am Ende leitet GitHub zwar normalerweise weiter, aber bei Tippfehlern gibt es "404".

**Den Link bequem aufs Handy bringen:**
- Per Nachricht an dich selbst (z. B. Messenger, E-Mail) und auf dem Handy antippen.
- Oder QR-Code erzeugen: am PC in Chrome die Seite öffnen, rechte Maustaste → **"QR-Code für diese Seite erstellen"** (Chrome-Funktion), mit der Handykamera scannen.

---

## 5. Teil D: Auf dem Handy öffnen und installieren

1. **NFC einschalten:** Einstellungen → Verbundene Geräte → Verbindungseinstellungen → **NFC** an. (Je nach Hersteller heißt der Pfad etwas anders; mit der Suchfunktion der Einstellungen nach "NFC" suchen.)
2. **Chrome öffnen** (nicht Samsung Internet, nicht Firefox, nicht den App-internen Browser einer Messenger-App) und den Link eingeben oder antippen.
   - Falls der Link aus einer Messenger-App kommt und dort in einem eingebauten Browser aufgeht: dort Menü ⋮ → **"In Chrome öffnen"** wählen.
3. Die Seite lädt. Du siehst die TagPlay-Oberfläche. Beim ersten Mal lädt sie komplett herunter (ca. 0,4 MB). Danach funktioniert sie auch **ohne Internet**.
4. **Installieren:**
   1. Chrome-Menü ⋮ (drei Punkte oben rechts) öffnen.
   2. **"App installieren"** (oder **"Zum Startbildschirm hinzufügen"** → **Installieren**) antippen.
   3. Bestätigen. Auf dem Startbildschirm/App-Drawer erscheint **TagPlay** mit eigenem Symbol.
5. **TagPlay über das neue Symbol starten.** Die App öffnet sich in einem eigenen Fenster ohne Adressleiste. Das ist der Normalzustand für den Alltag.

**Woran du siehst, dass die Installation geklappt hat:** Das Symbol liegt zwischen deinen anderen Apps, und die App hat keine Chrome-Leiste mehr.

> Taucht **"App installieren"** nicht im Menü auf? Dann ist die Seite noch nicht komplett geladen, du bist nicht in Chrome, oder sie ist schon installiert. Seite neu laden, kurz warten und das Menü erneut öffnen.

---

## 6. Teil E: Der erste Test auf dem Handy

Dieser Abschnitt ist ein **Schnelltest in ca. 15 Minuten**. Die vollständige Prüfliste mit allen Punkten und einer Spalte für deine Ergebnisse ist [docs/project-management/06-geraetetest-checkliste.md](../project-management/06-geraetetest-checkliste.md). Trage dort deine Ergebnisse ein (OK / Fehler + Notiz).

### E1. Einen Tag erkennen
1. TagPlay öffnen. Im Reiter **Start & Scan** auf **NFC-Scan starten** tippen.
2. Chrome fragt evtl. nach der Berechtigung für NFC. **Zulassen**.
3. Einen NFC-Sticker an die **Rückseite des Handys** halten, meist im oberen Drittel nahe der Kamera. Langsam bewegen, wenn nichts passiert.
4. Erwartet: Karte **"Neuer Tag erkannt"** mit einer Kennung wie `uid:04A1B2…`. Das Handy kann vibrieren.
5. Den **gleichen** Tag sofort nochmal auflegen: Erwartet wird "Derselbe Tag wurde gerade erst gelesen". Das ist die Entprellung und gewollt.

### E2. Musik zuordnen und abspielen
1. Reiter **Einstellungen & Daten** → Karte **Medienordner** → **Medienordner wählen**. Den Ordner mit den MP3-Dateien auswählen und **"Zugriff erlauben"** bestätigen. Die App liest nur und ändert nichts.
2. Tag auflegen, auf **Jetzt zuordnen** tippen, **Lokale Datei** (oder **Ordner als Playlist**) wählen, Datei bzw. Ordner auswählen, speichern.
3. Tag erneut auflegen. Erwartet: Die Musik startet.
4. Bildschirm sperren: Auf dem Sperrbildschirm erscheinen Titel und Tasten. Die Wiedergabe sollte weiterlaufen (hängt vom Hersteller ab, siehe Prüfliste B5).

### E3. YouTube-Link zuordnen
1. In der YouTube-App ein Video öffnen → **Teilen** → **TagPlay** wählen (erscheint nur nach der Installation der App, siehe Teil D).
2. TagPlay zeigt **"Geteilter Link bereit"**. Neuen Tag auflegen → **Jetzt zuordnen**.
3. Tag auflegen → Karte mit **"In YouTube öffnen"** → antippen.

### E4. Kindermodus und Elternsperre
1. Im Erweiterten Modus unter **Einstellungen & Daten** die Karte **Kindersicherung** öffnen. Dort wählst du die Elternsperre (Standard: Rechenaufgabe), optional setzt du eine 4-stellige **PIN** (merken!), und tippst auf **Kindermodus starten**.
2. In der Kinderansicht siehst du nur große Kacheln. Zurück in den Erwachsenenbereich kommst du nur über die Elternsperre (Rechenaufgabe, Halte-Geste oder PIN).
3. Mehr dazu: [02-kindermodus-und-elternsperre.md](02-kindermodus-und-elternsperre.md).

### E5. Offline prüfen
1. Flugmodus einschalten.
2. TagPlay erneut starten. Erwartet: Die App startet normal, Einstellungen lassen sich ändern.
3. Flugmodus wieder ausschalten.

### E6. Backup ausprobieren
Unter **Einstellungen & Daten → Daten & Backup** ein Backup **exportieren**. Die JSON-Datei landet im Download-Ordner. Mehr: [05-backup-und-migration.md](05-backup-und-migration.md).

> **Merke:** Deine Zuordnungen und Einstellungen liegen **nur in diesem Browser auf diesem Handy** (lokal, kein Konto, keine Cloud). Mach vor Änderungen am Gerät oder vor dem Löschen von Browserdaten immer ein Backup.

---

## 7. Alternative: Test per USB-Kabel ohne GitHub

Wenn du die App **schnell am PC ändern und sofort testen** willst, brauchst du GitHub nicht. Das setzt Node.js 20+ und USB-Debugging voraus.

1. **Einmalig am PC:** [Node.js](https://nodejs.org) (LTS) installieren, dann im Ordner `tagplay-web`:
   ```bash
   npm install
   ```
2. **Einmalig am PC:** die "Android Platform Tools" (enthalten `adb`) installieren und `adb version` in einer Konsole testen.
3. **Am Handy:** Einstellungen → Über das Telefon → **Build-Nummer** 7× antippen (Entwickleroptionen werden freigeschaltet) → Einstellungen → System → Entwickleroptionen → **USB-Debugging** an.
4. Handy per USB anschließen. Am Handy die Meldung **"USB-Debugging zulassen?"** bestätigen. Prüfen mit `adb devices` (das Gerät steht als `device` in der Liste, nicht `unauthorized`).
5. Dev-Server starten (läuft, solange das Fenster offen ist):
   ```bash
   npm run dev
   ```
6. In einer zweiten Konsole:
   ```bash
   adb reverse tcp:5173 tcp:5173
   ```
7. Im **Chrome des Handys** `http://localhost:5173` öffnen. `localhost` zählt als sicherer Kontext, deshalb funktioniert Web NFC auch ohne `https://`.

**Nicht möglich:** Das Handy im WLAN über `http://192.168.x.x:5173` zu öffnen. Das ist keine sichere Adresse, Web NFC und Kamera sind dann gesperrt.

Chrome-Entwicklerwerkzeuge für das Handy: am PC in Chrome `chrome://inspect` öffnen.

---

## 8. Neue Version einspielen (Updates)

1. Änderungen am PC committen und mit `git push` hochladen (nur wenn du das willst).
2. Unter **Actions** läuft "Deploy to GitHub Pages" automatisch. Nach dem grünen Haken ist die neue Version online.
3. Auf dem Handy aktualisiert sich die App **von selbst im Hintergrund**: Beim nächsten Start lädt sie die neue Version, beim darauffolgenden Start ist sie aktiv.
4. **Schneller erzwingen:** TagPlay komplett schließen (in der Übersicht der letzten Apps nach oben wischen), mit Internet starten, wieder schließen und erneut starten.
5. Ob die neue Version schon läuft, erkennst du an der Änderung selbst, die du eingebaut hast. Auf GitHub steht unter **Actions** bei jedem Lauf, welcher Commit veröffentlicht wurde.

Deine Daten bleiben bei Updates erhalten.

---

## 9. Deinstallieren und Daten löschen

- **App entfernen:** Symbol lange drücken → **Deinstallieren** (oder in Chrome ⋮ → Installierte Apps).
- **Alle Daten dieser Web-App löschen:** In TagPlay unter **Einstellungen & Daten** → **Alle lokalen Daten löschen** (mit Rückfrage). Alternativ: Chrome → Einstellungen → Website-Einstellungen → Alle Websites → `trunifom.github.io` → Daten löschen. **Das löscht Zuordnungen und Verlauf.** Vorher ein Backup machen. Deine Musikdateien bleiben unberührt.

---

## 10. Wenn etwas nicht klappt

| Symptom | Ursache | Lösung |
| --- | --- | --- |
| Link zeigt **404** | Pages noch nicht aktiv, Workflow nicht grün, oder Tippfehler im Link | Teil B prüfen, Actions-Tab: grüner Haken? Link genau wie unter Settings → Pages |
| Seite lädt, bleibt **weiß** | Alte Version im Zwischenspeicher, oder Skripte nicht ladbar | Seite neu laden; Chrome → Menü → Einstellungen → Datenschutz → Browserdaten löschen für diese Seite |
| Workflow **build** rot | Build-Fehler | In Actions den Lauf öffnen, roten Schritt anklicken, Fehlermeldung lesen |
| Workflow **deploy** rot, "not allowed to deploy" | Branch-Schutz der Umgebung | Teil B, Hinweis zu Environments |
| **"App installieren"** fehlt | Nicht Chrome, Seite nicht ganz geladen, schon installiert | Chrome benutzen, neu laden, Symbol auf Startbildschirm prüfen |
| **NFC-Scan starten** → "wird nicht unterstützt" | Kein Chrome, kein Android, Chrome zu alt, Seite nicht `https://` | Chrome ≥ 132 auf Android, Adresse beginnt mit `https://` oder `localhost` |
| "NFC ist ausgeschaltet" | NFC im Handy aus | NFC einschalten (Teil D, Schritt 1) |
| Tag wird nicht erkannt | Falsche Stelle, Hülle/Metall dahinter, App nicht im Vordergrund | Antenne suchen (meist oben hinten), Hülle abnehmen, nicht auf Metall legen, Scan starten und App offen lassen |
| Meldung "Bankkarte / Zufalls-UID" | Karte sendet bei jedem Lesen eine neue Kennung | Gewollt: Bank- und Zufalls-UID-Karten werden abgelehnt. Nimm einen NTAG-Sticker |
| "Tag ohne NDEF" bei Hotelkarte/Tonie | Web NFC liest nur NDEF-Tags | Gewollt. Hotelkarten und Tonies kann nur die native Android-App lesen ([03-nfc-tags-und-tonie-hilfe.md](03-nfc-tags-und-tonie-hilfe.md)) |
| Ordner lässt sich nicht wählen | Zugriff verweigert oder Chrome zu alt | Chrome ≥ 132, beim Dialog "Zugriff erlauben" bestätigen |
| Nach Neustart "Zugriff erneuern" | Chrome vergisst Ordnerrechte | Gewollt, 1 Tap auf "Zugriff erneuern" genügt |
| Musik stoppt bei gesperrtem Bildschirm | Energiesparmodus des Herstellers | Akku-Optimierung für Chrome/TagPlay ausschalten (Einstellungen → Apps → Akku → Unbeschränkt) |
| Teilen aus YouTube zeigt TagPlay nicht | App nicht installiert (nur der installierte App erscheint) | Teil D, Schritt 4 |
| PIN vergessen | – | Siehe [02-kindermodus-und-elternsperre.md](02-kindermodus-und-elternsperre.md) (Abschnitt "PIN vergessen"); im Notfall die Website-Daten in Chrome löschen (Abschnitt 9, löscht auch deine Zuordnungen) |
| Nach Update zeigt die App noch das Alte | Neue Version noch nicht aktiv | Abschnitt 8, Schritt 4 |

Weitere Meldungen: [07-fehlerbehebung-faq.md](07-fehlerbehebung-faq.md). Die App hat außerdem ein **Diagnose-Log** (Reiter "Verlauf & Diagnose"), das du exportieren kannst (die letzten 500 Ereignisse, ohne Dateiinhalte, Passwörter oder Kartennummern).

---

## 11. Datenschutz und Sichtbarkeit des Repositories

- **Die App selbst** sammelt keine Daten, hat kein Konto und keine Telemetrie. Alles bleibt auf deinem Handy. Ins Internet geht die App nur für die optional aktivierten Funktionen (YouTube-Player, Titel/Vorschaubilder nachladen, Webhooks). Details: Karte **Datenschutz** unter "Einstellungen & Daten".
- **GitHub Pages ist öffentlich.** Jeder, der den Link kennt, kann die **leere App** öffnen (sie enthält keine deiner Daten, die liegen nur auf deinem Handy). Der Link ist nicht geheim, aber auch nirgends verlinkt.
- **Privates Repository?** Im kostenlosen GitHub-Tarif steht GitHub Pages **nur für öffentliche Repositories** zur Verfügung. Optionen:
  1. Repository auf **öffentlich** stellen (Settings → ganz unten **Danger Zone** → **Change visibility**). Dann ist auch der **Quellcode** öffentlich, bitte vorher prüfen, dass nichts Privates im Repository liegt (Zugangsdaten, persönliche Dokumente).
  2. Einen bezahlten Tarif (z. B. GitHub Pro/Team) nutzen: dort kann Pages auch aus privaten Repositories veröffentlichen.
  3. Den **USB-Weg** aus [Abschnitt 7](#7-alternative-test-per-usb-kabel-ohne-github) nehmen, dann bleibt alles auf deinem PC.
- **Backups** sind deine eigene Datei (JSON); sie enthalten deine Zuordnungen (Tag-Kennungen, Namen, Links) und, wenn du sie exportierst, Einstellungen. Speichere sie dort, wo du auch andere private Dateien speicherst.

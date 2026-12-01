# Kindermodus und Parental Gate (P1-07)

Leitfaden fuer KI-Agenten. Tests: parental-gate, parental-controller, simple-mode, gate-dialog, p107-integration (Vitest) und tests/e2e/kids-mode.spec.ts (Playwright).

## Bausteine
| Datei | Aufgabe |
| --- | --- |
| src/domain/parental/challenge.ts | Rechenaufgabe (+/-, Operanden 2..`mathMaxOperand`, nie negativ) mit injizierbarem Zufall. |
| src/domain/parental/attempt-limiter.ts | Sperre nach `maxFailedAttempts` Fehlversuchen fuer `lockoutSeconds` (Uhr injiziert). Mit `AttemptStore` (src/app/attempt-store.ts, KV-Schluessel `parental.attempts`) ueberlebt der Stand ein Neuladen; dafuer braucht der Limiter eine Wanduhr (`wallMs` = `Date.now`), nicht die monotone Uhr. |
| src/domain/parental/pin.ts | `PIN_LENGTH = 4`, `isValidPin`, `PinHasher`-Schnittstelle. |
| src/domain/parental/gate.ts | `ParentalGate`: `challenge()`, `verify()`, Entsperr-Sitzung (`unlockSessionMinutes`), `lock()`. Fehler: ERR_PARENTAL_GATE_FAILED. |
| src/adapters/pin-hasher.ts | PBKDF2-SHA256 mit Zufalls-Salt; Format `pbkdf2-sha256$iter$salt$hash`, konstante Vergleichszeit. |
| src/app/parental-controller.ts | Moduswechsel (`unlock`, `openAdvanced`, `unlockWithAdminTag`, `enterKidsMode`), PIN/Sperrtyp verwalten. |
| src/ui/simple/simple-view.ts | Kinderansicht: Symbole, grosse Single-Tap-Kacheln, Player, Scan-Ring, Krabblermodus. |
| src/ui/simple/parental-gate-dialog.ts | Modaler Dialog fuer Rechnen, Halten, PIN. |
| src/ui/simple/scan-feedback.ts, src/adapters/feedback-sound.ts | Visuelles/haptisches/akustisches Feedback je Scan-Ergebnis. |
| src/ui/advanced/kids-settings-panel.ts | Karte "Kindersicherung" im Erweiterten Modus (Kindermodus starten, Sperrtyp, PIN, Optionen). |
| src/ui/simple/texts.ts | Alle Texte des Kindermodus und der Elterneinstellungen. |

## Regeln (nicht verletzen)
1. **Kinderansicht ohne Technik:** keine Menues, keine UIDs, keine Loesch-/Bearbeiten-Knoepfe, keine Fehlercodes. Fehler erscheinen als Symbol (Antenne = "nochmal versuchen", Schloss = gesperrt) plus ein kurzer Satz aus texts.ts.
2. **Nur Single-Taps:** kein Doppel-Tap, kein Drag, keine Wischgesten (`touch-action: manipulation`). Tippflaechen kommen aus `--tp-touch-target-simple` (>= 64 px, Standard 72) und `--tp-gap-simple` (>= 12 px).
3. **Gate nie schwaechen:** `pin` ohne gespeicherten Hash faellt auf die Rechenaufgabe zurueck (`effectiveType`); `setGateType('pin')` ohne PIN wird abgelehnt; `clearPin` setzt den Sperrtyp zuerst zurueck. Das verhindert Aussperren.
4. **Fehlversuche begrenzen:** jede falsche Antwort zaehlt; nach Limit ist auch die richtige Antwort bis Ablauf der Sperre ungueltig. Zu kurzes Halten und nicht passende Antworttypen zaehlen nicht (versehentliche Beruehrung). Pruefungen laufen in `ParentalGate.verify` strikt nacheinander (Warteschlange), sonst koennten parallele Aufrufe die Sperre vor dem ersten gezaehlten Fehlversuch passieren. Beim Wechsel in den Kindermodus (main.ts) werden YouTube-Karte und Erweitert-Dialoge geschlossen.
5. **PIN nur als Hash:** weder PIN noch Hash werden geloggt oder angezeigt; das Feld wird nach dem Absenden geleert.
6. **Admin-Tag:** `modifier_admin_mode` ruft `unlockWithAdminTag` (Kindermodus -> Erweitert, ohne Frage) bzw. `enterKidsMode` (zurueck, sperrt das Gate wieder).
7. **Moduswechsel** laeuft nur ueber ConfigStore-Override `ui.mode` (live, ueberlebt Neustart). `main.ts` zeigt `simpleRoot` oder `advancedRoot`; das einzelne `<video>`-Element wandert je nach Modus zwischen Medien-Panel und Kinderansicht; die YouTube-Karte gilt in beiden Modi.
8. **Krabblermodus** (`kids.lockButtonsMode`): alle Knoepfe ausser dem Schloss sind `disabled`; NFC-Scans und Feedback laufen weiter.
9. Neue Werte: `pwa.parental.*` und `pwa.simple.*` in config/web.defaults.json (Typen, EXTRA_CONSTRAINTS, Doku).

## Tests und Stolpersteine
- Playwright: `npm run test:e2e` (startet `npm run dev`, Chromium mit Pixel-7-Profil, jede Datei in frischem Browser-Kontext). Browser einmalig mit `npx playwright install chromium` laden, oder einen installierten Browser nutzen: `PW_CHANNEL=msedge npm run test:e2e` (PowerShell: `$env:PW_CHANNEL='msedge'`). Die Abnahme in P1-07 lief mit dem Edge-Kanal; Playwright nutzt 2 Worker, weil der Vite-Dev-Server sonst bei vielen parallelen Seiten Verbindungen abbricht.
- Vitest laeuft zuverlaessig nur aus PowerShell (siehe 09-youtube-and-modifiers.md).
- jsdom: `<progress>`, `inputMode`, `PointerEvent` sind begrenzt vorhanden; Tests senden `new Event('pointerdown')`.
- Sichtbarkeit: `hidden` ueberschreibt `textContent` nicht - in Tests das Attribut pruefen, nicht den Text.

## Sicherheitsgrenzen: Spielzeit und Ruhezeit
- Regeln rein in `src/domain/kids/safety.ts` (`isQuietHour`, `restReason`, `remainingSeconds`, `localDateKey`); gleiche Start- und Endstunde heisst "keine Ruhezeit".
- `src/app/play-time-tracker.ts` zaehlt Sekunden waehrend `playing` (nur wenn `isKidsMode()`), 1-s-Takt, ein Tick zaehlt hoechstens 5 s (schlafender Tab), speichert alle 10 s und beim Stoppen in KV `kids.playTime`, rollt um Mitternacht (Ortszeit). Bei Ruhegrund: `stopPlayback()` + `onRest`.
- Durchsetzung auf allen Wegen: `registry.addGuard(...)` in composition/action-stack.ts weist local_*/youtube_* im Kindermodus mit `ERR_KIDS_QUIET_HOURS` / `ERR_KIDS_TIME_LIMIT` ab (Scan, Kachel, Bibliothek laufen alle durch `registry.execute`); der Tracker stoppt zusaetzlich Wiedergabe, die trotzdem startet (Play-Taste).
- Modifikationskarten (Stopp, Pause), Admin-Tag und Webhooks sind nicht eingeschraenkt; Eltern (Modus `advanced`) nie.
- Kinder-Feedback: Ton `rest` (😴, kein Vibrieren) ueber `toneForError`; `SimpleViewHandle.showRest()` fuer den Fall, dass der Tracker stoppt.
- Neue Fehlercodes haben Katalog-, Schema- und Textpflege (errors.ts, schemas/errors.v1.schema.json, strings.ts) - Android muss spiegeln.

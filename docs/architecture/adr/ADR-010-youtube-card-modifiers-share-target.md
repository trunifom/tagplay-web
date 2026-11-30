# ADR-010: YouTube-Karte mit Intent-Link, Modifikationskarten und Web Share Target

- Status: Akzeptiert (P1-06)
- Kontext: Tags sollen YouTube/YouTube Music, Schlummer-Timer und Steuerfunktionen ausloesen; Links aus der YouTube-App sollen per "Teilen" zugeordnet werden koennen. Chrome startet externe Apps nicht aus einem NFC-Scan, YouTube-Hintergrundwiedergabe laesst sich nicht umgehen, und versteckte Embeds sind verboten.
- Entscheidung:
  1. **1-Tap-Karte:** Executor zeigt eine Karte mit grossem Link (`intent://...;package=...;S.browser_fallback_url=...;end` auf Android, sonst https). Lokale Wiedergabe wird vorher pausiert.
  2. **Sichtbares Embed >= 200x200 px**, nur bei Aktion/Einstellung und aktivem Feature-Flag; kein Audio-Extrahieren.
  3. **Kindermodus-Sperre im Controller** (`ERR_YT_BLOCKED_IN_KIDS_MODE`).
  4. **Eigener `ModifierController` mit `SleepTimer`** (injizierte Uhr/Scheduler); Admin-Karte schaltet `ui.mode` ueber den ConfigStore (Override), gesperrt durch Feature-Flags.
  5. **Share Target per GET** mit Service-Worker-Navigation-Fallback; `ShareController` haelt den Link im Speicher und legt das Mapping erst bei "Jetzt zuordnen" an.
  6. **Alle neuen Werte als Settings** (`pwa.youtube`, `pwa.modifiers`, `pwa.share`) mit Constraints.
- Konsequenzen: Ein Tipp ist noetig, bevor YouTube oeffnet. Share und Intent sind nur auf Android-Chrome pruefbar (Risiko R-13, Test in P1-09). Die Admin-Karte hat bis zum Parental Gate (P1-07) keinen PIN-Schutz.
- Verworfen: automatischer `window.open` beim Scan (wird blockiert); POST-Share-Target (Dateien nicht noetig, GET reicht); verstecktes/winziges Embed (Policy-Verstoss); Timer ueber `setTimeout` allein (driftet bei Hintergrund, daher Uhr-basierte Restzeit).

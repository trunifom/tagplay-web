# Kindermodus und Elternsperre (TagPlay Web)

## Überblick

```mermaid
flowchart LR
  subgraph Domaene
    Gate[ParentalGate] --> Lim[AttemptLimiter]
    Gate --> Math[MathChallenge]
    Gate --> PinI[PinHasher Schnittstelle]
  end
  PinA[Pbkdf2PinHasher WebCrypto] -.implementiert.-> PinI
  Ctrl[ParentalController] --> Gate
  Ctrl -->|setOverride ui.mode / kids.*| Cfg[(ConfigStore)]
  Admin[ModifierController: Admin-Tag] --> Ctrl
  Dialog[Gate-Dialog] --> Ctrl
  Lock[Schloss in der Kinderansicht] --> Dialog
  Cfg -->|subscribe| Main[main.ts: Moduswechsel]
  Main --> Simple[Kinderansicht]
  Main --> Adv[Erweiterter Modus + Karte Kindersicherung]
  Pipe[ScanPipeline] -->|Outcome| Fb[ScanFeedback]
  Fb --> Simple
```

## Sequenz: Eltern verlassen den Kindermodus
```mermaid
sequenceDiagram
  participant K as Kinderansicht
  participant D as Gate-Dialog
  participant C as ParentalController
  participant G as ParentalGate
  participant S as ConfigStore
  K->>C: Schloss getippt: needsChallenge()
  C-->>K: ja
  K->>D: oeffnen (challenge())
  D->>C: unlock(challenge, antwort)
  C->>G: verify()
  G-->>C: ok (Entsperr-Sitzung startet)
  C->>S: setOverride('ui.mode','advanced')
  S-->>K: subscribe: simpleRoot ausblenden, advancedRoot zeigen
```

## Entscheidungen im Detail
- **Gate in der Domaene:** `ParentalGate` ist browserfrei (Uhr, Zufall und Hasher sind injiziert) und deshalb vollstaendig testbar; WebCrypto steckt im Adapter.
- **Nie aussperren:** Sperrtyp `pin` ohne Hash wirkt wie die Rechenaufgabe; die UI kann `pin` ohne PIN gar nicht erst waehlen.
- **Fehlversuche:** Zaehler und laufende Sperre liegen im Key-Value-Speicher (`parental.attempts`, Wanduhr) und ueberleben ein Neuladen; sonst koennte ein Kind nach jeweils wenigen Versuchen neu laden und die PIN unbegrenzt raten. Fallen Laden oder Speichern aus, laeuft der Zaehler im Speicher weiter und das Problem wird gemeldet (nie aussperren). Der Schutz richtet sich weiterhin gegen Kinder, nicht gegen Angreifer mit Zugriff auf den Browser (siehe R-14).
- **Moduswechsel ueber den ConfigStore:** `ui.mode` ist ein normaler Override; dadurch ist der Modus live, persistent und Teil des Einstellungsprofils.
- **Zwei Wurzeln, ein Videoelement:** `main.ts` blendet je Modus eine Wurzel aus; das `<video>`-Element zieht zwischen Medien-Panel und Kinderansicht um, die YouTube-Karte liegt ausserhalb beider.
- **Feedback getrennt von der Pipeline:** `feedbackFor(outcome)` ist eine reine Funktion; Vibration und Ton laufen ueber Adapter-Schnittstellen und duerfen nie einen Scan stoeren.
- **Texte zentral** (`src/ui/simple/texts.ts`) fuer spaetere Uebersetzung.

## Grenzen
Web NFC braucht einen ersten Tipp (R-15). Echtes Bildschirm-Pinning/Kiosk gibt es nur in der Android-App (`startLockTask()`). Cover-Bilder der Kacheln folgen (`visual.coverImageRef`).

## Sicherheitsgrenzen: Spielzeit und Ruhezeit
```mermaid
flowchart LR
  Scan[Scan / Kachel / Bibliothek] --> Reg[ActionExecutorRegistry.execute]
  Reg --> Guard{Guard: Kindermodus und<br/>Ruhegrund?}
  Guard -- ja --> Err[ERR_KIDS_QUIET_HOURS /<br/>ERR_KIDS_TIME_LIMIT]
  Guard -- nein --> Exec[Executor]
  Exec --> Player[MediaPlayer]
  Player -- playing --> Tracker[PlayTimeTracker]
  Tracker -- Limit erreicht --> Stop[stop + Ruhe-Feedback]
  Tracker --- KV[(kv: kids.playTime)]
```
Entscheidungen: Ein **Guard in der Registry** (statt Pruefungen in jedem Controller) deckt alle Ausloeser ab. Die Grenzen gelten nur im Kindermodus, damit Eltern beim Einrichten nichts verbrauchen. Gezaehlt wird lokale Wiedergabe; YouTube laeuft in einer anderen App und kann nicht gemessen werden (Start wird aber geprueft). Die Ruhezeit nutzt volle Stunden in Ortszeit; der Zaehler ist eine Erziehungshilfe und kein Schutz gegen Manipulation (Uhr umstellen, Browserdaten loeschen).

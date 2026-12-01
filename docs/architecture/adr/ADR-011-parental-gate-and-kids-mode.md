# ADR-011: Parental Gate in der Domaene, Kindermodus als eigene Ansicht

- Status: Akzeptiert (P1-07)
- Kontext: Kinder sollen TagPlay ohne Lesen und ohne Fehlbedienung nutzen; Eltern brauchen einen einfachen, aber wirksamen Weg zu Einstellungen und Daten. Die PWA kann weder Kiosk noch Bildschirm-Pinning erzwingen, und eine 4-stellige PIN ist technisch schwach.
- Entscheidung:
  1. **`ParentalGate` ist reine Domaenenlogik** mit Rechenaufgabe, Gedulds-Geste und PIN; Uhr, Zufall und PIN-Hasher werden injiziert. Der Hasher ist ein Adapter (PBKDF2-SHA256, Salt, Iterationszahl im Hash).
  2. **Fehlversuch-Sperre** (`maxFailedAttempts`, `lockoutSeconds`) schuetzt gegen Raten; zu kurzes Halten und nicht passende Antworttypen zaehlen nicht.
  3. **Nie aussperren:** `pin` ohne Hash faellt auf die Rechenaufgabe zurueck; PIN-Gate nur mit PIN waehlbar; PIN entfernen setzt den Typ zurueck.
  4. **Entsperr-Sitzung** (`unlockSessionMinutes`) vermeidet staendiges Fragen; `enterKidsMode` sperrt sofort wieder.
  5. **Moduswechsel nur ueber den ConfigStore** (`ui.mode`), der Admin-Tag nutzt denselben Weg ueber den `ParentalController`.
  6. **Kinderansicht als eigene Wurzel** (`src/ui/simple`): Symbole, Single-Tap, grosse Ziele aus Theme-Tokens, freundliche Fehler ohne Codes, Krabblermodus (Tasten `disabled`, NFC bleibt aktiv).
  7. **Playwright** fuer die Browser-Abnahme (Pixel-7-Profil, dev-Server), Komponententests weiter mit jsdom.
- Konsequenzen: Fehlversuch-Zaehler und Sperre werden im Key-Value-Speicher abgelegt (ueberleben Neuladen; ergaenzt nach dem Code-Review); die PIN schuetzt vor Kindern, nicht vor Angreifern (R-14). Web NFC braucht einen ersten Tipp (R-15).
- Verworfen: PIN im Klartext oder mit schnellem Hash (zu schwach); Sperre ueber Server oder Konto (Local-First); Moduswechsel per eigenem Zustand ausserhalb des ConfigStore (kein Live-Update, kein Profil); Kiosk per Fullscreen-API allein (umgehbar, Verhalten uneinheitlich).

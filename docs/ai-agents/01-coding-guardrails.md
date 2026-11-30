# Coding- und Sicherheits-Guardrails

1. Niemals EMV-APDUs (SELECT PPSE, GPO, READ RECORD) senden und niemals Kreditkarten-PANs lesen oder speichern.
2. 4-Byte-UIDs mit Praefix 08 (ISO 14443-3 Random UID) strikt als ERR_NFC_RANDOM_UID blockieren; 7-Byte-UIDs beginnend mit 08 NICHT blockieren.
3. Niemals auf Bestands-Tags schreiben (Tonies, Hotelkarten, Fremdkarten sind rein lesend).
4. Keine stummen catch {} Bloecke - alle fehlbaren Operationen liefern typisierte Result<T, TagPlayError>.
5. Keine hartcodierten Magiewerte - alle anpassbaren Parameter stammen aus ConfigStore (config/*.json + GUI-Overrides).
6. Keine Umgehung von YouTube-Richtlinien (keine versteckten Embeds < 200x200 px, keine Audio/Video-Trennung).
7. Nutzerdaten (Namen, Dateinamen, Links) nie per innerHTML ausgeben; nur textContent. Die Content Security Policy des Builds (src/pwa/csp.ts) darf nicht gelockert werden (kein unsafe-eval, keine fremden Skriptquellen); neue externe Quellen nur mit Begruendung und Test.
8. Barrierefreiheit: Textfarbe auf Primaer-/Warnfarbe immer ueber `--tp-on-primary` / `--tp-on-warning` (nie fest `text-white`); jedes interaktive Element und jeder Fortschrittsbalken hat einen zugaenglichen Namen; Farbwerte in config/ui.themes.json muessen theme-contrast.test.ts (4,5:1) bestehen. `npm run test:e2e` enthaelt die axe-Pruefung.

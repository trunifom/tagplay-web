# ADR-001: Zweistufige Umsetzung (PWA -> Native Kotlin) mit JSON-v1-Vertrag

- Status: Akzeptiert
- Kontext: Web NFC liest nur NDEF-Tags im Vordergrund von Chrome Android, waehrend Bestands-Tags (Hotelkarten, entsperrte Tonies) nativen Android-Zugriff benoetigen.
- Entscheidung: Zwei getrennte GitHub-Repositories (tagplay-web und tagplay-android), verbunden ueber identische JSON-Schemas v1, identische UID-Normalisierung (inkl. NfcV-LSB-Inversion auf Android) und automatisches 3-Stufen-Re-Linking lokaler Mediendateien.

# TagPlay Web - Local-First NFC Media & Action Player (PWA Prototype)

TagPlay Web ist der umfassende PWA-Prototyp (TypeScript / Vite) fuer Chrome auf Android und Desktop-Simulation.
Er validiert das komplette UX-Konzept (Einfacher Kindermodus + Erweiterter Modus), das Dual-Konfigurationssystem (Code-Settingdateien + Live-GUI), lokale Medienwiedergabe, Verlauf sowie das JSON-v1-Backup-Format fuer die Migration zu tagplay-android.

## Dokumentationen (4 getrennte Zielgruppen)
- Fuer KI-Agenten: AGENTS.md und docs/ai-agents/README.md
- Fuer Endnutzer: docs/user/README.md
- Fuer Projektleitung: docs/project-management/README.md
- Fuer Software-Architekten: docs/architecture/README.md

## Lokaler Schnellstart in VS Code (ab Task P1-01)
```bash
npm install
npm run dev
# Fuer echte Web-NFC-Tests auf Android via USB:
adb reverse tcp:5173 tcp:5173
```

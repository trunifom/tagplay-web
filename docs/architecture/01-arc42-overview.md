# arc42 Architektur-Uebersicht (TagPlay Web - PWA-Prototyp)

## 1. Qualitaetsziele
1. Zuverlaessigkeit & Fehlerfreiheit: Typisiertes Result<T, TagPlayError>, >= 90 % Coverage im Domaenenkern.
2. Kindgerechte & intuitive UX: Dual-Design (Einfacher Modus >= 64-80 dp + Parental Gate vs. Erweiterter Modus).
3. Konfigurierbarkeit: 3-stufige Config-Hierarchie (Code-Defaults -> Env-Overrides -> GUI-Overrides).
4. Portabilitaet & Datenschutz: 100 % Local-First, verlustfreier JSON-v1-Austausch zwischen tagplay-web und tagplay-android.

## 2. Schichtentrennung
- Domain: Plattformunabhaengige Regeln (UID-Normalisierung, Debounce, Aktions-Routing, Config-Merge, Error-Mapping).
- Adapters / Platform: NFC, Dateisystem (FSA/OPFS bzw. SAF), Medienwiedergabe, externe Intents.
- Storage: Dexie/IndexedDB (App 1) bzw. Room/DataStore (App 2).
- UI: Simple/Kids Mode + Advanced Mode auf derselben Datenbasis.

# Test- und Abnahmestrategie (TagPlay Web)

## Pyramide
```mermaid
flowchart TB
  Dev[Realgeraet: Checkliste 06, manuell] --> E2EP[Playwright Produktions-Build: Offline, Manifest, Share]
  E2EP --> E2E[Playwright Dev-Server: Kindermodus, Verwaltung, Export]
  E2E --> UI[Vitest + jsdom: Komponenten]
  UI --> App[Vitest: Controller mit echter IndexedDB]
  App --> Dom[Vitest: Domaenenkern, Coverage-Gates]
```

| Ebene | Werkzeug | Was sie findet |
| --- | --- | --- |
| Domaene | Vitest (node) | Logikfehler, Grenzwerte; Gates >= 95 % |
| Persistenz/App | Vitest + fake-indexeddb | Repository-, Rollback- und Controller-Fehler; Storage 100 % |
| Komponenten | Vitest + jsdom | DOM, Barrierefreiheit, Fehlermeldungen; Gates >= 90 % |
| Browser (Dev) | Playwright, Pixel-7-Profil | Zusammenspiel der Schichten, Layout, Tastatur, echte Downloads |
| Barrierefreiheit | axe-core in Playwright (WCAG 2.1 A/AA), alle Themes; Kontrast-Waechter fuer die Farbpaare | fehlende Namen, zu geringer Kontrast, ARIA-Fehler (axe findet etwa ein Drittel der Probleme: Tastatur- und Label-Tests bleiben noetig) |
| Browser (Build) | Playwright gegen `vite preview` | Service Worker, Offline, Manifest, Navigationsfallback |
| Geraet | Checkliste | Web NFC, FSA-Berechtigung, Media Session, WebAPK, Intent/Share |

## Warum mehrere Ebenen
Jede Ebene hat in dieser Phase einen Fehler gefunden, den die darunter nicht sah: Zufalls-UID/Entprellung (Domaene), "Start statt Toggle" (Integration), verlorenes "Jetzt zuordnen" und Symbol-Verlust (Komponenten/E2E), der Share-Target-Fehler mit `window.location` (nur der Offline-Test gegen den Build) und zu geringe Kontraste im dunklen und im Kinder-Theme (nur axe).

## Grenzen
Fakes ersetzen Hardware nicht (R-11, R-12, R-17). Die Checkliste macht diese Luecke sichtbar; ihre Ergebnisse gehoeren ins Abnahmeprotokoll.

## Browser-Matrix
| Ebene | Chromium (Pixel 7) | Firefox | WebKit (iPhone 14) |
| --- | --- | --- | --- |
| Unit/Integration (jsdom, fake-indexeddb) | Gate | - | - |
| E2E Dev-Server (`npm run test:e2e`) | Gate | informativ (`test:e2e:browsers`) | informativ |
| E2E Produktions-Build, Offline/Installierbarkeit | Gate | - | - |
| axe-Barrierefreiheit | Gate | uebersprungen (axe stuerzt in Firefox ab) | informativ |
Die Matrix folgt dem Produkt: Web NFC und der Medienordner-Zugriff gibt es nur in Chromium auf Android, daher ist Chromium das Gate; die anderen Engines erkennen engine-spezifische Fehler im uebrigen Code (siehe den gefundenen Klick-Verlust im Zuordnen-Dialog). Echte Geraete (Android-Chrome, NFC) bleiben Aufgabe der manuellen Checkliste.

# Lokale Medien: FSA, OPFS, Player und Media Session (TagPlay Web)

## Überblick

```mermaid
flowchart LR
  subgraph Domain
    PATH["path / library<br/>Pfade, Typ, Sortierung"]
    PERM["permission<br/>read-only Zustandsmaschine"]
  end
  subgraph Adapters
    FSA["fsa-adapter<br/>Picker, Scan, Resolve"]
    OPFS["OpfsCache"]
    PLAYER["MediaPlayer<br/>Queue · Resume · URL-Cleanup"]
    SESSION["MediaSessionAdapter"]
  end
  CTRL["MediaController<br/>(src/app)"]
  PIPE["ScanPipeline"] -->|"execute(local_*)"| CTRL
  CTRL --> FSA --> PERM
  CTRL --> PATH
  CTRL --> OPFS
  CTRL --> PLAYER --> SESSION
  CTRL -.->|"Resume"| DB[("IndexedDB")]
  UI["Media-Panel"] --> CTRL
  UI --> PLAYER
```

## Ablauf: Tag startet eine Datei

```mermaid
sequenceDiagram
  participant P as ScanPipeline
  participant C as MediaController
  participant F as FSA (read-only)
  participant O as OPFS-Cache
  participant M as MediaPlayer
  P->>C: execute(local_audio)
  C->>F: ensureAccess(read) je Medienordner
  C->>F: resolveFileHandle(relativePath) + getFile()
  C->>O: get/put (best effort)
  C->>M: playQueue([track], 0, resumeMs)
  M-->>C: onPosition (Intervall/Pause/Ende)
  C->>DB: savePlaybackState (ohne updatedAt)
```

## Entscheidungen
| Thema | Entscheidung |
| --- | --- |
| Zugriff | nur `mode: 'read'`; Berechtigung vor jedem Zugriff neu geprüft (ADR-009) |
| Pfade | selbst gebaute `relativePath`, nie `resolve()`; Segment-Validierung gegen Path Traversal |
| Mehrere Ordner | Suche in allen Medienordnern (neuester zuerst), Berechtigungsfehler hat Vorrang |
| Cache | OPFS nur für kleine Dateien, älteste zuerst verdrängt, Cache-Fehler blockieren nie |
| Player | ein `<video>`-Element für Audio und Video; Lazy-Loading pro Track; URL-Freigabe in jedem Pfad |
| Resume | ändert `updatedAt` nicht; bei Shuffle kein Ordner-Resume |
| Scan-Pipeline | `isActive()` entscheidet zwischen Toggle und Neustart (ADR-009) |

## Wiederholen und Zufall (Entscheidung)
Wiederholen (aus / ein Titel / ganze Liste) und Zufall sind Sache des **Players**, nicht des Controllers: Der Player kennt das Trackende (`ended`) und die Queue, liest `repeatMode` live aus der Konfiguration und kann Zufall zur Laufzeit ein- und ausschalten, ohne den laufenden Titel zu unterbrechen (er haelt die Originalreihenfolge in `source`). Der Controller entscheidet nur beim Start (`action.shuffle || pwa.media.shuffle`) und speichert bei gemischter Queue keine Position (`PositionReport.shuffled`). Die allgemeinen Werte sind **Web-Einstellungen** (`pwa.media.*`).

### Optionen pro Tag (Entscheidung)
Ein Tag kann Wiederholen und (bei Ordnern) die Reihenfolge selbst festlegen. Gespeichert wird das als **optionale Zusatzfelder** der Aktion (`repeatMode`, `shuffleMode`), nicht als Aenderung des Vertrags: `backup.v1.schema.json` verbietet zusaetzliche Felder nicht, `shuffle` bleibt das bekannte Pflichtfeld (true = zufaellig), und ein Leser ohne Kenntnis der neuen Felder spielt wie bisher. Kein Wert heisst "allgemeine Einstellung folgen". Vorrang: Knopf im Player > Tag > allgemeine Einstellung (der Knopf loescht den Tag-Override im Player). Die Android-App kennt die Felder nicht; sollen sie dort wirken, muss der geteilte Vertrag in **beiden** Repos erweitert werden (Regel 10).

## Grenzen des Browsers (ehrlich dokumentiert)
- Der Medienordner-Zugriff bleibt über Neustarts als Handle erhalten, die **Berechtigung** wird aber oft wieder `prompt`. Das löst "Zugriff erneuern" per Klick oder die Berechtigungsanfrage beim NFC-Scan aus.
- Chrome ohne Gerät-Display: Wiedergabe im Hintergrund hängt von der PWA/Browser-Einstellung ab; lokale Dateien funktionieren am zuverlässigsten (Pflichtenheft 2.2).
- `showDirectoryPicker` gibt es nur in Chromium; ohne ihn zeigt die UI einen Hinweis.
- Headset-Abziehen pausiert das Betriebssystem, nicht die App.

## Qualitätsnachweise
Pfad-Sicherheit, Berechtigungs-Matrix, `AbortError`, Scan-Grenzen, OPFS-Eviction und `close()`, Player-Zustandsautomat inkl. veralteter Ladevorgänge und URL-Freigabe, Media-Session-Handler und Positionsregeln, Controller-Resume, sowie ein End-to-End-Test mit echter IndexedDB.

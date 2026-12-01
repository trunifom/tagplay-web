# YouTube-Karte, Modifikationskarten und Share Target (TagPlay Web)

## Überblick

```mermaid
flowchart LR
  Tag[Tag-Scan] --> Pipeline[ScanPipeline]
  Pipeline --> Registry[ActionExecutorRegistry]
  Registry --> YT[YouTubeController]
  Registry --> Mod[ModifierController]
  YT -->|pausiert| Player[MediaPlayer]
  YT --> Card[YouTube-Karte: Intent-Link / Embed]
  Mod --> Timer[SleepTimer]
  Mod --> Player
  Mod -->|ui.mode| Config[ConfigStore]
  Share[Teilen aus YouTube] -->|GET /share-target| SW[Service Worker: App-Shell]
  SW --> ShareC[ShareController]
  ShareC -->|assignTo| Maps[(MappingRepository)]
```

## Entscheidungen im Detail
- **Karte statt Auto-Start:** Eine Webseite darf eine App nur aus einer frischen Nutzergeste starten. Der NFC-Scan zaehlt nicht. Deshalb zeigt der Executor eine Karte mit einem `intent://`-Link (Android) mit `S.browser_fallback_url`; ohne installierte App oeffnet Chrome die https-Adresse.
- **Embed-Policy:** kein verstecktes Embed; Breite und Hoehe konfigurierbar, aber >= 200 px (Min-Wert in Domaene und Settings-Constraints). youtube-nocookie ist Standard.
- **Kindermodus:** Sperre im Controller (`ui.mode` + `kids.blockExternalLinks`), nicht in der UI, damit jeder Pfad (Scan, Simulator, QR) geschuetzt ist.
- **Sleep-Timer** rechnet die Restzeit aus einer injizierten Uhr; das UI-Intervall zeichnet nur und wird beim Ende entfernt. "Titel zu Ende" setzt `stopAfterCurrentTrack` am Player, bis `ended`/`idle` den Timer abschliesst.
- **Share Target (GET):** Manifest `share_target` -> `/share-target?title&text&url`. Der Service Worker beantwortet die Navigation mit der App-Shell (Navigation-Fallback), die Seite liest die Query, bereinigt die URL (`history.replaceState`) und haelt den Link nur im Speicher, bis ein Tag zugeordnet wird.
- **Manifest als Modul** (src/pwa/manifest.ts): von vite.config.ts importiert und per Test geprueft (Pfad-Gleichheit mit `SHARE_TARGET_PATH`).

## Player-Modus und automatisches Oeffnen (Entscheidung)
`pwa.youtube.playerMode` (Standard `embedded`) zeigt den sichtbaren Player in der Karte; er ersetzt die frueher noetige Kombination aus `media.youtubeOpenMode` und dem geteilten Funktionsschalter, die in der Praxis nicht auffindbar war (beide bleiben als Altweg gueltig). `pwa.youtube.autoOpenBrowser` versucht beim Scan `window.open`; weil Browser das ohne frische Beruehrung blockieren, bleibt die Karte immer der verlaessliche Weg und weist bei Blockade darauf hin. Ein verstecktes oder Audio-only-Abspielen bleibt ausgeschlossen (YouTube-Richtlinie).

## Grenzen
Intent-Links und Share Target funktionieren nur in Chrome auf Android (installierte PWA fuer Share); Hintergrundwiedergabe von YouTube haengt vom Abo ab (siehe Nutzerdoku). Admin-Karte ohne PIN bis P1-07.

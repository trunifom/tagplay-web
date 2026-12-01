# YouTube-Karte, Modifikationskarten und Share Target (P1-06)

Leitfaden fuer KI-Agenten. Alle Bausteine haben Tests (tests/unit/youtube-*.test.ts, sleep-timer, modifier-/share-/youtube-controller, p106-ui, p106-integration).

## Bausteine
| Datei | Aufgabe |
| --- | --- |
| src/domain/youtube/intent.ts | `buildYouTubeLink(target, { withBrowserFallback })` baut `intent://host/path#Intent;package=...;scheme=https;S.browser_fallback_url=<url>;end`. Pakete: YouTube `com.google.android.youtube`, YT Music `com.google.android.apps.youtube.music`. Playlists: `&list=`, `&playnext=1` nur fuer YouTube. |
| src/domain/youtube/embed.ts | `validateEmbedSize` (>= 200x200 px, Pflicht-Policy: kein verstecktes Embed) und `buildEmbedUrl` (youtube-nocookie optional, `/embed/ID` bzw. `/embed/videoseries?list=`). |
| src/domain/youtube/share.ts | `parseShareParams(search)` liest `title`/`text`/`url` des Share Targets (nur https, url bevorzugt, sonst https-URL aus text). `SHARE_TARGET_PATH = '/share-target'`. |
| src/domain/media/sleep-timer.ts | `SleepTimer`: idle / running / finishing, 1 bis 1440 min, Uhr und Scheduler injizierbar. |
| src/app/youtube-controller.ts | Executoren fuer youtube_video / youtube_music_track / youtube_playlist; zeigt eine Karte (1-Tap-Link), pausiert lokale Wiedergabe zuerst. |
| src/app/modifier-controller.ts | Executoren fuer modifier_sleep_timer / modifier_playback_control / modifier_admin_mode; besitzt den Timer. |
| src/app/share-controller.ts | Geteilter Link -> wartende Zuordnung -> `assignTo(tagKey)` legt das Mapping an. |
| src/pwa/manifest.ts | Manifest inkl. `share_target` (GET), von vite.config.ts importiert. |
| src/ui/shared/youtube-card.ts, sleep-timer-panel.ts, share-panel.ts | Darstellung (nur textContent). |

## Regeln (nicht verletzen)
1. **Kein verlaesslicher Auto-Start externer Apps.** Chrome startet Apps nur aus einer frischen Beruehrung. Ein Scan zeigt daher immer eine Karte mit grossem `<a>`-Link (Intent auf Android, sonst https). Die Einstellung `pwa.youtube.autoOpenBrowser` versucht zusaetzlich `window.open(httpsUrl)` (Dep `openLink`; ohne `noopener`-Feature, weil `window.open` dann immer `null` liefert und "blockiert" nicht erkennbar waere; `opener` wird von Hand gekappt). Liefert es `null`, setzt der Controller `card.autoOpenBlocked` und die Karte zeigt einen Hinweis. Im Kindermodus kommt `ERR_YT_BLOCKED_IN_KIDS_MODE` vor jedem Oeffnen.
2. **Embed nie versteckt:** immer sichtbar, mindestens 200x200 px (`pwa.youtube.embedWidthPx/HeightPx`). Der Player erscheint bei `pwa.youtube.playerMode === 'embedded'` (Standard, nur Web) ODER, wie frueher, wenn Aktion bzw. `media.youtubeOpenMode` embedded verlangt UND `features.enableEmbeddedYouTubePlayer` an ist; `playerMode: 'card'` zeigt nur die Knoepfe. Kein Audio-Extrahieren. Die Karte laesst die iframe-Breite auf die Karte wachsen (`min(widthPx, 320)` bis `2 * widthPx`), die Hoehe bleibt das Attribut (>= 200).
3. **Kindermodus:** `ui.mode === 'simple'` und `kids.blockExternalLinks` -> `ERR_YT_BLOCKED_IN_KIDS_MODE`; es wird nichts angezeigt.
4. **Modifikationskarten** sind per `features.enableModificationCards` gesperrt (sonst `ERR_CONFIG_SCHEMA_INVALID`), die Admin-Karte zusaetzlich per `features.enableAdminTag` (sonst `ERR_PARENTAL_GATE_FAILED`). Der echte Eltern-Schutz (PIN/Gate) folgt in P1-07.
5. **Sleep-Timer:** mit `finishCurrentTrack` laeuft der aktuelle Titel zu Ende (der Player springt nicht weiter, `stopAfterCurrentTrack`), sonst wird sofort pausiert (Position bleibt fuer Resume).
6. **Share Target:** die Route `/share-target` beantwortet der Service Worker (Navigation-Fallback auf index.html); die Seite liest die Query beim Start und raeumt die URL per `history.replaceState` auf. Nichts wird gespeichert, bevor der Nutzer einen Tag zuordnet. `SHARE_TARGET.action` und `SHARE_TARGET_PATH` muessen identisch bleiben (Test).
7. Neue Settings: `pwa.youtube.*`, `pwa.modifiers.sleepTimerPresetsMin`, `pwa.share.enabled` in config/web.defaults.json (+ Typen, EXTRA_CONSTRAINTS, Doku).

## Verdrahtung (src/main.ts)
Controller werden neben dem MediaController erzeugt; ein gemeinsames `ActionExecutorRegistry` nimmt alle Executoren auf. `ShareController.consumeLocation` laeuft beim Start; "Jetzt zuordnen" im Scan-Panel ruft `assignTo`.

## Stolpersteine
- Tests in der Bash-Shell des Tools scheiterten ("failed to find the runner"); `npx vitest` aus PowerShell starten.
- jsdom-Tests brauchen `// @vitest-environment jsdom` in der ersten Zeile.

## Webhooks (webhook_http)
- `src/app/webhook-controller.ts`: Executor. Reihenfolge der Pruefungen: Funktionsschalter -> Kindermodus -> https ohne Zugangsdaten (`webhookHost`) -> Host-Liste (`hostAllowed`) -> Rueckfrage -> fetch. Rueckfrage "Nein" ist `ok`, kein Fehler. Fehler: `ERR_ACTION_UNAVAILABLE` (blockiert) bzw. `ERR_WEBHOOK_FAILED` (Netz/Zeit).
- Die Anfrage ist bewusst `mode: 'no-cors'`, `credentials: 'omit'`, `referrerPolicy: 'no-referrer'`, ohne Header/Body: kein Preflight, keine Secrets. Folge: Der Erfolg ist nicht pruefbar (opake Antwort).
- Die volle Adresse darf nie in Logs, Fehlerdetails oder Dialoge (nur Host); sie kann ein Geheimnis enthalten und steht im Backup (Doku warnt).
- UI: `ui/shared/webhook-confirm.ts` (Abbrechen hat den Fokus, Escape = Nein), Zuordnen-Dialog zeigt den Typ nur mit `deps.webhooks` (= `features.enableWebhooks`), nie beim Neu-Verknuepfen.
- CSP `connect-src` enthaelt `https:`; nicht weiter lockern (kein `http:`, kein `*`), `csp.test.ts` prueft das.
- Neuer Katalog-Steuertyp `hostList` (catalog.ts, settings-panel.ts, `HOST_PATTERN` in constraints.ts): jeder neue Typ braucht Zweige in catalog.test.ts.

# Lokale Medien (P1-05) - Playbook fuer KI-Agenten

## Bausteine
| Modul | Ort | Aufgabe |
| --- | --- | --- |
| Pfad-Helfer, `classifyFile`, `sortByName`, `shuffled` | src/domain/media/path.ts, library.ts | reine Logik (Pfade, Typ, Sortierung) |
| `ensureAccess` / `queryAccess` | src/domain/media/permission.ts | Berechtigungs-Zustandsmaschine (nur `read`) |
| `pickMediaDirectory`, `scanDirectory`, `resolveFileHandle`, ... | src/adapters/fsa-adapter.ts | File System Access |
| `OpfsCache`, `cacheKeyFor` | src/adapters/opfs-cache.ts | optionaler OPFS-Cache |
| `MediaPlayer` | src/adapters/media-player.ts | Audio/Video-Wiedergabe mit Queue, Resume-Meldungen, URL-Cleanup |
| `MediaSessionAdapter` | src/adapters/media-session-adapter.ts | Sperrbildschirm-Steuerung, Metadaten, Positionsanzeige |
| `MediaController` | src/app/media-controller.ts | verbindet alles, liefert die Executoren |
| `renderMediaPanel` | src/ui/shared/media-panel.ts | Ordnerverwaltung + Mini-Player |

## Harte Regeln (Pflichtenheft 8.1, AGENTS.md Regel 4)
1. **Nur lesen:** `showDirectoryPicker({ mode: 'read' })`, `queryPermission/requestPermission({ mode: 'read' })`. Nirgends wird in Medienordner geschrieben.
2. **`relativePath` selbst bauen** (`joinRelativePath`: `parent + "/" + name`), **nie** `FileSystemDirectoryHandle.resolve()`. Ein Test beobachtet, dass `resolve` nicht aufgerufen wird.
3. **Pfade sind unvertrauenswuerdig** (kommen aus Backups): `splitRelativePath` lehnt `..`, `.`, leere Segmente, absolute Pfade und `\` ab (`ERR_MEDIA_FILE_NOT_FOUND`).
4. **`AbortError` des Pickers** (Dialog geschlossen) ist kein Fehler: `pickMediaDirectory` liefert `ok(null)`.
5. **Berechtigung vor jedem Zugriff pruefen** (`ensureAccess`), sie kann jederzeit entzogen sein. `requestIfNeeded: true` nur innerhalb einer Nutzer-Geste (Klick oder Web-NFC-Lesung).
6. **OPFS-Schreiben:** immer `await writable.close()` (Flush). Cache ist best effort; Fehler gehen nur an `onIssue`, die Wiedergabe laeuft mit der Originaldatei weiter.
7. **Object-URLs freigeben:** `MediaPlayer` ruft `revokeObjectURL` bei jedem Trackwechsel, bei `stop()`, Fehlern und `dispose()`.

## Berechtigungs-Zustaende
`granted` -> lesen. `prompt` (typisch nach Neustart) -> in einer Geste `requestPermission`, sonst `ERR_MEDIA_PERMISSION_REVOKED` + UI-Button "Zugriff erneuern". `denied` -> `ERR_MEDIA_PERMISSION_REVOKED`. Ohne Permission-API wird einfach gelesen.
Bei mehreren Medienordnern sucht der Controller den Pfad in allen (neuester zuerst) und meldet den **Berechtigungsfehler vor "nicht gefunden"** (der Nutzer kann ihn beheben).

## Player
- `playQueue(tracks, startIndex, startPositionMs)`: Dateien werden **lazy** je Track geladen; ein veralteter Ladevorgang (`loadToken`) kann einen neueren nie ueberschreiben.
- `play()` wird sofort aufgerufen (innerhalb der Geste); Resume-Position wird bei `loadedmetadata` gesetzt (Position hinter dem Ende wird ignoriert).
- `onPosition` meldet alle `media.resumeSaveIntervalSec`, bei Pause, Stopp und Trackwechsel; `finished: true` = Track zu Ende.
- Lautstaerke wird auf `kids.maxVolumePercent` begrenzt (live ueber `applyVolume()`).
- **Wiederholen** (`pwa.media.repeatMode`: off/one/all) wird beim Trackende **live** gelesen (`PlayerSettings.repeatMode`): `one` setzt `currentTime = 0` und ruft `play()` (kein Neuladen der Datei), `all` laedt nach dem letzten Titel Track 0 (eine Queue mit einem Titel verhaelt sich wie `one`); `next()` am Ende springt nur bei `all` an den Anfang. `stopAfterCurrentTrack` (Schlummer-Timer) hat Vorrang.
- **Zufall** liegt im Player, nicht im Controller: `playQueue(tracks, startIndex, startMs, shuffle)` spielt den Starttrack zuerst und mischt den Rest (`random` ist injizierbar); `setShuffle(on)` mischt/ordnet die noch kommenden Titel waehrend der Wiedergabe um (`source` haelt die Originalreihenfolge). `PositionReport.shuffled` sagt dem Controller, dass der Index nicht gespeichert werden darf. Der Controller schaltet Zufall per `resolveShuffle(action, pwa.media.shuffle)` ein (Tag vor allgemeiner Einstellung; `shuffleMode: 'off'` erzwingt die Reihenfolge) und beginnt dann an einer zufaelligen Stelle.
- **Optionen pro Tag:** `TagAction` hat fuer `local_audio/local_video/local_folder_playlist` das optionale Feld `repeatMode` (`off|one|all`) und fuer Ordner `shuffleMode` (`default|on|off`; `shuffle` bleibt das Vertragsfeld, true = zufaellig). Pure Helfer in `src/domain/actions/playback-options.ts` (`playbackOptionsOf`, `withPlaybackOptions`, `resolveShuffle`, `overriddenOptions`). Der Controller uebergibt `repeat` an `playQueue(..., shuffle, repeatMode)`; der Player haelt `repeatOverride` (`null` = allgemeine Einstellung), `setRepeatOverride(null)` wird vom Wiederholen-Knopf des Players aufgerufen (Knopf gewinnt). `PlayerSnapshot.repeatMode` ist der wirksame Wert. Ein neues `playQueue` setzt den Override immer neu.
- **Erneut scannen / Entfernen pro Tag:** zwei weitere optionale Felder `rescanMode` (`toggle_pause|stop|restart|next|ignore`; `next` nur fuer Ordner, `withPlaybackOptions` verwirft es bei Einzeldateien) und `removeMode` (`pause|continue`). `PlaybackOptions` hat jetzt `repeat, shuffle, rescan, remove` (`DEFAULT_PLAYBACK_OPTIONS` = alles Standard); Helfer `rescanModeOf`, `removeModeOf`. Die Wirkung liegt in der Pipeline (siehe 07). `MediaController.stop()`/`next()` delegieren an den Player; `ExecutionContext.fresh` laesst `playFile` ohne gespeicherte Position und `playFolder` bei Titel 1 beginnen.
- `PlayerSnapshot` enthaelt `shuffled` und `repeatMode`; `notifySettingsChanged()` loest ein Redraw aus (die Einstellung kann ueber die GUI kommen).
- `isActive()` (loading/playing/paused) steuert in der Scan-Pipeline **Start statt Toggle**, wenn nichts mehr laeuft.
- `previous()`: >3 s gespielt oder erster Track -> Neustart des Tracks, sonst vorheriger Track.
- `media.pauseOnHeadsetUnplug` greift im Browser **nicht** (das uebernimmt das Betriebssystem/Chrome); die Einstellung ist fuer die Android-App relevant.

## Resume
- Einzeldatei: `mapping.playbackState` ueber `savePlaybackState` (fertig -> 0).
- Ordner: `action.resumeTrackIndex/resumePositionMs` ueber `saveFolderResume`; fertiger Track -> naechster Index, letzter -> 0. **Bei `shuffle` wird kein Resume gespeichert.**
- Beide Speichern **aendern `updatedAt` nicht** (sonst wuerde Hoeren Backup-Merges verfaelschen).

## Aktionen
`MediaController.registerExecutors(registry)` registriert `local_audio`, `local_video`, `local_folder_playlist`. `sortMode: "default"` verwendet `pwa.media.defaultSortMode`; unbekannte Werte sortieren aufsteigend (loest R-09 zu `sortMode` teilweise: erlaubt sind `name`, `name_desc`, `default`).

## Einstellungen (pwa.media.* in config/web.defaults.json)
`audioExtensions`, `videoExtensions`, `folderScanMaxDepth`, `folderScanMaxFiles`, `opfsCacheEnabled`, `opfsCacheMaxFileMb`, `positionStateMinDurationSec`, `defaultSortMode`; dazu bestehend: `media.seekStepSeconds`, `media.resumeSaveIntervalSec`, `kids.maxVolumePercent`, `storage.pwaOpfsCacheLimitMb`. Alles live ueber `getSettings()`.

## Tests
Fakes: `tests/unit/fake-fs.ts` (Dateibaum), skriptbares `FakeMedia`-Element (media-player.test.ts), In-Memory-OPFS (opfs-cache.test.ts). Integration mit echter IndexedDB: media-integration.test.ts (Simulator -> Wiedergabe -> Resume).

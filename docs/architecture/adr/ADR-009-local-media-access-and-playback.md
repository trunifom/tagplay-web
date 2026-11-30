# ADR-009: Lokale Medien mit read-only File System Access, OPFS-Cache und tag-getriebener Wiedergabe

- Status: Akzeptiert (P1-05)
- Kontext: Lokale Hörspiele und Videos sollen per Tag starten, ohne Upload und mit minimalen Rechten. Chrome (132+) bietet die File System Access API; Handles lassen sich in IndexedDB speichern, die Berechtigung muss aber oft erneuert werden. Auf Android liefert `FileSystemDirectoryHandle.resolve()` opake Ergebnisse. Der Player muss Resume, Folder-Playlists, Media-Session-Steuerung und saubere Ressourcenfreigabe liefern.
- Entscheidung:
  1. **Least Privilege:** Picker und Berechtigungsabfragen ausschließlich mit `mode: 'read'`. Berechtigung wird vor jedem Zugriff neu geprüft; `requestPermission` nur innerhalb einer Nutzer-Geste. Fehlende Berechtigung ist `ERR_MEDIA_PERMISSION_REVOKED` mit 1-Tap-Erneuerung in der UI.
  2. **Eigene Pfadbildung:** `relativePath` entsteht rekursiv per Konkatenation; gespeicherte Pfade werden als unvertrauenswürdig segmentweise validiert (Path-Traversal-Schutz).
  3. **OPFS als optionaler, begrenzter Cache** für kleine Dateien (Größe und Gesamtlimit konfigurierbar), Verdrängung älteste zuerst, immer `close()`; Fehler sind nie fatal.
  4. **Ein `MediaPlayer`** über ein Media-Element mit lazy geladener Queue, Rennschutz (`loadToken`) und garantierter `revokeObjectURL`-Freigabe; Lautstärke durch `kids.maxVolumePercent` begrenzt.
  5. **Resume getrennt von `updatedAt`** (Einzeldatei: `playbackState`, Ordner: `resumeTrackIndex/PositionMs`), bei Shuffle kein Ordner-Resume.
  6. **`MediaController` (Schicht `src/app`)** orchestriert FSA, Cache, Player und Repositories und stellt die Executoren der drei lokalen Aktionstypen bereit; die Domäne bleibt browserfrei.
  7. **Start statt Toggle:** Die Scan-Pipeline fragt `playback.isActive()`; ist nichts mehr geladen (gestoppt, beendet, Fehler), startet derselbe Tag erneut, statt Pause umzuschalten oder ignoriert zu werden. Dieser Fehler wurde im End-to-End-Test entdeckt.
- Konsequenzen: Nach Browser-Neustart ist oft ein Klick (oder der NFC-Scan als Geste) nötig. Mehrere Medienordner werden durchsucht (Kosten: ein Lookup je Ordner). `media.pauseOnHeadsetUnplug` bleibt im Web wirkungslos (Plattformverhalten).
- Verworfen: Schreibzugriff (unnötige Rechte); `resolve()` (opake Android-Pfade); Cache für alle Dateien (Speicherdruck); getrenntes Audio-/Video-Element (doppelte Logik).

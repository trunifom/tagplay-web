# ADR-007: Atomarer Backup-Import mit Konfliktmodi und Rollback

- Status: Akzeptiert (P1-03)
- Kontext: Das Pflichtenheft verlangt transaktionalen Rollback ("niemals halben Import anwenden") und einen Konfliktlösungs-Dialog mit *Zusammenführen*, *Überschreiben* und *Vollständig ersetzen*. Einstellungen liegen im ConfigStore (eigene Persistenz), Zuordnungen und Verlauf in Dexie; beides lässt sich nicht in einer Transaktion schreiben.
- Entscheidung:
  1. **Validieren und planen ohne Schreibzugriff.** `validateBackup` + `planImport` sind reine Funktionen; derselbe Plan speist die Vorschau im Dialog und den echten Import (die Vorschau-Zahlen sind per Test identisch mit dem Ergebnis).
  2. **Konfliktschlüssel ist `tagKey`.** `merge`: neuere `updatedAt` gewinnt (gleich alt -> lokal bleibt); `overwrite`: Backup gewinnt; `replace`: lokal löschen, Backup übernehmen. Die lokale ID bleibt bei Konflikten bestehen (Verlauf verweist darauf), fremde ID-Kollisionen bekommen neue IDs; frühestes `createdAt` bleibt.
  3. **Mappings und History in einer Dexie-Transaktion**; erst danach Einstellungen über einen Port. Scheitern die Einstellungen, wird die Datenbank aus dem vor dem Import gelesenen Snapshot wiederhergestellt. Scheitert auch das, wird ein kombinierter Fehler gemeldet und protokolliert.
  4. **Nur geteilte Einstellungs-Wurzeln** gehen in/aus dem Backup (ADR-006); `replace` behält `pwa`-Overrides.
  5. `savePlaybackState` ändert `updatedAt` nicht, damit Abspielen eine Zuordnung nicht "neuer" macht und Merge-Entscheidungen verfälscht.
- Konsequenzen: Der Einstellungs-Schritt ist nicht Teil der DB-Transaktion; das Rollback ist "best effort" mit Fehlermeldung im Worst Case. Ein Fehler beim Wiederherstellen ist extrem selten (zweiter Schreibfehler direkt nach dem ersten) und wird im Diagnoselog sichtbar.
- Verworfen: Einstellungen zuerst schreiben (Rollback der Settings komplizierter); alles in einer Transaktion (Settings-Store nutzt eigene Persistenz); Konfliktschlüssel `id` (IDs sind zwischen Geräten nicht stabil).

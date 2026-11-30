# Medien und YouTube

> Stand: Die Erkennung und Pruefung von YouTube-Links ist umgesetzt (Task P1-02). Das Zuordnen per Oberflaeche und die Wiedergabe folgen in P1-05 bis P1-08.

## Welche YouTube-Links funktionieren?
TagPlay erkennt diese Link-Arten und raeumt sie automatisch auf:

| Link-Art | Beispiel |
| --- | --- |
| Video | `https://www.youtube.com/watch?v=dQw4w9WgXcQ` |
| Kurzlink | `https://youtu.be/dQw4w9WgXcQ` |
| Shorts | `https://www.youtube.com/shorts/dQw4w9WgXcQ` |
| YouTube-Music-Titel | `https://music.youtube.com/watch?v=dQw4w9WgXcQ` |
| Playlist | `https://www.youtube.com/playlist?list=PL...` |
| Video in Playlist | `...watch?v=<ID>&list=<PLAYLIST>` |

- Tracking-Anhaenge wie `?si=...` werden entfernt. Die Startzeit (`t=90`, `t=1m30s`) und die Playlist bleiben erhalten.
- Aus Sicherheitsgruenden werden nur YouTube-Adressen mit `https` akzeptiert. Links anderer Seiten oder andere Link-Arten (zum Beispiel `javascript:` oder `file:`) werden abgelehnt.

## Gut zu wissen: Hintergrundwiedergabe
Mit kostenlosem YouTube bzw. YouTube Music stoppt die Wiedergabe, sobald der Bildschirm ausgeht. Fuer Hoerspiele bei ausgeschaltetem Display eignen sich lokale Dateien oder ein YouTube-Music-Premium-Abo. TagPlay umgeht diese Regeln nicht.

## Lokale Dateien
Die Auswahl lokaler Ordner und die Wiedergabe folgen in Task P1-05.

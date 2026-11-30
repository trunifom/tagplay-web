# ADR-012: Vier-Tab-Verwaltung und katalogbasierte Settings-GUI

- Status: Akzeptiert (P1-08)
- Kontext: Der Erweiterte Modus braucht Zuordnen, Bibliothek, Verlauf, Diagnose und eine vollstaendige Settings-GUI mit Markierung, Reset und Profilen. Es gibt mehr als 60 Einstellungen in sechs Kategorien, die mit der Config-Engine konsistent bleiben muessen.
- Entscheidung:
  1. **Settings-GUI aus einem Katalog** (`src/domain/config/catalog.ts`) statt einzelner Formulare; Konsistenz mit der Engine per Test.
  2. **Nichts Ungueltiges im Store:** Panel-Pruefung mit verstaendlichen Meldungen plus Engine-Pruefung; Controls springen auf den gespeicherten Wert zurueck.
  3. **Bibliothek im Speicher gefiltert**, Defekt-Status aus dem Verlauf abgeleitet (letzter Scan je Mapping).
  4. **`LibraryController`** buendelt Zuordnen/Bearbeiten/Re-Link/Loeschen/Abspielen/Verlauf und benachrichtigt Ansichten.
  5. **Ein Zuordnen-Dialog** fuer neue Tags und Re-Link; Aktionen entstehen ueber bestehende Parser und `MediaController`.
  6. **Tab-Leiste mit WAI-ARIA-Tabs**, Auswahl in localStorage (nur Komfort).
  7. **Destruktive Aktionen mit Rueckfrage** (Loeschen, Verlauf leeren, alles zuruecksetzen).
- Konsequenzen: Neue Einstellungen muessen im Katalog gepflegt werden (R-16). Das Medien-Panel wird in zwei Haelften gerendert (Player: Start-Tab, Ordner: Settings-Tab).
- Verworfen: Formular je Einstellung von Hand (hohe Fehlerquote, viel Duplikat); Schema-getriebene Generierung aus settings.v1.schema.json (Schema ist unvollstaendig, siehe R-05); Dateipruefung aller Zuordnungen beim Laden der Bibliothek (braucht Berechtigung/Geste und ist langsam).

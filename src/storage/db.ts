import Dexie from 'dexie';
import type { EntityTable } from 'dexie';
import type { JsonValue } from '../domain/json';

/** Eine Zeile pro ueberschriebenem Einstellungs-Blatt, z. B. { path: "nfc.debounceMs", value: 1500 }. */
export interface SettingsOverrideRow {
  path: string;
  value: JsonValue;
}

/**
 * Zentrale IndexedDB (Dexie). P1-01 legt nur `settings_overrides` an;
 * P1-03 erweitert das Schema um mappings, history und media_handles (neue Version, kein Datenverlust).
 */
export class TagPlayDb extends Dexie {
  declare settings_overrides: EntityTable<SettingsOverrideRow, 'path'>;

  constructor(name = 'tagplay') {
    super(name);
    this.version(1).stores({
      settings_overrides: 'path',
    });
  }
}

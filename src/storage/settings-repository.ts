import { mapDomError } from '../domain/error-mapper';
import type { TagPlayError } from '../domain/errors';
import type { OverrideRepository } from '../domain/config/config-store';
import { flattenLeaves, setAtPath } from '../domain/config/paths';
import type { JsonObject } from '../domain/json';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { SettingsOverrideRow, TagPlayDb } from './db';

/** Bildet IndexedDB-/Dexie-Fehler auf das kanonische Fehlermodell ab. */
export function mapStorageError(error: unknown): TagPlayError {
  return mapDomError(error, 'storage');
}

/** Persistiert GUI-Overrides in IndexedDB (Tabelle settings_overrides). */
export class DexieOverrideRepository implements OverrideRepository {
  private readonly db: TagPlayDb;

  constructor(db: TagPlayDb) {
    this.db = db;
  }

  async load(): Promise<Result<JsonObject>> {
    try {
      const rows = await this.db.settings_overrides.toArray();
      const overrides: JsonObject = {};
      for (const row of rows) {
        // Zeilen mit unsicheren Pfaden (nur durch Manipulation moeglich) werden nie uebernommen.
        setAtPath(overrides, row.path, row.value);
      }
      return ok(overrides);
    } catch (error) {
      return err(mapStorageError(error));
    }
  }

  async save(overrides: JsonObject): Promise<Result<void>> {
    const rows: SettingsOverrideRow[] = flattenLeaves(overrides).map(([path, value]) => ({
      path,
      value,
    }));
    try {
      // Atomar: bei einem Fehler wird die Transaktion zurueckgerollt, der alte Stand bleibt erhalten.
      await this.db.transaction('rw', this.db.settings_overrides, async () => {
        await this.db.settings_overrides.clear();
        await this.db.settings_overrides.bulkPut(rows);
      });
      return ok(undefined);
    } catch (error) {
      return err(mapStorageError(error));
    }
  }
}

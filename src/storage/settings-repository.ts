import { mapDomError } from '../domain/error-mapper';
import type { TagPlayError } from '../domain/errors';
import type { OverrideRepository } from '../domain/config/config-store';
import { flattenLeaves, setAtPath } from '../domain/config/paths';
import type { JsonObject } from '../domain/json';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { SettingsOverrideRow, TagPlayDb } from './db';

/** Maps IndexedDB/Dexie errors onto the canonical error model. */
export function mapStorageError(error: unknown): TagPlayError {
  return mapDomError(error, 'storage');
}

/** Persists GUI overrides in IndexedDB (table settings_overrides). */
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
        // Rows with unsafe paths (only possible through tampering) are never accepted.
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
      // Atomic: on an error the transaction is rolled back and the old state is preserved.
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

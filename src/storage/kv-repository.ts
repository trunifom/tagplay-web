import type { JsonValue } from '../domain/json';
import type { Result } from '../domain/result';
import type { TagPlayDb } from './db';
import { guard } from './guard';

/**
 * Tiny key-value store for app state that is neither a setting nor a mapping (table `kv`): date of the last
 * backup, play time per day, snooze times. Values are JSON; every method returns a Result and never throws.
 */
export class KvRepository {
  constructor(private readonly db: TagPlayDb) {}

  /** The stored value, or `null` when the key does not exist. */
  get(key: string): Promise<Result<JsonValue | null>> {
    return guard(async () => (await this.db.kv.get(key))?.value ?? null);
  }

  set(key: string, value: JsonValue): Promise<Result<void>> {
    return guard(async () => {
      await this.db.kv.put({ key, value });
    });
  }

  remove(key: string): Promise<Result<void>> {
    return guard(() => this.db.kv.delete(key));
  }

  /** All keys that start with `prefix` (used to clean up old per-day entries). */
  keys(prefix: string): Promise<Result<string[]>> {
    return guard(async () =>
      (await this.db.kv.where('key').startsWith(prefix).primaryKeys()).map(String),
    );
  }
}

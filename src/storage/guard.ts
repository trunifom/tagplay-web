import { mapDomError } from '../domain/error-mapper';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';

/**
 * Runs a database operation and turns any thrown IndexedDB/Dexie error into a typed
 * `Result` error (quota -> ERR_STORAGE_QUOTA_EXCEEDED, everything else -> ERR_DB_MIGRATION_FAILED).
 * Repositories never throw; callers only ever see Results.
 */
export async function guard<T>(operation: () => Promise<T>): Promise<Result<T>> {
  try {
    return ok(await operation());
  } catch (error) {
    return err(mapDomError(error, 'storage'));
  }
}

/** Like `guard`, for operations that already return a Result (e.g. business-rule failures inside a transaction). */
export async function guardResult<T>(operation: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await operation();
  } catch (error) {
    return err(mapDomError(error, 'storage'));
  }
}

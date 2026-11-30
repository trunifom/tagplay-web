import { isValidCoverId, validateCoverDataUri } from '../domain/covers/cover';
import { createError } from '../domain/errors';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { TagPlayDb } from './db';
import { guard, guardResult } from './guard';

export interface CoverRepositoryDeps {
  now: () => Date;
  newId: () => string;
}

/**
 * Cover images (table `covers`). Images are validated data URIs (jpeg/png/webp, size-limited). The repository
 * hands out ids; mappings reference them as `cover:<id>`.
 */
export class CoverRepository {
  constructor(
    private readonly db: TagPlayDb,
    private readonly deps: CoverRepositoryDeps,
  ) {}

  /** Stores an image and returns its id. */
  add(dataUri: string): Promise<Result<string>> {
    return guardResult(async () => {
      const valid = validateCoverDataUri(dataUri);
      if (!valid.ok) return valid;
      const id = this.deps.newId();
      if (!isValidCoverId(id))
        return err(createError('ERR_INTERNAL', 'generated cover id is invalid'));
      await this.db.covers.add({
        id,
        dataUri: valid.value,
        createdAt: this.deps.now().toISOString(),
      });
      return ok(id);
    });
  }

  /** The data URI of a cover, or `null` when it does not exist. */
  get(id: string): Promise<Result<string | null>> {
    return guard(async () => (await this.db.covers.get(id))?.dataUri ?? null);
  }

  /** Ids and data URIs of the given covers (missing ids are skipped); used for the backup export. */
  getMany(ids: readonly string[]): Promise<Result<Record<string, string>>> {
    return guard(async () => {
      const rows = await this.db.covers.bulkGet([...ids]);
      const out: Record<string, string> = {};
      for (const row of rows) if (row !== undefined) out[row.id] = row.dataUri;
      return out;
    });
  }

  remove(id: string): Promise<Result<void>> {
    return guard(() => this.db.covers.delete(id));
  }

  /** Deletes every cover that is not in `usedIds` (after a mapping was deleted or its cover replaced). */
  removeUnused(usedIds: ReadonlySet<string>): Promise<Result<number>> {
    return guard(async () => {
      const unused = (await this.db.covers.toCollection().primaryKeys()).filter(
        (id) => !usedIds.has(String(id)),
      );
      await this.db.covers.bulkDelete(unused);
      return unused.length;
    });
  }
}

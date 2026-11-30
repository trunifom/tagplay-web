import type { MediaHandleRow, TagPlayDb } from './db';
import type { Result } from '../domain/result';
import { guard } from './guard';

export interface NewMediaHandle {
  label: string;
  kind: MediaHandleRow['kind'];
  /** A FileSystemDirectoryHandle / FileSystemFileHandle (structured-cloneable). */
  handle: unknown;
}

export interface MediaHandleRepositoryDeps {
  now: () => Date;
  newId: () => string;
}

/**
 * Persists File System Access handles so a chosen media folder survives reloads (table `media_handles`).
 * This layer only stores and returns handles; querying/requesting permissions is the job of P1-05.
 */
export class MediaHandleRepository {
  private readonly db: TagPlayDb;
  private readonly deps: MediaHandleRepositoryDeps;

  constructor(db: TagPlayDb, deps: MediaHandleRepositoryDeps) {
    this.db = db;
    this.deps = deps;
  }

  /** Stores a handle and returns its row (with the generated id). */
  add(input: NewMediaHandle): Promise<Result<MediaHandleRow>> {
    return guard(async () => {
      const row: MediaHandleRow = {
        id: this.deps.newId(),
        label: input.label,
        kind: input.kind,
        handle: input.handle,
        addedAt: this.deps.now().toISOString(),
      };
      await this.db.media_handles.add(row);
      return row;
    });
  }

  get(id: string): Promise<Result<MediaHandleRow | null>> {
    return guard(async () => (await this.db.media_handles.get(id)) ?? null);
  }

  /** Oldest first, i.e. in the order the user added the folders. */
  list(): Promise<Result<MediaHandleRow[]>> {
    return guard(() => this.db.media_handles.orderBy('addedAt').toArray());
  }

  /** Removes a handle. Resolves to `false` when it did not exist. */
  remove(id: string): Promise<Result<boolean>> {
    return guard(async () => {
      const existed = (await this.db.media_handles.get(id)) !== undefined;
      if (existed) await this.db.media_handles.delete(id);
      return existed;
    });
  }
}

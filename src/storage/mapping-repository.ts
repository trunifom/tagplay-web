import type { TagAction } from '../domain/actions/tag-action';
import type { TagMapping, TagMeta, TagVisual, PlaybackState } from '../domain/backup/types';
import { validateMapping } from '../domain/backup/validate';
import { createError } from '../domain/errors';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { TagPlayDb } from './db';
import { guard, guardResult } from './guard';

/** Data needed to create a mapping; id and timestamps are assigned by the repository. */
export interface NewMapping {
  tagKey: string;
  label: string;
  action: TagAction;
  visual?: TagVisual | null;
  tagMeta?: TagMeta | null;
  enabled?: boolean;
}

/** Fields of a mapping the UI may change. `updatedAt` is bumped automatically. */
export type MappingPatch = Partial<
  Pick<TagMapping, 'label' | 'action' | 'visual' | 'tagMeta' | 'enabled' | 'tagKey'>
>;

export interface MappingListOptions {
  /** Case-insensitive substring match on label and tagKey. */
  search?: string;
  enabledOnly?: boolean;
}

export interface MappingRepositoryDeps {
  now: () => Date;
  newId: () => string;
}

const duplicateTagKey = (tagKey: string): Result<never> =>
  err(createError('ERR_CONFIG_SCHEMA_INVALID', `tag already mapped: ${tagKey}`));
const notFound = (id: string): Result<never> =>
  err(createError('ERR_CONFIG_SCHEMA_INVALID', `mapping not found: ${id}`));

/**
 * CRUD for tag -> action mappings (table `mappings`). Every stored mapping passes `validateMapping`,
 * `tagKey` is unique, and no method throws - failures are returned as typed errors.
 */
export class MappingRepository {
  private readonly db: TagPlayDb;
  private readonly deps: MappingRepositoryDeps;

  constructor(db: TagPlayDb, deps: MappingRepositoryDeps) {
    this.db = db;
    this.deps = deps;
  }

  /** Creates a mapping. Fails with ERR_CONFIG_SCHEMA_INVALID if the tag is already mapped. */
  create(input: NewMapping): Promise<Result<TagMapping>> {
    return guardResult(async () => {
      const timestamp = this.deps.now().toISOString();
      const candidate: Record<string, unknown> = {
        id: this.deps.newId(),
        tagKey: input.tagKey,
        label: input.label,
        action: input.action,
        enabled: input.enabled ?? true,
        createdAt: timestamp,
        updatedAt: timestamp,
        visual: input.visual,
        tagMeta: input.tagMeta,
      };
      const checked = validateMapping(candidate);
      if (!checked.ok) return checked;
      return this.db.transaction('rw', this.db.mappings, async () => {
        if ((await this.db.mappings.where('tagKey').equals(checked.value.tagKey).count()) > 0) {
          return duplicateTagKey(checked.value.tagKey);
        }
        await this.db.mappings.add(checked.value);
        return ok(checked.value);
      });
    });
  }

  /** Returns the mapping or `null` when it does not exist (absence is not an error). */
  get(id: string): Promise<Result<TagMapping | null>> {
    return guard(async () => (await this.db.mappings.get(id)) ?? null);
  }

  /** Looks a mapping up by its canonical tag key (the hot path of every scan). */
  getByTagKey(tagKey: string): Promise<Result<TagMapping | null>> {
    return guard(
      async () => (await this.db.mappings.where('tagKey').equals(tagKey).first()) ?? null,
    );
  }

  /** Lists mappings sorted by label (case-insensitive), optionally filtered. */
  list(options: MappingListOptions = {}): Promise<Result<TagMapping[]>> {
    return guard(async () => {
      const needle = options.search?.trim().toLowerCase() ?? '';
      const all = await this.db.mappings.toArray();
      return all
        .filter((mapping) => options.enabledOnly !== true || mapping.enabled)
        .filter(
          (mapping) =>
            needle === '' ||
            mapping.label.toLowerCase().includes(needle) ||
            mapping.tagKey.toLowerCase().includes(needle),
        )
        .sort((a, b) => a.label.localeCompare(b.label, 'de', { sensitivity: 'base' }));
    });
  }

  count(): Promise<Result<number>> {
    return guard(() => this.db.mappings.count());
  }

  /** Applies a patch, re-validates the result and keeps `tagKey` unique. */
  update(id: string, patch: MappingPatch): Promise<Result<TagMapping>> {
    return guardResult(() =>
      this.db.transaction('rw', this.db.mappings, async () => {
        const current = await this.db.mappings.get(id);
        if (current === undefined) return notFound(id);
        const checked = validateMapping({
          ...current,
          ...patch,
          updatedAt: this.deps.now().toISOString(),
        });
        if (!checked.ok) return checked;
        if (checked.value.tagKey !== current.tagKey) {
          const clash = await this.db.mappings.where('tagKey').equals(checked.value.tagKey).count();
          if (clash > 0) return duplicateTagKey(checked.value.tagKey);
        }
        await this.db.mappings.put(checked.value);
        return ok(checked.value);
      }),
    );
  }

  /**
   * Stores the resume position. `updatedAt` is intentionally NOT changed: playing a file must not make
   * a mapping look "newer" in a later backup merge.
   */
  savePlaybackState(id: string, state: PlaybackState | null): Promise<Result<TagMapping>> {
    return guardResult(() =>
      this.db.transaction('rw', this.db.mappings, async () => {
        const current = await this.db.mappings.get(id);
        if (current === undefined) return notFound(id);
        const checked = validateMapping({ ...current, playbackState: state });
        if (!checked.ok) return checked;
        await this.db.mappings.put(checked.value);
        return ok(checked.value);
      }),
    );
  }

  /**
   * Stores where a folder playlist stopped (track index + position inside the track). Like
   * `savePlaybackState` this does not change `updatedAt`, so listening never makes a mapping look newer.
   */
  saveFolderResume(
    id: string,
    trackIndex: number,
    positionMs: number,
  ): Promise<Result<TagMapping>> {
    return guardResult(() =>
      this.db.transaction('rw', this.db.mappings, async () => {
        const current = await this.db.mappings.get(id);
        if (current === undefined) return notFound(id);
        if (current.action.type !== 'local_folder_playlist') {
          return err(
            createError('ERR_CONFIG_SCHEMA_INVALID', `mapping is not a folder playlist: ${id}`),
          );
        }
        const checked = validateMapping({
          ...current,
          action: { ...current.action, resumeTrackIndex: trackIndex, resumePositionMs: positionMs },
        });
        if (!checked.ok) return checked;
        await this.db.mappings.put(checked.value);
        return ok(checked.value);
      }),
    );
  }

  /** Deletes a mapping. Resolves to `false` when there was nothing to delete (idempotent). */
  delete(id: string): Promise<Result<boolean>> {
    return guard(async () => {
      const existed = (await this.db.mappings.get(id)) !== undefined;
      if (existed) await this.db.mappings.delete(id);
      return existed;
    });
  }
}

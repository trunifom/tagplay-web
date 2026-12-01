import type { ExecutionContext } from '../domain/actions/registry';
import { withPlaybackOptions } from '../domain/actions/playback-options';
import type { PlaybackOptions } from '../domain/actions/playback-options';
import type { TagAction } from '../domain/actions/tag-action';
import type { HistoryEntry, TagMapping, TagVisual } from '../domain/backup/types';
import { createError } from '../domain/errors';
import type { TagPlayError } from '../domain/errors';
import { MAX_LABEL_LENGTH, brokenMappingIds, defaultLabel } from '../domain/library/filter';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';
import type { HistoryListOptions } from '../storage/history-repository';
import type { MappingPatch, NewMapping } from '../storage/mapping-repository';

/** What the library and history views show. */
export interface LibrarySnapshot {
  mappings: TagMapping[];
  /** Mapping ids whose latest scan could not reach the media file (repairable with "re-link"). */
  brokenIds: Set<string>;
}

export interface LibraryControllerDeps {
  mappings: {
    list(): Promise<Result<TagMapping[]>>;
    create(input: NewMapping): Promise<Result<TagMapping>>;
    update(id: string, patch: MappingPatch): Promise<Result<TagMapping>>;
    delete(id: string): Promise<Result<boolean>>;
  };
  history: {
    list(options: HistoryListOptions): Promise<Result<HistoryEntry[]>>;
    count(): Promise<Result<number>>;
    clear(): Promise<Result<void>>;
  };
  /** Runs an action like a scan would (registry.execute); used by the 1-tap play button. */
  run(action: TagAction, context: ExecutionContext): Promise<Result<void>>;
  /** How many recent history rows are inspected for broken links. */
  brokenCheckRows?: number;
}

export type LibraryListener = () => void;

const DEFAULT_BROKEN_CHECK_ROWS = 500;

const invalid = (detail: string) => err(createError('ERR_CONFIG_SCHEMA_INVALID', detail));

/**
 * Application service behind the library (tab 2) and history (tab 3): list, assign, edit, re-link, delete and
 * play mappings. Every change notifies the subscribers so all open views refresh. Validation of the action
 * itself is done by the repository (validateMapping); this class guards the user-facing fields.
 */
export class LibraryController {
  private readonly listeners = new Set<LibraryListener>();

  constructor(private readonly deps: LibraryControllerDeps) {}

  /** Subscribes to changes (create/update/delete/clear); returns the unsubscribe function. */
  subscribe(listener: LibraryListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Call after changes made elsewhere (e.g. a backup import, a share assignment). */
  notifyChanged(): void {
    for (const listener of [...this.listeners]) listener();
  }

  async load(): Promise<Result<LibrarySnapshot>> {
    const mappings = await this.deps.mappings.list();
    if (!mappings.ok) return mappings;
    const rows = await this.deps.history.list({
      limit: this.deps.brokenCheckRows ?? DEFAULT_BROKEN_CHECK_ROWS,
    });
    // A failing history must not hide the library: it only means "no broken-link information".
    const broken = rows.ok ? brokenMappingIds(rows.value) : new Set<string>();
    return ok({ mappings: mappings.value, brokenIds: broken });
  }

  /** Links a tag to an action. An empty label becomes a sensible default name. */
  async assign(
    tagKey: string,
    action: TagAction,
    options: { label?: string; visual?: TagVisual | null } = {},
  ): Promise<Result<TagMapping>> {
    const label = this.cleanLabel(options.label ?? '', action);
    if (label === null) return invalid(`label longer than ${MAX_LABEL_LENGTH} characters`);
    const created = await this.deps.mappings.create({
      tagKey,
      label,
      action,
      visual: options.visual ?? null,
    });
    if (created.ok) this.notifyChanged();
    return created;
  }

  /**
   * Changes label, visibility, look or the playback options (repeat, random order) of a mapping. The options are
   * applied to the action as it is stored NOW (not to the copy the dialog opened with), so a resume position saved
   * while the dialog was open is not lost. Replacing the target of a tag is `relink`.
   */
  async edit(
    id: string,
    patch: {
      label?: string;
      enabled?: boolean;
      visual?: TagVisual | null;
      playback?: PlaybackOptions;
    },
  ): Promise<Result<TagMapping>> {
    const change: MappingPatch = {};
    if (patch.label !== undefined) {
      const label = patch.label.trim();
      if (label === '') return invalid('label must not be empty');
      if (label.length > MAX_LABEL_LENGTH) {
        return invalid(`label longer than ${MAX_LABEL_LENGTH} characters`);
      }
      change.label = label;
    }
    if (patch.enabled !== undefined) change.enabled = patch.enabled;
    if (patch.visual !== undefined) change.visual = patch.visual;
    if (patch.playback !== undefined) {
      const all = await this.deps.mappings.list();
      if (!all.ok) return all;
      const current = all.value.find((mapping) => mapping.id === id);
      if (current === undefined) return invalid('unknown tag');
      change.action = withPlaybackOptions(current.action, patch.playback);
    }
    const updated = await this.deps.mappings.update(id, change);
    if (updated.ok) this.notifyChanged();
    return updated;
  }

  /** Replaces the action of a mapping (e.g. "re-link file" after the file moved). */
  async relink(id: string, action: TagAction): Promise<Result<TagMapping>> {
    const updated = await this.deps.mappings.update(id, { action });
    if (updated.ok) this.notifyChanged();
    return updated;
  }

  async remove(id: string): Promise<Result<void>> {
    const deleted = await this.deps.mappings.delete(id);
    if (!deleted.ok) return deleted;
    if (!deleted.value) return invalid(`mapping not found: ${id}`);
    this.notifyChanged();
    return ok(undefined);
  }

  /**
   * Switches many mappings on or off. All of them are tried; the first failure is returned after the others
   * were processed (partial success is visible in the refreshed list). Subscribers are notified once.
   */
  async setEnabledMany(ids: readonly string[], enabled: boolean): Promise<Result<number>> {
    let changed = 0;
    let firstError: TagPlayError | null = null;
    for (const id of ids) {
      const updated = await this.deps.mappings.update(id, { enabled });
      if (updated.ok) changed += 1;
      else firstError ??= updated.error;
    }
    if (changed > 0) this.notifyChanged();
    return firstError === null ? ok(changed) : err(firstError);
  }

  /** Deletes many mappings (same rules as `setEnabledMany`). Unknown ids are skipped. */
  async removeMany(ids: readonly string[]): Promise<Result<number>> {
    let removed = 0;
    let firstError: TagPlayError | null = null;
    for (const id of ids) {
      const deleted = await this.deps.mappings.delete(id);
      if (!deleted.ok) firstError ??= deleted.error;
      else if (deleted.value) removed += 1;
    }
    if (removed > 0) this.notifyChanged();
    return firstError === null ? ok(removed) : err(firstError);
  }

  /** The 1-tap play button of a library card: runs the action exactly like a scan of its tag. */
  play(mapping: TagMapping): Promise<Result<void>> {
    return this.deps.run(mapping.action, { tagKey: mapping.tagKey, triggeredBy: 'quick_tile' });
  }

  // --- history -------------------------------------------------------------------------------------

  history(options: HistoryListOptions): Promise<Result<HistoryEntry[]>> {
    return this.deps.history.list(options);
  }

  historyCount(): Promise<Result<number>> {
    return this.deps.history.count();
  }

  async clearHistory(): Promise<Result<void>> {
    const cleared = await this.deps.history.clear();
    if (cleared.ok) this.notifyChanged();
    return cleared;
  }

  private cleanLabel(raw: string, action: TagAction): string | null {
    const label = raw.trim() === '' ? defaultLabel(action) : raw.trim();
    return label.length > MAX_LABEL_LENGTH ? null : label;
  }
}

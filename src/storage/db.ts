import Dexie from 'dexie';
import type { EntityTable } from 'dexie';
import type { HistoryEntry, TagMapping } from '../domain/backup/types';
import type { JsonValue } from '../domain/json';

/** One row per overridden settings leaf, e.g. { path: "nfc.debounceMs", value: 1500 }. */
export interface SettingsOverrideRow {
  path: string;
  value: JsonValue;
}

/**
 * A remembered media location (File System Access handle). The handle itself is structured-cloneable
 * and stored as-is; P1-05 owns the permission handling. `unknown` keeps this layer free of DOM types.
 */
export interface MediaHandleRow {
  id: string;
  label: string;
  kind: 'directory' | 'file';
  handle: unknown;
  /** ISO-8601 date-time the handle was stored. */
  addedAt: string;
}

/** Small app state that is not a setting: last backup date, play time per day, one-off hints. */
export interface KvRow {
  key: string;
  value: JsonValue;
}

/**
 * A cover image, stored as a data URI (downscaled by the UI, a few kB each) so it survives reloads, needs no
 * file permission and can travel inside a JSON backup.
 */
export interface CoverRow {
  id: string;
  dataUri: string;
  /** ISO-8601 date-time the image was stored. */
  createdAt: string;
}

/**
 * The central IndexedDB database (Dexie).
 *
 * Schema history (never edit an existing version, always add a new one so user data is migrated, not lost):
 *  - v1: settings_overrides                         (P1-01)
 *  - v2: + mappings, history, media_handles         (P1-03)
 *  - v3: + kv (app state), covers (cover images)    (backup reminder, play-time limit, covers)
 */
export class TagPlayDb extends Dexie {
  declare settings_overrides: EntityTable<SettingsOverrideRow, 'path'>;
  declare mappings: EntityTable<TagMapping, 'id'>;
  declare history: EntityTable<HistoryEntry, 'id'>;
  declare media_handles: EntityTable<MediaHandleRow, 'id'>;
  declare kv: EntityTable<KvRow, 'key'>;
  declare covers: EntityTable<CoverRow, 'id'>;

  constructor(name = 'tagplay') {
    super(name);
    this.version(1).stores({
      settings_overrides: 'path',
    });
    this.version(2).stores({
      settings_overrides: 'path',
      // `&tagKey` = unique index: one tag has at most one mapping on this device.
      mappings: 'id, &tagKey, updatedAt, enabled',
      history: 'id, tagKey, scannedAt',
      media_handles: 'id, addedAt',
    });
    this.version(3).stores({
      settings_overrides: 'path',
      mappings: 'id, &tagKey, updatedAt, enabled',
      history: 'id, tagKey, scannedAt',
      media_handles: 'id, addedAt',
      kv: 'key',
      covers: 'id',
    });
  }
}

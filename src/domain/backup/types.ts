import type { TagPlayError, ErrorCode } from '../errors';
import type { JsonObject } from '../json';
import type { TagAction } from '../actions/tag-action';
import type { BackupImportMode } from '../config/types';

/** Where a scan / trigger came from (history column `triggeredBy`). */
export const TRIGGER_SOURCES = ['nfc', 'simulator', 'qr', 'quick_tile'] as const;
export type TriggerSource = (typeof TRIGGER_SOURCES)[number];

/** Result of a scan as shown in the history list (status badge). */
export const SCAN_OUTCOMES = ['success', 'unknown', 'error'] as const;
export type ScanOutcome = (typeof SCAN_OUTCOMES)[number];

/** Presentation hints used by the library and the simple (kids) mode tiles. */
export interface TagVisual {
  icon: string;
  colorToken: string;
  coverImageRef: string | null;
}

/** Technical facts about the tag a mapping belongs to. */
export interface TagMeta {
  techHint: string;
  uidByteLength: number;
  isSimulated: boolean;
}

/** Resume information for audio books (position in the current file). */
export interface PlaybackState {
  lastPositionMs: number;
  /** ISO-8601 date-time. */
  lastPlayedAt: string;
}

/** One tag -> action assignment (backup.v1.schema.json `mappings[]`). */
export interface TagMapping {
  id: string;
  /** Canonical key, `uid:<HEX>` (or `ndef:<text>`). Unique per device. */
  tagKey: string;
  label: string;
  visual?: TagVisual | null;
  tagMeta?: TagMeta | null;
  action: TagAction;
  playbackState?: PlaybackState | null;
  enabled: boolean;
  /** ISO-8601 date-time. */
  createdAt: string;
  /** ISO-8601 date-time. */
  updatedAt: string;
}

/** One scan log row (backup.v1.schema.json `history[]`). */
export interface HistoryEntry {
  id: string;
  tagKey: string;
  /** Mapping that was triggered; null for unknown tags or deleted mappings. */
  mappingId: string | null;
  /** Label at scan time, so the history stays readable after the mapping changes. */
  labelSnapshot: string;
  triggeredBy: TriggerSource;
  outcome: ScanOutcome;
  errorCode: ErrorCode | null;
  /** ISO-8601 date-time. */
  scannedAt: string;
}

/** The canonical JSON v1 exchange document (backup.v1.schema.json). */
export interface BackupEnvelope {
  schemaVersion: 1;
  exportedAt: string;
  sourcePlatform: 'pwa' | 'android';
  appVersion: string;
  /** Only the roots shared with tagplay-android (see SHARED_SETTINGS_ROOTS). */
  settingsOverrides?: JsonObject;
  mappings: TagMapping[];
  history: HistoryEntry[];
  /**
   * Cover images referenced by `visual.coverImageRef = "cover:<id>"`, as small jpeg/png/webp data URIs.
   * Optional extension of JSON v1 (the schema allows additional properties); readers that do not know it
   * ignore it and show the icon instead.
   */
  covers?: Record<string, string>;
}

/** Counters describing what an import did (or would do, for a preview). */
export interface ImportCounts {
  mappingsAdded: number;
  mappingsUpdated: number;
  mappingsSkipped: number;
  mappingsRemoved: number;
  historyAdded: number;
}

/** Final report returned to the UI after an import. */
export interface ImportReport extends ImportCounts {
  mode: BackupImportMode;
  /** Number of settings leaves that were applied from the backup. */
  settingsApplied: number;
  /** Cover images stored from the backup (invalid ones are skipped; the tile shows its icon then). */
  coversApplied: number;
  /** Settings values that were dropped (invalid/out of range) - non-fatal. */
  settingsRejected: readonly TagPlayError[];
  /** True when a safety copy of the data before this import was kept ("undo last import"). */
  undoAvailable: boolean;
}

import { createError } from '../errors';
import { err, ok } from '../result';
import type { Result } from '../result';
import { MAX_START_SECONDS, PLAYLIST_ID_PATTERN, VIDEO_ID_PATTERN } from '../youtube/url-parser';

export interface PlatformHints {
  pwaOrigin?: string | null;
  androidContentUri?: string | null;
}

/** What happens when a track ends (per tag; a missing value means "use the general setting"). */
export type TagRepeatMode = 'off' | 'one' | 'all';
export const TAG_REPEAT_MODES: readonly TagRepeatMode[] = ['off', 'one', 'all'];
/** Random order of a folder playlist: `default` follows the general setting. */
export type TagShuffleMode = 'default' | 'on' | 'off';
export const TAG_SHUFFLE_MODES: readonly TagShuffleMode[] = ['default', 'on', 'off'];
/**
 * What a repeated scan of the same tag does while it plays (per tag; a missing value means the general setting
 * `nfc.sameTagPolicy`). `stop` and `next` exist only per tag (the shared general setting has three values).
 */
export type TagRescanMode = 'toggle_pause' | 'stop' | 'restart' | 'next' | 'ignore';
export const TAG_RESCAN_MODES: readonly TagRescanMode[] = [
  'toggle_pause',
  'stop',
  'restart',
  'next',
  'ignore',
];
/** What happens when the tag leaves the reader (per tag; missing = general setting `nfc.pauseOnTagRemoved`). */
export type TagRemoveMode = 'pause' | 'continue';
export const TAG_REMOVE_MODES: readonly TagRemoveMode[] = ['pause', 'continue'];

export type PlaybackCommand = 'toggle_pause' | 'stop' | 'next' | 'previous' | 'volume_cap_toggle';

export interface LocalAudioAction {
  type: 'local_audio';
  relativePath: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  resumePlayback: boolean;
  /** Web extension (optional, ignored by older readers): repeat behaviour of this tag. */
  repeatMode?: TagRepeatMode | null;
  /** Web extension (optional): what scanning the same tag again does while it plays. */
  rescanMode?: TagRescanMode | null;
  /** Web extension (optional): what removing the tag from the reader does. */
  removeMode?: TagRemoveMode | null;
  platformHints?: PlatformHints;
}

export interface LocalVideoAction {
  type: 'local_video';
  relativePath: string;
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  resumePlayback: boolean;
  preferredPiP: boolean;
  repeatMode?: TagRepeatMode | null;
  rescanMode?: TagRescanMode | null;
  removeMode?: TagRemoveMode | null;
  platformHints?: PlatformHints;
}

export interface LocalFolderPlaylistAction {
  type: 'local_folder_playlist';
  relativeFolderPath: string;
  sortMode: string;
  shuffle: boolean;
  resumeTrackIndex: number;
  resumePositionMs: number;
  /** Web extension (optional): repeat behaviour of this tag; missing/null = general setting. */
  repeatMode?: TagRepeatMode | null;
  /** Web extension (optional): "off" forces the album order even when the general shuffle is on. */
  shuffleMode?: TagShuffleMode | null;
  rescanMode?: TagRescanMode | null;
  removeMode?: TagRemoveMode | null;
}

export interface YouTubeVideoAction {
  type: 'youtube_video';
  videoId: string;
  startSeconds?: number | null;
  openMode: 'native_app' | 'embedded_iframe';
}

export interface YouTubeMusicTrackAction {
  type: 'youtube_music_track';
  videoId: string;
  playlistId?: string | null;
}

export interface YouTubePlaylistAction {
  type: 'youtube_playlist';
  playlistId: string;
  firstVideoId?: string | null;
  targetService: 'youtube' | 'youtube_music';
  shuffle: boolean;
  autoplayHint: boolean;
}

export interface SleepTimerAction {
  type: 'modifier_sleep_timer';
  durationMinutes: number;
  finishCurrentTrack: boolean;
}

export interface PlaybackControlAction {
  type: 'modifier_playback_control';
  command: PlaybackCommand;
}

export interface AdminModeAction {
  type: 'modifier_admin_mode';
}

/** Only plain requests are supported (no custom headers or bodies, so no secrets travel with a tag). */
export type WebhookMethod = 'GET' | 'POST';
export const WEBHOOK_METHODS: readonly WebhookMethod[] = ['GET', 'POST'];

export interface WebhookAction {
  type: 'webhook_http';
  url: string;
  method: WebhookMethod;
  timeoutMs: number;
  requiresConfirmation: boolean;
  /** Reference to locally stored credentials - never secrets in the tag or export. */
  credentialRef?: string | null;
}

/** Discriminated union over `type` (spec 5.2). */
export type TagAction =
  | LocalAudioAction
  | LocalVideoAction
  | LocalFolderPlaylistAction
  | YouTubeVideoAction
  | YouTubeMusicTrackAction
  | YouTubePlaylistAction
  | SleepTimerAction
  | PlaybackControlAction
  | AdminModeAction
  | WebhookAction;

export type ActionType = TagAction['type'];

type FieldKind =
  | 'text'
  | 'path'
  | 'bool'
  | 'uint'
  | 'startSeconds'
  | 'posint'
  | 'videoId'
  | 'playlistId'
  | 'httpsUrl'
  | 'hints'
  | readonly string[];

interface FieldRule {
  kind: FieldKind;
  /** optional = the field may be missing or null. */
  optional?: boolean;
}

const LOCAL_FILE_FIELDS: Record<string, FieldRule> = {
  relativePath: { kind: 'text' },
  fileName: { kind: 'text' },
  fileSizeBytes: { kind: 'uint' },
  mimeType: { kind: 'text' },
  resumePlayback: { kind: 'bool' },
  platformHints: { kind: 'hints', optional: true },
  repeatMode: { kind: TAG_REPEAT_MODES, optional: true },
  rescanMode: { kind: TAG_RESCAN_MODES, optional: true },
  removeMode: { kind: TAG_REMOVE_MODES, optional: true },
};

const FIELD_RULES: Record<ActionType, Record<string, FieldRule>> = {
  local_audio: LOCAL_FILE_FIELDS,
  local_video: { ...LOCAL_FILE_FIELDS, preferredPiP: { kind: 'bool' } },
  local_folder_playlist: {
    // '' = the media folder itself (the "main folder" of the assign dialog)
    relativeFolderPath: { kind: 'path' },
    sortMode: { kind: 'text' },
    shuffle: { kind: 'bool' },
    resumeTrackIndex: { kind: 'uint' },
    resumePositionMs: { kind: 'uint' },
    repeatMode: { kind: TAG_REPEAT_MODES, optional: true },
    shuffleMode: { kind: TAG_SHUFFLE_MODES, optional: true },
    rescanMode: { kind: TAG_RESCAN_MODES, optional: true },
    removeMode: { kind: TAG_REMOVE_MODES, optional: true },
  },
  youtube_video: {
    videoId: { kind: 'videoId' },
    startSeconds: { kind: 'startSeconds', optional: true },
    openMode: { kind: ['native_app', 'embedded_iframe'] },
  },
  youtube_music_track: {
    videoId: { kind: 'videoId' },
    playlistId: { kind: 'playlistId', optional: true },
  },
  youtube_playlist: {
    playlistId: { kind: 'playlistId' },
    firstVideoId: { kind: 'videoId', optional: true },
    targetService: { kind: ['youtube', 'youtube_music'] },
    shuffle: { kind: 'bool' },
    autoplayHint: { kind: 'bool' },
  },
  modifier_sleep_timer: {
    durationMinutes: { kind: 'posint' },
    finishCurrentTrack: { kind: 'bool' },
  },
  modifier_playback_control: {
    command: { kind: ['toggle_pause', 'stop', 'next', 'previous', 'volume_cap_toggle'] },
  },
  modifier_admin_mode: {},
  webhook_http: {
    url: { kind: 'httpsUrl' },
    method: { kind: WEBHOOK_METHODS },
    timeoutMs: { kind: 'posint' },
    requiresConfirmation: { kind: 'bool' },
    credentialRef: { kind: 'text', optional: true },
  },
};

export const ACTION_TYPES = Object.keys(FIELD_RULES) as readonly ActionType[];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isHttpsUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.username === '' && url.password === '';
  } catch {
    return false;
  }
}

/**
 * Lower-case host name of a webhook address, or null when it is not an acceptable one (https only, no
 * embedded credentials). Used by the executor so it applies the same rule as the validation.
 */
export function webhookHost(value: string): string | null {
  if (!isHttpsUrl(value)) return null;
  return new URL(value).hostname.toLowerCase();
}

const isNullableText = (value: unknown): boolean => value === null || typeof value === 'string';

function isValid(kind: FieldKind, value: unknown): boolean {
  if (typeof kind !== 'string') return typeof value === 'string' && kind.includes(value);
  switch (kind) {
    case 'text':
      return typeof value === 'string' && value.length > 0;
    case 'path':
      return typeof value === 'string';
    case 'bool':
      return typeof value === 'boolean';
    case 'uint':
      return Number.isInteger(value) && (value as number) >= 0;
    case 'startSeconds':
      return (
        Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_START_SECONDS
      );
    case 'posint':
      return Number.isInteger(value) && (value as number) >= 1;
    case 'videoId':
      return typeof value === 'string' && VIDEO_ID_PATTERN.test(value);
    case 'playlistId':
      return typeof value === 'string' && PLAYLIST_ID_PATTERN.test(value);
    case 'httpsUrl':
      return isHttpsUrl(value);
    case 'hints':
      return (
        isRecord(value) &&
        [value['pwaOrigin'], value['androidContentUri']].every(
          (hint) => hint === undefined || isNullableText(hint),
        )
      );
  }
}

/** Copies only the known, valid fields of the platform hints. */
function pickHints(value: Record<string, unknown>): Record<string, string | null> {
  const clean: Record<string, string | null> = {};
  for (const key of ['pwaOrigin', 'androidContentUri']) {
    const hint = value[key];
    if (typeof hint === 'string' || hint === null) clean[key] = hint;
  }
  return clean;
}

/**
 * Structurally validates an action from backup/import/UI (required fields, types, IDs, https-only webhooks)
 * and returns a sanitized copy without unknown fields. Error: ERR_BACKUP_INVALID_JSON.
 */
export function validateTagAction(raw: unknown): Result<TagAction> {
  const fail = (detail: string): Result<never> =>
    err(createError('ERR_BACKUP_INVALID_JSON', detail));
  if (!isRecord(raw)) return fail('action must be an object');
  const type = raw['type'];
  if (typeof type !== 'string' || !(ACTION_TYPES as readonly string[]).includes(type)) {
    return fail('unknown action type');
  }

  const rules = FIELD_RULES[type as ActionType];
  const clean: Record<string, unknown> = { type };
  for (const [field, rule] of Object.entries(rules)) {
    const value = raw[field];
    if (value === undefined || value === null) {
      if (rule.optional !== true) return fail(`${type}.${field}: required`);
      if (value === null) clean[field] = null;
    } else if (isValid(rule.kind, value)) {
      // Platform hints are copied field by field: unknown keys of an imported file must not reach the store.
      clean[field] = rule.kind === 'hints' ? pickHints(value as Record<string, unknown>) : value;
    } else {
      return fail(`${type}.${field}: invalid value`);
    }
  }
  return ok(clean as unknown as TagAction);
}

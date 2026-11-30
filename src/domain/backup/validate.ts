import { validateTagAction } from '../actions/tag-action';
import { isValidCoverId, validateCoverDataUri } from '../covers/cover';
import { ERROR_CODES, createError } from '../errors';
import type { ErrorCode } from '../errors';
import { isJsonObject } from '../json';
import { err, ok } from '../result';
import type { Result } from '../result';
import { SCAN_OUTCOMES, TRIGGER_SOURCES } from './types';
import type {
  BackupEnvelope,
  HistoryEntry,
  PlaybackState,
  TagMapping,
  TagMeta,
  TagVisual,
} from './types';

/** backup.v1.schema.json: `tagKey` pattern. */
const TAG_KEY_PATTERN = /^(uid:[0-9A-F]{8,20}|ndef:.+)$/;
/** ISO-8601 date-time with mandatory time zone (`Z` or offset), as written by JSON v1 exporters. */
const DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const SOURCE_PLATFORMS = ['pwa', 'android'] as const;

type Raw = Record<string, unknown>;

/** Internal failure carrier: validators throw nothing, they return `string` (a path-annotated reason). */
type Check<T> = { value: T } | { reason: string };

const fail = (reason: string): { reason: string } => ({ reason });
const isRaw = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isDateTime = (value: unknown): value is string =>
  typeof value === 'string' && DATE_TIME_PATTERN.test(value) && !Number.isNaN(Date.parse(value));
const isUint = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0;

function checkVisual(raw: unknown): Check<TagVisual | null | undefined> {
  if (raw === undefined || raw === null) return { value: raw };
  if (!isRaw(raw)) return fail('visual must be an object');
  const { icon, colorToken, coverImageRef } = raw;
  if (typeof icon !== 'string' || typeof colorToken !== 'string') {
    return fail('visual.icon and visual.colorToken must be strings');
  }
  if (coverImageRef !== null && coverImageRef !== undefined && typeof coverImageRef !== 'string') {
    return fail('visual.coverImageRef must be a string or null');
  }
  return { value: { icon, colorToken, coverImageRef: coverImageRef ?? null } };
}

function checkTagMeta(raw: unknown): Check<TagMeta | null | undefined> {
  if (raw === undefined || raw === null) return { value: raw };
  if (!isRaw(raw)) return fail('tagMeta must be an object');
  const { techHint, uidByteLength, isSimulated } = raw;
  if (typeof techHint !== 'string' || !isUint(uidByteLength) || typeof isSimulated !== 'boolean') {
    return fail(
      'tagMeta needs techHint (string), uidByteLength (integer) and isSimulated (boolean)',
    );
  }
  return { value: { techHint, uidByteLength, isSimulated } };
}

function checkPlaybackState(raw: unknown): Check<PlaybackState | null | undefined> {
  if (raw === undefined || raw === null) return { value: raw };
  if (!isRaw(raw)) return fail('playbackState must be an object');
  const { lastPositionMs, lastPlayedAt } = raw;
  if (!isUint(lastPositionMs) || !isDateTime(lastPlayedAt)) {
    return fail('playbackState needs lastPositionMs (integer >= 0) and lastPlayedAt (date-time)');
  }
  return { value: { lastPositionMs, lastPlayedAt } };
}

/**
 * Validates one mapping (backup `mappings[]` item or a mapping about to be stored) and returns a clean
 * copy that only contains known fields. Errors are ERR_BACKUP_INVALID_JSON with a path-style detail.
 */
export function validateMapping(raw: unknown, path = 'mapping'): Result<TagMapping> {
  const invalid = (reason: string): Result<never> =>
    err(createError('ERR_BACKUP_INVALID_JSON', `${path}: ${reason}`));
  if (!isRaw(raw)) return invalid('must be an object');

  if (!isText(raw['id'])) return invalid('id must be a non-empty string');
  if (typeof raw['tagKey'] !== 'string' || !TAG_KEY_PATTERN.test(raw['tagKey'])) {
    return invalid('tagKey must match uid:<HEX> or ndef:<text>');
  }
  if (!isText(raw['label'])) return invalid('label must be a non-empty string');
  if (typeof raw['enabled'] !== 'boolean') return invalid('enabled must be a boolean');
  if (!isDateTime(raw['createdAt'])) return invalid('createdAt must be an ISO date-time');
  if (!isDateTime(raw['updatedAt'])) return invalid('updatedAt must be an ISO date-time');

  const action = validateTagAction(raw['action']);
  if (!action.ok) return invalid(`action: ${String(action.error.technicalDetail)}`);

  const visual = checkVisual(raw['visual']);
  if ('reason' in visual) return invalid(visual.reason);
  const tagMeta = checkTagMeta(raw['tagMeta']);
  if ('reason' in tagMeta) return invalid(tagMeta.reason);
  const playbackState = checkPlaybackState(raw['playbackState']);
  if ('reason' in playbackState) return invalid(playbackState.reason);

  const mapping: TagMapping = {
    id: raw['id'],
    tagKey: raw['tagKey'],
    label: raw['label'],
    action: action.value,
    enabled: raw['enabled'],
    createdAt: raw['createdAt'],
    updatedAt: raw['updatedAt'],
  };
  // Optional blocks are only copied when present so a roundtrip does not invent fields.
  if (visual.value !== undefined) mapping.visual = visual.value;
  if (tagMeta.value !== undefined) mapping.tagMeta = tagMeta.value;
  if (playbackState.value !== undefined) mapping.playbackState = playbackState.value;
  return ok(mapping);
}

/** Validates one history row and returns a clean copy. */
export function validateHistoryEntry(raw: unknown, path = 'history'): Result<HistoryEntry> {
  const invalid = (reason: string): Result<never> =>
    err(createError('ERR_BACKUP_INVALID_JSON', `${path}: ${reason}`));
  if (!isRaw(raw)) return invalid('must be an object');

  const { id, tagKey, mappingId, labelSnapshot, triggeredBy, outcome, errorCode, scannedAt } = raw;
  if (!isText(id)) return invalid('id must be a non-empty string');
  if (typeof tagKey !== 'string' || !TAG_KEY_PATTERN.test(tagKey)) return invalid('invalid tagKey');
  if (mappingId !== null && mappingId !== undefined && typeof mappingId !== 'string') {
    return invalid('mappingId must be a string or null');
  }
  if (typeof labelSnapshot !== 'string') return invalid('labelSnapshot must be a string');
  if (!(TRIGGER_SOURCES as readonly unknown[]).includes(triggeredBy)) {
    return invalid(`triggeredBy must be one of ${TRIGGER_SOURCES.join(', ')}`);
  }
  if (!(SCAN_OUTCOMES as readonly unknown[]).includes(outcome)) {
    return invalid(`outcome must be one of ${SCAN_OUTCOMES.join(', ')}`);
  }
  if (
    errorCode !== null &&
    errorCode !== undefined &&
    !(ERROR_CODES as readonly unknown[]).includes(errorCode)
  ) {
    return invalid('errorCode is not a known error code');
  }
  if (!isDateTime(scannedAt)) return invalid('scannedAt must be an ISO date-time');

  return ok({
    id,
    tagKey,
    mappingId: mappingId ?? null,
    labelSnapshot,
    triggeredBy: triggeredBy as HistoryEntry['triggeredBy'],
    outcome: outcome as HistoryEntry['outcome'],
    errorCode: (errorCode ?? null) as ErrorCode | null,
    scannedAt,
  });
}

/**
 * Parses backup text into an untyped JSON value. Never throws and never echoes file content in the
 * error (the text may contain personal labels).
 */
export function parseBackupText(text: string): Result<unknown> {
  try {
    return ok(JSON.parse(text) as unknown);
  } catch {
    return err(createError('ERR_BACKUP_INVALID_JSON', 'file is not valid JSON'));
  }
}

/**
 * Validates a complete JSON v1 backup envelope (backup.v1.schema.json plus the stricter rules of the
 * app: every mapping action is validated, ids and tagKeys must be unique). Returns a clean copy.
 * - Not an object / structurally wrong  -> ERR_BACKUP_INVALID_JSON
 * - Other schemaVersion                 -> ERR_BACKUP_UNSUPPORTED_SCHEMA
 */
/** At most this many cover images are read from one backup (protects against huge files). */
const MAX_COVERS = 5000;

/**
 * Keeps only well-formed cover entries (valid id, small jpeg/png/webp data URI). Invalid entries are dropped
 * on purpose: a cover is decoration, and one bad image must not make the whole backup unusable.
 */
function sanitizeCovers(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isJsonObject(raw)) return out;
  for (const [id, value] of Object.entries(raw).slice(0, MAX_COVERS)) {
    if (isValidCoverId(id) && validateCoverDataUri(value).ok) out[id] = value as string;
  }
  return out;
}

export function validateBackup(raw: unknown): Result<BackupEnvelope> {
  const invalid = (reason: string): Result<never> =>
    err(createError('ERR_BACKUP_INVALID_JSON', reason));
  if (!isRaw(raw)) return invalid('backup must be a JSON object');

  const version = raw['schemaVersion'];
  if (version !== 1) {
    return typeof version === 'number'
      ? err(createError('ERR_BACKUP_UNSUPPORTED_SCHEMA', `schemaVersion ${version}`))
      : invalid('schemaVersion is missing');
  }
  if (!isDateTime(raw['exportedAt'])) return invalid('exportedAt must be an ISO date-time');
  const platform = raw['sourcePlatform'];
  if (!(SOURCE_PLATFORMS as readonly unknown[]).includes(platform)) {
    return invalid('sourcePlatform must be "pwa" or "android"');
  }
  if (typeof raw['appVersion'] !== 'string') return invalid('appVersion must be a string');
  const settingsOverrides = raw['settingsOverrides'];
  if (settingsOverrides !== undefined && !isJsonObject(settingsOverrides)) {
    return invalid('settingsOverrides must be an object');
  }
  if (!Array.isArray(raw['mappings'])) return invalid('mappings must be an array');
  const rawHistory = raw['history'];
  if (rawHistory !== undefined && !Array.isArray(rawHistory))
    return invalid('history must be an array');

  const mappings: TagMapping[] = [];
  const ids = new Set<string>();
  const tagKeys = new Set<string>();
  for (const [index, item] of (raw['mappings'] as unknown[]).entries()) {
    const mapping = validateMapping(item, `mappings[${index}]`);
    if (!mapping.ok) return mapping;
    if (ids.has(mapping.value.id)) return invalid(`mappings[${index}]: duplicate id`);
    if (tagKeys.has(mapping.value.tagKey)) return invalid(`mappings[${index}]: duplicate tagKey`);
    ids.add(mapping.value.id);
    tagKeys.add(mapping.value.tagKey);
    mappings.push(mapping.value);
  }

  const history: HistoryEntry[] = [];
  const historyIds = new Set<string>();
  for (const [index, item] of ((rawHistory ?? []) as unknown[]).entries()) {
    const entry = validateHistoryEntry(item, `history[${index}]`);
    if (!entry.ok) return entry;
    if (historyIds.has(entry.value.id)) return invalid(`history[${index}]: duplicate id`);
    historyIds.add(entry.value.id);
    history.push(entry.value);
  }

  const covers = sanitizeCovers(raw['covers']);
  const envelope: BackupEnvelope = {
    schemaVersion: 1,
    exportedAt: raw['exportedAt'],
    sourcePlatform: platform as BackupEnvelope['sourcePlatform'],
    appVersion: raw['appVersion'],
    mappings,
    history,
  };
  if (settingsOverrides !== undefined) envelope.settingsOverrides = settingsOverrides;
  if (Object.keys(covers).length > 0) envelope.covers = covers;
  return ok(envelope);
}

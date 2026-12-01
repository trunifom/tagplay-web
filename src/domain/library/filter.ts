import type { ActionType, TagAction } from '../actions/tag-action';
import type { HistoryEntry, TagMapping } from '../backup/types';
import type { ErrorCode } from '../errors';

/** Longest allowed mapping name (library edit/assign and shared-link titles use the same limit). */
export const MAX_LABEL_LENGTH = 80;

/** Filter chips of the library (Pflichtenheft 7.3, tab 2). */
export type LibraryFilter =
  'all' | 'audio' | 'video' | 'youtube_music' | 'youtube' | 'modifier' | 'broken';

export const LIBRARY_FILTERS: readonly LibraryFilter[] = [
  'all',
  'audio',
  'video',
  'youtube_music',
  'youtube',
  'modifier',
  'broken',
];

/** Error codes that mean "the linked file or folder cannot be reached" (shown as broken link, repairable). */
const BROKEN_LINK_CODES: ReadonlySet<ErrorCode> = new Set([
  'ERR_MEDIA_FILE_NOT_FOUND',
  'ERR_MEDIA_PERMISSION_REVOKED',
]);

/**
 * Instant of an ISO timestamp. Imported backups may carry any offset ("+02:00") and any number of fractional digits,
 * for which comparing the TEXT gives wrong answers ("...10:00:00Z" sorts after "...10:00:00.500Z"). An unreadable
 * value sorts as the oldest.
 */
function timeOf(iso: string): number {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

/**
 * Mapping ids whose most recent scan failed because the media could not be reached. Needs the history in any
 * order; a later successful scan of the same mapping clears the flag again.
 */
export function brokenMappingIds(history: readonly HistoryEntry[]): Set<string> {
  const latest = new Map<string, HistoryEntry>();
  for (const entry of history) {
    if (entry.mappingId === null) continue;
    const seen = latest.get(entry.mappingId);
    if (seen === undefined || timeOf(entry.scannedAt) > timeOf(seen.scannedAt)) {
      latest.set(entry.mappingId, entry);
    }
  }
  const broken = new Set<string>();
  for (const [id, entry] of latest) {
    if (
      entry.outcome === 'error' &&
      entry.errorCode !== null &&
      BROKEN_LINK_CODES.has(entry.errorCode)
    ) {
      broken.add(id);
    }
  }
  return broken;
}

function filterOfAction(action: TagAction): Exclude<LibraryFilter, 'all' | 'broken'> | null {
  switch (action.type) {
    case 'local_audio':
    case 'local_folder_playlist':
      return 'audio';
    case 'local_video':
      return 'video';
    case 'youtube_music_track':
      return 'youtube_music';
    case 'youtube_video':
      return 'youtube';
    case 'youtube_playlist':
      return action.targetService === 'youtube_music' ? 'youtube_music' : 'youtube';
    case 'modifier_sleep_timer':
    case 'modifier_playback_control':
    case 'modifier_admin_mode':
      return 'modifier';
    case 'webhook_http':
      return null; // only visible under "All"
  }
}

export function matchesFilter(
  mapping: TagMapping,
  filter: LibraryFilter,
  brokenIds: ReadonlySet<string>,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'broken') return brokenIds.has(mapping.id);
  return filterOfAction(mapping.action) === filter;
}

/** Short badge (icon + word key) per action type; the UI maps the key to a German word. */
export const ACTION_BADGES: Record<ActionType, { icon: string; key: string }> = {
  local_audio: { icon: '🎵', key: 'audio' },
  local_folder_playlist: { icon: '📚', key: 'playlist' },
  local_video: { icon: '🎬', key: 'video' },
  youtube_video: { icon: '📺', key: 'youtube' },
  youtube_music_track: { icon: '🎶', key: 'youtube_music' },
  youtube_playlist: { icon: '📑', key: 'youtube_playlist' },
  modifier_sleep_timer: { icon: '😴', key: 'sleep' },
  modifier_playback_control: { icon: '⏯️', key: 'control' },
  modifier_admin_mode: { icon: '⚙️', key: 'admin' },
  webhook_http: { icon: '🔗', key: 'webhook' },
};

/** A human-readable one-liner about what the action does (also the searchable action text). */
export function actionSummary(action: TagAction): string {
  switch (action.type) {
    case 'local_audio':
    case 'local_video':
      return action.relativePath;
    case 'local_folder_playlist':
      return action.relativeFolderPath === '' ? '/' : action.relativeFolderPath;
    case 'youtube_video':
    case 'youtube_music_track':
      return action.videoId;
    case 'youtube_playlist':
      return action.playlistId;
    case 'modifier_sleep_timer':
      return `${action.durationMinutes} min`;
    case 'modifier_playback_control':
      return action.command;
    case 'modifier_admin_mode':
      return 'admin';
    case 'webhook_http':
      return action.url;
  }
}

export interface LibraryQuery {
  /** Free text; every word must occur in the label, tag key or action text (case-insensitive). */
  query: string;
  filter: LibraryFilter;
  brokenIds: ReadonlySet<string>;
}

/**
 * Filters and searches the library. Pure and allocation-light: one lower-cased haystack per mapping, so
 * thousands of mappings stay far below the 50 ms budget of the requirements (a test measures it).
 */
export function searchLibrary(mappings: readonly TagMapping[], q: LibraryQuery): TagMapping[] {
  const words = q.query
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '');
  return mappings.filter((mapping) => {
    if (!matchesFilter(mapping, q.filter, q.brokenIds)) return false;
    if (words.length === 0) return true;
    const haystack =
      `${mapping.label} ${mapping.tagKey} ${mapping.action.type} ${actionSummary(mapping.action)}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/** A sensible default name for a new mapping, derived from its action (the user can change it). */
export function defaultLabel(action: TagAction): string {
  switch (action.type) {
    case 'local_audio':
    case 'local_video':
      return action.fileName.replace(/\.[^.]+$/, '');
    case 'local_folder_playlist':
      return action.relativeFolderPath.split('/').filter(Boolean).at(-1) ?? 'Medienordner';
    case 'youtube_video':
      return 'YouTube-Video';
    case 'youtube_music_track':
      return 'YouTube-Music-Titel';
    case 'youtube_playlist':
      return action.targetService === 'youtube_music'
        ? 'YouTube-Music-Playlist'
        : 'YouTube-Playlist';
    case 'modifier_sleep_timer':
      return `Schlummer-Timer ${action.durationMinutes} min`;
    case 'modifier_playback_control':
      return 'Wiedergabe-Steuerung';
    case 'modifier_admin_mode':
      return 'Admin-Karte';
    case 'webhook_http':
      return 'Webhook';
  }
}

/** Sort orders of the library. */
export type LibrarySort = 'name' | 'name_desc' | 'newest' | 'oldest' | 'type';

export const LIBRARY_SORTS: readonly LibrarySort[] = [
  'name',
  'name_desc',
  'newest',
  'oldest',
  'type',
];

const byName = (a: TagMapping, b: TagMapping): number =>
  a.label.localeCompare(b.label, 'de', { sensitivity: 'base' }) || a.id.localeCompare(b.id);

/**
 * Returns a sorted copy (the input is never changed). Ties always fall back to the name so the order is
 * deterministic: "newest" = by creation date descending, "type" = grouped by action type.
 */
export function sortLibrary(mappings: readonly TagMapping[], order: LibrarySort): TagMapping[] {
  const copy = [...mappings];
  switch (order) {
    case 'name':
      return copy.sort(byName);
    case 'name_desc':
      return copy.sort((a, b) => byName(b, a));
    case 'newest':
      return copy.sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt) || byName(a, b));
    case 'oldest':
      return copy.sort((a, b) => timeOf(a.createdAt) - timeOf(b.createdAt) || byName(a, b));
    case 'type':
      return copy.sort((a, b) => a.action.type.localeCompare(b.action.type) || byName(a, b));
  }
}

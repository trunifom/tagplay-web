import type { BackupImportMode } from '../config/types';
import type { BackupEnvelope, HistoryEntry, ImportCounts, TagMapping } from './types';

export interface ImportPlanInput {
  existingMappings: readonly TagMapping[];
  existingHistoryIds: ReadonlySet<string>;
  incoming: BackupEnvelope;
  mode: BackupImportMode;
  /** Id generator used when an incoming id collides with a different local mapping. */
  newId: () => string;
}

/** Everything the service has to write; computed without touching the database. */
export interface ImportPlan {
  mappingsToPut: TagMapping[];
  mappingIdsToDelete: string[];
  historyToAdd: HistoryEntry[];
  /** True for mode "replace": the history table is emptied first. */
  clearHistory: boolean;
  counts: ImportCounts;
}

const time = (iso: string): number => Date.parse(iso);

/**
 * Pure conflict resolution for a backup import. Conflicts are decided per `tagKey`:
 * - merge     : a conflicting incoming mapping only wins if its `updatedAt` is newer ("newest wins").
 * - overwrite : a conflicting incoming mapping always wins; local mappings without conflict stay.
 * - replace   : all local mappings and history are removed first; the backup is taken as-is.
 * Non-conflicting mappings are always added. History rows are de-duplicated by id and re-pointed to the
 * final mapping id. Nothing is written here, so the same function powers the preview dialog.
 */
export function planImport(input: ImportPlanInput): ImportPlan {
  const { existingMappings, existingHistoryIds, incoming, mode, newId } = input;
  const counts: ImportCounts = {
    mappingsAdded: 0,
    mappingsUpdated: 0,
    mappingsSkipped: 0,
    mappingsRemoved: 0,
    historyAdded: 0,
  };

  if (mode === 'replace') {
    counts.mappingsRemoved = existingMappings.length;
    counts.mappingsAdded = incoming.mappings.length;
    counts.historyAdded = incoming.history.length;
    return {
      mappingsToPut: [...incoming.mappings],
      mappingIdsToDelete: existingMappings.map((mapping) => mapping.id),
      historyToAdd: [...incoming.history],
      clearHistory: true,
      counts,
    };
  }

  const byTagKey = new Map(existingMappings.map((mapping) => [mapping.tagKey, mapping]));
  const usedIds = new Set(existingMappings.map((mapping) => mapping.id));
  /** incoming mapping id -> id the mapping ends up with locally (needed to re-point history rows). */
  const idMap = new Map<string, string>();
  const mappingsToPut: TagMapping[] = [];

  for (const mapping of incoming.mappings) {
    const local = byTagKey.get(mapping.tagKey);
    if (local !== undefined) {
      idMap.set(mapping.id, local.id);
      const incomingWins = mode === 'overwrite' || time(mapping.updatedAt) > time(local.updatedAt);
      if (incomingWins) {
        // Keep the local id (history rows reference it) and the earliest creation date.
        const createdAt =
          time(local.createdAt) <= time(mapping.createdAt) ? local.createdAt : mapping.createdAt;
        mappingsToPut.push({ ...mapping, id: local.id, createdAt });
        counts.mappingsUpdated += 1;
      } else {
        counts.mappingsSkipped += 1;
      }
      continue;
    }
    // New tag: keep the incoming id unless it already belongs to a different local mapping.
    let id = mapping.id;
    while (usedIds.has(id)) id = newId();
    usedIds.add(id);
    idMap.set(mapping.id, id);
    mappingsToPut.push({ ...mapping, id });
    counts.mappingsAdded += 1;
  }

  const historyToAdd: HistoryEntry[] = [];
  for (const entry of incoming.history) {
    if (existingHistoryIds.has(entry.id)) continue;
    const mappingId = entry.mappingId === null ? null : (idMap.get(entry.mappingId) ?? null);
    historyToAdd.push({ ...entry, mappingId });
  }
  counts.historyAdded = historyToAdd.length;

  return { mappingsToPut, mappingIdsToDelete: [], historyToAdd, clearHistory: false, counts };
}

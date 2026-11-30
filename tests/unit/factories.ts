import type { BackupEnvelope, HistoryEntry, TagMapping } from '../../src/domain/backup/types';

/** Test data builders. Every builder returns a fresh, valid object that can be overridden per test. */

let counter = 0;

export function makeMapping(overrides: Partial<TagMapping> = {}): TagMapping {
  counter += 1;
  const hex = counter.toString(16).toUpperCase().padStart(14, '0');
  return {
    id: `map-${counter}`,
    tagKey: `uid:${hex}`,
    label: `Mapping ${counter}`,
    action: { type: 'modifier_admin_mode' },
    enabled: true,
    createdAt: '2026-11-20T14:00:00Z',
    updatedAt: '2026-11-20T14:00:00Z',
    ...overrides,
  };
}

export function makeHistory(overrides: Partial<HistoryEntry> = {}): HistoryEntry {
  counter += 1;
  return {
    id: `hist-${counter}`,
    tagKey: 'uid:04112233445566',
    mappingId: null,
    labelSnapshot: 'Label',
    triggeredBy: 'nfc',
    outcome: 'success',
    errorCode: null,
    scannedAt: '2026-11-29T19:06:46Z',
    ...overrides,
  };
}

export function makeEnvelope(overrides: Partial<BackupEnvelope> = {}): BackupEnvelope {
  return {
    schemaVersion: 1,
    exportedAt: '2026-11-30T09:00:00Z',
    sourcePlatform: 'pwa',
    appVersion: '1.0.0',
    mappings: [],
    history: [],
    ...overrides,
  };
}

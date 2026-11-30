import { describe, expect, it } from 'vitest';
import { planImport } from '../../src/domain/backup/plan';
import type { BackupImportMode } from '../../src/domain/config/types';
import { makeEnvelope, makeHistory, makeMapping } from './factories';

/** Deterministic id generator for collision tests. */
function idGenerator(prefix = 'new'): () => string {
  let n = 0;
  return () => {
    n += 1;
    return `${prefix}-${n}`;
  };
}

function plan(
  mode: BackupImportMode,
  existing: ReturnType<typeof makeMapping>[],
  incoming: ReturnType<typeof makeEnvelope>,
  existingHistoryIds: string[] = [],
) {
  return planImport({
    existingMappings: existing,
    existingHistoryIds: new Set(existingHistoryIds),
    incoming,
    mode,
    newId: idGenerator(),
  });
}

describe('planImport: non-conflicting data', () => {
  for (const mode of ['merge', 'overwrite', 'replace'] as const) {
    it(`adds new mappings in mode ${mode}`, () => {
      const incoming = makeEnvelope({ mappings: [makeMapping(), makeMapping()] });
      const result = plan(mode, [], incoming);
      expect(result.mappingsToPut).toHaveLength(2);
      expect(result.counts).toMatchObject({
        mappingsAdded: 2,
        mappingsUpdated: 0,
        mappingsSkipped: 0,
      });
    });
  }

  it('keeps unrelated local mappings in merge and overwrite', () => {
    const local = makeMapping();
    const incoming = makeEnvelope({ mappings: [makeMapping()] });
    for (const mode of ['merge', 'overwrite'] as const) {
      const result = plan(mode, [local], incoming);
      expect(result.mappingIdsToDelete).toEqual([]);
      expect(result.counts.mappingsRemoved).toBe(0);
    }
  });
});

describe('planImport: conflicts on the same tagKey', () => {
  const tagKey = 'uid:04AABBCCDDEEFF';

  it('merge: the newer side wins', () => {
    const local = makeMapping({ tagKey, label: 'local', updatedAt: '2026-11-20T00:00:00Z' });
    const newer = makeMapping({ tagKey, label: 'incoming', updatedAt: '2026-11-25T00:00:00Z' });
    const result = plan('merge', [local], makeEnvelope({ mappings: [newer] }));
    expect(result.mappingsToPut).toHaveLength(1);
    expect(result.mappingsToPut[0]).toMatchObject({ label: 'incoming', id: local.id });
    expect(result.counts).toMatchObject({ mappingsUpdated: 1, mappingsSkipped: 0 });
  });

  it('merge: an older or equal incoming mapping is skipped', () => {
    const local = makeMapping({ tagKey, label: 'local', updatedAt: '2026-11-25T00:00:00Z' });
    const older = makeMapping({ tagKey, label: 'old', updatedAt: '2026-11-20T00:00:00Z' });
    const equal = makeMapping({ tagKey, label: 'same', updatedAt: '2026-11-25T00:00:00Z' });
    for (const incoming of [older, equal]) {
      const result = plan('merge', [local], makeEnvelope({ mappings: [incoming] }));
      expect(result.mappingsToPut).toEqual([]);
      expect(result.counts.mappingsSkipped).toBe(1);
    }
  });

  it('overwrite: the incoming mapping always wins, even when older', () => {
    const local = makeMapping({ tagKey, label: 'local', updatedAt: '2026-11-25T00:00:00Z' });
    const older = makeMapping({ tagKey, label: 'old', updatedAt: '2026-11-01T00:00:00Z' });
    const result = plan('overwrite', [local], makeEnvelope({ mappings: [older] }));
    expect(result.mappingsToPut[0]).toMatchObject({ label: 'old', id: local.id });
    expect(result.counts.mappingsUpdated).toBe(1);
  });

  it('keeps the earliest createdAt of both sides', () => {
    const local = makeMapping({
      tagKey,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    });
    const incoming = makeMapping({
      tagKey,
      createdAt: '2026-06-01T00:00:00Z',
      updatedAt: '2026-11-02T00:00:00Z',
    });
    expect(
      plan('merge', [local], makeEnvelope({ mappings: [incoming] })).mappingsToPut[0]?.createdAt,
    ).toBe('2026-01-01T00:00:00Z');
    const earlierIncoming = makeMapping({
      tagKey,
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2026-11-02T00:00:00Z',
    });
    expect(
      plan('merge', [local], makeEnvelope({ mappings: [earlierIncoming] })).mappingsToPut[0]
        ?.createdAt,
    ).toBe('2025-01-01T00:00:00Z');
  });
});

describe('planImport: id collisions', () => {
  it('re-assigns the id when an incoming id belongs to a different local mapping', () => {
    const local = makeMapping({ id: 'shared-id' });
    const incoming = makeMapping({ id: 'shared-id' }); // different tagKey, same id
    const result = plan('merge', [local], makeEnvelope({ mappings: [incoming] }));
    expect(result.mappingsToPut[0]?.id).toBe('new-1');
    expect(result.counts.mappingsAdded).toBe(1);
  });

  it('keeps generating until the id is unused', () => {
    const local = makeMapping({ id: 'a' });
    const taken = makeMapping({ id: 'new-1' });
    const incoming = makeMapping({ id: 'a' });
    const result = planImport({
      existingMappings: [local, taken],
      existingHistoryIds: new Set(),
      incoming: makeEnvelope({ mappings: [incoming] }),
      mode: 'merge',
      newId: idGenerator(),
    });
    expect(result.mappingsToPut[0]?.id).toBe('new-2');
  });
});

describe('planImport: replace', () => {
  it('removes all local data and takes the backup as-is', () => {
    const locals = [makeMapping(), makeMapping()];
    const incoming = makeEnvelope({
      mappings: [makeMapping({ id: locals[0]?.id ?? 'x' })],
      history: [makeHistory(), makeHistory()],
    });
    const result = plan('replace', locals, incoming, ['old-history']);
    expect(result.mappingIdsToDelete).toEqual(locals.map((m) => m.id));
    expect(result.clearHistory).toBe(true);
    expect(result.historyToAdd).toHaveLength(2);
    expect(result.counts).toEqual({
      mappingsAdded: 1,
      mappingsUpdated: 0,
      mappingsSkipped: 0,
      mappingsRemoved: 2,
      historyAdded: 2,
    });
  });
});

describe('planImport: history', () => {
  it('de-duplicates history rows by id', () => {
    const existing = makeHistory({ id: 'h-1' });
    const fresh = makeHistory({ id: 'h-2' });
    const result = plan('merge', [], makeEnvelope({ history: [existing, fresh] }), ['h-1']);
    expect(result.historyToAdd.map((h) => h.id)).toEqual(['h-2']);
    expect(result.clearHistory).toBe(false);
    expect(result.counts.historyAdded).toBe(1);
  });

  it('re-points history rows to the final mapping id', () => {
    const tagKey = 'uid:04AABBCCDDEEFF';
    const local = makeMapping({ tagKey, id: 'local-id', updatedAt: '2026-01-01T00:00:00Z' });
    const incoming = makeMapping({ tagKey, id: 'remote-id', updatedAt: '2026-02-01T00:00:00Z' });
    const collide = makeMapping({ id: 'local-id' }); // new tag whose id collides with the local mapping
    const history = [
      makeHistory({ mappingId: 'remote-id' }),
      makeHistory({ mappingId: collide.id }),
      makeHistory({ mappingId: 'unknown-mapping' }),
      makeHistory({ mappingId: null }),
    ];
    const result = plan('merge', [local], makeEnvelope({ mappings: [incoming, collide], history }));
    expect(result.historyToAdd.map((h) => h.mappingId)).toEqual(['local-id', 'new-1', null, null]);
  });
});

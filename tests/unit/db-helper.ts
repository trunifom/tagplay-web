import 'fake-indexeddb/auto';
import { TagPlayDb } from '../../src/storage/db';

/** Test helpers for IndexedDB-backed tests (fake-indexeddb gives every test an isolated database). */

let dbCounter = 0;

export interface TestDb {
  db: TagPlayDb;
  /** Closes and deletes the database. Call in afterEach. */
  dispose: () => Promise<void>;
}

export function createTestDb(): TestDb {
  dbCounter += 1;
  const name = `tagplay-test-db-${dbCounter}-${Math.random().toString(36).slice(2)}`;
  const db = new TagPlayDb(name);
  return {
    db,
    dispose: async () => {
      db.close();
      await TagPlayDb.delete(name);
    },
  };
}

/** A controllable clock: every call returns the current time; `advance` moves it forward. */
export function makeClock(startIso = '2026-11-30T09:00:00.000Z'): {
  now: () => Date;
  advance: (ms: number) => void;
  set: (iso: string) => void;
} {
  let current = Date.parse(startIso);
  return {
    now: () => new Date(current),
    advance: (ms) => {
      current += ms;
    },
    set: (iso) => {
      current = Date.parse(iso);
    },
  };
}

/** Deterministic id generator: `id-1`, `id-2`, ... */
export function makeIds(prefix = 'id'): () => string {
  let n = 0;
  return () => {
    n += 1;
    return `${prefix}-${n}`;
  };
}

/** Unwraps an ok Result or fails the test with the error. */
export function unwrap<T>(result: { ok: boolean; value?: T; error?: unknown }): T {
  if (!result.ok) throw new Error(`expected ok, got ${JSON.stringify(result.error)}`);
  return result.value as T;
}

/** Error code of a failed Result, or null for an ok Result. */
export function errorCode(result: { ok: boolean; error?: { code: string } }): string | null {
  return result.ok ? null : (result.error?.code ?? null);
}

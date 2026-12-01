import { describe, expect, it } from 'vitest';
import { KV_PARENTAL_ATTEMPTS, createAttemptStore } from '../../src/app/attempt-store';
import { createError } from '../../src/domain/errors';
import type { JsonValue } from '../../src/domain/json';
import { err, ok } from '../../src/domain/result';
import type { Result } from '../../src/domain/result';
import { errorCode, unwrap } from './db-helper';

function memoryKv(initial: JsonValue | null = null, fail = false) {
  const kv = {
    value: initial,
    key: '',
    get: (key: string): Promise<Result<JsonValue | null>> => {
      kv.key = key;
      return Promise.resolve(fail ? err(createError('ERR_STORAGE_UNAVAILABLE')) : ok(kv.value));
    },
    set: (key: string, value: JsonValue): Promise<Result<void>> => {
      kv.key = key;
      if (fail) return Promise.resolve(err(createError('ERR_STORAGE_UNAVAILABLE')));
      kv.value = value;
      return Promise.resolve(ok(undefined));
    },
  };
  return kv;
}

describe('createAttemptStore', () => {
  it('writes and reads the state under its own key', async () => {
    const kv = memoryKv();
    const store = createAttemptStore(kv);
    expect(unwrap(await store.load())).toBeNull();
    unwrap(await store.save({ failures: 2, lockedUntilMs: 77 }));
    expect(kv.key).toBe(KV_PARENTAL_ATTEMPTS);
    expect(unwrap(await store.load())).toEqual({ failures: 2, lockedUntilMs: 77 });
  });

  it('reads values of an unexpected shape as "nothing stored"', async () => {
    for (const bad of ['text', 5, [1, 2], { failures: 'x', lockedUntilMs: 1 }, { failures: 1 }]) {
      expect(unwrap(await createAttemptStore(memoryKv(bad as JsonValue)).load())).toBeNull();
    }
  });

  it('passes storage errors on as typed errors', async () => {
    const store = createAttemptStore(memoryKv(null, true));
    expect(errorCode(await store.load())).toBe('ERR_STORAGE_UNAVAILABLE');
    expect(errorCode(await store.save({ failures: 1, lockedUntilMs: 0 }))).toBe(
      'ERR_STORAGE_UNAVAILABLE',
    );
  });
});

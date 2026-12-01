import type { JsonValue } from '../domain/json';
import type { AttemptState, AttemptStore } from '../domain/parental/attempt-limiter';
import { ok } from '../domain/result';
import type { Result } from '../domain/result';

/** Key-value table slot of the parental gate's wrong-answer counter. */
export const KV_PARENTAL_ATTEMPTS = 'parental.attempts';

interface KeyValue {
  get(key: string): Promise<Result<JsonValue | null>>;
  set(key: string, value: JsonValue): Promise<Result<void>>;
}

/**
 * Keeps the parental gate's wrong-answer counter in the key-value table, so reloading the page does not reset it.
 * A stored value of an unexpected shape reads as "nothing stored" (the gate then starts clean); storage errors are
 * passed on as typed errors and handled by the limiter (reported, the gate keeps working in memory).
 */
export function createAttemptStore(kv: KeyValue): AttemptStore {
  return {
    async load(): Promise<Result<AttemptState | null>> {
      const stored = await kv.get(KV_PARENTAL_ATTEMPTS);
      if (!stored.ok) return stored;
      const value = stored.value;
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return ok(null);
      const { failures, lockedUntilMs } = value;
      if (typeof failures !== 'number' || typeof lockedUntilMs !== 'number') return ok(null);
      return ok({ failures, lockedUntilMs });
    },
    save(state: AttemptState): Promise<Result<void>> {
      return kv.set(KV_PARENTAL_ATTEMPTS, {
        failures: state.failures,
        lockedUntilMs: state.lockedUntilMs,
      });
    },
  };
}

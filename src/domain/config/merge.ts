import { UNSAFE_KEYS, isJsonObject } from '../json';
import type { JsonObject } from '../json';
import { cloneJson, ownValue } from './paths';

function mergeInto(target: JsonObject, source: JsonObject): void {
  for (const [key, value] of Object.entries(source)) {
    if (UNSAFE_KEYS.has(key) || (value as unknown) === undefined) continue;
    if (isJsonObject(value)) {
      const existing = ownValue(target, key);
      const next: JsonObject = isJsonObject(existing) ? existing : {};
      mergeInto(next, value);
      target[key] = next;
    } else {
      target[key] = cloneJson(value);
    }
  }
}

/**
 * ConfigMerger: deterministic deep merge with fixed priority (later layers win).
 * Objects are merged recursively, arrays and scalars (incl. null) are replaced. Inputs stay unchanged.
 */
export function deepMerge(...layers: ReadonlyArray<JsonObject | undefined>): JsonObject {
  const result: JsonObject = {};
  for (const layer of layers) {
    if (layer !== undefined) mergeInto(result, layer);
  }
  return result;
}

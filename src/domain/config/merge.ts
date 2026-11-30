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
 * ConfigMerger: deterministisches Deep-Merge mit fester Prioritaet (spaetere Schichten gewinnen).
 * Objekte werden rekursiv gemischt, Arrays und Skalare (inkl. null) ersetzt. Eingaben bleiben unveraendert.
 */
export function deepMerge(...layers: ReadonlyArray<JsonObject | undefined>): JsonObject {
  const result: JsonObject = {};
  for (const layer of layers) {
    if (layer !== undefined) mergeInto(result, layer);
  }
  return result;
}

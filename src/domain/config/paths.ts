import { UNSAFE_KEYS, isJsonObject } from '../json';
import type { JsonObject, JsonValue } from '../json';

/** Paths are dot-separated, e.g. "nfc.debounceMs". */
function splitPath(path: string): string[] {
  return path.split('.');
}

/** Returns own properties only (no prototype chain). */
export function ownValue(obj: JsonObject, key: string): JsonValue | undefined {
  return Object.hasOwn(obj, key) ? obj[key] : undefined;
}

export function getAtPath(root: JsonObject, path: string): JsonValue | undefined {
  let current: JsonValue | undefined = root;
  for (const segment of splitPath(path)) {
    if (!isJsonObject(current)) return undefined;
    current = ownValue(current, segment);
  }
  return current;
}

/** Sets a value, creating intermediate objects. Returns false for unsafe/colliding paths. */
export function setAtPath(root: JsonObject, path: string, value: JsonValue): boolean {
  const segments = splitPath(path);
  if (segments.some((segment) => UNSAFE_KEYS.has(segment))) return false;
  const last = segments[segments.length - 1] as string; // split() always returns >= 1 element
  let current = root;
  for (const segment of segments.slice(0, -1)) {
    const existing = ownValue(current, segment);
    if (existing === undefined) {
      const created: JsonObject = {};
      current[segment] = created;
      current = created;
    } else if (isJsonObject(existing)) {
      current = existing;
    } else {
      return false;
    }
  }
  current[last] = value;
  return true;
}

/** Removes a value or subtree and thereby cleans up parents that became empty. */
export function deleteAtPath(root: JsonObject, path: string): boolean {
  const segments = splitPath(path);
  const last = segments[segments.length - 1] as string; // split() always returns >= 1 element
  const trail: Array<{ parent: JsonObject; key: string; node: JsonObject }> = [];
  let current = root;
  for (const segment of segments.slice(0, -1)) {
    const next = ownValue(current, segment);
    if (!isJsonObject(next)) return false;
    trail.push({ parent: current, key: segment, node: next });
    current = next;
  }
  if (!Object.hasOwn(current, last)) return false;
  delete current[last];
  for (const { parent, key, node } of trail.reverse()) {
    if (Object.keys(node).length > 0) break;
    delete parent[key];
  }
  return true;
}

/** All leaf paths (arrays count as leaves, empty objects produce no entries). */
export function flattenLeaves(obj: JsonObject, prefix = ''): Array<[string, JsonValue]> {
  const leaves: Array<[string, JsonValue]> = [];
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix === '' ? key : `${prefix}.${key}`;
    if (isJsonObject(value)) {
      leaves.push(...flattenLeaves(value, path));
    } else {
      leaves.push([path, value]);
    }
  }
  return leaves;
}

export function jsonEqual(a: JsonValue, b: JsonValue): boolean {
  if (Array.isArray(a)) {
    return (
      Array.isArray(b) && a.length === b.length && a.every((item, i) => jsonEqual(item, b[i] as JsonValue))
    );
  }
  if (isJsonObject(a)) {
    if (!isJsonObject(b)) return false;
    const keysA = Object.keys(a);
    return (
      keysA.length === Object.keys(b).length &&
      keysA.every((key) => Object.hasOwn(b, key) && jsonEqual(a[key] as JsonValue, b[key] as JsonValue))
    );
  }
  return a === b;
}

/** Deep copy; dangerous keys are discarded. */
export function cloneJson(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(cloneJson);
  if (isJsonObject(value)) {
    const copy: JsonObject = {};
    for (const [key, child] of Object.entries(value)) {
      if (!UNSAFE_KEYS.has(key)) copy[key] = cloneJson(child);
    }
    return copy;
  }
  return value;
}

/** Returns a copy of `obj` that only contains the given top-level keys (deep-cloned). */
export function pickKeys(obj: JsonObject, keys: readonly string[]): JsonObject {
  const picked: JsonObject = {};
  for (const key of keys) {
    const value = ownValue(obj, key);
    if (value !== undefined) picked[key] = cloneJson(value);
  }
  return picked;
}

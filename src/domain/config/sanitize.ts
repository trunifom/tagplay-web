import { UNSAFE_KEYS, isJsonObject } from '../json';
import type { JsonObject, JsonPrimitive, JsonValue } from '../json';
import { createError } from '../errors';
import type { TagPlayError } from '../errors';
import { checkConstraint } from './constraints';
import type { SchemaNode } from './constraints';
import { cloneJson, ownValue, setAtPath } from './paths';

export interface SanitizeContext {
  /** Wert-Referenz unterhalb der GUI-Ebene (Defaults + env): bestimmt Schluessel und Typen. */
  reference: JsonObject;
  /** settings.v1.schema.json */
  schema: SchemaNode;
  extra: Readonly<Record<string, SchemaNode>>;
  dynamic: Readonly<Record<string, SchemaNode>>;
  overridableRoots: readonly string[];
}

export interface SanitizeResult {
  /** Nur gueltige Overrides. Ungueltige Werte fehlen -> effektiv gilt der Wert der unteren Ebene (Fallback). */
  clean: JsonObject;
  issues: TagPlayError[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toPrimitive(raw: unknown): JsonPrimitive | undefined {
  if (raw === null || typeof raw === 'string' || typeof raw === 'boolean') return raw;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  return undefined;
}

/** Wandelt Blattwerte in JSON um; undefined = nicht darstellbar (Objekt, Funktion, NaN, ...). */
function toJsonLeaf(raw: unknown): JsonValue | undefined {
  if (Array.isArray(raw)) {
    const items: JsonPrimitive[] = [];
    for (const element of raw as unknown[]) {
      const primitive = toPrimitive(element);
      if (primitive === undefined) return undefined;
      items.push(primitive);
    }
    return items;
  }
  return toPrimitive(raw);
}

function typeCompatible(reference: JsonValue, value: JsonValue): boolean {
  if (reference === null) return value === null || typeof value === 'string';
  if (Array.isArray(reference)) return Array.isArray(value);
  if (Array.isArray(value) || value === null) return false;
  return typeof reference === typeof value;
}

function constraintNodes(path: string, ctx: SanitizeContext): SchemaNode[] {
  let schemaNode: SchemaNode | undefined = ctx.schema;
  for (const segment of path.split('.')) {
    const children: Readonly<Record<string, SchemaNode>> | undefined = schemaNode?.properties;
    schemaNode =
      children !== undefined && Object.hasOwn(children, segment) ? children[segment] : undefined;
  }
  return [schemaNode, ctx.extra[path], ctx.dynamic[path]].filter(
    (node): node is SchemaNode => node !== undefined,
  );
}

/**
 * Prueft partielle Overrides gegen Referenz, Schema und Wertebereiche. Ungueltige Werte werden
 * verworfen (-> Grenzwert-Fallback auf die untere Ebene) und als typisierte Fehler gemeldet.
 */
export function sanitizeOverrides(input: unknown, ctx: SanitizeContext): SanitizeResult {
  const clean: JsonObject = {};
  const issues: TagPlayError[] = [];

  const reject = (code: 'ERR_CONFIG_SCHEMA_INVALID' | 'ERR_CONFIG_VALUE_OUT_OF_RANGE', path: string, detail: string): void => {
    issues.push(createError(code, `${path}: ${detail}`));
  };

  const checkLeaf = (path: string, raw: unknown, reference: JsonValue): void => {
    const value = toJsonLeaf(raw);
    if (value === undefined) {
      reject('ERR_CONFIG_SCHEMA_INVALID', path, 'value must be a JSON primitive or array of primitives');
      return;
    }
    if (!typeCompatible(reference, value)) {
      reject('ERR_CONFIG_SCHEMA_INVALID', path, 'value type does not match the setting');
      return;
    }
    for (const node of constraintNodes(path, ctx)) {
      const violation = checkConstraint(value, node);
      if (violation !== null) {
        reject(
          violation.kind === 'range' ? 'ERR_CONFIG_VALUE_OUT_OF_RANGE' : 'ERR_CONFIG_SCHEMA_INVALID',
          path,
          violation.detail,
        );
        return;
      }
    }
    setAtPath(clean, path, cloneJson(value));
  };

  const walk = (source: Record<string, unknown>, reference: JsonObject, prefix: string): void => {
    for (const [key, raw] of Object.entries(source)) {
      const path = prefix === '' ? key : `${prefix}.${key}`;
      if (UNSAFE_KEYS.has(key)) {
        reject('ERR_CONFIG_SCHEMA_INVALID', path, 'forbidden key');
        continue;
      }
      if (prefix === '' && !ctx.overridableRoots.includes(key)) {
        reject('ERR_CONFIG_SCHEMA_INVALID', path, 'not overridable (code-only or unknown section)');
        continue;
      }
      const referenceValue = ownValue(reference, key);
      if (referenceValue === undefined) {
        reject('ERR_CONFIG_SCHEMA_INVALID', path, 'unknown setting');
      } else if (isJsonObject(referenceValue)) {
        if (isPlainObject(raw)) {
          walk(raw, referenceValue, path);
        } else {
          reject('ERR_CONFIG_SCHEMA_INVALID', path, 'expected an object');
        }
      } else {
        checkLeaf(path, raw, referenceValue);
      }
    }
  };

  if (isPlainObject(input)) {
    walk(input, ctx.reference, '');
  } else {
    reject('ERR_CONFIG_SCHEMA_INVALID', '(root)', 'overrides must be a JSON object');
  }
  return { clean, issues };
}

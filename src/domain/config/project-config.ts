import settingsSchema from '../../../schemas/settings.v1.schema.json';
import { isJsonObject } from '../json';
import type { JsonObject } from '../json';
import { EXTRA_CONSTRAINTS, dynamicConstraintsFrom } from './constraints';
import { deepMerge } from './merge';
import { getAtPath, ownValue } from './paths';
import { sanitizeOverrides } from './sanitize';
import type { SanitizeContext } from './sanitize';
import { OVERRIDABLE_ROOTS } from './types';
import type { EffectiveConfig, EnvironmentName, ProjectConfigBundle } from './types';

const SCHEMA_VERSION_FILES: ReadonlyArray<readonly [string, keyof ProjectConfigBundle]> = [
  ['app.defaults.json', 'appDefaults'],
  ['ui.themes.json', 'uiThemes'],
  ['features.flags.json', 'featureFlags'],
  ['nfc.profiles.json', 'nfcProfiles'],
  ['web.defaults.json', 'webDefaults'],
];

function withoutSchemaVersion(file: JsonObject): JsonObject {
  const rest: JsonObject = { ...file };
  delete rest['schemaVersion'];
  return rest;
}

function objectOrEmpty(value: unknown): JsonObject {
  return isJsonObject(value) ? value : {};
}

/** Stage 1: merge all default files (shared contract + web-only settings) into a single tree. */
export function composeBase(bundle: ProjectConfigBundle): JsonObject {
  return deepMerge(bundle.appDefaults, withoutSchemaVersion(bundle.webDefaults), {
    features: withoutSchemaVersion(bundle.featureFlags),
    nfcProfiles: withoutSchemaVersion(bundle.nfcProfiles),
    themes: objectOrEmpty(ownValue(bundle.uiThemes, 'themes')),
    layout: objectOrEmpty(ownValue(bundle.uiThemes, 'layout')),
  });
}

/** Stufe 1 + 2: Defaults mit den Umgebungs-Overrides (env.dev.json / env.prod.json). */
export function composeLayered(bundle: ProjectConfigBundle, environment: EnvironmentName): JsonObject {
  return deepMerge(composeBase(bundle), bundle.env[environment]);
}

export function createSanitizeContext(layered: JsonObject): SanitizeContext {
  return {
    reference: layered,
    schema: settingsSchema,
    extra: EXTRA_CONSTRAINTS,
    dynamic: dynamicConstraintsFrom(layered),
    overridableRoots: OVERRIDABLE_ROOTS,
  };
}

/** Typisierte Sicht; setzt voraus, dass die Eingabe den Build-Sync (validateBundle) bestanden hat. */
export function toEffective(layered: JsonObject): EffectiveConfig {
  return layered as unknown as EffectiveConfig;
}

function pickOverridableRoots(tree: JsonObject): JsonObject {
  const picked: JsonObject = {};
  for (const root of OVERRIDABLE_ROOTS) {
    const value = ownValue(tree, root);
    if (value !== undefined) picked[root] = value;
  }
  return picked;
}

/**
 * Build-Sync-Regeln ohne Dateisystem: schemaVersion, Pflichtbereiche, Wertebereiche, env-Schluessel
 * und Debounce-Grenzen. Liefert lesbare Fehlertexte (leer = gueltig).
 */
export function validateBundle(bundle: ProjectConfigBundle): string[] {
  const errors: string[] = [];

  for (const [fileName, key] of SCHEMA_VERSION_FILES) {
    if (ownValue(bundle[key], 'schemaVersion') !== 1) {
      errors.push(`${fileName}: schemaVersion must be 1`);
    }
  }
  for (const section of ['themes', 'layout']) {
    if (!isJsonObject(ownValue(bundle.uiThemes, section))) {
      errors.push(`ui.themes.json: "${section}" must be an object`);
    }
  }

  const base = composeBase(bundle);
  const baseContext = createSanitizeContext(base);

  const bounds = getAtPath(base, 'nfcProfiles.debounceBoundsMs');
  const min = isJsonObject(bounds) ? bounds['min'] : undefined;
  const max = isJsonObject(bounds) ? bounds['max'] : undefined;
  const fallback = isJsonObject(bounds) ? bounds['default'] : undefined;
  if (
    typeof min !== 'number' ||
    typeof max !== 'number' ||
    typeof fallback !== 'number' ||
    min > max ||
    fallback < min ||
    fallback > max
  ) {
    errors.push('nfc.profiles.json: debounceBoundsMs needs numeric min <= default <= max');
  }

  for (const issue of sanitizeOverrides(pickOverridableRoots(base), baseContext).issues) {
    // technicalDetail ist bei Sanitizer-Fehlern immer "<pfad>: <grund>"
    const detail = String(issue.technicalDetail);
    const file = detail.startsWith('features.')
      ? 'features.flags.json'
      : detail.startsWith('pwa.')
        ? 'web.defaults.json'
        : 'app.defaults.json';
    errors.push(`${file}: ${detail}`);
  }
  for (const environment of ['dev', 'prod'] as const) {
    for (const issue of sanitizeOverrides(bundle.env[environment], baseContext).issues) {
      errors.push(`env.${environment}.json: ${String(issue.technicalDetail)}`);
    }
  }
  return errors;
}

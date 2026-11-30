import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { composeLayered, validateBundle } from '../src/domain/config/project-config';
import type { EnvironmentName, ProjectConfigBundle } from '../src/domain/config/types';
import { isJsonObject } from '../src/domain/json';
import type { JsonObject } from '../src/domain/json';

export const GENERATED_RELATIVE_PATH = 'src/generated/project-config.json';

export interface SyncResult {
  ok: boolean;
  errors: string[];
  /** true, wenn die generierte Datei neu geschrieben wurde. */
  written: boolean;
}

interface ReadResult {
  bundle: ProjectConfigBundle | null;
  errors: string[];
}

function readJsonObject(file: string): { value: JsonObject | null; error: string | null } {
  const name = path.basename(file);
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    return { value: null, error: `${name}: cannot read file (${(error as Error).message})` };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return { value: null, error: `${name}: invalid JSON (${(error as Error).message})` };
  }
  if (!isJsonObject(parsed)) {
    return { value: null, error: `${name}: root must be a JSON object` };
  }
  return { value: parsed, error: null };
}

/** Liest config/*.json (vier Default-Dateien + env.dev/env.prod). */
export function readProjectConfig(configDir: string): ReadResult {
  const errors: string[] = [];
  const read = (fileName: string): JsonObject | null => {
    const result = readJsonObject(path.join(configDir, fileName));
    if (result.error !== null) errors.push(result.error);
    return result.value;
  };
  const appDefaults = read('app.defaults.json');
  const uiThemes = read('ui.themes.json');
  const featureFlags = read('features.flags.json');
  const nfcProfiles = read('nfc.profiles.json');
  const webDefaults = read('web.defaults.json');
  const dev = read('env.dev.json');
  const prod = read('env.prod.json');
  if (
    errors.length > 0 ||
    appDefaults === null ||
    uiThemes === null ||
    featureFlags === null ||
    nfcProfiles === null ||
    webDefaults === null ||
    dev === null ||
    prod === null
  ) {
    return { bundle: null, errors };
  }
  return {
    bundle: { appDefaults, uiThemes, featureFlags, nfcProfiles, webDefaults, env: { dev, prod } },
    errors,
  };
}

function validateAgainstSchema(
  bundle: ProjectConfigBundle,
  schemaFile: string,
  errors: string[],
): void {
  const schemaRead = readJsonObject(schemaFile);
  if (schemaRead.value === null) {
    errors.push(String(schemaRead.error));
    return;
  }
  // strictRequired aus: settings.v1.schema.json verlangt "ui.simple", definiert es aber nicht unter
  // "properties" (geteilter Vertrag mit tagplay-android, daher hier nicht aenderbar).
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });
  let validate;
  try {
    validate = ajv.compile(schemaRead.value);
  } catch (error) {
    errors.push(`settings.v1.schema.json: invalid schema (${(error as Error).message})`);
    return;
  }
  for (const environment of ['dev', 'prod'] as EnvironmentName[]) {
    if (!validate(composeLayered(bundle, environment))) {
      for (const issue of validate.errors ?? []) {
        errors.push(`schema (${environment}): ${issue.instancePath || '/'} ${issue.message}`);
      }
    }
  }
}

/**
 * Build-Sync: validiert alle config/*.json (Schema + Wertebereiche + Merge je Umgebung) und
 * schreibt das Bundle nach src/generated/project-config.json. Bei Fehlern wird nichts geschrieben.
 */
export function syncConfig(options: { rootDir?: string } = {}): SyncResult {
  const rootDir = options.rootDir ?? process.cwd();
  const { bundle, errors } = readProjectConfig(path.join(rootDir, 'config'));
  if (bundle === null) return { ok: false, errors, written: false };

  errors.push(...validateBundle(bundle));
  validateAgainstSchema(bundle, path.join(rootDir, 'schemas', 'settings.v1.schema.json'), errors);
  if (errors.length > 0) return { ok: false, errors, written: false };

  const target = path.join(rootDir, GENERATED_RELATIVE_PATH);
  const content = `${JSON.stringify(bundle, null, 2)}\n`;
  const unchanged = fs.existsSync(target) && fs.readFileSync(target, 'utf8') === content;
  if (!unchanged) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  return { ok: true, errors: [], written: !unchanged };
}

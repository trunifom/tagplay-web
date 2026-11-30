import { createError } from '../errors';
import type { TagPlayError } from '../errors';
import { isJsonObject } from '../json';
import type { JsonObject, JsonValue } from '../json';
import { err, ok } from '../result';
import type { Result } from '../result';
import { deepMerge } from './merge';
import { cloneJson, deleteAtPath, flattenLeaves, getAtPath, jsonEqual, setAtPath } from './paths';
import { composeLayered, createSanitizeContext, toEffective } from './project-config';
import { sanitizeOverrides } from './sanitize';
import { PROFILE_KIND, PROFILE_SCHEMA_VERSION } from './types';
import type { ConfigProfile, EffectiveConfig, EnvironmentName, ProjectConfigBundle } from './types';

/** Persistenz der GUI-Overrides (IndexedDB in App 1). Fehler werden als Result gemeldet. */
export interface OverrideRepository {
  load(): Promise<Result<JsonObject>>;
  save(overrides: JsonObject): Promise<Result<void>>;
}

export interface ConfigSnapshot {
  /** Ergebnis des Merges: Defaults < env < GUI-Overrides. */
  readonly effective: EffectiveConfig;
  /** Nur die Abweichungen von den Code-Defaults (Form wie `settingsOverrides` im Backup v1). */
  readonly overrides: JsonObject;
  /** Beim Laden/Importieren verworfene Werte (Grenzwert-Fallback), fuer Warnbanner/Diagnose. */
  readonly issues: readonly TagPlayError[];
}

export interface ImportReport {
  readonly applied: number;
  readonly rejected: readonly TagPlayError[];
}

export type ImportMode = 'merge' | 'replace';
export type ConfigListener = (snapshot: ConfigSnapshot) => void;

export interface ConfigStoreDeps {
  project: ProjectConfigBundle;
  environment: EnvironmentName;
  repository: OverrideRepository;
  /** Uhr-Injektion fuer deterministische Tests. */
  now?: () => Date;
  /** Diagnose-Hook (z. B. DiagnosticLogger ab P1-02): erhaelt jeden gemeldeten Fehler. */
  onIssue?: (issue: TagPlayError) => void;
}

export interface ConfigStore {
  getSnapshot(): ConfigSnapshot;
  /** Registriert einen Listener fuer Live-Updates; liefert die Abmelde-Funktion. */
  subscribe(listener: ConfigListener): () => void;
  setOverride(path: string, value: JsonValue): Promise<Result<ConfigSnapshot>>;
  /** Setzt einen Parameter ("nfc.debounceMs") oder eine ganze Kategorie ("nfc") auf den Default zurueck. */
  resetOverride(path: string): Promise<Result<ConfigSnapshot>>;
  resetAll(): Promise<Result<ConfigSnapshot>>;
  isOverridden(path: string): boolean;
  /** Wert unterhalb der GUI-Ebene (Defaults + env) - Basis der Abweichungsmarkierung. */
  getDefault(path: string): JsonValue | undefined;
  exportProfile(): ConfigProfile;
  importProfile(raw: unknown, mode: ImportMode): Promise<Result<ImportReport>>;
}

function describeUnknown(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function createConfigStore(deps: ConfigStoreDeps): Promise<ConfigStore> {
  const layered = composeLayered(deps.project, deps.environment);
  const context = createSanitizeContext(layered);
  const now = deps.now ?? (() => new Date());
  const listeners = new Set<ConfigListener>();

  const report = (issue: TagPlayError): void => {
    deps.onIssue?.(issue);
  };

  const snapshotOf = (overrides: JsonObject, issues: readonly TagPlayError[]): ConfigSnapshot => ({
    effective: toEffective(deepMerge(layered, overrides)),
    overrides,
    issues,
  });

  /** Overrides, die dem Default entsprechen, sind keine Abweichung und werden nicht gespeichert. */
  const pruneDefaults = (overrides: JsonObject): void => {
    for (const [path, value] of flattenLeaves(overrides)) {
      if (jsonEqual(getAtPath(layered, path) as JsonValue, value)) deleteAtPath(overrides, path);
    }
  };

  // Start: gespeicherte Overrides laden; bei Fehlern sicher auf Defaults zurueckfallen.
  const loaded = await deps.repository.load();
  const startIssues: TagPlayError[] = [];
  let startOverrides: JsonObject = {};
  if (loaded.ok) {
    const sanitized = sanitizeOverrides(loaded.value, context);
    startOverrides = sanitized.clean;
    startIssues.push(...sanitized.issues);
  } else {
    startIssues.push(loaded.error);
  }
  startIssues.forEach(report);
  let state = snapshotOf(startOverrides, startIssues);

  const notify = (): void => {
    for (const listener of [...listeners]) {
      try {
        listener(state);
      } catch (error) {
        report(createError('ERR_CONFIG_SCHEMA_INVALID', `listener failed: ${describeUnknown(error)}`));
      }
    }
  };

  // Schreibzugriffe laufen strikt nacheinander (kein Lost Update bei schnellen GUI-Aenderungen).
  let tail: Promise<unknown> = Promise.resolve();
  const exclusive = <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(task);
    tail = run.then(
      () => undefined,
      () => undefined, // Fehler erreicht den Aufrufer ueber `run`; die Queue bleibt benutzbar.
    );
    return run;
  };

  const commit = async (
    next: JsonObject,
    issues: readonly TagPlayError[],
  ): Promise<Result<ConfigSnapshot>> => {
    const saved = await deps.repository.save(next);
    if (!saved.ok) {
      report(saved.error);
      return err(saved.error); // Rollback: state bleibt unveraendert
    }
    state = snapshotOf(next, issues);
    notify();
    return ok(state);
  };

  return {
    getSnapshot: () => state,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    setOverride: (path, value) =>
      exclusive(async () => {
        const candidate: JsonObject = {};
        if (!setAtPath(candidate, path, value)) {
          return err(createError('ERR_CONFIG_SCHEMA_INVALID', `${path}: invalid path`));
        }
        const checked = sanitizeOverrides(candidate, context);
        const firstIssue = checked.issues[0];
        if (firstIssue !== undefined) return err(firstIssue);
        const next = deepMerge(state.overrides, checked.clean);
        pruneDefaults(next);
        return commit(next, state.issues);
      }),

    resetOverride: (path) =>
      exclusive(async () => {
        if (getAtPath(layered, path) === undefined) {
          return err(createError('ERR_CONFIG_SCHEMA_INVALID', `${path}: unknown setting`));
        }
        const next = cloneJson(state.overrides) as JsonObject;
        if (!deleteAtPath(next, path)) return ok(state);
        return commit(next, state.issues);
      }),

    resetAll: () =>
      exclusive(async () => {
        if (Object.keys(state.overrides).length === 0) return ok(state);
        return commit({}, []);
      }),

    isOverridden: (path) => getAtPath(state.overrides, path) !== undefined,

    getDefault(path) {
      const value = getAtPath(layered, path);
      return value === undefined ? undefined : cloneJson(value);
    },

    exportProfile: () => ({
      schemaVersion: PROFILE_SCHEMA_VERSION,
      kind: PROFILE_KIND,
      exportedAt: now().toISOString(),
      overrides: cloneJson(state.overrides) as JsonObject,
    }),

    importProfile: (raw, mode) =>
      exclusive(async () => {
        if (!isJsonObject(raw) || raw['kind'] !== PROFILE_KIND) {
          return err(createError('ERR_BACKUP_INVALID_JSON', 'not a TagPlay config profile'));
        }
        const version = raw['schemaVersion'];
        if (version !== PROFILE_SCHEMA_VERSION) {
          return err(
            typeof version === 'number'
              ? createError('ERR_BACKUP_UNSUPPORTED_SCHEMA', `schemaVersion ${version}`)
              : createError('ERR_BACKUP_INVALID_JSON', 'schemaVersion missing'),
          );
        }
        if (!isJsonObject(raw['overrides'])) {
          return err(createError('ERR_BACKUP_INVALID_JSON', 'overrides must be an object'));
        }
        const sanitized = sanitizeOverrides(raw['overrides'], context);
        const next = mode === 'replace' ? sanitized.clean : deepMerge(state.overrides, sanitized.clean);
        pruneDefaults(next);
        const committed = await commit(next, sanitized.issues);
        if (!committed.ok) return err(committed.error);
        sanitized.issues.forEach(report);
        return ok({ applied: flattenLeaves(sanitized.clean).length, rejected: sanitized.issues });
      }),
  };
}

import path from 'node:path';
import type { OverrideRepository } from '../../src/domain/config/config-store';
import type { ProjectConfigBundle } from '../../src/domain/config/types';
import { createError } from '../../src/domain/errors';
import type { JsonObject } from '../../src/domain/json';
import { err, ok } from '../../src/domain/result';
import type { Result } from '../../src/domain/result';
import { cloneJson } from '../../src/domain/config/paths';
import { readProjectConfig } from '../../scripts/sync-config';

export const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');

/** Liest die echten config/*.json des Repos (Single Source of Truth). */
export function loadBundle(): ProjectConfigBundle {
  const read = readProjectConfig(path.join(REPO_ROOT, 'config'));
  if (read.bundle === null) {
    throw new Error(`config/ nicht lesbar: ${read.errors.join('; ')}`);
  }
  return read.bundle;
}

/** Tiefe Kopie des Bundles fuer mutierende Tests. */
export function cloneBundle(bundle: ProjectConfigBundle): ProjectConfigBundle {
  return cloneJson(bundle as unknown as JsonObject) as unknown as ProjectConfigBundle;
}

/** In-Memory-Ersatz fuer das IndexedDB-Repository. */
export class MemoryRepository implements OverrideRepository {
  stored: JsonObject;
  failLoad = false;
  failSave = false;
  saveCalls = 0;

  constructor(initial: JsonObject = {}) {
    this.stored = cloneJson(initial) as JsonObject;
  }

  load(): Promise<Result<JsonObject>> {
    if (this.failLoad) {
      return Promise.resolve(err(createError('ERR_DB_MIGRATION_FAILED', 'load failed')));
    }
    return Promise.resolve(ok(cloneJson(this.stored) as JsonObject));
  }

  save(overrides: JsonObject): Promise<Result<void>> {
    this.saveCalls += 1;
    if (this.failSave) {
      return Promise.resolve(err(createError('ERR_STORAGE_QUOTA_EXCEEDED', 'save failed')));
    }
    this.stored = cloneJson(overrides) as JsonObject;
    return Promise.resolve(ok(undefined));
  }
}

import type { ConfigStore } from '../domain/config/config-store';
import { deepMerge } from '../domain/config/merge';
import { deleteAtPath, flattenLeaves, pickKeys } from '../domain/config/paths';
import {
  DEVICE_LOCAL_SETTINGS,
  OVERRIDABLE_ROOTS,
  PROFILE_KIND,
  PROFILE_SCHEMA_VERSION,
  SHARED_SETTINGS_ROOTS,
} from '../domain/config/types';
import { err, ok } from '../domain/result';
import type { BackupSettingsPort } from './backup-service';

/** Roots that exist only in the PWA (not part of the JSON-v1 contract) - a backup restore must keep them. */
const WEB_ONLY_ROOTS = OVERRIDABLE_ROOTS.filter((root) => !SHARED_SETTINGS_ROOTS.includes(root));

/**
 * Adapts the ConfigStore to the backup service's settings port. The store keeps doing its own
 * validation (invalid values fall back to defaults and are reported as `rejected`).
 */
export function createConfigBackupPort(store: ConfigStore): BackupSettingsPort {
  return {
    exportSharedOverrides: () => {
      const shared = pickKeys(store.getSnapshot().overrides, SHARED_SETTINGS_ROOTS);
      for (const path of DEVICE_LOCAL_SETTINGS) deleteAtPath(shared, path); // e.g. the PIN hash stays on the device
      return shared;
    },

    snapshotOverrides: () => structuredClone(store.getSnapshot().overrides),

    async restoreOverrides(overrides) {
      // "replace" swaps all overrides; device-local secrets already on this device are kept by the store.
      const restored = await store.importProfile(
        { schemaVersion: PROFILE_SCHEMA_VERSION, kind: PROFILE_KIND, overrides },
        'replace',
      );
      return restored.ok ? ok(undefined) : err(restored.error);
    },

    async importSharedOverrides(overrides, mode) {
      // In "replace" mode the store replaces ALL overrides; carry the web-only ones over explicitly.
      const kept =
        mode === 'replace' ? pickKeys(store.getSnapshot().overrides, WEB_ONLY_ROOTS) : {};
      const result = await store.importProfile(
        {
          schemaVersion: PROFILE_SCHEMA_VERSION,
          kind: PROFILE_KIND,
          overrides: deepMerge(kept, overrides),
        },
        mode,
      );
      if (!result.ok) return err(result.error);
      return ok({
        applied: Math.max(0, result.value.applied - flattenLeaves(kept).length),
        rejected: result.value.rejected,
      });
    },
  };
}

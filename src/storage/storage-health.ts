import { mapDomError } from '../domain/error-mapper';
import { err, ok } from '../domain/result';
import type { Result } from '../domain/result';

/** The subset of `navigator.storage` that is used (all members optional: older browsers lack them). */
export interface StorageManagerLike {
  persisted?: () => Promise<boolean>;
  persist?: () => Promise<boolean>;
  estimate?: () => Promise<{ usage?: number; quota?: number }>;
}

/** Live settings (pwa.storage.*). */
export interface StorageHealthSettings {
  requestPersistentStorage: boolean;
  quotaWarnPercent: number;
}

export interface PersistenceStatus {
  /** False when the browser has no persistence API at all. */
  supported: boolean;
  /** True when the browser promised not to evict our data under storage pressure. */
  persisted: boolean;
  /** True when this call actually asked the browser (and was answered). */
  requested: boolean;
}

export interface StorageUsage {
  supported: boolean;
  usageBytes: number;
  quotaBytes: number;
  /** usage / quota in percent (0 when the quota is unknown). */
  percentUsed: number;
  /** True when `percentUsed` reached `pwa.storage.quotaWarnPercent`. */
  warn: boolean;
}

/**
 * Protects local data against browser eviction (`navigator.storage.persist()`) and reports how much
 * storage is used (`estimate()`). All browser calls are wrapped so a failing API yields a typed error.
 */
export class StorageHealth {
  private readonly manager: StorageManagerLike | undefined;
  private readonly getSettings: () => StorageHealthSettings;

  constructor(manager: StorageManagerLike | undefined, getSettings: () => StorageHealthSettings) {
    this.manager = manager;
    this.getSettings = getSettings;
  }

  /**
   * Requests persistent storage if the setting allows it and it was not granted yet.
   * `requestPersistentStorage = false` only reports the current state and never prompts.
   */
  async ensurePersistence(): Promise<Result<PersistenceStatus>> {
    const manager = this.manager;
    if (manager?.persisted === undefined || manager.persist === undefined) {
      return ok({ supported: false, persisted: false, requested: false });
    }
    try {
      if (await manager.persisted())
        return ok({ supported: true, persisted: true, requested: false });
      if (!this.getSettings().requestPersistentStorage) {
        return ok({ supported: true, persisted: false, requested: false });
      }
      return ok({ supported: true, persisted: await manager.persist(), requested: true });
    } catch (error) {
      return err(mapDomError(error, 'storage'));
    }
  }

  /** Explicit user request (button): asks the browser even if `requestPersistentStorage` is off. */
  async requestPersistence(): Promise<Result<PersistenceStatus>> {
    const manager = this.manager;
    if (manager?.persisted === undefined || manager.persist === undefined) {
      return ok({ supported: false, persisted: false, requested: false });
    }
    try {
      if (await manager.persisted())
        return ok({ supported: true, persisted: true, requested: false });
      return ok({ supported: true, persisted: await manager.persist(), requested: true });
    } catch (error) {
      return err(mapDomError(error, 'storage'));
    }
  }

  /** Current usage and quota; `warn` is set from `pwa.storage.quotaWarnPercent`. */
  async getUsage(): Promise<Result<StorageUsage>> {
    if (this.manager?.estimate === undefined) {
      return ok({ supported: false, usageBytes: 0, quotaBytes: 0, percentUsed: 0, warn: false });
    }
    try {
      const estimate = await this.manager.estimate();
      const usageBytes = estimate.usage ?? 0;
      const quotaBytes = estimate.quota ?? 0;
      const percentUsed = quotaBytes > 0 ? (usageBytes / quotaBytes) * 100 : 0;
      return ok({
        supported: true,
        usageBytes,
        quotaBytes,
        percentUsed,
        warn: percentUsed >= this.getSettings().quotaWarnPercent,
      });
    } catch (error) {
      return err(mapDomError(error, 'storage'));
    }
  }
}

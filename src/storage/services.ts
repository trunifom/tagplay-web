import type { ConfigStore } from '../domain/config/config-store';
import type { DiagnosticLogger } from '../domain/diagnostics/logger';
import type { Result } from '../domain/result';
import { BackupService } from './backup-service';
import { createConfigBackupPort } from './config-backup-port';
import type { TagPlayDb } from './db';
import { CoverRepository } from './cover-repository';
import { HistoryRepository } from './history-repository';
import { guard } from './guard';
import { KvRepository } from './kv-repository';
import { MappingRepository } from './mapping-repository';
import { MediaHandleRepository } from './media-handle-repository';
import { StorageHealth } from './storage-health';
import type { StorageManagerLike } from './storage-health';

export interface StorageServicesDeps {
  db: TagPlayDb;
  store: ConfigStore;
  logger?: DiagnosticLogger;
  appVersion: string;
  /** `navigator.storage` in the browser; omitted in tests. */
  storageManager?: StorageManagerLike;
  now?: () => Date;
  newId?: () => string;
}

export interface StorageServices {
  mappings: MappingRepository;
  history: HistoryRepository;
  mediaHandles: MediaHandleRepository;
  /** App state (last backup, play time, snoozes). */
  kv: KvRepository;
  /** Cover images. */
  covers: CoverRepository;
  backup: BackupService;
  health: StorageHealth;
  /** Deletes the whole local database (all tables); the app must reload afterwards. */
  erase(): Promise<Result<void>>;
}

/**
 * Wires the persistence services to the live configuration: every limit (history size, backup size,
 * file name prefix, quota warning, ...) is read from the ConfigStore at call time, so GUI changes apply
 * immediately without recreating anything.
 */
export function createStorageServices(deps: StorageServicesDeps): StorageServices {
  const now = deps.now ?? ((): Date => new Date());
  const newId = deps.newId ?? ((): string => crypto.randomUUID());
  const config = () => deps.store.getSnapshot().effective;

  const mappings = new MappingRepository(deps.db, { now, newId });
  const history = new HistoryRepository(deps.db, {
    now,
    newId,
    getSettings: () => ({
      historyMaxEntries: config().storage.historyMaxEntries,
      recordUnknownTagsInHistory: config().storage.recordUnknownTagsInHistory,
    }),
  });
  const mediaHandles = new MediaHandleRepository(deps.db, { now, newId });
  const kv = new KvRepository(deps.db);
  const covers = new CoverRepository(deps.db, { now, newId });
  const backup = new BackupService({
    db: deps.db,
    now,
    newId,
    appVersion: deps.appVersion,
    settings: createConfigBackupPort(deps.store),
    getSettings: () => ({
      fileNamePrefix: config().pwa.backup.fileNamePrefix,
      maxImportFileMb: config().pwa.backup.maxImportFileMb,
      historyMaxEntries: config().storage.historyMaxEntries,
      undoMaxMb: config().pwa.backup.undoMaxMb,
    }),
    onIssue: (issue) => deps.logger?.logError(issue),
  });
  const health = new StorageHealth(deps.storageManager, () => config().pwa.storage);

  const erase = (): Promise<Result<void>> => guard(() => deps.db.delete());

  return { mappings, history, mediaHandles, kv, covers, backup, health, erase };
}

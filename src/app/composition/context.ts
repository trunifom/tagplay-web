import type { SaveOutcome } from '../../adapters/file-saver';
import type { ConfigStore } from '../../domain/config/config-store';
import type { EffectiveConfig, EnvironmentName } from '../../domain/config/types';
import type { DiagnosticLogger } from '../../domain/diagnostics/logger';
import type { TagPlayError } from '../../domain/errors';
import type { Result } from '../../domain/result';
import type { StorageServices } from '../../storage/services';

/** A file that is saved through the browser (save dialog or download). */
export interface FileToSave {
  fileName: string;
  content: string;
}

/**
 * What every part of the application needs from the composition root: the page, live configuration, logging,
 * persistence and file saving. Built once in main.ts; the composition modules only read from it.
 */
export interface AppContext {
  root: HTMLElement;
  environment: EnvironmentName;
  configStore: ConfigStore;
  /** The live effective configuration (changes apply without a restart). */
  config: () => EffectiveConfig;
  logger: DiagnosticLogger;
  /** Sends a failure to the diagnostic log (used where a failure has no other place to go). */
  reportIssue: (issue: TagPlayError) => void;
  services: StorageServices;
  /** Saves a text file (JSON backup, settings profile, log) through the save dialog or a download. */
  saveFile: (file: FileToSave) => Promise<Result<SaveOutcome>>;
}

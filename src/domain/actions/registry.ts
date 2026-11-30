import type { DiagnosticLogger } from '../diagnostics/logger';
import { mapDomError } from '../error-mapper';
import type { ErrorContext } from '../error-mapper';
import { createError } from '../errors';
import { err, ok } from '../result';
import type { Result } from '../result';
import type { TriggerSource } from '../backup/types';
import type { ActionType, TagAction } from './tag-action';

export interface ExecutionContext {
  tagKey: string;
  triggeredBy: TriggerSource;
}

export type ActionExecutor<T extends ActionType> = (
  action: Extract<TagAction, { type: T }>,
  context: ExecutionContext,
) => Promise<Result<void>>;

type AnyExecutor = (action: TagAction, context: ExecutionContext) => Promise<Result<void>>;

/** Kontext fuer das Mapping unerwarteter Exceptions je Aktionstyp. */
function errorContextFor(type: ActionType): ErrorContext {
  if (type === 'local_audio' || type === 'local_video' || type === 'local_folder_playlist') {
    return 'media';
  }
  if (type.startsWith('youtube_')) return 'youtube';
  return 'config';
}

/**
 * ActionExecutorRegistry (Command-/Registry-Pattern): ordnet jedem Aktionstyp genau einen Executor zu.
 * Die Executor-Implementierungen folgen in P1-05 (Medien), P1-06 (YouTube/Mod-Karten) und spaeter (Webhooks).
 */
export class ActionExecutorRegistry {
  private readonly executors = new Map<ActionType, AnyExecutor>();
  private readonly logger: DiagnosticLogger | undefined;

  constructor(logger?: DiagnosticLogger) {
    this.logger = logger;
  }

  register<T extends ActionType>(type: T, executor: ActionExecutor<T>): Result<void> {
    if (this.executors.has(type)) {
      return err(createError('ERR_CONFIG_SCHEMA_INVALID', `executor already registered: ${type}`));
    }
    this.executors.set(type, executor as unknown as AnyExecutor);
    return ok(undefined);
  }

  has(type: ActionType): boolean {
    return this.executors.has(type);
  }

  /** Fuehrt die Aktion aus. Wirft nie: unerwartete Exceptions werden gemappt, protokolliert und als Fehler geliefert. */
  async execute(action: TagAction, context: ExecutionContext): Promise<Result<void>> {
    const executor = this.executors.get(action.type);
    if (executor === undefined) {
      return err(createError('ERR_CONFIG_SCHEMA_INVALID', `no executor for ${action.type}`));
    }
    try {
      return await executor(action, context);
    } catch (error) {
      const mapped = mapDomError(error, errorContextFor(action.type));
      this.logger?.logError(mapped, { actionType: action.type });
      return err(mapped);
    }
  }
}

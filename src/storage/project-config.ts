import bundle from '../generated/project-config.json';
import type { EnvironmentName, ProjectConfigBundle } from '../domain/config/types';

/**
 * Vom Build-Sync (scripts/sync-config.ts) validiertes Abbild von config/*.json.
 * Die Datei entsteht bei predev/prebuild/typecheck bzw. durch das Vite-Plugin und ist nicht eingecheckt.
 */
export const projectConfig = bundle as unknown as ProjectConfigBundle;

export function currentEnvironment(isProduction: boolean): EnvironmentName {
  return isProduction ? 'prod' : 'dev';
}

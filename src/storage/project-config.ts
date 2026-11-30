import bundle from '../generated/project-config.json';
import type { EnvironmentName, ProjectConfigBundle } from '../domain/config/types';

/**
 * Image of config/*.json validated by the build sync (scripts/sync-config.ts).
 * The file is generated on predev/prebuild/typecheck or by the Vite plugin and is not checked in.
 */
export const projectConfig = bundle as unknown as ProjectConfigBundle;

export function currentEnvironment(isProduction: boolean): EnvironmentName {
  return isProduction ? 'prod' : 'dev';
}

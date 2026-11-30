import { mapDomError } from '../error-mapper';
import { createError } from '../errors';
import { err, ok } from '../result';
import type { Result } from '../result';

/** Minimal shape of a File System Access handle's permission API. Both methods are optional (older browsers). */
export interface PermissionHandle {
  queryPermission?: (descriptor: { mode: 'read' }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: 'read' }) => Promise<PermissionState>;
}

export type PermissionState = 'granted' | 'denied' | 'prompt';

/**
 * State of access to a remembered media location.
 * - granted     : reading works
 * - prompt      : the browser must ask again (needs a user gesture) - typical after a restart
 * - denied      : the user (or the browser) refused
 * - unsupported : the handle has no permission API; reading is simply attempted
 */
export type AccessState = PermissionState | 'unsupported';

/** Access is only ever requested for reading (Least Privilege; the app never writes media). */
const READ_ONLY = { mode: 'read' } as const;

/** Reads the current permission without prompting. */
export async function queryAccess(handle: PermissionHandle): Promise<Result<AccessState>> {
  if (handle.queryPermission === undefined) return ok('unsupported');
  try {
    return ok(await handle.queryPermission(READ_ONLY));
  } catch (error) {
    return err(mapDomError(error, 'media'));
  }
}

/**
 * Makes sure reading is allowed before every access (permissions can be revoked at any time).
 *
 * `requestIfNeeded` asks the browser when the state is `prompt`; that call only works inside a user
 * gesture (a click, or a Web NFC reading event). Without it a `prompt` state is reported so the UI can
 * offer a "renew access" button. A refusal is ERR_MEDIA_PERMISSION_REVOKED.
 */
export async function ensureAccess(
  handle: PermissionHandle,
  options: { requestIfNeeded: boolean },
): Promise<Result<void>> {
  const state = await queryAccess(handle);
  if (!state.ok) return state;
  if (state.value === 'granted' || state.value === 'unsupported') return ok(undefined);
  if (state.value === 'denied') {
    return err(createError('ERR_MEDIA_PERMISSION_REVOKED', 'access denied'));
  }
  if (!options.requestIfNeeded || handle.requestPermission === undefined) {
    return err(createError('ERR_MEDIA_PERMISSION_REVOKED', 'access must be renewed by the user'));
  }
  try {
    const answer = await handle.requestPermission(READ_ONLY);
    return answer === 'granted'
      ? ok(undefined)
      : err(createError('ERR_MEDIA_PERMISSION_REVOKED', `access ${answer}`));
  } catch (error) {
    return err(mapDomError(error, 'media'));
  }
}

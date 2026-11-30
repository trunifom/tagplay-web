import { createError } from './errors';
import type { ErrorCode, TagPlayError } from './errors';

/** Functional context in which a browser/platform error occurred. */
export type ErrorContext = 'nfc' | 'media' | 'youtube' | 'storage' | 'config';

const QUOTA_ERROR_NAME = 'QuotaExceededError';

/** DOMException/Error names -> canonical codes per context (spec 8.1 and 9.2). */
const NAME_MAPS: Record<ErrorContext, Readonly<Record<string, ErrorCode>>> = {
  nfc: {
    NotSupportedError: 'ERR_NFC_UNSUPPORTED',
    InvalidStateError: 'ERR_NFC_UNSUPPORTED',
    NotAllowedError: 'ERR_NFC_PERMISSION_DENIED',
    NotReadableError: 'ERR_NFC_DISABLED',
  },
  media: {
    AbortError: 'ERR_MEDIA_PICKER_ABORTED',
    NotFoundError: 'ERR_MEDIA_FILE_NOT_FOUND',
    // A path segment is a file where a directory was expected (or vice versa), or the file became unreadable.
    TypeMismatchError: 'ERR_MEDIA_FILE_NOT_FOUND',
    NotReadableError: 'ERR_MEDIA_FILE_NOT_FOUND',
    NotAllowedError: 'ERR_MEDIA_PERMISSION_REVOKED',
    SecurityError: 'ERR_MEDIA_PERMISSION_REVOKED',
    NotSupportedError: 'ERR_MEDIA_CODEC_UNSUPPORTED',
    EncodingError: 'ERR_MEDIA_CODEC_UNSUPPORTED',
  },
  youtube: {
    TypeError: 'ERR_YT_OFFLINE',
    NetworkError: 'ERR_YT_OFFLINE',
  },
  storage: {},
  config: {},
};

const FALLBACKS: Record<ErrorContext, ErrorCode> = {
  nfc: 'ERR_NFC_UNSUPPORTED',
  media: 'ERR_MEDIA_FILE_NOT_FOUND',
  youtube: 'ERR_YT_OEMBED_FAILED',
  // IndexedDB failures other than quota: the storage is unavailable (ERR_DB_MIGRATION_FAILED is reserved for migrations).
  storage: 'ERR_STORAGE_UNAVAILABLE',
  // The "config" context is used for unexpected exceptions inside actions: an internal error, not a bad setting.
  config: 'ERR_INTERNAL',
};

function property(target: unknown, key: 'name' | 'inner'): unknown {
  return typeof target === 'object' && target !== null
    ? (target as Record<string, unknown>)[key]
    : undefined;
}

function describeError(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

/**
 * ErrorMapper: maps arbitrary thrown values (DOMException, Dexie errors, TypeError, ...) onto
 * the canonical TagPlayError model. Never throws.
 */
export function mapDomError(error: unknown, context: ErrorContext): TagPlayError {
  // Dexie wraps original errors in `inner`; both names are checked.
  const names = [property(error, 'name'), property(property(error, 'inner'), 'name')];
  const detail = describeError(error);
  if (names.includes(QUOTA_ERROR_NAME)) {
    return createError('ERR_STORAGE_QUOTA_EXCEEDED', detail);
  }
  const map = NAME_MAPS[context];
  for (const name of names) {
    if (typeof name === 'string' && Object.hasOwn(map, name)) {
      return createError(map[name] as ErrorCode, detail);
    }
  }
  return createError(FALLBACKS[context], detail);
}

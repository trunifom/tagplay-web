import { createError } from './errors';
import type { ErrorCode, TagPlayError } from './errors';

/** Fachlicher Kontext, in dem ein Browser-/Plattformfehler aufgetreten ist. */
export type ErrorContext = 'nfc' | 'media' | 'youtube' | 'storage' | 'config';

const QUOTA_ERROR_NAME = 'QuotaExceededError';

/** DOMException-/Error-Namen -> kanonische Codes je Kontext (Pflichtenheft 8.1 und 9.2). */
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
  storage: 'ERR_DB_MIGRATION_FAILED',
  config: 'ERR_CONFIG_SCHEMA_INVALID',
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
 * ErrorMapper: bildet beliebige geworfene Werte (DOMException, Dexie-Fehler, TypeError, ...) auf
 * das kanonische TagPlayError-Modell ab. Wirft nie.
 */
export function mapDomError(error: unknown, context: ErrorContext): TagPlayError {
  // Dexie verpackt Original-Fehler in `inner`; beide Namen werden geprueft.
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

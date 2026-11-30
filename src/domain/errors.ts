/**
 * Typed error model according to schemas/errors.v1.schema.json.
 * The codes and categories must match the shared schema exactly (see tests/unit/errors.test.ts).
 */
export type ErrorCategory =
  'nfc' | 'media' | 'youtube' | 'storage' | 'backup' | 'config' | 'security';

interface CatalogEntry {
  readonly category: ErrorCategory;
  readonly recoverable: boolean;
}

export const ERROR_CATALOG = {
  ERR_NFC_UNSUPPORTED: { category: 'nfc', recoverable: false },
  ERR_NFC_DISABLED: { category: 'nfc', recoverable: true },
  ERR_NFC_PERMISSION_DENIED: { category: 'nfc', recoverable: true },
  ERR_NFC_NON_NDEF_WEB: { category: 'nfc', recoverable: true },
  ERR_NFC_RANDOM_UID: { category: 'nfc', recoverable: true },
  ERR_NFC_TAG_LOST: { category: 'nfc', recoverable: true },
  ERR_NFC_INTENT_BLOCKED_OS: { category: 'nfc', recoverable: true },
  ERR_MEDIA_FILE_NOT_FOUND: { category: 'media', recoverable: true },
  ERR_MEDIA_PERMISSION_REVOKED: { category: 'media', recoverable: true },
  ERR_MEDIA_SAF_GRANT_LIMIT: { category: 'media', recoverable: true },
  ERR_MEDIA_SAMSUNG_EXT_STORAGE_BUG: { category: 'media', recoverable: true },
  ERR_MEDIA_CODEC_UNSUPPORTED: { category: 'media', recoverable: false },
  ERR_MEDIA_PICKER_ABORTED: { category: 'media', recoverable: true },
  ERR_YT_APP_NOT_INSTALLED: { category: 'youtube', recoverable: true },
  ERR_YT_OFFLINE: { category: 'youtube', recoverable: true },
  ERR_YT_INVALID_URL: { category: 'youtube', recoverable: true },
  ERR_YT_OEMBED_FAILED: { category: 'youtube', recoverable: true },
  ERR_YT_BLOCKED_IN_KIDS_MODE: { category: 'youtube', recoverable: true },
  ERR_STORAGE_QUOTA_EXCEEDED: { category: 'storage', recoverable: true },
  ERR_BACKUP_INVALID_JSON: { category: 'backup', recoverable: true },
  ERR_BACKUP_UNSUPPORTED_SCHEMA: { category: 'backup', recoverable: false },
  ERR_BACKUP_PARTIAL_RELINK: { category: 'backup', recoverable: true },
  ERR_DB_MIGRATION_FAILED: { category: 'storage', recoverable: false },
  ERR_CONFIG_SCHEMA_INVALID: { category: 'config', recoverable: true },
  ERR_CONFIG_VALUE_OUT_OF_RANGE: { category: 'config', recoverable: true },
  ERR_PARENTAL_GATE_FAILED: { category: 'security', recoverable: true },
  // Added in the web app after the review (proposal docs/project-management/08-vorschlag-fehlerkatalog.md);
  // tagplay-android has to mirror them in its copy of the shared schema.
  ERR_STORAGE_UNAVAILABLE: { category: 'storage', recoverable: true },
  ERR_MEDIA_AUTOPLAY_BLOCKED: { category: 'media', recoverable: true },
  ERR_NFC_INVALID_UID: { category: 'nfc', recoverable: true },
  ERR_ACTION_UNAVAILABLE: { category: 'config', recoverable: true },
  ERR_INTERNAL: { category: 'config', recoverable: false },
  ERR_BACKUP_TOO_LARGE: { category: 'backup', recoverable: true },
  ERR_WEBHOOK_FAILED: { category: 'config', recoverable: true },
  ERR_KIDS_QUIET_HOURS: { category: 'security', recoverable: true },
  ERR_KIDS_TIME_LIMIT: { category: 'security', recoverable: true },
} as const satisfies Record<string, CatalogEntry>;

export type ErrorCode = keyof typeof ERROR_CATALOG;

export const ERROR_CODES = Object.keys(ERROR_CATALOG) as readonly ErrorCode[];

export interface TagPlayError {
  readonly code: ErrorCode;
  readonly category: ErrorCategory;
  readonly recoverable: boolean;
  /** i18n key for the user-friendly message (the UI layer resolves it). */
  readonly userMessageKey: string;
  /** For diagnostics/log only - never file contents, passwords or payment data. */
  readonly technicalDetail: string | null;
}

export function createError(code: ErrorCode, technicalDetail: string | null = null): TagPlayError {
  const entry: CatalogEntry = ERROR_CATALOG[code];
  return {
    code,
    category: entry.category,
    recoverable: entry.recoverable,
    userMessageKey: `error.${code}`,
    technicalDetail,
  };
}

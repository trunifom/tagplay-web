import { isJsonObject } from '../json';
import type { JsonObject, JsonValue } from '../json';
import { getAtPath } from './paths';

/** Subset of JSON Schema needed for setting values. */
export interface SchemaNode {
  type?: string | readonly string[];
  enum?: readonly unknown[];
  const?: unknown;
  minimum?: number;
  maximum?: number;
  /** Constraint every array element must satisfy (JSON Schema `items`). */
  items?: SchemaNode;
  /** Minimum number of array elements (JSON Schema `minItems`). */
  minItems?: number;
  /** Minimum string length (JSON Schema `minLength`). */
  minLength?: number;
  /** Regular expression a string value must match (JSON Schema `pattern`). */
  pattern?: string;
  properties?: Readonly<Record<string, SchemaNode>>;
}

export interface ConstraintViolation {
  /** "type" = wrong type/structure, "range" = value outside the allowed range. */
  kind: 'type' | 'range';
  detail: string;
}

function matchesType(value: JsonValue, typeName: string): boolean {
  switch (typeName) {
    case 'integer':
      return Number.isInteger(value);
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'string':
      return typeof value === 'string';
    case 'boolean':
      return typeof value === 'boolean';
    case 'null':
      return value === null;
    case 'object':
      return isJsonObject(value);
    case 'array':
      return Array.isArray(value);
    default:
      return false;
  }
}

export function checkConstraint(value: JsonValue, node: SchemaNode): ConstraintViolation | null {
  if (node.type !== undefined) {
    const types = typeof node.type === 'string' ? [node.type] : node.type;
    if (!types.some((typeName) => matchesType(value, typeName))) {
      return { kind: 'type', detail: `expected type ${types.join('|')}` };
    }
  }
  if (node.enum !== undefined && !node.enum.includes(value)) {
    return { kind: 'range', detail: `value must be one of ${JSON.stringify(node.enum)}` };
  }
  if (node.const !== undefined && value !== node.const) {
    return { kind: 'range', detail: `value must be ${JSON.stringify(node.const)}` };
  }
  if (typeof value === 'number') {
    if (node.minimum !== undefined && value < node.minimum) {
      return { kind: 'range', detail: `value must be >= ${node.minimum}` };
    }
    if (node.maximum !== undefined && value > node.maximum) {
      return { kind: 'range', detail: `value must be <= ${node.maximum}` };
    }
  }
  if (Array.isArray(value)) {
    if (node.minItems !== undefined && value.length < node.minItems) {
      return { kind: 'range', detail: `list must have at least ${node.minItems} entries` };
    }
    if (node.items !== undefined) {
      for (const item of value) {
        const violation = checkConstraint(item, node.items);
        if (violation !== null) return violation;
      }
    }
  }
  if (typeof value === 'string') {
    if (node.minLength !== undefined && value.length < node.minLength) {
      return { kind: 'range', detail: `text must have at least ${node.minLength} characters` };
    }
    if (node.pattern !== undefined && !new RegExp(node.pattern).test(value)) {
      return { kind: 'range', detail: `text must match ${node.pattern}` };
    }
  }
  return null;
}

/** Boolean settings of the catalog (spec 6.2) that the schema does not type. */
const BOOLEAN_SETTINGS: readonly string[] = [
  'ui.simple.showTrackTitles',
  'ui.simple.showCoverArt',
  'kids.blockExternalLinks',
  'kids.allowQuickTilesWithoutTag',
  'kids.lockButtonsMode',
  'kids.enableScreenPinningPrompt',
  'nfc.pauseOnTagRemoved',
  'nfc.suppressPlatformSound',
  'nfc.backgroundLaunchAliasEnabled',
  'nfc.vibrateOnScan',
  'media.resumePlaybackDefault',
  'media.pauseOnHeadsetUnplug',
  'media.sleepTimerFinishTrack',
  'media.fetchOEmbedMetadata',
  'storage.recordUnknownTagsInHistory',
  'debug.showTagInspector',
  'features.enableTagSimulator',
  'features.enableQrFallback',
  'features.enableModificationCards',
  'features.enableAdminTag',
  'features.enableWebhooks',
  'features.enableEmbeddedYouTubePlayer',
  'features.enableDiagnosticLogExport',
  'pwa.storage.requestPersistentStorage',
  'pwa.backup.confirmDestructiveImport',
  'pwa.media.opfsCacheEnabled',
  'pwa.youtube.autoOpenBrowser',
  'pwa.media.shuffle',
  'pwa.tagEditor.showRemoveBehavior',
  'pwa.youtube.useIntentLinks',
  'pwa.youtube.openInBrowserFallback',
  'pwa.youtube.embedAutoplay',
  'pwa.youtube.embedPrivacyMode',
  'pwa.covers.autoFromFolder',
  'pwa.covers.youtubeThumbnails',
  'pwa.share.enabled',
  'pwa.kidsSafety.quietHoursEnabled',
  'pwa.appearance.readableFont',
  'pwa.webhooks.confirmBeforeSend',
  'pwa.webhooks.allowInKidsMode',
];

/** A lower-case host name (letters, digits, dots, hyphens), the form `new URL(...).hostname` produces. */
export const HOST_PATTERN = '^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$';

/**
 * Supplementary types and value ranges from the settings catalog (spec 6.2) that
 * schemas/settings.v1.schema.json does not cover yet. Key = dot path.
 */
export const EXTRA_CONSTRAINTS: Readonly<Record<string, SchemaNode>> = {
  ...Object.fromEntries(BOOLEAN_SETTINGS.map((path) => [path, { type: 'boolean' }])),
  'kids.pinHash': { type: ['string', 'null'] },
  'ui.simple.buttonSizeScale': { type: 'number', minimum: 1.0, maximum: 1.5 },
  'ui.simple.minTouchTargetDp': { type: 'number', minimum: 64 },
  'ui.simple.buttonGapDp': { type: 'number', minimum: 12 },
  'ui.simple.gridColumns': { enum: [2, 3] },
  'nfc.presenceCheckDelayMs': { type: 'integer', minimum: 0, maximum: 5000 },
  'nfc.feedbackSoundProfile': { enum: ['gentle', 'playful', 'off'] },
  'media.resumeSaveIntervalSec': { type: 'integer', minimum: 1, maximum: 120 },
  'media.seekStepSeconds': { type: 'integer', minimum: 1, maximum: 120 },
  // 1440 = the longest sleep timer the domain accepts (24 h); a larger default would fail on every start.
  'media.defaultSleepTimerMin': { type: 'integer', minimum: 1, maximum: 1440 },
  'media.youtubeOpenMode': { enum: ['native_app', 'embedded_iframe'] },
  'storage.backupReminderDays': { type: 'integer', minimum: 0, maximum: 365 },
  'storage.autoRelinkStrategy': { enum: ['strict_then_size', 'ask_always'] },
  'storage.pwaOpfsCacheLimitMb': { type: 'integer', minimum: 0, maximum: 5000 },
  // Web-only settings (config/web.defaults.json), documented in docs/user/06-einstellungen-referenz.md
  'pwa.storage.quotaWarnPercent': { type: 'integer', minimum: 1, maximum: 99 },
  'pwa.backup.defaultImportMode': { enum: ['merge', 'overwrite', 'replace'] },
  'pwa.backup.maxImportFileMb': { type: 'number', minimum: 1, maximum: 100 },
  'pwa.backup.undoMaxMb': { type: 'integer', minimum: 0, maximum: 200 },
  'pwa.backup.fileNamePrefix': { type: 'string', pattern: '^[A-Za-z0-9_-]{1,40}$' },
  'pwa.history.pageSize': { type: 'integer', minimum: 10, maximum: 500 },
  'pwa.diagnostics.logBufferSize': { type: 'integer', minimum: 50, maximum: 5000 },
  'pwa.input.qrScanIntervalMs': { type: 'integer', minimum: 50, maximum: 2000 },
  'pwa.input.qrFormats': { type: 'array', minItems: 1, items: { type: 'string', minLength: 1 } },
  'pwa.input.simulatorRemoveDelayMs': { type: 'integer', minimum: 0, maximum: 10000 },
  'pwa.input.simulatorDoubleTapGapMs': { type: 'integer', minimum: 0, maximum: 2000 },
  'pwa.media.audioExtensions': { type: 'array', minItems: 1, items: { type: 'string', pattern: '^[a-z0-9]{1,8}$' } },
  'pwa.media.videoExtensions': { type: 'array', minItems: 1, items: { type: 'string', pattern: '^[a-z0-9]{1,8}$' } },
  'pwa.media.folderScanMaxDepth': { type: 'integer', minimum: 1, maximum: 16 },
  'pwa.media.folderScanMaxFiles': { type: 'integer', minimum: 10, maximum: 20000 },
  'pwa.media.opfsCacheMaxFileMb': { type: 'number', minimum: 1, maximum: 500 },
  'pwa.media.positionStateMinDurationSec': { type: 'integer', minimum: 0, maximum: 600 },
  'pwa.media.defaultSortMode': { enum: ['name', 'name_desc'] },
  'pwa.media.repeatMode': { enum: ['off', 'one', 'all'] },
  'pwa.youtube.playerMode': { enum: ['card', 'embedded'] },
  // YouTube policy: an embedded player must be visible and at least 200x200 px.
  'pwa.youtube.embedWidthPx': { type: 'integer', minimum: 200, maximum: 1920 },
  'pwa.youtube.embedHeightPx': { type: 'integer', minimum: 200, maximum: 1080 },
  'pwa.youtube.oembedTimeoutMs': { type: 'integer', minimum: 1000, maximum: 30000 },
  'pwa.language': { enum: ['auto', 'de', 'en'] },
  'pwa.appearance.accent': { enum: ['theme', 'ocean', 'forest', 'sunset', 'berry', 'slate', 'custom'] },
  'pwa.appearance.customAccent': { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
  'pwa.appearance.fontScale': { type: 'number', minimum: 0.85, maximum: 1.5 },
  'pwa.kidsSafety.dailyLimitMinutes': { type: 'integer', minimum: 0, maximum: 720 },
  'pwa.kidsSafety.quietStartHour': { type: 'integer', minimum: 0, maximum: 23 },
  'pwa.kidsSafety.quietEndHour': { type: 'integer', minimum: 0, maximum: 23 },
  'pwa.webhooks.allowedHosts': { type: 'array', items: { type: 'string', pattern: HOST_PATTERN } },
  'pwa.webhooks.maxTimeoutMs': { type: 'integer', minimum: 1000, maximum: 60000 },
  'pwa.library.defaultSort': { enum: ['name', 'name_desc', 'newest', 'oldest', 'type'] },
  'pwa.library.pageSize': { type: 'integer', minimum: 20, maximum: 500 },
  'pwa.covers.maxEdgePx': { type: 'integer', minimum: 64, maximum: 512 },
  'pwa.covers.jpegQuality': { type: 'number', minimum: 0.3, maximum: 0.95 },
  'pwa.parental.holdDurationMs': { type: 'integer', minimum: 500, maximum: 10000 },
  'pwa.parental.maxFailedAttempts': { type: 'integer', minimum: 1, maximum: 20 },
  'pwa.parental.lockoutSeconds': { type: 'integer', minimum: 5, maximum: 3600 },
  'pwa.parental.mathMaxOperand': { type: 'integer', minimum: 5, maximum: 100 },
  'pwa.parental.unlockSessionMinutes': { type: 'integer', minimum: 0, maximum: 120 },
  'pwa.parental.pinHashIterations': { type: 'integer', minimum: 1000, maximum: 1000000 },
  'pwa.simple.feedbackDurationMs': { type: 'integer', minimum: 100, maximum: 3000 },
  'pwa.simple.vibrationMs': { type: 'integer', minimum: 10, maximum: 500 },
  'pwa.simple.maxTiles': { type: 'integer', minimum: 4, maximum: 100 },
  'pwa.modifiers.sleepTimerPresetsMin': {
    type: 'array',
    minItems: 1,
    items: { type: 'integer', minimum: 1, maximum: 1440 },
  },
};

/** Limits that come from the configuration itself at runtime (nfc.profiles.json). */
export function dynamicConstraintsFrom(layered: JsonObject): Record<string, SchemaNode> {
  const bounds = getAtPath(layered, 'nfcProfiles.debounceBoundsMs');
  if (!isJsonObject(bounds)) return {};
  const { min, max } = bounds;
  if (typeof min !== 'number' || typeof max !== 'number') return {};
  return { 'nfc.debounceMs': { type: 'integer', minimum: min, maximum: max } };
}

import { isJsonObject } from '../json';
import type { JsonObject, JsonValue } from '../json';
import { getAtPath } from './paths';

/** Teilmenge von JSON Schema, die fuer Einstellungswerte benoetigt wird. */
export interface SchemaNode {
  type?: string | readonly string[];
  enum?: readonly unknown[];
  const?: unknown;
  minimum?: number;
  maximum?: number;
  properties?: Readonly<Record<string, SchemaNode>>;
}

export interface ConstraintViolation {
  /** "type" = falscher Typ/Struktur, "range" = Wert ausserhalb des erlaubten Bereichs. */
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
  return null;
}

/** Boolean-Einstellungen des Katalogs (Pflichtenheft 6.2), die das Schema nicht typisiert. */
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
];

/**
 * Ergaenzende Typen und Wertebereiche aus dem Einstellungs-Katalog (Pflichtenheft 6.2), die
 * schemas/settings.v1.schema.json noch nicht abdeckt. Schluessel = Punkt-Pfad.
 */
export const EXTRA_CONSTRAINTS: Readonly<Record<string, SchemaNode>> = {
  ...Object.fromEntries(BOOLEAN_SETTINGS.map((path) => [path, { type: 'boolean' }])),
  'kids.pinHash': { type: ['string', 'null'] },
  'ui.simple.buttonSizeScale': { type: 'number', minimum: 1.0, maximum: 1.5 },
  'ui.simple.minTouchTargetDp': { type: 'number', minimum: 64 },
  'ui.simple.buttonGapDp': { type: 'number', minimum: 12 },
  'ui.simple.gridColumns': { enum: [2, 3] },
  'nfc.presenceCheckDelayMs': { type: 'integer', minimum: 0 },
  'nfc.feedbackSoundProfile': { enum: ['gentle', 'playful', 'off'] },
  'media.resumeSaveIntervalSec': { type: 'integer', minimum: 1 },
  'media.seekStepSeconds': { type: 'integer', minimum: 1 },
  'media.defaultSleepTimerMin': { type: 'integer', minimum: 1 },
  'media.youtubeOpenMode': { enum: ['native_app', 'embedded_iframe'] },
  'storage.backupReminderDays': { type: 'integer', minimum: 0 },
  'storage.autoRelinkStrategy': { enum: ['strict_then_size', 'ask_always'] },
  'storage.pwaOpfsCacheLimitMb': { type: 'integer', minimum: 0 },
};

/** Grenzen, die zur Laufzeit aus der Konfiguration selbst stammen (nfc.profiles.json). */
export function dynamicConstraintsFrom(layered: JsonObject): Record<string, SchemaNode> {
  const bounds = getAtPath(layered, 'nfcProfiles.debounceBoundsMs');
  if (!isJsonObject(bounds)) return {};
  const { min, max } = bounds;
  if (typeof min !== 'number' || typeof max !== 'number') return {};
  return { 'nfc.debounceMs': { type: 'integer', minimum: min, maximum: max } };
}

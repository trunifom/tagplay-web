import type { JsonObject } from '../json';

export type EnvironmentName = 'dev' | 'prod';

export type UiMode = 'simple' | 'advanced';
export type ThemeSetting = 'system' | 'light' | 'dark' | 'kids_vibrant' | 'high_contrast';
export type ThemeName = Exclude<ThemeSetting, 'system'>;
export type ParentalGateType = 'none' | 'hold_3s' | 'math_challenge' | 'pin';
export type SameTagPolicy = 'ignore' | 'toggle_pause' | 'restart';
export type FeedbackSoundProfile = 'gentle' | 'playful' | 'off';
export type YoutubeOpenMode = 'native_app' | 'embedded_iframe';
export type AutoRelinkStrategy = 'strict_then_size' | 'ask_always';
export type LogLevel = 'error' | 'warn' | 'info' | 'debug';

export interface ThemeTokens {
  primary: string;
  background: string;
  surface: string;
  textPrimary: string;
  textSecondary: string;
  success: string;
  warning: string;
  error: string;
  tilePalette?: string[];
}

/** Effektive, typisierte Konfiguration (Ergebnis des Merges aus Defaults, env und GUI-Overrides). */
export interface EffectiveConfig {
  schemaVersion: 1;
  ui: {
    mode: UiMode;
    theme: ThemeSetting;
    animationsEnabled: boolean;
    simple: {
      buttonSizeScale: number;
      minTouchTargetDp: number;
      buttonGapDp: number;
      gridColumns: number;
      showTrackTitles: boolean;
      showCoverArt: boolean;
    };
  };
  kids: {
    parentalGateType: ParentalGateType;
    pinHash: string | null;
    blockExternalLinks: boolean;
    allowQuickTilesWithoutTag: boolean;
    lockButtonsMode: boolean;
    maxVolumePercent: number;
    enableScreenPinningPrompt: boolean;
  };
  nfc: {
    debounceMs: number;
    sameTagPolicy: SameTagPolicy;
    pauseOnTagRemoved: boolean;
    presenceCheckDelayMs: number;
    suppressPlatformSound: boolean;
    backgroundLaunchAliasEnabled: boolean;
    vibrateOnScan: boolean;
    feedbackSoundProfile: FeedbackSoundProfile;
    rejectRandomUid08: boolean;
  };
  media: {
    resumePlaybackDefault: boolean;
    resumeSaveIntervalSec: number;
    seekStepSeconds: number;
    pauseOnHeadsetUnplug: boolean;
    defaultSleepTimerMin: number;
    sleepTimerFinishTrack: boolean;
    youtubeOpenMode: YoutubeOpenMode;
    fetchOEmbedMetadata: boolean;
  };
  storage: {
    historyMaxEntries: number;
    recordUnknownTagsInHistory: boolean;
    backupReminderDays: number;
    autoRelinkStrategy: AutoRelinkStrategy;
    pwaOpfsCacheLimitMb: number;
  };
  debug: {
    logLevel: LogLevel;
    showTagInspector: boolean;
  };
  features: {
    enableTagSimulator: boolean;
    enableQrFallback: boolean;
    enableModificationCards: boolean;
    enableAdminTag: boolean;
    enableWebhooks: boolean;
    enableEmbeddedYouTubePlayer: boolean;
    enableDiagnosticLogExport: boolean;
  };
  themes: Record<ThemeName, ThemeTokens>;
  layout: {
    simpleModeMinTouchTargetDp: number;
    simpleModeMinGapDp: number;
    advancedModeMinTouchTargetDp: number;
    borderRadiusSimpleDp: number;
    borderRadiusAdvancedDp: number;
  };
  nfcProfiles: {
    randomUidByteLength: number;
    randomUidPrefixHex: string;
    iso15693ReverseByteOrderOnAndroid: boolean;
    tonieSlixLPrefixHex: string;
    allowedUrlSchemes: string[];
    debounceBoundsMs: { min: number; max: number; default: number };
  };
}

/** Die sechs config/*.json-Dateien (Stufe 1 und 2 der Hierarchie). */
export interface ProjectConfigBundle {
  appDefaults: JsonObject;
  uiThemes: JsonObject;
  featureFlags: JsonObject;
  nfcProfiles: JsonObject;
  env: Record<EnvironmentName, JsonObject>;
}

/** Nur diese Wurzeln duerfen per GUI ueberschrieben werden; themes/layout/nfcProfiles sind code-only. */
export const OVERRIDABLE_ROOTS: readonly string[] = [
  'ui',
  'kids',
  'nfc',
  'media',
  'storage',
  'debug',
  'features',
];

/** Einstellungsprofil (JSON). `overrides` hat dieselbe Form wie `settingsOverrides` im Backup v1. */
export const PROFILE_KIND = 'tagplay-config-profile';
export const PROFILE_SCHEMA_VERSION = 1;

export interface ConfigProfile {
  schemaVersion: typeof PROFILE_SCHEMA_VERSION;
  kind: typeof PROFILE_KIND;
  exportedAt: string;
  overrides: JsonObject;
}

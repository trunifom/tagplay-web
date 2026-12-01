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

/** Language of the web app: "auto" follows the browser. */
export type LanguageSetting = 'auto' | 'de' | 'en';

export type AccentSetting = 'theme' | 'ocean' | 'forest' | 'sunset' | 'berry' | 'slate' | 'custom';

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

/** Effective, typed configuration (result of merging defaults, env and GUI overrides). */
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
  /**
   * Web-only settings (config/web.defaults.json). They are NOT part of the shared contract with
   * tagplay-android and are therefore excluded from the JSON-v1 backup (see SHARED_SETTINGS_ROOTS).
   */
  pwa: {
    /** Language of the user interface (reloads the app when changed). */
    language: LanguageSetting;
    storage: { requestPersistentStorage: boolean; quotaWarnPercent: number };
    backup: {
      defaultImportMode: BackupImportMode;
      confirmDestructiveImport: boolean;
      maxImportFileMb: number;
      /** Largest safety copy kept for "undo last import" in MB; 0 = no undo. */
      undoMaxMb: number;
      fileNamePrefix: string;
    };
    history: { pageSize: number };
    diagnostics: { logBufferSize: number };
    input: {
      qrScanIntervalMs: number;
      qrFormats: string[];
      simulatorRemoveDelayMs: number;
      simulatorDoubleTapGapMs: number;
    };
    media: {
      /** File extensions (without dot, lower case) that count as audio. */
      audioExtensions: string[];
      videoExtensions: string[];
      /** How deep a media folder is scanned and how many files at most. */
      folderScanMaxDepth: number;
      folderScanMaxFiles: number;
      opfsCacheEnabled: boolean;
      /** Only files up to this size are copied into the OPFS cache. */
      opfsCacheMaxFileMb: number;
      /** navigator.mediaSession.setPositionState is only used for media at least this long. */
      positionStateMinDurationSec: number;
      defaultSortMode: 'name' | 'name_desc';
      /** What happens when a track ends: stop (`off`), repeat the track (`one`) or the whole queue (`all`). */
      repeatMode: 'off' | 'one' | 'all';
      /** Play folder playlists in random order (in addition to the per-tag shuffle flag). */
      shuffle: boolean;
    };
    youtube: {
      /** How a YouTube / YouTube Music tag is presented: only the 1-tap card, or with a visible player. */
      playerMode: 'card' | 'embedded';
      /** Also try to open the https link in a new browser tab at once (the browser may block it). */
      autoOpenBrowser: boolean;
      /** Android: open YouTube via an intent:// link (with browser fallback) instead of a plain https link. */
      useIntentLinks: boolean;
      /** Embed the Intent link's https URL as fallback so the browser opens it when the app is missing. */
      openInBrowserFallback: boolean;
      /** Size of the visible embedded player; YouTube requires at least 200x200 px. */
      embedWidthPx: number;
      embedHeightPx: number;
      embedAutoplay: boolean;
      /** Use youtube-nocookie.com for embeds. */
      embedPrivacyMode: boolean;
      /** Give up the title lookup (oEmbed) after this many milliseconds. */
      oembedTimeoutMs: number;
    };
    tagEditor: {
      /** Offer "When the tag is removed" (pause / keep playing) in the per-tag playback options. Rarely needed on a phone. */
      showRemoveBehavior: boolean;
    };
    library: {
      /** Initial sort order of the library. */
      defaultSort: 'name' | 'name_desc' | 'newest' | 'oldest' | 'type';
      /** How many cards are drawn at once; "show more" adds the next page. */
      pageSize: number;
    };
    covers: {
      /** Longest edge (px) of stored cover images. */
      maxEdgePx: number;
      /** JPEG quality (0..1) of stored cover images. */
      jpegQuality: number;
      /** Pick up cover.jpg / folder.jpg of a media folder when a tag is assigned. */
      autoFromFolder: boolean;
      /** Show YouTube thumbnails as covers (loaded from i.ytimg.com; needs media.fetchOEmbedMetadata). */
      youtubeThumbnails: boolean;
    };
    modifiers: {
      /** Quick-start durations (minutes) of the sleep timer panel. */
      sleepTimerPresetsMin: number[];
    };
    share: {
      /** Accept links shared to the installed PWA (Web Share Target). */
      enabled: boolean;
    };
    appearance: {
      /** Accent colour: the theme's own, a preset or the custom colour below. */
      accent: AccentSetting;
      /** `#RRGGBB`; used when `accent` is `custom`. */
      customAccent: string;
      /** Text size factor for the whole app (1 = normal). */
      fontScale: number;
      /** Wide, open font with more letter and line spacing. */
      readableFont: boolean;
    };
    kidsSafety: {
      /** Minutes of local playback per day in kids mode; 0 = no limit. */
      dailyLimitMinutes: number;
      /** Block playback in kids mode between the two hours below. */
      quietHoursEnabled: boolean;
      quietStartHour: number;
      quietEndHour: number;
    };
    webhooks: {
      /** Host names a webhook may call (a name also allows its sub domains). Empty = any host. */
      allowedHosts: string[];
      /** Always ask before a request is sent (in addition to the per-tag flag). */
      confirmBeforeSend: boolean;
      /** Upper limit for the timeout of one request, in milliseconds. */
      maxTimeoutMs: number;
      /** Let webhook tags fire while the app is in kids mode. */
      allowInKidsMode: boolean;
    };
    parental: {
      /** hold_3s gate: how long the button must be held. */
      holdDurationMs: number;
      /** After this many wrong answers in a row the gate locks for lockoutSeconds. */
      maxFailedAttempts: number;
      lockoutSeconds: number;
      /** math_challenge: largest operand. */
      mathMaxOperand: number;
      /** After a successful gate the advanced mode stays unlocked this long (0 = always ask). */
      unlockSessionMinutes: number;
      /** PBKDF2 iterations for new PIN hashes (stored in the hash, so changing it keeps old PINs valid). */
      pinHashIterations: number;
    };
    simple: {
      /** How long the scan feedback ring and icon stay visible. */
      feedbackDurationMs: number;
      /** Length of the haptic pulse (only with nfc.vibrateOnScan). */
      vibrationMs: number;
      /** Maximum number of quick tiles shown. */
      maxTiles: number;
    };
  };
}

/** How an incoming backup/profile is combined with the data already on the device. */
export type BackupImportMode = 'merge' | 'overwrite' | 'replace';

/** The config/*.json files (stage 1 and 2 of the hierarchy). */
export interface ProjectConfigBundle {
  appDefaults: JsonObject;
  uiThemes: JsonObject;
  featureFlags: JsonObject;
  nfcProfiles: JsonObject;
  /** config/web.defaults.json (web-only settings under the `pwa` root). */
  webDefaults: JsonObject;
  env: Record<EnvironmentName, JsonObject>;
}

/** Roots shared with tagplay-android; only these are written to / read from the JSON-v1 backup. */
export const SHARED_SETTINGS_ROOTS: readonly string[] = [
  'ui',
  'kids',
  'nfc',
  'media',
  'storage',
  'debug',
  'features',
];

/**
 * Settings that never leave the device: they are left out of settings profiles and JSON backups and ignored
 * when such a file is imported. A 4-digit PIN has only 10 000 possibilities, so an exported hash could be
 * brute-forced offline at once; and an imported hash would let a foreign file plant a known PIN.
 */
export const DEVICE_LOCAL_SETTINGS: readonly string[] = ['kids.pinHash'];

/** Only these roots may be overridden via the GUI; themes/layout/nfcProfiles are code-only. */
export const OVERRIDABLE_ROOTS: readonly string[] = [...SHARED_SETTINGS_ROOTS, 'pwa'];

/** Settings profile (JSON). `overrides` has the same shape as `settingsOverrides` in backup v1. */
export const PROFILE_KIND = 'tagplay-config-profile';
export const PROFILE_SCHEMA_VERSION = 1;

export interface ConfigProfile {
  schemaVersion: typeof PROFILE_SCHEMA_VERSION;
  kind: typeof PROFILE_KIND;
  exportedAt: string;
  overrides: JsonObject;
}

import type { CategoryId, CategoryInfo, Choice, SettingEntry } from '../../domain/config/catalog';
import { getLanguage } from '../shared/i18n';

/**
 * English texts for the settings catalogue. The catalogue itself (domain layer) stays German and UI-free;
 * this table is keyed by the entry path, so a unit test can prove that nothing is missing or left over.
 */
export const ENTRY_EN: Record<string, { label: string; help: string }> = {
  'ui.theme': {
    label: 'Color scheme',
    help: 'System follows the phone. "Kids vibrant" and "High contrast" are fixed schemes.',
  },
  'pwa.language': {
    label: 'Sprache / Language',
    help: 'Language of the interface. The app reloads after the change.',
  },
  'pwa.appearance.accent': {
    label: 'Color theme',
    help: 'Tints buttons and accents. The color is adjusted automatically so text stays easy to read; "High contrast" stays unchanged.',
  },
  'pwa.appearance.customAccent': {
    label: 'Custom color',
    help: 'Used when "Color theme" is set to "Custom color".',
  },
  'pwa.appearance.fontScale': {
    label: 'Font size',
    help: 'Enlarges or shrinks all text in the app (1 = normal, 1.25 = 25% larger).',
  },
  'pwa.appearance.readableFont': {
    label: 'Easy-to-read font',
    help: 'Wide, open letters with more spacing; helps with reading difficulties, for example.',
  },
  'ui.animationsEnabled': {
    label: 'Animations',
    help: 'Turns motion and transitions on or off.',
  },
  'ui.simple.buttonSizeScale': {
    label: 'Button size in kids mode',
    help: 'Factor for the size of the kids buttons (1.0 to 1.5).',
  },
  'ui.simple.minTouchTargetDp': {
    label: 'Minimum tap area (kids mode)',
    help: 'Smallest size of a button. Recommended: 64 to 80.',
  },
  'ui.simple.buttonGapDp': {
    label: 'Gap between buttons (kids mode)',
    help: 'At least 12, so small fingers do not miss.',
  },
  'ui.simple.gridColumns': {
    label: 'Tile columns',
    help: 'How many tiles sit side by side.',
  },
  'ui.simple.showTrackTitles': {
    label: 'Show titles in kids mode',
    help: 'Off = symbols and pictures only (no reading needed).',
  },
  'ui.simple.showCoverArt': {
    label: 'Show covers in kids mode',
    help: 'Shows cover images as soon as there are any.',
  },
  'nfc.debounceMs': {
    label: 'Debounce time',
    help: 'Repeated reads of the same tag are ignored for this long (500 to 5000 ms).',
  },
  'nfc.sameTagPolicy': {
    label: 'Same tag again',
    help: 'What happens when the tag is placed on the device again.',
  },
  'nfc.pauseOnTagRemoved': {
    label: 'Pause when the tag is removed',
    help: 'Pauses when the tag leaves the device (only where the browser reports it).',
  },
  'nfc.presenceCheckDelayMs': {
    label: 'Presence check delay',
    help: 'Wait time before a tag counts as removed.',
  },
  'nfc.vibrateOnScan': {
    label: 'Vibration on scan',
    help: 'Short vibration as feedback (where the device allows it).',
  },
  'nfc.feedbackSoundProfile': {
    label: 'Sound on scan',
    help: 'A gentle or playful sound; "Off" turns it off.',
  },
  'nfc.rejectRandomUid08': {
    label: 'Block random UID (08)',
    help: 'Blocks cards with a changing number (e.g. bank cards). Strongly recommended.',
  },
  'media.resumePlaybackDefault': {
    label: 'Resume playback',
    help: 'New assignments remember the position by default.',
  },
  'media.resumeSaveIntervalSec': {
    label: 'Save position every',
    help: 'How often the position is saved during playback.',
  },
  'media.seekStepSeconds': {
    label: 'Skip length',
    help: 'Step size of the forward and back buttons.',
  },
  'media.pauseOnHeadsetUnplug': {
    label: 'Pause when headphones are unplugged',
    help: 'No effect on the web (platform behavior), important for the Android app.',
  },
  'media.defaultSleepTimerMin': {
    label: 'Default sleep timer',
    help: 'Duration used when a card does not specify its own.',
  },
  'media.sleepTimerFinishTrack': {
    label: 'Sleep timer: finish the track',
    help: 'The current track plays to the end before playback stops.',
  },
  'media.youtubeOpenMode': {
    label: 'Open YouTube',
    help: 'Open in the app or as a player inside TagPlay (needs the feature switch).',
  },
  'media.fetchOEmbedMetadata': {
    label: 'Fetch YouTube titles',
    help: 'Loads title and thumbnail over the internet (otherwise manual entry only).',
  },
  'storage.historyMaxEntries': {
    label: 'History: maximum entries',
    help: 'Older entries are deleted automatically (50 to 2000).',
  },
  'storage.recordUnknownTagsInHistory': {
    label: 'Unknown tags in history',
    help: 'Also saves scans of tags without an assignment.',
  },
  'storage.backupReminderDays': {
    label: 'Backup reminder',
    help: 'After this many days the app reminds you to make a backup (0 = never).',
  },
  'storage.autoRelinkStrategy': {
    label: 'Automatic relinking',
    help: 'How the app finds files again after they were moved.',
  },
  'storage.pwaOpfsCacheLimitMb': {
    label: 'Cache: total size',
    help: 'Storage space for faster startup (0 = no cache).',
  },
  'features.enableTagSimulator': {
    label: 'Tag simulator',
    help: 'Shows the developer simulator for testing without a real tag.',
  },
  'features.enableQrFallback': {
    label: 'QR code as fallback',
    help: 'Allows scanning QR codes when NFC is not available.',
  },
  'features.enableModificationCards': {
    label: 'Control cards',
    help: 'Sleep timer and playback control cards.',
  },
  'features.enableAdminTag': {
    label: 'Admin tag',
    help: 'Lets a card switch between kids mode and advanced mode.',
  },
  'features.enableWebhooks': {
    label: 'Webhooks',
    help: 'Allows tags that call an internet address (e.g. smart home). Off by default; details under "Webhooks" in the Web app section.',
  },
  'features.enableEmbeddedYouTubePlayer': {
    label: 'Embedded YouTube player',
    help: 'Allows the visible player in the YouTube card.',
  },
  'features.enableDiagnosticLogExport': {
    label: 'Export diagnostic log',
    help: 'Shows the export of the diagnostic log.',
  },
  'debug.logLevel': {
    label: 'Log level',
    help: 'How detailed the diagnostic log is.',
  },
  'debug.showTagInspector': {
    label: 'Tag inspector',
    help: 'Shows the technical data of the last scanned tag.',
  },
  'pwa.storage.requestPersistentStorage': {
    label: 'Store data permanently',
    help: 'Asks the browser not to delete the data automatically.',
  },
  'pwa.storage.quotaWarnPercent': {
    label: 'Storage warning at',
    help: 'Warns when this percentage of the browser storage is used.',
  },
  'pwa.backup.defaultImportMode': {
    label: 'Default import mode',
    help: 'Preselection when importing a backup.',
  },
  'pwa.backup.confirmDestructiveImport': {
    label: 'Confirmation before "Replace everything"',
    help: 'Asks before all data is replaced.',
  },
  'pwa.backup.maxImportFileMb': {
    label: 'Largest import file',
    help: 'Larger files are rejected.',
  },
  'pwa.backup.undoMaxMb': {
    label: 'Undo import: largest safety copy',
    help: 'Before every import the old state is kept for restoring if it is not larger than this. 0 switches it off.',
  },
  'pwa.history.pageSize': {
    label: 'History: entries per page',
    help: 'How many rows "Load more" adds.',
  },
  'pwa.input.qrScanIntervalMs': {
    label: 'QR scan interval',
    help: 'Time between two camera frames that are checked.',
  },
  'pwa.input.simulatorRemoveDelayMs': {
    label: 'Simulator: remove after',
    help: 'Time after which the simulated tag disappears again.',
  },
  'pwa.input.simulatorDoubleTapGapMs': {
    label: 'Simulator: double-tap gap',
    help: 'Pause between the two simulated reads.',
  },
  'pwa.media.opfsCacheEnabled': {
    label: 'Use cache',
    help: 'Copies small files for faster startup.',
  },
  'pwa.media.opfsCacheMaxFileMb': {
    label: 'Cache: largest file',
    help: 'Larger files are not copied.',
  },
  'pwa.media.folderScanMaxDepth': {
    label: 'Folder scan: maximum depth',
    help: 'How many subfolders deep the search goes.',
  },
  'pwa.media.folderScanMaxFiles': {
    label: 'Folder scan: maximum files',
    help: 'Protection against huge folders.',
  },
  'pwa.media.positionStateMinDurationSec': {
    label: 'Show position from duration',
    help: 'Shorter tracks show no position on the lock screen.',
  },
  'pwa.media.defaultSortMode': {
    label: 'Default sort order',
    help: 'Order in folder playlists.',
  },
  'pwa.media.repeatMode': {
    label: 'Repeat',
    help: 'What happens when a track ends: stop, play the track again and again, or start the whole list over. Also switchable with the repeat button in the player.',
  },
  'pwa.media.shuffle': {
    label: 'Shuffle',
    help: 'Plays folder playlists in random order. Also switchable with the shuffle button in the player (applies at once to the tracks still to come).',
  },
  'pwa.tagEditor.showRemoveBehavior': {
    label: 'Show “When removed” per tag',
    help: 'Shows the choice in the tag window (Playback - advanced) whether a tag pauses or keeps playing when it is taken away. Rarely needed on a phone, so off by default. A tag that already has it set keeps it visible.',
  },
  'pwa.youtube.playerMode': {
    label: 'YouTube display',
    help: 'With player: the video plays visibly inside TagPlay (YouTube Music too). Button only: TagPlay shows just the button that opens the YouTube app.',
  },
  'pwa.youtube.autoOpenBrowser': {
    label: 'Open YouTube in the browser automatically',
    help: 'Tries to open the link in a new browser tab right after the scan. Android often blocks this unless it directly follows a tap; the button stays available then.',
  },
  'pwa.youtube.useIntentLinks': {
    label: 'Android intent links',
    help: 'Opens the YouTube app directly (with the browser as fallback).',
  },
  'pwa.youtube.openInBrowserFallback': {
    label: 'Browser as fallback',
    help: 'Opens the browser if the app is missing.',
  },
  'pwa.youtube.embedWidthPx': {
    label: 'Player width',
    help: 'At least 200 pixels (YouTube requirement).',
  },
  'pwa.youtube.embedHeightPx': {
    label: 'Player height',
    help: 'At least 200 pixels (YouTube requirement).',
  },
  'pwa.youtube.embedAutoplay': {
    label: 'Start player automatically',
    help: 'Starts the embedded player right away.',
  },
  'pwa.youtube.embedPrivacyMode': {
    label: 'Privacy mode (nocookie)',
    help: 'Uses youtube-nocookie.com for the player.',
  },
  'pwa.library.defaultSort': {
    label: 'Library: sort order',
    help: 'Order of the tags when the library is opened.',
  },
  'pwa.library.pageSize': {
    label: 'Library: cards per page',
    help: 'This many cards are drawn at once; "Show more" loads further ones (keeps the list smooth even with many tags).',
  },
  'pwa.youtube.oembedTimeoutMs': {
    label: 'YouTube titles: timeout',
    help: 'How long TagPlay waits for the title (only with "Fetch YouTube titles").',
  },
  'pwa.covers.maxEdgePx': {
    label: 'Cover: image size',
    help: 'Longest edge of stored covers. Smaller = less storage.',
  },
  'pwa.covers.jpegQuality': {
    label: 'Cover: image quality',
    help: 'JPEG quality from 0.3 to 0.95.',
  },
  'pwa.covers.autoFromFolder': {
    label: 'Take cover from the folder',
    help: 'When assigning, cover.jpg, folder.jpg or similar from the media folder is used.',
  },
  'pwa.covers.youtubeThumbnails': {
    label: 'YouTube thumbnails as covers',
    help: 'Loads the thumbnail from YouTube (needs "Fetch YouTube titles" under media).',
  },
  'pwa.modifiers.sleepTimerPresetsMin': {
    label: 'Sleep timer shortcuts',
    help: 'Minutes, separated by commas, e.g. 15, 30, 45, 60.',
  },
  'pwa.share.enabled': {
    label: 'Share from other apps',
    help: 'Accepts links that are shared to TagPlay.',
  },
  'pwa.kidsSafety.dailyLimitMinutes': {
    label: 'Kids mode: play time per day',
    help: 'How long media from this device may play per day in kids mode. 0 = unlimited. YouTube plays outside the app and is not counted.',
  },
  'pwa.kidsSafety.quietHoursEnabled': {
    label: 'Kids mode: quiet hours',
    help: 'During quiet hours nothing starts in kids mode (e.g. at night).',
  },
  'pwa.kidsSafety.quietStartHour': {
    label: 'Quiet hours start at',
    help: 'Full hour (0-23), e.g. 20 for 8:00 PM.',
  },
  'pwa.kidsSafety.quietEndHour': {
    label: 'Quiet hours end at',
    help: 'Full hour (0-23), e.g. 7 for 7:00 AM. May be smaller than the start (across midnight).',
  },
  'pwa.webhooks.allowedHosts': {
    label: 'Webhooks: allowed servers',
    help: 'Only these servers (and their subdomains) may be called, separated by commas. Empty = any server (with confirmation).',
  },
  'pwa.webhooks.confirmBeforeSend': {
    label: 'Webhooks: ask before sending',
    help: 'Shows server and method before every call and waits for "Send".',
  },
  'pwa.webhooks.maxTimeoutMs': {
    label: 'Webhooks: longest wait',
    help: 'A call is aborted after this time (the time of an individual tag is capped to it).',
  },
  'pwa.webhooks.allowInKidsMode': {
    label: 'Webhooks in kids mode',
    help: 'Allows webhook tags even when the kids view is active. Default: off.',
  },
  'pwa.parental.holdDurationMs': {
    label: 'Parental gate: hold duration',
    help: 'How long the button must be held.',
  },
  'pwa.parental.maxFailedAttempts': {
    label: 'Parental gate: failed attempts',
    help: 'After that the gate is locked for a short time.',
  },
  'pwa.parental.lockoutSeconds': {
    label: 'Parental gate: wait time after failed attempts',
    help: 'How long unlocking stays blocked after too many failed attempts.',
  },
  'pwa.parental.mathMaxOperand': {
    label: 'Math problem: largest number',
    help: 'Larger numbers make the problem harder.',
  },
  'pwa.parental.unlockSessionMinutes': {
    label: 'Stay unlocked',
    help: 'For this long the app does not ask again after unlocking (0 = always ask).',
  },
  'pwa.parental.pinHashIterations': {
    label: 'PIN protection: computation steps',
    help: 'Applies only to newly set PINs.',
  },
  'pwa.simple.feedbackDurationMs': {
    label: 'Kids view: scan ring visible for',
    help: 'How long the ring is visible after a scan.',
  },
  'pwa.simple.vibrationMs': {
    label: 'Kids view: vibration duration',
    help: 'Length of the vibration (only with "Vibration on scan").',
  },
  'pwa.simple.maxTiles': {
    label: 'Kids view: maximum tiles',
    help: 'More tiles are not shown.',
  },
};

export const CATEGORY_EN: Record<CategoryId, { title: string; description: string }> = {
  design: {
    title: 'Design & Controls',
    description: 'Colors, size of the buttons and look of the kids view.',
  },
  nfc: {
    title: 'NFC behavior',
    description: 'How tags are detected and what feedback you get.',
  },
  media: {
    title: 'Media & Playback',
    description: 'Resuming, skipping, sleep timer and YouTube.',
  },
  storage: {
    title: 'Storage, History & Backup',
    description: 'How much is stored and when you are reminded to make a backup.',
  },
  experts: {
    title: 'Features & Diagnostics',
    description: 'Switches for optional features and troubleshooting.',
  },
  web: {
    title: 'Web app (this prototype only)',
    description: 'Settings of the web app. They are not part of the backup for the Android app.',
  },
};

/** English titles and descriptions of the layout groups (`settings-layout.ts`), keyed by group id. */
export const GROUP_EN: Record<string, { title: string; description: string }> = {
  playback: {
    title: 'Playback',
    description: 'Repeat, shuffle, scan again, resuming and sleep timer.',
  },
  scanning: {
    title: 'Tags & scanning',
    description: 'How tags are detected and what feedback you get.',
  },
  appearance: {
    title: 'Appearance & language',
    description: 'Colors, text size, language and motion.',
  },
  kids_view: {
    title: 'Kids view',
    description: 'Size and arrangement of the tiles and the feedback for children.',
  },
  kids_safety: {
    title: 'Play time & quiet time',
    description: 'Daily limit and quiet hours for kids mode.',
  },
  youtube: {
    title: 'YouTube',
    description: 'How YouTube tags appear and whether titles are loaded.',
  },
  library: { title: 'Library & covers', description: 'Sorting of the library and cover images.' },
  data: { title: 'Data & backup', description: 'History, backup reminder and import.' },
  x_media: {
    title: 'Media technology',
    description: 'Folder search, cache and position saving.',
  },
  x_youtube: {
    title: 'YouTube technology',
    description: 'Player size, privacy mode and fallbacks.',
  },
  x_storage: {
    title: 'Storage technology',
    description: 'Persistent storage, warning threshold and import limits.',
  },
  x_security: {
    title: 'Security',
    description: 'Webhooks, admin tag and parental gate.',
  },
  x_input: {
    title: 'Input & features',
    description: 'QR fallback, tag simulator and optional features.',
  },
  x_debug: {
    title: 'Diagnostics',
    description: 'Log and tag inspector for troubleshooting.',
  },
};

/** English option labels per choice entry: entry path, then `String(option.value)`. */
export const OPTION_EN: Record<string, Record<string, string>> = {
  'ui.theme': {
    system: 'Like the phone',
    light: 'Light',
    dark: 'Dark',
    kids_vibrant: 'Kids vibrant',
    high_contrast: 'High contrast',
  },
  'pwa.language': { auto: 'Automatic (browser)', de: 'Deutsch', en: 'English' },
  'pwa.appearance.accent': {
    theme: 'Like the color scheme',
    ocean: 'Ocean',
    forest: 'Forest',
    sunset: 'Sunset',
    berry: 'Berry',
    slate: 'Slate',
    custom: 'Custom color',
  },
  'ui.simple.gridColumns': { '2': '2 columns', '3': '3 columns' },
  'nfc.sameTagPolicy': {
    toggle_pause: 'Pause / Resume',
    restart: 'Restart',
    ignore: 'Ignore',
  },
  'nfc.feedbackSoundProfile': { gentle: 'Gentle', playful: 'Playful', off: 'Off' },
  'media.youtubeOpenMode': {
    native_app: 'In the YouTube app',
    embedded_iframe: 'Player in TagPlay',
  },
  'storage.autoRelinkStrategy': {
    strict_then_size: 'Exact match first, then by size',
    ask_always: 'Always ask',
  },
  'debug.logLevel': { error: 'Errors only', warn: 'Warnings', info: 'Info', debug: 'Debug' },
  'pwa.backup.defaultImportMode': {
    merge: 'Merge',
    overwrite: 'Overwrite',
    replace: 'Replace everything',
  },
  'pwa.media.defaultSortMode': { name: 'Name A-Z', name_desc: 'Name Z-A' },
  'pwa.media.repeatMode': {
    off: 'Off (stop at the end)',
    one: 'Repeat one track',
    all: 'Repeat the whole list',
  },
  'pwa.youtube.playerMode': { embedded: 'Player in TagPlay + button', card: 'Button only' },
  'pwa.library.defaultSort': {
    name: 'Name A-Z',
    name_desc: 'Name Z-A',
    newest: 'Recently added',
    oldest: 'Oldest first',
    type: 'By type',
  },
};

/** German unit strings whose English form differs ("min", "ms", "s", "dp", "px", "MB" and "%" stay as they are). */
export const UNIT_EN: Record<string, string> = {
  Uhr: 'h',
  Tage: 'days',
};

/** Label and help text of a setting in the active language (German original if no translation exists). */
export function entryText(entry: SettingEntry): { label: string; help: string } {
  if (getLanguage() === 'de') return { label: entry.label, help: entry.help };
  return ENTRY_EN[entry.path] ?? { label: entry.label, help: entry.help };
}

/** Title and description of a category in the active language. */
export function categoryText(category: CategoryInfo): { title: string; description: string } {
  if (getLanguage() === 'de') return { title: category.title, description: category.description };
  return CATEGORY_EN[category.id];
}

/** Title and description of a layout group in the active language (German original if no translation exists). */
export function groupText(group: { id: string; title: string; description: string }): {
  title: string;
  description: string;
} {
  if (getLanguage() === 'de') return { title: group.title, description: group.description };
  return GROUP_EN[group.id] ?? { title: group.title, description: group.description };
}

/** Label of one option of a choice entry in the active language. */
export function optionLabel(entry: SettingEntry, option: Choice): string {
  if (getLanguage() === 'de') return option.label;
  const key = typeof option.value === 'string' ? option.value : JSON.stringify(option.value);
  return OPTION_EN[entry.path]?.[key] ?? option.label;
}

/** A unit string in the active language (unchanged when it needs no translation). */
export function unitLabel(unit: string): string {
  if (getLanguage() === 'de') return unit;
  return UNIT_EN[unit] ?? unit;
}

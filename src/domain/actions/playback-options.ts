import type {
  LocalAudioAction,
  LocalFolderPlaylistAction,
  LocalVideoAction,
  TagAction,
  TagRemoveMode,
  TagRepeatMode,
  TagRescanMode,
  TagShuffleMode,
} from './tag-action';

/**
 * Per-tag playback options of local media (repeat, random order, what a repeated scan does, what removing the tag
 * does). A tag only stores what it overrides: no value means "use the general setting" (pwa.media.repeatMode,
 * pwa.media.shuffle, nfc.sameTagPolicy, nfc.pauseOnTagRemoved). Pure functions, no I/O.
 */

export type LocalMediaAction = LocalAudioAction | LocalVideoAction | LocalFolderPlaylistAction;

/** The editable options of one tag; `null` / `default` = general setting. */
export interface PlaybackOptions {
  repeat: TagRepeatMode | null;
  shuffle: TagShuffleMode;
  /** What scanning the same tag again does while it plays. */
  rescan: TagRescanMode | null;
  /** What taking the tag away from the reader does. */
  remove: TagRemoveMode | null;
}

/** No override at all: everything follows the general settings. */
export const DEFAULT_PLAYBACK_OPTIONS: PlaybackOptions = {
  repeat: null,
  shuffle: 'default',
  rescan: null,
  remove: null,
};

export function isLocalMediaAction(action: TagAction): action is LocalMediaAction {
  return (
    action.type === 'local_audio' ||
    action.type === 'local_video' ||
    action.type === 'local_folder_playlist'
  );
}

/** Random order (and "next track" on a repeated scan) only make sense for a folder (several tracks). */
export function supportsShuffle(action: TagAction): boolean {
  return action.type === 'local_folder_playlist';
}

/** Reads the options of an action; `null` for actions that have none (YouTube, modifier cards, webhooks). */
export function playbackOptionsOf(action: TagAction): PlaybackOptions | null {
  if (!isLocalMediaAction(action)) return null;
  const base = {
    repeat: action.repeatMode ?? null,
    rescan: action.rescanMode ?? null,
    remove: action.removeMode ?? null,
  };
  if (action.type !== 'local_folder_playlist') return { ...base, shuffle: 'default' };
  // `shuffle: true` is the contract field (older tags and the Android app); `shuffleMode` refines it.
  const shuffle: TagShuffleMode = action.shuffleMode ?? (action.shuffle ? 'on' : 'default');
  return { ...base, shuffle };
}

/** Returns a copy of the action with the options applied (the same action for types without options). */
export function withPlaybackOptions(action: TagAction, options: PlaybackOptions): TagAction {
  if (!isLocalMediaAction(action)) return action;
  const copy: Record<string, unknown> = { ...action };
  delete copy['repeatMode'];
  delete copy['rescanMode'];
  delete copy['removeMode'];
  if (options.repeat !== null) copy['repeatMode'] = options.repeat;
  // "Next track" needs a playlist: a single file has nothing to skip to.
  if (options.rescan !== null && !(options.rescan === 'next' && !supportsShuffle(action))) {
    copy['rescanMode'] = options.rescan;
  }
  if (options.remove !== null) copy['removeMode'] = options.remove;
  if (action.type === 'local_folder_playlist') {
    delete copy['shuffleMode'];
    // `shuffle` stays the contract field (true = random); `shuffleMode` also records an explicit "off".
    copy['shuffle'] = options.shuffle === 'on';
    if (options.shuffle !== 'default') copy['shuffleMode'] = options.shuffle;
  }
  return copy as unknown as TagAction;
}

/** Whether a folder is played in random order: the tag wins over the general setting. */
export function resolveShuffle(action: LocalFolderPlaylistAction, general: boolean): boolean {
  const mode = playbackOptionsOf(action)?.shuffle ?? 'default';
  return mode === 'default' ? general : mode === 'on';
}

/** The tag's own rescan mode, or `null` (general setting / not a local media tag). */
export function rescanModeOf(action: TagAction): TagRescanMode | null {
  return isLocalMediaAction(action) ? (action.rescanMode ?? null) : null;
}

/** The tag's own "when removed" mode, or `null` (general setting / not a local media tag). */
export function removeModeOf(action: TagAction): TagRemoveMode | null {
  return isLocalMediaAction(action) ? (action.removeMode ?? null) : null;
}

/** Which options a tag overrides (for badges and the "N custom" counter). */
export interface OverriddenOptions {
  repeat: boolean;
  shuffle: boolean;
  rescan: boolean;
  remove: boolean;
}

export function overriddenOptions(action: TagAction): OverriddenOptions {
  const options = playbackOptionsOf(action);
  return {
    repeat: options !== null && options.repeat !== null,
    shuffle: options !== null && options.shuffle !== 'default',
    rescan: options !== null && options.rescan !== null,
    remove: options !== null && options.remove !== null,
  };
}

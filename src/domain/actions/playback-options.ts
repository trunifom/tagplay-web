import type {
  LocalAudioAction,
  LocalFolderPlaylistAction,
  LocalVideoAction,
  TagAction,
  TagRepeatMode,
  TagShuffleMode,
} from './tag-action';

/**
 * Per-tag playback options of local media (repeat, random order). A tag only stores what it overrides: no value
 * means "use the general setting" (pwa.media.repeatMode / pwa.media.shuffle). Pure functions, no I/O.
 */

export type LocalMediaAction = LocalAudioAction | LocalVideoAction | LocalFolderPlaylistAction;

/** The editable options of one tag; `null` repeat = general setting. */
export interface PlaybackOptions {
  repeat: TagRepeatMode | null;
  shuffle: TagShuffleMode;
}

export function isLocalMediaAction(action: TagAction): action is LocalMediaAction {
  return (
    action.type === 'local_audio' ||
    action.type === 'local_video' ||
    action.type === 'local_folder_playlist'
  );
}

/** Random order only makes sense for a folder (several tracks). */
export function supportsShuffle(action: TagAction): boolean {
  return action.type === 'local_folder_playlist';
}

/** Reads the options of an action; `null` for actions that have none (YouTube, modifier cards, webhooks). */
export function playbackOptionsOf(action: TagAction): PlaybackOptions | null {
  if (!isLocalMediaAction(action)) return null;
  const repeat = action.repeatMode ?? null;
  if (action.type !== 'local_folder_playlist') return { repeat, shuffle: 'default' };
  // `shuffle: true` is the contract field (older tags and the Android app); `shuffleMode` refines it.
  const shuffle: TagShuffleMode = action.shuffleMode ?? (action.shuffle ? 'on' : 'default');
  return { repeat, shuffle };
}

/** Returns a copy of the action with the options applied (the same action for types without options). */
export function withPlaybackOptions(action: TagAction, options: PlaybackOptions): TagAction {
  if (!isLocalMediaAction(action)) return action;
  const copy: Record<string, unknown> = { ...action };
  delete copy['repeatMode'];
  if (options.repeat !== null) copy['repeatMode'] = options.repeat;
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

/** Short German/English-free summary tokens for lists: which options the tag overrides. */
export function overriddenOptions(action: TagAction): { repeat: boolean; shuffle: boolean } {
  const options = playbackOptionsOf(action);
  return {
    repeat: options !== null && options.repeat !== null,
    shuffle: options !== null && options.shuffle !== 'default',
  };
}

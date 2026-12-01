import type { PlaybackOptions } from './playback-options';

/**
 * Ready-made playback profiles ("templates") for a tag: one pick sets several options at once, the user can adjust
 * each value afterwards. A profile never touches "when removed" (that is a device matter, not a use case).
 *
 * To change what is offered, edit {@link PRESETS}: the order of the object is the order in the picker, a profile
 * without a `file` (or `folder`) entry is not offered for that kind of tag. Pure data and functions, no I/O.
 */

export const PLAYBACK_PRESET_IDS = ['story', 'music', 'lullaby'] as const;
export type PlaybackPresetId = (typeof PLAYBACK_PRESET_IDS)[number];

/** The values a profile sets; everything not named stays at "default". */
type PresetValues = Partial<Pick<PlaybackOptions, 'repeat' | 'shuffle' | 'rescan'>>;

interface PresetDefinition {
  /** Values for a folder playlist; missing = not offered for folders. */
  folder?: PresetValues;
  /** Values for a single file or video; missing = not offered for files. */
  file?: PresetValues;
}

const PRESETS: Readonly<Record<PlaybackPresetId, PresetDefinition>> = {
  // An audio play or audiobook: in order, no repeat, scanning again pauses / resumes.
  story: {
    folder: { repeat: 'off', shuffle: 'off', rescan: 'toggle_pause' },
    file: { repeat: 'off', rescan: 'toggle_pause' },
  },
  // Music: random order, the whole playlist again and again, scanning again skips to the next track.
  music: {
    folder: { repeat: 'all', shuffle: 'on', rescan: 'next' },
  },
  // Falling asleep: endless, scanning again stops it.
  lullaby: {
    folder: { repeat: 'all', shuffle: 'off', rescan: 'stop' },
    file: { repeat: 'one', rescan: 'stop' },
  },
};

/** The profiles that make sense for this kind of tag (a folder or a single file), in picker order. */
export function presetsFor(folder: boolean): PlaybackPresetId[] {
  return PLAYBACK_PRESET_IDS.filter((id) => PRESETS[id][folder ? 'folder' : 'file'] !== undefined);
}

/** The options a profile sets, on top of "default" and the tag's own "when removed" choice. */
export function presetOptions(
  id: PlaybackPresetId,
  folder: boolean,
  current: PlaybackOptions,
): PlaybackOptions {
  const values = PRESETS[id][folder ? 'folder' : 'file'] ?? {};
  return {
    repeat: values.repeat ?? null,
    shuffle: folder ? (values.shuffle ?? 'default') : 'default',
    rescan: values.rescan ?? null,
    remove: current.remove,
  };
}

/** The profile the options are exactly equal to (ignoring "when removed"), or `null` for a custom mix. */
export function matchPreset(options: PlaybackOptions, folder: boolean): PlaybackPresetId | null {
  for (const id of presetsFor(folder)) {
    const candidate = presetOptions(id, folder, options);
    if (
      candidate.repeat === options.repeat &&
      candidate.shuffle === options.shuffle &&
      candidate.rescan === options.rescan
    ) {
      return id;
    }
  }
  return null;
}

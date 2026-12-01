import type { PlaybackOptions } from '../../domain/actions/playback-options';
import type { TagRepeatMode, TagShuffleMode } from '../../domain/actions/tag-action';
import { STYLE, el } from '../shared/dom';
import { PLAY_OPTIONS_TEXT as T } from './texts';

/** The general settings a tag falls back to ("Standard"); read when the form is drawn. */
export interface GeneralPlayback {
  repeat: TagRepeatMode;
  shuffle: boolean;
}

export interface PlaybackOptionsField {
  element: HTMLElement;
  /** The options as currently chosen (`null` repeat / `default` shuffle = general setting). */
  read(): PlaybackOptions;
}

export interface PlaybackOptionsConfig {
  /** A folder playlist offers random order and "repeat one / whole playlist"; a single file only "endless". */
  folder: boolean;
  initial: PlaybackOptions;
  general: GeneralPlayback;
}

function select(
  label: string,
  options: Array<[string, string]>,
  value: string,
): [HTMLElement, HTMLSelectElement] {
  const wrapper = el('label', 'flex flex-col gap-1 text-sm font-medium');
  const field = el('select', STYLE.field);
  for (const [optionValue, text] of options) {
    const option = el('option', '', text);
    option.value = optionValue;
    field.append(option);
  }
  field.value = value;
  wrapper.append(label, field);
  return [wrapper, field];
}

/**
 * The per-tag playback options (repeat and, for folders, random order) as one clear block with plain-language
 * choices. The first choice always is "Default (currently: …)" and names the general setting, so the user sees what
 * the tag does when nothing is overridden. Pure DOM, no storage: the dialog reads the result with `read()`.
 */
export function renderPlaybackOptions(config: PlaybackOptionsConfig): PlaybackOptionsField {
  const { folder, initial, general } = config;
  const box = el(
    'fieldset',
    'flex flex-col gap-3 rounded-xl border border-[var(--tp-text-secondary)]/40 p-3',
  );
  const legend = el('legend', 'px-1 text-sm font-bold', T.title);
  box.append(legend, el('p', STYLE.subtle, T.intro));

  const generalRepeat = (folder ? T.generalRepeat : T.generalRepeatFile)[general.repeat];
  const repeatNames = folder ? T.repeatFolder : T.repeatFile;
  const repeatChoices: Array<[string, string]> = [
    ['', T.standard(generalRepeat)],
    ['off', repeatNames.off],
    ['one', repeatNames.one],
  ];
  if (folder) repeatChoices.push(['all', repeatNames.all]);
  // A single file has no "whole playlist": a stored `all` is shown as the equal "endless".
  const initialRepeat = !folder && initial.repeat === 'all' ? 'one' : (initial.repeat ?? '');
  const [repeatField, repeatSelect] = select(T.repeat, repeatChoices, initialRepeat);
  box.append(repeatField);

  let shuffleSelect: HTMLSelectElement | null = null;
  if (folder) {
    const [shuffleField, shuffle] = select(
      T.shuffle,
      [
        ['default', T.standard(general.shuffle ? T.generalShuffle.on : T.generalShuffle.off)],
        ['on', T.shuffleOn],
        ['off', T.shuffleOff],
      ],
      initial.shuffle,
    );
    shuffleSelect = shuffle;
    box.append(shuffleField, el('p', STYLE.subtle, T.shuffleHint));
  }

  return {
    element: box,
    read: () => ({
      repeat: repeatSelect.value === '' ? null : (repeatSelect.value as TagRepeatMode),
      shuffle: (shuffleSelect?.value ?? 'default') as TagShuffleMode,
    }),
  };
}

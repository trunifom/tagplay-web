import type { PlaybackOptions } from '../../domain/actions/playback-options';
import type { TagRepeatMode, TagShuffleMode } from '../../domain/actions/tag-action';
import { STYLE, el } from '../shared/dom';
import { createDisclosure, helpField } from '../shared/help';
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
  /** Title of the collapsible section (dialogs prefix a step number); defaults to the plain title. */
  title?: string;
}

/** One select of the block: its element, whether it is at "Standard" and its short value for the summary line. */
interface OptionRow {
  label: string;
  select: HTMLSelectElement;
  isDefault: () => boolean;
  summary: () => string;
}

function selectOf(options: Array<[string, string]>, value: string): HTMLSelectElement {
  const field = el('select', STYLE.field);
  for (const [optionValue, text] of options) {
    const option = el('option', '', text);
    option.value = optionValue;
    field.append(option);
  }
  field.value = value;
  return field;
}

/**
 * The per-tag playback options (repeat and, for folders, random order) as a collapsible "advanced" section. The
 * closed header says in one line what is set ("Repeat: default · Order: random") and shows "N custom" when something
 * deviates; a tag that deviates opens it by itself. The first choice of every field is "Default (currently: …)" and
 * names the general setting; the (i) next to a label explains it. Pure DOM, no storage: the dialog reads the result
 * with `read()`.
 */
export function renderPlaybackOptions(config: PlaybackOptionsConfig): PlaybackOptionsField {
  const { folder, initial, general } = config;
  const disclosure = createDisclosure(config.title ?? T.title);
  const rows: OptionRow[] = [];

  // --- repeat ---------------------------------------------------------------------------------------------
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
  const repeatSelect = selectOf(repeatChoices, initialRepeat);
  const repeatShort = folder ? T.summaryRepeatFolder : T.summaryRepeatFile;
  rows.push({
    label: T.repeat,
    select: repeatSelect,
    isDefault: () => repeatSelect.value === '',
    summary: () =>
      repeatSelect.value === ''
        ? T.summaryDefault
        : repeatShort[repeatSelect.value as TagRepeatMode],
  });
  const repeat = helpField(T.repeat, repeatSelect, folder ? T.repeatHelpFolder : T.repeatHelpFile);

  // --- random order (folders only) --------------------------------------------------------------------------
  let shuffleSelect: HTMLSelectElement | null = null;
  let shuffleElement: HTMLElement | null = null;
  if (folder) {
    shuffleSelect = selectOf(
      [
        ['default', T.standard(general.shuffle ? T.generalShuffle.on : T.generalShuffle.off)],
        ['on', T.shuffleOn],
        ['off', T.shuffleOff],
      ],
      initial.shuffle,
    );
    const picked = shuffleSelect;
    rows.push({
      label: T.shuffle,
      select: picked,
      isDefault: () => picked.value === 'default',
      summary: () =>
        picked.value === 'default'
          ? T.summaryDefault
          : T.summaryShuffle[picked.value === 'on' ? 'on' : 'off'],
    });
    shuffleElement = helpField(T.shuffle, picked, T.shuffleHint).element;
  }

  const reset = el('button', STYLE.buttonSecondary, T.resetAll);
  reset.type = 'button';

  disclosure.body.append(
    el('p', STYLE.subtle, T.intro),
    repeat.element,
    ...(shuffleElement === null ? [] : [shuffleElement]),
    reset,
  );

  /** Updates the header: the one-line summary and the number of values that differ from "Standard". */
  const update = (): void => {
    disclosure.setSummary(rows.map((row) => `${row.label}: ${row.summary()}`).join(' · '));
    const changed = rows.filter((row) => !row.isDefault()).length;
    disclosure.setCount(changed);
    reset.hidden = changed === 0;
  };
  disclosure.body.addEventListener('change', update);
  reset.addEventListener('click', () => {
    repeatSelect.value = '';
    if (shuffleSelect !== null) shuffleSelect.value = 'default';
    update();
  });
  update();
  // A tag that deviates from the defaults opens its section, so nothing special is hidden.
  disclosure.setOpen(rows.some((row) => !row.isDefault()));

  return {
    element: disclosure.element,
    read: () => ({
      repeat: repeatSelect.value === '' ? null : (repeatSelect.value as TagRepeatMode),
      shuffle: (shuffleSelect?.value ?? 'default') as TagShuffleMode,
    }),
  };
}

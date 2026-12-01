import type { PlaybackOptions } from '../../domain/actions/playback-options';
import type {
  TagRemoveMode,
  TagRepeatMode,
  TagRescanMode,
  TagShuffleMode,
} from '../../domain/actions/tag-action';
import type { SameTagPolicy } from '../../domain/config/types';
import { STYLE, el } from '../shared/dom';
import { createDisclosure, helpField } from '../shared/help';
import { PLAY_OPTIONS_TEXT as T } from './texts';

/** The general settings a tag falls back to ("Standard"); read when the form is drawn. */
export interface GeneralPlayback {
  repeat: TagRepeatMode;
  shuffle: boolean;
  /** `nfc.sameTagPolicy`: what a repeated scan does by default. */
  rescan: SameTagPolicy;
  /** `nfc.pauseOnTagRemoved`: whether removing the tag pauses by default. */
  pauseOnRemove: boolean;
  /** `pwa.tagEditor.showRemoveBehavior`: offer the "when removed" choice (a tag that has it set always shows it). */
  showRemove: boolean;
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

  // --- scan again -------------------------------------------------------------------------------------------
  // "Next track" needs a playlist; a single file only offers the other four.
  const rescanChoices: Array<[string, string]> = [
    ['', T.standard(T.generalRescan[general.rescan])],
    ['toggle_pause', T.rescanChoices.toggle_pause],
    ['stop', T.rescanChoices.stop],
    ['restart', T.rescanChoices.restart],
    ...(folder ? ([['next', T.rescanChoices.next]] as Array<[string, string]>) : []),
    ['ignore', T.rescanChoices.ignore],
  ];
  const initialRescan = !folder && initial.rescan === 'next' ? '' : (initial.rescan ?? '');
  const rescanSelect = selectOf(rescanChoices, initialRescan);
  rows.push({
    label: T.rescan,
    select: rescanSelect,
    isDefault: () => rescanSelect.value === '',
    summary: () =>
      rescanSelect.value === ''
        ? T.summaryDefault
        : T.summaryRescan[rescanSelect.value as TagRescanMode],
  });
  const rescan = helpField(T.rescan, rescanSelect, folder ? T.rescanHelpFolder : T.rescanHelpFile);

  // --- when removed (hidden unless switched on in the settings or the tag already has it) -----------------------
  let removeSelect: HTMLSelectElement | null = null;
  let removeElement: HTMLElement | null = null;
  if (general.showRemove || initial.remove !== null) {
    removeSelect = selectOf(
      [
        ['', T.standard(general.pauseOnRemove ? T.generalRemove.pause : T.generalRemove.continue)],
        ['pause', T.removeChoices.pause],
        ['continue', T.removeChoices.continue],
      ],
      initial.remove ?? '',
    );
    const picked = removeSelect;
    rows.push({
      label: T.remove,
      select: picked,
      isDefault: () => picked.value === '',
      summary: () =>
        picked.value === '' ? T.summaryDefault : T.summaryRemove[picked.value as TagRemoveMode],
    });
    removeElement = helpField(T.remove, picked, T.removeHelp).element;
  }

  const reset = el('button', STYLE.buttonSecondary, T.resetAll);
  reset.type = 'button';

  disclosure.body.append(
    el('p', STYLE.subtle, T.intro),
    repeat.element,
    ...(shuffleElement === null ? [] : [shuffleElement]),
    rescan.element,
    ...(removeElement === null ? [] : [removeElement]),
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
    rescanSelect.value = '';
    if (removeSelect !== null) removeSelect.value = '';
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
      rescan: rescanSelect.value === '' ? null : (rescanSelect.value as TagRescanMode),
      // Hidden field: the tag keeps what it had.
      remove:
        removeSelect === null
          ? initial.remove
          : removeSelect.value === ''
            ? null
            : (removeSelect.value as TagRemoveMode),
    }),
  };
}

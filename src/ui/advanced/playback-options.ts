import type {
  TagRemoveMode,
  TagRepeatMode,
  TagRescanMode,
  TagShuffleMode,
} from '../../domain/actions/tag-action';
import { DEFAULT_PLAYBACK_OPTIONS } from '../../domain/actions/playback-options';
import type { PlaybackOptions } from '../../domain/actions/playback-options';
import { matchPreset, presetOptions, presetsFor } from '../../domain/actions/playback-presets';
import type { PlaybackPresetId } from '../../domain/actions/playback-presets';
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

  // --- profiles: one pick sets several options (the values stay adjustable) ------------------------------------
  const presetChoices: Array<[string, string]> = [
    ['default', T.presets.default],
    ...presetsFor(folder).map((id): [string, string] => [id, T.presets[id]]),
    ['custom', T.presets.custom],
  ];
  const presetSelect = selectOf(presetChoices, 'default');
  const presetNote = el('p', STYLE.subtle);
  const preset = helpField(T.preset, presetSelect, T.presetHelp);

  /** The options as chosen now; a hidden "when removed" field keeps what the tag had. */
  const readOptions = (): PlaybackOptions => ({
    repeat: repeatSelect.value === '' ? null : (repeatSelect.value as TagRepeatMode),
    shuffle: (shuffleSelect?.value ?? 'default') as TagShuffleMode,
    rescan: rescanSelect.value === '' ? null : (rescanSelect.value as TagRescanMode),
    remove:
      removeSelect === null
        ? initial.remove
        : removeSelect.value === ''
          ? null
          : (removeSelect.value as TagRemoveMode),
  });
  /** Writes the three values a profile sets ("when removed" is not part of a profile). */
  const writeOptions = (options: PlaybackOptions): void => {
    repeatSelect.value = options.repeat ?? '';
    if (shuffleSelect !== null) shuffleSelect.value = options.shuffle;
    rescanSelect.value = options.rescan ?? '';
  };
  /** The profile the fields equal now; plain defaults count as "default", any other mix as "custom". */
  const currentPreset = (): PlaybackPresetId | 'default' | 'custom' => {
    const options = readOptions();
    const matched = matchPreset(options, folder);
    if (matched !== null) return matched;
    const plain =
      options.repeat === null && options.shuffle === 'default' && options.rescan === null;
    return plain ? 'default' : 'custom';
  };

  disclosure.body.append(
    el('p', STYLE.subtle, T.intro),
    preset.element,
    presetNote,
    repeat.element,
    ...(shuffleElement === null ? [] : [shuffleElement]),
    rescan.element,
    ...(removeElement === null ? [] : [removeElement]),
    reset,
  );

  /** Updates the header: the one-line summary and the number of values that differ from "Standard". */
  const update = (): void => {
    const profile = currentPreset();
    presetSelect.value = profile;
    const named = profile === 'default' || profile === 'custom' ? null : profile;
    presetNote.textContent = named === null ? '' : T.presetNotes[named];
    const parts = rows.map((row) => `${row.label}: ${row.summary()}`);
    if (named !== null) parts.unshift(`${T.preset}: ${T.presets[named]}`);
    disclosure.setSummary(parts.join(' · '));
    const changed = rows.filter((row) => !row.isDefault()).length;
    disclosure.setCount(changed);
    reset.hidden = changed === 0;
  };
  disclosure.body.addEventListener('change', (event) => {
    if (event.target === presetSelect) {
      const picked = presetSelect.value;
      if (picked === 'default') writeOptions(DEFAULT_PLAYBACK_OPTIONS);
      else if (picked !== 'custom') {
        writeOptions(presetOptions(picked as PlaybackPresetId, folder, readOptions()));
      }
    }
    update();
  });
  reset.addEventListener('click', () => {
    writeOptions(DEFAULT_PLAYBACK_OPTIONS);
    if (removeSelect !== null) removeSelect.value = '';
    update();
  });
  update();
  // A tag that deviates from the defaults opens its section, so nothing special is hidden.
  disclosure.setOpen(rows.some((row) => !row.isDefault()));

  return { element: disclosure.element, read: readOptions };
}

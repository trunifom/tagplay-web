import type { LibrarySnapshot } from '../../app/library-controller';
import { overriddenOptions, playbackOptionsOf } from '../../domain/actions/playback-options';
import type { PlaybackOptions } from '../../domain/actions/playback-options';
import type { TagMapping, TagVisual } from '../../domain/backup/types';
import type { TagPlayError } from '../../domain/errors';
import {
  ACTION_BADGES,
  LIBRARY_FILTERS,
  LIBRARY_SORTS,
  actionSummary,
  searchLibrary,
  sortLibrary,
} from '../../domain/library/filter';
import type { LibraryFilter, LibrarySort } from '../../domain/library/filter';
import type { Result } from '../../domain/result';
import { STYLE, coverImage, el, shortTagKey } from '../shared/dom';
import { stepSection } from '../shared/help';
import { messageForError } from '../shared/strings';
import { renderPlaybackOptions } from './playback-options';
import type { GeneralPlayback } from './playback-options';
import { EDIT_TEXT as E, LIBRARY_TEXT as T, PLAY_OPTIONS_TEXT as P } from './texts';

export interface LibraryPanelDeps {
  load(): Promise<Result<LibrarySnapshot>>;
  play(mapping: TagMapping): Promise<Result<void>>;
  edit(
    id: string,
    patch: {
      label?: string;
      enabled?: boolean;
      visual?: TagVisual | null;
      playback?: PlaybackOptions;
    },
  ): Promise<Result<TagMapping>>;
  remove(id: string): Promise<Result<void>>;
  /** Opens the assign dialog in re-link mode for this mapping. */
  relink(mapping: TagMapping): void;
  /** Replaces what a tag does with any action (shown as "Reassign"). Without it the button is not shown. */
  reprogram?: (mapping: TagMapping) => void;
  /** The general repeat/shuffle settings (what "Default" means in the playback options). Without it the block is hidden. */
  getGeneralPlayback?: () => GeneralPlayback;
  /** Cover images: resolves a reference to something an <img> can show; stores a chosen image file. */
  covers?: {
    resolve(ref: string | null | undefined): Promise<string | null>;
    add(file: Blob): Promise<Result<string>>;
  };
  /** Live settings: initial sort order and how many cards are drawn at once. */
  getSettings?: () => { defaultSort: LibrarySort; pageSize: number };
  /** Bulk actions of the selection mode; each resolves to the number of changed tags. */
  bulk?: {
    setEnabled(ids: readonly string[], enabled: boolean): Promise<Result<number>>;
    remove(ids: readonly string[]): Promise<Result<number>>;
  };
  /** Where the edit/confirm dialogs are mounted (the page root, so they cover the whole screen). */
  dialogRoot: HTMLElement;
}

export interface LibraryPanelHandle {
  /** Reloads mappings and broken-link information. */
  refresh(): Promise<void>;
}

function optionsChanged(before: PlaybackOptions | null, after: PlaybackOptions): boolean {
  return (
    before === null ||
    before.repeat !== after.repeat ||
    before.shuffle !== after.shuffle ||
    before.rescan !== after.rescan ||
    before.remove !== after.remove
  );
}

/** Colour tokens offered in the edit dialog (index = tile-N of config/ui.themes.json). */
const TILE_COUNT = E.colorNames.length;

/**
 * Library (tab 2): live search, filter chips, compact cards with an action badge, 1-tap play, edit, re-link
 * and delete (with confirmation). The list is filtered in memory, so typing never waits for the database.
 */
export function renderLibraryPanel(root: HTMLElement, deps: LibraryPanelDeps): LibraryPanelHandle {
  const section = el('section', STYLE.card);
  section.setAttribute('aria-labelledby', 'library-title');
  const title = el('h2', 'text-xl font-bold', T.title);
  title.id = 'library-title';

  const searchLabel = el('label', 'flex flex-col gap-1 text-sm font-medium');
  const search = el('input', STYLE.field);
  search.type = 'search';
  search.placeholder = T.searchPlaceholder;
  search.autocomplete = 'off';
  searchLabel.append(T.searchLabel, search);

  const chips = el('div', 'flex flex-wrap gap-2');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', T.filterLabel);
  // Sort order and selection mode.
  const toolbar = el('div', 'flex flex-wrap items-end gap-3');
  const sortLabel = el('label', 'flex flex-col gap-1 text-sm font-medium');
  const sortSelect = el('select', STYLE.field);
  for (const id of LIBRARY_SORTS) {
    const option = el('option', '', T.sorts[id]);
    option.value = id;
    sortSelect.append(option);
  }
  sortSelect.value = deps.getSettings?.().defaultSort ?? 'name';
  sortLabel.append(T.sortLabel, sortSelect);
  const selectToggle = el('button', STYLE.buttonSecondary, T.select);
  selectToggle.type = 'button';
  selectToggle.setAttribute('aria-pressed', 'false');
  toolbar.append(sortLabel);
  if (deps.bulk !== undefined) toolbar.append(selectToggle);

  const bulkBar = el(
    'div',
    'flex flex-wrap items-center gap-2 rounded-xl border border-[var(--tp-primary)] p-3',
  );
  bulkBar.hidden = true;
  const selectedLine = el('span', 'text-sm font-semibold');
  selectedLine.setAttribute('aria-live', 'polite');
  const bulkButton = (text: string, style: string): HTMLButtonElement => {
    const b = el('button', style, text);
    b.type = 'button';
    return b;
  };
  const allButton = bulkButton('', STYLE.buttonSecondary);
  const noneButton = bulkButton(T.selectNone, STYLE.buttonSecondary);
  const enableButton = bulkButton(T.bulkEnable, STYLE.buttonSecondary);
  const disableButton = bulkButton(T.bulkDisable, STYLE.buttonSecondary);
  const removeButton = bulkButton(T.bulkRemove, STYLE.buttonDanger);
  bulkBar.append(selectedLine, allButton, noneButton, enableButton, disableButton, removeButton);

  const moreButton = el('button', STYLE.buttonSecondary, '');
  moreButton.type = 'button';
  moreButton.hidden = true;

  // The count/empty line describes the list; the status line reports the result of the last action.
  const countLine = el('p', STYLE.subtle);
  const status = el('p', 'text-sm font-medium');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const alert = el('p', STYLE.alert);
  alert.setAttribute('role', 'alert');
  alert.hidden = true;
  const list = el('ul', 'flex flex-col gap-3');
  list.setAttribute('aria-label', T.title);
  section.append(
    title,
    searchLabel,
    chips,
    toolbar,
    bulkBar,
    countLine,
    status,
    alert,
    list,
    moreButton,
  );
  root.append(section);

  let snapshot: LibrarySnapshot = { mappings: [], brokenIds: new Set() };
  let filter: LibraryFilter = 'all';
  let selecting = false;
  const selected = new Set<string>();
  const pageSize = (): number => deps.getSettings?.().pageSize ?? 60;
  let shownCount = pageSize();

  const showError = (error: TagPlayError): void => {
    alert.hidden = false;
    alert.textContent = messageForError(error);
  };
  const showStatus = (text: string): void => {
    alert.hidden = true;
    status.textContent = text;
  };

  /** The mappings the current search and filter show (not only the drawn page). */
  const visible = (): TagMapping[] =>
    searchLibrary(snapshot.mappings, {
      query: search.value,
      filter,
      brokenIds: snapshot.brokenIds,
    });
  /**
   * Drops selected tags that the current search or filter no longer shows. Without it "Delete" would act on tags
   * the user cannot see any more and the dialog would count them.
   */
  const pruneSelection = (): void => {
    if (selected.size === 0) return;
    const shown = new Set(visible().map((mapping) => mapping.id));
    for (const id of [...selected]) if (!shown.has(id)) selected.delete(id);
  };

  // --- filter chips -----------------------------------------------------------------------------------
  const chipButtons = new Map<LibraryFilter, HTMLButtonElement>();
  for (const id of LIBRARY_FILTERS) {
    const chip = el(
      'button',
      'min-h-[var(--tp-touch-target-advanced,48px)] rounded-full border border-current px-4 text-sm font-semibold focus-visible:outline focus-visible:outline-2',
      T.filters[id],
    );
    chip.type = 'button';
    chip.addEventListener('click', () => {
      filter = id;
      shownCount = pageSize();
      pruneSelection();
      paint();
    });
    chipButtons.set(id, chip);
    chips.append(chip);
  }
  search.addEventListener('input', () => {
    shownCount = pageSize();
    pruneSelection();
    paint();
  });
  sortSelect.addEventListener('change', () => {
    shownCount = pageSize();
    paint();
  });
  moreButton.addEventListener('click', () => {
    shownCount += pageSize();
    paint();
  });
  // Load the next page by itself when the "more" button scrolls into view (where the browser supports it).
  if (typeof IntersectionObserver === 'function') {
    new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting) && !moreButton.hidden) moreButton.click();
    }).observe(moreButton);
  }

  // --- selection mode -----------------------------------------------------------------------------------
  selectToggle.addEventListener('click', () => {
    selecting = !selecting;
    selected.clear();
    selectToggle.textContent = selecting ? T.selectDone : T.select;
    selectToggle.setAttribute('aria-pressed', String(selecting));
    paint();
  });
  allButton.addEventListener('click', () => {
    for (const mapping of visible()) selected.add(mapping.id);
    paint();
  });
  noneButton.addEventListener('click', () => {
    selected.clear();
    paint();
  });
  /** True while a bulk action runs: a second click must not start the same action again. */
  let bulkBusy = false;
  const runBulk = (
    action: (ids: string[]) => Promise<Result<number>> | undefined,
    done: (n: number) => string,
  ): void => {
    if (bulkBusy) return;
    const ids = [...selected];
    if (ids.length === 0) {
      showStatus(T.bulkNone);
      return;
    }
    const running = action(ids);
    if (running === undefined) return;
    bulkBusy = true;
    void running.then((result) => {
      bulkBusy = false;
      for (const id of ids) selected.delete(id); // tags selected meanwhile stay selected
      if (result.ok) showStatus(done(result.value));
      else showError(result.error);
      paint();
    });
  };
  enableButton.addEventListener('click', () => {
    runBulk((ids) => deps.bulk?.setEnabled(ids, true), T.bulkEnabled);
  });
  disableButton.addEventListener('click', () => {
    runBulk((ids) => deps.bulk?.setEnabled(ids, false), T.bulkDisabled);
  });
  removeButton.addEventListener('click', () => {
    const ids = [...selected];
    if (ids.length === 0) {
      showStatus(T.bulkNone);
      return;
    }
    confirm(T.confirmRemoveMany(ids.length), () => {
      runBulk((all) => deps.bulk?.remove(all), T.bulkRemoved);
    });
  });

  // --- dialogs ----------------------------------------------------------------------------------------
  /** A small yes/no dialog for destructive actions (single delete and bulk delete). */
  function confirm(message: string, onYes: () => void): void {
    const overlay = el('div', STYLE.overlay);
    const dialog = el('div', STYLE.dialog);
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    const text = el('p', 'text-lg', message);
    dialog.setAttribute('aria-label', text.textContent ?? '');
    const yes = el('button', STYLE.buttonDanger, T.removeYes);
    yes.type = 'button';
    const no = el('button', STYLE.buttonSecondary, E.cancel);
    no.type = 'button';
    const row = el('div', 'flex flex-wrap justify-end gap-2');
    row.append(no, yes);
    dialog.append(text, row);
    overlay.append(dialog);
    deps.dialogRoot.append(overlay);
    no.focus();
    const close = (): void => overlay.remove();
    no.addEventListener('click', close);
    overlay.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') close();
    });
    yes.addEventListener('click', () => {
      close();
      onYes();
    });
  }

  function confirmDelete(mapping: TagMapping): void {
    confirm(T.confirmRemove(mapping.label), () => {
      void deps.remove(mapping.id).then((result) => {
        if (result.ok) showStatus(T.removed);
        else showError(result.error);
      });
    });
  }

  function openEdit(mapping: TagMapping): void {
    const overlay = el('div', STYLE.overlay);
    const form = el('form', STYLE.dialog);
    form.setAttribute('role', 'dialog');
    form.setAttribute('aria-modal', 'true');
    form.setAttribute('aria-labelledby', 'edit-title');
    form.noValidate = true;
    const heading = el('h2', 'text-xl font-bold', E.title);
    heading.id = 'edit-title';

    // What the tag does now: the editor must never show an empty picture of an existing tag.
    const badge = ACTION_BADGES[mapping.action.type];
    const actionBox = el(
      'div',
      'flex flex-col gap-1 rounded-xl border border-[var(--tp-text-secondary)]/40 p-3',
    );
    actionBox.append(
      el('span', 'font-semibold', `${badge.icon} ${T.badges[badge.key as keyof typeof T.badges]}`),
      el('span', `break-all ${STYLE.subtle}`, actionSummary(mapping.action)),
      el('span', STYLE.subtle, `${E.tagLabel}: ${shortTagKey(mapping.tagKey)}`),
    );
    if (deps.reprogram !== undefined) {
      const reprogram = deps.reprogram;
      const change = el('button', STYLE.buttonSecondary, `🔁 ${E.changeAction}`);
      change.type = 'button';
      change.addEventListener('click', () => {
        close();
        reprogram(mapping);
      });
      actionBox.append(change);
    }
    const initialOptions = playbackOptionsOf(mapping.action);
    const optionsField =
      initialOptions !== null && deps.getGeneralPlayback !== undefined
        ? renderPlaybackOptions({
            folder: mapping.action.type === 'local_folder_playlist',
            initial: initialOptions,
            general: deps.getGeneralPlayback(),
            title: `3 · ${P.title}`,
          })
        : null;

    const labelField = el('label', 'flex flex-col gap-1 text-sm font-medium');
    const labelInput = el('input', STYLE.field);
    labelInput.type = 'text';
    labelInput.maxLength = 80;
    labelInput.value = mapping.label;
    labelField.append(E.label, labelInput);

    const enabledLabel = el(
      'label',
      'flex min-h-[var(--tp-touch-target-advanced,48px)] cursor-pointer items-center gap-3',
    );
    const enabledBox = el('input');
    enabledBox.type = 'checkbox';
    enabledBox.checked = mapping.enabled;
    enabledLabel.append(enabledBox, el('span', '', E.enabled));

    const iconField = el('label', 'flex flex-col gap-1 text-sm font-medium');
    const iconSelect = el('select', STYLE.field);
    const automatic = el('option', '', E.automatic);
    automatic.value = '';
    iconSelect.append(automatic);
    for (const icon of E.icons) {
      const option = el('option', '', icon);
      option.value = icon;
      iconSelect.append(option);
    }
    // An icon that is not in the picker list (e.g. from an imported backup) must survive an edit.
    const currentIcon = mapping.visual?.icon ?? '';
    if (currentIcon !== '' && !E.icons.includes(currentIcon as never)) {
      const custom = el('option', '', currentIcon);
      custom.value = currentIcon;
      iconSelect.append(custom);
    }
    iconSelect.value = currentIcon;
    iconField.append(E.icon, iconSelect);

    const colorField = el('label', 'flex flex-col gap-1 text-sm font-medium');
    const colorSelect = el('select', STYLE.field);
    const autoColor = el('option', '', E.automatic);
    autoColor.value = '';
    colorSelect.append(autoColor);
    for (let i = 0; i < TILE_COUNT; i += 1) {
      const option = el('option', '', E.colorNames[i] ?? `${i + 1}`);
      option.value = `tile-${i}`;
      colorSelect.append(option);
    }
    // A colour that is not in the picker list (e.g. "tile-9" or free text from an imported backup) must survive an
    // edit, like the icon above; otherwise saving would silently reset it to "automatic".
    const currentColor = mapping.visual?.colorToken ?? '';
    const knownColors = new Set(Array.from({ length: TILE_COUNT }, (_, i) => `tile-${i}`));
    if (currentColor !== '' && !knownColors.has(currentColor)) {
      const custom = el('option', '', currentColor);
      custom.value = currentColor;
      colorSelect.append(custom);
    }
    colorSelect.value = currentColor;
    colorField.append(E.color, colorSelect);

    const message = el('p', STYLE.alert);
    message.setAttribute('role', 'alert');
    message.hidden = true;
    const save = el('button', STYLE.button, E.save);
    save.type = 'submit';
    const cancel = el('button', STYLE.buttonSecondary, E.cancel);
    cancel.type = 'button';
    const row = el('div', 'flex flex-wrap justify-end gap-2');
    row.append(cancel, save);
    // --- cover image: choose, preview, remove ----------------------------------------------------------
    let coverRef = mapping.visual?.coverImageRef ?? null;
    let pendingCover: Blob | null = null;
    let previewUrl: string | null = null;
    const coverBox = el('div', 'flex flex-col gap-2');
    const preview = el(
      'div',
      'flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-[var(--tp-text-secondary)]/40 text-sm',
    );
    const coverFile = el('input');
    coverFile.type = 'file';
    coverFile.accept = 'image/png,image/jpeg,image/webp';
    coverFile.setAttribute('aria-label', E.coverChoose);
    const coverRemove = el('button', STYLE.buttonSecondary, E.coverRemove);
    coverRemove.type = 'button';
    const showPreview = (src: string | null): void => {
      preview.replaceChildren(
        src === null
          ? el('span', STYLE.subtle, E.coverNone)
          : coverImage(src, 'h-24 w-24 object-cover'),
      );
      coverRemove.hidden = src === null;
    };
    const releasePreview = (): void => {
      if (previewUrl !== null) URL.revokeObjectURL(previewUrl);
      previewUrl = null;
    };
    showPreview(null);
    if (coverRef !== null && deps.covers !== undefined) {
      void deps.covers.resolve(coverRef).then((src) => {
        if (pendingCover === null) showPreview(src);
      });
    }
    coverFile.addEventListener('change', () => {
      const chosen = coverFile.files?.[0];
      if (chosen === undefined) return;
      pendingCover = chosen;
      releasePreview();
      previewUrl = URL.createObjectURL(chosen);
      showPreview(previewUrl);
    });
    coverRemove.addEventListener('click', () => {
      pendingCover = null;
      coverRef = null;
      coverFile.value = '';
      releasePreview();
      showPreview(null);
    });
    coverBox.append(
      el('span', 'text-sm font-medium', E.cover),
      preview,
      coverFile,
      coverRemove,
      el('span', STYLE.subtle, E.coverHint),
    );
    // Three numbered steps: what the tag does, how it looks, how it plays (advanced, collapsible).
    const stepWhat = stepSection(1, E.actionTitle);
    stepWhat.body.append(actionBox);
    const stepLook = stepSection(2, E.stepLook);
    stepLook.body.append(
      labelField,
      enabledLabel,
      iconField,
      colorField,
      ...(deps.covers === undefined ? [] : [coverBox]),
    );
    form.append(
      heading,
      stepWhat.element,
      stepLook.element,
      ...(optionsField === null ? [] : [optionsField.element]),
      message,
      row,
    );
    overlay.append(form);
    deps.dialogRoot.append(overlay);
    labelInput.focus();

    const close = (): void => {
      releasePreview();
      overlay.remove();
    };
    cancel.addEventListener('click', close);
    overlay.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') close();
    });
    const fail = (error: TagPlayError): void => {
      save.disabled = false;
      message.hidden = false;
      message.textContent = messageForError(error);
    };
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      save.disabled = true;
      void (async () => {
        // A newly chosen image is scaled and stored first; a failure keeps the dialog open.
        let finalRef = coverRef;
        if (pendingCover !== null && deps.covers !== undefined) {
          const stored = await deps.covers.add(pendingCover);
          if (!stored.ok) {
            // A broken or unsupported image is not an error of the app: say so in plain words.
            save.disabled = false;
            message.hidden = false;
            message.textContent = E.coverFailed;
            return;
          }
          finalRef = stored.value;
        }
        // Icon, colour and cover all empty = "automatic" (no stored look).
        const visual: TagVisual | null =
          iconSelect.value === '' && colorSelect.value === '' && finalRef === null
            ? null
            : { icon: iconSelect.value, colorToken: colorSelect.value, coverImageRef: finalRef };
        const result = await deps.edit(mapping.id, {
          label: labelInput.value,
          enabled: enabledBox.checked,
          visual,
          // Only sent when the user changed it, so a plain rename never rewrites the action.
          ...(optionsField !== null && optionsChanged(initialOptions, optionsField.read())
            ? { playback: optionsField.read() }
            : {}),
        });
        if (!result.ok) return fail(result.error);
        save.disabled = false;
        close();
        showStatus(T.saved);
      })();
    });
  }

  // --- list -------------------------------------------------------------------------------------------
  function card(mapping: TagMapping): HTMLLIElement {
    const broken = snapshot.brokenIds.has(mapping.id);
    const badge = ACTION_BADGES[mapping.action.type];
    const item = el(
      'li',
      `flex flex-col gap-2 rounded-xl border p-3 ${broken ? 'border-[var(--tp-error)]' : 'border-[var(--tp-text-secondary)]/30'} ${mapping.enabled ? '' : 'opacity-60'}`,
    );
    const head = el('div', 'flex items-start gap-3');
    if (selecting) {
      const box = el('input', 'mt-4 h-6 w-6 shrink-0');
      box.type = 'checkbox';
      box.checked = selected.has(mapping.id);
      box.setAttribute('aria-label', `${T.chooseCard}: ${mapping.label}`);
      box.addEventListener('change', () => {
        if (box.checked) selected.add(mapping.id);
        else selected.delete(mapping.id);
        updateBulkBar();
      });
      head.append(box);
    }
    const thumb = el('span', 'flex h-14 w-14 shrink-0 items-center justify-center text-3xl');
    thumb.textContent = mapping.visual?.icon || badge.icon;
    const coverRef = mapping.visual?.coverImageRef ?? null;
    if (coverRef !== null && deps.covers !== undefined) {
      // The icon stays until the image is ready (and when there is none or it fails to load).
      void deps.covers.resolve(coverRef).then((src) => {
        if (src === null) return;
        thumb.replaceChildren(coverImage(src, 'h-14 w-14 rounded-lg object-cover'));
      });
    }
    head.append(thumb);
    const text = el('div', 'min-w-0 flex-1');
    text.append(
      el('p', 'truncate font-semibold', mapping.label),
      el('p', `truncate ${STYLE.subtle}`, actionSummary(mapping.action)),
    );
    const meta = el('div', 'flex flex-wrap items-center gap-2');
    meta.append(
      el('span', STYLE.badge, `${badge.icon} ${T.badges[badge.key as keyof typeof T.badges]}`),
      el('span', STYLE.subtle, shortTagKey(mapping.tagKey)),
    );
    const options = playbackOptionsOf(mapping.action);
    const overrides = overriddenOptions(mapping.action);
    if (options !== null && overrides.repeat && options.repeat !== null) {
      meta.append(el('span', STYLE.badge, P.badgeRepeat[options.repeat]));
    }
    if (options !== null && overrides.shuffle && options.shuffle !== 'default') {
      meta.append(el('span', STYLE.badge, P.badgeShuffle[options.shuffle]));
    }
    if (options !== null && overrides.rescan && options.rescan !== null) {
      meta.append(el('span', STYLE.badge, P.badgeRescan[options.rescan]));
    }
    if (options !== null && overrides.remove && options.remove !== null) {
      meta.append(el('span', STYLE.badge, P.badgeRemove[options.remove]));
    }
    if (!mapping.enabled) meta.append(el('span', STYLE.badge, T.disabled));
    if (broken) meta.append(el('span', `${STYLE.badge} text-[var(--tp-error)]`, `⚠ ${T.broken}`));
    text.append(meta);
    head.append(text);

    const actions = el('div', 'flex flex-wrap gap-2');
    const button = (
      icon: string,
      label: string,
      style: string,
      run: () => void,
    ): HTMLButtonElement => {
      const b = el('button', style, `${icon} ${label}`);
      b.type = 'button';
      b.setAttribute('aria-label', `${label}: ${mapping.label}`);
      b.addEventListener('click', run);
      return b;
    };
    actions.append(
      button('▶', T.play, STYLE.button, () => {
        void deps.play(mapping).then((result) => {
          if (result.ok) showStatus(T.played);
          else showError(result.error);
        });
      }),
      button('✎', T.edit, STYLE.buttonSecondary, () => {
        openEdit(mapping);
      }),
    );
    if (deps.reprogram !== undefined) {
      const reprogram = deps.reprogram;
      actions.append(
        button('🔁', T.reprogram, STYLE.buttonSecondary, () => {
          reprogram(mapping);
        }),
      );
    }
    const local = ['local_audio', 'local_video', 'local_folder_playlist'].includes(
      mapping.action.type,
    );
    if (local) {
      actions.append(
        button('🔗', T.relink, STYLE.buttonSecondary, () => {
          deps.relink(mapping);
        }),
      );
    }
    actions.append(
      button('🗑', T.remove, STYLE.buttonDanger, () => {
        confirmDelete(mapping);
      }),
    );
    if (selecting) {
      item.append(head); // no single-card actions while selecting: fewer taps, fewer mistakes
      return item;
    }
    item.append(head, actions);
    return item;
  }

  function paint(): void {
    for (const [id, chip] of chipButtons) {
      chip.setAttribute('aria-pressed', String(id === filter));
      chip.classList.toggle('bg-[var(--tp-primary)]', id === filter);
      chip.classList.toggle('text-[var(--tp-on-primary,#fff)]', id === filter);
    }
    const matches = sortLibrary(visible(), sortSelect.value as LibrarySort);
    const drawn = matches.slice(0, shownCount);
    list.replaceChildren(...drawn.map(card));
    const total = snapshot.mappings.length;
    if (total === 0) countLine.textContent = T.empty;
    else if (matches.length === 0) countLine.textContent = T.noMatch;
    else countLine.textContent = T.count(matches.length, total);
    // Large libraries are drawn page by page: "show more" (or scrolling) adds the next page.
    const rest = matches.length - drawn.length;
    moreButton.hidden = rest <= 0;
    moreButton.textContent = T.more(rest);
    bulkBar.hidden = !selecting;
    allButton.textContent = T.selectAll(matches.length);
    updateBulkBar();
  }

  function updateBulkBar(): void {
    selectedLine.textContent = T.selectedCount(selected.size);
  }

  let loadSequence = 0;
  async function refresh(): Promise<void> {
    const mine = ++loadSequence;
    const loaded = await deps.load();
    if (mine !== loadSequence) return; // a newer refresh was started meanwhile: its result wins
    if (!loaded.ok) {
      showError(loaded.error);
      return;
    }
    alert.hidden = true;
    snapshot = loaded.value;
    // Selected tags that no longer exist (deleted elsewhere) are dropped from the selection.
    const existing = new Set(snapshot.mappings.map((mapping) => mapping.id));
    for (const id of [...selected]) if (!existing.has(id)) selected.delete(id);
    paint();
  }

  void refresh();
  return { refresh };
}

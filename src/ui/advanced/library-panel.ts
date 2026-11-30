import type { LibrarySnapshot } from '../../app/library-controller';
import type { TagMapping, TagVisual } from '../../domain/backup/types';
import type { TagPlayError } from '../../domain/errors';
import {
  ACTION_BADGES,
  LIBRARY_FILTERS,
  actionSummary,
  searchLibrary,
} from '../../domain/library/filter';
import type { LibraryFilter } from '../../domain/library/filter';
import type { Result } from '../../domain/result';
import { STYLE, el, shortTagKey } from '../shared/dom';
import { messageForError } from '../shared/strings';
import { EDIT_TEXT as E, LIBRARY_TEXT as T } from './texts';

export interface LibraryPanelDeps {
  load(): Promise<Result<LibrarySnapshot>>;
  play(mapping: TagMapping): Promise<Result<void>>;
  edit(
    id: string,
    patch: { label?: string; enabled?: boolean; visual?: TagVisual | null },
  ): Promise<Result<TagMapping>>;
  remove(id: string): Promise<Result<void>>;
  /** Opens the assign dialog in re-link mode for this mapping. */
  relink(mapping: TagMapping): void;
  /** Where the edit/confirm dialogs are mounted (the page root, so they cover the whole screen). */
  dialogRoot: HTMLElement;
}

export interface LibraryPanelHandle {
  /** Reloads mappings and broken-link information. */
  refresh(): Promise<void>;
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
  chips.setAttribute('aria-label', 'Filter');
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
  section.append(title, searchLabel, chips, countLine, status, alert, list);
  root.append(section);

  let snapshot: LibrarySnapshot = { mappings: [], brokenIds: new Set() };
  let filter: LibraryFilter = 'all';

  const showError = (error: TagPlayError): void => {
    alert.hidden = false;
    alert.textContent = messageForError(error);
  };
  const showStatus = (text: string): void => {
    alert.hidden = true;
    status.textContent = text;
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
      paint();
    });
    chipButtons.set(id, chip);
    chips.append(chip);
  }
  search.addEventListener('input', paint);

  // --- dialogs ----------------------------------------------------------------------------------------
  function confirmDelete(mapping: TagMapping): void {
    const overlay = el('div', STYLE.overlay);
    const dialog = el('div', STYLE.dialog);
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    const text = el('p', 'text-lg', T.confirmRemove(mapping.label));
    dialog.setAttribute('aria-label', text.textContent ?? '');
    const yes = el('button', STYLE.buttonDanger, T.removeYes);
    yes.type = 'button';
    const no = el('button', STYLE.buttonSecondary, EDIT_CANCEL);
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
      yes.disabled = true;
      void deps.remove(mapping.id).then((result) => {
        close();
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
    colorSelect.value = mapping.visual?.colorToken ?? '';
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
    form.append(heading, labelField, enabledLabel, iconField, colorField, message, row);
    overlay.append(form);
    deps.dialogRoot.append(overlay);
    labelInput.focus();

    const close = (): void => overlay.remove();
    cancel.addEventListener('click', close);
    overlay.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') close();
    });
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      save.disabled = true;
      // Icon and colour both empty = "automatic" (no stored look).
      const visual: TagVisual | null =
        iconSelect.value === '' && colorSelect.value === ''
          ? null
          : {
              icon: iconSelect.value,
              colorToken: colorSelect.value,
              coverImageRef: mapping.visual?.coverImageRef ?? null,
            };
      void deps
        .edit(mapping.id, { label: labelInput.value, enabled: enabledBox.checked, visual })
        .then((result) => {
          save.disabled = false;
          if (result.ok) {
            close();
            showStatus(T.saved);
          } else {
            message.hidden = false;
            message.textContent = messageForError(result.error);
          }
        });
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
    head.append(el('span', 'text-3xl', mapping.visual?.icon || badge.icon));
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
    item.append(head, actions);
    return item;
  }

  function paint(): void {
    for (const [id, chip] of chipButtons) {
      chip.setAttribute('aria-pressed', String(id === filter));
      chip.classList.toggle('bg-[var(--tp-primary)]', id === filter);
      chip.classList.toggle('text-[var(--tp-on-primary,#fff)]', id === filter);
    }
    const shown = searchLibrary(snapshot.mappings, {
      query: search.value,
      filter,
      brokenIds: snapshot.brokenIds,
    });
    list.replaceChildren(...shown.map(card));
    const total = snapshot.mappings.length;
    if (total === 0) countLine.textContent = T.empty;
    else if (shown.length === 0) countLine.textContent = T.noMatch;
    else countLine.textContent = T.count(shown.length, total);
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
    paint();
  }

  void refresh();
  return { refresh };
}

const EDIT_CANCEL = E.cancel;

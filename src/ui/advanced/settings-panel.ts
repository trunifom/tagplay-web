import type { SettingEntry } from '../../domain/config/catalog';
import type { ConfigStore } from '../../domain/config/config-store';
import { HOST_PATTERN } from '../../domain/config/constraints';
import type { TagPlayError } from '../../domain/errors';
import type { JsonValue } from '../../domain/json';
import { getAtPath } from '../../domain/config/paths';
import { resolveLayout } from '../../domain/config/settings-layout';
import type { ResolvedGroup } from '../../domain/config/settings-layout';
import type { Result } from '../../domain/result';
import { STYLE, el } from '../shared/dom';
import { createDisclosure, createHelpToggle } from '../shared/help';
import type { Disclosure } from '../shared/help';
import { localized } from '../shared/i18n';
import { messageForError } from '../shared/strings';
import { entryText, groupText, optionLabel, unitLabel } from './catalog-texts';
import { SETTINGS_TEXT as T } from './texts';

export interface SettingsPanelDeps {
  store: Pick<
    ConfigStore,
    | 'getSnapshot'
    | 'subscribe'
    | 'setOverride'
    | 'resetOverride'
    | 'resetAll'
    | 'isOverridden'
    | 'getDefault'
    | 'exportProfile'
    | 'importProfile'
  >;
  /** Saves the exported profile (file-saver). */
  save(file: { fileName: string; content: string }): Promise<Result<unknown>>;
  /** Reads a chosen file as text. */
  readFile(file: File): Promise<string>;
  dialogRoot: HTMLElement;
  now?: () => Date;
}

export interface SettingsPanelHandle {
  /** Re-reads every value (also called automatically on config changes). */
  refresh(): void;
}

interface Row {
  entry: SettingEntry;
  read(): void;
  badge: HTMLElement;
  reset: HTMLButtonElement;
  hint: HTMLElement;
  /** The whole row; hidden by the search when it does not match. */
  wrapper: HTMLElement;
  /** Lower-case text the search looks in: label, help, path and group title. */
  searchText: string;
}

/** A group on screen: its section, the rows in it and its two header actions. */
interface GroupView {
  group: ResolvedGroup;
  disclosure: Disclosure;
  rows: Row[];
  reset: HTMLButtonElement;
}

/** Small texts of the panel that SETTINGS_TEXT does not carry. */
const PANEL_TEXT = localized(
  { on: 'an', off: 'aus', cancel: 'Abbrechen' },
  { on: 'on', off: 'off', cancel: 'Cancel' },
);

/** Plain text of a setting value; settings are never objects, so those render as empty text. */
function asText(value: JsonValue | undefined): string {
  if (Array.isArray(value)) return value.map(asText).join(', ');
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return '';
}

/** Human-readable default for the "Standard: …" hint. */
function describeDefault(entry: SettingEntry, value: JsonValue | undefined): string {
  const { control } = entry;
  if (control.kind === 'boolean') return value === true ? PANEL_TEXT.on : PANEL_TEXT.off;
  if (control.kind === 'choice') {
    const match = control.options.find((option) => option.value === value);
    return match === undefined ? asText(value) : optionLabel(entry, match);
  }
  if (control.kind === 'hostList' && asText(value) === '') return T.anyHost;
  const unit = 'unit' in control && control.unit !== undefined ? ` ${unitLabel(control.unit)}` : '';
  return `${asText(value)}${unit}`;
}

/**
 * Settings GUI (tab 4): every setting of the catalogue grouped in the categories of the requirements, with
 * live saving, a "changed" marker for values that differ from the code default, a reset per value, per
 * category and for everything, and profile export/import. The experts' groups are collapsed by default.
 * Invalid input is explained and the control returns to the stored value; nothing invalid reaches the store.
 */
export function renderSettingsPanel(
  root: HTMLElement,
  deps: SettingsPanelDeps,
): SettingsPanelHandle {
  const now = deps.now ?? (() => new Date());
  const section = el('section', STYLE.card);
  section.setAttribute('aria-labelledby', 'settings-title');
  const title = el('h2', 'text-xl font-bold', T.title);
  title.id = 'settings-title';
  const status = el('p', 'text-sm font-medium');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const alert = el('p', STYLE.alert);
  alert.setAttribute('role', 'alert');
  alert.hidden = true;
  // Search over all settings (label, help, path, group): the quickest way to a setting in a long list.
  const searchLabel = el('label', 'flex flex-col gap-1 text-sm font-medium', T.searchLabel);
  const search = el('input', STYLE.field);
  search.type = 'search';
  search.placeholder = T.searchPlaceholder;
  search.autocomplete = 'off';
  searchLabel.append(search);
  const resultLine = el('p', STYLE.subtle);
  resultLine.setAttribute('aria-live', 'polite');
  section.append(
    title,
    el('p', STYLE.subtle, T.intro),
    status,
    alert,
    searchLabel,
    resultLine,
    el('p', STYLE.subtle, T.kidsNote),
  );
  root.append(section);

  const showOk = (text: string): void => {
    alert.hidden = true;
    status.textContent = text;
  };
  const showText = (text: string): void => {
    status.textContent = '';
    alert.hidden = false;
    alert.textContent = text;
  };
  const showError = (error: TagPlayError): void => {
    showText(messageForError(error));
  };

  const rows: Row[] = [];
  const views: GroupView[] = [];

  const valueOf = (path: string): JsonValue | undefined =>
    getAtPath(deps.store.getSnapshot().effective as never, path);

  /** Saves a value, shows the outcome and re-reads every control (so a rejected value snaps back). */
  async function apply(path: string, value: JsonValue): Promise<void> {
    const result = await deps.store.setOverride(path, value);
    if (result.ok) {
      showOk(T.saved);
      refresh();
      return;
    }
    showError(result.error);
    // A control keeps the focus after it was used; without this the refused value would stay shown although the
    // stored value is a different one.
    refresh(document.getElementById(`setting-${path}`) ?? undefined);
  }

  function buildControl(
    entry: SettingEntry,
    hintLine: HTMLElement,
  ): { node: HTMLElement; read: () => void } {
    const { control, path } = entry;
    const id = `setting-${path}`;
    if (control.kind === 'boolean') {
      const box = el('input');
      box.type = 'checkbox';
      box.id = id;
      box.addEventListener('change', () => void apply(path, box.checked));
      return {
        node: box,
        read: () => {
          box.checked = valueOf(path) === true;
        },
      };
    }
    if (control.kind === 'choice') {
      const select = el('select', STYLE.field);
      select.id = id;
      control.options.forEach((option, index) => {
        const node = el('option', '', optionLabel(entry, option));
        node.value = String(index);
        select.append(node);
      });
      select.addEventListener('change', () => {
        const picked = control.options[Number(select.value)];
        if (picked !== undefined) void apply(path, picked.value);
      });
      return {
        node: select,
        read: () => {
          const index = control.options.findIndex((option) => option.value === valueOf(path));
          select.value = String(Math.max(0, index));
        },
      };
    }
    const input = el('input', STYLE.field);
    input.id = id;
    if (control.kind === 'number') {
      input.type = 'number';
      input.min = String(control.min);
      input.max = String(control.max);
      input.step = String(control.step);
      input.inputMode = control.integer ? 'numeric' : 'decimal';
      input.addEventListener('change', () => {
        const number = Number(input.value);
        if (input.value.trim() === '' || !Number.isFinite(number)) {
          showText(T.invalidNumber);
          refresh(input);
          return;
        }
        if (
          number < control.min ||
          number > control.max ||
          (control.integer && !Number.isInteger(number))
        ) {
          showText(T.outOfRange(control.min, control.max));
          refresh(input);
          return;
        }
        void apply(path, number);
      });
      hintLine.textContent = '';
    } else if (control.kind === 'color') {
      input.type = 'color';
      input.addEventListener('change', () => {
        void apply(path, input.value.toUpperCase());
      });
    } else if (control.kind === 'hostList') {
      input.type = 'text';
      input.placeholder = control.example;
      input.autocomplete = 'off';
      input.addEventListener('change', () => {
        const hosts = input.value
          .split(',')
          .map((part) => part.trim().toLowerCase())
          .filter((part) => part !== '');
        if (hosts.some((host) => !new RegExp(HOST_PATTERN).test(host))) {
          showText(T.invalidHosts);
          refresh(input);
          return;
        }
        void apply(path, hosts);
      });
    } else {
      input.type = 'text';
      input.inputMode = 'numeric';
      input.addEventListener('change', () => {
        const parts = input.value
          .split(',')
          .map((part) => part.trim())
          .filter((part) => part !== '');
        const numbers = parts.map(Number);
        if (
          numbers.length === 0 ||
          numbers.some((n) => !Number.isInteger(n) || n < control.min || n > control.max)
        ) {
          showText(`${T.invalidList} ${T.outOfRange(control.min, control.max)}`);
          refresh(input);
          return;
        }
        void apply(path, numbers);
      });
    }
    return {
      node: input,
      read: () => {
        input.value = asText(valueOf(path));
      },
    };
  }

  function buildRow(entry: SettingEntry, groupTitle: string): Row {
    const wrapper = el(
      'div',
      'flex flex-col gap-1 border-t border-[var(--tp-text-secondary)]/20 pt-3',
    );
    const head = el('div', 'flex flex-wrap items-center gap-2');
    const text = entryText(entry);
    const label = el('label', 'font-medium', text.label);
    label.htmlFor = `setting-${entry.path}`;
    const badge = el('span', STYLE.badge, T.changed);
    const reset = el(
      'button',
      'text-sm underline focus-visible:outline focus-visible:outline-2',
      T.reset,
    );
    reset.type = 'button';
    reset.setAttribute('aria-label', `${T.reset}: ${text.label}`);
    reset.addEventListener('click', () => {
      void deps.store.resetOverride(entry.path).then((result) => {
        if (result.ok) showOk(T.resetDone);
        else showError(result.error);
        refresh();
      });
    });
    // The help text is hidden behind a plain (i): the list stays short, the explanation is one tap away.
    const help = createHelpToggle(text.label, text.help);
    head.append(label, badge, reset, help.button);
    const hint = el('p', STYLE.subtle);
    const built = buildControl(entry, hint);
    const isBool = entry.control.kind === 'boolean';
    const controlLine = el('div', isBool ? 'flex items-center gap-3' : 'flex items-center gap-2');
    controlLine.append(built.node);
    if ('unit' in entry.control && entry.control.unit !== undefined) {
      controlLine.append(el('span', STYLE.subtle, unitLabel(entry.control.unit)));
    }
    wrapper.append(head, controlLine, help.panel, hint);
    const row: Row = {
      entry,
      read: built.read,
      badge,
      reset,
      hint,
      wrapper,
      searchText: `${text.label} ${text.help} ${entry.path} ${groupTitle}`.toLowerCase(),
    };
    rows.push(row);
    return row;
  }

  /** One group of the layout as a collapsible section: description, rows and "reset group". */
  function buildGroup(group: ResolvedGroup): GroupView {
    const text = groupText(group);
    const disclosure = createDisclosure(text.title, {
      countText: T.changedCount,
      titleClass: 'text-lg font-semibold',
    });
    disclosure.setSummary(text.description);
    disclosure.setOpen(group.open === true);
    const groupRows = group.entries.map((entry) => buildRow(entry, text.title));
    for (const row of groupRows) disclosure.body.append(row.wrapper);
    const reset = el('button', STYLE.buttonSecondary, T.resetGroup);
    reset.type = 'button';
    reset.setAttribute('aria-label', `${T.resetGroup}: ${text.title}`);
    reset.addEventListener('click', () => {
      void (async () => {
        // Only this group's own entries: neighbours in the same reset area keep their values.
        for (const row of groupRows) {
          if (!deps.store.isOverridden(row.entry.path)) continue;
          const result = await deps.store.resetOverride(row.entry.path);
          if (!result.ok) {
            showError(result.error);
            refresh();
            return;
          }
        }
        showOk(T.resetDone);
        refresh();
      })();
    });
    disclosure.body.append(reset);
    return { group, disclosure, rows: groupRows, reset };
  }

  // Main groups first, the technical ones in one collapsed "for advanced users" area.
  const mainBox = el('div', 'flex flex-col gap-3');
  const expert = createDisclosure(T.expertTitle, { titleClass: 'text-lg font-semibold' });
  expert.setSummary(T.expertSummary);
  for (const group of resolveLayout()) {
    const view = buildGroup(group);
    views.push(view);
    if (group.level === 'expert') expert.body.append(view.disclosure.element);
    else mainBox.append(view.disclosure.element);
  }
  section.append(mainBox);
  if (views.some((view) => view.group.level === 'expert')) section.append(expert.element);

  // --- one group open at a time while browsing ----------------------------------------------------------------
  let searching = false;
  for (const view of views) {
    view.disclosure.element.addEventListener('toggle', () => {
      if (searching || !view.disclosure.isOpen()) return;
      for (const other of views) {
        if (other !== view && other.group.level === view.group.level)
          other.disclosure.setOpen(false);
      }
    });
  }

  // --- search --------------------------------------------------------------------------------------------------
  /** Open state before a search started, so clearing the search brings the screen back. */
  let openBeforeSearch: Map<GroupView, boolean> | null = null;
  let expertOpenBefore = false;
  function applySearch(): void {
    const words = search.value
      .toLowerCase()
      .split(/\s+/)
      .filter((word) => word !== '');
    if (words.length === 0) {
      searching = false;
      for (const row of rows) row.wrapper.hidden = false;
      for (const view of views) {
        view.disclosure.element.hidden = false;
        if (openBeforeSearch !== null) view.disclosure.setOpen(openBeforeSearch.get(view) ?? false);
      }
      if (openBeforeSearch !== null) expert.setOpen(expertOpenBefore);
      openBeforeSearch = null;
      resultLine.textContent = '';
      return;
    }
    if (!searching) {
      openBeforeSearch = new Map(views.map((view) => [view, view.disclosure.isOpen()]));
      expertOpenBefore = expert.isOpen();
    }
    searching = true;
    let found = 0;
    let expertHit = false;
    for (const view of views) {
      let hits = 0;
      for (const row of view.rows) {
        const match = words.every((word) => row.searchText.includes(word));
        row.wrapper.hidden = !match;
        if (match) hits += 1;
      }
      view.disclosure.element.hidden = hits === 0;
      view.disclosure.setOpen(hits > 0);
      found += hits;
      if (hits > 0 && view.group.level === 'expert') expertHit = true;
    }
    expert.setOpen(expertHit);
    resultLine.textContent = found === 0 ? T.noResults(search.value.trim()) : T.resultCount(found);
  }
  search.addEventListener('input', applySearch);

  // --- reset everything ---------------------------------------------------------------------------------
  const resetAll = el('button', STYLE.buttonDanger, T.resetAll);
  resetAll.type = 'button';
  resetAll.addEventListener('click', () => {
    const overlay = el('div', STYLE.overlay);
    const dialog = el('div', STYLE.dialog);
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', T.resetAll);
    const yes = el('button', STYLE.buttonDanger, T.confirmResetAllYes);
    yes.type = 'button';
    const no = el('button', STYLE.buttonSecondary, PANEL_TEXT.cancel);
    no.type = 'button';
    const buttons = el('div', 'flex flex-wrap justify-end gap-2');
    buttons.append(no, yes);
    dialog.append(el('p', 'text-lg', T.confirmResetAll), buttons);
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
      void deps.store.resetAll().then((result) => {
        close();
        if (result.ok) showOk(T.resetDone);
        else showError(result.error);
        refresh();
      });
    });
  });

  // --- profile export / import --------------------------------------------------------------------------
  const profile = el(
    'div',
    'flex flex-col gap-3 rounded-xl border border-[var(--tp-text-secondary)]/30 p-3',
  );
  profile.append(
    el('h3', 'text-lg font-semibold', T.profileTitle),
    el('p', STYLE.subtle, T.profileHint),
  );
  const exportButton = el('button', STYLE.buttonSecondary, T.profileExport);
  exportButton.type = 'button';
  exportButton.addEventListener('click', () => {
    const stamp = now().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    void deps
      .save({
        fileName: `tagplay-settings-${stamp}.json`,
        content: JSON.stringify(deps.store.exportProfile(), null, 2),
      })
      .then((result) => {
        if (result.ok) showOk(T.profileExported);
        else showError(result.error);
      });
  });
  const modeLabel = el('label', 'flex flex-col gap-1 text-sm font-medium');
  const modeSelect = el('select', STYLE.field);
  for (const [value, text] of [
    ['merge', T.profileMerge],
    ['replace', T.profileReplace],
  ] as const) {
    const option = el('option', '', text);
    option.value = value;
    modeSelect.append(option);
  }
  modeLabel.append(T.profileImportMode, modeSelect);
  const importLabel = el('label', 'flex flex-col gap-1 text-sm font-medium');
  const importInput = el('input', STYLE.field);
  importInput.type = 'file';
  importInput.accept = 'application/json,.json';
  importLabel.append(T.profileImport, importInput);
  importInput.addEventListener('change', () => {
    const file = importInput.files?.[0];
    importInput.value = '';
    if (file === undefined) return;
    void (async () => {
      let raw: unknown;
      try {
        raw = JSON.parse(await deps.readFile(file));
      } catch {
        showText(T.profileInvalid);
        return;
      }
      const result = await deps.store.importProfile(
        raw,
        modeSelect.value === 'replace' ? 'replace' : 'merge',
      );
      if (result.ok) showOk(T.profileImported(result.value.applied, result.value.rejected.length));
      else showError(result.error);
      refresh();
    })();
  });
  profile.append(exportButton, modeLabel, importLabel);
  section.append(profile, resetAll);

  // --- live refresh -----------------------------------------------------------------------------------
  /** Re-reads all controls. `rejected` is a field whose input was just refused: it snaps back even if focused. */
  function refresh(rejected?: HTMLElement): void {
    for (const row of rows) {
      const overridden = deps.store.isOverridden(row.entry.path);
      // Do not overwrite what the user is typing right now.
      const control = document.getElementById(`setting-${row.entry.path}`);
      if (control === null || control !== document.activeElement || control === rejected)
        row.read();
      row.badge.hidden = !overridden;
      row.reset.hidden = !overridden;
      row.hint.textContent = overridden
        ? T.defaultValue(describeDefault(row.entry, deps.store.getDefault(row.entry.path)))
        : '';
    }
    for (const view of views) {
      const changed = view.rows.filter((row) => deps.store.isOverridden(row.entry.path)).length;
      view.reset.hidden = changed === 0;
      view.disclosure.setCount(changed);
    }
    resetAll.hidden = !Object.keys(deps.store.getSnapshot().overrides).length;
  }
  deps.store.subscribe(() => {
    refresh();
  });
  refresh();
  return { refresh: () => refresh() };
}

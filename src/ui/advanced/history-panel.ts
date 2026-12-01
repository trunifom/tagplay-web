import type { HistoryEntry, TagMapping } from '../../domain/backup/types';
import type { TagPlayError } from '../../domain/errors';
import type { Result } from '../../domain/result';
import { STYLE, el, formatDateTime, shortTagKey } from '../shared/dom';
import { messageForCode, messageForError } from '../shared/strings';
import { HISTORY_TEXT as T } from './texts';

export interface HistoryPanelDeps {
  list(options: { limit: number; offset: number }): Promise<Result<HistoryEntry[]>>;
  count(): Promise<Result<number>>;
  clear(): Promise<Result<void>>;
  /** Mapping and broken-link information to offer the repair button. */
  findMapping(mappingId: string): Promise<TagMapping | null>;
  isBroken(mappingId: string): boolean;
  relink(mapping: TagMapping): void;
  /** The mapping of a tag key as it is now (a scan from the past may have been assigned since). */
  findByTagKey?: (tagKey: string) => Promise<TagMapping | null>;
  /** Opens the assign dialog for a tag without a mapping. With `findByTagKey` and `reprogram` the row offers it. */
  assign?: (tagKey: string) => void;
  /** Opens the dialog that replaces what an existing tag does. */
  reprogram?: (mapping: TagMapping) => void;
  /** Live setting pwa.history.pageSize. */
  getPageSize(): number;
  dialogRoot: HTMLElement;
}

export interface HistoryPanelHandle {
  /** Reloads the first page. */
  refresh(): Promise<void>;
}

const BADGE_STYLE: Record<HistoryEntry['outcome'], string> = {
  success: 'bg-[var(--tp-success)]/20',
  unknown: 'bg-[var(--tp-warning)]/25',
  error: 'bg-[var(--tp-error)]/20',
};

/**
 * History (tab 3, upper part): chronological scan log with status badges, paging and a 1-tap repair for scans
 * that failed because the media file could not be reached ("Datei neu verknüpfen").
 */
export function renderHistoryPanel(root: HTMLElement, deps: HistoryPanelDeps): HistoryPanelHandle {
  const section = el('section', STYLE.card);
  section.setAttribute('aria-labelledby', 'history-title');
  const title = el('h2', 'text-xl font-bold', T.title);
  title.id = 'history-title';
  const info = el('p', STYLE.subtle);
  info.setAttribute('role', 'status');
  info.setAttribute('aria-live', 'polite');
  const alert = el('p', STYLE.alert);
  alert.setAttribute('role', 'alert');
  alert.hidden = true;
  const list = el('ul', 'flex flex-col gap-2');
  list.setAttribute('aria-label', T.title);
  const more = el('button', STYLE.buttonSecondary, T.more);
  more.type = 'button';
  const clear = el('button', STYLE.buttonDanger, T.clear);
  clear.type = 'button';
  const row = el('div', 'flex flex-wrap gap-2');
  row.append(more, clear);
  section.append(title, info, alert, list, row);
  root.append(section);

  let shown = 0;
  let total = 0;
  let loading = false;
  /** A reload was asked for while a page was loading: it runs afterwards, so no refresh is lost. */
  let reloadQueued = false;
  let running: Promise<void> = Promise.resolve();

  const showError = (error: TagPlayError): void => {
    alert.hidden = false;
    alert.textContent = messageForError(error);
  };

  async function entryRow(entry: HistoryEntry): Promise<HTMLLIElement> {
    const li = el(
      'li',
      'flex flex-col gap-1 rounded-xl border border-[var(--tp-text-secondary)]/30 p-3',
    );
    const head = el('div', 'flex flex-wrap items-center justify-between gap-2');
    head.append(
      el('span', 'font-semibold', entry.labelSnapshot === '' ? T.unknownTag : entry.labelSnapshot),
      el('span', `${STYLE.badge} ${BADGE_STYLE[entry.outcome]}`, T.badges[entry.outcome]),
    );
    const meta = el(
      'p',
      STYLE.subtle,
      `${formatDateTime(entry.scannedAt)} · ${T.sources[entry.triggeredBy]} · ${shortTagKey(entry.tagKey)}`,
    );
    li.append(head, meta);
    if (entry.outcome === 'error' && entry.errorCode !== null) {
      li.append(el('p', 'text-sm text-[var(--tp-error)]', messageForCode(entry.errorCode)));
    }
    if (entry.mappingId !== null && deps.isBroken(entry.mappingId)) {
      const mapping = await deps.findMapping(entry.mappingId);
      if (mapping !== null) {
        const repair = el('button', STYLE.button, `🔗 ${T.relink}`);
        repair.type = 'button';
        repair.addEventListener('click', () => {
          deps.relink(mapping);
        });
        li.append(repair);
      }
    }
    await addProgramButton(li, entry);
    return li;
  }

  /** "Assign" for a tag that has no mapping (any more or yet), "Reassign" for one that has. */
  async function addProgramButton(li: HTMLLIElement, entry: HistoryEntry): Promise<void> {
    if (deps.assign === undefined && deps.reprogram === undefined) return;
    let mapping = entry.mappingId === null ? null : await deps.findMapping(entry.mappingId);
    if (mapping === null && deps.findByTagKey !== undefined) {
      mapping = await deps.findByTagKey(entry.tagKey);
    }
    if (mapping !== null) {
      const known = mapping;
      if (deps.reprogram === undefined) return;
      const reprogram = deps.reprogram;
      const button = el('button', STYLE.buttonSecondary, `🔁 ${T.reprogram}`);
      button.type = 'button';
      button.addEventListener('click', () => {
        reprogram(known);
      });
      li.append(button);
      return;
    }
    if (deps.assign === undefined) return;
    const assign = deps.assign;
    const button = el('button', STYLE.button, `➕ ${T.assign}`);
    button.type = 'button';
    button.addEventListener('click', () => {
      assign(entry.tagKey);
    });
    li.append(button);
  }

  /**
   * Loads the first page again (`reset`) or the next one. While a load is running a second "next page" is dropped
   * (it would load the same page twice), but a reload is remembered and runs afterwards: after "clear history" or a
   * new scan the list must not keep showing the old entries. The returned promise covers the queued reload too.
   */
  function loadPage(reset: boolean): Promise<void> {
    if (loading) {
      if (reset) reloadQueued = true;
      return running;
    }
    loading = true;
    running = (async () => {
      try {
        await loadOnce(reset);
        while (reloadQueued) {
          reloadQueued = false;
          await loadOnce(true);
        }
      } finally {
        loading = false;
      }
    })();
    return running;
  }

  /** Loads and draws one page; errors are shown, never thrown. */
  async function loadOnce(reset: boolean): Promise<void> {
    const offset = reset ? 0 : shown;
    const [page, count] = await Promise.all([
      deps.list({ limit: deps.getPageSize(), offset }),
      deps.count(),
    ]);
    if (!page.ok) {
      showError(page.error);
      return;
    }
    alert.hidden = true;
    total = count.ok ? count.value : offset + page.value.length;
    const rows = await Promise.all(page.value.map(entryRow));
    if (reset) {
      list.replaceChildren(...rows);
      shown = rows.length;
    } else {
      list.append(...rows);
      shown += rows.length;
    }
    info.textContent = total === 0 ? T.empty : T.count(shown, total);
    more.hidden = shown >= total;
    clear.hidden = total === 0;
  }

  more.addEventListener('click', () => {
    void loadPage(false);
  });

  clear.addEventListener('click', () => {
    const overlay = el('div', STYLE.overlay);
    const dialog = el('div', STYLE.dialog);
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', T.confirmClear);
    const yes = el('button', STYLE.buttonDanger, T.clearYes);
    yes.type = 'button';
    const no = el('button', STYLE.buttonSecondary, T.cancel);
    no.type = 'button';
    const buttons = el('div', 'flex flex-wrap justify-end gap-2');
    buttons.append(no, yes);
    dialog.append(el('p', 'text-lg', T.confirmClear), buttons);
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
      void deps.clear().then(async (result) => {
        close();
        if (!result.ok) {
          showError(result.error);
          return;
        }
        await loadPage(true);
        info.textContent = T.cleared;
      });
    });
  });

  void loadPage(true);
  return { refresh: () => loadPage(true) };
}

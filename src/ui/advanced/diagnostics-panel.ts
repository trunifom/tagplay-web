import type { TagPlayError } from '../../domain/errors';
import { inspectTag } from '../../domain/library/inspector';
import type { TagInspection } from '../../domain/library/inspector';
import type { NormalizedTag } from '../../domain/nfc/normalizer';
import type { Result } from '../../domain/result';
import { STYLE, el } from '../shared/dom';
import { messageForError } from '../shared/strings';
import { DIAGNOSTICS_TEXT as D, HELP_TEXT as H, INSPECTOR_TEXT as T } from './texts';

export interface DiagnosticsPanelDeps {
  /** Subscribes to the tags seen by the scan pipeline (any outcome that carries a tag). */
  onTag(listener: (tag: NormalizedTag) => void): () => void;
  /** Live flags: debug.showTagInspector, features.enableDiagnosticLogExport. */
  getFlags(): { showTagInspector: boolean; enableLogExport: boolean };
  log: {
    count(): number;
    exportJson(): string;
    clear(): void;
  };
  /** Saves the log file (file-saver); resolves to an error when saving fails. */
  save(file: { fileName: string; content: string }): Promise<Result<unknown>>;
  now?: () => Date;
}

export interface DiagnosticsPanelHandle {
  /** Re-reads the flags and the log size. */
  refresh(): void;
}

/**
 * Diagnostics (tab 3, lower part): the tag inspector for the last scanned tag, the diagnostic log with export,
 * and the NFC / Tonie quick help. The inspector and the export follow live feature flags.
 */
export function renderDiagnosticsPanel(
  root: HTMLElement,
  deps: DiagnosticsPanelDeps,
): DiagnosticsPanelHandle {
  const now = deps.now ?? (() => new Date());

  // --- inspector --------------------------------------------------------------------------------------
  const inspector = el('section', STYLE.card);
  inspector.setAttribute('aria-labelledby', 'inspector-title');
  const inspectorTitle = el('h2', 'text-xl font-bold', T.title);
  inspectorTitle.id = 'inspector-title';
  const inspectorBody = el('dl', 'grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm');
  const inspectorNote = el('p', STYLE.subtle, T.none);
  inspector.append(inspectorTitle, inspectorNote, inspectorBody);

  function showTag(info: TagInspection): void {
    inspectorNote.textContent = info.isRandomUid ? T.randomNote : T.stable;
    inspectorNote.className = info.isRandomUid
      ? 'text-sm font-medium text-[var(--tp-error)]'
      : STYLE.subtle;
    const rows: Array<[string, string]> = [
      ['Tag', info.tagKey],
      [T.uid, info.uidMsb],
      [T.uidLsb, info.uidLsb],
      [T.length, T.bytes(info.byteLength)],
      [T.tech, info.techHint],
      [T.random, info.isRandomUid ? T.yes : T.no],
    ];
    inspectorBody.replaceChildren();
    for (const [name, value] of rows) {
      inspectorBody.append(el('dt', 'font-semibold', name), el('dd', 'break-all font-mono', value));
    }
  }
  deps.onTag((tag) => {
    showTag(inspectTag(tag));
  });

  // --- diagnostic log -----------------------------------------------------------------------------------
  const log = el('section', STYLE.card);
  log.setAttribute('aria-labelledby', 'log-title');
  const logTitle = el('h2', 'text-xl font-bold', D.title);
  logTitle.id = 'log-title';
  const logCount = el('p', STYLE.subtle);
  const logStatus = el('p', 'text-sm font-medium');
  logStatus.setAttribute('role', 'status');
  logStatus.setAttribute('aria-live', 'polite');
  const logAlert = el('p', STYLE.alert);
  logAlert.setAttribute('role', 'alert');
  logAlert.hidden = true;
  const exportButton = el('button', STYLE.button, D.export);
  exportButton.type = 'button';
  const clearButton = el('button', STYLE.buttonSecondary, D.clear);
  clearButton.type = 'button';
  const logRow = el('div', 'flex flex-wrap gap-2');
  logRow.append(exportButton, clearButton);
  log.append(logTitle, el('p', STYLE.subtle, D.privacy), logCount, logStatus, logAlert, logRow);

  const showFailure = (error: TagPlayError): void => {
    logAlert.hidden = false;
    logAlert.textContent = messageForError(error);
  };
  exportButton.addEventListener('click', () => {
    void deps
      .save({
        fileName: `tagplay-log-${now().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`,
        content: deps.log.exportJson(),
      })
      .then((result) => {
        if (result.ok) {
          logAlert.hidden = true;
          logStatus.textContent = D.exported;
        } else {
          logStatus.textContent = '';
          showFailure(result.error);
        }
      });
  });
  clearButton.addEventListener('click', () => {
    deps.log.clear();
    logStatus.textContent = D.cleared;
    refresh();
  });

  // --- help -------------------------------------------------------------------------------------------
  const help = el('section', STYLE.card);
  help.setAttribute('aria-labelledby', 'help-title');
  const helpTitle = el('h2', 'text-xl font-bold', H.title);
  helpTitle.id = 'help-title';
  help.append(helpTitle);
  for (const item of H.sections) {
    const details = el('details', 'rounded-xl border border-[var(--tp-text-secondary)]/30 p-3');
    details.append(
      el('summary', 'cursor-pointer font-semibold', item.title),
      el('p', 'mt-2 text-sm', item.body),
    );
    help.append(details);
  }

  root.append(inspector, log, help);

  function refresh(): void {
    const flags = deps.getFlags();
    inspector.hidden = !flags.showTagInspector;
    exportButton.hidden = !flags.enableLogExport;
    logCount.textContent = flags.enableLogExport ? D.entries(deps.log.count()) : D.disabled;
  }
  refresh();
  return { refresh };
}

import type { SaveOutcome } from '../../adapters/file-saver';
import type { BackupFile, ImportPreview, UndoInfo } from '../../storage/backup-service';
import type { ImportReport } from '../../domain/backup/types';
import type { BackupImportMode } from '../../domain/config/types';
import { createError } from '../../domain/errors';
import type { TagPlayError } from '../../domain/errors';
import type { Result } from '../../domain/result';
import type { PersistenceStatus, StorageUsage } from '../../storage/storage-health';
import { getLanguage } from './i18n';
import { BACKUP_TEXT as T, messageForError } from './strings';

/** What the panel needs from the rest of the app (all injectable, so the panel is unit-testable). */
const BYTES_PER_MB = 1024 * 1024;

export interface BackupPanelDeps {
  backup: {
    exportFile(): Promise<Result<BackupFile>>;
    previewImport(text: string, mode: BackupImportMode): Promise<Result<ImportPreview>>;
    importBackup(text: string, mode: BackupImportMode): Promise<Result<ImportReport>>;
    /** Summary of the last import that can be undone (omit to hide the undo block). */
    undoInfo?(): Promise<Result<UndoInfo | null>>;
    undoLastImport?(): Promise<Result<UndoInfo>>;
  };
  health: {
    getUsage(): Promise<Result<StorageUsage>>;
    ensurePersistence(): Promise<Result<PersistenceStatus>>;
    requestPersistence(): Promise<Result<PersistenceStatus>>;
  };
  save(file: BackupFile): Promise<Result<SaveOutcome>>;
  /** Live settings (pwa.backup.*). */
  getSettings(): {
    defaultImportMode: BackupImportMode;
    confirmDestructiveImport: boolean;
    /** pwa.backup.maxImportFileMb: larger files are refused before they are read into memory. */
    maxImportFileMb: number;
  };
  /** Reads the chosen file as text; may reject (reported as a friendly message). */
  readFile(file: File): Promise<string>;
  /** Called after a successful import so other views can reload their data. */
  onChanged?: () => void;
  /** Called after a backup file was really saved (not after a cancelled save dialog). */
  onExported?: () => void;
}

export interface BackupPanelController {
  /** Re-reads storage usage and persistence state. */
  refresh(): Promise<void>;
}

const MODES: readonly BackupImportMode[] = ['merge', 'overwrite', 'replace'];
const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;
const BYTES_PER_STEP = 1024;

/** 1536 -> "1.5 KB". Uses one decimal from KB upwards. */
export function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= BYTES_PER_STEP && unit < BYTE_UNITS.length - 1) {
    value /= BYTES_PER_STEP;
    unit += 1;
  }
  return `${unit === 0 ? value : value.toFixed(1)} ${BYTE_UNITS[unit]}`;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== '') node.textContent = text;
  return node;
}

const CARD = 'rounded-2xl bg-[var(--tp-surface)] p-5 shadow-sm flex flex-col gap-4';
const BUTTON =
  'min-h-[var(--tp-touch-target-advanced,48px)] rounded-xl bg-[var(--tp-primary)] px-5 font-semibold text-[var(--tp-on-primary,#fff)] ' +
  'disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const BUTTON_SECONDARY =
  'min-h-[var(--tp-touch-target-advanced,48px)] rounded-xl border border-current px-5 font-semibold ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const SUBTLE = 'text-sm text-[var(--tp-text-secondary)]';

/**
 * Renders the "Data & Backup" card: storage usage with persistence state, backup export and a guided
 * import (file -> preview of the changes -> choose mode -> optional confirmation -> import).
 * Only textContent is used (no innerHTML), errors are shown as friendly German messages.
 */
export function renderBackupPanel(root: HTMLElement, deps: BackupPanelDeps): BackupPanelController {
  const section = el('section', CARD);
  section.setAttribute('aria-labelledby', 'backup-title');
  const title = el('h2', 'text-xl font-bold', T.title);
  title.id = 'backup-title';

  // Live regions: polite status for successes, assertive alert for errors.
  const status = el('p', 'text-sm font-medium');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const alert = el(
    'p',
    'rounded-lg border border-[var(--tp-error)] p-3 text-sm text-[var(--tp-error)]',
  );
  alert.setAttribute('role', 'alert');
  alert.hidden = true;

  const showStatus = (text: string): void => {
    alert.hidden = true;
    alert.textContent = '';
    status.textContent = text;
  };
  const showError = (error: TagPlayError): void => {
    status.textContent = '';
    alert.textContent = messageForError(error);
    alert.hidden = false;
  };

  // --- storage block -------------------------------------------------------------------------
  const storageBlock = el('div', 'flex flex-col gap-2');
  const meter = el('progress', 'h-3 w-full');
  meter.max = 100;
  meter.setAttribute('aria-label', T.storageTitle);
  const usageText = el('p', SUBTLE);
  const warnText = el('p', 'text-sm font-semibold text-[var(--tp-warning)]');
  warnText.hidden = true;
  const persistText = el('p', SUBTLE);
  const persistButton = el('button', BUTTON_SECONDARY, T.persistButton);
  persistButton.type = 'button';
  persistButton.hidden = true;
  storageBlock.append(
    el('h3', 'font-semibold', T.storageTitle),
    meter,
    usageText,
    warnText,
    persistText,
    persistButton,
  );

  // --- export block --------------------------------------------------------------------------
  const exportBlock = el('div', 'flex flex-col gap-2');
  const exportButton = el('button', BUTTON, T.exportButton);
  exportButton.type = 'button';
  exportBlock.append(
    el('h3', 'font-semibold', T.exportTitle),
    el('p', SUBTLE, T.exportHint),
    exportButton,
  );

  // --- import block --------------------------------------------------------------------------
  const importBlock = el('div', 'flex flex-col gap-2');
  const fileInput = el('input', 'block w-full text-sm');
  fileInput.type = 'file';
  fileInput.accept = 'application/json,.json';
  fileInput.id = 'backup-file';
  const fileLabel = el('label', 'sr-only', T.importFileLabel);
  fileLabel.htmlFor = fileInput.id;
  const dialog = el('div', 'flex flex-col gap-3 rounded-xl border border-current p-4');
  dialog.setAttribute('role', 'group');
  dialog.setAttribute('aria-label', T.previewTitle);
  dialog.hidden = true;
  importBlock.append(
    el('h3', 'font-semibold', T.importTitle),
    el('p', SUBTLE, T.importHint),
    fileLabel,
    fileInput,
    dialog,
  );

  // --- undo block (only visible while a safety copy of the last import exists) ---------------------
  const undoBlock = el('div', 'flex flex-col gap-2 rounded-xl border border-current p-4');
  undoBlock.hidden = true;
  undoBlock.setAttribute('role', 'group');
  undoBlock.setAttribute('aria-label', T.undoTitle);
  const undoText = el('p', SUBTLE);
  const undoWarning = el('p', 'text-sm font-semibold', T.undoWarning);
  const undoButton = el('button', BUTTON_SECONDARY, T.undoButton);
  undoButton.type = 'button';
  const undoConfirm = el('button', BUTTON, T.undoConfirm);
  undoConfirm.type = 'button';
  const undoCancel = el('button', BUTTON_SECONDARY, T.cancelButton);
  undoCancel.type = 'button';
  const undoRow = el('div', 'flex flex-wrap gap-3');
  undoRow.hidden = true;
  undoRow.append(undoConfirm, undoCancel);
  undoBlock.append(
    el('h3', 'font-semibold', T.undoTitle),
    undoText,
    undoWarning,
    undoButton,
    undoRow,
  );

  section.append(title, status, alert, storageBlock, exportBlock, importBlock);
  if (deps.backup.undoInfo !== undefined) section.append(undoBlock);
  root.append(section);

  // --- behaviour -----------------------------------------------------------------------------
  let pendingText: string | null = null;
  let mode: BackupImportMode = deps.getSettings().defaultImportMode;

  async function refresh(): Promise<void> {
    const usage = await deps.health.getUsage();
    if (usage.ok && usage.value.supported) {
      const { usageBytes, quotaBytes, percentUsed, warn } = usage.value;
      meter.value = Math.min(100, percentUsed);
      usageText.textContent = T.storageUsed(
        formatBytes(usageBytes),
        formatBytes(quotaBytes),
        percentUsed.toFixed(1),
      );
      warnText.textContent = warn ? T.storageWarn : '';
      warnText.hidden = !warn;
    } else {
      meter.value = 0;
      usageText.textContent = T.storageUnknown;
      warnText.hidden = true;
      if (!usage.ok) showError(usage.error);
    }
    const persistence = await deps.health.ensurePersistence();
    if (persistence.ok && persistence.value.supported) {
      persistText.textContent = persistence.value.persisted ? T.persistedYes : T.persistedNo;
      persistButton.hidden = persistence.value.persisted;
    } else {
      persistText.textContent = T.persistedUnsupported;
      persistButton.hidden = true;
    }
  }

  /** Shows or hides the undo block depending on whether a safety copy of the last import exists. */
  async function refreshUndo(): Promise<void> {
    if (deps.backup.undoInfo === undefined) return;
    const info = await deps.backup.undoInfo();
    if (!info.ok || info.value === null) {
      undoBlock.hidden = true;
      return;
    }
    const when = new Date(info.value.createdAt).toLocaleString(
      getLanguage() === 'en' ? 'en-US' : 'de-CH',
    );
    undoText.textContent = T.undoInfo(when, info.value.mappings, info.value.history);
    undoRow.hidden = true;
    undoButton.hidden = false;
    undoBlock.hidden = false;
  }

  undoButton.addEventListener('click', () => {
    undoButton.hidden = true;
    undoRow.hidden = false;
    undoCancel.focus();
  });
  undoCancel.addEventListener('click', () => {
    undoRow.hidden = true;
    undoButton.hidden = false;
  });
  undoConfirm.addEventListener('click', () => {
    void (async () => {
      if (deps.backup.undoLastImport === undefined) return;
      undoConfirm.disabled = true;
      const result = await deps.backup.undoLastImport();
      undoConfirm.disabled = false;
      if (!result.ok) {
        showError(result.error);
        return;
      }
      showStatus(T.undoDone);
      deps.onChanged?.();
      await refreshUndo();
      await refresh();
    })();
  });

  /** True while an import runs: the dialog must not be rebuilt, cancelled or started a second time meanwhile. */
  let importing = false;
  /** Numbers the preview requests; a late answer for an older mode must not overwrite the newer one. */
  let previewSeq = 0;

  function closeDialog(): void {
    pendingText = null;
    dialog.hidden = true;
    dialog.replaceChildren();
    fileInput.value = '';
  }

  async function renderPreview(): Promise<void> {
    if (pendingText === null) return;
    previewSeq += 1;
    const seq = previewSeq;
    const preview = await deps.backup.previewImport(pendingText, mode);
    if (seq !== previewSeq || pendingText === null) return; // a newer request or the dialog is gone
    if (!preview.ok) {
      closeDialog();
      showError(preview.error);
      return;
    }
    const { counts, destructive } = preview.value;
    const settings = deps.getSettings();
    const needsConfirm = destructive && settings.confirmDestructiveImport;

    const modeGroup = el('fieldset', 'flex flex-col gap-2');
    for (const option of MODES) {
      const label = el('label', 'flex cursor-pointer items-start gap-2');
      const radio = el('input');
      radio.type = 'radio';
      radio.name = 'import-mode';
      radio.value = option;
      radio.checked = option === mode;
      radio.addEventListener('change', () => {
        if (importing) return;
        mode = option;
        void renderPreview();
      });
      const [name, description] = T.importModes[option];
      const text = el('span');
      text.append(el('span', 'font-semibold', name), el('span', `block ${SUBTLE}`, description));
      label.append(radio, text);
      modeGroup.append(label);
    }

    const summary = el('ul', 'list-disc pl-5 text-sm');
    const lines = [
      T.previewAdded(counts.mappingsAdded),
      T.previewUpdated(counts.mappingsUpdated),
      T.previewSkipped(counts.mappingsSkipped),
      ...(counts.mappingsRemoved > 0 ? [T.previewRemoved(counts.mappingsRemoved)] : []),
      T.previewHistory(counts.historyAdded),
      T.previewSettings(preview.value.incomingSettings),
    ];
    for (const line of lines) summary.append(el('li', '', line));

    const confirmButton = el('button', BUTTON, T.confirmButton);
    confirmButton.type = 'button';
    confirmButton.disabled = needsConfirm;
    const cancelButton = el('button', BUTTON_SECONDARY, T.cancelButton);
    cancelButton.type = 'button';
    cancelButton.addEventListener('click', () => {
      if (importing) return; // a running import cannot be cancelled any more
      closeDialog();
      showStatus(T.importCancelled);
    });
    confirmButton.addEventListener('click', () => {
      void runImport(confirmButton);
    });

    const actions = el('div', 'flex flex-wrap gap-3');
    actions.append(confirmButton, cancelButton);
    dialog.replaceChildren(el('h4', 'font-semibold', T.previewTitle), modeGroup, summary);
    if (needsConfirm) {
      const confirmLabel = el(
        'label',
        'flex cursor-pointer items-center gap-2 text-sm font-semibold',
      );
      const confirmBox = el('input');
      confirmBox.type = 'checkbox';
      confirmBox.addEventListener('change', () => {
        confirmButton.disabled = !confirmBox.checked;
      });
      confirmLabel.append(confirmBox, el('span', '', T.destructiveConfirm));
      dialog.append(confirmLabel);
    }
    dialog.append(actions);
    dialog.hidden = false;
  }

  async function runImport(trigger: HTMLButtonElement): Promise<void> {
    if (pendingText === null || importing) return;
    importing = true;
    trigger.disabled = true;
    let result;
    try {
      result = await deps.backup.importBackup(pendingText, mode);
    } finally {
      importing = false;
    }
    if (!result.ok) {
      trigger.disabled = false;
      showError(result.error);
      return;
    }
    closeDialog();
    const rejected = result.value.settingsRejected.length;
    const base =
      rejected > 0 ? `${T.importDone} ${T.importDoneSettingsRejected(rejected)}` : T.importDone;
    // Only mention the undo when this panel offers it at all.
    const undoNote =
      deps.backup.undoInfo === undefined
        ? ''
        : ` ${result.value.undoAvailable ? T.undoKept : T.undoSkipped}`;
    showStatus(`${base}${undoNote}`);
    deps.onChanged?.();
    await refreshUndo();
    await refresh();
  }

  exportButton.addEventListener('click', () => {
    void (async () => {
      exportButton.disabled = true;
      try {
        const file = await deps.backup.exportFile();
        if (!file.ok) return showError(file.error);
        const saved = await deps.save(file.value);
        if (!saved.ok) return showError(saved.error);
        showStatus(saved.value === 'saved' ? T.exportDone(file.value.fileName) : T.exportCancelled);
        if (saved.value === 'saved') deps.onExported?.();
      } finally {
        exportButton.disabled = false;
      }
    })();
  });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file === undefined || importing) return;
    void (async () => {
      // Check the size first: file.text() would load the whole file into memory before any limit applies.
      if (file.size > deps.getSettings().maxImportFileMb * BYTES_PER_MB) {
        closeDialog();
        showError(createError('ERR_BACKUP_TOO_LARGE', 'file exceeds pwa.backup.maxImportFileMb'));
        return;
      }
      try {
        pendingText = await deps.readFile(file);
      } catch {
        // Reading a local file can fail (permissions, file removed): tell the user instead of failing silently.
        closeDialog();
        showStatus(T.readFailed);
        return;
      }
      mode = deps.getSettings().defaultImportMode;
      await renderPreview();
    })();
  });

  persistButton.addEventListener('click', () => {
    void (async () => {
      const result = await deps.health.requestPersistence();
      if (!result.ok) showError(result.error);
      await refresh();
    })();
  });

  void refresh();
  void refreshUndo();
  return { refresh };
}

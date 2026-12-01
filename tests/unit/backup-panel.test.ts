// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderBackupPanel, formatBytes } from '../../src/ui/shared/backup-panel';
import type { BackupPanelDeps } from '../../src/ui/shared/backup-panel';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import type { ImportPreview } from '../../src/storage/backup-service';
import type { BackupImportMode } from '../../src/domain/config/types';
import type { ImportReport } from '../../src/domain/backup/types';

/** Lets pending promise chains (the panel's async handlers) run to completion. */
const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

const preview = (overrides: Partial<ImportPreview> = {}): ImportPreview => ({
  mode: 'merge',
  sourcePlatform: 'pwa',
  exportedAt: '2026-11-30T09:00:00Z',
  incomingMappings: 3,
  incomingHistory: 2,
  incomingSettings: 4,
  localMappings: 1,
  localHistory: 1,
  counts: {
    mappingsAdded: 2,
    mappingsUpdated: 1,
    mappingsSkipped: 0,
    mappingsRemoved: 0,
    historyAdded: 2,
  },
  destructive: false,
  ...overrides,
});

const report = (overrides: Partial<ImportReport> = {}): ImportReport => ({
  mode: 'merge',
  mappingsAdded: 2,
  mappingsUpdated: 1,
  mappingsSkipped: 0,
  mappingsRemoved: 0,
  historyAdded: 2,
  settingsApplied: 4,
  coversApplied: 0,
  undoAvailable: false,
  settingsRejected: [],
  ...overrides,
});

interface Harness {
  root: HTMLElement;
  deps: BackupPanelDeps;
  settings: {
    defaultImportMode: BackupImportMode;
    confirmDestructiveImport: boolean;
    maxImportFileMb: number;
  };
  q: <T extends HTMLElement>(selector: string) => T;
  chooseFile: (name?: string) => Promise<void>;
}

function mount(overrides: Partial<BackupPanelDeps> = {}): Harness {
  const settings = {
    defaultImportMode: 'merge' as BackupImportMode,
    confirmDestructiveImport: true,
    maxImportFileMb: 10,
  };
  const deps: BackupPanelDeps = {
    backup: {
      exportFile: vi.fn(async () => ok({ fileName: 'tagplay-backup-1.json', content: '{}' })),
      previewImport: vi.fn(async (_text: string, mode: BackupImportMode) =>
        ok(preview({ mode, destructive: mode === 'replace' })),
      ),
      importBackup: vi.fn(async () => ok(report())),
    },
    health: {
      getUsage: vi.fn(async () =>
        ok({
          supported: true,
          usageBytes: 5 * 1024 * 1024,
          quotaBytes: 1024 * 1024 * 1024,
          percentUsed: 0.5,
          warn: false,
        }),
      ),
      ensurePersistence: vi.fn(async () =>
        ok({ supported: true, persisted: true, requested: false }),
      ),
      requestPersistence: vi.fn(async () =>
        ok({ supported: true, persisted: true, requested: true }),
      ),
    },
    save: vi.fn(async () => ok('saved' as const)),
    getSettings: () => settings,
    readFile: vi.fn(async () => '{"file":"content"}'),
    onChanged: vi.fn(),
    ...overrides,
  };
  const root = document.createElement('div');
  document.body.append(root);
  renderBackupPanel(root, deps);
  const q = <T extends HTMLElement>(selector: string): T => {
    const node = root.querySelector<T>(selector);
    if (node === null) throw new Error(`missing element: ${selector}`);
    return node;
  };
  const chooseFile = async (name = 'backup.json'): Promise<void> => {
    const input = q<HTMLInputElement>('input[type="file"]');
    Object.defineProperty(input, 'files', { value: [new File(['x'], name)], configurable: true });
    input.dispatchEvent(new Event('change'));
    await flush();
  };
  return { root, deps, settings, q, chooseFile };
}

const buttonByText = (root: HTMLElement, text: string): HTMLButtonElement => {
  const button = [...root.querySelectorAll('button')].find((b) => b.textContent === text);
  if (button === undefined) throw new Error(`no button "${text}"`);
  return button;
};

beforeEach(() => {
  document.body.replaceChildren();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('formatBytes', () => {
  it('formats with units and one decimal from KB upwards', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatBytes(3 * 1024 ** 3)).toBe('3.0 GB');
    expect(formatBytes(1024 ** 5)).toBe('1024.0 TB');
  });
});

describe('storage block', () => {
  it('shows usage, a progress bar and the persistence state', async () => {
    const h = mount();
    await flush();
    expect(h.root.textContent).toContain('5.0 MB von 1.0 GB belegt (0.5 %)');
    expect(h.q<HTMLProgressElement>('progress').value).toBe(0.5);
    expect(h.root.textContent).toContain('Dauerhaft gesichert');
    expect(buttonByText(h.root, 'Dauerhaften Speicher anfordern').hidden).toBe(true);
  });

  it('warns when the quota threshold is reached', async () => {
    const h = mount({
      health: {
        getUsage: vi.fn(async () =>
          ok({ supported: true, usageBytes: 90, quotaBytes: 100, percentUsed: 90, warn: true }),
        ),
        ensurePersistence: vi.fn(async () =>
          ok({ supported: true, persisted: false, requested: false }),
        ),
        requestPersistence: vi.fn(async () =>
          ok({ supported: true, persisted: true, requested: true }),
        ),
      },
    });
    await flush();
    expect(h.root.textContent).toContain('Der Speicher wird knapp');
    expect(h.root.textContent).toContain('Nicht dauerhaft gesichert');
  });

  it('offers the persistence button when not persisted and asks the browser on click', async () => {
    const ensure = vi
      .fn()
      .mockResolvedValueOnce(ok({ supported: true, persisted: false, requested: false }))
      .mockResolvedValue(ok({ supported: true, persisted: true, requested: false }));
    const h = mount({
      health: {
        getUsage: vi.fn(async () =>
          ok({ supported: true, usageBytes: 1, quotaBytes: 100, percentUsed: 1, warn: false }),
        ),
        ensurePersistence: ensure,
        requestPersistence: vi.fn(async () =>
          ok({ supported: true, persisted: true, requested: true }),
        ),
      },
    });
    await flush();
    const button = buttonByText(h.root, 'Dauerhaften Speicher anfordern');
    expect(button.hidden).toBe(false);
    button.click();
    await flush();
    expect(h.deps.health.requestPersistence).toHaveBeenCalledOnce();
    expect(button.hidden).toBe(true);
  });

  it('shows an alert when requesting persistence fails', async () => {
    const h = mount({
      health: {
        getUsage: vi.fn(async () =>
          ok({ supported: true, usageBytes: 1, quotaBytes: 100, percentUsed: 1, warn: false }),
        ),
        ensurePersistence: vi.fn(async () =>
          ok({ supported: true, persisted: false, requested: false }),
        ),
        requestPersistence: vi.fn(async () => err(createError('ERR_STORAGE_UNAVAILABLE'))),
      },
    });
    await flush();
    buttonByText(h.root, 'Dauerhaften Speicher anfordern').click();
    await flush();
    expect(h.q('[role="alert"]').textContent).toContain('lokale Speicher');
  });

  it('degrades gracefully when the browser reports nothing', async () => {
    const h = mount({
      health: {
        getUsage: vi.fn(async () =>
          ok({ supported: false, usageBytes: 0, quotaBytes: 0, percentUsed: 0, warn: false }),
        ),
        ensurePersistence: vi.fn(async () =>
          ok({ supported: false, persisted: false, requested: false }),
        ),
        requestPersistence: vi.fn(),
      },
    });
    await flush();
    expect(h.root.textContent).toContain('keine Speicherauslastung');
    expect(h.root.textContent).toContain('nicht unterstützt');
  });

  it('shows an alert when the usage lookup fails', async () => {
    const h = mount({
      health: {
        getUsage: vi.fn(async () => err(createError('ERR_STORAGE_QUOTA_EXCEEDED'))),
        ensurePersistence: vi.fn(async () =>
          ok({ supported: false, persisted: false, requested: false }),
        ),
        requestPersistence: vi.fn(),
      },
    });
    await flush();
    expect(h.q('[role="alert"]').hidden).toBe(false);
  });
});

describe('export', () => {
  it('exports, saves and confirms with the file name', async () => {
    const h = mount();
    buttonByText(h.root, 'Backup exportieren').click();
    await flush();
    expect(h.deps.save).toHaveBeenCalledWith({ fileName: 'tagplay-backup-1.json', content: '{}' });
    expect(h.q('[role="status"]').textContent).toBe('Backup gespeichert: tagplay-backup-1.json');
    expect(buttonByText(h.root, 'Backup exportieren').disabled).toBe(false);
  });

  it('reports a cancelled save dialog', async () => {
    const h = mount({ save: vi.fn(async () => ok('cancelled' as const)) });
    buttonByText(h.root, 'Backup exportieren').click();
    await flush();
    expect(h.q('[role="status"]').textContent).toBe('Speichern abgebrochen.');
  });

  it('shows a friendly alert when the export fails and re-enables the button', async () => {
    const h = mount();
    h.deps.backup.exportFile = vi.fn(async () => err(createError('ERR_STORAGE_UNAVAILABLE')));
    buttonByText(h.root, 'Backup exportieren').click();
    await flush();
    expect(h.q('[role="alert"]').textContent).toContain('lokale Speicher');
    expect(h.deps.save).not.toHaveBeenCalled();
    expect(buttonByText(h.root, 'Backup exportieren').disabled).toBe(false);
  });

  it('tells the app when a backup was really saved, but not after a cancelled dialog', async () => {
    const onExported = vi.fn();
    const h = mount({ onExported });
    buttonByText(h.root, 'Backup exportieren').click();
    await flush();
    expect(onExported).toHaveBeenCalledTimes(1);
    h.deps.save = vi.fn(async () => ok('cancelled' as const));
    buttonByText(h.root, 'Backup exportieren').click();
    await flush();
    expect(onExported).toHaveBeenCalledTimes(1);
  });

  it('shows a friendly alert when saving fails', async () => {
    const h = mount({ save: vi.fn(async () => err(createError('ERR_STORAGE_QUOTA_EXCEEDED'))) });
    buttonByText(h.root, 'Backup exportieren').click();
    await flush();
    expect(h.q('[role="alert"]').textContent).toContain('Speicher ist voll');
  });
});

describe('import flow', () => {
  it('refuses a file above the size limit before reading it', async () => {
    const h = mount();
    h.settings.maxImportFileMb = 0; // every non-empty file is too large
    await h.chooseFile();
    expect(h.deps.readFile).not.toHaveBeenCalled();
    expect(h.q('[role="alert"]').textContent).toContain('zu groß');
  });

  it('previews the changes after choosing a file, using the default mode from the settings', async () => {
    const h = mount();
    h.settings.defaultImportMode = 'overwrite';
    await h.chooseFile();
    expect(h.deps.readFile).toHaveBeenCalled();
    expect(h.deps.backup.previewImport).toHaveBeenCalledWith('{"file":"content"}', 'overwrite');
    expect(h.q<HTMLInputElement>('input[value="overwrite"]').checked).toBe(true);
    const group = h.q('[role="group"]');
    expect(group.hidden).toBe(false);
    expect(group.textContent).toContain('2 Zuordnung(en) werden hinzugefügt');
    expect(group.textContent).toContain('1 Zuordnung(en) werden aktualisiert');
    expect(group.textContent).toContain('4 Einstellung(en) im Backup');
    expect(group.textContent).not.toContain('gelöscht'); // nothing is removed in this mode
  });

  it('re-computes the preview when another mode is selected', async () => {
    const h = mount();
    await h.chooseFile();
    h.q<HTMLInputElement>('input[value="replace"]').click();
    await flush();
    expect(h.deps.backup.previewImport).toHaveBeenLastCalledWith('{"file":"content"}', 'replace');
  });

  it('imports with the chosen mode, reports success, notifies the app and refreshes storage', async () => {
    const h = mount();
    await h.chooseFile();
    buttonByText(h.root, 'Jetzt importieren').click();
    await flush();
    expect(h.deps.backup.importBackup).toHaveBeenCalledWith('{"file":"content"}', 'merge');
    expect(h.q('[role="status"]').textContent).toBe('Import abgeschlossen.');
    expect(h.q('[role="group"]').hidden).toBe(true);
    expect(h.deps.onChanged).toHaveBeenCalledOnce();
    expect(h.deps.health.getUsage).toHaveBeenCalledTimes(2); // initial + after import
  });

  it('a running import cannot be started again, cancelled or changed to another mode', async () => {
    let finish: (value: ReturnType<typeof ok<ReturnType<typeof report>>>) => void = () => undefined;
    const importBackup = vi.fn(
      () =>
        new Promise<ReturnType<typeof ok<ReturnType<typeof report>>>>((resolve) => {
          finish = resolve;
        }),
    );
    const h = mount({
      backup: {
        exportFile: vi.fn(),
        previewImport: vi.fn(async (_text: string, mode: BackupImportMode) =>
          ok(preview({ mode, destructive: false })),
        ),
        importBackup,
      } as unknown as BackupPanelDeps['backup'],
    });
    await h.chooseFile();
    buttonByText(h.root, 'Jetzt importieren').click();
    const previews = vi.mocked(h.deps.backup.previewImport).mock.calls.length;
    h.q<HTMLInputElement>('input[value="replace"]').click(); // mode change while importing
    buttonByText(h.root, 'Abbrechen').click(); // cancel while importing
    await flush();
    expect(vi.mocked(h.deps.backup.previewImport).mock.calls.length).toBe(previews);
    expect(h.q('[role="group"]').hidden).toBe(false); // the dialog stays
    expect(importBackup).toHaveBeenCalledTimes(1);
    finish(ok(report()));
    await flush();
    expect(h.q('[role="status"]').textContent).toBe('Import abgeschlossen.');
    expect(importBackup).toHaveBeenCalledTimes(1);
  });

  it('a late preview for an older mode does not overwrite the newer one', async () => {
    const answers: Array<() => void> = [];
    const previewImport = vi.fn(
      (_text: string, mode: BackupImportMode) =>
        new Promise<ReturnType<typeof ok<ReturnType<typeof preview>>>>((resolve) => {
          answers.push(() => {
            resolve(ok(preview({ mode, destructive: mode === 'replace' })));
          });
        }),
    );
    const h = mount({
      backup: {
        exportFile: vi.fn(),
        previewImport,
        importBackup: vi.fn(),
      } as unknown as BackupPanelDeps['backup'],
    });
    const choose = h.chooseFile();
    await flush();
    answers.shift()?.(); // first preview (default mode) answers
    await choose;
    await flush();
    h.q<HTMLInputElement>('input[value="replace"]').click(); // preview for "replace" is slow ...
    h.q<HTMLInputElement>('input[value="overwrite"]').click(); // ... and the user already picked another mode
    await flush();
    answers[1]?.(); // the newer request answers first
    await flush();
    answers[0]?.(); // the older one arrives late
    await flush();
    expect(h.q<HTMLInputElement>('input[value="overwrite"]').checked).toBe(true);
    expect(h.q<HTMLInputElement>('input[value="replace"]').checked).toBe(false);
  });

  it('mentions settings that were ignored because they were invalid', async () => {
    const h = mount({
      backup: {
        exportFile: vi.fn(),
        previewImport: vi.fn(async () => ok(preview())),
        importBackup: vi.fn(async () =>
          ok(report({ settingsRejected: [createError('ERR_CONFIG_VALUE_OUT_OF_RANGE')] })),
        ),
      },
    });
    await h.chooseFile();
    buttonByText(h.root, 'Jetzt importieren').click();
    await flush();
    expect(h.q('[role="status"]').textContent).toContain(
      '1 ungültige Einstellung(en) wurden ignoriert.',
    );
  });

  it('requires an explicit confirmation before a destructive "replace" import', async () => {
    const h = mount();
    await h.chooseFile();
    h.q<HTMLInputElement>('input[value="replace"]').click();
    await flush();
    const confirm = buttonByText(h.root, 'Jetzt importieren');
    expect(confirm.disabled).toBe(true);
    expect(h.root.textContent).toContain('Ich weiß, dass meine vorhandenen Daten gelöscht werden.');
    h.q<HTMLInputElement>('input[type="checkbox"]').click();
    expect(confirm.disabled).toBe(false);
    h.q<HTMLInputElement>('input[type="checkbox"]').click();
    expect(confirm.disabled).toBe(true);
  });

  it('skips the confirmation when pwa.backup.confirmDestructiveImport is off', async () => {
    const h = mount();
    h.settings.confirmDestructiveImport = false;
    await h.chooseFile();
    h.q<HTMLInputElement>('input[value="replace"]').click();
    await flush();
    expect(buttonByText(h.root, 'Jetzt importieren').disabled).toBe(false);
    expect(h.root.querySelector('input[type="checkbox"]')).toBeNull();
  });

  it('shows how many local mappings a replace deletes', async () => {
    const h = mount({
      backup: {
        exportFile: vi.fn(),
        previewImport: vi.fn(async () =>
          ok(
            preview({
              destructive: true,
              counts: {
                mappingsAdded: 1,
                mappingsUpdated: 0,
                mappingsSkipped: 0,
                mappingsRemoved: 7,
                historyAdded: 0,
              },
            }),
          ),
        ),
        importBackup: vi.fn(),
      },
    });
    await h.chooseFile();
    expect(h.q('[role="group"]').textContent).toContain(
      '7 vorhandene Zuordnung(en) werden gelöscht',
    );
  });

  it('keeps the dialog open and shows an alert when the import fails, so the user can retry', async () => {
    const h = mount();
    h.deps.backup.importBackup = vi.fn(async () => err(createError('ERR_STORAGE_QUOTA_EXCEEDED')));
    await h.chooseFile();
    const confirm = buttonByText(h.root, 'Jetzt importieren');
    confirm.click();
    await flush();
    expect(h.q('[role="alert"]').textContent).toContain('Speicher ist voll');
    expect(h.q('[role="group"]').hidden).toBe(false);
    expect(confirm.disabled).toBe(false);
    expect(h.deps.onChanged).not.toHaveBeenCalled();
  });

  it('cancels without importing', async () => {
    const h = mount();
    await h.chooseFile();
    buttonByText(h.root, 'Abbrechen').click();
    expect(h.deps.backup.importBackup).not.toHaveBeenCalled();
    expect(h.q('[role="group"]').hidden).toBe(true);
    expect(h.q('[role="status"]').textContent).toBe('Import abgebrochen.');
  });

  it('shows a friendly error and closes the dialog when the file is not a valid backup', async () => {
    const h = mount({
      backup: {
        exportFile: vi.fn(),
        previewImport: vi.fn(async () =>
          err(createError('ERR_BACKUP_INVALID_JSON', 'secret detail')),
        ),
        importBackup: vi.fn(),
      },
    });
    await h.chooseFile();
    expect(h.q('[role="alert"]').textContent).toBe('Die Datei ist kein gültiges TagPlay-Backup.');
    expect(h.q('[role="alert"]').textContent).not.toContain('secret');
    expect(h.q('[role="group"]').hidden).toBe(true);
  });

  it('tells the user when the file cannot be read', async () => {
    const h = mount({
      readFile: vi.fn(async () => {
        throw new Error('NotReadableError');
      }),
    });
    await h.chooseFile();
    expect(h.q('[role="status"]').textContent).toBe('Die Datei konnte nicht gelesen werden.');
    expect(h.deps.backup.previewImport).not.toHaveBeenCalled();
  });

  it('ignores a change event without a selected file', async () => {
    const h = mount();
    h.q<HTMLInputElement>('input[type="file"]').dispatchEvent(new Event('change'));
    await flush();
    expect(h.deps.readFile).not.toHaveBeenCalled();
  });

  it('ignores a stale confirm click after the dialog was closed', async () => {
    const h = mount();
    await h.chooseFile();
    const confirm = buttonByText(h.root, 'Jetzt importieren');
    buttonByText(h.root, 'Abbrechen').click();
    confirm.click();
    await flush();
    expect(h.deps.backup.importBackup).not.toHaveBeenCalled();
  });

  it('works without an onChanged callback and exposes a refresh controller', async () => {
    const root = document.createElement('div');
    const deps = mount().deps;
    delete deps.onChanged;
    const controller = renderBackupPanel(root, deps);
    await controller.refresh();
    expect(root.querySelector('section')).not.toBeNull();
  });
});

describe('accessibility', () => {
  it('labels the section, the file input and both live regions', async () => {
    const h = mount();
    await flush();
    expect(h.q('section').getAttribute('aria-labelledby')).toBe('backup-title');
    expect(h.q('h2').id).toBe('backup-title');
    expect(h.q('label[for="backup-file"]').textContent).toBe('Backup-Datei auswählen');
    expect(h.q('[role="status"]').getAttribute('aria-live')).toBe('polite');
    expect(h.q('[role="alert"]').hidden).toBe(true);
  });
});

describe('backup panel: undo the last import', () => {
  const info = { createdAt: '2026-11-30T09:00:00Z', mappings: 3, history: 2 };
  const lastButton = (root: HTMLElement, text: string): HTMLButtonElement => {
    const found = [...root.querySelectorAll('button')].filter((b) => b.textContent === text).at(-1);
    if (found === undefined) throw new Error();
    return found;
  };
  const undoBlock = (root: HTMLElement): HTMLElement | null =>
    root.querySelector<HTMLElement>('[role=group][aria-label="Letzten Import rückgängig machen"]');
  const withUndo = (state: { available: typeof info | null }, undoLastImport: BackupUndo) =>
    mount({
      backup: {
        exportFile: vi.fn(),
        previewImport: vi.fn(async (_t: string, mode: BackupImportMode) => ok(preview({ mode }))),
        importBackup: vi.fn(async () => {
          state.available = info;
          return ok(report({ undoAvailable: true }));
        }),
        undoInfo: vi.fn(async () => ok(state.available)),
        undoLastImport,
      },
    });
  type BackupUndo = NonNullable<BackupPanelDeps['backup']['undoLastImport']>;

  it('stays hidden without undo support or without a safety copy', async () => {
    const plain = mount();
    await flush();
    expect(undoBlock(plain.root)).toBeNull();
    const state = { available: null as typeof info | null };
    const empty = withUndo(state, vi.fn());
    await flush();
    expect(undoBlock(empty.root)?.hidden).toBe(true);
  });

  it('offers the undo after an import, asks first, can be cancelled and restores on confirmation', async () => {
    const state = { available: null as typeof info | null };
    const undoLastImport = vi.fn<BackupUndo>(async () => {
      state.available = null;
      return ok(info);
    });
    const h = withUndo(state, undoLastImport);
    await flush();
    await h.chooseFile();
    buttonByText(h.root, 'Jetzt importieren').click();
    await flush();
    expect(h.root.textContent).toContain('aufgehoben');
    expect(h.root.textContent).toContain('3 Zuordnung(en), 2 Verlaufseinträge');
    const changedAfterImport = vi.mocked(h.deps.onChanged ?? vi.fn()).mock.calls.length;

    buttonByText(h.root, 'Import rückgängig machen').click();
    expect(undoLastImport).not.toHaveBeenCalled(); // asks first
    lastButton(h.root, 'Abbrechen').click();
    expect(buttonByText(h.root, 'Import rückgängig machen').hidden).toBe(false);

    buttonByText(h.root, 'Import rückgängig machen').click();
    buttonByText(h.root, 'Ja, zurückholen').click();
    await flush();
    expect(undoLastImport).toHaveBeenCalledTimes(1);
    expect(h.root.textContent).toContain('wiederhergestellt');
    expect(undoBlock(h.root)?.hidden).toBe(true); // used up -> hidden
    expect(vi.mocked(h.deps.onChanged ?? vi.fn()).mock.calls.length).toBe(changedAfterImport + 1);
  });

  it('says so when no safety copy was kept, and shows a failing undo as a friendly error', async () => {
    const state = { available: info as typeof info | null };
    const failing = vi.fn<BackupUndo>(async () => err(createError('ERR_STORAGE_UNAVAILABLE')));
    const h = withUndo(state, failing);
    (h.deps.backup.importBackup as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
      ok(report({ undoAvailable: false })),
    );
    await flush();
    await h.chooseFile();
    buttonByText(h.root, 'Jetzt importieren').click();
    await flush();
    expect(h.root.textContent).toContain('nicht aufgehoben');

    buttonByText(h.root, 'Import rückgängig machen').click();
    buttonByText(h.root, 'Ja, zurückholen').click();
    await flush();
    expect(h.root.querySelector('[role=alert]')?.textContent).toContain('lokale Speicher');
  });
});

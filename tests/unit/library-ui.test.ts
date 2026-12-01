// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MediaChoice } from '../../src/app/media-controller';
import type { LibrarySnapshot } from '../../src/app/library-controller';
import type { TagAction } from '../../src/domain/actions/tag-action';
import type { HistoryEntry, TagMapping } from '../../src/domain/backup/types';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import type { Result } from '../../src/domain/result';
import { openAssignDialog } from '../../src/ui/advanced/assign-dialog';
import type { AssignDialogDeps } from '../../src/ui/advanced/assign-dialog';
import { renderHistoryPanel } from '../../src/ui/advanced/history-panel';
import type { HistoryPanelDeps } from '../../src/ui/advanced/history-panel';
import { renderLibraryPanel } from '../../src/ui/advanced/library-panel';
import type { LibraryPanelDeps } from '../../src/ui/advanced/library-panel';
import { makeHistory, makeMapping } from './factories';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 15; i += 1) await Promise.resolve();
};
const button = (root: ParentNode, text: string | RegExp) =>
  [...root.querySelectorAll('button')].find((b) =>
    typeof text === 'string' ? b.textContent === text : text.test(b.textContent ?? ''),
  );

const audio: TagAction = {
  type: 'local_audio',
  relativePath: 'Hoerspiele/pumuckl_01.mp3',
  fileName: 'pumuckl_01.mp3',
  fileSizeBytes: 1,
  mimeType: 'audio/mpeg',
  resumePlayback: true,
};
const yt: TagAction = { type: 'youtube_video', videoId: 'dQw4w9WgXcQ', openMode: 'native_app' };
const sleep: TagAction = {
  type: 'modifier_sleep_timer',
  durationMinutes: 20,
  finishCurrentTrack: true,
};

// ------------------------------------------------------------------------------------------------------
describe('library panel', () => {
  let root: HTMLElement;
  let dialogRoot: HTMLElement;
  let mappings: TagMapping[];
  let broken: Set<string>;
  let deps: LibraryPanelDeps;
  const play = vi.fn<LibraryPanelDeps['play']>();
  const edit = vi.fn<LibraryPanelDeps['edit']>();
  const remove = vi.fn<LibraryPanelDeps['remove']>();
  const relink = vi.fn();
  let loadResult: Result<LibrarySnapshot>;

  const mount = async () => {
    const handle = renderLibraryPanel(root, deps);
    await flush();
    return handle;
  };
  const items = () => [...root.querySelectorAll('li')];
  const count = () => root.querySelector('section > p')?.textContent;

  beforeEach(() => {
    root = document.createElement('div');
    dialogRoot = document.createElement('div');
    document.body.replaceChildren(root, dialogRoot);
    mappings = [
      makeMapping({ label: 'Pumuckl', action: audio }),
      makeMapping({
        label: 'Tanzlied',
        action: yt,
        visual: { icon: '💃', colorToken: 'tile-2', coverImageRef: null },
      }),
      makeMapping({ label: 'Schlaf', action: sleep, enabled: false }),
    ];
    broken = new Set();
    loadResult = ok({ mappings, brokenIds: broken });
    play.mockReset().mockResolvedValue(ok(undefined));
    edit
      .mockReset()
      .mockImplementation(async (id) => ok(mappings.find((m) => m.id === id) as TagMapping));
    remove.mockReset().mockResolvedValue(ok(undefined));
    relink.mockReset();
    deps = { load: () => Promise.resolve(loadResult), play, edit, remove, relink, dialogRoot };
  });

  it('lists the tags with badge, summary, short tag key and a disabled marker', async () => {
    await mount();
    expect(items()).toHaveLength(3);
    expect(count()).toBe('3 Tags');
    const first = items()[0] as HTMLElement;
    expect(first.textContent).toContain('Pumuckl');
    expect(first.textContent).toContain('Hoerspiele/pumuckl_01.mp3');
    expect(first.textContent).toContain('Audio');
    expect(items()[2]?.textContent).toContain('💃'); // custom icon (sorted by name: Pumuckl, Schlaf, Tanzlied)
    expect(items()[1]?.textContent).toContain('Aus');
    expect(items()[1]?.className).toContain('opacity-60');
  });

  it('searches live and shows the count', async () => {
    await mount();
    const search = root.querySelector('input[type=search]') as HTMLInputElement;
    search.value = 'tanz';
    search.dispatchEvent(new Event('input'));
    expect(items().map((i) => i.textContent)).toEqual([expect.stringContaining('Tanzlied')]);
    expect(count()).toBe('1 von 3 Tags');
    search.value = 'zzz';
    search.dispatchEvent(new Event('input'));
    expect(count()).toContain('Nichts gefunden');
  });

  it('filters with the chips and marks the pressed one', async () => {
    await mount();
    button(root, 'YouTube')?.click();
    expect(items()).toHaveLength(1);
    expect(button(root, 'YouTube')?.getAttribute('aria-pressed')).toBe('true');
    expect(button(root, 'Alle')?.getAttribute('aria-pressed')).toBe('false');
    button(root, 'Steuerkarten')?.click();
    expect(items()[0]?.textContent).toContain('Schlaf');
    button(root, 'Fehlerhafte Verknüpfung')?.click();
    expect(items()).toHaveLength(0);
  });

  it('flags broken links, offers re-linking for local media only', async () => {
    broken.add((mappings[0] as TagMapping).id);
    await mount();
    expect(items()[0]?.textContent).toContain('Datei nicht erreichbar');
    expect(items()[0]?.className).toContain('--tp-error');
    expect(items()[0]?.querySelector('[aria-label="Neu verknüpfen: Pumuckl"]')).not.toBeNull();
    expect(items()[1]?.querySelector('[aria-label^="Neu verknüpfen"]')).toBeNull(); // YouTube: nothing to re-link
    items()[0]?.querySelector<HTMLButtonElement>('[aria-label="Neu verknüpfen: Pumuckl"]')?.click();
    expect(relink).toHaveBeenCalledWith(mappings[0]);
    button(root, 'Fehlerhafte Verknüpfung')?.click();
    expect(items()).toHaveLength(1);
  });

  it('plays with one tap and shows the result or a friendly error', async () => {
    await mount();
    root.querySelector<HTMLButtonElement>('[aria-label="Abspielen: Pumuckl"]')?.click();
    await flush();
    expect(play).toHaveBeenCalledWith(mappings[0]);
    expect(root.querySelector('[role=status]')?.textContent).toBe('Gestartet.');
    play.mockResolvedValue(err(createError('ERR_MEDIA_FILE_NOT_FOUND')));
    root.querySelector<HTMLButtonElement>('[aria-label="Abspielen: Pumuckl"]')?.click();
    await flush();
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(false);
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Datei');
  });

  it('shows the empty state and a loading failure', async () => {
    mappings.length = 0;
    await mount();
    expect(count()).toContain('Noch keine Tags zugeordnet');
    loadResult = err(createError('ERR_STORAGE_UNAVAILABLE'));
    const handle = await mount();
    await handle.refresh();
    expect(root.querySelectorAll('[role=alert]')[1]?.textContent).toContain('Speicher');
  });

  describe('edit dialog', () => {
    const open = async () => {
      await mount();
      root.querySelector<HTMLButtonElement>('[aria-label="Bearbeiten: Tanzlied"]')?.click();
      return dialogRoot.querySelector('form') as HTMLFormElement;
    };

    it('shows the current values and saves label, visibility and look', async () => {
      const form = await open();
      expect((form.querySelector('input[type=text]') as HTMLInputElement).value).toBe('Tanzlied');
      const selects = form.querySelectorAll('select');
      expect((selects[0] as HTMLSelectElement).value).toBe('💃');
      expect((selects[1] as HTMLSelectElement).value).toBe('tile-2');
      (form.querySelector('input[type=text]') as HTMLInputElement).value = 'Neuer Name';
      (form.querySelector('input[type=checkbox]') as HTMLInputElement).checked = false;
      (selects[0] as HTMLSelectElement).value = '🧸';
      (selects[1] as HTMLSelectElement).value = 'tile-4';
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      await flush();
      expect(edit).toHaveBeenCalledWith(mappings[1]?.id, {
        label: 'Neuer Name',
        enabled: false,
        visual: { icon: '🧸', colorToken: 'tile-4', coverImageRef: null },
      });
      expect(dialogRoot.querySelector('form')).toBeNull(); // closed
      expect(root.querySelector('[role=status]')?.textContent).toBe('Gespeichert.');
    });

    it('keeps a tile colour that the picker does not know (imported backup) instead of resetting it', async () => {
      const tanzlied = mappings[1];
      if (tanzlied === undefined) throw new Error('fixture changed');
      mappings[1] = {
        ...tanzlied,
        visual: { icon: '💃', colorToken: 'tile-9', coverImageRef: null },
      };
      const form = await open();
      const selects = form.querySelectorAll('select');
      expect((selects[1] as HTMLSelectElement).value).toBe('tile-9');
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      await flush();
      expect(edit.mock.calls[0]?.[1].visual).toMatchObject({ colorToken: 'tile-9' });
    });

    it('"automatic" for both look fields removes the stored look', async () => {
      const form = await open();
      const selects = form.querySelectorAll('select');
      (selects[0] as HTMLSelectElement).value = '';
      (selects[1] as HTMLSelectElement).value = '';
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      await flush();
      expect(edit.mock.calls[0]?.[1].visual).toBeNull();
    });

    it('keeps the dialog open and explains a rejected change', async () => {
      edit.mockResolvedValue(err(createError('ERR_CONFIG_SCHEMA_INVALID')));
      const form = await open();
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      await flush();
      expect(dialogRoot.querySelector('form')).not.toBeNull();
      expect(dialogRoot.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(false);
      (button(form, 'Abbrechen') as HTMLButtonElement).click();
      expect(dialogRoot.querySelector('form')).toBeNull();
    });

    it('closes with Escape', async () => {
      await open();
      dialogRoot.firstElementChild?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      expect(dialogRoot.querySelector('form')).toBeNull();
    });
  });

  describe('delete confirmation', () => {
    it('asks first, deletes on "Ja" and reports the result', async () => {
      await mount();
      root.querySelector<HTMLButtonElement>('[aria-label="Löschen: Pumuckl"]')?.click();
      const dialog = dialogRoot.querySelector('[role=alertdialog]') as HTMLElement;
      expect(dialog.textContent).toContain('„Pumuckl“ wirklich löschen?');
      expect(remove).not.toHaveBeenCalled();
      (button(dialog, 'Ja, löschen') as HTMLButtonElement).click();
      await flush();
      expect(remove).toHaveBeenCalledWith(mappings[0]?.id);
      expect(dialogRoot.querySelector('[role=alertdialog]')).toBeNull();
      expect(root.querySelector('[role=status]')?.textContent).toBe('Gelöscht.');
    });

    it('cancel and Escape keep the tag; a failing delete is explained', async () => {
      await mount();
      const open = () =>
        root.querySelector<HTMLButtonElement>('[aria-label="Löschen: Pumuckl"]')?.click();
      open();
      (button(dialogRoot, 'Abbrechen') as HTMLButtonElement).click();
      open();
      dialogRoot.firstElementChild?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      expect(remove).not.toHaveBeenCalled();
      remove.mockResolvedValue(err(createError('ERR_STORAGE_UNAVAILABLE')));
      open();
      (button(dialogRoot, 'Ja, löschen') as HTMLButtonElement).click();
      await flush();
      expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(false);
    });
  });
});

// ------------------------------------------------------------------------------------------------------
describe('assign dialog', () => {
  let root: HTMLElement;
  let onDone: ReturnType<typeof vi.fn<(message: string) => void>>;
  const submit = vi.fn<AssignDialogDeps['submit']>();
  const browse = vi.fn<AssignDialogDeps['browse']>();
  const fileAction = vi.fn<AssignDialogDeps['fileAction']>();
  const choices: MediaChoice[] = [
    {
      rootId: 'r1',
      rootLabel: 'Medien',
      folders: ['', 'Hoerspiele'],
      files: [
        { relativePath: 'Hoerspiele/pumuckl_01.mp3', name: 'pumuckl_01.mp3', kind: 'audio' },
        { relativePath: 'Filme/clip.mp4', name: 'clip.mp4', kind: 'video' },
      ],
      truncated: false,
    },
  ];

  const open = (overrides: Partial<AssignDialogDeps> = {}) =>
    openAssignDialog(root, {
      mode: 'assign',
      tagKey: 'uid:0485C85A402B80',
      browse,
      fileAction,
      folderAction: (path) => ({
        type: 'local_folder_playlist',
        relativeFolderPath: path,
        sortMode: 'default',
        shuffle: false,
        resumeTrackIndex: 0,
        resumePositionMs: 0,
      }),
      youtubeAction: (url) =>
        url.includes('youtube.com') ? ok(yt) : err(createError('ERR_YT_INVALID_URL')),
      submit,
      onDone,
      defaultSleepMinutes: 25,
      ...overrides,
    });
  const form = () => root.querySelector('form') as HTMLFormElement;
  const typeSelect = () => form().querySelectorAll('select')[0] as HTMLSelectElement;
  const submitForm = async () => {
    form().dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
  };
  const alertText = () => root.querySelector<HTMLElement>('[role=alert]');
  const chooseType = (value: string) => {
    typeSelect().value = value;
    typeSelect().dispatchEvent(new Event('change'));
  };

  beforeEach(() => {
    root = document.createElement('div');
    document.body.replaceChildren(root);
    onDone = vi.fn<(message: string) => void>();
    submit.mockReset().mockImplementation(async (_action, label) => ok({ label: label || 'Auto' }));
    browse.mockReset().mockResolvedValue(ok(choices));
    fileAction.mockReset().mockImplementation(async (path, kind) =>
      ok(
        kind === 'video'
          ? {
              ...audio,
              type: 'local_video',
              preferredPiP: false,
              relativePath: path,
            }
          : { ...audio, relativePath: path },
      ),
    );
  });

  it('is a labelled modal with the tag and all six options', () => {
    open();
    expect(form().getAttribute('aria-modal')).toBe('true');
    expect(root.textContent).toContain('…402B80');
    expect([...typeSelect().options].map((o) => o.textContent)).toHaveLength(6);
  });

  it('assigns a YouTube link and reports the stored name', async () => {
    open();
    (root.querySelector('input[type=url]') as HTMLInputElement).value =
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    (root.querySelector('input[type=text]') as HTMLInputElement).value = ' Tanz ';
    await submitForm();
    expect(submit).toHaveBeenCalledWith(yt, 'Tanz');
    expect(onDone).toHaveBeenCalledWith('„Tanz“ wurde zugeordnet.');
    expect(root.querySelector('form')).toBeNull();
  });

  it('explains an empty or invalid link and keeps the dialog open', async () => {
    open();
    await submitForm();
    expect(alertText()?.textContent).toBe('Bitte einen Link einfügen.');
    (root.querySelector('input[type=url]') as HTMLInputElement).value = 'https://example.org';
    await submitForm();
    expect(alertText()?.textContent).toContain('kein gültiger YouTube-Link');
    expect(submit).not.toHaveBeenCalled();
    expect(root.querySelector('form')).not.toBeNull();
  });

  it('browses the media folders and links a file (audio and video)', async () => {
    open();
    chooseType('file');
    await submitForm();
    expect(alertText()?.textContent).toContain('zuerst eine Datei');
    button(root, 'Medienordner durchsuchen')?.click();
    await flush();
    const pick = form().querySelectorAll('select')[1] as HTMLSelectElement;
    expect([...pick.options].map((o) => o.textContent)).toEqual([
      'Hoerspiele/pumuckl_01.mp3',
      'Filme/clip.mp4',
    ]);
    pick.value = 'video|Filme/clip.mp4';
    pick.dispatchEvent(new Event('change'));
    await submitForm();
    expect(fileAction).toHaveBeenLastCalledWith('Filme/clip.mp4', 'video');
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('links a folder playlist and names the media folder itself', async () => {
    open();
    chooseType('folder');
    button(root, 'Medienordner durchsuchen')?.click();
    await flush();
    const pick = form().querySelectorAll('select')[1] as HTMLSelectElement;
    expect([...pick.options].map((o) => o.textContent)).toEqual(['(Hauptordner)', 'Hoerspiele']);
    pick.value = 'folder|Hoerspiele';
    pick.dispatchEvent(new Event('change'));
    await submitForm();
    expect(submit.mock.calls[0]?.[0]).toMatchObject({
      type: 'local_folder_playlist',
      relativeFolderPath: 'Hoerspiele',
    });
  });

  it('prefixes folder names when several media folders exist and warns about truncated scans', async () => {
    browse.mockResolvedValue(
      ok([
        { ...choices[0], truncated: true } as MediaChoice,
        { ...choices[0], rootLabel: 'Karte' } as MediaChoice,
      ]),
    );
    open();
    chooseType('file');
    button(root, 'Medienordner durchsuchen')?.click();
    await flush();
    const pick = form().querySelectorAll('select')[1] as HTMLSelectElement;
    expect(pick.options[0]?.textContent).toBe('Medien: Hoerspiele/pumuckl_01.mp3');
    expect(root.textContent).toContain('unvollständig');
  });

  it('without any media folder the empty list explains how to add one (no error), and says so when the browser cannot pick folders', async () => {
    browse.mockResolvedValue(ok([]));
    open({ pickerSupported: () => true });
    chooseType('file');
    button(root, 'Medienordner durchsuchen')?.click();
    await flush();
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(true);
    expect(root.textContent).toContain('„Einstellungen & Daten“');
    root.replaceChildren();
    open({ pickerSupported: () => false });
    chooseType('file');
    button(root, 'Medienordner durchsuchen')?.click();
    await flush();
    expect(root.textContent).toContain('Dieser Browser kann keine Ordner auswählen');
  });

  it('says so when there is nothing to choose and shows access errors', async () => {
    browse.mockResolvedValue(ok([]));
    open();
    chooseType('file');
    button(root, 'Medienordner durchsuchen')?.click();
    await flush();
    expect(root.textContent).toContain('Keine abspielbaren Dateien');
    expect(root.textContent).toContain('Medienordner');
    await submitForm();
    expect(alertText()?.textContent).toContain('zuerst eine Datei');
    browse.mockResolvedValue(err(createError('ERR_MEDIA_PERMISSION_REVOKED')));
    button(root, 'Medienordner durchsuchen')?.click();
    await flush();
    expect(alertText()?.textContent).toContain('Medienordner');
  });

  it('builds sleep timer, playback control and admin actions', async () => {
    open();
    chooseType('sleep');
    const minutes = root.querySelector('input[type=number]') as HTMLInputElement;
    expect(minutes.value).toBe('25');
    minutes.value = '40';
    (root.querySelector('input[type=checkbox]') as HTMLInputElement).checked = false;
    await submitForm();
    expect(submit).toHaveBeenLastCalledWith(
      { type: 'modifier_sleep_timer', durationMinutes: 40, finishCurrentTrack: false },
      '',
    );

    open();
    chooseType('control');
    (form().querySelectorAll('select')[1] as HTMLSelectElement).value = 'next';
    await submitForm();
    expect(submit).toHaveBeenLastCalledWith(
      { type: 'modifier_playback_control', command: 'next' },
      '',
    );

    open();
    chooseType('admin');
    expect(form().textContent).toContain('wechselt beim Auflegen');
    await submitForm();
    expect(submit).toHaveBeenLastCalledWith({ type: 'modifier_admin_mode' }, '');
  });

  it('reports failures from fileAction and from the repository without closing', async () => {
    open();
    chooseType('file');
    button(root, 'Medienordner durchsuchen')?.click();
    await flush();
    fileAction.mockResolvedValue(err(createError('ERR_MEDIA_FILE_NOT_FOUND')));
    await submitForm();
    expect(alertText()?.textContent).toContain('Datei');
    chooseType('admin');
    submit.mockResolvedValue(err(createError('ERR_CONFIG_SCHEMA_INVALID', 'tag already mapped')));
    await submitForm();
    expect(alertText()?.textContent).toContain('ungültig');
    expect(root.querySelector('form')).not.toBeNull();
    expect((button(root, 'Zuordnen') as HTMLButtonElement).disabled).toBe(false); // can retry
  });

  it('ignores a second submit while the first one is running', async () => {
    let finish: (value: Awaited<ReturnType<AssignDialogDeps['submit']>>) => void = () => undefined;
    submit.mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    open();
    chooseType('admin');
    form().dispatchEvent(new Event('submit', { cancelable: true }));
    form().dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(submit).toHaveBeenCalledTimes(1);
    finish(ok({ label: 'x' }));
    await flush();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('re-link mode offers only files and folders, hides the name and reports the repair', async () => {
    open({ mode: 'relink', currentLabel: 'Pumuckl 1' });
    expect([...typeSelect().options].map((o) => o.value)).toEqual(['file', 'folder']);
    expect(root.textContent).toContain('Pumuckl 1');
    expect(root.textContent).not.toContain('Name (optional)');
    button(root, 'Medienordner durchsuchen')?.click();
    await flush();
    await submitForm();
    expect(onDone).toHaveBeenCalledWith('Die Verknüpfung wurde erneuert.');
  });

  it('cancel, Escape and close() remove the dialog', () => {
    open();
    (button(root, 'Abbrechen') as HTMLButtonElement).click();
    expect(root.querySelector('form')).toBeNull();
    open();
    root.firstElementChild?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(root.querySelector('form')).toBeNull();
    open().close();
    expect(root.querySelector('form')).toBeNull();
  });
});

// ------------------------------------------------------------------------------------------------------
describe('history panel', () => {
  let root: HTMLElement;
  let dialogRoot: HTMLElement;
  let rows: HistoryEntry[];
  let brokenIds: Set<string>;
  const relink = vi.fn();
  const clear = vi.fn<HistoryPanelDeps['clear']>();
  const mapping = makeMapping({ label: 'Pumuckl', action: audio });

  const mount = async (pageSize = 2, overrides: Partial<HistoryPanelDeps> = {}) => {
    const handle = renderHistoryPanel(root, {
      list: ({ limit, offset }) => Promise.resolve(ok(rows.slice(offset, offset + limit))),
      count: () => Promise.resolve(ok(rows.length)),
      clear,
      findMapping: (id) => Promise.resolve(id === mapping.id ? mapping : null),
      isBroken: (id) => brokenIds.has(id),
      relink,
      getPageSize: () => pageSize,
      dialogRoot,
      ...overrides,
    });
    await flush();
    return handle;
  };
  const items = () => [...root.querySelectorAll('li')];

  beforeEach(() => {
    root = document.createElement('div');
    dialogRoot = document.createElement('div');
    document.body.replaceChildren(root, dialogRoot);
    brokenIds = new Set();
    clear.mockReset().mockResolvedValue(ok(undefined));
    relink.mockReset();
    rows = [
      makeHistory({ labelSnapshot: 'Pumuckl', outcome: 'success', triggeredBy: 'nfc' }),
      makeHistory({
        labelSnapshot: '',
        outcome: 'unknown',
        errorCode: null,
        triggeredBy: 'simulator',
      }),
      makeHistory({
        labelSnapshot: 'Pumuckl',
        mappingId: mapping.id,
        outcome: 'error',
        errorCode: 'ERR_MEDIA_FILE_NOT_FOUND',
        triggeredBy: 'qr',
      }),
    ];
  });

  it('lists scans with status badges, source and friendly error text', async () => {
    await mount(10);
    expect(items()).toHaveLength(3);
    expect(items()[0]?.textContent).toContain('OK');
    expect(items()[0]?.textContent).toContain('NFC');
    expect(items()[1]?.textContent).toContain('Unbekannter Tag');
    expect(items()[1]?.textContent).toContain('Simulator');
    expect(items()[2]?.textContent).toContain('Fehler');
    expect(items()[2]?.textContent).toContain('Datei wurde nicht gefunden');
    expect(items()[2]?.textContent).not.toContain('ERR_');
    expect(root.querySelector('[role=status]')?.textContent).toBe('3 von 3 Einträgen');
  });

  it('pages with "Mehr laden" until everything is shown', async () => {
    await mount(2);
    expect(items()).toHaveLength(2);
    const more = button(root, 'Mehr laden') as HTMLButtonElement;
    expect(more.hidden).toBe(false);
    more.click();
    await flush();
    expect(items()).toHaveLength(3);
    expect(more.hidden).toBe(true);
  });

  it('does not lose a refresh that is asked for while a page is still loading', async () => {
    let release: () => void = () => undefined;
    let slow = false;
    const handle = await mount(10, {
      list: ({ limit, offset }) => {
        const result = ok(rows.slice(offset, offset + limit));
        if (!slow) return Promise.resolve(result);
        return new Promise((resolve) => {
          release = () => {
            resolve(result);
          };
        });
      },
    });
    expect(items()).toHaveLength(3);
    slow = true;
    const first = handle.refresh(); // loading ...
    rows = rows.slice(0, 1); // ... meanwhile the history was cleared down to one entry
    const second = handle.refresh(); // must not be dropped
    slow = false;
    release();
    await Promise.all([first, second]);
    await flush();
    expect(items()).toHaveLength(1);
    expect(root.querySelector('[role=status]')?.textContent).toBe('1 von 1 Einträgen');
  });

  it('a second "Mehr laden" while loading does not load the same page twice', async () => {
    let calls = 0;
    await mount(2, {
      list: ({ limit, offset }) => {
        calls += 1;
        return Promise.resolve(ok(rows.slice(offset, offset + limit)));
      },
    });
    const before = calls;
    const more = button(root, 'Mehr laden') as HTMLButtonElement;
    more.click();
    more.click();
    await flush();
    expect(calls - before).toBe(1);
    expect(items()).toHaveLength(3);
  });

  it('shows a general message for an error code this version does not know', async () => {
    rows = [
      makeHistory({
        outcome: 'error',
        errorCode: 'ERR_FROM_THE_FUTURE' as never,
        labelSnapshot: 'X',
      }),
    ];
    await mount(10);
    const text = items()[0]?.textContent ?? '';
    expect(text).toContain('Etwas ist schiefgelaufen');
    expect(text).not.toContain('undefined');
  });

  it('offers a repair button only for broken links that still have a mapping', async () => {
    brokenIds.add(mapping.id);
    brokenIds.add('deleted');
    rows.push(
      makeHistory({
        mappingId: 'deleted',
        outcome: 'error',
        errorCode: 'ERR_MEDIA_FILE_NOT_FOUND',
      }),
    );
    await mount(10);
    const repairs = [...root.querySelectorAll('button')].filter((b) =>
      b.textContent?.includes('neu verknüpfen'),
    );
    expect(repairs).toHaveLength(1);
    repairs[0]?.click();
    expect(relink).toHaveBeenCalledWith(mapping);
  });

  it('shows the empty state and hides the controls', async () => {
    rows = [];
    await mount();
    expect(root.querySelector('[role=status]')?.textContent).toBe('Noch keine Scans.');
    expect((button(root, 'Verlauf leeren') as HTMLButtonElement).hidden).toBe(true);
  });

  it('shows a loading failure and recovers on refresh', async () => {
    let fail = true;
    const handle = await mount(10, {
      list: () => Promise.resolve(fail ? err(createError('ERR_STORAGE_UNAVAILABLE')) : ok(rows)),
    });
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(false);
    fail = false;
    await handle.refresh();
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(true);
    expect(items()).toHaveLength(3);
  });

  it('falls back to the page size when the total cannot be counted', async () => {
    await mount(10, { count: () => Promise.resolve(err(createError('ERR_STORAGE_UNAVAILABLE'))) });
    expect(root.querySelector('[role=status]')?.textContent).toBe('3 von 3 Einträgen');
  });

  it('asks before clearing, then clears; cancel keeps everything', async () => {
    await mount(10);
    (button(root, 'Verlauf leeren') as HTMLButtonElement).click();
    (button(dialogRoot, 'Abbrechen') as HTMLButtonElement).click();
    expect(clear).not.toHaveBeenCalled();
    (button(root, 'Verlauf leeren') as HTMLButtonElement).click();
    dialogRoot.firstElementChild?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(clear).not.toHaveBeenCalled();

    (button(root, 'Verlauf leeren') as HTMLButtonElement).click();
    rows = [];
    (button(dialogRoot, 'Ja, leeren') as HTMLButtonElement).click();
    await flush();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(items()).toHaveLength(0);
    expect(root.querySelector('[role=status]')?.textContent).toBe('Verlauf geleert.');
  });

  it('reports a failing clear', async () => {
    clear.mockResolvedValue(err(createError('ERR_STORAGE_UNAVAILABLE')));
    await mount(10);
    (button(root, 'Verlauf leeren') as HTMLButtonElement).click();
    (button(dialogRoot, 'Ja, leeren') as HTMLButtonElement).click();
    await flush();
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(false);
    expect(items()).toHaveLength(3);
  });

  it('merges several refreshes that arrive while one load is running into ONE follow-up load', async () => {
    let calls = 0;
    const handle = await mount(10, {
      list: async () => {
        calls += 1;
        await new Promise((resolve) => setTimeout(resolve, 5));
        return ok(rows);
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 30)); // let the first load finish
    calls = 0;
    void handle.refresh(); // starts a load
    void handle.refresh(); // asked for while loading: runs once afterwards ...
    void handle.refresh(); // ... also for this one
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(calls).toBe(2);
  });
});

describe('library panel: stale loads', () => {
  it('an older, slower load never overwrites a newer result', async () => {
    const root = document.createElement('div');
    const old = [makeMapping({ label: 'Alt' })];
    const fresh = [makeMapping({ label: 'Neu' })];
    const releases: Array<() => void> = [];
    const results = [old, fresh];
    let call = 0;
    const load = (): Promise<Result<LibrarySnapshot>> => {
      const mine = results[call++] ?? fresh;
      return new Promise((resolve) => {
        releases.push(() => resolve(ok({ mappings: mine, brokenIds: new Set<string>() })));
      });
    };
    const handle = renderLibraryPanel(root, {
      load,
      play: () => Promise.resolve(ok(undefined)),
      edit: () => Promise.reject(new Error('unused')),
      remove: () => Promise.resolve(ok(undefined)),
      relink: () => undefined,
      dialogRoot: root,
    });
    const second = handle.refresh(); // newer request
    releases[1]?.(); // the newer one finishes first
    await second;
    releases[0]?.(); // the older one finishes late
    await flush();
    expect(root.textContent).toContain('Neu');
    expect(root.textContent).not.toContain('Alt');
  });
});

// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TagAction } from '../../src/domain/actions/tag-action';
import type { TagMapping } from '../../src/domain/backup/types';
import { ok } from '../../src/domain/result';
import { openAssignDialog } from '../../src/ui/advanced/assign-dialog';
import type { AssignDialogDeps } from '../../src/ui/advanced/assign-dialog';
import { renderLibraryPanel } from '../../src/ui/advanced/library-panel';
import type { LibraryPanelDeps } from '../../src/ui/advanced/library-panel';
import { makeMapping } from './factories';

/** The tag editor shows what a tag does today and lets the playback options be changed without re-entering it. */

const flush = async (): Promise<void> => {
  for (let i = 0; i < 15; i += 1) await Promise.resolve();
};
const button = (root: ParentNode, text: string | RegExp) =>
  [...root.querySelectorAll('button')].find((b) =>
    typeof text === 'string' ? b.textContent === text : text.test(b.textContent ?? ''),
  );

const folder: TagAction = {
  type: 'local_folder_playlist',
  relativeFolderPath: 'Hoerspiele/Pumuckl',
  sortMode: 'name',
  shuffle: false,
  resumeTrackIndex: 2,
  resumePositionMs: 900,
};
const song: TagAction = {
  type: 'local_audio',
  relativePath: 'Lieder/tanz.mp3',
  fileName: 'tanz.mp3',
  fileSizeBytes: 1,
  mimeType: 'audio/mpeg',
  resumePlayback: true,
  repeatMode: 'one',
};
const yt: TagAction = {
  type: 'youtube_video',
  videoId: 'dQw4w9WgXcQ',
  startSeconds: 30,
  openMode: 'native_app',
};

describe('library: edit dialog', () => {
  let root: HTMLElement;
  let dialogRoot: HTMLElement;
  let mappings: TagMapping[];
  const edit = vi.fn<LibraryPanelDeps['edit']>();
  const reprogram = vi.fn();

  const mount = async (extra: Partial<LibraryPanelDeps> = {}) => {
    renderLibraryPanel(root, {
      load: () => Promise.resolve(ok({ mappings, brokenIds: new Set<string>() })),
      play: () => Promise.resolve(ok(undefined)),
      edit,
      remove: () => Promise.resolve(ok(undefined)),
      relink: () => undefined,
      reprogram,
      getGeneralPlayback: () => ({
        repeat: 'off',
        shuffle: false,
        rescan: 'toggle_pause',
        pauseOnRemove: true,
        showRemove: false,
      }),
      dialogRoot,
      ...extra,
    });
    await flush();
  };
  const open = async (label: string) => {
    root.querySelector<HTMLButtonElement>(`[aria-label="Bearbeiten: ${label}"]`)?.click();
    await flush();
  };
  /** The selects of the (collapsible) playback block: repeat, [random order,] scan again. */
  const optionSelects = () =>
    [...dialogRoot.querySelectorAll<HTMLSelectElement>('details select')].slice(1);

  beforeEach(() => {
    root = document.createElement('div');
    dialogRoot = document.createElement('div');
    document.body.replaceChildren(root, dialogRoot);
    mappings = [
      makeMapping({ label: 'Pumuckl', action: folder }),
      makeMapping({ label: 'Tanz', action: song }),
      makeMapping({ label: 'Video', action: yt }),
    ];
    edit
      .mockReset()
      .mockImplementation((id) =>
        Promise.resolve(ok(mappings.find((m) => m.id === id) as TagMapping)),
      );
    reprogram.mockReset();
  });

  it('shows what the tag does: type, target and tag key', async () => {
    await mount();
    await open('Pumuckl');
    const text = dialogRoot.textContent ?? '';
    expect(text).toContain('1 · Was macht dieser Tag?');
    expect(text).toContain('2 · Name und Aussehen');
    expect(text).toContain('3 · Wiedergabe – erweitert');
    expect(text).toContain('Ordner');
    expect(text).toContain('Hoerspiele/Pumuckl');
    expect(text).toContain('Tag:');
  });

  it('offers repeat and random order for a folder, preselected, and sends only a change', async () => {
    await mount();
    await open('Pumuckl');
    expect(dialogRoot.textContent).toContain('Wiedergabe – erweitert');
    const [repeat, shuffle] = optionSelects();
    expect(repeat?.value).toBe(''); // default
    expect(shuffle?.value).toBe('default');
    // a plain rename does not touch the action
    dialogRoot.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(edit.mock.calls[0]?.[1]).not.toHaveProperty('playback');
  });

  it('sends the chosen options when they changed', async () => {
    await mount();
    await open('Pumuckl');
    const options = optionSelects();
    (options[0] as HTMLSelectElement).value = 'all';
    (options[1] as HTMLSelectElement).value = 'on';
    dialogRoot.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(edit.mock.calls[0]?.[1]).toMatchObject({
      playback: { repeat: 'all', shuffle: 'on', rescan: null, remove: null },
    });
  });

  it('a single file offers only the repeat choice and shows the stored one', async () => {
    await mount();
    await open('Tanz');
    const options = optionSelects();
    expect(options[0]?.value).toBe('one');
    expect(dialogRoot.textContent).not.toContain('Zufällige Reihenfolge');
  });

  it('has no playback options for YouTube tags, but shows the link target', async () => {
    await mount();
    await open('Video');
    expect(dialogRoot.textContent).not.toContain('Wiedergabe – erweitert');
    expect(dialogRoot.textContent).toContain('dQw4w9WgXcQ');
  });

  it('hides the options without the general settings dependency', async () => {
    await mount({ getGeneralPlayback: undefined });
    await open('Pumuckl');
    expect(dialogRoot.textContent).not.toContain('Wiedergabe – erweitert');
  });

  it('"Assign something else" closes the editor and opens the reassign dialog', async () => {
    await mount();
    await open('Pumuckl');
    button(dialogRoot, /Anderes zuordnen/)?.click();
    expect(reprogram).toHaveBeenCalledWith(mappings[0]);
    expect(dialogRoot.querySelector('form')).toBeNull();
  });

  it('without a reassign handler the button is not shown', async () => {
    await mount({ reprogram: undefined });
    await open('Pumuckl');
    expect(button(dialogRoot, /Anderes zuordnen/)).toBeUndefined();
  });

  it('marks tags that override the general settings in the list', async () => {
    mappings = [
      makeMapping({
        label: 'A',
        action: { ...folder, repeatMode: 'all', shuffle: true, shuffleMode: 'on' } as TagAction,
      }),
      makeMapping({ label: 'B', action: { ...song, repeatMode: 'off' } }),
      makeMapping({ label: 'C', action: { ...folder, shuffleMode: 'off' } as TagAction }),
    ];
    await mount();
    const items = [...root.querySelectorAll('li')].map((li) => li.textContent ?? '');
    expect(items[0]).toContain('🔁 Playlist endlos');
    expect(items[0]).toContain('🔀 Zufall');
    expect(items[1]).toContain('⏹ Einmal');
    expect(items[2]).toContain('➡ Reihenfolge');
  });

  it('marks a tag with its own scan-again and removal rule', async () => {
    mappings = [
      makeMapping({
        label: 'A',
        action: { ...folder, rescanMode: 'next', removeMode: 'continue' } as TagAction,
      }),
      makeMapping({ label: 'B', action: { ...song, rescanMode: 'stop' } }),
    ];
    await mount();
    const items = [...root.querySelectorAll('li')].map((li) => li.textContent ?? '');
    expect(items[0]).toContain('⏭ Scan: nächster Titel');
    expect(items[0]).toContain('▶ Entfernen: weiter');
    expect(items[1]).toContain('⏹ Scan: Stopp');
  });

  it('sends a changed scan-again rule with the edit and shows it in the dialog', async () => {
    mappings = [
      makeMapping({ label: 'Alt', action: { ...folder, rescanMode: 'stop' } as TagAction }),
    ];
    await mount();
    await open('Alt');
    const [, , rescan] = optionSelects();
    expect(rescan?.value).toBe('stop');
    (rescan as HTMLSelectElement).value = 'next';
    dialogRoot.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(edit.mock.calls[0]?.[1]).toMatchObject({ playback: { rescan: 'next' } });
  });
});

describe('assign dialog: starts filled with the current action', () => {
  let root: HTMLElement;
  const submit = vi.fn<AssignDialogDeps['submit']>();
  const fileAction = vi.fn<AssignDialogDeps['fileAction']>();

  const open = (current: TagAction | undefined, extra: Partial<AssignDialogDeps> = {}) =>
    openAssignDialog(root, {
      mode: current === undefined ? 'assign' : 'reprogram',
      tagKey: 'uid:0485C85A402B80',
      currentLabel: 'Alt',
      current,
      browse: () =>
        Promise.resolve(
          ok([
            {
              rootId: 'r',
              rootLabel: 'Musik',
              folders: ['Hoerspiele/Pumuckl', 'Lieder'],
              files: [
                { relativePath: 'Lieder/tanz.mp3', name: 'tanz.mp3', kind: 'audio' as const },
                { relativePath: 'Lieder/neu.mp3', name: 'neu.mp3', kind: 'audio' as const },
              ],
              truncated: false,
            },
          ]),
        ),
      fileAction,
      folderAction: (path) => ({ ...(folder as object), relativeFolderPath: path }) as TagAction,
      youtubeAction: () => ok(yt),
      submit,
      onDone: () => undefined,
      getGeneralPlayback: () => ({
        repeat: 'off',
        shuffle: false,
        rescan: 'toggle_pause',
        pauseOnRemove: true,
        showRemove: false,
      }),
      webhooks: { timeoutMs: 4000 },
      ...extra,
    });
  const form = (): HTMLFormElement => root.querySelector('form') as HTMLFormElement;
  const send = async () => {
    form().dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
  };
  const typeSelect = () => root.querySelectorAll('select')[0] as HTMLSelectElement;

  beforeEach(() => {
    root = document.createElement('div');
    document.body.replaceChildren(root);
    submit.mockReset().mockResolvedValue(ok({ label: 'Alt' }));
    fileAction
      .mockReset()
      .mockResolvedValue(ok({ ...(song as object), repeatMode: undefined } as TagAction));
  });

  it('YouTube: same type, link rebuilt from the action', () => {
    open(yt);
    expect(typeSelect().value).toBe('youtube');
    expect((root.querySelector('input[type=url]') as HTMLInputElement).value).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30',
    );
  });

  it('is a short numbered sequence: action, name, advanced playback options', () => {
    open(folder);
    const headings = [...root.querySelectorAll('h3')].map((h) => h.textContent);
    expect(headings).toEqual(['1 · Aktion wählen', '2 · Name']);
    expect(root.querySelector('summary')?.textContent).toContain('3 · Wiedergabe – erweitert');
    // the advanced block is the last part of the form (after the name)
    const order = [...root.querySelectorAll('h3, details')].map((n) => n.tagName);
    expect(order).toEqual(['H3', 'H3', 'DETAILS']);
  });

  it('timer, control and webhook forms are pre-filled', () => {
    open({ type: 'modifier_sleep_timer', durationMinutes: 45, finishCurrentTrack: false });
    expect(typeSelect().value).toBe('sleep');
    expect((root.querySelector('input[type=number]') as HTMLInputElement).value).toBe('45');
    expect((root.querySelector('input[type=checkbox]') as HTMLInputElement).checked).toBe(false);
    root.replaceChildren();
    open({ type: 'modifier_playback_control', command: 'next' });
    expect(typeSelect().value).toBe('control');
    expect((root.querySelectorAll('select')[1] as HTMLSelectElement).value).toBe('next');
    root.replaceChildren();
    open({
      type: 'webhook_http',
      url: 'https://example.org/x',
      method: 'POST',
      timeoutMs: 1000,
      requiresConfirmation: false,
    });
    expect(typeSelect().value).toBe('webhook');
    expect((root.querySelector('input[type=url]') as HTMLInputElement).value).toBe(
      'https://example.org/x',
    );
    expect((root.querySelectorAll('select')[1] as HTMLSelectElement).value).toBe('POST');
    expect((root.querySelector('input[type=checkbox]') as HTMLInputElement).checked).toBe(false);
    root.replaceChildren();
    open({ type: 'modifier_admin_mode' });
    expect(typeSelect().value).toBe('admin');
  });

  it('a folder stays selected, keeps its resume position and takes new options', async () => {
    open(folder);
    expect(typeSelect().value).toBe('folder');
    expect(root.textContent).toContain('Aktuell: Hoerspiele/Pumuckl');
    const options = [...root.querySelectorAll('details select')].slice(1);
    (options[1] as HTMLSelectElement).value = 'on'; // only add random order
    await send();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]?.[0]).toMatchObject({
      relativeFolderPath: 'Hoerspiele/Pumuckl',
      resumeTrackIndex: 2,
      shuffle: true,
      shuffleMode: 'on',
    });
  });

  it('a file stays selected without reading it again; its repeat mode is shown', async () => {
    open(song);
    const repeat = root.querySelectorAll('details select')[1] as HTMLSelectElement;
    expect(repeat.value).toBe('one');
    await send();
    expect(fileAction).not.toHaveBeenCalled();
    expect(submit.mock.calls[0]?.[0]).toEqual(song);
  });

  it('picking another file builds a new action and applies the options', async () => {
    open(song);
    button(root, /Medienordner durchsuchen/)?.click();
    await flush();
    const picker = [...root.querySelectorAll('select')].find(
      (s) => s.hidden === false && s.options.length === 2,
    );
    // the current file is selected in the list
    expect((picker as HTMLSelectElement).value).toBe('audio|Lieder/tanz.mp3');
    (picker as HTMLSelectElement).value = 'audio|Lieder/neu.mp3';
    picker?.dispatchEvent(new Event('change'));
    await send();
    expect(fileAction).toHaveBeenCalledWith('Lieder/neu.mp3', 'audio');
    expect(submit.mock.calls[0]?.[0]).toMatchObject({ repeatMode: 'one' });
  });

  it('a new tag starts with the default options and can set them right away', async () => {
    open(undefined);
    (root.querySelectorAll('select')[0] as HTMLSelectElement).value = 'folder';
    root.querySelectorAll('select')[0]?.dispatchEvent(new Event('change'));
    button(root, /Medienordner durchsuchen/)?.click();
    await flush();
    const options = [...root.querySelectorAll('select')];
    const picker = options[1] as HTMLSelectElement;
    expect(picker.value).toBe('folder|Hoerspiele/Pumuckl');
    const [repeat, shuffle] = [...root.querySelectorAll('details select')].slice(1);
    (repeat as HTMLSelectElement).value = 'one';
    (shuffle as HTMLSelectElement).value = 'on';
    await send();
    expect(submit.mock.calls[0]?.[0]).toMatchObject({
      relativeFolderPath: 'Hoerspiele/Pumuckl',
      repeatMode: 'one',
      shuffle: true,
    });
  });

  it('without the general settings the options block is not offered', () => {
    open(folder, { getGeneralPlayback: undefined });
    expect(root.textContent).not.toContain('Wiedergabe – erweitert');
  });

  it('switching to another type shows its own empty form, not the old one', () => {
    open(yt);
    const select = typeSelect();
    select.value = 'sleep';
    select.dispatchEvent(new Event('change'));
    expect((root.querySelector('input[type=number]') as HTMLInputElement).value).toBe('30');
  });

  it('a file target of a folder tag is not reused when the type is changed to "file"', async () => {
    open(folder);
    const select = typeSelect();
    select.value = 'file';
    select.dispatchEvent(new Event('change'));
    await send();
    expect(submit).not.toHaveBeenCalled(); // nothing chosen yet: asks to pick one
    expect(root.textContent).toContain('Bitte zuerst eine Datei');
  });
});

// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TagAction } from '../../src/domain/actions/tag-action';
import type { TagMapping } from '../../src/domain/backup/types';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import type { Result } from '../../src/domain/result';
import { openAssignDialog } from '../../src/ui/advanced/assign-dialog';
import type { AssignDialogDeps } from '../../src/ui/advanced/assign-dialog';
import { renderLibraryPanel } from '../../src/ui/advanced/library-panel';
import { renderRecentPanel } from '../../src/ui/advanced/recent-panel';
import { coverImage } from '../../src/ui/shared/dom';
import { renderSimpleView } from '../../src/ui/simple/simple-view';
import type { SimpleViewDeps } from '../../src/ui/simple/simple-view';
import { makeMapping } from './factories';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 15; i += 1) await Promise.resolve();
};
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const withCover = (label: string, ref: string | null): TagMapping =>
  makeMapping({ label, visual: { icon: '🎵', colorToken: 'tile-1', coverImageRef: ref } });

describe('coverImage', () => {
  it('is a decorative, lazy image without referrer', () => {
    const image = coverImage(PNG, 'x');
    expect(image.alt).toBe('');
    expect(image.loading).toBe('lazy');
    expect(image.referrerPolicy).toBe('no-referrer');
    expect(image.getAttribute('src')).toBe(PNG);
  });
});

describe('library cards and the cover editor', () => {
  let root: HTMLElement;
  let dialogRoot: HTMLElement;
  let mappings: TagMapping[];
  const resolve = vi.fn<(ref: string | null | undefined) => Promise<string | null>>();
  const add = vi.fn<(file: Blob) => Promise<Result<string>>>();
  const edit = vi.fn();

  const mount = async (withCovers = true) => {
    renderLibraryPanel(root, {
      load: () => Promise.resolve(ok({ mappings, brokenIds: new Set<string>() })),
      play: () => Promise.resolve(ok(undefined)),
      edit,
      remove: () => Promise.resolve(ok(undefined)),
      relink: () => undefined,
      dialogRoot,
      ...(withCovers ? { covers: { resolve, add } } : {}),
    });
    await flush();
  };
  const openEdit = (label: string) => {
    root.querySelector<HTMLButtonElement>(`[aria-label="Bearbeiten: ${label}"]`)?.click();
    return dialogRoot.querySelector('form') as HTMLFormElement;
  };

  beforeEach(() => {
    root = document.createElement('div');
    dialogRoot = document.createElement('div');
    document.body.replaceChildren(root, dialogRoot);
    mappings = [withCover('Mit Bild', 'cover:abcd-1234'), withCover('Ohne', null)];
    resolve.mockReset().mockResolvedValue(PNG);
    add.mockReset().mockResolvedValue(ok('cover:new-cover-1'));
    edit
      .mockReset()
      .mockImplementation((id: string) => Promise.resolve(ok(mappings.find((m) => m.id === id))));
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
  });

  it('shows the cover instead of the icon once it is resolved, and the icon when there is none', async () => {
    await mount();
    const cards = [...root.querySelectorAll('li')];
    expect(cards[0]?.querySelector('img')?.getAttribute('src')).toBe(PNG);
    expect(cards[1]?.querySelector('img')).toBeNull();
    expect(cards[1]?.textContent).toContain('🎵');
    expect(resolve).toHaveBeenCalledTimes(1);
  });

  it('keeps the icon when the cover cannot be resolved', async () => {
    resolve.mockResolvedValue(null);
    await mount();
    expect(root.querySelector('li img')).toBeNull();
  });

  it('works without a cover service (no thumbnails, no cover editor)', async () => {
    await mount(false);
    expect(root.querySelector('li img')).toBeNull();
    const form = openEdit('Mit Bild');
    expect(form.querySelector('input[type=file]')).toBeNull();
  });

  it('edit dialog: shows the current cover, offers file choice and removal', async () => {
    await mount();
    const form = openEdit('Mit Bild');
    await flush();
    expect(form.querySelector('img')?.getAttribute('src')).toBe(PNG);
    const input = form.querySelector('input[type=file]') as HTMLInputElement;
    expect(input.accept).toContain('image/png');
    expect(
      [...form.querySelectorAll('button')].some(
        (b) => b.textContent === 'Bild entfernen' && !b.hidden,
      ),
    ).toBe(true);
  });

  it('edit dialog: a chosen image is stored and referenced, with a preview first', async () => {
    await mount();
    const form = openEdit('Ohne');
    const input = form.querySelector('input[type=file]') as HTMLInputElement;
    const file = new File([new Uint8Array(3)], 'a.png', { type: 'image/png' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    expect(form.querySelector('img')?.getAttribute('src')).toBe('blob:preview');
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(add).toHaveBeenCalledWith(file);
    expect((edit.mock.calls[0]?.[1] as { visual: unknown } | undefined)?.visual).toMatchObject({
      coverImageRef: 'cover:new-cover-1',
      icon: '🎵', // the existing look is kept
      colorToken: 'tile-1',
    });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
    expect(dialogRoot.querySelector('form')).toBeNull();
  });

  it('edit dialog: removing the cover saves a look without cover (or no look at all)', async () => {
    mappings = [
      makeMapping({
        label: 'Nur Bild',
        visual: { icon: '', colorToken: '', coverImageRef: 'cover:abcd-1234' },
      }),
    ];
    await mount();
    const form = openEdit('Nur Bild');
    await flush();
    [...form.querySelectorAll('button')].find((b) => b.textContent === 'Bild entfernen')?.click();
    expect(form.querySelector('img')).toBeNull();
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect((edit.mock.calls[0]?.[1] as { visual: unknown } | undefined)?.visual).toBeNull();
  });

  it('edit dialog: a cover that cannot be used keeps the dialog open with a friendly message', async () => {
    add.mockResolvedValue(err(createError('ERR_MEDIA_CODEC_UNSUPPORTED')));
    await mount();
    const form = openEdit('Ohne');
    const input = form.querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'a.png', { type: 'image/png' })],
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(edit).not.toHaveBeenCalled();
    expect(dialogRoot.querySelector('form')).not.toBeNull();
    expect(dialogRoot.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(false);
    expect(dialogRoot.querySelector('[role=alert]')?.textContent).toContain(
      'Bild konnte nicht verwendet',
    );
  });

  it('edit dialog: a failing save is shown and the dialog stays; a file selection of nothing is ignored', async () => {
    edit.mockResolvedValue(err(createError('ERR_CONFIG_SCHEMA_INVALID')));
    await mount();
    const form = openEdit('Ohne');
    const input = form.querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [], configurable: true });
    input.dispatchEvent(new Event('change')); // nothing chosen
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(add).not.toHaveBeenCalled();
    expect(dialogRoot.querySelector('form')).not.toBeNull();
  });

  it('edit dialog: cancel frees the preview URL', async () => {
    await mount();
    const form = openEdit('Ohne');
    const input = form.querySelector('input[type=file]') as HTMLInputElement;
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'a.png', { type: 'image/png' })],
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
    [...form.querySelectorAll('button')].find((b) => b.textContent === 'Abbrechen')?.click();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  });
});

describe('recent tiles and kids tiles with covers', () => {
  it('recent panel shows the cover on the tile when there is one', async () => {
    const root = document.createElement('div');
    renderRecentPanel(root, {
      recent: () => Promise.resolve([withCover('A', 'cover:abcd-1234'), withCover('B', null)]),
      play: () => Promise.resolve(ok(undefined)),
      resolveCover: (ref) => Promise.resolve(ref === null ? null : PNG),
    });
    await flush();
    expect(root.querySelectorAll('li img')).toHaveLength(1);
  });

  describe('kids view', () => {
    const base = (
      mappings: TagMapping[],
      resolveCover: SimpleViewDeps['resolveCover'],
      showCoverArt = true,
    ): SimpleViewDeps => ({
      player: {
        subscribe: () => () => undefined,
        snapshot: () => ({
          status: 'idle',
          trackIndex: 0,
          trackCount: 0,
          title: '',
          subtitle: '',
          kind: null,
          positionMs: 0,
          durationMs: 0,
          shuffled: false,
          repeatMode: 'off',
        }),
        togglePause: () => Promise.resolve(ok(undefined)),
        next: () => Promise.resolve(ok(undefined)),
        previous: () => Promise.resolve(ok(undefined)),
        stop: () => undefined,
      },
      mappings: { list: () => Promise.resolve(ok(mappings)) },
      runTile: () => Promise.resolve(ok(undefined)),
      nfc: {
        isSupported: () => false,
        isActive: () => false,
        start: () => Promise.resolve(ok(undefined)),
      },
      onOutcome: () => () => undefined,
      feedback: { trigger: () => null },
      getSettings: () => ({
        showTrackTitles: true,
        showCoverArt,
        gridColumns: 2,
        allowQuickTilesWithoutTag: true,
        lockButtonsMode: false,
        blockExternalLinks: true,
        maxTiles: 24,
        feedbackDurationMs: 700,
      }),
      resolveCover,
      onParentRequest: () => undefined,
    });
    const action: TagAction = {
      type: 'modifier_sleep_timer',
      durationMinutes: 5,
      finishCurrentTrack: true,
    };

    it('fills the tile with the cover and keeps the title readable on a pill', async () => {
      const root = document.createElement('div');
      renderSimpleView(
        root,
        base(
          [
            makeMapping({
              label: 'Lied',
              action,
              visual: { icon: '', colorToken: '', coverImageRef: 'cover:abcd-1234' },
            }),
          ],
          () => Promise.resolve(PNG),
        ),
      );
      await flush();
      const tile = root.querySelector<HTMLElement>('button[aria-label="Lied"]');
      expect(tile?.querySelector('img')?.getAttribute('src')).toBe(PNG);
      expect(tile?.className).toContain('relative');
      expect(tile?.textContent).toContain('Lied');
    });

    it('shows no cover when switched off, unresolved or absent', async () => {
      const mapping = makeMapping({
        label: 'Lied',
        action,
        visual: { icon: '', colorToken: '', coverImageRef: 'cover:abcd-1234' },
      });
      for (const view of [
        base([mapping], () => Promise.resolve(PNG), false),
        base([mapping], () => Promise.resolve(null)),
        base([makeMapping({ label: 'X', action })], () => Promise.resolve(PNG)),
        base([mapping], undefined),
      ]) {
        const root = document.createElement('div');
        renderSimpleView(root, view);
        await flush();
        expect(root.querySelector('button[aria-label] img')).toBeNull();
      }
    });
  });
});

describe('assign dialog: YouTube title lookup', () => {
  let root: HTMLElement;
  let onDone: ReturnType<typeof vi.fn<(message: string) => void>>;
  const submit = vi.fn<AssignDialogDeps['submit']>();
  const meta = vi.fn<(url: string) => Promise<Result<{ title: string }>>>();
  let timers: Array<() => void>;
  const yt: TagAction = { type: 'youtube_video', videoId: 'dQw4w9WgXcQ', openMode: 'native_app' };

  const open = (withMeta = true) =>
    openAssignDialog(root, {
      mode: 'assign',
      tagKey: 'uid:0485C85A402B80',
      browse: () => Promise.resolve(ok([])),
      fileAction: () => Promise.reject(new Error('unused')),
      folderAction: () => yt,
      youtubeAction: () => ok(yt),
      submit,
      onDone,
      ...(withMeta ? { youtubeMeta: meta } : {}),
      setTimeoutFn: (task) => {
        timers.push(task);
        return timers.length;
      },
      clearTimeoutFn: () => undefined,
    });
  const url = () => root.querySelector('input[type=url]') as HTMLInputElement;
  const label = () => root.querySelector('input[type=text]') as HTMLInputElement;
  const status = () => root.querySelector('[role=status]')?.textContent;
  const type = (value: string) => {
    url().value = value;
    url().dispatchEvent(new Event('input'));
  };

  beforeEach(() => {
    root = document.createElement('div');
    document.body.replaceChildren(root);
    onDone = vi.fn<(message: string) => void>();
    timers = [];
    submit.mockReset().mockImplementation((_a, l) => Promise.resolve(ok({ label: l })));
    meta.mockReset().mockResolvedValue(ok({ title: 'Tolles Lied' }));
  });

  it('looks up the title after typing stops, shows it as the name suggestion and uses it when no name is typed', async () => {
    open();
    type('https://youtu.be/dQw4w9WgXcQ');
    expect(meta).not.toHaveBeenCalled(); // debounced
    timers.at(-1)?.();
    expect(status()).toBe('Titel wird geladen …');
    await flush();
    expect(meta).toHaveBeenCalledWith('https://youtu.be/dQw4w9WgXcQ');
    expect(status()).toBe('Titel gefunden: „Tolles Lied“');
    expect(label().placeholder).toBe('Tolles Lied');
    root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(submit).toHaveBeenCalledWith(yt, 'Tolles Lied');
  });

  it('a typed name wins over the looked-up title', async () => {
    open();
    url().value = 'https://youtu.be/dQw4w9WgXcQ';
    url().dispatchEvent(new Event('change')); // paste / leaving the field looks up at once
    await flush();
    label().value = 'Mein Name';
    root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(submit).toHaveBeenCalledWith(yt, 'Mein Name');
  });

  it('shows gentle hints (offline / failed) instead of blocking errors', async () => {
    open();
    meta.mockResolvedValueOnce(err(createError('ERR_YT_OFFLINE')));
    url().value = 'https://youtu.be/dQw4w9WgXcQ';
    url().dispatchEvent(new Event('change'));
    await flush();
    expect(status()).toContain('Keine Internetverbindung');
    meta.mockResolvedValueOnce(err(createError('ERR_YT_OEMBED_FAILED')));
    url().dispatchEvent(new Event('change'));
    await flush();
    expect(status()).toContain('konnte nicht geladen werden');
    expect(label().placeholder).toBe('');
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(true);
  });

  it('does not ask twice for the same link (typing and then leaving the field)', async () => {
    open();
    type('https://youtu.be/dQw4w9WgXcQ');
    timers.at(-1)?.();
    await flush();
    url().dispatchEvent(new Event('change'));
    await flush();
    expect(meta).toHaveBeenCalledTimes(1);
  });

  it('ignores answers for an outdated link and clears the hint for an empty field', async () => {
    let finishFirst: (value: Result<{ title: string }>) => void = () => undefined;
    meta.mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)));
    open();
    url().value = 'https://youtu.be/AAAAAAAAAAA';
    url().dispatchEvent(new Event('change'));
    url().value = 'https://youtu.be/BBBBBBBBBBB';
    url().dispatchEvent(new Event('change'));
    await flush();
    finishFirst(ok({ title: 'Alt' }));
    await flush();
    expect(label().placeholder).toBe('Tolles Lied'); // the second lookup won
    url().value = '';
    url().dispatchEvent(new Event('change'));
    expect(status()).toBe('');
    expect(label().placeholder).toBe('');
  });

  it('does nothing without the lookup (switched off) and when switching the type', async () => {
    open(false);
    type('https://youtu.be/dQw4w9WgXcQ');
    expect(timers).toHaveLength(0);
    expect(meta).not.toHaveBeenCalled();
    root.replaceChildren();
    open();
    type('https://youtu.be/dQw4w9WgXcQ');
    type('https://youtu.be/dQw4w9WgXcQ'); // a second keystroke restarts the debounce
    expect(timers).toHaveLength(2);
    const select = root.querySelector('select') as HTMLSelectElement;
    select.value = 'sleep';
    select.dispatchEvent(new Event('change'));
    timers.at(-1)?.();
    expect(meta).toHaveBeenCalledTimes(1);
  });

  it('uses the real timers when none are injected', async () => {
    openAssignDialog(root, {
      mode: 'assign',
      tagKey: 'uid:0485C85A402B80',
      browse: () => Promise.resolve(ok([])),
      fileAction: () => Promise.reject(new Error('unused')),
      folderAction: () => yt,
      youtubeAction: () => ok(yt),
      submit,
      onDone,
      youtubeMeta: meta,
    });
    vi.useFakeTimers();
    try {
      type('https://youtu.be/dQw4w9WgXcQ');
      type('https://youtu.be/dQw4w9WgXcQ');
      vi.advanceTimersByTime(700);
      expect(meta).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

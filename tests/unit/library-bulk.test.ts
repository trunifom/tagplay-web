// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LibraryController } from '../../src/app/library-controller';
import type { TagAction } from '../../src/domain/actions/tag-action';
import type { TagMapping } from '../../src/domain/backup/types';
import { createConfigStore } from '../../src/domain/config/config-store';
import { createError } from '../../src/domain/errors';
import { LIBRARY_SORTS, sortLibrary } from '../../src/domain/library/filter';
import type { LibrarySort } from '../../src/domain/library/filter';
import { err, ok } from '../../src/domain/result';
import type { Result } from '../../src/domain/result';
import { createStorageServices } from '../../src/storage/services';
import { renderLibraryPanel } from '../../src/ui/advanced/library-panel';
import type { LibraryPanelDeps } from '../../src/ui/advanced/library-panel';
import { createTestDb, errorCode, makeClock, makeIds, unwrap } from './db-helper';
import type { TestDb } from './db-helper';
import { makeMapping } from './factories';
import { MemoryRepository, loadBundle } from './helpers';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 15; i += 1) await Promise.resolve();
};
const audio = (n: string): TagAction => ({
  type: 'local_audio',
  relativePath: `${n}.mp3`,
  fileName: `${n}.mp3`,
  fileSizeBytes: 1,
  mimeType: 'audio/mpeg',
  resumePlayback: true,
});
const yt: TagAction = { type: 'youtube_video', videoId: 'dQw4w9WgXcQ', openMode: 'native_app' };

describe('sortLibrary', () => {
  const a = makeMapping({ label: 'Äpfel', action: audio('a'), createdAt: '2026-11-03T00:00:00Z' });
  const b = makeMapping({ label: 'Birnen', action: yt, createdAt: '2026-11-01T00:00:00Z' });
  const c = makeMapping({
    label: 'zitrone',
    action: audio('c'),
    createdAt: '2026-11-02T00:00:00Z',
  });
  const labels = (order: LibrarySort) => sortLibrary([c, a, b], order).map((m) => m.label);

  it('sorts by name (case- and umlaut-aware) in both directions', () => {
    expect(labels('name')).toEqual(['Äpfel', 'Birnen', 'zitrone']);
    expect(labels('name_desc')).toEqual(['zitrone', 'Birnen', 'Äpfel']);
  });
  it('sorts by creation date', () => {
    expect(labels('newest')).toEqual(['Äpfel', 'zitrone', 'Birnen']);
    expect(labels('oldest')).toEqual(['Birnen', 'zitrone', 'Äpfel']);
  });
  it('groups by action type and sorts by name inside a group', () => {
    expect(labels('type')).toEqual(['Äpfel', 'zitrone', 'Birnen']);
  });
  it('never changes its input and covers every sort order', () => {
    const input = [c, a, b];
    sortLibrary(input, 'name');
    expect(input.map((m) => m.label)).toEqual(['zitrone', 'Äpfel', 'Birnen']);
    for (const order of LIBRARY_SORTS) expect(sortLibrary(input, order)).toHaveLength(3);
  });
  it('breaks ties by name', () => {
    const same = '2026-11-05T00:00:00Z';
    const x = makeMapping({ label: 'B', createdAt: same, action: yt });
    const y = makeMapping({ label: 'A', createdAt: same, action: yt });
    expect(sortLibrary([x, y], 'newest').map((m) => m.label)).toEqual(['A', 'B']);
    expect(sortLibrary([x, y], 'oldest').map((m) => m.label)).toEqual(['A', 'B']);
  });
});

describe('LibraryController: bulk actions', () => {
  let ctx: TestDb;
  let library: LibraryController;
  let changes: number;
  let ids: string[];

  beforeEach(async () => {
    ctx = createTestDb();
    const store = await createConfigStore({
      project: loadBundle(),
      environment: 'dev',
      repository: new MemoryRepository(),
    });
    const services = createStorageServices({
      db: ctx.db,
      store,
      appVersion: 't',
      now: makeClock().now,
      newId: makeIds('m'),
    });
    library = new LibraryController({
      mappings: services.mappings,
      history: services.history,
      run: () => Promise.resolve(ok(undefined)),
    });
    ids = [];
    for (const n of ['a', 'b', 'c']) {
      ids.push(
        unwrap(
          await library.assign(
            `uid:04${n.charCodeAt(0).toString(16).padStart(2, '0')}AABBCC`,
            audio(n),
          ),
        ).id,
      );
    }
    changes = 0;
    library.subscribe(() => {
      changes += 1;
    });
  });
  afterEach(async () => {
    await ctx.dispose();
  });

  it('switches many tags off and on with one notification', async () => {
    expect(unwrap(await library.setEnabledMany(ids, false))).toBe(3);
    expect(changes).toBe(1);
    expect(unwrap(await library.load()).mappings.every((m) => !m.enabled)).toBe(true);
    expect(unwrap(await library.setEnabledMany(ids.slice(0, 2), true))).toBe(2);
    expect(unwrap(await library.load()).mappings.filter((m) => m.enabled)).toHaveLength(2);
  });

  it('deletes many tags and skips unknown ids', async () => {
    expect(unwrap(await library.removeMany([...ids.slice(0, 2), 'unknown']))).toBe(2);
    expect(unwrap(await library.load()).mappings).toHaveLength(1);
    expect(changes).toBe(1);
  });

  it('tries every id, reports the first failure and notifies only when something changed', async () => {
    const result = await library.setEnabledMany(
      [...ids.slice(0, 1), 'unknown', ...ids.slice(1)],
      false,
    );
    expect(errorCode(result)).toBe('ERR_CONFIG_SCHEMA_INVALID');
    expect(
      (await library.load()).ok && unwrap(await library.load()).mappings.filter((m) => !m.enabled),
    ).toHaveLength(3);
    changes = 0;
    expect(errorCode(await library.setEnabledMany(['unknown'], true))).toBe(
      'ERR_CONFIG_SCHEMA_INVALID',
    );
    expect(changes).toBe(0);
  });

  it('removeMany reports storage failures', async () => {
    const failing = new LibraryController({
      mappings: {
        list: () => Promise.resolve(ok([])),
        create: () => Promise.reject(new Error('unused')),
        update: () => Promise.reject(new Error('unused')),
        delete: () => Promise.resolve(err(createError('ERR_STORAGE_UNAVAILABLE'))),
      },
      history: {
        list: () => Promise.resolve(ok([])),
        count: () => Promise.resolve(ok(0)),
        clear: () => Promise.resolve(ok(undefined)),
      },
      run: () => Promise.resolve(ok(undefined)),
    });
    expect(errorCode(await failing.removeMany(['x']))).toBe('ERR_STORAGE_UNAVAILABLE');
  });
});

describe('library panel: sorting, selection mode and paging', () => {
  let root: HTMLElement;
  let dialogRoot: HTMLElement;
  let mappings: TagMapping[];
  const setEnabled = vi.fn<(ids: readonly string[], enabled: boolean) => Promise<Result<number>>>();
  const remove = vi.fn<(ids: readonly string[]) => Promise<Result<number>>>();
  let pageSize: number;

  const mount = async (extra: Partial<LibraryPanelDeps> = {}) => {
    const handle = renderLibraryPanel(root, {
      load: () => Promise.resolve(ok({ mappings, brokenIds: new Set<string>() })),
      play: () => Promise.resolve(ok(undefined)),
      edit: () => Promise.reject(new Error('unused')),
      remove: () => Promise.resolve(ok(undefined)),
      relink: () => undefined,
      dialogRoot,
      getSettings: () => ({ defaultSort: 'name', pageSize }),
      bulk: { setEnabled, remove },
      ...extra,
    });
    await flush();
    return handle;
  };
  const labels = () => [...root.querySelectorAll('li p.font-semibold')].map((p) => p.textContent);
  const button = (text: string | RegExp) =>
    [...root.querySelectorAll('button')].find((b) =>
      typeof text === 'string' ? b.textContent === text : text.test(b.textContent ?? ''),
    );

  beforeEach(() => {
    root = document.createElement('div');
    dialogRoot = document.createElement('div');
    document.body.replaceChildren(root, dialogRoot);
    mappings = ['Charlie', 'Alpha', 'Bravo', 'Delta', 'Echo'].map((label, i) =>
      makeMapping({ label, action: audio(label), createdAt: `2026-11-0${i + 1}T00:00:00Z` }),
    );
    pageSize = 3;
    setEnabled.mockReset().mockResolvedValue(ok(2));
    remove.mockReset().mockResolvedValue(ok(2));
  });

  it('starts with the configured sort order and re-sorts live', async () => {
    await mount({ getSettings: () => ({ defaultSort: 'newest', pageSize: 10 }) });
    expect(labels()).toEqual(['Echo', 'Delta', 'Bravo', 'Alpha', 'Charlie']);
    const select = root.querySelector('select') as HTMLSelectElement;
    select.value = 'name_desc';
    select.dispatchEvent(new Event('change'));
    expect(labels()).toEqual(['Echo', 'Delta', 'Charlie', 'Bravo', 'Alpha']);
  });

  it('draws the list page by page and adds the next page on demand', async () => {
    await mount();
    expect(labels()).toEqual(['Alpha', 'Bravo', 'Charlie']);
    const more = button(/Mehr anzeigen/) as HTMLButtonElement;
    expect(more.textContent).toBe('Mehr anzeigen (2 weitere)');
    expect(more.hidden).toBe(false);
    more.click();
    expect(labels()).toHaveLength(5);
    expect(more.hidden).toBe(true);
    // a new search starts at the first page again
    const search = root.querySelector('input[type=search]') as HTMLInputElement;
    search.value = 'a';
    search.dispatchEvent(new Event('input'));
    expect(labels().length).toBeLessThanOrEqual(3);
  });

  it('loads the next page by itself when the button scrolls into view', async () => {
    let observe: (entries: Array<{ isIntersecting: boolean }>) => void = () => undefined;
    class FakeObserver {
      constructor(callback: (entries: Array<{ isIntersecting: boolean }>) => void) {
        observe = callback;
      }
      observe(): void {}
    }
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    try {
      await mount();
      expect(labels()).toHaveLength(3);
      observe([{ isIntersecting: false }]);
      expect(labels()).toHaveLength(3);
      observe([{ isIntersecting: true }]);
      expect(labels()).toHaveLength(5);
      observe([{ isIntersecting: true }]); // nothing left: no endless loop
      expect(labels()).toHaveLength(5);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('works without settings (defaults) and without bulk support', async () => {
    await mount({ getSettings: undefined, bulk: undefined });
    expect(labels()).toHaveLength(5);
    expect(button('Auswählen')).toBeUndefined();
  });

  it('selection mode: choose single tags, all, none; single-card actions are hidden meanwhile', async () => {
    await mount({ getSettings: () => ({ defaultSort: 'name', pageSize: 10 }) });
    expect(root.querySelectorAll('li button').length).toBeGreaterThan(0);
    (button('Auswählen') as HTMLButtonElement).click();
    expect(root.querySelectorAll('li button')).toHaveLength(0);
    expect(button('Fertig')?.getAttribute('aria-pressed')).toBe('true');
    const boxes = [...root.querySelectorAll<HTMLInputElement>('li input[type=checkbox]')];
    expect(boxes).toHaveLength(5);
    expect(root.textContent).toContain('0 Tags ausgewählt');
    boxes[0]?.click();
    boxes[1]?.click();
    expect(root.textContent).toContain('2 Tags ausgewählt');
    boxes[1]?.click();
    expect(root.textContent).toContain('1 Tag ausgewählt');
    (button(/Alle 5 auswählen/) as HTMLButtonElement).click();
    expect(root.textContent).toContain('5 Tags ausgewählt');
    (button('Keine') as HTMLButtonElement).click();
    expect(root.textContent).toContain('0 Tags ausgewählt');
    (button('Fertig') as HTMLButtonElement).click();
    expect(root.querySelectorAll('li input[type=checkbox]')).toHaveLength(0);
  });

  it('"select all" covers every match of the filter, not only the drawn page', async () => {
    await mount(); // page size 3, five tags
    (button('Auswählen') as HTMLButtonElement).click();
    (button(/Alle 5 auswählen/) as HTMLButtonElement).click();
    (button('Deaktivieren') as HTMLButtonElement).click();
    await flush();
    expect(setEnabled).toHaveBeenCalledWith(
      expect.arrayContaining(mappings.map((m) => m.id)),
      false,
    );
    expect(setEnabled.mock.calls[0]?.[0]).toHaveLength(5);
  });

  it('bulk enable/disable report the result and leave the selection empty', async () => {
    await mount({ getSettings: () => ({ defaultSort: 'name', pageSize: 10 }) });
    (button('Auswählen') as HTMLButtonElement).click();
    root.querySelectorAll<HTMLInputElement>('li input[type=checkbox]')[0]?.click();
    (button('Aktivieren') as HTMLButtonElement).click();
    await flush();
    expect(setEnabled).toHaveBeenCalledWith([expect.any(String)], true);
    expect(root.querySelector('[role=status]')?.textContent).toBe('2 Tags aktiviert.');
    expect(root.textContent).toContain('0 Tags ausgewählt');
    root.querySelectorAll<HTMLInputElement>('li input[type=checkbox]')[0]?.click();
    (button('Deaktivieren') as HTMLButtonElement).click();
    await flush();
    expect(root.querySelector('[role=status]')?.textContent).toBe('2 Tags deaktiviert.');
  });

  it('bulk actions without a selection only ask for one', async () => {
    await mount();
    (button('Auswählen') as HTMLButtonElement).click();
    (button('Aktivieren') as HTMLButtonElement).click();
    expect(root.querySelector('[role=status]')?.textContent).toBe('Bitte zuerst Tags auswählen.');
    (button('Löschen') as HTMLButtonElement).click();
    expect(dialogRoot.querySelector('[role=alertdialog]')).toBeNull();
    expect(setEnabled).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('bulk delete asks first, cancel keeps everything, yes deletes', async () => {
    await mount({ getSettings: () => ({ defaultSort: 'name', pageSize: 10 }) });
    (button('Auswählen') as HTMLButtonElement).click();
    root.querySelectorAll<HTMLInputElement>('li input[type=checkbox]')[0]?.click();
    root.querySelectorAll<HTMLInputElement>('li input[type=checkbox]')[1]?.click();
    (button('Löschen') as HTMLButtonElement).click();
    expect(dialogRoot.textContent).toContain('2 Tags wirklich löschen?');
    (
      [...dialogRoot.querySelectorAll('button')].find(
        (b) => b.textContent === 'Abbrechen',
      ) as HTMLButtonElement
    ).click();
    expect(remove).not.toHaveBeenCalled();
    (button('Löschen') as HTMLButtonElement).click();
    (
      [...dialogRoot.querySelectorAll('button')].find(
        (b) => b.textContent === 'Ja, löschen',
      ) as HTMLButtonElement
    ).click();
    await flush();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(root.querySelector('[role=status]')?.textContent).toBe('2 Tags gelöscht.');
  });

  it('a failing bulk action is shown as a friendly message', async () => {
    setEnabled.mockResolvedValue(err(createError('ERR_STORAGE_UNAVAILABLE')));
    await mount({ getSettings: () => ({ defaultSort: 'name', pageSize: 10 }) });
    (button('Auswählen') as HTMLButtonElement).click();
    root.querySelectorAll<HTMLInputElement>('li input[type=checkbox]')[0]?.click();
    (button('Deaktivieren') as HTMLButtonElement).click();
    await flush();
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(false);
  });

  it('a new search drops selected tags that are no longer shown, so "Delete" cannot hit invisible tags', async () => {
    await mount({ getSettings: () => ({ defaultSort: 'name', pageSize: 10 }) });
    (button('Auswählen') as HTMLButtonElement).click();
    (button(/Alle 5 auswählen/) as HTMLButtonElement).click();
    expect(root.textContent).toContain('5 Tags ausgewählt');
    const search = root.querySelector('input[type=search]') as HTMLInputElement;
    search.value = 'Alpha';
    search.dispatchEvent(new Event('input'));
    expect(labels()).toEqual(['Alpha']);
    expect(root.textContent).toContain('1 Tag ausgewählt');
    (button('Löschen') as HTMLButtonElement).click();
    expect(dialogRoot.textContent).toContain('1 Tags wirklich löschen?'); // not 5
  });

  it('a new filter drops hidden selections but keeps the visible ones', async () => {
    mappings = [
      makeMapping({ label: 'Song', action: audio('Song') }),
      makeMapping({ label: 'Control' }), // an admin card: shown by the "Steuerkarten" filter
    ];
    await mount({ getSettings: () => ({ defaultSort: 'name', pageSize: 10 }) });
    (button('Auswählen') as HTMLButtonElement).click();
    (button(/Alle 2 auswählen/) as HTMLButtonElement).click();
    expect(root.textContent).toContain('2 Tags ausgewählt');
    (button('Steuerkarten') as HTMLButtonElement).click();
    expect(labels()).toEqual(['Control']);
    expect(root.textContent).toContain('1 Tag ausgewählt');
  });

  it('ignores a second click while a bulk action is still running', async () => {
    let finish: (value: Result<number>) => void = () => undefined;
    setEnabled.mockReset().mockReturnValue(
      new Promise<Result<number>>((resolve) => {
        finish = resolve;
      }),
    );
    await mount({ getSettings: () => ({ defaultSort: 'name', pageSize: 10 }) });
    (button('Auswählen') as HTMLButtonElement).click();
    root.querySelectorAll<HTMLInputElement>('li input[type=checkbox]')[0]?.click();
    (button('Aktivieren') as HTMLButtonElement).click();
    (button('Aktivieren') as HTMLButtonElement).click(); // double click
    expect(setEnabled).toHaveBeenCalledTimes(1);
    finish(ok(1));
    await flush();
    root.querySelectorAll<HTMLInputElement>('li input[type=checkbox]')[0]?.click();
    (button('Aktivieren') as HTMLButtonElement).click(); // free again afterwards
    expect(setEnabled).toHaveBeenCalledTimes(2);
  });

  it('tags selected while the action ran stay selected', async () => {
    let finish: (value: Result<number>) => void = () => undefined;
    setEnabled.mockReset().mockReturnValue(
      new Promise<Result<number>>((resolve) => {
        finish = resolve;
      }),
    );
    await mount({ getSettings: () => ({ defaultSort: 'name', pageSize: 10 }) });
    (button('Auswählen') as HTMLButtonElement).click();
    const boxes = () => root.querySelectorAll<HTMLInputElement>('li input[type=checkbox]');
    boxes()[0]?.click();
    (button('Aktivieren') as HTMLButtonElement).click();
    boxes()[1]?.click(); // selected while the first action still runs
    finish(ok(1));
    await flush();
    expect(root.textContent).toContain('1 Tag ausgewählt');
  });

  it('drops selected tags that disappeared when the list reloads', async () => {
    const handle = await mount({ getSettings: () => ({ defaultSort: 'name', pageSize: 10 }) });
    (button('Auswählen') as HTMLButtonElement).click();
    (button(/Alle 5 auswählen/) as HTMLButtonElement).click();
    mappings = mappings.slice(0, 3);
    await handle.refresh();
    expect(root.textContent).toContain('3 Tags ausgewählt');
  });
});

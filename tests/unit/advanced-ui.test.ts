// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createError } from '../../src/domain/errors';
import { err, ok } from '../../src/domain/result';
import type { NormalizedTag } from '../../src/domain/nfc/normalizer';
import { formatDateTime, shortTagKey } from '../../src/ui/shared/dom';
import { setLanguage } from '../../src/ui/shared/i18n';
import { renderDiagnosticsPanel } from '../../src/ui/advanced/diagnostics-panel';
import type { DiagnosticsPanelDeps } from '../../src/ui/advanced/diagnostics-panel';
import { renderRecentPanel } from '../../src/ui/advanced/recent-panel';
import { TAB_ORDER, renderTabShell } from '../../src/ui/advanced/tab-shell';
import { makeMapping } from './factories';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

describe('dom helpers', () => {
  it('formats dates and keeps unparsable text', () => {
    expect(formatDateTime('2026-11-30T09:05:00Z')).toMatch(/\d/);
    expect(formatDateTime('gestern')).toBe('gestern');
  });
  it('formats dates in the interface language unless a locale is given', () => {
    const iso = '2026-11-30T21:05:00Z';
    try {
      setLanguage('en');
      const english = formatDateTime(iso);
      setLanguage('de');
      const german = formatDateTime(iso);
      expect(german).toBe(formatDateTime(iso, 'de-CH'));
      expect(english).toBe(formatDateTime(iso, 'en-GB'));
      expect(english).not.toBe(german);
      expect(formatDateTime(iso, 'en-US')).not.toBe(english);
    } finally {
      setLanguage('de');
    }
  });
  it('shortens tag keys', () => {
    expect(shortTagKey('uid:0485C85A402B80')).toBe('…402B80');
    expect(shortTagKey('uid:04AB')).toBe('04AB');
  });
});

describe('tab shell', () => {
  let root: HTMLElement;
  const memory = () => {
    const data = new Map<string, string>();
    return {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        data.set(k, v);
      },
    };
  };
  beforeEach(() => {
    root = document.createElement('div');
    document.body.replaceChildren(root);
  });

  const tabs = () => [...root.querySelectorAll<HTMLButtonElement>('[role=tab]')];

  it('renders four accessible tabs with matching panels and shows only the first', () => {
    const shell = renderTabShell(root);
    expect(tabs()).toHaveLength(4);
    expect(root.querySelector('[role=tablist]')?.getAttribute('aria-label')).toBe('Bereiche');
    for (const tab of tabs()) {
      const panel = root.querySelector(`#${tab.getAttribute('aria-controls')}`);
      expect(panel?.getAttribute('role')).toBe('tabpanel');
      expect(panel?.getAttribute('aria-labelledby')).toBe(tab.id);
    }
    expect(shell.selected()).toBe('start');
    expect(TAB_ORDER.map((id) => shell.panels[id].hidden)).toEqual([false, true, true, true]);
    expect(tabs().map((t) => t.tabIndex)).toEqual([0, -1, -1, -1]); // roving tabindex
  });

  it('selects by click, reports the change once and remembers the tab', () => {
    const storage = memory();
    const onSelect = vi.fn();
    const shell = renderTabShell(root, { storage, onSelect });
    tabs()[2]?.click();
    tabs()[2]?.click(); // same tab again: no second callback
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('history');
    expect(shell.panels.history.hidden).toBe(false);
    expect(tabs()[2]?.getAttribute('aria-selected')).toBe('true');
    expect(storage.getItem('tagplay.advanced.tab')).toBe('history');

    root.replaceChildren();
    expect(renderTabShell(root, { storage }).selected()).toBe('history'); // restored
  });

  it('ignores unknown remembered values and survives blocked storage', () => {
    const bogus = { getItem: () => 'nonsense', setItem: () => undefined };
    expect(renderTabShell(root, { storage: bogus }).selected()).toBe('start');
    root.replaceChildren();
    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const shell = renderTabShell(root, { storage: blocked, initial: 'library' });
    expect(shell.selected()).toBe('library');
    expect(() => {
      shell.select('settings');
    }).not.toThrow();
    expect(shell.selected()).toBe('settings');
  });

  it('moves with arrow keys, wraps around and supports Home and End', () => {
    const shell = renderTabShell(root);
    const bar = root.querySelector('[role=tablist]') as HTMLElement;
    const press = (key: string) =>
      bar.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    press('ArrowRight');
    expect(shell.selected()).toBe('library');
    press('ArrowLeft');
    press('ArrowLeft'); // wraps to the last
    expect(shell.selected()).toBe('settings');
    press('ArrowRight'); // wraps to the first
    expect(shell.selected()).toBe('start');
    press('End');
    expect(shell.selected()).toBe('settings');
    press('Home');
    expect(shell.selected()).toBe('start');
    press('a'); // other keys do nothing
    expect(shell.selected()).toBe('start');
  });
});

describe('recent panel', () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement('div');
  });

  it('shows tiles for recently used tags and starts them with one tap', async () => {
    const a = makeMapping({
      label: 'Pumuckl',
      visual: { icon: '🐻', colorToken: 'tile-1', coverImageRef: null },
    });
    const b = makeMapping({
      label: 'Schlaf',
      action: { type: 'modifier_sleep_timer', durationMinutes: 5, finishCurrentTrack: true },
    });
    const play = vi.fn(() => Promise.resolve(ok(undefined)));
    const recent = vi.fn(() => Promise.resolve([a, b]));
    renderRecentPanel(root, { recent, play });
    await flush();
    expect(recent).toHaveBeenCalledWith(6);
    expect(root.querySelectorAll('li')).toHaveLength(2);
    expect(root.textContent).toContain('🐻');
    expect(root.textContent).toContain('😴'); // default badge icon
    root.querySelector<HTMLButtonElement>('[aria-label="Abspielen: Pumuckl"]')?.click();
    await flush();
    expect(play).toHaveBeenCalledWith(a);
  });

  it('shows an empty hint and friendly errors', async () => {
    const mapping = makeMapping({ label: 'X' });
    let list = [] as ReturnType<typeof makeMapping>[];
    const play = vi.fn(() => Promise.resolve(err(createError('ERR_MEDIA_FILE_NOT_FOUND'))));
    const handle = renderRecentPanel(root, { recent: () => Promise.resolve(list), play, limit: 3 });
    await flush();
    expect(root.querySelector<HTMLElement>('p:not([role])')?.hidden).toBe(false);
    list = [mapping];
    await handle.refresh();
    expect((root.querySelectorAll('p')[1] as HTMLElement).hidden).toBe(true);
    root.querySelector('button')?.click();
    await flush();
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(false);
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Datei');
    play.mockResolvedValueOnce(ok(undefined) as never);
    root.querySelector('button')?.click();
    await flush();
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(true);
  });
});

describe('diagnostics panel', () => {
  let root: HTMLElement;
  let flags: { showTagInspector: boolean; enableLogExport: boolean };
  let tagListener: (tag: NormalizedTag) => void;
  let entries: number;
  const save = vi.fn<DiagnosticsPanelDeps['save']>();
  const clear = vi.fn();
  const mount = () =>
    renderDiagnosticsPanel(root, {
      onTag: (listener) => {
        tagListener = listener;
        return () => undefined;
      },
      getFlags: () => flags,
      log: {
        count: () => entries,
        exportJson: () => '{"entries":[]}',
        clear: clear.mockImplementation(() => {
          entries = 0;
        }),
      },
      save,
      now: () => new Date('2026-11-30T09:05:07Z'),
    });

  beforeEach(() => {
    root = document.createElement('div');
    flags = { showTagInspector: true, enableLogExport: true };
    entries = 7;
    save.mockReset();
    save.mockResolvedValue(ok(undefined));
  });

  it('shows the inspector facts for the last tag and explains random UIDs', () => {
    mount();
    expect(root.textContent).toContain('Noch kein Tag gescannt');
    tagListener({
      tagKey: 'uid:0485C85A402B80',
      uidHex: '0485C85A402B80',
      byteLength: 7,
      isRandomUid: false,
      techHint: 'NFC_A_NTAG',
    });
    expect(root.textContent).toContain('04:85:C8:5A:40:2B:80');
    expect(root.textContent).toContain('80:2B:40:5A:C8:85:04');
    expect(root.textContent).toContain('7 Bytes');
    expect(root.textContent).toContain('Die Nummer wirkt stabil.');
    tagListener({
      tagKey: 'uid:08A1B2C3',
      uidHex: '08A1B2C3',
      byteLength: 4,
      isRandomUid: true,
      techHint: 'NFC_A_GENERIC',
    });
    expect(root.textContent).toContain('Zufalls-UID');
    expect(root.textContent).toContain('Bankkarten');
  });

  it('follows the flags: inspector and export can be switched off', () => {
    const handle = mount();
    flags = { showTagInspector: false, enableLogExport: false };
    handle.refresh();
    expect((root.querySelector('section') as HTMLElement).hidden).toBe(true);
    expect(root.textContent).toContain('Der Export ist in den Einstellungen ausgeschaltet.');
    const exportButton = [...root.querySelectorAll('button')].find(
      (b) => b.textContent === 'Log exportieren',
    );
    expect(exportButton?.hidden).toBe(true);
  });

  it('exports the log under a time-stamped name and reports failures', async () => {
    mount();
    const button = [...root.querySelectorAll('button')].find(
      (b) => b.textContent === 'Log exportieren',
    );
    expect(root.textContent).toContain('7 Einträge im Log');
    button?.click();
    await flush();
    expect(save).toHaveBeenCalledWith({
      fileName: 'tagplay-log-2026-11-30-09-05-07.json',
      content: '{"entries":[]}',
    });
    expect(root.textContent).toContain('Das Log wurde gespeichert.');
    save.mockResolvedValue(err(createError('ERR_STORAGE_QUOTA_EXCEEDED')));
    button?.click();
    await flush();
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(false);
    save.mockResolvedValue(ok(undefined));
    button?.click();
    await flush();
    expect(root.querySelector<HTMLElement>('[role=alert]')?.hidden).toBe(true);
  });

  it('clears the log and updates the counter', () => {
    mount();
    [...root.querySelectorAll('button')].find((b) => b.textContent === 'Log leeren')?.click();
    expect(clear).toHaveBeenCalled();
    expect(root.textContent).toContain('0 Einträge im Log');
    expect(root.textContent).toContain('Das Log wurde geleert.');
  });

  it('offers the NFC and Tonie help as collapsible sections', () => {
    mount();
    const titles = [...root.querySelectorAll('details summary')].map((s) => s.textContent);
    expect(titles).toContain('Tonie-Figuren');
    expect(titles).toContain('Bankkarten und Zufalls-UID');
    expect(root.querySelectorAll('details').length).toBeGreaterThanOrEqual(5);
  });

  it('uses the real clock for the file name when none is injected', async () => {
    const real = renderDiagnosticsPanel(document.createElement('div'), {
      onTag: () => () => undefined,
      getFlags: () => flags,
      log: { count: () => 0, exportJson: () => '{}', clear: () => undefined },
      save,
    });
    expect(real.refresh).toBeTypeOf('function');
    const host = document.createElement('div');
    renderDiagnosticsPanel(host, {
      onTag: () => () => undefined,
      getFlags: () => flags,
      log: { count: () => 0, exportJson: () => '{}', clear: () => undefined },
      save,
    });
    [...host.querySelectorAll('button')].find((b) => b.textContent === 'Log exportieren')?.click();
    await flush();
    expect(save.mock.calls.at(-1)?.[0].fileName).toMatch(
      /^tagplay-log-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}\.json$/,
    );
  });
});

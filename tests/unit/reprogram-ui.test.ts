// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TagAction } from '../../src/domain/actions/tag-action';
import type { TagMapping } from '../../src/domain/backup/types';
import { ok } from '../../src/domain/result';
import { actionSummary } from '../../src/domain/library/filter';
import { openAssignDialog } from '../../src/ui/advanced/assign-dialog';
import type { AssignDialogDeps } from '../../src/ui/advanced/assign-dialog';
import { renderHistoryPanel } from '../../src/ui/advanced/history-panel';
import type { HistoryPanelDeps } from '../../src/ui/advanced/history-panel';
import { renderLibraryPanel } from '../../src/ui/advanced/library-panel';
import type { LibraryPanelDeps } from '../../src/ui/advanced/library-panel';
import { renderScanPanel } from '../../src/ui/shared/scan-panel';
import type { ScanOutcomeListener } from '../../src/domain/scan/pipeline';
import { makeHistory, makeMapping } from './factories';

/** Re-programming existing tags and the edit mode of the scan panel. */

const flush = async (): Promise<void> => {
  for (let i = 0; i < 15; i += 1) await Promise.resolve();
};
const button = (root: ParentNode, text: string | RegExp) =>
  [...root.querySelectorAll('button')].find((b) =>
    typeof text === 'string' ? b.textContent === text : text.test(b.textContent ?? ''),
  );

const stub: TagAction = { type: 'modifier_admin_mode' };
const yt: TagAction = { type: 'youtube_video', videoId: 'dQw4w9WgXcQ', openMode: 'native_app' };

describe('library panel: "Reassign" button', () => {
  let root: HTMLElement;
  let mappings: TagMapping[];
  const reprogram = vi.fn();

  const mount = async (withReprogram: boolean) => {
    renderLibraryPanel(root, {
      load: () => Promise.resolve(ok({ mappings, brokenIds: new Set<string>() })),
      play: () => Promise.resolve(ok(undefined)),
      edit: () => Promise.reject(new Error('unused')),
      remove: () => Promise.resolve(ok(undefined)),
      relink: () => undefined,
      ...(withReprogram ? { reprogram } : {}),
      dialogRoot: document.createElement('div'),
      getSettings: () => ({ defaultSort: 'name', pageSize: 50 }),
    } satisfies LibraryPanelDeps);
    await flush();
  };

  beforeEach(() => {
    root = document.createElement('div');
    document.body.replaceChildren(root);
    reprogram.mockReset();
    mappings = [makeMapping({ label: 'Tanzlied', action: yt })];
  });

  it('is offered on every tag, also for non-local actions, and hands the mapping over', async () => {
    await mount(true);
    const reassign = button(root, /Neu zuordnen/);
    expect(reassign).toBeDefined();
    expect(reassign?.getAttribute('aria-label')).toBe('Neu zuordnen: Tanzlied');
    reassign?.click();
    expect(reprogram).toHaveBeenCalledWith(mappings[0]);
  });

  it('is not shown without a handler', async () => {
    await mount(false);
    expect(button(root, /Neu zuordnen/)).toBeUndefined();
  });
});

describe('history panel: assign and reassign buttons', () => {
  let root: HTMLElement;
  const assign = vi.fn();
  const reprogram = vi.fn();
  const known = makeMapping({ label: 'Pumuckl', action: yt });

  const mount = async (
    overrides: Partial<HistoryPanelDeps>,
    rows = [makeHistory({ mappingId: null })],
  ) => {
    renderHistoryPanel(root, {
      list: () => Promise.resolve(ok(rows)),
      count: () => Promise.resolve(ok(rows.length)),
      clear: () => Promise.resolve(ok(undefined)),
      findMapping: (id) => Promise.resolve(id === known.id ? known : null),
      isBroken: () => false,
      relink: () => undefined,
      getPageSize: () => 10,
      dialogRoot: document.createElement('div'),
      ...overrides,
    });
    await flush();
  };

  beforeEach(() => {
    root = document.createElement('div');
    document.body.replaceChildren(root);
    assign.mockReset();
    reprogram.mockReset();
  });

  it('offers "Assign" for a scanned tag that has no mapping', async () => {
    await mount({ assign, reprogram, findByTagKey: () => Promise.resolve(null) });
    button(root, /Zuordnen/)?.click();
    expect(assign).toHaveBeenCalledWith('uid:04112233445566');
    expect(button(root, /Neu zuordnen/)).toBeUndefined();
  });

  it('offers "Reassign" when the tag was assigned since the scan (found by tag key)', async () => {
    await mount({ assign, reprogram, findByTagKey: () => Promise.resolve(known) });
    expect(button(root, /^➕/)).toBeUndefined();
    button(root, /Neu zuordnen/)?.click();
    expect(reprogram).toHaveBeenCalledWith(known);
  });

  it('offers "Reassign" for an entry that points at a mapping', async () => {
    await mount({ assign, reprogram }, [makeHistory({ mappingId: known.id })]);
    button(root, /Neu zuordnen/)?.click();
    expect(reprogram).toHaveBeenCalledWith(known);
  });

  it('shows nothing without handlers, and no "Reassign" without a reprogram handler', async () => {
    await mount({});
    expect(root.querySelectorAll('li button')).toHaveLength(0);
    root.replaceChildren();
    await mount({ assign, findByTagKey: () => Promise.resolve(known) });
    expect(root.querySelectorAll('li button')).toHaveLength(0);
  });

  it('shows no "Assign" without an assign handler', async () => {
    await mount({ reprogram, findByTagKey: () => Promise.resolve(null) });
    expect(root.querySelectorAll('li button')).toHaveLength(0);
  });
});

describe('assign dialog: reprogram mode', () => {
  let root: HTMLElement;
  const submit = vi.fn<AssignDialogDeps['submit']>();
  const onDone = vi.fn();

  const open = (mode: AssignDialogDeps['mode'] = 'reprogram') =>
    openAssignDialog(root, {
      mode,
      tagKey: 'uid:0485C85A402B80',
      currentLabel: 'Pumuckl',
      currentSummary: actionSummary(yt),
      browse: () => Promise.resolve(ok([])),
      fileAction: () => Promise.reject(new Error('unused')),
      folderAction: () => stub,
      youtubeAction: () => ok(stub),
      submit,
      onDone,
      webhooks: { timeoutMs: 4000 },
    });
  const typeOptions = () =>
    [...(root.querySelectorAll('select')[0]?.querySelectorAll('option') ?? [])].map((o) => o.value);

  beforeEach(() => {
    root = document.createElement('div');
    document.body.replaceChildren(root);
    submit
      .mockReset()
      .mockImplementation((_a, l) => Promise.resolve(ok({ label: l || 'Pumuckl' })));
    onDone.mockReset();
  });

  it('says what is replaced, offers every type (not only files) and keeps the name field', () => {
    open();
    expect(root.querySelector('h2')?.textContent).toBe('Tag neu programmieren');
    expect(root.textContent).toContain('Pumuckl');
    expect(root.textContent).toContain('Bisher: dQw4w9WgXcQ');
    expect(root.textContent).toContain('Leer lassen: der bisherige Name bleibt.');
    expect(typeOptions()).toEqual([
      'youtube',
      'file',
      'folder',
      'sleep',
      'control',
      'admin',
      'webhook',
    ]);
    expect(root.querySelector('input[type=text]')).not.toBeNull();
  });

  it('stores the new action and reports "reprogrammed"', async () => {
    open();
    const select = root.querySelectorAll('select')[0] as HTMLSelectElement;
    select.value = 'admin';
    select.dispatchEvent(new Event('change'));
    root.querySelector('form')?.dispatchEvent(new Event('submit', { cancelable: true }));
    await flush();
    expect(submit).toHaveBeenCalledWith({ type: 'modifier_admin_mode' }, '');
    expect(onDone).toHaveBeenCalledWith('„Pumuckl“ wurde neu programmiert.');
    expect(root.querySelector('form')).toBeNull(); // closed
  });

  it('does not show the "currently" line in the other modes', () => {
    open('assign');
    expect(root.textContent).not.toContain('Bisher:');
    root.replaceChildren();
    open('relink');
    expect(root.textContent).not.toContain('Bisher:');
    expect(typeOptions()).toEqual(['file', 'folder']);
  });
});

describe('scan panel: edit mode', () => {
  const tag = {
    tagKey: 'uid:04112233445566',
    uidHex: '04112233445566',
    byteLength: 7,
    isRandomUid: false,
    techHint: 'NFC_A_NTAG',
  } as const;

  function mount(withSwitch: boolean) {
    document.body.replaceChildren();
    let emit: ScanOutcomeListener = () => undefined;
    const source = (kind: 'web_nfc' | 'qr') => ({
      kind,
      isSupported: () => true,
      isActive: () => false,
      start: () => Promise.resolve(ok(undefined)),
      stop: () => undefined,
      onEvent: () => () => undefined,
    });
    let on = false;
    const set = vi.fn((enabled: boolean) => {
      on = enabled;
    });
    const root = document.createElement('div');
    document.body.append(root);
    const panel = renderScanPanel(root, {
      nfc: source('web_nfc'),
      qr: source('qr'),
      pipeline: {
        onOutcome: (listener) => {
          emit = listener;
          return () => undefined;
        },
      },
      getFeatures: () => ({ enableQrFallback: false }),
      qrVideo: document.createElement('video'),
      ...(withSwitch ? { editMode: { isOn: () => on, set } } : {}),
    });
    const box = () => root.querySelector<HTMLInputElement>('input[type=checkbox]');
    return {
      root,
      panel,
      emit: (o: Parameters<ScanOutcomeListener>[0]) => emit(o),
      box,
      set,
      setOn: (v: boolean) => (on = v),
    };
  }

  it('has no switch without the dependency', () => {
    const h = mount(false);
    expect(h.box()?.closest('label')?.hidden).toBe(true);
  });

  it('the switch turns the mode on and off and shows a hint while it is on', () => {
    const h = mount(true);
    const hint = h.root.querySelector<HTMLElement>('p.border-2');
    expect(hint?.hidden).toBe(true);
    const box = h.box() as HTMLInputElement;
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    expect(h.set).toHaveBeenLastCalledWith(true);
    expect(hint?.hidden).toBe(false);
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    expect(h.set).toHaveBeenLastCalledWith(false);
    expect(hint?.hidden).toBe(true);
  });

  it('follows the real state on refresh (e.g. switched off when the kids mode started)', () => {
    const h = mount(true);
    h.setOn(true);
    h.panel.refresh();
    expect(h.box()?.checked).toBe(true);
    h.setOn(false);
    h.panel.refresh();
    expect(h.box()?.checked).toBe(false);
  });

  it('describes an edit request for a new and for a known tag', () => {
    const h = mount(true);
    h.emit({ kind: 'edit_requested', tag, mapping: null, source: 'web_nfc' });
    expect(h.root.textContent).toContain(
      'Neuer Tag (uid:04112233445566) wird zum Zuordnen geöffnet.',
    );
    h.emit({
      kind: 'edit_requested',
      tag,
      mapping: makeMapping({ label: 'Pumuckl' }),
      source: 'web_nfc',
    });
    expect(h.root.textContent).toContain('„Pumuckl“ wird zum Bearbeiten geöffnet.');
  });
});

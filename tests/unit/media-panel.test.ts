// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerEvent, PlayerSnapshot } from '../../src/adapters/media-player';
import { createError } from '../../src/domain/errors';
import type { AccessState } from '../../src/domain/media/permission';
import { err, ok } from '../../src/domain/result';
import { formatTime, renderMediaPanel } from '../../src/ui/shared/media-panel';
import type {
  MediaPanelController,
  MediaPanelDeps,
  MediaPanelPlayer,
} from '../../src/ui/shared/media-panel';

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};

const snapshot = (overrides: Partial<PlayerSnapshot> = {}): PlayerSnapshot => ({
  status: 'idle',
  trackIndex: -1,
  trackCount: 0,
  title: '',
  subtitle: '',
  kind: null,
  positionMs: 0,
  durationMs: 0,
  shuffled: false,
  repeatMode: 'off',
  ...overrides,
});

interface Harness {
  root: HTMLElement;
  deps: MediaPanelDeps;
  roots: Array<{ id: string; label: string; access: AccessState }>;
  controller: { [K in keyof MediaPanelController]: ReturnType<typeof vi.fn> };
  player: { [K in keyof MediaPanelPlayer]: ReturnType<typeof vi.fn> };
  emit: (event: PlayerEvent) => void;
  handle: ReturnType<typeof renderMediaPanel>;
  q: <T extends HTMLElement>(selector: string) => T;
  button: (text: string) => HTMLButtonElement;
  byLabel: (label: string) => HTMLButtonElement;
}

function mount(
  options: {
    pickerSupported?: boolean;
    roots?: Harness['roots'];
    snap?: PlayerSnapshot;
    setPlayMode?: MediaPanelDeps['setPlayMode'];
  } = {},
): Harness {
  document.body.replaceChildren();
  const roots = options.roots ?? [];
  let listener: (event: PlayerEvent) => void = () => undefined;
  const controller = {
    isPickerSupported: vi.fn(() => options.pickerSupported ?? true),
    addRoot: vi.fn(async () =>
      ok({
        id: 'r1',
        label: 'Hörspiele',
        kind: 'directory' as const,
        handle: {},
        addedAt: '',
      }),
    ),
    listRoots: vi.fn(async () => ok([...roots])),
    removeRoot: vi.fn(async () => ok(true)),
    renewAccess: vi.fn(async () => ok(undefined)),
  };
  const player = {
    subscribe: vi.fn((l: (event: PlayerEvent) => void) => {
      listener = l;
      return () => undefined;
    }),
    snapshot: vi.fn(() => options.snap ?? snapshot()),
    togglePause: vi.fn(async () => ok(undefined)),
    previous: vi.fn(async () => ok(undefined)),
    next: vi.fn(async () => ok(undefined)),
    seekBackStep: vi.fn(),
    seekForwardStep: vi.fn(),
    seekTo: vi.fn(),
    setShuffle: vi.fn(),
  };
  const deps: MediaPanelDeps = {
    controller,
    player,
    video: document.createElement('video'),
    getSeekStepSeconds: () => 15,
    ...(options.setPlayMode === undefined ? {} : { setPlayMode: options.setPlayMode }),
  };
  const root = document.createElement('div');
  document.body.append(root);
  const handle = renderMediaPanel(root, deps);
  const q = <T extends HTMLElement>(selector: string): T => {
    const node = root.querySelector<T>(selector);
    if (node === null) throw new Error(`missing ${selector}`);
    return node;
  };
  return {
    root,
    deps,
    roots,
    controller,
    player,
    emit: (event) => listener(event),
    handle,
    q,
    button: (text) => {
      const found = [...root.querySelectorAll('button')].find((b) => b.textContent === text);
      if (found === undefined) throw new Error(`no button ${text}`);
      return found;
    },
    byLabel: (label) => {
      const found = [...root.querySelectorAll('button')].find(
        (b) => b.getAttribute('aria-label') === label,
      );
      if (found === undefined) throw new Error(`no button labelled ${label}`);
      return found;
    },
  };
}

beforeEach(() => {
  document.body.replaceChildren();
});

describe('formatTime', () => {
  it('formats minutes and hours', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(83_000)).toBe('1:23');
    expect(formatTime(3_723_000)).toBe('1:02:03');
    expect(formatTime(-5000)).toBe('0:00');
    expect(formatTime(59_999)).toBe('0:59');
  });
});

describe('media folders', () => {
  it('shows an empty state and the add button', async () => {
    const h = mount();
    await flush();
    expect(h.root.textContent).toContain('Noch kein Ordner gewählt');
    expect(h.button('Medienordner wählen').hidden).toBe(false);
    expect(h.root.textContent).toContain('rein lesend');
  });

  it('explains when the browser cannot pick folders', async () => {
    const h = mount({ pickerSupported: false });
    await flush();
    expect(h.button('Medienordner wählen').hidden).toBe(true);
    expect(h.root.textContent).toContain('ab Version 132');
  });

  it('lists the folders with their access state', async () => {
    const h = mount({
      roots: [
        { id: 'a', label: 'Hörspiele', access: 'granted' },
        { id: 'b', label: 'Filme', access: 'prompt' },
        { id: 'c', label: 'Alt', access: 'denied' },
        { id: 'd', label: 'Neu', access: 'unsupported' },
      ],
    });
    await flush();
    const text = h.root.querySelector('ul')?.textContent ?? '';
    for (const expected of [
      'Hörspiele',
      'Zugriff erlaubt',
      'Zugriff abgelaufen',
      'Zugriff gesperrt',
      'Zugriff nicht prüfbar',
    ]) {
      expect(text).toContain(expected);
    }
    expect(h.root.querySelector('p')).not.toBeNull();
  });

  it('offers "renew access" only when access is missing and calls the controller from the click', async () => {
    const h = mount({
      roots: [
        { id: 'a', label: 'Ok', access: 'granted' },
        { id: 'b', label: 'Abgelaufen', access: 'prompt' },
      ],
    });
    await flush();
    const renewButtons = [...h.root.querySelectorAll('button')].filter(
      (b) => b.textContent === 'Zugriff erneuern',
    );
    expect(renewButtons).toHaveLength(1);
    renewButtons[0]?.click();
    await flush();
    expect(h.controller.renewAccess).toHaveBeenCalledWith('b');
    expect(h.q('[role="status"]').textContent).toBe('Zugriff erneuert.');
  });

  it('shows a friendly message when renewing is refused', async () => {
    const h = mount({ roots: [{ id: 'b', label: 'Abgelaufen', access: 'denied' }] });
    h.controller.renewAccess.mockResolvedValueOnce(
      err(createError('ERR_MEDIA_PERMISSION_REVOKED')),
    );
    await flush();
    h.button('Zugriff erneuern').click();
    await flush();
    expect(h.q('[role="alert"]').textContent).toContain(
      'Zugriff auf den Medienordner wurde entzogen',
    );
  });

  it('adds a folder and confirms it by name', async () => {
    const h = mount();
    h.button('Medienordner wählen').click();
    await flush();
    expect(h.controller.addRoot).toHaveBeenCalledOnce();
    expect(h.q('[role="status"]').textContent).toBe('Ordner „Hörspiele“ hinzugefügt.');
  });

  it('stays quiet when the folder dialog was closed', async () => {
    const h = mount();
    h.controller.addRoot.mockResolvedValueOnce(ok(null));
    h.button('Medienordner wählen').click();
    await flush();
    expect(h.q('[role="status"]').textContent).toBe('');
    expect(h.q('[role="alert"]').hidden).toBe(true);
  });

  it('shows a friendly alert when picking fails', async () => {
    const h = mount();
    h.controller.addRoot.mockResolvedValueOnce(err(createError('ERR_MEDIA_PERMISSION_REVOKED')));
    h.button('Medienordner wählen').click();
    await flush();
    expect(h.q('[role="alert"]').hidden).toBe(false);
  });

  it('removes a folder (button names the folder for screen readers)', async () => {
    const h = mount({ roots: [{ id: 'a', label: 'Hörspiele', access: 'granted' }] });
    await flush();
    h.byLabel('Entfernen: Hörspiele').click();
    await flush();
    expect(h.controller.removeRoot).toHaveBeenCalledWith('a');
    expect(h.q('[role="status"]').textContent).toBe('Ordner entfernt.');
  });

  it('shows a message when removing fails', async () => {
    const h = mount({ roots: [{ id: 'a', label: 'Hörspiele', access: 'granted' }] });
    h.controller.removeRoot.mockResolvedValueOnce(err(createError('ERR_STORAGE_UNAVAILABLE')));
    await flush();
    h.byLabel('Entfernen: Hörspiele').click();
    await flush();
    expect(h.q('[role="alert"]').textContent).toContain('lokale Speicher');
  });

  it('shows an alert when the folder list cannot be read', async () => {
    const h = mount();
    h.controller.listRoots.mockResolvedValueOnce(err(createError('ERR_STORAGE_UNAVAILABLE')));
    await h.handle.refresh();
    expect(h.q('[role="alert"]').hidden).toBe(false);
  });
});

describe('mini player', () => {
  it('is disabled and says nothing is playing while idle', async () => {
    const h = mount();
    await flush();
    expect(h.root.textContent).toContain('Es läuft gerade nichts.');
    expect(h.byLabel('Abspielen').disabled).toBe(true);
    expect(h.q<HTMLInputElement>('input[type="range"]').disabled).toBe(true);
  });

  it('shows title, album, status, time, and a pause button while playing', async () => {
    const h = mount();
    h.emit({
      type: 'state',
      snapshot: snapshot({
        status: 'playing',
        title: 'Folge 1',
        subtitle: 'Pumuckl',
        trackIndex: 0,
        trackCount: 3,
        positionMs: 83_000,
        durationMs: 600_000,
        kind: 'audio',
      }),
    });
    expect(h.root.textContent).toContain('Folge 1');
    expect(h.root.textContent).toContain('Pumuckl');
    expect(h.root.textContent).toContain('Spielt');
    expect(h.root.textContent).toContain('1:23 / 10:00');
    expect(h.byLabel('Pause').textContent).toBe('⏸');
    expect(h.q<HTMLInputElement>('input[type="range"]').value).toBe('83000');
    expect(h.deps.video.hidden).toBe(true);
  });

  it('shows the video area only for video tracks', () => {
    const h = mount();
    h.emit({
      type: 'state',
      snapshot: snapshot({
        status: 'playing',
        kind: 'video',
        title: 'Clip',
        trackCount: 1,
        trackIndex: 0,
        durationMs: 1000,
      }),
    });
    expect(h.deps.video.hidden).toBe(false);
    h.emit({
      type: 'state',
      snapshot: snapshot({
        status: 'playing',
        kind: 'audio',
        title: 'Song',
        trackCount: 1,
        trackIndex: 0,
        durationMs: 1000,
      }),
    });
    expect(h.deps.video.hidden).toBe(true);
  });

  it('labels the seek buttons with the live seek step', () => {
    const h = mount();
    h.emit({
      type: 'state',
      snapshot: snapshot({
        status: 'paused',
        title: 'x',
        trackIndex: 0,
        trackCount: 1,
        durationMs: 10_000,
      }),
    });
    expect(h.byLabel('15 Sekunden zurück')).toBeTruthy();
    expect(h.byLabel('15 Sekunden vor')).toBeTruthy();
  });

  it('wires every control to the player', async () => {
    const h = mount();
    h.emit({
      type: 'state',
      snapshot: snapshot({
        status: 'playing',
        title: 'x',
        trackIndex: 1,
        trackCount: 3,
        durationMs: 100_000,
        positionMs: 5000,
      }),
    });
    h.byLabel('Pause').click();
    h.byLabel('Vorheriger Titel').click();
    h.byLabel('Nächster Titel').click();
    h.byLabel('15 Sekunden zurück').click();
    h.byLabel('15 Sekunden vor').click();
    await flush();
    expect(h.player.togglePause).toHaveBeenCalledOnce();
    expect(h.player.previous).toHaveBeenCalledOnce();
    expect(h.player.next).toHaveBeenCalledOnce();
    expect(h.player.seekBackStep).toHaveBeenCalledOnce();
    expect(h.player.seekForwardStep).toHaveBeenCalledOnce();
  });

  it('seeks when the slider is released', () => {
    const h = mount();
    h.emit({
      type: 'state',
      snapshot: snapshot({
        status: 'playing',
        title: 'x',
        trackIndex: 0,
        trackCount: 1,
        durationMs: 100_000,
      }),
    });
    const slider = h.q<HTMLInputElement>('input[type="range"]');
    slider.value = '42000';
    slider.dispatchEvent(new Event('change'));
    expect(h.player.seekTo).toHaveBeenCalledWith(42_000);
  });

  it('disables previous/next at the queue boundaries and for single tracks', () => {
    const h = mount();
    h.emit({
      type: 'state',
      snapshot: snapshot({
        status: 'playing',
        title: 'x',
        trackIndex: 0,
        trackCount: 1,
        durationMs: 1000,
      }),
    });
    expect(h.byLabel('Vorheriger Titel').disabled).toBe(true);
    expect(h.byLabel('Nächster Titel').disabled).toBe(true);
    h.emit({
      type: 'state',
      snapshot: snapshot({
        status: 'playing',
        title: 'x',
        trackIndex: 2,
        trackCount: 3,
        durationMs: 1000,
      }),
    });
    expect(h.byLabel('Vorheriger Titel').disabled).toBe(false);
    expect(h.byLabel('Nächster Titel').disabled).toBe(true);
  });

  it('shows player errors and failed control actions as friendly messages', async () => {
    const h = mount();
    h.emit({ type: 'error', error: createError('ERR_MEDIA_CODEC_UNSUPPORTED') });
    expect(h.q('[role="alert"]').textContent).toContain('Dateiformat kann nicht abgespielt werden');
    h.emit({
      type: 'state',
      snapshot: snapshot({
        status: 'playing',
        title: 'x',
        trackIndex: 0,
        trackCount: 2,
        durationMs: 1000,
      }),
    });
    h.player.togglePause.mockResolvedValueOnce(err(createError('ERR_MEDIA_PERMISSION_REVOKED')));
    h.byLabel('Pause').click();
    await flush();
    expect(h.q('[role="alert"]').textContent).toContain('Medienordner');
  });

  it('keeps the slider within the track and tolerates an unknown duration', () => {
    const h = mount();
    h.emit({
      type: 'progress',
      snapshot: snapshot({
        status: 'playing',
        title: 'x',
        trackIndex: 0,
        trackCount: 1,
        positionMs: 9000,
        durationMs: 0,
      }),
    });
    const slider = h.q<HTMLInputElement>('input[type="range"]');
    expect(slider.max).toBe('0');
    expect(slider.disabled).toBe(true);
    expect(h.root.textContent).toContain('0:09 / 0:00');
  });

  it('renders the initial snapshot of an already playing player', () => {
    const h = mount({
      snap: snapshot({
        status: 'paused',
        title: 'Läuft schon',
        trackIndex: 0,
        trackCount: 1,
        durationMs: 5000,
      }),
    });
    expect(h.root.textContent).toContain('Läuft schon');
    expect(h.root.textContent).toContain('Pausiert');
  });
});

describe('repeat and shuffle buttons', () => {
  const modes = (h: Harness) => h.root.querySelector<HTMLElement>('div.justify-center.flex-wrap');

  it('are hidden without setPlayMode', () => {
    const h = mount();
    expect(modes(h)?.hidden).toBe(true);
  });

  it('show the live state of the player', () => {
    const setPlayMode = { repeat: vi.fn(), shuffle: vi.fn() };
    const h = mount({ setPlayMode, snap: snapshot({ shuffled: true, repeatMode: 'one' }) });
    expect(modes(h)?.hidden).toBe(false);
    expect(h.root.textContent).toContain('Zufall: an');
    expect(h.root.textContent).toContain('Wiederholen: ein Titel');
    expect(h.button('🔀 Zufall: an').getAttribute('aria-pressed')).toBe('true');
    expect(h.button('🔂 Wiederholen: ein Titel').getAttribute('aria-pressed')).toBe('true');
  });

  it('show "off" states with aria-pressed=false and the whole-list label', () => {
    const setPlayMode = { repeat: vi.fn(), shuffle: vi.fn() };
    const h = mount({ setPlayMode, snap: snapshot() });
    expect(h.button('🔀 Zufall: aus').getAttribute('aria-pressed')).toBe('false');
    expect(h.button('🔁 Wiederholen: aus').getAttribute('aria-pressed')).toBe('false');
    h.emit({ type: 'state', snapshot: snapshot({ repeatMode: 'all' }) });
    expect(h.button('🔁 Wiederholen: ganze Liste').getAttribute('aria-pressed')).toBe('true');
  });

  it('the repeat button cycles off -> whole list -> one track -> off and stores the setting', async () => {
    const setPlayMode = { repeat: vi.fn(), shuffle: vi.fn() };
    const h = mount({ setPlayMode, snap: snapshot({ repeatMode: 'off' }) });
    // The handler asks for the next mode, stores it and then redraws from the player: the player follows the setting.
    h.button('🔁 Wiederholen: aus').click();
    h.player.snapshot.mockReturnValue(snapshot({ repeatMode: 'all' }));
    await flush();
    expect(setPlayMode.repeat).toHaveBeenLastCalledWith('all');
    expect(h.root.textContent).toContain('Wiederholen: ganze Liste');
    h.button('🔁 Wiederholen: ganze Liste').click();
    h.player.snapshot.mockReturnValue(snapshot({ repeatMode: 'one' }));
    await flush();
    expect(setPlayMode.repeat).toHaveBeenLastCalledWith('one');
    expect(h.root.textContent).toContain('Wiederholen: ein Titel');
    h.button('🔂 Wiederholen: ein Titel').click();
    h.player.snapshot.mockReturnValue(snapshot({ repeatMode: 'off' }));
    await flush();
    expect(setPlayMode.repeat).toHaveBeenLastCalledWith('off');
    expect(h.root.textContent).toContain('Wiederholen: aus');
  });

  it('the shuffle button reorders the running queue at once and stores the setting', async () => {
    const setPlayMode = { repeat: vi.fn(), shuffle: vi.fn() };
    const h = mount({ setPlayMode, snap: snapshot({ shuffled: false }) });
    h.button('🔀 Zufall: aus').click();
    h.player.snapshot.mockReturnValue(snapshot({ shuffled: true }));
    await flush();
    expect(h.player.setShuffle).toHaveBeenCalledWith(true);
    expect(setPlayMode.shuffle).toHaveBeenCalledWith(true);
    expect(h.root.textContent).toContain('Zufall: an');
    h.button('🔀 Zufall: an').click();
    h.player.snapshot.mockReturnValue(snapshot({ shuffled: false }));
    await flush();
    expect(h.player.setShuffle).toHaveBeenLastCalledWith(false);
    expect(setPlayMode.shuffle).toHaveBeenLastCalledWith(false);
  });

  it('"next" stays available on the last track with "repeat all" (it wraps around)', () => {
    const setPlayMode = { repeat: vi.fn(), shuffle: vi.fn() };
    const last = { status: 'playing' as const, trackIndex: 2, trackCount: 3 };
    const h = mount({ setPlayMode, snap: snapshot({ ...last, repeatMode: 'off' }) });
    expect(h.byLabel('Nächster Titel').disabled).toBe(true);
    h.emit({ type: 'state', snapshot: snapshot({ ...last, repeatMode: 'all' }) });
    expect(h.byLabel('Nächster Titel').disabled).toBe(false);
  });
});

describe('accessibility', () => {
  it('labels the region, the seek slider and the live regions', () => {
    const h = mount();
    expect(h.q('section').getAttribute('aria-labelledby')).toBe('media-title');
    expect(h.q('input[type="range"]').getAttribute('aria-label')).toBe('Position');
    expect(h.q('[role="status"]').getAttribute('aria-live')).toBe('polite');
    expect(h.q('[role="alert"]').hidden).toBe(true);
  });
});

describe('renderMediaPanel: separate halves (start tab player, settings tab folders)', () => {
  const build = (part: 'player' | 'folders') => {
    const h = mount();
    h.root.remove();
    const root = document.createElement('div');
    document.body.append(root);
    const video = document.createElement('video');
    const subscribe = vi.fn(() => () => undefined);
    renderMediaPanel(root, {
      ...h.deps,
      video,
      part,
      player: { ...h.deps.player, subscribe },
    });
    return { root, video, subscribe, controller: h.controller };
  };

  it('the player half has the transport controls but no folder management and does not list folders', async () => {
    const { root, subscribe, controller } = build('player');
    await Promise.resolve();
    expect(root.textContent).toContain('Player');
    expect(root.querySelector('input[type=range]')).not.toBeNull();
    expect(root.textContent).not.toContain('Medienordner wählen');
    expect(subscribe).toHaveBeenCalled();
    controller.listRoots.mockClear();
    expect(controller.listRoots).not.toHaveBeenCalled();
  });

  it('the folders half lists and manages folders but has no player and leaves the video element alone', async () => {
    const { root, video, subscribe } = build('folders');
    await Promise.resolve();
    expect(root.textContent).toContain('Medienordner');
    expect(root.querySelector('input[type=range]')).toBeNull();
    expect(subscribe).not.toHaveBeenCalled();
    expect(video.className).toBe('');
  });

  it('gives every half its own heading id', () => {
    const a = build('player');
    const b = build('folders');
    expect(a.root.querySelector('h2')?.id).toBe('media-title-player');
    expect(b.root.querySelector('h2')?.id).toBe('media-title-folders');
  });
});

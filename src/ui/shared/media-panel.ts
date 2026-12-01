import type { PlayerEvent, PlayerSnapshot } from '../../adapters/media-player';
import type { TagPlayError } from '../../domain/errors';
import type { Result } from '../../domain/result';
import type { AccessState } from '../../domain/media/permission';
import type { MediaHandleRow } from '../../storage/db';
import { MEDIA_TEXT as T, messageForError } from './strings';

/** What the panel needs from the media controller (satisfied by MediaController). */
export interface MediaPanelController {
  isPickerSupported(): boolean;
  addRoot(): Promise<Result<MediaHandleRow | null>>;
  listRoots(): Promise<Result<Array<{ id: string; label: string; access: AccessState }>>>;
  removeRoot(id: string): Promise<Result<boolean>>;
  renewAccess(id: string): Promise<Result<void>>;
}

/** What the panel needs from the player (satisfied by MediaPlayer). */
export interface MediaPanelPlayer {
  subscribe(listener: (event: PlayerEvent) => void): () => void;
  snapshot(): PlayerSnapshot;
  togglePause(): Promise<Result<void>>;
  previous(): Promise<Result<void>>;
  next(): Promise<Result<void>>;
  seekBackStep(): void;
  seekForwardStep(): void;
  seekTo(positionMs: number): void;
  /** Random order on/off for the running queue (the tracks still to come are reordered). */
  setShuffle(enabled: boolean): void;
}

export interface MediaPanelDeps {
  controller: MediaPanelController;
  player: MediaPanelPlayer;
  /** The `<video>` element the player renders into; shown only while a video track is loaded. */
  video: HTMLElement;
  /** Live setting media.seekStepSeconds, used for the button labels. */
  getSeekStepSeconds: () => number;
  /**
   * Stores the repeat mode / the shuffle default as settings (pwa.media.repeatMode, pwa.media.shuffle). Without
   * it the repeat and shuffle buttons are not shown. The shuffle button also reorders the running queue.
   */
  setPlayMode?: {
    repeat(mode: PlayerSnapshot['repeatMode']): void | Promise<unknown>;
    shuffle(enabled: boolean): void | Promise<unknown>;
  };
  /**
   * Which half to render: the folder management (`folders`, settings tab), the mini player (`player`, start tab)
   * or both in one card (`all`, default). The two halves can be rendered as separate instances.
   */
  part?: 'all' | 'player' | 'folders';
}

export interface MediaPanelHandle {
  refresh(): Promise<void>;
}

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;

/** 83_000 -> "1:23", 3_723_000 -> "1:02:03". */
export function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / MS_PER_SECOND));
  const hours = Math.floor(total / SECONDS_PER_HOUR);
  const minutes = Math.floor((total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const seconds = total % SECONDS_PER_MINUTE;
  const two = (n: number): string => String(n).padStart(2, '0');
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}`;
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
  'min-h-[var(--tp-touch-target-advanced,48px)] rounded-xl border border-current px-4 font-semibold ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const ROUND_BUTTON =
  'min-h-[var(--tp-touch-target-advanced,48px)] min-w-[var(--tp-touch-target-advanced,48px)] rounded-full ' +
  'border border-current text-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const SUBTLE = 'text-sm text-[var(--tp-text-secondary)]';

// Functions, not constants: a constant would read the texts while the module is loaded, i.e. possibly before the
// language is final, and keep that language for the whole session (a half translated screen).
const accessText = (state: AccessState): string => {
  const texts: Record<AccessState, string> = {
    granted: T.accessGranted,
    prompt: T.accessPrompt,
    denied: T.accessDenied,
    unsupported: T.accessUnknown,
  };
  return texts[state];
};

const statusText = (status: PlayerSnapshot['status']): string => {
  const texts: Record<PlayerSnapshot['status'], string> = {
    idle: T.nothingPlaying,
    loading: T.statusLoading,
    playing: T.statusPlaying,
    paused: T.statusPaused,
    ended: T.statusEnded,
    error: T.statusError,
  };
  return texts[status];
};

/**
 * "Media" card: manage the remembered media folders (add / renew access / remove) and a mini player with
 * transport controls, a seek bar and the video area. Uses only textContent; every failure is shown as a
 * friendly message through `messageForError`.
 */
export function renderMediaPanel(root: HTMLElement, deps: MediaPanelDeps): MediaPanelHandle {
  const part = deps.part ?? 'all';
  const titleId = part === 'all' ? 'media-title' : `media-title-${part}`;
  const withFolders = part !== 'player';
  const withPlayer = part !== 'folders';
  const section = el('section', CARD);
  section.setAttribute('aria-labelledby', titleId);
  const title = el(
    'h2',
    'text-xl font-bold',
    part === 'folders' ? T.foldersTitle : part === 'player' ? T.playerTitle : T.title,
  );
  title.id = titleId;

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
    status.textContent = text;
  };
  const showError = (error: TagPlayError): void => {
    status.textContent = '';
    alert.textContent = messageForError(error);
    alert.hidden = false;
  };

  // --- folders ---------------------------------------------------------------------------------
  const folders = el('div', 'flex flex-col gap-3');
  const list = el('ul', 'flex flex-col gap-2');
  const empty = el('p', SUBTLE, T.noFolders);
  const addButton = el('button', BUTTON, T.addFolder);
  addButton.type = 'button';
  const pickerHint = el('p', SUBTLE, T.pickerUnsupported);
  folders.append(
    ...(part === 'all' ? [el('h3', 'font-semibold', T.foldersTitle)] : []),
    el('p', SUBTLE, T.foldersHint),
    list,
    empty,
    addButton,
    pickerHint,
  );

  // --- player ----------------------------------------------------------------------------------
  const player = el('div', 'flex flex-col gap-3');
  const trackTitle = el('p', 'text-lg font-semibold');
  const trackSubtitle = el('p', SUBTLE);
  const playerStatus = el('p', SUBTLE);
  if (withPlayer) {
    deps.video.className = 'w-full max-h-72 rounded-xl bg-black';
    deps.video.hidden = true;
  }

  const seek = el('input', 'w-full');
  seek.type = 'range';
  seek.min = '0';
  seek.max = '0';
  seek.step = '1000';
  seek.value = '0';
  seek.setAttribute('aria-label', T.position);
  const time = el('p', SUBTLE);

  const previous = el('button', ROUND_BUTTON, '⏮');
  const back = el('button', ROUND_BUTTON, '⏪');
  const toggle = el('button', ROUND_BUTTON, '▶');
  const forward = el('button', ROUND_BUTTON, '⏩');
  const nextButton = el('button', ROUND_BUTTON, '⏭');
  const controls = el('div', 'flex items-center justify-center gap-3');
  for (const button of [previous, back, toggle, forward, nextButton]) {
    button.type = 'button';
    controls.append(button);
  }
  previous.setAttribute('aria-label', T.previous);
  nextButton.setAttribute('aria-label', T.next);

  // Repeat / shuffle: a second row so seven round buttons never overflow a narrow phone.
  const shuffleButton = el('button', BUTTON_SECONDARY);
  const repeatButton = el('button', BUTTON_SECONDARY);
  const modes = el('div', 'flex flex-wrap items-center justify-center gap-3');
  for (const button of [shuffleButton, repeatButton]) {
    button.type = 'button';
    modes.append(button);
  }
  modes.hidden = deps.setPlayMode === undefined;

  player.append(
    ...(part === 'all' ? [el('h3', 'font-semibold', T.playerTitle)] : []),
    trackTitle,
    trackSubtitle,
    playerStatus,
    deps.video,
    seek,
    time,
    controls,
    modes,
  );

  section.append(title, status, alert);
  if (withFolders) section.append(folders);
  if (withPlayer) section.append(player);
  root.append(section);

  // --- rendering -------------------------------------------------------------------------------
  /** Updates the player area from a snapshot. `fromProgress` skips the slow parts (labels, video visibility). */
  function paint(snapshot: PlayerSnapshot): void {
    const active = snapshot.status !== 'idle';
    trackTitle.textContent = snapshot.title;
    trackSubtitle.textContent = snapshot.subtitle;
    playerStatus.textContent = statusText(snapshot.status);
    deps.video.hidden = snapshot.kind !== 'video';
    seek.max = String(Math.max(snapshot.durationMs, 0));
    seek.value = String(Math.min(snapshot.positionMs, snapshot.durationMs));
    seek.disabled = !active || snapshot.durationMs === 0;
    time.textContent = active
      ? `${formatTime(snapshot.positionMs)} / ${formatTime(snapshot.durationMs)}`
      : '';

    const playing = snapshot.status === 'playing';
    toggle.textContent = playing ? '⏸' : '▶';
    toggle.setAttribute('aria-label', playing ? T.pause : T.play);
    const step = deps.getSeekStepSeconds();
    back.setAttribute('aria-label', T.back(step));
    forward.setAttribute('aria-label', T.forward(step));
    for (const button of [previous, back, toggle, forward, nextButton]) button.disabled = !active;
    previous.disabled = !active || snapshot.trackCount <= 1;
    // "Repeat all" wraps around at the end of the queue, so "next" stays available there.
    const atEnd = snapshot.trackIndex >= snapshot.trackCount - 1 && snapshot.repeatMode !== 'all';
    nextButton.disabled = !active || snapshot.trackCount <= 1 || atEnd;

    shuffleButton.textContent = `🔀 ${snapshot.shuffled ? T.shuffleOn : T.shuffleOff}`;
    shuffleButton.setAttribute('aria-pressed', String(snapshot.shuffled));
    const repeatLabel = {
      off: T.repeatOff,
      all: T.repeatAll,
      one: T.repeatOne,
    }[snapshot.repeatMode];
    repeatButton.textContent = `${snapshot.repeatMode === 'one' ? '🔂' : '🔁'} ${repeatLabel}`;
    repeatButton.setAttribute('aria-pressed', String(snapshot.repeatMode !== 'off'));
  }

  async function refresh(): Promise<void> {
    if (!withFolders) return; // the player half has no folder list to update
    addButton.hidden = !deps.controller.isPickerSupported();
    pickerHint.hidden = deps.controller.isPickerSupported();
    const roots = await deps.controller.listRoots();
    list.replaceChildren();
    if (!roots.ok) {
      showError(roots.error);
      return;
    }
    empty.hidden = roots.value.length > 0;
    for (const root of roots.value) {
      const item = el('li', 'flex flex-wrap items-center justify-between gap-2');
      const info = el('div');
      info.append(el('p', 'font-semibold', root.label), el('p', SUBTLE, accessText(root.access)));
      const actions = el('div', 'flex gap-2');
      if (root.access === 'prompt' || root.access === 'denied') {
        const renew = el('button', BUTTON, T.renewAccess);
        renew.type = 'button';
        renew.addEventListener('click', () => {
          void (async () => {
            const renewed = await deps.controller.renewAccess(root.id);
            if (renewed.ok) showStatus(T.accessRenewed);
            else showError(renewed.error);
            await refresh();
          })();
        });
        actions.append(renew);
      }
      const remove = el('button', BUTTON_SECONDARY, T.removeFolder);
      remove.type = 'button';
      remove.setAttribute('aria-label', `${T.removeFolder}: ${root.label}`);
      remove.addEventListener('click', () => {
        void (async () => {
          const removed = await deps.controller.removeRoot(root.id);
          if (removed.ok) showStatus(T.folderRemoved);
          else showError(removed.error);
          await refresh();
        })();
      });
      actions.append(remove);
      item.append(info, actions);
      list.append(item);
    }
  }

  // --- behaviour -------------------------------------------------------------------------------
  addButton.addEventListener('click', () => {
    void (async () => {
      const added = await deps.controller.addRoot(); // must stay inside this click (user gesture)
      if (!added.ok) showError(added.error);
      else if (added.value !== null) showStatus(T.folderAdded(added.value.label));
      await refresh();
    })();
  });
  const report = (result: Result<void>): void => {
    if (!result.ok) showError(result.error);
  };
  toggle.addEventListener('click', () => {
    void deps.player.togglePause().then(report);
  });
  previous.addEventListener('click', () => {
    void deps.player.previous().then(report);
  });
  nextButton.addEventListener('click', () => {
    void deps.player.next().then(report);
  });
  back.addEventListener('click', () => {
    deps.player.seekBackStep();
  });
  forward.addEventListener('click', () => {
    deps.player.seekForwardStep();
  });
  /** Order of the repeat button: off -> whole list -> one track -> off. */
  const NEXT_REPEAT = { off: 'all', all: 'one', one: 'off' } as const;
  repeatButton.addEventListener('click', () => {
    const next = NEXT_REPEAT[deps.player.snapshot().repeatMode];
    void (async () => {
      await deps.setPlayMode?.repeat(next);
      paint(deps.player.snapshot());
    })();
  });
  shuffleButton.addEventListener('click', () => {
    const enable = !deps.player.snapshot().shuffled;
    deps.player.setShuffle(enable); // reorders the running queue at once
    void (async () => {
      await deps.setPlayMode?.shuffle(enable); // and remembers it for the next start
      paint(deps.player.snapshot());
    })();
  });
  seek.addEventListener('change', () => {
    deps.player.seekTo(Number(seek.value));
  });

  if (withPlayer) {
    deps.player.subscribe((event) => {
      if (event.type === 'error') showError(event.error);
      else paint(event.snapshot);
    });
    paint(deps.player.snapshot());
  }
  void refresh();
  return { refresh };
}

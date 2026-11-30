import type { PlayerEvent, PlayerSnapshot } from '../../adapters/media-player';
import { coverImage } from '../shared/dom';
import type { ActionType } from '../../domain/actions/tag-action';
import type { TagMapping } from '../../domain/backup/types';
import type { TagInputSource } from '../../domain/nfc/tag-input';
import type { ScanOutcomeEvent } from '../../domain/scan/pipeline';
import type { Result } from '../../domain/result';
import { toneForError, toneSpec } from './scan-feedback';
import type { FeedbackSpec } from './scan-feedback';
import { SIMPLE_TEXT as T } from './texts';

/** Live settings the kids view reads on every render (changes apply at once). */
export interface SimpleViewSettings {
  showTrackTitles: boolean;
  /** ui.simple.showCoverArt: tiles show their cover image when they have one. */
  showCoverArt: boolean;
  gridColumns: number;
  allowQuickTilesWithoutTag: boolean;
  /** Krabblermodus: all buttons are locked, tags still work. */
  lockButtonsMode: boolean;
  blockExternalLinks: boolean;
  maxTiles: number;
  feedbackDurationMs: number;
}

export interface SimpleViewDeps {
  player: {
    subscribe(listener: (event: PlayerEvent) => void): () => void;
    snapshot(): PlayerSnapshot;
    togglePause(): Promise<Result<void>>;
    next(): Promise<Result<void>>;
    previous(): Promise<Result<void>>;
    stop(): void;
  };
  mappings: { list(): Promise<Result<TagMapping[]>> };
  /** Runs the action of a quick tile (registry.execute with trigger `quick_tile`). */
  runTile(mapping: TagMapping): Promise<Result<void>>;
  nfc: Pick<TagInputSource, 'isSupported' | 'isActive' | 'start'>;
  /** Outcomes of the scan pipeline (visual + haptic feedback for every scan). */
  onOutcome(listener: (outcome: ScanOutcomeEvent) => void): () => void;
  feedback: { trigger(outcome: ScanOutcomeEvent): FeedbackSpec | null };
  getSettings(): SimpleViewSettings;
  /** Cover images (optional): resolves a `coverImageRef` to an image source. */
  resolveCover?: (ref: string | null | undefined) => Promise<string | null>;
  /** Optional container for the video element (shown under the player while a video plays). */
  videoSlot?: HTMLElement;
  /** The small lock in the corner was tapped. */
  onParentRequest(): void;
  /** Injectable timers (feedback ring auto-hide); default to window timers. */
  setTimeoutFn?: (task: () => void, ms: number) => NonNullable<unknown>;
  clearTimeoutFn?: (handle: NonNullable<unknown>) => void;
}

export interface SimpleViewHandle {
  /** Re-reads settings and quick tiles (call after a config or mapping change). */
  refresh(): Promise<void>;
  /** Shows the calm "rest" feedback (playback was stopped by the kids safety limits). */
  showRest(): void;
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

/** Large, fault-tolerant touch targets (Pflichtenheft 7.1: >= 64-80 dp, 12-16 dp gaps; values from config). */
const TARGET =
  'min-h-[var(--tp-touch-target-simple,72px)] min-w-[var(--tp-touch-target-simple,72px)]';
const FOCUS = 'focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2';
const BIG_BUTTON =
  `${TARGET} ${FOCUS} flex items-center justify-center rounded-3xl bg-[var(--tp-primary)] text-4xl text-[var(--tp-on-primary,#fff)] ` +
  'disabled:opacity-40 active:scale-95';
const TILE_BASE =
  `${TARGET} ${FOCUS} flex aspect-square flex-col items-center justify-center gap-2 rounded-3xl p-3 text-white ` +
  'shadow-md disabled:opacity-40 active:scale-95';

const DEFAULT_ICONS: Record<ActionType, string> = {
  local_audio: '🎵',
  local_video: '🎬',
  local_folder_playlist: '📚',
  youtube_video: '📺',
  youtube_music_track: '🎶',
  youtube_playlist: '📺',
  modifier_sleep_timer: '😴',
  modifier_playback_control: '⏯️',
  modifier_admin_mode: '⚙️',
  webhook_http: '🔗',
};

/** The kids view never offers administration or network actions. */
const HIDDEN_TILE_TYPES: ReadonlySet<ActionType> = new Set(['modifier_admin_mode', 'webhook_http']);
const EXTERNAL_TYPES: ReadonlySet<ActionType> = new Set([
  'youtube_video',
  'youtube_music_track',
  'youtube_playlist',
]);

const TILE_PALETTE_SIZE = 6;
const MAX_ICON_LENGTH = 8;

function tileIcon(mapping: TagMapping): string {
  const custom = mapping.visual?.icon ?? '';
  return custom !== '' && custom.length <= MAX_ICON_LENGTH
    ? custom
    : DEFAULT_ICONS[mapping.action.type];
}

function tileColor(mapping: TagMapping, index: number): string {
  const token = mapping.visual?.colorToken ?? '';
  const name = /^tile-\d+$/.test(token) ? token : `tile-${index % TILE_PALETTE_SIZE}`;
  return `var(--tp-${name}, var(--tp-primary))`;
}

/** Which mappings become quick tiles: enabled, harmless for a child, within the configured maximum. */
export function selectTiles(
  mappings: readonly TagMapping[],
  settings: Pick<SimpleViewSettings, 'blockExternalLinks' | 'maxTiles'>,
): TagMapping[] {
  return mappings
    .filter((m) => m.enabled && !HIDDEN_TILE_TYPES.has(m.action.type))
    .filter((m) => !(settings.blockExternalLinks && EXTERNAL_TYPES.has(m.action.type)))
    .slice(0, settings.maxTiles);
}

/**
 * The kids mode ("Einfacher Modus", Pflichtenheft 7.1): symbols instead of words, big single-tap buttons,
 * immediate visual feedback for every scan, no menus, no UIDs, no edit or delete. The only way out is the
 * small lock in the top corner, which opens the parental gate. In the crawler mode (`lockButtonsMode`)
 * every button except the lock is disabled while NFC scans keep working.
 */
export function renderSimpleView(root: HTMLElement, deps: SimpleViewDeps): SimpleViewHandle {
  const setTimeoutFn = deps.setTimeoutFn ?? ((task, ms) => globalThis.setTimeout(task, ms));
  const clearTimeoutFn =
    deps.clearTimeoutFn ?? ((handle) => globalThis.clearTimeout(handle as number));

  const view = el('section', 'mx-auto flex max-w-md flex-col gap-[var(--tp-gap-simple,16px)] p-4');
  view.setAttribute('aria-label', T.appName);
  view.style.touchAction = 'manipulation'; // single taps only: no double-tap zoom, no hidden gestures

  // --- header: name + discreet lock ---------------------------------------------------------------
  const header = el('div', 'flex items-center justify-between');
  header.append(el('h1', 'text-2xl font-bold', T.appName));
  const lock = el(
    'button',
    `${TARGET} ${FOCUS} rounded-full text-2xl text-[var(--tp-text-secondary)] opacity-70`,
    '🔒',
  );
  lock.type = 'button';
  lock.setAttribute('aria-label', T.lockLabel);
  lock.addEventListener('click', () => {
    deps.onParentRequest();
  });
  header.append(lock);

  // --- scan area + feedback ring --------------------------------------------------------------------
  const scanArea = el('div', 'flex flex-col items-center gap-3 text-center');
  const ring = el(
    'div',
    'flex h-40 w-40 items-center justify-center rounded-full border-8 text-7xl transition-transform',
  );
  ring.setAttribute('aria-hidden', 'true');
  const ringMessage = el('p', 'min-h-7 text-lg font-semibold');
  ringMessage.setAttribute('role', 'status');
  ringMessage.setAttribute('aria-live', 'polite');
  const startScan = el(
    'button',
    `${BIG_BUTTON} w-full gap-3 text-2xl font-bold`,
    `📡 ${T.startScan}`,
  );
  startScan.type = 'button';
  const scanNote = el('p', 'text-[var(--tp-text-secondary)]');
  scanArea.append(ring, ringMessage, startScan, scanNote);

  const TONE_COLOR: Record<FeedbackSpec['tone'], string> = {
    success: 'var(--tp-success, #16a34a)',
    pause: 'var(--tp-primary)',
    unknown: 'var(--tp-warning, #d97706)',
    problem: 'var(--tp-error, #dc2626)',
    blocked: 'var(--tp-warning, #d97706)',
    rest: 'var(--tp-primary)',
  };
  let hideTimer: NonNullable<unknown> | null = null;

  function showFeedback(spec: FeedbackSpec): void {
    if (hideTimer !== null) clearTimeoutFn(hideTimer);
    ring.textContent = spec.icon;
    ring.dataset['tone'] = spec.tone;
    ring.style.borderColor = TONE_COLOR[spec.tone];
    ring.style.transform = 'scale(1.08)'; // pulse
    ringMessage.textContent = T.feedback[spec.tone];
    hideTimer = setTimeoutFn(() => {
      hideTimer = null;
      ring.textContent = '📡';
      delete ring.dataset['tone'];
      ring.style.borderColor = 'var(--tp-text-secondary)';
      ring.style.transform = '';
      ringMessage.textContent = '';
    }, deps.getSettings().feedbackDurationMs);
  }
  // Idle look of the ring.
  ring.textContent = '📡';
  ring.style.borderColor = 'var(--tp-text-secondary)';

  deps.onOutcome((outcome) => {
    const spec = deps.feedback.trigger(outcome);
    if (spec !== null) showFeedback(spec);
  });

  // --- now playing ----------------------------------------------------------------------------------
  const player = el('div', 'flex flex-col gap-3 rounded-3xl bg-[var(--tp-surface)] p-4 shadow-sm');
  const nowPlaying = el('p', 'text-center text-xl font-bold');
  const bar = el('div', 'h-6 w-full overflow-hidden rounded-full bg-[var(--tp-text-secondary)]/30');
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', T.progress);
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  const fill = el('div', 'h-full rounded-full bg-[var(--tp-primary)]');
  bar.append(fill);
  const controls = el('div', 'grid grid-cols-4 gap-[var(--tp-gap-simple,16px)]');

  function control(icon: string, label: string, action: () => void): HTMLButtonElement {
    const button = el('button', BIG_BUTTON, icon);
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.addEventListener('click', action);
    return button;
  }
  const previous = control('⏮️', T.previous, () => void deps.player.previous());
  const toggle = control('⏯️', T.play, () => void deps.player.togglePause());
  const stop = control('⏹️', T.stop, () => {
    deps.player.stop();
  });
  const next = control('⏭️', T.next, () => void deps.player.next());
  controls.append(previous, toggle, stop, next);
  player.append(nowPlaying, bar, controls);

  // --- quick tiles --------------------------------------------------------------------------------
  const tilesSection = el('div', 'flex flex-col gap-3');
  const tilesTitle = el('h2', 'text-xl font-bold', T.tilesTitle);
  const grid = el('div', 'grid gap-[var(--tp-gap-simple,16px)]');
  const tilesEmpty = el('p', 'text-center text-[var(--tp-text-secondary)]', T.noTiles);
  const lockedNote = el(
    'p',
    'text-center font-semibold text-[var(--tp-text-secondary)]',
    T.buttonsLocked,
  );
  tilesSection.append(tilesTitle, grid, tilesEmpty);
  view.append(
    header,
    scanArea,
    player,
    ...(deps.videoSlot ? [deps.videoSlot] : []),
    lockedNote,
    tilesSection,
  );
  root.append(view);

  let tiles: TagMapping[] = [];

  function paintPlayer(snapshot: PlayerSnapshot): void {
    const settings = deps.getSettings();
    const active =
      snapshot.status === 'playing' ||
      snapshot.status === 'paused' ||
      snapshot.status === 'loading';
    nowPlaying.textContent = active
      ? settings.showTrackTitles
        ? snapshot.title
        : '🎵'
      : T.nothingPlaying;
    const percent =
      snapshot.durationMs > 0
        ? Math.min(100, (snapshot.positionMs / snapshot.durationMs) * 100)
        : 0;
    fill.style.width = `${percent}%`;
    bar.setAttribute('aria-valuenow', String(Math.round(percent)));
    const playing = snapshot.status === 'playing';
    toggle.textContent = playing ? '⏸️' : '▶️';
    toggle.setAttribute('aria-label', playing ? T.pause : T.play);
  }

  /** Applies the crawler mode: every control and tile is disabled except the lock. */
  function applyLock(): void {
    const locked = deps.getSettings().lockButtonsMode;
    lockedNote.hidden = !locked;
    for (const button of [
      previous,
      toggle,
      stop,
      next,
      startScan,
      ...grid.querySelectorAll('button'),
    ]) {
      button.disabled = locked;
      button.setAttribute('aria-disabled', String(locked));
    }
  }

  function paintScanArea(): void {
    const supported = deps.nfc.isSupported();
    const active = deps.nfc.isActive();
    startScan.hidden = !supported || active;
    scanNote.textContent = !supported ? T.scanUnsupported : active ? T.scanHint : '';
  }

  startScan.addEventListener('click', () => {
    void deps.nfc.start().then((started) => {
      if (!started.ok) showFeedback(toneSpec('problem'));
      paintScanArea();
      applyLock();
    });
  });

  function paintTiles(): void {
    const settings = deps.getSettings();
    tilesSection.hidden = !settings.allowQuickTilesWithoutTag;
    grid.style.gridTemplateColumns = `repeat(${settings.gridColumns}, minmax(0, 1fr))`;
    grid.replaceChildren();
    const shown = selectTiles(tiles, settings);
    tilesEmpty.hidden = shown.length > 0;
    shown.forEach((mapping, index) => {
      const tile = el('button', TILE_BASE);
      tile.type = 'button';
      tile.style.backgroundColor = tileColor(mapping, index);
      tile.setAttribute('aria-label', mapping.label);
      const icon = el('span', 'text-5xl', tileIcon(mapping));
      tile.append(icon);
      const coverRef = mapping.visual?.coverImageRef ?? null;
      if (settings.showCoverArt && coverRef !== null && deps.resolveCover !== undefined) {
        void deps.resolveCover(coverRef).then((src) => {
          if (src === null) return;
          // The cover fills the tile; the title (when shown) sits on a dark pill on top of it.
          tile.classList.add('relative', 'overflow-hidden');
          const picture = coverImage(src, 'absolute inset-0 h-full w-full object-cover');
          tile.prepend(picture);
          icon.hidden = true;
          for (const child of [...tile.children]) {
            if (child !== picture) (child as HTMLElement).classList.add('relative');
          }
        });
      }
      if (settings.showTrackTitles) {
        tile.append(
          el(
            'span',
            'rounded-lg bg-black/60 px-2 py-0.5 text-center text-base font-bold leading-tight text-white',
            mapping.label,
          ),
        );
      }
      tile.addEventListener('click', () => {
        void deps.runTile(mapping).then((result) => {
          if (result.ok) showFeedback(toneSpec('success'));
          else {
            showFeedback(toneSpec(toneForError(result.error.code)));
          }
        });
      });
      grid.append(tile);
    });
  }

  deps.player.subscribe((event) => {
    if (event.type === 'error') showFeedback(toneSpec('problem'));
    else paintPlayer(event.snapshot);
  });

  async function refresh(): Promise<void> {
    const listed = await deps.mappings.list();
    tiles = listed.ok ? listed.value : [];
    paintTiles();
    paintPlayer(deps.player.snapshot());
    paintScanArea();
    applyLock();
  }
  void refresh();
  return {
    refresh,
    /** Shows the calm "rest" feedback (playback was stopped by the safety limits). */
    showRest: (): void => {
      showFeedback(toneSpec('rest'));
    },
  };
}

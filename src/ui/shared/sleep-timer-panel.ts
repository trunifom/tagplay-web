import type { SleepTimer, SleepTimerState } from '../../domain/media/sleep-timer';
import { formatTime } from './media-panel';
import { SLEEP_TEXT as T } from './strings';

export interface SleepTimerPanelDeps {
  timer: Pick<SleepTimer, 'state' | 'remainingMs' | 'subscribe' | 'cancel'>;
  /** Starts the timer (the app wires this to ModifierController.startSleepTimer). */
  start(minutes: number, finishCurrentTrack: boolean): { ok: boolean };
  /** Live settings: quick-start durations and the "finish current track" default. */
  getSettings(): { presetsMin: readonly number[]; finishTrackDefault: boolean };
  /** Countdown refresh while the timer runs. Defaults to window.setInterval; injectable for tests. */
  setIntervalFn?: (task: () => void, ms: number) => NonNullable<unknown>;
  clearIntervalFn?: (handle: NonNullable<unknown>) => void;
}

export interface SleepTimerPanelHandle {
  /** Re-reads the live settings (preset buttons). */
  refresh(): void;
}

const TICK_MS = 1000;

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
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const BUTTON_SECONDARY =
  'min-h-[var(--tp-touch-target-advanced,48px)] rounded-xl border border-current px-5 font-semibold ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const SUBTLE = 'text-sm text-[var(--tp-text-secondary)]';

/**
 * "Sleep timer" card: quick-start buttons (durations from `pwa.modifiers.sleepTimerPresetsMin`), a choice
 * whether the current track may finish, a live countdown and a cancel button.
 */
export function renderSleepTimerPanel(
  root: HTMLElement,
  deps: SleepTimerPanelDeps,
): SleepTimerPanelHandle {
  const section = el('section', CARD);
  section.setAttribute('aria-labelledby', 'sleep-title');
  const title = el('h2', 'text-xl font-bold', T.title);
  title.id = 'sleep-title';
  const status = el('p', 'font-semibold');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const alert = el(
    'p',
    'rounded-lg border border-[var(--tp-error)] p-3 text-sm text-[var(--tp-error)]',
    T.startFailed,
  );
  alert.setAttribute('role', 'alert');
  alert.hidden = true;

  const finishLabel = el('label', 'flex cursor-pointer items-center gap-2 text-sm');
  const finishBox = el('input');
  finishBox.type = 'checkbox';
  finishBox.checked = deps.getSettings().finishTrackDefault;
  finishLabel.append(finishBox, el('span', '', T.finishTrack));

  const presets = el('div', 'flex flex-wrap gap-2');
  const cancel = el('button', BUTTON_SECONDARY, T.cancel);
  cancel.type = 'button';
  cancel.addEventListener('click', () => {
    deps.timer.cancel();
  });

  section.append(title, status, alert, el('p', SUBTLE, T.hint), presets, finishLabel, cancel);
  root.append(section);

  function renderPresets(): void {
    presets.replaceChildren();
    for (const minutes of deps.getSettings().presetsMin) {
      const button = el('button', BUTTON, T.minutes(minutes));
      button.type = 'button';
      button.addEventListener('click', () => {
        alert.hidden = deps.start(minutes, finishBox.checked).ok;
      });
      presets.append(button);
    }
  }

  let ticker: NonNullable<unknown> | null = null;
  const setIntervalFn = deps.setIntervalFn ?? ((task, ms) => globalThis.setInterval(task, ms));
  const clearIntervalFn =
    deps.clearIntervalFn ?? ((handle) => globalThis.clearInterval(handle as number));

  function paint(state: SleepTimerState): void {
    cancel.hidden = state.status === 'idle';
    if (state.status === 'running') {
      status.textContent = T.running(
        formatTime(deps.timer.remainingMs()),
        state.finishCurrentTrack,
      );
    } else {
      status.textContent = state.status === 'finishing' ? T.finishing : T.idle;
    }
    // The countdown only ticks while the timer runs; no timer is left behind afterwards.
    if (state.status === 'running' && ticker === null) {
      ticker = setIntervalFn(() => {
        paint(deps.timer.state());
      }, TICK_MS);
    } else if (state.status !== 'running' && ticker !== null) {
      clearIntervalFn(ticker);
      ticker = null;
    }
  }

  deps.timer.subscribe(paint);
  renderPresets();
  paint(deps.timer.state());
  return { refresh: renderPresets };
}

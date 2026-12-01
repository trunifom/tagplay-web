import type { GateChallenge, GateResponse } from '../../domain/parental/gate';
import type { Result } from '../../domain/result';
import { GATE_TEXT as T } from './texts';

/** What the dialog needs from the ParentalController. */
export interface GateDialogDeps {
  challenge(): GateChallenge;
  unlock(challenge: GateChallenge, response: GateResponse): Promise<Result<void>>;
  lockedForMs(): number;
  attemptsLeft(): number;
  /** Called after a successful unlock (the app switches to the advanced mode). */
  onUnlocked(): void;
  /** Monotonic clock for the hold gesture; performance.now in the app. */
  nowMs?: () => number;
  /** Progress ticker of the hold gesture. Defaults to window.setInterval; injectable for tests. */
  setIntervalFn?: (task: () => void, ms: number) => NonNullable<unknown>;
  clearIntervalFn?: (handle: NonNullable<unknown>) => void;
}

export interface GateDialogHandle {
  close(): void;
}

const PROGRESS_TICK_MS = 50;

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

const OVERLAY = 'fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4';
const CARD =
  'flex w-full max-w-sm flex-col gap-4 rounded-3xl bg-[var(--tp-surface)] p-6 text-[var(--tp-text-primary)] shadow-xl';
const BUTTON =
  'min-h-[var(--tp-touch-target-simple,72px)] rounded-2xl bg-[var(--tp-primary)] px-5 text-lg font-bold text-[var(--tp-on-primary,#fff)] ' +
  'focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2';
const BUTTON_SECONDARY =
  'min-h-[var(--tp-touch-target-simple,72px)] rounded-2xl border-2 border-current px-5 text-lg font-semibold ' +
  'focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-2';
const INPUT =
  'min-h-[var(--tp-touch-target-simple,72px)] rounded-2xl border-2 border-current bg-transparent px-4 text-center text-3xl tracking-widest';

/**
 * The parental gate as a modal dialog. One of three challenges is shown (maths, hold-to-confirm, PIN); the
 * "none" type never opens a dialog because the caller skips it. Wrong answers show a friendly message with
 * the remaining attempts; after too many the dialog shows how long to wait. A new challenge is requested
 * after every failure, so a child cannot learn the answer by trial and error.
 */
export function openParentalGateDialog(root: HTMLElement, deps: GateDialogDeps): GateDialogHandle {
  const nowMs = deps.nowMs ?? (() => performance.now());
  const setIntervalFn = deps.setIntervalFn ?? ((task, ms) => globalThis.setInterval(task, ms));
  const clearIntervalFn =
    deps.clearIntervalFn ?? ((handle) => globalThis.clearInterval(handle as number));

  const overlay = el('div', OVERLAY);
  const card = el('div', CARD);
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'gate-title');
  const title = el('h2', 'text-2xl font-bold', T.title);
  title.id = 'gate-title';
  const prompt = el('p', 'text-xl');
  const body = el('div', 'flex flex-col gap-4');
  const message = el('p', 'min-h-6 text-center font-semibold text-[var(--tp-error)]');
  message.setAttribute('role', 'alert');
  const cancel = el('button', BUTTON_SECONDARY, T.cancel);
  cancel.type = 'button';
  card.append(title, prompt, body, message, cancel);
  overlay.append(card);
  root.append(overlay);

  let hold: { handle: NonNullable<unknown> | null; startMs: number } | null = null;
  let current: GateChallenge = deps.challenge();
  let closed = false;

  function stopHold(): void {
    if (hold?.handle != null) clearIntervalFn(hold.handle);
    hold = null;
  }

  function close(): void {
    if (closed) return;
    closed = true;
    stopHold();
    overlay.remove();
  }

  /** Locked state or a wrong answer: shows why, then asks a fresh question. */
  function showFailure(): void {
    const lockedMs = deps.lockedForMs();
    message.textContent =
      lockedMs > 0 ? T.locked(Math.ceil(lockedMs / 1000)) : T.wrong(deps.attemptsLeft());
    current = deps.challenge();
    render();
  }

  /** True while an answer is being checked: a second submit (double tap, Enter twice) must not count as a wrong answer. */
  let submitting = false;

  async function submit(response: GateResponse): Promise<void> {
    if (submitting) return;
    submitting = true;
    try {
      const result = await deps.unlock(current, response);
      if (closed) return;
      if (result.ok) {
        close();
        deps.onUnlocked();
      } else if (result.error.technicalDetail === 'response does not match the challenge') {
        message.textContent = T.failed;
      } else {
        showFailure();
      }
    } finally {
      submitting = false;
    }
  }

  function renderTextChallenge(kind: 'math' | 'pin', maxLength: number): void {
    const form = el('form', 'flex flex-col gap-4');
    const input = el('input', INPUT);
    input.type = kind === 'pin' ? 'password' : 'text';
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    input.maxLength = maxLength;
    input.setAttribute('aria-label', kind === 'pin' ? T.pinLabel : T.mathLabel);
    const send = el('button', BUTTON, T.submit);
    send.type = 'submit';
    form.append(input, send);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const value = input.value;
      input.value = '';
      void submit(kind === 'pin' ? { type: 'pin', pin: value } : { type: 'math', answer: value });
    });
    body.append(form);
    input.focus();
  }

  function renderHold(durationMs: number): void {
    const progress = el('progress', 'h-6 w-full');
    progress.max = 100;
    progress.value = 0;
    progress.setAttribute('aria-label', T.holdProgress);
    const button = el('button', BUTTON, T.holdButton);
    button.type = 'button';
    button.style.touchAction = 'none';

    const begin = (): void => {
      if (hold !== null) return;
      const startMs = nowMs();
      message.textContent = '';
      const handle = setIntervalFn(() => {
        progress.value = Math.min(100, ((nowMs() - startMs) / durationMs) * 100);
      }, PROGRESS_TICK_MS);
      hold = { handle, startMs };
    };
    const end = (): void => {
      if (hold === null) return;
      const heldMs = nowMs() - hold.startMs;
      stopHold();
      progress.value = 0;
      // A too short press is only a hint, not a wrong answer (accidental touches must not lock the gate).
      if (heldMs < durationMs) message.textContent = T.holdTooShort;
      else void submit({ type: 'hold', heldMs });
    };
    // Losing the focus (Tab, screen change) ends a hold without an answer; otherwise the stale start time would make
    // the next short tap look like a long hold.
    const cancel = (): void => {
      if (hold === null) return;
      stopHold();
      progress.value = 0;
    };
    button.addEventListener('blur', cancel);
    button.addEventListener('pointerdown', begin);
    button.addEventListener('pointerup', end);
    button.addEventListener('pointercancel', end);
    button.addEventListener('pointerleave', end);
    // Keyboard users hold Space or Enter.
    button.addEventListener('keydown', (event) => {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        if (!event.repeat) begin();
      }
    });
    button.addEventListener('keyup', (event) => {
      if (event.key === ' ' || event.key === 'Enter') end();
    });
    body.append(progress, button);
  }

  function render(): void {
    stopHold();
    body.replaceChildren();
    switch (current.type) {
      case 'math':
        prompt.textContent = T.mathPrompt(current.question);
        renderTextChallenge('math', 4);
        break;
      case 'pin':
        prompt.textContent = T.pinPrompt;
        renderTextChallenge('pin', current.length);
        break;
      case 'hold':
        prompt.textContent = T.holdPrompt;
        renderHold(current.durationMs);
        break;
      case 'none':
        // Not shown normally; if it happens the gate is open, so confirm at once.
        void submit({ type: 'math', answer: '' });
        break;
    }
  }

  cancel.addEventListener('click', close);
  overlay.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  render();
  return { close };
}

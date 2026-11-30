import type { SimulatorProfile } from '../../adapters/tag-simulator-adapter';
import type { TagPlayError } from '../../domain/errors';
import type { Result } from '../../domain/result';
import { SCAN_TEXT as T, messageForError } from './strings';

/** The simulator operations the drawer needs (matches TagSimulatorAdapter). */
export interface SimulatorLike {
  isSupported(): boolean;
  start(): Promise<Result<void>>;
  stop(): void;
  tapProfile(profileId: string): Result<void>;
  doubleTapProfile(profileId: string): Result<void>;
  tap(uid: string): Result<void>;
  removeTag(): Result<void>;
  triggerReadingError(): Result<void>;
}

export interface SimulatorDrawerDeps {
  simulator: SimulatorLike;
  profiles: readonly SimulatorProfile[];
}

export interface SimulatorDrawerController {
  /** Shows/hides the drawer and starts/stops the simulator according to features.enableTagSimulator. */
  refresh(): Promise<void>;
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

const BUTTON =
  'min-h-[var(--tp-touch-target-advanced,48px)] rounded-xl bg-[var(--tp-primary)] px-4 font-semibold text-[var(--tp-on-primary,#fff)] ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const BUTTON_SECONDARY =
  'min-h-[var(--tp-touch-target-advanced,48px)] rounded-xl border border-current px-4 font-semibold ' +
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const SUBTLE = 'text-sm text-[var(--tp-text-secondary)]';

/**
 * Collapsible developer drawer that drives the tag simulator (profiles, double tap, tag removal, read
 * error, custom UID). It only exists while `features.enableTagSimulator` is on; the visibility follows the
 * live config through `refresh()`.
 */
export function renderSimulatorDrawer(
  root: HTMLElement,
  deps: SimulatorDrawerDeps,
): SimulatorDrawerController {
  const details = el(
    'details',
    'rounded-2xl border border-dashed border-[var(--tp-warning)] bg-[var(--tp-surface)] p-4',
  );
  details.open = true;
  const summary = el('summary', 'cursor-pointer font-bold');
  summary.append(
    el('span', '', T.simulatorTitle),
    el(
      'span',
      'ml-2 rounded bg-[var(--tp-warning)] px-2 py-0.5 text-xs text-[var(--tp-on-warning,#fff)]',
      T.simulatorBadge,
    ),
  );
  const body = el('div', 'mt-3 flex flex-col gap-3');
  const failure = el(
    'p',
    'rounded-lg border border-[var(--tp-error)] p-3 text-sm text-[var(--tp-error)]',
  );
  failure.setAttribute('role', 'alert');
  failure.hidden = true;

  /** Shows the friendly message when a simulator action fails (e.g. simulator not started). */
  const report = (result: Result<void>): void => {
    if (result.ok) {
      failure.hidden = true;
      return;
    }
    const error: TagPlayError = result.error;
    failure.textContent = messageForError(error);
    failure.hidden = false;
  };

  // --- profile list -----------------------------------------------------------------------
  const list = el('ul', 'flex flex-col gap-2');
  for (const profile of deps.profiles) {
    const item = el('li', 'flex flex-wrap items-center justify-between gap-2');
    const info = el('div');
    info.append(
      el('p', 'font-semibold', profile.label),
      el('p', SUBTLE, `${profile.description} · ${profile.uid}`),
    );
    const actions = el('div', 'flex gap-2');
    const tap = el('button', BUTTON, T.simulatorTap);
    tap.type = 'button';
    tap.dataset['profile'] = profile.id;
    tap.addEventListener('click', () => {
      report(deps.simulator.tapProfile(profile.id));
    });
    const double = el('button', BUTTON_SECONDARY, T.simulatorDoubleTap);
    double.type = 'button';
    double.dataset['profile'] = profile.id;
    double.addEventListener('click', () => {
      report(deps.simulator.doubleTapProfile(profile.id));
    });
    actions.append(tap, double);
    item.append(info, actions);
    list.append(item);
  }

  // --- global actions ---------------------------------------------------------------------
  const globalActions = el('div', 'flex flex-wrap gap-2');
  const remove = el('button', BUTTON_SECONDARY, T.simulatorRemove);
  remove.type = 'button';
  remove.addEventListener('click', () => {
    report(deps.simulator.removeTag());
  });
  const readingError = el('button', BUTTON_SECONDARY, T.simulatorReadingError);
  readingError.type = 'button';
  readingError.addEventListener('click', () => {
    report(deps.simulator.triggerReadingError());
  });
  globalActions.append(remove, readingError);

  // --- custom UID -------------------------------------------------------------------------
  const custom = el('form', 'flex flex-wrap items-end gap-2');
  const customLabel = el(
    'label',
    'flex flex-col gap-1 text-sm font-semibold',
    T.simulatorCustomLabel,
  );
  const customInput = el(
    'input',
    'rounded-lg border border-current bg-transparent px-3 py-2 font-normal',
  );
  customInput.type = 'text';
  customInput.placeholder = T.simulatorCustomPlaceholder;
  customLabel.append(customInput);
  const customButton = el('button', BUTTON, T.simulatorCustomTap);
  customButton.type = 'submit';
  custom.append(customLabel, customButton);
  custom.addEventListener('submit', (event) => {
    event.preventDefault();
    report(deps.simulator.tap(customInput.value));
  });

  body.append(el('p', SUBTLE, T.simulatorHint), failure, list, globalActions, custom);
  details.append(summary, body);
  root.append(details);

  async function refresh(): Promise<void> {
    const enabled = deps.simulator.isSupported();
    details.hidden = !enabled;
    if (!enabled) {
      deps.simulator.stop();
      return;
    }
    const started = await deps.simulator.start();
    if (!started.ok) report(started);
  }

  void refresh();
  return { refresh };
}

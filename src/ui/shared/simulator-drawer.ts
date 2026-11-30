import type { SimulatorProfile } from '../../adapters/tag-simulator-adapter';
import type { TagPlayError } from '../../domain/errors';
import type { Result } from '../../domain/result';
import { localized } from './i18n';
import { SCAN_TEXT as T, messageForError } from './strings';

/** Names and explanations of the built-in simulator profiles (by profile id) in both languages. */
const PROFILE_TEXT = localized(
  {
    ntag215: {
      label: 'NTAG215 Sticker',
      description: '7 Byte, NDEF - der Standardfall für Web NFC',
    },
    tonie: {
      label: 'Tonie-Figur',
      description: 'ICODE SLIX-L (ISO 15693), UID beginnt mit E00403',
    },
    hotel_card: { label: 'Hotelkarte (MIFARE Classic)', description: '4 Byte, statische UID' },
    bank_card: {
      label: 'Bankkarte (Random UID 08)',
      description: '4 Byte mit Präfix 08 - muss abgelehnt werden',
    },
    seven_byte_08: {
      label: '7-Byte-UID mit 08',
      description: 'Darf NICHT als Random UID abgelehnt werden',
    },
    unknown_ntag: {
      label: 'Neuer, unbekannter Tag',
      description: 'NTAG ohne Zuordnung - löst "Jetzt zuordnen" aus',
    },
  },
  {
    ntag215: {
      label: 'NTAG215 sticker',
      description: '7 bytes, NDEF - the standard case for Web NFC',
    },
    tonie: {
      label: 'Tonie figure',
      description: 'ICODE SLIX-L (ISO 15693), UID starts with E00403',
    },
    hotel_card: { label: 'Hotel card (MIFARE Classic)', description: '4 bytes, static UID' },
    bank_card: {
      label: 'Bank card (random UID 08)',
      description: '4 bytes with prefix 08 - must be rejected',
    },
    seven_byte_08: {
      label: '7-byte UID with 08',
      description: 'Must NOT be rejected as a random UID',
    },
    unknown_ntag: {
      label: 'New, unknown tag',
      description: 'NTAG without assignment - triggers "Assign now"',
    },
  },
);

/** The profile's label and description in the active language (unknown profiles keep their own text). */
function profileText(profile: SimulatorProfile): { label: string; description: string } {
  const known = (PROFILE_TEXT as Record<string, { label: string; description: string }>)[
    profile.id
  ];
  return known ?? { label: profile.label, description: profile.description };
}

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
    const text = profileText(profile);
    info.append(
      el('p', 'font-semibold', text.label),
      el('p', SUBTLE, `${text.description} · ${profile.uid}`),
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

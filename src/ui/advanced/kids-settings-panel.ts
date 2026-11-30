import type { PlayTimeStatus } from '../../app/play-time-tracker';
import type { ParentalGateType } from '../../domain/config/types';
import type { TagPlayError } from '../../domain/errors';
import type { Result } from '../../domain/result';
import { messageForError } from '../shared/strings';
import { PARENT_TEXT as T } from '../simple/texts';

/** Boolean kids settings that the panel can toggle. */
export type KidsFlag = 'blockExternalLinks' | 'allowQuickTilesWithoutTag' | 'lockButtonsMode';

export interface KidsSettingsPanelDeps {
  controller: {
    enterKidsMode(): Promise<Result<void>>;
    setGateType(type: ParentalGateType): Promise<Result<void>>;
    setPin(pin: string): Promise<Result<void>>;
    clearPin(): Promise<Result<void>>;
  };
  /** Live values of the `kids` settings. */
  getKids(): {
    parentalGateType: ParentalGateType;
    pinHash: string | null;
    blockExternalLinks: boolean;
    allowQuickTilesWithoutTag: boolean;
    lockButtonsMode: boolean;
    maxVolumePercent: number;
  };
  /** Today's play time (kids safety limits); omitted when the feature is not wired. */
  playTime?: {
    status(): PlayTimeStatus;
    reset(): Promise<Result<void>>;
  };
  /** Persists one kids setting (ConfigStore.setOverride('kids.<key>', value)). */
  setKids(key: KidsFlag | 'maxVolumePercent', value: boolean | number): Promise<Result<unknown>>;
}

export interface KidsSettingsPanelHandle {
  /** Re-reads the live settings. */
  refresh(): void;
}

const GATE_TYPES: readonly ParentalGateType[] = ['math_challenge', 'hold_3s', 'pin', 'none'];
const MIN_VOLUME = 10;
const MAX_VOLUME = 100;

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
const FIELD =
  'min-h-[var(--tp-touch-target-advanced,48px)] rounded-xl border border-current bg-transparent px-3';
const SUBTLE = 'text-sm text-[var(--tp-text-secondary)]';

/**
 * "Kindersicherung" card of the advanced mode: start the kids mode, choose the gate type, set or remove the PIN
 * and tune the kids options (link block, quick tiles, crawler mode, maximum volume). Every change is saved
 * at once (ConfigStore) and shown in a status line; failures appear as friendly alerts.
 */
export function renderKidsSettingsPanel(
  root: HTMLElement,
  deps: KidsSettingsPanelDeps,
): KidsSettingsPanelHandle {
  const section = el('section', CARD);
  section.setAttribute('aria-labelledby', 'kids-title');
  const title = el('h2', 'text-xl font-bold', T.title);
  title.id = 'kids-title';
  const status = el('p', 'text-sm font-medium');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const alert = el(
    'p',
    'rounded-lg border border-[var(--tp-error)] p-3 text-sm text-[var(--tp-error)]',
  );
  alert.setAttribute('role', 'alert');
  alert.hidden = true;

  const showOk = (text: string): void => {
    alert.hidden = true;
    status.textContent = text;
  };
  const showError = (error: TagPlayError): void => {
    status.textContent = '';
    alert.hidden = false;
    alert.textContent = messageForError(error);
  };
  /** Runs a settings change; shows the result and keeps the controls in sync with the stored value. */
  async function apply(task: Promise<Result<unknown>>, okText: string): Promise<void> {
    const result = await task;
    if (result.ok) showOk(okText);
    else showError(result.error);
    refresh();
  }

  const start = el('button', BUTTON, `🧒 ${T.startKids}`);
  start.type = 'button';
  start.addEventListener('click', () => {
    void deps.controller.enterKidsMode().then((result) => {
      if (!result.ok) showError(result.error);
    });
  });

  // --- gate type ---------------------------------------------------------------------------------------
  const gateLabel = el('label', 'flex flex-col gap-1 text-sm font-medium');
  const gateSelect = el('select', FIELD);
  // An explicit name keeps the accessible name short (otherwise it would include every option text).
  gateSelect.setAttribute('aria-label', T.gateType);
  for (const type of GATE_TYPES) {
    const option = el('option', '', T.gateTypes[type]);
    option.value = type;
    gateSelect.append(option);
  }
  gateLabel.append(T.gateType, gateSelect);
  gateSelect.addEventListener('change', () => {
    void apply(deps.controller.setGateType(gateSelect.value as ParentalGateType), T.saved);
  });

  // --- PIN ---------------------------------------------------------------------------------------------
  const pinBox = el('div', 'flex flex-col gap-2');
  const pinState = el('p', SUBTLE);
  const pinRow = el('div', 'flex flex-wrap items-end gap-2');
  const pinLabel = el('label', 'flex flex-1 flex-col gap-1 text-sm font-medium');
  const pinInput = el('input', FIELD);
  pinInput.type = 'password';
  pinInput.inputMode = 'numeric';
  pinInput.autocomplete = 'new-password';
  pinInput.maxLength = 4;
  pinLabel.append(T.pinNew, pinInput);
  const pinSave = el('button', BUTTON, T.pinSet);
  pinSave.type = 'button';
  const pinClear = el('button', BUTTON_SECONDARY, T.pinClear);
  pinClear.type = 'button';
  pinRow.append(pinLabel, pinSave, pinClear);
  pinBox.append(el('h3', 'font-semibold', T.pinTitle), pinState, pinRow);
  pinSave.addEventListener('click', () => {
    const pin = pinInput.value;
    pinInput.value = '';
    void apply(deps.controller.setPin(pin), T.pinSaved);
  });
  pinClear.addEventListener('click', () => {
    void apply(deps.controller.clearPin(), T.pinCleared);
  });

  // --- options -----------------------------------------------------------------------------------------
  const options = el('div', 'flex flex-col gap-3');
  const checkboxes = new Map<KidsFlag, HTMLInputElement>();
  const addFlag = (key: KidsFlag, text: string): void => {
    const label = el(
      'label',
      'flex min-h-[var(--tp-touch-target-advanced,48px)] cursor-pointer items-center gap-3',
    );
    const box = el('input');
    box.type = 'checkbox';
    box.addEventListener('change', () => {
      void apply(deps.setKids(key, box.checked), T.saved);
    });
    label.append(box, el('span', '', text));
    checkboxes.set(key, box);
    options.append(label);
  };
  options.append(el('h3', 'font-semibold', T.options));
  addFlag('blockExternalLinks', T.blockLinks);
  addFlag('allowQuickTilesWithoutTag', T.quickTiles);
  addFlag('lockButtonsMode', T.lockButtons);

  const volumeLabel = el('label', 'flex flex-col gap-1 text-sm font-medium');
  const volumeValue = el('span');
  const volume = el('input');
  volume.type = 'range';
  volume.min = String(MIN_VOLUME);
  volume.max = String(MAX_VOLUME);
  volume.step = '5';
  volumeLabel.append(volumeValue, volume);
  volume.addEventListener('input', () => {
    volumeValue.textContent = `${T.volume}: ${volume.value} %`;
  });
  volume.addEventListener('change', () => {
    void apply(deps.setKids('maxVolumePercent', Number(volume.value)), T.saved);
  });
  options.append(volumeLabel);

  // --- play time ---------------------------------------------------------------------------------------
  const playBox = el('div', 'flex flex-col gap-2');
  const playState = el('p', SUBTLE);
  playState.setAttribute('role', 'status');
  const playReset = el('button', BUTTON_SECONDARY, T.playTimeReset);
  playReset.type = 'button';
  playReset.addEventListener('click', () => {
    const playTime = deps.playTime;
    if (playTime === undefined) return;
    void apply(playTime.reset(), T.playTimeResetDone);
  });
  playBox.append(el('h3', 'font-semibold', T.playTimeTitle), playState, playReset);

  section.append(
    title,
    el('p', SUBTLE, T.intro),
    start,
    gateLabel,
    pinBox,
    ...(deps.playTime === undefined ? [] : [playBox]),
    options,
    status,
    alert,
    el('p', SUBTLE, T.hint),
    ...(deps.playTime === undefined ? [] : [el('p', SUBTLE, T.playTimeHint)]),
  );
  root.append(section);

  function refresh(): void {
    const kids = deps.getKids();
    gateSelect.value = kids.parentalGateType;
    pinState.textContent = kids.pinHash === null ? T.pinNone : T.pinHas;
    pinClear.hidden = kids.pinHash === null;
    for (const [key, box] of checkboxes) box.checked = kids[key];
    volume.value = String(kids.maxVolumePercent);
    volumeValue.textContent = `${T.volume}: ${kids.maxVolumePercent} %`;
    if (deps.playTime !== undefined) {
      const play = deps.playTime.status();
      const parts = [T.playTimeUsed(Math.floor(play.usedSeconds / 60))];
      if (play.remainingSeconds === null) parts.push(T.playTimeNoLimit);
      else parts.push(T.playTimeLeft(Math.ceil(play.remainingSeconds / 60)));
      if (play.rest === 'quiet_hours') parts.push(T.playTimeQuiet);
      if (play.rest === 'daily_limit') parts.push(T.playTimeUsedUp);
      playState.textContent = parts.join(' ');
    }
  }
  refresh();
  return { refresh };
}

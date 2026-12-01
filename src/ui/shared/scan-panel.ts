import type { TagInputSource } from '../../domain/nfc/tag-input';
import type { TagPlayError } from '../../domain/errors';
import type { ScanOutcomeEvent, ScanOutcomeListener } from '../../domain/scan/pipeline';
import { SCAN_TEXT as T, messageForError } from './strings';

/** What the panel needs from the app; everything is injected so the panel is unit-testable. */
export interface ScanPanelDeps {
  nfc: TagInputSource;
  qr: TagInputSource;
  pipeline: { onOutcome(listener: ScanOutcomeListener): () => void };
  /** Live feature flags (features.enableQrFallback). */
  getFeatures(): { enableQrFallback: boolean };
  /** The `<video>` element the QR camera renders into; the panel shows it while QR scanning is active. */
  qrVideo: HTMLElement;
  /** Called when the user wants to assign an unknown tag (the assign dialog lives in ui/advanced/assign-dialog.ts). */
  onAssign?: (tagKey: string) => void;
  /** Edit mode (scan = open the tag for (re)programming instead of playing it). Without it the switch is not shown. */
  editMode?: { isOn(): boolean; set(enabled: boolean): void };
}

export interface ScanPanelController {
  /** Re-reads feature flags / browser support (call after a config change). */
  refresh(): void;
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
const SUBTLE = 'text-sm text-[var(--tp-text-secondary)]';

/** Visual tone of a result: success/neutral/problem. Colours come from the theme variables. */
type Tone = 'ok' | 'neutral' | 'problem';
const TONE_CLASS: Record<Tone, string> = {
  ok: 'border-[var(--tp-success)]',
  neutral: 'border-[var(--tp-text-secondary)]',
  problem: 'border-[var(--tp-error)]',
};

/** Message and tone for each pipeline outcome. */
function describeOutcome(outcome: ScanOutcomeEvent): { text: string; tone: Tone } {
  switch (outcome.kind) {
    case 'started':
      return { text: T.started(outcome.mapping.label), tone: 'ok' };
    case 'restarted':
      return { text: T.restarted(outcome.mapping.label), tone: 'ok' };
    case 'toggled':
      return { text: T.toggled(outcome.mapping.label), tone: 'ok' };
    case 'controlled':
      return {
        text:
          outcome.control === 'stop'
            ? T.stopped(outcome.mapping.label)
            : T.skipped(outcome.mapping.label),
        tone: 'ok',
      };
    case 'unknown_tag':
      return { text: T.unknownTag(outcome.tag.tagKey), tone: 'neutral' };
    case 'edit_requested':
      return {
        text:
          outcome.mapping === null
            ? T.editNew(outcome.tag.tagKey)
            : T.editKnown(outcome.mapping.label),
        tone: 'ok',
      };
    case 'ignored': {
      const text = {
        debounced: T.ignoredDebounced,
        same_tag_policy: T.ignoredPolicy,
        disabled: T.ignoredDisabled,
      }[outcome.reason];
      return { text, tone: 'neutral' };
    }
    case 'unsupported_action':
      return { text: T.unsupportedAction(outcome.actionType), tone: 'neutral' };
    case 'tag_lost':
      return { text: T.tagLost, tone: 'neutral' };
    case 'rejected':
    case 'error':
      return { text: messageForError(outcome.error), tone: 'problem' };
  }
}

/**
 * The "Start & Scan" card: start/stop buttons for NFC and QR scanning, honest hints when a source is not
 * available, and a card that shows what happened with the last tag (incl. "assign now" for new tags).
 * Starting a source happens inside the click handler, i.e. inside a user gesture (required by Web NFC
 * and camera access).
 */
export function renderScanPanel(root: HTMLElement, deps: ScanPanelDeps): ScanPanelController {
  const section = el('section', CARD);
  section.setAttribute('aria-labelledby', 'scan-title');
  const title = el('h2', 'text-xl font-bold', T.title);
  title.id = 'scan-title';

  // Live regions: the state line for the scanner, the result card for the last tag.
  const state = el('p', SUBTLE);
  state.setAttribute('role', 'status');
  state.setAttribute('aria-live', 'polite');
  const failure = el(
    'p',
    'rounded-lg border border-[var(--tp-error)] p-3 text-sm text-[var(--tp-error)]',
  );
  failure.setAttribute('role', 'alert');
  failure.hidden = true;

  const nfcButton = el('button', BUTTON, T.nfcStart);
  nfcButton.type = 'button';
  const qrButton = el('button', BUTTON, T.qrStart);
  qrButton.type = 'button';
  const buttons = el('div', 'flex flex-wrap gap-3');
  buttons.append(nfcButton, qrButton);

  deps.qrVideo.className = 'w-full max-h-64 rounded-xl bg-black object-cover';
  deps.qrVideo.hidden = true;

  const result = el('div', 'rounded-xl border-2 p-4 flex flex-col gap-2');
  result.hidden = true;
  const resultText = el('p', 'font-semibold');
  resultText.setAttribute('role', 'status');
  const assignButton = el('button', BUTTON, T.assign);
  assignButton.type = 'button';
  assignButton.hidden = true;
  result.append(
    el('h3', 'text-sm font-semibold uppercase', T.resultTitle),
    resultText,
    assignButton,
  );

  // Edit mode switch: a scanned tag is opened for (re)programming instead of being played.
  const editLabel = el('label', 'flex items-center gap-3 text-sm font-medium');
  const editBox = el('input');
  editBox.type = 'checkbox';
  editBox.className = 'h-5 w-5';
  editLabel.append(editBox, T.editMode);
  editLabel.hidden = deps.editMode === undefined;
  const editHint = el(
    'p',
    'rounded-lg border-2 border-[var(--tp-primary)] p-3 text-sm font-medium',
    T.editHint,
  );
  editHint.hidden = true;
  editBox.addEventListener('change', () => {
    deps.editMode?.set(editBox.checked);
    editHint.hidden = !editBox.checked;
  });

  section.append(title, state, failure, buttons, editLabel, editHint, deps.qrVideo, result);
  root.append(section);

  let assignTagKey: string | null = null;

  const showFailure = (error: TagPlayError): void => {
    failure.textContent = messageForError(error);
    failure.hidden = false;
  };

  /** Syncs buttons, hints and the QR preview with the sources' state. */
  function refresh(): void {
    const nfcSupported = deps.nfc.isSupported();
    const qrAvailable = deps.getFeatures().enableQrFallback && deps.qr.isSupported();

    if (deps.editMode !== undefined) {
      editBox.checked = deps.editMode.isOn();
      editHint.hidden = !editBox.checked;
    }
    nfcButton.disabled = !nfcSupported;
    nfcButton.textContent = deps.nfc.isActive() ? T.nfcStop : T.nfcStart;
    qrButton.hidden = !qrAvailable;
    qrButton.textContent = deps.qr.isActive() ? T.qrStop : T.qrStart;
    deps.qrVideo.hidden = !deps.qr.isActive();

    if (deps.nfc.isActive()) state.textContent = T.nfcScanning;
    else if (deps.qr.isActive()) state.textContent = T.qrScanning;
    else if (!nfcSupported && !qrAvailable) state.textContent = T.noScanAvailable;
    else if (!nfcSupported) state.textContent = T.nfcUnsupported;
    else state.textContent = T.idle;
  }

  /** Starts `source` (stopping the other one first) or stops it when it is already running. */
  async function toggle(source: TagInputSource, other: TagInputSource): Promise<void> {
    failure.hidden = true;
    if (source.isActive()) {
      source.stop();
    } else {
      other.stop();
      const started = await source.start();
      if (!started.ok) showFailure(started.error);
    }
    refresh();
  }

  nfcButton.addEventListener('click', () => {
    void toggle(deps.nfc, deps.qr);
  });
  qrButton.addEventListener('click', () => {
    void toggle(deps.qr, deps.nfc);
  });
  assignButton.addEventListener('click', () => {
    if (assignTagKey !== null) deps.onAssign?.(assignTagKey);
  });

  deps.pipeline.onOutcome((outcome) => {
    const { text, tone } = describeOutcome(outcome);
    result.className = `rounded-xl border-2 p-4 flex flex-col gap-2 ${TONE_CLASS[tone]}`;
    resultText.textContent = text;
    result.hidden = false;
    // Removing the tag must not take the "assign now" offer away: the user needs time to tap it.
    if (outcome.kind !== 'tag_lost') {
      assignTagKey = outcome.kind === 'unknown_tag' ? outcome.tag.tagKey : null;
      assignButton.hidden = assignTagKey === null || deps.onAssign === undefined;
    }
  });

  refresh();
  return { refresh };
}

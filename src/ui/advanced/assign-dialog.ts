import type { MediaChoice } from '../../app/media-controller';
import { WEBHOOK_METHODS, webhookHost } from '../../domain/actions/tag-action';
import type { PlaybackCommand, TagAction, WebhookMethod } from '../../domain/actions/tag-action';
import type { TagPlayError } from '../../domain/errors';
import type { Result } from '../../domain/result';
import { STYLE, el, shortTagKey } from '../shared/dom';
import { messageForError } from '../shared/strings';
import { ASSIGN_TEXT as T } from './texts';

type AssignType = keyof typeof T.types;

export interface AssignDialogDeps {
  /**
   * `assign`: a new tag; `relink`: replace the action of an existing mapping with another file (local media
   * only, the repair after a file moved); `reprogram`: replace the action of an existing mapping with ANY action.
   */
  mode: 'assign' | 'relink' | 'reprogram';
  tagKey: string;
  /** Name shown for a re-link / reprogram (the mapping's current label). */
  currentLabel?: string;
  /** What the tag does now (reprogram mode shows it, so the user knows what gets replaced). */
  currentSummary?: string;
  /** Scans the media folders (from a click, may ask for permission). An empty list means: no folder or no files. */
  browse(): Promise<Result<MediaChoice[]>>;
  /** False when the browser cannot pick folders at all (then the empty list says so). Default: true. */
  pickerSupported?: () => boolean;
  fileAction(relativePath: string, kind: 'audio' | 'video'): Promise<Result<TagAction>>;
  folderAction(relativeFolderPath: string): TagAction;
  /** Turns a pasted YouTube / YouTube Music link into an action (or a friendly error). */
  youtubeAction(url: string): Result<TagAction>;
  /**
   * Optional title lookup for a pasted YouTube link (oEmbed). Only passed when the user switched
   * "YouTube-Titel nachladen" on. A failure is shown as a hint, never as a blocking error.
   */
  youtubeMeta?: (url: string) => Promise<Result<{ title: string }>>;
  /** Debounce timers for the lookup (defaults to window timers; injectable for tests). */
  setTimeoutFn?: (task: () => void, ms: number) => unknown;
  clearTimeoutFn?: (handle: unknown) => void;
  /** Stores the result: creates the mapping (assign) or replaces its action (relink). */
  submit(action: TagAction, label: string): Promise<Result<{ label: string }>>;
  onDone(message: string): void;
  /** Default `modifier_sleep_timer` minutes. */
  defaultSleepMinutes?: number;
  /** Offers the webhook type (only with `features.enableWebhooks`); `timeoutMs` is the default per request. */
  webhooks?: { timeoutMs: number };
}

export interface AssignDialogHandle {
  close(): void;
}

const TITLE_DEBOUNCE_MS = 600;

const COMMANDS: readonly PlaybackCommand[] = [
  'toggle_pause',
  'stop',
  'next',
  'previous',
  'volume_cap_toggle',
];

/**
 * Dialog that links a tag to an action: YouTube link, local file, local folder playlist, sleep timer,
 * playback control or the admin card. In `relink` mode only local media is offered (the usual repair after a
 * file moved). Failures are shown as friendly messages inside the dialog and never close it.
 */
export function openAssignDialog(root: HTMLElement, deps: AssignDialogDeps): AssignDialogHandle {
  const relink = deps.mode === 'relink';
  const reprogram = deps.mode === 'reprogram';
  const overlay = el('div', STYLE.overlay);
  const card = el('form', STYLE.dialog);
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'assign-title');
  card.noValidate = true;
  const title = el(
    'h2',
    'text-xl font-bold',
    relink ? T.titleRelink : reprogram ? T.titleReprogram : T.titleNew,
  );
  title.id = 'assign-title';
  const tagInfo = el(
    'p',
    STYLE.subtle,
    `${T.tag}: ${(relink || reprogram) && deps.currentLabel ? deps.currentLabel : shortTagKey(deps.tagKey)}`,
  );
  const nowInfo = el(
    'p',
    STYLE.subtle,
    reprogram && deps.currentSummary ? T.currentAction(deps.currentSummary) : '',
  );
  nowInfo.hidden = nowInfo.textContent === '';

  const labelField = el('label', 'flex flex-col gap-1 text-sm font-medium');
  const labelInput = el('input', STYLE.field);
  labelInput.type = 'text';
  labelInput.maxLength = 80;
  labelInput.autocomplete = 'off';
  labelField.append(
    T.label,
    labelInput,
    el('span', STYLE.subtle, reprogram ? T.labelHintReprogram : T.labelHint),
  );

  const typeField = el('label', 'flex flex-col gap-1 text-sm font-medium');
  const typeSelect = el('select', STYLE.field);
  const types: AssignType[] = relink
    ? ['file', 'folder']
    : ['youtube', 'file', 'folder', 'sleep', 'control', 'admin'];
  if (!relink && deps.webhooks !== undefined) types.push('webhook');
  for (const type of types) {
    const option = el('option', '', T.types[type]);
    option.value = type;
    typeSelect.append(option);
  }
  typeField.append(T.type, typeSelect);

  const form = el('div', 'flex flex-col gap-3');
  const message = el('p', STYLE.alert);
  message.setAttribute('role', 'alert');
  message.hidden = true;
  const save = el('button', STYLE.button, T.save);
  save.type = 'submit';
  const cancel = el('button', STYLE.buttonSecondary, T.cancel);
  cancel.type = 'button';
  const actions = el('div', 'flex flex-wrap justify-end gap-2');
  actions.append(cancel, save);

  card.append(
    title,
    tagInfo,
    nowInfo,
    ...(relink ? [] : [labelField]),
    typeField,
    form,
    message,
    actions,
  );
  overlay.append(card);
  root.append(overlay);

  // --- state of the type specific sub forms -----------------------------------------------------------
  let choices: MediaChoice[] | null = null;
  let chosen:
    | { kind: 'file'; path: string; media: 'audio' | 'video' }
    | { kind: 'folder'; path: string }
    | null = null;
  let urlInput: HTMLInputElement | null = null;
  let minutesInput: HTMLInputElement | null = null;
  let finishBox: HTMLInputElement | null = null;
  let commandSelect: HTMLSelectElement | null = null;
  let methodSelect: HTMLSelectElement | null = null;
  let confirmBox: HTMLInputElement | null = null;
  let busy = false;

  const showError = (text: string): void => {
    message.hidden = false;
    message.textContent = text;
  };
  const showFailure = (error: TagPlayError): void => {
    showError(messageForError(error));
  };

  function renderMediaPicker(kind: 'file' | 'folder'): void {
    chosen = null;
    const load = el('button', STYLE.buttonSecondary, T.loadMedia);
    load.type = 'button';
    const status = el('p', STYLE.subtle);
    status.setAttribute('role', 'status');
    const select = el('select', STYLE.field);
    select.setAttribute('aria-label', kind === 'file' ? T.chooseFile : T.chooseFolder);
    select.hidden = true;
    form.append(load, status, select);

    const fill = (list: MediaChoice[]): void => {
      select.replaceChildren();
      const options: Array<{ label: string; value: string }> = [];
      for (const choice of list) {
        const prefix = list.length > 1 ? `${choice.rootLabel}: ` : '';
        if (kind === 'file') {
          for (const file of choice.files) {
            options.push({
              label: `${prefix}${file.relativePath}`,
              value: `${file.kind}|${file.relativePath}`,
            });
          }
        } else {
          for (const folder of choice.folders) {
            options.push({
              label: `${prefix}${folder === '' ? T.rootFolder : folder}`,
              value: `folder|${folder}`,
            });
          }
        }
      }
      if (options.length === 0) {
        const noFolderAtAll = list.length === 0;
        status.textContent =
          noFolderAtAll && deps.pickerSupported?.() === false ? T.pickerUnsupported : T.noMedia;
        select.hidden = true;
        chosen = null;
        return;
      }
      status.textContent = list.some((c) => c.truncated) ? T.truncated : '';
      for (const entry of options) {
        const option = el('option', '', entry.label);
        option.value = entry.value;
        select.append(option);
      }
      select.hidden = false;
      pick();
    };
    const pick = (): void => {
      const [type, ...rest] = select.value.split('|');
      const path = rest.join('|');
      chosen =
        kind === 'file'
          ? { kind: 'file', path, media: type === 'video' ? 'video' : 'audio' }
          : { kind: 'folder', path };
    };
    select.addEventListener('change', pick);
    load.addEventListener('click', () => {
      status.textContent = T.loading;
      load.disabled = true;
      void deps.browse().then((result) => {
        load.disabled = false;
        if (!result.ok) {
          status.textContent = '';
          showFailure(result.error);
          return;
        }
        message.hidden = true;
        choices = result.value;
        fill(choices);
      });
    });
  }

  // --- title lookup for YouTube links ---------------------------------------------------------------------
  let suggestedTitle = '';
  let lookupToken = 0;
  /** The link a lookup is running or succeeded for (typing + leaving the field must not ask twice). */
  let lookedUpUrl = '';
  let debounce: unknown = null;
  const setTimer = deps.setTimeoutFn ?? ((task, ms) => globalThis.setTimeout(task, ms));
  const clearTimer = deps.clearTimeoutFn ?? ((handle) => globalThis.clearTimeout(handle as number));

  /** Looks up the title while the user types or pastes a link; stale answers are ignored. */
  function watchYoutubeUrl(input: HTMLInputElement, status: HTMLElement): void {
    const meta = deps.youtubeMeta;
    if (meta === undefined) return;
    const run = (): void => {
      const url = input.value.trim();
      if (url !== '' && url === lookedUpUrl) return;
      lookedUpUrl = url;
      lookupToken += 1;
      const mine = lookupToken;
      suggestedTitle = '';
      labelInput.placeholder = '';
      if (url === '') {
        status.textContent = '';
        return;
      }
      status.textContent = T.titleLoading;
      void meta(url).then((result) => {
        if (mine !== lookupToken) return; // the link changed meanwhile
        if (result.ok) {
          suggestedTitle = result.value.title;
          labelInput.placeholder = suggestedTitle;
          status.textContent = T.titleFound(suggestedTitle);
        } else {
          lookedUpUrl = ''; // a failed lookup may be retried (e.g. when the network is back)
          status.textContent =
            result.error.code === 'ERR_YT_OFFLINE' ? T.titleOffline : T.titleFailed;
        }
      });
    };
    input.addEventListener('input', () => {
      if (debounce !== null) clearTimer(debounce);
      debounce = setTimer(run, TITLE_DEBOUNCE_MS);
    });
    input.addEventListener('change', () => {
      if (debounce !== null) clearTimer(debounce);
      run();
    });
  }

  function renderType(): void {
    lookupToken += 1; // a lookup of the previous form must not write into the new one
    lookedUpUrl = '';
    suggestedTitle = '';
    labelInput.placeholder = '';
    form.replaceChildren();
    message.hidden = true;
    urlInput = minutesInput = finishBox = null;
    commandSelect = null;
    methodSelect = confirmBox = null;
    const type = typeSelect.value as AssignType;
    if (type === 'youtube') {
      const field = el('label', 'flex flex-col gap-1 text-sm font-medium');
      urlInput = el('input', STYLE.field);
      urlInput.type = 'url';
      urlInput.placeholder = 'https://…';
      urlInput.autocomplete = 'off';
      // Reserve the line so that the status text appearing on blur cannot shift the buttons (a click would be lost).
      const metaStatus = el('span', `${STYLE.subtle} block min-h-[1.25rem]`);
      metaStatus.setAttribute('role', 'status');
      metaStatus.setAttribute('aria-live', 'polite');
      field.append(T.youtubeUrl, urlInput, el('span', STYLE.subtle, T.youtubeHint), metaStatus);
      form.append(field);
      watchYoutubeUrl(urlInput, metaStatus);
    } else if (type === 'file' || type === 'folder') {
      renderMediaPicker(type);
    } else if (type === 'sleep') {
      const field = el('label', 'flex flex-col gap-1 text-sm font-medium');
      minutesInput = el('input', STYLE.field);
      minutesInput.type = 'number';
      minutesInput.min = '1';
      minutesInput.max = '1440';
      minutesInput.value = String(deps.defaultSleepMinutes ?? 30);
      field.append(T.minutes, minutesInput);
      const finish = el(
        'label',
        'flex min-h-[var(--tp-touch-target-advanced,48px)] cursor-pointer items-center gap-3',
      );
      finishBox = el('input');
      finishBox.type = 'checkbox';
      finishBox.checked = true;
      finish.append(finishBox, el('span', '', T.finishTrack));
      form.append(field, finish);
    } else if (type === 'control') {
      const field = el('label', 'flex flex-col gap-1 text-sm font-medium');
      commandSelect = el('select', STYLE.field);
      for (const command of COMMANDS) {
        const option = el('option', '', T.commands[command]);
        option.value = command;
        commandSelect.append(option);
      }
      field.append(T.command, commandSelect);
      form.append(field);
    } else if (type === 'webhook') {
      const field = el('label', 'flex flex-col gap-1 text-sm font-medium');
      urlInput = el('input', STYLE.field);
      urlInput.type = 'url';
      urlInput.placeholder = 'https://…';
      urlInput.autocomplete = 'off';
      field.append(T.webhookUrl, urlInput, el('span', STYLE.subtle, T.webhookHint));
      const methodField = el('label', 'flex flex-col gap-1 text-sm font-medium');
      methodSelect = el('select', STYLE.field);
      for (const method of WEBHOOK_METHODS) {
        const option = el('option', '', method);
        option.value = method;
        methodSelect.append(option);
      }
      methodField.append(T.webhookMethod, methodSelect);
      const ask = el(
        'label',
        'flex min-h-[var(--tp-touch-target-advanced,48px)] cursor-pointer items-center gap-3',
      );
      confirmBox = el('input');
      confirmBox.type = 'checkbox';
      confirmBox.checked = true;
      ask.append(confirmBox, el('span', '', T.webhookConfirm));
      form.append(field, methodField, ask);
    } else {
      form.append(el('p', STYLE.subtle, T.adminInfo));
    }
  }

  /** Builds the action of the current form; resolves to an error text instead of throwing. */
  async function buildAction(): Promise<Result<TagAction> | { text: string }> {
    const type = typeSelect.value as AssignType;
    if (type === 'youtube') {
      const url = urlInput?.value.trim() ?? '';
      return url === '' ? { text: T.urlFirst } : deps.youtubeAction(url);
    }
    if (type === 'file') {
      if (chosen?.kind !== 'file') return { text: T.pickFirst };
      return deps.fileAction(chosen.path, chosen.media);
    }
    if (type === 'folder') {
      if (chosen?.kind !== 'folder') return { text: T.pickFirst };
      return { ok: true, value: deps.folderAction(chosen.path) };
    }
    if (type === 'sleep') {
      return {
        ok: true,
        value: {
          type: 'modifier_sleep_timer',
          durationMinutes: Number(minutesInput?.value),
          finishCurrentTrack: finishBox?.checked ?? true,
        },
      };
    }
    if (type === 'control') {
      return {
        ok: true,
        value: {
          type: 'modifier_playback_control',
          command: (commandSelect?.value ?? 'toggle_pause') as PlaybackCommand,
        },
      };
    }
    if (type === 'webhook') {
      const url = urlInput?.value.trim() ?? '';
      if (url === '') return { text: T.urlFirst };
      if (webhookHost(url) === null) return { text: T.webhookInvalid };
      return {
        ok: true,
        value: {
          type: 'webhook_http',
          url,
          method: (methodSelect?.value ?? 'GET') as WebhookMethod,
          timeoutMs: deps.webhooks?.timeoutMs ?? 5000,
          requiresConfirmation: confirmBox?.checked ?? true,
        },
      };
    }
    return { ok: true, value: { type: 'modifier_admin_mode' } };
  }

  function close(): void {
    overlay.remove();
  }

  card.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    save.disabled = true;
    message.hidden = true;
    void (async () => {
      try {
        const built = await buildAction();
        if ('text' in built) {
          showError(built.text);
          return;
        }
        if (!built.ok) {
          showFailure(built.error);
          return;
        }
        // The typed name wins; without one the looked-up YouTube title is used.
        const label = labelInput.value.trim() || suggestedTitle;
        const stored = await deps.submit(built.value, label);
        if (!stored.ok) {
          showFailure(stored.error);
          return;
        }
        close();
        deps.onDone(
          relink
            ? T.relinked
            : reprogram
              ? T.reprogrammed(stored.value.label)
              : T.saved(stored.value.label),
        );
      } finally {
        busy = false;
        save.disabled = false;
      }
    })();
  });
  typeSelect.addEventListener('change', renderType);
  cancel.addEventListener('click', close);
  overlay.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  renderType();
  (relink ? typeSelect : labelInput).focus();
  return { close };
}

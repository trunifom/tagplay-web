import type { TagPlayError } from '../../domain/errors';
import type { Result } from '../../domain/result';
import { STYLE, el } from '../shared/dom';
import { messageForError } from '../shared/strings';
import { PRIVACY_TEXT as T } from './texts';

/** The settings that decide whether the app talks to the internet (read live, shown as on/off). */
export interface PrivacySettings {
  embeddedYouTubePlayer: boolean;
  youtubePrivacyMode: boolean;
  fetchTitles: boolean;
  youtubeThumbnails: boolean;
  webhooks: boolean;
}

export interface PrivacyPanelDeps {
  getSettings(): PrivacySettings;
  /** Deletes every piece of data the app keeps on this device and reloads the app. */
  eraseAll(): Promise<Result<void>>;
  /** Where the confirmation dialog is shown. */
  dialogRoot: HTMLElement;
}

export interface PrivacyPanelHandle {
  /** Re-reads the settings (the on/off marks follow the configuration). */
  refresh(): void;
}

/**
 * "Privacy" card: says in plain words what stays on the device, when the app contacts the internet (with the
 * live on/off state of each feature) and offers to delete all local data after a confirmation. The text never
 * promises more than the code does: each network feature is listed with the host it talks to.
 */
export function renderPrivacyPanel(root: HTMLElement, deps: PrivacyPanelDeps): PrivacyPanelHandle {
  const section = el('section', STYLE.card);
  section.setAttribute('aria-labelledby', 'privacy-title');
  const title = el('h2', 'text-xl font-bold', T.title);
  title.id = 'privacy-title';
  const status = el('p', 'text-sm font-medium');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const alert = el('p', STYLE.alert);
  alert.setAttribute('role', 'alert');
  alert.hidden = true;

  const stored = el('ul', 'list-disc pl-5 text-sm');
  for (const line of T.storedItems) stored.append(el('li', '', line));

  const network = el('ul', 'flex flex-col gap-2 text-sm');
  const marks: Array<{ badge: HTMLElement; read: (s: PrivacySettings) => boolean }> = [];
  const addNetwork = (
    label: string,
    detail: string,
    read: (settings: PrivacySettings) => boolean,
  ): void => {
    const item = el('li', 'flex flex-col gap-0.5');
    const head = el('div', 'flex flex-wrap items-center gap-2');
    const badge = el('span', STYLE.badge);
    head.append(el('span', 'font-semibold', label), badge);
    item.append(head, el('span', STYLE.subtle, detail));
    network.append(item);
    marks.push({ badge, read });
  };
  addNetwork(T.youtubePlayer, T.youtubePlayerDetail, (s) => s.embeddedYouTubePlayer);
  addNetwork(T.youtubePrivacy, T.youtubePrivacyDetail, (s) => s.youtubePrivacyMode);
  addNetwork(T.titles, T.titlesDetail, (s) => s.fetchTitles);
  addNetwork(T.thumbnails, T.thumbnailsDetail, (s) => s.youtubeThumbnails);
  addNetwork(T.webhooks, T.webhooksDetail, (s) => s.webhooks);

  const erase = el('button', STYLE.buttonDanger, T.eraseButton);
  erase.type = 'button';

  section.append(
    title,
    el('p', STYLE.subtle, T.intro),
    status,
    alert,
    el('h3', 'font-semibold', T.storedTitle),
    stored,
    el('h3', 'font-semibold', T.networkTitle),
    network,
    el('p', 'text-sm font-medium', T.nothingElse),
    el('h3', 'font-semibold', T.yourDataTitle),
    el('p', STYLE.subtle, T.eraseHint),
    erase,
  );
  root.append(section);

  const showError = (error: TagPlayError): void => {
    status.textContent = '';
    alert.hidden = false;
    alert.textContent = messageForError(error);
  };

  function confirmErase(): void {
    const overlay = el('div', STYLE.overlay);
    const dialog = el('div', STYLE.dialog);
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', T.eraseQuestion);
    const yes = el('button', STYLE.buttonDanger, T.eraseYes);
    yes.type = 'button';
    const no = el('button', STYLE.buttonSecondary, T.cancel);
    no.type = 'button';
    const row = el('div', 'flex flex-wrap justify-end gap-2');
    row.append(no, yes);
    dialog.append(el('p', 'text-lg', T.eraseQuestion), el('p', STYLE.subtle, T.eraseDetail), row);
    overlay.append(dialog);
    deps.dialogRoot.append(overlay);
    no.focus();
    const close = (): void => overlay.remove();
    no.addEventListener('click', close);
    overlay.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') close();
    });
    yes.addEventListener('click', () => {
      yes.disabled = true;
      void deps.eraseAll().then((result) => {
        close();
        if (!result.ok) showError(result.error);
        else {
          alert.hidden = true;
          status.textContent = T.erased;
        }
      });
    });
  }
  erase.addEventListener('click', confirmErase);

  function refresh(): void {
    const settings = deps.getSettings();
    for (const mark of marks) {
      const on = mark.read(settings);
      mark.badge.textContent = on ? T.on : T.off;
      mark.badge.dataset['state'] = on ? 'on' : 'off';
    }
  }
  refresh();
  return { refresh };
}

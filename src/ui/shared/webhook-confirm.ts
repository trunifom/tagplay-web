import type { WebhookConfirmRequest } from '../../app/webhook-controller';
import { STYLE, el } from './dom';
import { WEBHOOK_TEXT as T } from './strings';

/**
 * Asks before a webhook is sent: shows the target server and the method (never the full address, which may
 * contain a secret) and resolves to true only for "Senden". Cancel is focused first, Escape and a click on
 * the backdrop count as "no", and the answer settles exactly once.
 */
export function askWebhookConfirm(
  root: HTMLElement,
  request: WebhookConfirmRequest,
): Promise<boolean> {
  return new Promise((resolve) => {
    const overlay = el('div', STYLE.overlay);
    const dialog = el('div', STYLE.dialog);
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'webhook-confirm-title');
    const title = el('h2', 'text-xl font-bold', T.title);
    title.id = 'webhook-confirm-title';
    const text = el('p', 'text-lg', T.question(request.host, request.method));
    const hint = el('p', STYLE.subtle, T.hint);
    const send = el('button', STYLE.button, T.send);
    send.type = 'button';
    const cancel = el('button', STYLE.buttonSecondary, T.cancel);
    cancel.type = 'button';
    const row = el('div', 'flex flex-wrap justify-end gap-2');
    row.append(cancel, send);
    dialog.append(title, text, hint, row);
    overlay.append(dialog);
    root.append(overlay);
    cancel.focus();

    const settle = (answer: boolean): void => {
      overlay.remove();
      resolve(answer);
    };
    cancel.addEventListener('click', () => {
      settle(false);
    });
    send.addEventListener('click', () => {
      settle(true);
    });
    overlay.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') settle(false);
    });
  });
}

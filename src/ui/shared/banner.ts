import type { TagPlayError } from '../../domain/errors';
import { STYLE, el } from './dom';
import { messageForError } from './strings';

export interface BannerAction {
  label: string;
  /** Runs inside the click handler (needed for browser prompts that require a tap). */
  run: () => Promise<{ ok: true } | { ok: false; error: TagPlayError }>;
  /** Text shown after success (optional). */
  doneText?: string;
}

export interface BannerContent {
  text: string;
  primary: BannerAction;
  secondary?: BannerAction;
}

export interface BannerHandle {
  /** Shows the banner with this content. */
  show(content: BannerContent): void;
  hide(): void;
  readonly element: HTMLElement;
}

export interface BannerOptions {
  /** `kids` = big text and button (touch targets from the kids theme tokens). */
  variant?: 'normal' | 'kids';
  icon?: string;
}

/**
 * A dismissible notice with one or two buttons (backup reminder, media access renewal). The primary action's
 * handler is awaited inside the click; failures are shown as friendly messages in the banner itself, never
 * thrown. Text goes through textContent only.
 */
export function createBanner(root: HTMLElement, options: BannerOptions = {}): BannerHandle {
  const kids = options.variant === 'kids';
  const section = el(
    'section',
    `flex flex-col gap-3 rounded-2xl border-2 border-[var(--tp-primary)] bg-[var(--tp-surface)] p-4 ${kids ? 'text-lg' : ''}`,
  );
  section.hidden = true;
  const text = el('p', kids ? 'text-xl font-semibold' : 'font-medium');
  const status = el('p', 'text-sm font-medium');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const alert = el('p', STYLE.alert);
  alert.setAttribute('role', 'alert');
  alert.hidden = true;
  const buttons = el('div', 'flex flex-wrap gap-2');
  section.append(text, status, alert, buttons);
  root.append(section);

  const buttonStyle = kids
    ? 'min-h-[var(--tp-touch-target-simple,72px)] rounded-2xl bg-[var(--tp-primary)] px-6 text-xl font-bold text-[var(--tp-on-primary,#fff)]'
    : STYLE.button;
  const secondaryStyle = kids ? buttonStyle : STYLE.buttonSecondary;

  function button(action: BannerAction, style: string): HTMLButtonElement {
    const node = el('button', style, action.label);
    node.type = 'button';
    node.addEventListener('click', () => {
      node.disabled = true;
      void action
        .run()
        .then((result) => {
          if (result.ok) {
            alert.hidden = true;
            status.textContent = action.doneText ?? '';
          } else {
            status.textContent = '';
            alert.hidden = false;
            alert.textContent = messageForError(result.error);
          }
        })
        .finally(() => {
          node.disabled = false;
        });
    });
    return node;
  }

  return {
    element: section,
    show(content) {
      section.hidden = false;
      text.textContent = `${options.icon === undefined ? '' : `${options.icon} `}${content.text}`;
      buttons.replaceChildren(button(content.primary, buttonStyle));
      if (content.secondary !== undefined)
        buttons.append(button(content.secondary, secondaryStyle));
    },
    hide() {
      section.hidden = true;
      status.textContent = '';
      alert.hidden = true;
    },
  };
}

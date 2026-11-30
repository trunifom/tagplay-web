import type { ShareIntent } from '../../domain/youtube/share';
import { SHARE_TEXT as T } from './strings';

export interface SharePanelDeps {
  onPending(listener: (pending: ShareIntent | null) => void): () => void;
  pending(): ShareIntent | null;
  clear(): void;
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

/**
 * Banner for a link that was shared to TagPlay: shows what was shared and asks the user to scan a new tag.
 * Hidden when nothing is waiting. The assignment itself happens when an unknown tag is scanned
 * ("Jetzt zuordnen" in the scan panel).
 */
export function renderSharePanel(root: HTMLElement, deps: SharePanelDeps): void {
  const section = el(
    'section',
    'rounded-2xl border-2 border-dashed border-[var(--tp-primary)] bg-[var(--tp-surface)] p-5 flex flex-col gap-3',
  );
  section.setAttribute('role', 'status');
  section.setAttribute('aria-live', 'polite');
  section.hidden = true;
  root.append(section);

  function paint(pending: ShareIntent | null): void {
    section.replaceChildren();
    section.hidden = pending === null;
    if (pending === null) return;
    const name = pending.title === '' ? T.untitled : pending.title;
    const serviceName =
      pending.parsed.service === 'youtube_music' ? T.serviceMusic : T.serviceYoutube;
    section.append(
      el('h2', 'text-xl font-bold', T.title),
      el('p', 'font-semibold', `${name} (${serviceName})`),
      el('p', 'text-sm text-[var(--tp-text-secondary)]', T.instruction),
    );
    const cancel = el(
      'button',
      'min-h-[var(--tp-touch-target-advanced,48px)] self-start rounded-xl border border-current px-5 font-semibold',
      T.discard,
    );
    cancel.type = 'button';
    cancel.addEventListener('click', () => {
      deps.clear();
    });
    section.append(cancel);
  }

  deps.onPending(paint);
  paint(deps.pending());
}

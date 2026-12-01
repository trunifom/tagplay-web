import type { YouTubeCard } from '../../app/youtube-controller';
import { YOUTUBE_TEXT as T } from './strings';

/** What the card needs from the YouTube controller. */
export interface YouTubeCardDeps {
  onCard(listener: (card: YouTubeCard | null) => void): () => void;
  current(): YouTubeCard | null;
  dismiss(): void;
}

export interface YouTubeCardHandle {
  /** Re-renders from the controller state. */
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

const CARD =
  'rounded-2xl bg-[var(--tp-surface)] p-5 shadow-sm flex flex-col gap-4 border-2 border-[var(--tp-primary)]';
const LINK_PRIMARY =
  'flex min-h-[var(--tp-touch-target-advanced,48px)] items-center justify-center rounded-xl bg-[var(--tp-primary)] px-5 ' +
  'text-center text-lg font-bold text-[var(--tp-on-primary,#fff)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const LINK_SECONDARY =
  'flex min-h-[var(--tp-touch-target-advanced,48px)] items-center justify-center rounded-xl border border-current px-5 ' +
  'text-center font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const SUBTLE = 'text-sm text-[var(--tp-text-secondary)]';

/**
 * The 1-tap YouTube / YouTube Music card. Chrome only launches external apps from a fresh touch, so the card
 * offers a big link: on Android an `intent://` link (the app opens, or the browser if it is missing).
 * An embedded player is always visible and at least as large as configured (>= 200x200 px by policy);
 * it is created only while the card is shown, so closing the card unloads it.
 */
export function renderYouTubeCard(root: HTMLElement, deps: YouTubeCardDeps): YouTubeCardHandle {
  const section = el('section', CARD);
  section.setAttribute('aria-labelledby', 'youtube-title');
  section.hidden = true;
  root.append(section);

  function paint(card: YouTubeCard | null): void {
    section.replaceChildren();
    section.hidden = card === null;
    if (card === null) return;

    const serviceName = card.service === 'youtube_music' ? T.serviceMusic : T.serviceYoutube;
    const heading = el('h2', 'text-xl font-bold', card.title);
    heading.id = 'youtube-title';
    section.append(heading, el('p', SUBTLE, serviceName));

    if (card.autoOpenBlocked) {
      const note = el('p', 'text-sm font-medium', T.autoOpenBlocked);
      note.setAttribute('role', 'status');
      section.append(note);
    }

    if (card.embed !== null) {
      const frame = el('iframe', 'rounded-xl border-0');
      frame.src = card.embed.url;
      frame.width = String(card.embed.widthPx);
      frame.height = String(card.embed.heightPx);
      // Fill the card on a phone but never shrink below the configured size (YouTube policy: at least 200 px).
      frame.style.width = '100%';
      frame.style.minWidth = `${Math.min(card.embed.widthPx, 320)}px`;
      frame.style.maxWidth = `${card.embed.widthPx * 2}px`;
      frame.title = T.embedTitle(card.title);
      frame.allow = 'autoplay; encrypted-media; picture-in-picture';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.setAttribute('allowfullscreen', '');
      section.append(frame);
    }

    const open = el('a', LINK_PRIMARY, T.open(serviceName));
    open.href = card.href;
    open.rel = 'noopener noreferrer';
    section.append(open);

    // The https link doubles as a manual fallback, e.g. when the intent link is blocked.
    if (card.href !== card.httpsUrl) {
      const browser = el('a', LINK_SECONDARY, T.openInBrowser);
      browser.href = card.httpsUrl;
      browser.target = '_blank';
      browser.rel = 'noopener noreferrer';
      section.append(browser);
    }

    section.append(el('p', SUBTLE, T.backgroundHint));
    const close = el('button', LINK_SECONDARY, T.close);
    close.type = 'button';
    close.addEventListener('click', () => {
      deps.dismiss();
    });
    section.append(close);
  }

  deps.onCard(paint);
  paint(deps.current());
  return {
    refresh: () => {
      paint(deps.current());
    },
  };
}

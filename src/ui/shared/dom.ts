/**
 * Small DOM helpers and shared class names for the advanced mode. Text always goes through `textContent`
 * (never innerHTML), so labels coming from tags, files or links can never inject markup.
 */
import { getLanguage } from './i18n';

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== '') node.textContent = text;
  return node;
}

const FOCUS = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const TARGET = 'min-h-[var(--tp-touch-target-advanced,48px)]';

export const STYLE = {
  card: 'rounded-2xl bg-[var(--tp-surface)] p-5 shadow-sm flex flex-col gap-4',
  button: `${TARGET} rounded-xl bg-[var(--tp-primary)] px-5 font-semibold text-[var(--tp-on-primary,#fff)] disabled:opacity-50 ${FOCUS}`,
  buttonSecondary: `${TARGET} rounded-xl border border-current px-4 font-semibold disabled:opacity-50 ${FOCUS}`,
  buttonDanger: `${TARGET} rounded-xl border border-[var(--tp-error)] px-4 font-semibold text-[var(--tp-error)] disabled:opacity-50 ${FOCUS}`,
  iconButton: `${TARGET} min-w-[var(--tp-touch-target-advanced,48px)] rounded-xl border border-current text-lg disabled:opacity-50 ${FOCUS}`,
  field: `${TARGET} w-full rounded-xl border border-current bg-transparent px-3`,
  subtle: 'text-sm text-[var(--tp-text-secondary)]',
  alert: 'rounded-lg border border-[var(--tp-error)] p-3 text-sm text-[var(--tp-error)]',
  badge:
    'inline-flex items-center gap-1 rounded-full bg-[var(--tp-primary)]/15 px-2 py-0.5 text-xs font-semibold',
  overlay: 'fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4',
  dialog:
    'flex max-h-[90vh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-3xl bg-[var(--tp-surface)] p-6 text-[var(--tp-text-primary)] shadow-xl',
} as const;

/**
 * A decorative cover image (the name of the tag is always shown as text next to it, so `alt` stays empty).
 * Lazy and without referrer: YouTube thumbnails are loaded from i.ytimg.com only while they are visible.
 */
export function coverImage(src: string, className: string): HTMLImageElement {
  const image = el('img', className);
  image.alt = '';
  image.loading = 'lazy';
  image.decoding = 'async';
  image.referrerPolicy = 'no-referrer';
  image.src = src;
  return image;
}

/**
 * Formats an ISO date-time; falls back to the raw text when it is not a date. Without a locale the interface
 * language decides (Swiss German format for German, British English for English).
 */
export function formatDateTime(
  iso: string,
  locale = getLanguage() === 'en' ? 'en-GB' : 'de-CH',
): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
}

/** A short form of a tag key for lists: `uid:0485C85A402B80` -> `…402B80`. */
export function shortTagKey(tagKey: string): string {
  const id = tagKey.replace(/^uid:/, '');
  return id.length > 8 ? `…${id.slice(-6)}` : id;
}

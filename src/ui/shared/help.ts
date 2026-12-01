import { STYLE, el } from './dom';
import { localized } from './i18n';

/** Texts of the shared help and disclosure blocks. */
export const HELP_BLOCK_TEXT = localized(
  {
    /** Accessible name of the (i) button; the field's label follows. */
    helpFor: (label: string) => `Hilfe: ${label}`,
    changedCount: (count: number) => (count === 1 ? '1 eigene' : `${count} eigene`),
  },
  {
    helpFor: (label: string) => `Help: ${label}`,
    changedCount: (count: number) => (count === 1 ? '1 custom' : `${count} custom`),
  },
);

let counter = 0;
/** A unique DOM id for linking a label, a control and its help text. */
export function uniqueId(prefix: string): string {
  counter += 1;
  return `${prefix}-${counter}`;
}

export interface HelpToggle {
  /** The small (i) button; put it next to the label. */
  button: HTMLButtonElement;
  /** The help text; put it below the control. Hidden until the button is pressed. */
  panel: HTMLElement;
  /** Shows or hides the help text (used by tests and by "open all"). */
  setOpen(open: boolean): void;
}

/**
 * A plain, unobtrusive help button: a grey (i) with a large touch area. Pressing it shows the help text inline
 * below the field (no tooltip: tooltips do not work with touch). The button reports its state with
 * `aria-expanded` and names the field it explains. Text is set via `textContent` only.
 */
export function createHelpToggle(label: string, help: string): HelpToggle {
  const panel = el(
    'p',
    'rounded-lg bg-[var(--tp-text-secondary)]/10 p-2 text-sm text-[var(--tp-text-primary)]',
    help,
  );
  panel.id = uniqueId('help');
  panel.hidden = true;
  const button = el(
    'button',
    'inline-flex min-h-[var(--tp-touch-target-advanced,48px)] min-w-[var(--tp-touch-target-advanced,48px)] shrink-0 items-center justify-center text-[var(--tp-text-secondary)] focus-visible:outline focus-visible:outline-2',
  );
  button.type = 'button';
  button.setAttribute('aria-label', HELP_BLOCK_TEXT.helpFor(label));
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', panel.id);
  button.append(
    el(
      'span',
      'flex h-5 w-5 items-center justify-center rounded-full border border-current text-xs font-bold',
      'i',
    ),
  );
  const setOpen = (open: boolean): void => {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  };
  button.addEventListener('click', () => {
    setOpen(panel.hidden === true);
  });
  return { button, panel, setOpen };
}

export interface HelpField<C extends HTMLElement> {
  element: HTMLElement;
  control: C;
  help: HelpToggle | null;
}

/**
 * One labelled field: label and (i) button in one line, the control below, then the (hidden) help text. The label
 * is linked to the control by `for`/`id`, so a screen reader announces both. Without `help` there is no button.
 */
export function helpField<C extends HTMLElement>(
  label: string,
  control: C,
  help?: string,
): HelpField<C> {
  const wrapper = el('div', 'flex flex-col gap-1');
  if (control.id === '') control.id = uniqueId('field');
  const head = el('div', 'flex items-center justify-between gap-2');
  const text = el('label', 'text-sm font-medium', label);
  text.htmlFor = control.id;
  head.append(text);
  const toggle = help === undefined ? null : createHelpToggle(label, help);
  if (toggle !== null) head.append(toggle.button);
  wrapper.append(head, control);
  if (toggle !== null) wrapper.append(toggle.panel);
  return { element: wrapper, control, help: toggle };
}

export interface Disclosure {
  /** The `<details>` element. */
  element: HTMLDetailsElement;
  /** Put the content here. */
  body: HTMLElement;
  /** One line that stays visible while the section is closed (what is set in there). */
  setSummary(text: string): void;
  /** Number of values that differ from the default; 0 hides the badge. */
  setCount(count: number): void;
  setOpen(open: boolean): void;
  isOpen(): boolean;
}

/**
 * A collapsible section (native `<details>`: keyboard and screen reader support for free). The header shows the
 * title, a "N custom" badge when something deviates and a one-line summary, so a closed section still tells what
 * is inside.
 */
export function createDisclosure(
  title: string,
  options: { countText?: (count: number) => string; titleClass?: string } = {},
): Disclosure {
  const element = el('details', 'rounded-xl border border-[var(--tp-text-secondary)]/40 p-3');
  const summary = el('summary', 'flex cursor-pointer flex-col gap-1');
  const line = el('span', 'flex flex-wrap items-center gap-2');
  const heading = el('span', options.titleClass ?? 'text-sm font-bold', title);
  const countText = options.countText ?? HELP_BLOCK_TEXT.changedCount;
  const badge = el('span', STYLE.badge);
  badge.hidden = true;
  line.append(heading, badge);
  const overview = el('span', STYLE.subtle);
  summary.append(line, overview);
  const body = el('div', 'mt-3 flex flex-col gap-3');
  element.append(summary, body);
  return {
    element,
    body,
    setSummary: (text) => {
      overview.textContent = text;
    },
    setCount: (count) => {
      badge.hidden = count <= 0;
      badge.textContent = count > 0 ? countText(count) : '';
    },
    setOpen: (open) => {
      element.open = open;
    },
    isOpen: () => element.open,
  };
}

export interface StepSection {
  element: HTMLElement;
  /** Put the content of the step here. */
  body: HTMLElement;
}

/**
 * One numbered step of a dialog ("1 · What is played"). The numbers give long forms a clear thread: every dialog
 * reads top to bottom as a short sequence. The heading is a real `<h3>` so assistive technology can jump to it.
 */
export function stepSection(step: number, title: string): StepSection {
  const element = el('section', 'flex flex-col gap-3');
  element.append(el('h3', 'text-base font-bold', `${step} · ${title}`));
  const body = el('div', 'flex flex-col gap-3');
  element.append(body);
  return { element, body };
}

/** A row of small read-only chips (e.g. "endless · random"); empty input gives an empty row. */
export function chipRow(texts: readonly string[]): HTMLElement {
  const row = el('div', 'flex flex-wrap items-center gap-2');
  for (const text of texts) row.append(el('span', STYLE.badge, text));
  return row;
}

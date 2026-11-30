import { el } from '../shared/dom';
import { TAB_TEXT as T } from './texts';

export type TabId = keyof typeof T.tabs;

export const TAB_ORDER: readonly TabId[] = ['start', 'library', 'history', 'settings'];

const TAB_ICONS: Record<TabId, string> = {
  start: '📡',
  library: '🗂️',
  history: '🕑',
  settings: '⚙️',
};

export interface TabShellOptions {
  /** Tab shown first when nothing is remembered. */
  initial?: TabId;
  /** Where the last selected tab is remembered (a tiny per-browser convenience; failures are ignored). */
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  storageKey?: string;
  /** Called after every tab change (the app refreshes the lists of the newly shown tab). */
  onSelect?: (id: TabId) => void;
}

export interface TabShellHandle {
  /** The content container of each tab; the app renders its panels into them. */
  panels: Record<TabId, HTMLElement>;
  select(id: TabId): void;
  selected(): TabId;
}

function isTabId(value: string | null): value is TabId {
  return value !== null && (TAB_ORDER as readonly string[]).includes(value);
}

/**
 * The four main areas of the advanced mode as an accessible tab bar (WAI-ARIA tabs pattern): arrow keys move
 * between tabs, Home/End jump to the first/last. The bar sits at the bottom like a phone navigation bar so
 * it is reachable with the thumb; the panels keep their state while hidden.
 */
export function renderTabShell(root: HTMLElement, options: TabShellOptions = {}): TabShellHandle {
  const storageKey = options.storageKey ?? 'tagplay.advanced.tab';
  let current: TabId = options.initial ?? 'start';
  try {
    const remembered = options.storage?.getItem(storageKey) ?? null;
    if (isTabId(remembered)) current = remembered;
  } catch {
    // Storage can be blocked (private window): the default tab is fine.
  }

  const shell = el('div', 'flex min-h-screen flex-col');
  const body = el('div', 'flex-1 pb-24');
  const bar = el(
    'div',
    'fixed inset-x-0 bottom-0 z-40 flex border-t border-[var(--tp-text-secondary)]/30 bg-[var(--tp-surface)]',
  );
  bar.setAttribute('role', 'tablist');
  bar.setAttribute('aria-label', T.navLabel);
  shell.append(body, bar);
  root.append(shell);

  const buttons = new Map<TabId, HTMLButtonElement>();
  const panels = {} as Record<TabId, HTMLElement>;

  for (const id of TAB_ORDER) {
    const button = el(
      'button',
      'flex min-h-[var(--tp-touch-target-advanced,48px)] flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4',
    );
    button.type = 'button';
    button.id = `tab-${id}`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', `panel-${id}`);
    button.append(el('span', 'text-xl', TAB_ICONS[id]), el('span', '', T.tabs[id]));
    button.addEventListener('click', () => {
      select(id);
    });
    buttons.set(id, button);
    bar.append(button);

    const panel = el('div', 'mx-auto flex max-w-md flex-col gap-6 px-6 pb-6');
    panel.id = `panel-${id}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `tab-${id}`);
    panels[id] = panel;
    body.append(panel);
  }

  bar.addEventListener('keydown', (event) => {
    const index = TAB_ORDER.indexOf(current);
    let target: number | null = null;
    if (event.key === 'ArrowRight') target = (index + 1) % TAB_ORDER.length;
    else if (event.key === 'ArrowLeft') target = (index - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = TAB_ORDER.length - 1;
    if (target === null) return;
    event.preventDefault();
    const id = TAB_ORDER[target] as TabId;
    select(id);
    buttons.get(id)?.focus();
  });

  function paint(): void {
    for (const id of TAB_ORDER) {
      const active = id === current;
      const button = buttons.get(id);
      button?.setAttribute('aria-selected', String(active));
      // Roving tabindex: only the active tab is in the tab order, arrows move within the bar.
      if (button !== undefined) button.tabIndex = active ? 0 : -1;
      // Not a coloured label (the primary colour on the surface misses WCAG AA): weight and an indicator bar.
      button?.classList.toggle('font-extrabold', active);
      button?.classList.toggle('border-t-4', active);
      button?.classList.toggle('border-[var(--tp-primary)]', active);
      panels[id].hidden = !active;
    }
  }

  function select(id: TabId): void {
    const changed = id !== current;
    current = id;
    paint();
    try {
      options.storage?.setItem(storageKey, id);
    } catch {
      // Not remembered; the app still works.
    }
    if (changed) options.onSelect?.(id);
  }

  paint();
  return { panels, select, selected: () => current };
}

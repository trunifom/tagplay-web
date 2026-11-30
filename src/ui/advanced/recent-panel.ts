import type { TagMapping } from '../../domain/backup/types';
import { ACTION_BADGES } from '../../domain/library/filter';
import type { Result } from '../../domain/result';
import { STYLE, coverImage, el } from '../shared/dom';
import { messageForError } from '../shared/strings';

export interface RecentPanelDeps {
  /** The most recently used mappings (newest first); the app derives them from the scan history. */
  recent(limit: number): Promise<TagMapping[]>;
  play(mapping: TagMapping): Promise<Result<void>>;
  /** Cover images (optional): resolves a `coverImageRef` to an image source. */
  resolveCover?: (ref: string | null | undefined) => Promise<string | null>;
  /** Maximum number of tiles. */
  limit?: number;
}

export interface RecentPanelHandle {
  refresh(): Promise<void>;
}

const TEXT = {
  title: 'Zuletzt verwendet',
  empty: 'Hier erscheinen die zuletzt gestarteten Tags.',
  play: 'Abspielen',
} as const;

/** "Recently used" quick-start tiles of the start tab: one tap runs the action like a scan would. */
export function renderRecentPanel(root: HTMLElement, deps: RecentPanelDeps): RecentPanelHandle {
  const limit = deps.limit ?? 6;
  const section = el('section', STYLE.card);
  section.setAttribute('aria-labelledby', 'recent-title');
  const title = el('h2', 'text-xl font-bold', TEXT.title);
  title.id = 'recent-title';
  const alert = el('p', STYLE.alert);
  alert.setAttribute('role', 'alert');
  alert.hidden = true;
  const empty = el('p', STYLE.subtle, TEXT.empty);
  const grid = el('ul', 'grid grid-cols-2 gap-3');
  section.append(title, alert, empty, grid);
  root.append(section);

  async function refresh(): Promise<void> {
    const mappings = await deps.recent(limit);
    empty.hidden = mappings.length > 0;
    grid.replaceChildren(
      ...mappings.map((mapping) => {
        const item = el('li');
        const button = el(
          'button',
          `${STYLE.buttonSecondary} flex w-full flex-col items-center gap-1 py-3`,
        );
        button.type = 'button';
        button.setAttribute('aria-label', `${TEXT.play}: ${mapping.label}`);
        const symbol = el(
          'span',
          'flex h-12 w-12 items-center justify-center text-3xl',
          mapping.visual?.icon || ACTION_BADGES[mapping.action.type].icon,
        );
        const coverRef = mapping.visual?.coverImageRef ?? null;
        if (coverRef !== null && deps.resolveCover !== undefined) {
          void deps.resolveCover(coverRef).then((src) => {
            if (src !== null)
              symbol.replaceChildren(coverImage(src, 'h-12 w-12 rounded-lg object-cover'));
          });
        }
        button.append(symbol, el('span', 'w-full truncate text-center text-sm', mapping.label));
        button.addEventListener('click', () => {
          void deps.play(mapping).then((result) => {
            if (result.ok) {
              alert.hidden = true;
            } else {
              alert.hidden = false;
              alert.textContent = messageForError(result.error);
            }
          });
        });
        item.append(button);
        return item;
      }),
    );
  }

  void refresh();
  return { refresh };
}

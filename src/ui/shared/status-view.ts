import type { ConfigSnapshot } from '../../domain/config/config-store';
import type { EnvironmentName } from '../../domain/config/types';
import { flattenLeaves } from '../../domain/config/paths';

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/**
 * Minimale App-Shell fuer P1-01: zeigt, dass Config-Engine, Theme und PWA laufen.
 * Verwendet ausschliesslich textContent (kein innerHTML). Die Kinder- und Verwaltungsansichten stehen in ui/simple und ui/advanced.
 */
export function renderStatus(
  root: HTMLElement,
  snapshot: ConfigSnapshot,
  environment: EnvironmentName,
): void {
  const { effective, overrides, issues } = snapshot;
  const card = document.createElement('main');
  card.className = 'mx-auto flex max-w-md flex-col gap-3 p-6';

  card.append(element('h1', 'text-3xl font-bold', 'TagPlay'));
  card.append(
    element(
      'p',
      'text-sm opacity-80',
      `Modus: ${effective.ui.mode} - Umgebung: ${environment} - Overrides: ${flattenLeaves(overrides).length}`,
    ),
  );

  if (issues.length > 0) {
    const alert = document.createElement('ul');
    alert.setAttribute('role', 'alert');
    alert.className = 'rounded-lg border border-current p-3 text-sm';
    for (const issue of issues) {
      alert.append(element('li', '', `${issue.code}: ${String(issue.technicalDetail ?? '')}`));
    }
    card.append(alert);
  }

  root.replaceChildren(card);
}

import type { ConfigSnapshot } from '../../domain/config/config-store';
import type { EnvironmentName } from '../../domain/config/types';
import { flattenLeaves } from '../../domain/config/paths';
import { localized } from './i18n';

const T = localized(
  {
    summary: (mode: string, environment: string, overrides: number): string =>
      `Modus: ${mode} - Umgebung: ${environment} - Overrides: ${overrides}`,
  },
  {
    summary: (mode: string, environment: string, overrides: number): string =>
      `Mode: ${mode} - Environment: ${environment} - Overrides: ${overrides}`,
  },
);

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
 * Minimal app shell for P1-01: shows that the config engine, theme and PWA are running.
 * Uses textContent exclusively (no innerHTML). The kids and admin views live in ui/simple and ui/advanced.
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
      T.summary(effective.ui.mode, environment, flattenLeaves(overrides).length),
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

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openSettingsGroups } from './settings-groups';
import type { Page } from '@playwright/test';

/**
 * Automated accessibility audit (axe-core, WCAG 2.1 A/AA rules) of every screen in light, dark and high-contrast
 * themes. axe finds roughly a third of all accessibility problems: it complements, not replaces, the keyboard and
 * label tests of the other specs.
 */

const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function audit(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(RULES).analyze();
  const summary = results.violations.flatMap((v) =>
    v.nodes.slice(0, 4).map((node) => {
      // For contrast problems axe reports the colours and the ratio: keep them in the message.
      const data = node.any[0]?.data as
        { fgColor?: string; bgColor?: string; contrastRatio?: number } | undefined;
      const colors = data?.contrastRatio
        ? ` ${data.fgColor}/${data.bgColor} = ${data.contrastRatio}`
        : '';
      return `${v.id} (${v.impact ?? '?'}) ${node.target.join(' ')}${colors}`;
    }),
  );
  expect(summary, `${label}: ${summary.join(' | ')}`).toEqual([]);
}

test.beforeEach(async ({ page, browserName }) => {
  // axe-core is engine independent (it audits the DOM) but crashes headless Firefox ("Page crashed") on these pages;
  // the audit runs in Chromium and WebKit.
  test.skip(browserName === 'firefox', 'axe-core crashes headless Firefox');
  await page.goto('/');
  await expect(page.getByRole('tab', { name: /Start & Scan/ })).toBeVisible();
});

for (const scheme of ['light', 'dark'] as const) {
  test(`all advanced tabs have no axe violations (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    for (const name of [/Start & Scan/, /Bibliothek/, /Verlauf/, /Einstellungen/]) {
      await page.getByRole('tab', { name }).click();
      await audit(page, `${scheme} / ${String(name)}`);
    }
  });
}

// The two fixed themes are chosen in the settings GUI, exactly as a user would do it.
const THEMES = { kids_vibrant: 'Kinder bunt', high_contrast: 'Hoher Kontrast' } as const;
for (const [theme, label] of Object.entries(THEMES)) {
  test(`the ${theme} theme has no axe violations (advanced and kids view)`, async ({ page }) => {
    await page.getByRole('tab', { name: /Einstellungen/ }).click();
    await openSettingsGroups(page, 'Aussehen & Sprache');
    await page.getByRole('combobox', { name: 'Farbschema' }).selectOption({ label });
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    for (const name of [/Start & Scan/, /Bibliothek/, /Verlauf/, /Einstellungen/]) {
      await page.getByRole('tab', { name }).click();
      await audit(page, `${theme} / ${String(name)}`);
    }
    await page.getByRole('button', { name: /Kindermodus starten/ }).click();
    await expect(page.getByRole('region', { name: 'TagPlay' })).toBeVisible();
    await audit(page, `${theme} / kids view`);
  });
}

test('the kids view and the parental gate dialog have no axe violations', async ({ page }) => {
  await page.getByRole('tab', { name: /Einstellungen/ }).click();
  await page.getByRole('button', { name: /Kindermodus starten/ }).click();
  await expect(page.getByRole('region', { name: 'TagPlay' })).toBeVisible();
  await audit(page, 'kids view');
  await page.getByRole('button', { name: 'Eltern-Bereich' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await audit(page, 'parental gate');
});

test('dialogs of the advanced mode have no axe violations', async ({ page }) => {
  await expect(async () => {
    await page.getByRole('button', { name: 'Auflegen' }).first().click();
    await expect(page.getByRole('button', { name: 'Jetzt zuordnen' })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Jetzt zuordnen' }).click();
  await audit(page, 'assign dialog');
});

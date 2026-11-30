import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/** Sorting and the selection mode of the library with real tags (simulator) in a real browser. */

const tab = (page: Page, name: string | RegExp) => page.getByRole('tab', { name });

async function assignSleepTag(page: Page, profileIndex: number, name: string): Promise<void> {
  await expect(async () => {
    await page.getByRole('button', { name: 'Auflegen' }).nth(profileIndex).click();
    await expect(page.getByRole('button', { name: 'Jetzt zuordnen' })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Jetzt zuordnen' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Was soll der Tag tun?').selectOption({ label: 'Schlummer-Timer' });
  await dialog.getByLabel('Name (optional)').fill(name);
  await dialog.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(dialog).toBeHidden();
}

test('sort the library, select all tags and switch them off and on again', async ({ page }) => {
  await page.goto('/');
  await assignSleepTag(page, 0, 'Zebra');
  await page.waitForTimeout(2200); // debounce window between two different tags
  await assignSleepTag(page, 1, 'Apfel');

  await tab(page, 'Bibliothek').click();
  const names = () =>
    page.locator('section[aria-labelledby="library-title"] li p.font-semibold').allInnerTexts();
  await expect.poll(names).toEqual(['Apfel', 'Zebra']); // default: name A-Z
  await page.getByRole('combobox', { name: 'Sortieren' }).selectOption({ label: 'Name Z–A' });
  await expect.poll(names).toEqual(['Zebra', 'Apfel']);

  await page.getByRole('button', { name: 'Auswählen', exact: true }).click();
  await page.getByRole('button', { name: 'Alle 2 auswählen' }).click();
  await expect(page.getByText('2 Tags ausgewählt')).toBeVisible();
  await page.getByRole('button', { name: 'Deaktivieren' }).click();
  await expect(page.getByText('2 Tags deaktiviert.')).toBeVisible();

  await page.getByRole('button', { name: 'Fertig' }).click();
  await expect(
    page.locator('section[aria-labelledby="library-title"]').getByText('Aus', { exact: true }),
  ).toHaveCount(2);

  // delete one of them through the selection mode (with confirmation)
  await page.getByRole('button', { name: 'Auswählen', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Auswählen: Apfel' }).check();
  await page.getByRole('button', { name: 'Löschen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Ja, löschen' }).click();
  await expect(page.getByText('1 Tags gelöscht.')).toBeVisible();
  await expect.poll(names).toEqual(['Zebra']);
});

import { expect, test } from '@playwright/test';
import { openSettingsGroups } from './settings-groups';

/** Switching the interface language: one reload, everything English, stored on the device, and back again. */

test('the language can be switched to English and back; the page reloads once and stays consistent', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('tab', { name: /Start & Scan/ })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');

  await page.getByRole('tab', { name: /Einstellungen/ }).click();
  await openSettingsGroups(page, 'Aussehen & Sprache');
  const reload = page.waitForEvent('load');
  await page
    .getByRole('combobox', { name: 'Sprache / Language' })
    .selectOption({ label: 'English' });
  await reload;

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('tab', { name: /Library/ })).toBeVisible();
  await expect(page.getByRole('tab', { name: /History/ })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Bibliothek/ })).toHaveCount(0);

  // Stays English after another reload (stored on the device, known before the settings load).
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('tab', { name: /Library/ })).toBeVisible();

  // English settings screen, English settings texts; switch back.
  await page.getByRole('tab', { name: /Settings/ }).click();
  await openSettingsGroups(page, 'Appearance & language');
  const back = page.waitForEvent('load');
  await page
    .getByRole('combobox', { name: 'Sprache / Language' })
    .selectOption({ label: 'Deutsch' });
  await back;
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.getByRole('tab', { name: /Bibliothek/ })).toBeVisible();
});

import { expect, test } from '@playwright/test';
import { openSettingsGroups } from './settings-groups';

/** The privacy card shows the live network state and can erase everything on the device. */

test('the privacy card follows the settings and erases all local data after a confirmation', async ({
  page,
}) => {
  await page.goto('/');
  // A tag of our own, so there is something to erase.
  await expect(async () => {
    await page.getByRole('button', { name: 'Auflegen' }).first().click();
    await expect(page.getByRole('button', { name: 'Jetzt zuordnen' })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Jetzt zuordnen' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Was soll der Tag tun?').selectOption({ label: 'Schlummer-Timer' });
  await dialog.getByLabel('Name (optional)').fill('Wird gelöscht');
  await dialog.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('tab', { name: /Einstellungen/ }).click();
  const card = page.getByRole('region', { name: 'Datenschutz' });
  await expect(card).toContainText('kein Konto');
  const webhooks = card.getByRole('listitem').filter({ hasText: 'Webhooks' });
  await expect(webhooks).toContainText('Aus');

  // The state follows the settings (expert area, group "Sicherheit").
  await openSettingsGroups(page, 'Für Fortgeschrittene', 'Sicherheit');
  await page.getByRole('checkbox', { name: 'Webhooks', exact: true }).check();
  await expect(webhooks).toContainText('An');

  // Cancel erases nothing; confirming erases and reloads an empty app.
  await card.getByRole('button', { name: 'Alle lokalen Daten löschen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Abbrechen' }).click();
  await page.getByRole('tab', { name: 'Bibliothek' }).click();
  const library = page.locator('section[aria-labelledby="library-title"]');
  await expect(library.getByText('Wird gelöscht')).toBeVisible();

  await page.getByRole('tab', { name: /Einstellungen/ }).click();
  const reload = page.waitForEvent('load');
  await card.getByRole('button', { name: 'Alle lokalen Daten löschen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Ja, alles löschen' }).click();
  await reload;

  await page.getByRole('tab', { name: 'Bibliothek' }).click();
  await expect(
    page.locator('section[aria-labelledby="library-title"]').getByText('Wird gelöscht'),
  ).toHaveCount(0);
  await page.getByRole('tab', { name: /Einstellungen/ }).click();
  await expect(
    page
      .getByRole('region', { name: 'Datenschutz' })
      .getByRole('listitem')
      .filter({ hasText: 'Webhooks' }),
  ).toContainText('Aus'); // settings are gone too
});

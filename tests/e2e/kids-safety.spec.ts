import { expect, test } from '@playwright/test';
import { openSettingsGroups } from './settings-groups';

/** Quiet hours in a real browser: a child's tap is answered calmly, a parent can still use everything. */

test('quiet hours stop a quick tile in kids mode with a calm message', async ({ page }) => {
  await page.route('https://www.youtube.com/oembed**', (route) => route.abort());
  await page.goto('/');

  // A YouTube tag (a restricted action type) with a name.
  await expect(async () => {
    await page.getByRole('button', { name: 'Auflegen' }).first().click();
    await expect(page.getByRole('button', { name: 'Jetzt zuordnen' })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Jetzt zuordnen' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type=url]').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  await dialog.getByLabel('Name (optional)').fill('Gute Nacht Lied');
  await dialog.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(dialog).toBeHidden();

  // Settings: allow YouTube tiles for the test, switch quiet hours on for the current hour.
  await page.getByRole('tab', { name: /Einstellungen/ }).click();
  await page
    .getByRole('checkbox', { name: 'Externe Links (YouTube) im Kindermodus sperren' })
    .uncheck();
  await openSettingsGroups(page, 'Spielzeit & Ruhezeit');
  const hour = await page.evaluate(() => new Date().getHours());
  await page.getByRole('checkbox', { name: 'Kindermodus: Ruhezeit' }).check();
  await page.getByRole('spinbutton', { name: 'Ruhezeit beginnt um' }).fill(String(hour));
  await page.getByRole('spinbutton', { name: 'Ruhezeit beginnt um' }).press('Tab');
  await page.getByRole('spinbutton', { name: 'Ruhezeit endet um' }).fill(String((hour + 2) % 24));
  await page.getByRole('spinbutton', { name: 'Ruhezeit endet um' }).press('Tab');
  await expect(page.getByText('Gespeichert.').first()).toBeVisible();
  await expect(page.getByText('Gerade ist Ruhezeit')).toBeVisible(); // parent card tells the state

  // Kids mode: the tile answers with the calm rest message instead of opening YouTube.
  await page.getByRole('button', { name: /Kindermodus starten/ }).click();
  const kids = page.getByRole('region', { name: 'TagPlay' });
  await kids.getByRole('button', { name: /Gute Nacht Lied/ }).click();
  await expect(kids.getByText('Jetzt ist Pause. Bis später!')).toBeVisible();
});

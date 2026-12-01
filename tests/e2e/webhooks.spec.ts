import { expect, test } from '@playwright/test';
import { openSettingsGroups } from './settings-groups';
import type { Page } from '@playwright/test';

/** Webhook tags in a real browser: off by default, switched on in the settings, asks before sending. */

const tab = (page: Page, name: string | RegExp) => page.getByRole('tab', { name });

test('a webhook tag stays off until enabled, then asks before it calls the server', async ({
  page,
}) => {
  const calls: string[] = [];
  await page.route('https://hooks.example.org/**', async (route) => {
    calls.push(`${route.request().method()} ${route.request().url()}`);
    await route.fulfill({ status: 200, body: 'ok' });
  });
  await page.goto('/');

  // Off by default: the assign dialog does not offer the type.
  await expect(async () => {
    await page.getByRole('button', { name: 'Auflegen' }).first().click();
    await expect(page.getByRole('button', { name: 'Jetzt zuordnen' })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Jetzt zuordnen' }).click();
  const typeSelect = page.getByRole('dialog').getByLabel('Was soll der Tag tun?');
  await expect(typeSelect.locator('option', { hasText: 'Webhook' })).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Abbrechen' }).click();

  // Switch the feature on (live).
  await tab(page, /Einstellungen/).click();
  await openSettingsGroups(page, 'Für Fortgeschrittene', 'Sicherheit');
  await page.getByRole('checkbox', { name: 'Webhooks', exact: true }).check();
  await expect(page.getByText('Gespeichert.')).toBeVisible();
  await tab(page, /Start & Scan/).click();

  // Assign the webhook to the tag.
  await page.waitForTimeout(2200); // debounce window of the first scan
  await expect(async () => {
    await page.getByRole('button', { name: 'Auflegen' }).first().click();
    await expect(page.getByRole('button', { name: 'Jetzt zuordnen' })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Jetzt zuordnen' }).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Was soll der Tag tun?')
    .selectOption({ label: 'Webhook (Internet-Adresse aufrufen)' });
  await dialog.getByLabel('Name (optional)').fill('Licht');
  await dialog.getByLabel('Adresse (https://…)').fill('http://hooks.example.org/licht');
  await dialog.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(dialog.getByRole('alert')).toContainText('https://'); // plain http is refused
  await dialog.getByLabel('Adresse (https://…)').fill('https://hooks.example.org/licht?key=geheim');
  await dialog.getByLabel('Methode').selectOption('POST');
  await dialog.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(dialog).toBeHidden();

  // Scanning it again asks first; "Abbrechen" sends nothing, "Senden" sends exactly one request.
  await page.waitForTimeout(2200);
  await expect(async () => {
    await page.getByRole('button', { name: 'Auflegen' }).first().click();
    await expect(page.getByRole('alertdialog')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await expect(page.getByRole('alertdialog')).toContainText('hooks.example.org');
  await expect(page.getByRole('alertdialog')).not.toContainText('geheim');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Abbrechen' }).click();
  expect(calls).toHaveLength(0);

  await page.waitForTimeout(2200);
  await expect(async () => {
    await page.getByRole('button', { name: 'Auflegen' }).first().click();
    await expect(page.getByRole('alertdialog')).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await page.getByRole('alertdialog').getByRole('button', { name: 'Senden' }).click();
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0]).toBe('POST https://hooks.example.org/licht?key=geheim');
});

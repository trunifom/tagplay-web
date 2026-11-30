import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** A "replace everything" import can be taken back: the old tags come back, the imported ones go away. */

const tab = (page: Page, name: string | RegExp) => page.getByRole('tab', { name });
const libraryNames = (page: Page) =>
  page.locator('section[aria-labelledby="library-title"] li p.font-semibold').allInnerTexts();

test('a replace import can be undone and brings the old tags back', async ({ page }) => {
  await page.goto('/');
  // One tag of our own.
  await expect(async () => {
    await page.getByRole('button', { name: 'Auflegen' }).first().click();
    await expect(page.getByRole('button', { name: 'Jetzt zuordnen' })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Jetzt zuordnen' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Was soll der Tag tun?').selectOption({ label: 'Schlummer-Timer' });
  await dialog.getByLabel('Name (optional)').fill('Mein Tag');
  await dialog.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(dialog).toBeHidden();

  // Replace everything with the sample backup.
  await tab(page, /Einstellungen/).click();
  // The sample backup without its settings (they would switch the app to the kids mode).
  const sample = JSON.parse(
    readFileSync(resolve('test-fixtures', 'backup-v1.sample.json'), 'utf8'),
  ) as Record<string, unknown>;
  delete sample['settingsOverrides'];
  await page.getByLabel('Backup-Datei auswählen').setInputFiles({
    name: 'sample.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(sample)),
  });
  await page.getByRole('radio', { name: /Vollständig ersetzen/ }).check();
  await page.getByRole('checkbox', { name: /vorhandenen Daten gelöscht/ }).check();
  await page.getByRole('button', { name: 'Jetzt importieren' }).click();
  await expect(page.getByText('Import abgeschlossen.')).toBeVisible();
  await expect(page.getByText(/alte Stand wurde zum Rückgängigmachen aufgehoben/)).toBeVisible();

  await tab(page, 'Bibliothek').click();
  await expect.poll(() => libraryNames(page)).toEqual(['Pumuckl Folge 1']);

  // Undo (asks first), then the old tag is back and the imported one is gone.
  await tab(page, /Einstellungen/).click();
  await page.getByRole('button', { name: 'Import rückgängig machen' }).click();
  await page.getByRole('button', { name: 'Ja, zurückholen' }).click();
  await expect(page.getByText('Der Stand vor dem Import wurde wiederhergestellt.')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Letzten Import rückgängig machen' })).toBeHidden();

  await tab(page, 'Bibliothek').click();
  await expect.poll(() => libraryNames(page)).toEqual(['Mein Tag']);
});

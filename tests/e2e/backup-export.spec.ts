import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * JSON v1 export from the real app flow (P1-09): two tags are assigned through the UI, the backup is exported
 * and validated against schemas/backup.v1.schema.json. With ARCHIVE_EXPORT=1 the file is stored as the sample
 * for phase 2 (tagplay-android import test).
 */

const tab = (page: Page, name: string | RegExp) => page.getByRole('tab', { name });

async function assign(
  page: Page,
  setup: (dialog: ReturnType<Page['getByRole']>) => Promise<void>,
): Promise<void> {
  await expect(async () => {
    await page.getByRole('button', { name: 'Auflegen' }).first().click();
    await expect(page.getByRole('button', { name: 'Jetzt zuordnen' })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Jetzt zuordnen' }).click();
  const dialog = page.getByRole('dialog');
  await setup(dialog);
  await dialog.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(dialog).toBeHidden();
}

test('the exported backup is a valid JSON v1 document', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true });
  });
  await page.goto('/');

  await assign(page, async (dialog) => {
    await dialog.getByLabel('Was soll der Tag tun?').selectOption({ label: 'Schlummer-Timer' });
    await dialog.getByLabel('Name (optional)').fill('Einschlafen');
    await dialog.getByLabel('Dauer in Minuten').fill('20');
  });
  // A second, different tag: the simulator offers several profiles.
  await page.waitForTimeout(2200); // debounce window of the first tag
  const profiles = page.getByRole('button', { name: 'Auflegen' });
  await profiles.nth(1).click();
  await expect(page.getByRole('button', { name: 'Jetzt zuordnen' })).toBeVisible();
  await page.getByRole('button', { name: 'Jetzt zuordnen' }).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .locator('input[type=url]')
    .fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=tracking');
  await dialog.getByLabel('Name (optional)').fill('Tanzlied');
  await dialog.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(dialog).toBeHidden();

  await tab(page, /Einstellungen/).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Backup exportieren' }).click();
  const file = await (await download).path();
  const text = await readFile(file, 'utf8');
  const backup = JSON.parse(text) as {
    schemaVersion: number;
    sourcePlatform: string;
    mappings: Array<{ label: string; tagKey: string; action: { type: string } }>;
    history: unknown[];
    settingsOverrides?: Record<string, unknown>;
  };

  // The document passes the shared schema (the contract with tagplay-android).
  const schema = JSON.parse(
    await readFile(path.join('schemas', 'backup.v1.schema.json'), 'utf8'),
  ) as object;
  const ajv = new Ajv2020({ allErrors: true, strict: false, validateFormats: false });
  const validate = ajv.compile(schema);
  expect(validate(backup), JSON.stringify(validate.errors)).toBe(true);

  expect(backup.schemaVersion).toBe(1);
  expect(backup.sourcePlatform).toBe('pwa');
  expect(backup.mappings.map((m) => m.label).sort()).toEqual(['Einschlafen', 'Tanzlied']);
  expect(backup.mappings.map((m) => m.action.type).sort()).toEqual([
    'modifier_sleep_timer',
    'youtube_video',
  ]);
  for (const mapping of backup.mappings) expect(mapping.tagKey).toMatch(/^uid:[0-9A-F]+$/);
  expect(text).not.toContain('si=tracking'); // tracking parameters were removed on input
  expect(text).not.toContain('pinHash'); // no secrets without a PIN

  if (process.env['ARCHIVE_EXPORT'] === '1') {
    const target = path.join(
      'docs',
      'project-management',
      'archiv',
      'tagplay-web-export-v1-sample.json',
    );
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, `${JSON.stringify(backup, null, 2)}\n`, 'utf8');
    testInfo.annotations.push({ type: 'archived', description: target });
  }
});

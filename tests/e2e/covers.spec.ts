import { readFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { openSettingsGroups } from './settings-groups';
import type { Page } from '@playwright/test';

/** Cover images and YouTube titles in a real browser (real canvas resizing, real IndexedDB, mocked YouTube). */

/** Builds a valid PNG in memory (zlib + CRC32), so the test needs no binary fixture. */
function makePng(width: number, height: number): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc32 = (data: Buffer): number => {
    let c = 0xffffffff;
    for (const byte of data) c = (crcTable[(c ^ byte) & 0xff] as number) ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const out = Buffer.alloc(8 + data.length + 4);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), 8 + data.length);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // colour type: RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, 0x7f)]);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// A big picture on purpose: it must be scaled down to the cover size.
const PNG_2X2 = makePng(600, 400);

const tab = (page: Page, name: string | RegExp) => page.getByRole('tab', { name });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true });
  });
  await page.goto('/');
  await expect(tab(page, /Start & Scan/)).toBeVisible();
});

async function assign(page: Page, setup: (dialog: ReturnType<Page['getByRole']>) => Promise<void>) {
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

test('a chosen cover image is scaled, shown on the card, stored in the backup and survives a reload', async ({
  page,
}) => {
  await assign(page, async (dialog) => {
    await dialog.getByLabel('Was soll der Tag tun?').selectOption({ label: 'Schlummer-Timer' });
    await dialog.getByLabel('Name (optional)').fill('Mit Bild');
  });
  await tab(page, 'Bibliothek').click();
  await page.getByRole('button', { name: 'Bearbeiten: Mit Bild' }).click();
  const dialog = page.getByRole('dialog');
  await dialog
    .getByLabel('Bild wählen')
    .setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: PNG_2X2 });
  await expect(dialog.locator('img')).toBeVisible();
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toBeHidden();

  const card = page.getByRole('listitem').filter({ hasText: 'Mit Bild' });
  const image = card.locator('img');
  await expect(image).toBeVisible();
  expect(await image.getAttribute('src')).toMatch(/^data:image\/jpeg;base64,/); // scaled to a small JPEG

  await page.reload();
  await tab(page, 'Bibliothek').click();
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Mit Bild' }).locator('img'),
  ).toBeVisible();

  // The image travels with the backup.
  await tab(page, /Einstellungen/).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Backup exportieren' }).click();
  const backup = JSON.parse(await readFile(await (await download).path(), 'utf8')) as {
    covers?: Record<string, string>;
    mappings: Array<{ visual?: { coverImageRef?: string } }>;
  };
  const ref = backup.mappings[0]?.visual?.coverImageRef ?? '';
  expect(ref).toMatch(/^cover:/);
  expect(Object.keys(backup.covers ?? {})).toEqual([ref.replace('cover:', '')]);
});

test('an unusable file is refused with a friendly message and nothing is saved', async ({
  page,
}) => {
  await assign(page, async (dialog) => {
    await dialog.getByLabel('Was soll der Tag tun?').selectOption({ label: 'Schlummer-Timer' });
    await dialog.getByLabel('Name (optional)').fill('Kaputt');
  });
  await tab(page, 'Bibliothek').click();
  await page.getByRole('button', { name: 'Bearbeiten: Kaputt' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Bild wählen').setInputFiles({
    name: 'cover.png',
    mimeType: 'image/png',
    buffer: Buffer.from('das ist kein bild'),
  });
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Bild konnte nicht verwendet');
  await expect(dialog).toBeVisible();
});

test('YouTube titles and thumbnails: opt-in lookup fills the name, thumbnail becomes the cover', async ({
  page,
}) => {
  const requests: string[] = [];
  await page.route('https://www.youtube.com/oembed**', async (route) => {
    requests.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ title: 'Ein   ganz toller Titel', author_name: 'Kanal' }),
    });
  });
  await page.route('https://i.ytimg.com/**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'image/png', body: PNG_2X2 });
  });

  // The lookup is on by default (shared setting media.fetchOEmbedMetadata = true): switch it OFF first and
  // check that then nothing is requested.
  await tab(page, /Einstellungen/).click();
  await openSettingsGroups(page, 'YouTube');
  await page.getByRole('checkbox', { name: 'YouTube-Titel nachladen' }).uncheck();
  await expect(page.getByText('Gespeichert.')).toBeVisible();
  await tab(page, /Start & Scan/).click();
  await assign(page, async (dialog) => {
    await dialog.locator('input[type=url]').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await dialog.getByLabel('Name (optional)').fill('Ohne Netz');
  });
  expect(requests).toHaveLength(0);

  // Switch it on again (live, no restart) and assign a second tag.
  await tab(page, /Einstellungen/).click();
  await page.getByRole('checkbox', { name: 'YouTube-Titel nachladen' }).check();
  await tab(page, /Start & Scan/).click();
  await page.waitForTimeout(2200); // debounce window of the first tag
  await page.getByRole('button', { name: 'Auflegen' }).nth(1).click();
  await page.getByRole('button', { name: 'Jetzt zuordnen' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type=url]').fill('https://www.youtube.com/watch?v=aaaaaaaaaaa');
  await expect(dialog.getByText('Titel gefunden: „Ein ganz toller Titel“')).toBeVisible();
  await dialog.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(dialog).toBeHidden();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toContain('oembed');
  expect(requests[0]).toContain(encodeURIComponent('https://www.youtube.com/watch?v=aaaaaaaaaaa'));

  await tab(page, 'Bibliothek').click();
  const card = page.getByRole('listitem').filter({ hasText: 'Ein ganz toller Titel' });
  await expect(card).toBeVisible();
  await expect(card.locator('img')).toHaveAttribute(
    'src',
    /i\.ytimg\.com\/vi\/aaaaaaaaaaa\/hqdefault\.jpg/,
  );
});

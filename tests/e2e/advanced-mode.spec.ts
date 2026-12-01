import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { openSettingsGroups } from './settings-groups';
import type { Page } from '@playwright/test';

/** Advanced mode in a real browser (acceptance P1-08): tabs, assignment, library, history, settings. */

const tab = (page: Page, name: string | RegExp) => page.getByRole('tab', { name });

test.beforeEach(async ({ page }) => {
  // The save-file picker would wait for a human in a test browser: use the download fallback instead.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'showSaveFilePicker', { value: undefined, configurable: true });
  });
  await page.goto('/');
  await expect(tab(page, /Start & Scan/)).toBeVisible();
});

/** Lays a simulated NTAG on the reader and returns once the "new tag" card is shown. */
async function scanNewTag(page: Page): Promise<void> {
  // The simulator starts asynchronously after the page loads; retry the tap until it is listening.
  await expect(async () => {
    await page.getByRole('button', { name: 'Auflegen' }).first().click();
    await expect(page.getByText(/Neuer Tag erkannt/)).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
}

test('four tabs, keyboard navigation and a remembered tab', async ({ page }) => {
  const names = ['Start & Scan', 'Bibliothek', 'Verlauf & Diagnose', 'Einstellungen & Daten'];
  for (const name of names) await expect(tab(page, name)).toBeVisible();
  await expect(tab(page, /Start & Scan/)).toHaveAttribute('aria-selected', 'true');

  await tab(page, /Start & Scan/).focus();
  await page.keyboard.press('ArrowRight');
  await expect(tab(page, 'Bibliothek')).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('heading', { name: 'Bibliothek' })).toBeVisible();
  await page.keyboard.press('End');
  await expect(tab(page, /Einstellungen/)).toHaveAttribute('aria-selected', 'true');

  await page.reload();
  await expect(tab(page, /Einstellungen/)).toHaveAttribute('aria-selected', 'true');
});

test('simulate, assign, find, play, edit, inspect and delete a tag', async ({ page }) => {
  await scanNewTag(page);
  await page.getByRole('button', { name: 'Jetzt zuordnen' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Was soll der Tag tun?').selectOption({ label: 'Schlummer-Timer' });
  await dialog.getByLabel('Name (optional)').fill('Einschlafen');
  await dialog.getByLabel('Dauer in Minuten').fill('20');
  await dialog.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(page.getByText('„Einschlafen“ wurde zugeordnet.')).toBeVisible();

  // Library: search, filter, play, edit
  await tab(page, 'Bibliothek').click();
  await expect(page.getByText('1 Tags')).toBeVisible();
  const search = page.getByRole('searchbox', { name: 'Suchen' });
  await search.fill('gibtsnicht');
  await expect(page.getByText('Nichts gefunden')).toBeVisible();
  await search.fill('einschl');
  await expect(page.getByRole('listitem').filter({ hasText: 'Einschlafen' })).toBeVisible();
  await page.getByRole('button', { name: 'YouTube', exact: true }).click();
  await expect(page.getByText('Nichts gefunden')).toBeVisible();
  await page.getByRole('button', { name: 'Steuerkarten' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Einschlafen' })).toBeVisible();

  await page.getByRole('button', { name: 'Abspielen: Einschlafen' }).click();
  await expect(page.getByText('Gestartet.')).toBeVisible();

  // Renaming would hide the card while the old search text is active, so reset search and filter first.
  await search.fill('');
  await page.getByRole('button', { name: 'Alle', exact: true }).click();
  await page.getByRole('button', { name: 'Bearbeiten: Einschlafen' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Gute Nacht');
  await page.getByRole('dialog').getByLabel('Aktiv (reagiert auf den Tag)').uncheck();
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
  const card = page.getByRole('listitem').filter({ hasText: 'Gute Nacht' });
  await expect(card).toBeVisible();
  await expect(card.getByText('Aus', { exact: true })).toBeVisible();

  // History + inspector
  await tab(page, /Verlauf/).click();
  // The simulator tap may have been repeated while it was starting, so several rows are fine.
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Unbekannter Tag' }).first(),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tag-Inspektor' })).toBeVisible();
  await expect(page.getByText('UID (MSB zuerst)')).toBeVisible();
  await expect(page.getByText('Zufalls-UID', { exact: true })).toBeVisible();

  // Delete with confirmation
  await tab(page, 'Bibliothek').click();
  await page.getByRole('button', { name: 'Löschen: Gute Nacht' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Ja, löschen' }).click();
  await expect(page.getByText('Noch keine Tags zugeordnet')).toBeVisible();
});

test('the assign dialog explains problems instead of failing silently', async ({ page }) => {
  await scanNewTag(page);
  await page.getByRole('button', { name: 'Jetzt zuordnen' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Link');

  await dialog.locator('input[type=url]').fill('https://example.org/nicht-youtube');
  await dialog.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(dialog.getByRole('alert')).toContainText('kein gültiger YouTube-Link');

  await dialog
    .locator('input[type=url]')
    .fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=tracking');
  await dialog.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(page.getByText(/wurde zugeordnet/)).toBeVisible();
  await tab(page, 'Bibliothek').click();
  await expect(page.getByRole('listitem').filter({ hasText: 'dQw4w9WgXcQ' })).toBeVisible();
  await expect(page.getByText('si=')).toHaveCount(0); // tracking parameters are removed
});

test('settings: change, mark, persist, reset, export, reset all and import', async ({ page }) => {
  await tab(page, /Einstellungen/).click();
  await openSettingsGroups(page, 'Tags & Scannen');
  const debounce = page.getByRole('spinbutton', { name: 'Entprellzeit' });
  await expect(debounce).toHaveValue('2000');

  await debounce.fill('3000');
  await debounce.blur();
  await expect(page.getByText('Gespeichert.')).toBeVisible();
  const row = page
    .locator('div')
    .filter({ has: debounce })
    .filter({ hasText: 'Standard: 2000 ms' })
    .last();
  await expect(row).toContainText('geändert');

  await page.reload();
  await openSettingsGroups(page, 'Tags & Scannen'); // the page starts with only the first group open
  await expect(debounce).toHaveValue('3000');

  // invalid input is explained and the stored value stays
  await debounce.fill('10');
  await debounce.blur();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Erlaubt sind Werte von 500 bis 5000' }),
  ).toBeVisible();
  await expect(debounce).toHaveValue('3000');

  // export
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Profil exportieren' }).click();
  const download = await downloadPromise;
  const path = await download.path();
  const profile = JSON.parse(await readFile(path, 'utf8')) as { kind: string };
  expect(profile.kind).toBe('tagplay-config-profile');

  // reset everything (with confirmation), then import the profile again
  await page.getByRole('button', { name: 'Alle Einstellungen zurücksetzen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Ja, zurücksetzen' }).click();
  await expect(debounce).toHaveValue('2000');

  await page.getByLabel('Profil importieren').setInputFiles(path);
  await expect(page.getByText(/Einstellungen importiert/)).toBeVisible();
  await expect(debounce).toHaveValue('3000');

  // reset one value
  await page.getByRole('button', { name: 'Zurücksetzen: Entprellzeit' }).click();
  await expect(debounce).toHaveValue('2000');
});

test('a broken profile file is rejected with a friendly message', async ({ page }) => {
  await tab(page, /Einstellungen/).click();
  await page.getByLabel('Profil importieren').setInputFiles({
    name: 'kaputt.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{ das ist kein json'),
  });
  await expect(
    page.getByRole('alert').filter({ hasText: 'kein gültiges Einstellungsprofil' }),
  ).toBeVisible();
});

test('the kids mode can be started from the settings tab and left again', async ({ page }) => {
  await tab(page, /Einstellungen/).click();
  await page.getByRole('button', { name: /Kindermodus starten/ }).click();
  await expect(page.getByRole('tablist')).toBeHidden();
  await page.getByRole('button', { name: 'Eltern-Bereich' }).click();
  const dialog = page.getByRole('dialog');
  const text = await dialog.getByText(/Was ergibt/).innerText();
  const [, a, op, b] = /(\d+) ([+-]) (\d+)/.exec(text) ?? [];
  await dialog
    .getByRole('textbox', { name: 'Antwort' })
    .fill(String(op === '+' ? Number(a) + Number(b) : Number(a) - Number(b)));
  await dialog.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(tab(page, /Einstellungen/)).toHaveAttribute('aria-selected', 'true');
});

test('edit mode: a scanned tag opens for reprogramming instead of playing, history offers "Zuordnen"', async ({
  page,
}) => {
  // 1) Assign the simulated tag a sleep timer card.
  await scanNewTag(page);
  await page.getByRole('button', { name: 'Jetzt zuordnen' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Was soll der Tag tun?').selectOption({ label: 'Schlummer-Timer' });
  await dialog.getByLabel('Name (optional)').fill('Einschlafen');
  await dialog.getByLabel('Dauer in Minuten').fill('20');
  await dialog.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(page.getByText('„Einschlafen“ wurde zugeordnet.')).toBeVisible();

  // 2) Edit mode on: the next scan of the SAME tag opens the reprogram dialog (and does not start the timer).
  await page
    .getByLabel(/Bearbeiten-Modus/)
    .first()
    .check();
  await expect(page.getByText(/Bearbeiten-Modus an/)).toBeVisible();
  await expect(async () => {
    await page.getByRole('button', { name: 'Auflegen' }).first().click();
    await expect(page.getByRole('heading', { name: 'Tag neu programmieren' })).toBeVisible({
      timeout: 1500,
    });
  }).toPass({ timeout: 15_000 });
  const reprogram = page.getByRole('dialog');
  await expect(reprogram.getByText('Bisher: 20 min')).toBeVisible();
  await reprogram
    .getByLabel('Was soll der Tag tun?')
    .selectOption({ label: 'Admin-Karte (Moduswechsel)' });
  await reprogram.getByRole('button', { name: 'Zuordnen' }).click();
  await expect(page.getByText('„Einschlafen“ wurde neu programmiert.')).toBeVisible();

  // 3) The library shows the new action and offers "Neu zuordnen" on the card.
  await tab(page, 'Bibliothek').click();
  const card = page.getByRole('listitem').filter({ hasText: 'Einschlafen' });
  await expect(card.getByText('admin', { exact: true })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Neu zuordnen: Einschlafen' })).toBeVisible();

  // 4) Edit mode never leaves entries in the history ("Unbekannter Tag" rows come from the first scan only).
  await tab(page, /Verlauf/).click();
  await expect(page.getByRole('button', { name: /Neu zuordnen/ }).first()).toBeVisible();
});

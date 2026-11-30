import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/** Kids mode and parental gate in a real browser (acceptance P1-07). */

const startKids = (page: Page) => page.getByRole('button', { name: /Kindermodus starten/ }).click();
const lock = (page: Page) => page.getByRole('button', { name: 'Eltern-Bereich' });
const kidsView = (page: Page) => page.getByRole('region', { name: 'TagPlay' });

/** Reads the question "Was ergibt 14 + 7?" from the dialog and returns its answer. */
async function solveMathQuestion(page: Page): Promise<string> {
  const text = await page
    .getByRole('dialog')
    .getByText(/Was ergibt/)
    .innerText();
  const match = /(\d+) ([+-]) (\d+)/.exec(text);
  if (match === null) throw new Error(`no question in "${text}"`);
  const [, a, op, b] = match;
  return String(op === '+' ? Number(a) + Number(b) : Number(a) - Number(b));
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  // The parent controls live in the settings tab of the advanced mode.
  await page.getByRole('tab', { name: /Einstellungen/ }).click();
  await expect(page.getByRole('heading', { name: 'Kindersicherung' })).toBeVisible();
});

test('the kids mode hides all administration and shows big symbols', async ({ page }) => {
  await startKids(page);
  await expect(kidsView(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Kindersicherung' })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Daten & Backup' })).toBeHidden();

  // Touch targets: at least 64 px (configured 72) for every control in the kids view.
  const sizes = await kidsView(page)
    .getByRole('button')
    .evaluateAll((buttons) =>
      buttons
        .filter((b) => (b as HTMLElement).offsetParent !== null)
        .map((b) => {
          const box = b.getBoundingClientRect();
          return Math.min(box.width, box.height);
        }),
    );
  expect(sizes.length).toBeGreaterThan(4);
  for (const size of sizes) expect(size).toBeGreaterThanOrEqual(64);
});

test('the parental gate keeps children out and lets parents in', async ({ page }) => {
  await startKids(page);
  await lock(page).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();

  await dialog.getByRole('textbox', { name: 'Antwort' }).fill('9999'); // never a valid answer (the largest result is below 200)
  await dialog.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Leider falsch');
  await expect(kidsView(page)).toBeVisible(); // still in the kids mode

  const answer = await solveMathQuestion(page); // a fresh question after the failure
  await dialog.getByRole('textbox', { name: 'Antwort' }).fill(answer);
  await dialog.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(page.getByRole('heading', { name: 'Kindersicherung' })).toBeVisible();
  await expect(kidsView(page)).toBeHidden();
});

test('cancelling the gate returns to the kids mode', async ({ page }) => {
  await startKids(page);
  await lock(page).click();
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(kidsView(page)).toBeVisible();
});

test('the kids mode survives a reload (stored on the device)', async ({ page }) => {
  await startKids(page);
  // The mode is saved before the view switches: wait for the switch, else the reload can beat the save.
  await expect(kidsView(page)).toBeVisible();
  await page.reload();
  await expect(kidsView(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Kindersicherung' })).toBeHidden();
});

test('a PIN gate works after setting a PIN', async ({ page }) => {
  await page.getByLabel('Neue PIN (4 Ziffern)').fill('1234');
  await page.getByRole('button', { name: 'PIN speichern' }).click();
  await expect(page.getByText('Die PIN wurde gespeichert.')).toBeVisible();
  await page.getByRole('combobox', { name: 'Elternsperre', exact: true }).selectOption('pin');
  await expect(page.getByRole('combobox', { name: 'Elternsperre', exact: true })).toHaveValue(
    'pin',
  );

  await startKids(page);
  await lock(page).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('PIN').fill('9999');
  await dialog.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Leider falsch');
  await dialog.getByLabel('PIN').fill('1234');
  await dialog.getByRole('button', { name: 'Bestätigen' }).click();
  await expect(page.getByRole('heading', { name: 'Kindersicherung' })).toBeVisible();
});

test('the PIN gate cannot be chosen without a PIN', async ({ page }) => {
  await page.getByRole('combobox', { name: 'Elternsperre', exact: true }).selectOption('pin');
  await expect(page.getByRole('alert').filter({ hasText: 'ungültig' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Elternsperre', exact: true })).toHaveValue(
    'math_challenge',
  );
});

test('the crawler mode locks all buttons but the parent lock', async ({ page }) => {
  await page.getByLabel('Krabblermodus: Tasten sperren, Tags funktionieren weiter').check();
  await startKids(page);
  await expect(page.getByText('Die Tasten sind gesperrt')).toBeVisible();
  const buttons = kidsView(page).getByRole('button');
  const count = await buttons.count();
  for (let i = 0; i < count; i += 1) {
    const button = buttons.nth(i);
    const label = (await button.getAttribute('aria-label')) ?? '';
    if (label === 'Eltern-Bereich') await expect(button).toBeEnabled();
    else await expect(button).toBeDisabled();
  }
});

test('the hold gesture needs the full time', async ({ page }) => {
  await page.getByRole('combobox', { name: 'Elternsperre', exact: true }).selectOption('hold_3s');
  await startKids(page);
  await lock(page).click();
  const hold = page.getByRole('dialog').getByRole('button', { name: 'Gedrückt halten' });
  const box = await hold.boundingBox();
  if (box === null) throw new Error('hold button not visible');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(300);
  await page.mouse.up();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Zu kurz');
  await expect(kidsView(page)).toBeVisible();

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(3300);
  await page.mouse.up();
  await expect(page.getByRole('heading', { name: 'Kindersicherung' })).toBeVisible();
});

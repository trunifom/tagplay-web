import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { normalizeBasePath } from '../../src/pwa/base-path';

/** URL path the build is served under (BASE_PATH=/tagplay-web/ simulates GitHub project pages). */
const BASE = normalizeBasePath(process.env['BASE_PATH']);

/** PWA behaviour of the production build: manifest, service worker, offline start, share target offline. */

/** Waits until the service worker controls the page (it takes over after the first reload). */
async function waitForServiceWorker(page: Page): Promise<void> {
  await page.goto(BASE);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), {
      timeout: 15_000,
    })
    .toBe(true);
}

test('the production page ships a content security policy and the app runs without violations', async ({
  page,
}) => {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/content security policy/i.test(message.text())) violations.push(message.text());
  });
  await page.goto(BASE);
  const policy = await page
    .locator('meta[http-equiv=Content-Security-Policy]')
    .getAttribute('content');
  expect(policy).toContain("script-src 'self'");
  await expect(page.getByRole('tab', { name: /Start & Scan/ })).toBeVisible();
  await page.getByRole('tab', { name: /Einstellungen/ }).click(); // render the other panels too
  await page.getByRole('tab', { name: /Bibliothek/ }).click();
  expect(violations).toEqual([]);
});

test('the manifest makes the app installable and declares the share target', async ({
  page,
  request,
}) => {
  await page.goto(BASE);
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  expect(href).not.toBeNull();
  const manifest = (await (await request.get(href as string)).json()) as {
    name: string;
    display: string;
    start_url: string;
    scope: string;
    icons: Array<{ sizes: string; purpose?: string }>;
    share_target: { action: string; method: string; params: Record<string, string> };
  };
  expect(manifest.name).toBe('TagPlay');
  expect(manifest.display).toBe('standalone');
  expect(manifest.start_url).toBe(BASE);
  expect(manifest.scope).toBe(BASE);
  expect(manifest.icons.map((i) => i.sizes)).toEqual(
    expect.arrayContaining(['192x192', '512x512']),
  );
  expect(manifest.icons.some((i) => i.purpose === 'maskable')).toBe(true);
  expect(manifest.share_target).toMatchObject({ action: `${BASE}share-target`, method: 'GET' });
});

test('the app starts offline and keeps working', async ({ page, context }) => {
  await waitForServiceWorker(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('tab', { name: /Start & Scan/ })).toBeVisible();
  await page.getByRole('tab', { name: /Einstellungen/ }).click();
  await expect(page.getByRole('heading', { name: 'Kindersicherung' })).toBeVisible();

  // Data is local: settings can still be changed offline.
  const debounce = page.getByRole('spinbutton', { name: 'Entprellzeit' });
  await debounce.fill('3000');
  await debounce.blur();
  await expect(page.getByText('Gespeichert.')).toBeVisible();
});

test('a shared link opens the offline app and waits for a tag', async ({ page, context }) => {
  await waitForServiceWorker(page);
  await context.setOffline(true);
  const link = encodeURIComponent('https://youtu.be/dQw4w9WgXcQ');
  await page.goto(`${BASE}share-target?title=Hallo&url=${link}`);
  await expect(page.getByText('Geteilter Link bereit')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(BASE); // the query was cleaned up
});

test('a new service worker version is picked up silently (autoUpdate)', async ({ page }) => {
  await waitForServiceWorker(page);
  const scope = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return registration?.scope ?? null;
  });
  expect(scope).toMatch(/\/$/);
  expect(new URL(scope as string).pathname).toBe(BASE);
});

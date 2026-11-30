import { defineConfig, devices } from '@playwright/test';

/**
 * Browser tests (P1-07): the real app in Chromium with a phone viewport. The dev server serves the app
 * (no service worker in dev, so every test starts with a clean IndexedDB in a fresh browser context).
 */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // The Vite dev server serves hundreds of small modules; few workers keep it (and the browser) responsive.
  workers: 2,
  // The first page load after a cold dev-server start can take 20-30 s (Vite transforms every module).
  timeout: 90_000,
  expect: { timeout: 10_000 },
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    ...devices['Pixel 7'],
    // Optional: run against an installed browser (PW_CHANNEL=msedge or chrome) instead of the bundled Chromium.
    ...(process.env['PW_CHANNEL'] ? { channel: process.env['PW_CHANNEL'] } : {}),
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});

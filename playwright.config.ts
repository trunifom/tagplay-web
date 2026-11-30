import { defineConfig, devices } from '@playwright/test';
import type { Project } from '@playwright/test';

/**
 * Browser tests (P1-07): the real app with a phone-sized viewport. The dev server serves the app
 * (no service worker in dev, so every test starts with a clean IndexedDB in a fresh browser context).
 *
 * Browsers: Chromium is the target platform (Web NFC and the File System Access API exist only there) and the
 * default. `PW_BROWSERS=chromium,firefox,webkit` (any subset) adds Firefox and WebKit as a compatibility check of
 * everything that does not depend on those Chromium-only APIs (see docs/ai-agents/12-release-and-device-check.md);
 * install them once with `npx playwright install firefox webkit`.
 */
const wanted = (process.env['PW_BROWSERS'] ?? 'chromium')
  .split(',')
  .map((name) => name.trim())
  .filter((name) => name !== '');

const PHONE_VIEWPORT = { width: 412, height: 915 };

const PROJECTS: Record<string, Project> = {
  chromium: {
    name: 'chromium',
    use: {
      ...devices['Pixel 7'],
      // Optional: run against an installed browser (PW_CHANNEL=msedge or chrome) instead of the bundled Chromium.
      ...(process.env['PW_CHANNEL'] ? { channel: process.env['PW_CHANNEL'] } : {}),
    },
  },
  // Firefox has no mobile emulation: a desktop Firefox in a phone-sized window.
  firefox: { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: PHONE_VIEWPORT } },
  // WebKit = the engine of Safari on iPhone.
  webkit: { name: 'webkit', use: { ...devices['iPhone 14'] } },
};

const unknown = wanted.filter((name) => !(name in PROJECTS));
if (unknown.length > 0) {
  throw new Error(
    `PW_BROWSERS: unknown browser(s) ${unknown.join(', ')}; use chromium, firefox and/or webkit`,
  );
}

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // The Vite dev server serves hundreds of small modules; few workers keep it (and the browser) responsive.
  workers: 2,
  // The first page load after a cold dev-server start can take 20-30 s (Vite transforms every module).
  timeout: 90_000,
  expect: { timeout: 10_000 },
  // Firefox and WebKit are a compatibility check: one retry absorbs rare browser crashes (e.g. axe in Firefox).
  retries: wanted.length === 1 && wanted[0] === 'chromium' ? 0 : 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
  },
  projects: wanted.map((name) => PROJECTS[name] as Project),
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});

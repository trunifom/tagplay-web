import { defineConfig, devices } from '@playwright/test';
import { normalizeBasePath } from './src/pwa/base-path';

/**
 * Browser tests against the production build (P1-09): service worker, offline start, installability.
 * `vite preview` serves dist/ after a fresh build, exactly what a phone would install.
 */
export default defineConfig({
  testDir: 'tests/e2e-prod',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    ...devices['Pixel 7'],
    // Optional: run against an installed browser (PW_CHANNEL=msedge or chrome) instead of the bundled Chromium.
    ...(process.env['PW_CHANNEL'] ? { channel: process.env['PW_CHANNEL'] } : {}),
    // The service worker is the subject of these tests.
    serviceWorkers: 'allow',
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: `http://localhost:4173${normalizeBasePath(process.env['BASE_PATH'])}`,
    reuseExistingServer: false,
    timeout: 240_000,
  },
});

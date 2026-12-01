import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import fs from 'node:fs';
import { configSyncPlugin } from './scripts/vite-plugin-config-sync.ts';
import { cspString } from './src/pwa/csp.ts';
import { normalizeBasePath } from './src/pwa/base-path.ts';
import { createManifest } from './src/pwa/manifest.ts';

interface ThemeFile {
  themes: { light: { primary: string; background: string } };
}

// Manifest-Farben stammen aus config/ui.themes.json (keine duplizierten Magiewerte).
const uiThemes = JSON.parse(fs.readFileSync('./config/ui.themes.json', 'utf8')) as ThemeFile;
const lightTheme = uiThemes.themes.light;
const appVersion = (JSON.parse(fs.readFileSync('./package.json', 'utf8')) as { version: string })
  .version;

// URL path the app is served under: "/" locally, "/<repository>/" on GitHub Pages (set BASE_PATH when building).
const base = normalizeBasePath(process.env['BASE_PATH']);

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(appVersion) },
  plugins: [
    configSyncPlugin(),
    {
      // Content Security Policy for production builds only (the dev server needs inline scripts for HMR).
      name: 'tagplay-csp',
      apply: 'build',
      transformIndexHtml: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: cspString() },
          injectTo: 'head-prepend',
        },
      ],
    },
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png'],
      // share_target included: see src/pwa/manifest.ts
      manifest: createManifest(
        { primary: lightTheme.primary, background: lightTheme.background },
        base,
      ),
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico,webmanifest}'],
      },
    }),
  ],
  server: { host: 'localhost', port: 5173, strictPort: true },
  test: {
    environment: 'node',
    // Bound the parallelism: dozens of simultaneous jsdom workers exhaust memory on typical dev machines and
    // make worker start-ups time out (flaky 'Timeout waiting for worker to respond').
    maxWorkers: 8,
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // main.ts and src/app/composition are pure wiring: they are exercised by the Playwright suites.
      exclude: [
        'src/main.ts',
        'src/app/composition/**',
        'src/generated/**',
        'src/storage/project-config.ts',
      ],
      reporter: ['text', 'html'],
      thresholds: {
        // Abnahme-Gate P1-01: >= 95 % fuer Config-Merge/-Store, Domaenenkern >= 90 %, Persistenz 100 %.
        'src/domain/**': { lines: 95, branches: 95, functions: 95, statements: 95 },
        'src/storage/**': { lines: 100, branches: 100, functions: 100, statements: 100 },
        'src/ui/shared/**': { lines: 90, branches: 90, functions: 90, statements: 90 },
        'src/ui/simple/**': { lines: 90, branches: 90, functions: 90, statements: 90 },
        'src/ui/advanced/**': { lines: 90, branches: 90, functions: 90, statements: 90 },
        // Browser adapters and the app layer (player, media controller): measured against fakes of the browser APIs.
        'src/adapters/**': { lines: 90, branches: 90, functions: 90, statements: 90 },
        'src/app/**': { lines: 90, branches: 90, functions: 90, statements: 90 },
      },
    },
  },
});

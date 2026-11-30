// Runs the dev-server Playwright suite in Firefox and WebKit (Chromium is covered by `npm run test:e2e`).
// Usage: npm run test:e2e:browsers [-- <playwright args>]; browsers: npx playwright install firefox webkit
import { spawnSync } from 'node:child_process';

const result = spawnSync('npx', ['playwright', 'test', ...process.argv.slice(2)], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, PW_BROWSERS: process.env.PW_BROWSERS ?? 'firefox,webkit' },
});
process.exit(result.status ?? 1);

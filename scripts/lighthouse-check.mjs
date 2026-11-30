// Lighthouse check of the production build (performance, accessibility, best practices, SEO).
// Usage: npm run build && npm run lighthouse
// Needs a Chromium based browser: set CHROME_PATH (e.g. to msedge.exe or chrome.exe) if it is not found by itself.
// Lighthouse is fetched on demand (npx), it is not a dependency of the project.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 4174;
const URL_ = `http://127.0.0.1:${PORT}/`;
/** Minimum scores (0-100); a lower score fails the check. */
const MIN = { performance: 85, accessibility: 95, 'best-practices': 95, seo: 90 };

const preview = spawn(
  process.execPath,
  [
    'node_modules/vite/bin/vite.js',
    'preview',
    '--port',
    String(PORT),
    '--strictPort',
    '--host',
    '127.0.0.1',
  ],
  { stdio: 'ignore' },
);

async function waitForServer() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      if ((await fetch(URL_)).ok) return;
    } catch {
      // not up yet: wait and retry
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('vite preview did not start (run `npm run build` first)');
}

const report = join(tmpdir(), `tagplay-lighthouse-${process.pid}.json`);
let exitCode = 1;
try {
  await waitForServer();
  const run = spawnSync(
    'npx',
    [
      '--yes',
      'lighthouse@12',
      URL_,
      `--only-categories=${Object.keys(MIN).join(',')}`,
      '--chrome-flags="--headless=new --no-sandbox"',
      '--output=json',
      `--output-path="${report}"`,
      '--quiet',
    ],
    { stdio: 'inherit', shell: true },
  );
  if (run.status !== 0) throw new Error('lighthouse failed to run (is CHROME_PATH set?)');
  const { categories } = JSON.parse(readFileSync(report, 'utf8'));
  let failed = false;
  for (const [id, minimum] of Object.entries(MIN)) {
    const score = Math.round((categories[id]?.score ?? 0) * 100);
    const ok = score >= minimum;
    failed ||= !ok;
    process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${id}: ${score} (min ${minimum})
`);
  }
  exitCode = failed ? 1 : 0;
} catch (error) {
  console.error(String(error));
} finally {
  preview.kill();
  rmSync(report, { force: true });
}
process.exit(exitCode);

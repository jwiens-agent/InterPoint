import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// e2e runs against the production build (`vite preview`, port 4173). E2E_DEV=1 uses the dev
// server instead (debugging only: its unbundled module worker fails in Chromium after a reload).
const dev = !!process.env.E2E_DEV;
const port = dev ? 5173 : 4173;
const command = dev
  ? 'npm run dev -- --port 5173 --strictPort'
  : process.env.CI
    ? 'npm run preview -- --port 4173 --strictPort' // the CI build step already ran
    : 'npm run build && npm run preview -- --port 4173 --strictPort';

// Name of this run: the --project values on the command line joined by '+', or 'all'.
const argv = process.argv.slice(2);
const projectArgs = argv.flatMap((a, i) => (a.startsWith('--project=') ? [a.slice(10)] : a === '--project' && argv[i + 1] ? [argv[i + 1]] : []));
const runName = process.env.PW_RUN_NAME || (projectArgs.length ? projectArgs.join('+') : 'all');
process.env.PW_RUN_NAME = runName; // worker processes load this config without the CLI args: they inherit the name

// Private per-run cache for tests/support/deckInfo.js (mkdtemp makes a 0700 directory); workers inherit the
// variable, and the global teardown removes the directory.
process.env.INTERPOINT_DECKINFO_DIR ||= mkdtempSync(join(tmpdir(), 'interpoint-deckinfo-'));

export default defineConfig({
  globalTeardown: './tests/support/globalTeardown.js',
  testDir: 'tests/e2e',
  timeout: 120000,
  // External-deck runs (INTERPOINT_TEST_DATA, the 82 MB IES deck) are serial, so two browsers never hold that
  // deck in memory at once (PLAN T6); the committed-corpus run keeps its parallelism.
  workers: process.env.INTERPOINT_TEST_DATA ? 1 : process.env.CI ? 2 : undefined,
  retries: 0,
  forbidOnly: !!process.env.CI,
  // Each run writes to paths named after the project(s) it runs, so the Firefox, Chromium and Chrome runs in
  // one CI job never overwrite each other: playwright-report/<name>/ and test-results/<name>.json.
  // (outputDir is per name too: Playwright empties it at the start of a run.)
  outputDir: `test-results/${runName}-artifacts`,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: `playwright-report/${runName}` }],
    ['json', { outputFile: `test-results/${runName}.json` }],
  ],
  use: { baseURL: `http://localhost:${port}` },
  projects: [
    { name: 'firefox', testIgnore: /gif-chrome\.spec/, use: { ...devices['Desktop Firefox'] } },
    { name: 'chromium', testIgnore: /gif-chrome\.spec/, use: { ...devices['Desktop Chrome'] } },
    // Google Chrome as installed on the machine (ubuntu-latest has it): only the Chrome GIF-freeze guard.
    { name: 'chrome', testMatch: /gif-chrome\.spec/, use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
  ],
  webServer: {
    command,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180000,
  },
});

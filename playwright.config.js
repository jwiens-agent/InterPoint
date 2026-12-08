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

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120000,
  workers: process.env.CI ? 2 : undefined,
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/results.json' }]],
  use: { baseURL: `http://localhost:${port}` },
  projects: [
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180000,
  },
});

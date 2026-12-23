import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:5199', trace: 'off' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'node scripts/dev-setup.mjs && npx vite --port 5199 --strictPort',
    url: 'http://localhost:5199/api/health',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});

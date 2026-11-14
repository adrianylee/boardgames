import { defineConfig } from '@playwright/test';

const deployedUrl = process.env.QUACKS_TEST_URL;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  use: { baseURL: deployedUrl ?? 'http://127.0.0.1:8787', viewport: { width: 1440, height: 900 } },
  webServer: deployedUrl ? undefined : {
    command: 'npm run dev:worker -- --ip 127.0.0.1 --port 8787 --persist-to test-results/worker-data',
    url: 'http://127.0.0.1:8787/api/health',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { WRANGLER_SEND_METRICS: 'false' },
  },
});

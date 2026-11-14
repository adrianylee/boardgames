import { defineConfig } from '@playwright/test';

const port = Number(process.env.WITS_TEST_PORT || 8790);
const baseURL = 'http://127.0.0.1:' + port;

export default defineConfig({
  testDir: './e2e',
  timeout: 100_000,
  use: { baseURL, reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } },
  webServer: {
    command: 'npm run preview -- --ip 127.0.0.1 --port ' + port,
    url: baseURL,
    env: { WRANGLER_SEND_METRICS: 'false' },
    timeout: 30_000,
  },
});

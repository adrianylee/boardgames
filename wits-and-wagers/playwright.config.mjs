import { defineConfig } from '@playwright/test';

const port = Number(process.env.WITS_TEST_PORT || 8790);
const baseURL = 'http://127.0.0.1:' + port;

/** The seeded server lays out power-ups per worker (see seedPowerups in the worker), so the power-up test is deterministic. */
export const SEEDED_POWERUPS = 'stun/2/70,freeze/2/150,freeze/1/70,boost/1/230';
export const SEEDED_URL = 'http://127.0.0.1:' + (port + 1);

// Each server keeps its own Durable Object state and inspector port, so the two never share a database.
const server = (at, powerups) => ({
  command: `npm run preview -- --ip 127.0.0.1 --port ${at} --inspector-port ${at + 100} --persist-to .wrangler/e2e-${at} --var ARENA_TEST_POWERUPS:${powerups}`,
  url: 'http://127.0.0.1:' + at,
  env: { WRANGLER_SEND_METRICS: 'false' },
  timeout: 60_000,
});

export default defineConfig({
  testDir: './e2e',
  timeout: 100_000,
  use: { baseURL, reducedMotion: 'reduce', viewport: { width: 1280, height: 800 } },
  webServer: [server(port, 'none'), server(port + 1, SEEDED_POWERUPS)],
});

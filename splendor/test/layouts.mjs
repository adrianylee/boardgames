// Screenshots the table with 2 and 4 seats at 1440x900 and 1280x720 after some play, and checks the fit.
// One browser seat watches while socket bots play every seat. Same env as browser.mjs: BASE, PLAYWRIGHT, SHOTS.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { choose } from './bot.js';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8991';
const SHOTS = process.env.SHOTS ?? 'shots';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
mkdirSync(SHOTS, { recursive: true });
const post = async (path, body) => (await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();

function bot(code, token) {
  const ws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/api/${code}/socket?token=${token}`);
  let sent = -1;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type !== 'state' || m.state.phase !== 'play' || m.state.game.current !== m.state.you || m.state.seq === sent || m.state.game.turn >= 36) return;
    sent = m.state.seq;
    setTimeout(() => { const a = choose(m.state, Math.random, 0.3); if (a) ws.send(JSON.stringify({ type: 'move', action: a })); }, 30);
  };
  return new Promise((r) => { ws.onopen = () => r(ws); });
}

const browser = await chromium.launch();
const errors = [];
for (const n of [2, 4]) {
  const host = await post('/api/create', { name: 'Host' });
  const sockets = [];
  for (const name of ['Vesper', 'Old Tom', 'Marguerite'].slice(0, n - 1)) { const j = await post(`/api/${host.code}/join`, { name }); sockets.push(await bot(j.code, j.token)); }
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(BASE + '/');
  await page.evaluate(([code, token]) => { localStorage.setItem('splendor-seat-' + code, token); }, [host.code, host.token]);
  await page.goto(`${BASE}/?room=${host.code}`);
  await page.waitForSelector('[data-start]');
  await page.click('[data-start]');
  await page.evaluate(() => { window.__bar.speed = 8; });
  for (;;) {
    const s = await page.evaluate(() => (window.__bar.busy ? null : window.__bar.S));
    if (s?.game?.turn >= 36) break;
    if (s?.phase === 'play' && s.game.current === s.you) await page.evaluate((a) => window.__bar.move(a), choose(s, Math.random, 0.3));
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(800);
  for (const [w, h] of [[1440, 900], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(500);
    const clipped = await page.evaluate(() => {
      const st = document.getElementById('stage').getBoundingClientRect();
      const out = st.left < -0.5 || st.top < -0.5 || st.right > innerWidth + 0.5 || st.bottom > innerHeight + 0.5;
      const rows = [...document.querySelectorAll('.player')].some((pl) => [...pl.querySelectorAll('.rslot,.ptoks,.tb')].some((el) => el.getBoundingClientRect().bottom > pl.getBoundingClientRect().bottom + 1));
      return out || rows;
    });
    assert.ok(!clipped, `${n} seats at ${w}x${h}: nothing clipped`);
    await page.screenshot({ path: `${SHOTS}/seats-${n}-${w}.png` });
    console.log(`ok ${n} seats at ${w}x${h}: the table fits`);
  }
  sockets.forEach((s) => s.close());
  await page.context().close();
}
assert.deepEqual(errors, [], 'no console errors');
console.log('ok no console errors');
await browser.close();

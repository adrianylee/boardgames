// Drives the real client through every special choice (coin, Factory, Warehouse, Architect's Guild, Grove University, monument pick)
// with hand-built states, clicks the real UI, and checks the action it sends is accepted by the engine.
// node tools/ui-scenarios.mjs   (needs `wrangler dev` serving public/ on 8941)
import { chromium } from 'file:///C:/Users/adria/pw-tmp/node_modules/playwright-core/index.mjs';
import assert from 'node:assert/strict';
import { createRoom, join, view } from '../worker/room.js';
import { createGame, applyAction } from '../src/engine.js';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8941';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SUPPLY = ['farm', 'well', 'chapel', 'tavern', 'market', 'warehouse'];
const cube = c => ({ cube: c });
const b = id => ({ building: id });

function room(options, mutate) {
  const s = createRoom('TEST', 'A', 'a');
  join(s, 'B', 'b');
  s.phase = 'game';
  s.game = createGame({ players: ['a', 'b'], seed: 3, buildings: SUPPLY, ...options });
  mutate(s.game);
  return s;
}
const frame = (s) => ({ ...view(s, 'a', ['a', 'b']), chat: [], nudge: null });

const browser = await chromium.launch({ executablePath: 'C:/Users/adria/AppData/Local/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-win64/chrome-headless-shell.exe', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
if (!process.env.FULL) await ctx.addInitScript(() => localStorage.setItem('tiny-towns-lite', '1'));
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
await page.goto(BASE + '/');
await page.evaluate(() => { window.sent = []; window.__sink = a => window.sent.push(a); });
const results = [];
let state = null;

async function load(s) {
  state = s;
  await page.evaluate(f => { window.sent.length = 0; window.__tt.push(f); }, frame(s));
  await sleep(1800);
}
const click = sel => page.click(sel, { force: true, timeout: 15000 });
const tile = async (r, c) => { const xy = await page.evaluate(([r, c]) => window.__tt.glade.tileXY(r, c), [r, c]); await page.mouse.click(xy.x, xy.y); await sleep(150); };
const sent = () => page.evaluate(() => window.sent.at(-1));
async function confirmAndCheck(name) {
  await page.waitForSelector('.d-confirm:not([hidden])', { timeout: 8000 });
  const text = await page.textContent('.d-confirm-what');
  await click('[data-act=confirm]'); await sleep(200);
  const play = await sent();
  assert.equal(play?.type, 'play', `${name}: nothing sent`);
  const next = applyAction(state.game, 'a', play.action);
  results.push(`${name}: OK "${text.trim()}" -> ${JSON.stringify(play.action)}`);
  console.log(results.at(-1));
  return next;
}
async function scenario(name, fn) {
  try { await fn(); } catch (e) { results.push(`${name}: FAIL ${e.message.split('\n')[0]}`); console.log(results.at(-1)); try { await page.screenshot({ path: `C:/Users/adria/AppData/Local/Temp/ttseg/fail-${name}.png` }); } catch {} }
}
const setTurn = (g, named) => { g.phase = 'turns'; g.named = named; g.masterBuilder = 'b'; g.players.a.step = 'place'; g.players.b.step = 'place'; };

await scenario('warehouse-store', async () => {
  await load(room({}, g => { setTurn(g, 'wheat'); g.players.a.grid[0][0] = { building: 'warehouse', stored: ['stone'] }; }));
  await click('[data-act=route][data-route=warehouse]');
  await click('[data-act=sel][data-val="(store)"]');
  await confirmAndCheck('warehouse-store');
});
await scenario('warehouse-swap', async () => {
  await load(room({}, g => { setTurn(g, 'wheat'); g.players.a.grid[0][0] = { building: 'warehouse', stored: ['stone'] }; }));
  await click('[data-act=route][data-route=warehouse]');
  await click('[data-act=sel][data-val="stone"]');
  await tile(2, 2);
  await confirmAndCheck('warehouse-swap');
});
await scenario('coin', async () => {
  await load(room({ fortune: true }, g => { setTurn(g, 'wheat'); g.players.a.coins = 2; }));
  await click('[data-act=route][data-route=coin]');
  await click('[data-act=sel][data-val=glass]');
  await tile(1, 1);
  await confirmAndCheck('coin');
});
await scenario('factory-place', async () => {
  await load(room({ buildings: ['farm', 'well', 'chapel', 'tavern', 'market', 'factory'] }, g => { setTurn(g, 'wheat'); g.players.a.grid[3][3] = { building: 'factory', res: 'wheat' }; }));
  await click('[data-act=route][data-route=factory]');
  await click('[data-act=sel][data-val=brick]');
  await tile(0, 0);
  await confirmAndCheck('factory-place');
});
await scenario('factory-build', async () => {
  await load(room({ buildings: ['farm', 'well', 'chapel', 'tavern', 'market', 'factory'] }, g => {
    g.phase = 'turns'; g.named = 'wood'; g.masterBuilder = 'b'; g.players.a.step = 'build'; g.players.b.step = 'place';
    const grid = g.players.a.grid;
    grid[0][0] = cube('wood'); grid[1][0] = cube('brick'); grid[1][1] = cube('stone'); grid[1][2] = cube('stone'); grid[1][3] = cube('brick');
  }));
  await click('.tt-card[data-b=factory]');
  await tile(1, 1);
  for (let i = 0; i < 4; i++) { const st = await page.evaluate(() => window.__tt.flow()?.stage); if (st === 'at' || st === 'cells') { const cells = await page.evaluate(() => [...window.__tt.flow().cells][0]); const [r, c] = cells.split(',').map(Number); await tile(r, c); } }
  const st = await page.evaluate(() => window.__tt.flow()?.stage);
  if (st === 'choose') await click('[data-act=pickchoose][data-val=glass]');
  await confirmAndCheck('factory-build');
});
await scenario('guild', async () => {
  await load(room({}, g => { g.phase = 'turns'; g.named = 'wood'; g.masterBuilder = 'b'; const p = g.players.a; p.step = 'guild'; p.guildLeft = 2; p.grid[0][0] = b('cottage'); p.grid[0][1] = b('farm'); p.grid[1][0] = b('architects_guild'); p.monument = 'architects_guild'; p.monumentBuilt = true; g.players.b.step = 'place'; }));
  await tile(0, 1);
  await click('.guild-chip >> nth=0');
  await confirmAndCheck('guild');
  assert.ok(await page.locator('[data-act=guildskip]').isVisible(), 'guild skip button visible');
});
await scenario('grove', async () => {
  await load(room({}, g => { g.phase = 'turns'; g.named = 'wood'; g.masterBuilder = 'b'; const p = g.players.a; p.step = 'grove'; p.grid[0][0] = b('cottage'); g.players.b.step = 'place'; }));
  await click('.guild-chip >> nth=0');
  await tile(2, 2);
  const st = await page.evaluate(() => window.__tt.flow()?.stage);
  if (st === 'choose') await click('[data-act=gsel][data-val=wood]');
  await confirmAndCheck('grove');
});
await scenario('monument-pick', async () => {
  await load(room({ monuments: true }, g => {}));
  await click('.mon-card >> nth=1');
  const play = await sent();
  assert.equal(play.action.type, 'keepMonument');
  applyAction(state.game, 'a', play.action);
  results.push(`monument-pick: OK ${JSON.stringify(play.action)}`); console.log(results.at(-1));
});
await scenario('monument-build', async () => {
  await load(room({ monuments: true }, g => {
    const p = g.players.a; p.monument = 'cathedral_of_caterina'; p.monumentChoices = null; g.players.b.monument = 'architects_guild'; g.players.b.monumentChoices = null;
    g.phase = 'turns'; g.named = 'wood'; g.masterBuilder = 'b'; p.step = 'build'; g.players.b.step = 'place';
    p.grid[0][1] = cube('wheat'); p.grid[1][0] = cube('stone'); p.grid[1][1] = cube('glass');
  }));
  await click('.tt-card.mon');
  await tile(1, 1);
  for (let i = 0; i < 3; i++) { const st = await page.evaluate(() => window.__tt.flow()?.stage); if (st === 'at' || st === 'cells') { const cells = await page.evaluate(() => [...window.__tt.flow().cells][0]); const [r, c] = cells.split(',').map(Number); await tile(r, c); } }
  await confirmAndCheck('monument-build');
});

if (process.env.FULL) { await sleep(1500); await page.screenshot({ path: process.env.FULL_OUT ?? 'full-quality.png' }); }
await browser.close();
console.log(errors.length ? `PAGE ERRORS: ${errors.join(' | ')}` : 'no page errors');
const failed = results.filter(r => /FAIL/.test(r));
console.log(failed.length ? `${failed.length} FAILED` : 'ALL SCENARIOS OK');
process.exit(failed.length || errors.length ? 1 : 0);

// Drives the real client through every special choice (coin, Factory, Warehouse, every card decision, Oddity Shop, Museum, Bondmaker, monument pick)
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
  s.game = mutate(s.game) ?? s.game;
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
  if (st === 'choose') await click(`[data-act=pickchoose][data-val='"glass"']`);
  await confirmAndCheck('factory-build');
});
await scenario('guild', async () => {
  await load(room({}, g => { g.phase = 'turns'; g.named = 'wood'; g.masterBuilder = 'b'; const p = g.players.a; p.step = 'build'; p.tasks = [{ kind: 'guild', left: 2 }]; p.grid[0][0] = b('cottage'); p.grid[0][1] = b('farm'); p.grid[1][0] = b('architects_guild'); p.monument = 'architects_guild'; p.monumentBuilt = true; g.players.b.step = 'place'; }));
  await tile(0, 1);
  await click('.guild-chip >> nth=0');
  await confirmAndCheck('guild');
  assert.ok(await page.locator('[data-act=act]:has-text("Done replacing")').isVisible(), 'guild skip button visible');
});
await scenario('grove', async () => {
  await load(room({}, g => { g.phase = 'turns'; g.named = 'wood'; g.masterBuilder = 'b'; const p = g.players.a; p.step = 'build'; p.tasks = [{ kind: 'grove' }]; p.grid[0][0] = b('cottage'); g.players.b.step = 'place'; }));
  await click('.guild-chip >> nth=0');
  await tile(2, 2);
  const st = await page.evaluate(() => window.__tt.flow()?.stage);
  if (st === 'choose') await click(`[data-act=tsel][data-val='"wood"']`);
  await confirmAndCheck('grove');
});
await scenario('monument-pick', async () => {
  await load(room({ monuments: true }, g => {}));
  await click('.pick-card .btn >> nth=1');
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

// ---------- card decisions: each is driven through chips, buttons, squares and Confirm, the way a player answers it ----------
const SHOTS = process.env.SHOTS;
const FORTUNE_SUPPLY = ['root_cellar', 'mine', 'cathedral', 'tavern', 'market', 'factory'];
const own = (p, id, [r, c]) => { Object.assign(p, { monument: id, monumentBuilt: true }); p.grid[r][c] = b(id); };
const atBuild = g => { g.phase = 'turns'; g.named = 'wood'; g.masterBuilder = 'b'; g.players.a.step = 'build'; g.players.b.step = 'place'; };
async function drive(name, { instant = false } = {}) {
  for (let i = 0; i < 10; i++) {
    const f = await page.evaluate(() => { const f = window.__tt.flow(); return f && { stage: f.stage, cells: f.cells ? [...f.cells] : [], options: f.options ?? [] }; });
    if (await page.locator('.d-confirm:not([hidden])').count()) {
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/apply-task-${name}.png` });
      return confirmAndCheck(name);
    }
    if (!f) break;
    if (f.stage === 'building') await click(`[data-k=actions] .guild-chip[data-b="${f.options[0]}"]`);
    else if (f.stage === 'choose' || f.stage === 'coins') await click(`[data-k=actions] [data-act=tsel] >> nth=${f.options.length - 1}`);
    else if (f.stage === 'ready') await click('[data-k=actions] [data-act=ready]');
    else if (f.cells.length) { const [r, c] = f.cells.at(-1).split(',').map(Number); await tile(r, c); }
    else break;
    await sleep(250);
    if (instant) {
      const play = await sent();
      if (play?.type === 'play') {
        applyAction(state.game, 'a', play.action);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/apply-task-${name}.png` });
        results.push(`${name}: OK -> ${JSON.stringify(play.action)}`); console.log(results.at(-1));
        return;
      }
    }
  }
  throw Error(`${name}: never reached Confirm`);
}
const task = (name, options, mutate, how) => scenario(name, async () => { await load(room({ fortune: true, ...options }, g => { atBuild(g); return mutate(g, g.players.a); })); await drive(name, how); });

await task('opaleyePick', {}, (g, p) => { own(p, 'opaleyes_watch', [0, 0]); p.tasks = [{ kind: 'opaleyePick', left: 3 }]; }, { instant: true });
await task('opaleyePlace', {}, (g, p) => { own(p, 'opaleyes_watch', [0, 0]); p.opaleye = ['farm', 'well']; p.tasks = [{ kind: 'opaleyePlace', building: 'tavern' }]; });
await task('petal', {}, (g, p) => { own(p, 'petal_promenade', [0, 0]); p.tasks = [{ kind: 'petal', left: 3 }]; });
await task('masonsSpend', {}, (g, p) => { own(p, 'masons_guild', [0, 0]); p.coins = 2; p.tasks = [{ kind: 'masonsSpend' }]; }, { instant: true });
await task('masons', { buildings: FORTUNE_SUPPLY }, (g, p) => { own(p, 'masons_guild', [0, 0]); p.tasks = [{ kind: 'masons', left: 2, used: ['mine'] }]; });
await task('cathedral', { buildings: FORTUNE_SUPPLY }, (g, p) => { p.grid[1][1] = b('cathedral'); p.coins = 1; p.tasks = [{ kind: 'cathedral', cell: [1, 1] }]; });
await task('treasury', {}, (g, p) => { own(p, 'treasury_okaver', [0, 0]); p.coins = 4; p.tasks = [{ kind: 'treasury' }]; });
await task('semaphore', {}, (g, p) => { own(p, 'southern_semaphore', [0, 0]); p.tasks = [{ kind: 'semaphore', resource: 'wood' }]; p.grid[1][1] = cube('wood'); });
await task('prism', {}, (g, p) => {
  own(p, 'prism_forge', [3, 0]);
  p.grid[0][2] = cube('glass'); p.grid[1][0] = cube('stone'); p.grid[1][1] = cube('glass'); p.grid[1][2] = cube('stone'); p.grid[2][0] = cube('wood');
  return applyAction(g, 'a', { type: 'build', building: 'chapel', cells: [[0, 2], [1, 0], [1, 1], [1, 2]], at: [1, 1] });
});
await scenario('oddityTake', async () => {
  await load(room({ fortune: true }, g => { g.masterBuilder = 'a'; g.players.b.grid[2][2] = { building: 'oddity_shop', stored: ['glass'] }; }));
  await click('[data-act=offer]');
  await tile(3, 3);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/apply-task-oddityTake.png` });
  await confirmAndCheck('oddityTake');
});
for (const [route, setup] of [
  ['oddity', p => { p.grid[0][0] = { building: 'oddity_shop', stored: [] }; }],
  ['museum', p => { p.grid[0][0] = { building: 'museum', stored: ['wheat', 'glass'] }; }],
  ['bondmaker', p => { own(p, 'statue_bondmaker', [3, 3]); p.grid[0][0] = b('cottage'); }],
]) {
  await scenario(`route-${route}`, async () => {
    await load(room({ fortune: true }, g => { setTurn(g, 'wheat'); setup(g.players.a); }));
    await click(`[data-act=route][data-route=${route}]`);
    if (route === 'bondmaker') await tile(0, 0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/apply-route-${route}.png` });
    await confirmAndCheck(`route-${route}`);
  });
}

if (process.env.FULL) { await sleep(1500); await page.screenshot({ path: process.env.FULL_OUT ?? 'full-quality.png' }); }
await browser.close();
console.log(errors.length ? `PAGE ERRORS: ${errors.join(' | ')}` : 'no page errors');
const failed = results.filter(r => /FAIL/.test(r));
console.log(failed.length ? `${failed.length} FAILED` : 'ALL SCENARIOS OK');
process.exit(failed.length || errors.length ? 1 : 0);

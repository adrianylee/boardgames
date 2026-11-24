// Vote-to-kick through the real UI: four headless Chromium contexts against `wrangler dev`, one per seat.
// A passing vote runs to the final scores, and a second table cancels its vote when the player reconnects.
// node tools/kick-e2e.mjs   (BASE and SHOTS can be overridden)
import { chromium } from 'file:///C:/Users/adria/pw-tmp/node_modules/playwright-core/index.mjs';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE ?? 'http://127.0.0.1:8941';
const shotDir = process.env.SHOTS ?? resolve(here, '..', 'shots');
mkdirSync(shotDir, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const names = ['Bramble', 'Thistle', 'Pip', 'Moss'];
const problems = [];

const browser = await chromium.launch({ executablePath: 'C:/Users/adria/AppData/Local/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-win64/chrome-headless-shell.exe', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function table(label) {
  const ctxs = [], pages = [];
  for (let i = 0; i < 4; i++) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => localStorage.setItem('tiny-towns-lite', '1'));
    const page = await ctx.newPage();
    page.on('pageerror', e => problems.push(`${label} page error p${i}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`${label} console p${i}: ${m.text().slice(0, 160)}`); });
    ctxs.push(ctx); pages.push(page);
  }
  await pages[0].goto(BASE + '/');
  await pages[0].fill('#nameInput', names[0]);
  await pages[0].click('#entryBtn');
  await pages[0].waitForSelector('#lobby:not([hidden])');
  const code = await pages[0].textContent('#lobbyCode');
  for (let i = 1; i < 4; i++) {
    await pages[i].goto(`${BASE}/?room=${code}`);
    await pages[i].fill('#nameInput', names[i]);
    await pages[i].click('#entryBtn');
    await pages[i].waitForSelector('#lobby:not([hidden])');
  }
  await pages[0].waitForFunction(() => document.querySelectorAll('#lobbyPlayers li:not(.empty)').length === 4);
  await pages[0].click('#startBtn');
  for (const p of pages) await p.waitForSelector('#game:not([hidden])', { timeout: 45000 });
  return { ctxs, pages, code };
}
const shot = (page, name) => page.screenshot({ path: resolve(shotDir, `kick-${name}.png`), timeout: 30000 }).then(() => console.log('shot', name), () => console.log('shot failed', name));
const chips = page => page.evaluate(() => [...document.querySelectorAll('.kickchip')].map(c => ({ where: c.closest('.d-stand-row') ? 'standings' : c.closest('.d-town') ? 'town' : '?', id: c.dataset.id, text: c.textContent })));
const info = page => page.evaluate(() => ({ you: window.__tt.S.you, ids: window.__tt.S.players.map(p => p.id), box: document.querySelector('#kickbox').innerText, toasts: [...document.querySelectorAll('.toast')].map(t => t.innerText), shaking: document.querySelector('.tt-side').classList.contains('shake') }));

// A cheap bot: it only places cubes and ends its round, through the app's own socket, so a game finishes fast.
async function botStep(page) {
  return page.evaluate(() => {
    const t = window.__tt, S = t.S;
    if (!S?.game || S.game.phase === 'ended' || !S.legal.length) return false;
    const order = ['keepMonument', 'name', 'place', 'guildSkip', 'grovePlace', 'finishTown', 'done'];
    for (const type of order) { const a = S.legal.find(x => x.type === type && !x.via); if (a) { t.send({ type: 'play', action: a }); return true; } }
    return false;
  });
}
async function playOut(pages, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < 120000) {
    const ended = await pages[0].evaluate(() => window.__tt.S.game?.phase === 'ended');
    if (ended) return;
    let moved = false;
    for (const p of pages) moved = (await botStep(p)) || moved;
    await sleep(moved ? 40 : 150);
  }
  throw Error(`${label}: the game did not finish`);
}

// ---------- table A: a vote that passes ----------
console.log('table A');
const A = await table('A');
const [a0, a1, a2] = A.pages;
const targetId = (await info(a0)).ids[3];
await A.pages[3].close();
await sleep(2500);
assert.deepEqual(await chips(a0), [], 'no button inside the grace period');
assert.match(await a0.innerText('.d-stand'), /disconnected/i, 'the marker shows at once');
await shot(a0, '01-disconnected-no-button');

await sleep(14000);
for (const [i, p] of [a0, a1, a2].entries()) {
  const c = await chips(p);
  assert.deepEqual(c.map(x => x.where).sort(), ['standings', 'town'], `seat ${i} sees the button in Standings and on the town button`);
  assert.ok(c.every(x => x.id === targetId && x.text === 'Vote to kick'), 'only on the disconnected seat');
}
await shot(a1, '02-button-appears');

await a1.click('.d-stand-row .kickchip');
await a0.waitForSelector('.kickcard');
await a2.waitForSelector('.kickcard');
let i0 = await info(a0);
console.log('card text:', JSON.stringify(i0.box), 'shaking:', i0.shaking);
assert.match(i0.box, /Moss disconnected\. Vote to kick\? \(1\/2\)/);
assert.ok(/Kick/.test(i0.box) && /Keep/.test(i0.box));
assert.match((await info(a1)).box, /\(1\/2\)/);
assert.equal((await a1.locator('.kickbtns button:not([disabled])').count()), 0, 'the starter has already voted');
assert.deepEqual(await chips(a1), [], 'the open vote replaces the start button');
await shot(a0, '03-vote-started');
await shot(a2, '04-vote-started-other-seat');

await a0.click('.kickbtns [data-choice=kick]');
await sleep(600);
if (process.env.DEBUG) for (const p of [a0, a1, a2]) console.log(JSON.stringify(await info(p)), await p.evaluate(() => JSON.stringify(window.__tt.S.kick)));
await a2.waitForFunction(() => [...document.querySelectorAll('.toast')].some(t => /was removed/.test(t.innerText)), null, { timeout: 8000 });
await sleep(400);
const removedInfo = await info(a2);
console.log('toasts:', JSON.stringify(removedInfo.toasts));
assert.ok(removedInfo.toasts.some(t => /Moss was removed/.test(t)));
assert.equal(removedInfo.box.trim(), '', 'the vote card closes');
assert.deepEqual(await chips(a2), []);
assert.match(await a2.innerText('.d-stand'), /left/i);
await shot(a2, '05-removed');

await playOut([a0, a1, a2], 'A');
await a0.waitForSelector('.tt-modal:not([hidden])');
const tally = await a0.innerText('.tt-modal');
console.log('final:', tally.replace(/\s+/g, ' ').slice(0, 300));
assert.match(tally, /Moss[\s\S]*left/i, 'left is marked in the final standings');
assert.doesNotMatch(tally.split(/takes the crown|share the crown/)[0], /Moss/, 'a left player does not win');
// Software WebGL starves the other pages once the end screen is up, so free it before the screenshots.
await a1.close(); await a2.close();
await a0.evaluate(() => { document.querySelector('#glade').style.display = 'none'; window.requestAnimationFrame = () => 0; });
await shot(a0, '06-final-scores');
await a0.click('[data-act=closeend]');
await shot(a0, '07-final-table');
await a0.close();

const back = await A.ctxs[3].newPage();
await back.goto(`${BASE}/?room=${A.code}`);
await back.waitForSelector('#removed:not([hidden])');
assert.match(await back.innerText('#removed'), /you were removed from this game/i);
assert.equal(await back.locator('#game').isHidden(), true);
await shot(back, '08-removed-screen');
await back.click('#removedHome');
await back.waitForSelector('#home:not([hidden])');
assert.equal(new URL(back.url()).pathname, '/');
await shot(back, '09-back-on-landing');
await Promise.all(A.ctxs.map(c => c.close()));

// ---------- table B: the vote is cancelled when the player returns ----------
console.log('table B');
const B = await table('B');
const [b0, b1, b2] = B.pages;
await B.pages[3].close();
await sleep(16500);
await b1.click('.d-stand-row .kickchip');
await b0.waitForSelector('.kickcard');
await shot(b0, '10-vote-before-reconnect');
const watch = page => page.evaluate(() => { window.__toasts = []; new MutationObserver(() => { for (const t of document.querySelectorAll('.toast')) if (!window.__toasts.includes(t.innerText)) window.__toasts.push(t.innerText); }).observe(document.querySelector('#toasts'), { childList: true, subtree: true }); });
await watch(b0); await watch(b2);
const back3 = await B.ctxs[3].newPage();
await back3.goto(`${BASE}/?room=${B.code}`);
await back3.waitForSelector('#game:not([hidden])');
for (const p of [b0, b2]) {
  await p.waitForFunction(() => window.__toasts.some(t => /reconnected/.test(t)), null, { timeout: 15000 });
  console.log('toasts:', JSON.stringify(await p.evaluate(() => window.__toasts)));
}
assert.equal((await info(b0)).box.trim(), '', 'the vote card closes');
assert.deepEqual(await chips(b0), [], 'no button once they are back');
assert.doesNotMatch(await b0.innerText('.d-stand'), /disconnected/i);
await shot(b0, '11-vote-cancelled');
await shot(back3, '12-returned-player-view');
await Promise.all(B.ctxs.map(c => c.close()));
await browser.close();

console.log(problems.length ? `PROBLEMS\n${problems.join('\n')}` : 'no console or page errors');
process.exit(problems.length ? 1 : 0);

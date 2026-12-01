// Browser end-to-end against `wrangler dev` (BASE, default http://127.0.0.1:8991): three real pages with their own
// storage and sockets play a whole game by clicking, one joins from the invite link, one reloads mid-game,
// and every page is checked for fit at 1440x900 or 1280x720 and for console errors.
// PLAYWRIGHT points at an installed playwright package (borrowed, never modified). SHOTS is the screenshot folder.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { choose } from './bot.js';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8991';
const SHOTS = process.env.SHOTS ?? 'shots';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? 'playwright');
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ok = (cond, msg) => { assert.ok(cond, msg); results.push(msg); };

const browser = await chromium.launch();
const errors = [], wire = [];
async function open(name, viewport) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('websocket', (ws) => {
    ws.on('framesent', (f) => { if (String(f.payload).includes('"move"')) wire.push(`${name} sent ${f.payload}`); });
    ws.on('framereceived', (f) => {
      const t = String(f.payload);
      if (t.includes('"type":"error"')) wire.push(`${name} got ${t}`);
      else if (t.startsWith('{"type":"state"')) wire.push(`${name} got seq ${JSON.parse(t).state.seq}`);
    });
    ws.on('close', () => wire.push(`${name} socket closed`));
  });
  return { name, page, viewport };
}
const S = (p) => p.page.evaluate(() => window.__bar?.S ?? null);
const shot = (p, file) => p.page.screenshot({ path: `${SHOTS}/${file}.png` });

async function fits(p, label) {
  const m = await p.page.evaluate(() => {
    const st = document.getElementById('stage').getBoundingClientRect(), k = st.width / 1280;
    const inside = (el) => { const r = el.getBoundingClientRect(); return r.left >= st.left - 1 && r.right <= st.right + 1 && r.top >= st.top - 1 && r.bottom <= st.bottom + 1; };
    const panels = [...document.querySelectorAll('.player')];
    const clipped = panels.flatMap((pl) => [...pl.querySelectorAll('.rslot,.ptoks,.tb')].filter((el) => el.getBoundingClientRect().bottom > pl.getBoundingClientRect().bottom + 1).map(() => pl.dataset.seat));
    return {
      stage: [st.left, st.top, st.right, st.bottom], vw: innerWidth, vh: innerHeight, scale: k,
      scroll: document.scrollingElement.scrollWidth > innerWidth || document.scrollingElement.scrollHeight > innerHeight,
      outside: ['#hdr', '#nobles', '#market', '#bank', '#track', '#players', '#players .player:last-child'].filter((s) => document.querySelector(s) && !inside(document.querySelector(s))),
      clipped,
    };
  });
  ok(m.stage[0] >= -0.5 && m.stage[1] >= -0.5 && m.stage[2] <= m.vw + 0.5 && m.stage[3] <= m.vh + 0.5, `${label}: the table fits ${m.vw}x${m.vh} (scale ${m.scale.toFixed(3)})`);
  ok(!m.scroll, `${label}: no page scroll`);
  ok(!m.outside.length, `${label}: every region sits inside the table ${m.outside.join(',')}`);
  ok(!m.clipped.length, `${label}: no player panel clips its rows`);
}

// Turns a chosen move into the clicks a person would make.
async function play(p, a) {
  const pg = p.page, click = (sel) => pg.locator(sel).first().click();
  if (a.type === 'take') { for (const c of a.colors) await click(`.pile.avail[data-c="${c}"]`); await click('#take'); }
  else if (a.type === 'takeDouble') { await click(`.pile.avail[data-c="${a.color}"]`); await click(`.pile.avail[data-c="${a.color}"]`); await click('#take'); }
  else if (a.type === 'buy') {
    const inHand = await pg.locator(`.player.me .rcard[data-id="${a.cardId}"]`).count();
    const card = inHand ? `.player.me .rcard[data-id="${a.cardId}"]` : `.slot .card[data-id="${a.cardId}"]`;
    await click(card); await click(`${card} button[data-act="buy"]`);
  } else if (a.type === 'reserve' && a.cardId) { await click(`.slot .card[data-id="${a.cardId}"]`); await click(`.card[data-id="${a.cardId}"] button[data-act="reserve"]`); }
  else if (a.type === 'reserve') { await click(`.deck[data-tier="${a.tier}"]`); await click('button[data-act="reserve-deck"]'); }
  else if (a.type === 'returnTokens') { for (const [c, n] of Object.entries(a.tokens)) for (let k = 0; k < n; k++) await click(`.rtok[data-c="${c}"]`); await click('#ret-ok'); }
  else if (a.type === 'chooseNoble') await click(`.dialog .noble.choosable[data-id="${a.nobleId}"]`);
}

const ana = await open('Ana', { width: 1440, height: 900 });
const ben = await open('Ben', { width: 1280, height: 720 });
const cai = await open('Cai', { width: 1440, height: 900 });

await ana.page.goto(BASE + '/');
await ana.page.waitForSelector('#seatForm');
ok(await ana.page.locator('#entryTabs').isVisible(), 'a fresh visit shows the Create and Join tabs');
await ana.page.fill('#nameInput', 'Ana');
await ana.page.click('#seatBtn');
await ana.page.waitForSelector('#lobbyCard .code');
const invite = await ana.page.inputValue('#shareInput');
const code = (await S(ana)).code;
ok(/\?room=[A-Z]{4}$/.test(invite) && ana.page.url().endsWith('?room=' + code), `the address bar and lobby show the invite ${invite}`);
await shot(ana, '01-lobby-1440');

for (const p of [ben, cai]) {
  await p.page.goto(invite);
  await p.page.waitForSelector('#seatForm');
  ok(!(await p.page.locator('#entryTabs').isVisible()), `${p.name}: the invite link hides Create`);
  ok((await p.page.inputValue('#codeInput')) === code && (await p.page.locator('#codeInput').getAttribute('readonly')) !== null, `${p.name}: the invite link fills the locked room code`);
  if (p === ben) await shot(ben, '02-invite-1280');
  await p.page.fill('#nameInput', p.name);
  await p.page.click('#seatBtn');
  await p.page.waitForSelector('#lobbyCard .code');
}
await ana.page.waitForFunction(() => window.__bar.S.players.length === 3 && window.__bar.S.players.every((x) => x.online));
ok((await ben.page.locator('[data-start]').count()) === 0, 'guests have no Start button');
await shot(ana, '03-lobby-full');
await ana.page.click('[data-start]');
for (const p of [ana, ben, cai]) {
  await p.page.waitForFunction(() => window.__bar.S?.phase === 'play' && !window.__bar.busy);
  await p.page.evaluate(() => { window.__bar.speed = 6; });
}
ok(true, 'the host started a 3-player game');
await sleep(1500);
await shot(ana, '04-table-1440');
await shot(ben, '05-table-1280');
await fits(ana, 'Ana 1440x900');
await fits(ben, 'Ben 1280x720');

await ana.page.hover('.slot .card >> nth=0');
await ana.page.waitForSelector('#tip.show h4', { timeout: 3000 }).catch(() => {});
ok(await ana.page.locator('#tip.show h4').isVisible(), 'hovering a drink shows its recipe');
await shot(ana, '06-recipe-hover');
await ana.page.mouse.move(5, 5);

const pages = [ana, ben, cai];
let moves = 0, reloaded = false, nudged = false, stalls = 0;
const seen = new Set();
while (true) {
  const states = await Promise.all(pages.map(S));
  if (states[0].phase === 'over') break;
  const i = states.findIndex((s) => s.phase === 'play' && s.game.current === s.you);
  if (i < 0) { await sleep(100); continue; }
  const p = pages[i], s = states[i];
  await p.page.waitForFunction(() => !window.__bar.busy);
  const fresh = await S(p);
  if (fresh.seq !== s.seq) continue;
  if (!nudged && moves > 3) {
    const other = pages[(i + 1) % 3];
    await other.page.click('.player.active [data-nudge]');
    await p.page.waitForSelector('#toasts .toast');
    ok(true, `${other.name} nudged ${p.name}: a bottom-right notice appeared`);
    nudged = true;
  }
  const a = choose(fresh, Math.random, 0.12);
  assert.ok(a, 'the current seat has a move');
  await play(p, a);
  try { await p.page.waitForFunction((seq) => window.__bar.S.seq > seq, fresh.seq, { timeout: 12000 }); }
  catch {
    // The client reopens a silent socket after 5 s; a person would then click again, so the loop retries the turn.
    if (++stalls <= 3) { wire.push(`${p.name} stalled on ${JSON.stringify(a)}; retrying`); continue; }
    await shot(p, 'stuck'); throw Error(`${p.name} could not play ${JSON.stringify(a)} (busy ${await p.page.evaluate(() => window.__bar.busy)}): ${await p.page.locator('#prompt').textContent()} ${errors.join(' | ')}\nseqs ${JSON.stringify(await Promise.all(pages.map(async (q) => (await S(q)).seq)))} from ${fresh.seq}\n${wire.slice(-14).join('\n')}`); }
  seen.add(a.type);
  moves++;
  if (a.type === 'returnTokens' && !seen.has('shot-return')) seen.add('shot-return');
  if (!reloaded && moves === 15) {
    const before = await S(ben);
    await ben.page.reload();
    await ben.page.waitForFunction(() => window.__bar?.S?.phase === 'play');
    await ben.page.evaluate(() => { window.__bar.speed = 6; });
    const after = await S(ben);
    ok(after.you === before.you && after.seq >= before.seq && (await ben.page.locator('#game').isVisible()), 'Ben reloaded mid-game and resumed his seat');
    await sleep(800);
    await shot(ben, '07-after-reload-1280');
    reloaded = true;
  }
  if (moves === 40) { await sleep(1500); await shot(cai, '08-midgame-1440'); await fits(cai, 'Cai mid-game'); }
  assert.ok(moves < 400, 'the game ends');
}
ok(reloaded, 'reload was exercised');
ok(seen.has('buy') && seen.has('take'), `moves were made by clicking: ${[...seen].join(', ')}`);
for (const p of pages) await p.page.waitForSelector('.dialog.end .dbox h2');
const head = await ana.page.locator('.dialog.end .big').textContent();
ok(/win/.test(head), `the end screen names the winner: "${head}"`);
ok(await ana.page.evaluate(() => document.querySelectorAll('.dialog.end li').length === 3), 'the end screen ranks all three players');
await sleep(300);
await shot(ana, '09-end-1440');
await shot(ben, '10-end-1280');
await ben.page.click('#cheerBtn');
await ana.page.waitForSelector('#cheerBtn .celebrate-count');
ok(await ana.page.evaluate(() => !!document.querySelector('.celebrate-layer')), 'Congratulate drops confetti on every screen');
ok((await ben.page.locator('#rematch').count()) === 0, 'only the host can pour another round');
await ana.page.click('#rematch');
for (const p of pages) await p.page.waitForFunction(() => window.__bar.S.phase === 'play' && window.__bar.S.games === 2);
ok(true, 'rematch deals a new game for all three');
await sleep(1200);
await shot(cai, '11-rematch');

ok(errors.length === 0, `no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
console.log(results.map((r) => 'ok ' + r).join('\n'));
console.log(`moves clicked: ${moves}, stalled turns retried: ${stalls}`);
if (stalls) console.log(wire.filter((w) => w.includes('stalled')).join('\n'));
await browser.close();

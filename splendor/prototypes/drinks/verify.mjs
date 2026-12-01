// Run from the splendor folder: node prototypes/drinks/verify.mjs
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '../../../wits-and-wagers/node_modules/playwright/index.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)).replace(/[\\/]+$/, '');
const here = fileURLToPath(new URL('./', import.meta.url)).replace(/[\\/]+$/, '');
const mime = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', css: 'text/css', png: 'image/png' };
const read = async f => { for (let i = 0; i < 6; i++) { try { return await fs.promises.readFile(f); } catch (e) { if (e.code === 'ENOENT') throw e; await new Promise(r => setTimeout(r, 40)); } } throw new Error('read failed'); };
const server = http.createServer(async (q, r) => {
  let u = decodeURIComponent(q.url.split('?')[0]); if (u.endsWith('/')) u += 'index.html';
  try { const d = await read(root + u); r.writeHead(200, { 'content-type': mime[u.split('.').pop()] ?? 'application/octet-stream' }); r.end(d); } catch { r.writeHead(404); r.end('nf'); }
});
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}/prototypes/drinks/`;

const cards = JSON.parse(fs.readFileSync(root + '/data/cards.json', 'utf8'));
const nobles = JSON.parse(fs.readFileSync(root + '/data/nobles-full.json', 'utf8'));
const theme = JSON.parse(fs.readFileSync(here + '/cards.theme.json', 'utf8'));
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const COLORS = ['black', 'white', 'red', 'blue', 'green'];

const browser = await chromium.launch();
const errors = [];
const hook = p => { p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); p.on('pageerror', e => errors.push('pageerror ' + e.message)); };
const ready = p => p.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth > 0), null, { timeout: 30000 });

// ---- sheet: every card and noble ----
{
  const p = await browser.newPage({ viewport: { width: 1530, height: 900 } }); hook(p);
  await p.goto(base + 'sheet.html', { waitUntil: 'networkidle' });
  await p.waitForSelector('body[data-ready="1"]'); await ready(p);
  const shown = await p.$$eval('.card[data-id]', els => els.map(e => ({
    id: e.dataset.id, tier: +e.dataset.tier, pts: Number(e.querySelector('.pts').textContent || 0), bonus: e.querySelector('.bonus').dataset.c, name: e.querySelector('.nm').textContent,
    art: e.querySelector('.art img').getAttribute('src'), cost: Object.fromEntries([...e.querySelectorAll('.cost .chip')].map(c => [c.dataset.c, Number(c.querySelector('b').textContent)])),
  })));
  ok(shown.length === 90, `90 cards rendered (${shown.length})`);
  let bad = 0;
  for (const c of cards) {
    const s = shown.find(x => x.id === c.id);
    const want = Object.fromEntries(COLORS.filter(k => c.cost[k] > 0).map(k => [k, c.cost[k]]));
    if (!s || s.pts !== c.points || s.bonus !== c.bonus || s.tier !== c.tier || JSON.stringify(Object.entries(s.cost).sort()) !== JSON.stringify(Object.entries(want).sort())) { bad++; console.log('mismatch', c.id, s); }
  }
  ok(bad === 0, 'points, bonus, tier and cost on all 90 cards match data/cards.json');
  ok([1, 2, 3].map(t => shown.filter(s => s.tier === t).length).join() === '40,30,20', 'tier counts 40/30/20');
  ok(new Set(shown.map(s => s.name)).size === 90, '90 distinct drink names');
  ok(new Set(shown.map(s => s.art)).size === 90, '90 distinct art files');
  const svgs = new Set(cards.map(c => fs.readFileSync(here + '/' + theme[c.id].art, 'utf8')));
  ok(svgs.size === 90, '90 distinct SVG illustrations on disk');
  const bonusKey = shown.every(s => theme[s.id].shares[s.bonus] > 0);
  ok(bonusKey, 'every drink recipe contains its base spirit');
  let proportional = 0;
  for (const c of cards) {
    const t = theme[c.id], cost = COLORS.filter(k => c.cost[k] > 0);
    if (cost.every(k => t.shares[k] > 0)) proportional++;
  }
  ok(proportional === 90, 'every drink recipe contains every cost spirit');
  const dbad = cards.filter(c => { const t = theme[c.id], b = c.bonus, tgt = {}; let sum = 0; for (const k of COLORS) if (c.cost[k] > 0) { tgt[k] = c.cost[k]; sum += c.cost[k]; } if (!tgt[b]) tgt[b] = Math.max(1, Math.round(sum * .25)); const tt = Object.values(tgt).reduce((a, v) => a + v, 0); return Object.keys(tgt).some(k => Math.abs((t.shares[k] ?? 0) / 100 - tgt[k] / tt) > 0.16); });
  ok(dbad.length === 0, `recipe spirit shares follow the cost counts within 16 points (${dbad.length} off)`);
  const sn = await p.$$eval('.noble[data-id]', els => els.map(e => ({ id: e.dataset.id, pts: Number(e.querySelector('.npts').textContent), req: Object.fromEntries([...e.querySelectorAll('.req .chip')].map(c => [c.dataset.c, Number(c.querySelector('b').textContent)])), name: e.querySelector('.nn').textContent })));
  ok(sn.length === 10, '10 patrons rendered');
  let nbad = 0;
  for (const n of nobles) {
    const s = sn.find(x => x.id === n.id), want = Object.fromEntries(COLORS.filter(k => n.requirement[k] > 0).map(k => [k, n.requirement[k]]));
    if (!s || s.pts !== n.points || JSON.stringify(Object.entries(s.req).sort()) !== JSON.stringify(Object.entries(want).sort())) { nbad++; console.log('noble mismatch', n.id, s); }
  }
  ok(nbad === 0, 'patron requirements and points match nobles-full.json');
  const colorsDistinct = await p.$$eval('.spirit-key .coin', els => new Set(els.map(e => getComputedStyle(e).getPropertyValue('--c').trim())).size);
  ok(colorsDistinct === 6, 'six distinct spirit colours');
  await p.screenshot({ path: here + '/shots/cards.png', fullPage: true });
  await p.close();
}

// ---- table at both sizes, click path ----
async function layoutCheck(p, label) {
  const r = await p.evaluate(() => {
    const st = document.getElementById('stage').getBoundingClientRect();
    const bad = [];
    for (const e of document.querySelectorAll('#stage *')) {
      if (e.closest('#fxlayer,#dialog,#fxc')) continue;
      const b = e.getBoundingClientRect(); if (!b.width || !b.height) continue;
      if (b.left < st.left - 1 || b.right > st.right + 1 || b.top < st.top - 1 || b.bottom > st.bottom + 1) bad.push(e.className + ':' + e.tagName);
    }
    const de = document.documentElement;
    return { scrollX: de.scrollWidth > innerWidth, scrollY: de.scrollHeight > innerHeight, bad: bad.slice(0, 5), stage: [st.left, st.top, st.right, st.bottom], vw: innerWidth, vh: innerHeight, overflowing: [...document.querySelectorAll('.card,.noble .ninfo,.player,.deck,.pile')].filter(e => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2).map(e => e.className).slice(0, 5) };
  });
  ok(!r.scrollX && !r.scrollY, `${label}: no page scroll`);
  ok(r.stage[0] >= -0.5 && r.stage[1] >= -0.5 && r.stage[2] <= r.vw + 0.5 && r.stage[3] <= r.vh + 0.5, `${label}: stage inside viewport`);
  ok(r.bad.length === 0, `${label}: nothing outside the stage ${r.bad.join(',')}`);
  ok(r.overflowing.length === 0, `${label}: no clipped card, noble, panel or pile ${r.overflowing.join(',')}`);
}
const waitHuman = (p, t = 60000) => p.waitForFunction(() => { const g = window.__game; return g && g.state.currentPlayer === 'you' && !g.ui.busy && g.state.phase !== 'finished'; }, null, { timeout: t });

{
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }); hook(p);
  await p.goto(base + 'index.html?seed=11&speed=8', { waitUntil: 'networkidle' }); await ready(p); await waitHuman(p);
  const init = await p.evaluate(() => { const s = window.__game.state; return { market: [1, 2, 3].map(t => s.market[t].filter(Boolean).length), decks: [1, 2, 3].map(t => s.decks[t].length), bank: s.bank, nobles: s.nobles.length }; });
  ok(init.market.join() === '4,4,4' && init.decks.join() === '36,26,16', 'initial market 4x3 and decks 36/26/16');
  ok(init.bank.black === 5 && init.bank.gold === 5 && init.nobles === 4, 'bank 5 each plus 5 gold, 4 patrons for 3 players');
  ok(await p.locator('.pile').count() === 6 && await p.locator('#nobles .noble').count() === 4 && await p.locator('#market .card').count() === 12, 'DOM shows 6 piles, 4 patrons, 12 market drinks');
  await layoutCheck(p, '1440x900');
  const take = async cs => {
    for (const c of cs) await p.click(`.pile[data-c="${c}"]`);
    await p.click('#take'); await p.waitForTimeout(100);
  };
  await take(['black', 'white', 'red']);
  await waitHuman(p);
  let me = await p.evaluate(() => window.__game.state.players[0].tokens);
  ok(me.black === 1 && me.white === 1 && me.red === 1, 'click path: took three different spirits');
  await take(['blue', 'green', 'white']); await waitHuman(p);
  const first = await p.evaluate(() => window.__game.state.market[1].find(Boolean));
  await p.click(`.slot .card[data-id="${first}"]`);
  await p.click('.slot .card.sel button[data-act="reserve"]');
  await waitHuman(p);
  const res = await p.evaluate(() => window.__game.state.players[0]);
  ok(res.reserved.includes(first) && res.tokens.gold === 1, 'click path: reserved a drink and gained bitters');
  await p.hover('.player.me .rcard'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => document.getElementById('tip').classList.contains('show') && document.querySelectorAll('#tip li').length >= 2), 'hover tooltip shows the recipe');
  await p.screenshot({ path: here + '/shots/hover.png' });
  // push past ten tokens to hit the return dialog
  let dialog = false;
  for (let i = 0; i < 8 && !dialog; i++) {
    const colors = await p.evaluate(() => { const s = window.__game.state; return ['black', 'white', 'red', 'blue', 'green'].filter(c => s.bank[c] > 0); });
    if (colors.length >= 3) { for (const c of colors.slice(0, 3)) await p.click(`.pile[data-c="${c}"]`); await p.click('#take'); }
    else { await p.click(`.pile[data-c="${colors[0]}"]`); await p.click('#take'); }
    await p.waitForTimeout(500);
    dialog = await p.locator('#dialog.show .rtok').count() > 0;
    if (!dialog) await waitHuman(p);
  }
  ok(dialog, 'click path: return-tokens dialog appeared over ten tokens');
  if (dialog) {
    const need = await p.evaluate(() => Object.values(window.__game.state.players[0].tokens).reduce((a, b) => a + b, 0) - 10);
    for (let i = 0; i < need; i++) await p.locator('.rtok').first().click();
    await p.click('#ret-ok'); await waitHuman(p);
    const total = await p.evaluate(() => Object.values(window.__game.state.players[0].tokens).reduce((a, b) => a + b, 0));
    ok(total === 10, 'returned tokens down to ten');
  }
  // buy a drink when affordable by forcing legality through a seeded state is not possible; check the buy button path once it is
  let bought = false;
  for (let i = 0; i < 30 && !bought; i++) {
    await waitHuman(p);
    const buyable = await p.evaluate(() => window.__game.ui.legal.find(a => a.type === 'buy')?.cardId ?? null);
    if (buyable) {
      await p.click(`.slot .card[data-id="${buyable}"], .rcard[data-id="${buyable}"]`);
      await p.click('button[data-act="buy"]:not([disabled])'); bought = true; await waitHuman(p);
      const owns = await p.evaluate(id => window.__game.state.players[0].purchased.includes(id), buyable);
      ok(owns, 'click path: bought a drink and it joined the tableau');
      break;
    }
    const colors = await p.evaluate(() => { const s = window.__game.state; return ['black', 'white', 'red', 'blue', 'green'].filter(c => s.bank[c] > 0); });
    const tokTotal = await p.evaluate(() => Object.values(window.__game.state.players[0].tokens).reduce((a, b) => a + b, 0));
    if (tokTotal > 7) { await p.evaluate(() => window.__game.setAuto(true)); await p.waitForTimeout(3000); await p.evaluate(() => window.__game.setAuto(false)); continue; }
    for (const c of colors.slice(0, Math.min(3, colors.length))) await p.click(`.pile[data-c="${c}"]`);
    await p.click('#take'); await p.waitForTimeout(300);
    if (await p.locator('#dialog.show .rtok').count()) { const need = await p.evaluate(() => Object.values(window.__game.state.players[0].tokens).reduce((a, b) => a + b, 0) - 10); for (let k = 0; k < need; k++) await p.locator('.rtok').first().click(); await p.click('#ret-ok'); }
  }
  ok(bought, 'a buy became legal and was played');
  await waitHuman(p);
  await p.mouse.move(5, 5); await p.waitForTimeout(300);
  await p.screenshot({ path: here + '/shots/table.png' });
  await p.close();
}
{
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } }); hook(p);
  await p.goto(base + 'index.html?seed=4&speed=8', { waitUntil: 'networkidle' }); await ready(p); await waitHuman(p);
  await layoutCheck(p, '1280x720');
  await p.screenshot({ path: here + '/shots/table-1280.png' });
  await p.close();
}

// ---- auto-play to a winner ----
for (const seed of [3, 77]) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }); hook(p);
  await p.goto(base + `index.html?seed=${seed}&auto=1&speed=8`, { waitUntil: 'networkidle' });
  await p.waitForFunction(() => window.__game?.state.phase === 'finished', null, { timeout: 280000 });
  const r = await p.evaluate(() => ({ r: window.__game.state.result, turns: window.__game.state.turn, nobles: window.__game.state.players.map(q => q.nobles.length) }));
  ok(r.r && r.r.winners.length >= 1 && r.r.standings[0].points >= 15, `auto-play seed ${seed} finished in ${r.turns} turns, winner ${r.r.winners.join('+')} with ${r.r.standings[0].points} points, nobles ${r.nobles.join('/')}`);
  ok(await p.locator('#dialog.show.end').count() === 1, `seed ${seed}: end screen shown`);
  if (seed === 3) await p.screenshot({ path: here + '/shots/end.png' });
  await p.close();
}

ok(errors.length === 0, `no console errors (${errors.slice(0, 3).join(' | ')})`);
await browser.close(); server.close();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);

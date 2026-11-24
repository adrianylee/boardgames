// Plays whole games through the real UI: one headless Chromium context per seat against `wrangler dev`.
// node tools/e2e.mjs <players> [fortune] [monuments] [WxH] [normal]
import { chromium } from 'file:///C:/Users/adria/pw-tmp/node_modules/playwright-core/index.mjs';
import { mkdirSync } from 'node:fs';
import { CARDS } from '../public/cards.js';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE ?? 'http://127.0.0.1:8941';
const args = process.argv.slice(2);
const N = +args[0] || 2, fortune = args.includes('fortune'), monuments = args.includes('monuments'), normal = args.includes('normal');
const [W, H] = (args.find(a => /^\d+x\d+$/.test(a)) ?? '1440x900').split('x').map(Number);
const tag = `${N}p${fortune ? '-fortune' : ''}${monuments ? '-monuments' : ''}-${W}x${H}`;
const shotDir = resolve(here, '..', 'shots');
mkdirSync(shotDir, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rnd = (() => { let a = 12345 + N; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
const orient = card => {
  const seen = new Map();
  for (const flip of [false, true]) for (let t = 0; t < 4; t++) {
    let cs = card.cells.map(c => ({ ...c }));
    if (flip) cs = cs.map(c => ({ r: c.r, c: -c.c, res: c.res }));
    for (let i = 0; i < t; i++) cs = cs.map(c => ({ r: c.c, c: -c.r, res: c.res }));
    const mr = Math.min(...cs.map(c => c.r)), mc = Math.min(...cs.map(c => c.c));
    cs = cs.map(c => ({ r: c.r - mr, c: c.c - mc, res: c.res })).sort((a, b) => a.r - b.r || a.c - b.c);
    seen.set(JSON.stringify(cs), cs);
  }
  return [...seen.values()];
};
const potential = (grid, supply) => {
  let total = 0;
  for (const id of supply) for (const cs of orient(CARDS[id])) {
    const h = Math.max(...cs.map(c => c.r)) + 1, w = Math.max(...cs.map(c => c.c)) + 1;
    for (let dr = 0; dr + h <= 4; dr++) for (let dc = 0; dc + w <= 4; dc++) {
      let m = 0, ok = true;
      for (const n of cs) { const cell = grid[dr + n.r][dc + n.c]; if (!cell) continue; if (cell.cube === n.res || cell.building === 'trading_post') m++; else { ok = false; break; } }
      if (ok && m) total += (m / cs.length) ** 2 * (id === 'cottage' ? 0.8 : 1.2);
    }
  }
  return total;
};
const pick = list => list[Math.floor(rnd() * list.length)];

const problems = [], seen = new Set(), stats = { places: 0, builds: 0, undos: 0, coin: 0, factory: 0, warehouse: 0, keeps: 0, guild: 0, generic: 0, towns: 0 };
const report = (m) => { if (!problems.includes(m)) { problems.push(m); console.log('PROBLEM', m); } };

const browser = await chromium.launch({ executablePath: 'C:/Users/adria/AppData/Local/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-win64/chrome-headless-shell.exe', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pages = [];
for (let i = 0; i < N; i++) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, reducedMotion: normal ? 'no-preference' : 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
  await ctx.addInitScript((v) => localStorage.setItem('tiny-towns-lite', v), i === 0 ? '1' : '2');
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') report(`console error p${i}: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', e => report(`page error p${i}: ${e.message.slice(0, 200)}`));
  pages.push(page);
}
const shot = async (i, name) => { try { await pages[i].screenshot({ path: resolve(shotDir, `${tag}-${name}.png`), timeout: 120000 }); console.log('shot', name); } catch (e) { console.log('shot failed', name); } };

// ---------- lobby ----------
const names = ['Bramble', 'Thistle', 'Pip', 'Moss', 'Fern', 'Clover'];
await pages[0].goto(BASE + '/');
await pages[0].fill('#nameInput', names[0]);
await pages[0].click('#entryBtn');
await pages[0].waitForSelector('#lobby:not([hidden])');
const code = await pages[0].textContent('#lobbyCode');
console.log('room', code);
for (let i = 1; i < N; i++) {
  await pages[i].goto(`${BASE}/?room=${code}`);
  await pages[i].fill('#nameInput', names[i]);
  await pages[i].click('#entryBtn');
  await pages[i].waitForSelector('#lobby:not([hidden])');
}
await pages[0].waitForFunction(n => document.querySelectorAll('#lobbyPlayers li:not(.empty)').length === n, N);
if (fortune) await pages[0].check('[data-opt=fortune]');
if (monuments) await pages[0].check('[data-opt=monuments]');
await sleep(400);
const note = await pages[0].textContent('#lobbyNote');
console.log('lobby note:', note);
await shot(0, 'lobby');
const guestLocked = N > 1 ? await pages[1].locator('[data-opt=fortune]').isDisabled() : true;
if (!guestLocked) report('guest can edit house rules');
if (await pages[0].locator('#startBtn').isDisabled()) { console.log('START DISABLED:', note); await browser.close(); process.exit(2); }
await pages[0].click('#startBtn');
for (const [i, p] of pages.entries()) await p.waitForSelector('#game:not([hidden])', { timeout: 45000 }).catch(async () => { console.log('NO GAME on', i, await p.evaluate(() => document.body.dataset.screen + ' ' + JSON.stringify(window.__tt.S?.phase) + ' ' + document.querySelector('#modalCard')?.innerText)); });

// ---------- layout check ----------
async function layout(i, label) {
  const bad = await pages[i].evaluate(() => {
    const out = [], de = document.documentElement;
    if (de.scrollHeight > innerHeight + 1 || de.scrollWidth > innerWidth + 1) out.push(`page scrolls ${de.scrollWidth}x${de.scrollHeight}`);
    for (const sel of ['.tt-actions', '.d-stand', '.d-towns', '.tt-log', '.d-charter', '.tt-head', '.tt-side']) {
      const el = document.querySelector(sel); if (!el) continue;
      const r = el.getBoundingClientRect();
      if (el.scrollHeight > el.clientHeight + 1 && !el.matches('.tt-log, .d-charter')) out.push(`${sel} content ${el.scrollHeight} > ${el.clientHeight}`);
      if (r.bottom > innerHeight + 1 || r.right > innerWidth + 1) out.push(`${sel} off screen`);
    }
    const act = document.querySelector('.tt-actions');
    if (act) { const r = act.getBoundingClientRect(); for (const c of act.querySelectorAll('button')) { const b = c.getBoundingClientRect(); if (b.bottom > r.bottom + 1 || b.top < r.top - 1) out.push(`button clipped: ${c.textContent.trim().slice(0, 20)}`); } }
    const side = document.querySelector('.tt-side').getBoundingClientRect(), gz = document.querySelector('.tt-log').getBoundingClientRect(), st = document.querySelector('.d-stand').getBoundingClientRect();
    out.push(`INFO gazette h=${Math.round(gz.height)} stand h=${Math.round(st.height)} actions h=${Math.round(document.querySelector('.tt-actions').getBoundingClientRect().height)} towns h=${Math.round(document.querySelector('.d-towns').getBoundingClientRect().height)}`);
    return out;
  });
  for (const b of bad) { if (b.startsWith('INFO')) { if (!seen.has('i' + label)) { seen.add('i' + label); console.log(label, b); } } else report(`layout ${label} p${i}: ${b}`); }
}

// ---------- one bot step through the real UI ----------
const read = p => p.evaluate(() => {
  const t = window.__tt, S = t.S;
  if (!S?.game) return null;
  const g = S.game, me = g.players[S.youId], f = t.flow();
  return { phase: g.phase, step: me.step, status: me.status, coins: me.coins, round: g.round, mine: S.waiting.includes(S.youId), pending: !!t.pending, ended: g.phase === 'ended', viewing: t.glade.viewing === S.youId, flying: t.glade.flying,
    types: [...new Set(S.legal.map(a => a.type))], builds: [...new Set(S.legal.filter(a => a.type === 'build').map(a => a.building))], vias: [...new Set(S.legal.filter(a => a.type === 'place').map(a => a.via ?? 'normal'))],
    flow: f && { kind: f.kind, stage: f.stage, cells: f.cells ? [...f.cells] : [], options: f.options ?? null, route: f.route, routes: f.routes ?? null }, names: S.players.map(p => p.name), mb: g.masterBuilder === S.youId, guildLeft: me.guildLeft, grid: me.grid, named: g.named, supply: g.supply };
});
const tileClick = async (p, r, c) => { const xy = await p.evaluate(([r, c]) => window.__tt.glade.tileXY(r, c), [r, c]); await p.mouse.click(xy.x, xy.y); };
const cornerClicks = [];

const ck = (p, sel) => p.click(sel, { force: true, timeout: 20000 });
async function step(i, state) {
  const p = pages[i], s = await read(p);
  if (!s) return false;
  const lk = JSON.stringify([s.phase, s.step, s.mine, s.pending, s.viewing, s.flying, s.flow?.stage, s.flow?.route]);
  if (state.lk !== lk) { state.lk = lk; console.log('bot', i, lk, Math.round((Date.now() - t0) / 1000) + 's'); }
  if (s.ended) return true;
  if (i === 0 && s.round !== state.round) { state.round = s.round; console.log('round', s.round, s.phase, Math.round((Date.now() - t0) / 1000) + 's'); }
  const key = `${s.phase}/${s.step}/${s.flow?.stage}`;
  if (i === 0 && !seen.has(key)) { seen.add(key); await layout(0, key); }
  if (!s.mine) return false;
  if (s.flying) return false;
  if (!s.viewing) { await ck(p, '.d-town.mine'); stats.towns++; await sleep(normal ? 1300 : 200); return false; }
  if (s.pending) {
    if (i === 0 && !seen.has('confirmshot')) { seen.add('confirmshot'); await shot(0, 'confirm'); }
    if (rnd() < 0.2 && !state.undid) { state.undid = true; await p.keyboard.press('Escape'); stats.undos++; return false; }
    state.undid = false;
    const before = s.phase;
    if (rnd() < 0.5) await ck(p, '[data-act=confirm]'); else await p.keyboard.press('Enter');
    await sleep(120);
    return false;
  }
  const generic = s.types.filter(t => !['keepMonument', 'name', 'place', 'build', 'done', 'finishTown', 'guildReplace', 'guildSkip'].includes(t));
  if (generic.length) { stats.generic++; await ck(p, '.tt-generic .d-btn'); return false; }
  if (s.phase === 'setup') { stats.keeps++; if (i === 0 && !seen.has('monshot')) { seen.add('monshot'); await shot(0, 'monument-choice'); } await ck(p, '.mon-card >> nth=' + Math.floor(rnd() * 2)); return false; }
  if (s.phase === 'name') {
    if (i === 0 && !seen.has('nameshot')) { seen.add('nameshot'); await shot(0, 'naming'); }
    await ck(p, `.tt-name[data-val=${pick(['wood', 'wheat', 'brick', 'glass', 'stone'])}]`); return false;
  }
  const f = s.flow;
  if (!f) return false;
  if (f.kind === 'place') {
    if (f.routes && f.routes.length > 1 && f.route === 'normal' && rnd() < 0.45) {
      const alt = pick(f.routes.filter(r => r !== 'normal'));
      await ck(p, `[data-act=route][data-route=${alt}]`); stats[alt] = (stats[alt] ?? 0) + 1; return false;
    }
    if (f.stage === 'cell') {
      if (s.round === 2 && i === 0 && !seen.has('cornerclicks')) {
        seen.add('cornerclicks');
        for (const [r, c] of [[0, 0], [0, 3], [3, 0], [3, 3]].filter(([r, c]) => f.cells.includes(`${r},${c}`))) {
          await tileClick(p, r, c); await sleep(150);
          const geo = await p.evaluate(() => { const b = document.querySelector('.d-confirm').getBoundingClientRect(), h = document.querySelector('#stage').getBoundingClientRect(); return { b: [b.left, b.top, b.right, b.bottom].map(Math.round), h: [h.left, h.top, h.right, h.bottom].map(Math.round), vis: !document.querySelector('.d-confirm').hidden }; });
          const inside = geo.b[0] >= geo.h[0] && geo.b[1] >= geo.h[1] && geo.b[2] <= geo.h[2] && geo.b[3] <= geo.h[3];
          console.log('corner', r, c, JSON.stringify(geo), inside ? 'inside' : 'OUTSIDE');
          if (!inside || !geo.vis) report(`confirm bar outside stage for corner ${r},${c}`);
          await shot(0, `confirm-corner-${r}${c}`);
          await p.keyboard.press('Escape'); await sleep(100);
        }
        return false;
      }
      let best = null, bestScore = -1;
      for (const k of f.cells) { const [r, c] = k.split(',').map(Number); const grid = s.grid.map(row => row.slice()); grid[r][c] = { cube: s.named ?? 'wood' }; const sc = potential(grid, s.supply) + rnd() * 0.3; if (sc > bestScore) { bestScore = sc; best = [r, c]; } }
      const [r, c] = best ?? pick(f.cells).split(',').map(Number);
      await tileClick(p, r, c); stats.places++; await sleep(60); return false;
    }
    if (f.options) {
      const o = pick(f.options);
      await ck(p, `.tt-actions [data-act=sel][data-val="${o}"]`); return false;
    }
    return false;
  }
  if (f.kind === 'build') {
    if (f.stage === 'pick') {
      if (s.builds.length && rnd() < 0.9) { const b = s.builds.find(x => CARDS[x].monument) ?? pick(s.builds); await ck(p, `.tt-card[data-b="${b}"]`); stats.builds++; return false; }
      await ck(p, '[data-act=done]'); stats.rounds = (stats.rounds ?? 0) + 1; return false;
    }
    if (f.stage === 'cells' || f.stage === 'at') { const [r, c] = pick(f.cells).split(',').map(Number); await tileClick(p, r, c); return false; }
    if (f.stage === 'choose') { await ck(p, `.tt-actions [data-act=pickchoose][data-val="${pick(f.options)}"]`); return false; }
    return false;
  }
  if (f.kind === 'guild') {
    stats.guild++;
    if (rnd() < 0.15) { await ck(p, '[data-act=guildskip]'); return false; }
    if (f.stage === 'cell') { const [r, c] = pick(f.cells).split(',').map(Number); await tileClick(p, r, c); return false; }
    if (f.stage === 'building') { await ck(p, `.guild-chip[data-b="${pick(f.options)}"]`); return false; }
    if (f.stage === 'choose') { await ck(p, `.tt-actions [data-act=gsel][data-val="${pick(f.options)}"]`); return false; }
  }
  if (f.kind === 'grove') {
    stats.grove = (stats.grove ?? 0) + 1;
    if (f.stage === 'cell') { const [r, c] = pick(f.cells).split(',').map(Number); await tileClick(p, r, c); return false; }
    if (f.stage === 'building') { await ck(p, `.guild-chip[data-b="${pick(f.options)}"]`); return false; }
    if (f.stage === 'choose') { await ck(p, `.tt-actions [data-act=gsel][data-val="${pick(f.options)}"]`); return false; }
  }
  return false;
}

// ---------- run ----------
const states = pages.map(() => ({}));
const t0 = Date.now();
let viewedOther = false;
async function bot(i) {
  while (Date.now() - t0 < (+process.env.MAXMIN || 25) * 60 * 1000) {
    try {
      const done = await step(i, states[i]);
      if (done) return;
      if (i === 0 && !viewedOther && N > 1) {
        const s = await read(pages[0]);
        if (s?.round >= 3 && s.phase === 'turns') {
          viewedOther = true;
          await ck(pages[0], '.d-town:not(.mine) >> nth=0'); stats.towns++;
          await sleep(normal ? 1500 : 300); await shot(0, 'viewing-other');
          await ck(pages[0], '.d-town.mine'); await sleep(normal ? 1500 : 300);
        }
      }
    } catch (e) { if (!/Target closed/.test(e.message)) report(`bot ${i}: ${e.message.split('\n').slice(0, 4).join(' / ')}`); await sleep(200); }
    await sleep(60);
  }
  report(`bot ${i} timed out`);
}
await Promise.all(pages.map((_, i) => bot(i)));
console.log('game over after', Math.round((Date.now() - t0) / 1000), 's');
await sleep(1200);
await shot(0, 'end');
await layout(0, 'end');
const tally = await pages[0].evaluate(() => document.querySelector('.tt-modal')?.innerText?.slice(0, 400));
console.log('tally:', tally?.replace(/\n+/g, ' | '));
if (N > 1) { await pages[0].click('[data-act=closeend]'); await sleep(200); await shot(0, 'end-towns'); }
console.log('stats', JSON.stringify(stats));
console.log(problems.length ? `PROBLEMS: ${problems.length}` : 'NO PROBLEMS');
await browser.close();
process.exit(problems.length ? 1 : 0);

/* End-to-end check against a running `wrangler dev`: one browser seat plus two seats joined through the API on their
   own sockets, played to final scoring. Checks layout at 1440x900 and 1280x720, console errors, the invite link,
   a nudge, a dropped socket reconnecting, a reload resuming, and the win screen. A second short run fills seats with bots.
   Usage: node tools/play-check.mjs [base-url]   (needs PLAYWRIGHT_DIR pointing at a node_modules with playwright) */
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pwDir = process.env.PLAYWRIGHT_DIR ?? '//wsl.localhost/ubuntu/home/adria/boardgames/board-games/wits-and-wagers/node_modules';
const { chromium } = require(pwDir + '/playwright');
const BASE = process.argv[2] ?? 'http://127.0.0.1:8791';
const SHOTS = new URL('../prototypes/live-shots/', import.meta.url);
fs.mkdirSync(SHOTS, { recursive: true });
const fsPath = (url) => (url.host ? '//' + url.host : '') + decodeURIComponent(url.pathname).replace(/^\/([A-Za-z]:)/, '$1');
const shot = (page, name) => page.screenshot({ path: fsPath(new URL(name + '.png', SHOTS)) });
const out = { errors: [], checks: {} };
const check = (name, ok, detail) => { out.checks[name] = ok ? 'ok' : `FAIL ${detail ?? ''}`; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Prefer building, then the Cathedral, then anything, so a scripted seat finishes the game. */
function choose(f, rnd) {
  if (f.discard) { const me = f.view.players.find((p) => p.id === f.me); return { type: 'discard', cardIds: me.hand.slice(0, f.discard) }; }
  const L = f.legal; if (!L.length) return null;
  const build = L.filter((v) => v.cmd.mode === 'build'), cath = L.filter((v) => v.cathedral), hire = L.filter((v) => v.cmd.mode === 'hire' && v.loc === 'workshop');
  const pool = build.length ? build : cath.length && rnd() < 0.5 ? cath : hire.length && rnd() < 0.3 ? hire : L.filter((v) => !v.weak);
  return (pool.length ? pool : L)[Math.floor(rnd() * (pool.length || L.length))].cmd;
}
function rng(seed) { let x = seed; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; }

async function post(path, body) { const r = await fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); }
function socketSeat(code, token, seed) {
  const rnd = rng(seed), seat = { state: null, acted: 0, errors: [] };
  const ws = new WebSocket(`${BASE.replace('http', 'ws')}/api/${code}/socket?token=${encodeURIComponent(token)}`);
  let lastSeq = -1;
  ws.onmessage = (e) => {
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.type === 'error') { seat.errors.push(m.message); return; }
    seat.state = m.state; const f = m.state.game;
    if (f && f.mine && f.seq !== lastSeq && !seat.paused) { lastSeq = f.seq; const cmd = choose(f, rnd); if (cmd) setTimeout(() => { ws.send(JSON.stringify({ type: 'act', cmd })); seat.acted++; }, 60); }
  };
  seat.ws = ws; seat.send = (a) => ws.send(JSON.stringify(a));
  return new Promise((res) => { ws.onopen = () => res(seat); });
}

const layout = (page) => page.evaluate(() => {
  const vw = innerWidth, vh = innerHeight, de = document.documentElement, outside = [], clipped = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg') || el.closest('#overlay') || el.closest('#flights') || el.closest('dialog') || el.closest('[hidden]') || el.closest('.celebrate-layer') || el.closest('#notices')) continue;
    const cs = getComputedStyle(el); if (cs.display === 'none' || el.closest('.feed') || el.closest('.hero')) continue;
    if (['hidden', 'auto', 'scroll'].includes(cs.overflowY) && el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 2 && !el.matches('.screen')) clipped.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 24)}`);
    const r = el.getBoundingClientRect();
    if (r.width && r.height && (r.right > vw + 1 || r.bottom > vh + 1 || r.left < -1 || r.top < -1)) outside.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 24)}`);
  }
  return { scrollX: de.scrollWidth - vw, scrollY: de.scrollHeight - vh, outside: [...new Set(outside)].slice(0, 8), clipped: [...new Set(clipped)].slice(0, 8) };
});
const fits = (l) => l.scrollX <= 0 && l.scrollY <= 0 && !l.outside.length;

const browser = await chromium.launch({ args: (process.env.GL === 'swiftshader' ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu']).concat('--ignore-gpu-blocklist') });
const threeCache = (process.env.TEMP ?? '.') + '/three-0.160.0.module.min.js';
const threeBody = fs.existsSync(threeCache) ? fs.readFileSync(threeCache, 'utf8') : null;
const fontCache = new Map();
const steady = async (p) => { p.setDefaultTimeout(180000); p.setDefaultNavigationTimeout(180000); if (threeBody) await p.route('**/three.module.min.js', (r) => r.fulfill({ body: threeBody, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } })); await p.route(/fonts.(googleapis|gstatic).com/, async (r) => { const u = r.request().url(); if (!fontCache.has(u)) fontCache.set(u, r.fetch().then(async (res) => ({ body: await res.body(), headers: res.headers(), status: res.status() }))); const f = await fontCache.get(u); await r.fulfill(f); }); return p; };
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
const page = await steady(await ctx.newPage());
page.on('console', (m) => { if (m.type() === 'error') out.errors.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => out.errors.push('pageerror ' + String(e.message).slice(0, 200)));

await page.goto(BASE + '/', { waitUntil: 'commit' });
await page.waitForFunction(() => window.__arch?.ready, null, { timeout: 240000 });
out.landing = await layout(page); await shot(page, 'landing-1440');
await page.setViewportSize({ width: 1280, height: 720 }); await sleep(300); out.landing720 = await layout(page); await shot(page, 'landing-1280'); await page.setViewportSize({ width: 1440, height: 900 });
check('landing fits', fits(out.landing) && fits(out.landing720), JSON.stringify([out.landing, out.landing720]));
await page.fill('#nameInput', 'Ana');
await page.click('#entryBtn');
await page.waitForSelector('#lobby:not([hidden])');
const code = await page.textContent('#lobbyCode');
check('url is the invite', page.url().endsWith('/?room=' + code), page.url());

const guestBrowser = await chromium.launch();
const guest = await steady(await guestBrowser.newPage({ viewport: { width: 1440, height: 900 } }));
await guest.goto(`${BASE}/?room=${code}`, { waitUntil: 'commit' }); await guest.waitForSelector('#home:not([hidden])');
const invite = await guest.evaluate(() => ({ tabs: document.querySelector('#entryTabs').hidden, locked: document.querySelector('#lockedCodeText').textContent, btn: document.querySelector('#entryBtn').textContent, focus: document.activeElement?.id }));
await shot(guest, 'invite-1440');
check('invite prefills join', invite.tabs && invite.locked === code && invite.btn === 'Join room', JSON.stringify(invite));
await guestBrowser.close();

await page.click('#copyBtn'); await sleep(200);
const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
check('copy invite link', clip === `${BASE}/?room=${code}`, clip);

const b = await post(`/api/${code}/join`, { name: 'Ben' }), c = await post(`/api/${code}/join`, { name: 'Cai' });
const ben = await socketSeat(code, b.token, 11), cai = await socketSeat(code, c.token, 23);
await page.waitForFunction(() => document.querySelectorAll('#seatList .seat:not(.bot)').length === 3);
out.lobby = await layout(page); await shot(page, 'lobby-1440');
check('lobby fits', fits(out.lobby), JSON.stringify(out.lobby));
await page.click('#startBtn');
await page.waitForSelector('#table:not([hidden])');
await page.waitForFunction(() => window.__arch.f?.mine, null, { timeout: 90000 });
await sleep(1200); await shot(page, 'draft-1440');
out.draft = await layout(page);

const me = rng(5);
const drive = () => page.evaluate((code) => {
  const A = window.__arch, f = A.f; if (!f?.mine || A.App.pending) return f?.view.phase;
  const cmd = new Function('f', 'rnd', `return (${code})(f, rnd)`)(f, Math.random);
  if (cmd) { A.App.pending = true; A.send({ type: 'act', cmd }); }
  return f.view.phase;
}, choose.toString());

for (let i = 0; i < 3; i++) { await page.locator('#pick [data-cmd]').first().click(); await page.waitForFunction(() => !window.__arch.f.mine || window.__arch.f.view.phase !== 'draft' || window.__arch.f.legal.length < 4 - 0, null, { timeout: 90000 }).catch(() => {}); await sleep(700); }
while ((await page.evaluate(() => window.__arch.f.view.phase)) === 'draft') { await drive(); await sleep(300); }

await page.waitForFunction(() => window.__arch.f.mine && window.__arch.f.view.phase === 'play', null, { timeout: 90000 });
await sleep(800);
const at = await page.evaluate(() => window.__arch.Scene.screenOf('forest'));
const before = await page.evaluate(() => window.__arch.s.board.forest[window.__arch.f.me]);
await page.mouse.move(at.x, at.y); await sleep(200);
await page.mouse.click(at.x, at.y); await sleep(400);
if (await page.locator('#chooser .ch-item').count()) await page.locator('#chooser .ch-item').first().click();
await page.waitForFunction((b) => window.__arch.s.board.forest[window.__arch.f.me] === b + 1, before, { timeout: 90000 }).then(() => check('hand-clicked placement', true), () => check('hand-clicked placement', false, 'forest count did not change'));

ben.paused = true;
await page.waitForFunction(() => window.__arch.f.waiting.includes('p2'), null, { timeout: 90000 }).catch(() => {});
await page.evaluate(() => window.__arch.send({ type: 'nudge' }));
await sleep(400);
await page.evaluate(() => window.__arch.send({ type: 'nudge' })); await sleep(300);
const senderBadge = await page.locator('.nudge-count').textContent().catch(() => null);
check('nudge reaches the waiting seat and the sender sees a count', ben.state?.nudge?.to?.includes('p2') && ben.state.nudge.count === 2 && senderBadge === '×2', JSON.stringify({ n: ben.state?.nudge, senderBadge }));
ben.paused = false; ben.send({ type: 'sync' });

/* the browser seat gets nudged: shake plus a bottom-right notice */
for (let t = 0; t < 60 && !(await page.evaluate(() => window.__arch.f.mine)); t++) await sleep(250);
cai.send({ type: 'nudge', to: 'p1' }); await sleep(250);
const nudged = await page.evaluate(() => ({ shake: document.querySelector('#table').classList.contains('shake'), notice: [...document.querySelectorAll('.notice')].map((n) => [n.textContent, Math.round(n.getBoundingClientRect().right), Math.round(n.getBoundingClientRect().bottom)]) }));
await shot(page, 'nudged-1440');
check('nudged seat shakes and shows a bottom-right notice', nudged.shake && nudged.notice.some(([t, r, b]) => /nudged you/.test(t) && r > 1100 && b > 700), JSON.stringify(nudged));

let lastSeq = -1, sizesDone = false, reconnectDone = false, reloadDone = false, t0 = Date.now();
for (;;) {
  const ph = await drive().catch(() => null);
  const seq = await page.evaluate(() => window.__arch.f?.seq).catch(() => null);
  if (ph === 'finished') break;
  if (Date.now() - t0 > 15 * 60 * 1000) { out.timeout = true; break; }
  if (!sizesDone && seq > 60) {
    sizesDone = true; await page.mouse.move(4, 4); await sleep(1500);
    out.mid1440 = await layout(page); await shot(page, 'mid-1440');
    await page.setViewportSize({ width: 1280, height: 720 }); await sleep(1500);
    out.mid1280 = await layout(page); await shot(page, 'mid-1280');
    await page.setViewportSize({ width: 1440, height: 900 });
    check('table fits 1440x900 and 1280x720', fits(out.mid1440) && fits(out.mid1280) && fits(out.draft), JSON.stringify({ d: out.draft, a: out.mid1440, b: out.mid1280 }));
  }
  if (!reconnectDone && seq > 90) {
    reconnectDone = true; const s0 = seq;
    await page.evaluate(() => window.__arch.drop()); await sleep(300);
    const off = await page.evaluate(() => document.querySelector('#conn').classList.contains('off'));
    await page.waitForFunction(() => !document.querySelector('#conn').classList.contains('off'), null, { timeout: 90000 }).catch(() => {});
    await sleep(500);
    const back = await page.evaluate(() => ({ on: !document.querySelector('#conn').classList.contains('off'), seq: window.__arch.f.seq }));
    check('dropped socket reconnects', off && back.on && back.seq >= s0, JSON.stringify({ off, back }));
  }
  if (!reloadDone && seq > 120) {
    reloadDone = true;
    await page.reload({ waitUntil: 'commit' }); await page.waitForFunction(() => window.__arch?.ready && window.__arch.f, null, { timeout: 60000 });
    const r = await page.evaluate(() => ({ screen: window.__arch.App.screen, me: window.__arch.f.me, hand: window.__arch.f.view.players.find((p) => p.id === window.__arch.f.me).hand.length }));
    check('reload resumes the same seat', r.screen === 'table' && r.me === 'p1', JSON.stringify(r));
  }
  if (seq === lastSeq) await sleep(250); else lastSeq = seq;
}
await sleep(1500);
const fin = await page.evaluate(() => ({ phase: window.__arch.s.phase, title: document.querySelector('#pick h3')?.textContent, rows: document.querySelectorAll('.result-row').length, confetti: !!document.querySelector('.celebrate-layer'), scores: window.__arch.f.scores, winners: window.__arch.f.winners }));
await shot(page, 'finished-1440');
await page.click('.cheer'); await sleep(400);
const cheer = await page.evaluate(() => ({ badge: document.querySelector('.cheer .celebrate-count')?.textContent, layer: !!document.querySelector('.celebrate-layer') }));
await shot(page, 'congratulate-1440');
out.final = { ...fin, cheer, socketActs: [ben.acted, cai.acted], socketErrors: [...ben.errors, ...cai.errors].slice(0, 6) };
check('game reaches the win screen with confetti', fin.phase === 'finished' && fin.rows === 3 && cheer.badge === '×1' && cheer.layer, JSON.stringify(fin));
out.finishedLayout = await layout(page);
ben.ws.close(); cai.ws.close();

/* bots fill empty seats */
const solo = await steady(await browser.newPage({ viewport: { width: 1280, height: 720 } }));
solo.on('pageerror', (e) => out.errors.push('solo pageerror ' + String(e.message).slice(0, 200)));
await solo.goto(BASE + '/', { waitUntil: 'commit' }); await solo.waitForFunction(() => window.__arch?.ready, null, { timeout: 240000 });
await solo.fill('#nameInput', 'Solo'); await solo.click('#entryBtn'); await solo.waitForSelector('#lobby:not([hidden])');
await solo.click('#seatsSeg [data-seats="4"]'); await sleep(400);
const botRows = await solo.locator('#seatList .seat.bot').count();
await solo.click('#startBtn'); await solo.waitForSelector('#table:not([hidden])');
for (let i = 0; i < 3; i++) { await solo.waitForFunction(() => window.__arch.f.mine, null, { timeout: 90000 }); await solo.locator('#pick [data-cmd]').first().click(); await sleep(600); }
await solo.waitForFunction(() => window.__arch.f.view.phase === 'play', null, { timeout: 90000 });
const s1 = await solo.evaluate(() => window.__arch.f.seq);
for (let i = 0; i < 40; i++) { if (await solo.evaluate(() => window.__arch.f.mine)) await solo.evaluate((code) => { const f = window.__arch.f; const cmd = new Function('f', 'rnd', `return (${code})(f, rnd)`)(f, Math.random); window.__arch.send({ type: 'act', cmd }); }, choose.toString()); await sleep(500); }
const s2 = await solo.evaluate(() => ({ seq: window.__arch.f.seq, bots: window.__arch.f.seats.filter((x) => x.bot).length, botLog: window.__arch.f.log.filter((e) => e.pid !== 'p1').length }));
await solo.mouse.move(4, 4); await sleep(1200);
out.solo = { botRows, ...s2, layout: await layout(solo) }; await shot(solo, 'bots-1280');
check('bots fill empty seats and take turns', botRows === 3 && s2.bots === 3 && s2.seq > s1 + 5 && s2.botLog > 3, JSON.stringify(out.solo));
check('four-seat table fits 1280x720', fits(out.solo.layout), JSON.stringify(out.solo.layout));

check('no console errors', out.errors.length === 0, JSON.stringify(out.errors.slice(0, 5)));
await browser.close();
console.log(JSON.stringify(out, null, 1));

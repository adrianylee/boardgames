// Plays a whole game through the real UI in separate browser contexts (one seat each) and saves screenshots.
// Usage: node tools/play.mjs <base url> <out dir> [players=3] [phoneSeat=2] [stopAfterRace=4]
import path from 'node:path';
import fs from 'node:fs';
import { launch, sleep } from './cdp.mjs';

const base = process.argv[2] ?? 'http://127.0.0.1:8977', out = path.resolve(process.argv[3] ?? 'shots');
const N = +(process.argv[4] ?? 3), PHONE = +(process.argv[5] ?? 2), STOP = +(process.argv[6] ?? 4);
fs.mkdirSync(out, { recursive: true });
const chrome = await launch(), pages = [], log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const shot = (p, name) => p.shot(path.join(out, name + '.png')).then(() => log('shot', name));

// One UI step for whoever can act. Returns a short label, or null when this seat has nothing to do.
const STEP = `(() => {
  const vis = (e) => e && !e.hidden && e.getClientRects().length > 0, q = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  if (vis(q('#home'))) return null;
  if (vis(q('#lobby'))) return 'lobby';
  const d = all('[data-act="draft"]:not(:disabled)'); if (d.length) { pick(d).click(); return 'draft'; }
  const lock = q('[data-act="lock"]');
  if (lock) { if (!lock.disabled) { lock.click(); return 'lock'; } const c = all('[data-act="sel"]:not(:disabled):not(.sel)'); if (c.length) { pick(c).click(); return 'sel'; } }
  if (!window.maIdle || !window.maIdle()) return 'busy';
  const nx = q('[data-act="next"]'); if (nx) { nx.click(); return 'next'; }
  const acts = all('#actions [data-act]').filter((b) => b.dataset.act !== 'untarget');
  if (!acts.length) return null;
  // Use the board itself when it offers a click target, as a player would.
  const onBoard = all('#racers .rc.target'), spaces = all('#hits .sp.pick');
  if (spaces.length && Math.random() < 0.6) { pick(spaces).dispatchEvent(new MouseEvent('click', { bubbles: true })); return 'space'; }
  if (onBoard.length && Math.random() < 0.5) { pick(onBoard).dispatchEvent(new MouseEvent('click', { bubbles: true })); return 'racer'; }
  const b = pick(acts); b.click(); return 'act:' + b.dataset.act + (b.closest('.cards') ? ':card' : '');
})()`;
const state = (p) => p.eval(`(() => { const b = document.body.dataset.board, t = document.querySelector('#nowTitle')?.textContent ?? '', h2 = document.querySelector('#stage h2')?.textContent ?? ''; return { board: b, title: t, h2, fx: !!document.querySelector('#fxl .fx'), final: h2.startsWith('Final'), over: !!document.querySelector('[data-act="next"]') || /is over/.test(document.querySelector('#banner')?.textContent ?? '') }; })()`);

try {
  for (let i = 0; i < N; i++) {
    const phone = i === PHONE, calm = !!process.env.REDUCED, p = await chrome.newPage(phone ? { width: 390, height: 844, mobile: true, reducedMotion: calm } : { width: 1440, height: 900, reducedMotion: calm });
    await p.send('Page.addScriptToEvaluateOnNewDocument', { source: 'try { localStorage.setItem("ma-speed", "4"); localStorage.setItem("ma-sound", "off"); } catch {}' });
    pages.push(p);
  }
  const [host, ...guests] = pages;
  await host.goto(base + '/');
  await host.waitFor(`!document.querySelector('#home').hidden`);
  await shot(host, '01-home-1440');
  await host.eval(`document.querySelector('#nameInput').value = 'Ada'; document.querySelector('#seatForm').requestSubmit()`);
  await host.waitFor(`!document.querySelector('#lobby').hidden`);
  const code = await host.eval(`document.querySelector('#lobbyCode').textContent`);
  log('table', code);
  for (const [k, g] of guests.entries()) {
    await g.goto(`${base}/?room=${code}`);
    await g.waitFor(`!document.querySelector('#home').hidden`);
    if (k === PHONE - 1) await shot(g, '01-home-390');
    await g.eval(`document.querySelector('#nameInput').value = '${['Bo', 'Cy', 'Di', 'Ed', 'Flo'][k]}'; document.querySelector('#seatForm').requestSubmit()`);
    await g.waitFor(`!document.querySelector('#lobby').hidden`);
  }
  await host.waitFor(`document.querySelectorAll('#lobbyPlayers li:not(.off)').length >= ${N}`);
  await shot(host, '02-lobby-1440'); if (pages[PHONE]) await shot(pages[PHONE], '02-lobby-390');
  await host.eval(`document.querySelector('#startBtn').click()`);
  await host.waitFor(`!document.querySelector('#game').hidden`);
  await sleep(600);
  await shot(host, '03-draft-1440'); if (pages[PHONE]) await shot(pages[PHONE], '03-draft-390');

  const seen = { pick: new Set(), mid: new Set(), power: false, results: new Set(), prompt: new Set() };
  let idleRounds = 0, steps = 0, races = 0;
  const kinds = {};
  for (const t0 = Date.now(); Date.now() - t0 < 1000 * 60 * 14;) {
    let acted = false;
    const pre = await state(host);
    if (pre.over && seen.results.size <= races) { seen.results.add(races); await sleep(500); await shot(host, `07-results-race${races + 1}-1440`); if (pages[PHONE]) await shot(pages[PHONE], `07-results-race${races + 1}-390`); }
    for (const p of pages) {
      const r = await p.eval(STEP);
      if (r && r !== 'busy' && r !== 'lobby') { acted = true; steps++; kinds[r] = (kinds[r] ?? 0) + 1; }
      if (r === 'next') { races++; await p.waitFor(`!document.querySelector('[data-act="next"]')`, 6000).catch(() => {}); }
    }
    const s = await state(host);
    const m = s.title.match(/RACE (\d+) · TURN (\d+)/);
    if (s.h2.startsWith('Race') && !seen.pick.has(s.h2)) { seen.pick.add(s.h2); await sleep(250); await shot(host, `04-pick-race${seen.pick.size}-1440`); if (seen.pick.size === 1 && pages[PHONE]) await shot(pages[PHONE], '04-pick-390'); }
    if (m && +m[2] >= 7 && !seen.mid.has(m[1])) { seen.mid.add(m[1]); await sleep(900); await shot(host, `05-race${m[1]}-${s.board}-1440`); if (pages[PHONE]) await shot(pages[PHONE], `05-race${m[1]}-${s.board}-390`); }
    if (m && s.fx && !seen.power && +m[2] >= 2) { seen.power = true; await shot(host, '06-power-animation-1440'); }
    if (m && s.fx && +m[2] >= 12 && !seen.prompt.has(m[1])) { seen.prompt.add(m[1]); await shot(host, `06-fx-race${m[1]}-1440`); }
    if (process.env.REDUCED && m && !seen.calm) { seen.calm = true; log('reduced motion: bob animation is', await host.eval(`getComputedStyle(document.querySelector('#racers .bob')).animationName`), 'and the matchMedia query is', await host.eval(`matchMedia('(prefers-reduced-motion: reduce)').matches`)); }
    if (s.final || races >= STOP) break;
    idleRounds = acted ? 0 : idleRounds + 1;
    if (idleRounds > 400) throw Error('stalled: nobody could act. host state ' + JSON.stringify(s));
    await sleep(acted ? 60 : 140);
  }
  await sleep(800);
  await shot(host, '08-final-1440'); if (pages[PHONE]) await shot(pages[PHONE], '08-final-390');
  const final = await host.eval(`document.querySelector('#stage').innerText.slice(0, 400)`);
  log('steps', steps, JSON.stringify(kinds), 'final:', final.replace(/\n+/g, ' | '));
  // Nudge, chat and the gallery
  if (STOP >= 4) {
    await guests[0].eval(`(document.querySelector('[data-act="nudge"]') || {click(){}}).click()`);
    await sleep(500);
    await host.eval(`document.querySelector('#galleryBtn').click()`); await sleep(500); await shot(host, '09-gallery-1440');
    await host.eval(`document.querySelector('[data-act="close"]').click(); document.querySelector('#rulesBtn').click()`); await sleep(300); await shot(host, '10-rules-1440');
  }
  const errors = pages.flatMap((p, i) => p.errors.filter((e) => !/favicon/.test(e)).map((e) => `seat ${i}: ${e}`));
  log(errors.length ? 'CONSOLE ERRORS:\n' + errors.join('\n') : 'no console errors in any seat');
  process.exitCode = errors.length ? 1 : 0;
} catch (e) {
  log('FAILED', e.message);
  for (const [i, p] of pages.entries()) { await p.shot(path.join(out, `fail-seat${i}.png`)).catch(() => {}); if (p.errors.length) log(`seat ${i} errors:`, p.errors.join(' | ')); }
  process.exitCode = 1;
} finally { await chrome.close(); }

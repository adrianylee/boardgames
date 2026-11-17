// Checks every kind of decision prompt in the real client: builds real engine states, feeds each view to
// the page, clicks the control a player would use and reads the answer the page tries to send.
// Usage: node tools/prompts.mjs <base url> <out dir>
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch, sleep } from './cdp.mjs';
import { game, reply, rig } from '../test/helpers.js';
import { view } from '../src/engine.js';

const base = process.argv[2] ?? 'http://127.0.0.1:8977', out = path.resolve(process.argv[3] ?? 'shots');
const B = 'rerunner', set = (s, ...p) => p.forEach((v, i) => { if (v != null) s.race.racers['r' + i].pos = v; });
const roll = (s, ...d) => { rig(s, ...d); reply(s, { o: 'roll' }); };

// Each case: a state stopped on a prompt, the seat that must answer, the click, and the answer expected.
const CASES = [
  { name: 'roll-by-die', make: () => game([B, B, B]), click: `document.querySelector('[data-act="roll"]').click()`, want: { o: 'roll' } },
  { name: 'roll-by-clicking-my-racer', make: () => game([B, B, B]), click: `document.querySelector('#racers .rc.target').dispatchEvent(new MouseEvent('click', { bubbles: true }))`, want: { o: 'roll' } },
  { name: 'flipflop-target-on-board', make: () => { const s = game([B, 'flipflop', B]); set(s, 0, 0, 9); roll(s, 4); return s; },
    click: `document.querySelector('[data-act="aim"]').click(); document.querySelector('#racers .rc.target[data-key="r2"]').dispatchEvent(new MouseEvent('click', { bubbles: true }))`, want: { o: 'flipflop', target: 'r2' } },
  { name: 'bitemark-transformed', make: () => { const s = game(['bitemark', B, B]); set(s, null, null, 9); roll(s, 2); roll(s, 3); roll(s, 3); return s; }, click: `document.querySelector('[data-act="roll"]').click()`, want: { o: 'roll' } },
  { name: 'longlegs-jog', make: () => game(['longlegs', B]), click: `document.querySelector('[data-o="longlegs"]').click()`, want: { o: 'longlegs' } },
  { name: 'mole-tunnel', make: () => { const s = game([B, 'mole']); roll(s, 5); return s; }, click: `document.querySelector('[data-o="mole"]').click()`, want: { o: 'mole' } },
  { name: 'cheatah-secret-number', make: () => game(['cheatah', B]), click: `document.querySelector('[data-act="cheat"][data-n="4"]').click()`, want: { o: 'cheatah', n: 4 } },
  { name: 'cheatah-guess', make: () => { const s = game(['cheatah', B]); reply(s, { o: 'cheatah', n: 4 }); return s; }, click: `document.querySelector('[data-act="ans"][data-v="2"]').click()`, want: 2 },
  { name: 'genius-predict', make: () => game(['genius', B]), click: `document.querySelector('[data-act="ans"][data-v="6"]').click()`, want: 6 },
  { name: 'thirdwheel-space-on-board', make: () => { const s = game([B, B, 'thirdwheel']); roll(s, 3); roll(s, 3); return s; }, click: `document.querySelector('#hits .sp.pick').dispatchEvent(new MouseEvent('click', { bubbles: true }))`, want: 3 },
  { name: 'hypnotist-racer-on-board', make: () => { const s = game([B, 'hypnotist']); set(s, null, 5); roll(s, 2); return s; }, click: `document.querySelector('#racers .rc.target').dispatchEvent(new MouseEvent('click', { bubbles: true }))`, want: 'r0' },
  { name: 'hypnotist-skip', make: () => { const s = game([B, 'hypnotist']); set(s, null, 5); roll(s, 2); return s; }, click: `document.querySelector('[data-act="ans"][data-v="null"]').click()`, want: null },
  { name: 'egg-card', make: () => game(['egg', B], { deck: ['banana', 'kraken', 'hotel', 'gunk'] }), click: `document.querySelector('.cards [data-act="anscard"][data-id="kraken"]').click()`, want: 'kraken' },
  { name: 'magician-reroll', make: () => { const s = game(['magician', B]); roll(s, 1); return s; }, click: `[...document.querySelectorAll('[data-act="ans"]')].find((b) => /Reroll/.test(b.textContent)).click()`, want: 'magician:r0' },
  { name: 'mrdiceguy-pick', make: () => { const s = game(['mrdiceguy', B]); roll(s, 2, 2, 3, 5, 5, 6); return s; }, click: `document.querySelector('[data-act="ans"][data-v="5"]').click()`, want: 5 },
  { name: 'kraken-yes', make: () => { const s = game([B, 'kraken']); roll(s, 4); return s; }, click: `document.querySelector('#actions .btn.yes').click()`, want: true },
  { name: 'duel-no', make: () => { const s = game([B, 'duelist']); set(s, null, 3); roll(s, 3); return s; }, click: `document.querySelector('#actions .btn.no').click()`, want: false },
];

const chrome = await launch();
let failed = 0;
try {
  const page = await chrome.newPage({ width: 1440, height: 900 });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'try { localStorage.setItem("ma-sound", "off"); } catch {}' });
  await page.goto(base + '/');
  await page.waitFor(`typeof META === 'object' && META && !document.querySelector('#home').hidden`);
  for (const c of CASES) {
    const s = c.make(), pr = s.race.prompt, v = { ...view(s, s.players[pr.who].id, s.players.map((p) => p.id)), chat: [], nudge: null };
    await page.eval(`window.__sent = []; ws = { readyState: 1, send: (m) => window.__sent.push(JSON.parse(m)) }; first = true; stageKey = ''; onState(${JSON.stringify(v)}); true`);
    await sleep(150);
    await page.shot(path.join(out, `prompt-${c.name}.png`));
    try {
      await page.eval(c.click + '; true');
      const sent = await page.eval('window.__sent');
      assert.deepEqual(sent, [{ type: 'answer', v: c.want }]);
      console.log('ok  ', c.name, JSON.stringify(c.want));
    } catch (e) { failed++; console.log('FAIL', c.name, e.message.split('\n').slice(0, 6).join(' | ')); }
  }
  const errors = page.errors.filter((e) => !/favicon/.test(e));
  console.log(errors.length ? 'CONSOLE ERRORS: ' + errors.join(' | ') : 'no console errors');
  if (errors.length) failed++;
} finally { await chrome.close(); }
console.log(failed ? `${failed} failed` : `all ${CASES.length} prompt kinds answer correctly`);
process.exit(failed ? 1 : 0);

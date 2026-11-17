// Client soak: races every one of the 72 racers in the engine, then replays each race's views through the
// real page so every racer's events are drawn and animated. Fails on any console error or stuck board.
// Usage: node tools/soak.mjs <base url> [rounds=2]
import { launch, sleep } from './cdp.mjs';
import { game } from '../test/helpers.js';
import { view } from '../src/engine.js';
import { answer, autoAnswer } from '../src/race.js';
import { RACER_IDS } from '../src/racers.js';
import { BOARD_IDS, mulberry32 } from '../src/boards.js';

const base = process.argv[2] ?? 'http://127.0.0.1:8977', rounds = +(process.argv[3] ?? 2);
function record(ids, board, seed) {
  const rng = mulberry32(seed), s = game(ids, { board, seed, no: seed % 4, winners: ['banana', 'coach'], points: ids.map((_, i) => i % 3) }), online = s.players.map((p) => p.id);
  const snap = () => ({ ...view(s, 'p0', online), chat: [], nudge: null }), views = [snap()];
  for (let n = 0; !s.race.over && n < 3000; n++) { s.race.fx = []; answer(s, s.race.prompt.who, autoAnswer(s, rng)); views.push(snap()); }
  return views;
}
const chrome = await launch();
let failed = 0, states = 0, events = 0;
const kinds = new Set(), powers = new Set();
try {
  const page = await chrome.newPage({ width: 1440, height: 900 });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'try { localStorage.setItem("ma-sound", "off"); } catch {}' });
  await page.goto(base + '/');
  await page.waitFor(`typeof META === 'object' && META && !document.querySelector('#home').hidden`);
  await page.eval(`speed = 60; document.documentElement.style.setProperty('--speed', 60); ws = { readyState: 1, send() {} }; true`);
  for (let round = 0; round < rounds; round++) {
    const order = [...RACER_IDS], rng = mulberry32(77 + round);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    for (let k = 0; k < 12; k++) {
      const ids = order.slice(k * 6, k * 6 + 6), board = BOARD_IDS[(k + round) % 4], views = record(ids, board, 500 + round * 100 + k);
      await page.eval(`first = true; stageKey = ''; queue = []; busy = false; true`);
      for (const v of views) {
        states++; events += v.race.fx.length;
        for (const f of v.race.fx) { kinds.add(f.t); if (f.t === 'power') powers.add(f.p); }
        await page.eval(`onState(${JSON.stringify(v)}); true`);
        await page.waitFor('window.maIdle()', 20000).catch(() => { failed++; console.log('STUCK', ids.join(','), board); });
        if (page.errors.length) break;
      }
      const errs = page.errors.filter((e) => !/favicon/.test(e));
      if (errs.length) { failed++; console.log('ERROR in', ids.join(','), board, '\n  ' + errs.slice(0, 3).join('\n  ').slice(0, 900)); page.errors.length = 0; }
      else console.log(`ok round ${round + 1} race ${k + 1} ${board}: ${ids.join(', ')} (${views.length} states)`);
    }
  }
} finally { await chrome.close(); }
console.log(`${states} states and ${events} events drawn, ${kinds.size} event kinds (${[...kinds].sort().join(' ')}), powers seen firing: ${powers.size} of 72`);
console.log(failed ? `${failed} races had errors` : 'no console errors and the board always settled');
process.exit(failed ? 1 : 0);

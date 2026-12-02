// Rates every racer by how often it places in races played with random legal answers. Output feeds RATING in src/bot.js.
//   node tools/rate-racers.mjs [races]
import { game, playOut } from '../test/helpers.js';
import { RACER_IDS } from '../src/racers.js';
import { BOARD_IDS, mulberry32 } from '../src/boards.js';

const races = +process.argv[2] || 30000, rng = mulberry32(777), pickN = (n) => { const a = new Set(); while (a.size < n) a.add(RACER_IDS[Math.floor(rng() * RACER_IDS.length)]); return [...a]; };
const tot = Object.fromEntries(RACER_IDS.map((id) => [id, { n: 0, v: 0 }]));
for (let k = 0; k < races; k++) {
  const ids = pickN(4 + (k % 3)), board = BOARD_IDS[k % BOARD_IDS.length];
  try {
    const s = game(ids, { board, seed: 5000 + k, no: k % 4 });
    playOut(s, 5000 + k);
    const r = s.race;
    for (const key of Object.keys(r.racers)) {
      const x = r.racers[key], t = tot[x.id];
      t.n++; t.v += x.status === 'finished' ? (x.place === 1 ? 1 : 0.5) : 0;
    }
  } catch {}
}
const mean = Object.values(tot).reduce((a, t) => a + t.v, 0) / Object.values(tot).reduce((a, t) => a + t.n, 0);
const out = Object.fromEntries(Object.entries(tot).map(([id, t]) => [id, +((t.v / Math.max(1, t.n) - mean) * 10).toFixed(2)]));
console.log(JSON.stringify(out));

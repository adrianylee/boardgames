// Interaction sweep: every pair of racers (custom racers included), and every triple of the racers whose
// powers chain off other powers, raced across all ten boards with random legal play. Each race must end,
// never crash, never leave the track, and never need the event limit.
//
//   node test/sweep.mjs            full sweep (about 138,000 races: every pair on every board)
//   node test/sweep.mjs --quick    every pair and triple once, boards rotating (npm test runs this)
//
// The work is split into short child processes because some sandboxes throttle a long-running process.
import { spawn } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { game, playOut } from './helpers.js';
import { RACERS, RACER_IDS } from '../src/racers.js';
import { BOARD_IDS, mulberry32 } from '../src/boards.js';

// Racers whose powers react to other racers' powers, rolls, moves or identity.
export const CHAIN = ['scoocher', 'copycat', 'understudy', 'mush', 'doppelgangster', 'egg', 'twin', 'null', 'suckerfish', 'bigbaby', 'romantic', 'partyanimal',
  'duelist', 'stickler', 'heckler', 'hopfrog', 'skipper', 'genius', 'dicemonger', 'partypooper', 'stunner', 'nemesis', 'lesaboteur', 'showoff', 'mrdiceguy',
  'magician', 'critic', 'inchworm', 'leaptoad', 'centaur', 'banana', 'penguin', 'kraken', 'diva', 'flipflop', 'hotel', 'switcharoo', 'babayaga', 'mouth', 'magicalathlete',
  'scammer', 'ghost', 'paramedic', 'shadow', 'rubberbandit', 'anchor', 'tolltroll', 'taxcollector', 'trapper', 'conductor', 'auctioneer', 'swapmeet', 'crashtestdummy', 'mirrorball', 'engineer', 'pharmacist', 'taunter', 'prosecutor', 'michael', 'trini'];
const CHUNK = 220;

export function jobs(quick) {
  const out = [], rng = mulberry32(20261116);
  const fill = (ids, n) => { const a = [...ids]; while (a.length < ids.length + n) { const f = RACER_IDS[Math.floor(rng() * RACER_IDS.length)]; if (!a.includes(f)) a.push(f); } return a; };
  const N = BOARD_IDS.length, rotate = (k, n) => Array.from({ length: n }, (_, d) => BOARD_IDS[(k + d) % N]);
  let k = 0;
  for (let i = 0; i < RACER_IDS.length; i++) for (let j = i + 1; j < RACER_IDS.length; j++, k++) {
    const a = RACER_IDS[i], b = RACER_IDS[j];
    for (const board of quick ? rotate(k, 1) : BOARD_IDS) { const [, , f1, f2] = fill([a, b], 2); out.push({ kind: 'pair', ids: [a, b, f1, f2], board }); }
    if (!quick) for (const board of rotate(k, 2)) { const [, , f1, f2] = fill([a, b], 2); out.push({ kind: 'pair', ids: [a, b], board }, { kind: 'pair', ids: [f2, b, f1, a], board }); }
  }
  for (let i = 0; i < CHAIN.length; i++) for (let j = i + 1; j < CHAIN.length; j++) for (let m = j + 1; m < CHAIN.length; m++, k++)
    for (const board of rotate(k, quick ? 1 : 3)) out.push({ kind: 'triple', ids: [CHAIN[i], CHAIN[j], CHAIN[m]], board });
  return out.map((j, n) => ({ ...j, seed: 1000 + n }));
}

const blank = () => ({ races: 0, fails: [], stalemates: [], loops: 0, turns: 0, maxTurns: 0, ends: {}, flips: 0, boards: {}, custom: {} });
function runChunk(list) {
  const res = blank();
  for (const j of list) {
    const rng = mulberry32(j.seed);
    try {
      const s = game(j.ids, { board: j.board, seed: j.seed, no: j.seed % 4, winners: ['banana', 'kraken', 'coach'], points: j.ids.map(() => Math.floor(rng() * 4)) });
      playOut(s, j.seed);
      res.races++; res.loops += s.race.loops ?? 0; res.turns += s.race.turnNo; if (!s.race.stuck) res.maxTurns = Math.max(res.maxTurns, s.race.turnNo);
      res.ends[s.race.why] = (res.ends[s.race.why] ?? 0) + 1;
      res.boards[j.board] = (res.boards[j.board] ?? 0) + 1;
      if (s.race.scammed) res.flips++;
      for (const id of j.ids) if (RACERS[id].set === 'custom') (res.custom[id] ??= {})[j.board] = 1;
      if (s.race.stuck) res.stalemates.push(`${s.race.stuck} after ${s.race.turnNo} turns: ${j.ids.join(',')} ${j.board} seed ${j.seed}`);
    } catch (e) { res.fails.push(`${j.ids.join(',')} ${j.board} seed ${j.seed}: ${e.message} ${(e.stack.split('\n')[1] ?? '').trim()}`); }
  }
  return res;
}

const quick = process.argv.includes('--quick'), at = process.argv.indexOf('--chunk');
if (at > 0) {
  const all = jobs(quick), i = +process.argv[at + 1];
  process.stdout.write(JSON.stringify(runChunk(all.slice(i * CHUNK, (i + 1) * CHUNK))));
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = jobs(quick), chunks = Math.ceil(all.length / CHUNK), total = blank();
  const t0 = Date.now();
  let next = 0;
  const one = () => new Promise((done) => {
    if (next >= chunks) return done();
    const i = next++, child = spawn(process.execPath, [fileURLToPath(import.meta.url), ...(quick ? ['--quick'] : []), '--chunk', String(i)], { stdio: ['ignore', 'pipe', 'inherit'] });
    let buf = '';
    child.stdout.on('data', (d) => { buf += d; });
    child.on('close', (code) => {
      try {
        const r = JSON.parse(buf);
        total.races += r.races; total.loops += r.loops; total.turns += r.turns; total.maxTurns = Math.max(total.maxTurns, r.maxTurns); total.flips += r.flips;
        for (const [k, v] of Object.entries(r.boards)) total.boards[k] = (total.boards[k] ?? 0) + v;
        for (const [id, seen] of Object.entries(r.custom)) Object.assign((total.custom[id] ??= {}), seen);
        total.fails.push(...r.fails); total.stalemates.push(...r.stalemates);
        for (const [k, v] of Object.entries(r.ends)) total.ends[k] = (total.ends[k] ?? 0) + v;
      } catch { total.fails.push(`chunk ${i} died with code ${code}: ${buf.slice(0, 200)}`); }
      one().then(done);
    });
  });
  await Promise.all(Array.from({ length: Math.min(8, Math.max(2, os.availableParallelism() - 1)) }, one));
  const pairs = all.filter((j) => j.kind === 'pair').length, triples = all.length - pairs;
  console.log(`${quick ? 'quick' : 'full'} sweep: ${all.length} races planned (${pairs} pair races over ${RACER_IDS.length * (RACER_IDS.length - 1) / 2} pairs, ${triples} triple races over ${CHAIN.length} chaining racers), ${total.races} finished in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log(`  ends: ${JSON.stringify(total.ends)}  loops cut: ${total.loops}  mean turns: ${(total.turns / Math.max(1, total.races)).toFixed(1)}  longest finished race: ${total.maxTurns} turns`);
  console.log(`  failures: ${total.fails.length}  stalemates ended by rule p.23 #5: ${total.stalemates.length} (${total.stalemates.filter((x) => x.startsWith('frozen')).length} frozen, ${total.stalemates.filter((x) => x.startsWith('turns')).length} at the 600-turn cap)`);
  const customIds = RACER_IDS.filter((id) => RACERS[id].set === 'custom'), thin = customIds.filter((id) => Object.keys(total.custom[id] ?? {}).length < BOARD_IDS.length);
  console.log(`  races per board: ${JSON.stringify(total.boards)}  Scammer flips: ${total.flips}`);
  console.log(`  custom racers finished on every one of the ${BOARD_IDS.length} boards: ${customIds.length - thin.length} of ${customIds.length}${thin.length ? ' (missing: ' + thin.join(', ') + ')' : ''}`);
  if (thin.length) total.fails.push('custom racers not raced on every board: ' + thin.join(', '));
  for (const f of total.fails.slice(0, 25)) console.log('   FAIL ' + f);
  for (const f of total.stalemates.slice(0, process.argv.includes('--all') ? 1e9 : 12)) console.log('   stalemate ' + f);
  process.exit(total.fails.length || total.races !== all.length ? 1 : 0);
}

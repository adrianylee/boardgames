// Shared race harness: build a race from racer ids, drive it with random legal answers, check invariants.
import { createRoom, join } from '../src/engine.js';
import { createRace, answer, autoAnswer } from '../src/race.js';
import { RACER_IDS } from '../src/racers.js';
import { FIN, mulberry32 } from '../src/boards.js';

export function game(ids, o = {}) {
  const { board = 'mildMile', seed = 1, owners = ids.map((_, i) => i), no = 0, deck, points, winners = [] } = o;
  const s = createRoom('TEST', 'P0', 'p0', seed);
  for (let i = 1; i <= Math.max(...owners); i++) join(s, 'P' + i, 'p' + i);
  if (points) points.forEach((n, i) => { s.players[i].points = n; });
  s.deck = deck ?? RACER_IDS.filter((id) => !ids.includes(id));
  s.winners = winners; s.phase = 'race'; s.raceNo = no; s.opts.boards[no] = board;
  createRace(s, ids.map((id, i) => ({ id, owner: owners[i] })), board, no);
  return s;
}
export const racer = (s, id) => Object.values(s.race.racers).find((r) => r.id === id);
// Answer the open prompt. `v` may be a function of the prompt.
export function reply(s, v) { const pr = s.race.prompt; if (!pr) throw Error('no prompt open'); answer(s, pr.who, typeof v === 'function' ? v(pr) : v); }
// Keep answering with `policy(prompt)` (undefined = decline / roll) until `until(s)` or the race ends.
export function drive(s, policy = () => undefined, until = () => false, max = 4000) {
  for (let n = 0; !s.race.over && !until(s); n++) {
    if (n > max) throw Error('race did not end');
    const pr = s.race.prompt;
    let v = policy(pr, s);
    if (v === undefined) v = pr.ui === 'main' ? (pr.opts.find((x) => x.o === 'roll') ? { o: 'roll' } : firstOpt(pr)) : pr.none ? null : pr.ui === 'yn' ? false : pr.opts[0];
    answer(s, pr.who, v);
    invariants(s);
  }
  return s;
}
const firstOpt = (pr) => { const o = pr.opts[0], v = { o: o.o }; if (o.targets) v.target = o.targets[0]; if (o.nums) v.n = o.nums[0]; return v; };
export function playOut(s, seed = 1) {
  const rng = mulberry32(seed);
  for (let n = 0; !s.race.over; n++) {
    if (n > 6000) throw Error('race did not end');
    if (!s.race.prompt) throw Error('race stalled with no prompt');
    answer(s, s.race.prompt.who, autoAnswer(s, rng));
    invariants(s);
  }
  return s;
}
export function invariants(s) {
  const race = s.race, places = [];
  if (race.stuck === 'events') throw Error('event limit hit: one resolution never settled');
  if (race.queue.length > 400) throw Error('queue grew to ' + race.queue.length);
  for (const r of Object.values(race.racers)) {
    if (!Number.isInteger(r.pos) || r.pos < 0 || r.pos > FIN) throw Error(`${r.id} out of bounds at ${r.pos}`);
    if (!race.over && r.status === 'racing' && r.pos === race.goal) throw Error(`${r.id} is on the finish but still racing`);
    if (r.status === 'finished') places.push(r.place);
  }
  if (places.length > 2 || new Set(places).size !== places.length || places.some((p) => p !== 1 && p !== 2)) throw Error('bad places ' + places);
  if (s.players.some((p) => !Number.isInteger(p.points) || p.points < 0)) throw Error('bad points');
  if (race.over && race.prompt) throw Error('prompt left open after the race');
  for (const f of race.fx.slice(-40)) if (f.t === 'power' && typeof f.p !== 'string') throw Error('a power event without a power: ' + JSON.stringify(f));
}
// Queue the faces of the next dice (see d6 in src/race.js).
export function rig(s, ...values) { s.rig = (s.rig ?? []).concat(values); }

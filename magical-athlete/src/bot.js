// Bots. A bot sees what a seated player sees (the line-up, its own hand, the board) and answers through the same
// `act` path as a human. Hard errs on about 3% of decisions, Normal on about 22%; a mistake is always a legal option.
import { FIN } from './boards.js';
import { answer, prog } from './race.js';
import { unused, perRace } from './engine.js';
import { RATING } from './ratings.js';

export const ERR = { normal: 0.22, hard: 0.03 };
const SAMPLES = { normal: 3, hard: 6 };

// The seat of a bot that has a decision to make right now, or null.
export function botToMove(s) {
  const bot = (i) => !!s.players[i]?.bot;
  if (s.phase === 'draft') { const i = s.draft.order[s.draft.at]; return bot(i) ? i : null; }
  if (s.phase === 'pick') { const i = s.players.findIndex((p, k) => p.bot && !s.picks[k]); return i < 0 ? null : i; }
  if (s.phase === 'race') { const i = s.race.prompt?.who; return i !== undefined && !s.race.over && bot(i) ? i : null; }
  return null;
}

// Picks `best` unless the bot slips, in which case any other legal choice.
function choose(level, rng, list, best) {
  const rest = list.filter((_, i) => i !== best);
  return rest.length && rng() < ERR[level] ? rest[Math.floor(rng() * rest.length)] : list[best];
}
const top = (scores, rng) => {
  const noisy = scores.map((v) => v + rng() * 1e-6);
  return noisy.indexOf(Math.max(...noisy));
};
const rate = (id) => RATING[id] ?? 0;

// How the race stands for `owner`: progress of its racers against the field. Finishing counts past the line.
function standing(s, owner) {
  const race = s.race, mine = [], theirs = [];
  for (const k of race.order) {
    const r = race.racers[k];
    const v = r.status === 'finished' ? 1.2 + (r.place === 1 ? 0.3 : 0) : r.status === 'out' ? -0.3 : prog(s, r) / FIN - (r.tripped ? 0.04 : 0);
    (r.owner === owner ? mine : theirs).push(v);
  }
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  return avg(mine) - 0.5 * avg(theirs) - 0.5 * (theirs.length ? Math.max(...theirs) : 0);
}

function options(pr) {
  if (pr.ui !== 'main') return pr.none ? [...pr.opts, null] : [...pr.opts];
  return pr.opts.flatMap((o) => (o.targets ? o.targets.map((target) => ({ o: o.o, target })) : o.nums ? o.nums.map((n) => ({ o: o.o, n })) : [{ o: o.o }]));
}

// Plays each option out on a copy whose dice are reseeded, so the bot never learns what the real dice will show.
function valueOf(s, seat, v, level, rng) {
  let sum = 0;
  for (let k = 0; k < SAMPLES[level]; k++) {
    const c = structuredClone(s);
    c.rs = (rng() * 2 ** 32) >>> 0;
    try { answer(c, seat, v); } catch { return -Infinity; }
    sum += standing(c, seat);
  }
  return sum / SAMPLES[level];
}

function raceAnswer(s, seat, level, rng) {
  const pr = s.race.prompt, opts = options(pr);
  if (opts.length === 1) return opts[0];
  // The secret number lives in the game state, so the guesser must not look it up by simulating.
  if (pr.p === 'cheatah') return opts[Math.floor(rng() * opts.length)];
  if (pr.p === 'mastermind') {
    const lead = pr.opts.map((k) => s.race.racers[k]).map((r) => prog(s, r) + rate(r.id) * 0.1);
    return choose(level, rng, pr.opts, top(lead, rng));
  }
  return choose(level, rng, opts, top(opts.map((v) => valueOf(s, seat, v, level, rng)), rng));
}

// Exactly one action for `seat`, to be passed to act() with that seat's id.
export function botMove(s, seat, rng = Math.random) {
  const p = s.players[seat], level = p.bot in ERR ? p.bot : 'normal';
  if (s.phase === 'draft') return { type: 'draft', card: choose(level, rng, s.draft.line, top(s.draft.line.map(rate), rng)) };
  if (s.phase === 'pick') {
    const per = perRace(s), hand = unused(p).slice().sort((a, b) => rate(b) - rate(a) || rng() - 0.5);
    const best = hand.slice(0, per);
    if (rng() < ERR[level] && hand.length > per) {
      const shuffled = hand.slice().sort(() => rng() - 0.5), alt = shuffled.slice(0, per);
      if (alt.some((id) => !best.includes(id))) return { type: 'pick', ids: alt };
    }
    return { type: 'pick', ids: best };
  }
  return { type: 'answer', v: raceAnswer(s, seat, level, rng) };
}

// The room's bot loop (shared/party/bots.js) asks each bot seat for its moves, best first.
export function botMoves(s, id, level, rng = Math.random) {
  const seat = botToMove(s);
  if (seat === null || s.players[seat].id !== id) return [];
  try { return [botMove(s, seat, rng)]; } catch { return []; }
}

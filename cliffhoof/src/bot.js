import { ranked } from '../../shared/party/bots.js';
import { MOUNTAINS, DICE, applyAction, groupTarget, score } from './rules.js';

// Data shape. A candidate is exactly the wire action { type: 'move', faces, groups }: the face values after turning
// spare 1s into other numbers, and the dice indices of each group. A seat values a position by its potential: points
// banked plus what its climbs, held summits and half-built sets are worth, discounted by how many turns remain.
// A seat's margin is its potential minus its rivals', and every candidate is valued by the margin after playing it
// out (the move phase is deterministic, so nothing hidden is read; the dice are on the table).

const PROGRESS = 0.7;
const SUMMIT = 0.55;
const SET = 0.8;
const END_ROUND = 0.35;
const TERMINAL = 60;

function partitions(items) {
  if (items.length === 0) return [[]];
  const [first, ...rest] = items;
  const out = [];
  for (const p of partitions(rest)) {
    out.push([[first], ...p]);
    p.forEach((_, i) => out.push(p.map((g, j) => (j === i ? [first, ...g] : g))));
  }
  return out;
}

const PARTITIONS = partitions([...Array(DICE).keys()]);

// Every distinct way to use these dice: which spare 1s become 2 to 6 (one 1 must stay, and equal 1s are
// interchangeable), then each partition with the groups that hit no mountain dropped.
export function candidates(dice) {
  const ones = dice.flatMap((d, i) => (d === 1 ? [i] : []));
  const faceSets = [[...dice]];
  const grow = (faces, from, left, next) => {
    for (let v = from; v <= 6; v++) {
      const f = [...faces];
      f[ones[next]] = v;
      faceSets.push(f);
      if (left > 1) grow(f, v, left - 1, next + 1);
    }
  };
  if (ones.length >= 2) grow([...dice], 2, ones.length - 1, 0);
  const seen = new Set();
  const out = [];
  for (const faces of faceSets) {
    for (const p of PARTITIONS) {
      const groups = p.filter((g) => groupTarget(faces, g) !== -1);
      const key = `${faces}|${groups.map((g) => g.join('')).sort()}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ type: 'move', faces, groups });
      }
    }
  }
  return out;
}

// Value of seat p's holdings for the turns it still has. `weight` is 1 mid-game; in the final round a seat that
// has no turn left keeps only what it banked.
function potential(g, p, weight) {
  let v = score(p);
  MOUNTAINS.forEach(({ n, height }, m) => {
    if (g.supply[m] === 0) return;
    if (p.pos[m] === height) v += weight * SUMMIT * n;
    else v += weight * PROGRESS * n * (p.pos[m] / height) ** 1.5;
  });
  if (g.bonuses.length) {
    const have = p.bonuses.length;
    const closer = p.tokens.filter((t) => t > have).length / MOUNTAINS.length;
    v += weight * SET * g.bonuses[0] * closer * closer;
  }
  return v;
}

export function margin(g, seat) {
  if (g.phase === 'over') return g.winners.includes(seat) ? TERMINAL / g.winners.length : -TERMINAL;
  const weightOf = (i) => (g.endTriggered ? (i >= g.turn ? END_ROUND : 0) : 1);
  const pots = g.players.map((p, i) => potential(g, p, weightOf(i)));
  const rivals = pots.filter((_, i) => i !== seat);
  const mean = rivals.reduce((a, b) => a + b, 0) / rivals.length;
  return pots[seat] - 0.7 * Math.max(...rivals) - 0.3 * mean;
}

// What the greedy table-mate sees: only its own gain, as a quick player counting steps and tokens would.
function greedy(g, before, seat) {
  const p = g.players[seat];
  return score(p) - score(before.players[seat]) + MOUNTAINS.reduce((sum, { n, height }, m) => sum + (p.pos[m] - before.players[seat].pos[m]) * n / height, 0);
}

/** The actions this seat could take now, best first: a roll when it owes one, else its candidate moves ranked. */
export function botMoves(g, seat, level, rng = Math.random) {
  if (g.phase === 'over' || g.turn !== seat) return [];
  if (g.phase === 'roll') return [{ type: 'roll' }];
  const value = new Map();
  for (const a of candidates(g.dice)) {
    let next;
    try { next = applyAction(g, seat, a); } catch { continue; }
    value.set(a, level === 'hard' ? margin(next, seat) : greedy(next, g, seat));
  }
  return ranked([...value.keys()], (a) => value.get(a), level, rng, level === 'hard' ? 0 : 0.35);
}

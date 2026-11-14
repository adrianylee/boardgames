import { LAST_SPACE, TRACK } from './data.ts';
import type { Color } from './data.ts';

export interface BagEntry { color: Color; value: number; count: number }
export interface PullStats {
  bagSize: number;
  whiteTotal: number;
  limit: number;
  /** Boomberry points you can still absorb before exploding. */
  room: number;
  explodeNext: number;
  explodeWithinTwo: number;
  /** Chance the next draw is a boomberry at all. */
  whiteNext: number;
  averageMove: number;
  rubyNext: number;
  /** Expected money if you stop now vs. after one more safe draw. */
  stopMoney: number;
  stopVp: number;
}

/**
 * Pull odds computed exactly over the unordered bag (draws are uniform without replacement).
 * Movement uses printed values, which ignores conditional bonuses such as toadstools and mandrakes.
 */
export function pullStats(bag: BagEntry[], whiteTotal: number, limit: number, lastPos: number): PullStats {
  const tokens = bag.flatMap(entry => Array.from({ length: entry.count }, () => entry));
  const n = tokens.length;
  const room = limit - whiteTotal;
  const explodes = (entry: BagEntry, extra = 0) => entry.color === 'white' && entry.value + extra > room;
  const bad = tokens.filter(entry => explodes(entry)).length;
  let safeTwice = 0;
  let pairs = 0;
  for (let i = 0; i < n; i++) {
    if (explodes(tokens[i])) continue;
    const used = tokens[i].color === 'white' ? tokens[i].value : 0;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      pairs++;
      if (!explodes(tokens[j], used)) safeTwice++;
    }
  }
  const totalPairs = n * (n - 1);
  const firstSafe = n ? (n - bad) / n : 0;
  const secondSafe = pairs ? safeTwice / pairs : 1;
  const move = (entry: BagEntry) => entry.color === 'loco' ? 1 : entry.value;
  const rubies = tokens.filter(entry => TRACK[Math.min(lastPos + move(entry), LAST_SPACE)][2] === 1).length;
  const stop = TRACK[Math.min(lastPos + 1, TRACK.length - 1)];
  return {
    bagSize: n,
    whiteTotal,
    limit,
    room,
    explodeNext: n ? bad / n : 0,
    explodeWithinTwo: n < 2 ? (n ? bad / n : 0) : 1 - firstSafe * (totalPairs ? secondSafe : 1),
    whiteNext: n ? tokens.filter(entry => entry.color === 'white').length / n : 0,
    averageMove: n ? tokens.reduce((sum, entry) => sum + move(entry), 0) / n : 0,
    rubyNext: n ? rubies / n : 0,
    stopMoney: stop[0],
    stopVp: stop[1],
  };
}

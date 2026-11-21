import assert from 'node:assert/strict';
import test from 'node:test';
import { pair } from '../public/engine.mjs';

function oracle(rounds, ids) {
  const wins = ids.map(() => 0);
  const played = ids.map(() => new Set());
  for (const round of rounds) for (const {a, b, winner} of round) {
    wins[winner]++;
    played[a].add(b);
    played[b].add(a);
  }
  let bestSum = Infinity, bestMax = Infinity;
  function visit(left, sum, widest) {
    if (sum > bestSum) return;
    if (!left.length) {
      if (sum < bestSum || widest < bestMax) {
        bestSum = sum;
        bestMax = widest;
      }
      return;
    }
    const [a, ...others] = left;
    for (const b of others) {
      if (played[a].has(b)) continue;
      const gap = Math.abs(wins[a] - wins[b]);
      visit(others.filter(id => id !== b), sum + gap, Math.max(widest, gap));
    }
  }
  visit(ids, 0, 0);
  return {wins, bestSum, bestMax};
}

test('spread unavoidable record differences across two one-win games', (t) => {
  const ids = Array.from({length: 12}, (_, id) => id);
  const rounds = [
    [[0, 1, 0], [2, 3, 2], [4, 5, 5], [6, 7, 7], [8, 9, 8], [10, 11, 10]],
    [[0, 2, 0], [1, 4, 4], [3, 9, 3], [5, 10, 5], [6, 11, 6], [7, 8, 7]],
    [[0, 7, 7], [1, 9, 9], [2, 11, 2], [3, 5, 3], [4, 8, 8], [6, 10, 6]],
  ].map(round => round.map(([a, b, winner]) => ({a, b, winner})));
  let seed = 589588491;
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  });
  const {wins, bestSum, bestMax} = oracle(rounds, ids);
  assert.deepEqual([bestSum, bestMax], [2, 1]);
  const gaps = pair(ids, rounds, 6).map(([a, b]) => Math.abs(wins[a] - wins[b]));
  assert.equal(gaps.reduce((sum, gap) => sum + gap, 0), bestSum);
  assert.equal(Math.max(...gaps), bestMax);
});

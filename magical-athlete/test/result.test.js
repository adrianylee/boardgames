import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, join, act, perRace, result, RACES } from '../src/engine.js';
import { autoAnswer } from '../src/race.js';
import { mulberry32 } from '../src/boards.js';

function table(n, seed = 5) {
  const s = createRoom('ABCD', 'P0', 'p0', seed);
  for (let i = 1; i < n; i++) join(s, 'P' + i, 'p' + i);
  act(s, 'p0', { type: 'start' });
  return s;
}
const unused = (p) => p.hand.filter((c) => !p.used.includes(c));
function playToFinal(s, rng, onStage = () => {}) {
  while (s.phase === 'draft') { const d = s.draft; act(s, s.players[d.order[d.at]].id, { type: 'draft', card: d.line[0] }); }
  for (let race = 0; race < RACES; race++) {
    onStage(s);
    s.players.forEach((p, i) => { if (!s.picks[i]) act(s, p.id, { type: 'pick', ids: unused(p).slice(0, perRace(s)) }); });
    while (s.phase === 'race') act(s, s.players[s.race.prompt.who].id, { type: 'answer', v: autoAnswer(s, rng) });
    onStage(s);
    act(s, 'p0', { type: 'next' });
  }
}

test('result is null in every phase before the final scores', () => {
  const s = table(3), seen = new Set();
  assert.equal(result(createRoom('ABCD', 'P0', 'p0', 1)), null);
  playToFinal(s, mulberry32(3), (g) => { seen.add(g.phase); assert.equal(result(g), null); });
  assert.ok(seen.has('pick') && seen.has('results'));
  assert.equal(s.phase, 'final');
});

test('result ranks every seat by points once the game is final', () => {
  const s = table(4);
  playToFinal(s, mulberry32(4));
  const r = result(s);
  assert.equal(r.kind, 'versus');
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map((x) => x.players), s.players.map((p) => [p.id]));
  for (const [i, side] of r.sides.entries()) assert.equal(side.place, 1 + s.players.filter((p) => p.points > s.players[i].points).length);
  assert.ok(r.sides.some((x) => x.place === 1));
});

test('tied players share a place and the next place is skipped', () => {
  const s = table(4);
  playToFinal(s, mulberry32(4));
  s.players.forEach((p, i) => { p.points = [7, 9, 9, 2][i]; });
  assert.deepEqual(result(s).sides.map((x) => x.place), [3, 1, 1, 4]);
  act(s, 'p0', { type: 'rematch' });
  assert.equal(result(s), null);
});

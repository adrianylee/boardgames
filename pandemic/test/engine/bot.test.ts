import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, reduce } from '../../src/engine/api.ts';
import { playBotGame } from './bot.ts';

test('300 seeded random-legal-move games across 2/3/4 players and 4/5/6 epidemics hold every invariant and terminate', { timeout: 600_000 }, () => {
  const outcomes: Record<string, number> = {};
  let totalSteps = 0;
  for (let i = 0; i < 300; i++) {
    const players = 2 + (i % 3);
    const epidemics = 4 + (Math.floor(i / 3) % 3);
    const { state, steps } = playBotGame(1000 + i, players, epidemics);
    assert.notEqual(state.status, 'playing', `game ${i} did not terminate in ${steps} steps`);
    const key = state.status === 'won' ? 'won' : `lost:${state.endReason}`;
    outcomes[key] = (outcomes[key] ?? 0) + 1;
    totalSteps += steps;
  }
  console.log('bot outcomes', JSON.stringify(outcomes), 'average steps', Math.round(totalSteps / 300));
  assert.ok(Object.keys(outcomes).length >= 2, 'the bot reaches more than one kind of ending');
});

test('60 games from a nearly-cured start exercise the winning path and every ending still terminates', { timeout: 600_000 }, () => {
  const outcomes: Record<string, number> = {};
  for (let i = 0; i < 60; i++) {
    const { state } = playBotGame(5000 + i, 2 + (i % 3), 4 + (i % 3), { easy: true });
    assert.notEqual(state.status, 'playing');
    const key = state.status === 'won' ? 'won' : `lost:${state.endReason}`;
    outcomes[key] = (outcomes[key] ?? 0) + 1;
  }
  console.log('easy bot outcomes', JSON.stringify(outcomes));
  assert.ok((outcomes.won ?? 0) > 0, 'at least one bot game is won');
});

test('replaying a recorded game from its seed reproduces the exact final state', () => {
  for (const seed of [3, 4, 5]) {
    const first = playBotGame(seed, 3, 5, { check: false });
    let g = createGame({ mode: 'base', seed, epidemics: 5, players: [1, 2, 3].map((i) => ({ id: `p${i}`, name: `P${i}` })) });
    for (const { actor, action } of first.actions) {
      const res = reduce(g, actor, action);
      assert.ok(res.ok);
      g = res.state;
    }
    assert.deepEqual(g, first.state);
  }
});

test('a state saved to JSON mid-game resumes identically', () => {
  const first = playBotGame(8, 4, 6, { check: false });
  const cut = Math.floor(first.actions.length / 2);
  let a = createGame({ mode: 'base', seed: 8, epidemics: 6, players: [1, 2, 3, 4].map((i) => ({ id: `p${i}`, name: `P${i}` })) });
  for (const { actor, action } of first.actions.slice(0, cut)) a = (reduce(a, actor, action) as { state: typeof a }).state;
  let b = JSON.parse(JSON.stringify(a)) as typeof a;
  for (const { actor, action } of first.actions.slice(cut)) {
    const ra = reduce(a, actor, action);
    const rb = reduce(b, actor, action);
    assert.ok(ra.ok && rb.ok);
    a = ra.state;
    b = rb.state;
  }
  assert.deepEqual(a, b);
  assert.deepEqual(a, first.state);
});

test('different seeds give different games', () => {
  const a = playBotGame(21, 3, 4, { check: false });
  const b = playBotGame(22, 3, 4, { check: false });
  assert.notDeepEqual(a.state.log, b.state.log);
});

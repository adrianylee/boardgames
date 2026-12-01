import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, reduce } from '../../src/engine/api.ts';
import { outcomeOf } from '../../src/engine/legacy/index.ts';
import { botRng } from '../engine/bot.ts';
import { playLegacyBotGame, randomOverlay, rtOf } from './bot.ts';

test('150 seeded legacy games (2/3/4 players, random scars, upgrades, relationships, panic, rules) hold every invariant and terminate', { timeout: 900_000 }, () => {
  const outcomes: Record<string, number> = {};
  const seen = { lost: 0, scars: 0, panic: 0, tableRules: 0, faded: 0 };
  let totalSteps = 0;
  for (let i = 0; i < 150; i++) {
    const { state, steps } = playLegacyBotGame(20_000 + i, 2 + (i % 3));
    assert.notEqual(state.status, 'playing', `game ${i} did not terminate in ${steps} steps`);
    const key = state.status === 'won' ? 'won' : `lost:${state.endReason}`;
    outcomes[key] = (outcomes[key] ?? 0) + 1;
    totalSteps += steps;
    const o = outcomeOf(state, state.players.map((p) => ({ playerId: p.id, characterId: `c-${p.id}` })), '2026-01-01');
    seen.lost += o.lostCharacters.length;
    seen.scars += o.scars.length;
    seen.panic += Object.values(o.panic).reduce((n, x) => n + (x ?? 0), 0);
    seen.faded += o.fadedCities?.length ?? 0;
    seen.tableRules += state.log.filter((e) => e.tag === 'tableRule').length;
  }
  console.log('legacy bot outcomes', JSON.stringify(outcomes), 'average steps', Math.round(totalSteps / 150), 'exercised', JSON.stringify(seen));
  assert.ok(Object.keys(outcomes).length >= 2, 'more than one kind of ending');
  for (const [k, n] of Object.entries(seen)) assert.ok(n > 0, `the bot games exercised ${k}`);
});

test('a legacy game replays exactly from its seed and survives a JSON round trip mid-game', () => {
  for (const seed of [31, 32, 33]) {
    const first = playLegacyBotGame(seed, 2 + (seed % 3), { check: false });
    const ov = randomOverlay(botRng(seed * 104729 + 7), 2 + (seed % 3));
    let a = createGame({ mode: 'legacy', seed, epidemics: 5, players: ov.seats.map((s) => ({ id: s.playerId, name: s.name })) }, ov);
    assert.deepEqual(a, first.start);
    const cut = Math.floor(first.actions.length / 2);
    for (const { actor, action } of first.actions.slice(0, cut)) a = (reduce(a, actor, action) as { state: typeof a }).state;
    let b = JSON.parse(JSON.stringify(a)) as typeof a;
    for (const { actor, action } of first.actions.slice(cut)) {
      const ra = reduce(a, actor, action);
      const rb = reduce(b, actor, action);
      assert.ok(ra.ok && rb.ok);
      a = ra.state;
      b = rb.state;
    }
    assert.deepEqual(a, first.state);
    assert.deepEqual(b, first.state);
    assert.deepEqual(rtOf(a).obligations, []);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, join, act, view } from '../src/engine.js';
import { botToMove, botMove, ERR } from '../src/bot.js';
import { mulberry32 } from '../src/boards.js';
import { invariants } from './helpers.js';

function botTable(levels, seed, humans = 1) {
  const s = createRoom('BOTS', 'Ann', 'ann', seed);
  for (let i = 1; i < humans; i++) join(s, 'H' + i, 'h' + i);
  for (const level of levels) act(s, 'ann', { type: 'addBot', level });
  return s;
}

// Bots play every seat except the human host, who only presses Start, Next race and so on.
function playGame(s, rng) {
  act(s, 'ann', { type: 'start' });
  for (let n = 0; s.phase !== 'final'; n++) {
    assert.ok(n < 20000, 'game did not end');
    if (s.phase === 'results') { act(s, 'ann', { type: 'next' }); continue; }
    const seat = botToMove(s);
    if (seat === null) {
      // The host owns seat 0; it plays like a bot would, through the same action path.
      s.players[0].bot = true; s.players[0].level = 'normal';
      const mine = botToMove(s);
      assert.equal(mine, 0, 'nobody is waiting on a bot or the host');
      act(s, 'ann', botMove(s, 0, rng));
      delete s.players[0].bot; delete s.players[0].level;
    } else act(s, s.players[seat].id, botMove(s, seat, rng));
    if (s.phase === 'race') invariants(s);
  }
}

test('host-only lobby actions for bots', () => {
  const s = createRoom('BOTS', 'Ann', 'ann', 1);
  join(s, 'Bob', 'bob');
  assert.throws(() => act(s, 'bob', { type: 'addBot', level: 'hard' }), /host/);
  assert.throws(() => act(s, 'ann', { type: 'addBot', level: 'insane' }), /Normal or Hard/);
  act(s, 'ann', { type: 'addBot', level: 'hard' });
  const bot = s.players[2];
  assert.match(bot.id, /^bot-/);
  assert.equal(bot.level, 'hard');
  const v = view(s, 'ann', ['ann']);
  assert.deepEqual([v.players[2].bot, v.players[2].level, v.players[2].online], [true, 'hard', true]);
  assert.throws(() => act(s, 'bob', { type: 'removeBot', seat: 2 }), /host/);
  assert.throws(() => act(s, 'ann', { type: 'removeBot', seat: 1 }), /not a bot/);
  act(s, 'ann', { type: 'removeBot', seat: 2 });
  assert.equal(s.players.length, 2);
  while (s.players.length < 8) act(s, 'ann', { type: 'addBot', level: 'normal' });
  assert.throws(() => act(s, 'ann', { type: 'addBot', level: 'normal' }), /full/);
  assert.equal(new Set(s.players.map((p) => p.name)).size, 8);
  act(s, 'ann', { type: 'start' });
  assert.throws(() => act(s, 'ann', { type: 'addBot', level: 'normal' }), /host can add a bot/);
});

test('a lone human starts a table with one bot, and bots vote for a new line-up', () => {
  const s = botTable(['normal'], 3);
  act(s, 'ann', { type: 'start' });
  act(s, 'ann', { type: 'refresh' });
  assert.equal(s.draft.refreshes, 1);
});

test('rematch keeps the bots', () => {
  const s = botTable(['hard'], 4);
  playGame(s, mulberry32(4));
  act(s, 'ann', { type: 'rematch' });
  assert.deepEqual([s.phase, s.players[1].bot, s.players[1].level], ['lobby', true, 'hard']);
});

for (const level of ['normal', 'hard']) {
  for (const [n, seed] of [[1, 11], [2, 12], [3, 13], [5, 14]]) {
    test(`${level} bots finish a whole game with ${n + 1} seats (seed ${seed})`, () => {
      const s = botTable(Array(n).fill(level), seed);
      playGame(s, mulberry32(seed));
      assert.equal(s.phase, 'final');
      assert.equal(s.results.length, 4);
    });
  }
}

test('error rates: hard slips rarely, normal often', () => {
  assert.ok(ERR.hard <= 0.03 && ERR.normal >= 0.2 && ERR.normal <= 0.25);
  const count = (level) => {
    let slips = 0, total = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const s = botTable([level], seed);
      act(s, 'ann', { type: 'start' });
      const best = botMove(s, s.draft.order[s.draft.at] === 0 ? 0 : 1, () => 0.99);
      if (s.draft.order[s.draft.at] === 0) { s.players[0].bot = true; s.players[0].level = level; }
      const seat = botToMove(s);
      if (seat === null) continue;
      total++;
      if (botMove(s, seat, mulberry32(seed)).card !== best.card) slips++;
    }
    return slips / total;
  };
  assert.ok(count('hard') < 0.1, 'hard');
  assert.ok(count('normal') > 0.1, 'normal');
});

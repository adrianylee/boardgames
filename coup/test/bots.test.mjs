import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoom, act, view } from '../src/engine.js';
import { botToMove, botMove } from '../src/bot.js';

function rngFrom(seed) {
  let x = seed >>> 0 || 1;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}


function play(n, levels, seed, variant = false) {
  const s = createRoom('BOTS', 'Host', 'h');
  s.players.length = 0;
  s.host = 'h';
  s.players.push({ id: 'h', name: 'Host', coins: 0, cards: [] });
  for (let i = 1; i < n; i++) act(s, 'h', { type: 'addBot', level: levels[i % levels.length] });
  s.players[0].bot = true; s.players[0].level = levels[0];
  act(s, 'h', { type: 'configure', variant });
  act(s, 'h', { type: 'start' });
  const rng = rngFrom(seed);
  let steps = 0;
  while (s.phase !== 'over' && steps++ < 5000) {
    const seat = botToMove(s);
    assert.ok(seat >= 0, 'a bot is always waited on in phase ' + s.phase);
    const a = botMove(s, seat, rng);
    act(s, s.players[seat].id, a);
    assert.equal(s.treasury + s.players.reduce((v, p) => v + p.coins, 0), 50);
  }
  assert.equal(s.phase, 'over');
  assert.equal(s.players.filter((p) => p.cards.some((c) => !c.revealed)).length, 1);
}

test('bot-only games finish at both levels, all sizes, several seeds', () => {
  for (const levels of [['normal'], ['hard'], ['normal', 'hard']])
    for (let n = 2; n <= 6; n++)
      for (let seed = 1; seed <= 12; seed++) play(n, levels, seed * 7919 + n);
});

test('two-player draft variant finishes with bots', () => {
  for (let seed = 1; seed <= 12; seed++) play(2, ['hard', 'normal'], seed * 104729, true);
});

test('host-only lobby actions, seat limit, and bot visibility', () => {
  const s = createRoom('BOTS', 'Host', 'h');
  act(s, 'h', { type: 'addBot', level: 'hard' });
  const id = s.players[1].id;
  assert.match(id, /^bot-/);
  assert.equal(view(s, 'h', ['h']).players[1].online, true);
  assert.equal(view(s, 'h', ['h']).players[1].level, 'hard');
  assert.throws(() => act(s, id, { type: 'addBot', level: 'normal' }), /host/);
  assert.throws(() => act(s, 'h', { type: 'addBot', level: 'insane' }), /Normal or Hard/);
  while (s.players.length < 6) act(s, 'h', { type: 'addBot', level: 'normal' });
  assert.throws(() => act(s, 'h', { type: 'addBot', level: 'normal' }), /six/);
  act(s, 'h', { type: 'removeBot', id });
  assert.equal(s.players.length, 5);
  assert.throws(() => act(s, 'h', { type: 'removeBot', id: 'h' }), /not at the table/);
});

test('bots survive a restart and hidden cards stay hidden in the view', () => {
  const s = createRoom('BOTS', 'Host', 'h');
  act(s, 'h', { type: 'addBot', level: 'normal' });
  act(s, 'h', { type: 'start' });
  assert.equal(view(s, 'h', ['h']).players[1].cards[0].role, null);
  s.phase = 'over'; s.winner = 'h';
  act(s, 'h', { type: 'restart' });
  assert.equal(s.players[1].bot, true);
  assert.equal(s.players[1].level, 'normal');
});

test('mistake rate tracks the level', () => {
  const rate = (level) => {
    let off = 0, total = 0;
    const rng = rngFrom(99);
    for (let i = 0; i < 400; i++) {
      const s = createRoom('BOTS', 'Host', 'h');
      act(s, 'h', { type: 'addBot', level });
      act(s, 'h', { type: 'start' });
      s.turn = 1;
      s.players[1].cards = [{ role: 'Duke', revealed: false }, { role: 'Captain', revealed: false }];
      const a = botMove(s, 1, rng);
      total++; if (a.action !== 'tax') off++;
    }
    return off / total;
  };
  assert.ok(rate('hard') < 0.08);
  assert.ok(rate('normal') > 0.12 && rate('normal') < 0.35);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { botMoves, botOwes, botStep, handle, partyRoom, result, viewFor, RoomError } from '../src/room-logic.js';
import { partyCommit } from '../src/party.js';
import { applyAction, createGame } from '../src/rules.js';

const ticket = { m: 'match-1', g: 'cliffhoof', a: true, b: 2, bl: 'hard', r: [{ p: 'u-host', n: 'Ana' }, { p: 'u-bel', n: 'Bel' }] };
const ctx = (token, extra = {}) => ({ token, now: 10_000, connected: () => false, skipAfterMs: 1000, seed: 9, ...extra });
const started = (t = ticket) => {
  const room = partyRoom('ABCDE', t, 0);
  const online = room.seats.filter((s) => !s.bot).map((s) => s.id);
  return partyCommit(room, online, () => handle(room, { t: 'start' }, ctx(room.seats[0].token)).room);
};

test('lobby bots fill the table up to four seats with their level and never block the lobby start', () => {
  const room = started();
  assert.equal(room.phase, 'playing');
  assert.deepEqual(room.seats.map((s) => s.bot ?? null), [null, null, 'hard', 'hard']);
  assert.ok(room.seats[2].name.endsWith('(bot)'));
  assert.equal(partyRoom('ABCDE', { ...ticket, b: 3, bl: 'bogus' }, 0).seats.length, 4, 'a full table takes no more bots');
  assert.equal(partyRoom('ABCDE', { ...ticket, b: 1, bl: 'normal' }, 0).seats[2].bot, 'normal');
});

test('bots show as connected, cannot be skipped or marked away, and only move on their own turn', () => {
  let room = started();
  room.game.turn = 2;
  assert.equal(viewFor(room, null, { connected: () => false, now: 0, skipAfterMs: 1, spectators: 0 }).seats[2].connected, true);
  assert.throws(() => handle(room, { t: 'skip' }, ctx(room.seats[0].token, { now: 999_999 })), RoomError);
  assert.deepEqual(botMoves(room, room.seats[0].id, 'hard'), [], 'a person has no bot moves');
  assert.deepEqual(botMoves(room, room.seats[2].id, 'hard'), [{ type: 'roll' }]);
  room.game.turn = 0;
  assert.equal(botOwes(room), false);
  assert.equal(botStep(room, ctx(null)), null);
});

test('a table of bots plays to the end through botStep, keeps its bots on rematch, and reports a result', () => {
  let room = started({ ...ticket, b: 3, bl: 'normal', r: [ticket.r[0]] });
  room.game.turn = 1;
  for (let i = 0; room.phase === 'playing'; i++) {
    assert.ok(i < 5000, 'the game ends');
    if (!botOwes(room)) {
      room.game = applyAction(room.game, room.game.turn, { type: 'skip' });
      if (room.game.phase === 'over') room.phase = 'over';
      continue;
    }
    const next = botStep(room, ctx(null));
    assert.ok(next, 'a bot always has a move the rules accept');
    room = next;
  }
  assert.ok(result(room));
  const again = handle(room, { t: 'rematch' }, ctx(room.seats[0].token)).room;
  assert.equal(again.seats.filter((s) => s.bot === 'normal').length, 3);
  assert.equal(createGame(again.seats, 1).players.length, 4);
});

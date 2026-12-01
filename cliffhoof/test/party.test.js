import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, partyRoom, result, RoomError } from '../src/room-logic.js';
import { partyCommit } from '../src/party.js';
import { places, rankWinners, score } from '../src/rules.js';
import { botMove } from './bot.js';

const ticket = { m: 'match-1', g: 'cliffhoof', a: true, r: [{ p: 'u-host', n: 'Ana' }, { p: 'u-bel', n: 'Bel' }, { p: 'bot-3', n: 'A very long goat herder name' }] };
const ctx = (token) => ({ token, now: 10_000, connected: () => true, skipAfterMs: 1000, seed: 7 });
const tokenOf = (room, id) => room.seats.find((s) => s.id === id).token;
const startFor = (room) => () => handle(room, { t: 'start' }, ctx(room.seats[room.hostSeat].token)).room;

function playToEnd(room) {
  let guard = 0;
  while (room.phase === 'playing') {
    const token = room.seats[room.game.turn].token;
    const action = room.game.phase === 'roll' ? { type: 'roll' } : botMove(room.game);
    room = handle(room, { t: 'act', action }, ctx(token)).room;
    assert.equal(result(room) === null, room.phase !== 'over', 'a result exists exactly when the game is over');
    assert.ok(++guard < 5000, 'the game ends');
  }
  return room;
}

test('a lobby ticket seats its roster in order, host first, with names fitted to the table', () => {
  const room = partyRoom('ABCDE', ticket, 0);
  assert.deepEqual(room.seats.map((s) => s.id), ['u-host', 'u-bel', 'bot-3']);
  assert.equal(room.hostSeat, 0);
  assert.equal(room.seats[2].name, 'A very long goat');
  assert.equal(room.phase, 'lobby');
  assert.equal(result(room), null);
});

test('the lobby Start starts the table only once every roster seat is connected', () => {
  let room = partyRoom('ABCDE', ticket, 0);
  room = partyCommit(room, ['u-host', 'u-bel'], startFor(room));
  assert.equal(room.phase, 'lobby');
  room = partyCommit(room, ['u-host', 'u-bel', 'bot-3'], startFor(room));
  assert.equal(room.phase, 'playing');
  assert.equal(result(room), null, 'no result right after the start');
});

test('a lobby table refuses newcomers and leaving', () => {
  const room = partyRoom('ABCDE', ticket, 0);
  assert.equal(handle(room, { t: 'hello', name: 'Zed', token: null }, ctx(null)).welcome.token, null, 'a stranger only watches');
  assert.throws(() => handle(room, { t: 'leave' }, ctx(tokenOf(room, 'u-bel'))), RoomError);
});

test('a finished game reports every seat placed by the rules ranking, once per game', () => {
  let room = partyRoom('ABCDE', ticket, 0);
  room = partyCommit(room, ['u-host', 'u-bel', 'bot-3'], startFor(room));
  room = playToEnd(room);
  const r = result(room);
  assert.equal(r.kind, 'versus');
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map((s) => s.players[0]), room.seats.map((s) => s.id));
  const winners = rankWinners(room.game).map((i) => room.seats[i].id);
  assert.deepEqual(r.sides.filter((s) => s.place === 1).map((s) => s.players[0]), winners);
  assert.deepEqual(r.sides.map((s) => s.place), places(room.game));
  assert.deepEqual(r.scores, Object.fromEntries(room.seats.map((s, i) => [s.id, score(room.game.players[i])])));

  room = partyCommit(room, [], () => assert.fail('no autostart after the game'));
  room = partyCommit(room, [], () => assert.fail('no autostart after the game'));
  assert.deepEqual(room.party.outbox.map((o) => [o.match, o.game, o.seq]), [['match-1', 'cliffhoof', 0]]);
  assert.deepEqual(room.party.outbox[0].result, r);

  room = handle(room, { t: 'rematch' }, ctx(room.seats[room.hostSeat].token)).room;
  room = partyCommit(room, [], () => assert.fail('a rematch needs no lobby Start'));
  room = partyCommit(playToEnd(room), [], () => {});
  assert.deepEqual(room.party.outbox.map((o) => o.seq), [0, 1], 'the rematch reports with the next seq');
});

test('places share a place on a full tie and count players ahead otherwise', () => {
  const player = (tokens, pos = [0, 0, 0, 0, 0, 0]) => ({ tokens, bonuses: [], pos });
  const s = { players: [player([1, 0, 0, 0, 0, 0]), player([0, 0, 0, 0, 0, 1]), player([1, 0, 0, 0, 0, 0]), player([0, 0, 0, 0, 0, 0])] };
  assert.deepEqual(places(s), [2, 1, 2, 4]);
});

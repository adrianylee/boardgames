import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, applyAction, expirePhase, newRoom, result, roomView } from '../src/game/room.mjs';
import { partyStep, seatTicket } from '../src/party.mjs';

const questions = {
  a: { prompt: 'How many?', answer: 10, unit: 'days', category: 'Test', source: { url: 'https://example.com/' } },
  b: { prompt: 'How long?', answer: 50, unit: 'days', category: 'Test', source: { url: 'https://example.com/' } },
};
const deps = { getQuestion: (id) => questions[id], drawQuestions: () => ['a', 'b'], odds: (distance) => Math.min(distance + 2, 5) };
const act = (room, id, payload, now = 0) => applyAction(room, room.players.find((p) => p.id === id), payload, now, deps);
const chip = (slotId, extra = 0) => ({ slotId, extra });

// One round where every guess is too high (the answer is 10), so only `right` bet on the slot that pays.
function playRound(room, right, now) {
  const ids = room.players.map((p) => p.id);
  act(room, room.pickerId, { type: 'choose', round: room.round, index: 0 }, now);
  ids.forEach((id, i) => act(room, id, { type: 'guess', round: room.round, value: 20 + i }, now));
  expirePhase(room, room.deadline, deps);
  for (const id of ids) {
    const slot = right.includes(id) ? 'all-too-high' : room.board.find((entry) => entry.id !== 'all-too-high').id;
    act(room, id, { type: 'wagers', round: room.round, chips: [chip(slot), chip(slot)] }, room.deadline - 1);
  }
  expirePhase(room, room.deadline, deps);
}

function table(count, settings = {}) {
  const room = newRoom('TEST', 0);
  for (let i = 0; i < count; i += 1) addPlayer(room, { id: 'p' + i, name: 'Player ' + i, auth: 'a' + i, color: i }, 0);
  act(room, 'p0', { type: 'settings', settings: { rounds: 1, guessSeconds: 15, betSeconds: 15, ...settings } });
  act(room, 'p0', { type: 'start' });
  return room;
}

test('result is null until the last round is settled, then places players by bank with the shown winners first', () => {
  const room = table(3);
  assert.equal(result(room), null);
  playRound(room, ['p1'], 0);
  assert.equal(room.phase, 'finished');
  const view = roomView(room, room.players[0], deps, new Set(), 0);
  assert.deepEqual(view.winners, ['p1']);
  assert.deepEqual(result(room), { kind: 'versus', mode: null, sides: [
    { players: ['p0'], place: 2 }, { players: ['p1'], place: 1 }, { players: ['p2'], place: 2 },
  ], scores: Object.fromEntries(room.players.map((p) => [p.id, p.bank])) });
  assert.ok(result(room).scores.p1 > result(room).scores.p0, 'the winner banks the most');
});

test('tied banks share first place, PVP games carry their own mode, and a lone finisher reports nothing', () => {
  const tied = table(2);
  playRound(tied, ['p0', 'p1'], 0);
  assert.deepEqual(result(tied).sides.map((side) => side.place), [1, 1]);

  const brawl = table(2);
  playRound(brawl, ['p0'], 0);
  brawl.settings.pvp = true;
  assert.equal(result(brawl).mode, 'pvp');

  act(tied, 'p1', { type: 'leave' });
  assert.equal(result(tied), null);
});

const ticket = (you, extra = {}) => ({
  m: 'match-1', g: 'wits-and-wagers', c: 'ABCD', you,
  r: [{ p: 'host', n: 'Ada' }, { p: 'guest', n: 'ada' }, { p: 'third', n: 'A name far longer than this table allows' }], ...extra,
});
const everyone = new Set(['host', 'guest', 'third']);

test('a ticket seats the roster with the party host as table host and gives every seat a legal, unique name', () => {
  const room = seatTicket(null, ticket('guest'), 'guest-auth', 0);
  assert.equal(room.code, 'ABCD');
  assert.equal(room.hostId, 'host');
  assert.deepEqual(room.players.map((p) => [p.id, p.name, p.color]), [['host', 'Ada', 0], ['guest', 'ada 2', 1], ['third', 'A name far longer th', 2]]);
  assert.deepEqual(room.players.map((p) => p.auth), [null, 'guest-auth', null]);
  assert.equal(seatTicket(room, ticket('host'), 'host-auth', 0), room);
  assert.throws(() => seatTicket(room, ticket('stranger'), 'x', 0), /not seated/);
  assert.throws(() => seatTicket(room, ticket('host', { m: 'match-2' }), 'x', 0), /busy/);
  assert.throws(() => seatTicket(newRoom('ABCD', 0), ticket('host'), 'x', 0), /busy/);
});

test('the lobby Start begins the game once everyone is at the table, and each finished game reports once', () => {
  const room = seatTicket(null, ticket('host'), 'h', 0);
  assert.equal(partyStep(room, new Set(['host', 'guest']), 0, deps), false);
  assert.equal(room.phase, 'lobby');
  assert.equal(partyStep(room, everyone, 0, deps), true);
  assert.equal(room.phase, 'choose');
  assert.equal(partyStep(room, everyone, 0, deps), false);
  assert.deepEqual(room.party.outbox, []);

  room.settings.rounds = 1;
  playRound(room, ['guest'], 0);
  assert.equal(partyStep(room, everyone, 0, deps), true);
  assert.equal(partyStep(room, everyone, 0, deps), false);
  assert.deepEqual(room.party.outbox, [{ match: 'match-1', game: 'wits-and-wagers', seq: 0, result: result(room) }]);
  assert.deepEqual(room.party.outbox[0].result.sides.find((side) => side.place === 1).players, ['guest']);

  for (const id of everyone) applyAction(room, room.players.find((p) => p.id === id), { type: 'replay', round: room.round }, 0, deps, everyone);
  assert.equal(room.phase, 'lobby');
  assert.equal(partyStep(room, everyone, 0, deps), true);
  assert.equal(room.phase, 'choose');
  assert.equal(room.party.seq, 1);
});

test('a table that needs setup keeps its own Start, and a standalone room is left alone', () => {
  const room = seatTicket(null, ticket('host', { a: false }), 'h', 0);
  assert.equal(partyStep(room, everyone, 0, deps), false);
  assert.equal(room.phase, 'lobby');

  const standalone = newRoom('TEST', 0);
  for (const id of ['a', 'b']) addPlayer(standalone, { id, name: id, auth: id }, 0);
  assert.equal(partyStep(standalone, new Set(['a', 'b']), 0, deps), false);
  assert.equal(standalone.phase, 'lobby');
});

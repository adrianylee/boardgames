import test from 'node:test';
import assert from 'node:assert/strict';
import { partyStep, seatTicket } from '../src/party.mjs';
import { applyAction } from '../src/game/room.mjs';

const questions = Object.fromEntries(['a', 'b', 'c', 'd'].map((id, i) => [id, { prompt: id, answer: 10 + i, unit: 'days', category: 'Test', source: { url: 'https://example.com/' } }]));
const deps = { getQuestion: (id) => questions[id], drawQuestions: (count) => Object.keys(questions).slice(0, count), odds: (distance) => Math.min(distance + 2, 5) };
const roster = [{ p: 'host', n: 'Ada', c: { color: 7 } }, { p: 'guest', n: 'Bo', c: { color: 0 } }, { p: 'third', n: 'Cy', c: { color: 19 } }];
const ticket = (o, r = roster) => ({ m: 'm1', g: 'wits-and-wagers', c: 'ABCD', you: 'host', r, o, a: true });

test('the hub lobby settings and chip colours reach the table, which then starts by itself', () => {
  const options = { autoRounds: false, rounds: 5, guessSeconds: 45, pvp: true, pvpBetSeconds: 40, questionChoices: 4,
    catMusic: 0, catScience: 50, diffEasy: 10, diffMedium: 20, diffHard: 70 };
  const room = seatTicket(null, ticket(options), 'h', 0, deps);
  assert.deepEqual(room.players.map((p) => p.color), [7, 0, 19], 'picked colours win over seating order');
  assert.equal(room.settings.rounds, 5);
  assert.equal(room.settings.autoRounds, false);
  assert.equal(room.settings.guessSeconds, 45);
  assert.equal(room.settings.pvp, true);
  assert.equal(room.settings.betSeconds, 40);
  assert.equal(room.settings.questionChoices, 4);
  assert.equal(room.settings.categories.Music, 0);
  assert.equal(room.settings.categories.Science, 50);
  assert.equal(room.settings.categories.NBA, 5, 'unset weights keep their defaults');
  assert.deepEqual(room.settings.difficulties, { easy: 10, medium: 20, hard: 70 });
  assert.equal(room.phase, 'lobby');
  partyStep(room, new Set(['host', 'guest', 'third']), 0, deps);
  assert.equal(room.phase, 'choose', 'no second setup page: the game started');
  assert.equal(room.options.length, 4, 'the starter is offered the chosen number of questions');
});

test('without options the table keeps its defaults, and a colour clash falls to the unpicked seat', () => {
  const room = seatTicket(null, ticket({}, roster.map((r) => ({ p: r.p, n: r.n, c: {} }))), 'h', 0, deps);
  assert.equal(room.settings.autoRounds, true);
  assert.equal(room.settings.rounds, 6);
  assert.equal(room.settings.betSeconds, 20);
  const clash = seatTicket(null, ticket({}, [{ p: 'host', n: 'Ada', c: {} }, { p: 'guest', n: 'Bo', c: { color: 0 } }]), 'h', 0, deps);
  assert.deepEqual(clash.players.map((p) => p.color), [1, 0]);
});

test('an all-zero question mix does not stop the table opening', () => {
  const zeros = Object.fromEntries(['Music', 'Culture', 'Sports', 'NBA', 'Business', 'Science', 'Technology', 'Everyday', 'Geography', 'Demographics'].map((k) => ['cat' + k, 0]));
  const room = seatTicket(null, ticket(zeros), 'h', 0, deps);
  assert.equal(room.settings.categories.Science, 20);
});

const late = (n, you, o = {}) => ({ m: 'm1', g: 'wits-and-wagers', c: 'ABCD', you, a: false, o,
  r: Array.from({ length: n }, (_, i) => ({ p: 'p' + i, n: 'P' + i, c: {} })) });
const tableReports = (room) => room.party.outbox.filter((report) => report.table);

test('a latecomer is seated while the table is in setup, and the table does not start for them', () => {
  let room = seatTicket(null, late(1, 'p0'), 'h0', 0, deps);
  room = seatTicket(room, late(2, 'p1'), 'h1', 0, deps);
  partyStep(room, new Set(['p0', 'p1']), 0, deps);
  assert.deepEqual(room.players.map((p) => p.id), ['p0', 'p1']);
  assert.equal(room.phase, 'lobby');
  assert.equal(tableReports(room).at(-1).table, 'open');
  assert.equal(room.settings.rounds, 4, 'rounds follow the player count while auto');
});

test('a latecomer keeps the chip colour picked in the hub when it is free', () => {
  let room = seatTicket(null, late(1, 'p0'), 'h0', 0, deps);
  const t = late(2, 'p1');
  t.r[1].c = { color: 9 };
  room = seatTicket(room, t, 'h1', 0, deps);
  assert.equal(room.players[1].color, 9);
});

test('the host own Start begins the game, the hub hears it once, and later tickets are refused', () => {
  let room = seatTicket(null, late(1, 'p0'), 'h0', 0, deps);
  for (let n = 2; n <= 3; n++) room = seatTicket(room, late(n, 'p' + (n - 1)), 'h' + n, 0, deps);
  const online = new Set(['p0', 'p1', 'p2']);
  partyStep(room, online, 0, deps);
  assert.equal(room.phase, 'lobby');
  applyAction(room, room.players[0], { type: 'start' }, 0, deps, online);
  assert.notEqual(room.phase, 'lobby');
  partyStep(room, online, 0, deps);
  partyStep(room, online, 0, deps);
  assert.equal(tableReports(room).filter((report) => report.table === 'begun').length, 1);
  assert.throws(() => seatTicket(room, late(4, 'p3'), 'h3', 0, deps), /already started/);
  assert.equal(room.players.length, 3);
});

test('a full table refuses the next ticket and reports full', () => {
  let room = seatTicket(null, late(1, 'p0'), 'h0', 0, deps);
  for (let n = 2; n <= 20; n++) room = seatTicket(room, late(n, 'p' + (n - 1)), 'h' + n, 0, deps);
  partyStep(room, new Set(), 0, deps);
  assert.equal(tableReports(room).at(-1).table, 'full');
  assert.throws(() => seatTicket(room, late(21, 'p20'), 'h21', 0, deps), /full/);
  assert.equal(room.players.length, 20);
});

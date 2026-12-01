import test from 'node:test';
import assert from 'node:assert/strict';
import { partyStep, seatTicket } from '../src/party.mjs';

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

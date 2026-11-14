import test from 'node:test';
import assert from 'node:assert/strict';
import { addPlayer, applyAction, expirePhase, newRoom, roomView, updatePresence } from '../src/game/room.mjs';

const questions = {
  a: { prompt: 'How many?', answer: 10, unit: 'days', category: 'Test', source: { url: 'https://example.com/' } },
  b: { prompt: 'How long?', answer: 50, unit: 'days', category: 'Test', source: { url: 'https://example.com/' } },
};
const deps = {
  getQuestion: (id) => questions[id],
  drawQuestions: () => ['a', 'b'],
  odds: (distance) => Math.min(distance + 2, 5),
};
const playerData = (i, color = i) => ({ id: 'player-' + i, name: 'Player ' + i, auth: 'private-' + i, color });
function create(count = 2) {
  const room = newRoom('TEST', 0);
  for (let i = 0; i < count; i += 1) addPlayer(room, playerData(i), 0);
  return room;
}
const action = (room, i, payload, now = 0) => applyAction(room, room.players[i], payload, now, deps);
const configure = (room, rounds = 2) => action(room, 0, {
  type: 'settings', settings: { rounds, guessSeconds: 15, betSeconds: 15 },
});
const show = (room, i = 0) => roomView(room, room.players[i], deps, new Set(), 0);
const start = (room) => action(room, 0, { type: 'start' });
const pick = (room, index = 0, i = 0) => action(room, i, { type: 'choose', round: room.round, index });
const ready = (room, i) => action(room, i, { type: 'ready', round: room.round });
const bet = (room, i, chips, lock = false) => action(room, i, { type: 'wagers', round: room.round, chips, lock });
const chip = (slotId, extra = 0) => ({ slotId, extra });

test('host authority, two-player minimum, and exclusive color claims', () => {
  const room = create(1);
  assert.throws(() => start(room), /Two players/);
  assert.throws(() => addPlayer(room, playerData(1, 0), 0), /taken/);
  addPlayer(room, playerData(1), 0);
  assert.throws(() => action(room, 1, { type: 'start' }), /host/);
  configure(room);
  start(room);
  assert.equal(room.phase, 'choose');
  assert.equal(room.deadline, 15_000);
  assert.throws(() => configure(room), /lobby/);
});

test('20 seats fit and leaving releases a color and transfers the host', () => {
  const room = create(20);
  assert.throws(() => addPlayer(room, playerData(20, 0), 0), /full/);
  action(room, 0, { type: 'leave' });
  assert.equal(room.hostId, 'player-1');
  addPlayer(room, playerData(20, 0), 0);
  assert.equal(room.players.filter((p) => !p.left).length, 20);
});

test('only the rotating picker gets two prompts, and no answers or source URLs are sent before reveal', () => {
  const room = create();
  configure(room);
  start(room);
  assert.deepEqual(show(room).choices.map((q) => q.prompt), ['How many?', 'How long?']);
  assert.deepEqual(show(room, 1).choices, []);
  assert.ok(show(room).choices.every((q) => q.answer === undefined && q.source === undefined));
  assert.throws(() => pick(room, 0, 1), /another player/);
  pick(room, 1);
  assert.equal(show(room, 1).question.prompt, 'How long?');
  assert.equal(show(room).result, null);
  assert.ok(!JSON.stringify(show(room)).includes('private-'));
  expirePhase(room, 15_000, deps);
  expirePhase(room, 30_000, deps);
  assert.equal(show(room).result.answer, 50);
  assert.equal(show(room).result.source.url, 'https://example.com/');
  ready(room, 0);
  assert.equal(room.phase, 'reveal');
  ready(room, 1);
  assert.equal(room.phase, 'choose');
  assert.equal(show(room).pickerId, 'player-1');
});

test('bets stay editable until the deadline and the latest wagers settle', () => {
  const room = create();
  configure(room);
  start(room);
  pick(room);
  action(room, 0, { type: 'guess', round: 1, value: 8 });
  action(room, 1, { type: 'guess', round: 1, value: 11 });
  assert.equal(show(room, 1).myGuess, 11);
  assert.deepEqual(show(room, 1).board, []);
  assert.equal(expirePhase(room, 14_999, deps), false);
  assert.equal(expirePhase(room, 15_000, deps), true);
  room.players[0].bank = 1000;
  bet(room, 0, [chip('guess-1', 500), null]);
  assert.deepEqual(show(room, 1).placed['player-0'][0], chip('guess-1', 500));
  assert.equal(show(room, 1).players[0].risk, 500);
  assert.throws(() => bet(room, 0, [chip('guess-0', 500), chip('guess-1', 600)]), /enough money/);
  bet(room, 0, [chip('guess-0', 500), chip('guess-1', 100)], true);
  assert.equal(room.phase, 'bet');
  assert.deepEqual(show(room, 1).placed['player-0'][0], chip('guess-0', 500));
  bet(room, 1, [chip('guess-1'), chip('guess-1')], true);
  assert.equal(room.phase, 'bet');
  bet(room, 0, [chip('guess-0', 500), chip('guess-1', 100)]);
  assert.equal(expirePhase(room, 29_999, deps), false);
  assert.equal(expirePhase(room, 30_000, deps), true);
  assert.equal(room.phase, 'reveal');
  assert.deepEqual(show(room).result.results[0], { id:'player-0', bank:3000, profit:1800, lost:100, bonus:300, change:2000 });
});

test('joins during guessing can play and joins during betting wait until the next round', () => {
  const room = create();
  configure(room);
  start(room);
  pick(room);
  addPlayer(room, playerData(2), 10);
  action(room, 2, { type: 'guess', round: 1, value: 9 });
  expirePhase(room, 15_000, deps);
  addPlayer(room, playerData(3), 16_000);
  assert.equal(show(room, 3).players.at(-1).active, false);
  assert.throws(() => bet(room, 3, [null, null]), /next round/);
  expirePhase(room, 30_000, deps);
  for (const i of [0, 1, 2]) ready(room, i);
  assert.equal(show(room, 3).players.at(-1).active, true);
});

test('the final tie appears immediately and every connected player votes to replay', () => {
  const room = create();
  configure(room, 1);
  start(room);
  pick(room);
  action(room, 0, { type: 'guess', round: 1, value: 20 });
  action(room, 1, { type: 'guess', round: 1, value: 21 });
  expirePhase(room, 15_000, deps);
  for (const i of [0, 1]) bet(room, i, [chip('all-too-high'), chip('all-too-high')]);
  expirePhase(room, 30_000, deps);
  assert.equal(room.phase, 'finished');
  assert.deepEqual(show(room).winners, ['player-0', 'player-1']);
  assert.equal(room.players[0].bank, 800);
  action(room, 0, { type: 'reset' });
  assert.equal(room.phase, 'finished');
  action(room, 1, { type: 'reset' });
  assert.equal(room.phase, 'lobby');
  assert.equal(room.settings.rounds, 1);
  assert.equal(room.players[0].bank, 0);
});

test('unsubmitted drafts finalize at expiry and drawings appear when betting opens', () => {
  const room = create();
  configure(room);
  start(room);
  pick(room);
  action(room, 0, { type: 'guess', round: 1, value: 8 });
  action(room, 0, { type: 'draw', round: 1, drawing: 'AABB' });
  action(room, 1, { type: 'guessDraft', round: 1, value: 10 });
  assert.equal(show(room, 1).myGuess, null);
  assert.equal(show(room, 1).myDraft, 10);
  assert.deepEqual(show(room, 1).drawings, {});
  assert.equal(show(room, 0).myDrawing, 'AABB');
  expirePhase(room, 15_000, deps);
  assert.deepEqual(room.board.slice(1).map((slot) => slot.value), [8, 10]);
  assert.equal(show(room, 1).drawings['player-0'], 'AABB');
  expirePhase(room, 30_000, deps);
  assert.equal(show(room, 1).drawings['player-0'], 'AABB');
  ready(room, 0);
  ready(room, 1);
  assert.deepEqual(room.drawings, {});
});

test('disconnects release the ready gate and skip a picker without deleting the seat', () => {
  const room = create(3);
  configure(room);
  start(room);
  assert.equal(room.pickerId, 'player-0');
  const online = new Set(['player-1', 'player-2']);
  updatePresence(room, online, 500, deps);
  assert.equal(room.pickerId, 'player-1');
  pick(room, 0, 1);
  expirePhase(room, 15_000, deps, online);
  expirePhase(room, 30_000, deps, online);
  applyAction(room, room.players[1], { type:'ready', round:1 }, 31_000, deps, online);
  updatePresence(room, new Set(['player-1']), 31_001, deps);
  assert.equal(room.round, 2);
  assert.equal(room.pickerId, 'player-1');
  assert.equal(room.players.length, 3);
});

test('nudge is private to the sender and connected unready players, with per-sender counters', () => {
  const room = create(4);
  configure(room);
  start(room);
  pick(room);
  expirePhase(room, 15_000, deps);
  expirePhase(room, 30_000, deps);
  const online = new Set(['player-0', 'player-1', 'player-2']);
  applyAction(room, room.players[2], { type: 'ready', round: 1 }, 30_010, deps, online);
  for (const now of [30_300, 30_600]) {
    applyAction(room, room.players[0], { type: 'nudge', round: 1 }, now, deps, online);
  }
  assert.deepEqual(roomView(room, room.players[1], deps, online, 30_601).reactions.map((event) => event.count), [1, 2]);
  assert.equal(roomView(room, room.players[2], deps, online, 30_601).reactions.length, 0);
  assert.equal(roomView(room, room.players[3], deps, online, 30_601).reactions.length, 0);
  assert.equal(roomView(room, room.players[0], deps, online, 35_200).reactions.length, 0);
});

test('lobby colors stay unique and chat and slogans carry into the game', () => {
  const room = create();
  assert.throws(() => action(room, 0, { type:'color', color:1 }), /taken/);
  action(room, 0, { type:'color', color:5 });
  action(room, 0, { type:'chat', text:'Hello table!' });
  action(room, 0, { type:'slogan', text:'All in' });
  start(room);
  assert.throws(() => action(room, 0, { type:'color', color:6 }), /locked/);
  assert.equal(show(room, 1).chat[0].text, 'Hello table!');
  assert.equal(show(room, 1).players[0].slogan, 'All in');
  assert.equal(show(room, 1).players[0].color, 5);
});

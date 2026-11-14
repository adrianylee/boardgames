import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeck, CATEGORY_WEIGHTS, DIFFICULTY_WEIGHTS } from '../src/game/deck.mjs';
import { addPlayer, applyAction, expirePhase, newRoom, updatePresence } from '../src/game/room.mjs';

function fixture(count = 3) {
  const room = newRoom('MIXA', 0);
  const cards = Array.from({ length: 50 }, (_, i) => ({
    id: String(i), category: i < 20 ? 'Business' : 'Sports',
    difficulty: i % 2 ? 'easy' : 'hard', answer: 20,
  }));
  const deps = createDeck(cards, () => 0);
  const add = (id) => addPlayer(room, { id, name: id, auth: id }, 0);
  const ids = ['A', 'B', 'C'].slice(0, count);
  ids.forEach(add);
  const act = (id, action, now = 0, online) => applyAction(room, room.players.find((p) => p.id === id), action, now, deps, online);
  return { room, deps, add, act };
}

test('round defaults follow lobby membership and host choices and mixes persist across rematches', () => {
  const { room, deps, add, act } = fixture();
  assert.equal(room.settings.rounds, 6);
  act('C', { type: 'leave' });
  assert.equal(room.settings.rounds, 4);
  add('C');
  const categories = Object.fromEntries(Object.keys(CATEGORY_WEIGHTS).map((key) => [key, key === 'Business' ? 100 : 0]));
  const difficulties = { easy: 0, medium: 0, hard: 100 };
  const settings = { ...room.settings, autoRounds: false, rounds: 60, questionChoices: 4, categories, difficulties };
  assert.throws(() => act('B', { type: 'settings', settings }), /host/);
  assert.throws(() => act('A', { type: 'settings', settings: { ...settings, rounds: 61 } }), /60/);
  assert.throws(() => act('A', { type: 'settings', settings: { ...settings, difficulties: { easy: 0, medium: 0, hard: 0 } } }), /positive/);
  assert.throws(() => act('A', { type: 'settings', settings: { ...settings, difficulties: { easy: 0, medium: 100, hard: 0 } } }), /No questions match/);
  act('A', { type: 'settings', settings });
  assert.equal(room.settings.rounds, 60);
  act('A', { type: 'settings', settings: { ...settings, rounds: 1 } });
  act('A', { type: 'start' });
  assert.equal(room.options.length, 4);
  assert.equal(new Set(room.options).size, 4);
  assert.ok(room.options.every((id) => deps.getQuestion(id).category === 'Business' && deps.getQuestion(id).difficulty === 'hard'));
  add('D');
  assert.equal(room.settings.rounds, 1);
  assert.equal(room.matSeats, 3);
  act('A', { type: 'choose', round: 1, index: 3 });
  expirePhase(room, 30_000, deps);
  expirePhase(room, 60_000, deps);
  assert.equal(room.phase, 'finished');
  const online = new Set(['A', 'B', 'D']);
  act('A', { type: 'reset', round: 1 }, 61_000, online);
  act('B', { type: 'reset', round: 1 }, 61_000, online);
  assert.equal(room.phase, 'finished');
  updatePresence(room, new Set(['A', 'B']), 61_100, deps);
  assert.equal(room.phase, 'lobby');
  assert.deepEqual(room.settings.categories, categories);
  assert.deepEqual(room.settings.difficulties, difficulties);
  assert.equal(room.settings.questionChoices, 4);
  assert.equal(room.settings.rounds, 1);
  assert.deepEqual(newRoom('MIXB', 0).settings.difficulties, DIFFICULTY_WEIGHTS);
});

test('only guessing seats can bet during the default twenty-second window', () => {
  const { room, deps, act } = fixture();
  act('A', { type: 'start' });
  act('A', { type: 'choose', round: 1, index: 0 });
  act('A', { type: 'guessDraft', round: 1, value: 10 });
  expirePhase(room, 30_000, deps);
  const wager = { type: 'wagers', round: 1, chips: [{ slotId: 'all-too-high', extra: 0 }, { slotId: 'all-too-high', extra: 0 }], lock: true };
  assert.throws(() => act('B', wager), /Submit a guess/);
  act('A', wager, 31_000);
  assert.equal(room.phase, 'bet');
  assert.equal(room.deadline, 50_000);
  expirePhase(room, 50_000, deps);
  assert.equal(room.phase, 'reveal');
});

test('congratulations share a table-wide streak with a two-second idle reset', () => {
  const { room, act } = fixture();
  room.phase = 'finished';
  room.round = 1;
  for (const [id, now] of [['A', 100], ['B', 600], ['A', 2400], ['C', 4400]]) {
    act(id, { type: 'congratulate', round: 1 }, now);
  }
  assert.deepEqual(room.reactions.map((e) => e.count), [1, 2, 3, 1]);
});

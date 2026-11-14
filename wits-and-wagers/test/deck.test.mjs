import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeck } from '../src/game/deck.mjs';

test('a game draws different cards and spreads categories before reusing one', () => {
  const questions = [
    { id: '0', category: 'Art' }, { id: '1', category: 'Art' },
    { id: '2', category: 'Music' }, { id: '3', category: 'Music' },
    { id: '4', category: 'Science' }, { id: '5', category: 'Science' },
  ];
  const deck = createDeck(questions, () => 0);
  const draws = deck.drawQuestions(5, ['0']);
  assert.equal(new Set(draws).size, 5);
  assert.ok(!draws.includes('0'));
  assert.equal(new Set(draws.slice(0, 3).map((id) => deck.getQuestion(id).category)).size, 3);
  assert.notEqual(deck.getQuestion(draws[2]).category, deck.getQuestion(draws[3]).category);
  assert.throws(() => deck.getQuestion('missing'), /not found/);
});

test('a casual prompt leads each draw and retired cards only resolve saved rounds', () => {
  const ordinary = { id: 'old', category: 'World' };
  const casual = { id: 'new', category: 'Everyday Life', casual: true };
  const retired = { id: 'retired', category: 'Science' };
  const deck = createDeck([ordinary, casual], () => 0, [retired]);
  assert.deepEqual(deck.drawQuestions(2, [], ['old']), ['new', 'old']);
  assert.equal(deck.getQuestion('retired'), retired);
});

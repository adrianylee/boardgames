import assert from 'node:assert/strict';
import test from 'node:test';
import { makeSupply, takeFromSupply } from '../src/game/supply.ts';

// A scripted deck: makeSupply shuffles with `random`, so build the row by hand instead.
const row = (stacks, deck) => ({ stacks: stacks.map(([id, count]) => ({ id, count })), deck: [...deck] });

test('market: buying from a stack that still has copies draws nothing', () => {
  const r = row([['a', 2], ['b', 1], ['c', 1], ['d', 1], ['e', 1]], ['a', 'f']);
  takeFromSupply(r, 'a');
  assert.deepEqual(r.stacks.map(s => [s.id, s.count]), [['a', 1], ['b', 1], ['c', 1], ['d', 1], ['e', 1]]);
  assert.deepEqual(r.deck, ['a', 'f'], 'the draw pile is untouched, even with a matching card on top');
});

test('market: an emptied slot is refilled from the draw pile', () => {
  const r = row([['a', 1], ['b', 1], ['c', 1], ['d', 1], ['e', 1]], ['g', 'f']);
  takeFromSupply(r, 'a');
  assert.deepEqual(r.stacks.map(s => s.id), ['b', 'c', 'd', 'e', 'f']);
  assert.deepEqual(r.deck, ['g']);
});

test('market: duplicates drawn while filling an empty slot stack up, and drawing continues until the slot is filled', () => {
  const r = row([['a', 1], ['b', 1], ['c', 1], ['d', 1], ['e', 1]], ['h', 'g', 'c', 'b']);
  takeFromSupply(r, 'a');
  assert.deepEqual(r.stacks.map(s => [s.id, s.count]), [['b', 2], ['c', 2], ['d', 1], ['e', 1], ['g', 1]]);
  assert.deepEqual(r.deck, ['h']);
});

test('market: an empty draw pile leaves the slot empty', () => {
  const r = row([['a', 1], ['b', 1]], []);
  takeFromSupply(r, 'a');
  assert.deepEqual(r.stacks.map(s => s.id), ['b']);
});

test('market: opens with five different cards per row', () => {
  const cards = Object.fromEntries('abcdefgh'.split('').map(id => [id, { id, row: 'low', copies: 4 }]));
  const supply = makeSupply(cards, Math.random);
  assert.equal(supply.low.stacks.length, 5);
  assert.equal(new Set(supply.low.stacks.map(s => s.id)).size, 5);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { DENOMINATIONS, chipCounts, chipLayers, availableStake, randomChip } from '../src/game/money.mjs';

test('a $500 wager leaves $500 of a $1000 bankroll available to the other slider', () => {
  assert.equal(availableStake(1000, 500), 500);
  assert.equal(availableStake(1000, 1000), 0);
  assert.equal(availableStake(1000, 100), 900);
});

const held = (amount) => chipCounts(amount).filter(({ count }) => count).map(({ value, count }) => [value, count]);

test('cash is held in $25000, $10000, $5000, $2500, $500 and $100 chips', () => {
  assert.deepEqual(DENOMINATIONS, [25000, 10000, 5000, 2500, 500, 100]);
  assert.deepEqual(held(6300), [[5000, 1], [500, 2], [100, 3]]);
  assert.deepEqual(held(43100), [[25000, 1], [10000, 1], [5000, 1], [2500, 1], [500, 1], [100, 1]]);
});

test('every stack combines into its largest chips', () => {
  assert.deepEqual(held(500), [[500, 1]]);
  assert.deepEqual(held(2500), [[2500, 1]]);
  assert.deepEqual(held(5000), [[5000, 1]]);
  assert.deepEqual(held(20000), [[10000, 2]]);
  assert.deepEqual(held(25000), [[25000, 1]]);
  assert.deepEqual(held('90071992547409920000'), [[25000, 3602879701896396], [10000, 2]]);
  assert.deepEqual(chipLayers(8100), [5000, 2500, 500, 100]);
  assert.deepEqual(chipLayers(100000, 3), [25000, 25000, 25000]);
});

test('a random chip is one of the chips in the stack', () => {
  assert.equal(randomChip(0, () => .5), null);
  assert.equal(randomChip(700, () => 0), 500);
  assert.equal(randomChip(700, () => .5), 100);
  assert.equal(randomChip(700, () => .999999), 100);
});

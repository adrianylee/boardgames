import test from 'node:test';
import assert from 'node:assert/strict';
import { chipCounts, availableStake } from '../src/game/money.mjs';

test('a $500 wager leaves $500 of a $1000 bankroll available to the other slider', () => {
  assert.equal(availableStake(1000, 500), 500);
  assert.equal(availableStake(1000, 1000), 0);
  assert.equal(availableStake(1000, 100), 900);
});

test('additional cash is represented by $2500, $500 and $100 chips', () => {
  assert.deepEqual(chipCounts(6300), [{ value: 2500, count: 2 }, { value: 500, count: 2 }, { value: 100, count: 3 }]);
});

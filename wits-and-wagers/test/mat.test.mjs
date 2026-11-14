import test from 'node:test';
import assert from 'node:assert/strict';
import { matSlots, roundBoard } from '../src/game/mat.mjs';
import { settleRound, validateWagers, winningSlot } from '../src/game/rules.mjs';

const guesses = (values) => values.map((value, i) => ({ playerId: 'p' + i, value }));

test('small rooms show a 2:1 center, two 3:1 neighbors and a 4:1 all-high slot', () => {
  for (const size of [2, 3]) {
    const board = roundBoard(guesses([14, 19]), size);
    const slots = matSlots(board, size);
    assert.deepEqual(slots.map((slot) => slot.odds), [4, 3, 2, 3]);
    assert.equal(slots[2].empty, true);
    assert.throws(() => validateWagers(board, 0, [{ slotId: slots[2].id, extra: 0 }, null]), /occupied/);
  }
});

test('twenty distinct guesses fit, and duplicate answers keep separate authors on one winning slot', () => {
  const full = roundBoard(guesses(Array.from({ length: 20 }, (_, i) => i)), 20);
  const slots = matSlots(full, 20);
  assert.equal(slots.length, 22);
  assert.equal(slots[0].odds, 11);
  assert.equal(slots[1].odds, 10);
  assert.equal(slots.at(-1).odds, 10);
  assert.equal(slots.filter((slot) => slot.empty).length, 1);
  const shared = roundBoard(guesses([10, 20, 20, 30]), 7);
  assert.deepEqual(winningSlot(shared, 22).authors, ['p1', 'p2']);
  assert.equal(matSlots(shared, 7).length, 8);
});

test('repeated 11:1 all-in wagers keep exact balances through all 15 rounds', () => {
  const board = roundBoard(guesses(Array.from({ length: 20 }, (_, i) => i + 1)), 20);
  let bank = 0;
  let expected = 0n;
  for (let round = 0; round < 15; round += 1) {
    const wager = [{ slotId: 'all-too-high', extra: bank }, { slotId: 'all-too-high', extra: 0 }];
    bank = settleRound({ board, answer: 0, players: [{ id: 'p0', bank, wagers: wager }] }).results[0].bank;
    expected = expected * 12n + 2200n;
    assert.equal(BigInt(bank), expected);
  }
  assert.equal(typeof bank, 'string');
});

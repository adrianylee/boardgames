import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBoard, settleRound, TOO_HIGH, validateWagers, winningSlot } from '../src/game/rules.mjs';

const table = (...values) => buildBoard(values.map((value, i) => ({ playerId: String(i), value })));
const bet = (slotId, extra = 0) => ({ slotId, extra });

test('classic seven-guess mat pays 2:1 at the median and 5:1 at the edges', () => {
  assert.deepEqual(table(1998, 1995, 2004, 1989, 1992, 1999, 2001).map(({ odds }) => odds),
    [6, 5, 4, 3, 2, 3, 4, 5]);
});

test('duplicates share a slot and an even set skips the 2:1 center', () => {
  const board = table(20, 40, 10, 30, 20);
  assert.deepEqual(board.slice(1).map(({ value, position, odds }) => [value, position, odds]),
    [[10, -2, 4], [20, -1, 3], [30, 1, 3], [40, 2, 4]]);
  assert.deepEqual(board[2].authors, ['0', '4']);
});

test('closest without going over handles exact, negative, fractional and all-high answers', () => {
  const board = table(3.5, 1.5, -2);
  assert.equal(winningSlot(board, 3.49).value, 1.5);
  assert.equal(winningSlot(board, 3.5).value, 3.5);
  assert.equal(winningSlot(board, 500).value, 3.5);
  assert.equal(winningSlot(board, -1.5).value, -2);
  assert.equal(winningSlot(board, -2.1).id, TOO_HIGH);
});

test('a split wager earns profit on the winner and forfeits only extra cash on the loser', () => {
  const result = settleRound({ board: table(10, 20, 30, 40), answer: 25, players: [
    { id: 'bettor', bank: 1000, wagers: [bet('guess-1', 200), bet('guess-2', 400)] },
  ] });
  assert.deepEqual(result, { winningSlotId: 'guess-1', results: [
    { id: 'bettor', bank: 1500, profit: 900, lost: 400, bonus: 0, change: 500 },
  ] });
});

test('both base chips may stack on all-too-high and earn $1200 without an author bonus', () => {
  const { results } = settleRound({ board: table(10, 20), answer: 9, players: [
    { id: '0', bank: 0, wagers: [bet(TOO_HIGH), bet(TOO_HIGH)] },
  ] });
  assert.deepEqual(results[0], { id: '0', bank: 1200, profit: 1200, lost: 0, bonus: 0, change: 1200 });
});

test('all duplicate winning authors get $300 even without a bet', () => {
  const { results } = settleRound({ board: table(10, 20, 20, 30), answer: 20, players: [
    { id: '0', bank: 0 }, { id: '1', bank: 0 }, { id: '2', bank: 0, wagers: [bet('guess-2'), null] },
  ] });
  assert.deepEqual(results.map(({ bank, bonus, lost }) => [bank, bonus, lost]), [[0, 0, 0], [300, 300, 0], [300, 300, 0]]);
});

test('stakes require a base chip, available cash, and a valid slot', () => {
  const board = table(10, 20);
  assert.throws(() => validateWagers(board, 300, [bet('guess-0', 200), bet('guess-1', 200)]), /enough money/);
  assert.throws(() => validateWagers(board, 300, [bet('guess-2'), null]), /occupied/);
  assert.throws(() => validateWagers(board, 300, [bet('guess-1', -1), null]), /multiples/);
  assert.throws(() => validateWagers(board, 300, [bet(null, 1), null]), /occupied/);
  assert.throws(() => validateWagers(board, 300, [bet('guess-1'), null, bet('guess-0')]), /both base chip/);
});

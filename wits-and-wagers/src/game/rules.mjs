import { AUTHOR_BONUS, BASE_VALUE, moneyValue, validCash } from './money.mjs';

export const TOO_HIGH = 'all-too-high';
export const BASE_CHIPS = 2;
export const BET_SECONDS = Object.freeze({ classic: 20, pvp: 30 });

export function buildBoard(guesses, oddsForDistance = (distance) => distance + 2) {
  const groups = new Map();
  for (const { playerId, value } of guesses) {
    if (!Number.isFinite(value)) throw new Error('A guess must be a finite number.');
    const authors = groups.get(value) ?? [];
    authors.push(playerId);
    groups.set(value, authors);
  }
  const sorted = [...groups].sort(([a], [b]) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const even = sorted.length % 2 === 0;
  return [
    { id: TOO_HIGH, value: null, position: null, odds: 6, authors: [] },
    ...sorted.map(([value, authors], index) => {
      const position = index - middle + (even && index >= middle ? 1 : 0);
      return { id: 'guess-' + index, value, position, odds: oddsForDistance(Math.abs(position)), authors };
    }),
  ];
}

export function winningSlot(board, answer) {
  if (!Number.isFinite(answer)) throw new Error('The answer must be a finite number.');
  let winner = board[0];
  for (const slot of board.slice(1)) {
    if (slot.value > answer) break;
    winner = slot;
  }
  return winner;
}

export function validateWagers(board, bank, wagers) {
  if (!validCash(bank)) throw new Error('Invalid cash balance.');
  if (!Array.isArray(wagers) || wagers.length !== BASE_CHIPS) throw new Error('Include both base chip positions.');
  const slots = new Set(board.map((slot) => slot.id));
  let risk = 0n;
  for (const wager of wagers) {
    if (wager === null) continue;
    if (!wager || !slots.has(wager.slotId)) throw new Error('Choose an occupied guess or All guesses too high.');
    if (!validCash(wager.extra) || BigInt(wager.extra) % BigInt(BASE_VALUE) !== 0n) throw new Error('Extra wagers must be in multiples of $100.');
    risk += BigInt(wager.extra);
    if (risk > BigInt(bank)) throw new Error('You do not have enough money for those wagers.');
  }
}

/** The starting bank includes the points staked; deduct only losing stakes. */
export function settleRound({ board, answer, players }) {
  const winner = winningSlot(board, answer);
  const authors = new Set(winner.authors);
  const results = players.map(({ id, bank, wagers = [null, null] }) => {
    validateWagers(board, bank, wagers);
    const bonus = authors.has(id) ? AUTHOR_BONUS : 0;
    let profit = 0n;
    let lost = 0n;
    for (const wager of wagers) {
      if (wager === null) continue;
      if (wager.slotId === winner.id) profit += (BigInt(BASE_VALUE) + BigInt(wager.extra)) * BigInt(winner.odds);
      else lost += BigInt(wager.extra);
    }
    const change = profit + BigInt(bonus) - lost;
    return { id, bank: moneyValue(BigInt(bank) + change), profit: moneyValue(profit), lost: moneyValue(lost), bonus, change: moneyValue(change) };
  });
  return { winningSlotId: winner.id, results };
}

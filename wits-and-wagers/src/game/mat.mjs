import { buildBoard } from './rules.mjs';

export const matOdds = (distance) => Math.min(10, 2 + distance);
export const matRadius = (seats) => Math.max(1, Math.floor(seats / 2));

export function roundBoard(guesses, seats) {
  const board = buildBoard(guesses, matOdds);
  const radius = Math.max(matRadius(seats), ...board.slice(1).map((card) => Math.abs(card.position)));
  board[0].odds = matOdds(radius) + 1;
  return board;
}

export function matSlots(board, seats) {
  const radius = Math.max(matRadius(seats), ...board.filter((card) => card.position !== null).map((card) => Math.abs(card.position)));
  const byPosition = new Map(board.map((card) => [card.position, card]));
  return [byPosition.get(null) ?? { id: 'all-too-high', value: null, odds: matOdds(radius) + 1, authors: [] },
    ...Array.from({ length: 2 * radius + 1 }, (_, i) => {
      const position = i - radius;
      return byPosition.get(position) ?? { id: 'empty-' + position, empty: true, position, odds: matOdds(Math.abs(position)) };
    })];
}

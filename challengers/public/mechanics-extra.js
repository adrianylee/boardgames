// Starter decks (the same 7 cards for every player), the robot deck, the tournament plan and trophy fans.
// PROVISIONAL: the robot deck, plan and trophy fans are stand-ins until checked against the physical cards.
export const STARTERS = [
  ['S-1', 'S', 'S', 1, 3, null],
  ['S-2', 'S', 'S', 2, 2, null],
  ['S-3', 'S', 'S', 3, 1, { k: 'peekTopKeepOrBottom' }],
  ['S-4', 'S', 'S', 4, 1, null],
];
// Robot start cards (level X) and the harder robot cards (level R).
export const ROBOT = [
  ['X-1', 'X', 'X', 2, 1, null],
  ['X-2', 'X', 'X', 3, 1, null],
  ['X-3', 'X', 'X', 4, 1, null],
  ['X-4', 'X', 'X', 5, 1, null],
  ['X-5', 'X', 'X', 1, 4, null],
  ['X-R1', 'X', 'R', 4, 1, null],
  ['X-R2', 'X', 'R', 5, 1, null],
  ['X-R3', 'X', 'R', 6, 1, null],
  ['X-R4', 'X', 'R', 6, 1, null],
  ['X-R5', 'X', 'R', 7, 1, null],
  ['X-R6', 'X', 'R', 8, 1, null],
];
// One row per round: the options a player may take in the deck phase.
export const PLAN = [
  { opts: [{ lv: 'A', n: 3 }] },
  { opts: [{ lv: 'A', n: 3 }] },
  { opts: [{ lv: 'B', n: 2 }, { lv: 'A', n: 3, fans: 1 }] },
  { opts: [{ lv: 'B', n: 2 }, { lv: 'C', n: 1 }] },
  { opts: [{ lv: 'B', n: 2, fans: 2 }, { lv: 'C', n: 1 }] },
  { opts: [{ lv: 'C', n: 1 }, { lv: 'B', n: 2, fans: 1 }] },
  { opts: [{ lv: 'C', n: 1, fans: 2 }, { lv: 'B', n: 2, fans: 3 }] },
];
// Fans on the back of each round's trophies (one pool of 4 per round).
export const TROPHY_FANS = { 1: [1, 1, 2, 2], 2: [2, 2, 3, 3], 3: [3, 3, 4, 4], 4: [4, 4, 5, 5], 5: [5, 5, 6, 6], 6: [6, 6, 7, 7], 7: [7, 7, 8, 8] };

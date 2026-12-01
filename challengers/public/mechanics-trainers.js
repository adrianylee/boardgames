// The 16 trainers of the Trainers Expansion. One per player, never for the robot.
// rules: always on, each read by the engine at the point its name says.
// flip: an ability used once per match during your own attack, or null.
export const TRAINERS = [
  { id: 'changer', rules: [{ k: 'matchStartPileToBench', pile: 'A' }], flip: { k: 'benchToTop', powMax: 4 } },
  { id: 'chiller', rules: [{ k: 'chillSeat', max: 5 }], flip: null },
  { id: 'clearer', rules: [], flip: { k: 'benchToExhaust', powMax: 3 } },
  { id: 'collector', rules: [{ k: 'collectSeat', not: ['Y', 'R'], v: 1 }], flip: null },
  { id: 'defender', rules: [{ k: 'powerPlus', role: 'flag', pow: 4, v: 1 }], flip: null },
  { id: 'earlybird', rules: [], flip: { k: 'searchDeck', to: 'top' } },
  { id: 'fighter', rules: [{ k: 'powerPlus', role: 'attack', pow: 2, v: 1 }], flip: null },
  { id: 'logistician', rules: [{ k: 'benchShape', seats: 7, cap: 2 }], flip: null },
  { id: 'motivator', rules: [{ k: 'round1Remove', card: 'S-4' }], flip: { k: 'benchToTop', lvl: 'A' } },
  { id: 'planner', rules: [{ k: 'round1Fans', v: 2 }], flip: { k: 'searchDeck', to: 'bottom' } },
  { id: 'revitalizer', rules: [{ k: 'matchStartMill', n: 1 }], flip: { k: 'exhaustToTop' } },
  { id: 'strategist', rules: [{ k: 'drawSize', n: 6 }, { k: 'roundFansIfLostPrevious', v: 1 }], flip: null },
  { id: 'tactician', rules: [{ k: 'matchStartReorder', n: 3 }], flip: { k: 'reorderTop', n: 3 } },
  { id: 'transformer', rules: [], flip: { k: 'removeBenchForPile', powMin: 4, pile: 'B' } },
  { id: 'uplifter', rules: [], flip: { k: 'lastCardPlus', v: 3 } },
  { id: 'urbanist', rules: [{ k: 'powerPlus', role: 'attack', set: 'Y', v: 1 }], flip: null },
];

/* The scenario content pack and the DOM-free helpers that both the server and the table read.
   The engine's standard mode needs printed card faces the sources lack (SOURCE_NOTES.md), so the live game
   runs this explicit scenario pack. Display names come from the shared art's name(id), not from here. */

export const RES = ['wood', 'stone', 'clay', 'gold', 'marble', 'silver'];
export const SKILL = ['carpentry', 'tiling', 'masonry'];
export const OPEN = ['forest', 'quarry', 'mines', 'silversmith', 'storehouse', 'workshop', 'town-centre', 'tax-stand', 'guardhouse'];
export const SEAT_IDS = ['p1', 'p2', 'p3', 'p4', 'p5'];
export const MIN_SEATS = 2, MAX_SEATS = 5;
export const GUILD_TOTAL = { 2: 13, 3: 16, 4: 20, 5: 24 };
export const sumArr = (a) => a.reduce((x, y) => x + y, 0);

const gainE = (r) => ({ kind: 'gain', resources: r });
const virtE = (n) => ({ kind: 'virtue', amount: n });
const drawE = (n) => ({ kind: 'draw', amount: n });
const scoreE = (metric, divisor, multiplier) => (multiplier ? { kind: 'score', metric, divisor, multiplier } : { kind: 'score', metric, divisor });
const majE = (metric, amount) => ({ kind: 'majority', metric, amount, reward: 'points' });
const B = (cost, skills, virtue, points, effects = [], endEffects = []) => ({ cost, skills, virtue, points, effects, endEffects });

const BUILDING_TABLE = [
  B({ wood: 2 }, [], 0, 1, [gainE({ wood: 1 })]),
  B({ stone: 1, wood: 1 }, [], 1, 1),
  B({ wood: 3 }, [], 0, 2),
  B({ stone: 2 }, [], -1, 2, [gainE({ silver: 3 })]),
  B({ clay: 2 }, [], 0, 1, [drawE(1)]),
  B({ wood: 1, clay: 1 }, [], 1, 1),
  B({ stone: 2, clay: 1 }, [], 0, 2, [], [scoreE('buildings', 3)]),
  B({ clay: 1, stone: 1 }, [], 1, 1, [drawE(1)]),
  B({ wood: 3 }, ['carpentry'], 0, 3),
  B({ wood: 2, clay: 1 }, ['carpentry'], 1, 3),
  B({ wood: 3, clay: 1 }, ['carpentry'], -1, 4, [gainE({ silver: 4 })]),
  B({ wood: 4 }, ['carpentry'], 0, 4, [], [scoreE('wood', 3)]),
  B({ wood: 2, stone: 1 }, ['carpentry'], 2, 2),
  B({ wood: 3, clay: 1 }, ['carpentry'], 0, 3, [gainE({ silver: 2 })]),
  B({ wood: 4, stone: 1 }, ['carpentry'], 0, 5, [], [scoreE('skill:carpentry', 1)]),
  B({ wood: 5 }, ['carpentry'], 1, 5),
  B({ clay: 2, wood: 1 }, ['tiling'], 1, 3),
  B({ clay: 3 }, ['tiling'], 0, 3, [gainE({ clay: 1 })]),
  B({ clay: 2, stone: 2 }, ['tiling'], 2, 3),
  B({ clay: 3, wood: 1 }, ['tiling'], 1, 4),
  B({ clay: 2, stone: 1 }, ['tiling'], 1, 2, [drawE(1)]),
  B({ clay: 4 }, ['tiling'], 0, 4, [], [scoreE('clay', 3)]),
  B({ clay: 3, stone: 2 }, ['tiling'], 0, 5, [], [scoreE('skill:tiling', 1)]),
  B({ clay: 3, wood: 2 }, ['tiling'], 2, 4),
  B({ stone: 3 }, ['masonry'], 0, 3),
  B({ stone: 3, wood: 1 }, ['masonry'], 0, 4, [], [majE('stone', 3)]),
  B({ stone: 4 }, ['masonry'], 0, 4, [gainE({ silver: 2 })]),
  B({ stone: 2, clay: 2 }, ['masonry'], -1, 4, [gainE({ stone: 2 })]),
  B({ stone: 5 }, ['masonry'], 1, 5),
  B({ stone: 4, clay: 1 }, ['masonry'], 0, 5, [], [scoreE('buildings', 2)]),
  B({ stone: 3, clay: 1 }, ['masonry'], 2, 3),
  B({ stone: 5, wood: 1 }, ['masonry'], 0, 6),
  B({ wood: 3, stone: 2 }, ['carpentry', 'masonry'], 2, 6),
  B({ clay: 2, wood: 2 }, ['carpentry', 'tiling'], 2, 5, [drawE(1)]),
  B({ stone: 3, clay: 2 }, ['masonry', 'tiling'], 1, 6, [], [scoreE('silver', 5)]),
  B({ stone: 3, wood: 3, gold: 1 }, ['masonry', 'carpentry'], 1, 7),
  B({ clay: 3, stone: 2, wood: 1 }, ['tiling', 'masonry'], 3, 5),
  B({ stone: 3, gold: 1 }, ['masonry'], -2, 6, [gainE({ silver: 6 })]),
  B({ stone: 3, clay: 2, marble: 1 }, ['tiling', 'masonry'], 0, 8, [], [scoreE('cathedral-level', 1, 2)]),
  B({ wood: 4, stone: 4 }, ['carpentry', 'masonry'], 1, 8, [], [majE('buildings', 3)]),
];

const A = (skills, virtue, modifiers = {}, triggers = {}, trades = []) => ({ skills, virtue, modifiers, triggers, trades });
const APPRENTICE_TABLE = [
  A(['carpentry'], 0, { workers: { forest: 1 } }),
  A(['carpentry'], 0, {}, { 'place:workshop': [gainE({ silver: 1 })] }),
  A(['carpentry'], 1),
  A(['carpentry'], 0, {}, { 'place:forest': [gainE({ wood: 1 })] }),
  A(['carpentry'], 0, { hireDiscount: 1 }),
  A(['carpentry'], 0, {}, {}, [{ id: 'barrels', cost: { wood: 2 }, gain: { silver: 3 }, virtue: 0 }]),
  A(['carpentry'], -1, { workers: { guardhouse: 1 } }),
  A(['carpentry', 'tiling'], -1, {}, { build: [gainE({ silver: 1 })] }),
  A(['tiling'], 1),
  A(['tiling'], 0, {}, { 'place:mines': [gainE({ clay: 1 })] }),
  A(['tiling'], 0, { workers: { mines: 1 } }),
  A(['tiling'], 0, {}, {}, [{ id: 'bricks', cost: { clay: 2 }, gain: { silver: 3 }, virtue: 0 }]),
  A(['tiling'], 1),
  A(['tiling'], 0, { captureDiscount: 1 }),
  A(['tiling'], 0, {}, { 'place:silversmith': [gainE({ silver: 1 })] }),
  A(['tiling', 'masonry'], -1, {}, { reset: [gainE({ silver: 2 })] }),
  A(['masonry'], 0, { workers: { quarry: 1 } }),
  A(['masonry'], 0, {}, { 'place:quarry': [gainE({ stone: 1 })] }),
  A(['masonry'], 1),
  A(['masonry'], 1),
  A(['masonry'], 0, { guardhouseDiscount: 1 }),
  A(['masonry'], 0, {}, { build: [virtE(1)] }),
  A(['masonry'], 0, {}, {}, [{ id: 'chips', cost: { stone: 2 }, gain: { silver: 3 }, virtue: 0 }]),
  A(['masonry', 'carpentry'], -1, { workers: { workshop: 1 } }),
];

const SMALL_MARKETS = [{ marble: 1, stone: 1 }, { gold: 1, wood: 1 }, { stone: 2, clay: 1 }, { wood: 2, clay: 1 }, { marble: 1, clay: 1 }, { gold: 1, stone: 1 }];
const LARGE_MARKETS = [{ gold: 1, stone: 1, wood: 2 }, { marble: 1, clay: 2, wood: 1 }, { gold: 1, marble: 1 }, { stone: 2, clay: 2, wood: 1 }, { marble: 2, wood: 1 }, { gold: 2, clay: 1 }];
const REWARD_TABLE = [
  [gainE({ gold: 1 }), virtE(1)], [gainE({ marble: 1 })], [gainE({ silver: 5 })], [virtE(2)], [drawE(2)], [gainE({ gold: 1, clay: 2 })],
  [gainE({ marble: 1 }), virtE(1)], [gainE({ stone: 3 })], [gainE({ wood: 3 }), virtE(1)], [gainE({ gold: 2 })], [gainE({ silver: 3 }), virtE(1)],
];

const pad = (n) => String(n).padStart(2, '0');
export const PACK = Object.freeze({
  scenario: true,
  buildings: BUILDING_TABLE.map((b, i) => ({ id: 'bld' + pad(i + 1), ...b })),
  apprentices: APPRENTICE_TABLE.map((a, i) => ({ id: 'app' + pad(i + 1), ...a })),
  markets: Array.from({ length: 24 }, (_, i) => ({ id: 'mkt' + pad(i + 1), small: SMALL_MARKETS[i % 6], large: LARGE_MARKETS[(i * 5 + 1) % 6] })),
  rewards: REWARD_TABLE.map((effects, i) => ({ id: 'rwd' + pad(i + 1), effects })),
});
export const BLD = Object.fromEntries(PACK.buildings.map((b) => [b.id, b]));
export const APP = Object.fromEntries(PACK.apprentices.map((a) => [a.id, a]));
export const MARKET = Object.fromEntries(PACK.markets.map((m) => [m.id, m]));
export const INITIAL_LARGE = { marble: 2, stone: 1, wood: 1 };

/* These read a full engine state or a getPlayerView view alike. */
export const pl = (s, id) => s.players.find((p) => p.id === id);
export const handLen = (p) => (Array.isArray(p.hand) ? p.hand.length : p.hand.count);
export const strength = (s, p, loc) => s.board[loc][p.id] + 1 + sumArr(p.apprentices.map((id) => APP[id].modifiers.workers?.[loc] ?? 0));
export const boardTotal = (s, p) => sumArr(OPEN.map((l) => s.board[l][p.id]));
export function actorOf(s) {
  if (s.phase === 'finished') return null;
  if (s.phase === 'draft') return s.players.find((p) => !Object.hasOwn(s.draftPicked, p.id))?.id ?? null;
  if (s.phase === 'market-choice') return s.pendingMarket.playerId;
  return s.players[s.currentPlayer].id;
}
export function cardPotential(p, id, skills) {
  const b = BLD[id]; let short = 0;
  for (const [r, n] of Object.entries(b.cost)) short += Math.max(0, n - p.resources[r]);
  const missing = b.skills.filter((x) => !skills.has(x)).length;
  return { id, short, missing, value: b.points - 0.35 * short - 1.6 * missing };
}

import { RESOURCES, SIZE, CARDS, BUILDINGS, MONUMENTS, BUILDING_TYPES, BASE_CHARTER, SOLO } from './content.js';
import { findMatches, cellKey } from './patterns.js';
import { scoreTown, feeding, placed, shrineVp, typeCounts, lineTypes, cottageWeight } from './scoring.js';

export class RuleError extends Error {
  constructor(code, message) { super(message); this.name = 'RuleError'; this.code = code; }
}
const check = (condition, code, message) => { if (!condition) throw new RuleError(code, message); };
// State is plain JSON, and a JSON round trip copies it faster than structuredClone.
const clone = value => JSON.parse(JSON.stringify(value));
const deepFreeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(deepFreeze); Object.freeze(value); } return value; };
// Log entries never change once written, so states share them instead of copying the whole log on every action.
const cloneState = state => Object.assign(clone({ ...state, log: [] }), { log: state.log.slice() });
const emptyGrid = () => Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
const CHEST = 4;
const ROUNDS_PER_CYCLE = 3;
const CENTER = [[1, 1], [1, 2], [2, 1], [2, 2]];
const MUSEUM_PAIRS = RESOURCES.flatMap((a, i) => RESOURCES.slice(i).map(b => [a, b]));
const MONUMENT_HAND = 2;

function rand(s) {
  s.rng = (s.rng + 0x6D2B79F5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle(s, values) {
  const out = [...values];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------- reading a town ----------
const inBounds = (r, c) => Number.isInteger(r) && Number.isInteger(c) && r >= 0 && c >= 0 && r < SIZE && c < SIZE;
const isEmpty = (p, [r, c]) => inBounds(r, c) && p.grid[r][c] === null;
const emptyCells = p => { const out = []; p.grid.forEach((row, r) => row.forEach((cell, c) => { if (!cell) out.push([r, c]); })); return out; };
const gridFull = p => emptyCells(p).length === 0;
const sameCell = (a, b) => a[0] === b[0] && a[1] === b[1];
const active = s => s.order.filter(id => s.players[id].status === 'active');
const bankResources = p => placed(p.grid).filter(b => b.id === 'bank').map(b => p.grid[b.r][b.c].res);
const built = (p, monument) => p.monumentBuilt && p.monument === monument;
const cottages = p => placed(p.grid).reduce((n, b) => n + cottageWeight(b.id), 0);
// Some Fortune monuments add a fifth coin space to the chest once built (fortune p2, Coin Slot).
const coinCap = p => CHEST + (p.monumentBuilt && CARDS[p.monument].coinSlot ? 1 : 0);
const fortBuilt = p => built(p, 'fort_ironweed');
// Each Bank holds a different resource, which is why a town has at most 5 Banks (base p7). A Museum holds any 2.
const resourceChoices = (p, id) => (id === 'factory' ? RESOURCES : id === 'bank' ? RESOURCES.filter(r => !bankResources(p).includes(r)) : id === 'museum' ? MUSEUM_PAIRS : [undefined]);
const withChoice = choose => (choose === undefined ? {} : { choose });

// Resources the Master Builder may name. Banks block theirs. A player whose Banks block all 5 is skipped as Master Builder (canBeMasterBuilder),
// so the all-blocked fallback here only applies when every active player is in that position.
function nameable(s, id) {
  const blocked = bankResources(s.players[id]);
  const open = RESOURCES.filter(r => !blocked.includes(r));
  return open.length ? open : [...RESOURCES];
}

// Fort Ironweed's owner is skipped as Master Builder unless only Fort Ironweed owners are left (base p8).
const hasAllBanks = p => new Set(bankResources(p)).size >= RESOURCES.length;
function canBeMasterBuilder(s, id) {
  const p = s.players[id];
  return p.status === 'active' && !hasAllBanks(p) && (!fortBuilt(p) || active(s).every(other => fortBuilt(s.players[other]) && !hasAllBanks(s.players[other])));
}

// ---------- the town charter ----------
function isUsable(card, config) {
  if (card.pack === 'fortune' && !config.fortune) return false;
  if (card.status === 'unimplemented' && !config.allowUnimplemented) return false;
  if (card.status === 'partial' && !config.allowPartial && !config.allowUnimplemented) return false;
  const removed = config.variant === 'solo' ? SOLO.soloRemoved : config.variant === 'townHall' ? SOLO.townHallRemoved : [];
  if (removed.includes(card.id)) return false;
  if (config.variant === 'solo' && config.fortune && SOLO.soloFortuneRemoved.includes(card.id)) return false;
  return true;
}
const variantFor = (players, variant) => variant ?? (players === 1 ? 'solo' : 'standard');

// The buildings a charter may hold for these options, by type. The Cottage is always in the charter.
export function charterChoices({ players = 2, variant, fortune = false } = {}) {
  const config = { variant: variantFor(players, variant), fortune: !!fortune };
  return Object.fromEntries(BUILDING_TYPES.map(type => [type, BUILDINGS.filter(b => b.type === type && isUsable(b, config)).map(b => b.id)]));
}
// One building per type, at random. With Fortune it keeps to at most 4 Fortune buildings, as fortune p2 recommends.
function drawCharter(s, config) {
  const pool = BUILDINGS.filter(b => b.id !== 'cottage' && isUsable(b, config));
  const piles = BUILDING_TYPES.map(type => {
    const pile = shuffle(s, pool.filter(b => b.type === type));
    check(pile.length > 0, 'INVALID_SUPPLY', `No usable building of type ${type}.`);
    return pile;
  });
  const chosen = piles.map(pile => pile[0]);
  for (let i = 0; i < chosen.length && chosen.filter(b => b.pack === 'fortune').length > 4; i++) {
    const base = piles[i].find(b => b.pack === 'base');
    if (chosen[i].pack === 'fortune' && base) chosen[i] = base;
  }
  return ['cottage', ...chosen.map(b => b.id)];
}
// A random charter for a lobby to show and edit before the game starts.
export function randomCharter(options = {}, seed = 1) {
  const config = { variant: variantFor(options.players ?? 2, options.variant), fortune: !!options.fortune };
  return drawCharter({ rng: seed >>> 0 }, config);
}
export { BASE_CHARTER };

// A charter names the Cottage at most once plus exactly one usable building of each other type.
function chooseSupply(s) {
  const { config } = s;
  if (!config.buildings) return drawCharter(s, config);
  check(Array.isArray(config.buildings), 'INVALID_SUPPLY', 'The charter is a list of building IDs.');
  check(config.buildings.filter(id => id === 'cottage').length <= 1, 'INVALID_SUPPLY', 'The charter holds exactly one Cottage.');
  const rest = config.buildings.filter(id => id !== 'cottage');
  check(rest.length === BUILDING_TYPES.length, 'INVALID_SUPPLY', 'Name exactly one building per type.');
  const byType = {};
  for (const id of rest) {
    const card = BUILDINGS.find(b => b.id === id);
    check(card && isUsable(card, config), 'INVALID_SUPPLY', `Building ${id} is not available in this setup.`);
    check(!byType[card.type], 'INVALID_SUPPLY', 'One building per type.');
    byType[card.type] = id;
  }
  return ['cottage', ...BUILDING_TYPES.map(type => byType[type])];
}

function newPlayer(id) {
  return {
    id, grid: emptyGrid(), status: 'active', step: 'place', mbTurns: 0, built: 0, builtTotal: 0, coins: 0,
    cavern: [], monumentChoices: null, monument: null, monumentBuilt: false, completedRound: null,
    tasks: [], opaleye: [], boardCoins: [], hollowSpent: 0, prismUsed: false,
  };
}

export function createGame(options = {}) {
  const players = options.players;
  check(Array.isArray(players) && players.length >= 1 && players.length <= 6, 'INVALID_PLAYERS', 'Tiny Towns supports 1 to 6 players.');
  check(players.every(p => typeof p === 'string' && p) && new Set(players).size === players.length, 'INVALID_PLAYERS', 'Player IDs must be unique strings.');
  const variant = variantFor(players.length, options.variant);
  check(['standard', 'townHall', 'solo'].includes(variant), 'INVALID_VARIANT', 'Variant must be standard, townHall or solo.');
  check((variant === 'solo') === (players.length === 1), 'INVALID_VARIANT', 'Solo needs exactly one player, and one player needs solo.');
  const config = {
    variant, fortune: !!options.fortune, cavern: !!options.cavern, monuments: !!options.monuments,
    allowUnimplemented: !!options.allowUnimplemented, allowPartial: !!options.allowPartial,
    buildings: options.buildings ?? null, seed: options.seed ?? 1,
  };
  const s = {
    schema: 1, config, rng: config.seed >>> 0, phase: 'turns', round: 1, order: [...players], masterBuilder: null,
    named: null, choosing: false, supply: [], players: {}, deck: null, monumentDeal: null, oddityTaken: false, jewelerOwed: [], log: [], result: null,
  };
  for (const id of players) s.players[id] = newPlayer(id);
  s.supply = chooseSupply(s);

  if (variant !== 'standard') {
    const cards = RESOURCES.flatMap(r => Array(SOLO.resourceDeck.cardsPerResource).fill(r));
    s.deck = { draw: shuffle(s, cards), discard: [], revealed: [], shown: null };
    if (variant === 'townHall') s.deck.discard.push(...s.deck.draw.splice(0, SOLO.resourceDeck.discardAtStart));
  } else {
    const first = options.firstPlayer ?? players[0];
    check(players.includes(first), 'INVALID_PLAYERS', 'First player must be seated.');
    s.masterBuilder = first;
  }

  if (config.monuments) {
    // Every player is dealt 2 and keeps 1 (base p2 step 10). The full pool covers 6 players.
    const deal = shuffle(s, MONUMENTS.filter(m => isUsable(m, config)).map(m => m.id));
    check(deal.length >= MONUMENT_HAND * players.length, 'NOT_ENOUGH_MONUMENTS', `${players.length} players need ${MONUMENT_HAND * players.length} monuments; ${deal.length} are available.`);
    s.monumentDeal = { perPlayer: MONUMENT_HAND, pool: deal.length };
    for (const id of players) s.players[id].monumentChoices = deal.splice(0, MONUMENT_HAND);
    s.phase = 'setup';
  } else beginRound(s);
  return s;
}

function log(s, entry) { s.log.push(deepFreeze(clone({ round: s.round, ...entry }))); if (s.log.length > 600) s.log.shift(); }

// ---------- coins ----------
// Coins only exist with Fortune. The chest caps them, and filling it to 4 wakes The Treasury at Okaver.
function gainCoins(s, p, n, why) {
  if (!s.config.fortune || n <= 0) return 0;
  const before = p.coins;
  p.coins = Math.min(coinCap(p), p.coins + n);
  const got = p.coins - before;
  if (got) log(s, { type: 'coin', player: p.id, amount: got, why });
  if (before < CHEST && p.coins >= CHEST && built(p, 'treasury_okaver') && p.status === 'active' && emptyCells(p).length) p.tasks.push({ kind: 'treasury' });
  return got;
}
function spendCoins(s, p, n, why) {
  check(p.coins >= n, 'NO_COIN', `That needs ${n} coin${n === 1 ? '' : 's'}.`);
  p.coins -= n;
  if (n) log(s, { type: 'spend', player: p.id, amount: n, why });
}

// ---------- constructing ----------
const supplyCards = (s, p) => s.supply.map(id => CARDS[id]).filter(card => resourceChoices(p, card.id).length > 0);
// What a player may construct now. Estival Festival needs 2 coins to pay for, and a Solo Jeweler needs 1 (fortune p3, p4).
function availableCards(s, p) {
  const cards = supplyCards(s, p).filter(card => !(card.id === 'jeweler' && s.config.variant === 'solo' && p.coins < 1));
  if (p.monument && !p.monumentBuilt && !(p.monument === 'estival_festival' && p.coins < 2)) cards.push(CARDS[p.monument]);
  return cards;
}
const charterCard = (s, p, id) => { const card = supplyCards(s, p).find(c => c.id === id); check(card, 'NOT_AVAILABLE', 'Pick a building from the town charter.'); return card; };
const freeSquare = (p, value) => { const cell = parseCell(value); check(isEmpty(p, cell), 'CELL_OCCUPIED', 'That square is not empty.'); return cell; };
// A Shed, and every building once Obelisk of the Crescent stands, may go on any empty square.
const anywhere = (p, id) => id === 'shed' || built(p, 'obelisk_crescent');

// The grid entry for a newly constructed or placed building. Call it before changing the grid.
function newBuilding(p, id, choose) {
  const entry = { building: id };
  if (id === 'warehouse' || id === 'oddity_shop') entry.stored = [];
  if (id === 'factory' || id === 'bank') entry.res = parseResource(choose);
  if (id === 'bank') check(!bankResources(p).includes(entry.res), 'BANK_RESOURCE_USED', 'Each of your Banks must hold a different resource.');
  if (id === 'museum') {
    check(Array.isArray(choose) && choose.length === 2, 'INVALID_RESOURCE', 'A Museum holds 2 resources.');
    entry.stored = choose.map(parseResource).sort((a, b) => RESOURCES.indexOf(a) - RESOURCES.indexOf(b));
  }
  if (id === 'shrine_elder_tree') entry.vp = shrineVp(placed(p.grid).length);
  return entry;
}

// What a building does the moment it is constructed: its coins, its cost, and any decision it opens.
const ON_BUILD = {
  mine: (s, p) => gainCoins(s, p, 1, 'mine'),
  root_cellar: (s, p) => gainCoins(s, p, 1, 'root_cellar'),
  statue: (s, p) => gainCoins(s, p, Object.values(typeCounts(p.grid)).filter(n => n >= 3).length, 'statue'),
  gamblers_den: (s, p) => { if (p.coins === 1) gainCoins(s, p, 2, 'gamblers_den'); },
  teahouse: (s, p, { cell }) => { const t = lineTypes(p.grid, { r: cell[0], c: cell[1] }); gainCoins(s, p, Math.max(t.row, t.col), 'teahouse'); },
  jeweler: (s, p) => { if (p.coins >= 1) spendCoins(s, p, 1, 'jeweler'); else s.jewelerOwed.push(p.id); },
  parsonage: (s, p) => { const n = cottages(p); if (n > 0 && p.coins !== n && p.coins > 0) { log(s, { type: 'lose', player: p.id, amount: p.coins, why: 'parsonage' }); p.coins = 0; } },
  cathedral: (s, p, { cell, follow }) => follow.push({ kind: 'cathedral', cell }),
  architects_guild: (s, p, { follow }) => follow.push({ kind: 'guild', left: 2 }),
  grove_university: (s, p, { follow }) => follow.push({ kind: 'grove' }),
  opaleyes_watch: (s, p, { follow }) => follow.push({ kind: 'opaleyePick', left: 3 }),
  petal_promenade: (s, p, { follow }) => follow.push({ kind: 'petal', left: 3 }),
  masons_guild: (s, p, { follow }) => follow.push({ kind: 'masonsSpend' }),
  caterinas_grotto: (s, p) => { for (const cell of CENTER) p.boardCoins.push({ cell, from: 'grotto' }); },
  shrine_windseed: (s, p) => gainCoins(s, p, Math.max(0, ...Object.values(typeCounts(p.grid))), 'shrine_windseed'),
  estival_festival: (s, p) => spendCoins(s, p, 2, 'estival_festival'),
};

// Puts a building on `cell` and resolves constructing it, by any route: resources, a monument's ability or a replacement.
// Costs and benefits apply every time (fortune p3 special note). Returns the decisions it opens, to resolve before anything else.
function construct(s, p, id, cell, choose, how, extra = {}) {
  const entry = newBuilding(p, id, choose);
  p.grid[cell[0]][cell[1]] = entry;
  p.boardCoins = p.boardCoins.filter(b => b.from !== 'petal' || !sameCell(b.cell, cell));
  if (CARDS[id].monument) p.monumentBuilt = true;
  log(s, { type: how === 'guild' ? 'replace' : 'build', how, player: p.id, building: id, cell, ...extra });
  const follow = [];
  ON_BUILD[id]?.(s, p, { cell, follow });
  for (const coin of p.boardCoins.filter(b => b.from === 'grotto' && p.grid[b.cell[0]][b.cell[1]]?.building)) {
    p.boardCoins.splice(p.boardCoins.indexOf(coin), 1);
    gainCoins(s, p, 1, 'caterinas_grotto');
  }
  triggerOpaleye(s, p, id);
  return follow;
}

// Opaleye's Watch: when the player on its owner's left or right constructs a building on the card, the owner takes it.
function triggerOpaleye(s, builder, id) {
  const n = s.order.length, i = s.order.indexOf(builder.id);
  const seats = new Set([s.order[(i + 1) % n], s.order[(i - 1 + n) % n]]);
  seats.delete(builder.id);
  for (const seat of seats) {
    const q = s.players[seat], at = q.opaleye.indexOf(id);
    if (!built(q, 'opaleyes_watch') || q.status !== 'active' || at < 0 || !emptyCells(q).length) continue;
    q.opaleye.splice(at, 1);
    q.tasks.push({ kind: 'opaleyePlace', building: id });
    log(s, { type: 'opaleye', player: seat, building: id, from: builder.id });
  }
}

// A resource cube lands on a square. A Petal Promenade coin there is gained.
function landCube(s, p, cell, res) {
  p.grid[cell[0]][cell[1]] = { cube: res };
  const coin = p.boardCoins.findIndex(b => b.from === 'petal' && sameCell(b.cell, cell));
  if (coin >= 0) { p.boardCoins.splice(coin, 1); gainCoins(s, p, 1, 'petal_promenade'); }
}

const buildOptions = (s, p) => availableCards(s, p).flatMap(card => findMatches(p.grid, card).map(m => ({ card, ...m })));
// Squares a matched building may go on: a freed square, or any empty square for a Shed or under Obelisk of the Crescent.
const buildSquares = (p, card, freed) => {
  const own = freed.filter(([r, c]) => !p.grid[r][c]?.building);
  return anywhere(p, card.id) ? [...own, ...emptyCells(p).filter(e => !own.some(o => sameCell(o, e)))] : own;
};

// The Prism Forge: other buildings whose layouts, before the first construction, shared cubes with it.
function prismOptions(s, p, before, first, match) {
  const used = new Set(match.consumed.map(([r, c]) => r * SIZE + c));
  return availableCards(s, p).filter(card => card.id !== first).flatMap(card => findMatches(before, card)
    .filter(m => m.consumed.some(([r, c]) => used.has(r * SIZE + c)))
    .map(m => ({ building: card.id, cells: m.cells, consumed: m.consumed })));
}

// ---------- decisions that interrupt a turn ----------
// A player's `tasks` queue holds decisions opened by constructions and by other players. The first one must be resolved before
// anything else that player does. Each kind lists its actions, what is legal, how it resolves (true when finished) and its prompt.
const placements = (p, ids, cells) => ids.flatMap(id => cells.flatMap(cell => resourceChoices(p, id).map(choose => ({ building: id, cell, ...withChoice(choose) }))));
const TASKS = {
  guild: {
    actions: ['guildReplace', 'guildSkip'],
    pending: (s, p, t) => ({ kind: 'guild', remaining: t.left }),
    possible: () => true,
    legal(s, p) {
      const out = [{ type: 'guildSkip' }];
      for (const b of placed(p.grid)) {
        if (CARDS[b.id].monument) continue;
        for (const { id } of supplyCards(s, p)) if (id !== b.id) for (const choose of resourceChoices(p, id)) out.push({ type: 'guildReplace', cell: [b.r, b.c], building: id, ...withChoice(choose) });
      }
      return out;
    },
    apply(s, p, t, a, follow) {
      if (a.type === 'guildSkip') return true;
      const [r, c] = parseCell(a.cell);
      const current = p.grid[r][c]?.building;
      check(current && !CARDS[current].monument, 'INVALID_CELL', 'Replace an ordinary building.');
      check(supplyCards(s, p).some(card => card.id === a.building) && a.building !== current, 'NOT_AVAILABLE', 'Pick a different building type from the supply.');
      follow.push(...construct(s, p, a.building, [r, c], a.choose, 'guild'));
      return --t.left === 0;
    },
  },
  grove: {
    actions: ['grovePlace'],
    pending: (s, p) => ({ kind: 'grove', empty: emptyCells(p).length }),
    possible: (s, p) => emptyCells(p).length > 0,
    legal: (s, p) => placements(p, supplyCards(s, p).map(c => c.id), emptyCells(p)).map(x => ({ type: 'grovePlace', ...x })),
    apply(s, p, t, a, follow) {
      charterCard(s, p, a.building);
      follow.push(...construct(s, p, a.building, freeSquare(p, a.cell), a.choose, 'grove'));
      return true;
    },
  },
  opaleyePick: {
    actions: ['opaleyePick'],
    pending: (s, p, t) => ({ kind: 'opaleyePick', remaining: t.left, chosen: [...p.opaleye] }),
    possible: (s, p) => s.supply.some(id => !p.opaleye.includes(id)),
    legal: (s, p) => s.supply.filter(id => !p.opaleye.includes(id)).map(building => ({ type: 'opaleyePick', building })),
    apply(s, p, t, a) {
      check(s.supply.includes(a.building) && !p.opaleye.includes(a.building), 'NOT_AVAILABLE', 'Pick a different building from the charter.');
      p.opaleye.push(a.building);
      log(s, { type: 'opaleyePick', player: p.id, building: a.building });
      return --t.left === 0;
    },
  },
  opaleyePlace: {
    actions: ['opaleyePlace'],
    pending: (s, p, t) => ({ kind: 'opaleyePlace', building: t.building }),
    possible: (s, p, t) => emptyCells(p).length > 0 && resourceChoices(p, t.building).length > 0,
    drop: (s, p, t) => p.opaleye.push(t.building),
    legal: (s, p, t) => placements(p, [t.building], emptyCells(p)).map(({ cell, choose }) => ({ type: 'opaleyePlace', cell, ...withChoice(choose) })),
    apply(s, p, t, a, follow) { follow.push(...construct(s, p, t.building, freeSquare(p, a.cell), a.choose, 'opaleye')); return true; },
  },
  petal: {
    actions: ['petalMark'],
    pending: (s, p, t) => ({ kind: 'petal', remaining: t.left }),
    possible: (s, p) => petalFree(p).length > 0,
    legal: (s, p) => petalFree(p).map(cell => ({ type: 'petalMark', cell })),
    apply(s, p, t, a) {
      const cell = freeSquare(p, a.cell);
      check(petalFree(p).some(c => sameCell(c, cell)), 'INVALID_CELL', 'That square already holds a coin.');
      p.boardCoins.push({ cell, from: 'petal' });
      return --t.left === 0;
    },
  },
  masonsSpend: {
    actions: ['masonsSpend'],
    pending: (s, p) => ({ kind: 'masonsSpend', max: masonsMax(s, p) }),
    possible: () => true,
    legal: (s, p) => Array.from({ length: masonsMax(s, p) + 1 }, (_, coins) => ({ type: 'masonsSpend', coins })),
    apply(s, p, t, a, follow) {
      check(Number.isInteger(a.coins) && a.coins >= 0 && a.coins <= masonsMax(s, p), 'NOT_ALLOWED', 'Spend between 0 and the coins you can use.');
      spendCoins(s, p, a.coins, 'masons_guild');
      if (a.coins) follow.push({ kind: 'masons', left: a.coins, used: [] });
      return true;
    },
  },
  masons: {
    actions: ['masonsPlace'],
    pending: (s, p, t) => ({ kind: 'masons', remaining: t.left, used: [...t.used] }),
    possible: (s, p, t) => emptyCells(p).length > 0 && supplyCards(s, p).some(c => !t.used.includes(c.id)),
    legal: (s, p, t) => placements(p, supplyCards(s, p).map(c => c.id).filter(id => !t.used.includes(id)), emptyCells(p)).map(x => ({ type: 'masonsPlace', ...x })),
    apply(s, p, t, a, follow) {
      charterCard(s, p, a.building);
      check(!t.used.includes(a.building), 'NOT_AVAILABLE', "Masons' Guild constructs different buildings.");
      follow.push(...construct(s, p, a.building, freeSquare(p, a.cell), a.choose, 'masons'));
      t.used.push(a.building);
      return --t.left === 0;
    },
  },
  prism: {
    actions: ['prismBuild', 'prismSkip'],
    pending: (s, p, t) => ({ kind: 'prism', built: t.built, buildings: [...new Set(t.options.map(o => o.building))] }),
    possible: (s, p, t) => t.options.some(o => prismSquares(p, o).length),
    legal(s, p, t) {
      const out = [{ type: 'prismSkip' }];
      for (const o of t.options) for (const at of prismSquares(p, o)) for (const choose of resourceChoices(p, o.building)) out.push({ type: 'prismBuild', building: o.building, cells: o.cells, at, ...withChoice(choose) });
      return out;
    },
    apply(s, p, t, a, follow) {
      if (a.type === 'prismSkip') return true;
      check(Array.isArray(a.cells), 'INVALID_CELL', 'List the cells of the pattern.');
      const o = t.options.find(x => x.building === a.building && cellKey(x.cells) === cellKey(a.cells.map(parseCell)));
      check(o, 'PATTERN_MISMATCH', 'That layout did not overlap the building just constructed.');
      const at = parseCell(a.at);
      check(prismSquares(p, o).some(c => sameCell(c, at)), 'INVALID_CELL', 'Place the building on one of its own squares.');
      const consumed = o.consumed.filter(([r, c]) => p.grid[r][c]?.cube);
      const consumedRes = consumed.map(([r, c]) => p.grid[r][c].cube);
      for (const [r, c] of consumed) p.grid[r][c] = null;
      p.built++; p.builtTotal++; p.prismUsed = true;
      follow.push(...construct(s, p, a.building, at, a.choose, 'prism', { consumed, consumedRes }));
      return true;
    },
  },
  cathedral: {
    actions: ['cathedralPay', 'cathedralSwap'],
    pending: (s, p, t) => ({ kind: 'cathedral', cell: t.cell, canPay: p.coins >= 3, civic: civicOf(s) }),
    possible: () => true,
    legal(s, p, t) {
      const civic = civicOf(s), cells = [t.cell, ...(anywhere(p, civic) ? emptyCells(p) : [])];
      return [...(p.coins >= 3 ? [{ type: 'cathedralPay' }] : []), ...placements(p, [civic], cells).map(({ cell, choose }) => ({ type: 'cathedralSwap', cell, ...withChoice(choose) }))];
    },
    apply(s, p, t, a, follow) {
      if (a.type === 'cathedralPay') { spendCoins(s, p, 3, 'cathedral'); return true; }
      const civic = civicOf(s), cell = parseCell(a.cell);
      check(sameCell(cell, t.cell) || (anywhere(p, civic) && isEmpty(p, cell)), 'INVALID_CELL', 'The civic building goes where the Cathedral stood.');
      p.grid[t.cell[0]][t.cell[1]] = null;
      log(s, { type: 'cathedralSwap', player: p.id, cell: t.cell, building: civic });
      follow.push(...construct(s, p, civic, cell, a.choose, 'cathedral'));
      return true;
    },
  },
  treasury: {
    actions: ['treasuryBuild', 'treasurySkip'],
    pending: () => ({ kind: 'treasury' }),
    possible: (s, p) => emptyCells(p).length > 0,
    legal: (s, p) => [{ type: 'treasurySkip' }, ...emptyCells(p).map(cell => ({ type: 'treasuryBuild', cell }))],
    apply(s, p, t, a, follow) {
      if (a.type === 'treasuryBuild') follow.push(...construct(s, p, 'cottage', freeSquare(p, a.cell), undefined, 'treasury'));
      return true;
    },
  },
  semaphore: {
    actions: ['semaphorePlace', 'semaphoreSkip'],
    pending: (s, p, t) => ({ kind: 'semaphore', resource: t.resource }),
    possible: (s, p) => emptyCells(p).length > 0,
    legal: (s, p) => [{ type: 'semaphoreSkip' }, ...emptyCells(p).map(cell => ({ type: 'semaphorePlace', cell }))],
    apply(s, p, t, a) {
      if (a.type === 'semaphoreSkip') return true;
      const cell = freeSquare(p, a.cell);
      landCube(s, p, cell, t.resource);
      log(s, { type: 'place', player: p.id, resource: t.resource, via: 'semaphore', cell });
      gainCoins(s, p, 1, 'southern_semaphore');
      return true;
    },
  },
};
const TASK_ACTIONS = new Set(Object.values(TASKS).flatMap(t => t.actions));
const civicOf = s => s.supply.find(id => CARDS[id].type === 'civic');
const petalFree = p => emptyCells(p).filter(cell => !p.boardCoins.some(b => b.from === 'petal' && sameCell(b.cell, cell)));
const masonsMax = (s, p) => Math.min(p.coins, emptyCells(p).length, supplyCards(s, p).length);
const prismSquares = (p, o) => buildSquares(p, CARDS[o.building], o.consumed);

function resolveTask(s, p, a) {
  const t = p.tasks[0], spec = TASKS[t.kind];
  check(spec.actions.includes(a.type), 'WRONG_STEP', `Resolve ${t.kind} first.`);
  const follow = [];
  const finished = spec.apply(s, p, t, a, follow);
  p.tasks.splice(p.tasks.indexOf(t), 1, ...follow, ...(finished ? [] : [t]));
}
// Drops decisions that can no longer be made (no empty square left, or the player is out), front first.
function normalizeTasks(s) {
  for (const id of s.order) {
    const p = s.players[id];
    if (p.status !== 'active') { p.tasks = []; continue; }
    while (p.tasks.length && !TASKS[p.tasks[0].kind].possible(s, p, p.tasks[0])) {
      const t = p.tasks.shift();
      TASKS[t.kind].drop?.(s, p, t);
    }
  }
}

// ---------- rounds ----------
function completeIfStuck(s, p) {
  if (p.status !== 'active' || p.tasks.length) return;
  if (gridFull(p) && buildOptions(s, p).length === 0) {
    p.status = 'complete'; p.step = 'complete'; p.completedRound = s.round;
    log(s, { type: 'complete', player: p.id });
  }
}

function refillRevealed(s) {
  while (s.deck.revealed.length < SOLO.resourceDeck.soloRevealed && s.deck.draw.length) s.deck.revealed.push(s.deck.draw.shift());
}

function beginRound(s) {
  for (const id of s.order) completeIfStuck(s, s.players[id]);
  const now = active(s);
  if (!now.length) return finish(s);
  const { variant } = s.config;
  s.named = null; s.choosing = false; s.oddityTaken = false;
  for (const id of now) {
    const p = s.players[id];
    p.built = 0; p.prismUsed = false;
    p.step = gridFull(p) ? 'build' : 'place';
  }
  if (variant === 'standard') {
    if (!canBeMasterBuilder(s, s.masterBuilder)) s.masterBuilder = nextMasterBuilder(s, s.masterBuilder);
    s.players[s.masterBuilder].mbTurns++;
    s.phase = 'name';
  } else if (variant === 'townHall') {
    s.phase = 'turns';
    if (s.round % ROUNDS_PER_CYCLE === 0) s.choosing = true;
    else {
      const d = s.deck;
      if (!d.draw.length) {
        d.draw = shuffle(s, d.discard);
        d.discard = d.draw.splice(0, SOLO.resourceDeck.discardAtStart);
      }
      d.shown = d.draw.shift();
      s.named = d.shown;
    }
  } else {
    s.phase = 'turns'; s.choosing = true;
    refillRevealed(s);
  }
}

function nextMasterBuilder(s, from) {
  const n = s.order.length, start = s.order.indexOf(from);
  for (let i = 1; i <= n; i++) {
    const id = s.order[(start + i) % n];
    if (canBeMasterBuilder(s, id)) return id;
  }
  // Nobody may be Master Builder (every active player holds 5 Banks, or is barred): the hammer still moves to the next active seat.
  for (let i = 1; i <= n; i++) {
    const id = s.order[(start + i) % n];
    if (s.players[id].status === 'active') return id;
  }
  return null;
}

function roundReady(s) {
  return s.phase === 'turns' && s.order.every(id => { const p = s.players[id]; return p.status !== 'active' || (p.step === 'done' && !p.tasks.length); });
}

function endRound(s) {
  if (s.config.fortune) {
    for (const id of s.order) { const p = s.players[id]; if (p.built >= 2) gainCoins(s, p, 1, 'round'); }
    // A Jeweler its builder could not pay for gives every other player a coin, completed towns included (fortune p3).
    for (const owner of s.jewelerOwed) for (const id of s.order) if (id !== owner && s.players[id].status !== 'left') gainCoins(s, s.players[id], 1, 'jeweler');
    s.jewelerOwed = [];
  }
  if (s.config.variant === 'townHall' && s.deck.shown) { s.deck.discard.push(s.deck.shown); s.deck.shown = null; }
  s.round++;
  if (s.config.variant === 'standard') s.masterBuilder = nextMasterBuilder(s, s.masterBuilder) ?? s.masterBuilder;
  normalizeTasks(s);
  beginRound(s);
}

function finish(s) {
  s.phase = 'ended'; s.named = null; s.choosing = false;
  const n = s.order.length, { fortune } = s.config;
  const feastHalls = id => placed(s.players[id].grid).filter(b => b.id === 'feast_hall').length;
  const coinsLeft = id => feeding(s.players[id].grid, s.players[id].coins, fortune).coinsLeft;
  // The Starloom: towns completed in the same round tie and share the higher place (base p8).
  const doneRound = id => s.players[id].completedRound ?? s.round;
  const completionRank = id => 1 + s.order.filter(o => doneRound(o) < doneRound(id)).length;
  const scores = {};
  s.order.forEach((id, i) => {
    const p = s.players[id];
    const right = n > 1 ? s.order[(i - 1 + n) % n] : null;
    scores[id] = scoreTown(p.grid, {
      coins: p.coins, fortune, rightFeastHalls: right ? feastHalls(right) : null, rightCoins: right && fortune ? coinsLeft(right) : null,
      completionRank: completionRank(id), hollowSpent: p.hollowSpent,
    });
  });
  const key = id => [-scores[id].total, s.players[id].mbTurns, scores[id].empty, -scores[id].cottageCount];
  const compare = (a, b) => { const ka = key(a), kb = key(b); for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i]; return 0; };
  const left = s.order.filter(id => s.players[id].status === 'left');
  // Seats removed mid-game rank below everyone who stayed, and cannot win unless nobody stayed.
  const ranking = [...s.order.filter(id => !left.includes(id)).sort(compare), ...left.sort(compare)];
  const contenders = left.length < s.order.length ? ranking.slice(0, s.order.length - left.length) : ranking;
  const winners = contenders.filter(id => compare(id, contenders[0]) === 0);
  s.result = { scores, ranking, winners, left: s.order.filter(id => left.includes(id)) };
  if (s.config.variant === 'solo') {
    const total = scores[s.order[0]].total;
    s.result.skill = SOLO.skillLevels.find(l => total >= l.min).name;
  }
  log(s, { type: 'end', winners });
}

// Preview of the final scores for the current boards, as if every town ended now.
export function projectScores(state) {
  if (state.phase === 'ended') return clone(state.result);
  // finish only reads the players, so a shallow probe with its own log is enough.
  const probe = { ...state, log: [] };
  finish(probe);
  return probe.result;
}

function parseCell(value) {
  check(Array.isArray(value) && value.length === 2 && inBounds(value[0], value[1]), 'INVALID_CELL', 'Cells are [row, column] pairs inside the 4x4 grid.');
  return value;
}
function parseResource(value) {
  check(RESOURCES.includes(value), 'INVALID_RESOURCE', 'Resource must be wood, wheat, brick, glass or stone.');
  return value;
}

// ---------- placing the round's resource ----------
function placeBase(s, a) {
  const { variant } = s.config;
  if (variant === 'standard') return s.named;
  if (variant === 'townHall') return s.choosing ? null : s.named;
  check(s.deck.revealed.includes(a.card), 'INVALID_CARD', 'Pick one of the revealed resource cards.');
  return a.card;
}
const placeBaseFor = s => (s.config.variant === 'townHall' && s.choosing ? null : s.named);

// The Petal Promenade. Resources named by others must go on its coin squares while any is empty. A player's own naming, or a
// free choice, may not, unless nothing else is empty or they are the last town still building (fortune p4).
function petalRule(s, p, byOther) {
  const coins = p.boardCoins.filter(b => b.from === 'petal' && isEmpty(p, b.cell)).map(b => b.cell.join());
  if (!coins.length) return {};
  if (byOther) return { forced: new Set(coins) };
  const others = emptyCells(p).some(c => !coins.includes(c.join()));
  return others && active(s).length > 1 ? { banned: new Set(coins) } : {};
}
const petalAllows = (petal, cell) => (petal.forced ? petal.forced.has(cell.join()) : !petal.banned?.has(cell.join()));
function boardCell(p, value, petal) {
  const cell = freeSquare(p, value);
  check(petalAllows(petal, cell), 'PETAL', petal.forced ? 'This resource must go on a Petal Promenade coin square.' : 'Your own resource may not go on a Petal Promenade coin square.');
  return cell;
}

// Placement routes. `board` routes put a cube on the town. `other` routes only take a resource named by another player.
const ROUTES = {
  normal: {
    board: true,
    apply(s, p, a, base, petal) {
      const res = base ?? parseResource(a.resource);
      if (base !== null) check(a.resource === undefined || a.resource === base, 'WRONG_RESOURCE', 'Place the named resource.');
      landCube(s, p, boardCell(p, a.cell, petal), res);
      return res;
    },
  },
  coin: {
    board: true, other: true,
    apply(s, p, a, base, petal) {
      check(s.config.fortune, 'NO_FORTUNE', 'Coins need the Fortune expansion.');
      check(p.coins >= 1, 'NO_COIN', 'No coin to spend.');
      const res = parseResource(a.resource);
      check(res !== base, 'WRONG_RESOURCE', 'Choose a different resource than the named one.');
      const cell = boardCell(p, a.cell, petal);
      spendCoins(s, p, 1, 'change');
      if (built(p, 'hollow_hill')) p.hollowSpent++;
      landCube(s, p, cell, res);
      return res;
    },
  },
  factory: {
    board: true, other: true,
    apply(s, p, a, base, petal) {
      check(placed(p.grid).some(b => b.id === 'factory' && p.grid[b.r][b.c].res === base), 'NO_FACTORY', 'You have no Factory holding the named resource.');
      const res = parseResource(a.resource);
      check(res !== base, 'WRONG_RESOURCE', 'Choose a different resource than the named one.');
      landCube(s, p, boardCell(p, a.cell, petal), res);
      return res;
    },
  },
  cavern: {
    other: true,
    apply(s, p, a, base) {
      check(s.config.cavern, 'NO_CAVERN', 'The Cavern rule is not in use.');
      check(p.cavern.length < 2, 'CAVERN_FULL', 'The Cavern holds at most 2 resources.');
      p.cavern.push(base);
      return base;
    },
  },
  warehouse: {
    other: true,
    apply(s, p, a, base) {
      const [wr, wc] = parseCell(a.warehouse);
      const house = p.grid[wr][wc];
      check(house?.building === 'warehouse', 'NO_WAREHOUSE', 'That square is not a Warehouse.');
      if (a.swap) {
        const out = parseResource(a.swap.resource);
        const at = house.stored.indexOf(out);
        check(at >= 0, 'NOT_STORED', 'The Warehouse does not hold that resource.');
        const cell = freeSquare(p, a.swap.cell);
        house.stored.splice(at, 1);
        landCube(s, p, cell, out);
      }
      check(house.stored.length < 3, 'WAREHOUSE_FULL', 'A Warehouse holds at most 3 resources.');
      house.stored.push(base);
      return base;
    },
  },
  oddity: {
    other: true,
    apply(s, p, a, base) {
      const [r, c] = parseCell(a.shop);
      const shop = p.grid[r][c];
      check(shop?.building === 'oddity_shop', 'NO_ODDITY_SHOP', 'That square is not an Oddity Shop.');
      check(shop.stored.length < 1, 'ODDITY_FULL', 'An Oddity Shop holds 1 resource.');
      shop.stored.push(base);
      return base;
    },
  },
  museum: {
    other: true,
    apply(s, p, a, base) {
      check(museumHolds(p, base), 'NO_MUSEUM', 'None of your Museums holds the named resource.');
      gainCoins(s, p, 1, 'museum');
      return base;
    },
  },
  bondmaker: {
    other: true,
    apply(s, p, a, base) {
      check(built(p, 'statue_bondmaker'), 'NOT_ALLOWED', 'Statue of the Bondmaker is not built.');
      const [r, c] = parseCell(a.cell);
      check(p.grid[r][c]?.building === 'cottage' && !p.grid[r][c].held, 'INVALID_CELL', 'Pick a Cottage that holds no resource.');
      p.grid[r][c].held = base;
      return base;
    },
  },
};
const museumHolds = (p, res) => placed(p.grid).some(b => b.id === 'museum' && p.grid[b.r][b.c].stored.includes(res));
const emptyShops = p => placed(p.grid).filter(b => b.id === 'oddity_shop' && p.grid[b.r][b.c].stored.length < 1).map(b => [b.r, b.c]);
const freeCottages = p => (built(p, 'statue_bondmaker') ? placed(p.grid).filter(b => b.id === 'cottage' && !p.grid[b.r][b.c].held).map(b => [b.r, b.c]) : []);

function doPlace(s, id, a) {
  const p = s.players[id];
  check(s.phase === 'turns', 'WRONG_PHASE', 'The Master Builder has not named a resource yet.');
  check(p.step === 'place', 'WRONG_STEP', 'This player has already placed a resource this round.');
  const base = placeBase(s, a);
  const isMb = s.config.variant === 'standard' && s.masterBuilder === id;
  // "Named by another player": the condition for the Factory, Warehouse, Cavern, coins and the Fortune cards.
  // In Town Hall and Solo the drawn card counts, as it does for the Factory (base p6).
  const byOther = base !== null && !isMb;
  const via = a.via ?? 'normal';
  const route = ROUTES[via];
  check(route, 'INVALID_ACTION', `Unknown placement route ${via}.`);
  check(!route.other || byOther, 'NOT_ALLOWED', 'Only a resource named by another player can be changed or set aside.');
  const petal = petalRule(s, p, byOther);
  check(route.board || !petal.forced, 'PETAL', 'This resource must go on a Petal Promenade coin square.');
  const res = route.apply(s, p, a, base, petal);
  if (s.config.variant === 'solo') {
    s.deck.revealed.splice(s.deck.revealed.indexOf(a.card), 1);
    s.deck.draw.push(a.card);
    refillRevealed(s);
  }
  p.step = 'build';
  log(s, { type: 'place', player: id, resource: res, via, cell: a.cell ?? null });
  if (byOther && via !== 'coin' && built(p, 'southern_semaphore') && emptyCells(p).length) p.tasks.unshift({ kind: 'semaphore', resource: base });
}

function doBuild(s, id, a) {
  const p = s.players[id];
  check(s.phase === 'turns' && p.step === 'build', 'WRONG_STEP', 'Place your resource before constructing.');
  const card = CARDS[a.building];
  check(card, 'UNKNOWN_BUILDING', 'Unknown building.');
  check(availableCards(s, p).some(c => c.id === card.id), 'NOT_AVAILABLE', 'That building is not available to this player.');
  check(Array.isArray(a.cells) && a.cells.length > 0, 'INVALID_CELL', 'List the cells of the pattern.');
  const wanted = cellKey(a.cells.map(parseCell));
  const match = findMatches(p.grid, card).find(m => cellKey(m.cells) === wanted);
  check(match, 'PATTERN_MISMATCH', 'Those squares do not hold the pattern, in any rotation or mirror image.');
  const at = parseCell(a.at);
  check(buildSquares(p, card, match.consumed).some(c => sameCell(c, at)), 'INVALID_CELL',
    anywhere(p, card.id) ? 'Place the building on an empty square.' : 'Place the building on one of the squares whose resources were removed.');
  const forge = !p.prismUsed && (built(p, 'prism_forge') || card.id === 'prism_forge');
  const before = forge ? clone(p.grid) : null;
  const consumedRes = match.consumed.map(([r, c]) => p.grid[r][c].cube);
  for (const [r, c] of match.consumed) p.grid[r][c] = null;
  p.built++; p.builtTotal++;
  const follow = construct(s, p, card.id, at, a.choose, 'build', { consumed: match.consumed, consumedRes });
  const options = forge ? prismOptions(s, p, before, card.id, match) : [];
  p.tasks.unshift(...(options.length ? [{ kind: 'prism', built: card.id, options }] : []), ...follow);
}

// Oddity Shop: at the start of their Master Builder turn, a player may take another player's stored resource (fortune p3).
function oddityOffers(s, id) {
  const p = s.players[id];
  if (!s.config.fortune || s.oddityTaken || !emptyCells(p).length) return [];
  return s.order.filter(o => o !== id).flatMap(from => placed(s.players[from].grid)
    .filter(b => b.id === 'oddity_shop' && s.players[from].grid[b.r][b.c].stored.length)
    .map(b => ({ from, shop: [b.r, b.c], resource: s.players[from].grid[b.r][b.c].stored[0] })));
}
function doOddityTake(s, id, a) {
  const p = s.players[id];
  check(s.phase === 'name' && s.masterBuilder === id, 'WRONG_PHASE', 'Only the Master Builder takes from an Oddity Shop, before naming.');
  const offer = oddityOffers(s, id).find(o => o.from === a.from && Array.isArray(a.shop) && sameCell(o.shop, a.shop));
  check(offer, 'NOT_AVAILABLE', 'That Oddity Shop holds nothing to take.');
  const cell = freeSquare(p, a.cell);
  s.players[a.from].grid[offer.shop[0]][offer.shop[1]].stored.pop();
  s.oddityTaken = true;
  landCube(s, p, cell, offer.resource);
  log(s, { type: 'place', player: id, resource: offer.resource, via: 'oddityTake', from: a.from, cell });
  gainCoins(s, p, 1, 'oddity_shop');
  if (!gridFull(p)) return;
  // A resource from an Oddity Shop that fills the board completes the town, and the hammer moves on.
  p.status = 'complete'; p.step = 'complete'; p.completedRound = s.round; p.tasks = [];
  log(s, { type: 'complete', player: id });
  const next = nextMasterBuilder(s, id);
  if (!next) return finish(s);
  s.masterBuilder = next; s.players[next].mbTurns++; s.oddityTaken = false;
}

// After every action: drop decisions that can no longer be made, complete stuck towns, and end the round once everyone is done.
function settle(s) {
  normalizeTasks(s);
  // A free building can fill a town before its owner places this round's resource. Then there is nothing to place.
  for (const id of active(s)) if (s.players[id].step === 'place' && gridFull(s.players[id])) s.players[id].step = 'build';
  if (s.phase === 'turns') for (const id of s.order) if (s.players[id].step === 'build') completeIfStuck(s, s.players[id]);
  if (s.phase !== 'ended' && !active(s).length) return finish(s);
  if (s.phase !== 'ended' && roundReady(s)) endRound(s);
}

// Takes a seat out of the game (a kicked or departed player). Their board stays and scores as it stands. Any pending
// decision is dropped: a monument choice, a Guild or Grove step, a resource they placed but did not finish building.
// They no longer block the round, are skipped as Master Builder, and are marked 'left' in the final standings.
export function removePlayer(state, playerId) {
  check(state && state.schema === 1, 'INVALID_STATE', 'Not a Tiny Towns state.');
  const s = cloneState(state);
  const p = s.players[playerId];
  check(p, 'UNKNOWN_PLAYER', 'Unknown player.');
  check(s.phase !== 'ended', 'GAME_OVER', 'The game has ended.');
  check(p.status !== 'left', 'PLAYER_LEFT', 'That player has already left.');
  const wasMasterBuilder = s.phase === 'name' && s.masterBuilder === playerId;
  p.status = 'left'; p.step = 'complete'; p.monumentChoices = null; p.tasks = [];
  log(s, { type: 'left', player: playerId });
  if (wasMasterBuilder) {
    p.mbTurns--;
    s.masterBuilder = nextMasterBuilder(s, playerId);
    if (s.masterBuilder === null) { finish(s); return s; }
    s.players[s.masterBuilder].mbTurns++;
    s.oddityTaken = false;
  }
  if (!active(s).length) { finish(s); return s; }
  if (s.phase === 'setup') { if (s.order.every(id => s.players[id].status === 'left' || s.players[id].monument)) beginRound(s); }
  else settle(s);
  return s;
}

export function applyAction(state, playerId, action) {
  check(state && state.schema === 1, 'INVALID_STATE', 'Not a Tiny Towns state.');
  check(action && typeof action.type === 'string', 'INVALID_ACTION', 'Actions need a type.');
  const s = cloneState(state);
  const p = s.players[playerId];
  check(p, 'UNKNOWN_PLAYER', 'Unknown player.');
  check(s.phase !== 'ended', 'GAME_OVER', 'The game has ended.');
  check(p.status !== 'left', 'PLAYER_LEFT', 'This player has left the game.');
  if (p.tasks.length) {
    resolveTask(s, p, action);
    settle(s);
    return s;
  }
  switch (action.type) {
    case 'keepMonument': {
      check(s.phase === 'setup' && p.monumentChoices, 'WRONG_PHASE', 'Monuments are not being chosen.');
      check(!p.monument, 'ALREADY_CHOSEN', 'You already kept a monument.');
      check(p.monumentChoices.includes(action.monument), 'INVALID_MONUMENT', 'Keep one of your two dealt monuments.');
      p.monument = action.monument; p.monumentChoices = null;
      if (s.order.every(id => s.players[id].status === 'left' || s.players[id].monument)) beginRound(s);
      return s;
    }
    case 'name': {
      check(s.phase === 'name', 'WRONG_PHASE', 'No resource is being named.');
      check(s.masterBuilder === playerId, 'NOT_MASTER_BUILDER', 'Only the Master Builder names a resource.');
      const resource = parseResource(action.resource);
      check(nameable(s, playerId).includes(resource), 'BANK_BLOCKED', 'Your Bank holds that resource, so you may not name it.');
      s.named = resource; s.phase = 'turns';
      log(s, { type: 'name', player: playerId, resource: s.named });
      break;
    }
    case 'oddityTake': doOddityTake(s, playerId, action); break;
    case 'place': doPlace(s, playerId, action); break;
    case 'build': doBuild(s, playerId, action); break;
    case 'finishTown': {
      check(s.phase === 'turns' && p.step === 'build' && gridFull(p), 'NOT_ALLOWED', 'Only a full town can be completed.');
      p.status = 'complete'; p.step = 'complete'; p.completedRound = s.round;
      log(s, { type: 'complete', player: playerId });
      break;
    }
    case 'done': {
      check(s.phase === 'turns' && p.step === 'build', 'WRONG_STEP', 'Place a resource before ending your round.');
      p.step = 'done';
      break;
    }
    default:
      check(!TASK_ACTIONS.has(action.type), 'WRONG_STEP', 'Nothing is waiting for that choice.');
      check(false, 'INVALID_ACTION', `Unknown action ${action.type}.`);
  }
  if (s.phase !== 'ended') settle(s);
  return s;
}

// ---------- what a player may do now ----------
function placeActions(s, id) {
  const p = s.players[id], out = [];
  const isMb = s.config.variant === 'standard' && s.masterBuilder === id;
  const bases = s.config.variant === 'solo' ? [...new Set(s.deck.revealed)] : [placeBaseFor(s)];
  for (const base of bases) {
    const extra = s.config.variant === 'solo' ? { card: base } : {};
    const byOther = base !== null && !isMb, petal = petalRule(s, p, byOther);
    const cells = emptyCells(p).filter(cell => petalAllows(petal, cell));
    if (base === null) { for (const resource of RESOURCES) for (const cell of cells) out.push({ type: 'place', cell, resource }); continue; }
    for (const cell of cells) out.push({ type: 'place', cell, ...extra });
    if (!byOther) continue;
    const others = RESOURCES.filter(r => r !== base);
    if (s.config.fortune && p.coins >= 1) for (const resource of others) for (const cell of cells) out.push({ type: 'place', via: 'coin', cell, resource, ...extra });
    if (placed(p.grid).some(b => b.id === 'factory' && p.grid[b.r][b.c].res === base)) for (const resource of others) for (const cell of cells) out.push({ type: 'place', via: 'factory', cell, resource, ...extra });
    if (petal.forced) continue;
    for (const b of placed(p.grid).filter(x => x.id === 'warehouse')) {
      const stored = p.grid[b.r][b.c].stored;
      if (stored.length < 3) out.push({ type: 'place', via: 'warehouse', warehouse: [b.r, b.c], ...extra });
      for (const resource of new Set(stored)) for (const cell of emptyCells(p)) out.push({ type: 'place', via: 'warehouse', warehouse: [b.r, b.c], swap: { resource, cell }, ...extra });
    }
    if (s.config.cavern && p.cavern.length < 2) out.push({ type: 'place', via: 'cavern', ...extra });
    for (const shop of emptyShops(p)) out.push({ type: 'place', via: 'oddity', shop, ...extra });
    if (museumHolds(p, base)) out.push({ type: 'place', via: 'museum', ...extra });
    for (const cell of freeCottages(p)) out.push({ type: 'place', via: 'bondmaker', cell, ...extra });
  }
  return out;
}

export function getLegalActions(state, playerId) {
  const s = state, p = s.players[playerId];
  if (!p || s.phase === 'ended') return [];
  if (s.phase === 'setup') return p.monumentChoices ? p.monumentChoices.map(monument => ({ type: 'keepMonument', monument })) : [];
  if (p.status !== 'active') return [];
  if (p.tasks.length) return TASKS[p.tasks[0].kind].legal(s, p, p.tasks[0]);
  if (s.phase === 'name') {
    if (s.masterBuilder !== playerId) return [];
    const takes = oddityOffers(s, playerId).flatMap(o => emptyCells(p).map(cell => ({ type: 'oddityTake', from: o.from, shop: o.shop, cell })));
    return [...nameable(s, playerId).map(resource => ({ type: 'name', resource })), ...takes];
  }
  if (p.step === 'place') return placeActions(s, playerId);
  if (p.step === 'build') {
    const out = [];
    for (const option of buildOptions(s, p)) {
      for (const at of buildSquares(p, option.card, option.consumed)) for (const choose of resourceChoices(p, option.card.id)) {
        out.push({ type: 'build', building: option.card.id, cells: option.cells, at, ...withChoice(choose) });
      }
    }
    if (gridFull(p)) out.push({ type: 'finishTown' });
    out.push({ type: 'done' });
    return out;
  }
  return [];
}

// The decision a player faces now, for a client to render. getLegalActions lists the exact options.
function pendingFor(s, id) {
  const p = s.players[id];
  if (!p || s.phase === 'ended') return null;
  if (s.phase === 'setup') return p.monumentChoices ? { kind: 'keepMonument', monuments: [...p.monumentChoices] } : null;
  if (p.status !== 'active') return null;
  if (p.tasks.length) return TASKS[p.tasks[0].kind].pending(s, p, p.tasks[0]);
  if (s.phase === 'name') {
    if (s.masterBuilder !== id) return null;
    const oddity = oddityOffers(s, id);
    return { kind: 'name', resources: nameable(s, id), ...(oddity.length ? { oddity } : {}) };
  }
  switch (p.step) {
    case 'place': return s.config.variant === 'solo' ? { kind: 'place', resource: null, cards: [...s.deck.revealed] } : { kind: 'place', resource: placeBaseFor(s) };
    case 'build': return { kind: 'build', canFinish: gridFull(p) };
    default: return null;
  }
}

export function getPlayerView(state, viewerId) {
  const view = cloneState(state);
  delete view.rng;
  if (view.deck) {
    view.deck = { drawCount: view.deck.draw.length, discardCount: view.deck.discard.length, revealed: view.deck.revealed, shown: view.deck.shown };
  }
  for (const id of view.order) {
    const p = view.players[id];
    p.coinCap = coinCap(state.players[id]);
    if (id === viewerId) continue;
    if (p.monumentChoices) p.monumentChoices = p.monumentChoices.length;
    if (p.monument && !p.monumentBuilt) p.monument = true;
  }
  view.viewer = viewerId;
  view.pending = pendingFor(state, viewerId);
  view.projected = projectScores(state);
  return view;
}

export function assertInvariants(state) {
  for (const id of state.order) {
    const p = state.players[id];
    check(p.grid.length === SIZE && p.grid.every(row => row.length === SIZE), 'INVARIANT', 'Grid must be 4x4.');
    check(p.cavern.length <= 2 && p.coins >= 0 && p.coins <= coinCap(p), 'INVARIANT', 'Cavern or chest out of range.');
    check(p.coins === 0 || state.config.fortune, 'INVARIANT', 'Coins without Fortune.');
    check(p.status === 'active' || p.tasks.length === 0, 'INVARIANT', 'Only active players have decisions waiting.');
    for (const b of placed(p.grid)) {
      const entry = p.grid[b.r][b.c];
      if (b.id === 'warehouse') check(entry.stored.length <= 3, 'INVARIANT', 'Warehouse overfull.');
      if (b.id === 'oddity_shop') check(entry.stored.length <= 1, 'INVARIANT', 'Oddity Shop overfull.');
      if (b.id === 'museum') check(entry.stored.length === 2, 'INVARIANT', 'A Museum holds 2 resources.');
    }
    const banks = bankResources(p);
    check(new Set(banks).size === banks.length && banks.length <= 5, 'INVARIANT', 'Banks must hold different resources.');
    const monuments = placed(p.grid).filter(b => CARDS[b.id].monument);
    check(monuments.length === (p.monumentBuilt ? 1 : 0) && monuments.every(b => b.id === p.monument), 'INVARIANT', 'Only the kept monument may be built, once.');
    check(p.opaleye.length <= 3 && new Set(p.opaleye).size === p.opaleye.length, 'INVARIANT', "Opaleye's Watch holds up to 3 different buildings.");
  }
  if (state.phase === 'name') {
    check(canBeMasterBuilder(state, state.masterBuilder) || !state.order.some(id => canBeMasterBuilder(state, id)), 'INVARIANT', 'The Master Builder must be an active player without Fort Ironweed or 5 Banks, unless nobody qualifies.');
  }
  return true;
}

// Party stats: every town is its own side, in the engine's final ranking (seats that left rank last); the winners share 1st.
export function result(s) {
  if (s?.phase !== 'ended') return null;
  if (s.config.variant === 'solo') {
    const [id] = s.order;
    if (s.players[id].status === 'left') return null;
    return { kind: 'solo', mode: 'solo', players: [id], score: s.result.scores[id].total };
  }
  const { ranking, winners } = s.result;
  return { kind: 'versus', mode: null, sides: ranking.map((id, i) => ({ players: [id], place: winners.includes(id) ? 1 : i + 1 })), scores: Object.fromEntries(ranking.map(id => [id, s.result.scores[id].total])) };
}

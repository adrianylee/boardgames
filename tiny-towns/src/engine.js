import { RESOURCES, SIZE, CARDS, BUILDINGS, MONUMENTS, BUILDING_TYPES, SOLO } from './content.js';
import { findMatches, cellKey } from './patterns.js';
import { scoreTown, placed, shrineVp } from './scoring.js';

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
const COIN_CAP = 4;
const ROUNDS_PER_CYCLE = 3;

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

const inBounds = (r, c) => Number.isInteger(r) && Number.isInteger(c) && r >= 0 && c >= 0 && r < SIZE && c < SIZE;
const isEmpty = (p, [r, c]) => inBounds(r, c) && p.grid[r][c] === null;
const emptyCells = p => { const out = []; p.grid.forEach((row, r) => row.forEach((cell, c) => { if (!cell) out.push([r, c]); })); return out; };
const gridFull = p => emptyCells(p).length === 0;
const active = s => s.order.filter(id => s.players[id].status === 'active');
const hasBuilding = (p, id) => placed(p.grid).some(b => b.id === id);
const bankResources = p => placed(p.grid).filter(b => b.id === 'bank').map(b => p.grid[b.r][b.c].res);
const fortBuilt = p => p.monumentBuilt && p.monument === 'fort_ironweed';

// Each Bank holds a different resource, which is why a town has at most 5 Banks (base p7).
const resourceChoices = (p, id) => (id === 'factory' ? RESOURCES : id === 'bank' ? RESOURCES.filter(r => !bankResources(p).includes(r)) : [undefined]);

// Resources the Master Builder may name. Banks block theirs. If Banks block all 5, nothing is blocked.
function nameable(s, id) {
  const blocked = bankResources(s.players[id]);
  const open = RESOURCES.filter(r => !blocked.includes(r));
  return open.length ? open : [...RESOURCES];
}

// Fort Ironweed's owner is skipped as Master Builder unless only Fort Ironweed owners are left (base p8).
function canBeMasterBuilder(s, id) {
  const p = s.players[id];
  return p.status === 'active' && (!fortBuilt(p) || active(s).every(other => fortBuilt(s.players[other])));
}

function isUsable(card, config) {
  if (card.pack === 'fortune' && !config.fortune) return false;
  if (card.status === 'unimplemented' && !config.allowUnimplemented) return false;
  if (card.status === 'partial' && !config.allowPartial && !config.allowUnimplemented) return false;
  const removed = config.variant === 'solo' ? SOLO.soloRemoved : config.variant === 'townHall' ? SOLO.townHallRemoved : [];
  if (removed.includes(card.id)) return false;
  if (config.variant === 'solo' && config.fortune && SOLO.soloFortuneRemoved.includes(card.id)) return false;
  return true;
}

function chooseSupply(s) {
  const { config } = s;
  const pool = BUILDINGS.filter(b => b.id !== 'cottage' && isUsable(b, config));
  if (config.buildings) {
    check(Array.isArray(config.buildings) && config.buildings.length === BUILDING_TYPES.length, 'INVALID_SUPPLY', 'Name exactly one building per type.');
    const types = new Set();
    for (const id of config.buildings) {
      const card = pool.find(b => b.id === id);
      check(card, 'INVALID_SUPPLY', `Building ${id} is not available in this setup.`);
      check(!types.has(card.type), 'INVALID_SUPPLY', 'One building per type.');
      types.add(card.type);
    }
    return ['cottage', ...config.buildings];
  }
  const picks = BUILDING_TYPES.map(type => {
    const pile = shuffle(s, pool.filter(b => b.type === type));
    check(pile.length > 0, 'INVALID_SUPPLY', `No usable building of type ${type}.`);
    return pile;
  });
  let chosen = picks.map(pile => pile[0]);
  while (chosen.filter(b => b.pack === 'fortune').length > 4) {
    const i = chosen.findIndex(b => b.pack === 'fortune');
    const base = picks[i].find(b => b.pack === 'base');
    chosen[i] = base ?? picks[i][0];
    if (!base) break;
  }
  return ['cottage', ...chosen.map(b => b.id)];
}

function newPlayer(id) {
  return {
    id, grid: emptyGrid(), status: 'active', step: 'place', mbTurns: 0, built: 0, builtTotal: 0, coins: 0,
    cavern: [], monumentChoices: null, monument: null, monumentBuilt: false, guildLeft: 0, completedRound: null,
  };
}

export function createGame(options = {}) {
  const players = options.players;
  check(Array.isArray(players) && players.length >= 1 && players.length <= 6, 'INVALID_PLAYERS', 'Tiny Towns supports 1 to 6 players.');
  check(players.every(p => typeof p === 'string' && p) && new Set(players).size === players.length, 'INVALID_PLAYERS', 'Player IDs must be unique strings.');
  const variant = options.variant ?? (players.length === 1 ? 'solo' : 'standard');
  check(['standard', 'townHall', 'solo'].includes(variant), 'INVALID_VARIANT', 'Variant must be standard, townHall or solo.');
  check((variant === 'solo') === (players.length === 1), 'INVALID_VARIANT', 'Solo needs exactly one player, and one player needs solo.');
  const config = {
    variant, fortune: !!options.fortune, cavern: !!options.cavern, monuments: !!options.monuments,
    allowUnimplemented: !!options.allowUnimplemented, allowPartial: !!options.allowPartial,
    buildings: options.buildings ?? null, seed: options.seed ?? 1,
  };
  const s = {
    schema: 1, config, rng: config.seed >>> 0, phase: 'turns', round: 1, order: [...players], masterBuilder: null,
    named: null, choosing: false, supply: [], players: {}, deck: null, monumentDeal: null, log: [], result: null,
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
    const deal = shuffle(s, MONUMENTS.filter(m => isUsable(m, config)).map(m => m.id));
    // 2 each when the pool allows, otherwise 1 each. With 1 there is nothing to choose, so it is kept at once.
    const perPlayer = Math.min(2, Math.floor(deal.length / players.length));
    check(perPlayer >= 1, 'NOT_ENOUGH_MONUMENTS', `${players.length} players need at least ${players.length} usable monuments; ${deal.length} are available.`);
    s.monumentDeal = { perPlayer, pool: deal.length };
    for (const id of players) {
      const hand = deal.splice(0, perPlayer);
      if (hand.length === 1) s.players[id].monument = hand[0];
      else s.players[id].monumentChoices = hand;
    }
    if (perPlayer === 1) beginRound(s);
    else s.phase = 'setup';
  } else beginRound(s);
  return s;
}

function log(s, entry) { s.log.push(deepFreeze(clone({ round: s.round, ...entry }))); if (s.log.length > 600) s.log.shift(); }

const supplyCards = (s, p) => s.supply.map(id => CARDS[id]).filter(card => resourceChoices(p, card.id).length > 0);
function availableCards(s, p) {
  const cards = supplyCards(s, p);
  if (p.monument && !p.monumentBuilt) cards.push(CARDS[p.monument]);
  return cards;
}

// The grid entry for a newly constructed or placed building. Call it before changing the grid.
function newBuilding(p, id, choose) {
  const entry = { building: id };
  if (id === 'warehouse') entry.stored = [];
  if (id === 'factory' || id === 'bank') entry.res = parseResource(choose);
  if (id === 'bank') check(!bankResources(p).includes(entry.res), 'BANK_RESOURCE_USED', 'Each of your Banks must hold a different resource.');
  if (id === 'shrine_elder_tree') entry.vp = shrineVp(placed(p.grid).length);
  return entry;
}
const buildOptions = (s, p) => availableCards(s, p).flatMap(card => findMatches(p.grid, card).map(m => ({ card, ...m })));

function completeIfStuck(s, p) {
  if (p.status !== 'active' || p.step === 'guild' || p.step === 'grove') return;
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
  s.named = null; s.choosing = false;
  for (const id of now) {
    const p = s.players[id];
    p.built = 0;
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
  return null;
}

function roundReady(s) {
  return s.phase === 'turns' && s.order.every(id => { const p = s.players[id]; return p.status !== 'active' || p.step === 'done'; });
}

function endRound(s) {
  if (s.config.fortune) {
    for (const id of s.order) { const p = s.players[id]; if (p.built >= 2 && p.coins < COIN_CAP) { p.coins++; log(s, { type: 'coin', player: id }); } }
  }
  if (s.config.variant === 'townHall' && s.deck.shown) { s.deck.discard.push(s.deck.shown); s.deck.shown = null; }
  s.round++;
  if (s.config.variant === 'standard') s.masterBuilder = nextMasterBuilder(s, s.masterBuilder) ?? s.masterBuilder;
  beginRound(s);
}

function finish(s) {
  s.phase = 'ended'; s.named = null; s.choosing = false;
  const n = s.order.length;
  const feastHalls = id => placed(s.players[id].grid).filter(b => b.id === 'feast_hall').length;
  // The Starloom: towns completed in the same round tie and share the higher place (base p8).
  const doneRound = id => s.players[id].completedRound ?? s.round;
  const completionRank = id => 1 + s.order.filter(o => doneRound(o) < doneRound(id)).length;
  const scores = {};
  s.order.forEach((id, i) => {
    const p = s.players[id];
    const right = n > 1 ? s.order[(i - 1 + n) % n] : null;
    scores[id] = scoreTown(p.grid, {
      coins: p.coins, fortune: s.config.fortune, rightFeastHalls: right ? feastHalls(right) : null,
      hasCathedralOfCaterina: hasBuilding(p, 'cathedral_of_caterina'), completionRank: completionRank(id),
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

function placeBase(s, a) {
  const { variant } = s.config;
  if (variant === 'standard') return s.named;
  if (variant === 'townHall') return s.choosing ? null : s.named;
  check(s.deck.revealed.includes(a.card), 'INVALID_CARD', 'Pick one of the revealed resource cards.');
  return a.card;
}

function doPlace(s, id, a) {
  const p = s.players[id];
  check(s.phase === 'turns', 'WRONG_PHASE', 'The Master Builder has not named a resource yet.');
  check(p.step === 'place', 'WRONG_STEP', 'This player has already placed a resource this round.');
  const base = placeBase(s, a);
  const isMb = s.config.variant === 'standard' && s.masterBuilder === id;
  const via = a.via ?? 'normal';
  let res;
  if (via === 'normal') {
    res = base ?? parseResource(a.resource);
    if (base !== null) check(a.resource === undefined || a.resource === base, 'WRONG_RESOURCE', 'Place the named resource.');
    const cell = parseCell(a.cell);
    check(isEmpty(p, cell), 'CELL_OCCUPIED', 'That square is not empty.');
    p.grid[cell[0]][cell[1]] = { cube: res };
  } else if (via === 'coin') {
    check(s.config.fortune, 'NO_FORTUNE', 'Coins need the Fortune expansion.');
    check(base !== null && !isMb, 'NOT_ALLOWED', 'Only players other than the Master Builder may spend a coin to change the resource.');
    check(p.coins >= 1, 'NO_COIN', 'No coin to spend.');
    res = parseResource(a.resource);
    check(res !== base, 'WRONG_RESOURCE', 'Choose a different resource than the named one.');
    const cell = parseCell(a.cell);
    check(isEmpty(p, cell), 'CELL_OCCUPIED', 'That square is not empty.');
    p.coins--;
    p.grid[cell[0]][cell[1]] = { cube: res };
  } else if (via === 'factory') {
    check(base !== null && !isMb, 'NOT_ALLOWED', 'Factories only change resources named by another player.');
    check(placed(p.grid).some(b => b.id === 'factory' && p.grid[b.r][b.c].res === base), 'NO_FACTORY', 'You have no Factory holding the named resource.');
    res = parseResource(a.resource);
    check(res !== base, 'WRONG_RESOURCE', 'Choose a different resource than the named one.');
    const cell = parseCell(a.cell);
    check(isEmpty(p, cell), 'CELL_OCCUPIED', 'That square is not empty.');
    p.grid[cell[0]][cell[1]] = { cube: res };
  } else if (via === 'cavern') {
    check(s.config.cavern, 'NO_CAVERN', 'The Cavern rule is not in use.');
    check(base !== null && !isMb, 'NOT_ALLOWED', 'The Cavern holds resources named by other players.');
    check(p.cavern.length < 2, 'CAVERN_FULL', 'The Cavern holds at most 2 resources.');
    p.cavern.push(base); res = base;
  } else if (via === 'warehouse') {
    check(base !== null && !isMb, 'NOT_ALLOWED', 'Warehouses take resources named by other players.');
    const [wr, wc] = parseCell(a.warehouse);
    const house = p.grid[wr][wc];
    check(house?.building === 'warehouse', 'NO_WAREHOUSE', 'That square is not a Warehouse.');
    if (a.swap) {
      const out = parseResource(a.swap.resource);
      const at = house.stored.indexOf(out);
      check(at >= 0, 'NOT_STORED', 'The Warehouse does not hold that resource.');
      const cell = parseCell(a.swap.cell);
      check(isEmpty(p, cell), 'CELL_OCCUPIED', 'That square is not empty.');
      house.stored.splice(at, 1);
      p.grid[cell[0]][cell[1]] = { cube: out };
    }
    check(house.stored.length < 3, 'WAREHOUSE_FULL', 'A Warehouse holds at most 3 resources.');
    house.stored.push(base); res = base;
  } else check(false, 'INVALID_ACTION', `Unknown placement route ${via}.`);

  if (s.config.variant === 'solo') {
    s.deck.revealed.splice(s.deck.revealed.indexOf(a.card), 1);
    s.deck.draw.push(a.card);
    refillRevealed(s);
  }
  p.step = 'build';
  log(s, { type: 'place', player: id, resource: res, via, cell: a.cell ?? null });
  completeIfStuck(s, p);
}

function doBuild(s, id, a) {
  const p = s.players[id];
  check(s.phase === 'turns' && p.step === 'build', 'WRONG_STEP', 'Place your resource before constructing.');
  const card = CARDS[a.building];
  check(card, 'UNKNOWN_BUILDING', 'Unknown building.');
  const available = availableCards(s, p).find(c => c.id === card.id);
  check(available, 'NOT_AVAILABLE', 'That building is not available to this player.');
  check(Array.isArray(a.cells) && a.cells.length > 0, 'INVALID_CELL', 'List the cells of the pattern.');
  const wanted = cellKey(a.cells.map(parseCell));
  const match = findMatches(p.grid, card).find(m => cellKey(m.cells) === wanted);
  check(match, 'PATTERN_MISMATCH', 'Those squares do not hold the pattern, in any rotation or mirror image.');
  const at = parseCell(a.at);
  check(buildSquares(p, card, match).some(([r, c]) => r === at[0] && c === at[1]), 'INVALID_CELL',
    card.id === 'shed' ? 'Place the Shed on an empty square.' : 'Place the building on one of the squares whose resources were removed.');
  const entry = newBuilding(p, card.id, a.choose);
  const consumedRes = match.consumed.map(([r, c]) => p.grid[r][c].cube);
  for (const [r, c] of match.consumed) p.grid[r][c] = null;
  p.grid[at[0]][at[1]] = entry;
  p.built++; p.builtTotal++;
  if (card.monument) p.monumentBuilt = true;
  if (card.id === 'architects_guild') { p.step = 'guild'; p.guildLeft = 2; }
  if (card.id === 'grove_university' && emptyCells(p).length) p.step = 'grove';
  log(s, { type: 'build', player: id, building: card.id, cell: at, consumed: match.consumed, consumedRes });
  completeIfStuck(s, p);
}

// Squares a matched building may go on. A Shed may go on any empty square, counting the freed ones (base p7).
const buildSquares = (p, card, match) => (card.id === 'shed' ? [...match.consumed, ...emptyCells(p)] : match.consumed);

function doGrove(s, id, a) {
  const p = s.players[id];
  check(p.step === 'grove', 'WRONG_STEP', 'Grove University is not waiting for a free building.');
  check(supplyCards(s, p).some(card => card.id === a.building), 'NOT_AVAILABLE', 'Pick a building from the town charter.');
  const cell = parseCell(a.cell);
  check(isEmpty(p, cell), 'CELL_OCCUPIED', 'That square is not empty.');
  p.grid[cell[0]][cell[1]] = newBuilding(p, a.building, a.choose);
  p.step = 'build';
  log(s, { type: 'grove', player: id, building: a.building, cell });
  completeIfStuck(s, p);
}

function doGuild(s, id, a) {
  const p = s.players[id];
  check(p.step === 'guild', 'WRONG_STEP', 'The Architect\'s Guild is not waiting for a replacement.');
  if (a.type === 'guildSkip') { p.step = 'build'; p.guildLeft = 0; completeIfStuck(s, p); return; }
  const [r, c] = parseCell(a.cell);
  const current = p.grid[r][c]?.building;
  check(current && !CARDS[current].monument, 'INVALID_CELL', 'Replace an ordinary building.');
  check(supplyCards(s, p).some(card => card.id === a.building) && a.building !== current, 'NOT_AVAILABLE', 'Pick a different building type from the supply.');
  p.grid[r][c] = newBuilding(p, a.building, a.choose);
  p.guildLeft--;
  log(s, { type: 'replace', player: id, building: a.building, cell: [r, c] });
  if (p.guildLeft === 0) { p.step = 'build'; completeIfStuck(s, p); }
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
  p.status = 'left'; p.step = 'complete'; p.monumentChoices = null; p.guildLeft = 0;
  log(s, { type: 'left', player: playerId });
  if (wasMasterBuilder) {
    p.mbTurns--;
    s.masterBuilder = nextMasterBuilder(s, playerId);
    if (s.masterBuilder === null) { finish(s); return s; }
    s.players[s.masterBuilder].mbTurns++;
  }
  if (!active(s).length) { finish(s); return s; }
  if (s.phase === 'setup' && s.order.every(id => s.players[id].status === 'left' || s.players[id].monument)) beginRound(s);
  else if (roundReady(s)) endRound(s);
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
  switch (action.type) {
    case 'keepMonument': {
      check(s.phase === 'setup' && p.monumentChoices, 'WRONG_PHASE', 'Monuments are not being chosen.');
      check(!p.monument, 'ALREADY_CHOSEN', 'You already kept a monument.');
      check(p.monumentChoices.includes(action.monument), 'INVALID_MONUMENT', 'Keep one of your two dealt monuments.');
      p.monument = action.monument; p.monumentChoices = null;
      if (s.order.every(id => s.players[id].status === 'left' || s.players[id].monument)) beginRound(s);
      break;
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
    case 'place': doPlace(s, playerId, action); break;
    case 'build': doBuild(s, playerId, action); break;
    case 'guildReplace': case 'guildSkip': doGuild(s, playerId, action); break;
    case 'grovePlace': doGrove(s, playerId, action); break;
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
    default: check(false, 'INVALID_ACTION', `Unknown action ${action.type}.`);
  }
  if (s.phase !== 'ended' && roundReady(s)) endRound(s);
  return s;
}

export function getLegalActions(state, playerId) {
  const s = state, p = s.players[playerId];
  if (!p || s.phase === 'ended') return [];
  if (s.phase === 'setup') return p.monumentChoices ? p.monumentChoices.map(monument => ({ type: 'keepMonument', monument })) : [];
  if (s.phase === 'name') return s.masterBuilder === playerId ? nameable(s, playerId).map(resource => ({ type: 'name', resource })) : [];
  if (p.status !== 'active') return [];
  const out = [];
  if (p.step === 'guild') {
    out.push({ type: 'guildSkip' });
    for (const b of placed(p.grid)) {
      if (CARDS[b.id].monument || b.id === 'architects_guild') continue;
      for (const { id } of supplyCards(s, p)) {
        if (id === b.id) continue;
        for (const choose of resourceChoices(p, id)) out.push({ type: 'guildReplace', cell: [b.r, b.c], building: id, ...(choose ? { choose } : {}) });
      }
    }
    return out;
  }
  if (p.step === 'grove') {
    for (const { id } of supplyCards(s, p)) {
      for (const cell of emptyCells(p)) for (const choose of resourceChoices(p, id)) out.push({ type: 'grovePlace', building: id, cell, ...(choose ? { choose } : {}) });
    }
    return out;
  }
  if (p.step === 'place') {
    const isMb = s.config.variant === 'standard' && s.masterBuilder === playerId;
    const bases = s.config.variant === 'solo' ? [...new Set(s.deck.revealed)] : [placeBaseFor(s)];
    const empties = emptyCells(p);
    for (const base of bases) {
      const extra = s.config.variant === 'solo' ? { card: base } : {};
      if (base === null) { for (const resource of RESOURCES) for (const cell of empties) out.push({ type: 'place', cell, resource }); continue; }
      for (const cell of empties) out.push({ type: 'place', cell, ...extra });
      if (isMb) continue;
      if (s.config.fortune && p.coins >= 1) for (const resource of RESOURCES) if (resource !== base) for (const cell of empties) out.push({ type: 'place', via: 'coin', cell, resource, ...extra });
      for (const b of placed(p.grid)) {
        if (b.id === 'factory' && p.grid[b.r][b.c].res === base) for (const resource of RESOURCES) if (resource !== base) for (const cell of empties) out.push({ type: 'place', via: 'factory', cell, resource, ...extra });
        if (b.id === 'warehouse') {
          const stored = p.grid[b.r][b.c].stored;
          if (stored.length < 3) out.push({ type: 'place', via: 'warehouse', warehouse: [b.r, b.c], ...extra });
          for (const resource of new Set(stored)) for (const cell of empties) out.push({ type: 'place', via: 'warehouse', warehouse: [b.r, b.c], swap: { resource, cell }, ...extra });
        }
      }
      if (s.config.cavern && p.cavern.length < 2) out.push({ type: 'place', via: 'cavern', ...extra });
    }
    return out;
  }
  if (p.step === 'build') {
    for (const option of buildOptions(s, p)) {
      for (const at of buildSquares(p, option.card, option)) for (const choose of resourceChoices(p, option.card.id)) {
        out.push({ type: 'build', building: option.card.id, cells: option.cells, at, ...(choose ? { choose } : {}) });
      }
    }
    if (gridFull(p)) out.push({ type: 'finishTown' });
    out.push({ type: 'done' });
    return out;
  }
  return out;
}
const placeBaseFor = s => (s.config.variant === 'townHall' && s.choosing ? null : s.named);

// The decision a player faces now, for a client to render. getLegalActions lists the exact options.
function pendingFor(s, id) {
  const p = s.players[id];
  if (!p || s.phase === 'ended') return null;
  if (s.phase === 'setup') return p.monumentChoices ? { kind: 'keepMonument', monuments: [...p.monumentChoices] } : null;
  if (s.phase === 'name') return s.masterBuilder === id ? { kind: 'name', resources: nameable(s, id) } : null;
  if (p.status !== 'active') return null;
  switch (p.step) {
    case 'place': return s.config.variant === 'solo' ? { kind: 'place', resource: null, cards: [...s.deck.revealed] } : { kind: 'place', resource: placeBaseFor(s) };
    case 'build': return { kind: 'build', canFinish: gridFull(p) };
    case 'guild': return { kind: 'guild', remaining: p.guildLeft };
    case 'grove': return { kind: 'grove', empty: emptyCells(p).length };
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
    check(p.cavern.length <= 2 && p.coins >= 0 && p.coins <= COIN_CAP, 'INVARIANT', 'Cavern or chest out of range.');
    check(p.coins === 0 || state.config.fortune, 'INVARIANT', 'Coins without Fortune.');
    for (const b of placed(p.grid)) {
      if (b.id === 'warehouse') check(p.grid[b.r][b.c].stored.length <= 3, 'INVARIANT', 'Warehouse overfull.');
    }
    const banks = bankResources(p);
    check(new Set(banks).size === banks.length && banks.length <= 5, 'INVARIANT', 'Banks must hold different resources.');
    const monuments = placed(p.grid).filter(b => CARDS[b.id].monument);
    check(monuments.length === (p.monumentBuilt ? 1 : 0) && monuments.every(b => b.id === p.monument), 'INVARIANT', 'Only the kept monument may be built, once.');
  }
  if (state.phase === 'name') {
    check(canBeMasterBuilder(state, state.masterBuilder), 'INVARIANT', 'The Master Builder must be an active player without Fort Ironweed, unless only such players remain.');
  }
  return true;
}

(function(){
const COLORS=['black','white','red','blue','green'];const TOKEN_TYPES=[...COLORS,'gold'];
const DEVELOPMENT_CARDS=[{"id":"dev-black-01","tier":1,"bonus":"black","points":0,"cost":{"black":0,"white":1,"red":1,"blue":1,"green":1}},{"id":"dev-black-02","tier":1,"bonus":"black","points":0,"cost":{"black":0,"white":0,"red":1,"blue":0,"green":2}},{"id":"dev-black-03","tier":1,"bonus":"black","points":0,"cost":{"black":0,"white":2,"red":0,"blue":0,"green":2}},{"id":"dev-black-04","tier":1,"bonus":"black","points":0,"cost":{"black":1,"white":0,"red":3,"blue":0,"green":1}},{"id":"dev-black-05","tier":1,"bonus":"black","points":0,"cost":{"black":0,"white":0,"red":0,"blue":0,"green":3}},{"id":"dev-black-06","tier":1,"bonus":"black","points":0,"cost":{"black":0,"white":1,"red":1,"blue":2,"green":1}},{"id":"dev-black-07","tier":1,"bonus":"black","points":0,"cost":{"black":0,"white":2,"red":1,"blue":2,"green":0}},{"id":"dev-black-08","tier":1,"bonus":"black","points":1,"cost":{"black":0,"white":0,"red":0,"blue":4,"green":0}},{"id":"dev-black-09","tier":2,"bonus":"black","points":1,"cost":{"black":0,"white":3,"red":0,"blue":2,"green":2}},{"id":"dev-black-10","tier":2,"bonus":"black","points":1,"cost":{"black":2,"white":3,"red":0,"blue":0,"green":3}},{"id":"dev-black-11","tier":2,"bonus":"black","points":2,"cost":{"black":0,"white":0,"red":2,"blue":1,"green":4}},{"id":"dev-black-12","tier":2,"bonus":"black","points":2,"cost":{"black":0,"white":5,"red":0,"blue":0,"green":0}},{"id":"dev-black-13","tier":2,"bonus":"black","points":2,"cost":{"black":0,"white":0,"red":3,"blue":0,"green":5}},{"id":"dev-black-14","tier":2,"bonus":"black","points":3,"cost":{"black":6,"white":0,"red":0,"blue":0,"green":0}},{"id":"dev-black-15","tier":3,"bonus":"black","points":3,"cost":{"black":0,"white":3,"red":3,"blue":3,"green":5}},{"id":"dev-black-16","tier":3,"bonus":"black","points":4,"cost":{"black":0,"white":0,"red":7,"blue":0,"green":0}},{"id":"dev-black-17","tier":3,"bonus":"black","points":4,"cost":{"black":3,"white":0,"red":6,"blue":0,"green":3}},{"id":"dev-black-18","tier":3,"bonus":"black","points":5,"cost":{"black":3,"white":0,"red":7,"blue":0,"green":0}},{"id":"dev-blue-01","tier":1,"bonus":"blue","points":0,"cost":{"black":2,"white":1,"red":0,"blue":0,"green":0}},{"id":"dev-blue-02","tier":1,"bonus":"blue","points":0,"cost":{"black":1,"white":1,"red":2,"blue":0,"green":1}},{"id":"dev-blue-03","tier":1,"bonus":"blue","points":0,"cost":{"black":1,"white":1,"red":1,"blue":0,"green":1}},{"id":"dev-blue-04","tier":1,"bonus":"blue","points":0,"cost":{"black":0,"white":0,"red":1,"blue":1,"green":3}},{"id":"dev-blue-05","tier":1,"bonus":"blue","points":0,"cost":{"black":3,"white":0,"red":0,"blue":0,"green":0}},{"id":"dev-blue-06","tier":1,"bonus":"blue","points":0,"cost":{"black":0,"white":1,"red":2,"blue":0,"green":2}},{"id":"dev-blue-07","tier":1,"bonus":"blue","points":0,"cost":{"black":2,"white":0,"red":0,"blue":0,"green":2}},{"id":"dev-blue-08","tier":1,"bonus":"blue","points":1,"cost":{"black":0,"white":0,"red":4,"blue":0,"green":0}},{"id":"dev-blue-09","tier":2,"bonus":"blue","points":1,"cost":{"black":0,"white":0,"red":3,"blue":2,"green":2}},{"id":"dev-blue-10","tier":2,"bonus":"blue","points":1,"cost":{"black":3,"white":0,"red":0,"blue":2,"green":3}},{"id":"dev-blue-11","tier":2,"bonus":"blue","points":2,"cost":{"black":0,"white":5,"red":0,"blue":3,"green":0}},{"id":"dev-blue-12","tier":2,"bonus":"blue","points":2,"cost":{"black":0,"white":0,"red":0,"blue":5,"green":0}},{"id":"dev-blue-13","tier":2,"bonus":"blue","points":2,"cost":{"black":4,"white":2,"red":1,"blue":0,"green":0}},{"id":"dev-blue-14","tier":2,"bonus":"blue","points":3,"cost":{"black":0,"white":0,"red":0,"blue":6,"green":0}},{"id":"dev-blue-15","tier":3,"bonus":"blue","points":3,"cost":{"black":5,"white":3,"red":3,"blue":0,"green":3}},{"id":"dev-blue-16","tier":3,"bonus":"blue","points":4,"cost":{"black":0,"white":7,"red":0,"blue":0,"green":0}},{"id":"dev-blue-17","tier":3,"bonus":"blue","points":4,"cost":{"black":3,"white":6,"red":0,"blue":3,"green":0}},{"id":"dev-blue-18","tier":3,"bonus":"blue","points":5,"cost":{"black":0,"white":7,"red":0,"blue":3,"green":0}},{"id":"dev-green-01","tier":1,"bonus":"green","points":0,"cost":{"black":0,"white":2,"red":0,"blue":1,"green":0}},{"id":"dev-green-02","tier":1,"bonus":"green","points":0,"cost":{"black":0,"white":0,"red":2,"blue":2,"green":0}},{"id":"dev-green-03","tier":1,"bonus":"green","points":0,"cost":{"black":0,"white":1,"red":0,"blue":3,"green":1}},{"id":"dev-green-04","tier":1,"bonus":"green","points":0,"cost":{"black":1,"white":1,"red":1,"blue":1,"green":0}},{"id":"dev-green-05","tier":1,"bonus":"green","points":0,"cost":{"black":2,"white":1,"red":1,"blue":1,"green":0}},{"id":"dev-green-06","tier":1,"bonus":"green","points":0,"cost":{"black":2,"white":0,"red":2,"blue":1,"green":0}},{"id":"dev-green-07","tier":1,"bonus":"green","points":0,"cost":{"black":0,"white":0,"red":3,"blue":0,"green":0}},{"id":"dev-green-08","tier":1,"bonus":"green","points":1,"cost":{"black":4,"white":0,"red":0,"blue":0,"green":0}},{"id":"dev-green-09","tier":2,"bonus":"green","points":1,"cost":{"black":0,"white":3,"red":3,"blue":0,"green":2}},{"id":"dev-green-10","tier":2,"bonus":"green","points":1,"cost":{"black":2,"white":2,"red":0,"blue":3,"green":0}},{"id":"dev-green-11","tier":2,"bonus":"green","points":2,"cost":{"black":1,"white":4,"red":0,"blue":2,"green":0}},{"id":"dev-green-12","tier":2,"bonus":"green","points":2,"cost":{"black":0,"white":0,"red":0,"blue":0,"green":5}},{"id":"dev-green-13","tier":2,"bonus":"green","points":2,"cost":{"black":0,"white":0,"red":0,"blue":5,"green":3}},{"id":"dev-green-14","tier":2,"bonus":"green","points":3,"cost":{"black":0,"white":0,"red":0,"blue":0,"green":6}},{"id":"dev-green-15","tier":3,"bonus":"green","points":3,"cost":{"black":3,"white":5,"red":3,"blue":3,"green":0}},{"id":"dev-green-16","tier":3,"bonus":"green","points":4,"cost":{"black":0,"white":3,"red":0,"blue":6,"green":3}},{"id":"dev-green-17","tier":3,"bonus":"green","points":4,"cost":{"black":0,"white":0,"red":0,"blue":7,"green":0}},{"id":"dev-green-18","tier":3,"bonus":"green","points":5,"cost":{"black":0,"white":0,"red":0,"blue":7,"green":3}},{"id":"dev-red-01","tier":1,"bonus":"red","points":0,"cost":{"black":0,"white":3,"red":0,"blue":0,"green":0}},{"id":"dev-red-02","tier":1,"bonus":"red","points":0,"cost":{"black":3,"white":1,"red":1,"blue":0,"green":0}},{"id":"dev-red-03","tier":1,"bonus":"red","points":0,"cost":{"black":0,"white":0,"red":0,"blue":2,"green":1}},{"id":"dev-red-04","tier":1,"bonus":"red","points":0,"cost":{"black":2,"white":2,"red":0,"blue":0,"green":1}},{"id":"dev-red-05","tier":1,"bonus":"red","points":0,"cost":{"black":1,"white":2,"red":0,"blue":1,"green":1}},{"id":"dev-red-06","tier":1,"bonus":"red","points":0,"cost":{"black":1,"white":1,"red":0,"blue":1,"green":1}},{"id":"dev-red-07","tier":1,"bonus":"red","points":0,"cost":{"black":0,"white":2,"red":2,"blue":0,"green":0}},{"id":"dev-red-08","tier":1,"bonus":"red","points":1,"cost":{"black":0,"white":4,"red":0,"blue":0,"green":0}},{"id":"dev-red-09","tier":2,"bonus":"red","points":1,"cost":{"black":3,"white":0,"red":2,"blue":3,"green":0}},{"id":"dev-red-10","tier":2,"bonus":"red","points":1,"cost":{"black":3,"white":2,"red":2,"blue":0,"green":0}},{"id":"dev-red-11","tier":2,"bonus":"red","points":2,"cost":{"black":0,"white":1,"red":0,"blue":4,"green":2}},{"id":"dev-red-12","tier":2,"bonus":"red","points":2,"cost":{"black":5,"white":3,"red":0,"blue":0,"green":0}},{"id":"dev-red-13","tier":2,"bonus":"red","points":2,"cost":{"black":5,"white":0,"red":0,"blue":0,"green":0}},{"id":"dev-red-14","tier":2,"bonus":"red","points":3,"cost":{"black":0,"white":0,"red":6,"blue":0,"green":0}},{"id":"dev-red-15","tier":3,"bonus":"red","points":3,"cost":{"black":3,"white":3,"red":0,"blue":5,"green":3}},{"id":"dev-red-16","tier":3,"bonus":"red","points":4,"cost":{"black":0,"white":0,"red":0,"blue":0,"green":7}},{"id":"dev-red-17","tier":3,"bonus":"red","points":4,"cost":{"black":0,"white":0,"red":3,"blue":3,"green":6}},{"id":"dev-red-18","tier":3,"bonus":"red","points":5,"cost":{"black":0,"white":0,"red":3,"blue":0,"green":7}},{"id":"dev-white-01","tier":1,"bonus":"white","points":0,"cost":{"black":1,"white":0,"red":0,"blue":2,"green":2}},{"id":"dev-white-02","tier":1,"bonus":"white","points":0,"cost":{"black":1,"white":0,"red":2,"blue":0,"green":0}},{"id":"dev-white-03","tier":1,"bonus":"white","points":0,"cost":{"black":1,"white":0,"red":1,"blue":1,"green":1}},{"id":"dev-white-04","tier":1,"bonus":"white","points":0,"cost":{"black":0,"white":0,"red":0,"blue":3,"green":0}},{"id":"dev-white-05","tier":1,"bonus":"white","points":0,"cost":{"black":0,"white":0,"red":0,"blue":2,"green":2}},{"id":"dev-white-06","tier":1,"bonus":"white","points":0,"cost":{"black":1,"white":0,"red":1,"blue":1,"green":2}},{"id":"dev-white-07","tier":1,"bonus":"white","points":0,"cost":{"black":1,"white":3,"red":0,"blue":1,"green":0}},{"id":"dev-white-08","tier":1,"bonus":"white","points":1,"cost":{"black":0,"white":0,"red":0,"blue":0,"green":4}},{"id":"dev-white-09","tier":2,"bonus":"white","points":1,"cost":{"black":2,"white":0,"red":2,"blue":0,"green":3}},{"id":"dev-white-10","tier":2,"bonus":"white","points":1,"cost":{"black":0,"white":2,"red":3,"blue":3,"green":0}},{"id":"dev-white-11","tier":2,"bonus":"white","points":2,"cost":{"black":2,"white":0,"red":4,"blue":0,"green":1}},{"id":"dev-white-12","tier":2,"bonus":"white","points":2,"cost":{"black":0,"white":0,"red":5,"blue":0,"green":0}},{"id":"dev-white-13","tier":2,"bonus":"white","points":2,"cost":{"black":3,"white":0,"red":5,"blue":0,"green":0}},{"id":"dev-white-14","tier":2,"bonus":"white","points":3,"cost":{"black":0,"white":6,"red":0,"blue":0,"green":0}},{"id":"dev-white-15","tier":3,"bonus":"white","points":3,"cost":{"black":3,"white":0,"red":5,"blue":3,"green":3}},{"id":"dev-white-16","tier":3,"bonus":"white","points":4,"cost":{"black":7,"white":0,"red":0,"blue":0,"green":0}},{"id":"dev-white-17","tier":3,"bonus":"white","points":4,"cost":{"black":6,"white":3,"red":3,"blue":0,"green":0}},{"id":"dev-white-18","tier":3,"bonus":"white","points":5,"cost":{"black":7,"white":3,"red":0,"blue":0,"green":0}}];
const SOURCE_NOBLES=[{"id":"noble-black-red-white","points":3,"requirement":{"black":3,"white":3,"red":3,"blue":0,"green":0}},{"id":"noble-black-white","points":3,"requirement":{"black":4,"white":4,"red":0,"blue":0,"green":0}},{"id":"noble-black-red-green","points":3,"requirement":{"black":3,"white":0,"red":3,"blue":0,"green":3}},{"id":"noble-white-blue-green","points":3,"requirement":{"black":0,"white":3,"red":0,"blue":3,"green":3}},{"id":"noble-white-blue","points":3,"requirement":{"black":0,"white":4,"red":0,"blue":4,"green":0}},{"id":"noble-blue-green","points":3,"requirement":{"black":0,"white":0,"red":0,"blue":4,"green":4}},{"id":"noble-green-red","points":3,"requirement":{"black":0,"white":0,"red":4,"blue":0,"green":4}},{"id":"noble-red-black","points":3,"requirement":{"black":4,"white":0,"red":4,"blue":0,"green":0}},{"id":"noble-blue-green-red","points":3,"requirement":{"black":0,"white":0,"red":3,"blue":3,"green":3}},{"id":"noble-black-white-blue","points":3,"requirement":{"black":3,"white":3,"red":0,"blue":3,"green":0}}];


class RuleError extends Error {
  constructor(code, message) { super(message); this.name = 'RuleError'; this.code = code; }
}
const check = (condition, code, message) => { if (!condition) throw new RuleError(code, message); };
const emptyTokens = () => Object.fromEntries(TOKEN_TYPES.map(c => [c, 0]));
const total = tokens => TOKEN_TYPES.reduce((sum, c) => sum + tokens[c], 0);
const clone = value => structuredClone(value);
const integer = value => Number.isSafeInteger(value) && value >= 0;
function tokenMap(value, allowed = TOKEN_TYPES) {
  check(value && typeof value === 'object' && !Array.isArray(value), 'INVALID_TOKENS', 'Expected a token count map.');
  check(Object.keys(value).every(c => allowed.includes(c) && integer(value[c])), 'INVALID_TOKENS', 'Token counts must be nonnegative integers with known keys.');
  return Object.fromEntries(TOKEN_TYPES.map(c => [c, value[c] ?? 0]));
}
function shuffle(values, random) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function randomFrom(seed) {
  let n = seed >>> 0;
  return () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296; };
}
function validateNobles(nobles, mode, players) {
  check(Array.isArray(nobles), 'MISSING_NOBLES', 'Supply the complete verified ten-noble pack for standard play. Only four noble requirements appear in the supplied PDFs.');
  check(nobles.length >= players + 1 && (mode === 'scenario' || nobles.length === 10), 'MISSING_NOBLES', 'Standard play requires ten nobles; scenarios require at least player count plus one.');
  const ids = new Set(), patterns = new Set();
  for (const noble of nobles) {
    check(noble && typeof noble.id === 'string' && noble.id && !ids.has(noble.id), 'INVALID_CONTENT', 'Noble IDs must be unique.');
    ids.add(noble.id);
    const requirement = tokenMap(noble.requirement, COLORS);
    check(noble.points === 3 && COLORS.some(c => requirement[c] > 0), 'INVALID_CONTENT', 'Nobles require bonuses and award three points.');
    if (mode === 'standard') {
      const positive = COLORS.map(c => requirement[c]).filter(Boolean).sort();
      check(JSON.stringify(positive) === '[4,4]' || JSON.stringify(positive) === '[3,3,3]', 'INVALID_CONTENT', 'Classic noble requirements are two colors at four or three colors at three.');
    }
    const pattern = COLORS.map(c => requirement[c]).join(',');
    check(!patterns.has(pattern), 'INVALID_CONTENT', 'Duplicate noble requirements are not allowed.');
    patterns.add(pattern);
  }
}
function createGame({ players, seed = 1, mode = 'standard', nobles, ...other } = {}) {
  check(!Object.keys(other).length, 'UNSUPPORTED_OPTION', 'Unknown setup option.');
  check(Array.isArray(players) && players.length >= 2 && players.length <= 4, 'INVALID_PLAYERS', 'Splendor supports two through four players.');
  check(players.every(p => typeof p === 'string' && p.length) && new Set(players).size === players.length, 'INVALID_PLAYERS', 'Use distinct nonempty player IDs in clockwise order, starting with the youngest.');
  check(mode === 'standard' || mode === 'scenario', 'UNSUPPORTED_OPTION', 'Mode must be standard or scenario.');
  check(Number.isSafeInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'INVALID_SEED', 'Seed must be an unsigned 32-bit integer.');
  const noblePack = nobles ?? (mode === 'scenario' ? SOURCE_NOBLES : undefined);
  validateNobles(noblePack, mode, players.length);
  const random = randomFrom(seed);
  const decks = {}, market = {};
  for (const tier of [1, 2, 3]) {
    decks[tier] = shuffle(DEVELOPMENT_CARDS.filter(c => c.tier === tier).map(c => c.id), random);
    market[tier] = decks[tier].splice(0, 4);
  }
  const nobleIds = shuffle(noblePack.map(c => c.id), random);
  const gems = players.length === 2 ? 4 : players.length === 3 ? 5 : 7;
  const bank = Object.fromEntries(TOKEN_TYPES.map(c => [c, c === 'gold' ? 5 : gems]));
  return {
    version: 1, game: 'splendor', mode, phase: 'turn', currentPlayer: players[0], turn: 0,
    order: [...players], bank, tokenSupply: clone(bank), decks, market,
    cardDefinitions: Object.fromEntries(DEVELOPMENT_CARDS.map(c => [c.id, clone(c)])),
    nobleDefinitions: Object.fromEntries(noblePack.map(c => [c.id, clone(c)])),
    nobles: nobleIds.slice(0, players.length + 1), unusedNobles: nobleIds.slice(players.length + 1),
    players: players.map(id => ({ id, tokens: emptyTokens(), purchased: [], reserved: [], nobles: [] })),
    finalRound: false, result: null,
  };
}
function bonuses(state, playerId) {
  const p = state.players.find(p => p.id === playerId);
  check(p, 'UNKNOWN_PLAYER', 'Unknown player.');
  const result = Object.fromEntries(COLORS.map(c => [c, 0]));
  for (const id of p.purchased) result[state.cardDefinitions[id].bonus]++;
  return result;
}
function score(state, playerId) {
  const p = state.players.find(p => p.id === playerId);
  check(p, 'UNKNOWN_PLAYER', 'Unknown player.');
  return p.purchased.reduce((s, id) => s + state.cardDefinitions[id].points, 0)
    + p.nobles.reduce((s, id) => s + state.nobleDefinitions[id].points, 0);
}
function eligibleNobles(state, p) {
  const b = bonuses(state, p.id);
  return state.nobles.filter(id => COLORS.every(c => b[c] >= (state.nobleDefinitions[id].requirement[c] ?? 0)));
}
function paymentFor(state, playerId, cardId) {
  const p = state.players.find(p => p.id === playerId), card = state.cardDefinitions[cardId];
  check(p && card, 'UNKNOWN_CARD', 'Unknown player or card.');
  const b = bonuses(state, playerId), result = emptyTokens();
  for (const c of COLORS) {
    const due = Math.max(0, card.cost[c] - b[c]);
    result[c] = Math.min(p.tokens[c], due);
    result.gold += due - result[c];
  }
  return result.gold <= p.tokens.gold ? result : null;
}
function refill(state, id) {
  check(typeof id === 'string' && Object.hasOwn(state.cardDefinitions, id), 'UNKNOWN_CARD', 'Choose an existing development card.');
  for (const tier of [1, 2, 3]) {
    const index = state.market[tier].indexOf(id);
    if (index >= 0) { state.market[tier][index] = state.decks[tier].shift() ?? null; return; }
  }
  throw new RuleError('UNAVAILABLE_CARD', 'The card is not face up in the market.');
}
function finishTurn(state, p) {
  if (score(state, p.id) >= 15) state.finalRound = true;
  state.turn++;
  const index = state.order.indexOf(p.id);
  if (state.finalRound && index === state.order.length - 1) {
    state.phase = 'finished'; state.currentPlayer = null;
    const standings = state.players.map(q => ({ id: q.id, points: score(state, q.id), developments: q.purchased.length }));
    standings.sort((a, b) => b.points - a.points || a.developments - b.developments);
    const best = standings[0];
    state.result = { standings, winners: standings.filter(q => q.points === best.points && q.developments === best.developments).map(q => q.id) };
  } else {
    state.phase = 'turn'; state.currentPlayer = state.order[(index + 1) % state.order.length];
  }
}
function awardNoble(state, p, id) {
  state.nobles.splice(state.nobles.indexOf(id), 1); p.nobles.push(id);
}
function endAction(state, p) {
  if (total(p.tokens) > 10) { state.phase = 'returnTokens'; return; }
  const eligible = eligibleNobles(state, p);
  if (eligible.length > 1) { state.phase = 'chooseNoble'; return; }
  if (eligible.length === 1) awardNoble(state, p, eligible[0]);
  finishTurn(state, p);
}
const ACTION_KEYS = {
  take: ['type', 'colors'], takeDouble: ['type', 'color'], reserve: ['type', 'cardId', 'tier'],
  buy: ['type', 'cardId', 'payment'], returnTokens: ['type', 'tokens'], chooseNoble: ['type', 'nobleId'],
};
function applyAction(original, playerId, action) {
  check(original && original.game === 'splendor', 'INVALID_STATE', 'Expected an authoritative Splendor state.');
  check(original.phase !== 'finished', 'GAME_OVER', 'The game has finished.');
  check(playerId === original.currentPlayer, 'WRONG_PLAYER', 'Only the current player may act.');
  check(action && ACTION_KEYS[action.type], 'INVALID_ACTION', 'Unknown action.');
  check(Object.keys(action).every(k => ACTION_KEYS[action.type].includes(k)), 'INVALID_ACTION', 'Unknown action field.');
  const state = clone(original), p = state.players.find(p => p.id === playerId);
  if (state.phase === 'returnTokens') {
    check(action.type === 'returnTokens', 'WRONG_PHASE', 'Return excess tokens before ending the turn.');
    const returned = tokenMap(action.tokens);
    check(total(returned) === total(p.tokens) - 10, 'INVALID_RETURN', 'Return exactly the excess over ten tokens.');
    for (const c of TOKEN_TYPES) {
      check(returned[c] <= p.tokens[c], 'INVALID_RETURN', 'Cannot return unowned tokens.');
      p.tokens[c] -= returned[c]; state.bank[c] += returned[c];
    }
    endAction(state, p); return state;
  }
  if (state.phase === 'chooseNoble') {
    check(action.type === 'chooseNoble', 'WRONG_PHASE', 'Choose one eligible noble.');
    check(eligibleNobles(state, p).includes(action.nobleId), 'INELIGIBLE_NOBLE', 'Choose an eligible noble remaining in play.');
    awardNoble(state, p, action.nobleId); finishTurn(state, p); return state;
  }
  check(state.phase === 'turn', 'WRONG_PHASE', 'Not an action phase.');
  if (action.type === 'take') {
    const available = COLORS.filter(c => state.bank[c] > 0).length;
    check(Array.isArray(action.colors) && action.colors.length > 0 && action.colors.length <= 3 && new Set(action.colors).size === action.colors.length, 'INVALID_TAKE', 'Choose distinct gem colors.');
    check(action.colors.length === 3 || available < 3, 'INVALID_TAKE', 'Take three distinct colors when three are available.');
    for (const c of action.colors) {
      check(COLORS.includes(c) && state.bank[c] > 0, 'INVALID_TAKE', 'Choose an available gem color, never gold.');
      state.bank[c]--; p.tokens[c]++;
    }
  } else if (action.type === 'takeDouble') {
    check(COLORS.includes(action.color) && state.bank[action.color] >= 4, 'INVALID_TAKE', 'A double requires at least four gems in that color before taking.');
    state.bank[action.color] -= 2; p.tokens[action.color] += 2;
  } else if (action.type === 'reserve') {
    check(p.reserved.length < 3, 'RESERVE_LIMIT', 'A player may hold at most three reserved cards.');
    check((action.cardId !== undefined) !== (action.tier !== undefined), 'INVALID_RESERVE', 'Reserve a visible card or the top of one tier, not both.');
    let id;
    if (action.cardId !== undefined) { id = action.cardId; refill(state, id); }
    else {
      check([1, 2, 3].includes(action.tier) && state.decks[action.tier].length, 'EMPTY_DECK', 'Choose a nonempty tier deck.');
      id = state.decks[action.tier].shift();
    }
    p.reserved.push(id);
    if (state.bank.gold > 0) { state.bank.gold--; p.tokens.gold++; }
  } else if (action.type === 'buy') {
    const id = action.cardId, card = state.cardDefinitions[id];
    check(card, 'UNKNOWN_CARD', 'Unknown development card.');
    const reservedIndex = p.reserved.indexOf(id);
    check(reservedIndex >= 0 || [1, 2, 3].some(t => state.market[t].includes(id)), 'UNAVAILABLE_CARD', 'Buy a face-up or your reserved card.');
    const payment = action.payment === undefined ? paymentFor(state, playerId, id) : tokenMap(action.payment);
    check(payment, 'CANNOT_AFFORD', 'Insufficient tokens and bonuses.');
    const b = bonuses(state, playerId); let goldDue = 0;
    for (const c of COLORS) {
      const due = Math.max(0, card.cost[c] - b[c]);
      check(payment[c] <= due, 'INVALID_PAYMENT', 'Payment cannot exceed a color cost after discounts.');
      goldDue += due - payment[c];
    }
    check(payment.gold === goldDue, 'INVALID_PAYMENT', 'Gold must cover exactly the unpaid color costs.');
    for (const c of TOKEN_TYPES) {
      check(payment[c] <= p.tokens[c], 'CANNOT_AFFORD', 'Payment uses unowned tokens.');
      p.tokens[c] -= payment[c]; state.bank[c] += payment[c];
    }
    if (reservedIndex >= 0) p.reserved.splice(reservedIndex, 1); else refill(state, id);
    p.purchased.push(id);
  } else throw new RuleError('WRONG_PHASE', 'That command only resolves a pending turn choice.');
  endAction(state, p); return state;
}
function getPlayerView(state, playerId = null) {
  check(playerId === null || state.order.includes(playerId), 'UNKNOWN_PLAYER', 'Unknown viewer.');
  const view = clone(state);
  view.decks = Object.fromEntries([1, 2, 3].map(t => [t, state.decks[t].length]));
  delete view.unusedNobles;
  view.players = view.players.map(p => ({ ...p, score: score(state, p.id),
    reserved: p.id === playerId ? p.reserved : p.reserved.map(id => ({ tier: state.cardDefinitions[id].tier })),
  }));
  return view;
}
function assertInvariants(state) {
  for (const c of TOKEN_TYPES) {
    check(integer(state.bank[c]) && state.players.every(p => integer(p.tokens[c])), 'INVARIANT', 'Token quantities must be nonnegative integers.');
    check(state.bank[c] + state.players.reduce((s, p) => s + p.tokens[c], 0) === state.tokenSupply[c], 'INVARIANT', 'Token conservation failed.');
  }
  const ids = [...Object.values(state.decks).flat(), ...Object.values(state.market).flat().filter(Boolean), ...state.players.flatMap(p => [...p.purchased, ...p.reserved])];
  check(ids.length === 90 && new Set(ids).size === 90 && ids.every(id => state.cardDefinitions[id]), 'INVARIANT', 'Development conservation failed.');
  const nobles = [...state.nobles, ...state.unusedNobles, ...state.players.flatMap(p => p.nobles)];
  check(nobles.length === Object.keys(state.nobleDefinitions).length && new Set(nobles).size === nobles.length, 'INVARIANT', 'Noble conservation failed.');
  for (const p of state.players) {
    check(p.reserved.length <= 3, 'INVARIANT', 'Reserved card limit failed.');
    check(total(p.tokens) <= 10 || state.phase === 'returnTokens' && p.id === state.currentPlayer, 'INVARIANT', 'Token cap failed.');
  }
  return true;
}
function getLegalActions(state, playerId) {
  if (state.phase === 'finished' || state.currentPlayer !== playerId) return [];
  const p = state.players.find(p => p.id === playerId);
  if (state.phase === 'returnTokens') {
    const result = [];
    function enumerate(index, remaining, map) {
      if (index === TOKEN_TYPES.length) { if (remaining === 0) result.push({ type: 'returnTokens', tokens: { ...map } }); return; }
      const c = TOKEN_TYPES[index];
      for (let n = 0; n <= Math.min(p.tokens[c], remaining); n++) { map[c] = n; enumerate(index + 1, remaining - n, map); }
    }
    enumerate(0, total(p.tokens) - 10, {}); return result;
  }
  if (state.phase === 'chooseNoble') return eligibleNobles(state, p).map(nobleId => ({ type: 'chooseNoble', nobleId }));
  const result = [], available = COLORS.filter(c => state.bank[c] > 0);
  let count = Math.min(3, available.length);
  function choose(start, selected) {
    if (selected.length === count) { if (count) result.push({ type: 'take', colors: selected }); return; }
    for (let i = start; i < available.length; i++) choose(i + 1, [...selected, available[i]]);
  }
  if (available.length >= 3) choose(0, []);
  else for (count = 1; count <= available.length; count++) choose(0, []);
  for (const color of COLORS) if (state.bank[color] >= 4) result.push({ type: 'takeDouble', color });
  for (const tier of [1, 2, 3]) {
    for (const cardId of state.market[tier].filter(Boolean)) {
      if (paymentFor(state, playerId, cardId)) result.push({ type: 'buy', cardId });
      if (p.reserved.length < 3) result.push({ type: 'reserve', cardId });
    }
    if (p.reserved.length < 3 && state.decks[tier].length) result.push({ type: 'reserve', tier });
  }
  for (const cardId of p.reserved) if (paymentFor(state, playerId, cardId)) result.push({ type: 'buy', cardId });
  return result;
}

globalThis.SplendorEngine={COLORS,TOKEN_TYPES,DEVELOPMENT_CARDS,SOURCE_NOBLES,createGame,applyAction,getPlayerView,getLegalActions,paymentFor,bonuses,score,RuleError};
})();

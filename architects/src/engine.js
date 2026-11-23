import { RESOURCES, SKILLS, OPEN_LOCATIONS, VIRTUE_POINTS, CATHEDRAL, GUILD_ROWS, PROFILES, INITIAL_LARGE_MARKET, requireRule as must, integer, validateResources, validatePack } from './content.js';
const clone = value => structuredClone(value);
const sum = values => values.reduce((a, b) => a + b, 0);
const take = (array, id) => { const i = array.indexOf(id); must(i >= 0, `Card ${id} not held`); return array.splice(i, 1)[0]; };
const resourceMap = () => Object.fromEntries(RESOURCES.map(r => [r, 0]));
const profile = p => PROFILES[p.profile] ?? {};
const building = (s, id) => s.pack.buildings.find(c => c.id === id);
const apprentice = (s, id) => s.pack.apprentices.find(c => c.id === id);
const participant = (s, id) => { const p = s.players.find(p => p.id === id); must(p, 'Unknown player'); return p; };
function random(s) { let x = s.rng; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; s.rng = x >>> 0; return s.rng / 4294967296; }
function shuffle(s, array) { for (let i = array.length - 1; i > 0; i--) { const j = Math.floor(random(s) * (i + 1)); [array[i], array[j]] = [array[j], array[i]]; } return array; }
function draw(s, p, n) { for (let i = 0; i < n; i++) if (s.buildingDeck.length) p.hand.push(s.buildingDeck.shift()); }
function mod(s, p, key) { return sum(p.apprentices.map(id => apprentice(s, id).modifiers[key] ?? 0)); }
function workers(s, p, location) { return s.board[location][p.id] + sum(p.apprentices.map(id => apprentice(s, id).modifiers.workers?.[location] ?? 0)); }
function trigger(s, p, event, ctx) {
  ctx.depth = (ctx.depth ?? 0) + 1; must(ctx.depth < 30, 'Content trigger recursion');
  for (const id of [...p.apprentices]) effects(s, p, apprentice(s, id).triggers[event] ?? [], ctx);
  ctx.depth--;
}
function gain(s, p, resources, ctx) {
  for (const [key, n] of Object.entries(resources)) p.resources[key] += n;
  for (let i = 0; i < (resources.marble ?? 0) + (profile(p).interchangeablePrecious ? (resources.gold ?? 0) : 0); i++) trigger(s, p, 'gain-marble', ctx);
}
function debt(s, p, n, ctx) {
  for (let i = 0; i < n; i++) { p.unpaidDebts++; gain(s, p, profile(p).debtGain ?? {}, ctx); trigger(s, p, 'gain-debt', ctx); }
}
function virtue(s, p, amount, ctx) {
  must(Number.isSafeInteger(amount), 'Invalid virtue amount');
  const overflow = Math.max(0, p.virtue + amount - 14);
  const underflow = Math.max(0, -(p.virtue + amount));
  p.virtue = Math.max(0, Math.min(14, p.virtue + amount));
  if (amount > 0 && profile(p).virtueSilver) p.resources.silver += amount;
  if (overflow) {
    const policy = p.id === ctx.actorId ? ctx.overflowDebtPolicy : p.overflowDebtPolicy;
    const n = policy === 'maximum' ? Math.min(p.unpaidDebts, overflow) : (p.id === ctx.actorId ? (ctx.overflowDebtChoices.shift() ?? 0) : 0);
    must(integer(n) && n <= Math.min(p.unpaidDebts, overflow), 'Invalid overflow debt destruction choice');
    p.unpaidDebts -= n;
  }
  if (underflow) debt(s, p, underflow, ctx);
}
function spend(s, p, cost, payment) {
  validateResources(cost);
  const actual = payment ?? cost; validateResources(actual);
  for (const r of RESOURCES) {
    if (profile(p).interchangeablePrecious && ['gold', 'marble'].includes(r)) continue;
    must((actual[r] ?? 0) === (cost[r] ?? 0), `Incorrect ${r} payment`);
  }
  if (profile(p).interchangeablePrecious) must((actual.gold ?? 0) + (actual.marble ?? 0) === (cost.gold ?? 0) + (cost.marble ?? 0), 'Incorrect precious resource payment');
  for (const [r, n] of Object.entries(actual)) must(p.resources[r] >= n, `Insufficient ${r}`);
  for (const [r, n] of Object.entries(actual)) p.resources[r] -= n;
}
function silver(s, p, normal, tax = 0) {
  const exemption = (p.virtue <= 1 ? 2 : p.virtue <= 3 ? 1 : 0) + (profile(p).taxDiscount ?? 0);
  tax = Math.max(0, tax - exemption);
  spend(s, p, { silver: Math.max(0, normal) + tax }); s.tax += tax;
}
function releasePrison(s, p, amount = p.prison) { const n = Math.min(p.prison, amount); p.prison -= n; p.available += n; }
function releaseCaptured(s, p) { for (const q of s.players) { p.available += q.captured[p.id]; q.captured[p.id] = 0; } }
function imprison(s, p, ctx) {
  const n = sum(Object.values(p.captured));
  for (const q of s.players) { q.prison += p.captured[q.id]; p.captured[q.id] = 0; }
  if (n) { p.resources.silver += n + (profile(p).imprisonBonus ?? 0); trigger(s, p, 'imprison', ctx); }
}
function capture(s, p, selection) {
  must(selection && OPEN_LOCATIONS.includes(selection.location), 'Cannot capture from this location');
  participant(s, selection.playerId);
  const n = s.board[selection.location][selection.playerId]; must(n > 0, 'No workers to capture');
  s.board[selection.location][selection.playerId] = 0;
  if (selection.playerId === p.id) p.available += n; else p.captured[selection.playerId] += n;
}
function choose(ctx) { must(ctx.choices.length > 0, 'Card effect requires an explicit choice'); return ctx.choices.shift(); }
function payDebt(s, p, ctx) { must(p.unpaidDebts > 0, 'No unpaid debt'); p.unpaidDebts--; p.paidDebts++; virtue(s, p, 1, ctx); trigger(s, p, 'pay-debt', ctx); }
function metric(s, p, key) {
  if (RESOURCES.includes(key)) return profile(p).interchangeablePrecious && ['gold', 'marble'].includes(key) ? p.resources.gold + p.resources.marble : p.resources[key];
  if (key === 'basic-resources') return p.resources.wood + p.resources.stone + p.resources.clay;
  if (key === 'skill-sets') return Math.min(...SKILLS.map(skill => p.apprentices.filter(id => apprentice(s, id).skills.includes(skill)).length));
  if (key === 'buildings') return p.buildings.length;
  if (key === 'paid-debts') return p.paidDebts;
  if (key === 'unpaid-debts') return p.unpaidDebts;
  if (key === 'captured-workers') return sum(Object.values(p.captured));
  if (key === 'cathedral-level') return p.cathedral;
  if (key.startsWith('skill:')) return p.apprentices.filter(id => apprentice(s, id).skills.includes(key.slice(6))).length;
  throw new Error('Unsupported metric');
}
function effects(s, p, list, ctx) {
  for (const e of list) {
    if (e.target === 'all') { const local = { ...e }; delete local.target; for (const q of s.players) effects(s, q, [local], ctx); continue; }
    if (e.condition === 'no-prison' && p.prison) continue;
    if (e.condition === 'prison-at-least-three' && p.prison < 3) continue;
    switch (e.kind) {
      case 'choice': { const index = choose(ctx); must(integer(index) && index < e.options.length, 'Invalid effect branch'); effects(s, p, e.options[index], ctx); break; }
      case 'place': { const action = choose(ctx); must(action && action.location === e.location, 'Incorrect extra placement location'); place(s, p, action, ctx); break; }
      case 'gain': gain(s, p, e.resources, ctx); break;
      case 'virtue': virtue(s, p, e.amount, ctx); break;
      case 'debt': debt(s, p, e.amount, ctx); break;
      case 'draw': draw(s, p, e.amount); break;
      case 'destroy-debt': { const n = e.optional ? choose(ctx) : Math.min(p.unpaidDebts, e.amount); must(integer(n) && n <= Math.min(p.unpaidDebts, e.amount), 'Invalid debt destruction count'); p.unpaidDebts -= n; break; }
      case 'pay-debt': for (let i = 0; i < e.amount && p.unpaidDebts > 0; i++) payDebt(s, p, ctx); break;
      case 'release-prison': { const n = e.optional ? choose(ctx) : e.amount; must(integer(n) && n <= e.amount, 'Invalid release count'); releasePrison(s, p, n); break; }
      case 'release-captured': releaseCaptured(s, p); break;
      case 'imprison': imprison(s, p, ctx); break;
      case 'capture': { const selections = choose(ctx); must(Array.isArray(selections) && selections.length <= e.amount, 'Invalid capture choice'); selections.forEach(x => capture(s, p, x)); break; }
      case 'hire': { const selection = choose(ctx); must(selection !== null || e.optional, 'Hire effect requires a selection'); if (selection !== null) hire(s, p, selection, true, ctx); break; }
      case 'reward': reward(s, p, ctx); break;
      case 'discard-apprentice': { if (p.apprentices.length === 0) break; const id = choose(ctx); take(p.apprentices, id); s.apprenticeDeck.push(id); break; }
      case 'library': { const id = choose(ctx); if (id !== null) { s.buildingDeck.push(take(p.hand, id)); gain(s, p, { gold: 2 }, ctx); } break; }
      case 'choose-resource': { const index = choose(ctx); must(integer(index) && index < e.options.length, 'Invalid resource choice'); gain(s, p, e.options[index], ctx); break; }
      case 'guildhall': guildhall(s, p, choose(ctx), ctx); break;
      case 'score': p.bonusPoints += Math.floor(metric(s, p, e.metric) / e.divisor) * (e.multiplier ?? 1); break;
      case 'virtue-metric': virtue(s, p, Math.floor(metric(s, p, e.metric) / e.divisor) * (e.multiplier ?? 1), ctx); break;
      case 'majority': if (s.players.every(q => q.id === p.id || metric(s, p, e.metric) > metric(s, q, e.metric))) { if (e.reward === 'points') p.bonusPoints += e.amount; else virtue(s, p, e.amount, ctx); } break;
      default: throw new Error(`Unsupported effect ${e.kind}`);
    }
  }
}
function reward(s, p, ctx) {
  const id = s.rewardDeck.shift();
  if (id) { s.rewardDiscard.push(id); effects(s, p, s.pack.rewards.find(x => x.id === id).effects, ctx); }
  else virtue(s, p, 1, ctx);
}
function hire(s, p, action, free, ctx) {
  must(integer(action.row) && action.row < 2 && integer(action.column) && action.column < 4, 'Invalid apprentice position');
  must(p.apprentices.length < (profile(p).apprenticeLimit ?? 5), 'Apprentice limit reached. Discard an apprentice first.');
  const row = s.display[action.row]; const entry = row[action.column]; must(entry, 'No apprentice in that position');
  if (!free) {
    const skips = Math.max(0, action.column + 1 - workers(s, p, 'workshop'));
    silver(s, p, Math.max(0, 2 - mod(s, p, 'hireDiscount') - (profile(p).hireDiscount ?? 0)) + skips, 2);
    for (let i = 0; i < skips; i++) row[i].silver++;
  }
  const c = apprentice(s, entry.id); p.apprentices.push(c.id); p.resources.silver += entry.silver;
  row.splice(action.column, 1); const next = s.apprenticeDeck.shift(); if (next) row.push({ id: next, silver: 0 });
  virtue(s, p, c.virtue, ctx);
}
function guildhall(s, p, action, ctx) {
  must(p.available > 0, 'No available worker for construction');
  p.available--; s.guildhall.push(p.id);
  const index = s.guildhall.length - 1;
  const rows = GUILD_ROWS[s.players.length]; const resetIndices = [rows[0] + rows[1], rows[0] + rows[1] + rows[2]];
  if (resetIndices.includes(index)) ctx.reset = true;
  if (s.guildhall.length === sum(rows) && s.finalTurns === null) { s.finalTurns = s.players.length; ctx.triggeredEnd = true; }
  trigger(s, p, 'place:guildhall', ctx);
  if (action.mode === 'build') {
    const id = take(p.hand, action.cardId); const c = building(s, id);
    const skills = new Set(p.apprentices.flatMap(id => apprentice(s, id).skills));
    must(c.skills.every(x => skills.has(x)), 'Missing apprentice skills');
    spend(s, p, c.cost, action.payment); p.buildings.push(id); virtue(s, p, c.virtue, ctx);
    effects(s, p, c.effects, ctx); trigger(s, p, 'build', ctx); draw(s, p, profile(p).buildDraw ?? 0);
  } else if (action.mode === 'cathedral') {
    must(p.virtue >= 5, 'Virtue too low for Cathedral');
    const next = CATHEDRAL[p.cathedral]; must(next, 'Already at Cathedral top');
    must(s.players.filter(q => q.cathedral === p.cathedral + 1).length < next.capacity, 'Cathedral level full');
    if (next.mixed) { validateResources(action.payment); must(Object.keys(action.payment).every(r => ['stone', 'wood'].includes(r)) && sum(Object.values(action.payment)) === next.mixed, 'Incorrect Cathedral mixed payment'); spend(s, p, action.payment); }
    else spend(s, p, next.cost, action.payment);
    if (!profile(p).freeCathedralCard) s.buildingDeck.push(take(p.hand, action.discardId));
    p.cathedral++; reward(s, p, ctx); trigger(s, p, 'cathedral', ctx);
  } else throw new Error('Invalid Guildhall mode');
}
function beginReset(s, ctx) {
  must(s.smallMarket.length !== 1, 'Market exhaustion timing is unresolved in the supplied source. A verified recycling clarification is required before exhausting the last Small Market card.');
  for (const id of s.marketWorkers) if (id !== null) participant(s, id).prison++;
  s.marketWorkers = [null, null, null];
  if (s.smallMarket.length === 0) { s.smallMarket = shuffle(s, s.largeMarket); s.largeMarket = []; }
  const card = s.smallMarket.shift(); if (card) s.largeMarket.unshift(card);
  s.pendingReset = { resumePlayer: s.currentPlayer, triggeredEnd: !!ctx.triggeredEnd };
  s.currentPlayer = 0; s.phase = 'reset';
}
function finishReset(s, ctx) {
  for (const p of s.players) if (p.prison >= 3) virtue(s, p, -1, ctx);
  const most = Math.max(...s.players.map(p => p.prison));
  // Literal supplied wording awards a debt even when every player is tied at zero.
  for (const p of s.players) if (p.prison === most) debt(s, p, 1, ctx);
  const pending = s.pendingReset; s.pendingReset = null; s.currentPlayer = pending.resumePlayer; s.phase = 'play';
  finishTurn(s, { ...ctx, reset: false, triggeredEnd: pending.triggeredEnd });
}function place(s, p, action, ctx) {
  must(p.available > 0, 'No available worker. Retrieve instead.');
  const l = action.location;
  if (l === 'guildhall') { guildhall(s, p, action, ctx); return; }
  if (l === 'black-market') {
    must(integer(action.slot) && action.slot < 3 && s.marketWorkers[action.slot] === null, 'Black Market slot occupied or invalid');
    must(p.virtue < 10, 'Virtue blocks Black Market');
    silver(s, p, Math.max(0, action.slot + 1 - mod(s, p, 'marketDiscount')));
    p.available--; s.marketWorkers[action.slot] = p.id;
    virtue(s, p, -Math.max(0, 1 - mod(s, p, 'marketVirtueReduction')), ctx);
    if (action.slot === 1) {
      if (action.mode === 'hire') hire(s, p, action, true, ctx);
      else { must(action.mode === 'plans', 'Middle Market mode required'); const cards = s.buildingDeck.splice(0, 5); must(cards.length > 0, 'No plans available'); s.pendingMarket = { playerId: p.id, cards }; s.phase = 'market-choice'; }
    } else {
      const id = action.slot === 0 ? s.smallMarket[0] : s.largeMarket[0];
      if (action.slot === 2 && !id) gain(s, p, s.pack.initialLargeMarket ?? INITIAL_LARGE_MARKET, ctx);
      else { must(id, 'No market card'); const card = s.pack.markets.find(c => c.id === id); gain(s, p, action.slot === 0 ? card.small : card.large, ctx); }
    }
    trigger(s, p, 'place:black-market', ctx); draw(s, p, profile(p).marketDraw ?? 0);
    if (s.marketWorkers.every(x => x !== null)) ctx.reset = true;
    return;
  }
  must(OPEN_LOCATIONS.includes(l), 'Unknown location');
  p.available--; s.board[l][p.id]++;
  trigger(s, p, `place:${l}`, ctx);
  const n = workers(s, p, l);
  switch (l) {
    case 'forest': gain(s, p, { wood: n }, ctx); break;
    case 'quarry': gain(s, p, { stone: n }, ctx); break;
    case 'mines': must(['clay', 'gold'].includes(action.resource), 'Choose clay or gold'); must(action.resource !== 'gold' || n >= 2, 'Two workers required for Gold'); gain(s, p, { [action.resource]: action.resource === 'clay' ? n + 1 : Math.floor(n / 2) }, ctx); break;
    case 'silversmith': gain(s, p, { silver: n + 1 }, ctx); break;
    case 'tax-stand': must(s.tax > 0, 'No Tax to steal'); p.resources.silver += s.tax; s.tax = 0; virtue(s, p, -Math.max(0, 2 - mod(s, p, 'taxVirtueReduction')), ctx); break;
    case 'workshop': if (action.mode === 'hire') hire(s, p, action, false, ctx); else { must(action.mode === 'plans', 'Workshop mode required'); draw(s, p, 1 + Math.floor(n / 2)); } break;
    case 'storehouse': {
      must(Array.isArray(action.actions) && action.actions.length <= n, 'Too many Storehouse actions');
      for (const trade of action.actions) {
        if (trade.type === 'virtue' || trade.type === 'marble') {
          validateResources(trade.payment); const allowed = trade.type === 'virtue' ? ['clay', 'wood', 'stone'] : ['wood', 'stone'];
          must(Object.keys(trade.payment).every(r => allowed.includes(r)) && sum(Object.values(trade.payment)) === (trade.type === 'virtue' ? 2 : 3), 'Invalid Storehouse payment');
          spend(s, p, trade.payment);
          if (trade.type === 'virtue') virtue(s, p, 1, ctx); else gain(s, p, { marble: 1 }, ctx);
        } else {
          must(trade.type === 'trade' && p.apprentices.includes(trade.apprenticeId), 'Unknown apprentice trade');
          const t = apprentice(s, trade.apprenticeId).trades.find(t => t.id === trade.tradeId); must(t, 'Unknown trade');
          spend(s, p, t.cost, trade.payment); gain(s, p, t.gain, ctx); virtue(s, p, t.virtue, ctx);
        }
      } break;
    }
    case 'town-centre': {
      must(Array.isArray(action.captures) && action.captures.length <= n, 'Too many captures');
      must(new Set(action.captures.map(x => x.location)).size <= (s.players.length <= 3 ? 2 : 1), 'Capture location limit');
      for (let i = 0; i < action.captures.length; i++) { silver(s, p, i === 0 ? 0 : Math.max(0, 1 - mod(s, p, 'captureDiscount')), i === 0 ? 1 : 0); capture(s, p, action.captures[i]); } break;
    }
    case 'guardhouse': {
      must(Array.isArray(action.actions) && action.actions.length <= n, 'Too many Guardhouse actions');
      for (const a of action.actions) {
        if (a.type === 'imprison') imprison(s, p, ctx);
        else if (a.type === 'release-prison') releasePrison(s, p);
        else if (a.type === 'release-captured') {
          must(s.players.some(q => q.captured[p.id] > 0), 'No captured workers to release');
          if (a.method === 'debt') { debt(s, p, 1, ctx); virtue(s, p, -1, ctx); }
          else { must(a.method === 'silver', 'Release payment method required'); silver(s, p, Math.max(0, 3 - mod(s, p, 'guardhouseDiscount')), 2); }
          releaseCaptured(s, p);
        } else if (a.type === 'pay-debt') { silver(s, p, Math.max(0, 3 - mod(s, p, 'guardhouseDiscount')), 3); payDebt(s, p, ctx); }
        else throw new Error('Unknown Guardhouse action');
      } break;
    }
  }
}
function finishTurn(s, ctx) {
  if (s.phase === 'market-choice') { s.pendingMarket.context = { reset: ctx.reset, triggeredEnd: ctx.triggeredEnd }; return; }
  if (ctx.reset) { beginReset(s, ctx); return; }
  const p = s.players[s.currentPlayer];
  if (p.hand.length > 6) { s.phase = 'discard'; s.finishContext = { triggeredEnd: !!ctx.triggeredEnd }; return; }
  advance(s, ctx);
}
function advance(s, ctx) {
  s.finishContext = null;
  if (s.finalTurns !== null && !ctx.triggeredEnd) s.finalTurns--;
  s.turnNumber++; s.currentPlayer = (s.currentPlayer + 1) % s.players.length;
  if (s.finalTurns === 0) { s.phase = 'endgame'; s.currentPlayer = 0; }
  else s.phase = 'play';
}
export function createGame(playerIds, options = {}) {
  must(Array.isArray(playerIds) && playerIds.length >= 2 && playerIds.length <= 5 && playerIds.every(x => typeof x === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(x) && !['constructor', 'prototype', '__proto__'].includes(x)) && new Set(playerIds).size === playerIds.length, 'Use 2-5 unique player IDs');
  must(options && typeof options === 'object' && !Array.isArray(options), 'Options must be an object');
  for (const key of Object.keys(options)) must(['pack', 'seed', 'profiles', 'startingPlayer'].includes(key), 'Unsupported option ' + key);
  const pack = clone(validatePack(options.pack));
  const seed = options.seed ?? 1; must(integer(seed, 1) && seed <= 0xffffffff, 'Seed must be a nonzero uint32');
  must(pack.buildings.length >= playerIds.length * 4, 'Insufficient buildings for draft');
  const profiles = options.profiles ?? {}; must(profiles && typeof profiles === 'object' && !Array.isArray(profiles), 'Profiles must be a map');
  for (const [id, v] of Object.entries(profiles)) must(playerIds.includes(id) && Object.hasOwn(PROFILES, v), `Unsupported profile ${v}`);
  const s = { version: 1, game: 'architects', scenario: pack.scenario === true, pack, rng: seed, phase: 'draft', currentPlayer: 0, turnNumber: 0, draftRound: 0, draftPicked: {}, tax: 4, board: {}, guildhall: [], marketWorkers: [null, null, null], finalTurns: null, finishContext: null, endgameResolved: [], scores: null, winners: null };
  s.currentPlayer = options.startingPlayer === undefined ? Math.floor(random(s) * playerIds.length) : playerIds.indexOf(options.startingPlayer);
  must(s.currentPlayer >= 0, 'Unknown starting player');
  s.players = playerIds.map((id, i) => {
    const v = PROFILES[profiles[id]] ?? {};
    return { id, profile: profiles[id] ?? 'standard', available: 20 - (v.prison ?? 0), prison: v.prison ?? 0, captured: Object.fromEntries(playerIds.map(x => [x, 0])), resources: { ...resourceMap(), silver: v.silver ?? ((i - s.currentPlayer + playerIds.length) % playerIds.length) + 3, ...v.resources }, virtue: v.virtue ?? 7, hand: [], apprentices: [], buildings: [], cathedral: 0, unpaidDebts: v.debts ?? 0, paidDebts: 0, bonusPoints: 0, overflowDebtPolicy: 'none' };
  });
  for (const location of OPEN_LOCATIONS) s.board[location] = Object.fromEntries(playerIds.map(id => [id, 0]));
  s.buildingDeck = shuffle(s, pack.buildings.map(x => x.id));
  s.apprenticeDeck = shuffle(s, pack.apprentices.map(x => x.id));
  s.rewardDeck = shuffle(s, pack.rewards.map(x => x.id)).slice(0, playerIds.length * 2 + 1); s.rewardDiscard = [];
  s.smallMarket = shuffle(s, pack.markets.map(x => x.id)); s.largeMarket = [];
  // The initial large bundle is printed on the board; all market cards begin at left.
  s.display = [[], []]; for (const row of s.display) for (let i = 0; i < 4; i++) row.push({ id: s.apprenticeDeck.shift(), silver: 0 });
  s.draftHands = Object.fromEntries(s.players.map(p => [p.id, s.buildingDeck.splice(0, 4)]));
  assertInvariants(s); return s;
}
export function applyAction(state, playerId, action) {
  must(state && action && typeof action === 'object', 'State and command required');
  const s = clone(state); const p = participant(s, playerId);
  must(s.phase !== 'finished', 'Game finished');
  const ctx = { choices: clone(action.choices ?? []), overflowDebtChoices: clone(action.overflowDebtChoices ?? []), actorId: playerId, overflowDebtPolicy: action.overflowDebtPolicy ?? p.overflowDebtPolicy ?? 'none', reset: false, triggeredEnd: false };
  must(Array.isArray(ctx.choices) && Array.isArray(ctx.overflowDebtChoices), 'choices must be arrays');
  must(['none', 'maximum'].includes(ctx.overflowDebtPolicy), 'Invalid overflow debt policy');
  if (action.type === 'set-overflow-policy') {
    must(['none', 'maximum'].includes(action.policy), 'Invalid overflow debt policy'); p.overflowDebtPolicy = action.policy; return s;
  }
  if (action.type === 'discard-apprentices') {
    must(s.phase !== 'draft' && Array.isArray(action.cardIds) && action.cardIds.length > 0, 'Choose apprentices to discard');
    for (const id of action.cardIds) { take(p.apprentices, id); s.apprenticeDeck.push(id); }
    assertInvariants(s); return s;
  }
  if (s.phase === 'draft') {
    must(action.type === 'draft' && !Object.hasOwn(s.draftPicked, playerId), 'Already selected this draft round');
    const id = take(s.draftHands[playerId], action.cardId); s.draftPicked[playerId] = id; p.hand.push(id);
    if (Object.keys(s.draftPicked).length === s.players.length) {
      s.draftRound++; s.draftPicked = {};
      if (s.draftRound === 3) {
        for (const q of s.players) { s.buildingDeck.push(...s.draftHands[q.id]); draw(s, q, profile(q).extraCards ?? 0); }
        s.draftHands = {}; s.phase = 'play';
      } else {
        const old = s.draftHands;
        s.draftHands = Object.fromEntries(s.players.map((q, i) => [s.players[(i + 1) % s.players.length].id, old[q.id]]));
      }
    }
  } else {
    must(s.players[s.currentPlayer].id === playerId, 'Not your turn');
    if (s.phase === 'reset') {
      must(action.type === 'resolve-reset', 'Resolve your reset abilities');
      const n = action.faraRelease ?? 0; must(integer(n) && n <= (profile(p).resetRelease ?? 0), 'Invalid profile release count'); releasePrison(s, p, n);
      const active = p.apprentices.filter(id => (apprentice(s, id).triggers.reset ?? []).length > 0);
      const order = action.order ?? active;
      must(Array.isArray(order) && order.length === active.length && new Set(order).size === order.length && order.every(id => active.includes(id)), 'Reset order must include each reset apprentice once');
      for (const id of order) effects(s, p, apprentice(s, id).triggers.reset, ctx);
      s.currentPlayer++;
      if (s.currentPlayer === s.players.length) finishReset(s, ctx);
    } else if (s.phase === 'market-choice') {
      must(action.type === 'choose-market-plan', 'Choose one revealed market plan');
      p.hand.push(take(s.pendingMarket.cards, action.cardId)); s.buildingDeck.push(...s.pendingMarket.cards);
      const pending = s.pendingMarket.context; s.pendingMarket = null; s.phase = 'play'; finishTurn(s, { ...ctx, ...pending });
    } else if (s.phase === 'discard') {
      must(action.type === 'discard' && Array.isArray(action.cardIds) && action.cardIds.length === p.hand.length - 6, 'Discard exactly to hand limit');
      for (const id of action.cardIds) s.buildingDeck.push(take(p.hand, id)); advance(s, s.finishContext);
    } else if (s.phase === 'endgame') {
      must(action.type === 'resolve-endgame', 'Resolve endgame effects');
      const order = action.order ?? p.buildings; must(Array.isArray(order) && order.length === p.buildings.length && new Set(order).size === order.length && order.every(id => p.buildings.includes(id)), 'Order must contain every constructed building once');
      for (const id of order) effects(s, p, building(s, id).endEffects, ctx);
      s.endgameResolved.push(p.id); s.currentPlayer++;
      if (s.currentPlayer === s.players.length) { s.phase = 'finished'; s.currentPlayer = 0; s.scores = scoreGame(s); const sorted = [...s.players].sort((a, b) => s.scores[b.id].total - s.scores[a.id].total || b.virtue - a.virtue || b.resources.silver - a.resources.silver); const best = sorted[0]; s.winners = sorted.filter(q => s.scores[q.id].total === s.scores[best.id].total && q.virtue === best.virtue && q.resources.silver === best.resources.silver).map(q => q.id); }
    } else {
      for (const id of action.discardApprentices ?? []) { take(p.apprentices, id); s.apprenticeDeck.push(id); }
      if (action.type === 'retrieve') {
        must(p.available === 0 && OPEN_LOCATIONS.includes(action.location) && s.board[action.location][p.id] > 0, 'Only retrieve an open-location worker when supply is empty');
        s.board[action.location][p.id]--; p.available++;
      } else { must(action.type === 'place', 'Place or retrieve a worker'); place(s, p, action, ctx); }
      finishTurn(s, ctx);
    }
  }
  must(ctx.choices.length === 0 && ctx.overflowDebtChoices.length === 0, 'Unused card choices'); assertInvariants(s); return s;
}
export function scoreGame(s) {
  return Object.fromEntries(s.players.map(p => {
    const parts = { buildings: sum(p.buildings.map(id => building(s, id).points)) + p.bonusPoints, cathedral: p.cathedral ? CATHEDRAL[p.cathedral - 1].points : 0, virtue: VIRTUE_POINTS[p.virtue], debts: -2 * p.unpaidDebts, resources: p.resources.gold + p.resources.marble, silver: Math.floor(p.resources.silver / 10), prison: -Math.floor(p.prison / 2) };
    return [p.id, { ...parts, total: sum(Object.values(parts)) }];
  }));
}
export function assertInvariants(s) {
  for (const p of s.players) {
    for (const n of [p.available, p.prison, p.unpaidDebts, p.paidDebts, ...Object.values(p.resources), ...Object.values(p.captured)]) must(integer(n), 'Negative or fractional state count');
    must(integer(p.virtue) && p.virtue <= 14, 'Invalid virtue');
    const count = p.available + p.prison + sum(OPEN_LOCATIONS.map(l => s.board[l][p.id])) + s.guildhall.filter(x => x === p.id).length + s.marketWorkers.filter(x => x === p.id).length + sum(s.players.map(q => q.captured[p.id]));
    must(count === 20, `Worker conservation failed for ${p.id}`);
  }
  must(integer(s.tax), 'Invalid Tax');
  const buildingIds = [...s.buildingDeck, ...s.players.flatMap(p => [...p.hand, ...p.buildings]), ...Object.values(s.draftHands).flat(), ...(s.pendingMarket?.cards ?? [])];
  must(buildingIds.length === s.pack.buildings.length && new Set(buildingIds).size === buildingIds.length && buildingIds.every(id => building(s, id)), 'Building card conservation failed');
  const apprenticeIds = [...s.apprenticeDeck, ...s.display.flat().map(x => x.id), ...s.players.flatMap(p => p.apprentices)];
  must(apprenticeIds.length === s.pack.apprentices.length && new Set(apprenticeIds).size === apprenticeIds.length && apprenticeIds.every(id => apprentice(s, id)), 'Apprentice card conservation failed');
  return true;
}
export function getPlayerView(state, playerId) {
  if (playerId !== null) participant(state, playerId);
  const view = clone(state); delete view.pack; delete view.rng;
  view.buildingDeck = { count: state.buildingDeck.length }; view.apprenticeDeck = { count: state.apprenticeDeck.length }; view.rewardDeck = { count: state.rewardDeck.length };
  view.smallMarket = state.smallMarket.length ? [state.smallMarket[0]] : []; view.largeMarket = state.largeMarket.length ? [state.largeMarket[0]] : [];
  for (const p of view.players) if (p.id !== playerId) p.hand = { count: p.hand.length };
  view.draftHands = playerId && state.draftHands[playerId] ? { [playerId]: clone(state.draftHands[playerId]) } : {};
  if (view.pendingMarket && view.pendingMarket.playerId !== playerId) view.pendingMarket.cards = { count: view.pendingMarket.cards.length };
  view.draftPicked = Object.fromEntries(Object.keys(state.draftPicked).map(id => [id, true]));
  return view;
}

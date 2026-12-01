import { validatePack } from './content.js';
import { createBasePack } from './base-pack.js';

const check = (condition, message) => { if (!condition) throw new Error(message); };
const nat = n => Number.isInteger(n) && n >= 0;
const clone = value => structuredClone(value);
const sum = (xs, f = x => x) => xs.reduce((n, x) => n + f(x), 0);
const region = (s, id) => s.regions.find(r => r.id === id);
const player = (s, id) => s.players.find(p => p.id === id);
const unlocked = (s, id) => Boolean(region(s, id)) && id !== s.king;
const unlockedRegions = s => s.regions.filter(r => r.id !== s.king);
const card = s => s.openCards.find(c => c.id === s.turn.cardId);
const seatsFrom = (s, index) => s.players.map((_, i) => s.players[(index + i) % s.players.length].id);
const opponents = (s, owner) => seatsFrom(s, s.players.findIndex(p => p.id === owner)).slice(1);
const fieldPieces = (s, id) => sum(unlockedRegions(s), r => r.pieces[id]);
const zeros = s => Object.fromEntries(s.players.map(p => [p.id, 0]));

function shuffle(array, rng) {
  const a = clone(array);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function random(seed) {
  let n = seed >>> 0;
  return () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296; };
}

const OPTIONS = ['pack', 'seed', 'firstPlayer', 'shortGame', 'mergeStacks'];

export function createGame(ids, options = {}) {
  check(Array.isArray(ids) && [3, 4, 5].includes(ids.length), 'El Grande supports 3-5 players; the two-player dummy is not implemented');
  // Lobby tables seat players under the hub's ids, which can start with a digit.
  check(ids.every(id => typeof id === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(id)) && new Set(ids).size === ids.length, 'Player IDs must be distinct lowercase IDs');
  check(Object.keys(options).every(key => OPTIONS.includes(key)), 'Unsupported game option (expansions are not implemented)');
  check(options.firstPlayer === undefined || ids.includes(options.firstPlayer), 'Unknown first player');
  check(!options.mergeStacks || ids.length === 3, 'Merged stacks are an optional three-player variant');
  check(options.seed === undefined || Number.isInteger(options.seed), 'Seed must be an integer');
  const { stacks, regions, ...rules } = clone(validatePack(options.pack ?? createBasePack()));
  const rng = random(options.seed ?? 1);
  const draws = shuffle(regions.map(r => r.id), rng);
  let decks = stacks.map(d => shuffle(d, rng));
  if (options.mergeStacks) decks = [decks[0], shuffle([...decks[1], ...decks[2]], rng), decks[3], decks[4]];
  const schedule = options.shortGame ? [2, 3, 5, 6, 8, 9] : [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const s = {
    game: 'el-grande', version: 2, contentMode: rules.mode, pack: rules,
    phase: 'power', round: schedule[0], roundSchedule: schedule, roundIndex: 0,
    firstPlayer: ids.indexOf(options.firstPlayer ?? ids[0]), bidIndex: 0, bids: {},
    king: draws[0],
    regions: regions.map(r => ({ ...r, pieces: Object.fromEntries(ids.map(id => [id, 0])) })),
    players: ids.map((id, i) => ({ id, court: 7, province: 21, grande: draws[i + 1], score: 0, powers: Array.from({ length: 13 }, (_, n) => n + 1), discardedPowers: [] })),
    castillo: Object.fromEntries(ids.map(id => [id, 0])),
    tiles: rules.scoringTiles.map((scores, i) => ({ id: `tile-${i + 1}`, scores, location: null })),
    decks, openCards: [], actionDiscard: [], turnOrder: [], turnIndex: 0, turn: null,
    vetoes: [], pending: null, lastScoring: [], lastReveal: null, winners: []
  };
  for (const p of s.players) region(s, p.grande).pieces[p.id] = 2;
  reveal(s);
  assertInvariants(s);
  return s;
}

function reveal(s) {
  s.openCards = s.decks.map((d, stack) => { check(d.length, 'Action stack exhausted'); return { ...d.shift(), stack }; });
}

export function awaitingPlayers(s) {
  switch (s.phase) {
    case 'finished': return [];
    case 'power': return [seatsFrom(s, s.firstPlayer)[s.bidIndex]];
    case 'secret': return s.pending.players.filter(id => !Object.hasOwn(s.pending.choices, id));
    case 'response': return [s.pending.players[s.pending.index]];
    case 'veto': return [s.pending.queue[0].player];
    default: return [s.turn.player];
  }
}

export function applyAction(state, playerId, command) {
  check(state && state.game === 'el-grande', 'Invalid state');
  check(player(state, playerId), 'Unknown player');
  check(command && typeof command === 'object' && typeof command.type === 'string', 'Command type required');
  check(state.phase !== 'finished', 'Game has finished');
  if (state.phase === 'secret' && state.pending.players.includes(playerId)) check(!Object.hasOwn(state.pending.choices, playerId), 'Secret choice already locked');
  check(awaitingPlayers(state).includes(playerId), "Not this player's turn");
  const phase = PHASES[state.phase];
  check(command.type === phase.type, `Expected a ${phase.type} command`);
  const s = clone(state);
  phase.apply(s, player(s, playerId), command);
  assertInvariants(s);
  return s;
}

export function legalCommands(state, playerId) {
  if (!awaitingPlayers(state).includes(playerId)) return [];
  return PHASES[state.phase].candidates(state, player(state, playerId)).map(c => ({ type: PHASES[state.phase].type, ...c }));
}

const PHASES = {
  power: {
    type: 'play-power',
    apply(s, p, c) {
      check(p.powers.includes(c.value), 'Power card is not in hand');
      check(!Object.values(s.bids).includes(c.value), 'Power value already played this round');
      p.powers.splice(p.powers.indexOf(c.value), 1);
      s.bids[p.id] = c.value;
      if (++s.bidIndex < s.players.length) return;
      s.turnOrder = s.players.map((_, i) => i).sort((a, b) => s.bids[s.players[b].id] - s.bids[s.players[a].id]);
      s.turnIndex = 0; beginTurn(s);
    },
    candidates: (s, p) => p.powers.filter(v => !Object.values(s.bids).includes(v)).map(value => ({ value })),
  },
  recruit: {
    type: 'recruit',
    apply(s, p, c) {
      check(nat(c.count), 'Nonnegative recruitment count required');
      check(c.count <= s.pack.recruitment[s.bids[p.id]], 'Recruitment exceeds the power card limit');
      toCourt(s, p, c.count, c.fallback);
      s.phase = 'choose-action';
    },
    candidates(s, p) {
      const limit = s.pack.recruitment[s.bids[p.id]];
      const out = Array.from({ length: Math.min(limit, p.province) + 1 }, (_, count) => ({ count }));
      const fallback = greedyFallback(s, p.id, limit - p.province);
      if (fallback.length) out.push({ count: p.province + sum(fallback, m => m.count), fallback });
      return out;
    },
  },
  'choose-action': {
    type: 'choose-action',
    apply(s, p, c) {
      check(s.openCards.some(x => x.id === c.cardId), 'Action card is unavailable');
      check(['place-first', 'special-first'].includes(c.order), 'Choose place-first or special-first');
      s.turn.cardId = c.cardId;
      s.turn.steps = c.order === 'place-first' ? ['place', 'special'] : ['special', 'place'];
      s.phase = s.turn.steps[0];
    },
    candidates: s => s.openCards.flatMap(x => ['place-first', 'special-first'].map(order => ({ cardId: x.id, order }))),
  },
  place: {
    type: 'place',
    apply(s, p, c) { place(s, p.id, c.placements ?? [], card(s).placements, true); finishStep(s); },
    candidates: (s, p) => placeOptions(s, p.id, card(s).placements, true).map(placements => ({ placements })),
  },
  special: {
    type: 'special',
    apply: announceSpecial,
    candidates(s, p) {
      const e = card(s).effect;
      return [{ skip: true }, ...SPECIALS[e.kind].options(s, p.id, e)];
    },
  },
  veto: { type: 'veto', apply: decideVeto, candidates: () => [{ prevent: true }, { prevent: false }] },
  response: { type: 'respond', apply: respond, candidates: withdrawalOptions },
  secret: {
    type: 'secret',
    apply: (s, p, c) => submitSecret(s, p.id, c.region),
    candidates: (s, p) => SECRETS[s.pending.kind].options(s, s.pending, p.id).map(region => ({ region })),
  },
};

function beginTurn(s) {
  s.phase = 'recruit';
  s.turn = { player: s.players[s.turnOrder[s.turnIndex]].id, cardId: null, steps: [] };
}

function toCourt(s, p, count, fallback = []) {
  check(Array.isArray(fallback) && fallback.every(m => m && nat(m.count) && typeof m.region === 'string'), 'Invalid fallback list');
  const fromProvince = Math.min(count, p.province);
  check(sum(fallback, m => m.count) === count - fromProvince, 'Fallback must exactly cover the Province shortage');
  p.province -= fromProvince; p.court += fromProvince;
  for (const m of fallback) {
    check(unlocked(s, m.region), "Fallback cannot take from the Castillo or the King's region");
    check(region(s, m.region).pieces[p.id] >= m.count, 'Not enough Caballeros in fallback region');
    region(s, m.region).pieces[p.id] -= m.count; p.court += m.count;
  }
}
function greedyFallback(s, id, need) {
  const out = [];
  for (const r of [...unlockedRegions(s)].sort((a, b) => b.pieces[id] - a.pieces[id])) {
    if (need <= 0) break;
    const count = Math.min(need, r.pieces[id]);
    if (count) { out.push({ region: r.id, count }); need -= count; }
  }
  return out;
}

function place(s, owner, placements, max, adjacent, limit = Infinity) {
  check(Array.isArray(placements) && placements.every(m => m && nat(m.count) && typeof m.to === 'string'), 'Invalid placements');
  const total = sum(placements, m => m.count);
  check(total <= max, 'Placement exceeds the card limit');
  check(total <= player(s, owner).court, 'Not enough Caballeros in Court');
  for (const m of placements) {
    if (m.to === 'castillo') { check(adjacent, 'These Caballeros go into regions, not the Castillo'); continue; }
    check(unlocked(s, m.to), "Cannot place in the King's region or an unknown region");
    if (adjacent) check(region(s, s.king).neighbors.includes(m.to), "Region does not neighbor the King's region");
  }
  for (const m of placements.slice(0, limit)) {
    if (m.to === 'castillo') s.castillo[owner] += m.count;
    else region(s, m.to).pieces[owner] += m.count;
    player(s, owner).court -= m.count;
  }
}
function placeOptions(s, owner, max, adjacent) {
  const n = Math.min(max, player(s, owner).court);
  const spots = adjacent ? [...region(s, s.king).neighbors, 'castillo'] : unlockedRegions(s).map(r => r.id);
  return [[], ...(n ? spots.map(to => [{ to, count: n }]) : [])];
}

function movePieces(s, owner, e, moves, limit = Infinity) {
  check(Array.isArray(moves) && moves.every(m => m && nat(m.count) && player(s, m.player) && typeof m.from === 'string' && typeof m.to === 'string'), 'Invalid movement list');
  const total = sum(moves, m => m.count);
  const own = sum(moves.filter(m => m.player === owner), m => m.count);
  check(e.max === undefined || total <= e.max, 'Too many Caballeros moved');
  check(e.maxOwn === undefined || own <= e.maxOwn, 'Too many own Caballeros moved');
  check(e.maxOpposing === undefined || total - own <= e.maxOpposing, 'Too many opposing Caballeros moved');
  if (e.source === 'one') check(new Set(moves.map(m => m.from)).size <= 1, 'Movement must originate in one region');
  const taken = {};
  for (const m of moves) {
    check(unlocked(s, m.from) && (m.to === 'castillo' || unlocked(s, m.to)) && m.from !== m.to, "Moves go from a region to another region or the Castillo, never touching the King's region, a Court, or leaving the Castillo");
    if (e.owner === 'own') check(m.player === owner, 'Only your own Caballeros may move');
    if (e.owner === 'opposing') check(m.player !== owner, 'Only opposing Caballeros may move');
    const key = `${m.from}/${m.player}`;
    taken[key] = (taken[key] ?? 0) + m.count;
    check(region(s, m.from).pieces[m.player] >= taken[key], 'Not enough Caballeros to move');
  }
  const done = moves.slice(0, limit);
  for (const m of done) region(s, m.from).pieces[m.player] -= m.count;
  for (const m of done) {
    if (m.to === 'castillo') s.castillo[m.player] += m.count;
    else region(s, m.to).pieces[m.player] += m.count;
  }
}
function moveOptions(s, owner, e) {
  const out = [];
  const destinations = ['castillo', ...unlockedRegions(s).map(r => r.id)];
  for (const r of unlockedRegions(s)) {
    for (const p of s.players) {
      if (e.owner === 'own' && p.id !== owner) continue;
      if (e.owner === 'opposing' && p.id === owner) continue;
      const count = Math.min(r.pieces[p.id], e.max ?? Infinity, (p.id === owner ? e.maxOwn : e.maxOpposing) ?? Infinity);
      if (count) for (const to of destinations) if (to !== r.id) out.push({ moves: [{ player: p.id, from: r.id, to, count }] });
    }
  }
  return out;
}

function scores(s, location) {
  return s.tiles.find(t => t.location === location)?.scores ?? (location === 'castillo' ? s.pack.castilloScores : region(s, location).scores);
}
const bonus = (s, location, p) => location === 'castillo' ? 0 : (s.king === location ? 2 : 0) + (p.grande === location ? 2 : 0);

export function scoreLocation(s, location) {
  check(location === 'castillo' || region(s, location), 'Unknown scoring location');
  const counts = location === 'castillo' ? s.castillo : region(s, location).pieces;
  const result = zeros(s);
  const paid = s.players.length === 3 ? 2 : 3;
  const groups = [...new Set(Object.values(counts).filter(n => n > 0))].sort((a, b) => b - a);
  let rank = 0;
  for (const count of groups) {
    const tied = s.players.filter(p => counts[p.id] === count);
    const scoringRank = rank + (tied.length > 1 ? 1 : 0);
    const value = scoringRank < paid ? scores(s, location)[scoringRank] : 0;
    for (const p of tied) result[p.id] = value + (rank === 0 && tied.length === 1 ? bonus(s, location, p) : 0);
    rank += tied.length > 1 ? 2 : 1;
  }
  return result;
}
function firstOnly(s, id) {
  const pieces = region(s, id).pieces;
  const best = Math.max(...Object.values(pieces));
  const leaders = s.players.filter(p => pieces[p.id] === best);
  const result = zeros(s);
  if (best > 0 && leaders.length === 1) result[leaders[0].id] = scores(s, id)[0] + bonus(s, id, leaders[0]);
  return result;
}
function addScore(s, location, points = scoreLocation(s, location)) {
  for (const p of s.players) p.score += points[p.id];
  s.lastScoring.push({ location, points });
}
function scoreAll(s, locations, rule = scoreLocation) {
  s.lastScoring = [];
  for (const id of locations) addScore(s, id, rule(s, id));
}
function ordered(targets, order) {
  if (order === undefined) return targets;
  check(Array.isArray(order) && order.length === targets.length && targets.every(id => order.includes(id)), 'Scoring order must list exactly the scored regions');
  return order;
}
const tierTargets = (s, e) => s.regions.filter(r => e.values.includes(scores(s, r.id)[0])).map(r => r.id);
function extremeTargets(s, e) {
  const totals = s.regions.map(r => [r.id, sum(Object.values(r.pieces))]).filter(([, n]) => n > 0);
  if (!totals.length) return [];
  const pick = (e.which === 'most' ? Math.max : Math.min)(...totals.map(([, n]) => n));
  return totals.filter(([, n]) => n === pick).map(([id]) => id);
}
const eligibleRegions = (s, id, min) => unlockedRegions(s).filter(r => r.pieces[id] >= min).map(r => r.id);
const listParts = key => (s, e, c) => Array.isArray(c[key]) ? c[key].length : 0;
const none = () => [{}];
const multiScore = (targets, rule) => ({
  run: (s, owner, e, c, limit) => scoreAll(s, ordered(targets(s, e), c.order).slice(0, limit), rule),
  options: none,
  parts: (s, e) => targets(s, e).length,
});

// Each special effect: run executes (returns true when other players must answer first),
// options lists representative legal choices, parts counts what a partial Veto can cut.
const SPECIALS = {
  king: {
    run(s, owner, e, c) {
      check(region(s, c.region) && c.region !== s.king, 'Move the King to another region (never the Castillo)');
      if (e.adjacent) check(region(s, s.king).neighbors.includes(c.region), 'The Royal Advisor moves the King only to an adjacent region');
      s.king = c.region;
    },
    options: (s, owner, e) => (e.adjacent ? region(s, s.king).neighbors : s.regions.map(r => r.id).filter(id => id !== s.king)).map(id => ({ region: id })),
  },
  move: { run: (s, owner, e, c, limit) => movePieces(s, owner, e, c.moves ?? [], limit), options: moveOptions, parts: listParts('moves') },
  'place-own': {
    run: (s, owner, e, c, limit) => place(s, owner, c.placements ?? [], e.max, false, limit),
    options: (s, owner, e) => placeOptions(s, owner, e.max, false).slice(1).map(placements => ({ placements })),
    parts: listParts('placements'),
  },
  either: {
    run(s, owner, e, c, limit) {
      check(Number.isInteger(c.option) && e.options[c.option], `Choose option 0 to ${e.options.length - 1}`);
      const chosen = e.options[c.option];
      return SPECIALS[chosen.kind].run(s, owner, chosen, c, limit);
    },
    options: (s, owner, e) => e.options.flatMap((o, option) => SPECIALS[o.kind].options(s, owner, o).map(c => ({ option, ...c }))),
    parts: (s, e, c) => partsOf(s, e.options[c.option], c),
  },
  veto: {
    run(s, owner) { s.vetoes.push({ player: owner, cardId: card(s).id, expires: s.roundSchedule[s.roundIndex + 1] ?? s.round }); },
    options: none,
  },
  decay: {
    run(s, owner, e) {
      for (const id of opponents(s, owner)) {
        const p = player(s, id);
        const n = e.count === 'all' ? p.court : Math.min(e.count, p.court);
        p.court -= n; p.province += n;
      }
    },
    options: none,
  },
  'return-each': {
    run(s, owner, e, c, limit) {
      const removals = c.removals ?? [];
      check(Array.isArray(removals) && removals.every(m => m && player(s, m.player) && typeof m.region === 'string'), 'Invalid removal list');
      const required = opponents(s, owner).filter(id => fieldPieces(s, id) > 0);
      check(removals.length === required.length && required.every(id => removals.filter(m => m.player === id).length === 1), 'Choose exactly one Caballero of each opponent who has one outside the King\'s region');
      for (const m of removals) check(unlocked(s, m.region) && region(s, m.region).pieces[m.player] >= 1, "That opponent has no removable Caballero there");
      for (const m of removals.slice(0, limit)) { region(s, m.region).pieces[m.player] -= 1; player(s, m.player).province += 1; }
    },
    options(s, owner) {
      const required = opponents(s, owner).filter(id => fieldPieces(s, id) > 0);
      const pick = better => required.map(id => ({ player: id, region: unlockedRegions(s).filter(r => r.pieces[id] > 0).sort((a, b) => better(a.pieces[id], b.pieces[id]))[0].id }));
      return [{ removals: pick((a, b) => b - a) }, { removals: pick((a, b) => a - b) }];
    },
    parts: listParts('removals'),
  },
  withdrawal: {
    run(s, owner, e) {
      const choosers = [];
      for (const id of opponents(s, owner)) {
        const p = player(s, id);
        if (p.court + fieldPieces(s, id) > e.max) { choosers.push(id); continue; }
        p.province += p.court; p.court = 0;
        for (const r of unlockedRegions(s)) { p.province += r.pieces[id]; r.pieces[id] = 0; }
      }
      if (!choosers.length) return false;
      s.pending = { kind: 'withdrawal', players: choosers, index: 0, max: e.max };
      s.phase = 'response';
      return true;
    },
    options: none,
  },
  'secret-withdrawal': {
    run(s, owner, e) {
      const players = opponents(s, owner).filter(id => eligibleRegions(s, id, e.min).length);
      if (!players.length) return false;
      beginSecret(s, { kind: 'secret-withdrawal', players, min: e.min, count: e.count });
      return true;
    },
    options: none,
  },
  'score-region': {
    run(s, owner, e, c) { check(region(s, c.region), 'Choose a region to score (not the Castillo)'); scoreAll(s, [c.region]); },
    options: s => s.regions.map(r => ({ region: r.id })),
  },
  'score-tier': multiScore(tierTargets),
  'score-castillo': { run: s => scoreAll(s, ['castillo']), options: none },
  'score-first-only': multiScore(s => s.regions.map(r => r.id), firstOnly),
  'score-extreme': multiScore(extremeTargets),
  'scoring-tile': {
    run(s, owner, e, c) {
      const tile = s.tiles.find(t => t.id === c.tileId);
      check(tile, 'Unknown mobile scoreboard');
      check(tile.location !== s.king, "A scoreboard in the King's region cannot move");
      check(c.region === 'castillo' || unlocked(s, c.region), "Mobile scoreboards go on the Castillo or a region outside the King's region");
      check(!s.tiles.some(t => t.location === c.region), 'That location already has a mobile scoreboard');
      tile.location = c.region;
    },
    options: s => s.tiles.filter(t => t.location !== s.king).flatMap(t => ['castillo', ...unlockedRegions(s).map(r => r.id)]
      .filter(loc => !s.tiles.some(x => x.location === loc)).map(loc => ({ tileId: t.id, region: loc }))),
  },
  'recover-power': {
    run(s, owner, e, c) {
      const p = player(s, owner);
      check((c.value === s.bids[owner] && !p.powers.includes(c.value)) || p.discardedPowers.includes(c.value), 'That Power card is not recoverable');
      p.powers.push(c.value); p.powers.sort((a, b) => a - b);
      if (p.discardedPowers.includes(c.value)) p.discardedPowers.splice(p.discardedPowers.indexOf(c.value), 1);
    },
    options(s, owner) {
      const p = player(s, owner);
      return [...(p.powers.includes(s.bids[owner]) ? [] : [s.bids[owner]]), ...p.discardedPowers].map(value => ({ value }));
    },
  },
  'court-gain': {
    run(s, owner, e, c) {
      const p = player(s, owner);
      const count = c.count ?? Math.min(e.count, p.province);
      check(nat(count) && count <= e.count, `Take at most ${e.count} Caballeros`);
      check(count >= Math.min(e.count, p.province), 'Take every available Province Caballero up to the card limit');
      toCourt(s, p, count, c.fallback);
    },
    options(s, owner, e) {
      const p = player(s, owner);
      const fallback = greedyFallback(s, owner, e.count - p.province);
      return [{}, ...(fallback.length ? [{ count: p.province + sum(fallback, m => m.count), fallback }] : [])];
    },
  },
  'move-grande': {
    run(s, owner, e, c) {
      const p = player(s, owner);
      check(unlocked(s, p.grande), "Your Grande cannot leave the King's region");
      check(unlocked(s, c.region) && c.region !== p.grande, "Move your Grande to another region outside the King's region (never the Castillo)");
      p.grande = c.region;
    },
    options: (s, owner) => unlocked(s, player(s, owner).grande) ? unlockedRegions(s).filter(r => r.id !== player(s, owner).grande).map(r => ({ region: r.id })) : [],
  },
  'secret-scoring': {
    run(s) { beginSecret(s, { kind: 'secret-scoring', players: s.players.map(p => p.id) }); return true; },
    options: none,
  },
  eviction: {
    run(s, owner, e, c) {
      check(unlocked(s, c.region), "Choose a region outside the King's region");
      const players = opponents(s, owner).filter(id => region(s, c.region).pieces[id] > 0);
      if (!players.length) return false;
      beginSecret(s, { kind: 'eviction', players, source: c.region });
      return true;
    },
    options: s => unlockedRegions(s).map(r => ({ region: r.id })),
  },
};
const partsOf = (s, e, c) => (SPECIALS[e.kind].parts ?? (() => 1))(s, e, c);

function runSpecial(s, owner, command, limit = Infinity) {
  const e = card(s).effect;
  if (!SPECIALS[e.kind].run(s, owner, e, command, limit)) finishStep(s);
}

function announceSpecial(s, p, c) {
  if (c.skip === true) return finishStep(s);
  const order = opponents(s, p.id);
  const queue = s.vetoes.filter(v => v.player !== p.id && v.expires >= s.round)
    .sort((a, b) => order.indexOf(a.player) - order.indexOf(b.player))
    .map(({ player: holder, cardId }) => ({ player: holder, cardId }));
  if (!queue.length) return runSpecial(s, p.id, c);
  runSpecial(clone(s), p.id, c);
  s.pending = { kind: 'veto', queue, command: clone(c) };
  s.phase = 'veto';
}

function decideVeto(s, p, c) {
  check(typeof c.prevent === 'boolean', 'Veto decision needs prevent: true or false');
  const { queue, command } = s.pending;
  const owner = s.turn.player;
  if (!c.prevent) {
    check(c.after === undefined, 'after is only used when preventing');
    if (queue.length > 1) { s.pending.queue = queue.slice(1); return; }
    s.pending = null; s.phase = 'special';
    return runSpecial(s, owner, command);
  }
  const after = c.after ?? 0;
  check(nat(after) && (after === 0 || after < partsOf(s, card(s).effect, command)), 'A partial veto must stop the action before its last part');
  s.vetoes = s.vetoes.filter(v => v.cardId !== queue[0].cardId);
  s.actionDiscard.push(queue[0].cardId);
  s.pending = null; s.phase = 'special';
  if (after > 0) return runSpecial(s, owner, command, after);
  finishStep(s);
}

function respond(s, p, c) {
  const pending = s.pending;
  const removals = c.removals ?? [];
  check(Array.isArray(removals) && removals.every(m => m && nat(m.count) && typeof m.from === 'string'), 'Invalid return choices');
  check(sum(removals, m => m.count) === pending.max, `Return exactly ${pending.max} Caballeros`);
  for (const m of removals) {
    if (m.from === 'court') { check(p.court >= m.count, 'Not enough Caballeros in Court'); p.court -= m.count; }
    else {
      check(unlocked(s, m.from), "Cannot return Caballeros from the Castillo or the King's region");
      check(region(s, m.from).pieces[p.id] >= m.count, 'Not enough Caballeros in that region');
      region(s, m.from).pieces[p.id] -= m.count;
    }
    p.province += m.count;
  }
  if (++pending.index === pending.players.length) { s.pending = null; finishStep(s); }
}
function withdrawalOptions(s, p) {
  const max = s.pending.max;
  const fields = [...unlockedRegions(s)].filter(r => r.pieces[p.id] > 0);
  const build = (courtFirst, regions) => {
    let need = max; const out = [];
    const take = (from, have) => { const n = Math.min(need, have); if (n) { out.push({ from, count: n }); need -= n; } };
    if (courtFirst) take('court', p.court);
    for (const r of regions) take(r.id, r.pieces[p.id]);
    if (!courtFirst) take('court', p.court);
    return { removals: out };
  };
  return [
    build(true, [...fields].sort((a, b) => a.pieces[p.id] - b.pieces[p.id])),
    build(false, [...fields].sort((a, b) => b.pieces[p.id] - a.pieces[p.id])),
  ];
}

function beginSecret(s, pending) { s.phase = 'secret'; s.pending = { ...pending, choices: {} }; }

const allRegions = s => s.regions.map(r => r.id);
const SECRETS = {
  general: {
    accepts: () => true,
    options: s => [null, ...allRegions(s).filter(id => id !== s.king)],
    resolve(s, pending) {
      s.lastScoring = [];
      addScore(s, 'castillo');
      for (const p of s.players) {
        const count = s.castillo[p.id]; const to = pending.choices[p.id];
        s.castillo[p.id] = 0;
        if (unlocked(s, to)) region(s, to).pieces[p.id] += count;
        else p.court += count;
      }
      for (const r of s.regions) addScore(s, r.id);
      nextRound(s);
    },
  },
  eviction: {
    accepts: (s, pending, id, choice) => Boolean(region(s, choice)) && choice !== pending.source,
    options: (s, pending) => allRegions(s).filter(id => id !== pending.source),
    resolve(s, pending) {
      for (const id of pending.players) {
        const n = region(s, pending.source).pieces[id];
        region(s, pending.source).pieces[id] = 0;
        if (pending.choices[id] === s.king) player(s, id).court += n;
        else region(s, pending.choices[id]).pieces[id] += n;
      }
      finishStep(s);
    },
  },
  'secret-withdrawal': {
    accepts: (s, pending, id, choice) => eligibleRegions(s, id, pending.min).includes(choice),
    options: (s, pending, id) => eligibleRegions(s, id, pending.min),
    resolve(s, pending) {
      for (const id of pending.players) {
        const r = region(s, pending.choices[id]);
        const n = pending.count === 'all' ? r.pieces[id] : pending.count;
        r.pieces[id] -= n; player(s, id).province += n;
      }
      finishStep(s);
    },
  },
  'secret-scoring': {
    accepts: (s, pending, id, choice) => Boolean(region(s, choice)),
    options: allRegions,
    resolve(s, pending) {
      const picks = Object.values(pending.choices);
      scoreAll(s, allRegions(s).filter(id => picks.filter(x => x === id).length === 1));
      finishStep(s);
    },
  },
};

function submitSecret(s, owner, choice) {
  const pending = s.pending; const rule = SECRETS[pending.kind];
  check(rule.accepts(s, pending, owner, choice), `Invalid region for this ${pending.kind} choice`);
  // A general-scoring disc that names no region is unclear and sends Castillo Caballeros to Court (rulebook p7).
  pending.choices[owner] = region(s, choice) ? choice : null;
  if (Object.keys(pending.choices).length < pending.players.length) return;
  s.pending = null;
  s.lastReveal = { kind: pending.kind, choices: pending.choices };
  rule.resolve(s, pending);
}

function retire(s, c) {
  const { stack, ...rest } = c;
  if (c.reusable) s.decks[stack].push(rest);
  else s.actionDiscard.push(c.id);
}
function finishStep(s) {
  s.turn.steps.shift();
  if (s.turn.steps.length) { s.phase = s.turn.steps[0]; return; }
  const used = card(s);
  s.openCards = s.openCards.filter(c => c.id !== used.id);
  if (!s.vetoes.some(v => v.cardId === used.id)) retire(s, used);
  if (++s.turnIndex < s.players.length) beginTurn(s);
  else finishRound(s);
}
function finishRound(s) {
  for (const p of s.players) if (!p.powers.includes(s.bids[p.id])) p.discardedPowers.push(s.bids[p.id]);
  s.firstPlayer = s.players.findIndex(p => s.bids[p.id] === Math.min(...Object.values(s.bids)));
  for (const c of s.openCards) retire(s, c);
  s.openCards = []; s.turn = null;
  for (const v of s.vetoes.filter(v => v.expires <= s.round)) s.actionDiscard.push(v.cardId);
  s.vetoes = s.vetoes.filter(v => v.expires > s.round);
  if (s.round % 3 === 0) beginSecret(s, { kind: 'general', players: s.players.map(p => p.id) });
  else nextRound(s);
}
function nextRound(s) {
  s.pending = null;
  if (++s.roundIndex === s.roundSchedule.length) {
    s.phase = 'finished';
    const best = Math.max(...s.players.map(p => p.score));
    s.winners = s.players.filter(p => p.score === best).map(p => p.id);
    return;
  }
  s.round = s.roundSchedule[s.roundIndex]; s.bids = {}; s.bidIndex = 0; s.phase = 'power';
  reveal(s);
}

export function getPlayerView(state, viewer) {
  check(player(state, viewer), 'Unknown player');
  const s = clone(state);
  s.viewer = viewer;
  s.awaiting = awaitingPlayers(state);
  s.castillo = { [viewer]: state.castillo[viewer] };
  s.deckCounts = s.decks.map(d => d.length); delete s.decks;
  for (const p of s.players) {
    p.powerCount = p.powers.length; p.discardedPowerCount = p.discardedPowers.length;
    if (p.id !== viewer) { delete p.powers; delete p.discardedPowers; }
  }
  if (s.pending?.kind === 'veto' && s.turn.player !== viewer && card(s).effect.kind === 'recover-power') delete s.pending.command.value;
  if (s.pending?.choices) {
    s.pending.submitted = Object.keys(s.pending.choices);
    s.pending.choices = Object.hasOwn(s.pending.choices, viewer) ? { [viewer]: s.pending.choices[viewer] } : {};
  }
  return s;
}

export function assertInvariants(s) {
  check(region(s, s.king), 'The King must stand in a region');
  for (const p of s.players) {
    const values = [p.court, p.province, s.castillo[p.id], ...s.regions.map(r => r.pieces[p.id])];
    check(values.every(nat), 'Piece counts must be nonnegative integers');
    check(sum(values) === 30, `Caballero conservation failed for ${p.id}`);
    check(region(s, p.grande), 'Each Grande must stand in a region');
    check(nat(p.score), 'Scores must be nonnegative integers');
    const powers = [...p.powers, ...p.discardedPowers];
    check(new Set(powers).size === powers.length && powers.every(v => Number.isInteger(v) && v >= 1 && v <= 13), 'Duplicate or invalid power card');
  }
  const placed = s.tiles.map(t => t.location).filter(Boolean);
  check(new Set(placed).size === placed.length && placed.every(loc => loc === 'castillo' || region(s, loc)), 'Mobile scoreboards must sit on distinct locations');
  return true;
}

// Party stats: every Grande is their own side; the engine's winners share 1st, the rest place by score.
export function result(s) {
  if (s?.phase !== 'finished') return null;
  const place = p => (s.winners.includes(p.id) ? 1 : 1 + s.players.filter(q => q.score > p.score).length);
  return { kind: 'versus', mode: null, sides: s.players.map(p => ({ players: [p.id], place: place(p) })), scores: Object.fromEntries(s.players.map(p => [p.id, p.score])) };
}

import { validatePack } from './content.js';

const check = (condition, message) => { if (!condition) throw new Error(message); };
const nat = (n) => Number.isInteger(n) && n >= 0;
const clone = (value) => structuredClone(value);
const region = (s, id) => s.regions.find(r => r.id === id);
const player = (s, id) => s.players.find(p => p.id === id);
const active = (s) => s.players[s.turnOrder[s.turnIndex]];
const legalRegion = (s, id) => Boolean(region(s, id)) && id !== s.king;
const card = (s) => s.openCards.find(c => c.id === s.turn.cardId);
const clockwise = (s, first) => s.players.map((_, i) => (first + i) % s.players.length);

function shuffle(array, rng) {
  const a = clone(array);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function random(seed) {
  let n = seed >>> 0;
  return () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296; };
}

export function createGame(ids, options = {}) {
  check(Array.isArray(ids) && [3, 4, 5].includes(ids.length), 'Base engine supports 3-5 players; the two-player dummy is not implemented');
  check(ids.every(id => typeof id === 'string' && /^[a-z][a-z0-9-]*$/.test(id)) && new Set(ids).size === ids.length, 'Player IDs must be distinct nonempty strings');
  check(!options.expansions?.length && !options.powerShift && !options.newRegency && !options.oldHands, 'Expansion rules are not implemented');
  check(Object.keys(options).every(key => ['pack', 'seed', 'firstPlayer', 'shortGame', 'mergeStacks', 'expansions', 'powerShift', 'newRegency', 'oldHands'].includes(key)), 'Unsupported game option');
  const pack = clone(validatePack(options.pack));
  check(options.firstPlayer === undefined || ids.includes(options.firstPlayer), 'Unknown first player');
  check(!options.mergeStacks || ids.length === 3, 'Merged stacks are an optional three-player base variant');
  check(options.seed === undefined || Number.isInteger(options.seed), 'Seed must be an integer');
  const rng = random(options.seed ?? 1);
  const setup = shuffle(pack.regions.map(r => r.id), rng);
  let decks = pack.stacks.map(d => shuffle(d, rng));
  if (options.mergeStacks) decks = [decks[0], shuffle([...decks[1], ...decks[2]], rng), decks[3], decks[4]];
  const s = {
    game: 'el-grande', version: 1, contentMode: pack.mode, pack,
    phase: 'power', round: options.shortGame ? 2 : 1, roundSchedule: options.shortGame ? [2, 3, 5, 6, 8, 9] : [1, 2, 3, 4, 5, 6, 7, 8, 9],
    roundIndex: 0, firstPlayer: Math.max(0, ids.indexOf(options.firstPlayer ?? ids[0])), bidIndex: 0, bids: {},
    king: setup[0], regions: pack.regions.map(r => ({ ...r, pieces: Object.fromEntries(ids.map(id => [id, 0])) })),
    players: ids.map((id, i) => ({ id, court: 7, province: 21, grande: setup[i + 1], score: 0, powers: Array.from({ length: 13 }, (_, n) => n + 1), discardedPowers: [] })),
    castillo: Object.fromEntries(ids.map(id => [id, 0])), tiles: pack.scoringTiles.map((scores, i) => ({ id: `tile-${i + 1}`, scores, location: null })),
    decks, openCards: [], actionDiscard: [], turnOrder: [], turnIndex: 0, turn: null, vetoes: [], pending: null, lastScoring: [], winners: []
  };
  for (const p of s.players) region(s, p.grande).pieces[p.id] = 2;
  reveal(s);
  assertInvariants(s);
  return s;
}

function reveal(s) {
  s.openCards = s.decks.map((d, stack) => { check(d.length, 'Action stack exhausted'); return { ...d.shift(), stack }; });
}
function expectedPlayer(s) {
  if (s.phase === 'power') return s.players[clockwise(s, s.firstPlayer)[s.bidIndex]].id;
  if (s.phase === 'response') return s.pending.players[s.pending.index];
  if (s.phase === 'veto') return s.pending.holder;
  return active(s)?.id;
}

function beginTurn(s) {
  s.phase = 'recruit';
  s.turn = { player: active(s).id, cardId: null, steps: [] };
}

export function applyAction(state, playerId, command) {
  check(state && state.game === 'el-grande', 'Invalid state');
  check(player(state, playerId), 'Unknown player');
  check(command && typeof command.type === 'string', 'Command type required');
  check(state.phase !== 'finished', 'Game has finished');
  const s = clone(state);
  if (s.phase === 'secret') {
    check(command.type === 'secret', 'Secret choice required');
    submitSecret(s, playerId, command.region);
  } else {
    check(expectedPlayer(s) === playerId, 'Not this player’s turn');
    const p = player(s, playerId);
    switch (s.phase) {
      case 'power': {
        check(command.type === 'play-power', 'Play a power card');
        check(p.powers.includes(command.value), 'Power card is not in hand');
        check(!Object.values(s.bids).includes(command.value), 'Power value already played this round');
        p.powers.splice(p.powers.indexOf(command.value), 1);
        s.bids[p.id] = command.value;
        if (++s.bidIndex === s.players.length) {
          s.turnOrder = s.players.map((_, i) => i).sort((a, b) => s.bids[s.players[b].id] - s.bids[s.players[a].id]);
          s.turnIndex = 0; beginTurn(s);
        }
        break;
      }
      case 'recruit': {
        check(command.type === 'recruit' && nat(command.count), 'Nonnegative recruitment count required');
        check(command.count <= s.pack.recruitment[s.bids[p.id]], 'Recruitment exceeds the power card limit');
        const fromProvince = Math.min(command.count, p.province);
        const deficit = command.count - fromProvince;
        const moves = command.fallback ?? [];
        check(Array.isArray(moves) && moves.every(m => nat(m.count)), 'Invalid recruitment fallback');
        check(moves.reduce((n, m) => n + m.count, 0) === deficit, 'Fallback must match the province shortage');
        p.province -= fromProvince; p.court += fromProvince;
        for (const m of moves) {
          check(legalRegion(s, m.region), 'Fallback cannot take from Castillo or the King’s region');
          check(region(s, m.region).pieces[p.id] >= m.count, 'Not enough Caballeros in fallback region');
          region(s, m.region).pieces[p.id] -= m.count; p.court += m.count;
        }
        s.phase = 'choose-action'; break;
      }
      case 'choose-action': {
        check(command.type === 'choose-action', 'Choose an action card');
        check(s.openCards.some(c => c.id === command.cardId), 'Action card is unavailable');
        check(['place-first', 'special-first'].includes(command.order), 'Choose place-first or special-first');
        s.turn.cardId = command.cardId;
        s.turn.steps = command.order === 'place-first' ? ['place', 'special'] : ['special', 'place'];
        s.phase = s.turn.steps[0]; break;
      }
      case 'place': {
        check(command.type === 'place', 'Placement command required');
        place(s, p.id, command.placements ?? [], card(s).placements, true);
        finishStep(s); break;
      }
      case 'special': {
        check(command.type === 'special', 'Special command required');
        if (command.skip === true) { finishStep(s); break; }
        const veto = s.vetoes.find(v => v.player !== p.id && v.expires >= s.round);
        if (veto) {
          s.pending = { kind: 'veto', holder: veto.player, vetoCardId: veto.cardId, remaining: s.vetoes.filter(v => v.player !== p.id && v.expires >= s.round && v.cardId !== veto.cardId), command: clone(command) }; s.phase = 'veto';
        } else executeSpecial(s, p.id, command);
        break;
      }
      case 'veto': {
        check(command.type === 'veto' && typeof command.prevent === 'boolean', 'Veto decision required');
        const pending = s.pending; s.pending = null; s.phase = 'special';
        if (command.prevent) {
          const held = s.vetoes.find(v => v.cardId === pending.vetoCardId); s.actionDiscard.push(held.cardId);
          s.vetoes = s.vetoes.filter(v => v.cardId !== pending.vetoCardId); finishStep(s);
        } else if (pending.remaining.length) {
          const next = pending.remaining.shift(); s.pending = { ...pending, holder: next.player, vetoCardId: next.cardId }; s.phase = 'veto';
        } else executeSpecial(s, s.turn.player, pending.command);
        break;
      }
      case 'response': {
        check(command.type === 'respond', 'Special response required');
        respond(s, p.id, command); break;
      }
      default: throw new Error(`Unsupported phase ${s.phase}`);
    }
  }
  assertInvariants(s);
  return s;
}

function place(s, owner, placements, max, adjacent) {
  check(Array.isArray(placements) && placements.every(m => nat(m.count)), 'Invalid placements');
  const total = placements.reduce((n, m) => n + m.count, 0);
  check(total <= max && total <= player(s, owner).court, 'Placement exceeds the card or Court limit');
  for (const m of placements) {
    check(m.to === 'castillo' || legalRegion(s, m.to), 'Cannot place in the King’s region or an unknown location');
    check(!(!adjacent && m.to === 'castillo'), 'Militia cannot place in Castillo');
    if (adjacent && m.to !== 'castillo') check(region(s, s.king).neighbors.includes(m.to), 'Region does not neighbor the King');
    if (m.to === 'castillo') s.castillo[owner] += m.count;
    else region(s, m.to).pieces[owner] += m.count;
    player(s, owner).court -= m.count;
  }
}

function executeSpecial(s, owner, command) {
  const e = card(s).effect;
  switch (e.kind) {
    case 'king':
      check(region(s, command.region), 'King destination must be a region'); s.king = command.region; break;
    case 'move': movePieces(s, owner, e, command.moves ?? []); break;
    case 'place-own': place(s, owner, command.placements ?? [], e.max, false); break;
    case 'score-region':
      check(region(s, command.region), 'Choose a region to score'); applyScore(s, command.region); break;
    case 'score-value':
      for (const r of s.regions) if (scores(s, r.id)[0] === e.value) applyScore(s, r.id);
      break;
    case 'move-grande':
      check(legalRegion(s, player(s, owner).grande) && legalRegion(s, command.region), 'Grande cannot move to or from the King’s region');
      player(s, owner).grande = command.region; break;
    case 'revelation': applyScore(s, 'castillo'); break;
    case 'recover-power': {
      const p = player(s, owner);
      check(command.value === s.bids[owner] || p.discardedPowers.includes(command.value), 'Power card is not recoverable');
      check(!p.powers.includes(command.value), 'Power card already in hand');
      p.powers.push(command.value); p.powers.sort((a, b) => a - b);
      if (command.value !== s.bids[owner]) p.discardedPowers.splice(p.discardedPowers.indexOf(command.value), 1);
      break;
    }
    case 'scoring-tile': {
      const tile = s.tiles.find(t => t.id === command.tileId);
      check(tile, 'Unknown scoring tile');
      check(tile.location !== s.king, 'Cannot remove tile from the King’s region');
      check(command.region === 'castillo' || legalRegion(s, command.region), 'Invalid scoring tile destination');
      check(!s.tiles.some(t => t.location === command.region), 'Destination already has a scoring tile');
      tile.location = command.region; break;
    }
    case 'withdrawal': {
      s.pending = { kind: 'withdrawal', players: clockwise(s, s.players.findIndex(p => p.id === owner)).slice(1).map(i => s.players[i].id), index: 0, max: e.max };
      s.phase = 'response'; return;
    }
    case 'coup':
      check(legalRegion(s, command.region), 'Coup source must be an unlocked region');
      beginSecret(s, { kind: 'coup', source: command.region, players: s.players.filter(p => p.id !== owner).map(p => p.id) }); return;
    case 'rivalries':
      beginSecret(s, { kind: 'rivalries', players: s.players.map(p => p.id) }); return;
    case 'veto':
      s.vetoes.push({ player: owner, cardId: card(s).id, expires: s.roundSchedule[s.roundIndex + 1] ?? s.round }); break;
    default: throw new Error(`Unsupported effect ${e.kind}`);
  }
  finishStep(s);
}

function movePieces(s, owner, effect, moves) {
  check(Array.isArray(moves) && moves.every(m => nat(m.count) && player(s, m.player)), 'Invalid movement list');
  check(moves.reduce((n, m) => n + m.count, 0) <= effect.max, 'Too many Caballeros moved');
  const nonzero = moves.filter(m => m.count > 0);
  if (effect.maxOwn !== undefined) check(moves.filter(m => m.player === owner).reduce((n, m) => n + m.count, 0) <= effect.maxOwn, 'Too many own Caballeros moved');
  if (effect.maxOpposing !== undefined) check(moves.filter(m => m.player !== owner).reduce((n, m) => n + m.count, 0) <= effect.maxOpposing, 'Too many opposing Caballeros moved');
  if (effect.source === 'one') check(new Set(nonzero.map(m => m.from)).size <= 1, 'Movement must originate in one region');
  if (effect.destination === 'one') check(new Set(nonzero.map(m => m.to)).size <= 1, 'Movement must end in one location');
  for (const m of moves) {
    check(legalRegion(s, m.from) && (m.to === 'castillo' || legalRegion(s, m.to)), 'Movement cannot touch the King’s region, Court, or leave Castillo');
    check(effect.owner === 'any' || (effect.owner === 'own') === (m.player === owner), 'Wrong owner for movement effect');
    check(region(s, m.from).pieces[m.player] >= m.count, 'Not enough pieces to move');
    region(s, m.from).pieces[m.player] -= m.count;
  }
  for (const m of moves) {
    if (m.to === 'castillo') s.castillo[m.player] += m.count;
    else region(s, m.to).pieces[m.player] += m.count;
  }
}

function respond(s, owner, command) {
  const p = player(s, owner); const pending = s.pending;
  check(pending.kind === 'withdrawal', 'Unknown response');
  const removals = command.removals ?? [];
  check(Array.isArray(removals) && removals.every(m => nat(m.count)), 'Invalid return choices');
  const available = p.court + s.regions.filter(r => r.id !== s.king).reduce((n, r) => n + r.pieces[owner], 0);
  check(removals.reduce((n, m) => n + m.count, 0) === Math.min(pending.max, available), 'Must return as many as possible');
  for (const m of removals) {
    if (m.from === 'court') { check(p.court >= m.count, 'Insufficient Court pieces'); p.court -= m.count; }
    else { check(legalRegion(s, m.from), 'Cannot return pieces from this location'); check(region(s, m.from).pieces[owner] >= m.count, 'Insufficient region pieces'); region(s, m.from).pieces[owner] -= m.count; }
    p.province += m.count;
  }
  if (++pending.index === pending.players.length) { s.pending = null; finishStep(s); }
}

function finishStep(s) {
  s.turn.steps.shift();
  if (s.turn.steps.length) { s.phase = s.turn.steps[0]; return; }
  const used = card(s);
  s.openCards.splice(s.openCards.indexOf(used), 1);
  if (used.effect.kind === 'king' && used.stack === s.decks.length - 1) s.decks[used.stack].push(stripStack(used));
  else if (used.effect.kind !== 'veto' || !s.vetoes.some(v => v.cardId === used.id)) s.actionDiscard.push(used.id);
  if (++s.turnIndex < s.players.length) beginTurn(s);
  else finishRound(s);
}
const stripStack = ({ stack, ...c }) => c;
function finishRound(s) {
  for (const p of s.players) if (!p.powers.includes(s.bids[p.id])) p.discardedPowers.push(s.bids[p.id]);
  s.firstPlayer = s.players.findIndex(p => s.bids[p.id] === Math.min(...Object.values(s.bids)));
  for (const c of s.openCards) {
    if (c.effect.kind === 'king' && c.stack === s.decks.length - 1) s.decks[c.stack].push(stripStack(c));
    else s.actionDiscard.push(c.id);
  }
  s.openCards = []; s.turn = null;
  for (const v of s.vetoes.filter(v => v.expires <= s.round)) s.actionDiscard.push(v.cardId);
  s.vetoes = s.vetoes.filter(v => v.expires > s.round);
  if (s.round % 3 === 0) beginSecret(s, { kind: 'general', players: s.players.map(p => p.id) });
  else nextRound(s);
}
function nextRound(s) {
  if (++s.roundIndex === s.roundSchedule.length) {
    s.phase = 'finished';
    const best = Math.max(...s.players.map(p => p.score)); s.winners = s.players.filter(p => p.score === best).map(p => p.id); return;
  }
  s.round = s.roundSchedule[s.roundIndex]; s.bids = {}; s.bidIndex = 0; s.phase = 'power'; s.pending = null; reveal(s);
}
function beginSecret(s, pending) { s.phase = 'secret'; s.pending = { ...pending, choices: {} }; }
function submitSecret(s, owner, destination) {
  const pending = s.pending;
  check(pending.players.includes(owner), 'This player has no secret choice');
  check(!Object.hasOwn(pending.choices, owner), 'Secret choice already locked');
  if (pending.kind !== 'general') check(region(s, destination), 'Choose a region');
  if (pending.kind === 'coup') check(legalRegion(s, destination) && destination !== pending.source, 'Coup must move to another unlocked region');
  // Null or malformed general-scoring discs resolve to Court, exactly as p7 specifies.
  pending.choices[owner] = typeof destination === 'string' ? destination : null;
  if (Object.keys(pending.choices).length !== pending.players.length) return;
  if (pending.kind === 'general') {
    s.lastScoring = []; applyScore(s, 'castillo');
    for (const p of s.players) {
      const count = s.castillo[p.id]; const to = pending.choices[p.id]; s.castillo[p.id] = 0;
      if (legalRegion(s, to)) region(s, to).pieces[p.id] += count;
      else p.court += count;
    }
    for (const r of s.regions) applyScore(s, r.id);
    s.pending = null; nextRound(s);
  } else if (pending.kind === 'coup') {
    for (const id of pending.players) {
      const n = region(s, pending.source).pieces[id]; region(s, pending.source).pieces[id] = 0; region(s, pending.choices[id]).pieces[id] += n;
    }
    s.pending = null; finishStep(s);
  } else if (pending.kind === 'rivalries') {
    const choices = Object.values(pending.choices);
    for (const id of new Set(choices)) if (choices.filter(x => x === id).length === 1) applyScore(s, id);
    s.pending = null; finishStep(s);
  }
}

function scores(s, location) {
  return s.tiles.find(t => t.location === location)?.scores ?? (location === 'castillo' ? s.pack.castilloScores : region(s, location).scores);
}
export function scoreLocation(s, location) {
  check(location === 'castillo' || region(s, location), 'Unknown scoring location');
  const counts = location === 'castillo' ? s.castillo : region(s, location).pieces;
  const result = Object.fromEntries(s.players.map(p => [p.id, 0]));
  const groups = [...new Set(Object.values(counts).filter(n => n > 0))].sort((a, b) => b - a);
  let rank = 0;
  for (const count of groups) {
    const tied = s.players.filter(p => counts[p.id] === count);
    const scoringRank = rank + (tied.length > 1 ? 1 : 0);
    const value = scoringRank < (s.players.length === 3 ? 2 : 3) ? scores(s, location)[scoringRank] : 0;
    for (const p of tied) {
      result[p.id] = value;
      if (rank === 0 && tied.length === 1 && location !== 'castillo') {
        if (s.king === location) result[p.id] += 2;
        if (p.grande === location) result[p.id] += 2;
      }
    }
    rank += tied.length > 1 ? 2 : 1;
  }
  return result;
}
function applyScore(s, location) {
  const points = scoreLocation(s, location);
  for (const p of s.players) p.score += points[p.id];
  s.lastScoring.push({ location, points });
}

export function getPlayerView(state, playerId) {
  check(player(state, playerId), 'Unknown player');
  const s = clone(state);
  delete s.castillo;
  if (s.pending?.kind === 'veto' && s.turn.player !== playerId && card(s).effect.kind === 'recover-power') delete s.pending.command.value;
  s.deckCounts = s.decks.map(d => d.length); delete s.decks; delete s.pack.stacks;
  for (const p of s.players) {
    p.powerCount = p.powers.length; p.discardedPowerCount = p.discardedPowers.length;
    if (p.id !== playerId) delete p.powers;
    delete p.discardedPowers;
  }
  if (s.pending?.choices) {
    s.pending.submitted = Object.keys(s.pending.choices);
    s.pending.choices = Object.hasOwn(s.pending.choices, playerId) ? { [playerId]: s.pending.choices[playerId] } : {};
  }
  return s;
}

export function assertInvariants(s) {
  for (const p of s.players) {
    const values = [p.court, p.province, s.castillo[p.id], ...s.regions.map(r => r.pieces[p.id])];
    check(values.every(nat), 'Piece counts must be nonnegative integers');
    check(values.reduce((a, b) => a + b, 0) === 30, `Caballero conservation failed for ${p.id}`);
    check(Number.isInteger(p.score) && p.score >= 0, 'Scores must be nonnegative integers');
    const powerSet = [...p.powers, ...p.discardedPowers];
    check(new Set(powerSet).size === powerSet.length && powerSet.every(v => Number.isInteger(v) && v >= 1 && v <= 13), 'Duplicate or invalid power card');
  }
  return true;
}

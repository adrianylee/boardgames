import { applyAction, getPlayerView, legalCommands, scoreLocation } from './engine.js';

const LOOKAHEAD_SAMPLE = 40;

export function playBot(state, playerId, options = {}) {
  return chooseCommand(getPlayerView(state, playerId), legalCommands(state, playerId), options);
}

export function chooseCommand(view, commands, { random = Math.random } = {}) {
  if (!commands.length) throw new Error('The bot has no legal command to choose from');
  const me = view.viewer;
  const world = determinize(view);
  switch (view.phase) {
    case 'power': return pickPower(view, commands, random);
    case 'secret': return best(commands, c => secretValue(world, me, c));
    case 'choose-action': return best(commands, c => lookahead(world, me, c));
    default: return best(commands, c => outcome(world, me, c));
  }
}

// Rebuild a full engine state from public information so candidate commands can be simulated.
// Opponents' Castillo counts follow from conservation; unseen deck cards become inert placeholders.
function determinize(view) {
  const s = structuredClone(view);
  for (const p of s.players) {
    s.castillo[p.id] ??= 30 - p.court - p.province - s.regions.reduce((n, r) => n + r.pieces[p.id], 0);
    p.powers ??= [];
    p.discardedPowers ??= [];
  }
  s.decks = view.deckCounts.map((n, i) => Array.from({ length: n }, (_, j) => ({ id: `unseen-${i}-${j}`, name: 'Unseen', placements: 0, effect: { kind: 'veto' } })));
  delete s.deckCounts; delete s.viewer; delete s.awaiting;
  if (s.pending) delete s.pending.submitted;
  return s;
}

function evaluate(s, me) {
  const potential = Object.fromEntries(s.players.map(p => [p.id, 0]));
  for (const location of [...s.regions.map(r => r.id), 'castillo']) {
    const points = scoreLocation(s, location);
    for (const id in points) potential[id] += points[id];
  }
  const worth = p => p.score + 0.5 * potential[p.id] + 0.15 * p.court;
  const mine = worth(s.players.find(p => p.id === me));
  return mine - Math.max(...s.players.filter(p => p.id !== me).map(worth));
}

function outcome(world, me, command) {
  try {
    const next = applyAction(world, me, command);
    const pressure = ['response', 'secret'].includes(next.phase) && next.pending.kind !== 'general' ? 0.5 * next.pending.players.length : 0;
    return evaluate(next, me) + pressure;
  } catch {
    return -Infinity;
  }
}

function lookahead(world, me, command) {
  let s;
  try { s = applyAction(world, me, command); } catch { return -Infinity; }
  for (let step = 0; step < 2 && ['place', 'special'].includes(s.phase) && s.turn.player === me; step++) {
    const options = sample(legalCommands(s, me), LOOKAHEAD_SAMPLE);
    const choice = best(options, c => outcome(s, me, c));
    try { s = applyAction(s, me, choice); } catch { break; }
  }
  return evaluate(s, me);
}

function secretValue(world, me, command) {
  const s = structuredClone(world);
  const pending = s.pending;
  const at = id => s.regions.find(r => r.id === id);
  const self = s.players.find(p => p.id === me);
  const target = command.region;
  if (pending.kind === 'secret-scoring') {
    const points = scoreLocation(s, target);
    return points[me] - Math.max(...s.players.filter(p => p.id !== me).map(p => points[p.id]));
  }
  if (pending.kind === 'general') {
    const n = s.castillo[me]; s.castillo[me] = 0;
    if (target && target !== s.king) at(target).pieces[me] += n; else self.court += n;
  } else if (pending.kind === 'eviction') {
    const n = at(pending.source).pieces[me]; at(pending.source).pieces[me] = 0;
    if (target === s.king) self.court += n; else at(target).pieces[me] += n;
  } else if (pending.kind === 'secret-withdrawal') {
    const r = at(target);
    r.pieces[me] -= pending.count === 'all' ? r.pieces[me] : pending.count;
  }
  return evaluate(s, me);
}

function pickPower(view, commands, random) {
  const values = commands.map(c => c.value).sort((a, b) => a - b);
  const spread = 0.3 + 0.6 * random();
  const value = values[Math.min(values.length - 1, Math.floor(values.length * spread))];
  return commands.find(c => c.value === value);
}

function best(commands, score) {
  let top = commands[0]; let topValue = -Infinity;
  for (const c of commands) {
    const v = score(c);
    if (v > topValue) { top = c; topValue = v; }
  }
  return top;
}

function sample(list, n) {
  if (list.length <= n) return list;
  const step = list.length / n;
  return Array.from({ length: n }, (_, i) => list[Math.floor(i * step)]);
}

import { createGame, applyAction, legalCommands, awaitingPlayers, assertInvariants } from '../src/engine.js';
import { createBasePack } from '../src/base-pack.js';

export const IDS = ['a', 'b', 'c', 'd', 'e'];
export const DECK = createBasePack().stacks.flat();
export const game = (n = 4, options = {}) => createGame(IDS.slice(0, n), { seed: 3, ...options });
export const at = (s, id) => s.regions.find(r => r.id === id);
export const who = (s, id) => s.players.find(p => p.id === id);
export const act = (s, id, command) => applyAction(s, id, command);
export const special = (s, command, id = 'a') => applyAction(s, id, { type: 'special', ...command });

export const STANDARD = {
  king: 'castilla-vieja',
  pieces: {
    galicia: { a: 2, b: 3 },
    aragon: { a: 4, c: 1 },
    valencia: { b: 2, c: 2, d: 1 },
    sevilla: { a: 1, d: 3 },
    'castilla-vieja': { a: 2, b: 2 },
    'castilla-nueva': { c: 3 },
  },
};

// Test fixture: rearranges a fresh game's board while keeping every player's 30 Caballeros.
export function arrange(s, { king = 'castilla-vieja', grandes = {}, pieces = {}, court = {}, castillo = {} } = {}) {
  for (const p of s.players) {
    for (const r of s.regions) { p.province += r.pieces[p.id]; r.pieces[p.id] = 0; }
    p.province += s.castillo[p.id] + p.court - 7; s.castillo[p.id] = 0; p.court = 7;
    p.grande = grandes[p.id] ?? 'granada';
  }
  s.king = king;
  for (const [id, counts] of Object.entries(pieces)) for (const [pid, n] of Object.entries(counts)) {
    if (!who(s, pid)) continue;
    at(s, id).pieces[pid] = n; who(s, pid).province -= n;
  }
  for (const [pid, n] of Object.entries(court)) { const p = who(s, pid); p.province += p.court - n; p.court = n; }
  for (const [pid, n] of Object.entries(castillo)) { s.castillo[pid] = n; who(s, pid).court -= n; }
  assertInvariants(s);
  return s;
}

export function force(s, cardId) {
  if (s.openCards.some(c => c.id === cardId)) return s;
  const deck = s.decks.findIndex(d => d.some(c => c.id === cardId));
  if (deck < 0) throw new Error(`Card ${cardId} is not in any deck`);
  const slot = s.openCards.findIndex(c => c.stack === deck);
  const i = s.decks[deck].findIndex(c => c.id === cardId);
  const { stack, ...shown } = s.openCards[slot];
  s.openCards[slot] = { ...s.decks[deck][i], stack: deck };
  s.decks[deck][i] = shown;
  return s;
}

export function bid(s) {
  for (let i = 0; i < s.players.length; i++) {
    const id = awaitingPlayers(s)[0];
    const value = Math.max(...who(s, id).powers.filter(v => !Object.values(s.bids).includes(v)));
    s = act(s, id, { type: 'play-power', value });
  }
  return s;
}

export function ready(cardId, setup = STANDARD, { players = 4, order = 'special-first', also = [] } = {}) {
  let s = arrange(game(players), setup);
  for (const id of [cardId, ...also]) force(s, id);
  s = bid(s);
  s = act(s, 'a', { type: 'recruit', count: 0 });
  return act(s, 'a', { type: 'choose-action', cardId, order });
}

export function skipTurn(s, cardId, recruit = 0) {
  const id = s.turn.player;
  s = act(s, id, { type: 'recruit', count: recruit });
  s = act(s, id, { type: 'choose-action', cardId: cardId ?? s.openCards.find(c => !c.reusable).id, order: 'place-first' });
  s = act(s, id, { type: 'place', placements: [] });
  return act(s, id, { type: 'special', skip: true });
}

export function playOut(s, choose) {
  while (s.phase !== 'finished') {
    const id = awaitingPlayers(s)[0];
    s = applyAction(s, id, choose(s, id, legalCommands(s, id)));
  }
  return s;
}

export function rng(seed) {
  let n = seed >>> 0;
  return () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296; };
}

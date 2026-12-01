// The table around the rules engine: lobby seats, host start, rematch, and what each seat may see.
// Pure state functions; src/worker.js stores the state in a Durable Object and relays frames.
import { createGame, applyAction, getPlayerView, getLegalActions, RuleError, score as points, bonuses } from './engine.js';
import { COLORS } from './content.js';
import { ranked } from '../../shared/party/bots.js';
import NOBLES from '../data/nobles-full.json' with { type: 'json' };

export const MIN_PLAYERS = 2, MAX_PLAYERS = 4;
export const SEAT_SPIRITS = ['gold', 'green', 'red', 'blue'];
const LOG_LIMIT = 60;

const fail = (message) => { throw new Error(message); };
const random32 = () => crypto.getRandomValues(new Uint32Array(1))[0];
function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = random32() % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function createRoom(code, name, id) {
  return { code, phase: 'lobby', host: id, players: [{ id, name, spirit: SEAT_SPIRITS[0] }], game: null, seq: 0, last: null, log: [], games: 0 };
}

export function join(s, name, id) {
  if (s.phase === 'play') fail('This game is already under way. Ask for a seat after it ends.');
  if (s.players.length >= MAX_PLAYERS) fail('The bar is full: four players at most.');
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail('Someone at the table already uses that name.');
  const spirit = SEAT_SPIRITS.find((c) => !s.players.some((p) => p.spirit === c));
  s.players.push({ id, name, spirit });
  s.seq++;
}

function removeSeat(s, index) {
  s.players.splice(index, 1);
  if (!s.players.some((p) => p.id === s.host)) s.host = s.players[0]?.id ?? null;
  s.seq++;
}

function start(s, id) {
  if (id !== s.host) fail('Only the host can start the game.');
  if (s.phase === 'play') fail('The game is already running.');
  if (s.players.length < MIN_PLAYERS) fail('Splendor & Spirits needs at least two players.');
  const order = shuffled(s.players.map((p) => p.id));
  s.game = createGame({ players: order, seed: random32(), mode: 'standard', nobles: NOBLES });
  s.phase = 'play';
  s.games++;
  s.log = [];
  s.last = null;
  s.seq++;
}

// What everyone may learn about a move. A blind reserve names only its tier.
function publicMove(before, after, id, action) {
  const pb = before.players.find((p) => p.id === id), pa = after.players.find((p) => p.id === id);
  const e = { by: id, type: action.type };
  if (action.type === 'take') e.colors = [...action.colors];
  if (action.type === 'takeDouble') e.color = action.color;
  if (action.type === 'returnTokens') e.tokens = { ...action.tokens };
  if (action.type === 'reserve') {
    e.slot = pa.reserved.length - 1;
    e.tier = before.cardDefinitions[pa.reserved[e.slot]].tier;
    if (action.cardId !== undefined) e.cardId = action.cardId;
    e.gold = pa.tokens.gold - pb.tokens.gold;
  }
  if (action.type === 'buy') { e.cardId = action.cardId; e.slot = pb.reserved.indexOf(action.cardId); }
  const noble = pa.nobles.find((n) => !pb.nobles.includes(n));
  if (noble) e.noble = noble;
  return e;
}

function move(s, id, action) {
  if (s.phase !== 'play') fail('There is no game running.');
  if (!s.players.some((p) => p.id === id)) fail('You are not seated at this table.');
  if (s.game.currentPlayer !== id) fail('It is not your turn.');
  if (!action || typeof action !== 'object' || Array.isArray(action)) fail('Send a move.');
  let next;
  try { next = applyAction(s.game, id, action); }
  catch (e) { if (e instanceof RuleError) fail(e.message); throw e; }
  const e = publicMove(s.game, next, id, action);
  // Someone with no possible action passes at once, so nobody is ever left facing a table they can't move on.
  while (next.phase === 'turn' && getLegalActions(next, next.currentPlayer).every((a) => a.type === 'pass')) next = applyAction(next, next.currentPlayer, { type: 'pass' });
  s.game = next;
  s.seq++;
  s.last = { ...e, seq: s.seq };
  s.log.push(e);
  if (s.log.length > LOG_LIMIT) s.log.splice(0, s.log.length - LOG_LIMIT);
  if (next.phase === 'finished') s.phase = 'over';
}

export function act(s, id, msg) {
  switch (msg?.type) {
    case 'start': return start(s, id);
    case 'move': return move(s, id, msg.action);
    case 'kick': {
      if (id !== s.host) fail('Only the host can remove players.');
      if (s.phase === 'play') fail('Players can only be removed between games.');
      const i = Number(msg.seat);
      if (!Number.isInteger(i) || !s.players[i] || s.players[i].id === id) fail('Choose another player.');
      return removeSeat(s, i);
    }
    case 'leave': {
      if (s.phase === 'play') fail('Your seat stays at the bar until the game ends.');
      const i = s.players.findIndex((p) => p.id === id);
      if (i < 0) fail('You are not seated at this table.');
      return removeSeat(s, i);
    }
    default: fail('Unknown request.');
  }
}

// Party report: one side per seat, placed by the engine's standings order (points, then fewer cards on a tie).
export function result(s) {
  const r = s.game?.phase === 'finished' && s.game.result;
  if (!r) return null;
  const ahead = (a) => r.standings.filter((b) => b.points > a.points || (b.points === a.points && b.developments < a.developments)).length;
  return {
    kind: 'versus', mode: null,
    sides: r.standings.map((a) => ({ players: [a.id], place: ahead(a) + 1 })),
    scores: Object.fromEntries(r.standings.map((a) => [a.id, a.points])),
  };
}

export const waitingOn = (s) => (s.phase === 'play' ? s.game.currentPlayer : null);

// One seat's frame. Player ids never leave the server; seats are named by their index in s.players.
// Card definitions travel only for cards this seat can see, so a blind reserve stays secret.
export function view(s, id, online = []) {
  const seat = (pid) => s.players.findIndex((p) => p.id === pid);
  const out = {
    code: s.code, phase: s.phase, seq: s.seq, games: s.games,
    you: seat(id), host: seat(s.host),
    players: s.players.map((p) => ({ name: p.name, spirit: p.spirit, online: online.includes(p.id) })),
    game: null, legal: [], returnNeed: 0, log: [], last: null,
  };
  if (!s.game) return out;
  const g = getPlayerView(s.game, s.game.order.includes(id) ? id : null);
  const visible = new Set([...Object.values(g.market).flat().filter(Boolean)]);
  for (const p of g.players) {
    p.purchased.forEach((c) => visible.add(c));
    if (p.id === id) p.reserved.forEach((c) => visible.add(c));
  }
  const events = s.log.map((e) => ({ ...e, by: seat(e.by) }));
  for (const e of events) if (e.cardId) visible.add(e.cardId);
  const nobles = new Set([...g.nobles, ...g.players.flatMap((p) => p.nobles)]);
  out.game = {
    phase: g.phase, turn: g.turn, finalRound: g.finalRound,
    current: g.currentPlayer ? seat(g.currentPlayer) : -1,
    order: g.order.map(seat), bank: g.bank, decks: g.decks, market: g.market, nobles: g.nobles,
    players: g.players.map((p) => ({ seat: seat(p.id), tokens: p.tokens, purchased: p.purchased, reserved: p.reserved, nobles: p.nobles, score: p.score })),
    cards: Object.fromEntries([...visible].map((c) => [c, g.cardDefinitions[c]])),
    nobleDefs: Object.fromEntries([...nobles].map((n) => [n, g.nobleDefinitions[n]])),
    result: g.result && {
      winners: g.result.winners.map(seat),
      standings: g.result.standings.map((r) => ({ seat: seat(r.id), points: r.points, developments: r.developments })),
    },
  };
  out.log = events;
  out.last = s.last && { ...s.last, by: seat(s.last.by) };
  if (s.phase === 'play' && s.game.currentPlayer === id) {
    if (s.game.phase === 'returnTokens') {
      const me = s.game.players.find((p) => p.id === id);
      out.returnNeed = Object.values(me.tokens).reduce((a, b) => a + b, 0) - 10;
    } else out.legal = getLegalActions(s.game, id);
  }
  return out;
}

// Bots judge the position after each legal move from their own seat: points first, then owned bonuses, then how far
// their gems go toward the best card on offer or in reserve. Hard plays the best of those; Normal adds noise.
function worth(g, id) {
  const p = g.players.find((q) => q.id === id), b = bonuses(g, id);
  const gems = (c) => p.tokens[c] ?? 0, held = Object.values(p.tokens).reduce((t, n) => t + n, 0);
  let aim = 0;
  for (const cardId of [...[1, 2, 3].flatMap((t) => g.market[t]), ...p.reserved].filter(Boolean)) {
    const card = g.cardDefinitions[cardId];
    let short = 0, need = 0;
    for (const c of COLORS) { const due = Math.max(0, (card.cost[c] ?? 0) - b[c]); need += due; short += Math.max(0, due - gems(c)); }
    short = Math.max(0, short - gems('gold'));
    aim = Math.max(aim, (card.points + 1.5) * (1 - short / Math.max(1, need)) * (p.reserved.includes(cardId) ? 1.2 : 1));
  }
  const toward = g.nobles.reduce((t, nid) => t + COLORS.reduce((u, c) => u + Math.min(b[c], g.nobleDefinitions[nid].requirement[c] ?? 0), 0), 0);
  return 30 * points(g, id) + 7 * p.purchased.length + 1.2 * toward + 8 * aim + 0.2 * held - 4 * p.reserved.length;
}
export function botMoves(s, id, level, rng = Math.random) {
  if (s.phase !== 'play' || s.game.currentPlayer !== id) return [];
  const moves = getLegalActions(s.game, id);
  const value = (a) => { try { return worth(applyAction(s.game, id, a), id); } catch { return -Infinity; } };
  return ranked(moves, value, level, rng, 0.08).map((action) => ({ type: 'move', action }));
}

// Lobby settings from the hub (shared/party/README.md): each seat's spirit pick wins over seat order, and bots take what is left.
export function configure(s, o, roster = []) {
  const picks = new Map(roster.map((r) => [r.p, r.c?.spirit]));
  const free = SEAT_SPIRITS.filter((c) => ![...picks.values()].includes(c));
  for (const p of s.players) p.spirit = SEAT_SPIRITS.includes(picks.get(p.id)) ? picks.get(p.id) : free.shift();
}

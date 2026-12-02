// Bots for The Great Dalmuti. A bot only reads its own hand and what every player can see (table, card counts,
// seats). Every decision is a scored list of legal options; the level decides how often a worse one is taken.
import { JESTER, legalPlays, seatOf, waitingOn, autoMove } from "./engine.js";

export const ERR_RATE = { normal: 0.22, hard: 0.03 };

const strength = (r) => (r === JESTER ? 15 : 13 - r);
// Passing while a set can be topped lost badly in self-play, so it only wins when every top costs a fortune.
const JESTER_COST = 9, PASS = -12, CW = 0.45, SP = 1.5;

// Sorted best first; a mistake is the runner-up or any other legal option, never an illegal one.
function choose(options, level, rng) {
  const sorted = [...options].sort((a, b) => b.score - a.score);
  if (sorted.length > 1 && rng() < (ERR_RATE[level] ?? ERR_RATE.normal)) {
    const rest = sorted.slice(1);
    return (rng() < 0.5 ? rest[0] : rest[Math.floor(rng() * rest.length)]).action;
  }
  return sorted[0].action;
}

const handCount = (hand, r) => hand.reduce((k, c) => k + (c === r ? 1 : 0), 0);

function playScore(s, hand, p) {
  const n = p.natural + p.jesters;
  if (n === hand.length) return 1000;
  const cost = p.natural * strength(p.rank) + p.jesters * JESTER_COST;
  const split = p.natural > 0 && p.natural < handCount(hand, p.rank) ? SP : 0;
  let score = 2 * n - CW * cost - split;
  if (s.table) {
    const me = s.players.find((q) => s.hands[q.id] === hand);
    const threat = s.players.some((q) => q !== me && s.hands[q.id].length > 0 && s.hands[q.id].length <= 2);
    if (hand.length <= 4 || threat) score += 4;
  }
  return score;
}

function playOptions(s, id) {
  const hand = s.hands[id];
  const opts = legalPlays(hand, s.table).map((p) => ({
    action: { type: "play", rank: p.rank, natural: p.natural, jesters: p.jesters },
    score: playScore(s, hand, p),
  }));
  if (s.table) opts.push({ action: { type: "pass" }, score: PASS });
  return opts;
}

// Every distinct set of `k` ranks the hand can give, scored by how little strength it parts with.
function taxOptions(hand, k) {
  const out = [], seen = new Set();
  const walk = (from, picked) => {
    if (picked.length === k) {
      const key = picked.join();
      if (!seen.has(key)) { seen.add(key); out.push({ action: { type: "tax", cards: [...picked] }, score: -picked.reduce((a, c) => a + strength(c), 0) }); }
      return;
    }
    for (let i = from; i < hand.length; i++) { if (i > from && hand[i] === hand[i - 1]) continue; walk(i + 1, [...picked, hand[i]]); }
  };
  walk(0, []);
  return out;
}

function exchangeOptions(s, seat, hand) {
  const n = s.players.length, opts = [{ action: { type: "exchange", target: null }, score: 0.5 }];
  for (const card of new Set(hand)) {
    for (let ti = 2; ti <= n - 3; ti++) {
      if (ti === seat) continue;
      opts.push({ action: { type: "exchange", target: ti, card }, score: 6 - strength(card) });
    }
  }
  return opts;
}

function revolutionOptions(s, seat) {
  const n = s.players.length;
  const call = seat === n - 1 ? 5 : seat === n - 2 ? 3 : seat <= 1 ? -3 : 0;
  return [{ action: { type: "revolution", call: true }, score: call }, { action: { type: "revolution", call: false }, score: 0.1 }];
}

// The seat of a bot the table is waiting on, or null.
export function botToMove(s) {
  for (const id of waitingOn(s)) {
    const seat = seatOf(s, id);
    if (seat >= 0 && s.players[seat].bot) return seat;
  }
  return null;
}

// The one action this bot takes now. Apply it with act(s, id, action) like any player's.
export function botMove(s, seat, rng = Math.random) {
  const p = s.players[seat], id = p.id, level = p.bot;
  switch (s.phase) {
    case "deal":
      if (s.placing) return { type: "place", index: choose(s.placing.options.map((i) => ({ action: i, score: i })), level, rng) };
      return { type: "deal" };
    case "revolution": return choose(revolutionOptions(s, seat), level, rng);
    case "tax": {
      const pair = s.tax.pairs.find((q) => q.from === id && !q.give);
      if (pair) return choose(taxOptions(s.hands[id], pair.n), level, rng);
      return choose(exchangeOptions(s, seat, s.hands[id]), level, rng);
    }
    case "play": return choose(playOptions(s, id), level, rng);
    default: return null;
  }
}

// The room's bot loop (shared/party/bots.js) asks each bot seat for its moves, best first. The away player's
// automatic move is the fallback, so a refused choice never holds the table.
export function botMoves(s, id, level, rng = Math.random) {
  const seat = seatOf(s, id);
  if (seat < 0 || !s.players[seat].bot || !waitingOn(s).includes(id)) return [];
  const moves = [];
  for (const pick of [() => botMove(s, seat, rng), () => autoMove(s, id)]) { try { const a = pick(); if (a) moves.push(a); } catch {} }
  return moves;
}

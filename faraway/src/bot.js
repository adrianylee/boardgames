// Faraway bots. A bot sees only what a seated player sees (its own hand and offer, every tableau, the market) and
// answers through the same `act` path as humans, so it cannot play an illegal move.
import { score, rank, pending, canClaim, units, count } from "./engine.js";

export const ERR = { normal: 0.22, hard: 0.03 };
const LEVELS = Object.keys(ERR);
export const isLevel = (l) => LEVELS.includes(l);

const perms = (xs) => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((r) => [x, ...r])));
const triples = (xs) => xs.flatMap((x, i) => xs.slice(i + 1).flatMap((y, j) => xs.slice(i + j + 2).map((z) => [x, y, z])));
const total = (played, sanct, under) => score({ played, sanct, under }).total;
// Best final total if these Regions were played next in the best order.
const reach = (p, hand, sanct = p.sanct, under = p.under, played = p.played) => Math.max(...perms(hand).map((order) => total([...played, ...order], sanct, under)));

export function botToMove(s) {
  const bot = (p) => p.bot;
  if (s.phase === "keep") return s.players.findIndex((p) => bot(p) && !p.kept);
  if (s.phase === "choose") return s.players.findIndex((p) => bot(p) && !p.choice);
  if (s.phase === "draft") { const i = s.order[s.turn]; return bot(s.players[i]) && pending(s, s.players[i]) ? i : -1; }
  return -1;
}

function options(s, p) {
  if (s.phase === "keep") return triples(p.hand).map((cards) => ({ a: { type: "keep", cards }, v: reach(p, cards) }));
  if (s.phase === "choose") {
    const prev = p.played.at(-1);
    return p.hand.map((card) => {
      const rest = p.hand.filter((c) => c !== card), played = [...p.played, card];
      const found = prev != null && rank(card) > rank(prev) ? Math.min(1 + count("clue", units({ played, sanct: p.sanct, under: p.under })), s.sdeck.length) : 0;
      return { a: { type: "choose", card }, v: reach(p, rest, p.sanct, p.under, played) + (found ? 2.5 + found : 0) + (70 - rank(card)) * 0.04 };
    });
  }
  const kind = pending(s, p);
  if (kind === "region") return s.market.map((card) => ({ a: { type: "take", card }, v: reach(p, [...p.hand, card]) }));
  if (kind === "sanct") return p.offer.map((card) => ({ a: { type: "sanct", card }, v: 0.5 * total(p.played, [...p.sanct, card], p.under) + 0.5 * reach(p, p.hand, [...p.sanct, card]) }));
  const at = p.played.length - 1;
  return [null, ...s.spirits.filter((sp) => canClaim(s, p, sp))].map((card) => ({ a: { type: "spirit", card }, v: reach(p, p.hand, p.sanct, card ? { ...p.under, [at]: card } : p.under) }));
}

// Always legal: a mistake is just another entry of the legal list.
export function botMove(s, seat, rng = Math.random) {
  const p = s.players[seat], opts = options(s, p).sort((x, y) => y.v - x.v);
  if (opts.length > 1 && rng() < (ERR[p.bot] ?? ERR.normal)) return opts[1 + Math.floor(rng() * (opts.length - 1))].a;
  return opts[0].a;
}

// The room's bot loop (shared/party/bots.js) asks each bot seat for its moves, best first.
export function botMoves(s, id, level, rng = Math.random) {
  const seat = s.players.findIndex((p) => p.id === id), p = s.players[seat];
  if (!p?.bot) return [];
  const due = s.phase === "keep" ? !p.kept : s.phase === "choose" ? !p.choice : s.phase === "draft" && s.order[s.turn] === seat && !!pending(s, p);
  return due ? [botMove(s, seat, rng)] : [];
}

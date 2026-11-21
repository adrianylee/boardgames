// Bot brain. It only ever returns an action for engine.act, so bots play by exactly the rules people do.
import { ROWS, offers, targets, place, pieceKey, canDiscard, requirement, rowComplete, lotValue, lotOwner } from "../public/rules.js";

// A row's worth to each seat if the game ended about now: full marks once complete, sliding to full negative
// for a row that is barely begun.
function outlook(b, seats) {
  const out = Array(seats).fill(0);
  for (let r = 0; r < ROWS; r++) {
    const row = b.rows[r], req = requirement(row);
    const progress = (Math.min(row.lots.length, req) + row.lots.filter((l) => l.roof).length) / (2 * req);
    const f = (rowComplete(row) ? 1 : 2 * progress - 1) * (b.mayor === r ? 2 : 1);
    for (const l of row.lots) { const o = lotOwner(b, l); if (o != null && o < seats) out[o] += f * lotValue(l); }
  }
  return out;
}
function standing(b, seat, seats) {
  const tot = outlook(b, seats), certs = b.certs.filter((o) => o === seat).length;
  return tot[seat] + certs * 1.2 - 0.35 * Math.max(...tot.filter((_, i) => i !== seat));
}
// The best spot for `piece` and how much it moves `seat`'s standing. `target` is null when discarding is best.
function appraise(b, piece, seat, seats) {
  const base = standing(b, seat, seats), p = piece.k === "roof" && !piece.v ? { ...piece, v: 3.5, n: -1 } : piece;
  let best = canDiscard(p) ? { value: 0, target: null } : { value: -Infinity, target: null };
  for (const t of targets(b, p)) {
    const c = structuredClone(b);
    place(c, p, t, seat);
    const value = standing(c, seat, seats) - base;
    if (value > best.value) best = { value, target: t };
  }
  return best.value === -Infinity ? { value: 0, target: null } : best;
}

export function botAction(s, seat, rng) {
  const b = s.board, n = s.players.length, me = s.players[seat];
  if (s.stage === "choose") {
    if (!s.stashed && me.cash >= 5 && rng() < 0.3) return { type: "stash" };
    let best = null, top = -Infinity;
    for (const o of offers(b)) {
      const a = appraise(b, o, seat, n), idle = canDiscard(o) && !a.target ? 3 : 0;
      const v = a.value - idle + rng() * 2.5;
      if (v > top) { top = v; best = o; }
    }
    return { type: "pick", key: pieceKey(best) };
  }
  const piece = s.auction.piece, worth = appraise(b, piece, seat, n);
  if (s.stage === "bid") {
    const high = s.auction.high?.amount ?? 0, cap = Math.floor(Math.min(me.cash, worth.value * (0.6 + rng() * 0.35)));
    return cap > high ? { type: "bid", amount: Math.min(cap, high + 1 + (rng() < 0.35 ? 1 : 0)) } : { type: "pass" };
  }
  if (s.stage === "decide") {
    const cost = s.auction.high.amount;
    return { type: me.cash >= cost && worth.value > cost * 1.4 + 1 ? "keep" : "sell" };
  }
  return worth.target ? { type: "place", target: worth.target } : { type: "discard" };
}

// Love Letter bots. They see only their own hand, public discards and their own Priest/Baron peeks,
// and every candidate is checked through the same `act` that humans use before it can be chosen.
import { CARDS, act } from "./engine.js";

export const ERR = { normal: 0.22, hard: 0.03 };
// How much a card is worth to keep in hand (the Princess must never be thrown away).
const KEEP = [1, 3, 5, 8, 9, 7, 10, 11, 12, 30];
const TARGETS = new Set([1, 2, 3, 5, 7]);

export function botToMove(s) {
  if (s.phase !== "play") return null;
  const seat = s.pending?.by ?? s.turn;
  return s.players[seat]?.bot ? seat : null;
}

const legal = (s, id, a) => { try { act(structuredClone(s), id, a); return true; } catch { return false; } };

// Copies of each card the bot cannot account for: everything not in its hand, a discard pile or face up.
function unseen(s, me) {
  const u = Object.keys(CARDS).map((v) => CARDS[v].count);
  for (const c of me.hand) u[c]--;
  for (const x of s.court ?? []) u[x.c]--;
  return u.map((n) => Math.max(0, n));
}

// A card the bot is certain a player still holds, from its own Priest or Baron and nothing changed since.
function known(s, me, t) {
  const pk = me.peek;
  if (!pk || pk.of !== t || s.players[t].out || s.players[t].hand.length !== 1) return null;
  if (s.events.length && s.events[0].seq > pk.seq + 1) return null;
  for (const e of s.events) {
    if (e.seq <= pk.seq) continue;
    if ((e.t === "play" && e.by === t) || (e.t === "prince" && e.who === t) || (e.t === "king" && (e.by === t || e.who === t))) return null;
  }
  return pk.card;
}

const dist = (s, me, u, t) => { const k = known(s, me, t); if (k != null) return Object.assign(Array(10).fill(0), { [k]: 1 }); const T = u.reduce((a, b) => a + b, 0) || 1; return u.map((n) => n / T); };

function scorePlay(s, seat, a, u) {
  const me = s.players[seat], card = me.hand[a.index], kept = me.hand[1 - a.index], t = a.target;
  const d = t == null ? null : dist(s, me, u, t), tokens = t == null ? 0 : s.players[t].tokens * 0.5;
  const keep = KEEP[kept];
  switch (card) {
    case 0: return 11 + keep;
    case 1: return (d ? 90 * d[a.guess] + 6 + tokens : 4) + keep;
    case 2: return 14 + keep + (d ? 0 : -8);
    case 3: {
      if (!d) return 2 + keep;
      let win = 0, lose = 0;
      d.forEach((p, c) => { if (c < kept) win += p; else if (c > kept) lose += p; });
      return 60 * (win - 1.2 * lose) + 6 + keep;
    }
    case 4: return 16 + (kept >= 7 ? 8 : 0) + keep;
    case 5: {
      if (t === seat) {
        if (kept === 9) return -1000;
        const T = u.reduce((x, y) => x + y, 0) || 1, avg = u.reduce((x, n, c) => x + (n * KEEP[c]) / T, 0);
        return 10 + avg - keep + (kept === 0 ? 6 : 0);
      }
      const k = known(s, me, t);
      return 14 + 90 * d[9] + (k != null && k !== 9 ? 3 * KEEP[k] : 0) + keep + tokens;
    }
    case 6: return 18 + keep + 8;
    case 7: { if (!d) return 2 + keep; const e = d.reduce((x, p, c) => x + p * c, 0); return 4 * (e - kept) + 8 + keep; }
    case 8: return 12 + keep;
    case 9: return -1000;
  }
  return 0;
}

function candidates(s, seat) {
  const me = s.players[seat], out = [];
  if (s.pending) {
    me.hand.forEach((c, keep) => { const a = { type: "chancellor", keep }; if (legal(s, me.id, a)) out.push({ a, score: KEEP[c] }); });
    return out;
  }
  const u = unseen(s, me);
  me.hand.forEach((card, index) => {
    const targets = TARGETS.has(card) ? [null, ...s.players.map((_, i) => i)] : [null];
    for (const target of targets) {
      const probe = { type: "play", index, target, guess: card === 1 ? 0 : undefined };
      if (!legal(s, me.id, probe)) continue;
      for (const guess of card === 1 && target != null ? [0, 2, 3, 4, 5, 6, 7, 8, 9] : [undefined]) {
        const a = { type: "play", index, target, guess };
        if (a.target == null) delete a.target; if (a.guess === undefined) delete a.guess;
        out.push({ a, score: scorePlay(s, seat, { index, target, guess }, u) });
      }
    }
  });
  return out;
}

export function botMove(s, seat, rng = Math.random) {
  const me = s.players[seat], opts = candidates(s, seat).sort((x, y) => y.score - x.score);
  if (!opts.length) throw Error("Bot has no legal move.");
  if (rng() < (ERR[me.bot] ?? ERR.normal)) {
    const pool = opts.slice(1).filter((o) => o.score > -500);
    if (pool.length) return (rng() < 0.4 ? pool[0] : pool[Math.floor(rng() * pool.length)]).a;
  }
  return opts[0].a;
}

// The room's bot loop (shared/party/bots.js) asks each bot seat for its moves, best first.
export function botMoves(s, id, level, rng = Math.random) {
  const seat = botToMove(s);
  if (seat === null || s.players[seat].id !== id) return [];
  try { return [botMove(s, seat, rng)]; } catch { return []; }
}

// Castle Combo bots. A bot decides from view(s, its id) only, so it sees exactly what its player would:
// both displays, every castle on the table, deck sizes, never the deck order. It returns one action
// for the caller to run through act(), the same path a human move takes.
import { view, legalCells, scoreTableau, countOf, CARDS_EACH } from "./engine.js";

export const ERR_RATE = { normal: 0.22, hard: 0.03 };
const GOLD_W = 0.5, KEY_W = 0.3, GIFT_W = 0.3;
const other = (loc) => (loc === "castle" ? "village" : "castle");
const isPurse = (card) => card.score.k === "purse";
const purses = (t) => t.filter((e) => !e.faceDown && isPurse(e.card));
const room = (e) => e.card.score.cap - e.gold;

export const botToMove = (s) => s.phase === "play" && !!s.players[s.turn]?.bot;

// End-of-game score if the game stopped now: leftover gold goes onto purses, best purse first, as in finish().
function projected(t, gold, keys) {
  for (const e of purses(t).sort((a, b) => b.card.score.n - a.card.score.n)) { const put = Math.min(room(e), gold); e.gold += put; gold -= put; }
  return scoreTableau(t, keys).total;
}

// Points a scoring card can still pick up from cards not yet placed.
function potential(card, e, t, left) {
  const sc = card.score;
  if (!left) return 0;
  if (sc.k === "per" && !["missing", "empty"].includes(sc.per.t)) {
    const scope = { all: () => true, row: (x) => x.r === e.r, col: (x) => x.c === e.c, line: (x) => x.r === e.r || x.c === e.c }[sc.scope];
    const cap = { all: 9, row: 3, col: 3, line: 5 }[sc.scope];
    return sc.n * Math.min(left, cap - t.filter(scope).length) * 0.3;
  }
  if (sc.k === "set" || sc.k === "group") return sc.n * 0.6 * Math.min(left, 8) / 8;
  return 0;
}

// Resources the card's effects hand over right away, mirroring engine EFFECT. Purse gold is stored on `t`.
function gains(v, effects, t, keys, nb, discardGain) {
  let gold = 0, k = 0, gift = 0;
  const opps = v.players.length - 1;
  for (const ef of effects) {
    if (ef.k === "gain") { gold += ef.gold; k += ef.keys; }
    else if (ef.k === "all") { gold += ef.gold; k += ef.keys; gift += (ef.gold + ef.keys) * opps; }
    else if (ef.k === "opp") gift += (ef.gold + ef.keys) * opps;
    else if (ef.k === "per") {
      const from = ef.from === "neighbor" ? v.players[nb] : null;
      const n = ef.n * (from ? countOf(ef.per, from.tableau, from.keys) : countOf(ef.per, t, keys));
      if (ef.res === "gold") gold += n; else k += n;
    } else if (ef.k === "purses") for (const e of purses(t)) e.gold += Math.min(ef.n, room(e));
    else if (ef.k === "fill") for (const e of purses(t).filter((e) => room(e) > 0).sort((a, b) => b.card.score.n * room(b) - a.card.score.n * room(a)).slice(0, ef.count)) e.gold += room(e);
    else if (ef.k === "discard") gold += discardGain;
  }
  return { gold, keys: k, gift };
}

// Every legal buy at `loc`, valued for a player holding `keys` keys. Each entry is { a, value }.
function buys(v, loc, keys) {
  const me = v.players[v.you], left = CARDS_EACH - me.tableau.length - 1, n = v.players.length;
  const nbs = [...new Set([(v.you + 1) % n, (v.you + n - 1) % n])];
  const out = [];
  v.display[loc].forEach((card, slot) => {
    const cost = v.prices[loc][slot];
    const variants = [{ faceDown: true, effects: [] }];
    if (cost <= me.gold) {
      variants.push({ effects: card.ability });
      if (card.alt) variants.push({ alt: true, effects: card.alt });
    }
    for (const cell of legalCells(me.tableau)) for (const vr of variants) {
      const needsNb = vr.effects.some((ef) => ef.k === "per" && ef.from === "neighbor");
      const dEf = vr.effects.find((ef) => ef.k === "discard");
      // The discard index counts the display after the bought card has left it.
      const rest = dEf ? v.display[dEf.loc].filter((_, i) => !(dEf.loc === loc && i === slot)) : [];
      const discard = rest.length ? rest.reduce((b, c, i) => (c.cost > rest[b].cost ? i : b), 0) : null;
      for (const nb of needsNb ? nbs : [null]) {
        const t = me.tableau.map((e) => ({ ...e }));
        const e = { card, faceDown: !!vr.faceDown, r: cell.r, c: cell.c, gold: 0 };
        t.push(e);
        const g = vr.faceDown ? { gold: 6, keys: 2, gift: 0 } : gains(v, vr.effects, t, keys, nb, discard == null ? 0 : rest[discard].cost);
        const gold = me.gold - (vr.faceDown ? 0 : cost) + g.gold, k = keys + g.keys, f = Math.min(left, 8) / 8;
        const value = projected(t, gold, k) + f * (GOLD_W * gold + KEY_W * k) - GIFT_W * g.gift + (vr.faceDown ? 0 : potential(card, e, t, left));
        const a = { type: "buy", slot, faceDown: !!vr.faceDown, r: cell.r, c: cell.c };
        if (vr.alt) a.alt = true;
        if (nb != null) a.neighbor = nb;
        if (discard != null) a.discard = discard;
        out.push({ a, value });
      }
    }
  });
  return out;
}

const best = (opts) => opts.reduce((m, o) => (o.value > m ? o.value : m), -Infinity);

// Candidate actions for this step of the turn, best first.
function options(v) {
  const me = v.players[v.you], loc = v.messenger;
  const out = buys(v, loc, me.keys);
  if (!v.keyUsed && me.keys > 0) {
    const open = v.closed[other(loc)] ? [loc] : [loc, other(loc)];
    const after = Object.fromEntries(open.map((l) => [l, buys(v, l, me.keys - 1)]));
    if (after[other(loc)]) out.push({ a: { type: "key", mode: "move" }, value: best(after[other(loc)]) });
    // Fresh cards are unknown: guess they are as good as an average visible card.
    const seen = open.flatMap((l) => v.display[l].map((_, slot) => best(after[l].filter((o) => o.a.slot === slot))));
    const fallback = best(after[loc].filter((o) => o.a.faceDown));
    out.push({ a: { type: "key", mode: "refresh" }, value: Math.max(fallback, seen.reduce((x, y) => x + y, 0) / seen.length) });
  }
  return out.sort((x, y) => y.value - x.value);
}

export function botMove(s, seat, rng = Math.random) {
  const p = s.players[seat];
  const opts = options(view(s, p.id));
  if (opts.length > 1 && rng() < (ERR_RATE[p.bot] ?? ERR_RATE.normal)) {
    if (p.bot === "hard" || rng() < 0.5) return opts[1].a;
    return opts[1 + Math.floor(rng() * (opts.length - 1))].a;
  }
  return opts[0].a;
}

// The room's bot loop (shared/party/bots.js) asks each bot seat for its moves, best first.
export function botMoves(s, id, level, rng = Math.random) {
  return botToMove(s) && s.players[s.turn].id === id ? [botMove(s, s.turn, rng)] : [];
}

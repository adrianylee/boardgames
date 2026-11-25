// Voidwake bots: one legal action at a time. Candidates are tried on a copy of the room and the first that works is
// returned, so the bot never sends an illegal move. `quiet` is used for away humans: the smallest legal move.
import { act } from "./engine.js";
import { COUNCIL, cardNum, cardSuit, controller, allShips, freshShips, freeSlots, shipsOf, openSlots, icons, captiveCount } from "./state.js";
import { PIPS, AMBITIONS, RESOURCES } from "./data.js";
import { actor, leadSuit, leadNumber, declareOptions, diceLimits, raidOptions, pipActions } from "./game.js";

function works(s, p, a) {
  try { const c = structuredClone(s); act(c, s.players[p].id, a); return true; } catch { return false; }
}
const first = (s, p, list) => list.find((a) => works(s, p, a)) ?? null;

export function botMove(s, g, p, quiet = false) {
  if (actor(g) !== p) return null;
  if (g.phase === "draft") {
    const d = g.draft, P = g.players[p];
    const list = [...(!P.leader ? d.leaders : []), ...(!P.legacies.length ? d.legacies : [])].map((card) => ({ type: "pick", card }));
    return first(s, p, list);
  }
  const top = g.stack[g.stack.length - 1];
  if (top) return first(s, p, decisionMoves(s, g, p, top, quiet));
  const T = g.turn;
  if (T.stage === "play") return first(s, p, playMoves(g, p, quiet));
  if (T.stage === "act") {
    if (!quiet) { const m = first(s, p, actMoves(g, p)); if (m) return m; }
    return { type: "end" };
  }
  return null;
}

function ambitionStanding(g, p, amb) {
  const count = (q) => {
    const P = g.players[q];
    switch (amb) {
      case "magnate": return icons(g, q, "alloy") + icons(g, q, "fuel");
      case "despot": return captiveCount(P);
      case "conqueror": return P.trophies.length;
      case "curator": return icons(g, q, "artifact");
      case "seer": return icons(g, q, "psi");
    }
    return 0;
  };
  const mine = count(p);
  return mine > 0 && g.players.every((_, q) => q === p || count(q) < mine);
}

function playMoves(g, p, quiet) {
  const P = g.players[p], T = g.turn;
  const byNum = [...P.hand].sort((a, b) => cardNum(a) - cardNum(b));
  const pips = (c) => PIPS[cardSuit(c)][cardNum(c)];
  if (T.lead) {
    if (quiet) return [{ type: "play", card: byNum[0] }];
    const best = [...P.hand].sort((a, b) => pips(b) - pips(a));
    const out = [];
    for (const c of best) {
      const opts = declareOptions(g, p, c, "lead").filter((amb) => ambitionStanding(g, p, amb));
      if (opts.length) out.push({ type: "play", card: c, declare: opts[0] });
    }
    out.push(...best.map((card) => ({ type: "play", card })));
    return out;
  }
  const out = [];
  if (!quiet) {
    const sur = byNum.filter((c) => cardSuit(c) === leadSuit(g) && cardNum(c) > leadNumber(g));
    out.push(...sur.map((card) => ({ type: "play", card, mode: "surpass" })));
    out.push(...byNum.filter((c) => cardSuit(c) !== leadSuit(g)).map((card) => ({ type: "play", card, mode: "pivot" })));
  }
  out.push(...byNum.map((card) => ({ type: "play", card, mode: "copy" })));
  return out;
}

function actMoves(g, p) {
  const T = g.turn, P = g.players[p], out = [];
  const systems = Object.keys(g.map);
  const can = new Set(pipActions(g));
  const pip = (a) => ({ type: "act", src: "pip", ...a });
  if (T.pips <= 0) return [];
  // Secure what we're winning, battle where we're stronger, build, tax, move, influence, repair.
  if (can.has("secure")) g.council.forEach((c, i) => { if ((c.envoys[p] ?? 0) > 0) out.push(pip({ action: "secure", slot: i })); });
  if (can.has("battle")) for (const sys of systems) {
    if (freshShips(g, sys, p) < 2) continue;
    for (let q = 0; q < g.n; q++) {
      if (q === p) continue;
      const theirs = allShips(g, sys, q), bld = g.board[sys].buildings.filter((b) => b.p === q).length;
      if ((theirs || bld) && freshShips(g, sys, p) > theirs) out.push(pip({ action: "battle", sys, defender: q }));
    }
  }
  if (can.has("build")) {
    for (const sys of systems) if (allShips(g, sys, p) && freeSlots(g, sys) > 0 && controller(g, sys) === p) out.push(pip({ action: "build", kind: P.cityBoard.some(Boolean) ? "city" : "starport", sys }));
    for (const sys of systems) if (g.board[sys].buildings.some((b) => b.p === p && b.kind === "starport")) out.push(pip({ action: "build", kind: "ship", sys }));
  }
  if (can.has("tax")) for (const sys of systems) for (const b of g.board[sys].buildings) if (b.kind === "city") out.push(pip({ action: "tax", sys, building: b.id }));
  if (can.has("move")) {
    for (const sys of systems) {
      const [f] = shipsOf(g, sys, p);
      if (f < 2) continue;
      for (const to of g.map[sys].adj) {
        if (g.map[to].kind === "planet" && freeSlots(g, to) > 0 && !allShips(g, to, p)) out.push(pip({ action: "move", from: sys, groups: [{ path: [to], fresh: Math.ceil(f / 2), damaged: 0 }] }));
      }
    }
    for (const sys of systems) {
      const [f] = shipsOf(g, sys, p);
      if (f >= 3) for (const to of g.map[sys].adj) out.push(pip({ action: "move", from: sys, groups: [{ path: [to], fresh: f - 2, damaged: 0 }] }));
    }
  }
  if (can.has("influence") && P.envoys > 0) {
    const ranked = g.council.map((c, i) => ({ i, need: Math.max(0, ...Object.entries(c.envoys).filter(([q]) => +q !== p).map(([, k]) => k)) - (c.envoys[p] ?? 0) })).sort((a, b) => a.need - b.need);
    out.push(...ranked.map((r) => pip({ action: "influence", slot: r.i })));
  }
  if (can.has("repair")) for (const sys of systems) {
    if (shipsOf(g, sys, p)[1]) out.push(pip({ action: "repair", sys }));
    for (const b of g.board[sys].buildings) if (b.p === p && !b.fresh) out.push(pip({ action: "repair", sys, building: b.id }));
  }
  return out;
}

function decisionMoves(s, g, p, d, quiet) {
  const C = (x) => ({ type: "choose", ...x });
  switch (d.kind) {
    case "overflow": return [C({})];
    case "mulligan": return [C({ redraw: false })];
    case "learned": return [C({ keep: d.offer.slice(0, 2) })];
    case "generous": return [C({})];
    case "gain-any": return RESOURCES.map((res) => C({ res }));
    case "bold": return [C({ slots: g.council.map((_, i) => i) }), C({ slots: [] })];
    case "far-listen": return [C({ target: null })];
    case "rescue": return Object.keys(g.map).filter((k) => g.map[k].kind === "gate").map((sys) => C({ sys }));
    case "ransack": return [...g.council.map((_, i) => C({ slot: i })), C({ slot: null })];
    case "cherished": return [C({ slot: quiet ? null : 0 }), C({ slot: null })];
    case "b-sensors": return [C({ moves: [] })];
    case "b-dice": {
      const L = diceLimits(g), n = L.total;
      const raid = Math.min(L.raid, quiet ? 0 : Math.floor(n / 3), 6);
      let as = Math.min(6, Math.ceil((n - raid) / 2)), sk = Math.min(6, n - raid - as);
      if (L.wary && as > sk) { as = Math.floor((n - raid) / 2); sk = Math.min(6, n - raid - as); }
      return [C({ assault: as, skirmish: sk, raid }), C({ assault: 0, skirmish: Math.min(6, n), raid: 0 }), C({ assault: 0, skirmish: 1, raid: 0 })];
    }
    case "b-reroll": return [C({ dice: [] })];
    case "b-assign": return [C({ own: "spread", enemy: "focus", building: "city" })];
    case "b-raid": { const o = raidOptions(g).sort((a, b) => b.cost - a.cost); return [...o.map((x) => C({ take: x.card ? { card: x.card } : { res: x.res } })), C({ take: null })]; }
    case "rising-tide": { const secs = [...new Set(Object.values(g.map).map((m) => m.sector))]; return secs.map((sector) => C({ sector })); }
    case "crowds-will": return [C({ ambition: null })];
    case "infamy-spreads": return [C({ res: null })];
    case "freedom-anthem": return [C({ building: null })];
    case "feud": return [C({ take: null })];
  }
  return [C({})];
}

// Test table: arranges a position in the plain-JSON state, then acts through `apply` and reads through `view`.
import { createGame, apply, view, boardView } from "../src/engine.js";

export const RES = ["brick", "lumber", "wool", "grain", "ore"];
const AUTO = {
  discard: (t, seat, v) => ({ type: "discard", cards: Object.entries(v.players[seat].hand).flatMap(([k, n]) => Array(n).fill(k)).slice(0, v.prompt.need[seat]) }),
  pick: (t, seat, v) => ({ type: "pick", cards: Array(v.prompt.need[seat]).fill("grain") }),
  robber: (t, seat, v) => { const piece = Object.keys(v.legal.robber)[0], h = v.legal.robber[piece][0]; return { type: "moveRobber", piece, hex: h.hex }; },
  stealAim: (t, seat, v) => ({ type: "stealAim", victim: v.legal.stealAim[0] }),
  stealPick: () => ({ type: "stealPick", slot: 0 }),
  pillage: (t, seat, v) => ({ type: "pillage", at: v.legal.pillage[0] }),
  defender: () => ({ type: "drawProgress", track: "science" }),
  progressDiscard: (t, seat, v) => ({ type: "discardProgress", card: v.players[seat].progress[0] }),
  displaced: (t, seat, v) => ({ type: "placeKnight", to: v.legal.placeKnight[0] }),
  special: () => ({ type: "pass" }),
};

export class Table {
  constructor(n = 3, opts = {}, seed = 1) {
    this.s = createGame({ players: Array.from({ length: n }, (_, i) => ({ id: "id" + i, name: "P" + i, color: "#" + i })), opts: { fixedBoard: true, ...opts }, seed });
    this.events = [];
    this.geo = boardView(this.s);
  }
  get current() { return this.s.current; }
  view(seat = this.s.current) { return view(this.s, "id" + seat); }
  do(seat, action) {
    const r = apply(this.s, "id" + seat, action);
    this.s = r.state;
    this.events = r.events;
    return r.events;
  }
  event(type) { return this.events.find((e) => e.type === type); }
  hand(seat) { return this.view(seat).players[seat].hand; }
  give(seat, cards) { for (const [k, n] of Object.entries(cards)) this.s.players[seat].hand[k] += n; return this; }
  clearHand(seat) { for (const k of Object.keys(this.s.players[seat].hand)) this.s.players[seat].hand[k] = 0; return this; }
  /** Plays the whole setup, each seat taking its first legal spot (which clusters pieces in the north-west). */
  setup() {
    while (this.s.phase === "setup") {
      const seat = this.view(-1).waiting[0], L = this.view(seat).legal;
      this.do(seat, L.settlement ? { type: "build", kind: "settlement", at: L.settlement[0] } : { type: "build", kind: "road", at: L.road[0] });
    }
    return this;
  }
  /**
   * Rolls for the current player, picking the outcome by searching seeds. `want(rollEvent)` selects it.
   * With no argument the roll is quiet: not a 7, no barbarian ship, nobody produces and nobody draws a progress card.
   */
  roll(want) {
    const quiet = (e, events) => e.total !== 7 && e.event !== "ship" && events.every((x) => x.type !== "progressDraw" && (x.type !== "produce" || (!x.gains.length && !x.gold.length)));
    for (const ok of want ? [want] : [quiet, (e) => e.total !== 7 && e.event !== "ship"]) {
      for (let seed = 1; seed < 3000; seed++) {
        const r = apply({ ...this.s, rng: seed }, "id" + this.s.current, { type: "roll" });
        if (ok(r.events.find((e) => e.type === "roll"), r.events)) { this.s = r.state; this.events = r.events; return r.events; }
      }
    }
    throw Error("no seed gives that roll");
  }
  /** Answers whatever prompts are waiting with the first legal answer. */
  clear() {
    for (let guard = 0; guard < 50; guard++) {
      const v = this.view(-1), fn = AUTO[v.phase];
      if (!fn) return this;
      const seat = v.waiting[0];
      this.do(seat, fn(this, seat, this.view(seat)));
    }
    throw Error("prompts never cleared");
  }
  /** Finishes the current turn with a quiet roll and brings the table to `seat`'s roll phase. */
  endTurn() {
    if (this.s.phase === "roll") { this.roll(); this.clear(); }
    this.do(this.s.current, { type: "endTurn" });
    return this.clear();
  }
  turnOf(seat) {
    for (let guard = 0; guard < 12 && (this.s.current !== seat || this.s.phase !== "roll"); guard++) this.endTurn();
    return this;
  }
  /** Brings the table to `seat`'s main phase with nothing produced worth worrying about. */
  mainOf(seat) { this.turnOf(seat); this.roll(); return this.clear(); }

  // ----- arranging the board -----
  building(v, owner, type = "settlement", extra = {}) { this.s.buildings[v] = { owner, type, wall: false, metropolis: null, ...extra }; return this; }
  line(edges, owner, kind = "road") { for (const e of edges) this.s.roads[e] = { owner, kind, turn: 0 }; return this; }
  knight(v, owner, level = 1, active = false) { this.s.knights[v] = { owner, level, active, activatedTurn: 0, promotedTurn: 0 }; return this; }
  wipe() { this.s.buildings = {}; this.s.roads = {}; this.s.knights = {}; return this; }
  other(e, v) { const ed = this.geo.edges[e]; return ed.a === v ? ed.b : ed.a; }
  /**
   * A simple path of `n` free edges matching `ok`, over vertices with no building on or next to them.
   * Returns { edges, vertices } with vertices[i] and vertices[i + 1] the ends of edges[i]. `from` fixes the first vertex.
   */
  chain(n, ok = (e) => e.land && !e.sea, avoid = new Set(), from = null) {
    const g = this.geo, clear = (v) => !avoid.has(v) && !this.s.buildings[v] && !this.s.knights[v] && g.vertices[v].nbrs.every((w) => !this.s.buildings[w]);
    const walk = (vs, es) => {
      if (es.length === n) return { edges: es, vertices: vs };
      const v = vs.at(-1);
      for (const e of g.vertices[v].edges) {
        const w = this.other(e, v);
        if (!ok(g.edges[e]) || this.s.roads[e] || vs.includes(w) || !clear(w)) continue;
        const found = walk([...vs, w], [...es, e]);
        if (found) return found;
      }
      return null;
    };
    for (const v of from == null ? g.vertices : [g.vertices[from]]) { if (!clear(v.id)) continue; const found = walk([v.id], []); if (found) return found; }
    throw Error("no free chain of " + n);
  }
  hexesOf(v) { return this.geo.vertices[v].hexes.map((h) => this.geo.hexes[h]); }
}

/** A finished setup with every piece removed: an empty board in seat 0's roll phase, turn 1. */
export function blank(n = 3, opts = {}, seed = 1) {
  const t = new Table(n, opts, seed).setup();
  t.wipe();
  for (let i = 0; i < n; i++) t.clearHand(i);
  t.s.current = 0;
  return t;
}

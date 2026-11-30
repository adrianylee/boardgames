// Targeted rule checks on hand-built positions.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, act, view } from "../src/engine.js";
import { DICE } from "../src/data.js";
import { controller, openSlots, cityBonus, makeMap } from "../src/state.js";

function room(n = 3, opts = { setup: "3-home" }) {
  const s = createRoom("RULE", "A", "a", 42);
  for (let i = 1; i < n; i++) act(s, s.players[0].id, { type: "addBot" });
  act(s, "a", { type: "opts", opts: { leaders: "off", legacies: "off", ...opts } });
  act(s, "a", { type: "start" });
  const g = s.game;
  if (g.stack.at(-1)?.kind === "mulligan") act(s, s.players[g.stack.at(-1).p].id, { type: "choose", redraw: false });
  return { s, g, id: (p) => s.players[p].id };
}
const clear = (g) => { for (const b of Object.values(g.board)) { b.ships = {}; b.buildings = []; } };

test("map: rifts and out-of-play paths", () => {
  const m = makeMap([2, 5]);
  assert.ok(!m["2a"] && !m["g2"]);
  assert.ok(m.g1.adj.includes("g3"), "gates either side of a covered sector touch");
  const full = makeMap([]);
  assert.ok(!full["1c"].adj.includes("2a"), "rift between 1 and 2");
  assert.ok(full["2c"].adj.includes("3a"), "2c touches 3a");
  assert.ok(full["5c"].adj.includes("6a"), "5c touches 6a");
});

// Across a sector line a move goes gate to gate, or planet to planet where no rift separates them.
test("moves cross a sector border only gate to gate or over a thin border", () => {
  const { s, g, id } = room(4, { setup: "4-mix-1" });
  const L = g.initiative, ring = [1, 2, 4, 5, 6];
  g.players[L].hand = ["transit-3"];
  act(s, id(L), { type: "play", card: "transit-3" });
  const legal = (a, b) => {
    const A = g.map[a], B = g.map[b];
    if (A.kind === "gate" && B.kind === "gate") { const d = Math.abs(ring.indexOf(A.sector) - ring.indexOf(B.sector)); return d === 1 || d === ring.length - 1; }
    if (A.sector !== B.sector) { const [p, q] = A.sector < B.sector ? [A, B] : [B, A]; return A.kind === "planet" && B.kind === "planet" && ((p.id === "5c" && q.id === "6a") || (p.id === "2c" && q.id === "3a")); }
    return A.kind === "gate" || B.kind === "gate" || Math.abs(A.index - B.index) === 1;
  };
  let crossings = 0;
  for (const from of Object.keys(g.map)) for (const to of Object.keys(g.map)) {
    if (from === to) continue;
    const c = structuredClone(s);
    for (const b of Object.values(c.game.board)) { b.ships = {}; b.buildings = []; }
    c.game.board[from].ships = { [L]: [1, 0] };
    const go = () => act(c, id(L), { type: "act", src: "pip", action: "move", from, groups: [{ path: [to], fresh: 1, damaged: 0 }] });
    if (legal(from, to)) { go(); assert.deepEqual(c.game.board[to].ships[L], [1, 0], `${from} to ${to}`); if (g.map[from].sector !== g.map[to].sector) crossings++; }
    else assert.throws(go, /adjacent/, `${from} to ${to} must be blocked`);
  }
  assert.equal(crossings, ring.length * 2 + 2, "each gate reaches the two gates beside it, and 5c and 6a touch");
});

// The faces printed on each die. A roll is reported as { type, face } and drawn from the shared DICE table.
const PRINTED = {
  skirmish: [["hit"], ["hit"], ["hit"], [], [], []],
  assault: [["hit", "hit"], ["hit", "hit", "self"], ["hit", "intercept"], ["hit", "self"], ["hit", "self"], []],
  raid: [["key", "key", "intercept"], ["self", "key"], ["bhit", "key"], ["bhit", "self"], ["bhit", "self"], ["intercept"]],
};
test("battle dice only ever show their printed faces", () => {
  const key = (f) => [...f].sort().join("+");
  const seen = { skirmish: new Set(), assault: new Set(), raid: new Set() };
  for (let seed = 1; seed <= 40; seed++) {
    const s = createRoom("DICE", "A", "a", seed);
    act(s, "a", { type: "addBot" }); act(s, "a", { type: "addBot" });
    act(s, "a", { type: "opts", opts: { leaders: "off", legacies: "off", setup: "3-home" } });
    act(s, "a", { type: "start" });
    const g = s.game, id = (p) => s.players[p].id;
    if (g.stack.at(-1)?.kind === "mulligan") act(s, id(g.stack.at(-1).p), { type: "choose", redraw: false });
    clear(g);
    const L = g.initiative, R = (L + 1) % 3;
    g.board["3b"].ships = { [L]: [15, 0], [R]: [3, 0] };
    g.board["3b"].buildings = [{ id: "c1", p: R, kind: "city", fresh: true }];
    g.players[L].hand = ["warfare-2"];
    act(s, id(L), { type: "play", card: "warfare-2" });
    act(s, id(L), { type: "act", src: "pip", action: "battle", sys: "3b", defender: R });
    act(s, id(L), { type: "choose", assault: 6, skirmish: 6, raid: 3 });
    const shown = view(s, id(L)).game;
    assert.equal(shown.lastRoll.rolls.length, 15);
    const tally = { hit: 0, self: 0, intercept: 0, bhit: 0, key: 0 };
    for (const r of shown.lastRoll.rolls) {
      const face = DICE[r.type][r.face];
      assert.ok(PRINTED[r.type].some((f) => key(f) === key(face)), `${r.type} die showed ${key(face) || "blank"}`);
      seen[r.type].add(key(face));
      for (const sym of PRINTED[r.type][r.face]) tally[sym]++;
    }
    assert.deepEqual(shown.battle.faces, tally, "the roll is resolved from the printed faces");
  }
  for (const type of Object.keys(PRINTED)) {
    assert.deepEqual(DICE[type].map(key), PRINTED[type].map(key), `${type} die`);
    assert.deepEqual([...seen[type]].sort(), [...new Set(PRINTED[type].map(key))].sort(), `every ${type} face turns up`);
  }
});

test("control needs strictly more fresh ships", () => {
  const { g } = room();
  clear(g);
  g.board["3b"].ships = { 0: [2, 3], 1: [2, 0] };
  assert.equal(controller(g, "3b"), null);
  g.board["3b"].ships[0] = [3, 0];
  assert.equal(controller(g, "3b"), 0);
});

test("resource slots and city bonuses open as cities leave the board", () => {
  const P = { cityBoard: [false, true, true, true, true] };
  assert.equal(openSlots(P), 3);
  P.cityBoard = [false, false, false, true, true];
  assert.equal(openSlots(P), 6);
  P.cityBoard = [false, false, false, false, true];
  assert.equal(cityBonus(P), 2);
  P.cityBoard = [false, false, false, false, false];
  assert.equal(cityBonus(P), 5);
});

test("surpass takes the initiative; declaring zeroes the lead card", () => {
  const { s, g, id } = room(3);
  const L = g.initiative, F1 = (L + 1) % 3, F2 = (L + 2) % 3;
  g.players[L].hand = ["industry-4", "warfare-2"];
  g.players[F1].hand = ["industry-2", "transit-3"];
  g.players[F2].hand = ["industry-5", "governance-6"];
  act(s, id(L), { type: "play", card: "industry-4", declare: "conqueror" });
  assert.equal(g.round.lead.zero, true);
  assert.equal(g.markers.filter((m) => m.at === "conqueror").length, 1);
  act(s, id(L), { type: "end" });
  act(s, id(F1), { type: "play", card: "industry-2", mode: "surpass" }); // 2 beats a zeroed lead
  act(s, id(F1), { type: "end" });
  act(s, id(F2), { type: "play", card: "industry-5", mode: "surpass" });
  act(s, id(F2), { type: "end" });
  assert.equal(g.initiative, F2, "highest surpass takes the initiative");
});

test("seizing beats surpassing", () => {
  const { s, g, id } = room(3);
  const L = g.initiative, F1 = (L + 1) % 3, F2 = (L + 2) % 3;
  g.players[L].hand = ["industry-4", "warfare-2"];
  g.players[F1].hand = ["transit-3", "transit-2", "governance-2"];
  g.players[F2].hand = ["industry-6", "governance-6"];
  act(s, id(L), { type: "play", card: "industry-4" }); act(s, id(L), { type: "end" });
  act(s, id(F1), { type: "play", card: "transit-3", mode: "copy", seize: "transit-2" }); act(s, id(F1), { type: "end" });
  act(s, id(F2), { type: "play", card: "industry-6", mode: "surpass" }); act(s, id(F2), { type: "end" });
  assert.equal(g.initiative, F1);
});

test("taxing a rival city you control captures an envoy", () => {
  const { s, g, id } = room(3);
  clear(g);
  const L = g.initiative, R = (L + 1) % 3;
  g.board["3b"].ships = { [L]: [2, 0] };
  g.board["3b"].buildings = [{ id: "c1", p: R, kind: "city", fresh: true }];
  g.players[L].hand = ["governance-3"];
  g.players[L].res = Array(6).fill(null);
  act(s, id(L), { type: "play", card: "governance-3" });
  const before = g.players[R].envoys;
  act(s, id(L), { type: "act", src: "pip", action: "tax", sys: "3b", building: "c1" });
  assert.equal(g.players[L].res[0], "fuel");
  assert.equal(g.players[R].envoys, before - 1);
  assert.equal(g.players[L].captives[R], 1);
  assert.throws(() => act(structuredClone(s), id(L), { type: "act", src: "pip", action: "tax", sys: "3b", building: "c1" }), /already taxed/);
});

test("slipstream runs through free gates and stops at a planet", () => {
  const { s, g, id } = room(3);
  clear(g);
  const L = g.initiative;
  g.board["3b"].ships = { [L]: [3, 0] };
  g.board["3b"].buildings = [{ id: "p1", p: L, kind: "starport", fresh: true }];
  g.players[L].hand = ["transit-3"];
  act(s, id(L), { type: "play", card: "transit-3" });
  const c = structuredClone(s);
  act(c, id(L), { type: "act", src: "pip", action: "move", from: "3b", groups: [{ path: ["g3", "g2", "2b"], fresh: 2, damaged: 0 }] });
  assert.deepEqual(c.game.board["2b"].ships[L], [2, 0]);
  // A gate someone else controls stops the slipstream.
  const R = (L + 1) % 3;
  s.game.board.g2.ships = { [R]: [1, 0] };
  assert.throws(() => act(s, id(L), { type: "act", src: "pip", action: "move", from: "3b", groups: [{ path: ["g3", "g2", "2b"], fresh: 2, damaged: 0 }] }), /far/);
});

test("scoring: tie for first gives second place; city bonus only when winning outright", () => {
  const { s, g, id } = room(3);
  g.markers[0].at = "conqueror";
  g.players.forEach((P) => { P.hand = []; P.renown = 0; });
  g.players[0].trophies = [{ owner: 1, kind: "ship" }, { owner: 1, kind: "ship" }];
  g.players[1].trophies = [{ owner: 0, kind: "ship" }, { owner: 0, kind: "ship" }];
  g.players[2].trophies = [{ owner: 0, kind: "ship" }];
  g.players[0].cityBoard = [false, false, false, false, true];
  // End the chapter: the initiative holder has no cards.
  g.turn = { p: g.initiative, stage: "play", lead: true };
  g.passes = 0;
  act(s, id(g.initiative), { type: "pass" });
  assert.deepEqual(g.players.map((P) => P.renown), [3, 3, 0]);
});

test("battle: intercept hits back once per fresh defender, raid needs buildings", () => {
  const { s, g, id } = room(3);
  clear(g);
  const L = g.initiative, R = (L + 1) % 3;
  g.board["3b"].ships = { [L]: [3, 0], [R]: [2, 0] };
  g.board["1a"].buildings = [{ id: "far", p: R, kind: "city", fresh: true }]; // a building elsewhere blocks raid dice here
  g.players[L].hand = ["warfare-4"];
  act(s, id(L), { type: "play", card: "warfare-4" });
  act(s, id(L), { type: "act", src: "pip", action: "battle", sys: "3b", defender: R });
  assert.equal(g.stack.at(-1).kind, "b-dice");
  assert.throws(() => act(structuredClone(s), id(L), { type: "choose", assault: 0, skirmish: 0, raid: 1 }), /raid/);
  act(s, id(L), { type: "choose", assault: 3, skirmish: 0, raid: 0 });
  const B = s.game.battle;
  B.rolls = [{ type: "assault", face: 2 }, { type: "assault", face: 5 }, { type: "assault", face: 5 }]; // hit+intercept, blank, blank
  B.faces = { hit: 1, self: 0, intercept: 1, bhit: 0, key: 0 };
  act(s, id(L), { type: "choose", own: "spread", enemy: "focus" });
  assert.deepEqual(s.game.board["3b"].ships[L], [1, 2], "two fresh defenders hit back twice");
  assert.deepEqual(s.game.board["3b"].ships[R], [1, 1]);
});

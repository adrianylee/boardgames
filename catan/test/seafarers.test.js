import test from "node:test";
import assert from "node:assert/strict";
import { Table, blank } from "./helpers.js";

const SEA = { seafarers: true };
// A coastal intersection with `n` sea edges leading away from it in a line.
function port(t, n = 3, avoid = new Set()) {
  for (const v of t.geo.vertices.filter((x) => x.coast && x.island === t.geo.mainIsland)) {
    try { return { at: v.id, ...t.chain(n, (e) => e.sea, avoid, v.id) }; } catch { /* next */ }
  }
  throw Error("no port");
}
const seaHexBy = (t, e) => t.geo.edges[e].hexes.find((h) => !t.geo.hexes[h].land);

test("setup: settlements start on the main island; a coastal one may take a ship instead of a road", () => {
  const t = new Table(3, SEA), seat = t.view(-1).waiting[0], legal = t.view(seat).legal.settlement;
  assert.ok(legal.length > 0 && legal.every((v) => t.geo.vertices[v].island === t.geo.mainIsland));
  const island = t.geo.vertices.find((v) => v.land && v.island !== t.geo.mainIsland);
  assert.throws(() => t.do(seat, { type: "build", kind: "settlement", at: island.id }));
  const inland = legal.find((v) => !t.geo.vertices[v].coast), coast = legal.find((v) => t.geo.vertices[v].coast);
  const probe = new Table(3, SEA);
  probe.do(seat, { type: "build", kind: "settlement", at: inland });
  assert.deepEqual(probe.view(seat).legal.ship, []);
  t.do(seat, { type: "build", kind: "settlement", at: coast });
  const ships = t.view(seat).legal.ship;
  assert.ok(ships.length > 0 && ships.every((e) => t.geo.edges[e].sea));
  t.do(seat, { type: "build", kind: "ship", at: ships[0] });
  assert.deepEqual(t.view(seat).board.roads[ships[0]], { owner: seat, kind: "ship", turn: 0 });
});

test("ships cost lumber and wool, sail on sea edges only, and continue from a settlement or another ship", () => {
  const t = blank(3, SEA), p = port(t);
  t.building(p.at, 0).give(0, { lumber: 2, wool: 2, brick: 1 });
  t.mainOf(0);
  assert.ok(t.view(0).legal.ship.every((e) => t.geo.edges[e].sea));
  assert.throws(() => t.do(0, { type: "build", kind: "ship", at: p.edges[1] }), "not connected yet");
  t.do(0, { type: "build", kind: "ship", at: p.edges[0] });
  t.do(0, { type: "build", kind: "ship", at: p.edges[1] });
  assert.deepEqual([t.hand(0).lumber, t.hand(0).wool], [0, 0]);
  assert.equal(t.view(0).board.roads[p.edges[1]].kind, "ship");
  const open = t.geo.edges.find((e) => e.sea && !e.land && [e.a, e.b].includes(p.vertices[2]));
  if (open) { t.give(0, { lumber: 1 }); assert.throws(() => t.do(0, { type: "build", kind: "road", at: open.id }), "no roads on open sea"); }
  const inland = t.geo.edges.find((e) => e.land && !e.sea);
  assert.throws(() => t.do(0, { type: "build", kind: "ship", at: inland.id }));
});

test("a ship cannot continue a road without a settlement between them, and ships need Seafarers", () => {
  const t = blank(3, SEA), coast = t.geo.vertices.find((v) => v.coast && v.edges.some((e) => !t.geo.edges[e].sea));
  const road = coast.edges.find((e) => !t.geo.edges[e].sea), sea = coast.edges.find((e) => t.geo.edges[e].sea);
  t.building(t.other(road, coast.id), 0).line([road], 0).give(0, { lumber: 1, wool: 1 });
  t.mainOf(0);
  assert.ok(!t.view(0).legal.ship.includes(sea));
  assert.throws(() => t.do(0, { type: "build", kind: "ship", at: sea }));
  const base = blank(3), edge = base.geo.edges.find((e) => e.sea);
  base.building(edge.a, 0).give(0, { lumber: 1, wool: 1 });
  base.mainOf(0);
  assert.equal(base.view(0).legal.ship.length, 0);
  assert.throws(() => base.do(0, { type: "build", kind: "ship", at: edge.id }), /Seafarers/);
});

test("moving ships: only the open end of a line, to a connected spot, once per turn", () => {
  const t = blank(3, SEA), p = port(t);
  t.building(p.at, 0).line(p.edges.slice(0, 2), 0, "ship");
  t.mainOf(0);
  const moves = t.view(0).legal.moveShip;
  assert.deepEqual(Object.keys(moves).map(Number), [p.edges[1]], "the ship touching the settlement and the next ship is not open");
  assert.throws(() => t.do(0, { type: "moveShip", from: p.edges[0], to: moves[p.edges[1]][0] }));
  assert.throws(() => t.do(0, { type: "moveShip", from: p.edges[1], to: p.edges[2] }), "it would no longer touch anything of mine");
  const to = moves[p.edges[1]][0];
  t.do(0, { type: "moveShip", from: p.edges[1], to });
  const roads = t.view(0).board.roads;
  assert.equal(roads[p.edges[1]], undefined);
  assert.equal(roads[to].kind, "ship");
  assert.equal(Object.keys(roads).length, 2);
  assert.throws(() => t.do(0, { type: "moveShip", from: p.edges[0], to: p.edges[1] }), /one ship per turn/);
});

test("a ship cannot move on the turn it was built, and a closed shipping line between two settlements never moves", () => {
  const t = blank(3, SEA), p = port(t);
  t.building(p.at, 0).line([p.edges[0]], 0, "ship").give(0, { lumber: 1, wool: 1 });
  t.mainOf(0);
  t.do(0, { type: "build", kind: "ship", at: p.edges[1] });
  assert.equal(t.view(0).legal.moveShip[p.edges[1]], undefined);
  assert.throws(() => t.do(0, { type: "moveShip", from: p.edges[1], to: p.edges[2] }));
  t.mainOf(0);
  assert.ok(t.view(0).legal.moveShip[p.edges[1]].length > 0, "movable from the next turn");
  t.building(p.vertices[2], 0);
  assert.deepEqual(t.view(0).legal.moveShip, {});
});

test("the pirate stops ships being built or moved next to it", () => {
  const t = blank(3, SEA), p = port(t);
  t.building(p.at, 0).line(p.edges.slice(0, 2), 0, "ship").give(0, { lumber: 1, wool: 1 });
  t.s.pirate = seaHexBy(t, p.edges[1]);
  t.mainOf(0);
  assert.equal(t.view(0).legal.moveShip[p.edges[1]], undefined);
  assert.throws(() => t.do(0, { type: "moveShip", from: p.edges[1], to: p.edges[2] }));
  for (const e of t.geo.hexes[t.s.pirate].edges) assert.ok(!t.view(0).legal.ship.includes(e));
  const blockedEdge = t.geo.hexes[t.s.pirate].edges.find((e) => !t.s.roads[e] && [t.geo.edges[e].a, t.geo.edges[e].b].some((v) => p.vertices.slice(0, 3).includes(v)));
  assert.throws(() => t.do(0, { type: "build", kind: "ship", at: blockedEdge }));
});

test("on a 7 the roller moves the robber or the pirate; the pirate robs a player with a ship beside it", () => {
  const t = blank(3, SEA), p = port(t);
  t.building(p.at, 1).line(p.edges.slice(0, 2), 1, "ship").give(1, { ore: 2 });
  t.roll((e) => e.total === 7);
  const legal = t.view(0).legal.robber, hex = seaHexBy(t, p.edges[1]), robber = t.s.robber;
  assert.deepEqual(Object.keys(legal), ["robber", "pirate"]);
  assert.ok(legal.pirate.every((o) => !t.geo.hexes[o.hex].land) && legal.robber.every((o) => t.geo.hexes[o.hex].land));
  assert.deepEqual(legal.pirate.find((o) => o.hex === hex).victims, [1]);
  assert.throws(() => t.do(0, { type: "moveRobber", piece: "pirate", hex: t.geo.hexes.find((h) => h.land).id }));
  assert.throws(() => t.do(0, { type: "moveRobber", piece: "robber", hex }));
  t.do(0, { type: "moveRobber", piece: "pirate", hex });
  assert.equal(t.event("pirate").hex, hex);
  assert.deepEqual(t.view(0).steal, { thief: 0, victim: 1, slots: 2, shuffles: 0, cause: "pirate" });
  t.do(0, { type: "stealPick", slot: 1 });
  assert.equal(t.view(0).board.pirate, hex);
  assert.equal(t.view(0).board.robber, robber, "the robber stays");
  assert.deepEqual([t.hand(0).ore, t.hand(1).ore], [1, 1]);
});

test("gold fields: a settlement picks 1 resource and a city 2, of the owner's choice", () => {
  const t = blank(3, SEA), gold = t.geo.hexes.find((h) => h.terrain === "gold"), n = t.s.board.numbers[gold.id];
  t.building(gold.corners[0], 0).building(gold.corners[2], 1, "city");
  t.roll((e) => e.total === n);
  assert.equal(t.view(0).phase, "pick");
  assert.deepEqual(t.view(0).prompt.need, { 0: 1, 1: 2 });
  assert.deepEqual(t.view(0).prompt.why, { 0: "gold", 1: "gold" });
  assert.throws(() => t.do(0, { type: "pick", cards: ["ore", "ore"] }), /exactly 1/);
  assert.throws(() => t.do(0, { type: "pick", cards: ["gold"] }));
  assert.throws(() => t.do(0, { type: "endTurn" }), "picks come first");
  t.do(1, { type: "pick", cards: { ore: 1, brick: 1 } });
  t.do(0, { type: "pick", cards: ["wool"] });
  assert.equal(t.view(0).phase, "main");
  assert.equal(t.hand(0).wool, 1);
  assert.deepEqual([t.hand(1).ore, t.hand(1).brick], [1, 1]);
});

test("the first settlement on each new island earns 2 special victory points, once per island", () => {
  const t = blank(3, SEA), g = t.geo, isle = g.vertices.filter((v) => v.land && v.island !== g.mainIsland);
  const first = isle[0], second = isle.find((v) => v.island === first.island && v.id !== first.id && !first.nbrs.includes(v.id));
  const shipAt = (v) => v.edges.find((e) => g.edges[e].sea);
  t.line([shipAt(first), shipAt(second)], 0, "ship").give(0, { brick: 2, lumber: 2, wool: 2, grain: 2 });
  t.mainOf(0);
  t.do(0, { type: "build", kind: "settlement", at: first.id });
  assert.deepEqual({ ...t.event("islandBonus"), seq: 0 }, { type: "islandBonus", player: 0, vertex: first.id, island: first.island, vp: 2, seq: 0 });
  assert.equal(t.view(1).players[0].islandBonus, 1);
  assert.equal(t.view(1).players[0].vp, 3, "1 for the settlement, 2 for the island");
  t.do(0, { type: "build", kind: "settlement", at: second.id });
  assert.equal(t.view(1).players[0].islandBonus, 1);
  assert.equal(t.view(1).players[0].vp, 4);
});

test("a settlement on the home island earns no island bonus", () => {
  const t = blank(3, SEA), c = t.chain(1);
  t.line(c.edges, 0).give(0, { brick: 1, lumber: 1, wool: 1, grain: 1 });
  t.mainOf(0);
  t.do(0, { type: "build", kind: "settlement", at: c.vertices[0] });
  assert.equal(t.view(0).players[0].islandBonus, 0);
  assert.equal(t.view(0).players[0].vp, 1);
});

test("Road Building may lay ships, and 15 ships is the limit", () => {
  const t = blank(3, SEA), p = port(t, 2);
  t.building(p.at, 0);
  t.s.players[0].dev.push({ type: "roadBuilding", turn: 0 });
  t.mainOf(0);
  t.do(0, { type: "playDev", card: "roadBuilding" });
  t.do(0, { type: "build", kind: "ship", at: p.edges[0] });
  t.do(0, { type: "build", kind: "ship", at: p.edges[1] });
  assert.equal(t.view(0).players[0].pieces.ship, 13);
  const spare = t.geo.edges.filter((e) => e.sea && !t.s.roads[e.id]).slice(0, 13).map((e) => e.id);
  t.line(spare, 0, "ship").give(0, { lumber: 1, wool: 1 });
  assert.deepEqual(t.view(0).legal.ship, []);
  assert.throws(() => t.do(0, { type: "build", kind: "ship", at: t.geo.edges.find((e) => e.sea && !t.s.roads[e.id]).id }), /no ships left/);
});

test("a ship whose far end meets the owner's own road is not open-ended and cannot move", () => {
  const t = blank(3, SEA), g = t.geo;
  const e = g.edges.find((x) => x.land && x.sea && g.vertices[x.b].edges.some((f) => f !== x.id && g.edges[f].land && !g.edges[f].sea));
  const road = g.vertices[e.b].edges.find((f) => f !== e.id && g.edges[f].land && !g.edges[f].sea);
  t.building(e.a, 0).line([e.id], 0, "ship");
  t.mainOf(0);
  assert.ok(t.view(0).legal.moveShip[e.id]?.length > 0, "open while its far end is empty");
  t.line([road], 0);
  assert.equal(t.view(0).legal.moveShip[e.id], undefined);
  assert.throws(() => t.do(0, { type: "moveShip", from: e.id, to: g.edges.find((x) => x.sea && !t.s.roads[x.id]).id }), /open-ended/);
});

test("a ship never moves onto an edge of the pirate's hex", () => {
  const t = blank(3, SEA), p = port(t);
  t.building(p.at, 0).line(p.edges.slice(0, 2), 0, "ship");
  t.mainOf(0);
  const free = t.view(0).legal.moveShip[p.edges[1]], g = t.geo;
  const pirate = g.hexes.find((h) => !h.land && h.edges.some((e) => free.includes(e)) && !h.edges.some((e) => p.edges.slice(0, 2).includes(e)));
  t.s.pirate = pirate.id;
  const moves = t.view(0).legal.moveShip[p.edges[1]] ?? [];
  assert.ok(moves.every((e) => !pirate.edges.includes(e)));
  const banned = free.find((e) => pirate.edges.includes(e));
  assert.ok(banned != null && moves.length < free.length);
  assert.throws(() => t.do(0, { type: "moveShip", from: p.edges[1], to: banned }), /cannot sail there/);
});

test("setup: a starting ship cannot sit on an edge of the pirate's hex", () => {
  const t = new Table(3, SEA), seat = t.view(-1).waiting[0], g = t.geo;
  const coast = t.view(seat).legal.settlement.find((v) => g.vertices[v].hexes.some((h) => !g.hexes[h].land && h !== t.s.pirate));
  t.s.pirate = g.vertices[coast].hexes.find((h) => !g.hexes[h].land);
  t.do(seat, { type: "build", kind: "settlement", at: coast });
  const banned = g.hexes[t.s.pirate].edges;
  assert.ok(t.view(seat).legal.ship.every((e) => !banned.includes(e)));
  const bad = g.vertices[coast].edges.find((e) => banned.includes(e) && g.edges[e].sea);
  assert.ok(bad != null);
  assert.throws(() => t.do(seat, { type: "build", kind: "ship", at: bad }));
});

test("each player earns the island bonus on their own first settlement there, even after a rival settled it", () => {
  const t = blank(3, SEA), g = t.geo, isle = g.vertices.filter((v) => v.land && v.coast && v.island !== g.mainIsland);
  const a = isle[0], b = isle.find((v) => v.island === a.island && v.id !== a.id && !a.nbrs.includes(v.id) && !v.nbrs.some((w) => a.nbrs.includes(w)));
  const shipAt = (v) => v.edges.find((e) => g.edges[e].sea);
  t.line([shipAt(a)], 0, "ship").line([shipAt(b)], 1, "ship").give(0, { brick: 1, lumber: 1, wool: 1, grain: 1 }).give(1, { brick: 1, lumber: 1, wool: 1, grain: 1 });
  t.mainOf(0);
  t.do(0, { type: "build", kind: "settlement", at: a.id });
  t.mainOf(1);
  t.do(1, { type: "build", kind: "settlement", at: b.id });
  assert.deepEqual([t.view(2).players[0].islandBonus, t.view(2).players[1].islandBonus], [1, 1]);
  assert.equal(t.view(2).players[1].vp, 3);
});

test("Seafarers with Cities & Knights: a city on gold picks 2 resources and no commodity; the target is 16", () => {
  const q = blank(3, { seafarers: true, ck: true }), gold = q.geo.hexes.find((h) => h.terrain === "gold"), n = q.s.board.numbers[gold.id];
  assert.equal(q.view(0).target, 16);
  q.building(gold.corners[0], 1, "city");
  q.roll((e) => e.total === n && e.event !== "ship");
  assert.deepEqual(q.view(1).prompt.need, { 1: 2 });
  assert.throws(() => q.do(1, { type: "pick", cards: ["paper", "ore"] }));
  q.do(1, { type: "pick", cards: ["ore", "wool"] });
  assert.deepEqual([q.hand(1).ore, q.hand(1).wool, q.hand(1).paper], [1, 1, 0]);
});

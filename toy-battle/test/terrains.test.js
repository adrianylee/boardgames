import test from "node:test";
import assert from "node:assert/strict";
import { TERRAINS, adjacency, isBase } from "../public/terrains.js";
import { createRoom, join, act, view, newGame } from "../src/engine.js";

function table(terrain, { baseEffects = true } = {}) {
  const s = createRoom("ABCD", "Ada", "a");
  join(s, "Bo", "b");
  s.terrain = terrain; s.baseEffects = baseEffects;
  newGame(s, 3);
  return s;
}
function fixed(s, { turn = 0, racks = [[7, 1, 2, 3], [7, 1, 2, 3]] } = {}) {
  s.turn = turn; s.rack = racks.map((r) => [...r]);
  for (const k of Object.keys(s.stacks)) s.stacks[k] = [];
  s.medals = [0, 0]; s.regionsTaken = s.regionsTaken.map(() => null); s.pending = null; s.troopQ = []; s.baseQ = []; s.locked = [null, null]; s.discard = [];
}
const slots = (s, p, i) => view(s, ["a", "b"][p]).slots[i];

test("the game offers exactly eight Terrains", () => {
  assert.deepEqual(TERRAINS.map((t) => t.id), ["meadow", "jungle", "graveyard", "clouds", "beach", "pool", "caribbean", "metalx"]);
});

for (const t of TERRAINS) {
  test(`${t.id}: paths, forts, regions and medals are consistent`, () => {
    const ids = Object.keys(t.nodes), adj = adjacency(t);
    for (const [a, b] of t.edges) assert.ok(t.nodes[a] && t.nodes[b], `edge ${a}-${b} names a missing node`);
    for (const k of ids) assert.ok(adj[k].length > 0, `${k} has no path`);
    for (const side of ["B", "R"]) assert.ok(ids.some((k) => t.nodes[k].kind === "hq" && t.nodes[k].side === side), `${side} has a fort`);
    const hq = ids.filter((k) => t.nodes[k].kind === "hq")[0], seen = new Set([hq]), q = [hq];
    while (q.length) for (const m of adj[q.shift()]) if (!seen.has(m)) { seen.add(m); q.push(m); }
    assert.equal(seen.size, ids.length, "every node is reachable by path");
    for (const r of t.regions) { assert.ok(r.medals > 0); for (const k of r.ring) assert.ok(t.nodes[k], `region names missing node ${k}`); assert.ok(r.ring.some((k) => isBase(t.nodes[k]))); }
    const medals = t.regions.reduce((n, r) => n + r.medals, 0);
    assert.ok(medals >= t.objective.B && medals >= t.objective.R, "the medal objective can be reached");
  });
}

test("Paddling Pool: buoy bases and flagged forts only take the toys on their flags", () => {
  const s = table("pool"); fixed(s, { racks: [[7, 1, 3], [7]] });
  assert.ok(!slots(s, 0, 0).includes("D2"), "7 cannot go on the 1/2 buoy");
  assert.ok(slots(s, 0, 1).includes("D2"), "1 can");
  assert.ok(slots(s, 0, 0).includes("A2"), "ordinary bases stay open");
  for (const k of ["C2", "X", "C", "A", "B"]) s.stacks[k] = [{ p: 0, v: 7 }];
  const v = view(s, "a");
  assert.ok(!v.slots[2].includes("hqTL"), "a 3 cannot take the flagged 6/7 fort");
  assert.ok(v.slots[2].includes("hqTR"), "the open fort takes any toy");
  s.rack[0].push(6); assert.ok(slots(s, 0, 3).includes("hqTL"), "a 6 can");
});

test("Paddling Pool: the restriction is off when special-base effects are off", () => {
  const s = table("pool", { baseEffects: false }); fixed(s, { racks: [[7], [7]] });
  assert.ok(slots(s, 0, 0).includes("D2"));
});

test("Gadget Station: toy effects do nothing on the glowing bases but work elsewhere", () => {
  const s = table("metalx"); fixed(s, { racks: [[2, 2, 2], [7]] });
  s.stacks.p3 = [{ p: 0, v: 7 }];
  act(s, "a", { type: "place", rack: 0, node: "s3" });
  assert.equal(s.pending, null, "Sarge's extra placement is cancelled on the shield");
  assert.equal(s.turn, 1, "the turn passes");
  const t = table("metalx"); fixed(t, { racks: [[2, 2, 2], [7]] });
  act(t, "a", { type: "place", rack: 0, node: "p3" });
  assert.equal(t.pending?.kind, "extra", "Sarge works on an ordinary base");
});

test("Gadget Station: Clank cannot smash from a shielded base", () => {
  const s = table("metalx"); fixed(s, { racks: [[3], [7]] });
  s.stacks.p3 = [{ p: 0, v: 7 }]; s.stacks.t2 = [{ p: 1, v: 1 }];
  act(s, "a", { type: "place", rack: 0, node: "s3" });
  assert.equal(s.pending, null);
  assert.equal(s.stacks.t2.length, 1);
});

test("Pirate Plank Sea: Blue starts beside both of its forts and Red captures either one to win", () => {
  const s = table("caribbean"); fixed(s, { racks: [[7], [7]] });
  const open = slots(s, 0, 0);
  for (const k of ["i4", "d", "i7"]) assert.ok(open.includes(k), `${k} touches a Blue fort`);
  const r = table("caribbean"); fixed(r, { turn: 1, racks: [[7], [7]] });
  for (const k of ["a", "i2", "c", "i7"]) r.stacks[k] = [{ p: 1, v: 7 }];
  assert.ok(slots(r, 1, 0).includes("HB2"));
  act(r, "b", { type: "place", rack: 0, node: "HB2" });
  assert.equal(r.phase, "over"); assert.equal(r.winner, 1);
  const b = table("caribbean"); fixed(b, { racks: [[7], [7]] });
  for (const k of ["i4", "i5", "d", "c", "i2", "a"]) b.stacks[k] = [{ p: 0, v: 7 }];
  act(b, "a", { type: "place", rack: 0, node: "HR" });
  assert.equal(b.winner, 0);
});

test("special-base effects still fire on the other Terrains", () => {
  const s = table("graveyard"); fixed(s, { racks: [[7], [7]] });
  s.stacks.bA = [{ p: 0, v: 7 }]; s.discard = [{ p: 0, v: 3 }];
  s.rack[0] = [7];
  act(s, "a", { type: "place", rack: 0, node: "bL" });
  assert.equal(s.pending?.kind, "revive");
});

test("every special base and fort explains itself on hover", async () => {
  const { spotTip } = await import("../public/terrains.js");
  for (const t of TERRAINS) for (const n of Object.values(t.nodes)) {
    const tip = spotTip(t, n);
    if (n.kind === "base") assert.equal(tip, null);
    else { assert.ok(tip.text.length > 10, `${t.id} ${n.kind} has text`); if (n.kind === "sp" && t.effect !== "none") assert.ok(tip.text.includes(t.effect === "draw" ? "draw" : tip.text.slice(0, 5))); }
  }
  const pool = TERRAINS.find((t) => t.id === "pool"), buoy = Object.values(pool.nodes).find((n) => n.allow?.length === 2 && n.kind === "sp");
  assert.match(spotTip(pool, buoy).text, /Only toys 1, 2/);
  assert.match(spotTip(TERRAINS.find((t) => t.id === "metalx"), { kind: "sp" }).text, /abilities do nothing/);
  assert.match(spotTip(pool, buoy, false).text, /No effect|plain/);
});

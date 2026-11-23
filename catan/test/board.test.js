import test from "node:test";
import assert from "node:assert/strict";
import { geometry, generateBoard } from "../public/board.js";
import { createGame, boardView, view, normalizeOpts } from "../src/engine.js";

const lcg = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const count = (list) => list.reduce((m, x) => ({ ...m, [x]: (m[x] ?? 0) + 1 }), {});
const land = (b) => geometry(b.rows).hexes.filter((h) => h.land);
const COMBOS = [false, true].flatMap((seafarers) => [false, true].flatMap((ck) => [false, true].map((players56) => ({ seafarers, ck, players56 }))));

test("base board: 19 hexes in the printed terrain mix, 18 number tokens, 9 harbors", () => {
  const b = generateBoard({}, lcg(3)), hexes = land(b);
  assert.deepEqual(count(hexes.map((h) => h.terrain)), { forest: 4, pasture: 4, fields: 4, hills: 3, mountains: 3, desert: 1 });
  assert.deepEqual(b.numbers.filter((n) => n != null).sort((x, y) => x - y), [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);
  assert.deepEqual(count(b.harbors.map((h) => h.type)), { any: 4, brick: 1, lumber: 1, wool: 1, grain: 1, ore: 1 });
  assert.equal(geometry(b.rows).hexes[b.robber].terrain, "desert");
  assert.equal(b.numbers[b.robber], null);
  assert.equal(b.pirate, null);
});

test("base board geometry: 54 intersections and 72 paths around the island", () => {
  const g = geometry(generateBoard({}, lcg(1)).rows);
  assert.equal(g.vertices.filter((v) => v.land).length, 54);
  assert.equal(g.edges.filter((e) => e.land).length, 72);
  for (const h of g.hexes) { assert.equal(new Set(h.corners).size, 6); assert.equal(new Set(h.edges).size, 6); }
  for (const e of g.edges) assert.ok(Math.abs(Math.hypot(g.vertices[e.a].x - g.vertices[e.b].x, g.vertices[e.a].y - g.vertices[e.b].y) - 1) < 1e-9, "every path is one hex side long");
  for (const v of g.vertices.filter((x) => x.land)) assert.ok(v.nbrs.length === 3 || v.nbrs.length === 2);
});

test("5-6 player board: 30 hexes, 28 number tokens, 11 harbors", () => {
  const b = generateBoard({ players56: true }, lcg(5));
  assert.deepEqual(count(land(b).map((h) => h.terrain)), { forest: 6, pasture: 6, fields: 6, hills: 5, mountains: 5, desert: 2 });
  assert.equal(b.numbers.filter((n) => n != null).length, 28);
  assert.deepEqual(count(b.harbors.map((h) => h.type)), { any: 5, brick: 1, lumber: 1, wool: 2, grain: 1, ore: 1 });
});

const islandSizes = (g) => Object.values(g.hexes.filter((h) => h.land && h.island !== g.mainIsland).reduce((m, h) => ({ ...m, [h.island]: (m[h.island] ?? 0) + 1 }), {})).sort();
// Vertices a fleet can reach by sea from the main island's coast.
function bySea(g) {
  const seen = new Set(g.vertices.filter((v) => v.coast && v.island === g.mainIsland).map((v) => v.id)), todo = [...seen];
  while (todo.length) for (const e of g.vertices[todo.pop()].edges) {
    const ed = g.edges[e], w = seen.has(ed.a) ? ed.b : ed.a;
    if (ed.sea && !seen.has(w)) { seen.add(w); todo.push(w); }
  }
  return seen;
}

test("Seafarers board: a fresh Heading for New Shores layout every game, for 3-4 and 5-6 players, with or without Cities & Knights", () => {
  const seat = (n) => Array.from({ length: n }, (_, i) => ({ id: "p" + i, name: "P" + i, color: "#" + i }));
  for (const players56 of [false, true]) for (const ck of [false, true]) {
    const layouts = new Set();
    for (let seed = 1; seed <= 40; seed++) {
      const s = createGame({ players: seat(players56 ? 5 : 3), opts: { seafarers: true, ck, players56 }, seed }), b = boardView(s), g = geometry(b.rows), numbers = s.board.numbers;
      const label = `players56=${players56} ck=${ck} seed ${seed}`, main = g.hexes.filter((h) => h.island === g.mainIsland), small = g.hexes.filter((h) => h.land && h.island !== g.mainIsland);
      assert.deepEqual(count(main.map((h) => h.terrain)), players56 ? { forest: 6, pasture: 6, fields: 6, hills: 5, mountains: 5, desert: 2 } : { forest: 4, pasture: 4, fields: 4, hills: 3, mountains: 3, desert: 1 }, label);
      assert.equal(g.islands, players56 ? 4 : 3, `${label}: main island plus ${players56 ? 3 : 2} small ones`);
      assert.deepEqual(islandSizes(g), players56 ? [3, 3, 4] : [3, 3], label);
      const gold = small.filter((h) => h.terrain === "gold");
      assert.equal(gold.length, 2, `${label}: two gold fields`);
      assert.notEqual(gold[0].island, gold[1].island, `${label}: on two different small islands`);
      assert.ok(main.every((h) => h.terrain !== "gold" && h.terrain !== "sea"), label);
      assert.deepEqual(count(small.filter((h) => h.terrain !== "gold").map((h) => h.terrain)), players56 ? { mountains: 1, fields: 2, pasture: 2, hills: 2, forest: 1 } : { mountains: 1, hills: 1, fields: 1, pasture: 1 }, label);
      for (const h of g.hexes) {
        assert.equal(numbers[h.id] != null, h.land && h.terrain !== "desert", `${label}: numbers on producing land only`);
        if (numbers[h.id] === 6 || numbers[h.id] === 8) {
          assert.ok(h.nbrs.every((n) => numbers[n] !== 6 && numbers[n] !== 8), `${label}: no adjacent 6/8`);
          assert.notEqual(h.terrain, "gold", `${label}: gold is never a 6 or 8`);
        }
        for (const n of h.nbrs) assert.ok(g.hexes[n].nbrs.includes(h.id), `${label}: neighbours are symmetric`);
        if (h.land) assert.ok(h.nbrs.every((n) => !g.hexes[n].land || g.hexes[n].island === h.island), `${label}: sea separates every island`);
        if (h.row === 0 || h.col === 0 || h.row === b.rows.length - 1 || h.col === b.rows[0].length - 1) assert.ok(!h.land, `${label}: sea frames the board`);
      }
      for (const v of g.vertices.filter((x) => x.land)) assert.ok(v.hexes.filter((id) => g.hexes[id].land).every((id) => g.hexes[id].island === v.island), `${label}: no intersection joins two islands`);
      const reach = bySea(g);
      for (const i of new Set(small.map((h) => h.island))) assert.ok(g.vertices.some((v) => v.island === i && v.coast && reach.has(v.id)), `${label}: ships can reach island ${i}`);
      assert.deepEqual(count(b.harbors.map((h) => h.type)), { brick: 1, lumber: 1, wool: 1, grain: 1, ore: 1, any: players56 ? 6 : 4 }, `${label}: one 2:1 harbor per resource`);
      const ends = b.harbors.flatMap((h) => h.vertices);
      assert.equal(new Set(ends).size, ends.length, `${label}: harbors never share an intersection`);
      for (const h of b.harbors) {
        assert.equal(g.hexes[h.land].island, g.mainIsland, `${label}: harbors are on the main island`);
        assert.equal(g.hexes[h.sea].land, false, label);
        assert.ok(h.vertices.every((v) => g.vertices[v].coast), label);
      }
      assert.equal(g.hexes[s.robber].terrain, "desert", label);
      assert.equal(g.hexes[s.pirate].land, false, `${label}: the pirate starts at sea`);
      assert.deepEqual(b.hexes, g.hexes, `${label}: the board frame carries the full geometry`);
      assert.equal(b.islands, g.islands);
      layouts.add(small.map((h) => h.id).sort((x, y) => x - y).join());
    }
    assert.ok(layouts.size > 20, `the small islands move from game to game (players56=${players56} ck=${ck}: ${layouts.size} layouts in 40)`);
  }
});

test("Seafarers ignores the fixed-board option: the board is random every game", () => {
  const a = generateBoard({ seafarers: true, fixedBoard: true }, lcg(1)), b = generateBoard({ seafarers: true, fixedBoard: true }, lcg(2));
  assert.notDeepEqual(a.rows, b.rows);
});

test("all eight option combinations build a playable board", () => {
  for (const opts of COMBOS) {
    for (let seed = 1; seed <= 25; seed++) {
      const b = generateBoard(opts, lcg(seed)), g = geometry(b.rows), red = (n) => n === 6 || n === 8;
      for (const h of g.hexes) {
        assert.equal(b.numbers[h.id] != null, h.land && h.terrain !== "desert", "numbers sit on producing land only");
        if (red(b.numbers[h.id])) assert.ok(h.nbrs.every((n) => !red(b.numbers[n])), `no adjacent 6/8 (${JSON.stringify(opts)} seed ${seed})`);
      }
      const ends = b.harbors.flatMap((h) => [g.edges[h.edge].a, g.edges[h.edge].b]);
      assert.equal(new Set(ends).size, ends.length, "harbors never share an intersection");
      assert.ok(b.harbors.every((h) => g.edges[h.edge].land && g.edges[h.edge].sea), "harbors sit on the coast");
      assert.ok(g.hexes.filter((h) => h.row === 0 || h.col === 0 || h.row === b.rows.length - 1 || h.col === b.rows[0].length - 1).every((h) => !h.land), "sea frames the board");
    }
  }
});

test("the same seed gives the same board and a different seed a different one", () => {
  const a = generateBoard({ seafarers: true }, lcg(11)), b = generateBoard({ seafarers: true }, lcg(11)), c = generateBoard({ seafarers: true }, lcg(12));
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.rows.join() + a.numbers.join(), c.rows.join() + c.numbers.join());
});

test("fixed base board is the printed beginner layout", () => {
  const b = generateBoard({ fixedBoard: true }, lcg(1)), g = geometry(b.rows);
  const rows = [1, 2, 3, 4, 5].map((r) => g.hexes.filter((h) => h.row === r && h.land).map((h) => [h.terrain, b.numbers[h.id]]));
  assert.deepEqual(rows[0], [["mountains", 10], ["pasture", 2], ["forest", 9]]);
  assert.deepEqual(rows[2], [["fields", 9], ["forest", 11], ["desert", null], ["forest", 3], ["mountains", 8]]);
  assert.deepEqual(rows[4], [["hills", 5], ["fields", 6], ["pasture", 11]]);
  assert.deepEqual(generateBoard({ fixedBoard: true }, lcg(99)), b);
});

test("createGame seats the right number of players for each board size", () => {
  const seat = (n) => Array.from({ length: n }, (_, i) => ({ id: "p" + i, name: "P" + i, color: "#" + i }));
  assert.throws(() => createGame({ players: seat(5), opts: {} }));
  assert.throws(() => createGame({ players: seat(4), opts: { players56: true } }));
  assert.throws(() => createGame({ players: seat(7), opts: { players56: true } }));
  assert.equal(createGame({ players: seat(6), opts: { players56: true } }).players.length, 6);
});

test("default victory targets: 10 base, 13 Cities & Knights, 14 Seafarers, and the host can override", () => {
  const seat = [0, 1, 2].map((i) => ({ id: "p" + i, name: "P" + i, color: "#" + i })), target = (opts) => view(createGame({ players: seat, opts }), "p0").target;
  assert.equal(target({}), 10);
  assert.equal(target({ ck: true }), 13);
  assert.equal(target({ seafarers: true }), 14);
  assert.equal(target({ seafarers: true, ck: true }), 16);
  assert.deepEqual([normalizeOpts({ players56: true }).target, normalizeOpts({ players56: true, ck: true }).target, normalizeOpts({ players56: true, seafarers: true, ck: true }).target], [10, 13, 16]);
  assert.equal(target({ seafarers: true, ck: true, target: 12 }), 12);
  assert.equal(target({ ck: true, target: 11 }), 11);
});

test("boardView hands the client coordinates for every hex, intersection, path and harbor", () => {
  const s = createGame({ players: [0, 1, 2].map((i) => ({ id: "p" + i, name: "P" + i, color: "#" + i })), opts: { seafarers: true }, seed: 4 }), b = boardView(s);
  for (const list of [b.hexes, b.vertices, b.edges, b.harbors]) for (const x of list) assert.ok(Number.isFinite(x.x) && Number.isFinite(x.y));
  b.hexes.forEach((h, i) => assert.equal(h.id, i));
  b.vertices.forEach((v, i) => assert.equal(v.id, i));
  b.edges.forEach((e, i) => assert.equal(e.id, i));
  const h = b.hexes.find((x) => x.land), top = b.vertices[h.corners[5]];
  assert.ok(Math.abs(top.x - h.x) < 1e-9 && Math.abs(top.y - (h.y - 1)) < 1e-9, "corner 5 is the north point of a pointy-top hex");
  assert.deepEqual(JSON.parse(JSON.stringify(b)), b, "plain JSON");
});

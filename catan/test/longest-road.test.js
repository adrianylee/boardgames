import test from "node:test";
import assert from "node:assert/strict";
import { blank } from "./helpers.js";

const route = (t, seat) => t.view(seat).players[seat].route;
const holder = (t) => t.view(0).longestRoad.owner;
// A side road for `seat` that ends on vertex `v` of someone else's chain, so that seat may settle there.
function spur(t, v, seat, chain) {
  const e = t.geo.vertices[v].edges.find((x) => !chain.edges.includes(x) && !t.s.roads[x] && t.geo.edges[x].land);
  assert.ok(e != null, "the test needs an inland junction");
  t.line([e], seat);
}
// A chain of 6 roads whose middle vertex (index 3) has a third path leading off it.
function sixWithJunction(t, avoid) {
  for (const v of t.geo.vertices) {
    let c;
    try { c = t.chain(6, undefined, avoid, v.id); } catch { continue; }
    const mid = t.geo.vertices[c.vertices[3]];
    if (mid.edges.some((e) => !c.edges.includes(e) && t.geo.edges[e].land && !t.s.roads[e])) return c;
  }
  throw Error("no chain with a junction");
}

test("Longest Road needs 5 connected roads and is worth 2 points", () => {
  const t = blank(3), c = t.chain(5);
  t.building(c.vertices[0], 0).line(c.edges.slice(0, 4), 0).give(0, { brick: 1, lumber: 1 });
  t.mainOf(0);
  assert.equal(route(t, 0), 4);
  assert.equal(holder(t), null);
  t.do(0, { type: "build", kind: "road", at: c.edges[4] });
  assert.equal(holder(t), 0);
  assert.deepEqual(t.view(0).longestRoad, { owner: 0, length: 5 });
  assert.equal(t.view(0).players[0].vp, 3);
  assert.equal(t.event("longestRoad").player, 0);
});

test("a rival who only ties the longest road does not take it; one road more does", () => {
  const t = blank(3), a = t.chain(5);
  t.building(a.vertices[0], 0).line(a.edges, 0);
  const b = t.chain(6, undefined, new Set(a.vertices));
  t.building(b.vertices[0], 1).line(b.edges.slice(0, 4), 1).give(1, { brick: 2, lumber: 2 });
  t.mainOf(1);
  assert.equal(holder(t), 0);
  t.do(1, { type: "build", kind: "road", at: b.edges[4] });
  assert.equal(route(t, 1), 5);
  assert.equal(holder(t), 0, "5 against 5 stays with the holder");
  t.do(1, { type: "build", kind: "road", at: b.edges[5] });
  assert.equal(holder(t), 1);
  assert.deepEqual([t.view(0).players[0].vp, t.view(0).players[1].vp], [1, 3]);
});

test("an opponent's settlement in the middle cuts the road; with nobody else at 5 the card is set aside", () => {
  const t = blank(3), c = sixWithJunction(t);
  t.building(c.vertices[0], 0).line(c.edges, 0);
  spur(t, c.vertices[3], 1, c);
  t.give(1, { brick: 1, lumber: 1, wool: 1, grain: 1 });
  t.mainOf(1);
  assert.equal(route(t, 0), 6);
  assert.equal(holder(t), 0);
  t.do(1, { type: "build", kind: "settlement", at: c.vertices[3] });
  assert.equal(route(t, 0), 3, "two halves of three");
  assert.equal(holder(t), null);
  assert.equal(t.view(0).players[0].vp, 1);
});

test("when the holder's road is cut, a single rival with the next longest road of 5 takes the card", () => {
  const t = blank(3), c = sixWithJunction(t);
  t.building(c.vertices[0], 0).line(c.edges, 0);
  spur(t, c.vertices[3], 1, c);
  const b = t.chain(5, undefined, new Set(c.vertices));
  t.line(b.edges, 1).give(1, { brick: 1, lumber: 1, wool: 1, grain: 1 });
  t.mainOf(1);
  assert.equal(holder(t), 0);
  t.do(1, { type: "build", kind: "settlement", at: c.vertices[3] });
  assert.equal(holder(t), 1);
});

test("when the holder's road is cut and two rivals tie for longest, nobody holds the card", () => {
  const t = blank(3), c = sixWithJunction(t);
  t.building(c.vertices[0], 0).line(c.edges, 0);
  spur(t, c.vertices[3], 1, c);
  const b = t.chain(5, undefined, new Set(c.vertices));
  t.line(b.edges, 1);
  const d = t.chain(5, undefined, new Set([...c.vertices, ...b.vertices]));
  t.line(d.edges, 2).give(1, { brick: 1, lumber: 1, wool: 1, grain: 1 });
  t.mainOf(1);
  assert.equal(holder(t), 0);
  t.do(1, { type: "build", kind: "settlement", at: c.vertices[3] });
  assert.deepEqual([route(t, 0), route(t, 1), route(t, 2)], [3, 5, 5]);
  assert.equal(holder(t), null);
});

test("the holder keeps the card when cut down to a length that still ties for longest", () => {
  const t = blank(3), c = t.chain(7);
  // Seven roads cut at vertex 5 leave 5 + 2; seat 2 also has 5.
  t.building(c.vertices[0], 0).line(c.edges, 0).building(c.vertices[5], 1);
  const d = t.chain(5, undefined, new Set(c.vertices));
  t.line(d.edges, 2);
  t.s.longestRoad = { owner: 0, length: 7 };
  t.mainOf(1);
  assert.deepEqual([route(t, 0), route(t, 2)], [5, 5]);
  assert.equal(holder(t), 0);
});

test("the route is the longest single trail: a loop with a tail counts every road once, a fork counts its two longest arms", () => {
  const t = blank(3), hex = t.geo.hexes.find((h) => h.land && h.nbrs.every((n) => t.geo.hexes[n].land));
  const tail = t.geo.vertices[hex.corners[0]].edges.find((e) => !hex.edges.includes(e));
  t.line([...hex.edges, tail], 0);
  assert.equal(route(t, 0), 7);
  const y = blank(3), centre = y.geo.vertices.find((v) => v.nbrs.length === 3 && v.nbrs.every((n) => y.geo.vertices[n].nbrs.length === 3 && y.geo.vertices[n].land));
  const arms = centre.edges.map((e) => { const far = y.other(e, centre.id); return [e, y.geo.vertices[far].edges.find((x) => x !== e)]; });
  y.line(arms.flat(), 0);
  assert.equal(route(y, 0), 4, "three arms of two: the trail uses two of them");
});

test("Cities & Knights: an opponent's knight on the road cuts it, the owner's knight does not", () => {
  const t = blank(3, { ck: true }), c = t.chain(6);
  t.building(c.vertices[0], 0).line(c.edges, 0);
  t.knight(c.vertices[2], 0);
  assert.equal(route(t, 0), 6);
  t.knight(c.vertices[3], 1);
  assert.equal(route(t, 0), 3);
});

test("Seafarers: roads and ships form one trade route only through the player's own settlement", () => {
  const t = blank(3, { seafarers: true });
  let roads, ships, hub;
  for (const v of t.geo.vertices.filter((x) => x.coast)) {
    try { roads = t.chain(2, (e) => e.land && !e.sea, new Set(), v.id); ships = t.chain(3, (e) => e.sea, new Set(roads.vertices.slice(1)), v.id); hub = v.id; break; } catch { roads = null; }
  }
  assert.ok(roads && ships);
  t.line(roads.edges, 0, "road").line(ships.edges, 0, "ship");
  assert.equal(route(t, 0), 3, "no settlement at the junction: the ships alone");
  t.building(hub, 1);
  assert.equal(route(t, 0), 3, "an opponent's settlement does not join them");
  t.building(hub, 0);
  assert.equal(route(t, 0), 5);
  t.mainOf(0);
  assert.equal(holder(t), 0, "ships count toward the Longest Trade Route");
});

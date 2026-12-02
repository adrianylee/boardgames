import test from "node:test";
import assert from "node:assert/strict";
import game, { carryFactor } from "../public/games/sweet-day/rules.js";
import { CONFIG } from "../public/games/sweet-day/config.js";
import { MAP } from "../public/games/sweet-day/map.js";
import { circleHitsRect, dist, seededRng } from "../public/shared/geom.js";

const KEEPER = "keeper";
const SPOT = { x: 1000, y: 450 };
const DT = 50;
const FAR = [{ x: 1550, y: 40 }, { x: 1550, y: 860 }];
const NO_AXIS = { x: 0, y: 0 };

/** A quiet round: no candy on the field, no spawns, guards parked in a corner, grace over. */
function round(crew = 2, settings = {}) {
  const roster = { special: KEEPER, crew: Array.from({ length: crew }, (_, i) => `c${i}`) };
  const sim = game.init({ roster, settings, round: 1, rng: seededRng(5) });
  sim.candy = [];
  sim.spawnInMs = 1e9;
  sim.graceMs = 0;
  sim.guards.forEach((g, i) => Object.assign(g, FAR[i]));
  sim.collectors.forEach((c, i) => Object.assign(c, { x: SPOT.x, y: SPOT.y - 140 * i }));
  return sim;
}

const input = (axes, pressed = 0) => ({ axes, aim: null, held: 0, pressed });
const idle = () => input([NO_AXIS]);
const keeper = (a, b) => input([a, b]);

function step(sim, inputs = {}, ticks = 1) {
  const map = new Map(Object.entries(inputs));
  for (let i = 0; i < ticks; i++) game.step(sim, map, DT);
}
const stepOnce = (sim, inputs) => step(sim, inputs, 1);

const candyAt = (sim, x, y, extra = {}) => sim.candy.push({ id: sim.nextCandyId++, x, y, lockSeat: null, lockMs: 0, ...extra });

test("a collector picks candy up by touching it, and the candy leaves the field", () => {
  const sim = round(1);
  candyAt(sim, SPOT.x + 20, SPOT.y);
  candyAt(sim, SPOT.x + 300, SPOT.y);
  stepOnce(sim, { c0: idle() });
  assert.equal(sim.collectors[0].carried, 1);
  assert.equal(sim.candy.length, 1);
});

test("a collector cannot carry more than the carry cap", () => {
  const sim = round(1);
  sim.collectors[0].carried = CONFIG.carry.max;
  candyAt(sim, SPOT.x, SPOT.y);
  stepOnce(sim, { c0: idle() });
  assert.equal(sim.collectors[0].carried, CONFIG.carry.max);
  assert.equal(sim.candy.length, 1);
});

test("space drops all carried candy back into the arena near the collector, and the dropper cannot grab it at once", () => {
  const sim = round(2);
  const c = sim.collectors[0];
  c.carried = 6;
  stepOnce(sim, { c0: input([NO_AXIS], 1) });
  assert.equal(c.carried, 0, "hands are empty");
  assert.equal(sim.candy.length, 6, "all six are back on the field");
  for (const k of sim.candy) assert.ok(dist(k, c) <= CONFIG.candy.scatterMax + 1, "scattered near the drop spot");
  Object.assign(sim.candy[0], { x: c.x, y: c.y });
  step(sim, { c0: idle() }, 5);
  assert.equal(c.carried, 0, "own candy under the dropper is locked for a moment");
  step(sim, { c0: idle() }, Math.ceil(CONFIG.candy.lockMs / DT));
  assert.equal(c.carried, 1, "after the lock the dropper can pick it up again");
});

test("a teammate can grab candy someone else just dropped", () => {
  const sim = round(2);
  sim.collectors[0].carried = 3;
  Object.assign(sim.collectors[1], { x: sim.collectors[0].x + 5, y: sim.collectors[0].y });
  stepOnce(sim, { c0: input([NO_AXIS], 1), c1: idle() });
  Object.assign(sim.candy[0], { x: sim.collectors[1].x, y: sim.collectors[1].y });
  step(sim, { c0: idle(), c1: idle() }, 2);
  assert.equal(sim.collectors[1].carried, 1);
  assert.equal(sim.collectors[0].carried, 0);
});

test("slowdown grows with the candy carried and stops at the cap", () => {
  const speedWith = (carried) => {
    const sim = round(1);
    sim.collectors[0].carried = carried;
    const before = sim.collectors[0].x;
    stepOnce(sim, { c0: input([{ x: 1, y: 0 }]) });
    return ((sim.collectors[0].x - before) * 1000) / DT;
  };
  const speeds = [0, 1, 3, 6].map(speedWith);
  assert.ok(Math.abs(speeds[0] - CONFIG.collector.speed) < 1e-6, "empty-handed speed is the base speed");
  for (let i = 1; i < speeds.length; i++) assert.ok(speeds[i] < speeds[i - 1], `more candy is slower (${speeds})`);
  const floor = CONFIG.collector.speed * CONFIG.carry.minFactor;
  assert.ok(Math.abs(speedWith(CONFIG.carry.max) - floor) < 1e-6, "the slowest speed is the floor");
  assert.ok(speedWith(CONFIG.carry.max) > 0);
  assert.equal(carryFactor(500), CONFIG.carry.minFactor);
});

test("a collector walking into a basket banks everything it carries", () => {
  const sim = round(1);
  const basket = MAP.baskets[0];
  Object.assign(sim.collectors[0], { x: basket.x + 30, y: basket.y, carried: 7 });
  stepOnce(sim, { c0: idle() });
  assert.equal(sim.collectors[0].carried, 0);
  assert.equal(sim.banked, 7);
});

test("a guard touching a collector captures it: candy is dropped, the collector is out, then respawns safely and protected", () => {
  const sim = round(2);
  const c = sim.collectors[0];
  c.carried = 4;
  Object.assign(sim.guards[0], { x: c.x + 30, y: c.y });
  stepOnce(sim, { c0: idle() });
  assert.equal(sim.captures, 1);
  assert.equal(c.carried, 0);
  assert.equal(sim.candy.length, 4, "the carried candy is on the field again");
  assert.ok(c.downMs > 0);

  step(sim, { c0: idle() }, Math.floor(CONFIG.respawnDelayMs / DT) - 2);
  assert.ok(c.downMs > 0, "still waiting before the delay is over");
  Object.assign(sim.guards[0], FAR[0]);
  step(sim, { c0: idle() }, 3);
  assert.equal(c.downMs, 0, "back after the delay");
  assert.ok(c.invulnMs > 0, "briefly invulnerable");
  assert.ok(sim.guards.every((g) => dist(g, c) > CONFIG.captureRadius), "respawned outside both guards' capture radius");

  Object.assign(sim.guards[1], { x: c.x, y: c.y });
  stepOnce(sim, { c0: idle() });
  assert.equal(sim.captures, 1, "an invulnerable collector cannot be captured");
});

test("nobody is captured during the round-start grace period", () => {
  const sim = round(1);
  sim.graceMs = CONFIG.graceMs;
  Object.assign(sim.guards[0], { x: sim.collectors[0].x, y: sim.collectors[0].y });
  step(sim, { c0: idle() }, 10);
  assert.equal(sim.captures, 0);
  step(sim, { c0: idle() }, Math.ceil(CONFIG.graceMs / DT));
  assert.ok(sim.captures >= 1, "the guard on top of it captures once grace has ended");
});

test("a captured collector cannot be captured again while waiting", () => {
  const sim = round(1);
  Object.assign(sim.guards[0], { x: SPOT.x, y: SPOT.y });
  step(sim, { c0: idle() }, 10);
  assert.equal(sim.captures, 1);
});

test("the guards win at the capture limit and not before", () => {
  const sim = round(3);
  sim.collectors.forEach((c, i) => Object.assign(c, { x: 700 + i * 300, y: 800 }));
  for (let i = 0; i < CONFIG.captureLimit; i++) {
    assert.equal(game.outcome(sim, false), null, `no result after ${i} captures`);
    Object.assign(sim.guards[i % 2], { x: sim.collectors[i].x, y: sim.collectors[i].y });
    stepOnce(sim, {});
    Object.assign(sim.guards[i % 2], FAR[i % 2]);
  }
  assert.equal(sim.captures, CONFIG.captureLimit);
  assert.equal(game.outcome(sim, false)?.winner, "special");
});

test("either guard can capture", () => {
  for (const slot of [0, 1]) {
    const sim = round(1);
    Object.assign(sim.guards[slot], { x: SPOT.x, y: SPOT.y + CONFIG.captureRadius - 1 });
    stepOnce(sim, { c0: idle() });
    assert.equal(sim.captures, 1, `guard ${slot}`);
  }
});

test("the collectors win by banking the target: 20, 30, 40 and 50 for one to four collectors", () => {
  const targets = [1, 2, 3, 4].map((n) => round(n).target);
  assert.deepEqual(targets, [20, 30, 40, 50]);
  for (const crew of [1, 2, 3, 4]) {
    const sim = round(crew);
    sim.banked = sim.target - 1;
    Object.assign(sim.collectors[0], { x: MAP.baskets[2].x - 30, y: MAP.baskets[2].y, carried: 1 });
    assert.equal(game.outcome(sim, false), null, `${crew} collectors: one short is not a win`);
    stepOnce(sim, Object.fromEntries(sim.collectors.map((c) => [c.seat, idle()])));
    assert.equal(game.outcome(sim, false)?.winner, "crew", `${crew} collectors win at ${sim.target}`);
  }
});

test("the lobby candy setting scales the target", () => {
  const [few, normal, many] = ["few", "normal", "many"].map((candy) => round(2, { candy }).target);
  assert.ok(few < normal && normal < many);
  assert.equal(normal, 30);
});

test("when time runs out the guards win", () => {
  const sim = round(2);
  assert.equal(game.outcome(sim, false), null);
  assert.equal(game.outcome(sim, true)?.winner, "special");
});

test("the first result stands even if the other side would have scored on the same tick", () => {
  const sim = round(1);
  sim.banked = sim.target - 1;
  Object.assign(sim.collectors[0], { x: MAP.baskets[0].x + 20, y: MAP.baskets[0].y, carried: 1 });
  sim.captures = CONFIG.captureLimit - 1;
  Object.assign(sim.guards[0], { x: sim.collectors[0].x, y: sim.collectors[0].y });
  stepOnce(sim, { c0: idle() });
  assert.equal(game.outcome(sim, true)?.winner, "crew", "banking comes before capture inside a tick");
});

test("one keeper frame with two axes moves guard A and guard B independently", () => {
  const sim = round(1);
  Object.assign(sim.guards[0], { x: 1200, y: 540 });
  Object.assign(sim.guards[1], { x: 1200, y: 760 });
  const a0 = { ...sim.guards[0] }, b0 = { ...sim.guards[1] };
  stepOnce(sim, { [KEEPER]: keeper({ x: 1, y: 0 }, NO_AXIS) });
  assert.ok(sim.guards[0].x > a0.x && sim.guards[0].y === a0.y, "only A moved");
  assert.deepEqual({ x: sim.guards[1].x, y: sim.guards[1].y }, { x: b0.x, y: b0.y }, "B stayed");

  const a1 = { ...sim.guards[0] };
  stepOnce(sim, { [KEEPER]: keeper(NO_AXIS, { x: 0, y: -1 }) });
  assert.deepEqual({ x: sim.guards[0].x, y: sim.guards[0].y }, { x: a1.x, y: a1.y }, "A stayed");
  assert.ok(sim.guards[1].y < b0.y && sim.guards[1].x === b0.x, "only B moved");
});

test("the two guards can move in opposite directions on the same frame", () => {
  const sim = round(1);
  Object.assign(sim.guards[0], { x: 1200, y: 540 });
  Object.assign(sim.guards[1], { x: 1200, y: 540 });
  stepOnce(sim, { [KEEPER]: keeper({ x: 0, y: -1 }, { x: 0, y: 1 }) });
  assert.ok(sim.guards[0].y < 540 && sim.guards[1].y > 540);
  assert.ok(Math.abs(sim.guards[0].y - 540 + (sim.guards[1].y - 540)) < 1e-9, "equal and opposite");
});

test("collectors ignore the keeper's second axis and keeper input never moves a collector", () => {
  const sim = round(1);
  const before = { x: sim.collectors[0].x, y: sim.collectors[0].y };
  stepOnce(sim, { [KEEPER]: keeper({ x: 1, y: 0 }, { x: 1, y: 0 }) });
  assert.deepEqual({ x: sim.collectors[0].x, y: sim.collectors[0].y }, before);
});

test("avatars never exceed their speed limit, even with oversized or diagonal input", () => {
  const sim = round(1);
  Object.assign(sim.guards[0], { x: 1200, y: 540 });
  Object.assign(sim.guards[1], { x: 1200, y: 700 });
  const g0 = { ...sim.guards[0] }, c0 = { x: sim.collectors[0].x, y: sim.collectors[0].y };
  stepOnce(sim, { [KEEPER]: keeper({ x: 5, y: 5 }, NO_AXIS), c0: input([{ x: 9, y: 0 }]) });
  const gMax = (CONFIG.guard.speed * DT) / 1000, cMax = (CONFIG.collector.speed * DT) / 1000;
  assert.ok(dist(sim.guards[0], g0) <= gMax + 1e-9);
  assert.ok(dist(sim.collectors[0], c0) <= cMax + 1e-9);
  assert.ok(dist(sim.collectors[0], c0) > cMax * 0.9, "it does move at about full speed");
});

test("the lobby guard speed setting changes how fast the guards move", () => {
  const travel = (guards) => {
    const sim = round(1, { guards });
    Object.assign(sim.guards[0], { x: 1200, y: 540 });
    stepOnce(sim, { [KEEPER]: keeper({ x: 1, y: 0 }, NO_AXIS) });
    return sim.guards[0].x - 1200;
  };
  assert.ok(travel("calm") < travel("normal") && travel("normal") < travel("quick"));
});

test("hedges and trunks stop every avatar, and nobody leaves the world", () => {
  const hedge = MAP.hedges[2];
  const sim = round(1);
  Object.assign(sim.guards[0], { x: hedge.x + hedge.w / 2, y: hedge.y + hedge.h + CONFIG.guard.radius + 2 });
  Object.assign(sim.collectors[0], { x: hedge.x + hedge.w / 2, y: hedge.y - CONFIG.collector.radius - 2 });
  step(sim, { [KEEPER]: keeper({ x: 0, y: -1 }, NO_AXIS), c0: input([{ x: 0, y: 1 }]) }, 40);
  assert.ok(sim.guards[0].y >= hedge.y + hedge.h + CONFIG.guard.radius - 1e-6, "guard is held below the hedge");
  assert.ok(sim.collectors[0].y <= hedge.y - CONFIG.collector.radius + 1e-6, "collector is held above it");

  const edge = round(1);
  Object.assign(edge.guards[1], { x: 800, y: 800 });
  step(edge, { [KEEPER]: keeper(NO_AXIS, { x: 0, y: 1 }) }, 100);
  assert.ok(edge.guards[1].y <= MAP.height - CONFIG.guard.radius + 1e-6);
  for (const wall of MAP.walls) {
    for (const a of [...edge.guards, ...sim.guards, ...sim.collectors]) assert.ok(!circleHitsRect(a, 20, wall), "no avatar ends inside a wall");
  }
});

test("spawn points are inside the world, clear of walls, and far outside the guards' capture radius", () => {
  const { guards, collectors, respawn } = MAP.spawns;
  for (const s of [...guards, ...collectors, ...respawn]) {
    assert.ok(s.x > 30 && s.x < MAP.width - 30 && s.y > 30 && s.y < MAP.height - 30);
    for (const w of MAP.walls) assert.ok(!circleHitsRect(s, CONFIG.guard.radius, w), `spawn ${s.x},${s.y} clear of walls`);
  }
  for (const s of [...collectors, ...respawn.slice(0, 4)]) {
    for (const g of guards) assert.ok(dist(s, g) > CONFIG.captureRadius * 5, "starting spawns are far from the guards");
  }
  for (const s of respawn) for (const g of guards) assert.ok(dist(s, g) > CONFIG.captureRadius * 3);
});

test("a respawning collector avoids the spot the guards are camping", () => {
  for (const camp of MAP.spawns.respawn) {
    const sim = round(1);
    const c = sim.collectors[0];
    Object.assign(sim.guards[0], camp);
    Object.assign(sim.guards[1], { x: camp.x + 20, y: camp.y });
    Object.assign(c, { carried: 0, downMs: DT });
    stepOnce(sim, { c0: idle() });
    assert.equal(c.downMs, 0);
    assert.ok(sim.guards.every((g) => dist(g, c) > CONFIG.captureRadius * 3), `respawn near ${camp.x},${camp.y} is safe`);
  }
});

test("every spawn, basket and candy source is reachable by a guard-sized avatar", () => {
  const cell = 10, cols = MAP.width / cell, rows = MAP.height / cell, r = CONFIG.guard.radius;
  const open = (cx, cy) => {
    const p = { x: cx * cell + cell / 2, y: cy * cell + cell / 2 };
    return p.x >= r && p.y >= r && p.x <= MAP.width - r && p.y <= MAP.height - r && !MAP.walls.some((w) => circleHitsRect(p, r, w));
  };
  const seen = new Uint8Array(cols * rows);
  const start = MAP.spawns.guards[0];
  const queue = [[Math.floor(start.x / cell), Math.floor(start.y / cell)]];
  seen[queue[0][1] * cols + queue[0][0]] = 1;
  while (queue.length) {
    const [cx, cy] = queue.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || seen[ny * cols + nx] || !open(nx, ny)) continue;
      seen[ny * cols + nx] = 1;
      queue.push([nx, ny]);
    }
  }
  const reach = (p) => seen[Math.floor(p.y / cell) * cols + Math.floor(p.x / cell)] === 1;
  for (const p of [...MAP.spawns.guards, ...MAP.spawns.collectors, ...MAP.spawns.respawn, ...MAP.baskets, ...MAP.patches]) assert.ok(reach(p), `${p.x},${p.y} reachable`);
});

test("candy starts on the field and keeps growing from trees and patches, up to the field cap", () => {
  const sim = game.init({ roster: { special: KEEPER, crew: ["c0", "c1"] }, settings: {}, round: 1, rng: seededRng(9) });
  const start = sim.candy.length;
  assert.ok(start >= 5, "candy is there at round start");
  step(sim, { c0: idle(), c1: idle() }, Math.ceil((CONFIG.candy.spawnEveryMs * 3) / DT));
  assert.ok(sim.candy.length > start, "new candy appears over time");
  step(sim, { c0: idle(), c1: idle() }, 1500);
  assert.ok(sim.candy.length <= sim.fieldCap, "never past the cap");
  for (const k of sim.candy) {
    for (const w of MAP.walls) assert.ok(!circleHitsRect(k, CONFIG.candy.radius, w), "candy never grows inside a wall");
    assert.ok(k.x > 0 && k.x < MAP.width && k.y > 0 && k.y < MAP.height);
  }
});

test("views carry the viewer's own avatars as `me`: both guards for the keeper, one body for a collector", () => {
  const sim = round(2);
  const keeperView = game.view(sim, { seat: KEEPER, role: "special" });
  assert.deepEqual(keeperView.me.map((m) => m.id), ["guard-A", "guard-B"]);
  assert.equal(keeperView.self, null);
  const mine = game.view(sim, { seat: "c1", role: "crew" });
  assert.deepEqual(mine.me.map((m) => m.id), ["c1"]);
  assert.deepEqual([mine.me[0].x, mine.me[0].y], [sim.collectors[1].x, sim.collectors[1].y]);
  assert.equal(mine.self?.carried, 0);
  assert.deepEqual(game.view(sim, { seat: "bench", role: "bench" }).me, []);
  for (const v of [keeperView, mine]) assert.deepEqual(JSON.parse(JSON.stringify(v)), v);
  assert.deepEqual(game.secrets(sim, { seat: "c0", role: "crew" }), []);
});

test("team pings reach collectors and the bench but never the keeper, and bad pings are ignored", () => {
  const sim = round(2);
  game.ping(sim, "c0", { x: 400, y: 300 });
  game.ping(sim, "c1", { x: Number.NaN, y: 3 });
  game.ping(sim, KEEPER, { x: 10, y: 10 });
  const pings = (viewer) => game.view(sim, viewer).pings;
  assert.deepEqual(pings({ seat: "c1", role: "crew" }).map((p) => [p.x, p.y]), [[400, 300]]);
  assert.equal(pings({ seat: "b", role: "bench" }).length, 1);
  assert.equal(pings({ seat: KEEPER, role: "special" }).length, 0);
  step(sim, {}, Math.ceil(CONFIG.ping.ttlMs / DT) + 1);
  assert.equal(pings({ seat: "c1", role: "crew" }).length, 0, "pings fade");
});

test("a collector who leaves for good puts its candy back on the field", () => {
  const sim = round(2);
  sim.collectors[1].carried = 5;
  game.dropSeat(sim, "c1");
  assert.equal(sim.collectors.length, 1);
  assert.equal(sim.candy.length, 5);
});

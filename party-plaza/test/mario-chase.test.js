import test from "node:test";
import assert from "node:assert/strict";
import game from "../public/games/mario-chase/rules.js";
import { CONFIG } from "../public/games/mario-chase/config.js";
import { MAP, zoneAt } from "../public/games/mario-chase/map.js";
import { circleHitsRect, dist, hasLineOfSight, pointInRect, seededRng } from "../public/shared/geom.js";

const TICK = 50;
const R = CONFIG.radius;
const RUNNER = { seat: "R", role: "special" };
const C0 = { seat: "C0", role: "crew" };
const C1 = { seat: "C1", role: "crew" };
const BENCH = { seat: "B", role: "bench" };

function start(crew = 2, settings = {}, seed = 1) {
  const roster = { special: "R", crew: Array.from({ length: crew }, (_, i) => `C${i}`) };
  return game.init({ roster, settings: { clues: "normal", sight: "normal", ...settings }, round: 1, rng: seededRng(seed) });
}

/** One step with the given per-seat axes; everyone else idles. */
function step(sim, axes = {}) {
  const inputs = new Map([sim.runner, ...sim.chasers].map((b) => [b.seat, { axes: [axes[b.seat] ?? { x: 0, y: 0 }], aim: null, held: 0, pressed: 0 }]));
  game.step(sim, inputs, TICK);
  return game.outcome(sim, false);
}

function run(sim, ms, axes = {}) {
  let outcome = null;
  for (let t = 0; t < ms && !outcome; t += TICK) outcome = step(sim, axes);
  return outcome;
}

const place = (b, x, y) => Object.assign(b, { x, y, hop: null });
const chaser = (sim, seat) => sim.chasers.find((c) => c.seat === seat);
const json = (v) => JSON.parse(JSON.stringify(v));

/** Every numeric x/y-style pair or adjacent array pair in a payload within `tol` of the point. */
function locates(payload, p, tol = 1) {
  const hits = [];
  const walk = (n) => {
    if (Array.isArray(n)) {
      for (let i = 0; i + 1 < n.length; i++) if (typeof n[i] === "number" && typeof n[i + 1] === "number" && Math.abs(n[i] - p.x) <= tol && Math.abs(n[i + 1] - p.y) <= tol) hits.push(n);
      n.forEach(walk);
    } else if (n && typeof n === "object") {
      for (const [k, v] of Object.entries(n)) {
        if (typeof v !== "number") continue;
        for (let i = 0; i < k.length; i++) {
          if (k[i] !== "x" && k[i] !== "X") continue;
          const twin = n[k.slice(0, i) + (k[i] === "x" ? "y" : "Y") + k.slice(i + 1)];
          if (typeof twin === "number" && Math.abs(v - p.x) <= tol && Math.abs(twin - p.y) <= tol) hits.push(n);
        }
      }
      Object.values(n).forEach(walk);
    }
  };
  walk(payload);
  return hits;
}

/** The sight rule from DESIGN.md decision 7, written out independently of rules.js. */
const sightBlockers = [...MAP.walls, ...MAP.hedges];
const canSee = (sim, c) => dist(c, sim.runner) <= sim.sight && hasLineOfSight(c, sim.runner, sightBlockers);

// ---- win conditions -------------------------------------------------------------------------

test("a runner who survives to the timer wins the round", () => {
  const sim = start(4);
  assert.equal(run(sim, CONFIG.match.roundMs), null, "no outcome while the clock runs and nobody touches");
  const outcome = game.outcome(sim, true);
  assert.equal(outcome.winner, "special");
  assert.match(outcome.headline, /slipped away/);
  assert.deepEqual(game.view(sim, C0).runner, { slot: 0, x: Math.round(sim.runner.x), y: Math.round(sim.runner.y), air: 0 }, "time up reveals where the runner was");
});

test("contact by any chaser after the grace ends the round for the chasers", () => {
  const sim = start(3);
  run(sim, CONFIG.spawnGraceMs);
  place(sim.runner, 300, 420);
  place(chaser(sim, "C2"), 300 + CONFIG.tagRadius + 30, 420);
  assert.equal(step(sim), null, "out of reach is not a tag");
  const outcome = run(sim, 500, { C2: { x: -1, y: 0 } });
  assert.equal(outcome.winner, "crew");
  assert.match(outcome.headline, /Tagged in the Blue Court at 0:0\d!/);
  const end = game.view(sim, C0).end;
  assert.equal(end.kind, "tag");
  assert.equal(end.slot, 2);
  assert.equal(game.view(sim, { seat: "C2", role: "crew" }).end.mine, true);
  const frozen = { ...sim.runner };
  step(sim, { R: { x: 1, y: 0 } });
  assert.deepEqual({ x: sim.runner.x, y: sim.runner.y }, { x: frozen.x, y: frozen.y }, "the sim freezes after a tag");
});

test("no tag counts during the spawn grace", () => {
  const sim = start(2);
  place(sim.runner, 300, 420);
  place(chaser(sim, "C0"), 300, 420);
  assert.equal(run(sim, CONFIG.spawnGraceMs - TICK), null);
  assert.equal(sim.clockMs, CONFIG.spawnGraceMs - TICK);
  assert.equal(game.view(sim, RUNNER).graceMs, TICK);
  assert.equal(step(sim).winner, "crew", "the first tick after the grace tags");
});

test("spawns are safe: inside the world, clear of walls and pads, and far from every chaser spawn", () => {
  const spawnGap = Math.max(...CONFIG.speed.chaser) * (CONFIG.spawnGraceMs / 1000) + CONFIG.tagRadius;
  for (const s of [...CONFIG.spawns.runner, ...CONFIG.spawns.chaser]) {
    assert.ok(s.x >= R && s.x <= MAP.width - R && s.y >= R && s.y <= MAP.height - R, JSON.stringify(s));
    assert.ok(MAP.walls.every((w) => !circleHitsRect(s, R, w)), `spawn ${JSON.stringify(s)} overlaps a wall`);
    assert.ok(MAP.pads.every((p) => dist(s, p) > p.r + R), `spawn ${JSON.stringify(s)} sits on a pad`);
  }
  for (const r of CONFIG.spawns.runner) for (const c of CONFIG.spawns.chaser) assert.ok(dist(r, c) > spawnGap, "a chaser running straight at a standing runner cannot arrive before the grace ends");
});

// ---- movement -------------------------------------------------------------------------------

test("walls stop avatars and no avatar ever overlaps one", () => {
  const sim = start(1);
  const tower = MAP.walls[2];
  const c = chaser(sim, "C0");
  place(c, tower.x - R - 60, tower.y + tower.h / 2);
  run(sim, 2000, { C0: { x: 1, y: 0 } });
  assert.ok(Math.abs(c.x - (tower.x - R)) < 0.01, `pressed flush against the tower, at ${c.x}`);
  const rng = seededRng(5);
  for (let t = 0; t < 4000; t++) {
    const turn = () => ({ x: rng() * 2 - 1, y: rng() * 2 - 1 });
    if (step(sim, { R: turn(), C0: turn() })) break;
    for (const b of [sim.runner, c]) {
      if (b.hop) continue;
      for (const w of MAP.walls) assert.ok(!circleHitsRect(b, R - 0.01, w), `tick ${t}: ${b.seat} overlaps a wall at ${b.x},${b.y}`);
      assert.ok(b.x >= R - 1e-9 && b.x <= MAP.width - R + 1e-9 && b.y >= R - 1e-9 && b.y <= MAP.height - R + 1e-9);
    }
  }
});

test("walking speed never exceeds the role's speed times the fastest terrain", () => {
  const sim = start(2);
  const fastest = Math.max(1, CONFIG.terrain.strip.speed, CONFIG.terrain.mud.speed, CONFIG.terrain.hedge.speed);
  const limit = { R: CONFIG.speed.runner, C0: sim.chaserSpeed, C1: sim.chaserSpeed };
  const rng = seededRng(9);
  for (let t = 0; t < 3000; t++) {
    const before = new Map([sim.runner, ...sim.chasers].map((b) => [b.seat, { x: b.x, y: b.y, air: !!b.hop }]));
    const big = () => ({ x: (rng() * 2 - 1) * 5, y: (rng() * 2 - 1) * 5 });
    if (step(sim, { R: big(), C0: big(), C1: big() })) break;
    for (const b of [sim.runner, ...sim.chasers]) {
      const was = before.get(b.seat);
      if (was.air || b.hop) continue;
      assert.ok(dist(was, b) <= (limit[b.seat] * fastest * TICK) / 1000 + 1e-6, `tick ${t}: ${b.seat} moved ${dist(was, b)}`);
    }
  }
  const plain = start(2);
  place(plain.runner, 300, 420);
  step(plain, { R: { x: 1, y: 0 } });
  assert.ok(Math.abs(plain.runner.x - (300 + (CONFIG.speed.runner * TICK) / 1000)) < 1e-9, "plain floor moves at exactly the configured speed");
});

test("terrain changes speed: strips speed up, mud and hedges slow down", () => {
  const moved = (x, y, axis) => {
    const sim = start(1);
    place(sim.runner, x, y);
    step(sim, { R: axis });
    return dist({ x, y }, sim.runner);
  };
  const strip = MAP.patches.find((p) => p.kind === "strip" && p.w > p.h);
  const mud = MAP.patches.find((p) => p.kind === "mud");
  const hedge = MAP.hedges.find((h) => h.h > h.w);
  const base = moved(300, 420, { x: 1, y: 0 });
  const onStrip = moved(strip.x + 40, strip.y + strip.h / 2, { x: 1, y: 0 });
  const onMud = moved(mud.x + 20, mud.y + mud.h / 2, { x: 1, y: 0 });
  const inHedge = moved(hedge.x + hedge.w / 2, hedge.y + 20, { x: 0, y: 1 });
  assert.ok(Math.abs(onStrip / base - CONFIG.terrain.strip.speed) < 1e-9, `strip ${onStrip} vs ${base}`);
  assert.ok(Math.abs(onMud / base - CONFIG.terrain.mud.speed) < 1e-9, `mud ${onMud} vs ${base}`);
  assert.ok(Math.abs(inHedge / base - CONFIG.terrain.hedge.speed) < 1e-9, `hedge ${inHedge} vs ${base}`);
  assert.ok(onStrip > base && base > onMud && base > inHedge);
});

test("a hop pad flies its user one way to the landing spot, and an airborne runner cannot be tagged", () => {
  const sim = start(1);
  run(sim, CONFIG.spawnGraceMs);
  const pad = MAP.pads[0];
  place(sim.runner, pad.x - pad.r - R, pad.y);
  for (let t = 0; t < 10 && !sim.runner.hop; t++) step(sim, { R: { x: 1, y: 0 } });
  assert.ok(sim.runner.hop, "stepping onto the pad starts a hop");
  const mid = { x: (pad.x + pad.to.x) / 2, y: (pad.y + pad.to.y) / 2 };
  let tagged = null;
  for (let t = 0; t < 200 && sim.runner.hop; t++) {
    if (dist(sim.runner, pad.to) > 200) place(chaser(sim, "C0"), sim.runner.x, sim.runner.y);
    tagged ??= step(sim);
    if (dist(sim.runner, mid) < 60) assert.ok(game.view(sim, RUNNER).me.air > 0.9, "the runner is high in the air mid-flight");
  }
  assert.equal(tagged, null, "nobody tags a runner in the air");
  assert.deepEqual({ x: sim.runner.x, y: sim.runner.y }, pad.to);
  assert.ok(MAP.pads.every((p) => dist(pad.to, p) > p.r + R), "the landing spot is not itself a pad, so the trip is one way");
  for (const p of MAP.pads) for (const w of MAP.walls) assert.ok(!circleHitsRect(p.to, R, w) && !circleHitsRect(p, p.r, w), `pad ${p.id} is clear of walls`);
});

// ---- information ----------------------------------------------------------------------------

test("every view includes me: the runner itself, the chaser's own body, and null for the bench", () => {
  const sim = start(2);
  place(sim.runner, 1300, 600);
  place(chaser(sim, "C1"), 200, 200);
  assert.deepEqual(game.view(sim, RUNNER).me, { slot: 0, x: 1300, y: 600, air: 0 });
  assert.deepEqual(game.view(sim, C1).me, { slot: 1, x: 200, y: 200, air: 0 });
  assert.equal(game.view(sim, BENCH).me, null);
});

test("a chaser sees the runner only inside its sight radius with a clear line", () => {
  const sim = start(2);
  const c = chaser(sim, "C0");
  place(c, 300, 420);
  place(chaser(sim, "C1"), 120, 820);

  place(sim.runner, 300 + sim.sight - 20, 420);
  assert.ok(hasLineOfSight(c, sim.runner, sightBlockers), "precondition: nothing in the way");
  const inSight = game.view(sim, C0);
  assert.deepEqual(inSight.runner, { slot: 0, x: 580, y: 420, air: 0 });
  assert.deepEqual(game.secrets(sim, C0), []);
  assert.equal(game.view(sim, C1).runner, null, "a teammate's sight is not shared");

  place(sim.runner, 300 + sim.sight + 20, 420);
  const tooFar = json(game.view(sim, C0));
  assert.equal(tooFar.runner, null);
  assert.deepEqual(locates(tooFar, sim.runner), [], "no coordinates of the runner anywhere in the payload");
  assert.equal(tooFar.band, "near");
  assert.deepEqual(game.secrets(sim, C0), [{ x: sim.runner.x, y: sim.runner.y }]);

  const hedge = MAP.hedges[0];
  place(c, hedge.x - 50, hedge.y + 70);
  place(sim.runner, hedge.x + hedge.w + 50, hedge.y + 70);
  assert.ok(dist(c, sim.runner) < sim.sight && hasLineOfSight(c, sim.runner, MAP.walls), "precondition: close, and no wall between");
  const behindHedge = json(game.view(sim, C0));
  assert.equal(behindHedge.runner, null, "a hedge blocks sight");
  assert.deepEqual(locates(behindHedge, sim.runner), []);

  place(sim.runner, hedge.x + hedge.w / 2, hedge.y + 70);
  place(c, hedge.x - R - 2, hedge.y + 70);
  assert.equal(game.view(sim, C0).runner, null, "a runner inside a hedge is hidden even at arm's length");

  assert.equal(game.view(sim, BENCH).runner, null, "the bench never sees the runner during play");
  for (const v of [C0, C1, BENCH]) assert.equal("minimap" in game.view(sim, v), false, `${v.role} gets no minimap`);
  const special = game.view(sim, RUNNER);
  assert.equal(special.chasers.length, 2);
  assert.ok(Math.abs(special.minimap.runner.x - sim.runner.x) <= 2 && Math.abs(special.minimap.runner.y - sim.runner.y) <= 2, "the runner's minimap shows itself");
});

test("the sight setting changes the radius", () => {
  for (const [sight, r] of Object.entries(CONFIG.sight)) {
    const sim = start(1, { sight });
    place(chaser(sim, "C0"), 300, 420);
    place(sim.runner, 300 + r - 1, 420);
    assert.ok(hasLineOfSight(chaser(sim, "C0"), sim.runner, sightBlockers), `${sight}: precondition, a clear line`);
    assert.ok(game.view(sim, C0).runner, `${sight}: just inside`);
    place(sim.runner, 300 + r + 1, 420);
    assert.equal(game.view(sim, C0).runner, null, `${sight}: just outside`);
  }
});

test("the distance band follows the configured thresholds from that chaser", () => {
  const sim = start(2);
  place(chaser(sim, "C0"), 100, 100);
  place(chaser(sim, "C1"), 1500, 800);
  const bandAt = (d) => {
    place(sim.runner, 100, 100 + d);
    return game.view(sim, C0).band;
  };
  assert.equal(bandAt(CONFIG.band.near - 1), "near");
  assert.equal(bandAt(CONFIG.band.near + 1), "mid");
  assert.equal(bandAt(CONFIG.band.mid - 1), "mid");
  place(sim.runner, 100 + CONFIG.band.mid + 1, 100);
  assert.equal(game.view(sim, C0).band, "far");
  place(sim.runner, 100, 100);
  assert.deepEqual([game.view(sim, C0).band, game.view(sim, C1).band], ["near", "far"], "each chaser's band is its own distance");
  assert.equal(game.view(sim, BENCH).band, null);
  assert.equal("band" in game.view(sim, RUNNER), false);
});

test("the zone clue refreshes only on its cadence, never in between", () => {
  for (const [pace, every] of Object.entries(CONFIG.clue.everyMs)) {
    const sim = start(1, { clues: pace });
    const spawnZone = zoneAt(sim.runner).id;
    const rng = seededRng(3);
    let last = game.view(sim, C0).zone;
    assert.equal(last.id, spawnZone);
    assert.deepEqual(Object.keys(last).sort(), ["color", "id", "label"]);
    let changes = 0;
    for (let t = 1; t <= 600; t++) {
      if (t % 40 === 0) place(sim.runner, 60 + rng() * 1480, 60 + rng() * 780);
      step(sim);
      const v = game.view(sim, C0);
      if (v.zone.id !== last.id) {
        changes++;
        assert.equal(sim.clockMs % every, 0, `${pace}: the clue changed at ${sim.clockMs} ms, off its ${every} ms cadence`);
      }
      if (sim.clockMs % every === 0) assert.equal(v.zone.id, zoneAt(sim.runner).id, `${pace}: a refresh reads the runner's zone`);
      assert.ok(v.clueInMs > 0 && v.clueInMs <= every);
      last = v.zone;
    }
    assert.ok(changes > 2, `${pace}: the clue moved ${changes} times`);
  }
});

test("callouts reach the chasers and the bench, never the runner", () => {
  const sim = start(3);
  run(sim, 200);
  game.ping(sim, "C0", { zone: "pink" });
  game.ping(sim, "C1", { x: 640.4, y: 222 });
  game.ping(sim, "R", { zone: "blue", x: 1, y: 2 });
  game.ping(sim, "C2", { zone: "nowhere" });
  game.ping(sim, "C2", {});
  for (const v of [C1, BENCH, { seat: "C2", role: "crew" }]) {
    assert.deepEqual(game.view(sim, v).pings.map((p) => [p.slot, p.zone?.label ?? null, p.x, p.y]), [[0, "Pink Garden", null, null], [1, null, 640, 222]], v.seat);
  }
  assert.equal("pings" in game.view(sim, RUNNER), false, "the runner hears no callouts");
  assert.equal(sim.pings.length, 2, "the runner's own ping and malformed pings are dropped");
  run(sim, CONFIG.ping.ttlMs);
  assert.deepEqual(game.view(sim, C1).pings, [], "callouts expire after their ttl");
});

test("a dropped chaser leaves the plaza and then watches as the bench", () => {
  const sim = start(3);
  game.dropSeat(sim, "C1");
  assert.deepEqual(sim.chasers.map((c) => c.seat), ["C0", "C2"]);
  const v = game.view(sim, { seat: "C1", role: "bench" });
  assert.equal(v.me, null);
  assert.equal(v.chasers.length, 2);
});

test("over a long fuzzed hunt, no chaser or bench payload ever locates an unseen runner", () => {
  let seen = 0, hidden = 0, rounds = 0;
  for (const seed of [21, 22, 23]) {
    const rng = seededRng(seed);
    let sim = start(4, { sight: ["short", "normal", "long"][seed % 3] }, seed);
    const wander = new Map();
    for (let t = 0; t < 5000; t++) {
      const axes = {};
      for (const b of [sim.runner, ...sim.chasers]) {
        let w = wander.get(b.seat);
        if (!w || t >= w.until) wander.set(b.seat, (w = { x: rng() * 2 - 1, y: rng() * 2 - 1, until: t + 5 + Math.floor(rng() * 30) }));
        if (b !== sim.runner && rng() < 0.6) {
          const dx = sim.runner.x - b.x, dy = sim.runner.y - b.y, n = Math.hypot(dx, dy) || 1;
          axes[b.seat] = { x: dx / n + w.x * 0.6, y: dy / n + w.y * 0.6 };
        } else axes[b.seat] = { x: w.x, y: w.y };
      }
      if (rng() < 0.03) game.ping(sim, `C${Math.floor(rng() * 4)}`, rng() < 0.5 ? { zone: MAP.zones[Math.floor(rng() * 6)].id } : { x: rng() * 1600, y: rng() * 900 });
      const decided = step(sim, axes);
      for (const viewer of [...sim.chasers.map((c) => ({ seat: c.seat, role: "crew" })), BENCH]) {
        const payload = json(game.view(sim, viewer));
        const me = sim.chasers.find((c) => c.seat === viewer.seat);
        const visible = !!sim.end || (!!me && canSee(sim, me));
        if (visible) { seen++; continue; }
        hidden++;
        assert.equal(payload.runner, null, `tick ${t}: ${viewer.seat} got a runner body without sight`);
        assert.equal(payload.minimap, undefined);
        const hits = locates(payload, sim.runner);
        assert.deepEqual(hits, [], `seed ${seed} tick ${t}: ${viewer.seat} payload locates the runner at ${sim.runner.x},${sim.runner.y}`);
        assert.deepEqual(game.secrets(sim, viewer), [{ x: sim.runner.x, y: sim.runner.y }], "the oracle agrees the runner is secret");
      }
      if (decided) {
        rounds++;
        sim = start(4, {}, seed + t);
      }
    }
  }
  assert.ok(seen > 500 && hidden > 5000, `the hunt exercised both sides of the rule: seen ${seen}, hidden ${hidden}, rounds ${rounds}`);
});

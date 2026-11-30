import test from "node:test";
import assert from "node:assert/strict";
import game from "../public/games/ghost-mansion/rules.js";
import { CONFIG } from "../public/games/ghost-mansion/config.js";
import { MAP } from "../public/games/ghost-mansion/map.js";
import { angleDiff, circleHitsRect, dist, hasLineOfSight, seededRng } from "../public/shared/geom.js";

const DT = 50;
const BEAM = 1, USE = 2, DASH = 1;
const GHOST = "g";
const idle = () => ({ axes: [{ x: 0, y: 0 }], aim: null, held: 0, pressed: 0 });

function start(crewCount = 2, settings = { battery: "normal", lights: "dim" }, seed = 1) {
  const roster = { special: GHOST, crew: Array.from({ length: crewCount }, (_, i) => `h${i + 1}`) };
  return game.init({ roster, settings, round: 1, rng: seededRng(seed) });
}
const hunter = (sim, seat) => sim.hunters.find((h) => h.seat === seat);
const put = (o, x, y) => Object.assign(o, { x, y });

/** Steps `ticks` times; `per` maps a seat to its TickInput, every other seat idles. */
function run(sim, per = {}, ticks = 1) {
  for (let i = 0; i < ticks; i++) {
    const inputs = new Map([GHOST, ...sim.hunters.map((h) => h.seat)].map((seat) => [seat, { ...idle(), ...(per[seat] ?? {}) }]));
    game.step(sim, inputs, DT);
  }
}
const ticksFor = (ms) => Math.round(ms / DT);
/** Idles everyone through the spawn grace, with the ghost parked far from the hunters. */
function pastGrace(sim) {
  run(sim, {}, ticksFor(CONFIG.spawnGraceMs) + 1);
  assert.ok(sim.t > CONFIG.spawnGraceMs);
}
/** Hunter h1 in the Grand Hall aiming east at the ghost 200 units away, nothing in between. */
function lineUp(sim) {
  put(hunter(sim, "h1"), 560, 300);
  put(sim.ghost, 760, 300);
  return { aim: 0, held: BEAM };
}
const viewOf = (sim, seat, role) => JSON.parse(JSON.stringify(game.view(sim, { seat, role })));

/** Every numeric x/y pair anywhere in a payload. */
function* pairs(node) {
  if (Array.isArray(node)) for (const c of node) yield* pairs(c);
  else if (node && typeof node === "object") {
    if (typeof node.x === "number" && typeof node.y === "number") yield node;
    for (const c of Object.values(node)) yield* pairs(c);
  }
}
const locates = (payload, p) => [...pairs(payload)].some((q) => Math.abs(q.x - p.x) <= 0.5 && Math.abs(q.y - p.y) <= 0.5);

test("a hunter's view holds no ghost until a beam finds it, then keeps it only for the afterglow", () => {
  const sim = start(2);
  pastGrace(sim);
  put(hunter(sim, "h1"), 560, 300);
  put(sim.ghost, 760, 300);
  run(sim);
  for (const [seat, role] of [["h1", "crew"], ["h2", "crew"], ["bench", "bench"]]) {
    const v = viewOf(sim, seat, role);
    assert.equal(v.ghost, null, `${role} sees no ghost object while it is unlit`);
    assert.equal(locates(v, sim.ghost), false, `${role} payload has no ghost coordinates`);
  }
  const g = viewOf(sim, GHOST, "special");
  assert.deepEqual([g.ghost.x, g.ghost.y], [760, 300], "the ghost sees itself");
  assert.deepEqual(g.hunters.map((h) => h.id), ["h1", "h2"], "the ghost sees every hunter");

  run(sim, { h1: { aim: 0, held: BEAM } });
  const lit = viewOf(sim, "h2", "crew");
  assert.deepEqual([lit.ghost.x, lit.ghost.y, lit.ghost.lit], [Math.round(sim.ghost.x), Math.round(sim.ghost.y), true], "one beam reveals the ghost to every hunter");
  assert.ok(viewOf(sim, "bench", "bench").ghost, "the bench watches with the crew");

  run(sim, {}, ticksFor(CONFIG.reveal.afterglowMs) - 1);
  assert.ok(viewOf(sim, "h1", "crew").ghost, "still shown during the afterglow");
  run(sim, {}, 2);
  assert.equal(viewOf(sim, "h1", "crew").ghost, null, "gone once the afterglow ends");
  assert.deepEqual(game.secrets(sim, { seat: "h1", role: "crew" }), [{ x: sim.ghost.x, y: sim.ghost.y }]);
  assert.deepEqual(game.secrets(sim, { seat: GHOST, role: "special" }), []);
});

test("a beam drains ghost hp per second, beams stack, and shining drains the battery", () => {
  const sim = start(2);
  pastGrace(sim);
  const beam = lineUp(sim);
  const hp0 = sim.ghost.hp;
  run(sim, { h1: beam }, 20);
  assert.ok(Math.abs(hp0 - sim.ghost.hp - CONFIG.flashlight.dps) < 0.01, `one second of one beam costs ${CONFIG.flashlight.dps} hp`);
  assert.ok(Math.abs(hunter(sim, "h1").battery - (100 - 100 / CONFIG.battery.seconds.normal)) < 0.01, "a second of shining costs 1/10 of a normal battery");
  assert.equal(hunter(sim, "h2").battery, 100, "an idle flashlight keeps its charge");

  put(hunter(sim, "h2"), 560, 360);
  put(sim.ghost, 760, 300);
  const hp1 = sim.ghost.hp;
  run(sim, { h1: beam, h2: { aim: Math.atan2(-60, 200), held: BEAM } }, 10);
  assert.ok(Math.abs(hp1 - sim.ghost.hp - CONFIG.flashlight.dps) < 0.5, "two beams for half a second cost as much as one beam for a second");
});

test("an empty battery gives no light and no damage", () => {
  const sim = start(1, { battery: "short", lights: "dim" });
  pastGrace(sim);
  const beam = lineUp(sim);
  run(sim, { h1: { aim: Math.PI, held: BEAM } }, ticksFor(CONFIG.battery.seconds.short * 1000) + 1);
  assert.equal(hunter(sim, "h1").battery, 0);
  const hp = sim.ghost.hp;
  run(sim, { h1: beam }, 10);
  assert.equal(sim.ghost.hp, hp);
  assert.equal(viewOf(sim, "h1", "crew").ghost, null);
});

test("holding E on a station pad recharges, two hunters on one pad split its output, and the pool runs dry", () => {
  const sim = start(3);
  const pad = MAP.stations[0];
  for (const h of sim.hunters) h.battery = 0;
  put(hunter(sim, "h1"), pad.x, pad.y);
  run(sim, { h1: { held: USE } }, 20);
  assert.ok(Math.abs(hunter(sim, "h1").battery - CONFIG.battery.rechargePerS) < 0.6, "one hunter alone gets the whole output");
  put(hunter(sim, "h2"), pad.x + 10, pad.y);
  const [b1, b2] = [hunter(sim, "h1").battery, hunter(sim, "h2").battery];
  run(sim, { h1: { held: USE }, h2: { held: USE } }, 10);
  const g1 = hunter(sim, "h1").battery - b1, g2 = hunter(sim, "h2").battery - b2;
  assert.ok(Math.abs(g1 - g2) < 1e-9 && Math.abs(g1 - CONFIG.battery.rechargePerS / 4) < 0.5, "two users get half each");
  put(hunter(sim, "h3"), pad.x, pad.y + 10);
  run(sim, {}, 20);
  assert.equal(hunter(sim, "h3").battery, 0, "standing on the pad without E does nothing");
  run(sim, { h1: { held: USE }, h2: { held: USE }, h3: { held: USE } }, 200);
  const total = sim.hunters.reduce((s, h) => s + h.battery, 0);
  assert.ok(total < 300 && game.view(sim, { seat: "h1", role: "crew" }).stations[0].charge < 20, "a station holds a finite pool");
});

test("walls block the beam: no damage and no reveal through a wall", () => {
  const sim = start(1);
  pastGrace(sim);
  put(hunter(sim, "h1"), 380, 350);
  put(sim.ghost, 480, 350);
  const hp = sim.ghost.hp;
  run(sim, { h1: { aim: 0, held: BEAM } }, 20);
  assert.equal(sim.ghost.hp, hp);
  assert.equal(viewOf(sim, "h1", "crew").ghost, null);
  put(hunter(sim, "h1"), 380, 235);
  put(sim.ghost, 480, 235);
  run(sim, { h1: { aim: 0, held: BEAM } }, 20);
  assert.ok(sim.ghost.hp < hp, "the same shot through the doorway lands");
});

test("sustained contact downs a hunter, breaking contact resets the meter, and a beam stops the grab", () => {
  const sim = start(2);
  pastGrace(sim);
  const h1 = put(hunter(sim, "h1"), 600, 300);
  const touch = { x: 600 + CONFIG.ghost.radius + CONFIG.hunter.radius + 2, y: 300 };
  put(sim.ghost, touch.x, touch.y);
  run(sim, {}, ticksFor(CONFIG.grab.ms) - 2);
  assert.equal(h1.down, false);
  assert.ok(viewOf(sim, "h2", "crew").ghost?.grab?.p > 0.8, "a grab reveals the ghost and its meter");
  put(sim.ghost, 900, 300);
  run(sim);
  put(sim.ghost, touch.x, touch.y);
  run(sim, {}, ticksFor(CONFIG.grab.ms) - 2);
  assert.equal(h1.down, false, "the meter restarted after contact broke");
  run(sim, { h1: { aim: 0, held: BEAM } }, 10);
  assert.equal(h1.down, false, "the grabbed hunter's own beam breaks the grab");
  run(sim, {}, ticksFor(CONFIG.grab.ms) + 1);
  assert.equal(h1.down, true, "unlit contact for the full meter downs the hunter");
  const battery = h1.battery;
  run(sim, { h1: { axes: [{ x: -1, y: 0 }], aim: 0, held: BEAM } }, 10);
  assert.deepEqual([h1.x, h1.on, h1.battery], [600, false, battery], "a downed hunter cannot move or shine");
});

test("holding E next to a downed teammate revives them; letting go resets the revive", () => {
  const sim = start(2);
  const h1 = put(hunter(sim, "h1"), 600, 300), h2 = put(hunter(sim, "h2"), 640, 300);
  h1.down = true;
  run(sim, { h2: { held: USE } }, ticksFor(CONFIG.revive.ms) - 2);
  run(sim, {}, 1);
  run(sim, { h2: { held: USE } }, 3);
  assert.equal(h1.down, true, "the revive restarted when E was released");
  run(sim, { h2: { held: USE } }, ticksFor(CONFIG.revive.ms));
  assert.equal(h1.down, false);
  put(h2, 900, 300);
  h2.down = true;
  put(hunter(sim, "h1"), 900 + CONFIG.revive.radius + 30, 300);
  run(sim, { h1: { held: USE } }, ticksFor(CONFIG.revive.ms) + 2);
  assert.equal(h2.down, true, "too far away to revive");
});

test("the ghost wins when every hunter is down, the hunters win at 0 hp and when time runs out", () => {
  const sim = start(2);
  assert.equal(game.outcome(sim, false), null);
  assert.equal(game.outcome(sim, true).winner, "crew", "time up with hunters standing");
  for (const h of sim.hunters) h.down = true;
  assert.equal(game.outcome(sim, false).winner, "special");
  const hp = start(1);
  pastGrace(hp);
  const beam = lineUp(hp);
  const seconds = hp.ghost.maxHp / CONFIG.flashlight.dps;
  hunter(hp, "h1").battery = 100;
  let out = null;
  for (let i = 0; i < ticksFor(seconds * 1000) + 2 && !out; i++) {
    put(hp.ghost, 760, 300);
    run(hp, { h1: beam });
    out = game.outcome(hp, false);
  }
  assert.equal(hp.hunters.length, 1);
  assert.deepEqual([out?.winner, hp.ghost.hp], ["crew", 0], "a full drain wins for the hunters");
});

test("movement obeys the speed limits and stops at walls", () => {
  const sim = start(1);
  const h1 = put(hunter(sim, "h1"), 500, 400);
  put(sim.ghost, 600, 280);
  run(sim, { h1: { axes: [{ x: 1, y: 0 }] }, [GHOST]: { axes: [{ x: 1, y: 0 }] } }, 20);
  assert.ok(Math.abs(h1.x - (500 + CONFIG.hunter.speed)) < 1e-6, "a hunter covers its speed in a second");
  assert.ok(Math.abs(sim.ghost.x - (600 + CONFIG.ghost.speed)) < 1e-6, "the ghost covers its speed in a second");
  run(sim, { h1: { axes: [{ x: 0.6, y: 0.8 }] } }, 1);
  assert.ok(Math.abs(Math.hypot(h1.x - (500 + CONFIG.hunter.speed), h1.y - 400) - CONFIG.hunter.speed * DT / 1000) < 1e-6, "diagonal moves are no faster");
  put(h1, 380, 350);
  run(sim, { h1: { axes: [{ x: 1, y: 0 }] } }, 40);
  assert.ok(Math.abs(h1.x - (420 - CONFIG.hunter.radius)) < 0.01, "the hunter rests against the wall face");
  put(sim.ghost, 380, 500);
  sim.dash = false;
  run(sim, { [GHOST]: { axes: [{ x: 1, y: 0 }], held: DASH, pressed: DASH } }, 40);
  assert.ok(sim.ghost.x <= 420 - CONFIG.ghost.radius + 1e-9, "the ghost does not pass walls either");
});

test("the dash is a short burst with a cooldown, and only when enabled", () => {
  const sim = start(1);
  put(sim.ghost, 600, 280);
  sim.dash = false;
  run(sim, { [GHOST]: { axes: [{ x: 1, y: 0 }], held: DASH, pressed: DASH } });
  assert.ok(Math.abs(sim.ghost.x - 600 - CONFIG.ghost.speed * DT / 1000) < 1e-9, "disabled dash moves at normal speed");
  put(sim.ghost, 600, 280);
  sim.dash = true;
  run(sim, { [GHOST]: { axes: [{ x: 1, y: 0 }], pressed: DASH } });
  assert.ok(Math.abs(sim.ghost.x - 600 - CONFIG.ghost.speed * CONFIG.ghost.dash.speedMul * DT / 1000) < 1e-9, "enabled dash multiplies speed");
  run(sim, { [GHOST]: { axes: [{ x: 1, y: 0 }] } }, ticksFor(CONFIG.ghost.dash.ms));
  const x = sim.ghost.x;
  run(sim, { [GHOST]: { axes: [{ x: 1, y: 0 }], pressed: DASH } });
  assert.ok(Math.abs(sim.ghost.x - x - CONFIG.ghost.speed * DT / 1000) < 1e-9, "a second press during the cooldown does nothing");
});

test("spawn grace stops damage and grabs at round start", () => {
  const sim = start(1);
  const beam = lineUp(sim);
  const hp = sim.ghost.hp;
  run(sim, { h1: beam }, 10);
  assert.equal(sim.ghost.hp, hp, "no damage during grace");
  put(sim.ghost, 560 + CONFIG.ghost.radius + CONFIG.hunter.radius + 2, 300);
  run(sim, {}, ticksFor(CONFIG.grab.ms) + 2);
  assert.equal(hunter(sim, "h1").down, false, "no grab during grace");
  assert.ok(viewOf(sim, "h1", "crew").grace > 0);
  put(sim.ghost, 1000, 300);
  run(sim, {}, ticksFor(CONFIG.spawnGraceMs));
  put(sim.ghost, 760, 300);
  run(sim, { h1: beam }, 2);
  assert.ok(sim.ghost.hp < hp, "damage lands once grace ends");
  const fresh = start(4);
  const hunters = fresh.hunters.map((h) => ({ x: h.x, y: h.y }));
  assert.ok(hunters.every((h) => dist(h, fresh.ghost) > 900), "hunters start together, the ghost on the far side");
});

test("proximity is a nondirectional warning in four steps", () => {
  const sim = start(1);
  const h1 = put(hunter(sim, "h1"), 800, 250);
  const seen = new Set();
  for (const d of [700, 400, 250, 120, 60]) {
    const levels = [0, Math.PI / 2, Math.PI, -Math.PI / 2].map((a) => {
      put(sim.ghost, h1.x + Math.cos(a) * d, h1.y + Math.sin(a) * d);
      return viewOf(sim, "h1", "crew").proximity;
    });
    assert.equal(new Set(levels).size, 1, `same level in every direction at ${d}`);
    seen.add(levels[0]);
  }
  assert.deepEqual([...seen].sort(), [0, 0.33, 0.67, 1]);
  assert.equal(viewOf(sim, GHOST, "special").proximity, 0);
  assert.equal(viewOf(sim, "bench", "bench").proximity, 0);
});

test("the map is sound: spawns and pads are clear and every room is reachable", () => {
  const clear = (p, r) => !MAP.solids.some((s) => circleHitsRect(p, r, s));
  for (const p of MAP.spawns.crew) assert.ok(clear(p, CONFIG.hunter.radius), JSON.stringify(p));
  for (const p of MAP.spawns.special) assert.ok(clear(p, CONFIG.ghost.radius), JSON.stringify(p));
  for (const p of MAP.stations) assert.ok(clear(p, CONFIG.hunter.radius), JSON.stringify(p));
  const nav = grid(Math.max(CONFIG.hunter.radius, CONFIG.ghost.radius));
  const from = nav.field(MAP.spawns.crew[0]);
  for (const r of MAP.rooms) assert.ok(from[nav.cell({ x: r.x + r.w / 2, y: r.y + 30 })] < 1e9 || from[nav.cell({ x: r.x + 40, y: r.y + r.h - 40 })] < 1e9, `${r.label} is reachable`);
  for (const s of [...MAP.stations, ...MAP.spawns.special]) assert.ok(from[nav.cell(s)] < 1e9, `${JSON.stringify(s)} is reachable`);
});

test("a hunter's payload never locates an unrevealed ghost through a full scripted round", () => {
  let hidden = 0, shown = 0;
  for (const crew of [1, 4]) {
    const sim = start(crew, { battery: "short", lights: "dark" }, 5);
    const rng = seededRng(9 + crew), nav = grid(CONFIG.ghost.radius);
    for (let t = 0; t < 1600 && !game.outcome(sim, false); t++) {
      const per = { [GHOST]: { axes: [nav.steer(sim.ghost, sim.hunters[t % sim.hunters.length])] } };
      for (const h of sim.hunters) per[h.seat] = { axes: [{ x: rng() * 2 - 1, y: rng() * 2 - 1 }], aim: rng() * 6.3 - 3.15, held: rng() < 0.6 ? BEAM : 0 };
      run(sim, per);
      for (const [seat, role] of [...sim.hunters.map((h) => [h.seat, "crew"]), ["bench", "bench"]]) {
        const secrets = game.secrets(sim, { seat, role });
        const v = viewOf(sim, seat, role);
        assert.equal(v.ghost === null, secrets.length > 0, "the view hides the ghost exactly when the oracle does");
        for (const s of secrets) assert.equal(locates(v, s), false, `tick ${t}: ${role} ${seat} payload locates the ghost`);
        secrets.length ? hidden++ : shown++;
      }
    }
  }
  assert.ok(hidden > 100 && shown > 0, `both states were exercised (${hidden} hidden, ${shown} shown)`);
});

// ---------------------------------------------------------------------------------------------
// Dash playtest: scripted hunters sweep their lights through the mansion against a ghost bot.
// Hunters act only on their own view. The ghost bot reads the ghost view, as a ghost player would.
// ---------------------------------------------------------------------------------------------

const CELL = 20, GW = MAP.width / CELL, GH = MAP.height / CELL;
function grid(radius) {
  const open = new Uint8Array(GW * GH);
  for (let i = 0; i < GW; i++) for (let j = 0; j < GH; j++) {
    const p = { x: i * CELL + CELL / 2, y: j * CELL + CELL / 2 };
    open[j * GW + i] = p.x >= radius && p.y >= radius && p.x <= MAP.width - radius && p.y <= MAP.height - radius && !MAP.solids.some((s) => circleHitsRect(p, radius, s)) ? 1 : 0;
  }
  const fat = MAP.solids.map((s) => ({ x: s.x - radius, y: s.y - radius, w: s.w + 2 * radius, h: s.h + 2 * radius }));
  const cell = (p) => Math.min(GH - 1, Math.max(0, Math.floor(p.y / CELL))) * GW + Math.min(GW - 1, Math.max(0, Math.floor(p.x / CELL)));
  const cache = new Map();
  const field = (to) => {
    const goal = cell(to);
    if (cache.has(goal)) return cache.get(goal);
    const d = new Float64Array(GW * GH).fill(1e9), queue = [goal];
    d[goal] = 0;
    for (let q = 0; q < queue.length; q++) {
      const c = queue[q], ci = c % GW, cj = (c - ci) / GW;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const ni = ci + di, nj = cj + dj, n = nj * GW + ni;
        if (ni < 0 || nj < 0 || ni >= GW || nj >= GH || !open[n] || d[n] <= d[c] + 1) continue;
        d[n] = d[c] + 1;
        queue.push(n);
      }
    }
    if (cache.size > 4000) cache.clear();
    cache.set(goal, d);
    return d;
  };
  /** Unit direction from `from` toward `to` around walls. */
  const steer = (from, to) => {
    const dx = to.x - from.x, dy = to.y - from.y, l = Math.hypot(dx, dy);
    if (l < 4) return { x: 0, y: 0 };
    if (hasLineOfSight(from, to, fat)) return { x: dx / l, y: dy / l };
    const d = field(to), c = cell(from), ci = c % GW, cj = (c - ci) / GW;
    let best = null, bestD = d[c];
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const ni = ci + di, nj = cj + dj, n = nj * GW + ni;
      if ((di || dj) && ni >= 0 && nj >= 0 && ni < GW && nj < GH && d[n] < bestD) { bestD = d[n]; best = { x: ni * CELL + CELL / 2, y: nj * CELL + CELL / 2 }; }
    }
    if (!best) return { x: dx / l, y: dy / l };
    const bx = best.x - from.x, by = best.y - from.y, bl = Math.hypot(bx, by) || 1;
    return { x: bx / bl, y: by / bl };
  };
  return { cell, field, steer, open };
}

const HUNTER_TURN_RAD_PER_S = 6;
const HUNTER_REACTION_TICKS = 4;
const ROUTE = ["foyer", "hall", "conservatory", "crypt", "kitchen", "dining", "library"].map((id) => {
  const r = MAP.rooms.find((room) => room.id === id);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 + (id === "hall" ? 40 : 0) };
});

/** A human-ish hunter: it turns its aim at a limited rate, wobbles, and reacts to a reveal after a beat. */
function hunterBot(nav, team, v, rng, memo) {
  const me = v.hunters.find((h) => h.id === v.me.id), out = { axes: [{ x: 0, y: 0 }], aim: null, held: 0, pressed: 0 };
  if (me.down) return out;
  const towards = (p) => nav.steer(me, p);
  let want;
  memo.seen = v.ghost ? memo.seen + 1 : 0;
  if (v.ghost && memo.seen > HUNTER_REACTION_TICKS) {
    const d = dist(me, v.ghost);
    want = Math.atan2(v.ghost.y - me.y, v.ghost.x - me.x);
    out.held = BEAM;
    if (d < 110) out.axes = [{ x: -Math.cos(want), y: -Math.sin(want) }];
    else if (d > 260) out.axes = [towards(v.ghost)];
  } else {
    const downed = v.hunters.find((h) => h.down);
    if (downed) {
      out.axes = [dist(me, downed) > CONFIG.revive.radius * 0.6 ? towards(downed) : { x: 0, y: 0 }];
      out.held = dist(me, downed) <= CONFIG.revive.radius ? USE : 0;
    } else if (me.battery < 25 || (me.charging && me.battery < 95)) {
      const pads = MAP.stations.filter((s) => v.stations.find((c) => c.id === s.id).charge > 15);
      const pad = (pads.length ? pads : MAP.stations).sort((a, b) => dist(me, a) - dist(me, b))[0];
      out.axes = [dist(me, pad) > 8 ? towards(pad) : { x: 0, y: 0 }];
      out.held = dist(me, pad) <= CONFIG.station.radius ? USE : 0;
    } else {
      const leader = v.hunters.filter((h) => !h.down).sort((a, b) => a.n - b.n)[0];
      const wp = ROUTE[team.wp % ROUTE.length];
      if (leader.id === me.id && dist(me, wp) < 60) team.wp++;
      out.axes = [towards(me.n === leader.n ? wp : leader)];
      if (me.n !== leader.n && dist(me, leader) < 70) out.axes = [{ x: 0, y: 0 }];
    }
    const moving = Math.hypot(out.axes[0].x, out.axes[0].y) > 0.1;
    const heading = moving ? Math.atan2(out.axes[0].y, out.axes[0].x) + (me.n % 2 === 0 ? Math.PI : 0) : memo.aim;
    const alert = v.proximity >= 0.33;
    want = alert ? memo.aim + 0.3 : heading + Math.sin(v.t / 300 + me.n) * 0.9;
    if (!out.held && me.battery > 5 && (alert || (v.t / 1000 + me.n * 0.6) % 2.5 < 0.7)) out.held = BEAM;
  }
  const turn = (HUNTER_TURN_RAD_PER_S * DT) / 1000;
  memo.aim += Math.max(-turn, Math.min(turn, angleDiff(want, memo.aim)));
  out.aim = memo.aim + (rng() - 0.5) * 0.2;
  return out;
}

/**
 * The ghost bot baits the hunters into burning battery from just outside their range, picks the
 * weakest or most isolated hunter, closes from behind, and flees around corners when lit.
 */
function ghostBot(nav, v, memo) {
  const g = v.ghost, out = { axes: [{ x: 0, y: 0 }], aim: null, held: 0, pressed: 0 };
  const dashReady = v.ghostOnly && v.ghostOnly.dashReady >= 1;
  const up = v.hunters.filter((h) => !h.down);
  const threat = (h) => h.on && dist(h, g) < v.range + 50 && Math.abs(angleDiff(Math.atan2(g.y - h.y, g.x - h.x), h.aim)) < CONFIG.flashlight.halfAngle + 0.3 && hasLineOfSight(h, g, MAP.solids);
  const threats = up.filter(threat);
  if (g.lit || threats.length) {
    const from = threats.length ? threats : up;
    let best = null, bestScore = -Infinity;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 2 * Math.PI, p = { x: g.x + Math.cos(a) * 110, y: g.y + Math.sin(a) * 110 };
      if (!nav.open[nav.cell(p)] || !hasLineOfSight(g, p, MAP.solids)) continue;
      const near = Math.min(...from.map((h) => dist(h, p)));
      const score = near + (from.every((h) => !hasLineOfSight(h, p, MAP.solids)) ? 400 : 0);
      if (score > bestScore) { bestScore = score; best = p; }
    }
    out.axes = [best ? nav.steer(g, best) : { x: 0, y: 0 }];
    if (g.lit && dashReady) out.pressed = DASH;
    return out;
  }
  const isolation = (h) => Math.min(1000, ...up.filter((o) => o !== h).map((o) => dist(o, h)));
  const victim = up.sort((a, b) => a.battery + dist(a, g) / 8 - isolation(a) / 6 - (b.battery + dist(b, g) / 8 - isolation(b) / 6))[0];
  const d = dist(victim, g);
  const guarded = up.some((h) => h.on && dist(h, victim) < 200 && h.battery > 30);
  if (guarded && d < 420 && d > 140) {
    const out360 = { x: victim.x + ((g.x - victim.x) / d) * 400, y: victim.y + ((g.y - victim.y) / d) * 400 };
    out.axes = [nav.steer(g, out360)];
    return out;
  }
  const behind = { x: victim.x - Math.cos(victim.aim) * 80, y: victim.y - Math.sin(victim.aim) * 80 };
  out.axes = [d < 140 ? nav.steer(g, victim) : nav.steer(g, behind)];
  if (d < 160 && d > 60 && dashReady) out.pressed = DASH;
  return out;
}

function playRound(crew, dash, seed) {
  const sim = start(crew, { battery: "normal", lights: "dim" }, seed);
  sim.dash = dash;
  const rng = seededRng(seed * 31 + crew);
  const hunterNav = grid(CONFIG.hunter.radius), ghostNav = grid(CONFIG.ghost.radius);
  const team = { wp: Math.floor(rng() * ROUTE.length) }, memo = {};
  const aims = new Map(sim.hunters.map((h) => [h.seat, { aim: rng() * 6.28, seen: 0 }]));
  while (true) {
    const timeUp = sim.t >= CONFIG.match.roundMs;
    const result = game.outcome(sim, timeUp);
    if (result) return { winner: result.winner, ms: sim.t, hp: sim.ghost.hp / sim.ghost.maxHp };
    const inputs = new Map();
    inputs.set(GHOST, ghostBot(ghostNav, game.view(sim, { seat: GHOST, role: "special" }), memo));
    for (const h of sim.hunters) inputs.set(h.seat, hunterBot(hunterNav, team, game.view(sim, { seat: h.seat, role: "crew" }), rng, aims.get(h.seat)));
    game.step(sim, inputs, DT);
  }
}

const PLAYTEST_SEEDS = 12;
/** Ghost win rate per crew size, with and without the dash. */
function playtest() {
  const table = [];
  for (const dash of [false, true]) for (let crew = 1; crew <= 4; crew++) {
    const rounds = Array.from({ length: PLAYTEST_SEEDS }, (_, i) => playRound(crew, dash, i + 1));
    table.push({
      dash, crew,
      ghostWins: rounds.filter((r) => r.winner === "special").length / rounds.length,
      meanSeconds: Math.round(rounds.reduce((s, r) => s + r.ms, 0) / rounds.length / 1000),
      ghostHpLeft: Math.round((rounds.reduce((s, r) => s + r.hp, 0) / rounds.length) * 100) / 100,
    });
  }
  return table;
}

test("the dash playtest decides CONFIG.ghost.dash.enabled", (t) => {
  const table = playtest();
  for (const row of table) t.diagnostic(`dash=${row.dash} crew=${row.crew} ghostWins=${row.ghostWins} meanSeconds=${row.meanSeconds} ghostHpLeft=${row.ghostHpLeft}`);
  const rate = (dash) => table.filter((r) => r.dash === dash).reduce((s, r) => s + r.ghostWins, 0) / 4;
  const without = rate(false), withDash = rate(true);
  t.diagnostic(`ghost win rate: without dash ${without.toFixed(2)}, with dash ${withDash.toFixed(2)}`);
  const ghostNeedsHelp = without < 0.4 && Math.abs(withDash - 0.5) + 0.05 < Math.abs(without - 0.5);
  assert.equal(CONFIG.ghost.dash.enabled, ghostNeedsHelp, `the playtest says dash ${ghostNeedsHelp ? "on" : "off"}`);
});


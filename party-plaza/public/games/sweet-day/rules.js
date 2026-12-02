// @ts-check
// Candy Orchard rules. One keeper steers two guards (axes[0] guard A, axes[1] guard B). Collectors pick
// up candy, bank it at baskets and slow down as they carry more. Nothing is hidden, so `secrets` is empty.
import { CONFIG } from "./config.js";
import { MAP } from "./map.js";
import { clamp, clampUnit, dist, pushOut, quantize, slideCircle } from "../../shared/geom.js";

/** @typedef {{id: string, slot: 0 | 1, x: number, y: number}} Guard */
/** @typedef {{id: SeatId, seat: SeatId, n: number, x: number, y: number, carried: number, downMs: number, invulnMs: number}} Collector */
/** @typedef {{id: number, x: number, y: number, lockSeat: SeatId | null, lockMs: number}} Candy */
/** @typedef {{from: number, x: number, y: number, ttlMs: number}} Ping */
/** @typedef {{x: number, y: number, ring: readonly number[]}} Source */
/**
 * @typedef SweetSim
 * @prop {SeatId} guardSeat
 * @prop {Guard[]} guards
 * @prop {Collector[]} collectors
 * @prop {Candy[]} candy
 * @prop {number} nextCandyId
 * @prop {number} spawnInMs
 * @prop {number} sourceCursor
 * @prop {Source[]} sources
 * @prop {number} fieldCap
 * @prop {number} banked
 * @prop {number} target
 * @prop {number} captures
 * @prop {number} graceMs
 * @prop {number} guardScale
 * @prop {Ping[]} pings
 * @prop {() => number} rng
 * @prop {RoundOutcome | null} result
 */
/**
 * @typedef SweetView
 * @prop {{id: string, slot: number, x: number, y: number}[]} guards
 * @prop {{id: string, n: number, x: number, y: number, carried: number, down: boolean, respawnMs: number, shield: boolean}[]} collectors
 * @prop {{id: number, x: number, y: number}[]} candy
 * @prop {{id: string, x: number, y: number}[]} me
 * @prop {{carried: number, down: boolean, respawnMs: number, shield: boolean} | null} self
 * @prop {number} banked
 * @prop {number} target
 * @prop {number} captures
 * @prop {number} captureLimit
 * @prop {number} graceMs
 * @prop {{n: number, x: number, y: number, ttlMs: number}[]} pings
 */

/** Speed multiplier for a collector carrying this much candy. @param {number} carried */
export const carryFactor = (carried) => Math.max(CONFIG.carry.minFactor, 1 - CONFIG.carry.slowPerCandy * carried);

/** @param {{x: number, y: number} | undefined} axis @returns {{x: number, y: number}} */
const axisOf = (axis) => (axis && Number.isFinite(axis.x) && Number.isFinite(axis.y) ? clampUnit(axis) : { x: 0, y: 0 });

/** @param {{x: number, y: number}} a @param {number} radius @param {{x: number, y: number} | undefined} axis @param {number} speed units per second @param {number} dtMs */
function move(a, radius, axis, speed, dtMs) {
  const d = (speed * dtMs) / 1000, v = axisOf(axis);
  Object.assign(a, slideCircle(a, v.x * d, v.y * d, radius, MAP.walls, MAP));
}

/** @param {number} crew */
const fieldCapFor = (crew) => CONFIG.candy.fieldBase + CONFIG.candy.fieldPerCollector * crew;

/** @param {SweetSim} sim @param {number} x @param {number} y @param {SeatId | null} lockSeat */
function dropCandy(sim, x, y, lockSeat) {
  sim.candy.push({ id: sim.nextCandyId++, x, y, lockSeat, lockMs: lockSeat ? CONFIG.candy.lockMs : 0 });
}

/** @param {SweetSim} sim @param {number} x @param {number} y @param {number} n @param {SeatId | null} lockSeat */
function scatter(sim, x, y, n, lockSeat) {
  const { radius, scatterMin, scatterMax } = CONFIG.candy;
  for (let i = 0; i < n; i++) {
    const a = sim.rng() * Math.PI * 2, d = scatterMin + sim.rng() * (scatterMax - scatterMin);
    const p = pushOut({ x: clamp(x + Math.cos(a) * d, radius, MAP.width - radius), y: clamp(y + Math.sin(a) * d, radius, MAP.height - radius) }, radius, MAP.walls);
    dropCandy(sim, p.x, p.y, lockSeat);
  }
}

/** Grows one candy at the next source in rotation. Skips a spot that is walled in or crowded.
 * @param {SweetSim} sim */
function spawnCandy(sim) {
  const { radius, minGap } = CONFIG.candy;
  for (let attempt = 0; attempt < 8; attempt++) {
    const src = sim.sources[sim.sourceCursor++ % sim.sources.length];
    const a = sim.rng() * Math.PI * 2, d = src.ring[0] + sim.rng() * (src.ring[1] - src.ring[0]);
    const p = { x: src.x + Math.cos(a) * d, y: src.y + Math.sin(a) * d };
    const inside = p.x > radius * 2 && p.x < MAP.width - radius * 2 && p.y > radius * 2 && p.y < MAP.height - radius * 2;
    const clear = pushOut(p, radius + 6, MAP.walls);
    if (!inside || Math.hypot(clear.x - p.x, clear.y - p.y) > 0.01) continue;
    if (sim.candy.some((c) => dist(c, p) < minGap)) continue;
    dropCandy(sim, p.x, p.y, null);
    return;
  }
}

/** The respawn point farthest from both guards, picked at random among those that clear safeSpawnDistance.
 * @param {SweetSim} sim */
function safeSpawn(sim) {
  const gap = (/** @type {{x: number, y: number}} */ s) => Math.min(...sim.guards.map((g) => dist(g, s)));
  const spots = MAP.spawns.respawn;
  const safe = spots.filter((s) => gap(s) >= CONFIG.safeSpawnDistance);
  if (safe.length) return safe[Math.floor(sim.rng() * safe.length)];
  return spots.reduce((best, s) => (gap(s) > gap(best) ? s : best));
}

/** @param {SweetSim} sim @param {Collector} c */
function capture(sim, c) {
  scatter(sim, c.x, c.y, c.carried, c.seat);
  c.carried = 0;
  c.downMs = CONFIG.respawnDelayMs;
  sim.captures += 1;
}

/** @param {SweetSim} sim @param {Collector} c */
function respawn(sim, c) {
  const at = safeSpawn(sim);
  c.x = at.x;
  c.y = at.y;
  c.downMs = 0;
  c.invulnMs = CONFIG.invulnMs;
}

/** @param {SweetSim} sim @param {Collector} c */
function collect(sim, c) {
  if (c.carried >= CONFIG.carry.max) return;
  sim.candy = sim.candy.filter((k) => {
    if (c.carried >= CONFIG.carry.max || dist(k, c) > CONFIG.candy.pickupRadius) return true;
    if (k.lockSeat === c.seat && k.lockMs > 0) return true;
    c.carried += 1;
    return false;
  });
}

/** @param {SweetSim} sim @param {Collector} c */
function bank(sim, c) {
  if (!c.carried || !MAP.baskets.some((b) => dist(b, c) <= CONFIG.basket.bankRadius)) return;
  sim.banked += c.carried;
  c.carried = 0;
}

/** @param {SweetSim} sim @param {RoundOutcome} outcome */
function settle(sim, outcome) {
  sim.result ??= outcome;
}

/** @type {GameModule<SweetSim, SweetView, import("./config.js").SweetConfig>} */
export default {
  slug: "sweet-day",
  title: "Candy Orchard",
  inspiredBy: "Gameplay structure inspired by Animal Crossing: Sweet Day from Nintendo Land.",
  blurb: "Collectors grab candy and grow slower with every piece. One keeper steers two guards at once.",
  roles: {
    special: { key: "keeper", label: "Keeper", avatars: 2, buttons: [] },
    crew: { key: "collector", label: "Collector", min: 1, max: 4, buttons: ["drop"] },
  },
  settings: [
    { key: "candy", label: "Candy goal", options: ["few", "normal", "many"], default: "normal" },
    { key: "guards", label: "Guard speed", options: ["calm", "normal", "quick"], default: "normal" },
  ],
  config: CONFIG,
  init({ roster, settings, rng }) {
    const crew = roster.crew.length;
    const targetBase = CONFIG.targets[clamp(crew, 1, CONFIG.targets.length) - 1];
    /** @type {SweetSim} */
    const sim = {
      guardSeat: roster.special,
      guards: MAP.spawns.guards.map((at, i) => ({ id: i === 0 ? "guard-A" : "guard-B", slot: /** @type {0 | 1} */ (i), x: at.x, y: at.y })),
      collectors: roster.crew.map((seat, n) => ({ id: seat, seat, n, ...MAP.spawns.collectors[n % MAP.spawns.collectors.length], carried: 0, downMs: 0, invulnMs: 0 })),
      candy: [],
      nextCandyId: 1,
      spawnInMs: CONFIG.candy.spawnEveryMs,
      sourceCursor: 0,
      sources: [
        ...MAP.trees.map((t) => ({ x: t.x, y: t.y, ring: CONFIG.candy.treeRing })),
        ...MAP.patches.map((p) => ({ x: p.x, y: p.y, ring: CONFIG.candy.patchRing })),
      ],
      fieldCap: fieldCapFor(crew),
      banked: 0,
      target: Math.max(1, Math.round(targetBase * (CONFIG.targetScale[settings.candy] ?? 1))),
      captures: 0,
      graceMs: CONFIG.graceMs,
      guardScale: CONFIG.guardSpeedScale[settings.guards] ?? 1,
      pings: [],
      rng,
      result: null,
    };
    const start = Math.ceil(sim.fieldCap * CONFIG.candy.startFraction);
    for (let i = 0; i < start; i++) spawnCandy(sim);
    return sim;
  },
  step(sim, inputs, dtMs) {
    if (sim.result) return;
    sim.graceMs = Math.max(0, sim.graceMs - dtMs);
    const keeper = inputs.get(sim.guardSeat);
    for (const g of sim.guards) move(g, CONFIG.guard.radius, keeper?.axes[g.slot], CONFIG.guard.speed * sim.guardScale, dtMs);

    for (const k of sim.candy) k.lockMs = Math.max(0, k.lockMs - dtMs);
    for (const c of sim.collectors) {
      c.invulnMs = Math.max(0, c.invulnMs - dtMs);
      if (c.downMs > 0) {
        c.downMs -= dtMs;
        if (c.downMs <= 0) respawn(sim, c);
        continue;
      }
      const input = inputs.get(c.seat);
      if (input && input.pressed & 1 && c.carried) {
        scatter(sim, c.x, c.y, c.carried, c.seat);
        c.carried = 0;
      }
      move(c, CONFIG.collector.radius, input?.axes[0], CONFIG.collector.speed * carryFactor(c.carried), dtMs);
      collect(sim, c);
      bank(sim, c);
      if (sim.banked >= sim.target) settle(sim, { winner: "crew", headline: `The collectors banked ${sim.banked} candy.` });
    }
    if (sim.result) return;

    if (sim.graceMs <= 0) {
      for (const c of sim.collectors) {
        if (c.downMs > 0 || c.invulnMs > 0 || !sim.guards.some((g) => dist(g, c) <= CONFIG.captureRadius)) continue;
        capture(sim, c);
      }
      if (sim.captures >= CONFIG.captureLimit) settle(sim, { winner: "special", headline: `The guards made ${CONFIG.captureLimit} captures.` });
    }

    sim.spawnInMs -= dtMs;
    while (sim.spawnInMs <= 0) {
      sim.spawnInMs += CONFIG.candy.spawnEveryMs;
      if (sim.candy.length < sim.fieldCap) spawnCandy(sim);
    }
    for (const p of sim.pings) p.ttlMs -= dtMs;
    sim.pings = sim.pings.filter((p) => p.ttlMs > 0);
  },
  outcome: (sim, timeUp) => sim.result ?? (timeUp ? { winner: "special", headline: `Time ran out with ${sim.banked} of ${sim.target} candy banked.` } : null),
  view(sim, viewer) {
    const q = (/** @type {number} */ v) => quantize(v, 1);
    const own = viewer.role === "crew" ? sim.collectors.find((c) => c.seat === viewer.seat) : undefined;
    const shield = (/** @type {Collector} */ c) => c.downMs <= 0 && (c.invulnMs > 0 || sim.graceMs > 0);
    return {
      guards: sim.guards.map((g) => ({ id: g.id, slot: g.slot, x: q(g.x), y: q(g.y) })),
      collectors: sim.collectors.map((c) => ({ id: c.id, n: c.n, x: q(c.x), y: q(c.y), carried: c.carried, down: c.downMs > 0, respawnMs: Math.max(0, Math.round(c.downMs)), shield: shield(c) })),
      candy: sim.candy.map((k) => ({ id: k.id, x: q(k.x), y: q(k.y) })),
      me: viewer.role === "special" ? sim.guards.map((g) => ({ id: g.id, x: q(g.x), y: q(g.y) })) : own ? [{ id: own.id, x: q(own.x), y: q(own.y) }] : [],
      self: own ? { carried: own.carried, down: own.downMs > 0, respawnMs: Math.max(0, Math.round(own.downMs)), shield: shield(own) } : null,
      banked: sim.banked,
      target: sim.target,
      captures: sim.captures,
      captureLimit: CONFIG.captureLimit,
      graceMs: Math.round(sim.graceMs),
      pings: viewer.role === "special" ? [] : sim.pings.map((p) => ({ n: p.from, x: q(p.x), y: q(p.y), ttlMs: Math.round(p.ttlMs) })),
    };
  },
  dropSeat(sim, seat) {
    const gone = sim.collectors.find((c) => c.seat === seat);
    if (!gone) return;
    if (gone.carried) scatter(sim, gone.x, gone.y, gone.carried, null);
    sim.collectors = sim.collectors.filter((c) => c !== gone);
  },
  secrets: () => [],
  ping(sim, seat, payload) {
    const from = sim.collectors.find((c) => c.seat === seat);
    if (!from || !Number.isFinite(payload.x) || !Number.isFinite(payload.y)) return;
    sim.pings = sim.pings.filter((p) => p.from !== from.n);
    sim.pings.push({ from: from.n, x: clamp(/** @type {number} */ (payload.x), 0, MAP.width), y: clamp(/** @type {number} */ (payload.y), 0, MAP.height), ttlMs: CONFIG.ping.ttlMs });
  },
};

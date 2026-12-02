// @ts-check
// Lantern Mansion authority. One ghost hunts 1 to 4 hunters. Beams drain the ghost, sustained contact
// downs a hunter, teammates revive. The ghost reaches a hunter's socket only while revealed.
import { CONFIG } from "./config.js";
import { MAP } from "./map.js";
import { clamp, dist, hasLineOfSight, inCone, quantize, slideCircle } from "../../shared/geom.js";

const BEAM = 1, USE = 2, DASH = 1;
const GHOST_R = CONFIG.ghost.radius, HUNTER_R = CONFIG.hunter.radius;

/**
 * @typedef Hunter
 * @prop {SeatId} seat
 * @prop {number} n  1-based label number, stable for the round
 * @prop {number} x @prop {number} y
 * @prop {number} aim  radians
 * @prop {boolean} on  shining this tick
 * @prop {number} battery  0..100
 * @prop {boolean} down
 * @prop {number} revive  ms of revive held so far, while down
 * @prop {number} safeUntil  sim ms before which grabs cannot start (after a revive)
 * @prop {boolean} charging
 */
/**
 * @typedef Ghost
 * @prop {SeatId} seat
 * @prop {number} x @prop {number} y
 * @prop {number} hp @prop {number} maxHp
 * @prop {number} beams  beams holding it this tick
 * @prop {number} revealUntil  hunters see the ghost while sim.t < revealUntil
 * @prop {{seat: SeatId, ms: number} | null} grab
 * @prop {number} dashUntil @prop {number} dashReadyAt
 * @prop {{x: number, y: number}} dir  last move direction, used by the dash
 */
/** @typedef {{id: string, x: number, y: number, pool: number}} Station */
/** @typedef {{from: SeatId, zone: string | null, x: number | null, y: number | null, ttl: number}} Ping */
/**
 * @typedef GhostSim
 * @prop {number} t  ms of play; step runs only while playing, so countdown never ages it
 * @prop {number} drainPerS  battery percent per second of shining
 * @prop {number} range  flashlight range under the lights setting
 * @prop {"dim" | "dark"} lights
 * @prop {boolean} dash  CONFIG.ghost.dash.enabled at init; the dash playtest flips it per sim
 * @prop {Ghost} ghost
 * @prop {Hunter[]} hunters
 * @prop {Station[]} stations
 * @prop {Ping[]} pings
 */
/**
 * @typedef GhostView
 * @prop {number} t
 * @prop {number} grace  ms of spawn grace left
 * @prop {"dim" | "dark"} lights
 * @prop {number} range
 * @prop {number} ghostHp @prop {number} ghostMaxHp
 * @prop {{x: number, y: number, lit: boolean, dashing: boolean, grab: {id: SeatId, p: number} | null} | null} ghost
 *   null for a hunter or the bench unless the ghost is revealed
 * @prop {{id: SeatId, n: number, x: number, y: number, aim: number, on: boolean, battery: number, down: boolean, revive: number, charging: boolean}[]} hunters
 * @prop {{id: string, charge: number}[]} stations  charge 0..100; positions come from MAP
 * @prop {{id: SeatId, x: number, y: number} | null} me  the viewer's own avatar; null for the bench
 * @prop {number} proximity  0, 0.33, 0.67 or 1 for a hunter; always 0 for the ghost and the bench
 * @prop {{dashReady: number} | null} ghostOnly  dash readiness 0..1, for the ghost's own HUD
 * @prop {{from: SeatId, zone: string | null, x: number | null, y: number | null}[]} pings
 */

/** @param {GhostSim} sim */
export const isRevealed = (sim) => sim.t < sim.ghost.revealUntil;

/** @param {number} ms */
const clock = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Nondirectional warning for one hunter: how many proximity bands the ghost is inside, in thirds.
 * @param {GhostSim} sim @param {Hunter} h */
function proximityOf(sim, h) {
  const d = dist(h, sim.ghost);
  const level = CONFIG.proximity.bands.filter((band) => d <= band).length;
  return Math.round((level / CONFIG.proximity.bands.length) * 100) / 100;
}

/** @param {GhostSim} sim @param {ReadonlyMap<SeatId, TickInput>} inputs @param {number} dt */
function moveHunters(sim, inputs, dt) {
  for (const h of sim.hunters) {
    const input = inputs.get(h.seat);
    h.charging = false;
    if (h.down || !input) { h.on = false; continue; }
    if (typeof input.aim === "number" && Number.isFinite(input.aim)) h.aim = input.aim;
    h.on = (input.held & BEAM) !== 0 && h.battery > 0;
    const axis = input.axes[0] ?? { x: 0, y: 0 }, d = (CONFIG.hunter.speed * (h.on ? CONFIG.hunter.beamSpeedMul : 1) * dt) / 1000;
    Object.assign(h, slideCircle(h, axis.x * d, axis.y * d, HUNTER_R, MAP.solids, MAP));
    if (h.on) h.battery = Math.max(0, h.battery - (sim.drainPerS * dt) / 1000);
  }
}

/** A station's output is split evenly between the hunters holding E on its pad.
 * @param {GhostSim} sim @param {ReadonlyMap<SeatId, TickInput>} inputs @param {number} dt */
function recharge(sim, inputs, dt) {
  for (const s of sim.stations) {
    const users = sim.hunters.filter((h) => !h.down && h.battery < 100 && ((inputs.get(h.seat)?.held ?? 0) & USE) && dist(h, s) <= CONFIG.station.radius);
    if (users.length) {
      const share = Math.min(s.pool, (CONFIG.battery.rechargePerS * dt) / 1000) / users.length;
      for (const h of users) {
        const gain = Math.min(share, 100 - h.battery);
        h.battery += gain;
        s.pool -= gain;
        h.charging = true;
      }
    }
    s.pool = Math.min(CONFIG.station.pool, s.pool + (CONFIG.station.regenPerS * dt) / 1000);
  }
}

/** Any standing teammate holding E nearby advances the revive; letting go resets it.
 * @param {GhostSim} sim @param {ReadonlyMap<SeatId, TickInput>} inputs @param {number} dt */
function revive(sim, inputs, dt) {
  for (const h of sim.hunters) {
    if (!h.down) continue;
    const helped = sim.hunters.some((o) => o !== h && !o.down && ((inputs.get(o.seat)?.held ?? 0) & USE) && dist(o, h) <= CONFIG.revive.radius);
    h.revive = helped ? h.revive + dt : 0;
    if (h.revive >= CONFIG.revive.ms) {
      h.down = false;
      h.revive = 0;
      h.safeUntil = sim.t + CONFIG.revive.graceMs;
    }
  }
}

/** @param {GhostSim} sim @param {TickInput | undefined} input @param {number} dt */
function moveGhost(sim, input, dt) {
  const g = sim.ghost, axis = input?.axes[0] ?? { x: 0, y: 0 }, mag = Math.hypot(axis.x, axis.y);
  if (mag > 0.05) g.dir = { x: axis.x / mag, y: axis.y / mag };
  if (sim.dash && input && input.pressed & DASH && sim.t >= g.dashReadyAt) {
    g.dashUntil = sim.t + CONFIG.ghost.dash.ms;
    g.dashReadyAt = sim.t + CONFIG.ghost.dash.cooldownMs;
  }
  const dashing = sim.t < g.dashUntil;
  const speed = CONFIG.ghost.speed * (g.beams > 0 ? CONFIG.ghost.litSpeedMul : 1) * (dashing ? CONFIG.ghost.dash.speedMul : 1);
  const v = dashing ? g.dir : axis, d = (speed * dt) / 1000;
  let p = slideCircle(g, v.x * d, v.y * d, GHOST_R, MAP.solids, MAP);
  // Bodies never overlap, so the ghost can press against a hunter but not sit on one.
  for (const h of sim.hunters) {
    const dx = p.x - h.x, dy = p.y - h.y, gap = Math.hypot(dx, dy), min = GHOST_R + HUNTER_R;
    if (gap >= min) continue;
    const ux = gap > 1e-6 ? dx / gap : 1, uy = gap > 1e-6 ? dy / gap : 0;
    p = slideCircle(p, ux * (min - gap), uy * (min - gap), GHOST_R, MAP.solids, MAP);
  }
  g.x = p.x;
  g.y = p.y;
}

/** Beams, damage, grabs and the reveal timer, all on this tick's positions.
 * @param {GhostSim} sim @param {number} dt */
function resolveContact(sim, dt) {
  const g = sim.ghost, grace = sim.t < CONFIG.spawnGraceMs;
  g.beams = sim.hunters.filter((h) => h.on && inCone(h, h.aim, CONFIG.flashlight.halfAngle, sim.range, g) && hasLineOfSight(h, g, MAP.solids)).length;
  if (g.beams && !grace) g.hp = Math.max(0, g.hp - (CONFIG.flashlight.dps * g.beams * dt) / 1000);

  const reach = GHOST_R + HUNTER_R + CONFIG.grab.reach;
  const touching = sim.hunters.filter((h) => !h.down && dist(h, g) <= reach);
  const grabbable = touching.filter((h) => sim.t >= h.safeUntil);
  const held = grabbable.find((h) => h.seat === g.grab?.seat);
  const target = held ?? grabbable.sort((a, b) => dist(a, g) - dist(b, g))[0];
  if (g.beams || grace || !target) g.grab = null;
  else {
    g.grab = { seat: target.seat, ms: held ? g.grab.ms + dt : dt };
    if (g.grab.ms >= CONFIG.grab.ms) {
      target.down = true;
      target.on = false;
      target.revive = 0;
      g.grab = null;
    }
  }
  if (g.beams || touching.length) g.revealUntil = sim.t + CONFIG.reveal.afterglowMs;
}

/** @type {GameModule<GhostSim, GhostView, import("./config.js").GhostConfig>} */
export default {
  slug: "ghost-mansion",
  title: "Lantern Mansion",
  inspiredBy: "Gameplay structure inspired by Luigi's Ghost Mansion from Nintendo Land.",
  blurb: "One unseen ghost stalks the halls. The hunters sweep their flashlights to drain it before it catches them all.",
  roles: {
    special: { key: "ghost", label: "Ghost", avatars: 1, buttons: ["dash"] },
    crew: { key: "hunter", label: "Hunter", min: 1, max: 4, buttons: ["beam", "use"] },
  },
  settings: [
    { key: "battery", label: "Battery", options: ["short", "normal", "long"], default: "normal" },
    { key: "lights", label: "Mansion lights", options: ["dim", "dark"], default: "dim" },
  ],
  config: CONFIG,
  init({ roster, settings, rng }) {
    const battery = /** @type {"short" | "normal" | "long"} */ (Object.hasOwn(CONFIG.battery.seconds, settings.battery) ? settings.battery : "normal");
    const lights = settings.lights === "dark" ? "dark" : "dim";
    const spawn = MAP.spawns.special[Math.floor(rng() * MAP.spawns.special.length)];
    const maxHp = CONFIG.ghost.hp.base + CONFIG.ghost.hp.perHunter * roster.crew.length;
    return {
      t: 0,
      drainPerS: 100 / CONFIG.battery.seconds[battery],
      range: CONFIG.flashlight.range * (lights === "dark" ? CONFIG.flashlight.darkRangeMul : 1),
      lights,
      dash: CONFIG.ghost.dash.enabled,
      ghost: {
        seat: roster.special, x: spawn.x, y: spawn.y, hp: maxHp, maxHp, beams: 0, revealUntil: -1, grab: null,
        dashUntil: -1, dashReadyAt: 0, dir: { x: -1, y: 0 },
      },
      hunters: roster.crew.map((seat, i) => ({
        seat, n: i + 1, x: MAP.spawns.crew[i].x, y: MAP.spawns.crew[i].y, aim: 0, on: false, battery: 100,
        down: false, revive: 0, safeUntil: 0, charging: false,
      })),
      stations: MAP.stations.map((s) => ({ id: s.id, x: s.x, y: s.y, pool: CONFIG.station.pool })),
      pings: [],
    };
  },
  step(sim, inputs, dt) {
    sim.t += dt;
    moveHunters(sim, inputs, dt);
    recharge(sim, inputs, dt);
    revive(sim, inputs, dt);
    moveGhost(sim, inputs.get(sim.ghost.seat), dt);
    resolveContact(sim, dt);
    for (const p of sim.pings) p.ttl -= dt;
    sim.pings = sim.pings.filter((p) => p.ttl > 0);
  },
  outcome(sim, timeUp) {
    if (sim.ghost.hp <= 0) return { winner: "crew", headline: `The ghost faded at ${clock(sim.t)}.` };
    if (sim.hunters.length && sim.hunters.every((h) => h.down)) return { winner: "special", headline: `The ghost caught every hunter at ${clock(sim.t)}.` };
    if (timeUp) return { winner: "crew", headline: "Dawn broke with a hunter still standing." };
    return null;
  },
  view(sim, viewer) {
    const g = sim.ghost, isGhost = viewer.role === "special";
    const self = viewer.role === "crew" ? sim.hunters.find((h) => h.seat === viewer.seat) : undefined;
    const q = (/** @type {number} */ v) => quantize(v, 1);
    const shown = isGhost || isRevealed(sim);
    return {
      t: Math.round(sim.t),
      grace: Math.max(0, Math.round(CONFIG.spawnGraceMs - sim.t)),
      lights: sim.lights,
      range: sim.range,
      ghostHp: Math.ceil(g.hp),
      ghostMaxHp: g.maxHp,
      ghost: shown
        ? { x: q(g.x), y: q(g.y), lit: g.beams > 0, dashing: sim.t < g.dashUntil, grab: g.grab && { id: g.grab.seat, p: Math.min(1, Math.round((g.grab.ms / CONFIG.grab.ms) * 100) / 100) } }
        : null,
      hunters: sim.hunters.map((h) => ({
        id: h.seat, n: h.n, x: q(h.x), y: q(h.y), aim: Math.round(h.aim * 100) / 100, on: h.on,
        battery: Math.round(h.battery), down: h.down, revive: Math.round((h.revive / CONFIG.revive.ms) * 100) / 100, charging: h.charging,
      })),
      stations: sim.stations.map((s) => ({ id: s.id, charge: Math.round((s.pool / CONFIG.station.pool) * 100) })),
      me: isGhost ? { id: g.seat, x: q(g.x), y: q(g.y) } : self ? { id: self.seat, x: q(self.x), y: q(self.y) } : null,
      proximity: self ? proximityOf(sim, self) : 0,
      ghostOnly: isGhost && sim.dash ? { dashReady: Math.round(clamp(1 - (g.dashReadyAt - sim.t) / CONFIG.ghost.dash.cooldownMs, 0, 1) * 100) / 100 } : null,
      pings: isGhost ? [] : sim.pings.map((p) => ({ from: p.from, zone: p.zone, x: p.x, y: p.y })),
    };
  },
  dropSeat(sim, seat) {
    sim.hunters = sim.hunters.filter((h) => h.seat !== seat);
    if (sim.ghost.grab?.seat === seat) sim.ghost.grab = null;
  },
  secrets: (sim, viewer) => (viewer.role === "special" || isRevealed(sim) ? [] : [{ x: sim.ghost.x, y: sim.ghost.y }]),
  ping(sim, seat, payload) {
    if (!sim.hunters.some((h) => h.seat === seat)) return;
    const zone = MAP.rooms.some((r) => r.id === payload.zone) ? payload.zone : null;
    const spot = typeof payload.x === "number" && typeof payload.y === "number" && Number.isFinite(payload.x + payload.y);
    sim.pings.push({
      from: seat, zone,
      x: spot ? Math.round(clamp(payload.x, 0, MAP.width)) : null,
      y: spot ? Math.round(clamp(payload.y, 0, MAP.height)) : null,
      ttl: CONFIG.ping.ttlMs,
    });
  },
};

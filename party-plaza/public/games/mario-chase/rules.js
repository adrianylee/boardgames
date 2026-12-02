// @ts-check
// Plaza Chase authority. The runner sees everything. A chaser's view holds the runner only while
// that chaser has it inside its own sight radius with no wall or hedge in the way (DESIGN.md
// decision 7). Otherwise the chaser gets a distance band and a zone clue that refreshes on a fixed
// cadence, so the clue cannot be watched as a live tracker.
import { CONFIG } from "./config.js";
import { MAP, padAt, terrainAt, zoneAt, zoneById } from "./map.js";
import { clamp, clampUnit, dist, hasLineOfSight, quantize, slideCircle } from "../../shared/geom.js";

/** @typedef {import("./map.js").ZoneId} ZoneId */
/** @typedef {{fromX: number, fromY: number, toX: number, toY: number, startMs: number, ms: number}} Hop */
/** @typedef {{seat: SeatId, slot: number, x: number, y: number, hop: Hop | null, padReadyAt: number}} Body */
/** @typedef {{id: number, slot: number, zone: ZoneId | null, x: number | null, y: number | null, untilMs: number}} Ping */
/** @typedef {{kind: "tag", x: number, y: number, slot: number, zone: ZoneId, atMs: number} | {kind: "escape"}} RoundEnd */
/**
 * @typedef ChaseSim
 * @prop {number} clockMs  played time this round
 * @prop {number} sight
 * @prop {number} clueEveryMs
 * @prop {number} chaserSpeed
 * @prop {Body} runner
 * @prop {Body[]} chasers
 * @prop {{zone: ZoneId, atMs: number}} clue  the runner's zone as of the last refresh
 * @prop {Ping[]} pings
 * @prop {number} pingSeq
 * @prop {RoundEnd | null} end  once set, the round is over and the runner is public
 */
/** @typedef {"far" | "mid" | "near"} Band */
/** @typedef {{id: ZoneId, label: string, color: string}} ZoneRef */
/** @typedef {{slot: number, x: number, y: number, air: number}} BodyView */
/** @typedef {{kind: "tag", x: number, y: number, slot: number, zone: ZoneRef, atMs: number, mine: boolean} | {kind: "escape"}} EndView */
/**
 * Viewer-specific. Only the special view carries `minimap`, `seenBy` and a live `zone`. A crew or bench
 * view carries `runner` only when that viewer can see it, and its `zone` is the refreshed clue.
 * @typedef ChaseView
 * @prop {"special" | "crew" | "bench"} role
 * @prop {BodyView | null} me
 * @prop {BodyView | null} runner
 * @prop {(BodyView & {spots: boolean})[]} chasers
 * @prop {ZoneRef} zone
 * @prop {number} graceMs
 * @prop {number} sight
 * @prop {EndView | null} end
 * @prop {Band | null} [band]
 * @prop {number} [clueInMs]
 * @prop {number} [clueEveryMs]
 * @prop {{id: number, slot: number, zone: ZoneRef | null, x: number | null, y: number | null, ttlMs: number}[]} [pings]
 * @prop {number} [seenBy]
 * @prop {ZoneRef} [clue]
 * @prop {{runner: {x: number, y: number}, chasers: {slot: number, x: number, y: number}[]}} [minimap]
 */

const R = CONFIG.radius;

/** @param {ZoneId} id @returns {ZoneRef} */
function zoneRef(id) {
  const z = zoneById(id);
  return { id: z.id, label: z.label, color: z.color };
}

/** @param {SeatId} seat @param {number} slot @param {{x: number, y: number}} at @returns {Body} */
const body = (seat, slot, at) => ({ seat, slot, x: at.x, y: at.y, hop: null, padReadyAt: 0 });

/** Whether this chaser sees the runner right now. @param {ChaseSim} sim @param {Body} chaser */
function sees(sim, chaser) {
  return dist(chaser, sim.runner) <= sim.sight && hasLineOfSight(chaser, sim.runner, MAP.sightBlockers);
}

/** The visibility rule. Bench seats have no eyes on the plaza, so they see the runner only once the round is over.
 * @param {ChaseSim} sim @param {Viewer} viewer */
function runnerVisibleTo(sim, viewer) {
  if (viewer.role === "special" || sim.end) return true;
  const me = viewer.role === "crew" ? sim.chasers.find((c) => c.seat === viewer.seat) : undefined;
  return !!me && sees(sim, me);
}

/** @param {number} d @returns {Band} */
const bandOf = (d) => (d <= CONFIG.band.near ? "near" : d <= CONFIG.band.mid ? "mid" : "far");

/** @param {ChaseSim} sim @param {Body} b @returns {BodyView} */
function bodyView(sim, b) {
  const t = b.hop ? clamp((sim.clockMs - b.hop.startMs) / b.hop.ms, 0, 1) : 0;
  return { slot: b.slot, x: quantize(b.x, 1), y: quantize(b.y, 1), air: b.hop ? quantize(Math.sin(Math.PI * t), 0.01) : 0 };
}

/** @param {number} ms */
const clockText = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** One avatar's step: fly if hopping, else walk at its terrain's speed, slide on walls, and take a pad.
 * @param {ChaseSim} sim @param {Body} b @param {number} speed @param {TickInput | undefined} input @param {number} dtMs */
function move(sim, b, speed, input, dtMs) {
  if (b.hop) {
    const h = b.hop, t = (sim.clockMs - h.startMs) / h.ms;
    if (t < 1) {
      b.x = h.fromX + (h.toX - h.fromX) * t;
      b.y = h.fromY + (h.toY - h.fromY) * t;
      return;
    }
    b.x = h.toX;
    b.y = h.toY;
    b.hop = null;
    b.padReadyAt = sim.clockMs + CONFIG.terrain.hop.cooldownMs;
    return;
  }
  const axis = clampUnit(input?.axes[0] ?? { x: 0, y: 0 });
  const kind = terrainAt(b);
  const d = (speed * (kind ? CONFIG.terrain[kind].speed : 1) * dtMs) / 1000;
  Object.assign(b, slideCircle(b, axis.x * d, axis.y * d, R, MAP.walls, MAP));
  const pad = padAt(b);
  if (pad && sim.clockMs >= b.padReadyAt) {
    const ms = Math.max(CONFIG.terrain.hop.minMs, (Math.hypot(pad.to.x - pad.x, pad.to.y - pad.y) / CONFIG.terrain.hop.speed) * 1000);
    b.x = pad.x;
    b.y = pad.y;
    b.hop = { fromX: pad.x, fromY: pad.y, toX: pad.to.x, toY: pad.to.y, startMs: sim.clockMs, ms };
  }
}

/** @param {ChaseSim} sim @param {Viewer} viewer @returns {ChaseView["end"]} */
function endView(sim, viewer) {
  if (!sim.end) return null;
  if (sim.end.kind === "escape") return { kind: "escape" };
  const e = sim.end;
  return { kind: "tag", x: quantize(e.x, 1), y: quantize(e.y, 1), slot: e.slot, zone: zoneRef(e.zone), atMs: e.atMs, mine: viewer.role === "crew" && sim.chasers.some((c) => c.seat === viewer.seat && c.slot === e.slot) };
}

/** @type {GameModule<ChaseSim, ChaseView, import("./config.js").ChaseConfig>} */
export default {
  slug: "mario-chase",
  title: "Plaza Chase",
  inspiredBy: "Gameplay structure inspired by Mario Chase from Nintendo Land.",
  blurb: "One runner sees the whole plaza. The chasers see only what is right around them, plus a distance band and a zone clue. Call out zones and corner the runner before time runs out.",
  roles: {
    special: { key: "runner", label: "Runner", avatars: 1, buttons: [] },
    crew: { key: "chaser", label: "Chaser", min: 1, max: 4, buttons: [] },
  },
  settings: [
    { key: "clues", label: "Clue pace", options: ["sparse", "normal", "frequent"], default: "normal" },
    { key: "sight", label: "Chaser sight", options: ["short", "normal", "long"], default: "normal" },
  ],
  config: CONFIG,

  init({ roster, settings, rng }) {
    const spots = CONFIG.spawns.runner;
    const runner = body(roster.special, 0, spots[Math.floor(rng() * spots.length) % spots.length]);
    return {
      clockMs: 0,
      sight: CONFIG.sight[settings.sight] ?? CONFIG.sight.normal,
      clueEveryMs: CONFIG.clue.everyMs[settings.clues] ?? CONFIG.clue.everyMs.normal,
      chaserSpeed: CONFIG.speed.chaser[clamp(roster.crew.length, 1, 4) - 1],
      runner,
      chasers: roster.crew.map((seat, i) => body(seat, i, CONFIG.spawns.chaser[i % CONFIG.spawns.chaser.length])),
      clue: { zone: zoneAt(runner).id, atMs: 0 },
      pings: [],
      pingSeq: 0,
      end: null,
    };
  },

  step(sim, inputs, dtMs) {
    if (sim.end) return;
    sim.clockMs += dtMs;
    move(sim, sim.runner, CONFIG.speed.runner, inputs.get(sim.runner.seat), dtMs);
    for (const c of sim.chasers) move(sim, c, sim.chaserSpeed, inputs.get(c.seat), dtMs);
    const due = Math.floor(sim.clockMs / sim.clueEveryMs) * sim.clueEveryMs;
    if (due > sim.clue.atMs) sim.clue = { zone: zoneAt(sim.runner).id, atMs: due };
    sim.pings = sim.pings.filter((p) => p.untilMs > sim.clockMs);
    if (sim.clockMs < CONFIG.spawnGraceMs || sim.runner.hop) return;
    const tagger = sim.chasers.find((c) => !c.hop && dist(c, sim.runner) <= CONFIG.tagRadius);
    if (tagger) sim.end = { kind: "tag", x: sim.runner.x, y: sim.runner.y, slot: tagger.slot, zone: zoneAt(sim.runner).id, atMs: sim.clockMs };
  },

  outcome(sim, timeUp) {
    if (sim.end?.kind === "tag") return { winner: "crew", headline: `Tagged in the ${zoneById(sim.end.zone).label} at ${clockText(sim.end.atMs)}!` };
    if (!timeUp) return null;
    sim.end = { kind: "escape" };
    return { winner: "special", headline: "The runner slipped away. Time is up!" };
  },

  view(sim, viewer) {
    const graceMs = Math.max(0, CONFIG.spawnGraceMs - sim.clockMs);
    const chasers = sim.chasers.map((c) => ({ ...bodyView(sim, c), spots: sees(sim, c) }));
    const shown = runnerVisibleTo(sim, viewer) ? bodyView(sim, sim.runner) : null;
    if (viewer.role === "special") {
      const me = bodyView(sim, sim.runner);
      return {
        role: "special",
        me,
        runner: me,
        chasers,
        zone: zoneRef(zoneAt(sim.runner).id),
        clue: zoneRef(sim.clue.zone),
        seenBy: chasers.filter((c) => c.spots).length,
        minimap: { runner: { x: quantize(sim.runner.x, 4), y: quantize(sim.runner.y, 4) }, chasers: sim.chasers.map((c) => ({ slot: c.slot, x: quantize(c.x, 4), y: quantize(c.y, 4) })) },
        graceMs,
        sight: sim.sight,
        end: endView(sim, viewer),
      };
    }
    const mine = viewer.role === "crew" ? sim.chasers.find((c) => c.seat === viewer.seat) : undefined;
    return {
      role: viewer.role === "crew" ? "crew" : "bench",
      me: mine ? bodyView(sim, mine) : null,
      runner: shown,
      chasers,
      band: mine ? bandOf(dist(mine, sim.runner)) : null,
      zone: zoneRef(sim.clue.zone),
      clueInMs: sim.clue.atMs + sim.clueEveryMs - sim.clockMs,
      clueEveryMs: sim.clueEveryMs,
      pings: sim.pings.map((p) => ({ id: p.id, slot: p.slot, zone: p.zone ? zoneRef(p.zone) : null, x: p.x, y: p.y, ttlMs: p.untilMs - sim.clockMs })),
      graceMs,
      sight: sim.sight,
      end: endView(sim, viewer),
    };
  },

  dropSeat(sim, seat) {
    sim.chasers = sim.chasers.filter((c) => c.seat !== seat);
  },

  secrets: (sim, viewer) => (runnerVisibleTo(sim, viewer) ? [] : [{ x: sim.runner.x, y: sim.runner.y }]),

  ping(sim, seat, payload) {
    const from = sim.chasers.find((c) => c.seat === seat);
    if (!from || sim.end) return;
    const zone = typeof payload.zone === "string" ? zoneById(payload.zone)?.id ?? null : null;
    const spot = !zone && Number.isFinite(payload.x) && Number.isFinite(payload.y)
      ? { x: quantize(clamp(payload.x, 0, MAP.width), 1), y: quantize(clamp(payload.y, 0, MAP.height), 1) }
      : null;
    if (!zone && !spot) return;
    sim.pings.push({ id: ++sim.pingSeq, slot: from.slot, zone, x: spot?.x ?? null, y: spot?.y ?? null, untilMs: sim.clockMs + CONFIG.ping.ttlMs });
    if (sim.pings.length > CONFIG.ping.keep) sim.pings.splice(0, sim.pings.length - CONFIG.ping.keep);
  },
};

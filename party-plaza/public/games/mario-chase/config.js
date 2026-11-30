// @ts-check
// Every balance value for Plaza Chase. Geometry lives in map.js; how strongly each terrain kind acts
// lives here.

/** @typedef {{x: number, y: number}} Spot */
/** @typedef {"short" | "normal" | "long"} SightSetting */
/** @typedef {"sparse" | "normal" | "frequent"} CluePace */

/**
 * @typedef ChaseConfig
 * @prop {MatchConfig} match
 * @prop {number} radius  avatar radius in world units
 * @prop {number} tagRadius  centre distance at which a grounded chaser tags a grounded runner
 * @prop {number} spawnGraceMs  no tag counts before this mark of the round
 * @prop {{runner: number, chaser: number[]}} speed
 *   world units per second on plain floor; chaser speed is indexed by crew size 1..4
 * @prop {Record<SightSetting, number>} sight  how far a chaser sees, when nothing tall is in the way
 * @prop {{near: number, mid: number}} band  chaser-to-runner distance at or under which the band reads near, then mid; beyond is far
 * @prop {{everyMs: Record<CluePace, number>}} clue  how often the chasers' zone clue refreshes
 * @prop {{hedge: {speed: number}, mud: {speed: number}, strip: {speed: number}, hop: {speed: number, minMs: number, cooldownMs: number}}} terrain
 *   speed values multiply the floor speed; a hop flies at hop.speed units per second, never shorter than minMs
 * @prop {{ttlMs: number, keep: number}} ping  how long a callout shows, and how many are kept at once
 * @prop {{runner: Spot[], chaser: Spot[]}} spawns  the runner draws one spot per round; chaser i takes spot i
 */

/** @type {Readonly<ChaseConfig>} */
export const CONFIG = Object.freeze({
  match: { rounds: 3, roundMs: 90000, roundEndMs: 3500 },
  radius: 20,
  tagRadius: 44,
  spawnGraceMs: 3000,
  speed: { runner: 285, chaser: [292, 278, 266, 256] },
  sight: { short: 230, normal: 300, long: 380 },
  band: { near: 380, mid: 760 },
  clue: { everyMs: { sparse: 6000, normal: 4000, frequent: 2500 } },
  terrain: {
    hedge: { speed: 0.55 },
    mud: { speed: 0.6 },
    strip: { speed: 1.45 },
    hop: { speed: 950, minMs: 600, cooldownMs: 3000 },
  },
  ping: { ttlMs: 3500, keep: 8 },
  spawns: {
    runner: [{ x: 1430, y: 440 }, { x: 1360, y: 62 }, { x: 1340, y: 620 }],
    chaser: [{ x: 90, y: 400 }, { x: 90, y: 500 }, { x: 170, y: 420 }, { x: 170, y: 480 }],
  },
});

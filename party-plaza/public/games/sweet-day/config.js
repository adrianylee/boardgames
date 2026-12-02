// @ts-check
// Every balance number for Candy Orchard lives here. Speeds are world units per second, times in ms.

/**
 * @typedef SweetConfig
 * @prop {MatchConfig} match
 * @prop {{radius: number, speed: number}} guard  one keeper drives two of these
 * @prop {{radius: number, speed: number}} collector  speed is the empty-handed speed
 * @prop {number} captureRadius  guard centre to collector centre
 * @prop {number} captureLimit  captures that win the round for the guards
 * @prop {number} respawnDelayMs  a captured collector waits this long before it returns
 * @prop {number} invulnMs  protection after a respawn
 * @prop {number} graceMs  nobody can be captured for this long at round start
 * @prop {number} safeSpawnDistance  a respawn prefers a spawn at least this far from both guards
 * @prop {{max: number, slowPerCandy: number, minFactor: number}} carry  speed = base * max(minFactor, 1 - slowPerCandy * carried)
 * @prop {{
 *   radius: number, pickupRadius: number, minGap: number, startFraction: number, spawnEveryMs: number,
 *   fieldBase: number, fieldPerCollector: number, lockMs: number,
 *   scatterMin: number, scatterMax: number, treeRing: readonly number[], patchRing: readonly number[]
 * }} candy  the dropper cannot re-pick its own candy for lockMs
 * @prop {{bankRadius: number}} basket
 * @prop {number[]} targets  banked candy that wins, indexed by collector count - 1
 * @prop {Record<string, number>} targetScale  "candy" lobby setting
 * @prop {Record<string, number>} guardSpeedScale  "guards" lobby setting
 * @prop {{ttlMs: number}} ping
 */

/** @type {Readonly<SweetConfig>} */
export const CONFIG = Object.freeze({
  match: { rounds: 3, roundMs: 120000, roundEndMs: 3000 },
  guard: { radius: 26, speed: 235 },
  collector: { radius: 20, speed: 250 },
  captureRadius: 50,
  captureLimit: 3,
  respawnDelayMs: 3000,
  invulnMs: 2500,
  graceMs: 3000,
  safeSpawnDistance: 520,
  carry: { max: 12, slowPerCandy: 0.05, minFactor: 0.5 },
  candy: {
    radius: 11,
    pickupRadius: 34,
    minGap: 26,
    startFraction: 0.7,
    spawnEveryMs: 1400,
    fieldBase: 10,
    fieldPerCollector: 6,
    lockMs: 1500,
    scatterMin: 34,
    scatterMax: 100,
    treeRing: [56, 92],
    patchRing: [0, 46],
  },
  basket: { bankRadius: 62 },
  targets: [20, 30, 40, 50],
  targetScale: { few: 0.75, normal: 1, many: 1.25 },
  guardSpeedScale: { calm: 0.88, normal: 1, quick: 1.12 },
  ping: { ttlMs: 3000 },
});

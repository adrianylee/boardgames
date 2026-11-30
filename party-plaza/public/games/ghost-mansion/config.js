// @ts-check
// Every Lantern Mansion balance value. Distances are world units (the mansion is 1600 x 900), times
// are milliseconds unless a key says seconds, and battery is a percentage.

/**
 * @typedef GhostConfig
 * @prop {MatchConfig} match
 * @prop {{radius: number, speed: number, hp: {base: number, perHunter: number}, litSpeedMul: number,
 *   dash: {enabled: boolean, speedMul: number, ms: number, cooldownMs: number}}} ghost
 *   hp grows with the hunter count; litSpeedMul slows the ghost while a beam holds it
 * @prop {{radius: number, speed: number, beamSpeedMul: number}} hunter  beamSpeedMul slows a hunter while it shines
 * @prop {{range: number, halfAngle: number, dps: number, darkRangeMul: number}} flashlight
 *   halfAngle in radians; dps is ghost hp per second per beam; "dark" lights shorten the range
 * @prop {{seconds: Record<"short" | "normal" | "long", number>, rechargePerS: number}} battery
 *   seconds of shining on a full battery, per lobby setting; rechargePerS is one station's output, split between its users
 * @prop {{radius: number, pool: number, regenPerS: number}} station  pad radius and the charge a station holds
 * @prop {{afterglowMs: number}} reveal  how long the ghost stays visible to hunters after the light leaves it
 * @prop {{reach: number, ms: number}} grab  contact gap and the sustained contact that downs a hunter
 * @prop {{radius: number, ms: number, graceMs: number}} revive  hold E this close for ms; graceMs protects the revived hunter
 * @prop {number} spawnGraceMs  no damage and no grabs at round start
 * @prop {{bands: number[]}} proximity  hunter warning distances, far to near; each band adds one step
 * @prop {{ttlMs: number}} ping
 */

/** @type {Readonly<GhostConfig>} */
export const CONFIG = Object.freeze({
  match: { rounds: 3, roundMs: 120000, roundEndMs: 3000 },
  ghost: {
    radius: 20,
    speed: 265,
    hp: { base: 70, perHunter: 30 },
    litSpeedMul: 0.85,
    dash: { enabled: false, speedMul: 2.6, ms: 220, cooldownMs: 3500 },
  },
  hunter: { radius: 18, speed: 215, beamSpeedMul: 0.75 },
  flashlight: { range: 330, halfAngle: 0.4, dps: 28, darkRangeMul: 0.82 },
  battery: { seconds: { short: 7, normal: 10, long: 14 }, rechargePerS: 45 },
  station: { radius: 34, pool: 100, regenPerS: 5 },
  reveal: { afterglowMs: 700 },
  grab: { reach: 6, ms: 1100 },
  revive: { radius: 64, ms: 2500, graceMs: 2000 },
  spawnGraceMs: 4000,
  proximity: { bands: [460, 310, 170] },
  ping: { ttlMs: 2500 },
});

// Shadows in the Forest: the board, the random forest and the light geometry.
// Shared by the rules engine (server) and the 3D client so both agree on what the lantern lights.
// Every obstacle is taller than a Shadowling and reaches the ground below the lantern bulb, so a
// top-down test is exact: a point is dark when the straight line to the lantern crosses an obstacle.
// Shadowlings are not obstacles. Light passes through them, frozen or not.

export const SH_R = 0.34;        // Shadowling body radius
export const SH_H = 1.1;         // Shadowling height
export const LAMP_R = 0.36;      // lantern body radius
export const LIGHT_Y = 0.65;     // lantern bulb height

// The lantern walks at a set fraction of a Shadowling's pace. Rooms made before the setting existed walk at half.
// Team mode: a fixed share of a Shadowling's pace, set by the host. Solo mode: each new holder
// starts at soloRatio, reaches rampTo after rampTime seconds of carrying the lantern, then keeps
// speeding up to rampMax by rampMaxTime.
const ramp = (from, to, t) => from + (to - from) * Math.max(0, Math.min(1, t));
export function lampSpeed(R, held = null) {
  if (held == null) return R.shadowSpeed * (R.lampRatio ?? 0.5);
  const late = R.rampMaxTime ? ramp(R.rampTo, R.rampMax, (held - R.rampTime) / (R.rampMaxTime - R.rampTime)) : R.rampTo;
  return R.shadowSpeed * (held <= R.rampTime ? ramp(R.soloRatio, R.rampTo, held / R.rampTime) : late);
}
export const soloPenalty = (R, n) => (typeof R.soloPenalty === "number" ? R.soloPenalty : R.soloPenalty[n] ?? R.soloPenalty[4]);
export const RULES = {
  shadowSpeed: 4.4,   // units per second
  lampRatio: 0.65,    // team mode: the lantern's speed as a share of a Shadowling's (the host's slider)
  boostSpeed: 16,     // a boost dashes this fast for boostDist, set below from the obstacle sizes
  teamBoostCd: 15,    // team mode: seconds between a Shadowling's boosts
  soloBoostCd: 10,    // solo mode: seconds between boosts, for the lantern and the bottom half
  lampBoostAfter: 10, // solo mode: seconds a lantern carries the light before it can boost
  pingTime: 4,        // team mode: seconds a punched obstacle stays ringed for everyone, the lantern too
  maxContestants: 8,  // players and bots together
  reach: 28,          // how far the lantern's light carries; past it the forest is dark
  timeLimit: 120,     // seconds of night; if the Shadowlings last that long, they win
  obstacles: 48,
  minShadows: 4,
  ready: 3,           // seconds of darkness before the lantern lights
  hold: 5,            // seconds the gathered Shadowlings must stay still to win
  thaw: 2,            // seconds a friend must keep touching a frozen Shadowling
  touch: 1.25,        // centres this close are touching
  gather: 2.6,        // widest gap allowed between any two gathered Shadowlings
  shove: 2.6,         // how far a shove slides its target
  shoveSpeed: 9,
  shoveCd: 1.2,
  // Every shadow for itself: one lantern that reaches the whole forest, passed on to whoever it catches.
  soloReach: 1000,
  soloRatio: 1.1,
  rampTo: 1.5,
  rampTime: 20,
  // Seconds every player but the first lantern starts behind, by number of contestants, set from
  // normal-bot games with the speed ramp, so the first lantern wins as often as anyone else
  // (scripts/penalty.mjs). 4 and 5 were measured with the ramp to 200%; 6 to 8 still date from the
  // ramp to 100%. Hard bots land close to the same values.
  soloPenalty: { 4: 17, 5: 13, 6: 11, 7: 10, 8: 10 },
  catchFreeze: 3,     // seconds a caught Shadowling stays frozen before taking the lantern
  grace: 2,           // seconds the old lantern cannot be caught after turning back into a Shadowling
};

// ---------- board outline: the old board's shape at twice the area ----------
const SCALE = Math.SQRT2;
const rim = (a) => {
  const R = 13.4 * SCALE * (1 + 0.06 * Math.sin(3 * a + 0.5) + 0.04 * Math.cos(5 * a + 1.2));
  return [Math.cos(a) * R * 1.42, Math.sin(a) * R];
};
export const BOARD = Array.from({ length: 120 }, (_, i) => rim((i / 120) * Math.PI * 2));
export const EXTENT = { x: Math.max(...BOARD.map((p) => Math.abs(p[0]))), z: Math.max(...BOARD.map((p) => Math.abs(p[1]))) };
export const CLEARING = 4.2;     // open ground around the lantern's starting stone circle
export const STONE_RING = 2.3;   // radius of the stone circle

function edgeDist(x, z) {
  let best = Infinity;
  for (let i = 0; i < BOARD.length; i++) {
    const [ax, az] = BOARD[i], [bx, bz] = BOARD[(i + 1) % BOARD.length];
    best = Math.min(best, ptSeg2(x, z, ax, az, bx, bz));
  }
  return Math.sqrt(best);
}
// Squeezing x by the board's 1.42 stretch only shortens distances, and the squeezed board holds a
// circle of radius RIM_MIN, so points that far inside need no exact test.
const RIM_MIN = 13.4 * SCALE * 0.9;
export function inBoard(x, z, margin = 0) {
  if (RIM_MIN - Math.hypot(x / 1.42, z) >= Math.max(0, margin)) return true;
  let inside = false;
  for (let i = 0, j = BOARD.length - 1; i < BOARD.length; j = i++) {
    const [xi, zi] = BOARD[i], [xj, zj] = BOARD[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside && (margin <= 0 || edgeDist(x, z) >= margin);
}

// ---------- segment geometry ----------
function ptSeg2(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
  const t = L2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2)) : 0;
  const qx = ax + t * dx - px, qz = az + t * dz - pz;
  return qx * qx + qz * qz;
}
const side = (ax, az, bx, bz, px, pz) => (bx - ax) * (pz - az) - (bz - az) * (px - ax);
function segSeg2(ax, az, bx, bz, cx, cz, dx, dz) {
  const d1 = side(cx, cz, dx, dz, ax, az), d2 = side(cx, cz, dx, dz, bx, bz), d3 = side(ax, az, bx, bz, cx, cz), d4 = side(ax, az, bx, bz, dx, dz);
  if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
  return Math.min(ptSeg2(ax, az, cx, cz, dx, dz), ptSeg2(bx, bz, cx, cz, dx, dz), ptSeg2(cx, cz, ax, az, bx, bz), ptSeg2(dx, dz, ax, az, bx, bz));
}

// ---------- obstacles ----------
// An obstacle is a capsule: a spine from (x-ux, z-uz) to (x+ux, z+uz) with radius r.
// Round obstacles have a zero-length spine. `half` is the spine's half length.
const GROW = 1.1;
const BASE_KINDS = {
  L: { name: "large tree", r: 1.45, h: 4.4 },
  M: { name: "medium tree", r: 1.15, h: 3.3 },
  S: { name: "small tree", r: 0.9, h: 2.3 },
  R: { name: "rock formation", r: 1.1, h: 1.9 },
  T: { name: "tree stump", r: 0.75, h: 1.45 },
  G: { name: "fallen log", r: 0.62, h: 1.24, half: 1.5 },
  U: { name: "large mushroom", r: 1.0, h: 2.0 },
  B: { name: "small bush", r: 0.6, h: 1.25 },
};
export const KINDS = Object.fromEntries(Object.entries(BASE_KINDS).map(([k, v]) => [k, { ...v, r: v.r * GROW, h: v.h * GROW, ...(v.half ? { half: v.half * GROW } : {}) }]));
// A boost covers the length of two average obstacles.
RULES.boostDist = Math.round(2 * (Object.values(KINDS).reduce((a, k) => a + 2 * (k.r + (k.half ?? 0)), 0) / Object.keys(KINDS).length) * 100) / 100;
const CYCLE = "LMGUBRSLMGUBRTLM";
const MIN_GAP = 1.7;             // room for a Shadowling or the lantern to pass between any two obstacles

const round3 = (v) => Math.round(v * 1000) / 1000;
const shape = (type, x, z, a = 0) => {
  const k = KINDS[type], half = k.half ?? 0;
  return { type, x: round3(x), z: round3(z), r: k.r, h: k.h, ux: round3(Math.cos(a) * half), uz: round3(Math.sin(a) * half) };
};
export function nearestOnSpine(o, x, z) {
  if (!o.ux && !o.uz) return [o.x, o.z];
  const dx = 2 * o.ux, dz = 2 * o.uz, t = Math.max(0, Math.min(1, ((x - o.x + o.ux) * dx + (z - o.z + o.uz) * dz) / (dx * dx + dz * dz)));
  return [o.x - o.ux + t * dx, o.z - o.uz + t * dz];
}
export function spineDist(o, x, z) { const [cx, cz] = nearestOnSpine(o, x, z); return Math.hypot(x - cx, z - cz); }
const gapBetween = (a, b) => Math.sqrt(segSeg2(a.x - a.ux, a.z - a.uz, a.x + a.ux, a.z + a.uz, b.x - b.ux, b.z - b.uz, b.x + b.ux, b.z + b.uz)) - a.r - b.r;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Start spots: fixed for a given number of Shadowlings, spread evenly around the rim so they
// begin as far from each other as the board allows.
export function spawnPoints(n) {
  const dense = Array.from({ length: 721 }, (_, i) => rim((i / 720) * Math.PI * 2)), acc = [0];
  for (let i = 1; i < dense.length; i++) acc.push(acc[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const out = [];
  for (let k = 0, j = 0; k < n; k++) {
    const target = (k * acc.at(-1)) / n;
    while (acc[j + 1] < target) j++;
    out.push({ x: round3(dense[j][0] * 0.8), z: round3(dense[j][1] * 0.8) });
  }
  return out;
}

// A new forest for every game. Each start spot gets a large tree between it and the lantern,
// then the rest of the obstacles are scattered by best-candidate sampling.
export function makeMap(seed, shadows = RULES.minShadows, count = RULES.obstacles) {
  const rnd = mulberry32(seed), obstacles = [], spawns = spawnPoints(shadows);
  const add = (o) => obstacles.push({ id: obstacles.length, ...o });
  for (const p of spawns) { const d = Math.hypot(p.x, p.z), k = 1 - (KINDS.L.r + SH_R + 0.3) / d; add(shape("L", p.x * k, p.z * k)); }
  // Biggest first: the small ones still fit in whatever room is left.
  const reachOf = (type) => KINDS[type].r + (KINDS[type].half ?? 0);
  const types = Array.from({ length: Math.max(0, count - obstacles.length) }, (_, i) => CYCLE[(i + obstacles.length) % CYCLE.length]).sort((a, b) => reachOf(b) - reachOf(a));
  for (const type of types) {
    const reach = reachOf(type);
    let best = null, bestGap = -1;
    for (let tries = 0, found = 0; tries < 1500 && found < 4; tries++) {
      const c = shape(type, (rnd() * 2 - 1) * EXTENT.x, (rnd() * 2 - 1) * EXTENT.z, rnd() * Math.PI);
      if (!inBoard(c.x, c.z, reach + 1.1) || Math.hypot(c.x, c.z) < CLEARING + reach) continue;
      if (spawns.some((p) => spineDist(c, p.x, p.z) < c.r + SH_R + 0.7)) continue;
      const gap = Math.min(...obstacles.map((o) => gapBetween(c, o)));
      if (gap < MIN_GAP) continue;
      found++;
      if (gap > bestGap) { bestGap = gap; best = c; }
    }
    if (best) add(best);
  }
  return { seed, obstacles, spawns };
}

// ---------- light ----------
export function blocks(o, ax, az, bx, bz) {
  if (!o.ux && !o.uz) return ptSeg2(o.x, o.z, ax, az, bx, bz) < o.r * o.r;
  return segSeg2(ax, az, bx, bz, o.x - o.ux, o.z - o.uz, o.x + o.ux, o.z + o.uz) < o.r * o.r;
}
// L is the lantern: { x, z, reach }.
export function pointLit(map, L, x, z) { if (Math.hypot(x - L.x, z - L.z) > (L.reach ?? RULES.reach)) return false; for (const o of map.obstacles) if (blocks(o, L.x, L.z, x, z)) return false; return true; }
const RIM8 = Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]);
// "If any part of the Shadowling is touched by the light, it is frozen."
export function bodyLit(map, L, x, z, r = SH_R) {
  if (Math.hypot(x - L.x, z - L.z) - r > (L.reach ?? RULES.reach)) return false;
  if (pointLit(map, L, x, z)) return true;
  for (const [dx, dz] of RIM8) if (pointLit(map, L, x + dx * r, z + dz * r)) return true;
  return false;
}

function rayCircle(lx, lz, c, s, cx, cz, r) {
  const ox = cx - lx, oz = cz - lz, b = ox * c + oz * s, q = ox * ox + oz * oz - r * r, disc = b * b - q;
  if (disc < 0) return Infinity;
  const t = b - Math.sqrt(disc);
  return t >= 0 ? t : q < 0 ? 0 : Infinity;
}
function raySeg(lx, lz, c, s, ax, az, bx, bz) {
  const ex = bx - ax, ez = bz - az, den = c * ez - s * ex;
  if (Math.abs(den) < 1e-12) return Infinity;
  const t = ((ax - lx) * ez - (az - lz) * ex) / den, u = ((ax - lx) * s - (az - lz) * c) / den;
  return t >= 0 && u >= 0 && u <= 1 ? t : Infinity;
}
function rayHit(o, lx, lz, c, s) {
  if (!o.ux && !o.uz) return rayCircle(lx, lz, c, s, o.x, o.z, o.r);
  const half = Math.hypot(o.ux, o.uz), nx = (-o.uz / half) * o.r, nz = (o.ux / half) * o.r;
  const ax = o.x - o.ux, az = o.z - o.uz, bx = o.x + o.ux, bz = o.z + o.uz;
  return Math.min(rayCircle(lx, lz, c, s, ax, az, o.r), rayCircle(lx, lz, c, s, bx, bz, o.r), raySeg(lx, lz, c, s, ax + nx, az + nz, bx + nx, bz + nz), raySeg(lx, lz, c, s, ax - nx, az - nz, bx - nx, bz - nz));
}
// The lit area as a fan of rays from the lantern: evenly spaced, plus a pair either side of every
// obstacle's silhouette edge so the shadow boundaries are exact. Sorted by angle.
// With `deep`, each ray also lists every obstacle it crosses, for shaded()'s trust test.
export function castLight(map, L, base = 360, deep = false) {
  const far = L.reach ?? RULES.reach;
  const angs = [], E = 1e-4, wrap = (a) => (a < -Math.PI ? a + 2 * Math.PI : a >= Math.PI ? a - 2 * Math.PI : a);
  for (let i = 0; i < base; i++) angs.push(-Math.PI + (i * 2 * Math.PI) / base);
  for (const o of map.obstacles) {
    const ends = o.ux || o.uz ? [[o.x - o.ux, o.z - o.uz], [o.x + o.ux, o.z + o.uz]] : [[o.x, o.z]];
    for (const [cx, cz] of ends) {
      const d = Math.hypot(cx - L.x, cz - L.z);
      if (d <= o.r) continue;
      const t = Math.atan2(cz - L.z, cx - L.x), a = Math.asin(o.r / d);
      angs.push(wrap(t - a - E), wrap(t - a + E), wrap(t + a - E), wrap(t + a + E));
    }
  }
  angs.sort((p, q) => p - q);
  const ang = Float64Array.from(angs), dist = new Float64Array(ang.length), hits = deep ? [] : null;
  for (let i = 0; i < ang.length; i++) {
    const c = Math.cos(ang[i]), s = Math.sin(ang[i]), all = [];
    let best = far;
    for (const o of map.obstacles) { const t = rayHit(o, L.x, L.z, c, s); if (t < best) best = t; if (deep && t < far) all.push(t); }
    dist[i] = best;
    if (deep) hits.push(all);
  }
  return { x: L.x, z: L.z, far, ang, dist, hits };
}
// Reads the fan: true when the point is safely past the lit reach of both neighbouring rays.
// `trust` narrows that to shade cast by something at least 1/trust of the way to the point.
// Shade from an obstacle near the lantern sweeps fast when the lantern moves; nearby shade is slow.
export function shaded(light, x, z, trust = 0) {
  const dx = x - light.x, dz = z - light.z, a = Math.atan2(dz, dx), { ang, dist, hits } = light, n = ang.length, d = Math.hypot(dx, dz);
  let lo = 0, hi = n;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (ang[mid] <= a) lo = mid + 1; else hi = mid; }
  const i = (lo + n - 1) % n, j = lo % n;
  if (!trust || !hits) return d > Math.max(dist[i], dist[j]) + 0.02;
  if (d > light.far + 1) return true;
  const near = d / trust, ok = (list) => list.some((t) => t >= near && t < d - 0.02);
  return ok(hits[i]) && ok(hits[j]);
}

// ---------- movement ----------
export function walkable(map, x, z, r = SH_R) {
  if (!inBoard(x, z, r + 0.2)) return false;
  for (const o of map.obstacles) if (spineDist(o, x, z) < o.r + r - 1e-6) return false;
  return true;
}
// Walks a round body by (dx, dz), sliding around obstacles and stopping at the board's edge.
export function moveBody(map, p, dx, dz, r = SH_R) {
  let x = p.x, z = p.z;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12)), sx = dx / n, sz = dz / n;
  for (let i = 0; i < n; i++) {
    let nx = x + sx, nz = z + sz;
    for (let pass = 0; pass < 2; pass++) for (const o of map.obstacles) {
      const [cx, cz] = nearestOnSpine(o, nx, nz), need = o.r + r;
      let ox = nx - cx, oz = nz - cz, d = Math.hypot(ox, oz);
      if (d >= need) continue;
      if (d < 1e-6) { ox = x - cx; oz = z - cz; d = Math.hypot(ox, oz); if (d < 1e-6) { ox = 1; oz = 0; d = 1; } }
      nx = cx + (ox / d) * need; nz = cz + (oz / d) * need;
    }
    if (!walkable(map, nx, nz, r)) {
      if (walkable(map, nx, z, r)) nz = z; else if (walkable(map, x, nz, r)) nx = x; else break;
    }
    x = nx; z = nz;
  }
  return { x, z };
}

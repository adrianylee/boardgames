// @ts-check
// Plane geometry shared by the server sims and the client renderers. Pure functions, no state.

/** @typedef {{x: number, y: number}} Vec */
/** @typedef {{x: number, y: number, w: number, h: number}} Rect  x, y is the top-left corner */

/** @param {number} v @param {number} lo @param {number} hi */
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
/** @param {number} a @param {number} b @param {number} t */
export const lerp = (a, b, t) => a + (b - a) * t;
/** @param {Vec} a @param {Vec} b */
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** @param {Vec} v */
export const len = (v) => Math.hypot(v.x, v.y);

/** Scales a vector down to length 1 when it is longer. Shorter vectors pass through, so analog input keeps its magnitude.
 * @param {Vec} v @returns {Vec} */
export function clampUnit(v) {
  const l = Math.hypot(v.x, v.y);
  return l > 1 ? { x: v.x / l, y: v.y / l } : { x: v.x, y: v.y };
}

/** Rounds to a fixed grid. Views quantize coordinates so a payload carries no more precision than a client needs.
 * @param {number} v @param {number} [step] */
export const quantize = (v, step = 0.01) => Math.round(v / step) * step;

/** Smallest signed difference between two angles, in (-PI, PI].
 * @param {number} a @param {number} b */
export function angleDiff(a, b) {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

/** @param {Vec} p @param {Rect} r */
export const pointInRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/** @param {Vec} c @param {number} radius @param {Rect} r */
export function circleHitsRect(c, radius, r) {
  const dx = c.x - clamp(c.x, r.x, r.x + r.w), dy = c.y - clamp(c.y, r.y, r.y + r.h);
  return dx * dx + dy * dy < radius * radius;
}

/**
 * Pushes a circle out of every wall it overlaps and returns the corrected centre. Three passes
 * settle a circle wedged in a corner between two walls.
 * @param {Vec} c @param {number} radius @param {readonly Rect[]} walls @returns {Vec}
 */
export function pushOut(c, radius, walls) {
  let x = c.x, y = c.y;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const r of walls) {
      const nx = clamp(x, r.x, r.x + r.w), ny = clamp(y, r.y, r.y + r.h);
      const dx = x - nx, dy = y - ny, d2 = dx * dx + dy * dy;
      if (d2 >= radius * radius) continue;
      moved = true;
      if (d2 > 1e-12) {
        const d = Math.sqrt(d2), push = radius - d;
        x += (dx / d) * push;
        y += (dy / d) * push;
        continue;
      }
      // The centre is inside the rect. Leave through the nearest side.
      const left = x - r.x, right = r.x + r.w - x, top = y - r.y, bottom = r.y + r.h - y;
      const m = Math.min(left, right, top, bottom);
      if (m === left) x = r.x - radius;
      else if (m === right) x = r.x + r.w + radius;
      else if (m === top) y = r.y - radius;
      else y = r.y + r.h + radius;
    }
    if (!moved) break;
  }
  return { x, y };
}

/**
 * Moves a circle by (dx, dy) and slides it along walls. Long moves are split into steps no longer
 * than half the radius, so a fast avatar cannot tunnel through a thin wall.
 * @param {Vec} c @param {number} dx @param {number} dy @param {number} radius @param {readonly Rect[]} walls
 * @param {{width: number, height: number}} [bounds]  keeps the circle inside 0..width, 0..height
 * @returns {Vec}
 */
export function slideCircle(c, dx, dy, radius, walls, bounds) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (radius * 0.5)));
  let p = { x: c.x, y: c.y };
  for (let i = 0; i < steps; i++) {
    p = pushOut({ x: p.x + dx / steps, y: p.y + dy / steps }, radius, walls);
    if (bounds) {
      p.x = clamp(p.x, radius, bounds.width - radius);
      p.y = clamp(p.y, radius, bounds.height - radius);
    }
  }
  return p;
}

/** Slab test. True when the open segment a-b crosses the rect.
 * @param {Vec} a @param {Vec} b @param {Rect} r */
export function segmentHitsRect(a, b, r) {
  let t0 = 0, t1 = 1;
  const d = [b.x - a.x, b.y - a.y], lo = [r.x - a.x, r.y - a.y], hi = [r.x + r.w - a.x, r.y + r.h - a.y];
  for (let i = 0; i < 2; i++) {
    if (Math.abs(d[i]) < 1e-12) {
      if (lo[i] > 0 || hi[i] < 0) return false;
      continue;
    }
    let n = lo[i] / d[i], f = hi[i] / d[i];
    if (n > f) [n, f] = [f, n];
    t0 = Math.max(t0, n);
    t1 = Math.min(t1, f);
    if (t0 > t1) return false;
  }
  return true;
}

/** Line of sight: no wall crosses the segment a-b.
 * @param {Vec} a @param {Vec} b @param {readonly Rect[]} walls */
export function hasLineOfSight(a, b, walls) {
  for (const r of walls) if (segmentHitsRect(a, b, r)) return false;
  return true;
}

/**
 * True when `target` lies inside the cone at `origin` facing `facing` (radians), with the given
 * half angle and range. Walls are not considered; pair it with hasLineOfSight.
 * @param {Vec} origin @param {number} facing @param {number} halfAngle @param {number} range @param {Vec} target
 */
export function inCone(origin, facing, halfAngle, range, target) {
  const dx = target.x - origin.x, dy = target.y - origin.y, d = Math.hypot(dx, dy);
  if (d > range) return false;
  if (d < 1e-9) return true;
  return Math.abs(angleDiff(Math.atan2(dy, dx), facing)) <= halfAngle;
}

/** A deterministic uniform [0, 1) generator (mulberry32), for sims and tests.
 * @param {number} seed @returns {() => number} */
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

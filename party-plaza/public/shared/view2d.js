// @ts-check
/**
 * Canvas fitting and camera math shared by app.js and every GameClient.
 * A Viewport maps a world rectangle onto a screen box of the same aspect (letterbox or pillarbox).
 * @typedef {{x: number, y: number, w: number, h: number}} Rect
 * @typedef Viewport
 * @prop {Rect} world   the world rectangle being shown, in world units
 * @prop {Rect} screen  where it lands on the canvas, in CSS px
 * @prop {number} scale CSS px per world unit
 */

/** Resizes the backing store to the element's CSS size times devicePixelRatio. Returns the CSS size. */
export function sizeCanvas(/** @type {HTMLCanvasElement} */ canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const bw = Math.max(1, Math.round(w * dpr)), bh = Math.max(1, Math.round(h * dpr));
  if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
  return { w, h, dpr };
}

/** @param {Rect} world @param {number} w @param {number} h @param {number} [pad] @returns {Viewport} */
export function fit(world, w, h, pad = 0) {
  const scale = Math.max(0.0001, Math.min((w - 2 * pad) / world.w, (h - 2 * pad) / world.h));
  const sw = world.w * scale, sh = world.h * scale;
  return { world, scale, screen: { x: (w - sw) / 2, y: (h - sh) / 2, w: sw, h: sh } };
}

/** @param {Viewport} vp @param {number} sx @param {number} sy CSS px relative to the canvas */
export function toWorld(vp, sx, sy) {
  return { x: vp.world.x + (sx - vp.screen.x) / vp.scale, y: vp.world.y + (sy - vp.screen.y) / vp.scale };
}

/** @param {Viewport} vp @param {number} wx @param {number} wy */
export function toScreen(vp, wx, wy) {
  return { x: vp.screen.x + (wx - vp.world.x) * vp.scale, y: vp.screen.y + (wy - vp.world.y) * vp.scale };
}

/** Sets the context so drawing happens in world units, clipped to the shown world rect. Pair with g.restore(). */
export function enterWorld(/** @type {CanvasRenderingContext2D} */ g, /** @type {Viewport} */ vp, /** @type {number} */ dpr) {
  g.save();
  g.setTransform(dpr * vp.scale, 0, 0, dpr * vp.scale, dpr * (vp.screen.x - vp.world.x * vp.scale), dpr * (vp.screen.y - vp.world.y * vp.scale));
  g.beginPath();
  g.rect(vp.world.x, vp.world.y, vp.world.w, vp.world.h);
  g.clip();
}

/**
 * A camera rect of size viewW x viewH centred on target and kept inside the world bounds.
 * @param {{x: number, y: number}} target @param {number} viewW @param {number} viewH @param {{w: number, h: number}} world
 * @returns {Rect}
 */
export function follow(target, viewW, viewH, world) {
  const clampTo = (v, size, max) => (size >= max ? (max - size) / 2 : Math.min(Math.max(v - size / 2, 0), max - size));
  return { x: clampTo(target.x, viewW, world.w), y: clampTo(target.y, viewH, world.h), w: viewW, h: viewH };
}

/**
 * Fills the bars around the stage with a toy plaza pattern: tiles plus drifting diamonds and circles.
 * @param {CanvasRenderingContext2D} g @param {Viewport} vp @param {number} w @param {number} h @param {number} now
 */
export function drawSurround(g, vp, w, h, now) {
  g.fillStyle = "#24294a";
  g.fillRect(0, 0, w, h);
  const s = vp.screen, bars = [];
  if (s.x > 1) bars.push({ x: 0, y: 0, w: s.x, h }, { x: s.x + s.w, y: 0, w: w - s.x - s.w, h });
  if (s.y > 1) bars.push({ x: 0, y: 0, w, h: s.y }, { x: 0, y: s.y + s.h, w, h: h - s.y - s.h });
  const cell = 46, colors = ["#ff4f7b", "#27b3ff", "#ffd23f", "#7ee081", "#b388ff"];
  for (const b of bars) {
    g.save();
    g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip();
    for (let gx = Math.floor(b.x / cell); gx * cell < b.x + b.w; gx++) {
      for (let gy = Math.floor(b.y / cell); gy * cell < b.y + b.h; gy++) {
        const cx = gx * cell + cell / 2, cy = gy * cell + cell / 2, k = (gx * 7 + gy * 13) & 7;
        g.globalAlpha = 0.16;
        g.fillStyle = "#3a406b";
        g.fillRect(gx * cell + 3, gy * cell + 3, cell - 6, cell - 6);
        if (k > 1) continue;
        const bob = Math.sin(now / 900 + gx + gy * 2) * 4;
        g.globalAlpha = 0.55;
        g.fillStyle = colors[(gx + gy * 3 + 50) % colors.length];
        g.beginPath();
        if (k === 0) { g.moveTo(cx, cy - 10 + bob); g.lineTo(cx + 10, cy + bob); g.lineTo(cx, cy + 10 + bob); g.lineTo(cx - 10, cy + bob); }
        else g.arc(cx, cy + bob, 8, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
  }
  g.globalAlpha = 1;
  g.strokeStyle = "#11142a";
  g.lineWidth = 4;
  g.strokeRect(s.x - 2, s.y - 2, s.w + 4, s.h + 4);
}

export const lerp = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) => a + (b - a) * t;

/** Interpolates radians along the shorter arc. */
export function lerpAngle(/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/**
 * Entities of next with x, y (and any listed angle keys) interpolated from the same id in prev.
 * Entities new in next are drawn where next has them; entities gone from next disappear.
 * @template {{x: number, y: number}} T
 * @param {T[] | undefined} prev @param {T[] | undefined} next @param {number} t
 * @param {{key?: string, angles?: string[]}} [opts]
 * @returns {T[]}
 */
export function lerpById(prev, next, t, opts = {}) {
  if (!Array.isArray(next)) return [];
  const key = opts.key || "id", angles = opts.angles || ["aim", "angle", "dir"];
  const before = new Map((Array.isArray(prev) ? prev : []).map((e) => [/** @type {any} */ (e)[key], e]));
  return next.map((e) => {
    const p = /** @type {any} */ (before.get(/** @type {any} */ (e)[key]));
    if (!p || typeof p.x !== "number" || typeof e.x !== "number") return e;
    /** @type {any} */
    const out = { ...e, x: lerp(p.x, e.x, t), y: lerp(p.y, e.y, t) };
    for (const a of angles) if (typeof p[a] === "number" && typeof out[a] === "number") out[a] = lerpAngle(p[a], out[a], t);
    return out;
  });
}

/**
 * Eases your own avatars toward their newest server position (about 60 ms), per DESIGN.md decision 2.
 * @param {number} [tauMs]
 */
export function createSmoother(tauMs = 60) {
  /** @type {Map<string, {x: number, y: number, at: number}>} */
  const seen = new Map();
  /** @param {string} id @param {number} x @param {number} y @param {number} now */
  return function smooth(id, x, y, now) {
    const s = seen.get(id);
    if (!s || Math.hypot(s.x - x, s.y - y) > 400) { seen.set(id, { x, y, at: now }); return { x, y }; }
    const k = 1 - Math.exp(-Math.max(0, now - s.at) / tauMs);
    s.x += (x - s.x) * k; s.y += (y - s.y) * k; s.at = now;
    return { x: s.x, y: s.y };
  };
}

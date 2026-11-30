// @ts-check
// Lantern Mansion client: input sampling, the mansion art, darkness cut by flashlight cones, and the
// hunters' proximity pulse. It draws only what the server's view holds, so a hunter's screen can
// never show a ghost the server did not send.
import { CONFIG } from "./config.js";
import { MAP } from "./map.js";
import { lerp, lerpById, createSmoother } from "../../shared/view2d.js";

const WORLD = { w: MAP.width, h: MAP.height };
const HUNTER_COLORS = ["#ffd23f", "#7ee081", "#5ad1e6", "#ff8a3d"];
const GHOST_COLOR = "#c9b6ff";
const BEAM = 1, USE = 2, DASH = 1;
const TAU = Math.PI * 2;

const CONTROLS = {
  special: [
    { keys: "W A S D or arrows", action: "Drift through the mansion" },
    ...(CONFIG.ghost.dash.enabled ? [{ keys: "Shift", action: "Shift dash (short burst, then a cooldown)" }] : []),
    { keys: "Touch a hunter", action: "Hold contact to fill the grab meter and down them" },
  ],
  crew: [
    { keys: "W A S D or arrows", action: "Walk" },
    { keys: "Mouse", action: "Aim your flashlight" },
    { keys: "Hold left click or Space", action: "Shine (drains battery)" },
    { keys: "Hold E on a glowing pad", action: "Recharge your battery" },
    { keys: "Hold E near a downed hunter", action: "Revive them" },
    { keys: "1 to 6, right click", action: "Call out a room or a spot" },
  ],
  bench: [{ keys: "Sit tight", action: "You join at the next match" }],
};

/** @param {ReadonlySet<string>} keys @param {string} up @param {string} down @param {string} left @param {string} right */
function axis(keys, up, down, left, right) {
  const x = (keys.has(right) ? 1 : 0) - (keys.has(left) ? 1 : 0), y = (keys.has(down) ? 1 : 0) - (keys.has(up) ? 1 : 0);
  const n = Math.hypot(x, y) || 1;
  return { x: x / n, y: y / n };
}
/** @param {ReadonlySet<string>} keys */
function moveAxis(keys) {
  const a = axis(keys, "KeyW", "KeyS", "KeyA", "KeyD"), b = axis(keys, "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight");
  return a.x || a.y ? a : b;
}

let lastHeld = 0;
const smooth = createSmoother(60);

// ---------------------------------------------------------------------------------------------
// Light geometry: the client clips each beam to the walls the same way the server tests it.
// ---------------------------------------------------------------------------------------------

/** Distance along a unit ray to the first solid, capped at max.
 * @param {number} ox @param {number} oy @param {number} dx @param {number} dy @param {number} max */
function rayLength(ox, oy, dx, dy, max) {
  let best = max;
  for (const r of MAP.solids) {
    let t0 = 0, t1 = best;
    const o = [ox, oy], d = [dx, dy], lo = [r.x, r.y], hi = [r.x + r.w, r.y + r.h];
    let hit = true;
    for (let i = 0; i < 2 && hit; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) hit = false; continue; }
      let n = (lo[i] - o[i]) / d[i], f = (hi[i] - o[i]) / d[i];
      if (n > f) [n, f] = [f, n];
      t0 = Math.max(t0, n);
      t1 = Math.min(t1, f);
      if (t0 > t1) hit = false;
    }
    if (hit && t0 < best) best = t0;
  }
  return best;
}

/** The beam polygon of one hunter, clipped by walls. @param {{x: number, y: number, aim: number}} h @param {number} range */
function beamPolygon(h, range) {
  const half = CONFIG.flashlight.halfAngle, rays = 40, pts = [{ x: h.x, y: h.y }];
  for (let i = 0; i <= rays; i++) {
    const a = h.aim - half + (2 * half * i) / rays, dx = Math.cos(a), dy = Math.sin(a);
    const l = rayLength(h.x, h.y, dx, dy, range);
    pts.push({ x: h.x + dx * l, y: h.y + dy * l });
  }
  return pts;
}

/** @param {CanvasRenderingContext2D} g @param {{x: number, y: number}[]} pts */
function polyPath(g, pts) {
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.closePath();
}

// ---------------------------------------------------------------------------------------------
// The mansion, painted once into an offscreen canvas at twice world resolution.
// ---------------------------------------------------------------------------------------------

/** Deterministic noise so the painted floor is the same on every load. @param {number} i */
const hash = (i) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** @type {Record<string, (g: CanvasRenderingContext2D, r: import("./map.js").Room) => void>} */
const FLOORS = {
  marble(g, r) {
    const c = 40;
    for (let x = r.x; x < r.x + r.w; x += c) for (let y = r.y; y < r.y + r.h; y += c) {
      g.fillStyle = ((x - r.x) / c + (y - r.y) / c) % 2 ? "#a79e8a" : "#c9bfa6";
      g.fillRect(x, y, c, c);
    }
    g.strokeStyle = "rgba(90,70,40,.35)";
    g.lineWidth = 1;
    for (let i = 0; i < 14; i++) {
      const x = r.x + hash(i) * r.w, y = r.y + hash(i + 40) * r.h;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 18, y + 10, x + 34, y + 4); g.stroke();
    }
    g.fillStyle = "#6b2737";
    g.beginPath(); g.ellipse(r.x + r.w / 2, r.y + r.h - 70, 120, 46, 0, 0, TAU); g.fill();
    g.strokeStyle = "#d8b35a"; g.lineWidth = 4; g.stroke();
  },
  books(g, r) {
    g.fillStyle = "#26402e";
    g.fillRect(r.x, r.y, r.w, r.h);
    g.strokeStyle = "rgba(160,200,140,.12)";
    g.lineWidth = 2;
    for (let x = r.x - r.h; x < r.x + r.w; x += 36) {
      g.beginPath(); g.moveTo(x, r.y); g.lineTo(x + r.h, r.y + r.h); g.stroke();
      g.beginPath(); g.moveTo(x + r.h, r.y); g.lineTo(x, r.y + r.h); g.stroke();
    }
  },
  carpet(g, r) {
    g.fillStyle = "#3a2a2a";
    g.fillRect(r.x, r.y, r.w, r.h);
    g.fillStyle = "#6e1e2a";
    g.fillRect(r.x + 26, r.y + 26, r.w - 52, r.h - 52);
    g.strokeStyle = "#d8b35a";
    g.lineWidth = 4;
    g.strokeRect(r.x + 38, r.y + 38, r.w - 76, r.h - 76);
    g.fillStyle = "rgba(216,179,90,.22)";
    for (let x = r.x + 90; x < r.x + r.w - 60; x += 110) for (let y = r.y + 90; y < r.y + r.h - 60; y += 110) {
      g.beginPath(); g.moveTo(x, y - 18); g.lineTo(x + 18, y); g.lineTo(x, y + 18); g.lineTo(x - 18, y); g.closePath(); g.fill();
    }
  },
  parquet(g, r) {
    const pw = 60, ph = 20;
    for (let y = r.y, row = 0; y < r.y + r.h; y += ph, row++) for (let x = r.x - (row % 2) * 30; x < r.x + r.w; x += pw) {
      g.fillStyle = hash(x * 3 + y) > 0.5 ? "#8a5a35" : "#7a4e2d";
      g.fillRect(x, y, pw - 2, ph - 2);
    }
  },
  tile(g, r) {
    const c = 30;
    for (let x = r.x; x < r.x + r.w; x += c) for (let y = r.y; y < r.y + r.h; y += c) {
      g.fillStyle = ((x - r.x) / c + (y - r.y) / c) % 2 ? "#9fbac6" : "#d7e6ea";
      g.fillRect(x + 1, y + 1, c - 2, c - 2);
    }
  },
  garden(g, r) {
    g.fillStyle = "#2b5a40";
    g.fillRect(r.x, r.y, r.w, r.h);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(${90 + hash(i) * 60},${150 + hash(i + 9) * 60},90,.25)`;
      g.beginPath(); g.arc(r.x + hash(i + 3) * r.w, r.y + hash(i + 7) * r.h, 6 + hash(i + 5) * 16, 0, TAU); g.fill();
    }
    g.fillStyle = "#8d8a7a";
    for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(r.x + 60 + i * 48, r.y + r.h - 40 - (i % 2) * 18, 18, 12, 0, 0, TAU); g.fill(); }
  },
  stone(g, r) {
    g.fillStyle = "#34313f";
    g.fillRect(r.x, r.y, r.w, r.h);
    for (let y = r.y, row = 0; y < r.y + r.h; y += 46, row++) for (let x = r.x - (row % 2) * 34; x < r.x + r.w; x += 68) {
      const k = hash(x + y * 7);
      g.fillStyle = `rgb(${68 + k * 22},${64 + k * 20},${80 + k * 22})`;
      g.fillRect(x + 2, y + 2, 64, 42);
    }
  },
};

/** @type {Record<string, (g: CanvasRenderingContext2D, f: {x: number, y: number, w: number, h: number}, i: number) => void>} */
const PIECES = {
  cabinet(g, f) {
    block(g, f, "#5b3a24", "#3a2414");
    g.strokeStyle = "#7d5534"; g.lineWidth = 2;
    for (let x = f.x + 6; x < f.x + f.w - 6; x += 24) g.strokeRect(x, f.y + 5, 18, f.h - 10);
  },
  table(g, f) {
    block(g, f, "#7a4b2a", "#4a2c16");
    g.fillStyle = "#93603a"; g.fillRect(f.x + 6, f.y + 6, f.w - 12, f.h - 12);
    g.fillStyle = "#f4e4b0";
    for (let x = f.x + 24; x < f.x + f.w - 10; x += 44) { g.beginPath(); g.arc(x, f.y + f.h / 2, 5, 0, TAU); g.fill(); }
  },
  statue(g, f) {
    block(g, f, "#8f8a9a", "#55506a");
    g.fillStyle = "#cfcad8"; g.beginPath(); g.arc(f.x + f.w / 2, f.y + f.h / 2, f.w * 0.32, 0, TAU); g.fill();
  },
  shelf(g, f, i) {
    block(g, f, "#3b2616", "#20140a");
    const spines = ["#b23a48", "#e0b04f", "#3f6fa0", "#5d9b5b", "#8e5ea2", "#d07a3a"];
    for (let x = f.x + 4, k = i * 17; x < f.x + f.w - 4; k++) {
      const w = 5 + Math.floor(hash(k) * 6);
      g.fillStyle = spines[k % spines.length];
      g.fillRect(x, f.y + 4, Math.min(w, f.x + f.w - 4 - x), f.h - 8);
      x += w + 1;
    }
  },
  desk(g, f) {
    block(g, f, "#6a4226", "#3a2414");
    g.fillStyle = "#2f5a3a"; g.fillRect(f.x + 8, f.y + 8, f.w - 16, f.h - 16);
    g.fillStyle = "#ffd98a"; g.beginPath(); g.arc(f.x + f.w - 14, f.y + 14, 6, 0, TAU); g.fill();
  },
  piano(g, f) {
    block(g, f, "#141018", "#000");
    g.fillStyle = "#f2eee6"; g.fillRect(f.x + 6, f.y + f.h - 18, f.w - 12, 12);
    g.fillStyle = "#141018";
    for (let x = f.x + 10; x < f.x + f.w - 10; x += 9) g.fillRect(x, f.y + f.h - 18, 4, 7);
  },
  pillar(g, f) {
    block(g, f, "#6d6478", "#3e3648");
    g.fillStyle = "#d9d2e4"; g.beginPath(); g.arc(f.x + f.w / 2, f.y + f.h / 2, f.w * 0.4, 0, TAU); g.fill();
    g.strokeStyle = "#a69db6"; g.lineWidth = 2; g.stroke();
  },
  hearth(g, f) {
    block(g, f, "#7a3b2a", "#3e1c12");
    const glow = g.createRadialGradient(f.x + f.w / 2, f.y + f.h, 4, f.x + f.w / 2, f.y + f.h, 70);
    glow.addColorStop(0, "rgba(255,150,60,.55)"); glow.addColorStop(1, "rgba(255,150,60,0)");
    g.fillStyle = glow; g.fillRect(f.x - 40, f.y, f.w + 80, f.h + 70);
    g.fillStyle = "#ffb347"; g.fillRect(f.x + 30, f.y + f.h - 10, f.w - 60, 8);
  },
  sofa(g, f) {
    block(g, f, "#5b2a5e", "#331435");
    g.fillStyle = "#7b3c7e";
    for (let x = f.x + 6; x < f.x + f.w - 6; x += 48) g.fillRect(x, f.y + 6, 42, f.h - 12);
  },
  counter(g, f) {
    block(g, f, "#8c8f99", "#4c4f59");
    g.fillStyle = "#b9bcc6"; g.fillRect(f.x + 4, f.y + 4, f.w - 8, f.h - 8);
  },
  stove(g, f) {
    block(g, f, "#222", "#000");
    g.strokeStyle = "#c24b2b"; g.lineWidth = 3;
    for (const [dx, dy] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.72], [0.7, 0.72]]) { g.beginPath(); g.arc(f.x + f.w * dx, f.y + f.h * dy, 7, 0, TAU); g.stroke(); }
  },
  planter(g, f) {
    block(g, f, "#a0522d", "#5e2f18");
    g.fillStyle = "#3f8f4f";
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(f.x + f.w / 2 + Math.cos(i) * 14, f.y + f.h / 2 + Math.sin(i * 2) * 14, 12, 0, TAU); g.fill(); }
  },
  fountain(g, f) {
    const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
    g.fillStyle = "#77738a"; g.beginPath(); g.arc(cx, cy, f.w / 2, 0, TAU); g.fill();
    g.fillStyle = "#3d7fb8"; g.beginPath(); g.arc(cx, cy, f.w / 2 - 8, 0, TAU); g.fill();
    g.strokeStyle = "rgba(200,235,255,.5)"; g.lineWidth = 2;
    for (const r of [10, 20, 28]) { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); }
  },
  bench(g, f) {
    block(g, f, "#6e4a2c", "#3a2414");
    g.strokeStyle = "#8f6640"; g.lineWidth = 2;
    for (let y = f.y + 7; y < f.y + f.h - 3; y += 7) { g.beginPath(); g.moveTo(f.x + 4, y); g.lineTo(f.x + f.w - 4, y); g.stroke(); }
  },
  coffin(g, f) {
    const cx = f.x + f.w / 2;
    g.fillStyle = "#3a2418";
    g.beginPath();
    g.moveTo(cx - f.w * 0.3, f.y); g.lineTo(cx + f.w * 0.3, f.y); g.lineTo(f.x + f.w, f.y + f.h * 0.28);
    g.lineTo(cx + f.w * 0.32, f.y + f.h); g.lineTo(cx - f.w * 0.32, f.y + f.h); g.lineTo(f.x, f.y + f.h * 0.28);
    g.closePath(); g.fill();
    g.strokeStyle = "#16100a"; g.lineWidth = 3; g.stroke();
    g.fillStyle = "#b89b6a"; g.fillRect(cx - 2, f.y + 22, 4, 40); g.fillRect(cx - 10, f.y + 34, 20, 4);
  },
  altar(g, f) {
    block(g, f, "#5d5870", "#2f2b3c");
    for (let i = 0; i < 5; i++) {
      const x = f.x + 16 + i * ((f.w - 32) / 4);
      const glow = g.createRadialGradient(x, f.y + 10, 1, x, f.y + 10, 22);
      glow.addColorStop(0, "rgba(255,210,120,.7)"); glow.addColorStop(1, "rgba(255,210,120,0)");
      g.fillStyle = glow; g.fillRect(x - 22, f.y - 12, 44, 44);
      g.fillStyle = "#f3ead2"; g.fillRect(x - 3, f.y + 10, 6, 14);
    }
  },
};

/** A raised block with a lit top edge and a drop shadow. */
function block(/** @type {CanvasRenderingContext2D} */ g, /** @type {{x: number, y: number, w: number, h: number}} */ f, /** @type {string} */ fill, /** @type {string} */ edge) {
  g.fillStyle = "rgba(0,0,0,.35)";
  g.fillRect(f.x + 5, f.y + 6, f.w, f.h);
  g.fillStyle = fill;
  g.fillRect(f.x, f.y, f.w, f.h);
  g.strokeStyle = edge;
  g.lineWidth = 3;
  g.strokeRect(f.x + 1.5, f.y + 1.5, f.w - 3, f.h - 3);
}

/** @type {HTMLCanvasElement | null} */
let mansion = null;
function mansionCanvas() {
  if (mansion) return mansion;
  const k = 2, c = document.createElement("canvas");
  c.width = WORLD.w * k;
  c.height = WORLD.h * k;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
  g.setTransform(k, 0, 0, k, 0, 0);
  g.fillStyle = "#120e1c";
  g.fillRect(0, 0, WORLD.w, WORLD.h);
  for (const r of MAP.rooms) {
    g.save();
    g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip();
    FLOORS[r.floor](g, r);
    const edge = g.createLinearGradient(r.x, r.y, r.x, r.y + 40);
    edge.addColorStop(0, "rgba(0,0,0,.45)"); edge.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = edge; g.fillRect(r.x, r.y, r.w, 40);
    g.font = "700 22px Figtree, system-ui, sans-serif";
    g.fillStyle = "rgba(255,255,255,.22)";
    g.textAlign = "left";
    g.fillText(r.label.toUpperCase(), r.x + 14, r.y + r.h - 14);
    g.restore();
  }
  for (const d of MAP.doors) {
    g.fillStyle = "#5a3b25";
    g.fillRect(d.x - (d.h > d.w ? 8 : 0), d.y - (d.w > d.h ? 8 : 0), d.w + (d.h > d.w ? 16 : 0), d.h + (d.w > d.h ? 16 : 0));
    g.fillStyle = "#c9a86a";
    if (d.w > d.h) { g.fillRect(d.x, d.y + d.h / 2 - 2, d.w, 4); } else { g.fillRect(d.x + d.w / 2 - 2, d.y, 4, d.h); }
  }
  for (const w of MAP.walls) {
    g.fillStyle = "#2b2238";
    g.fillRect(w.x, w.y, w.w, w.h);
    g.fillStyle = "#4b3d63";
    g.fillRect(w.x, w.y, w.w, 3);
    g.fillStyle = "#17111f";
    g.fillRect(w.x, w.y + w.h - 3, w.w, 3);
  }
  for (const d of MAP.doors) {
    g.fillStyle = "#8a6a3a";
    if (d.w > d.h) { g.fillRect(d.x - 6, d.y - 2, 6, d.h + 4); g.fillRect(d.x + d.w, d.y - 2, 6, d.h + 4); }
    else { g.fillRect(d.x - 2, d.y - 6, d.w + 4, 6); g.fillRect(d.x - 2, d.y + d.h, d.w + 4, 6); }
  }
  MAP.furniture.forEach((f, i) => PIECES[f.kind](g, f, i));
  return (mansion = c);
}

// ---------------------------------------------------------------------------------------------
// Darkness and static, redrawn each frame into small layers and scaled up.
// ---------------------------------------------------------------------------------------------

const DARK_SCALE = 0.5;
/** @type {HTMLCanvasElement | null} */
let darkLayer = null;
/** @type {HTMLCanvasElement | null} */
let noiseLayer = null;

/** @param {CanvasRenderingContext2D} g @param {number} x @param {number} y @param {number} r @param {number} strength */
function cutGlow(g, x, y, r, strength) {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, `rgba(0,0,0,${strength})`);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

/**
 * @param {CanvasRenderingContext2D} g @param {any[]} hunters @param {number} range @param {number} darkness 0..1
 */
function drawDarkness(g, hunters, range, darkness) {
  if (!darkLayer) {
    darkLayer = document.createElement("canvas");
    darkLayer.width = WORLD.w * DARK_SCALE;
    darkLayer.height = WORLD.h * DARK_SCALE;
  }
  const d = /** @type {CanvasRenderingContext2D} */ (darkLayer.getContext("2d"));
  d.setTransform(1, 0, 0, 1, 0, 0);
  d.globalCompositeOperation = "source-over";
  d.clearRect(0, 0, darkLayer.width, darkLayer.height);
  d.setTransform(DARK_SCALE, 0, 0, DARK_SCALE, 0, 0);
  d.fillStyle = `rgba(5,3,14,${darkness})`;
  d.fillRect(0, 0, WORLD.w, WORLD.h);
  d.globalCompositeOperation = "destination-out";
  for (const s of MAP.stations) cutGlow(d, s.x, s.y, 58, 0.75);
  for (const h of hunters) {
    cutGlow(d, h.x, h.y, h.down ? 46 : 84, 0.9);
    if (!h.on) continue;
    const grad = d.createRadialGradient(h.x, h.y, 10, h.x, h.y, range);
    grad.addColorStop(0, "rgba(0,0,0,1)");
    grad.addColorStop(0.75, "rgba(0,0,0,.92)");
    grad.addColorStop(1, "rgba(0,0,0,.35)");
    d.fillStyle = grad;
    polyPath(d, beamPolygon(h, range));
    d.fill();
  }
  d.globalCompositeOperation = "source-over";
  g.drawImage(darkLayer, 0, 0, WORLD.w, WORLD.h);
}

/** Warm light on top of the darkness so beams read as light, not just holes. */
function drawBeams(/** @type {CanvasRenderingContext2D} */ g, /** @type {any[]} */ hunters, /** @type {number} */ range, /** @type {number} */ now) {
  g.save();
  g.globalCompositeOperation = "lighter";
  for (const h of hunters) {
    if (!h.on) continue;
    const flicker = h.battery < 20 ? 0.6 + 0.4 * Math.abs(Math.sin(now / 37 + h.n)) : 1;
    const grad = g.createRadialGradient(h.x, h.y, 8, h.x, h.y, range);
    grad.addColorStop(0, `rgba(255,236,170,${0.34 * flicker})`);
    grad.addColorStop(1, "rgba(255,220,140,0)");
    g.fillStyle = grad;
    polyPath(g, beamPolygon(h, range));
    g.fill();
  }
  g.restore();
}

/** Full-screen static whose strength follows the hunter's proximity level. */
function drawStatic(/** @type {CanvasRenderingContext2D} */ g, /** @type {number} */ level, /** @type {number} */ now) {
  if (level <= 0) return;
  if (!noiseLayer) {
    noiseLayer = document.createElement("canvas");
    noiseLayer.width = 200;
    noiseLayer.height = 113;
  }
  const n = /** @type {CanvasRenderingContext2D} */ (noiseLayer.getContext("2d"));
  const img = n.createImageData(noiseLayer.width, noiseLayer.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.random() < 0.5 ? 255 : 0;
  }
  n.putImageData(img, 0, 0);
  g.save();
  g.imageSmoothingEnabled = false;
  g.globalAlpha = level * 0.09 * (0.75 + 0.25 * Math.sin(now / 90));
  g.drawImage(noiseLayer, 0, 0, WORLD.w, WORLD.h);
  g.globalAlpha = level * 0.12;
  g.fillStyle = "#000";
  for (let y = (now / 6) % 8; y < WORLD.h; y += 8) g.fillRect(0, y, WORLD.w, 2);
  g.restore();
}

// ---------------------------------------------------------------------------------------------
// Actors
// ---------------------------------------------------------------------------------------------

/** @param {CanvasRenderingContext2D} g @param {number} x @param {number} y @param {number} r @param {number} p @param {string} color @param {number} width */
function ring(g, x, y, r, p, color, width) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * p);
  g.stroke();
}

/** @param {CanvasRenderingContext2D} g @param {any} h @param {boolean} mine @param {number} grabbed @param {number} now */
function drawHunter(g, h, mine, grabbed, now) {
  const color = HUNTER_COLORS[(h.n - 1) % HUNTER_COLORS.length], r = CONFIG.hunter.radius;
  g.fillStyle = "rgba(0,0,0,.4)";
  g.beginPath(); g.ellipse(h.x + 3, h.y + 6, r, r * 0.7, 0, 0, TAU); g.fill();
  if (h.down) {
    g.fillStyle = "#6c6878";
    g.beginPath(); g.arc(h.x, h.y, r, 0, TAU); g.fill();
    g.strokeStyle = "#2a2733"; g.lineWidth = 3; g.stroke();
    g.strokeStyle = "#1a1820"; g.lineWidth = 3;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(h.x + s * 8 - 4, h.y - 6); g.lineTo(h.x + s * 8 + 4, h.y + 2); g.moveTo(h.x + s * 8 + 4, h.y - 6); g.lineTo(h.x + s * 8 - 4, h.y + 2); g.stroke(); }
    g.setLineDash([6, 6]);
    g.lineDashOffset = -now / 40;
    ring(g, h.x, h.y, r + 12, 1, "rgba(255,90,110,.85)", 3);
    g.setLineDash([]);
    if (h.revive > 0) ring(g, h.x, h.y, r + 12, h.revive, "#7ee081", 6);
  } else {
    g.fillStyle = color;
    g.beginPath(); g.arc(h.x, h.y, r, 0, TAU); g.fill();
    g.strokeStyle = mine ? "#ffffff" : "#1b1626"; g.lineWidth = mine ? 4 : 3; g.stroke();
    g.fillStyle = "#1b1626";
    const fx = Math.cos(h.aim), fy = Math.sin(h.aim);
    g.beginPath(); g.arc(h.x + fx * 7 - fy * 5, h.y + fy * 7 + fx * 5, 3, 0, TAU); g.arc(h.x + fx * 7 + fy * 5, h.y + fy * 7 - fx * 5, 3, 0, TAU); g.fill();
    g.fillStyle = h.on ? "#fff6c8" : "#8a8070";
    g.beginPath(); g.arc(h.x + fx * (r + 4), h.y + fy * (r + 4), 6, 0, TAU); g.fill();
    g.strokeStyle = "#1b1626"; g.lineWidth = 2; g.stroke();
    if (grabbed > 0) ring(g, h.x, h.y, r + 9, grabbed, "#ff3b5c", 6);
    if (h.charging) ring(g, h.x, h.y, r + 6, (now / 600) % 1, "#ffe066", 3);
  }
  const bw = 40, bx = h.x - bw / 2, by = h.y + r + 8;
  g.fillStyle = "rgba(10,8,20,.8)"; g.fillRect(bx - 1, by - 1, bw + 2, 7);
  g.fillStyle = h.battery > 40 ? "#ffe066" : h.battery > 15 ? "#ff9f43" : "#ff4f7b";
  g.fillRect(bx, by, (bw * h.battery) / 100, 5);
  g.font = "800 15px Figtree, system-ui, sans-serif";
  g.textAlign = "center";
  g.lineWidth = 4;
  g.strokeStyle = "rgba(10,8,20,.85)";
  const label = mine ? "YOU" : `H${h.n}`;
  g.strokeText(label, h.x, h.y - r - 9);
  g.fillStyle = mine ? "#ffffff" : color;
  g.fillText(label, h.x, h.y - r - 9);
}

/** @param {CanvasRenderingContext2D} g @param {{x: number, y: number, lit: boolean, dashing: boolean}} gh @param {boolean} self @param {number} now */
function drawGhost(g, gh, self, now) {
  const r = CONFIG.ghost.radius + 4, bob = Math.sin(now / 260) * 3, x = gh.x, y = gh.y + bob;
  g.save();
  g.globalAlpha = gh.lit ? 0.95 : self ? 0.62 : 0.8;
  const aura = g.createRadialGradient(x, y, 4, x, y, r * 2.6);
  aura.addColorStop(0, gh.lit ? "rgba(255,255,255,.6)" : "rgba(180,150,255,.45)");
  aura.addColorStop(1, "rgba(180,150,255,0)");
  g.fillStyle = aura;
  g.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
  if (gh.dashing) {
    g.fillStyle = "rgba(200,182,255,.25)";
    g.beginPath(); g.arc(x, y, r * 1.5, 0, TAU); g.fill();
  }
  g.fillStyle = gh.lit && Math.floor(now / 70) % 2 ? "#ffffff" : GHOST_COLOR;
  g.beginPath();
  g.moveTo(x - r, y + r * 0.7);
  g.lineTo(x - r, y - r * 0.1);
  g.arc(x, y - r * 0.1, r, Math.PI, 0);
  g.lineTo(x + r, y + r * 0.7);
  for (let i = 0; i < 4; i++) {
    const x0 = x + r - (i * 2 * r) / 4, wave = Math.sin(now / 140 + i) * 4;
    g.quadraticCurveTo(x0 - r / 4, y + r * 1.05 + wave, x0 - r / 2, y + r * 0.7);
  }
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(60,30,110,.8)"; g.lineWidth = 2.5; g.stroke();
  g.fillStyle = "#2a1450";
  g.beginPath(); g.ellipse(x - 8, y - 4, 4.5, 7, 0, 0, TAU); g.ellipse(x + 8, y - 4, 4.5, 7, 0, 0, TAU); g.fill();
  g.globalAlpha = 1;
  g.fillStyle = "#ff4f7b";
  g.strokeStyle = "#1b1626";
  g.lineWidth = 3;
  const my = y - r - 22;
  g.beginPath(); g.moveTo(x, my - 10); g.lineTo(x + 10, my); g.lineTo(x, my + 10); g.lineTo(x - 10, my); g.closePath(); g.fill(); g.stroke();
  g.restore();
}

/** @param {CanvasRenderingContext2D} g @param {any} view @param {number} now */
function drawStations(g, view, now) {
  const charge = new Map((view.stations || []).map((/** @type {any} */ s) => [s.id, s.charge]));
  for (const s of MAP.stations) {
    const c = /** @type {number} */ (charge.get(s.id) ?? 0) / 100, r = CONFIG.station.radius;
    g.fillStyle = "#1d2733";
    g.beginPath(); g.arc(s.x, s.y, r, 0, TAU); g.fill();
    g.strokeStyle = "#3b4d63"; g.lineWidth = 4; g.stroke();
    const pulse = 0.55 + 0.45 * Math.sin(now / 400 + s.x);
    g.fillStyle = `rgba(255,224,102,${0.25 + 0.5 * c * pulse})`;
    g.beginPath(); g.arc(s.x, s.y, r - 8, 0, TAU); g.fill();
    ring(g, s.x, s.y, r - 2, c, "#ffe066", 5);
    g.fillStyle = c > 0.15 ? "#fff3b0" : "#8a8070";
    g.beginPath();
    g.moveTo(s.x + 4, s.y - 16); g.lineTo(s.x - 8, s.y + 3); g.lineTo(s.x - 1, s.y + 3); g.lineTo(s.x - 4, s.y + 16); g.lineTo(s.x + 8, s.y - 3); g.lineTo(s.x + 1, s.y - 3);
    g.closePath(); g.fill();
  }
}

/** @param {CanvasRenderingContext2D} g @param {any} view @param {number} now */
function drawPings(g, view, now) {
  for (const p of view.pings || []) {
    const room = p.zone && MAP.rooms.find((r) => r.id === p.zone);
    const at = typeof p.x === "number" ? { x: p.x, y: p.y } : room ? { x: room.x + room.w / 2, y: room.y + room.h / 2 } : null;
    if (!at) continue;
    const k = (now / 900) % 1;
    g.strokeStyle = room ? room.color : "#7ee081";
    g.lineWidth = 4;
    g.globalAlpha = 1 - k;
    g.beginPath(); g.arc(at.x, at.y, 16 + k * 50, 0, TAU); g.stroke();
    g.globalAlpha = 1;
    if (room) {
      g.strokeStyle = room.color; g.lineWidth = 6;
      g.strokeRect(room.x + 6, room.y + 6, room.w - 12, room.h - 12);
    }
  }
}

/** A nondirectional heartbeat ring around your own hunter, faster as the ghost gets closer. */
function drawPulse(/** @type {CanvasRenderingContext2D} */ g, /** @type {{x: number, y: number}} */ me, /** @type {number} */ level, /** @type {number} */ now) {
  if (level <= 0) return;
  const period = 1100 - level * 650, k = (now % period) / period;
  g.strokeStyle = `rgba(255,59,92,${(1 - k) * (0.35 + level * 0.5)})`;
  g.lineWidth = 3 + level * 4;
  g.beginPath(); g.arc(me.x, me.y, 30 + k * (60 + level * 80), 0, TAU); g.stroke();
}

/** @param {any} a @param {any} b @param {number} t */
const lerpPoint = (a, b, t) => (a && b ? { ...b, x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) } : b);

/** @param {number} ms */
const secs = (ms) => `${Math.ceil(ms / 1000)}s`;

export default {
  world: WORLD,
  controls: (/** @type {ViewerRole} */ role) => CONTROLS[role] || CONTROLS.bench,
  sample(/** @type {ViewerRole} */ role, /** @type {ReadonlySet<string>} */ keys, /** @type {{x: number, y: number, down: boolean} | null} */ pointer, /** @type {any} */ view) {
    const axes = [moveAxis(keys)];
    let held = 0, aim = null;
    if (role === "crew") {
      if (pointer?.down || keys.has("Space")) held |= BEAM;
      if (keys.has("KeyE")) held |= USE;
      const me = view?.me;
      if (pointer && me && Math.hypot(pointer.x - me.x, pointer.y - me.y) > 2) aim = Math.atan2(pointer.y - me.y, pointer.x - me.x);
    } else if (role === "special" && (keys.has("ShiftLeft") || keys.has("ShiftRight"))) held |= DASH;
    const pressed = held & ~lastHeld;
    lastHeld = held;
    return { axes, aim, held, pressed };
  },
  draw(/** @type {CanvasRenderingContext2D} */ g, /** @type {Scene} */ scene) {
    const next = scene.next, latest = scene.latest || next;
    if (!next) return;
    const now = scene.now, isGhost = scene.role === "special";
    g.drawImage(mansionCanvas(), 0, 0, WORLD.w, WORLD.h);
    drawStations(g, latest, now);
    /** @type {any[]} */
    const hunters = lerpById(scene.prev?.hunters, next.hunters, scene.alpha).map((/** @type {any} */ h) => {
      if (h.id !== scene.you) return h;
      const mine = latest.hunters.find((/** @type {any} */ m) => m.id === scene.you) || h;
      return { ...mine, ...smooth(scene.you, mine.x, mine.y, now) };
    });
    const range = latest.range || CONFIG.flashlight.range;
    drawDarkness(g, hunters, range, isGhost ? 0.42 : latest.lights === "dark" ? 0.96 : 0.88);
    drawBeams(g, hunters, range, now);
    drawPings(g, latest, now);
    const grab = latest.ghost?.grab;
    for (const h of hunters) drawHunter(g, h, h.id === scene.you, grab && grab.id === h.id ? grab.p : 0, now);
    if (isGhost && latest.me) drawGhost(g, { ...latest.ghost, ...smooth("ghost", latest.me.x, latest.me.y, now) }, true, now);
    else if (next.ghost) drawGhost(g, lerpPoint(scene.prev?.ghost, next.ghost, scene.alpha), false, now);
    if (scene.role === "crew" && latest.me) {
      const me = hunters.find((h) => h.id === scene.you) || latest.me;
      drawPulse(g, me, latest.proximity || 0, now);
      drawStatic(g, latest.proximity || 0, now);
    }
    if (latest.grace > 0) {
      g.font = "800 34px Figtree, system-ui, sans-serif";
      g.textAlign = "center";
      g.fillStyle = "rgba(255,255,255,.85)";
      g.fillText(`The lights flicker on in ${secs(latest.grace)}`, WORLD.w / 2, 150);
    }
  },
  hud(/** @type {any} */ view, /** @type {ViewerRole} */ role) {
    const up = (view.hunters || []).filter((/** @type {any} */ h) => !h.down).length, total = (view.hunters || []).length;
    /** @type {{label: string, value: string, tone?: "special" | "crew" | "warn"}[]} */
    const chips = [
      { label: "Ghost", value: `${view.ghostHp}/${view.ghostMaxHp}`, tone: "special" },
      { label: "Hunters up", value: `${up}/${total}`, tone: "crew" },
    ];
    if (view.grace > 0) chips.push({ label: "Grace", value: secs(view.grace), tone: "warn" });
    if (role === "special") {
      if (view.ghostOnly) chips.push({ label: "Dash", value: view.ghostOnly.dashReady >= 1 ? "ready" : `${Math.round(view.ghostOnly.dashReady * 100)}%` });
      const alert = view.ghost?.lit ? "You are in the light! Slip away." : view.ghost?.grab ? "Hold on. The grab is filling." : undefined;
      return { objective: "Grab every hunter from the dark before dawn. Stay out of their beams.", chips, alert };
    }
    if (role === "crew") {
      const me = (view.hunters || []).find((/** @type {any} */ h) => h.id === view.me?.id);
      if (me) chips.push({ label: "Battery", value: `${me.battery}%`, tone: me.battery < 20 ? "warn" : "crew" });
      const grabbed = me && view.ghost?.grab?.id === me.id;
      const alert = me?.down ? "You are down. A teammate can hold E next to you to revive you."
        : grabbed ? "The ghost has you! Get a beam on it."
        : view.proximity >= 1 ? "It is right here."
        : view.proximity > 0.5 ? "Something cold is close." : undefined;
      return { objective: "Sweep the halls and drain the ghost. Hold E on pads to recharge and near friends to revive.", chips, alert, vignette: view.proximity || 0 };
    }
    return { objective: "Watching this round.", chips };
  },
  cues(/** @type {any} */ prev, /** @type {any} */ next, /** @type {ViewerRole} */ role) {
    /** @type {string[]} */
    const out = [];
    const downs = (/** @type {any} */ v) => (v.hunters || []).filter((/** @type {any} */ h) => h.down).length;
    if (next.ghostHp < prev.ghostHp) out.push("hit");
    if (role !== "special" && next.ghost && !prev.ghost) out.push("reveal");
    if (next.ghost?.grab && !prev.ghost?.grab) out.push("grab");
    if (downs(next) > downs(prev)) out.push("down");
    if (downs(next) < downs(prev)) out.push("revive");
    if (role === "crew") {
      const mine = (/** @type {any} */ v) => (v.hunters || []).find((/** @type {any} */ h) => h.id === v.me?.id);
      if (mine(next)?.charging && !mine(prev)?.charging) out.push("recharge");
      if ((next.proximity || 0) > (prev.proximity || 0)) out.push("warn");
    }
    if (role === "special" && next.ghost?.dashing && !prev.ghost?.dashing) out.push("dash");
    return out;
  },
  pingFor(/** @type {string} */ key, /** @type {any} */ _view, /** @type {ViewerRole} */ role, /** @type {{x: number, y: number} | null} */ pointer) {
    if (role !== "crew") return null;
    if (key.startsWith("Digit")) {
      const room = MAP.rooms[Number(key.slice(5))];
      return room ? { zone: room.id } : null;
    }
    return pointer ? { x: Math.round(pointer.x), y: Math.round(pointer.y) } : null;
  },
};

// @ts-check
// Candy Orchard client: input sampling for one or two avatars, the orchard canvas, HUD lines and sound cues.
import { CONFIG } from "./config.js";
import { MAP } from "./map.js";
import { createSmoother, lerpById } from "../../shared/view2d.js";

const WORLD = { w: MAP.width, h: MAP.height };
const GUARD_COLORS = ["#ff3d6e", "#ff8a1f"];
const GUARD_LABELS = ["A · WASD", "B · ←↑→↓"];
const COLLECTOR_COLORS = ["#2aa7ff", "#b07cff", "#ffd23f", "#f4f7ff"];
const CANDY_COLORS = ["#ff5c8a", "#ffa41f", "#9a6bff", "#2fd1b4", "#ff7a59"];
const INK = "#1b1630";
const FONT = "700 20px Figtree, 'Segoe UI', system-ui, sans-serif";

/** @type {Record<string, {keys: string, action: string}[]>} */
const CONTROLS = {
  special: [
    { keys: "W, A, S, D", action: "Move guard A (pink diamond, labelled A · WASD)" },
    { keys: "↑, ←, ↓, →", action: "Move guard B (orange diamond, labelled B · ←↑→↓)" },
    { keys: "Either guard", action: "Touch a collector to capture it. Three captures win" },
    { keys: "Hold both", action: "Press keys for A and B together to steer both guards at once" },
  ],
  crew: [
    { keys: "W, A, S, D", action: "Run through the orchard. Arrow keys work too" },
    { keys: "Candy", action: "Walk over it to pick it up. Carrying more slows you down" },
    { keys: "Baskets", action: "Run into a basket to bank what you carry" },
    { keys: "Space", action: "Drop everything you carry, then run faster" },
    { keys: "Right click", action: "Ping a spot for your team" },
  ],
  bench: [{ keys: "Sit tight", action: "You join at the next match" }],
};

/** @param {ReadonlySet<string>} keys @param {string} up @param {string} down @param {string} left @param {string} right */
function axis(keys, up, down, left, right) {
  const x = (keys.has(right) ? 1 : 0) - (keys.has(left) ? 1 : 0), y = (keys.has(down) ? 1 : 0) - (keys.has(up) ? 1 : 0);
  const n = Math.hypot(x, y) || 1;
  return { x: x / n, y: y / n };
}
const wasd = (/** @type {ReadonlySet<string>} */ keys) => axis(keys, "KeyW", "KeyS", "KeyA", "KeyD");
const arrows = (/** @type {ReadonlySet<string>} */ keys) => axis(keys, "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight");

let spaceWasDown = false;

/** @type {{kind: "text" | "burst" | "ring", x: number, y: number, text?: string, color: string, at: number, ms: number}[]} */
let effects = [];
/** @type {Map<number, number>} candy id -> first seen, for the pop-in */
const candySeen = new Map();
const smooth = createSmoother(60);

/** @type {HTMLCanvasElement | null} */
let layer = null;

/* ---------- static layer ---------- */

/** @param {number} i */
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** @param {CanvasRenderingContext2D} g @param {number} x @param {number} y @param {number} w @param {number} h @param {number} r */
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** @param {CanvasRenderingContext2D} g */
function paintGround(g) {
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 ? "#7ccf6c" : "#72c564";
    g.fillRect(i * 100, 0, 100, WORLD.h);
  }
  g.fillStyle = "rgba(255,255,255,.05)";
  for (let i = 0; i < 90; i++) {
    g.beginPath();
    g.arc(hash(i) * WORLD.w, hash(i + 400) * WORLD.h, 3 + hash(i + 900) * 5, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = "rgba(233,206,150,.55)";
  g.lineWidth = 46;
  g.lineCap = "round";
  g.setLineDash([]);
  g.beginPath();
  g.moveTo(110, 300); g.lineTo(110, 600);
  g.moveTo(110, 450); g.lineTo(800, 450); g.lineTo(1470, 450);
  g.moveTo(1470, 330); g.lineTo(1470, 570);
  g.stroke();
  g.strokeStyle = "rgba(255,255,255,.35)";
  g.lineWidth = 3;
  g.setLineDash([2, 16]);
  g.beginPath();
  g.moveTo(110, 450); g.lineTo(1470, 450);
  g.stroke();
  g.setLineDash([]);

  g.fillStyle = "rgba(42,167,255,.22)";
  g.strokeStyle = "rgba(42,167,255,.9)";
  g.lineWidth = 4;
  for (const s of MAP.spawns.collectors) { g.beginPath(); g.arc(s.x, s.y, 30, 0, Math.PI * 2); g.fill(); g.stroke(); }
  g.fillStyle = "rgba(255,61,110,.2)";
  g.strokeStyle = "rgba(255,61,110,.9)";
  for (const s of MAP.spawns.guards) {
    g.beginPath(); g.moveTo(s.x, s.y - 38); g.lineTo(s.x + 38, s.y); g.lineTo(s.x, s.y + 38); g.lineTo(s.x - 38, s.y); g.closePath(); g.fill(); g.stroke();
  }
  g.font = "800 22px Figtree, 'Segoe UI', system-ui, sans-serif";
  g.textAlign = "center";
  g.fillStyle = "rgba(255,255,255,.85)";
  g.fillText("START", 250, 566);
  g.fillText("GUARD START", 1470, 650);
}

/** @param {CanvasRenderingContext2D} g */
function paintPatches(g) {
  for (const p of MAP.patches) {
    g.fillStyle = "#e8c8ff";
    g.beginPath(); g.arc(p.x, p.y, p.r + 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#c18bf2";
    g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + p.x, d = hash(i + p.x) * (p.r - 8);
      g.fillStyle = ["#ffffff", "#ffd23f", "#ff7ab0"][i % 3];
      g.beginPath(); g.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 5, 0, Math.PI * 2); g.fill();
    }
  }
}

/** @param {CanvasRenderingContext2D} g */
function paintBaskets(g) {
  for (const b of MAP.baskets) {
    g.fillStyle = "rgba(255,255,255,.4)";
    g.beginPath(); g.arc(b.x, b.y, CONFIG.basket.bankRadius, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(42,167,255,.9)";
    g.lineWidth = 4;
    g.setLineDash([10, 8]);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = "rgba(0,0,0,.2)";
    g.beginPath(); g.ellipse(b.x + 4, b.y + 8, b.r, b.r * 0.9, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#b4743a";
    g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#7a4a22";
    g.lineWidth = 3;
    for (let i = -3; i <= 3; i++) {
      g.beginPath(); g.moveTo(b.x - b.r, b.y + i * 11); g.lineTo(b.x + b.r, b.y + i * 11); g.stroke();
      g.beginPath(); g.moveTo(b.x + i * 11, b.y - b.r); g.lineTo(b.x + i * 11, b.y + b.r); g.stroke();
    }
    g.save();
    g.beginPath(); g.arc(b.x, b.y, b.r - 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = "#c98b4d"; g.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    g.strokeStyle = "#7a4a22";
    for (let i = -4; i <= 4; i++) {
      g.beginPath(); g.moveTo(b.x - b.r, b.y + i * 12); g.lineTo(b.x + b.r, b.y + i * 12); g.stroke();
      g.beginPath(); g.moveTo(b.x + i * 12, b.y - b.r); g.lineTo(b.x + i * 12, b.y + b.r); g.stroke();
    }
    g.restore();
    g.lineWidth = 7;
    g.strokeStyle = "#5e3716";
    g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#fff";
    g.font = "800 18px Figtree, 'Segoe UI', system-ui, sans-serif";
    g.textAlign = "center";
    g.strokeStyle = INK; g.lineWidth = 4;
    g.strokeText("BASKET", b.x, b.y + 6); g.fillText("BASKET", b.x, b.y + 6);
  }
}

/** @param {CanvasRenderingContext2D} g */
function paintHedges(g) {
  MAP.hedges.forEach((h, k) => {
    g.fillStyle = "rgba(0,0,0,.22)";
    roundRect(g, h.x + 4, h.y + 8, h.w, h.h, 10); g.fill();
    g.fillStyle = "#245f33";
    roundRect(g, h.x, h.y, h.w, h.h, 10); g.fill();
    g.fillStyle = "#2f8a43";
    roundRect(g, h.x + 2, h.y + 2, h.w - 4, h.h - 8, 9); g.fill();
    g.save();
    roundRect(g, h.x, h.y, h.w, h.h, 10); g.clip();
    const n = Math.round((h.w * h.h) / 260);
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 3 ? "#3da655" : "#58bf63";
      g.beginPath();
      g.arc(h.x + hash(i + k * 50) * h.w, h.y + hash(i + k * 50 + 99) * (h.h - 6), 3 + hash(i + 7) * 3, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  });
}

/** @param {CanvasRenderingContext2D} g */
function paintTrees(g) {
  MAP.trees.forEach((t, k) => {
    g.fillStyle = "rgba(0,0,0,.22)";
    g.beginPath(); g.ellipse(t.x + 8, t.y + 14, t.r, t.r * 0.92, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#8a5a35";
    roundRect(g, t.x - MAP.trunk / 2, t.y - MAP.trunk / 2, MAP.trunk, MAP.trunk, 6); g.fill();
    const lobes = [[0, 0, 1], [-20, 6, 0.72], [20, 6, 0.72], [0, -20, 0.72], [0, 22, 0.66]];
    g.fillStyle = "#2f8f45";
    for (const [dx, dy, s] of lobes) { g.beginPath(); g.arc(t.x + dx, t.y + dy, t.r * 0.7 * s, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = "#47b45a";
    for (const [dx, dy, s] of lobes) { g.beginPath(); g.arc(t.x + dx - 3, t.y + dy - 4, t.r * 0.58 * s, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = "#6bd070";
    g.beginPath(); g.arc(t.x - 10, t.y - 12, t.r * 0.3, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 7; i++) {
      const a = hash(i + k * 13) * Math.PI * 2, d = 12 + hash(i + k * 29) * (t.r - 16);
      g.fillStyle = CANDY_COLORS[(i + k) % CANDY_COLORS.length];
      g.beginPath(); g.arc(t.x + Math.cos(a) * d, t.y + Math.sin(a) * d, 5, 0, Math.PI * 2); g.fill();
    }
  });
}

/** @returns {HTMLCanvasElement} */
function staticLayer() {
  if (layer) return layer;
  const S = 2;
  layer = document.createElement("canvas");
  layer.width = WORLD.w * S;
  layer.height = WORLD.h * S;
  const g = /** @type {CanvasRenderingContext2D} */ (layer.getContext("2d"));
  g.scale(S, S);
  paintGround(g);
  paintPatches(g);
  paintBaskets(g);
  paintHedges(g);
  paintTrees(g);
  return layer;
}

/* ---------- dynamic drawing ---------- */

/** @param {CanvasRenderingContext2D} g @param {number} x @param {number} y @param {number} s @param {number} color @param {number} rot */
function drawCandy(g, x, y, s, color, rot) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(s, s);
  g.fillStyle = "rgba(0,0,0,.2)";
  g.beginPath(); g.ellipse(2, 8, 11, 4, 0, 0, Math.PI * 2); g.fill();
  const c = CANDY_COLORS[color % CANDY_COLORS.length];
  g.fillStyle = c;
  g.strokeStyle = INK;
  g.lineWidth = 2;
  for (const d of [-1, 1]) {
    g.beginPath(); g.moveTo(d * 7, 0); g.lineTo(d * 15, -6); g.lineTo(d * 15, 6); g.closePath(); g.fill(); g.stroke();
  }
  g.beginPath(); g.arc(0, 0, 8, 0, Math.PI * 2); g.fill(); g.stroke();
  g.strokeStyle = "rgba(255,255,255,.8)";
  g.lineWidth = 2;
  g.beginPath(); g.arc(0, 0, 4.5, -2.4, -0.7); g.stroke();
  g.restore();
}

/** @param {CanvasRenderingContext2D} g @param {number} x @param {number} y @param {string} text @param {string} fg @param {string} bg */
function pill(g, x, y, text, fg, bg) {
  g.font = FONT;
  const w = g.measureText(text).width + 22;
  g.fillStyle = bg;
  roundRect(g, x - w / 2, y - 15, w, 30, 15); g.fill();
  g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
  g.fillStyle = fg;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, x, y + 1);
  g.textBaseline = "alphabetic";
}

/** @param {CanvasRenderingContext2D} g @param {{id: string, slot: number, x: number, y: number}} gd @param {number} now */
function drawGuard(g, gd, now) {
  const col = GUARD_COLORS[gd.slot], r = 32;
  g.save();
  g.translate(gd.x, gd.y);
  g.strokeStyle = col;
  g.globalAlpha = 0.28 + 0.1 * Math.sin(now / 260 + gd.slot);
  g.lineWidth = 3;
  g.setLineDash([12, 10]);
  g.beginPath(); g.arc(0, 0, CONFIG.captureRadius, 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 1;
  g.fillStyle = "rgba(0,0,0,.25)";
  g.beginPath(); g.ellipse(3, 12, 26, 11, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = col;
  g.strokeStyle = INK;
  g.lineWidth = 5;
  g.beginPath(); g.moveTo(0, -r); g.lineTo(r, 0); g.lineTo(0, r); g.lineTo(-r, 0); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = "rgba(255,255,255,.35)";
  g.beginPath(); g.moveTo(0, -r + 7); g.lineTo(r - 9, 0); g.lineTo(0, 2); g.lineTo(-r + 9, 0); g.closePath(); g.fill();
  g.fillStyle = "#fff";
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.font = "900 26px Figtree, 'Segoe UI', system-ui, sans-serif";
  g.textAlign = "center";
  g.strokeText(gd.slot ? "B" : "A", 0, 9); g.fillText(gd.slot ? "B" : "A", 0, 9);
  g.restore();
  pill(g, gd.x, gd.y - 52, GUARD_LABELS[gd.slot], "#fff", col);
}

/** @param {CanvasRenderingContext2D} g @param {any} c @param {boolean} mine @param {number} now */
function drawCollector(g, c, mine, now) {
  const col = COLLECTOR_COLORS[c.n % COLLECTOR_COLORS.length], r = CONFIG.collector.radius;
  if (c.down) {
    g.save();
    g.globalAlpha = 0.5;
    g.strokeStyle = col; g.lineWidth = 4; g.setLineDash([6, 6]);
    g.beginPath(); g.arc(c.x, c.y, r + 2, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
    const k = 1 - c.respawnMs / CONFIG.respawnDelayMs;
    g.strokeStyle = "#fff"; g.lineWidth = 5; g.lineCap = "round";
    g.beginPath(); g.arc(c.x, c.y, r + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); g.stroke();
    g.restore();
    pill(g, c.x, c.y - 44, `back in ${(c.respawnMs / 1000).toFixed(1)}s`, "#fff", "#5a4b8a");
    return;
  }
  g.fillStyle = "rgba(0,0,0,.25)";
  g.beginPath(); g.ellipse(c.x + 2, c.y + 12, r, r * 0.45, 0, 0, Math.PI * 2); g.fill();
  if (mine) {
    g.strokeStyle = "#ffe14a"; g.lineWidth = 6;
    g.beginPath(); g.arc(c.x, c.y, r + 6 + Math.sin(now / 200) * 1.5, 0, Math.PI * 2); g.stroke();
  }
  g.fillStyle = col;
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.beginPath(); g.arc(c.x, c.y, r, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = "rgba(255,255,255,.4)";
  g.beginPath(); g.arc(c.x - 6, c.y - 7, 6, 0, Math.PI * 2); g.fill();
  g.fillStyle = INK;
  g.font = "900 20px Figtree, 'Segoe UI', system-ui, sans-serif";
  g.textAlign = "center";
  g.fillText(String(c.n + 1), c.x, c.y + 7);
  if (c.shield) {
    g.strokeStyle = `rgba(120,230,255,${0.55 + 0.35 * Math.sin(now / 90)})`;
    g.lineWidth = 4;
    g.beginPath(); g.arc(c.x, c.y, r + 12, 0, Math.PI * 2); g.stroke();
  }
  if (c.carried > 0) {
    const shown = Math.min(c.carried, 6);
    for (let i = 0; i < shown; i++) drawCandy(g, c.x - 20, c.y - 22 - i * 7, 0.5, c.n + i, 0);
    pill(g, c.x + 14, c.y - 36, `×${c.carried}`, "#fff", c.carried >= CONFIG.carry.max ? "#d6342f" : INK);
  }
  if (mine) {
    g.fillStyle = "#ffe14a"; g.strokeStyle = INK; g.lineWidth = 3;
    g.beginPath(); g.moveTo(c.x, c.y - 54 - (c.carried ? 22 : 0)); g.lineTo(c.x - 9, c.y - 70 - (c.carried ? 22 : 0)); g.lineTo(c.x + 9, c.y - 70 - (c.carried ? 22 : 0)); g.closePath(); g.fill(); g.stroke();
  }
}

/** @param {CanvasRenderingContext2D} g @param {any} p */
function drawPing(g, p) {
  const k = 1 - p.ttlMs / CONFIG.ping.ttlMs, col = COLLECTOR_COLORS[p.n % COLLECTOR_COLORS.length];
  g.save();
  g.globalAlpha = Math.min(1, p.ttlMs / 600);
  g.strokeStyle = col; g.lineWidth = 5;
  for (let i = 0; i < 2; i++) {
    const t = (k * 3 + i * 0.5) % 1;
    g.globalAlpha *= 0.9 - t * 0.6;
    g.beginPath(); g.arc(p.x, p.y, 14 + t * 56, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = Math.min(1, p.ttlMs / 600);
  }
  g.fillStyle = col; g.strokeStyle = INK; g.lineWidth = 3;
  g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - 12, p.y - 28); g.lineTo(p.x + 12, p.y - 28); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.arc(p.x, p.y - 36, 12, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = INK; g.font = "900 18px Figtree, system-ui, sans-serif"; g.textAlign = "center";
  g.fillText("!", p.x, p.y - 30);
  g.restore();
}

/** @param {CanvasRenderingContext2D} g @param {number} now */
function drawEffects(g, now) {
  effects = effects.filter((e) => now - e.at < e.ms);
  for (const e of effects) {
    const t = (now - e.at) / e.ms;
    g.save();
    g.globalAlpha = 1 - t;
    if (e.kind === "text") {
      g.font = "900 28px Figtree, 'Segoe UI', system-ui, sans-serif";
      g.textAlign = "center";
      g.strokeStyle = INK; g.lineWidth = 6; g.fillStyle = e.color;
      g.strokeText(e.text || "", e.x, e.y - 30 - t * 40); g.fillText(e.text || "", e.x, e.y - 30 - t * 40);
    } else if (e.kind === "ring") {
      g.strokeStyle = e.color; g.lineWidth = 6;
      g.beginPath(); g.arc(e.x, e.y, 20 + t * 70, 0, Math.PI * 2); g.stroke();
    } else {
      g.fillStyle = e.color;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2, d = 20 + t * 70;
        g.beginPath(); g.arc(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 7 * (1 - t) + 2, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  }
}

/** @param {CanvasRenderingContext2D} g @param {any} v */
function drawScoreBar(g, v) {
  const w = 520, h = 30, x = (WORLD.w - w - 190) / 2, y = WORLD.h - 46;
  g.fillStyle = "rgba(27,22,48,.82)";
  roundRect(g, x - 10, y - 6, w + 20 + 190, h + 12, 16); g.fill();
  g.fillStyle = "#3a3160";
  roundRect(g, x, y, w, h, 12); g.fill();
  const k = Math.min(1, v.banked / Math.max(1, v.target));
  if (k > 0) { g.fillStyle = "#ffb43a"; roundRect(g, x, y, Math.max(24, w * k), h, 12); g.fill(); }
  g.fillStyle = "#fff"; g.font = "800 19px Figtree, 'Segoe UI', system-ui, sans-serif"; g.textAlign = "center";
  g.fillText(`CANDY BANKED  ${v.banked} / ${v.target}`, x + w / 2, y + 21);
  g.textAlign = "left";
  g.fillText("CAPTURES", x + w + 18, y + 21);
  for (let i = 0; i < v.captureLimit; i++) {
    const cx = x + w + 120 + i * 24, cy = y + 15;
    g.fillStyle = i < v.captures ? "#ff3d6e" : "rgba(255,255,255,.2)";
    g.strokeStyle = "#fff"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(cx, cy - 10); g.lineTo(cx + 10, cy); g.lineTo(cx, cy + 10); g.lineTo(cx - 10, cy); g.closePath(); g.fill(); g.stroke();
  }
}

/** @param {CanvasRenderingContext2D} g @param {any} scene */
function draw(g, scene) {
  const { next, prev, alpha, latest, now } = scene;
  if (!next) return;
  g.drawImage(staticLayer(), 0, 0, WORLD.w, WORLD.h);
  const mineIds = new Set((latest?.me || []).map((/** @type {any} */ m) => m.id));
  const own = new Map((latest?.me || []).map((/** @type {any} */ m) => [m.id, m]));
  /** @param {any[]} a @param {any[]} b @returns {any[]} */
  const place = (a, b) => lerpById(a, b, alpha).map((e) => {
    const m = own.get(e.id);
    return m ? { ...e, ...smooth(e.id, m.x, m.y, now) } : e;
  });

  const seen = new Set();
  for (const k of next.candy || []) {
    seen.add(k.id);
    if (!candySeen.has(k.id)) candySeen.set(k.id, now);
    const pop = Math.min(1, (now - (candySeen.get(k.id) ?? now)) / 260), s = 0.4 + 0.6 * (1 - Math.pow(1 - pop, 3)) + 0.12 * Math.sin(pop * Math.PI);
    drawCandy(g, k.x, k.y + Math.sin(now / 420 + k.id) * 2, s, k.id, Math.sin(now / 900 + k.id) * 0.25);
  }
  for (const id of candySeen.keys()) if (!seen.has(id)) candySeen.delete(id);

  for (const p of next.pings || []) drawPing(g, p);
  for (const c of place(prev?.collectors || [], next.collectors || [])) drawCollector(g, c, mineIds.has(c.id), now);
  for (const gd of place(prev?.guards || [], next.guards || [])) drawGuard(g, gd, now);
  drawEffects(g, now);
  drawScoreBar(g, next);
  if (next.graceMs > 0) {
    g.font = "900 40px Figtree, 'Segoe UI', system-ui, sans-serif";
    g.textAlign = "center"; g.strokeStyle = INK; g.lineWidth = 8; g.fillStyle = "#fff";
    const text = `Guards wake in ${Math.ceil(next.graceMs / 1000)}`;
    g.strokeText(text, WORLD.w / 2, 150); g.fillText(text, WORLD.w / 2, 150);
  }
}

/* ---------- cues ---------- */

/** @param {any} list @param {string} id */
const byId = (list, id) => (list || []).find((/** @type {any} */ e) => e.id === id);

/** @type {GameClient["cues"]} */
function cues(prev, next, role) {
  const out = new Set();
  const now = performance.now();
  if (!prev || !next) return [];
  if (next.captures > prev.captures) out.add("capture");
  if (next.banked > prev.banked) out.add("bank");
  for (const c of next.collectors || []) {
    const before = byId(prev.collectors, c.id);
    if (!before) continue;
    const mine = (next.me || []).some((/** @type {any} */ m) => m.id === c.id);
    if (c.down && !before.down) effects.push({ kind: "burst", x: c.x, y: c.y, color: "#ff3d6e", at: now, ms: 700 }, { kind: "text", x: c.x, y: c.y, text: "CAUGHT!", color: "#ff6b8e", at: now, ms: 1000 });
    if (!c.down && before.down) { effects.push({ kind: "ring", x: c.x, y: c.y, color: "#7ee6ff", at: now, ms: 700 }); if (mine) out.add("respawn"); }
    if (!c.down && c.carried === 0 && before.carried > 0 && next.banked > prev.banked) effects.push({ kind: "text", x: c.x, y: c.y, text: `+${next.banked - prev.banked}`, color: "#ffd23f", at: now, ms: 1000 });
    if (mine && !c.down) {
      if (c.carried > before.carried) out.add("pickup");
      if (c.carried < before.carried && next.banked === prev.banked) out.add("drop");
    }
  }
  return role === "special" ? [...out].filter((n) => n !== "pickup" && n !== "drop") : [...out];
}

/** @type {GameClient} */
export default {
  world: WORLD,
  controls: (role) => CONTROLS[role] || CONTROLS.bench,
  sample(role, keys) {
    if (role === "special") return { axes: [wasd(keys), arrows(keys)], aim: null, held: 0, pressed: 0 };
    const down = keys.has("Space"), pressed = down && !spaceWasDown ? 1 : 0;
    spaceWasDown = down;
    const a = wasd(keys), b = arrows(keys);
    return { axes: [a.x || a.y ? a : b], aim: null, held: down ? 1 : 0, pressed: role === "crew" ? pressed : 0 };
  },
  draw,
  hud(view, role) {
    if (!view) return { objective: "", chips: [] };
    const self = view.self;
    /** @type {{label: string, value: string, tone?: "special" | "crew" | "warn"}[]} */
    const chips = [
      { label: "Banked", value: `${view.banked}/${view.target}`, tone: "crew" },
      { label: "Captures", value: `${view.captures}/${view.captureLimit}`, tone: "special" },
    ];
    if (self) chips.push({ label: "Carrying", value: String(self.carried), tone: self.carried >= CONFIG.carry.max ? "warn" : "crew" });
    let alert = "";
    if (view.graceMs > 0) alert = `Nobody can be captured for ${Math.ceil(view.graceMs / 1000)}s`;
    else if (self?.down) alert = `Captured. Back in ${Math.ceil(self.respawnMs / 1000)}s`;
    else if (self?.shield) alert = "Protected for a moment";
    const objective = role === "special"
      ? "Steer both guards. Touch collectors to capture them. Three captures win."
      : role === "crew"
        ? "Grab candy, bank it at a basket. Do not get caught."
        : "Watching this round.";
    return { objective, chips, alert };
  },
  cues,
  pingFor: (key, view, role, pointer) => (role === "crew" && key === "RightClick" && pointer ? { x: pointer.x, y: pointer.y } : null),
};

// @ts-check
// Plaza Chase client. The runner watches the whole plaza with a corner minimap. A chaser rides a
// follow camera with darkness past its sight radius and shadows behind walls and hedges, plus a
// distance meter, the zone clue card and callout buttons. Everything drawn comes from the view the
// server built for this viewer, and the static map in map.js.
import { MAP } from "./map.js";
import { CONFIG } from "./config.js";
import { createSmoother, follow, lerpById } from "../../shared/view2d.js";

const WORLD = { w: MAP.width, h: MAP.height };
const CAM = { w: 800, h: 450 };
const INK = "#1f2340";
const RUNNER = "#ff4f7b";
const CREW = "#27b3ff";
const SLOT_COLORS = ["#27b3ff", "#22c3a0", "#ffb020", "#a77bff"];
const FOG = "rgba(13, 15, 36, 0.8)";
const HEAD = "'Lilita One', 'Figtree', system-ui, sans-serif";
const BODY = "'Figtree', system-ui, sans-serif";
const TAU = Math.PI * 2;

/** Zone label spots, chosen clear of the obstacles. */
const LABEL_AT = { blue: [275, 318], gold: [800, 113], pink: [1330, 320], green: [270, 522], violet: [800, 792], orange: [1362, 497] };
const WALL_LOOK = ["fountain", "fountain", "tower", "pillar", "pillar", "stall", "stall", "gazebo", "stage", "pillar", "pillar", "pillar", "crate", "crate"];

const smooth = createSmoother(60);
/** @type {{x: number, y: number, at: number} | null} */
let camAt = null;
/** @type {{x: number, y: number, at: number} | null} */
let lastSeen = null;
/** @type {Map<string, number>} */
const tagSeenAt = new Map();

// ---------------------------------------------------------------------------------------------
// Controls and input
// ---------------------------------------------------------------------------------------------

/** @type {Record<string, {keys: string, action: string}[]>} */
const CONTROLS = {
  special: [
    { keys: "W A S D, Arrow keys", action: "Run. You see every chaser and their sight circles." },
    { keys: "Hop pads", action: "Step on a yellow pad to fly one way across the plaza" },
    { keys: "Hedges", action: "Block sight but slow you. Inside one, nobody can see you." },
  ],
  crew: [
    { keys: "W A S D, Arrow keys", action: "Chase. You only see inside your light circle." },
    { keys: "1, 2, 3, 4, 5, 6", action: "Call out a zone to your team (or click the buttons)" },
    { keys: "Right click", action: "Ping a spot for your team" },
    { keys: "Meter", action: "Far, mid or near tells how close the runner is to you" },
  ],
  bench: [{ keys: "Sit tight", action: "You join at the next match" }],
};

/** @param {ReadonlySet<string>} keys */
function moveAxis(keys) {
  const x = (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) - (keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0);
  const y = (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0) - (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0);
  const n = Math.hypot(x, y) || 1;
  return { x: x / n, y: y / n };
}

// ---------------------------------------------------------------------------------------------
// Static plaza art
// ---------------------------------------------------------------------------------------------

/** @param {CanvasRenderingContext2D} g @param {number} x @param {number} y @param {number} w @param {number} h @param {number} r */
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

/** @param {CanvasRenderingContext2D} g @param {import("./map.js").Zone} z */
function zonePattern(g, z) {
  g.save();
  g.beginPath();
  g.rect(z.x, z.y, z.w, z.h);
  g.clip();
  g.fillStyle = z.floor;
  g.fillRect(z.x, z.y, z.w, z.h);
  g.fillStyle = z.color;
  g.strokeStyle = z.color;
  g.globalAlpha = 0.16;
  const x1 = z.x + z.w, y1 = z.y + z.h;
  if (z.pattern === "checker") {
    for (let x = z.x; x < x1; x += 45) for (let y = z.y; y < y1; y += 45) if (((x - z.x) / 45 + (y - z.y) / 45) % 2 === 0) g.fillRect(x + 2, y + 2, 41, 41);
  } else if (z.pattern === "stripes") {
    g.lineWidth = 18;
    g.beginPath();
    for (let k = -z.h; k < z.w; k += 46) { g.moveTo(z.x + k, y1); g.lineTo(z.x + k + z.h, z.y); }
    g.stroke();
  } else if (z.pattern === "dots") {
    g.beginPath();
    for (let y = z.y + 20, row = 0; y < y1; y += 36, row++) for (let x = z.x + 20 + (row % 2) * 18; x < x1; x += 36) { g.moveTo(x + 7, y); g.arc(x, y, 7, 0, TAU); }
    g.fill();
  } else if (z.pattern === "leaves") {
    g.lineWidth = 4;
    g.lineCap = "round";
    g.beginPath();
    for (let y = z.y + 18, row = 0; y < y1; y += 34, row++) for (let x = z.x + 14 + (row % 2) * 17; x < x1; x += 34) { g.moveTo(x - 6, y + 5); g.lineTo(x, y - 5); g.lineTo(x + 6, y + 5); }
    g.stroke();
  } else if (z.pattern === "diamonds") {
    g.beginPath();
    for (let y = z.y, row = 0; y < y1 + 40; y += 40, row++) for (let x = z.x + (row % 2) * 30; x < x1 + 30; x += 60) { g.moveTo(x, y - 20); g.lineTo(x + 15, y); g.lineTo(x, y + 20); g.lineTo(x - 15, y); g.closePath(); }
    g.fill();
  } else {
    g.lineWidth = 3;
    g.beginPath();
    for (let y = z.y, row = 0; y < y1; y += 32, row++) {
      g.moveTo(z.x, y); g.lineTo(x1, y);
      for (let x = z.x + ((row * 67) % 120); x < x1; x += 120) { g.moveTo(x, y); g.lineTo(x, y + 32); }
    }
    g.stroke();
  }
  g.restore();
}

/** @param {CanvasRenderingContext2D} g @param {import("./map.js").Zone} z @param {number} n */
function zoneLabel(g, z, n) {
  const [x, y] = LABEL_AT[z.id];
  g.save();
  g.font = `34px ${HEAD}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const w = g.measureText(z.label).width;
  g.globalAlpha = 0.85;
  g.lineWidth = 6;
  g.strokeStyle = "#fff";
  g.lineJoin = "round";
  g.strokeText(z.label, x + 22, y);
  g.fillStyle = z.color;
  g.fillText(z.label, x + 22, y);
  const bx = x + 22 - w / 2 - 26;
  g.beginPath();
  g.arc(bx, y, 17, 0, TAU);
  g.fillStyle = z.color;
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = INK;
  g.stroke();
  g.fillStyle = "#fff";
  g.font = `22px ${HEAD}`;
  g.fillText(String(n), bx, y + 1);
  g.restore();
}

/** @param {CanvasRenderingContext2D} g @param {number} now */
function drawPatches(g, now) {
  for (const p of MAP.patches) {
    g.save();
    roundRect(g, p.x, p.y, p.w, p.h, 16);
    g.clip();
    if (p.kind === "mud") {
      g.fillStyle = "#8a5a33";
      g.fillRect(p.x, p.y, p.w, p.h);
      g.fillStyle = "#6e4426";
      for (let i = 0; i < 9; i++) {
        const bx = p.x + ((i * 53) % p.w), by = p.y + ((i * 37 + 17) % p.h);
        g.beginPath(); g.ellipse(bx, by, 16, 9, i, 0, TAU); g.fill();
      }
      g.fillStyle = "rgba(255,255,255,.18)";
      for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(p.x + ((i * 71 + 30) % p.w), p.y + ((i * 43 + 25) % p.h), 3, 0, TAU); g.fill(); }
    } else {
      g.fillStyle = "#33395f";
      g.fillRect(p.x, p.y, p.w, p.h);
      const along = p.w >= p.h, len = along ? p.w : p.h, thick = along ? p.h : p.w;
      const shift = (now / 6) % 40;
      g.strokeStyle = "#ffd23f";
      g.lineWidth = 5;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.beginPath();
      for (let s = -40 + shift; s < len + 40; s += 40) {
        const a = thick * 0.28, c = thick / 2;
        if (along) { g.moveTo(p.x + s - 8, p.y + c - a); g.lineTo(p.x + s + 4, p.y + c); g.lineTo(p.x + s - 8, p.y + c + a); }
        else { g.moveTo(p.x + c - a, p.y + s - 8); g.lineTo(p.x + c, p.y + s + 4); g.lineTo(p.x + c + a, p.y + s - 8); }
      }
      g.stroke();
    }
    g.restore();
    roundRect(g, p.x, p.y, p.w, p.h, 16);
    g.lineWidth = 3;
    g.strokeStyle = INK;
    g.stroke();
  }
}

/** @param {CanvasRenderingContext2D} g @param {number} now */
function drawPads(g, now) {
  for (const pad of MAP.pads) {
    const pulse = (now / 700 + pad.x) % 1;
    g.save();
    g.setLineDash([6, 12]);
    g.lineWidth = 3;
    g.strokeStyle = "rgba(255, 210, 63, .55)";
    g.beginPath();
    const mx = (pad.x + pad.to.x) / 2, my = Math.min(pad.y, pad.to.y) - 80;
    g.moveTo(pad.x, pad.y);
    g.quadraticCurveTo(mx, my, pad.to.x, pad.to.y);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.arc(pad.to.x, pad.to.y, 22, 0, TAU);
    g.strokeStyle = "#ffd23f";
    g.lineWidth = 4;
    g.setLineDash([7, 6]);
    g.stroke();
    g.setLineDash([]);
    g.beginPath();
    g.arc(pad.x, pad.y, pad.r + 6, 0, TAU);
    g.fillStyle = INK;
    g.fill();
    g.beginPath();
    g.arc(pad.x, pad.y, pad.r, 0, TAU);
    g.fillStyle = "#ffd23f";
    g.fill();
    g.beginPath();
    g.arc(pad.x, pad.y, pad.r * (0.35 + 0.6 * pulse), 0, TAU);
    g.strokeStyle = `rgba(255,255,255,${0.9 - pulse * 0.9})`;
    g.lineWidth = 4;
    g.stroke();
    const a = Math.atan2(pad.to.y - pad.y, pad.to.x - pad.x);
    g.translate(pad.x, pad.y);
    g.rotate(a);
    g.fillStyle = INK;
    g.beginPath();
    g.moveTo(16, 0); g.lineTo(-6, -12); g.lineTo(-1, 0); g.lineTo(-6, 12); g.closePath();
    g.fill();
    g.restore();
  }
}

/** @param {CanvasRenderingContext2D} g */
function drawHedges(g) {
  for (const h of MAP.hedges) {
    g.fillStyle = "rgba(31,35,64,.28)";
    roundRect(g, h.x + 6, h.y + 7, h.w, h.h, 14);
    g.fill();
    g.fillStyle = "#177a43";
    roundRect(g, h.x, h.y, h.w, h.h, 14);
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = "#26a35c";
    const along = h.w >= h.h, len = along ? h.w : h.h;
    for (let s = 10; s < len; s += 22) {
      g.beginPath();
      if (along) g.arc(h.x + s, h.y + h.h * 0.38, 12, 0, TAU);
      else g.arc(h.x + h.w * 0.38, h.y + s, 12, 0, TAU);
      g.fill();
    }
    g.restore();
    roundRect(g, h.x, h.y, h.w, h.h, 14);
    g.lineWidth = 4;
    g.strokeStyle = INK;
    g.stroke();
  }
}

/** @param {CanvasRenderingContext2D} g @param {number} now */
function drawFountain(g, now) {
  const pts = [[750, 365], [850, 365], [885, 400], [885, 500], [850, 535], [750, 535], [715, 500], [715, 400]];
  const path = () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  g.save();
  g.translate(7, 8);
  path();
  g.fillStyle = "rgba(31,35,64,.3)";
  g.fill();
  g.restore();
  path();
  g.fillStyle = "#f4efe6";
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = INK;
  g.stroke();
  g.beginPath();
  g.arc(800, 450, 68, 0, TAU);
  g.fillStyle = "#4cc3ff";
  g.fill();
  g.lineWidth = 4;
  g.stroke();
  for (let i = 0; i < 3; i++) {
    const t = (now / 1600 + i / 3) % 1;
    g.beginPath();
    g.arc(800, 450, 14 + t * 50, 0, TAU);
    g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - t)})`;
    g.lineWidth = 3;
    g.stroke();
  }
  g.beginPath();
  g.arc(800, 450, 14, 0, TAU);
  g.fillStyle = "#ffffff";
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.stroke();
}

/** @param {CanvasRenderingContext2D} g @param {import("./map.js").Rect} r @param {string} look */
function drawBlock(g, r, look) {
  const top = { tower: "#2f7df6", pillar: "#e9e2d3", stall: "#ffffff", gazebo: "#f0458a", stage: "#7c4dff", crate: "#c9884b" }[look] || "#eee";
  g.fillStyle = "rgba(31,35,64,.3)";
  roundRect(g, r.x + 7, r.y + 8, r.w, r.h, 8);
  g.fill();
  g.fillStyle = top;
  roundRect(g, r.x, r.y, r.w, r.h, look === "pillar" ? 10 : 8);
  g.fill();
  g.save();
  g.clip();
  if (look === "stall") {
    g.fillStyle = "#e9a400";
    for (let x = r.x; x < r.x + r.w; x += 30) g.fillRect(x, r.y, 15, r.h);
  } else if (look === "crate") {
    g.strokeStyle = "#8a5a2b";
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(r.x, r.y); g.lineTo(r.x + r.w, r.y + r.h);
    g.moveTo(r.x + r.w, r.y); g.lineTo(r.x, r.y + r.h);
    g.stroke();
  } else if (look === "stage") {
    for (let i = 0; i < 7; i++) {
      g.beginPath();
      g.arc(r.x + 25 + i * 42, r.y + 14, 6, 0, TAU);
      g.fillStyle = i % 2 ? "#ffd23f" : "#ffffff";
      g.fill();
    }
  } else if (look === "tower") {
    g.beginPath();
    g.arc(r.x + r.w / 2, r.y + r.h / 2, 32, 0, TAU);
    g.fillStyle = "#fff";
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.stroke();
    g.beginPath();
    g.moveTo(r.x + r.w / 2, r.y + r.h / 2); g.lineTo(r.x + r.w / 2, r.y + r.h / 2 - 22);
    g.moveTo(r.x + r.w / 2, r.y + r.h / 2); g.lineTo(r.x + r.w / 2 + 15, r.y + r.h / 2 + 6);
    g.stroke();
  } else if (look === "gazebo") {
    g.strokeStyle = "rgba(255,255,255,.6)";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(r.x, r.y); g.lineTo(r.x + r.w, r.y + r.h);
    g.moveTo(r.x + r.w, r.y); g.lineTo(r.x, r.y + r.h);
    g.stroke();
  } else if (look === "pillar") {
    g.fillStyle = "rgba(255,255,255,.7)";
    g.fillRect(r.x + 6, r.y + 5, r.w - 12, 6);
  }
  g.restore();
  roundRect(g, r.x, r.y, r.w, r.h, look === "pillar" ? 10 : 8);
  g.lineWidth = 4;
  g.strokeStyle = INK;
  g.stroke();
}

/** @param {CanvasRenderingContext2D} g @param {number} now */
function drawPlaza(g, now) {
  MAP.zones.forEach((z) => zonePattern(g, z));
  g.strokeStyle = "rgba(31,35,64,.35)";
  g.lineWidth = 3;
  g.setLineDash([14, 10]);
  g.beginPath();
  for (const x of [540, 1060]) { g.moveTo(x, 0); g.lineTo(x, WORLD.h); }
  g.moveTo(0, 450); g.lineTo(WORLD.w, 450);
  g.stroke();
  g.setLineDash([]);
  MAP.zones.forEach((z, i) => zoneLabel(g, z, i + 1));
  drawPatches(g, now);
  drawPads(g, now);
  drawHedges(g);
  drawFountain(g, now);
  MAP.walls.forEach((r, i) => { if (WALL_LOOK[i] !== "fountain") drawBlock(g, r, WALL_LOOK[i] || "pillar"); });
  g.lineWidth = 8;
  g.strokeStyle = INK;
  g.strokeRect(0, 0, WORLD.w, WORLD.h);
}

// ---------------------------------------------------------------------------------------------
// Fog of sight for chasers
// ---------------------------------------------------------------------------------------------

/**
 * Darkness outside the sight circle, plus the shadow behind each blocker. For a rectangle, the shadow
 * is the union of the extrusions of its edges that face away from the eye, so the blocker itself stays lit.
 * @param {CanvasRenderingContext2D} g @param {{x: number, y: number}} eye @param {number} r @param {{x: number, y: number, w: number, h: number}} cam
 */
function drawFog(g, eye, r, cam) {
  g.save();
  g.fillStyle = FOG;
  g.beginPath();
  g.rect(cam.x - 4, cam.y - 4, cam.w + 8, cam.h + 8);
  g.moveTo(eye.x + r, eye.y);
  g.arc(eye.x, eye.y, r, 0, TAU, true);
  g.fill();
  g.beginPath();
  g.arc(eye.x, eye.y, r, 0, TAU);
  g.clip();
  g.beginPath();
  const far = r * 4;
  for (const b of MAP.sightBlockers) {
    if (b.x > eye.x + r || b.x + b.w < eye.x - r || b.y > eye.y + r || b.y + b.h < eye.y - r) continue;
    const c = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
    const normals = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = c[i], [bx, by] = c[(i + 1) % 4], [nx, ny] = normals[i];
      if (nx * ((ax + bx) / 2 - eye.x) + ny * ((ay + by) / 2 - eye.y) <= 0) continue;
      const pa = Math.hypot(ax - eye.x, ay - eye.y) || 1, pb = Math.hypot(bx - eye.x, by - eye.y) || 1;
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.lineTo(bx + ((bx - eye.x) / pb) * far, by + ((by - eye.y) / pb) * far);
      g.lineTo(ax + ((ax - eye.x) / pa) * far, ay + ((ay - eye.y) / pa) * far);
      g.closePath();
    }
  }
  g.fill("nonzero");
  const edge = g.createRadialGradient(eye.x, eye.y, r * 0.78, eye.x, eye.y, r);
  edge.addColorStop(0, "rgba(13,15,36,0)");
  edge.addColorStop(1, FOG);
  g.fillStyle = edge;
  g.fillRect(eye.x - r, eye.y - r, r * 2, r * 2);
  g.restore();
  g.beginPath();
  g.arc(eye.x, eye.y, r, 0, TAU);
  g.strokeStyle = "rgba(255, 246, 168, .35)";
  g.lineWidth = 3;
  g.stroke();
}

// ---------------------------------------------------------------------------------------------
// Avatars, pings and the tag burst
// ---------------------------------------------------------------------------------------------

/** @param {CanvasRenderingContext2D} g @param {number} x @param {number} y @param {number} air */
function lift(g, x, y, air) {
  g.beginPath();
  g.ellipse(x, y + 4, 20 * (1 - air * 0.35), 9 * (1 - air * 0.35), 0, 0, TAU);
  g.fillStyle = "rgba(31,35,64,.3)";
  g.fill();
  g.translate(x, y - air * 46);
  g.scale(1 + air * 0.3, 1 + air * 0.3);
}

/** @param {CanvasRenderingContext2D} g @param {{x: number, y: number, air: number}} b @param {{me?: boolean, ghost?: number, escaped?: boolean}} [o] */
function drawRunner(g, b, o = {}) {
  g.save();
  if (o.ghost !== undefined) {
    g.globalAlpha = o.ghost;
    g.setLineDash([6, 5]);
    g.translate(b.x, b.y);
    g.beginPath();
    g.moveTo(0, -26); g.lineTo(26, 0); g.lineTo(0, 26); g.lineTo(-26, 0); g.closePath();
    g.strokeStyle = RUNNER;
    g.lineWidth = 4;
    g.stroke();
    g.setLineDash([]);
    g.font = `16px ${BODY}`;
    g.textAlign = "center";
    g.fillStyle = "#fff";
    g.fillText("last seen", 0, -34);
    g.restore();
    return;
  }
  lift(g, b.x, b.y, b.air || 0);
  if (o.me) {
    g.beginPath();
    g.arc(0, 0, 36, 0, TAU);
    g.strokeStyle = "#ffd23f";
    g.lineWidth = 5;
    g.stroke();
  }
  g.beginPath();
  g.moveTo(0, -27); g.lineTo(27, 0); g.lineTo(0, 27); g.lineTo(-27, 0); g.closePath();
  g.fillStyle = RUNNER;
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = INK;
  g.lineJoin = "round";
  g.stroke();
  g.fillStyle = "#fff";
  g.beginPath(); g.arc(-7, -3, 5, 0, TAU); g.arc(7, -3, 5, 0, TAU); g.fill();
  g.fillStyle = INK;
  g.beginPath(); g.arc(-6, -2, 2.4, 0, TAU); g.arc(8, -2, 2.4, 0, TAU); g.fill();
  if (o.escaped) {
    g.font = `20px ${HEAD}`;
    g.textAlign = "center";
    g.lineWidth = 5;
    g.strokeStyle = INK;
    g.strokeText("ESCAPED", 0, -40);
    g.fillStyle = "#ffd23f";
    g.fillText("ESCAPED", 0, -40);
  }
  g.restore();
}

/** @param {CanvasRenderingContext2D} g @param {{slot: number, x: number, y: number, air: number, spots?: boolean}} b @param {boolean} me */
function drawChaser(g, b, me) {
  g.save();
  lift(g, b.x, b.y, b.air || 0);
  if (me) {
    g.beginPath();
    g.arc(0, 0, 31, 0, TAU);
    g.strokeStyle = "#ffd23f";
    g.lineWidth = 5;
    g.stroke();
  }
  g.beginPath();
  g.arc(0, 0, 21, 0, TAU);
  g.fillStyle = CREW;
  g.fill();
  g.lineWidth = 7;
  g.strokeStyle = SLOT_COLORS[b.slot % SLOT_COLORS.length];
  g.stroke();
  g.beginPath();
  g.arc(0, 0, 24.5, 0, TAU);
  g.lineWidth = 3;
  g.strokeStyle = INK;
  g.stroke();
  g.fillStyle = "#fff";
  g.beginPath(); g.arc(-6, -4, 4.5, 0, TAU); g.arc(6, -4, 4.5, 0, TAU); g.fill();
  g.fillStyle = INK;
  g.beginPath(); g.arc(-5, -3, 2.2, 0, TAU); g.arc(7, -3, 2.2, 0, TAU); g.fill();
  g.font = `15px ${HEAD}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#fff";
  g.fillText(String(b.slot + 1), 0, 9);
  if (b.spots) {
    g.translate(18, -30);
    g.beginPath();
    g.arc(0, 0, 13, 0, TAU);
    g.fillStyle = "#ffd23f";
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = INK;
    g.stroke();
    g.fillStyle = INK;
    g.font = `18px ${HEAD}`;
    g.fillText("!", 0, 1);
  }
  g.restore();
}

/** @param {CanvasRenderingContext2D} g @param {any[]} pings @param {any} cam @param {number} now */
function drawPings(g, pings, cam, now) {
  for (const p of pings || []) {
    const fade = Math.min(1, p.ttlMs / 600);
    const color = SLOT_COLORS[p.slot % SLOT_COLORS.length];
    if (p.zone) {
      const z = MAP.zones.find((zz) => zz.id === p.zone.id);
      if (!z) continue;
      g.save();
      g.globalAlpha = fade * (0.55 + 0.35 * Math.sin(now / 120));
      g.strokeStyle = z.color;
      g.lineWidth = 12;
      g.strokeRect(z.x + 6, z.y + 6, z.w - 12, z.h - 12);
      g.restore();
      continue;
    }
    if (p.x === null || p.y === null) continue;
    g.save();
    g.globalAlpha = fade;
    const t = (now / 900) % 1;
    g.beginPath();
    g.arc(p.x, p.y, 12 + t * 40, 0, TAU);
    g.strokeStyle = color;
    g.lineWidth = 5 * (1 - t) + 1;
    g.stroke();
    g.beginPath();
    g.moveTo(p.x, p.y);
    g.lineTo(p.x - 11, p.y - 22);
    g.arc(p.x, p.y - 26, 12, Math.PI * 0.8, Math.PI * 0.2);
    g.closePath();
    g.fillStyle = color;
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = INK;
    g.stroke();
    if (cam && (p.x < cam.x || p.x > cam.x + cam.w || p.y < cam.y || p.y > cam.y + cam.h)) {
      const cx = cam.x + cam.w / 2, cy = cam.y + cam.h / 2, a = Math.atan2(p.y - cy, p.x - cx);
      const k = Math.min((cam.w / 2 - 30) / Math.abs(Math.cos(a) || 1e-9), (cam.h / 2 - 30) / Math.abs(Math.sin(a) || 1e-9));
      g.translate(cx + Math.cos(a) * k, cy + Math.sin(a) * k);
      g.rotate(a);
      g.beginPath();
      g.moveTo(18, 0); g.lineTo(-10, -14); g.lineTo(-10, 14); g.closePath();
      g.fillStyle = color;
      g.fill();
      g.stroke();
    }
    g.restore();
  }
}

/** Freeze frame plus burst at the tag spot, timed from the first frame that showed the tag.
 * @param {CanvasRenderingContext2D} g @param {any} end @param {any} vp @param {number} now */
function drawTagBurst(g, end, vp, now) {
  const key = `${end.x},${end.y},${end.atMs}`;
  if (!tagSeenAt.has(key)) { tagSeenAt.clear(); tagSeenAt.set(key, now); }
  const e = now - /** @type {number} */ (tagSeenAt.get(key));
  const cam = vp.world;
  if (e < 160) {
    g.fillStyle = `rgba(255,255,255,${0.75 * (1 - e / 160)})`;
    g.fillRect(cam.x, cam.y, cam.w, cam.h);
  }
  const bar = Math.min(1, e / 220) * cam.h * 0.07;
  g.fillStyle = INK;
  g.fillRect(cam.x, cam.y, cam.w, bar);
  g.fillRect(cam.x, cam.y + cam.h - bar, cam.w, bar);
  g.save();
  g.translate(end.x, end.y);
  for (let i = 0; i < 3; i++) {
    const t = Math.min(1, Math.max(0, (e - i * 140) / 900));
    if (t <= 0 || t >= 1) continue;
    g.beginPath();
    g.arc(0, 0, 30 + t * 190, 0, TAU);
    g.strokeStyle = i % 2 ? `rgba(39,179,255,${1 - t})` : `rgba(255,79,123,${1 - t})`;
    g.lineWidth = 14 * (1 - t) + 2;
    g.stroke();
  }
  const fly = Math.min(1, e / 700), ease = 1 - (1 - fly) ** 3;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU + 0.2, d = 40 + ease * (90 + (i % 3) * 40);
    g.save();
    g.globalAlpha = 1 - Math.max(0, (e - 500) / 700);
    g.translate(Math.cos(a) * d, Math.sin(a) * d);
    g.rotate(a + e / 200);
    g.fillStyle = ["#ffd23f", RUNNER, CREW, "#ffffff"][i % 4];
    g.strokeStyle = INK;
    g.lineWidth = 2.5;
    g.beginPath();
    if (i % 2) { g.moveTo(0, -9); g.lineTo(9, 0); g.lineTo(0, 9); g.lineTo(-9, 0); g.closePath(); }
    else g.arc(0, 0, 7, 0, TAU);
    g.fill();
    g.stroke();
    g.restore();
  }
  const pop = e < 260 ? 0.4 + (e / 260) * 0.9 : 1.3 - Math.min(0.3, (e - 260) / 400);
  g.translate(0, -70);
  g.rotate(-0.12);
  g.scale(pop, pop);
  g.font = `64px ${HEAD}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = 14;
  g.strokeStyle = INK;
  g.strokeText("TAG!", 0, 0);
  g.fillStyle = "#ffd23f";
  g.fillText("TAG!", 0, 0);
  g.restore();
}

// ---------------------------------------------------------------------------------------------
// Screen-space panels: the runner's minimap, the chaser's meter and clue card
// ---------------------------------------------------------------------------------------------

/** Runs fn with the context in CSS px, origin at the top-left of the shown world rect.
 * @param {CanvasRenderingContext2D} g @param {any} vp @param {(w: number, h: number) => void} fn */
function onScreen(g, vp, fn) {
  g.save();
  g.translate(vp.world.x, vp.world.y);
  g.scale(1 / vp.scale, 1 / vp.scale);
  fn(vp.screen.w, vp.screen.h);
  g.restore();
}

/** @param {CanvasRenderingContext2D} g @param {number} x @param {number} y @param {number} w @param {number} h */
function panel(g, x, y, w, h) {
  g.fillStyle = INK;
  roundRect(g, x + 4, y + 4, w, h, 14);
  g.fill();
  g.fillStyle = "#fff";
  roundRect(g, x, y, w, h, 14);
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = INK;
  g.stroke();
}

/** @param {CanvasRenderingContext2D} g @param {any} view @param {number} w @param {number} h */
function drawMinimap(g, view, w, h) {
  const mm = view.minimap;
  if (!mm) return;
  const mw = Math.min(300, w * 0.2), s = mw / WORLD.w, mh = WORLD.h * s, x = w - mw - 18, y = h - mh - 18;
  panel(g, x - 8, y - 30, mw + 16, mh + 38);
  g.fillStyle = INK;
  g.font = `14px ${HEAD}`;
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.fillText("PLAZA MAP", x, y - 14);
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  for (const z of MAP.zones) { g.fillStyle = z.floor; g.fillRect(z.x, z.y, z.w, z.h); g.fillStyle = `${z.color}4d`; g.fillRect(z.x, z.y, z.w, z.h); }
  g.fillStyle = "#177a43";
  for (const r of MAP.hedges) g.fillRect(r.x, r.y, r.w, r.h);
  g.fillStyle = INK;
  for (const r of MAP.walls) g.fillRect(r.x, r.y, r.w, r.h);
  for (const c of mm.chasers) {
    g.beginPath();
    g.arc(c.x, c.y, view.sight, 0, TAU);
    g.fillStyle = "rgba(39,179,255,.18)";
    g.fill();
    g.beginPath();
    g.arc(c.x, c.y, 34, 0, TAU);
    g.fillStyle = SLOT_COLORS[c.slot % SLOT_COLORS.length];
    g.fill();
    g.lineWidth = 10;
    g.strokeStyle = INK;
    g.stroke();
  }
  g.translate(mm.runner.x, mm.runner.y);
  g.beginPath();
  g.moveTo(0, -48); g.lineTo(48, 0); g.lineTo(0, 48); g.lineTo(-48, 0); g.closePath();
  g.fillStyle = RUNNER;
  g.fill();
  g.lineWidth = 10;
  g.strokeStyle = INK;
  g.stroke();
  g.restore();
  g.lineWidth = 2;
  g.strokeStyle = INK;
  g.strokeRect(x, y, mw, mh);
}

/** @param {CanvasRenderingContext2D} g @param {any} view @param {number} w @param {number} h @param {number} now */
function drawChaserPanel(g, view, w, h, now) {
  const pw = 270, ph = 150, x = w - pw - 18, y = h - ph - 18;
  panel(g, x, y, pw, ph);
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.fillStyle = INK;
  g.font = `14px ${HEAD}`;
  g.fillText(view.runner ? "RUNNER IN SIGHT" : "RUNNER DISTANCE", x + 14, y + 20);
  const bands = ["far", "mid", "near"], on = view.runner ? 3 : bands.indexOf(view.band) + 1;
  const tones = ["#7ee081", "#ffd23f", "#ff4f7b"];
  for (let i = 0; i < 3; i++) {
    const bx = x + 14 + i * 82, lit = i < on;
    g.fillStyle = lit ? tones[i] : "#e7e9f2";
    roundRect(g, bx, y + 34, 76, 26, 8);
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = INK;
    g.stroke();
    g.fillStyle = INK;
    g.font = `13px ${HEAD}`;
    g.textAlign = "center";
    g.fillText(bands[i].toUpperCase(), bx + 38, y + 48);
  }
  if (view.band === "near" && !view.runner) {
    g.save();
    g.globalAlpha *= 0.5 + 0.5 * Math.sin(now / 110);
    roundRect(g, x + 178, y + 34, 76, 26, 8);
    g.lineWidth = 4;
    g.strokeStyle = RUNNER;
    g.stroke();
    g.restore();
  }
  const z = MAP.zones.find((zz) => zz.id === view.zone?.id);
  if (!z) return;
  const cy = y + 106;
  g.save();
  roundRect(g, x + 14, cy - 26, 52, 52, 10);
  g.clip();
  zonePattern(g, { ...z, x: x + 14, y: cy - 26, w: 52, h: 52 });
  g.restore();
  roundRect(g, x + 14, cy - 26, 52, 52, 10);
  g.lineWidth = 3;
  g.strokeStyle = z.color;
  g.stroke();
  const n = MAP.zones.indexOf(z) + 1;
  g.fillStyle = z.color;
  g.font = `24px ${HEAD}`;
  g.textAlign = "center";
  g.fillText(String(n), x + 40, cy + 1);
  g.textAlign = "left";
  g.fillStyle = "#6b6f8e";
  g.font = `600 12px ${BODY}`;
  g.fillText("ZONE CLUE", x + 78, cy - 13);
  g.fillStyle = z.color;
  g.font = `21px ${HEAD}`;
  g.fillText(view.zone.label, x + 78, cy + 9);
  const every = view.clueEveryMs || 4000, left = Math.max(0, view.clueInMs || 0);
  g.beginPath();
  g.arc(x + pw - 26, cy, 13, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - left / every));
  g.lineWidth = 5;
  g.strokeStyle = z.color;
  g.stroke();
  g.beginPath();
  g.arc(x + pw - 26, cy, 13, 0, TAU);
  g.lineWidth = 1.5;
  g.strokeStyle = INK;
  g.stroke();
}

// ---------------------------------------------------------------------------------------------
// Callout buttons (DOM). They press Digit1..Digit6 through the same key path app.js listens on.
// ---------------------------------------------------------------------------------------------

/** @type {HTMLDivElement | null} */
let calloutBar = null;
let calloutShownAt = 0;

function pressDigit(/** @type {number} */ n) {
  const code = `Digit${n}`;
  dispatchEvent(new KeyboardEvent("keydown", { code, key: String(n) }));
  dispatchEvent(new KeyboardEvent("keyup", { code, key: String(n) }));
}

/** @param {boolean} show @param {string | undefined} clueId */
function syncCallouts(show, clueId) {
  if (typeof document === "undefined") return;
  const stage = document.getElementById("stage");
  if (!stage) return;
  if (!calloutBar) {
    const bar = document.createElement("div");
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Zone callouts");
    bar.style.cssText = "position:absolute;left:50%;bottom:16px;transform:translateX(-50%);display:flex;gap:6px;flex-wrap:wrap;justify-content:center;max-width:calc(100% - 32px);pointer-events:auto;z-index:2";
    MAP.zones.forEach((z, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.tabIndex = -1;
      b.dataset.zone = z.id;
      b.title = `Tell your team: runner in ${z.label} (key ${i + 1})`;
      b.innerHTML = `<span style="display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#fff;color:${z.color};font-family:${HEAD};font-size:13px">${i + 1}</span>${z.label}`;
      b.style.cssText = `display:inline-flex;align-items:center;gap:6px;padding:5px 11px 5px 6px;border:3px solid ${INK};border-radius:999px;background:${z.color};color:#fff;font:700 13px ${BODY};box-shadow:2px 2px 0 ${INK};cursor:pointer;text-shadow:0 1px 0 rgba(0,0,0,.3)`;
      b.addEventListener("mousedown", (e) => e.preventDefault());
      b.addEventListener("click", () => pressDigit(i + 1));
      bar.appendChild(b);
    });
    stage.appendChild(bar);
    calloutBar = bar;
    setInterval(() => { if (calloutBar && performance.now() - calloutShownAt > 400) calloutBar.hidden = true; }, 250);
  }
  if (show) calloutShownAt = performance.now();
  calloutBar.hidden = !show;
  for (const b of /** @type {NodeListOf<HTMLButtonElement>} */ (calloutBar.querySelectorAll("button"))) b.style.outline = b.dataset.zone === clueId ? "3px solid #ffd23f" : "none";
}

// ---------------------------------------------------------------------------------------------
// The GameClient
// ---------------------------------------------------------------------------------------------

/** @param {any} view @param {number} slot */
const slotName = (view, slot) => (view.me && view.me.slot === slot ? "You" : `Chaser ${slot + 1}`);

/** @type {GameClient} */
const client = {
  world: WORLD,

  controls: (role) => CONTROLS[role] || CONTROLS.bench,

  sample: (_role, keys) => ({ axes: [moveAxis(keys)], aim: null, held: 0, pressed: 0 }),

  camera(latest, role) {
    if (!latest || role !== "crew" || !latest.me) { camAt = null; return null; }
    const now = performance.now();
    const end = latest.end;
    const target = end?.kind === "tag" ? { x: end.x, y: end.y - CAM.h * 0.22 } : smooth("me", latest.me.x, latest.me.y, now);
    if (!camAt || Math.hypot(camAt.x - target.x, camAt.y - target.y) > 600 && !end) camAt = { x: target.x, y: target.y, at: now };
    const k = end ? 1 - Math.exp(-(now - camAt.at) / 160) : 1;
    camAt = { x: camAt.x + (target.x - camAt.x) * k, y: camAt.y + (target.y - camAt.y) * k, at: now };
    return follow(camAt, CAM.w, CAM.h, WORLD);
  },

  draw(g, scene) {
    const { prev, next, alpha, latest, role, now, viewport: vp } = scene;
    if (!next || !latest) return;
    drawPlaza(g, now);
    const cam = vp.world;
    const me = latest.me ? { ...latest.me, ...smooth("me", latest.me.x, latest.me.y, now) } : null;
    /** @type {any[]} */
    const others = lerpById(prev?.chasers, next.chasers, alpha, { key: "slot" });
    const runnerNow = next.runner && prev?.runner ? { ...next.runner, x: prev.runner.x + (next.runner.x - prev.runner.x) * alpha, y: prev.runner.y + (next.runner.y - prev.runner.y) * alpha } : next.runner;
    const end = latest.end;

    if (role === "special") {
      for (const c of others) {
        g.beginPath();
        g.arc(c.x, c.y, next.sight, 0, TAU);
        g.fillStyle = c.spots ? "rgba(255,79,123,.16)" : "rgba(39,179,255,.1)";
        g.fill();
        g.lineWidth = 3;
        g.setLineDash([10, 8]);
        g.strokeStyle = c.spots ? "rgba(255,79,123,.7)" : "rgba(39,179,255,.5)";
        g.stroke();
        g.setLineDash([]);
      }
      for (const c of others) drawChaser(g, c, false);
      if (me) drawRunner(g, me, { me: true, escaped: end?.kind === "escape" });
    } else {
      const fogged = role === "crew" && me && !end;
      if (latest.graceMs >= CONFIG.spawnGraceMs - 60) lastSeen = null;
      if (next.runner && !end) lastSeen = { x: next.runner.x, y: next.runner.y, at: now };
      if (fogged) drawFog(g, me, next.sight, cam);
      drawPings(g, next.pings, role === "crew" ? cam : null, now);
      if (!next.runner && lastSeen && now - lastSeen.at < 2500) drawRunner(g, { ...lastSeen, air: 0 }, { ghost: 0.85 * (1 - (now - lastSeen.at) / 2500) });
      for (const c of others) if (!me || c.slot !== me.slot) drawChaser(g, c, false);
      if (me) drawChaser(g, { ...me, spots: !!next.runner && !end }, true);
      if (runnerNow) drawRunner(g, end?.kind === "tag" ? { ...runnerNow, x: end.x, y: end.y } : runnerNow, { escaped: end?.kind === "escape" });
    }
    if (end?.kind === "tag") drawTagBurst(g, end, vp, now);

    onScreen(g, vp, (w, h) => {
      const box = role === "special" ? { w: Math.min(300, w * 0.2) + 26, h: Math.min(300, w * 0.2) * (WORLD.h / WORLD.w) + 56 } : { w: 290, h: 170 };
      const x0 = cam.x + (w - box.w) / vp.scale, y0 = cam.y + (h - box.h) / vp.scale;
      if ([me, runnerNow, ...others].some((b) => b && b.x > x0 - 40 && b.y > y0 - 40)) g.globalAlpha = 0.3;
      if (role === "special") drawMinimap(g, latest, w, h);
      else if (role === "crew" && me && !end) drawChaserPanel(g, latest, w, h, now);
    });
    syncCallouts(role === "crew" && !end, latest.zone?.id);
  },

  hud(view, role) {
    if (!view) return { objective: "", chips: [] };
    const grace = view.graceMs > 0 ? Math.ceil(view.graceMs / 1000) : 0;
    if (role === "special") {
      return {
        objective: "Survive until the clock hits zero. Stay out of the chasers' sight circles.",
        chips: [
          { label: "You are in", value: view.zone?.label ?? "", tone: "special" },
          { label: "Chasers' clue", value: view.clue?.label ?? "" },
          { label: "Spotted", value: view.seenBy ? `by ${view.seenBy}` : "no", tone: view.seenBy ? "warn" : undefined },
        ],
        alert: view.end ? "" : grace ? `Chasers can tag you in ${grace}s` : view.seenBy ? "You have been spotted. Break line of sight!" : "",
        vignette: view.seenBy && !view.end ? 0.35 : 0,
      };
    }
    const ping = (view.pings || []).at(-1);
    const pingLine = ping ? `${slotName(view, ping.slot)}: ${ping.zone ? `Runner in ${ping.zone.label}` : "Look here!"}` : "";
    if (role !== "crew") {
      return { objective: "Watching this round. You join at the next match.", chips: [{ label: "Zone clue", value: view.zone?.label ?? "" }], alert: pingLine };
    }
    const seen = !!view.runner && !view.end;
    return {
      objective: "Find the runner and tag them. Call out zones with 1 to 6.",
      chips: [
        { label: "Runner", value: seen ? "IN SIGHT" : (view.band ?? "").toUpperCase(), tone: seen || view.band === "near" ? "warn" : "crew" },
        { label: "Zone clue", value: view.zone?.label ?? "" },
        { label: "Next clue", value: `${Math.max(0, Math.ceil((view.clueInMs ?? 0) / 1000))}s` },
      ],
      alert: view.end ? "" : grace ? `Tagging starts in ${grace}s` : pingLine || (seen ? "Runner spotted! Tag them!" : ""),
      vignette: !view.end && (seen || view.band === "near") ? 0.18 : 0,
    };
  },

  cues(prev, next, role) {
    if (!prev || !next) return [];
    const out = [];
    if (!prev.end && next.end?.kind === "tag") out.push("tag");
    if (prev.graceMs > 0 && next.graceMs === 0) out.push("go");
    if (next.end) return out;
    if (role === "special") {
      if (!prev.seenBy && next.seenBy) out.push("alert");
      return out;
    }
    const seenIds = new Set((prev.pings || []).map((/** @type {any} */ p) => p.id));
    if ((next.pings || []).some((/** @type {any} */ p) => !seenIds.has(p.id) && (!next.me || p.slot !== next.me.slot))) out.push("ping");
    if (role === "crew" && prev.band !== "near" && next.band === "near") out.push("near");
    if (role === "crew" && !prev.runner && next.runner) out.push("reveal");
    return out;
  },

  pingFor(key, _view, role, pointer) {
    if (role !== "crew") return null;
    if (key.startsWith("Digit")) {
      const z = MAP.zones[Number(key.slice(5)) - 1];
      return z ? { zone: z.id } : null;
    }
    return key === "RightClick" && pointer ? { x: Math.round(pointer.x), y: Math.round(pointer.y) } : null;
  },
};

export default client;

export const FONT_CSS = "https://fonts.googleapis.com/css2?family=Rubik+Mono+One&family=Nunito:wght@800;900&display=swap";
export const CARD_W = 256, CARD_H = 360;
export const SUITS = ["apples", "carrots", "grapes", "potatoes"];
export const RANK_LABEL = ["JKR", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

const W = CARD_W, H = CARD_H, TAU = Math.PI * 2;
const INK = "#1d1838", WHITE = "#fffaf0", PAPER = "#fff4dc";
const GOLD = "#ffc72c", GOLD_D = "#e8a21a", RED = "#ec3b2f", PINK = "#ff4fa0", BLUE = "#2f5fe0", GREEN = "#1faa59";
const CHEEK = "#ff7fb6", SHOE = "#ec3b2f";
const DISPLAY = '"Rubik Mono One", "Arial Black", sans-serif';
const BODY = 'Nunito, "Arial Rounded MT Bold", sans-serif';

let fontsPromise;
export function fontsReady() {
  if (fontsPromise) return fontsPromise;
  if (typeof document === "undefined" || !document.fonts) return (fontsPromise = Promise.resolve());
  if (![...document.querySelectorAll("link")].some(l => l.href === FONT_CSS)) {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = FONT_CSS;
    document.head.appendChild(l);
  }
  const deadline = Date.now() + 2500;
  // fonts.load resolves with [] until the stylesheet has declared the faces, so retry until both match.
  const attempt = () => Promise.all([
    document.fonts.load('40px "Rubik Mono One"'),
    document.fonts.load("900 20px Nunito"),
    document.fonts.load("800 20px Nunito"),
  ]).then(r => {
    if (r.every(f => f.length) || Date.now() > deadline) return;
    return new Promise(res => setTimeout(res, 80)).then(attempt);
  });
  return (fontsPromise = Promise.race([attempt(), new Promise(r => setTimeout(r, 2500))]).then(() => {}, () => {}));
}

const PATHS = new Map();
const P = d => { let p = PATHS.get(d); if (!p) PATHS.set(d, p = new Path2D(d)); return p; };
function E(cx, cy, rx, ry = rx, rot = 0) { const p = new Path2D(); p.ellipse(cx, cy, rx, ry, rot, 0, TAU); return p; }
function RR(x, y, w, h, r) {
  const p = new Path2D();
  p.moveTo(x + r, y);
  p.arcTo(x + w, y, x + w, y + h, r);
  p.arcTo(x + w, y + h, x, y + h, r);
  p.arcTo(x, y + h, x, y, r);
  p.arcTo(x, y, x + w, y, r);
  p.closePath();
  return p;
}
function fs(c, p, fill, lw = 4.5) {
  if (typeof p === "string") p = P(p);
  if (fill) { c.fillStyle = fill; c.fill(p); }
  if (lw) { c.lineWidth = lw; c.strokeStyle = INK; c.stroke(p); }
}
function line(c, d, lw = 3.5, col = INK) { c.lineWidth = lw; c.strokeStyle = col; c.stroke(P(d)); }
function hose(c, d, col, w = 9, ol = 3) {
  const p = P(d);
  c.strokeStyle = INK; c.lineWidth = w + ol * 2; c.stroke(p);
  c.strokeStyle = col; c.lineWidth = w; c.stroke(p);
}
function both(c, f) { f(); c.save(); c.scale(-1, 1); f(); c.restore(); }
function eye(c, x, y, s = 1, dx = 1, dy = 2) {
  fs(c, E(x, y, 10 * s, 14 * s), "#fff", 4);
  const px = x + dx * s, py = y + dy * s, rx = 5.8 * s, ry = 9 * s;
  c.fillStyle = INK; c.fill(E(px, py, rx, ry));
  c.fillStyle = "#fff";
  c.beginPath(); c.moveTo(px, py); c.ellipse(px, py, rx + .6, ry + .6, 0, -1.3, -.35); c.closePath(); c.fill();
}
function cheek(c, x, y, r = 7) { c.fillStyle = CHEEK; c.fill(E(x, y, r * 1.2, r * .8)); }
function mouth(c, x, y, w, h = w * .8) {
  const p = new Path2D(`M${x - w} ${y}Q${x} ${y + h * 1.7} ${x + w} ${y}Z`);
  fs(c, p, INK, 3);
  c.save(); c.clip(p); c.fillStyle = "#ff6f91"; c.fill(E(x, y + h * .95, w * .55, h * .45)); c.restore();
}
function glove(c, x, y, r = 0, s = 1, fill = "#fff") {
  c.save(); c.translate(x, y); c.rotate(r); c.scale(s, s);
  fs(c, "M-9 7Q0 13 9 7L9 14Q0 20 -9 14Z", fill, 3.5);
  fs(c, E(0, -1, 11.5, 11), fill, 4);
  line(c, "M-4.5 -3V-9M0 -4V-11M4.5 -3V-9", 2.4);
  c.restore();
}
function arm(c, x0, y0, cx, cy, x1, y1, col, w = 9, g = 1, gfill) {
  hose(c, `M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`, col, w);
  if (g) glove(c, x1, y1, Math.atan2(y1 - cy, x1 - cx) + Math.PI / 2, g, gfill);
}
function leg(c, x0, y0, cx, cy, x1, y1, col, shoe = SHOE, w = 9) {
  hose(c, `M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`, col, w);
  const d = x1 < x0 ? -1 : 1;
  fs(c, E(x1 + d * 7, y1 + 3, 15, 8), shoe, 4);
  c.fillStyle = "rgba(255,255,255,.55)"; c.fill(E(x1 + d * 3, y1, 5, 2.5));
}
function crown(c, x, y, s = 1, rot = 0) {
  c.save(); c.translate(x, y); c.rotate(rot); c.scale(s, s);
  fs(c, "M-22 0L-27 -28L-12 -13L0 -34L12 -13L27 -28L22 0Z", GOLD, 4);
  for (const [bx, by] of [[-27, -28], [0, -34], [27, -28]]) fs(c, E(bx, by, 4.5), GOLD, 3);
  fs(c, "M-23 -2H23V7H-23Z", GOLD_D, 3.5);
  fs(c, E(0, 2.5, 3.5), RED, 2); fs(c, E(-13, 2.5, 3), BLUE, 2); fs(c, E(13, 2.5, 3), GREEN, 2);
  c.restore();
}
// Merged outline: stroke every circle at double width first, then fill them all, so overlaps read as one shape.
function puff(c, circles, fill, lw = 4.5) {
  c.strokeStyle = INK; c.lineWidth = lw * 2;
  for (const [x, y, r] of circles) c.stroke(E(x, y, r));
  c.fillStyle = fill;
  for (const [x, y, r] of circles) c.fill(E(x, y, r));
}
function stamp(c, t, x, y, size, fill, o = {}) {
  const font = o.font || DISPLAY, weight = o.weight || "";
  c.save();
  c.textAlign = o.align || "center"; c.textBaseline = "middle"; c.lineJoin = "round";
  if ("letterSpacing" in c) c.letterSpacing = (o.ls ?? 1) + "px";
  let s = size;
  c.font = `${weight} ${s}px ${font}`;
  if (o.maxW) { const w = c.measureText(t).width; if (w > o.maxW) { s = size * o.maxW / w; c.font = `${weight} ${s}px ${font}`; } }
  const sh = o.sh ?? Math.max(1.5, s * .09), st = o.stroke || 0, ink = o.ink || INK;
  if (sh) {
    c.fillStyle = ink; c.fillText(t, x + sh, y + sh);
    if (st) { c.strokeStyle = ink; c.lineWidth = st; c.strokeText(t, x + sh, y + sh); }
  }
  if (st) { c.strokeStyle = ink; c.lineWidth = st; c.strokeText(t, x, y); }
  c.fillStyle = fill; c.fillText(t, x, y);
  c.restore();
}
function dots(c, col, step, r) {
  c.fillStyle = col; c.beginPath();
  for (let y = 0, row = 0; y < H + step; y += step * .866, row++)
    for (let x = row % 2 ? step / 2 : 0; x < W + step; x += step) { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); }
  c.fill();
}
function rays(c, cx, cy, n, col) {
  c.fillStyle = col; c.beginPath();
  for (let i = 0; i < n; i++) {
    const a0 = i / n * TAU, a1 = (i + .5) / n * TAU;
    c.moveTo(cx, cy); c.lineTo(cx + 500 * Math.cos(a0), cy + 500 * Math.sin(a0)); c.lineTo(cx + 500 * Math.cos(a1), cy + 500 * Math.sin(a1)); c.closePath();
  }
  c.fill();
}
function stripes(c, col, gap, w) {
  c.save(); c.strokeStyle = col; c.lineWidth = w; c.beginPath();
  for (let x = -H; x < W + H; x += gap) { c.moveTo(x, 0); c.lineTo(x + H, H); }
  c.stroke(); c.restore();
}

let layerA, layerB;
const canvasOf = (w, h) => typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
// Draws art on its own layer so the whole silhouette can cast one hard ink shadow, like a misregistered stamp.
function stamped(ctx, draw, dx = 7, dy = 6) {
  const m = ctx.getTransform ? ctx.getTransform() : { a: 1, b: 0 };
  const s = Math.min(4, Math.max(1, Math.hypot(m.a, m.b)));
  const w = Math.ceil(W * s), h = Math.ceil(H * s);
  if (!layerA || layerA.width !== w || layerA.height !== h) { layerA = canvasOf(w, h); layerB = canvasOf(w, h); }
  const a = layerA.getContext("2d"), b = layerB.getContext("2d");
  a.setTransform(1, 0, 0, 1, 0, 0); a.clearRect(0, 0, w, h);
  a.setTransform(s, 0, 0, s, 0, 0); a.lineJoin = "round"; a.lineCap = "round";
  draw(a);
  b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = "source-over"; b.clearRect(0, 0, w, h);
  b.drawImage(layerA, 0, 0);
  b.globalCompositeOperation = "source-in"; b.fillStyle = INK; b.fillRect(0, 0, w, h);
  b.globalCompositeOperation = "source-over";
  ctx.drawImage(layerB, dx, dy, W, H);
  ctx.drawImage(layerA, 0, 0, W, H);
}
function begin(ctx) {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.lineJoin = "round"; ctx.lineCap = "round";
}

/* ---------- pests ---------- */

const SUIT_INK = ["#e0262b", "#f06a0a", "#7a3fe0", "#8a5a2b"];
const SUIT_LIGHT = ["#ffd6cf", "#ffe3c4", "#e7dbff", "#f2dfc6"];
const SUIT_DOT = ["#ffbcb1", "#ffcd98", "#d5c3ff", "#e5c8a2"];
const PIG = "#ffb0c9", PIG_D = "#ff86ad", SNOUT = "#ff97bb";

const SUIT_ART = [
  lw => c => {
    hose(c, "M0 -24Q2 -38 10 -46", "#8a5a2b", lw * 1.3, lw / 2);
    fs(c, "M6 -36Q22 -56 42 -44Q28 -26 6 -36Z", GREEN, lw);
    fs(c, "M0 -22C-16 -36 -48 -30 -46 2C-44 34 -20 50 0 42C20 50 44 34 46 2C48 -30 16 -36 0 -22Z", "#ec3b2f", lw);
    c.fillStyle = "rgba(255,255,255,.75)"; c.fill(E(-26, -4, 6, 11, .35));
  },
  lw => c => {
    fs(c, E(-27, -38, 7, 17, -.75), GREEN, lw);
    fs(c, E(-12, -44, 7, 17, .1), GREEN, lw);
    fs(c, E(-38, -22, 7, 16, -1.45), GREEN, lw);
    fs(c, "M-38 -16C-38 -34 -20 -42 -6 -32L42 38C45 44 40 48 35 44Z", "#ff7b1c", lw);
    line(c, "M-14 -10L-4 -16M2 6L12 0M16 24L24 18", lw * .8);
    c.fillStyle = "rgba(255,255,255,.55)"; c.fill(E(-24, -22, 4, 8, -.6));
  },
  lw => c => {
    hose(c, "M2 -30Q4 -42 12 -48", "#8a5a2b", lw * 1.3, lw / 2);
    fs(c, "M4 -36Q-14 -56 -36 -44Q-18 -26 4 -36Z", GREEN, lw);
    for (const [x, y] of [[-26, -14], [0, -16], [26, -14], [-13, 7], [13, 7], [0, 28]]) {
      fs(c, E(x, y, 14), "#8b4ef0", lw);
      c.fillStyle = "rgba(255,255,255,.7)"; c.fill(E(x - 5, y - 5, 3, 4.5, .5));
    }
  },
  lw => c => {
    fs(c, "M-44 -6C-46 -30 -12 -38 8 -32C32 -38 50 -18 46 6C44 30 18 40 -4 36C-30 38 -44 18 -44 -6Z", "#b9824a", lw);
    c.fillStyle = "#6b4422";
    for (const [x, y] of [[-20, -12], [12, -18], [26, 10], [-6, 16], [-30, 12]]) c.fill(E(x, y, 3.6, 2.6, .3));
    c.fillStyle = "rgba(255,255,255,.45)"; c.fill(E(-20, -22, 10, 4.5, -.3));
  },
];

export function drawSuitIcon(ctx, s, x, y, size) {
  const k = size / 100;
  ctx.save();
  ctx.translate(x, y); ctx.scale(k, k);
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  SUIT_ART[((s % 4) + 4) % 4](Math.max(1.4, size * .055) / k)(ctx);
  ctx.restore();
}

function corners(c, label, s, col) {
  for (const flip of [0, 1]) {
    c.save();
    if (flip) { c.translate(W, H); c.rotate(Math.PI); }
    stamp(c, label, 30, 40, 40, col, { maxW: 44, sh: 2.4, ls: label.length > 1 ? -2 : 0 });
    drawSuitIcon(c, s, 30, 78, 34);
    c.restore();
  }
}

const COLS = [74, 128, 182], ROW_T = 66, ROW_B = 294;
const PIPS = (() => {
  const six = [[0, 0], [2, 0], [0, .5], [2, .5], [0, 1], [2, 1]];
  const sides4 = [[0, 0], [2, 0], [0, 1 / 3], [2, 1 / 3], [0, 2 / 3], [2, 2 / 3], [0, 1], [2, 1]];
  return {
    2: [[1, 0], [1, 1]], 3: [[1, 0], [1, .5], [1, 1]],
    4: [[0, 0], [2, 0], [0, 1], [2, 1]], 5: [[0, 0], [2, 0], [0, 1], [2, 1], [1, .5]],
    6: six, 7: [...six, [1, .25]], 8: [...six, [1, .25], [1, .75]],
    9: [...sides4, [1, .5]], 10: [...sides4, [1, 1 / 6], [1, 5 / 6]],
  };
})();

function pigHead(c, o = {}) {
  both(c, () => {
    fs(c, "M-44 -18Q-64 -62 -52 -76Q-26 -62 -16 -38Z", PIG);
    fs(c, "M-40 -28Q-54 -58 -49 -66Q-32 -56 -24 -40Z", PIG_D, 0);
  });
  fs(c, E(0, 0, 52, 46), PIG);
  eye(c, -19, -10, 1.05); eye(c, 19, -10, 1.05);
  if (o.lashes) both(c, () => line(c, "M-27 -22L-33 -27M-23 -25L-26 -31M-18 -26L-19 -32", 3));
  fs(c, E(0, 17, 22, 15), SNOUT, 4);
  c.fillStyle = INK; c.fill(E(-7, 17, 3.6, 5.5)); c.fill(E(7, 17, 3.6, 5.5));
  cheek(c, -37, 13, 8); cheek(c, 37, 13, 8);
  if (o.freckles) { c.fillStyle = "#e0607f"; for (const [x, y] of [[-40, 8], [-34, 16], [-44, 17], [40, 8], [34, 16], [44, 17]]) c.fill(E(x, y, 1.8)); }
  if (o.mouth !== false) mouth(c, 0, 34, 10, 6);
}
const BUST = "M-74 240Q-74 76 0 66Q74 76 74 240Z";
function flower(c, x, y, r, col) {
  const pts = Array.from({ length: 5 }, (_, i) => { const a = i / 5 * TAU - Math.PI / 2; return [x + Math.cos(a) * r * .62, y + Math.sin(a) * r * .62, r * .5]; });
  puff(c, pts, col, 3);
  fs(c, E(x, y, r * .34), GOLD, 2.5);
}
function holdItem(c, s, x, y, sleeve, fromX) {
  hose(c, `M${fromX} 190Q${fromX + Math.sign(fromX) * 16} 150 ${x} ${y + 26}`, sleeve, 13);
  drawSuitIcon(c, s, x, y, 58);
  glove(c, x, y + 26, Math.sign(fromX) * -.5, 1.05);
}

function jack(c, s) {
  const col = SUIT_INK[s];
  fs(c, BUST, WHITE);
  fs(c, "M-24 70L0 96L24 70Z", WHITE, 3.5);
  fs(c, "M-40 240L-38 120H38L40 240Z", col);
  hose(c, "M-34 124L-48 76", col, 9); hose(c, "M34 124L48 76", col, 9);
  fs(c, E(-33, 126, 5), GOLD, 3); fs(c, E(33, 126, 5), GOLD, 3);
  fs(c, RR(-14, 140, 28, 20, 4), col, 3);
  holdItem(c, s, -44, 100, WHITE, -64);
  pigHead(c, { freckles: true });
  hose(c, "M10 36L48 22", "#ffd84a", 3.5, 2.5);
  fs(c, "M-48 -22Q-48 -74 0 -76Q48 -74 48 -22Q0 -36 -48 -22Z", col);
  line(c, "M0 -76Q-6 -50 -8 -28", 3);
  fs(c, "M8 -28Q44 -42 70 -28Q66 -14 38 -16Q20 -18 8 -28Z", col);
  fs(c, E(0, -76, 6), col, 3);
}
function queen(c, s) {
  const col = SUIT_INK[s];
  fs(c, BUST, col);
  const lace = [];
  for (let x = -58; x <= 58; x += 14.5) lace.push([x, 80 + (x / 58) ** 2 * 12, 11]);
  puff(c, lace, WHITE, 3.5);
  for (let x = -36; x <= 36; x += 12) fs(c, E(x, 102 + (x / 36) ** 2 * 6, 4.5), GOLD, 2.5);
  holdItem(c, s, 44, 102, col, 64);
  pigHead(c, { lashes: true });
  both(c, () => { fs(c, E(-52, 6, 3.5), GOLD, 2.5); fs(c, E(-52, 18, 5, 7), GOLD, 2.5); });
  fs(c, E(-30, -38, 6, 9, -.9), GREEN, 2.5); fs(c, E(30, -38, 6, 9, .9), GREEN, 2.5);
  const fl = [[-42, -28, 15, PINK], [-21, -42, 15, GOLD], [0, -47, 16, WHITE], [21, -42, 15, GOLD], [42, -28, 15, PINK]];
  for (const [x, y, r, k] of fl) flower(c, x, y, r, k);
}
function king(c, s) {
  const col = SUIT_INK[s];
  fs(c, BUST, col);
  fs(c, RR(-12, 96, 24, 160, 4), WHITE, 3.5);
  const ermine = [];
  for (let x = -64; x <= 64; x += 16) ermine.push([x, 82 + (x / 64) ** 2 * 14, 15]);
  puff(c, ermine, WHITE, 3.5);
  c.fillStyle = INK;
  for (const [x, y] of [[-48, 90], [-16, 84], [16, 84], [48, 90], [0, 130], [0, 170]]) c.fill(P(`M${x - 2} ${y - 4}L${x + 2} ${y - 4}L${x} ${y + 5}Z`));
  holdItem(c, s, 46, 104, col, 64);
  pigHead(c, { mouth: false });
  fs(c, "M0 31C-10 23 -26 23 -32 33C-34 39 -28 43 -26 37C-20 31 -8 35 0 37C8 35 20 31 26 37C28 43 34 39 32 33C26 23 10 23 0 31Z", "#7a4a26", 3);
  fs(c, "M-40 -32L-46 -94L-22 -66L0 -104L22 -66L46 -94L40 -32Z", GOLD);
  for (const [x, y, r] of [[-46, -94, 5.5], [0, -104, 6.5], [46, -94, 5.5]]) fs(c, E(x, y, r), GOLD, 3);
  fs(c, "M-43 -46H43V-30H-43Z", GOLD_D, 3.5);
  fs(c, E(0, -38, 5.5), RED, 2.5); fs(c, E(-24, -38, 4.5), BLUE, 2.5); fs(c, E(24, -38, 4.5), GREEN, 2.5);
  fs(c, E(0, -72, 6, 8), RED, 2.5);
}
function jester(c) {
  c.save(); c.clip(P(BUST));
  c.fillStyle = PINK; c.fillRect(-80, 60, 160, 200);
  c.fillStyle = GOLD;
  for (let y = 60, r = 0; y < 260; y += 34, r++) for (let x = -96 + (r % 2) * 24; x < 90; x += 48) c.fill(P(`M${x} ${y}L${x + 24} ${y + 17}L${x} ${y + 34}L${x - 24} ${y + 17}Z`));
  c.restore();
  fs(c, BUST, null);
  const ruff = [];
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, r = i % 2 ? 46 : 70; ruff.push(`${(Math.cos(a) * r).toFixed(1)} ${(78 + Math.sin(a) * r * .36).toFixed(1)}`); }
  fs(c, "M" + ruff.join("L") + "Z", "#3fd6ff");
  pigHead(c, {});
  fs(c, "M-48 -40Q-96 -84 -64 -20Q-58 -46 -22 -40Z", PINK);
  fs(c, "M48 -40Q96 -84 64 -20Q58 -46 22 -40Z", BLUE);
  fs(c, "M-24 -38Q-14 -96 4 -100Q18 -92 24 -38Z", GOLD);
  fs(c, "M-50 -44Q0 -58 50 -44L48 -28Q0 -40 -48 -28Z", "#1faa59", 4);
  for (const [x, y] of [[-64, -18], [64, -18], [4, -102]]) { fs(c, E(x, y, 8.5), GOLD, 3.5); line(c, `M${x - 3} ${y + 2}H${x + 3}`, 2.5); }
}

const FACES = { 11: ["JACK", jack], 12: ["QUEEN", queen], 13: ["KING", king] };

function frameCard(ctx, bg, dot, title, draw) {
  const frame = RR(52, 18, 152, 324, 12);
  ctx.save(); ctx.clip(frame);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  stripes(ctx, dot, 22, 8);
  stamped(ctx, c => { c.save(); c.clip(frame); c.translate(128, 134); draw(c); c.restore(); }, 5, 4);
  const plate = RR(64, 302, 128, 30, 8);
  ctx.save(); ctx.translate(3, 3); ctx.fillStyle = INK; ctx.fill(plate); ctx.restore();
  fs(ctx, plate, WHITE, 3.5);
  stamp(ctx, title, 128, 317.5, 15, INK, { sh: 0, ls: 2, maxW: 112 });
  ctx.restore();
  fs(ctx, frame, null, 4);
}

export function drawPigCard(ctx, card = {}) {
  begin(ctx);
  fs(ctx, RR(4, 4, 248, 352, 18), WHITE, 5);
  const r = card.r | 0, s = ((card.s | 0) % 4 + 4) % 4, col = SUIT_INK[s];
  if (!r) {
    frameCard(ctx, "#fff0a8", "#ffe06a", "JOKER", jester);
    for (const flip of [0, 1]) {
      ctx.save();
      if (flip) { ctx.translate(W, H); ctx.rotate(Math.PI); }
      [..."JOKER"].forEach((ch, i) => stamp(ctx, ch, 29, 34 + i * 27, 22, [PINK, BLUE, GREEN, "#ff7b1c", "#7a3fe0"][i], { sh: 2, ls: 0 }));
      ctx.restore();
    }
  } else if (r > 10) {
    const [title, draw] = FACES[r];
    frameCard(ctx, SUIT_LIGHT[s], SUIT_DOT[s], title, c => draw(c, s));
    corners(ctx, RANK_LABEL[r], s, col);
  } else {
    if (r === 1) {
      ctx.fillStyle = SUIT_LIGHT[s]; ctx.fill(E(128, 180, 74));
      ctx.save(); ctx.clip(E(128, 180, 74)); rays(ctx, 128, 180, 16, SUIT_DOT[s]); ctx.restore();
      fs(ctx, E(128, 180, 74), null, 3);
      stamped(ctx, c => drawSuitIcon(c, s, 128, 180, 124), 6, 5);
    } else {
      for (const [cx, f] of PIPS[r]) {
        const x = COLS[cx], y = ROW_T + f * (ROW_B - ROW_T);
        ctx.save(); ctx.translate(x, y); if (f > .5) ctx.rotate(Math.PI);
        drawSuitIcon(ctx, s, 0, 0, 48);
        ctx.restore();
      }
    }
    corners(ctx, RANK_LABEL[r], s, col);
  }
  ctx.restore();
}

export function drawPigBack(ctx) {
  begin(ctx);
  fs(ctx, RR(5, 5, 246, 350, 20), "#ff8fb5", 5);
  const panel = RR(17, 17, 222, 326, 13);
  ctx.save(); ctx.clip(panel);
  ctx.fillStyle = "#ffb6cf"; ctx.fillRect(0, 0, W, H);
  for (let y = 22, row = 0; y < H; y += 32, row++)
    for (let x = row % 2 ? 40 : 18; x < W; x += 44) {
      ctx.fillStyle = "#ff97bb"; ctx.fill(E(x, y, 13, 9));
      ctx.lineWidth = 2.5; ctx.strokeStyle = "#ef6f9a"; ctx.stroke(E(x, y, 13, 9));
      ctx.fillStyle = "#d9507f"; ctx.fill(E(x - 4.5, y, 2.2, 3.4)); ctx.fill(E(x + 4.5, y, 2.2, 3.4));
    }
  ctx.restore();
  ctx.lineWidth = 6; ctx.strokeStyle = WHITE; ctx.stroke(panel);
  fs(ctx, RR(13, 13, 230, 334, 15), null, 3);
  fs(ctx, RR(21, 21, 214, 318, 11), null, 3);
  ctx.save(); ctx.translate(5, 5); ctx.fillStyle = INK; ctx.fill(E(128, 180, 66, 76)); ctx.restore();
  fs(ctx, E(128, 180, 66, 76), WHITE, 5);
  ctx.setLineDash([2, 8]); ctx.lineWidth = 3; ctx.strokeStyle = PINK; ctx.stroke(E(128, 180, 57, 67)); ctx.setLineDash([]);
  stamped(ctx, c => { c.translate(128, 184); c.scale(.92, .92); pigHead(c, {}); }, 4, 3);
  ctx.restore();
}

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

function cockroach(c) {
  const C = "#e8772e", D = "#b8521c";
  hose(c, "M-10 -170Q-16 -202 -40 -208Q-60 -206 -52 -190", D, 4.5);
  hose(c, "M10 -170Q16 -202 40 -208Q60 -206 52 -190", D, 4.5);
  leg(c, -16, -44, -20, -22, -26, -8, C);
  leg(c, 16, -44, 20, -22, 26, -8, C);
  arm(c, -36, -72, -64, -66, -66, -44, C, 8, .8);
  arm(c, 36, -72, 64, -66, 66, -44, C, 8, .8);
  fs(c, E(0, -86, 44, 54), C);
  fs(c, "M0 -138Q-38 -126 -40 -80Q-36 -48 -4 -34Z", "#f3934c", 0);
  line(c, "M0 -136V-34", 3.5);
  c.fillStyle = "rgba(255,255,255,.6)"; c.fill(E(-22, -110, 6, 15, .5));
  arm(c, -40, -106, -72, -114, -74, -150, C, 9);
  arm(c, 40, -106, 70, -100, 84, -120, C, 9);
  fs(c, E(0, -150, 34, 30), C);
  eye(c, -13, -156); eye(c, 13, -156);
  cheek(c, -25, -136); cheek(c, 25, -136);
  mouth(c, 0, -136, 10, 7);
}

function mosquito(c) {
  const C = "#8a6fd6", L = "#b9a6f2";
  c.globalAlpha = .92;
  fs(c, E(-42, -132, 20, 44, -.75), "#e3f6ff", 3.5);
  fs(c, E(42, -132, 20, 44, .75), "#e3f6ff", 3.5);
  c.globalAlpha = 1;
  line(c, "M-48 -118L-34 -146M48 -118L34 -146", 2.2, "#9cc8dc");
  for (const [x0, cx, x1, y1] of [[-12, -30, -38, -16], [-5, -12, -16, -8], [5, 12, 16, -8], [12, 30, 38, -16]]) {
    hose(c, `M${x0} -64Q${cx} -40 ${x1} ${y1}`, C, 5, 2.5);
    fs(c, E(x1 + (x1 < 0 ? -3 : 3), y1 + 2, 8, 5), SHOE, 3);
  }
  const ab = E(0, -84, 22, 34);
  fs(c, ab, C, 0);
  c.save(); c.clip(ab); line(c, "M-30 -96H30M-30 -80H30M-30 -64H30", 6, L); c.restore();
  fs(c, ab, null, 4.5);
  hose(c, "M-8 -178Q-14 -196 -24 -200", C, 3.5, 2.5); hose(c, "M8 -178Q14 -196 24 -200", C, 3.5, 2.5);
  fs(c, E(-26, -201, 5), GOLD, 3); fs(c, E(26, -201, 5), GOLD, 3);
  arm(c, -30, -128, -62, -124, -70, -156, C, 7);
  fs(c, E(0, -150, 38, 34), C);
  eye(c, -15, -158, 1.05, 1.5, 2); eye(c, 13, -160, 1.05, 1.5, 2);
  cheek(c, -28, -138); cheek(c, 28, -142, 6);
  hose(c, "M8 -134L52 -122L60 -88", "#fff", 9);
  c.setLineDash([7, 8]); c.strokeStyle = RED; c.lineWidth = 9; c.stroke(P("M8 -134L52 -122L60 -88")); c.setLineDash([]);
  arm(c, 24, -118, 36, -104, 50, -116, C, 7);
}

function fly(c) {
  const C = "#1fb0ad", L = "#86e0da";
  fs(c, E(-48, -118, 24, 46, -.95), "#e9fbff", 3.5);
  fs(c, E(48, -118, 24, 46, .95), "#e9fbff", 3.5);
  line(c, "M-34 -112L-70 -128M34 -112L70 -128", 2.2, "#9cc8dc");
  leg(c, -18, -44, -22, -22, -26, -8, C);
  leg(c, 18, -44, 22, -22, 26, -8, C);
  arm(c, -40, -76, -64, -70, -68, -50, C, 7, .75);
  arm(c, 40, -76, 64, -70, 68, -50, C, 7, .75);
  fs(c, E(0, -86, 46, 48), C);
  fs(c, E(0, -76, 28, 30), L, 3);
  hose(c, "M-10 -176Q-16 -196 -28 -198", C, 3.5, 2.5); hose(c, "M10 -176Q16 -196 28 -198", C, 3.5, 2.5);
  fs(c, E(-29, -199, 5), INK, 0); fs(c, E(29, -199, 5), INK, 0);
  arm(c, -42, -102, -74, -112, -78, -144, C, 9);
  arm(c, 42, -102, 70, -98, 82, -124, C, 9);
  fs(c, E(0, -150, 42, 32), C);
  fs(c, "M-42 -162H42V-150H-42Z", "#8a5a2b", 3);
  fs(c, RR(-7, -162, 14, 7, 3), "#d9dde6", 3);
  for (const x of [-20, 20]) {
    fs(c, E(x, -157, 22), "#d9dde6", 4);
    fs(c, E(x, -157, 15.5), "#c9f6ff", 3);
    const px = x + 2, py = -155;
    c.fillStyle = INK; c.fill(E(px, py, 7, 10));
    c.fillStyle = "#fff"; c.beginPath(); c.moveTo(px, py); c.ellipse(px, py, 7.6, 10.6, 0, -1.3, -.35); c.closePath(); c.fill();
    c.fillStyle = "rgba(255,255,255,.8)"; c.fill(E(x - 8, -164, 3, 5, .6));
  }
  cheek(c, -32, -134); cheek(c, 32, -134);
  mouth(c, 0, -134, 12, 8);
}

function lice(c) {
  const C = "#d2c03c", D = "#9c8c1e";
  leg(c, -20, -34, -24, -18, -30, -8, C);
  leg(c, 20, -34, 24, -18, 30, -8, C);
  arm(c, -44, -60, -70, -54, -72, -32, C, 8, .8);
  arm(c, 44, -60, 70, -54, 72, -32, C, 8, .8);
  fs(c, E(0, -70, 50, 42), C);
  line(c, "M-42 -86Q0 -74 42 -86M-48 -66Q0 -52 48 -66M-40 -46Q0 -34 40 -46", 3, D);
  hose(c, "M-10 -152Q-16 -170 -28 -174", D, 4, 2.5); hose(c, "M10 -152Q16 -170 28 -174", D, 4, 2.5);
  fs(c, E(-29, -175, 4.5), D, 2.5); fs(c, E(29, -175, 4.5), D, 2.5);
  c.save(); c.translate(-56, -170); c.rotate(-.35);
  fs(c, "M-30 -6H30V5H-30Z", PINK, 3.5);
  line(c, "M-24 5V17M-16 5V17M-8 5V17M0 5V17M8 5V17M16 5V17M24 5V17", 4.5);
  line(c, "M-24 5V15M-16 5V15M-8 5V15M0 5V15M8 5V15M16 5V15M24 5V15", 2, PINK);
  c.restore();
  arm(c, -40, -88, -66, -112, -56, -158, C, 8);
  arm(c, 40, -88, 66, -96, 74, -126, C, 8);
  fs(c, E(0, -128, 38, 30), C);
  eye(c, -14, -132, 1, 2.5, 2); eye(c, 14, -132, 1, 2.5, 2);
  line(c, "M-24 -150L-6 -146M24 -150L6 -146", 3.5);
  cheek(c, -27, -114); cheek(c, 27, -114);
  mouth(c, 2, -114, 11, 6);
  fs(c, "M-2 -114H6V-108H-2Z", "#fff", 2);
}

function rat(c) {
  const C = "#9c6a42", L = "#dcae7e", PK = "#ff9fbf";
  hose(c, "M-24 -48Q-74 -30 -78 -72Q-80 -106 -52 -102Q-36 -98 -46 -84", PK, 6);
  leg(c, -16, -40, -20, -20, -26, -8, C);
  leg(c, 16, -40, 20, -20, 26, -8, C);
  fs(c, E(0, -82, 38, 46), C);
  fs(c, E(0, -74, 24, 32), L, 3);
  arm(c, -34, -104, -66, -104, -72, -138, C, 9);
  arm(c, 34, -104, 62, -90, 46, -66, C, 9);
  both(c, () => { fs(c, E(-36, -172, 22), C); fs(c, E(-36, -172, 13), PK, 0); });
  fs(c, E(0, -142, 38, 34), C);
  fs(c, E(0, -122, 24, 16), L, 3.5);
  line(c, "M-14 -118Q0 -112 14 -118", 3);
  fs(c, RR(-7.5, -117, 7.5, 11, 2), "#fff", 2.5);
  fs(c, RR(0, -117, 7.5, 11, 2), "#fff", 2.5);
  fs(c, E(0, -133, 8, 6), PK, 3);
  both(c, () => line(c, "M-18 -126L-40 -132M-18 -122L-42 -120M-18 -118L-38 -110", 2.5));
  eye(c, -14, -154, .95); eye(c, 14, -154, .95);
  cheek(c, -28, -134, 6); cheek(c, 28, -134, 6);
}

function claw(c, x, y, r, col) {
  c.save(); c.translate(x, y); c.rotate(r);
  fs(c, "M-15 12C-28 -2 -24 -30 -7 -38C-3 -30 -6 -18 0 -12C6 -18 6 -28 4 -36C21 -30 26 -4 15 12Z", col);
  c.restore();
}
function scorpion(c) {
  const C = "#e4dcc0", D = "#bfae80";
  fs(c, "M44 -194Q30 -206 22 -192Q20 -180 30 -172Q28 -186 38 -186Z", "#e0503a", 3.5);
  for (const [x, y, r] of [[46, -192, 10], [70, -172, 11], [80, -140, 12], [76, -106, 13], [58, -78, 14], [32, -58, 15]]) fs(c, E(x, y, r), C, 4);
  for (const s of [-1, 1]) for (const [y, dx] of [[-70, 54], [-56, 58]]) hose(c, `M${s * 30} ${y}Q${s * dx} ${y + 6} ${s * (dx + 6)} ${y + 32}`, C, 5, 2.5);
  leg(c, -16, -44, -20, -22, -26, -8, C);
  leg(c, 16, -44, 20, -22, 26, -8, C);
  fs(c, E(0, -82, 40, 46), C);
  line(c, "M-34 -96Q0 -86 34 -96M-38 -76Q0 -64 38 -76M-32 -56Q0 -46 32 -56", 3, D);
  hose(c, "M-32 -104Q-64 -104 -72 -128", C, 9);
  hose(c, "M32 -104Q60 -112 66 -138", C, 9);
  claw(c, -74, -134, -.25, C);
  claw(c, 66, -144, .2, C);
  fs(c, E(0, -136, 32, 28), C);
  eye(c, -12, -142, .95); eye(c, 12, -142, .95);
  cheek(c, -24, -124, 6); cheek(c, 24, -124, 6);
  mouth(c, 0, -124, 9, 6);
}

function spider(c) {
  const C = "#3b3a46";
  line(c, "M0 -250V-150", 3);
  const arms = [[-34, -132, -72, -172, -84, -200], [-42, -120, -92, -134, -104, -158], [-42, -102, -92, -98, -104, -76], [-32, -86, -66, -62, -76, -36]];
  for (const [x0, y0, cx, cy, x1, y1] of arms) {
    arm(c, x0, y0, cx, cy, x1, y1, C, 7, .82);
    arm(c, -x0, y0, -cx, cy, -x1, y1, C, 7, .82);
  }
  fs(c, E(0, -112, 48, 44), C);
  line(c, "M-6 -155Q-4 -166 2 -170M2 -156Q6 -166 12 -166", 3.5);
  c.fillStyle = "rgba(255,255,255,.22)"; c.fill(E(-24, -136, 10, 6, -.6));
  for (const [x, y] of [[-30, -134], [-11, -143], [11, -143], [30, -134]]) {
    fs(c, E(x, y, 4.6, 5.6), "#fff", 2.5);
    c.fillStyle = INK; c.fill(E(x + .6, y + 1, 2.2, 3));
  }
  eye(c, -16, -110, 1.15); eye(c, 16, -110, 1.15);
  cheek(c, -33, -92); cheek(c, 33, -92);
  mouth(c, 0, -90, 11, 7);
  fs(c, "M-8 -90L-5 -83L-2 -90Z", "#fff", 1.8); fs(c, "M2 -90L5 -83L8 -90Z", "#fff", 1.8);
}

function stinkbug(c) {
  const C = "#62c04a", D = "#3f8f2e", G = "#dcef86";
  puff(c, [[-66, -50, 18], [-82, -70, 15], [-56, -78, 16], [-90, -46, 13], [-74, -30, 12]], G);
  puff(c, [[70, -64, 15], [86, -80, 12], [60, -86, 12], [84, -54, 10]], G);
  line(c, "M-80 -100Q-86 -110 -80 -118Q-74 -126 -80 -134M-60 -104Q-66 -114 -60 -122M82 -104Q76 -114 82 -122Q88 -130 82 -138", 3.5, D);
  leg(c, -16, -40, -20, -20, -26, -8, C);
  leg(c, 16, -40, 20, -20, 26, -8, C);
  hose(c, "M-10 -170Q-18 -188 -32 -190", D, 4, 2.5); hose(c, "M10 -170Q18 -188 32 -190", D, 4, 2.5);
  fs(c, E(-33, -190, 4.5), D, 2.5); fs(c, E(33, -190, 4.5), D, 2.5);
  fs(c, "M-48 -124L48 -124Q56 -92 40 -60Q24 -30 0 -24Q-24 -30 -40 -60Q-56 -92 -48 -124Z", C);
  fs(c, "M-24 -124L24 -124Q14 -86 0 -66Q-14 -86 -24 -124Z", D, 3);
  c.fillStyle = GOLD; for (const [x, y] of [[-30, -100], [30, -100], [-24, -66], [24, -66]]) c.fill(E(x, y, 4.5));
  arm(c, -42, -108, -74, -114, -78, -146, C, 9);
  fs(c, E(0, -148, 34, 28), C);
  eye(c, -12, -154, 1, 4, 2); eye(c, 14, -154, 1, 4, 2);
  cheek(c, -24, -134, 8); cheek(c, 26, -134, 8);
  arm(c, 42, -108, 58, -126, 14, -132, C, 9);
}

function joker(c) {
  const C = "#1a1620", M = "#4f3d78", Y = "#ffe600";
  arm(c, -56, -92, -92, -100, -96, -136, C, 9, 1, M);
  arm(c, 56, -92, 92, -84, 98, -112, C, 9, 1, M);
  fs(c, "M-70 0Q-82 -64 -66 -112Q-48 -170 0 -172Q48 -170 66 -112Q82 -64 70 0Q56 -14 44 0Q32 -14 18 0Q4 -14 -10 0Q-24 -14 -36 0Q-50 -14 -70 0Z", C);
  for (const s of [-1, 1]) {
    c.save(); c.scale(s, 1);
    c.fillStyle = "rgba(255,230,0,.16)"; c.fill(E(-23, -114, 26, 19, .25));
    c.fillStyle = "rgba(255,230,0,.3)"; c.fill(E(-23, -114, 18, 13, .25));
    c.fillStyle = Y; c.fill(P("M-38 -120Q-24 -134 -8 -110Q-24 -102 -38 -120Z"));
    c.fillStyle = C; c.fill(E(-20, -115, 2.6, 6));
    c.restore();
  }
  c.fillStyle = "rgba(255,230,0,.85)"; c.fill(P("M-30 -80Q0 -50 30 -80Q0 -66 -30 -80Z"));
  crown(c, 0, -182, 1.15, -.12);
  hose(c, "M-30 -224L26 -176M26 -224L-30 -176", RED, 7);
}

const PESTS = {
  cockroach: { name: "COCKROACH", col: "#e8772e", bg: "#ffeaa8", dot: "#ffd766", sc: 1.04, crown: [0, -176, .9], art: cockroach },
  mosquito: { name: "MOSQUITO", col: "#8a6fd6", bg: "#dcf7c4", dot: "#bdec8e", sc: 1.06, crown: [-2, -180, .9], art: mosquito },
  fly: { name: "FLY", col: "#1fb0ad", bg: "#ffd9e8", dot: "#ffb8d2", sc: 1.06, crown: [0, -178, .95], art: fly },
  lice: { name: "LICE", col: "#d2c03c", bg: "#d3e2ff", dot: "#aec6ff", sc: 1.14, crown: [6, -154, .85], art: lice },
  rat: { name: "RAT", col: "#9c6a42", bg: "#cdf3ec", dot: "#9fe4d8", sc: 1.1, crown: [0, -172, .85], art: rat },
  scorpion: { name: "SCORPION", col: "#e4dcc0", bg: "#ffb27a", dot: "#ff9a55", sc: 1.08, crown: [-6, -160, .8], art: scorpion },
  spider: { name: "SPIDER", col: "#3b3a46", bg: "#ffe36b", dot: "#ffcf2e", sc: .9, crown: [0, -150, .9], art: spider, hang: true },
  stinkbug: { name: "STINKBUG", col: "#62c04a", bg: "#eadbff", dot: "#d2b9ff", sc: 1.06, crown: [0, -172, .85], art: stinkbug },
  joker: { name: "SHADOW JOKER", sub: "any pest but Royal", col: "#1a1620", text: "#ffe600", bg: "#5b3fa0", dot: "#6b4fb4", sc: .92, art: joker, special: true },
  blank: { name: "NOTHING", sub: "always wrong", col: WHITE, text: INK, bg: PAPER, dot: "#f6e6c2", special: true },
};

export function drawPestCard(ctx, info = {}) {
  const k = PESTS[info.k] ? info.k : "blank", p = PESTS[k];
  const royal = !!info.royal && !p.special;
  begin(ctx);
  fs(ctx, RR(5, 5, 246, 350, 20), royal ? GOLD : WHITE, 5);
  if (royal) {
    ctx.setLineDash([2, 7]); ctx.lineWidth = 3.5; ctx.strokeStyle = GOLD_D; ctx.stroke(RR(10.5, 10.5, 235, 339, 15)); ctx.setLineDash([]);
  }
  const panel = RR(17, 17, 222, 326, 13);
  ctx.save(); ctx.clip(panel);
  ctx.fillStyle = p.bg; ctx.fillRect(0, 0, W, H);
  if (royal) rays(ctx, 128, 150, 18, "rgba(255,255,255,.45)");
  dots(ctx, p.dot, 18, 3.4);
  if (p.art) {
    const gy = 258;
    if (!p.hang) { ctx.fillStyle = "rgba(29,24,56,.22)"; ctx.fill(E(128, gy, 56 * p.sc, 9)); }
    stamped(ctx, c => {
      c.translate(128, gy); c.scale(p.sc, p.sc);
      p.art(c);
      if (royal) crown(c, ...p.crown);
    });
  } else {
    ctx.save();
    ctx.setLineDash([1, 11]); ctx.lineWidth = 5; ctx.strokeStyle = "rgba(29,24,56,.3)";
    ctx.stroke(RR(40, 40, 176, 210, 18));
    ctx.stroke(E(128, 168, 46, 52)); ctx.stroke(E(128, 98, 26, 22));
    ctx.stroke(P("M116 78Q108 58 92 56M140 78Q148 58 164 56"));
    ctx.restore();
    stamp(ctx, "?", 128, 160, 64, "rgba(29,24,56,.16)", { sh: 0 });
  }
  ctx.restore();
  fs(ctx, panel, null, 4);

  const plate = RR(26, 266, 204, 66, 11);
  ctx.save(); ctx.translate(4, 4); ctx.fillStyle = INK; ctx.fill(plate); ctx.restore();
  fs(ctx, plate, p.col, 4);
  const tx = p.text || "#fff", stroke = p.text ? 0 : 6;
  if (royal) {
    stamp(ctx, "ROYAL", 128, 284, 15, GOLD, { stroke: 4.5, sh: 2, ls: 3 });
    stamp(ctx, p.name, 128, 311, 25, tx, { maxW: 186, stroke });
  } else if (p.sub) {
    stamp(ctx, p.name, 128, 291, 22, tx, { maxW: 188, stroke, sh: p.text === INK ? 0 : 2 });
    stamp(ctx, p.sub, 128, 316, 14, tx, { font: BODY, weight: 900, sh: 0, ls: .5, maxW: 188 });
  } else {
    stamp(ctx, p.name, 128, 299, 28, tx, { maxW: 186, stroke });
  }
  ctx.restore();
}

function cup(c, x, y, s, r, fill, lw = 0, band) {
  c.save(); c.translate(x, y); c.rotate(r); c.scale(s, s);
  fs(c, "M-15 -20Q0 -24 15 -20L22 16H-22Z", fill, lw);
  if (band) fs(c, "M-18.5 -2H18.5L20 6H-20Z", band, lw ? lw * .8 : 0);
  fs(c, RR(-25, 14, 50, 9, 4), fill, lw);
  c.restore();
}
function bugIcon(c, x, y, s, r, fill) {
  c.save(); c.translate(x, y); c.rotate(r); c.scale(s, s);
  c.strokeStyle = fill; c.lineWidth = 3; c.stroke(P("M-6 -12L-10 -20M6 -12L10 -20M-9 -2L-17 -6M9 -2L17 -6M-9 5L-17 9M9 5L17 9"));
  c.fillStyle = fill; c.fill(E(0, 2, 10, 11)); c.fill(E(0, -10, 7, 6));
  c.fillStyle = "#fff"; c.fill(E(-2.6, -10, 1.8, 2.4)); c.fill(E(2.6, -10, 1.8, 2.4));
  c.restore();
}

export function drawPestBack(ctx) {
  begin(ctx);
  fs(ctx, RR(5, 5, 246, 350, 20), "#262f6e", 5);
  const panel = RR(17, 17, 222, 326, 13);
  ctx.save(); ctx.clip(panel);
  ctx.fillStyle = "#1f2760"; ctx.fillRect(0, 0, W, H);
  let i = 0;
  for (let y = 26, row = 0; y < H; y += 40, row++)
    for (let x = row % 2 ? 42 : 20; x < W; x += 44, i++) {
      const r = ((i * 37) % 7 - 3) * .1;
      if ((i + row) % 2) cup(ctx, x, y, .62, r, "rgba(255,79,160,.6)");
      else bugIcon(ctx, x, y, .85, r * 2, "rgba(63,214,255,.5)");
    }
  ctx.restore();
  ctx.lineWidth = 4; ctx.strokeStyle = GOLD; ctx.stroke(RR(17, 17, 222, 326, 13));
  ctx.setLineDash([2, 8]); ctx.lineWidth = 3; ctx.strokeStyle = PINK; ctx.stroke(RR(25, 25, 206, 310, 9)); ctx.setLineDash([]);
  ctx.save(); ctx.translate(5, 5); ctx.fillStyle = INK; ctx.fill(E(128, 172, 70)); ctx.restore();
  fs(ctx, E(128, 172, 70), GOLD, 5);
  ctx.save(); ctx.clip(E(128, 172, 68)); rays(ctx, 128, 172, 16, "rgba(255,255,255,.35)"); ctx.restore();
  stamped(ctx, c => {
    c.translate(128, 172);
    c.save(); c.translate(40, 34); c.rotate(.3);
    fs(c, E(0, 0, 16, 14), "#62c04a"); eye(c, -6, -3, .6); eye(c, 6, -3, .6);
    c.restore();
    cup(c, -6, 0, 1.75, -.14, PINK, 4, WHITE);
  }, 5, 4);
  const rib = RR(46, 254, 164, 34, 9);
  ctx.save(); ctx.translate(4, 4); ctx.fillStyle = INK; ctx.fill(rib); ctx.restore();
  fs(ctx, rib, PINK, 4);
  stamp(ctx, "PEST POKER", 128, 272, 15, "#fff", { stroke: 4, sh: 2, maxW: 150 });
  ctx.restore();
}

/* ---------- pig deck ---------- */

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

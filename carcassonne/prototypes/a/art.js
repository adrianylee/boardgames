// Ink Atlas art: hand-wobbled ink and watercolour tiles, figures, dragon, fairy, compass.
import { TILES } from '../../core/tiles.js';
import { tileShapes } from '../../core/shapes.js';

export const ART = 192;
export const INK = '#3b2a1a';
const S = ART;
const cache = new Map();

const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const mulberry = a => () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const px = p => [p[0] * S, p[1] * S];
const onB = p => p[0] < 0.6 || p[0] > S - 0.6 || p[1] < 0.6 || p[1] > S - 0.6;
const sameBorder = (a, b) => (a[0] < 0.6 && b[0] < 0.6) || (a[0] > S - 0.6 && b[0] > S - 0.6) || (a[1] < 0.6 && b[1] < 0.6) || (a[1] > S - 0.6 && b[1] > S - 0.6);

function jit(pts, rnd, amp, closed = false) {
  const src = closed ? [...pts, pts[0]] : pts;
  const out = [];
  for (let i = 0; i < src.length; i++) {
    out.push(src[i]);
    if (i < src.length - 1) {
      const [x0, y0] = src[i], [x1, y1] = src[i + 1];
      const n = Math.floor(Math.hypot(x1 - x0, y1 - y0) / 12);
      for (let k = 1; k <= n; k++) { const t = k / (n + 1); out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]); }
    }
  }
  if (closed) out.pop();
  return out.map(p => (onB(p) ? p : [p[0] + (rnd() - 0.5) * amp, p[1] + (rnd() - 0.5) * amp]));
}

function smooth(g, pts) {
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  const l = pts[pts.length - 1];
  g.lineTo(l[0], l[1]);
}

function inPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function pointAlong(run, f) {
  let total = 0;
  const seg = [];
  for (let i = 1; i < run.length; i++) { const l = Math.hypot(run[i][0] - run[i - 1][0], run[i][1] - run[i - 1][1]); seg.push(l); total += l; }
  let d = total * f;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) { const t = seg[i] ? d / seg[i] : 0; return [run[i][0] + (run[i + 1][0] - run[i][0]) * t, run[i][1] + (run[i + 1][1] - run[i][1]) * t]; }
    d -= seg[i];
  }
  return run[0];
}

function tower(g, x, y) {
  g.fillStyle = '#f1ead8'; g.strokeStyle = INK; g.lineWidth = 1.2;
  g.fillRect(x - 6, y - 7, 12, 14); g.strokeRect(x - 6, y - 7, 12, 14);
  g.fillStyle = '#e2412c';
  g.beginPath(); g.moveTo(x - 7.5, y - 7); g.lineTo(x, y - 17); g.lineTo(x + 7.5, y - 7); g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = INK; g.beginPath(); g.moveTo(x, y - 17); g.lineTo(x, y - 22); g.stroke();
  g.fillStyle = '#ffd23a'; g.beginPath(); g.moveTo(x, y - 22); g.lineTo(x + 5, y - 20.5); g.lineTo(x, y - 19); g.closePath(); g.fill();
  g.fillStyle = INK; g.fillRect(x - 1.2, y + 0.5, 2.4, 6.5);
}

const ROOFS = ['#e2412c', '#f07a26', '#d6332f', '#2f6fd0', '#e85a3a', '#c9402c'];
const WALLS = ['#fff6dc', '#ffe9b8', '#fde2c0', '#fff0cf'];

function house(g, x, y, k, rnd) {
  g.save(); g.translate(x, y); g.scale(k, k);
  g.strokeStyle = INK; g.lineWidth = 1;
  const wide = rnd() < 0.35, w = wide ? 7.5 : 5.5, tall = rnd() < 0.2;
  g.fillStyle = WALLS[Math.floor(rnd() * WALLS.length)];
  g.fillRect(-w, -2, w * 2, tall ? 10 : 7.5); g.strokeRect(-w, -2, w * 2, tall ? 10 : 7.5);
  g.fillStyle = INK; g.fillRect(-1.1, tall ? 3.5 : 1.8, 2.2, tall ? 4.5 : 3.7);
  if (wide) { g.fillStyle = '#5a86c9'; g.fillRect(-w + 2, 0.5, 2.2, 2.2); g.fillRect(w - 4.2, 0.5, 2.2, 2.2); }
  g.fillStyle = ROOFS[Math.floor(rnd() * ROOFS.length)];
  g.beginPath(); g.moveTo(-w - 1.6, -2); g.lineTo(0, tall ? -11 : -8.5); g.lineTo(w + 1.6, -2); g.closePath(); g.fill(); g.stroke();
  g.restore();
}

// Big heraldic shield: azure field, gold chevron, white rim.
function shield(g, x, y, k = 1) {
  g.save(); g.translate(x, y); g.scale(k, k);
  const outline = () => { g.beginPath(); g.moveTo(-9, -11); g.lineTo(9, -11); g.lineTo(9, 1); g.quadraticCurveTo(9, 11, 0, 15); g.quadraticCurveTo(-9, 11, -9, 1); g.closePath(); };
  g.fillStyle = 'rgba(40,25,10,.35)'; g.save(); g.translate(1.6, 1.8); outline(); g.fill(); g.restore();
  outline(); g.fillStyle = '#fffbe9'; g.fill();
  g.save(); g.translate(0, 0.6); g.scale(0.82, 0.86); outline(); g.restore();
  g.fillStyle = '#1f5fd1'; g.fill();
  g.save(); g.clip();
  g.fillStyle = '#ffd23a'; g.beginPath(); g.moveTo(-10, 6); g.lineTo(0, -3); g.lineTo(10, 6); g.lineTo(10, 11); g.lineTo(0, 2); g.lineTo(-10, 11); g.closePath(); g.fill();
  g.strokeStyle = INK; g.lineWidth = 0.7; g.stroke();
  g.fillStyle = '#ffd23a'; g.beginPath(); g.arc(0, -6.3, 2.2, 0, 7); g.fill(); g.stroke();
  g.restore();
  outline(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke();
  g.restore();
}

function cathedral(g, x, y) {
  g.save(); g.translate(x, y); g.scale(1.7, 1.7);
  g.fillStyle = 'rgba(40,25,10,.3)'; g.beginPath(); g.ellipse(2, 12, 15, 4, 0, 0, 7); g.fill();
  g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 1;
  g.fillRect(-9, -2, 18, 13); g.strokeRect(-9, -2, 18, 13);
  g.fillRect(-4, -12, 8, 10); g.strokeRect(-4, -12, 8, 10);
  g.fillStyle = '#5a86c9'; g.beginPath(); g.arc(0, -6, 1.8, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#2f6fd0'; g.beginPath(); g.moveTo(-5.5, -12); g.lineTo(0, -20); g.lineTo(5.5, -12); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(0, -20); g.lineTo(0, -26); g.moveTo(-2.5, -24); g.lineTo(2.5, -24); g.stroke();
  g.fillStyle = INK; g.beginPath(); g.arc(0, 11, 3.2, Math.PI, 0); g.fill();
  g.restore();
}

const GOOD_BG = { chicken: '#bfe3ff', grain: '#ffd23a', cloth: '#f26a5a' };
function goodIcon(g, kind, x, y) {
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(40,25,10,.35)'; g.beginPath(); g.arc(1.5, 2, 13, 0, 7); g.fill();
  g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 1.4;
  g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill(); g.stroke();
  g.fillStyle = GOOD_BG[kind]; g.beginPath(); g.arc(0, 0, 10.5, 0, 7); g.fill();
  g.scale(1.25, 1.25);
  g.fillStyle = INK; g.lineWidth = 1.1;
  if (kind === 'chicken') {
    g.fillStyle = '#ffffff'; g.lineWidth = 0.9;
    g.beginPath(); g.ellipse(-1, 1.5, 4.6, 3.6, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.arc(3, -2.5, 2.3, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#e2412c'; g.beginPath(); g.arc(2.6, -5, 1.2, 0, 7); g.fill();
    g.fillStyle = '#ff9a1a'; g.beginPath(); g.moveTo(5, -3); g.lineTo(7.4, -2); g.lineTo(5, -1); g.fill();
    g.fillStyle = INK; g.beginPath(); g.arc(3.6, -2.8, 0.5, 0, 7); g.fill();
  } else if (kind === 'grain') {
    g.beginPath(); g.moveTo(0, 6); g.lineTo(0, -5); g.stroke();
    for (const [dx, dy] of [[0, -4], [-3, -1], [3, -1], [-3, 2], [3, 2]]) { g.beginPath(); g.ellipse(dx, dy, 1.4, 2.3, dx * 0.2, 0, 7); g.fill(); }
  } else {
    g.fillStyle = '#7b5aa3'; g.fillRect(-5.5, -3.5, 11, 7); g.strokeRect(-5.5, -3.5, 11, 7);
    g.beginPath(); g.ellipse(5.5, 0, 1.8, 3.5, 0, 0, 7); g.fill(); g.stroke();
  }
  g.restore();
}

const segD = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

// A cluster of houses around a road's dead end, so roads finish at a village.
function hamlet(g, at, lines, rnd) {
  const cx = at[0] * S, cy = at[1] * S;
  const clear = p => lines.every(l => l.every((q, n) => n === 0 || segD(p, px(l[n - 1]), px(q)) > 13));
  const spots = [];
  for (const r of [15, 26]) for (let a = 0; a < 12; a++) {
    const t = (a / 12) * Math.PI * 2 + r * 0.1, p = [cx + Math.cos(t) * r, cy + Math.sin(t) * r * 0.85];
    if (p[0] < 10 || p[0] > S - 10 || p[1] < 12 || p[1] > S - 8 || !clear(p)) continue;
    if (spots.every(s => Math.hypot(s[0] - p[0], s[1] - p[1]) > 15)) spots.push(p);
  }
  g.fillStyle = 'rgba(214,168,92,.55)'; g.beginPath(); g.ellipse(cx, cy, 30, 25, 0, 0, 7); g.fill();
  spots.slice(0, 6).sort((a, b) => a[1] - b[1]).forEach(([x, y]) => house(g, x, y, 1.05, rnd));
  g.fillStyle = '#fff2cf'; g.strokeStyle = INK; g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, 5.5, 0, 7); g.fill(); g.stroke();
}

function tree(g, x, y, r) {
  g.strokeStyle = INK; g.lineWidth = 1.1;
  g.beginPath(); g.moveTo(x, y + r * 0.8); g.lineTo(x, y + r * 1.9); g.stroke();
  g.fillStyle = '#2f9e3c'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,220,.35)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.4, 0, 7); g.fill();
}

// Inn by a pond, as on the expansion's tiles: half-timbered house, hanging sign, water.
function innIcon(g, x, y) {
  g.save(); g.translate(x, y);
  g.strokeStyle = INK; g.lineWidth = 1.3;
  g.fillStyle = '#3fa9f0'; g.beginPath(); g.ellipse(-14, 9, 13, 8, -0.2, 0, 7); g.fill(); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1; g.beginPath(); g.arc(-17, 7, 4, Math.PI, Math.PI * 1.7); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 1.3;
  g.fillStyle = 'rgba(40,25,10,.3)'; g.beginPath(); g.ellipse(6, 13, 14, 4, 0, 0, 7); g.fill();
  g.fillStyle = '#fff6dc'; g.fillRect(-5, -3, 22, 15); g.strokeRect(-5, -3, 22, 15);
  g.strokeStyle = '#6b4a2a'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-5, 4); g.lineTo(17, 4); g.moveTo(2, -3); g.lineTo(2, 12); g.moveTo(10, -3); g.lineTo(10, 12); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 1.3;
  g.fillStyle = '#d6332f'; g.beginPath(); g.moveTo(-8, -3); g.lineTo(6, -15); g.lineTo(20, -3); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = INK; g.fillRect(4.5, 5, 3.6, 7);
  g.beginPath(); g.moveTo(17, 0); g.lineTo(24, 0); g.stroke();
  g.fillStyle = '#ffd23a'; g.fillRect(19.5, 1, 6, 5); g.strokeRect(19.5, 1, 6, 5);
  g.restore();
}

function bridge(g, x, y, horizontal) {
  g.save(); g.translate(x, y); if (!horizontal) g.rotate(Math.PI / 2);
  g.fillStyle = 'rgba(40,25,10,.35)'; g.fillRect(-21, -9, 44, 21);
  g.fillStyle = '#c9c2b2'; g.strokeStyle = INK; g.lineWidth = 1.4;
  g.fillRect(-22, -11, 44, 22); g.strokeRect(-22, -11, 44, 22);
  g.fillStyle = '#fff2cf'; g.fillRect(-22, -6, 44, 12);
  g.fillStyle = '#8f877a'; for (const sy of [-11, 7]) for (let bx = -22; bx < 22; bx += 7) { g.fillRect(bx, sy, 5, 4); g.strokeRect(bx, sy, 5, 4); }
  g.restore();
}

function portal(g, x, y, t = 0) {
  g.save(); g.translate(x, y);
  const gr = g.createRadialGradient(0, 0, 2, 0, 0, 20);
  gr.addColorStop(0, '#f4fff0'); gr.addColorStop(0.45, '#6ff2c4'); gr.addColorStop(1, '#7b3fe4');
  g.fillStyle = 'rgba(123,63,228,.25)'; g.beginPath(); g.arc(0, 0, 24, 0, 7); g.fill();
  g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 16, 19, 0, 0, 7); g.fill();
  g.strokeStyle = '#ffffff'; g.lineWidth = 1.6; g.beginPath();
  for (let a = 0; a < 11; a += 0.25) { const r = 1 + a * 1.25; a ? g.lineTo(Math.cos(a + t) * r, Math.sin(a + t) * r * 1.15) : g.moveTo(Math.cos(t), Math.sin(t)); }
  g.stroke();
  g.strokeStyle = INK; g.lineWidth = 1.4;
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; g.fillStyle = '#b8b0a0'; g.beginPath(); g.ellipse(Math.cos(a) * 18, Math.sin(a) * 21, 4.2, 3.4, a, 0, 7); g.fill(); g.stroke(); }
  g.restore();
}

function dragonCrest(g, x, y) {
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(40,25,10,.35)'; g.beginPath(); g.moveTo(1.5, -14); g.lineTo(16, 2); g.lineTo(1.5, 18); g.lineTo(-13, 2); g.closePath(); g.fill();
  g.fillStyle = '#ffd23a'; g.strokeStyle = INK; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(0, -16); g.lineTo(15, 0); g.lineTo(0, 16); g.lineTo(-15, 0); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = DRAGON[1]; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, 9); g.quadraticCurveTo(-7, 4, -6, -3); g.lineTo(-9, -10); g.lineTo(-3, -6); g.quadraticCurveTo(0, -8, 3, -6); g.lineTo(9, -10); g.lineTo(6, -3); g.quadraticCurveTo(7, 4, 0, 9); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#ffd23a'; for (const sd of [-1, 1]) { g.beginPath(); g.arc(sd * 2.6, -1, 1.3, 0, 7); g.fill(); }
  g.restore();
}

function monastery(g, x, y) {
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(60,40,20,.22)'; g.beginPath(); g.ellipse(2, 14, 24, 6, 0, 0, 7); g.fill();
  g.lineWidth = 1.4; g.strokeStyle = INK;
  g.fillStyle = '#fff6dc'; g.fillRect(-15, -4, 30, 18); g.strokeRect(-15, -4, 30, 18);
  g.fillStyle = '#ffe9b8'; g.fillRect(8, -14, 10, 28); g.strokeRect(8, -14, 10, 28);
  g.fillStyle = '#e2412c';
  g.beginPath(); g.moveTo(-18, -4); g.lineTo(-3, -19); g.lineTo(12, -4); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(6, -14); g.lineTo(13, -24); g.lineTo(20, -14); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(13, -24); g.lineTo(13, -31); g.moveTo(10, -28.5); g.lineTo(16, -28.5); g.stroke();
  g.fillStyle = INK; g.beginPath(); g.moveTo(-9, 14); g.lineTo(-9, 6); g.arc(-4.5, 6, 4.5, Math.PI, 0); g.lineTo(0, 14); g.closePath(); g.fill();
  g.restore();
}

function garden(g, x, y) {
  g.save(); g.translate(x, y);
  g.strokeStyle = INK; g.lineWidth = 1.4;
  g.fillStyle = '#86a95a'; g.beginPath(); g.arc(0, 0, 21, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#b9d083'; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill(); g.lineWidth = 1; g.stroke();
  g.fillStyle = '#7fb0cf'; g.beginPath(); g.arc(0, 0, 4.2, 0, 7); g.fill(); g.stroke();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; g.fillStyle = i % 2 ? '#d86a7a' : '#f0c84a'; g.beginPath(); g.arc(Math.cos(a) * 17, Math.sin(a) * 17, 2.4, 0, 7); g.fill(); g.lineWidth = 0.8; g.stroke(); }
  g.restore();
}

function hoard(g, x, y) {
  g.save(); g.translate(x, y);
  g.fillStyle = '#9b8f7c'; g.strokeStyle = INK; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(-34, 20); g.quadraticCurveTo(-36, -26, 0, -30); g.quadraticCurveTo(36, -26, 34, 20); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#2a1f2e'; g.beginPath(); g.moveTo(-22, 20); g.quadraticCurveTo(-22, -14, 0, -16); g.quadraticCurveTo(22, -14, 22, 20); g.closePath(); g.fill();
  g.translate(0, 8); g.scale(1.25, 1.25);
  g.strokeStyle = INK; g.lineWidth = 1.1;
  const coins = [[-9, 5, 6.5], [4, 6, 6.5], [-2, -2, 6.8], [10, -2, 5.5], [-12, -5, 5.2], [2, -10, 5.5]];
  for (const [cx, cy, r] of coins) {
    g.fillStyle = '#e3b83a'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,248,200,.7)'; g.beginPath(); g.arc(cx - r * 0.3, cy - r * 0.3, r * 0.35, 0, 7); g.fill();
  }
  g.restore();
}

function badge(g, x, y, r, draw) {
  g.save(); g.translate(x, y);
  g.fillStyle = '#f2e5c0'; g.strokeStyle = INK; g.lineWidth = 1.3;
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke();
  draw(g, r);
  g.restore();
}

const EXP_MARK = { inns: ['1', '#2f6fd0'], traders: ['2', '#d6332f'], dragon: ['3', '#d9a21b'] };

function expSeal(g, x, y, [num, col]) {
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(40,25,10,.35)'; g.beginPath(); g.arc(1.2, 1.5, 12, 0, 7); g.fill();
  g.fillStyle = col; g.strokeStyle = '#ffffff'; g.lineWidth = 2.2;
  g.beginPath(); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = i % 2 ? 10 : 12; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 1; g.stroke();
  g.fillStyle = '#ffffff'; g.font = 'bold 14px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(num, 0, 1);
  g.restore();
}

// A spot on the tile clear of cities, roads, rivers, the centre art and figure anchors.
function freeSpot(sh, r, prefer) {
  const lines = [...sh.roads, ...sh.rivers].flatMap(l => l.lines);
  const anchors = Object.values(sh.anchors);
  let best = null;
  for (let y = r + 4; y <= S - r - 4; y += 6) for (let x = r + 4; x <= S - r - 4; x += 6) {
    const u = [x / S, y / S];
    if (sh.cities.some(c => inPoly(u, c.poly))) continue;
    if (lines.some(l => l.some((q, n) => n > 0 && segD([x, y], px(l[n - 1]), px(q)) < r + 8))) continue;
    if ((sh.center || sh.hamlet) && Math.hypot(x - (sh.hamlet ? sh.hamlet[0] * S : S / 2), y - (sh.hamlet ? sh.hamlet[1] * S : S / 2)) < r + 30) continue;
    if (anchors.some(a => Math.hypot(x - a[0] * S, y - a[1] * S) < r + 12)) continue;
    const d = Math.hypot(x - prefer[0], y - prefer[1]);
    if (!best || d < best.d) best = { x, y, d };
  }
  return best && [best.x, best.y];
}

function drawTile(g, id, rot) {
  const def = TILES[id], sh = tileShapes(id, rot), rnd = mulberry(hash(id + ':' + rot));
  g.lineJoin = 'round'; g.lineCap = 'round';

  g.fillStyle = '#7fcf4a'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 14; i++) {
    const x = rnd() * S, y = rnd() * S, r = 22 + rnd() * 40, c = rnd() < 0.5 ? '70,170,60' : '200,240,110';
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${c},.35)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.strokeStyle = 'rgba(30,110,40,.6)'; g.lineWidth = 1.1;
  for (let i = 0; i < 26; i++) {
    const x = 8 + rnd() * (S - 16), y = 12 + rnd() * (S - 18);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2.2, y - 4.5); g.moveTo(x, y); g.lineTo(x + 0.4, y - 5.5); g.moveTo(x, y); g.lineTo(x + 2.4, y - 4); g.stroke();
  }
  for (let i = 0, n = 1 + (rnd() < 0.6 ? 1 : 0); i < n; i++) tree(g, 24 + rnd() * (S - 48), 24 + rnd() * (S - 60), 6 + rnd() * 2.5);

  for (const r of sh.rivers) {
    for (const line of r.lines) {
      const pts = jit(line.map(px), rnd, 1.6);
      g.beginPath(); smooth(g, pts);
      g.strokeStyle = '#1d5fa8'; g.lineWidth = S * 0.2; g.stroke();
      g.strokeStyle = '#3fa9f0'; g.lineWidth = S * 0.155; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = S * 0.04; g.stroke();
      g.strokeStyle = 'rgba(40,80,110,.55)'; g.lineWidth = 1;
      for (let k = 1; k <= 2; k++) { const [x, y] = pointAlong(pts, k / 3); g.beginPath(); g.arc(x, y, 3.2, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
      if (r.end) {
        const [ex, ey] = pts[pts.length - 1];
        g.fillStyle = '#3fa9f0'; g.strokeStyle = '#1d5fa8'; g.lineWidth = 3;
        g.beginPath(); g.ellipse(ex, ey, S * 0.13, S * 0.11, 0, 0, 7); g.fill(); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.2; g.beginPath(); g.arc(ex - 4, ey - 3, 6, Math.PI, Math.PI * 1.6); g.stroke();
      }
    }
  }

  for (const c of sh.cities) {
    const poly = jit(c.poly.map(px), rnd, 1.8, true);
    g.beginPath(); poly.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
    const gr = g.createRadialGradient(S / 2, S / 2, 5, S / 2, S / 2, S * 0.75);
    gr.addColorStop(0, '#ffd27a'); gr.addColorStop(1, '#f4a948');
    g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    g.strokeStyle = 'rgba(170,90,20,.22)'; g.lineWidth = 1;
    g.beginPath(); for (let k = -S; k < S * 2; k += 9) { g.moveTo(k, 0); g.lineTo(k + S, S); } g.stroke();
    g.restore();

    const ax = c.anchor[0] * S, ay = c.anchor[1] * S;
    const fits = (x, y, dx0, dx1, dy0, dy1) => [[dx0, dy0], [dx1, dy0], [dx0, dy1], [dx1, dy1], [0, dy0], [0, dy1]].every(([dx, dy]) => inPoly([x + dx, y + dy], poly));
    const shields = [];
    for (let k = 0; k < c.shield; k++) {
      let best = null;
      for (const z of [1.55, 1.3, 1.05]) {
        for (let y = 18; y < S - 18; y += 4) for (let x = 18; x < S - 18; x += 4) {
          if (!fits(x, y, -10 * z, 10 * z, -12 * z, 16 * z)) continue;
          const da = Math.hypot(x - ax, y - ay);
          if (da < 22 + 10 * z || shields.some(s => Math.hypot(x - s.x, y - s.y) < 30 * z)) continue;
          const cost = Math.abs(da - (30 + 10 * z));
          if (!best || cost < best.cost) best = { x, y, z, cost };
        }
        if (best) break;
      }
      if (best) shields.push(best);
    }
    const spots = [];
    for (let y = 12, row = 0; y < S - 4; y += 16, row++) for (let x = 9 + (row % 2) * 9; x < S - 4; x += 19) {
      const px0 = x + (rnd() - 0.5) * 5, py0 = y + (rnd() - 0.5) * 4;
      if (!fits(px0, py0, -9, 9, -11, 8)) continue;
      if (Math.hypot(px0 - ax, py0 - ay) < (c.cathedral ? 34 : 17)) continue;
      if (shields.some(s => Math.abs(px0 - s.x) < 13 * s.z + 6 && py0 > s.y - 15 * s.z && py0 < s.y + 22 * s.z)) continue;
      spots.push([px0, py0]);
    }
    for (const [hx, hy] of spots) house(g, hx, hy, 1 + rnd() * 0.25, rnd);

    const n = poly.length;
    const isB = i => { const a = poly[i], b = poly[(i + 1) % n]; return onB(a) && onB(b) && sameBorder(a, b); };
    let start = -1;
    for (let i = 0; i < n; i++) if (isB(i)) { start = i; break; }
    const runs = [];
    if (start >= 0) {
      let cur = null;
      for (let k = 1; k <= n; k++) {
        const i = (start + k) % n;
        if (isB(i)) { if (cur && cur.length > 1) runs.push(cur); cur = null; continue; }
        if (!cur) cur = [poly[i]];
        cur.push(poly[(i + 1) % n]);
      }
      if (cur && cur.length > 1) runs.push(cur);
    }
    for (const run of runs) {
      g.beginPath(); smooth(g, run);
      g.strokeStyle = INK; g.lineWidth = 9.6; g.stroke();
      g.strokeStyle = '#e8e2d2'; g.lineWidth = 7; g.stroke();
      g.strokeStyle = 'rgba(59,42,26,.7)'; g.lineWidth = 9.6; g.setLineDash([2.4, 3.6]); g.stroke(); g.setLineDash([]);
      g.strokeStyle = '#e8e2d2'; g.lineWidth = 4; g.beginPath(); smooth(g, run); g.stroke();
    }
    for (const run of runs) {
      const fr = run.length > 24 ? [0.1, 0.5, 0.9] : [0.14, 0.86];
      for (const f of fr) { const [tx, ty] = pointAlong(run, f); tower(g, tx, ty); }
    }

    for (const s of shields) shield(g, s.x, s.y, s.z);
    if (c.cathedral) cathedral(g, ax, ay - 2);
    const placedGoods = [];
    for (const gd of c.goods) {
      let best = null;
      for (let y = 16; y < S - 16; y += 4) for (let x = 16; x < S - 16; x += 4) {
        if (!fits(x, y, -13, 13, -13, 13) || Math.hypot(x - ax, y - ay) < 26) continue;
        if (shields.some(s => Math.hypot(x - s.x, y - s.y) < 18 + 14 * s.z) || placedGoods.some(p => Math.hypot(x - p[0], y - p[1]) < 28)) continue;
        const d = Math.hypot(x - ax, y - ay);
        if (!best || d < best.d) best = { x, y, d };
      }
      const at = best ? [best.x, best.y] : [ax + 24, ay + 10];
      placedGoods.push(at); goodIcon(g, gd, at[0], at[1]);
    }
  }

  for (const r of sh.roads) {
    for (const line of r.lines) {
      const pts = jit(line.map(px), rnd, 1.5);
      g.beginPath(); smooth(g, pts);
      g.strokeStyle = 'rgba(150,95,40,.7)'; g.lineWidth = S * 0.085; g.stroke();
      g.strokeStyle = '#fff2cf'; g.lineWidth = S * 0.058; g.stroke();
      g.strokeStyle = INK; g.lineWidth = 2.3; g.setLineDash([0.1, 6.4]); g.stroke(); g.setLineDash([]);
    }
    if (r.inn) { const at = freeSpot(sh, 18, [r.anchor[0] * S, r.anchor[1] * S]) || [r.anchor[0] * S, r.anchor[1] * S - 24]; innIcon(g, at[0] - 4, at[1]); }
  }
  const straight = f => f.sides.length === 2 && f.sides[0] === (f.sides[1] + 2) % 4;
  const under = [...sh.roads, ...sh.rivers].filter(straight);
  const over = sh.roads.filter(straight).find(r => under.some(o => o !== r && o.sides[0] % 2 !== r.sides[0] % 2));
  if (over) bridge(g, S / 2, S / 2, over.sides[0] % 2 === 1);
  if (sh.hamlet) hamlet(g, sh.hamlet, sh.roads.flatMap(r => r.lines), rnd);

  if (sh.center) (sh.center.type === 'monastery' ? monastery : garden)(g, S / 2, S / 2);
  if (def.flags.hoard) hoard(g, S / 2, S / 2);
  if (def.flags.portal) { const at = freeSpot(sh, 22, [S * 0.72, S * 0.72]) || [S * 0.8, S * 0.8]; portal(g, at[0], at[1]); }
  if (def.flags.dragon) { const at = freeSpot(sh, 16, [S * 0.8, S * 0.2]) || [S * 0.86, S * 0.86]; dragonCrest(g, at[0], at[1]); }
  if (def.flags.tunnel) badge(g, S * 0.86, S * 0.86, 12, (c) => {
    c.fillStyle = INK; c.beginPath(); c.moveTo(-6, 6); c.lineTo(-6, 0); c.arc(0, 0, 6, Math.PI, 0); c.lineTo(6, 6); c.closePath(); c.fill();
  });

  const em = EXP_MARK[def.exp];
  if (em) expSeal(g, 15, 15, em);

  g.strokeStyle = 'rgba(59,42,26,.34)'; g.lineWidth = 1.2; g.strokeRect(0.6, 0.6, S - 1.2, S - 1.2);
  g.strokeStyle = 'rgba(255,250,220,.25)'; g.lineWidth = 1; g.strokeRect(2.2, 2.2, S - 4.4, S - 4.4);
}

export function getArt(id, rot) {
  const k = id + ':' + rot;
  let c = cache.get(k);
  if (!c) { c = document.createElement('canvas'); c.width = c.height = S; drawTile(c.getContext('2d'), id, rot); cache.set(k, c); }
  return c;
}

// All figure paths are in units of s, standing on y + 0.95 s.
function meeplePath(g) {
  g.beginPath();
  g.arc(0, -0.56, 0.32, 2.19, 0.95);
  g.quadraticCurveTo(0.35, -0.26, 0.55, -0.12);
  g.quadraticCurveTo(0.98, 0.02, 0.86, 0.24);
  g.lineTo(0.5, 0.2);
  g.quadraticCurveTo(0.42, 0.32, 0.45, 0.55);
  g.quadraticCurveTo(0.55, 0.82, 0.64, 0.95);
  g.lineTo(0.17, 0.95);
  g.quadraticCurveTo(0.06, 0.58, 0, 0.55);
  g.quadraticCurveTo(-0.06, 0.58, -0.17, 0.95);
  g.lineTo(-0.64, 0.95);
  g.quadraticCurveTo(-0.55, 0.82, -0.45, 0.55);
  g.quadraticCurveTo(-0.42, 0.32, -0.5, 0.2);
  g.lineTo(-0.86, 0.24);
  g.quadraticCurveTo(-0.98, 0.02, -0.55, -0.12);
  g.quadraticCurveTo(-0.35, -0.26, -0.186, -0.3);
  g.closePath();
}

function robePath(g) {
  g.beginPath();
  g.moveTo(0, -1.12);
  g.quadraticCurveTo(0.44, -0.82, 0.38, -0.34);
  g.quadraticCurveTo(0.66, -0.22, 0.6, 0.12);
  g.quadraticCurveTo(0.62, 0.62, 0.8, 0.95);
  g.lineTo(-0.8, 0.95);
  g.quadraticCurveTo(-0.62, 0.62, -0.6, 0.12);
  g.quadraticCurveTo(-0.66, -0.22, -0.38, -0.34);
  g.quadraticCurveTo(-0.44, -0.82, 0, -1.12);
  g.closePath();
}

function shine(g, x, y, r) { g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }

// Signature colours for special pieces; none is a player colour.
const PIG = '#f4a6b8', ROBE = '#f4ecd8', STEEL = '#7d8a96', HARDHAT = '#ff8c1a', GOLD = '#e8b923';
const DRAGON = ['#5b2a9e', '#7a3fc4', '#3a1670'];

function pigShape(g, color) {
  g.fillStyle = INK;
  for (const lx of [-0.55, -0.2, 0.25, 0.55]) g.fillRect(lx - 0.09, 0.45, 0.18, 0.5);
  g.fillStyle = PIG;
  g.beginPath(); g.ellipse(0, 0.18, 0.92, 0.55, 0, 0, 7); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(-0.92, 0.05); g.bezierCurveTo(-1.25, -0.15, -1.15, 0.35, -1.0, 0.15); g.stroke();
  g.save(); g.beginPath(); g.ellipse(0, 0.18, 0.92, 0.55, 0, 0, 7); g.clip();
  g.fillStyle = color; g.fillRect(-0.45, -0.5, 0.75, 0.85); g.strokeRect(-0.45, -0.5, 0.75, 0.85);
  g.strokeStyle = '#ffffff'; g.lineWidth = 0.07; g.setLineDash([0.08, 0.08]); g.strokeRect(-0.38, -0.5, 0.61, 0.78); g.setLineDash([]);
  g.restore();
  g.fillStyle = PIG; g.strokeStyle = INK; g.lineWidth = 0.13;
  g.beginPath(); g.moveTo(0.45, -0.25); g.lineTo(0.55, -0.72); g.lineTo(0.8, -0.28); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#f7c2cf'; g.beginPath(); g.ellipse(0.98, 0.18, 0.2, 0.26, 0, 0, 7); g.fill(); g.stroke();
  g.fillStyle = INK; g.beginPath(); g.arc(0.94, 0.12, 0.04, 0, 7); g.arc(1.03, 0.24, 0.04, 0, 7); g.fill();
  g.beginPath(); g.arc(0.62, -0.02, 0.07, 0, 7); g.fill();
  shine(g, -0.3, -0.1, 0.16);
}

// Distinct silhouettes: meeple, big crowned meeple, hooded abbot, slim builder with hammer, pig.
export function drawFigure(g, kind, x, y, s, color, alpha = 1) {
  g.save(); g.globalAlpha = alpha; g.lineJoin = 'round'; g.lineCap = 'round';
  const k = kind === 'large' ? 1.42 : 1;
  g.fillStyle = 'rgba(40,25,10,.3)'; g.beginPath(); g.ellipse(x + 0.15 * s, y + 0.97 * s, 0.9 * s * k, 0.24 * s, 0, 0, 7); g.fill();
  g.translate(x, y + 0.95 * s); g.scale(s * k, s * k); g.translate(0, -0.95);
  g.strokeStyle = INK; g.lineWidth = 0.13 / k;
  if (kind === 'pig') pigShape(g, color);
  else if (kind === 'abbot') {
    robePath(g); g.fillStyle = ROBE; g.fill(); g.stroke();
    g.save(); robePath(g); g.clip();
    g.fillStyle = color; g.fillRect(-0.7, -1.2, 1.4, 0.88); g.fillRect(-0.16, -0.4, 0.32, 1.4);
    g.restore();
    robePath(g); g.stroke();
    g.fillStyle = INK; g.beginPath(); g.ellipse(0, -0.55, 0.2, 0.24, 0, 0, 7); g.fill();
    g.fillStyle = '#f7d9b5'; g.beginPath(); g.ellipse(0, -0.5, 0.13, 0.16, 0, 0, 7); g.fill();
    g.strokeStyle = '#8a5a2b'; g.lineWidth = 0.1; g.beginPath(); g.moveTo(-0.58, 0.2); g.quadraticCurveTo(0, 0.32, 0.58, 0.2); g.moveTo(0.24, 0.27); g.lineTo(0.3, 0.62); g.stroke();
    shine(g, -0.18, -0.78, 0.08);
  } else if (kind === 'builder') {
    const body = () => { g.save(); g.scale(0.72, 1.18); g.translate(0, -0.16); meeplePath(g); g.restore(); };
    body(); g.fillStyle = STEEL; g.fill();
    g.save(); body(); g.clip(); g.fillStyle = color; g.fillRect(-1, -1.5, 2, 1.62); g.restore();
    g.strokeStyle = '#6b4a2a'; g.lineWidth = 0.12; g.beginPath(); g.moveTo(-0.42, 0.14); g.lineTo(0.42, 0.14); g.stroke();
    g.strokeStyle = INK; g.lineWidth = 0.13; body(); g.stroke();
    g.fillStyle = HARDHAT; g.beginPath(); g.ellipse(0, -0.95, 0.3, 0.14, 0, Math.PI, 0); g.lineTo(0.4, -0.92); g.lineTo(-0.4, -0.92); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = '#8a5a2b'; g.lineWidth = 0.12; g.beginPath(); g.moveTo(0.62, 0.3); g.lineTo(0.95, -0.55); g.stroke();
    g.strokeStyle = INK; g.lineWidth = 0.1; g.fillStyle = '#b8c2cc';
    g.save(); g.translate(0.95, -0.55); g.rotate(0.37); g.fillRect(-0.28, -0.12, 0.56, 0.24); g.strokeRect(-0.28, -0.12, 0.56, 0.24); g.restore();
    shine(g, -0.08, -0.75, 0.08);
  } else {
    if (kind === 'large') { meeplePath(g); g.strokeStyle = GOLD; g.lineWidth = 0.3; g.stroke(); g.strokeStyle = INK; g.lineWidth = 0.1; }
    meeplePath(g); g.fillStyle = color; g.fill(); g.stroke();
    shine(g, -0.1, -0.66, 0.1);
    if (kind === 'large') {
      g.fillStyle = '#ffd23a'; g.lineWidth = 0.07;
      g.beginPath(); g.moveTo(-0.24, -0.82); g.lineTo(-0.27, -1.08); g.lineTo(-0.12, -0.96); g.lineTo(0, -1.14); g.lineTo(0.12, -0.96); g.lineTo(0.27, -1.08); g.lineTo(0.24, -0.82); g.closePath(); g.fill(); g.stroke();
      g.save(); g.scale(0.05, 0.05);
      g.fillStyle = '#fff3c4'; g.font = 'bold 9px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('2', 0, 2.6);
      g.restore();
    }
  }
  g.restore();
}

export function drawDragon(g, wx, wy, dir, t, k = 1, alpha = 1) {
  g.save(); g.translate(wx, wy); g.rotate((dir || 0) * Math.PI / 2); g.scale(k, k); g.globalAlpha = alpha; g.lineJoin = 'round'; g.lineCap = 'round';
  const N = 20, pts = [];
  for (let i = 0; i <= N; i++) { const u = i / N; pts.push({ x: Math.sin(u * Math.PI * 2.5 + t * 2.4) * (4 + 11 * u), y: -30 + 66 * u, r: 8.5 * (1 - u * 0.82) + 1.6 }); }
  g.fillStyle = 'rgba(40,25,10,.22)'; g.beginPath(); g.ellipse(2, 4, 22, 38, 0, 0, 7); g.fill();
  for (let i = N; i >= 0; i--) { const p = pts[i]; g.fillStyle = INK; g.beginPath(); g.arc(p.x, p.y, p.r + 1.5, 0, 7); g.fill(); }
  for (let i = N; i >= 0; i--) {
    const p = pts[i];
    g.fillStyle = i % 3 === 0 ? DRAGON[0] : DRAGON[1]; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,210,80,.8)'; g.beginPath(); g.ellipse(p.x, p.y + p.r * 0.1, p.r * 0.45, p.r * 0.7, 0, 0, 7); g.fill();
  }
  const w = pts[5], flap = Math.sin(t * 5) * 0.18;
  for (const sd of [-1, 1]) {
    g.save(); g.translate(w.x + sd * w.r * 0.6, w.y); g.scale(sd, 1); g.rotate(-0.35 + flap);
    g.fillStyle = DRAGON[2]; g.strokeStyle = INK; g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(0, -4); g.lineTo(26, -20); g.quadraticCurveTo(22, -8, 30, -4); g.quadraticCurveTo(20, -2, 24, 8); g.quadraticCurveTo(12, 2, 0, 8); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,170,90,.7)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(1, 0); g.lineTo(26, -18); g.moveTo(1, 2); g.lineTo(28, -4); g.moveTo(1, 4); g.lineTo(23, 7); g.stroke();
    g.restore();
  }
  g.fillStyle = '#ffb020'; g.strokeStyle = INK; g.lineWidth = 0.9;
  for (let i = 3; i < N - 1; i += 2) {
    const p = pts[i], q = pts[i + 1];
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(p.x + sd * (p.r - 1), p.y); g.lineTo(p.x + sd * (p.r + 5.5), p.y + 3); g.lineTo(q.x + sd * (q.r - 1), q.y); g.closePath(); g.fill(); g.stroke(); }
  }
  const tail = pts[N];
  g.fillStyle = '#ffb020'; g.beginPath(); g.moveTo(tail.x, tail.y); g.lineTo(tail.x - 6, tail.y + 9); g.lineTo(tail.x, tail.y + 5); g.lineTo(tail.x + 6, tail.y + 9); g.closePath(); g.fill(); g.stroke();
  const h = pts[0];
  g.fillStyle = INK; g.beginPath(); g.ellipse(h.x, h.y - 6, 10.5, 12.5, 0, 0, 7); g.fill();
  g.fillStyle = DRAGON[1]; g.beginPath(); g.ellipse(h.x, h.y - 6, 9, 11, 0, 0, 7); g.fill();
  g.fillStyle = DRAGON[0]; g.beginPath(); g.ellipse(h.x, h.y - 13, 5.2, 5.6, 0, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 1; g.stroke();
  g.fillStyle = '#e8d58a'; g.strokeStyle = INK; g.lineWidth = 1;
  for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(h.x + sd * 5.5, h.y - 4); g.lineTo(h.x + sd * 11, h.y - 12); g.lineTo(h.x + sd * 8, h.y - 1); g.closePath(); g.fill(); g.stroke(); }
  g.fillStyle = '#f2d34a'; for (const sd of [-1, 1]) { g.beginPath(); g.arc(h.x + sd * 4, h.y - 8, 2.1, 0, 7); g.fill(); g.stroke(); }
  g.fillStyle = INK; for (const sd of [-1, 1]) { g.beginPath(); g.arc(h.x + sd * 4, h.y - 8, 0.8, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(240,120,50,.85)'; g.beginPath(); g.moveTo(h.x, h.y - 18); g.quadraticCurveTo(h.x + 4, h.y - 23 - Math.sin(t * 9) * 2, h.x, h.y - 29 - Math.sin(t * 9) * 3); g.quadraticCurveTo(h.x - 4, h.y - 23, h.x, h.y - 18); g.fill();
  g.restore();
}

export function drawFairy(g, x, y, t) {
  const by = Math.sin(t * 3) * 1.6;
  g.save(); g.translate(x, y + by);
  g.scale(1.3, 1.3);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 14);
  gr.addColorStop(0, 'rgba(255,238,150,.8)'); gr.addColorStop(1, 'rgba(255,238,150,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill();
  const flap = 0.75 + Math.abs(Math.sin(t * 9)) * 0.35;
  g.strokeStyle = INK; g.lineWidth = 0.7;
  for (const sd of [-1, 1]) {
    g.save(); g.scale(sd * flap, 1);
    g.fillStyle = 'rgba(190,235,255,.85)';
    g.beginPath(); g.ellipse(5.5, -4, 5.5, 3.4, -0.5, 0, 7); g.fill(); g.stroke();
    g.fillStyle = 'rgba(230,200,255,.85)';
    g.beginPath(); g.ellipse(4.2, 2.2, 3.6, 2.3, 0.5, 0, 7); g.fill(); g.stroke();
    g.restore();
  }
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(0, -2.5); g.lineTo(3, 6); g.lineTo(-3, 6); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#f7d9b5'; g.beginPath(); g.arc(0, -4.4, 2.3, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#ffd23a'; g.beginPath(); g.arc(0, -6.4, 1.3, Math.PI, 0); g.fill();
  g.fillStyle = 'rgba(255,250,210,.95)';
  for (let i = 0; i < 4; i++) { const a = t * 2 + i * 1.57; g.beginPath(); g.arc(Math.cos(a) * 11, Math.sin(a) * 9, 1, 0, 7); g.fill(); }
  g.restore();
}

export function drawCompass(g, x, y, r) {
  g.save(); g.translate(x, y); g.lineJoin = 'round';
  g.strokeStyle = INK; g.fillStyle = INK; g.globalAlpha = 0.9;
  g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
  g.lineWidth = 0.8; g.beginPath(); g.arc(0, 0, r * 0.88, 0, 7); g.stroke();
  for (let i = 0; i < 72; i++) { const a = (i * 5 * Math.PI) / 180, l = i % 6 === 0 ? 0.12 : 0.05; g.beginPath(); g.moveTo(Math.cos(a) * r * (1 - l), Math.sin(a) * r * (1 - l)); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); }
  for (let k = 0; k < 8; k++) {
    const a = (k * 45 - 90) * Math.PI / 180, major = k % 2 === 0, len = major ? r * 1.14 : r * 0.64, w = major ? r * 0.17 : r * 0.1;
    const tx = Math.cos(a) * len, ty = Math.sin(a) * len, nx = -Math.sin(a) * w, ny = Math.cos(a) * w;
    g.fillStyle = INK; g.beginPath(); g.moveTo(tx, ty); g.lineTo(nx, ny); g.lineTo(0, 0); g.closePath(); g.fill();
    g.fillStyle = '#efe1bd'; g.beginPath(); g.moveTo(tx, ty); g.lineTo(-nx, -ny); g.lineTo(0, 0); g.closePath(); g.fill(); g.lineWidth = 0.9; g.stroke();
  }
  g.fillStyle = '#efe1bd'; g.beginPath(); g.arc(0, 0, r * 0.1, 0, 7); g.fill(); g.lineWidth = 1; g.stroke();
  g.fillStyle = INK; g.font = `italic ${Math.round(r * 0.36)}px "IM Fell English", Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('N', 0, -r * 1.34);
  g.restore();
}

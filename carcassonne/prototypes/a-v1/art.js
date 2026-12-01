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
  g.fillStyle = '#d3a967'; g.strokeStyle = INK; g.lineWidth = 1.2;
  g.fillRect(x - 5.5, y - 6, 11, 13); g.strokeRect(x - 5.5, y - 6, 11, 13);
  g.fillStyle = INK;
  g.fillRect(x - 5.5, y - 9, 3, 3.4); g.fillRect(x - 1.5, y - 9, 3, 3.4); g.fillRect(x + 2.5, y - 9, 3, 3.4);
  g.fillRect(x - 1.2, y + 1, 2.4, 6);
}

function house(g, x, y, k = 1) {
  g.save(); g.translate(x, y); g.scale(k, k);
  g.fillStyle = '#e8cf9a'; g.strokeStyle = INK; g.lineWidth = 1;
  g.fillRect(-5, -2, 10, 7); g.strokeRect(-5, -2, 10, 7);
  g.fillStyle = '#a45a3a'; g.beginPath(); g.moveTo(-6.5, -2); g.lineTo(0, -8); g.lineTo(6.5, -2); g.closePath(); g.fill(); g.stroke();
  g.restore();
}

function shield(g, x, y, k = 1) {
  g.save(); g.translate(x, y); g.scale(k, k);
  g.beginPath(); g.moveTo(-6, -7); g.lineTo(6, -7); g.lineTo(6, 1); g.quadraticCurveTo(6, 8, 0, 11); g.quadraticCurveTo(-6, 8, -6, 1); g.closePath();
  g.fillStyle = '#3f5fa8'; g.fill();
  g.save(); g.clip(); g.fillStyle = '#e9c95a'; g.beginPath(); g.moveTo(-8, -3); g.lineTo(-8, 1); g.lineTo(8, 6); g.lineTo(8, 2); g.closePath(); g.fill(); g.restore();
  g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke();
  g.restore();
}

function cathedral(g, x, y) {
  g.save(); g.translate(x, y);
  g.fillStyle = '#efe3c4'; g.strokeStyle = INK; g.lineWidth = 1.2;
  g.fillRect(-9, -2, 18, 13); g.strokeRect(-9, -2, 18, 13);
  g.fillRect(-4, -12, 8, 10); g.strokeRect(-4, -12, 8, 10);
  g.fillStyle = '#7a3b2a'; g.beginPath(); g.moveTo(-5.5, -12); g.lineTo(0, -20); g.lineTo(5.5, -12); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(0, -20); g.lineTo(0, -26); g.moveTo(-2.5, -24); g.lineTo(2.5, -24); g.stroke();
  g.fillStyle = INK; g.beginPath(); g.arc(0, 11, 3.2, Math.PI, 0); g.fill();
  g.restore();
}

function goodIcon(g, kind, x, y) {
  g.save(); g.translate(x, y);
  g.fillStyle = '#f3e6c0'; g.strokeStyle = INK; g.lineWidth = 1;
  g.beginPath(); g.arc(0, 0, 8.5, 0, 7); g.fill(); g.stroke();
  g.fillStyle = INK; g.lineWidth = 1.1;
  if (kind === 'chicken') {
    g.beginPath(); g.ellipse(-1, 1.5, 4.3, 3.4, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(3, -2.5, 2.1, 0, 7); g.fill();
    g.fillStyle = '#c0452a'; g.beginPath(); g.moveTo(4.8, -3); g.lineTo(7.2, -2); g.lineTo(4.8, -1); g.fill();
  } else if (kind === 'grain') {
    g.beginPath(); g.moveTo(0, 6); g.lineTo(0, -5); g.stroke();
    for (const [dx, dy] of [[0, -4], [-3, -1], [3, -1], [-3, 2], [3, 2]]) { g.beginPath(); g.ellipse(dx, dy, 1.4, 2.3, dx * 0.2, 0, 7); g.fill(); }
  } else {
    g.fillStyle = '#7b5aa3'; g.fillRect(-5.5, -3.5, 11, 7); g.strokeRect(-5.5, -3.5, 11, 7);
    g.beginPath(); g.ellipse(5.5, 0, 1.8, 3.5, 0, 0, 7); g.fill(); g.stroke();
  }
  g.restore();
}

function tree(g, x, y, r) {
  g.strokeStyle = INK; g.lineWidth = 1.1;
  g.beginPath(); g.moveTo(x, y + r * 0.8); g.lineTo(x, y + r * 1.9); g.stroke();
  g.fillStyle = '#7ea25a'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
  g.fillStyle = 'rgba(255,255,220,.35)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.4, 0, 7); g.fill();
}

function innIcon(g, x, y) {
  g.save(); g.translate(x, y);
  g.fillStyle = '#efe0b6'; g.strokeStyle = INK; g.lineWidth = 1.1;
  g.fillRect(-8, -4, 16, 10); g.strokeRect(-8, -4, 16, 10);
  g.fillStyle = '#8a3f2c'; g.beginPath(); g.moveTo(-10, -4); g.lineTo(0, -12); g.lineTo(10, -4); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.moveTo(8, -3); g.lineTo(14, -3); g.stroke();
  g.fillStyle = '#e4b83c'; g.beginPath(); g.arc(13, 1, 3, 0, 7); g.fill(); g.stroke();
  g.restore();
}

function monastery(g, x, y) {
  g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(60,40,20,.22)'; g.beginPath(); g.ellipse(2, 14, 24, 6, 0, 0, 7); g.fill();
  g.lineWidth = 1.4; g.strokeStyle = INK;
  g.fillStyle = '#eadcb8'; g.fillRect(-15, -4, 30, 18); g.strokeRect(-15, -4, 30, 18);
  g.fillStyle = '#e0cf9f'; g.fillRect(8, -14, 10, 28); g.strokeRect(8, -14, 10, 28);
  g.fillStyle = '#a5543a';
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

const EXP_MARK = { inns: ['I', '#8a3b28'], traders: ['T', '#2f6a5a'], dragon: ['D', '#7a2b6a'] };

function drawTile(g, id, rot) {
  const def = TILES[id], sh = tileShapes(id, rot), rnd = mulberry(hash(id + ':' + rot));
  g.lineJoin = 'round'; g.lineCap = 'round';

  g.fillStyle = '#c9d49a'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 14; i++) {
    const x = rnd() * S, y = rnd() * S, r = 22 + rnd() * 40, c = rnd() < 0.5 ? '138,166,94' : '240,240,178';
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${c},.24)`); gr.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.strokeStyle = 'rgba(72,98,52,.55)'; g.lineWidth = 1.1;
  for (let i = 0; i < 26; i++) {
    const x = 8 + rnd() * (S - 16), y = 12 + rnd() * (S - 18);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2.2, y - 4.5); g.moveTo(x, y); g.lineTo(x + 0.4, y - 5.5); g.moveTo(x, y); g.lineTo(x + 2.4, y - 4); g.stroke();
  }
  for (let i = 0, n = 1 + (rnd() < 0.6 ? 1 : 0); i < n; i++) tree(g, 24 + rnd() * (S - 48), 24 + rnd() * (S - 60), 6 + rnd() * 2.5);

  for (const r of sh.rivers) {
    for (const line of r.lines) {
      const pts = jit(line.map(px), rnd, 1.6);
      g.beginPath(); smooth(g, pts);
      g.strokeStyle = '#3f6e8f'; g.lineWidth = S * 0.2; g.stroke();
      g.strokeStyle = '#8dbad4'; g.lineWidth = S * 0.155; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = S * 0.04; g.stroke();
      g.strokeStyle = 'rgba(40,80,110,.55)'; g.lineWidth = 1;
      for (let k = 1; k <= 2; k++) { const [x, y] = pointAlong(pts, k / 3); g.beginPath(); g.arc(x, y, 3.2, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
      if (r.end) {
        const [ex, ey] = pts[pts.length - 1];
        g.fillStyle = '#8dbad4'; g.strokeStyle = '#3f6e8f'; g.lineWidth = 3;
        g.beginPath(); g.ellipse(ex, ey, S * 0.13, S * 0.11, 0, 0, 7); g.fill(); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.2; g.beginPath(); g.arc(ex - 4, ey - 3, 6, Math.PI, Math.PI * 1.6); g.stroke();
      }
    }
  }

  for (const c of sh.cities) {
    const poly = jit(c.poly.map(px), rnd, 1.8, true);
    g.beginPath(); poly.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
    const gr = g.createRadialGradient(S / 2, S / 2, 5, S / 2, S / 2, S * 0.75);
    gr.addColorStop(0, '#e6c682'); gr.addColorStop(1, '#d3a85f');
    g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    g.strokeStyle = 'rgba(90,60,25,.24)'; g.lineWidth = 1;
    g.beginPath(); for (let k = -S; k < S * 2; k += 9) { g.moveTo(k, 0); g.lineTo(k + S, S); } g.stroke();
    g.restore();

    const full = c.sides.length === 4;
    const nh = full ? 4 : c.sides.length === 1 ? 2 : 3;
    let placed = 0;
    for (let tries = 0; tries < 60 && placed < nh; tries++) {
      const p = [14 + rnd() * (S - 28), 14 + rnd() * (S - 28)];
      if ([[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]].every(([dx, dy]) => inPoly([p[0] + dx, p[1] + dy], poly)) && Math.hypot(p[0] - c.anchor[0] * S, p[1] - c.anchor[1] * S) > 20) { house(g, p[0], p[1], 0.95 + rnd() * 0.25); placed++; }
    }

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
      g.strokeStyle = INK; g.lineWidth = 8.6; g.stroke();
      g.strokeStyle = '#cfa461'; g.lineWidth = 6; g.stroke();
      g.strokeStyle = 'rgba(59,42,26,.6)'; g.lineWidth = 8.6; g.setLineDash([2.4, 3.6]); g.stroke(); g.setLineDash([]);
      g.strokeStyle = '#cfa461'; g.lineWidth = 3.4; g.beginPath(); smooth(g, run); g.stroke();
    }
    for (const run of runs) {
      const fr = run.length > 24 ? [0.1, 0.5, 0.9] : [0.14, 0.86];
      for (const f of fr) { const [tx, ty] = pointAlong(run, f); tower(g, tx, ty); }
    }

    const ax = c.anchor[0] * S, ay = c.anchor[1] * S;
    if (c.shield) for (let k = 0; k < c.shield; k++) shield(g, ax + k * 14 - (c.shield - 1) * 7, ay - 4, 1.05);
    if (c.cathedral) cathedral(g, ax, ay + 2);
    if (c.goods.length) c.goods.forEach((gd, k) => goodIcon(g, gd, ax + 16 + k * 17, ay + 14));
  }

  for (const r of sh.roads) {
    for (const line of r.lines) {
      const pts = jit(line.map(px), rnd, 1.5);
      g.beginPath(); smooth(g, pts);
      g.strokeStyle = 'rgba(120,90,50,.5)'; g.lineWidth = S * 0.085; g.stroke();
      g.strokeStyle = '#ead8a6'; g.lineWidth = S * 0.058; g.stroke();
      g.strokeStyle = INK; g.lineWidth = 2.3; g.setLineDash([0.1, 6.4]); g.stroke(); g.setLineDash([]);
      if (r.end && !def.flags.hoard) {
        const [ex, ey] = pts[pts.length - 1];
        g.fillStyle = '#ead8a6'; g.strokeStyle = INK; g.lineWidth = 1.3;
        g.beginPath(); g.arc(ex, ey, 5, 0, 7); g.fill(); g.stroke();
      }
    }
    if (r.inn) innIcon(g, r.anchor[0] * S, r.anchor[1] * S - 11);
  }

  if (sh.center) (sh.center.type === 'monastery' ? monastery : garden)(g, S / 2, S / 2);
  if (def.flags.hoard) hoard(g, S / 2, S / 2);
  if (def.flags.portal) badge(g, S * 0.86, S * 0.86, 12, (c) => {
    c.strokeStyle = '#6b3f9e'; c.lineWidth = 1.8; c.beginPath();
    for (let a = 0; a < 13; a += 0.3) { const r = 1 + a * 0.62; const x = Math.cos(a) * r, y = Math.sin(a) * r; a ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
  });
  if (def.flags.dragon) badge(g, S * 0.86, S * 0.86, 12, (c) => {
    c.fillStyle = '#c63d22'; c.strokeStyle = INK; c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, -8); c.quadraticCurveTo(7, -2, 4, 5); c.quadraticCurveTo(0, 9, -4, 5); c.quadraticCurveTo(-7, -1, -1, -3); c.quadraticCurveTo(-1, -6, 0, -8); c.fill(); c.stroke();
    c.fillStyle = '#f2b13a'; c.beginPath(); c.arc(0, 3, 2.6, 0, 7); c.fill();
  });
  if (def.flags.tunnel) badge(g, S * 0.86, S * 0.86, 12, (c) => {
    c.fillStyle = INK; c.beginPath(); c.moveTo(-6, 6); c.lineTo(-6, 0); c.arc(0, 0, 6, Math.PI, 0); c.lineTo(6, 6); c.closePath(); c.fill();
  });

  const em = EXP_MARK[def.exp];
  if (em) badge(g, S * 0.1, S * 0.1, 9, (c) => { c.fillStyle = em[1]; c.font = 'bold 12px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(em[0], 0, 0.5); });

  g.strokeStyle = 'rgba(59,42,26,.34)'; g.lineWidth = 1.2; g.strokeRect(0.6, 0.6, S - 1.2, S - 1.2);
  g.strokeStyle = 'rgba(255,250,220,.25)'; g.lineWidth = 1; g.strokeRect(2.2, 2.2, S - 4.4, S - 4.4);
}

export function getArt(id, rot) {
  const k = id + ':' + rot;
  let c = cache.get(k);
  if (!c) { c = document.createElement('canvas'); c.width = c.height = S; drawTile(c.getContext('2d'), id, rot); cache.set(k, c); }
  return c;
}

const MBODY = [[-0.32, -0.22], [0.32, -0.22], [0.95, 0.25], [0.62, 0.45], [0.42, 0.28], [0.42, 0.95], [0.1, 0.95], [0, 0.62], [-0.1, 0.95], [-0.42, 0.95], [-0.42, 0.28], [-0.62, 0.45], [-0.95, 0.25]];
function meeplePath(g, x, y, s) {
  g.beginPath();
  g.arc(x, y - 0.55 * s, 0.34 * s, 0, 7);
  g.moveTo(x + MBODY[0][0] * s, y + MBODY[0][1] * s);
  for (let i = 1; i < MBODY.length; i++) g.lineTo(x + MBODY[i][0] * s, y + MBODY[i][1] * s);
  g.closePath();
}

export function drawFigure(g, kind, x, y, s, color, alpha = 1) {
  g.save(); g.globalAlpha = alpha; g.lineJoin = 'round';
  g.fillStyle = 'rgba(40,25,10,.28)'; g.beginPath(); g.ellipse(x + 0.2 * s, y + 0.98 * s, 0.85 * s, 0.24 * s, 0, 0, 7); g.fill();
  g.strokeStyle = INK; g.lineWidth = 0.16 * s;
  if (kind === 'pig') {
    g.fillStyle = '#eaa7a2';
    g.beginPath(); g.ellipse(x, y + 0.3 * s, 0.95 * s, 0.62 * s, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x + 0.55 * s, y - 0.1 * s); g.lineTo(x + 0.6 * s, y - 0.62 * s); g.lineTo(x + 0.95 * s, y - 0.2 * s); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(x + 1.05 * s, y + 0.3 * s, 0.3 * s, 0.24 * s, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = color; g.beginPath(); g.arc(x - 0.2 * s, y + 0.15 * s, 0.26 * s, 0, 7); g.fill(); g.stroke();
  } else if (kind === 'builder') {
    g.fillStyle = color;
    g.beginPath(); g.moveTo(x - 0.85 * s, y + 0.8 * s); g.lineTo(x, y - 0.95 * s); g.lineTo(x + 0.85 * s, y + 0.8 * s); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#f2e5c0'; g.beginPath(); g.arc(x, y + 0.05 * s, 0.26 * s, 0, 7); g.fill(); g.stroke();
  } else {
    const k = kind === 'large' ? 1.32 : 1;
    if (kind === 'large') { g.strokeStyle = '#d9a82c'; g.lineWidth = 0.3 * s; meeplePath(g, x, y, s * k); g.stroke(); g.strokeStyle = INK; g.lineWidth = 0.16 * s; }
    meeplePath(g, x, y, s * k);
    g.fillStyle = color; g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.arc(x - 0.12 * s * k, y - 0.65 * s * k, 0.13 * s * k, 0, 7); g.fill();
    if (kind === 'abbot') {
      g.fillStyle = '#f2e5c0'; g.beginPath(); g.moveTo(x - 0.5 * s, y - 0.78 * s); g.lineTo(x, y - 1.65 * s); g.lineTo(x + 0.5 * s, y - 0.78 * s); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(x, y - 1.65 * s); g.lineTo(x, y - 2.05 * s); g.moveTo(x - 0.17 * s, y - 1.9 * s); g.lineTo(x + 0.17 * s, y - 1.9 * s); g.stroke();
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
    g.fillStyle = i % 3 === 0 ? '#5f8650' : '#6f9660'; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill();
    g.fillStyle = 'rgba(230,214,150,.65)'; g.beginPath(); g.ellipse(p.x, p.y + p.r * 0.1, p.r * 0.45, p.r * 0.7, 0, 0, 7); g.fill();
  }
  g.fillStyle = '#c0572a'; g.strokeStyle = INK; g.lineWidth = 0.9;
  for (let i = 3; i < N - 1; i += 2) {
    const p = pts[i], q = pts[i + 1];
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(p.x + sd * (p.r - 1), p.y); g.lineTo(p.x + sd * (p.r + 5.5), p.y + 3); g.lineTo(q.x + sd * (q.r - 1), q.y); g.closePath(); g.fill(); g.stroke(); }
  }
  const tail = pts[N];
  g.fillStyle = '#c0572a'; g.beginPath(); g.moveTo(tail.x, tail.y); g.lineTo(tail.x - 6, tail.y + 9); g.lineTo(tail.x, tail.y + 5); g.lineTo(tail.x + 6, tail.y + 9); g.closePath(); g.fill(); g.stroke();
  const h = pts[0];
  g.fillStyle = INK; g.beginPath(); g.ellipse(h.x, h.y - 6, 10.5, 12.5, 0, 0, 7); g.fill();
  g.fillStyle = '#6f9660'; g.beginPath(); g.ellipse(h.x, h.y - 6, 9, 11, 0, 0, 7); g.fill();
  g.fillStyle = '#5f8650'; g.beginPath(); g.ellipse(h.x, h.y - 13, 5.2, 5.6, 0, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 1; g.stroke();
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
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 13);
  gr.addColorStop(0, 'rgba(255,238,150,.8)'); gr.addColorStop(1, 'rgba(255,238,150,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill();
  g.rotate(Math.sin(t * 2) * 0.25);
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 - Math.PI / 2, r = i % 2 ? 2.6 : 6.3; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.fillStyle = '#f6d964'; g.fill(); g.strokeStyle = INK; g.lineWidth = 0.8; g.stroke();
  g.fillStyle = 'rgba(255,250,210,.9)';
  for (let i = 0; i < 3; i++) { const a = t * 2 + i * 2.1; g.beginPath(); g.arc(Math.cos(a) * 9, Math.sin(a) * 9, 0.9, 0, 7); g.fill(); }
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

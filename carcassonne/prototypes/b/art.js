import { TILES } from '../../core/tiles.js';
import { tileShapes } from '../../core/shapes.js';

export const ICON = {
  meeple: 'M8 .8a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4zM2.8 15.2l2.6-6.6L.8 9.2 2.4 6.9l4.4.4q1.2.6 2.4 0l4.4-.4 1.6 2.3-4.6-.6 2.6 6.6z',
  abbot: 'M8 2.4a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8zM5.6 3.3 8 0l2.4 3.3zM3.2 15.4l2.4-6.3-4.4.5L2.6 7.5l4.2.4q1.2.6 2.4 0l4.2-.4 1.4 2.1-4.4-.5 2.4 6.3z',
  builder: 'M2 2.5h8v3.4H8.4V15H5.6V5.9H2zM10.6 2.5H14v2.2h-3.4z',
  pig: 'M8 4.2c3.4 0 6 2.2 6 5s-2.6 5-6 5-6-2.2-6-5 2.6-5 6-5zM3.6 4.8 3 1.8l2.9 1.4zM12.4 4.8l.6-3-2.9 1.4z',
  chicken: 'M8 1c3 0 5 4.2 5 7.2A5 5 0 0 1 3 8.2C3 5.2 5 1 8 1z',
  grain: 'M7.4 15V5h1.2v10zM8 1c1.4 1.4 1.4 3 0 4.4C6.6 4 6.6 2.4 8 1zM8 6.4c1.8-.2 3-1.2 3.4-2.6-1.8.1-3.1 1.1-3.4 2.6zM8 6.4C6.2 6.2 5 5.2 4.6 3.8c1.8.1 3.1 1.1 3.4 2.6zM8 11c1.8-.2 3-1.2 3.4-2.6-1.8.1-3.1 1.1-3.4 2.6zM8 11C6.2 10.8 5 9.8 4.6 8.4 6.4 8.5 7.7 9.5 8 11z',
  cloth: 'M2.5 4h11a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 4v8h1.2V4zM9 4v8h1.2V4z',
};
export const P2 = {};
for (const k in ICON) P2[k] = new Path2D(ICON[k]);
export const GOOD_COL = { chicken: '#f3e6c4', grain: '#e8b94a', cloth: '#b98ce0' };

export function drawIcon(ctx, name, cx, cy, size, fill, stroke) {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 16, size / 16);
  ctx.fillStyle = fill;
  ctx.fill(P2[name], 'evenodd');
  if (stroke) { ctx.lineWidth = 1; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.stroke(P2[name]); }
  ctx.restore();
}
export function iconSVG(name, fill, size = 16) {
  return `<svg viewBox="0 0 16 16" width="${size}" height="${size}"><path d="${ICON[name]}" fill="${fill}" fill-rule="evenodd" stroke="rgba(0,0,0,.45)" stroke-width=".7"/></svg>`;
}

function hash(n) {
  n = Math.imul(n ^ (n >>> 15), 2246822519); n = Math.imul(n ^ (n >>> 13), 3266489917);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function sid(id) { let h = 7; for (const ch of id) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0; return h; }
function inPoly(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function glow(g, x, y, r, col, a = 1) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, col.replace('A', a)); gr.addColorStop(1, col.replace('A', 0));
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}
const polyline = (g, l) => { g.beginPath(); l.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); };
const onB = (a, b) => (a[0] < 1e-6 && b[0] < 1e-6) || (a[0] > 1 - 1e-6 && b[0] > 1 - 1e-6) || (a[1] < 1e-6 && b[1] < 1e-6) || (a[1] > 1 - 1e-6 && b[1] > 1 - 1e-6);

function paintShield(g, x, y) {
  g.save(); g.translate(x, y);
  g.beginPath(); g.moveTo(-.055, -.06); g.lineTo(.055, -.06); g.lineTo(.055, .01); g.quadraticCurveTo(.055, .06, 0, .08); g.quadraticCurveTo(-.055, .06, -.055, .01); g.closePath();
  g.fillStyle = '#2f5fb5'; g.fill(); g.lineWidth = .012; g.strokeStyle = '#f0dc9a'; g.stroke();
  g.fillStyle = '#f0dc9a'; g.fillRect(-.008, -.045, .016, .09); g.fillRect(-.035, -.012, .07, .016);
  g.restore();
}
function paintCathedral(g, x, y) {
  g.save(); g.translate(x, y);
  g.fillStyle = '#6c7aa3'; g.fillRect(-.05, -.02, .1, .1);
  g.fillStyle = '#4a3658'; g.beginPath(); g.moveTo(-.065, -.02); g.lineTo(0, -.12); g.lineTo(.065, -.02); g.fill();
  g.fillStyle = '#ffd27a'; g.shadowColor = '#ffb84a'; g.shadowBlur = 6; g.fillRect(-.012, .02, .024, .04); g.shadowBlur = 0;
  g.strokeStyle = '#f5d98a'; g.lineWidth = .012; g.beginPath(); g.moveTo(0, -.12); g.lineTo(0, -.17); g.moveTo(-.02, -.15); g.lineTo(.02, -.15); g.stroke();
  g.restore();
}
function paintGood(g, kind, x, y, s = .09) {
  g.save(); g.translate(x - s / 2, y - s / 2); g.scale(s / 16, s / 16);
  g.fillStyle = GOOD_COL[kind]; g.strokeStyle = 'rgba(10,14,40,.8)'; g.lineWidth = 1;
  g.fill(P2[kind]); g.stroke(P2[kind]);
  g.restore();
}
function paintChapel(g, x, y, k = 1) {
  g.save(); g.translate(x, y); g.scale(k, k);
  g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(0, .12, .2, .05, 0, 0, 7); g.fill();
  g.fillStyle = '#6a7399'; g.fillRect(-.15, -.03, .3, .15);
  g.fillStyle = '#4b3a5e'; g.beginPath(); g.moveTo(-.18, -.03); g.lineTo(0, -.18); g.lineTo(.18, -.03); g.fill();
  g.fillStyle = '#7d89ae'; g.fillRect(.08, -.2, .07, .2);
  g.fillStyle = '#4b3a5e'; g.beginPath(); g.moveTo(.07, -.2); g.lineTo(.115, -.27); g.lineTo(.16, -.2); g.fill();
  g.strokeStyle = '#f5d98a'; g.lineWidth = .012; g.beginPath(); g.moveTo(.115, -.27); g.lineTo(.115, -.32); g.moveTo(.095, -.30); g.lineTo(.135, -.30); g.stroke();
  g.shadowColor = '#ffb84a'; g.shadowBlur = 8; g.fillStyle = '#ffd27a';
  g.fillRect(-.1, .02, .04, .06); g.fillRect(.0, .02, .04, .06); g.beginPath(); g.arc(-.01, -.07, .018, 0, 7); g.fill();
  g.restore();
}

const MARK = { inns: ['I', '#e0a64a'], traders: ['T', '#7fd0a8'], dragon: ['D', '#ff7a4a'] };

function paintTile(g, id, rot) {
  const sh = tileShapes(id, rot), def = TILES[id], seed = sid(id);
  g.lineJoin = 'round'; g.lineCap = 'round';
  const fg = g.createLinearGradient(0, 0, 1, 1); fg.addColorStop(0, '#2f6168'); fg.addColorStop(1, '#1f4452');
  g.fillStyle = fg; g.fillRect(0, 0, 1, 1);
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(20,50,60,${.12 + hash(seed + i * 11) * .12})`;
    g.beginPath(); g.ellipse(hash(seed + i * 7), hash(seed + i * 7 + 1), .05 + hash(seed + i) * .06, .03 + hash(seed + i + 3) * .04, hash(seed + i * 5) * 3, 0, 7); g.fill();
  }
  g.strokeStyle = 'rgba(160,220,200,.16)'; g.lineWidth = .007;
  for (let i = 0; i < 70; i++) { const x = hash(seed + i * 3 + 100), y = hash(seed + i * 3 + 101); g.beginPath(); g.moveTo(x, y); g.lineTo(x + .012, y - .03); g.moveTo(x + .02, y); g.lineTo(x + .03, y - .022); g.stroke(); }
  // rivers
  for (const r of sh.rivers) {
    if (r.internal) continue;
    g.lineCap = 'butt';
    for (const [w, c, a] of [[.21, '#16405f', 1], [.16, '#2f78ad', 1], [.09, '#69b3df', .55], [.03, '#e4f4ff', .5]]) {
      g.strokeStyle = c; g.globalAlpha = a; g.lineWidth = w;
      for (const l of r.lines) { polyline(g, l); g.stroke(); }
    }
    g.globalAlpha = 1; g.lineCap = 'round';
    if (r.end) {
      const l = r.lines[0], e = l[l.length - 1];
      g.fillStyle = '#16405f'; g.beginPath(); g.arc(e[0], e[1], .17, 0, 7); g.fill();
      g.fillStyle = '#2f78ad'; g.beginPath(); g.arc(e[0], e[1], .14, 0, 7); g.fill();
      g.fillStyle = 'rgba(228,244,255,.45)'; g.beginPath(); g.arc(e[0] - .03, e[1] - .03, .05, 0, 7); g.fill();
    }
  }
  // cities
  for (const c of sh.cities) {
    const gr = g.createLinearGradient(0, 0, 1, 1); gr.addColorStop(0, '#5d6c92'); gr.addColorStop(1, '#35416a');
    g.beginPath(); c.poly.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
    g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    g.strokeStyle = 'rgba(12,18,45,.2)'; g.lineWidth = .004;
    for (let y = .06; y < 1; y += .075) { g.beginPath(); g.moveTo(0, y); g.lineTo(1, y); g.stroke(); }
    g.lineWidth = .075; g.strokeStyle = '#1c2446'; g.lineCap = 'round';
    const n = c.poly.length;
    for (let i = 0; i < n; i++) { const p = c.poly[i], q = c.poly[(i + 1) % n]; if (onB(p, q)) continue; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); }
    g.lineWidth = .014; g.strokeStyle = 'rgba(150,170,230,.35)';
    g.restore();
    // windows
    g.save(); g.shadowColor = '#ffb23a'; g.shadowBlur = 5; g.fillStyle = '#ffd47e';
    for (let gy = 0; gy < 10; gy++) for (let gx = 0; gx < 10; gx++) {
      const k = seed + gx * 13 + gy * 7 + c.fi * 31;
      if (hash(k) > .42) continue;
      const x = (gx + .5 + (hash(k + 1) - .5) * .4) * .1, y = (gy + .5 + (hash(k + 2) - .5) * .4) * .1;
      const inside = [[0, 0], [.045, 0], [-.045, 0], [0, .05], [0, -.05]].every(([dx, dy]) => inPoly(c.poly, x + dx, y + dy));
      if (inside) g.fillRect(x - .013, y - .019, .026, .038);
    }
    g.restore();
    let ax = c.anchor[0], ay = c.anchor[1];
    if (c.shield) paintShield(g, ax - (c.goods.length || c.cathedral ? .08 : 0), ay);
    if (c.cathedral) paintCathedral(g, ax, ay);
    c.goods.forEach((gd, i) => paintGood(g, gd, ax + .09 * (c.shield ? 1 : 0) + i * .09, ay + (c.shield ? .02 : 0)));
  }
  // roads
  const lamps = [];
  for (const r of sh.roads) {
    g.lineCap = 'round';
    for (const [w, c] of [[.1, '#1b2236'], [.072, '#a39d88']]) { g.strokeStyle = c; g.lineWidth = w; for (const l of r.lines) { polyline(g, l); g.stroke(); } }
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = .012; g.setLineDash([.03, .04]);
    for (const l of r.lines) { polyline(g, l); g.stroke(); } g.setLineDash([]);
    for (const l of r.lines) {
      let acc = 0, next = .06;
      for (let i = 1; i < l.length; i++) {
        const [x0, y0] = l[i - 1], [x1, y1] = l[i], len = Math.hypot(x1 - x0, y1 - y0);
        const nx = -(y1 - y0) / (len || 1), ny = (x1 - x0) / (len || 1);
        while (next <= acc + len) {
          const t = (next - acc) / len, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, side = lamps.length % 2 ? 1 : -1;
          lamps.push([x + nx * .072 * side, y + ny * .072 * side]); next += .14;
        }
        acc += len;
      }
    }
    if (r.end) { const l = r.lines[0], e = l[l.length - 1]; g.fillStyle = '#1b2236'; g.beginPath(); g.arc(e[0], e[1], .055, 0, 7); g.fill(); g.fillStyle = '#a39d88'; g.beginPath(); g.arc(e[0], e[1], .04, 0, 7); g.fill(); }
    if (r.inn) {
      const [ax, ay] = r.anchor;
      const cands = [[.13, 0], [-.13, 0], [0, .13], [0, -.13]].map(([dx, dy]) => [ax + dx, ay + dy]).filter(([x, y]) => x > .12 && x < .88 && y > .12 && y < .88 && !sh.cities.some(c => inPoly(c.poly, x, y)));
      const [x, y] = cands[0] || [ax, ay];
      g.fillStyle = '#4a4f72'; g.fillRect(x - .06, y - .02, .12, .08);
      g.fillStyle = '#7a3f55'; g.beginPath(); g.moveTo(x - .08, y - .02); g.lineTo(x, y - .1); g.lineTo(x + .08, y - .02); g.fill();
      g.save(); g.shadowColor = '#ffb23a'; g.shadowBlur = 7; g.fillStyle = '#ffd47e'; g.fillRect(x - .04, y + .0, .03, .035); g.fillRect(x + .01, y + .0, .03, .035); g.restore();
    }
  }
  const ends = sh.roads.filter(r => r.end).length;
  if (ends >= 3 && !def.flags.hoard) { glow(g, .5, .5, .1, 'rgba(255,214,130,A)', .6); g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(.5, .5, .018, 0, 7); g.fill(); }
  g.save(); g.shadowColor = '#ffb23a'; g.shadowBlur = 5; g.fillStyle = '#ffe3a6';
  for (const [x, y] of lamps) { g.beginPath(); g.arc(x, y, .0125, 0, 7); g.fill(); }
  g.restore();
  // centre art
  if (sh.center) {
    if (sh.center.type === 'monastery') paintChapel(g, .5, .53);
    else {
      g.fillStyle = '#1e5a4c'; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; g.beginPath(); g.arc(.5 + Math.cos(a) * .2, .5 + Math.sin(a) * .2, .045, 0, 7); g.fill(); }
      g.fillStyle = '#2f78ad'; g.beginPath(); g.arc(.5, .5, .09, 0, 7); g.fill(); g.fillStyle = '#9fd3ee'; g.beginPath(); g.arc(.48, .48, .03, 0, 7); g.fill();
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f6a6cf' : '#ffe08a'; g.beginPath(); g.arc(.5 + Math.cos(i * .8 + 1) * .15, .5 + Math.sin(i * .8 + 1) * .15, .014, 0, 7); g.fill(); }
    }
  }
  const f = def.flags;
  if (f.hoard) {
    glow(g, .5, .55, .22, 'rgba(255,200,80,A)', .5);
    for (let i = 0; i < 12; i++) { g.fillStyle = i % 3 ? '#e6b53a' : '#ffd96a'; g.strokeStyle = '#7a5a10'; g.lineWidth = .006; g.beginPath(); g.ellipse(.5 + (hash(i * 9) - .5) * .2, .56 + (hash(i * 9 + 1) - .5) * .1 - i * .006, .035, .02, 0, 0, 7); g.fill(); g.stroke(); }
  }
  if (f.portal) {
    glow(g, .5, .5, .16, 'rgba(190,120,255,A)', .7);
    g.strokeStyle = '#d6a8ff'; g.lineWidth = .02; g.beginPath(); g.arc(.5, .5, .085, 0, 7); g.stroke();
    g.strokeStyle = '#7a3fc0'; g.lineWidth = .01; g.beginPath(); g.arc(.5, .5, .05, 0, 5); g.stroke();
  }
  if (f.tunnel) { g.fillStyle = '#0d1020'; g.beginPath(); g.moveTo(.4, .58); g.lineTo(.4, .48); g.arc(.5, .48, .1, Math.PI, 0); g.lineTo(.6, .58); g.fill(); g.strokeStyle = '#6a7399'; g.lineWidth = .012; g.stroke(); }
  if (f.dragon) { g.fillStyle = '#ff6a2a'; g.shadowColor = '#ff6a2a'; g.shadowBlur = 8; g.beginPath(); g.moveTo(.82, .1); g.quadraticCurveTo(.9, .2, .84, .26); g.quadraticCurveTo(.78, .2, .82, .1); g.fill(); g.shadowBlur = 0; }
  const m = MARK[def.exp];
  if (m) {
    g.fillStyle = 'rgba(10,14,40,.7)'; g.beginPath(); g.arc(.09, .09, .055, 0, 7); g.fill();
    g.strokeStyle = m[1]; g.lineWidth = .01; g.stroke();
    g.fillStyle = m[1]; g.font = 'bold .07px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m[0], .09, .095);
  }
  // moonlight and rim
  const ml = g.createLinearGradient(0, 0, 1, 1); ml.addColorStop(0, 'rgba(200,220,255,.10)'); ml.addColorStop(.5, 'rgba(200,220,255,0)'); ml.addColorStop(1, 'rgba(0,0,20,.18)');
  g.fillStyle = ml; g.fillRect(0, 0, 1, 1);
  g.strokeStyle = 'rgba(6,10,30,.6)'; g.lineWidth = .02; g.strokeRect(0, 0, 1, 1);
  g.strokeStyle = 'rgba(190,210,255,.07)'; g.lineWidth = .01; g.strokeRect(.012, .012, .976, .976);
}

const cache = new Map();
export function getArt(id, rot, S) {
  const k = id + ':' + rot + ':' + S;
  let c = cache.get(k);
  if (!c) {
    c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'); g.scale(S, S);
    paintTile(g, id, rot);
    cache.set(k, c);
  }
  return c;
}

export function drawDragon(ctx, cx, cy, size, ang, t) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang); ctx.scale(size, size);
  const flap = Math.sin(t * 3) * .04;
  ctx.shadowColor = 'rgba(255,90,30,.7)'; ctx.shadowBlur = size * .12;
  ctx.fillStyle = '#0a0912'; ctx.strokeStyle = 'rgba(255,120,60,.55)'; ctx.lineWidth = .012;
  ctx.beginPath(); ctx.moveTo(0, .12); ctx.bezierCurveTo(.05, .35, -.2, .42, -.05, .6); ctx.lineTo(.0, .56); ctx.bezierCurveTo(-.08, .4, .12, .36, .06, .12); ctx.fill(); ctx.stroke();
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * .08, -.12); ctx.lineTo(s * (.5 + flap), -.02); ctx.lineTo(s * (.4 + flap), .04); ctx.lineTo(s * (.48 + flap), .16); ctx.lineTo(s * .3, .13); ctx.lineTo(s * .28, .24); ctx.lineTo(s * .12, .12); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(0, .0, .13, .26, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillRect(-.04, -.4, .08, .2);
  ctx.beginPath(); ctx.ellipse(0, -.43, .07, .095, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-.05, -.48); ctx.lineTo(-.09, -.57); ctx.lineTo(-.02, -.5); ctx.moveTo(.05, -.48); ctx.lineTo(.09, -.57); ctx.lineTo(.02, -.5); ctx.stroke();
  ctx.shadowBlur = size * .2; ctx.shadowColor = '#ff6a1a'; ctx.fillStyle = '#ff8a2a';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * .03, -.44, .016, 0, 7); ctx.fill(); }
  ctx.restore();
}

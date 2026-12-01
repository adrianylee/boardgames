import { Game, DIRS } from '../../core/engine.js';
import { TILES, EXPANSIONS, MINIS } from '../../core/tiles.js';
import { tileShapes } from '../../core/shapes.js';

const $ = s => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const FIELD = '#f3e8cc', GROUT = '#cdbd94', TERRA = '#c4513a', OCHRE = '#e0a21c', TEAL = '#1c8585', RIVER = '#1d3f9e', INK = '#141414', CREAM = '#fbf5e4', RED = '#e03a2f';
const PAL = ['#e03a2f', '#2a5bd7', '#f2b705', '#1f9d62', '#1b1b1b', '#e8579a'];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f1 = n => (+n).toFixed(1);
const SPEEDS = [1, 3, 8, 40];

// ---------------------------------------------------------------- state
let g = null, busy = false, auto = false, speedI = 0, botT = 0;
let setup = { players: [{ name: 'You', bot: false }, { name: 'Ana (bot)', bot: true }], exp: { inns: true, traders: true, dragon: true, river: true, abbot: true } };
let disp = [], tl = [], tn = 0, curEntry = null, breakdown = [], focusP = 0, lastTurnP = -1;
let spots = [], spotMap = new Map(), sel = null, prefRot = 0;
let markers = [], mKind = 'meeple', wantB = false, wantP = false, hoverMarker = -1;
let dragonLocked = false, figSnap = null;
const tileEls = new Map(), figEls = new Map();
let dragonEl = null, fairyEl = null;
const T = () => 1 / SPEEDS[speedI];
let turbo = false;
const wait = ms => turbo ? Promise.resolve() : new Promise(r => setTimeout(r, ms * T()));

// ---------------------------------------------------------------- art
const sym = new Set();
const pts = (p) => `${f1(p[0] * 100)},${f1(p[1] * 100)}`;
const pathOf = ln => ln.map((p, i) => (i ? 'L' : 'M') + pts(p)).join('');
function cityPaths(poly) {
  const q = poly.map(p => [p[0] * 100, p[1] * 100]);
  const fill = 'M' + q.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L') + 'Z';
  const onB = (a, b) => (Math.abs(a[0] - b[0]) < 0.01 && (a[0] < 0.01 || a[0] > 99.99)) || (Math.abs(a[1] - b[1]) < 0.01 && (a[1] < 0.01 || a[1] > 99.99));
  let d = '', pen = false;
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length];
    if (onB(a, b)) { pen = false; continue; }
    if (!pen) { d += `M${f1(a[0])} ${f1(a[1])}`; pen = true; }
    d += `L${f1(b[0])} ${f1(b[1])}`;
  }
  return { fill, d };
}
const mean = a => [a.reduce((s, p) => s + p[0], 0) / a.length, a.reduce((s, p) => s + p[1], 0) / a.length];
function goodIcon(k, x, y) {
  if (k === 'chicken') return `<g transform="translate(${x} ${y})"><circle r="5.5" fill="${OCHRE}" stroke="${INK}" stroke-width="1.6"/><path d="M5,-1 L10,1 L5,3Z" fill="${RED}" stroke="${INK}" stroke-width="1"/></g>`;
  if (k === 'grain') return `<g transform="translate(${x} ${y})" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"><path d="M-5,6V-6M0,6V-8M5,6V-6" stroke="${OCHRE}"/><path d="M-5,6V-6M0,6V-8M5,6V-6" stroke-width="0.9" stroke="${INK}"/></g>`;
  return `<g transform="translate(${x} ${y})"><path d="M0,-7L7,0L0,7L-7,0Z" fill="${TEAL}" stroke="${INK}" stroke-width="1.6"/><path d="M-4,0H4" stroke="${CREAM}" stroke-width="1.4"/></g>`;
}
function symbolHTML(id, rot) {
  const s = tileShapes(id, rot), def = TILES[id];
  let h = `<symbol id="t-${id}-${rot}" viewBox="0 0 100 100"><rect width="100" height="100" fill="${GROUT}"/><g clip-path="url(#clipT)"><rect width="100" height="100" fill="${FIELD}"/><rect width="100" height="100" fill="url(#pField)"/>`;
  for (const r of s.rivers) {
    for (const ln of r.lines) h += `<path d="${pathOf(ln)}" stroke="${RIVER}" stroke-width="17" fill="none" stroke-linejoin="round"/><path d="${pathOf(ln)}" stroke="#5b8af0" stroke-width="2.4" stroke-dasharray="5 6" fill="none"/>`;
    if (r.end) { const ln = r.lines[0], e = ln[ln.length - 1]; h += `<circle cx="${f1(e[0] * 100)}" cy="${f1(e[1] * 100)}" r="12" fill="${RIVER}"/><circle cx="${f1(e[0] * 100)}" cy="${f1(e[1] * 100)}" r="5" fill="none" stroke="#5b8af0" stroke-width="2"/>`; }
  }
  for (const c of s.cities) {
    const { fill, d } = cityPaths(c.poly);
    h += `<path d="${fill}" fill="${TERRA}"/><path d="${fill}" fill="url(#pCity)"/>${d ? `<path d="${d}" fill="none" stroke="${INK}" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"/>` : ''}`;
    const m = mean(c.poly).map(v => v * 100);
    const hasG = c.goods.length > 0;
    if (c.shield) { const x = m[0] - (hasG ? 7 : 0), y = m[1] - (hasG ? 5 : 0); h += `<path transform="translate(${f1(x)} ${f1(y)})" d="M-6,-7H6V1Q6,8 0,10Q-6,8 -6,1Z" fill="${OCHRE}" stroke="${INK}" stroke-width="1.8"/><path transform="translate(${f1(x)} ${f1(y)})" d="M-3,-1L0,-5L3,-1" fill="none" stroke="${INK}" stroke-width="1.6"/>`; }
    if (c.cathedral) h += `<g transform="translate(${f1(m[0])} ${f1(m[1])})"><circle r="11" fill="${OCHRE}" stroke="${INK}" stroke-width="2"/><path d="M0,-7V7M-5,-2H5" stroke="${INK}" stroke-width="3.2"/></g>`;
    c.goods.forEach((k, i) => { h += goodIcon(k, f1(m[0] + (c.shield ? 7 : 0) + i * 12), f1(m[1] + (c.shield ? 5 : 0))); });
  }
  for (const r of s.roads) {
    for (const ln of r.lines) h += `<path d="${pathOf(ln)}" stroke="${INK}" stroke-width="12" fill="none" stroke-linejoin="round"/><path d="${pathOf(ln)}" stroke="${CREAM}" stroke-width="1.6" stroke-dasharray="5 4" fill="none"/>`;
    if (r.end) { const ln = r.lines[0], e = ln[ln.length - 1]; h += `<circle cx="${f1(e[0] * 100)}" cy="${f1(e[1] * 100)}" r="6.5" fill="${INK}"/><circle cx="${f1(e[0] * 100)}" cy="${f1(e[1] * 100)}" r="2" fill="${CREAM}"/>`; }
    if (r.lines.length >= 3) h += `<circle cx="50" cy="50" r="7.5" fill="${INK}"/><circle cx="50" cy="50" r="2.2" fill="${CREAM}"/>`;
    if (r.inn) { const ln = r.lines[0], m = ln[Math.floor(ln.length / 2)]; h += `<path transform="translate(${f1(m[0] * 100)} ${f1(m[1] * 100)})" d="M-7,4V-3L0,-9L7,-3V4Z" fill="${OCHRE}" stroke="${INK}" stroke-width="2"/>`; }
  }
  if (s.center) {
    if (s.center.type === 'monastery') h += `<g transform="translate(50 50)"><rect x="-13" y="-4" width="26" height="17" fill="${TEAL}" stroke="${INK}" stroke-width="2.6"/><path d="M-17,-4L0,-21L17,-4Z" fill="${TERRA}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><rect x="-3.5" y="4" width="7" height="9" fill="${CREAM}" stroke="${INK}" stroke-width="1.6"/></g>`;
    else h += `<g transform="translate(50 50)"><circle r="15" fill="${TEAL}" stroke="${INK}" stroke-width="2.6"/>${[[-6, -6], [6, -6], [-6, 6], [6, 6]].map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="4.5" fill="${OCHRE}" stroke="${INK}" stroke-width="1.2"/>`).join('')}<circle r="3" fill="${CREAM}"/></g>`;
  }
  const fl = s.flags || {};
  if (fl.hoard) h += `<g transform="translate(50 50)"><circle r="10" fill="${OCHRE}" stroke="${INK}" stroke-width="2.4"/><path d="M-6,3L0,-5L6,3L3,3L0,-1L-3,3Z" fill="${RED}" stroke="${INK}" stroke-width="1"/></g>`;
  if (fl.dragon) h += `<path transform="translate(85 15)" d="M-8,5L0,-7L8,5L4,5L0,-1L-4,5Z" fill="${RED}" stroke="${INK}" stroke-width="2"/>`;
  if (fl.portal) h += `<g transform="translate(15 85)"><circle r="9" fill="${TEAL}" stroke="${INK}" stroke-width="2"/><circle r="4.5" fill="none" stroke="${CREAM}" stroke-width="2"/></g>`;
  if (fl.tunnel) h += `<path transform="translate(85 85)" d="M-8,7V-1A8,8 0 0 1 8,-1V7Z" fill="${INK}" stroke="${CREAM}" stroke-width="1.5"/>`;
  h += '</g>';
  const mk = { inns: `<circle cx="9" cy="9" r="4" fill="${OCHRE}" stroke="${INK}" stroke-width="1.4"/>`, traders: `<rect x="5" y="5" width="8" height="8" fill="${TEAL}" stroke="${INK}" stroke-width="1.4"/>`, dragon: `<path d="M4,13L9,4L14,13Z" fill="${RED}" stroke="${INK}" stroke-width="1.4"/>` }[def.exp];
  if (mk) h += mk;
  return h + '</symbol>';
}
function ensureSym(id, rot) {
  const k = id + '-' + rot;
  if (sym.has(k)) return;
  sym.add(k);
  $('#defs').insertAdjacentHTML('beforeend', symbolHTML(id, rot));
}
const symUse = (id, rot, extra = '') => { ensureSym(id, rot); return `<use href="#t-${id}-${rot}" width="100" height="100" ${extra}/>`; };

// figures
const FP = {
  meeple: ['<path d="M0,-2L10,4L6,6L5,5L7,12L-7,12L-5,5L-6,6L-10,4Z"/>', '<circle cx="0" cy="-7" r="5"/>'],
  abbot: ['<path d="M-6,-4H6L8,12H-8Z"/>', '<circle cx="0" cy="-8" r="4.5"/>', '<path d="M-5.5,-11L0,-20L5.5,-11Z"/>'],
  builder: ['<path d="M-6,6H6L-6,-8Z"/>'],
  pig: ['<circle r="6"/>', '<path d="M-6,-3L-5,-9L-1,-5ZM6,-3L5,-9L1,-5Z"/>'],
};
function figSVG(kind, color, scale = 1) {
  const parts = FP[kind === 'large' ? 'meeple' : kind];
  const k = kind === 'large' ? 1.4 : kind === 'builder' || kind === 'pig' ? 0.75 : 1;
  const sh = (a) => parts.map(p => p.replace('/>', ` ${a}/>`)).join('');
  return `<g transform="scale(${f1(k * scale)})">${sh(`fill="${color}" stroke="${CREAM}" stroke-width="5.5" stroke-linejoin="round"`)}${sh(`fill="${color}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"`)}${kind === 'large' ? `<circle cy="7" r="1.8" fill="${CREAM}"/>` : ''}${kind === 'abbot' ? `<path d="M0,-3V8M-3,1H3" stroke="${CREAM}" stroke-width="1.6"/>` : ''}</g>`;
}
const miniFig = (kind, c) => `<svg viewBox="-13 -22 26 36">${figSVG(kind, c, kind === 'meeple' ? 1.1 : 1)}</svg>`;
const DRAGON = `<g><path d="M-22,12L0,-24L22,12L10,12L0,-6L-10,12Z" fill="${RED}" stroke="${CREAM}" stroke-width="6" stroke-linejoin="round"/><path d="M-22,12L0,-24L22,12L10,12L0,-6L-10,12Z" fill="${RED}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M-14,20L0,0L14,20L7,20L0,9L-7,20Z" fill="#ff7a4a" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><path d="M-5,26L0,16L5,26Z" fill="${RED}" stroke="${INK}" stroke-width="2"/><path d="M0,-14L3,-10L0,-6L-3,-10Z" fill="${CREAM}" stroke="${INK}" stroke-width="1.2"/></g>`;
const FAIRY = `<g><path d="M0,-11L7,0L0,11L-7,0Z" fill="#fff" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/><path d="M0,-4L2,0L0,4L-2,0Z" fill="${OCHRE}"/><path d="M11,-9V-3M8,-6H14" stroke="${INK}" stroke-width="1.6"/></g>`;

// ---------------------------------------------------------------- camera
const svg = $('#board'), stage = $('#stage');
const cur = { x: 50, y: 50, s: 0.9 }, tgt = { x: 50, y: 50, s: 0.9 };
let W = 800, H = 600, camDirty = true, lastT = performance.now();
function setVB() {
  W = stage.clientWidth || 800; H = stage.clientHeight || 600;
  svg.setAttribute('viewBox', `${f1(cur.x - W / cur.s / 2)} ${f1(cur.y - H / cur.s / 2)} ${f1(W / cur.s)} ${f1(H / cur.s)}`);
}
new ResizeObserver(() => { camDirty = true; }).observe(stage);
function loop(t) {
  const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
  const k = 1 - Math.exp(-dt * 11);
  const dx = tgt.x - cur.x, dy = tgt.y - cur.y, ds = Math.log(tgt.s / cur.s);
  if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05 || Math.abs(ds) > 0.0005) {
    const kk = speedI === 3 ? 1 : k;
    cur.x += dx * kk; cur.y += dy * kk; cur.s *= Math.exp(ds * kk); camDirty = true;
  }
  if (camDirty) { camDirty = false; setVB(); positionMarks(); }
  requestAnimationFrame(loop);
}
const clampS = s => Math.max(0.18, Math.min(2.7, s));
const toWorld = (sx, sy, c = cur) => [c.x + (sx - W / 2) / c.s, c.y + (sy - H / 2) / c.s];
const toScreen = (wx, wy) => [(wx - cur.x) * cur.s + W / 2, (wy - cur.y) * cur.s + H / 2];
function zoomAt(f, sx = W / 2, sy = H / 2) {
  const s2 = clampS(tgt.s * f), [wx, wy] = toWorld(sx, sy, tgt);
  tgt.s = s2; tgt.x = wx - (sx - W / 2) / s2; tgt.y = wy - (sy - H / 2) / s2;
}
function fit() {
  if (!g) return;
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (const t of g.tiles.values()) { a = Math.min(a, t.x); b = Math.min(b, t.y); c = Math.max(c, t.x + 1); d = Math.max(d, t.y + 1); }
  W = stage.clientWidth; H = stage.clientHeight;
  const bw = (c - a + 1.6) * 100, bh = (d - b + 1.6) * 100 + 130;
  tgt.s = clampS(Math.min(W / bw, H / bh, 1.1));
  tgt.x = (a + c) * 50; tgt.y = (b + d) * 50 + 40 / tgt.s * 0.5;
}
function ensureVisible(wx, wy) {
  const [sx, sy] = toScreen(wx, wy);
  const mx = Math.min(140, W * 0.25), my = Math.min(150, H * 0.3);
  if (sx < mx || sx > W - mx || sy < 90 || sy > H - my - 60) {
    const [tx, ty] = [wx, wy];
    tgt.x = tx; tgt.y = ty + 40 / tgt.s;
  }
}
// pointer
const ptrs = new Map();
let drag = null, pinch = null;
svg.addEventListener('pointerdown', e => {
  svg.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
  if (ptrs.size === 1) drag = { x: e.offsetX, y: e.offsetY, moved: 0, t: performance.now() };
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; drag = null; }
});
svg.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId);
  if (!p) { hover(e); return; }
  if (pinch && ptrs.size === 2) {
    p.x = e.offsetX; p.y = e.offsetY;
    const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const f = d / pinch.d; pinch.d = d;
    const [wx, wy] = toWorld(mx, my), s2 = clampS(cur.s * f);
    cur.s = tgt.s = s2; cur.x = tgt.x = wx - (mx - W / 2) / s2; cur.y = tgt.y = wy - (my - H / 2) / s2; camDirty = true;
    return;
  }
  if (!drag) return;
  const dx = e.offsetX - p.x, dy = e.offsetY - p.y; p.x = e.offsetX; p.y = e.offsetY;
  drag.moved += Math.abs(dx) + Math.abs(dy);
  if (drag.moved > 6) {
    cur.x -= dx / cur.s; cur.y -= dy / cur.s; tgt.x = cur.x; tgt.y = cur.y; tgt.s = cur.s; camDirty = true;
  }
});
const endP = e => {
  const had = ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (had && drag && ptrs.size === 0 && e.type === 'pointerup' && drag.moved <= 6) clickAt(e.offsetX, e.offsetY, e.pointerType);
  if (ptrs.size === 0) drag = null;
};
svg.addEventListener('pointerup', endP); svg.addEventListener('pointercancel', endP);
svg.addEventListener('wheel', e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0016), e.offsetX, e.offsetY); }, { passive: false });

// ---------------------------------------------------------------- board render
const L = id => document.getElementById(id);
function addEl(parent, tag, attrs = {}, html = '') {
  const el = document.createElementNS(NS, tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  if (html) el.innerHTML = html;
  parent.appendChild(el); return el;
}
function renderTiles(animate) {
  for (const t of g.tiles.values()) {
    const k = t.x + ',' + t.y;
    if (tileEls.has(k)) continue;
    ensureSym(t.id, t.rot);
    const u = addEl(L('gTiles'), 'use', { href: `#t-${t.id}-${t.rot}`, x: t.x * 100, y: t.y * 100, width: 100, height: 100 });
    tileEls.set(k, u);
    if (animate) u.animate([{ opacity: 0, transform: 'translate(0px,-22px)' }, { opacity: 1, transform: 'translate(0,0)' }], { duration: 380 * T(), easing: 'cubic-bezier(.2,1.2,.4,1)' });
  }
  const lp = g.lastPlaced;
  const gf = L('gFeat');
  gf.querySelectorAll('.lastp').forEach(n => n.remove());
  if (lp) for (const c of lp.cells) addEl(gf, 'rect', { class: 'lastp', x: c.x * 100 + 3, y: c.y * 100 + 3, width: 94, height: 94, fill: 'none', stroke: OCHRE, 'stroke-width': 3.5, 'stroke-dasharray': '10 6', 'pointer-events': 'none' });
}
const figPos = f => {
  const t = g.tileAt(f.x, f.y); if (!t) return [f.x * 100 + 50, f.y * 100 + 50];
  const a = tileShapes(t.id, t.rot).anchors[f.f] || [0.5, 0.5];
  return [f.x * 100 + a[0] * 100, f.y * 100 + a[1] * 100];
};
function syncFigs(list) {
  const ids = new Set(list.map(f => f.id));
  for (const [id, el] of figEls) if (!ids.has(id)) { figEls.delete(id); const a = el.animate([{ opacity: 1, transform: el.dataset.tf + ' scale(1)' }, { opacity: 0, transform: el.dataset.tf + ' scale(2) rotate(40deg)' }], { duration: 400 * T() }); a.onfinish = () => el.remove(); }
  for (const f of list) {
    if (figEls.has(f.id)) continue;
    const [x, y] = figPos(f);
    const off = f.kind === 'builder' ? [-14, 9] : f.kind === 'pig' ? [14, 9] : [0, 0];
    const col = g.players[f.owner].color;
    const el = addEl(L('gFigs'), 'g', { 'pointer-events': 'none' }, figSVG(f.kind, col));
    el.dataset.tf = `translate(${f1(x + off[0])}px,${f1(y + off[1])}px)`;
    el.style.transform = el.dataset.tf;
    el.animate([{ transform: el.dataset.tf + ' scale(0.2)', opacity: 0 }, { transform: el.dataset.tf + ' scale(1.25)', opacity: 1 }, { transform: el.dataset.tf + ' scale(1)' }], { duration: 420 * T() });
    figEls.set(f.id, el);
  }
  // fairy
  const fig = g.fairy != null ? g.figures.find(f => f.id === g.fairy) : null;
  if (fig) {
    const [x, y] = figPos(fig);
    if (!fairyEl) { fairyEl = addEl(L('gFx'), 'g', { 'pointer-events': 'none' }, `<g class="bob">${FAIRY}</g>`); fairyEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 * T() }); }
    fairyEl.style.transform = `translate(${f1(x + 13)}px,${f1(y - 16)}px)`;
  } else if (fairyEl) { fairyEl.remove(); fairyEl = null; }
}
const DV = [[0, -1], [1, 0], [0, 1], [-1, 0]];
function setDragon(x, y, dir, anim) {
  if (!dragonEl) { dragonEl = addEl(L('gFx'), 'g', { 'pointer-events': 'none' }, `<g class="rot" style="transition:transform .25s">${DRAGON}</g>`); }
  dragonEl.style.display = '';
  dragonEl.style.transform = `translate(${x * 100 + 50}px,${y * 100 + 50}px)`;
  dragonEl.firstChild.style.transform = `rotate(${(dir ?? 0) * 90}deg)`;
  if (anim) dragonEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 * T() });
}
function drawDragon() {
  if (dragonLocked) return;
  if (g.dragon) setDragon(g.dragon.x, g.dragon.y, g.dragon.dir, false);
  else if (dragonEl) dragonEl.style.display = 'none';
}
function featCells(x, y, f) {
  const an = g.analyze(), info = an.feats.get(an.rootOf(x, y, f));
  return info ? [...info.cells] : [];
}

// overlays: spots, ghost, markers
function buildSpots() {
  spots = []; spotMap = new Map(); markers = [];
  if (!g || busy) return;
  if (g.phase === 'place') {
    for (const p of g.legalPlacements()) {
      const k = p.x + ',' + p.y; let s = spotMap.get(k);
      if (!s) { s = { x: p.x, y: p.y, rots: [], cells: {} }; spotMap.set(k, s); spots.push(s); }
      s.rots.push(p.rot); s.cells[p.rot] = p.cells;
    }
  } else if (g.phase === 'dragonReturn') {
    for (const t of g.hoardTiles()) { const s = { x: t.x, y: t.y, rots: [0], cells: { 0: [{ x: t.x, y: t.y }] } }; spotMap.set(t.x + ',' + t.y, s); spots.push(s); }
  } else if (g.phase === 'meeple') buildMeepleMarkers();
  else if (g.phase === 'dragonOrient') {
    const d = g.dragon;
    g.dragonOptions().forEach((dir, i) => markers.push({ wx: d.x * 100 + 50 + DV[dir][0] * 40, wy: d.y * 100 + 50 + DV[dir][1] * 40, label: '', dir, arrow: true, act: () => act(() => g.orientDragon(dir)) }));
  } else if (g.phase === 'fairy') {
    g.fairyOptions().forEach(f => { const [x, y] = figPos(f); markers.push({ wx: x, wy: y - 18, label: '', fig: f, act: () => act(() => g.placeFairy(f.id)) }); });
  }
  if (g.phase === 'place' || g.phase === 'dragonReturn') {
    if (!spots.length) sel = null;
    else {
      const ref = g.lastPlaced ? [g.lastPlaced.x, g.lastPlaced.y] : [0, 0];
      let best = spots[0], bd = 1e9;
      for (const s of spots) { const d = (s.x - ref[0]) ** 2 + (s.y - ref[1]) ** 2; if (d < bd) { bd = d; best = s; } }
      selectSpot(best, false);
    }
  } else sel = null;
}
function buildMeepleMarkers() {
  const opts = g.meepleOptions(), kinds = [...new Set(opts.filter(o => o.kind !== 'abbotReturn').map(o => o.kind))];
  if (!kinds.includes(mKind)) mKind = kinds.includes('meeple') ? 'meeple' : kinds[0];
  const list = opts.filter(o => o.kind === mKind).sort((a, b) => (a.portal - b.portal));
  list.forEach((o, i) => {
    const t = g.tileAt(o.x, o.y), a = tileShapes(t.id, t.rot).anchors[o.f];
    markers.push({ wx: o.x * 100 + a[0] * 100, wy: o.y * 100 + a[1] * 100, label: i < 9 ? String(i + 1) : '·', opt: o, act: () => placeOpt(o) });
  });
  markers.kinds = kinds; markers.opts = opts;
}
function placeOpt(o) { const b = wantB && o.builder, p = wantP && o.pig; act(() => g.placeMeeple(o, { builder: b, pig: p })); }
function selectSpot(s, lock) {
  let rot = s.rots.includes(prefRot) ? prefRot : null;
  if (rot === null) { for (let i = 1; i <= 4; i++) { const r = (prefRot + i) % 4; if (s.rots.includes(r)) { rot = r; break; } } }
  sel = { x: s.x, y: s.y, rot, locked: lock, spot: s };
  drawOverlays(); renderDock();
}
function drawOverlays() {
  const gh = L('gHl'), gg = L('gGhost'), gm = L('gMarks'), gf = L('gFeat');
  gh.innerHTML = ''; gg.innerHTML = ''; gm.innerHTML = '';
  gf.querySelectorAll('.hv').forEach(n => n.remove());
  if (!g || busy) return;
  const col = g.currentPlayer.color;
  for (const s of spots) {
    const on = sel && sel.x === s.x && sel.y === s.y;
    if (on) continue;
    addEl(gh, 'rect', { x: s.x * 100 + 8, y: s.y * 100 + 8, width: 84, height: 84, fill: TEAL, 'fill-opacity': 0.16, stroke: TEAL, 'stroke-width': 3, 'stroke-dasharray': '9 7', rx: 0 });
    addEl(gh, 'path', { d: `M${s.x * 100 + 50},${s.y * 100 + 38}L${s.x * 100 + 62},${s.y * 100 + 50}L${s.x * 100 + 50},${s.y * 100 + 62}L${s.x * 100 + 38},${s.y * 100 + 50}Z`, fill: TEAL, opacity: 0.55 });
  }
  if (sel && g.phase === 'place') {
    const cells = sel.spot.cells[sel.rot];
    for (const c of cells) {
      gg.insertAdjacentHTML('beforeend', `<g transform="translate(${c.x * 100} ${c.y * 100})" opacity=".88">${symUse(c.id, sel.rot)}</g>`);
      addEl(gg, 'rect', { class: 'pulse', x: c.x * 100 + 2, y: c.y * 100 + 2, width: 96, height: 96, fill: 'none', stroke: sel.locked ? OCHRE : col, 'stroke-width': 5 });
    }
    gg.insertAdjacentHTML('beforeend', `<g transform="translate(${sel.x * 100 + 100} ${sel.y * 100 + 2})"><text x="-4" y="12" text-anchor="end" font-family="Space Grotesk" font-weight="700" font-size="13" fill="${INK}" stroke="${CREAM}" stroke-width="4" paint-order="stroke">${sel.spot.rots.indexOf(sel.rot) + 1}/${sel.spot.rots.length}</text></g>`);
  } else if (sel && g.phase === 'dragonReturn') {
    addEl(gg, 'rect', { class: 'pulse', x: sel.x * 100 + 2, y: sel.y * 100 + 2, width: 96, height: 96, fill: 'none', stroke: OCHRE, 'stroke-width': 6 });
  }
  if (sel && g.phase === 'dragonReturn') for (const s of spots) if (s !== sel.spot) addEl(gh, 'rect', { x: s.x * 100 + 6, y: s.y * 100 + 6, width: 88, height: 88, fill: OCHRE, 'fill-opacity': 0.2, stroke: OCHRE, 'stroke-width': 3, 'stroke-dasharray': '9 7' });
  markers.forEach((m, i) => {
    const hov = i === hoverMarker;
    const k = hov ? 1.2 : 1;
    let inner;
    if (m.arrow) inner = `<g transform="rotate(${m.dir * 90})"><path d="M0,-20L18,10H6V18H-6V10H-18Z" fill="${OCHRE}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/></g><text y="5" text-anchor="middle" font-family="Space Grotesk" font-weight="700" font-size="0"></text>`;
    else inner = `<circle r="13" fill="${CREAM}" stroke="${col}" stroke-width="5"/><circle r="13" fill="none" stroke="${INK}" stroke-width="1.5" r="16"/><text y="5.5" text-anchor="middle" font-family="Space Grotesk" font-weight="700" font-size="16" fill="${INK}">${m.label}</text>`;
    const el = addEl(gm, 'g', { class: 'mk', 'data-i': i }, inner);
    el.style.transform = `translate(${f1(m.wx)}px,${f1(m.wy)}px) scale(${k})`;
    if (!m.arrow) el.firstChild.classList.add('pulse');
    m.el = el;
    if (hov && m.opt) for (const c of featCells(m.opt.x, m.opt.y, m.opt.f)) addEl(gf, 'rect', { class: 'hv', x: c.split(',')[0] * 100 + 4, y: c.split(',')[1] * 100 + 4, width: 92, height: 92, fill: col, 'fill-opacity': 0.25, stroke: col, 'stroke-width': 4, 'pointer-events': 'none' });
  });
}
function positionMarks() { /* markers live in world space; nothing to do */ }

function hover(e) {
  if (!g || busy || e.pointerType === 'touch') return;
  const [wx, wy] = toWorld(e.offsetX, e.offsetY);
  let hm = -1, bd = (22 / cur.s) ** 2;
  markers.forEach((m, i) => { const d = (m.wx - wx) ** 2 + (m.wy - wy) ** 2; if (d < bd) { bd = d; hm = i; } });
  if (hm !== hoverMarker) { hoverMarker = hm; svg.style.cursor = hm >= 0 ? 'pointer' : ''; drawOverlays(); }
  if ((g.phase === 'place' || g.phase === 'dragonReturn') && !(sel && sel.locked)) {
    const s = spotMap.get(Math.floor(wx / 100) + ',' + Math.floor(wy / 100));
    if (s && !(sel && sel.spot === s)) selectSpot(s, false);
  }
}
function clickAt(sx, sy) {
  if (!g || busy || !humanTurn()) return;
  const [wx, wy] = toWorld(sx, sy);
  if (markers.length) {
    let hm = -1, bd = (24 / cur.s) ** 2;
    markers.forEach((m, i) => { const d = (m.wx - wx) ** 2 + (m.wy - wy) ** 2; if (d < bd) { bd = d; hm = i; } });
    if (hm >= 0) { markers[hm].act(); return; }
  }
  if (g.phase === 'place' || g.phase === 'dragonReturn') {
    const cx = Math.floor(wx / 100), cy = Math.floor(wy / 100);
    if (sel && sel.locked && g.phase === 'place' && sel.spot.cells[sel.rot].some(c => c.x === cx && c.y === cy)) return confirm();
    const s = spotMap.get(cx + ',' + cy);
    if (s) { if (sel && sel.locked && sel.spot === s) return confirm(); selectSpot(s, true); }
  }
}
function confirm() {
  if (!sel || busy) return;
  const { x, y, rot } = sel;
  if (g.phase === 'place') act(() => g.placeTile(x, y, rot));
  else if (g.phase === 'dragonReturn') act(() => g.returnDragon(x, y));
}
function rotate() {
  if (g.phase !== 'place') return;
  if (sel) { const r = sel.spot.rots, nx = r[(r.indexOf(sel.rot) + 1) % r.length]; prefRot = sel.rot = nx; }
  else prefRot = (prefRot + 1) % 4;
  drawOverlays(); renderDock();
}
function moveSel(dir) {
  if (!spots.length) return;
  if (!sel) return selectSpot(spots[0], true);
  const [dx, dy] = DIRS[dir];
  let best = null, bs = 1e9;
  for (const s of spots) {
    const rx = s.x - sel.x, ry = s.y - sel.y, al = rx * dx + ry * dy, pp = Math.abs(rx * dy - ry * dx);
    if (al <= 0) continue;
    const sc = al + pp * 1.6 + (pp > al * 2 ? 8 : 0);
    if (sc < bs) { bs = sc; best = s; }
  }
  if (best) { selectSpot(best, true); ensureVisible(best.x * 100 + 50, best.y * 100 + 50); }
  else svg.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 160 });
}

// ---------------------------------------------------------------- UI: pods, dock, timeline
function humanTurn() { return g && g.phase !== 'over' && !g.currentPlayer.bot && !auto; }
function renderPods() {
  $('#pods').innerHTML = g.players.map((p, i) => {
    const s = p.supply, cur = i === g.current;
    const sup = `<span>${miniFig('meeple', p.color)}${s.meeple}</span>` + (g.exp.inns ? `<span>${miniFig('large', p.color)}${s.large}</span>` : '') + (g.exp.abbot ? `<span>${miniFig('abbot', p.color)}${s.abbot}</span>` : '') + (g.exp.traders ? `<span>${miniFig('builder', p.color)}${s.builder}</span><span>${miniFig('pig', p.color)}${s.pig}</span>` : '');
    const gd = g.exp.traders && i === focusP ? `<div class="gd">&#127859; ${p.goods.chicken} &nbsp;&#9776; ${p.goods.grain} &nbsp;&#9670; ${p.goods.cloth}</div>` : '';
    return `<div class="pod ${cur ? 'cur' : ''} ${i === focusP ? 'foc' : ''}" style="--c:${p.color}" id="pod${i}"><div class="col"></div><div class="in"><div class="nm">${esc(p.name)}${p.bot ? ' &middot; bot' : ''}</div><div class="sc" id="sc${i}">${disp[i] ?? 0}</div><div class="sup">${sup}</div>${gd}</div></div>`;
  }).join('');
}
function renderDock() {
  const d = $('#dock');
  if (!g) return;
  const p = g.currentPlayer;
  const ph = g.phase;
  let id = g.tile, rot = sel ? sel.rot : prefRot, pair = null;
  if (!id && g.lastPlaced) { const t = g.tileAt(g.lastPlaced.x, g.lastPlaced.y); if (t) { id = t.id; rot = t.rot; } }
  let pv = '';
  if (id) {
    ensureSym(id, rot);
    const pr = TILES[id].pair;
    if (pr) { ensureSym(pr, rot); const o = [[1, 0], [0, 1], [-1, 0], [0, -1]][rot]; pv = `<svg viewBox="${Math.min(0, o[0] * 100)} ${Math.min(0, o[1] * 100)} ${100 + Math.abs(o[0]) * 100} ${100 + Math.abs(o[1]) * 100}"><use href="#t-${id}-${rot}" width="100" height="100"/><use href="#t-${pr}-${rot}" x="${o[0] * 100}" y="${o[1] * 100}" width="100" height="100"/></svg>`; }
    else pv = `<svg viewBox="0 0 100 100"><use href="#t-${id}-${rot}" width="100" height="100"/></svg>`;
  }
  const mine = humanTurn();
  let title = '', hint = '', btns = '';
  const who = `<em style="--c:${p.color}">${esc(p.name)}</em>`;
  if (busy) { title = who + 'Scoring…'; }
  else if (ph !== 'over' && !mine) { title = who + (auto ? 'Auto-play' : 'Bot thinking…'); hint = 'Press A to take over.'; }
  else if (ph === 'place') {
    title = who + 'Place the tile';
    hint = sel ? (sel.locked ? 'Locked. Rotate, move with arrows, Enter to place.' : 'Click to lock the spot, click again to place.') : 'No spot.';
    btns = `<button class="btn" data-a="rot">Rotate<kbd>Space</kbd></button><button class="btn pri" data-a="place">Place<kbd>Enter</kbd></button>`;
  } else if (ph === 'meeple') {
    title = who + 'Add a figure?';
    const kinds = markers.kinds || [], opts = markers.opts || [];
    hint = 'Numbers pick a spot. 0 skips.';
    btns = kinds.length > 1 ? kinds.map(k => `<button class="btn ${k === mKind ? 'on' : ''}" data-a="kind" data-k="${k}">${k}</button>`).join('') : '';
    if (opts.some(o => o.builder)) btns += `<button class="btn ${wantB ? 'on' : ''}" data-a="b">+ Builder<kbd>B</kbd></button>`;
    if (opts.some(o => o.pig)) btns += `<button class="btn ${wantP ? 'on' : ''}" data-a="p">+ Pig<kbd>P</kbd></button>`;
    if (opts.some(o => o.kind === 'abbotReturn')) btns += `<button class="btn" data-a="recall">Recall abbot<kbd>X</kbd></button>`;
    btns += `<button class="btn" data-a="skip">Skip<kbd>0</kbd></button>`;
  } else if (ph === 'dragonOrient') { title = who + 'Aim the dragon'; hint = 'Arrow keys or click an arrow.'; }
  else if (ph === 'dragonReturn') { title = who + 'Return the dragon'; hint = 'Pick a hoard: arrows + Enter.'; btns = `<button class="btn pri" data-a="place">Return here<kbd>Enter</kbd></button>`; }
  else if (ph === 'fairy') { title = who + 'Call the fairy'; hint = 'Pick a figure (1-9) or skip with 0.'; btns = `<button class="btn" data-a="fskip">Skip<kbd>0</kbd></button>`; }
  else if (ph === 'over') { title = 'Game over'; btns = `<button class="btn pri" data-a="final">Results</button>`; }
  d.innerHTML = `<div class="pv">${pv}</div><div class="bd"><div class="ph">${title}</div><div class="ht">${hint}</div><div class="bt">${btns}</div></div>`;
  $('#tleft').textContent = g.tilesLeft + (g.tile ? 1 : 0);
  $('#tbar').style.width = Math.max(0, 100 - (g.tilesLeft / (setup._total || 1)) * 100) + '%';
}
$('#dock').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || busy) return;
  b.blur();
  const a = b.dataset.a;
  if (a === 'rot') rotate();
  else if (a === 'place') confirm();
  else if (a === 'skip') skip();
  else if (a === 'fskip') act(() => g.placeFairy(null));
  else if (a === 'kind') { mKind = b.dataset.k; buildSpots(); drawOverlays(); renderDock(); }
  else if (a === 'b') { wantB = !wantB; renderDock(); }
  else if (a === 'p') { wantP = !wantP; renderDock(); }
  else if (a === 'recall') act(() => g.placeMeeple({ kind: 'abbotReturn' }));
  else if (a === 'final') showFinal();
});
function skip() { if (g.phase === 'meeple') act(() => g.placeMeeple(null)); else if (g.phase === 'fairy') act(() => g.placeFairy(null)); }
function renderTL() {
  $('#tl').innerHTML = tl.slice(0, 80).map(e => {
    const p = e.player >= 0 ? g.players[e.player] : null, c = p ? p.color : INK;
    const th = e.id ? (ensureSym(e.id, e.rot), `<div class="th" style="--c:${c}"><svg viewBox="0 0 100 100"><use href="#t-${e.id}-${e.rot}" width="100" height="100"/></svg></div>`) : `<div class="th fin" style="--c:${INK}">&#9733;</div>`;
    const dl = Object.entries(e.deltas).map(([pi, v]) => `<s style="--c:${g.players[pi].color}">+${v}</s>`).join('');
    return `<li style="--c:${c}">${th}<div><div class="tt">${e.id ? '#' + e.n + ' ' : ''}<span>${esc(e.title || p.name)}</span></div><div class="tn">${e.notes.map(esc).join(' &middot; ')}</div><div class="td">${dl}</div></div></li>`;
  }).join('');
}

// ---------------------------------------------------------------- events & animation
const flashLayer = () => L('gFeat');
function cellsCentroid(cells) { let x = 0, y = 0; for (const c of cells) { const [a, b] = c.split(',').map(Number); x += a * 100 + 50; y += b * 100 + 50; } return [x / cells.length, y / cells.length]; }
function tweenScore(p, to, ms) {
  const from = disp[p] ?? 0; disp[p] = to;
  const el = $('#sc' + p); if (!el) return;
  const t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / Math.max(30, ms)); el.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); else el.textContent = to; };
  requestAnimationFrame(step);
  el.animate([{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 400 });
}
async function playScore(e) {
  if (!e.players.length) return;
  const k = e.final ? 0.4 : 1, tt = ms => wait(ms * k);
  const cols = e.players.map(p => g.players[p].color);
  let cen = null;
  if (e.cells.length) {
    cen = cellsCentroid(e.cells);
    if (!e.final) ensureVisible(cen[0], cen[1]);
    const [lx, ly] = cellsCentroid([e.cells[0]]);
    const sorted = [...e.cells].sort((a, b) => { const A = a.split(',').map(Number), B = b.split(',').map(Number); return Math.hypot(A[0] * 100 + 50 - lx, A[1] * 100 + 50 - ly) - Math.hypot(B[0] * 100 + 50 - lx, B[1] * 100 + 50 - ly); });
    sorted.slice(0, 60).forEach((c, i) => {
      const [cx, cy] = c.split(',').map(Number);
      for (let sub = 0; sub < 4; sub++) {
        const r = addEl(flashLayer(), 'rect', { x: cx * 100 + (sub % 2) * 50 + 2.5, y: cy * 100 + ((sub / 2) | 0) * 50 + 2.5, width: 45, height: 45, fill: cols[(i + sub) % cols.length], stroke: INK, 'stroke-width': 3, 'pointer-events': 'none' });
        r.style.transformBox = 'fill-box'; r.style.transformOrigin = 'center';
        const an = r.animate([{ opacity: 0, transform: 'scale(.2) rotate(-30deg)' }, { opacity: 0.95, transform: 'scale(1)', offset: 0.35 }, { opacity: 0.95, transform: 'scale(1)', offset: 0.7 }, { opacity: 0, transform: 'scale(.9)' }], { duration: 900 * T() * k, delay: (i * 70 + sub * 45) * T() * k, fill: 'both' });
        an.onfinish = () => r.remove();
      }
    });
  }
  // counter
  const box = document.createElement('div'); box.className = 'bigcount';
  box.innerHTML = e.players.map(p => `<span style="--c:${g.players[p].color}">+<i style="font-style:normal">0</i></span>`).join('') + `<small>${e.feature}${e.final ? ' &middot; final' : ''}</small>`;
  stage.appendChild(box);
  const [sx, sy] = cen ? toScreen(cen[0], cen[1]) : [W / 2, H / 2];
  box.style.left = Math.max(80, Math.min(W - 80, sx)) + 'px'; box.style.top = Math.max(90, Math.min(H - 190, sy)) + 'px';
  await tt(e.cells.length ? 150 + Math.min(e.cells.length, 8) * 40 : 0);
  box.animate([{ opacity: 0, transform: 'translate(-50%,-50%) scale(.4)' }, { opacity: 1, transform: 'translate(-50%,-50%) scale(1)' }], { duration: 260 * T() * k, easing: 'cubic-bezier(.2,1.4,.4,1)' });
  const cnt = 250 + Math.min(700, e.points * 35);
  const t0 = performance.now(), dur = cnt * T() * k;
  const is = box.querySelectorAll('i');
  if (!turbo) await new Promise(res => { const st = t => { const q = Math.min(1, (t - t0) / Math.max(20, dur)); is.forEach(i => i.textContent = Math.round(e.points * (1 - (1 - q) ** 3))); q < 1 ? setTimeout(() => st(performance.now()), 16) : res(); }; st(performance.now()); });
  e.players.forEach(p => tweenScore(p, g.players[p].score - (pendingFuture[p] || 0) , 500 * T() * k));
  await tt(320);
  const pod = $('#pod' + e.players[0]);
  if (pod) { const a = pod.getBoundingClientRect(), b = stage.getBoundingClientRect(); const bb = box.getBoundingClientRect(); const dx = a.left + a.width / 2 - (bb.left + bb.width / 2), dy = a.top + a.height / 2 - (bb.top + bb.height / 2); box.animate([{ opacity: 1, transform: 'translate(-50%,-50%)' }, { opacity: 0, transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.2)` }], { duration: 450 * T() * k, easing: 'ease-in', fill: 'forwards' }); await tt(450); }
  box.remove();
}
let pendingFuture = [];
async function playDragon(e) {
  dragonLocked = true;
  const path = e.path;
  setDragon(path[0][0], path[0][1], null, false);
  await wait(350);
  const removedAt = new Map();
  for (const r of e.removed) { const k = r.x + ',' + r.y; (removedAt.get(k) || removedAt.set(k, []).get(k)).push(r); }
  for (let i = 1; i < path.length; i++) {
    const [px, py] = path[i - 1], [x, y] = path[i];
    const dir = DV.findIndex(v => v[0] === x - px && v[1] === y - py);
    dragonEl.firstChild.style.transform = `rotate(${dir * 90}deg)`;
    const from = dragonEl.style.transform, to = `translate(${x * 100 + 50}px,${y * 100 + 50}px)`;
    dragonEl.style.transform = to;
    dragonEl.animate([{ transform: from }, { transform: to }], { duration: 420 * T(), easing: 'ease-in-out' });
    ensureVisible(x * 100 + 50, y * 100 + 50);
    await wait(430);
    for (const r of removedAt.get(x + ',' + y) || []) {
      const el = figEls.get(r.id); if (el) { figEls.delete(r.id); const a = el.animate([{ opacity: 1, transform: el.dataset.tf + ' scale(1)' }, { opacity: 0, transform: el.dataset.tf + ' scale(2.4) rotate(120deg)' }], { duration: 500 * T() }); a.onfinish = () => el.remove(); }
    }
    await wait(120);
  }
  await wait(200);
}
function pushEntry(player, id, rot) { curEntry = { n: ++tn, player, id, rot, deltas: {}, notes: [] }; tl.unshift(curEntry); return curEntry; }
const cat = f => ({ garden: 'monastery' }[f] || f);
async function playEvents(evs) {
  // future score offsets so rolling counters show incrementally
  const fut = g.players.map(() => 0);
  const pts = g.players.map(() => 0);
  for (const e of evs) if (e.type === 'score') for (const p of e.players) pts[p] += e.points;
  const rem = [...pts];
  for (const e of evs) {
    if (e.type === 'place') { pushEntry(e.player, e.id, e.rot); renderTL(); ensureVisible(e.x * 100 + 50, e.y * 100 + 50); await wait(350); }
    else if (e.type === 'discard') { tl.unshift({ n: ++tn, player: g.current, id: e.id, rot: 0, deltas: {}, notes: ['no legal spot, discarded'] }); renderTL(); }
    else if (e.type === 'meeple') { if (curEntry) curEntry.notes.push(e.text.replace(/^.*? places a /, '+ ')); renderTL(); }
    else if (e.type === 'goods' || e.type === 'builder' || e.type === 'fairy' || e.type === 'fairyScare' || e.type === 'dragonPlace' || e.type === 'dragonWakes') {
      if (e.text) { (curEntry || pushEntry(g.current, null, 0)).notes.push(e.text.replace(/^.*?(trades|settles|calls|sets|chases|earns|is)/, (m, a) => a)); renderTL(); }
      if (e.type === 'dragonPlace') { setDragon(e.x, e.y, null, true); await wait(400); }
      if (e.type === 'fairy') await wait(300);
    }
    else if (e.type === 'dragonMove') { if (curEntry) curEntry.notes.push(e.text); renderTL(); await playDragon(e); }
    else if (e.type === 'score') {
      let en = curEntry;
      if (e.final) { en = tl[0] && tl[0].title ? tl[0] : (tl.unshift({ n: ++tn, player: -1, id: null, title: 'Final scoring', deltas: {}, notes: [] }), tl[0]); }
      if (!en) en = pushEntry(g.current, null, 0);
      for (const p of e.players) en.deltas[p] = (en.deltas[p] || 0) + e.points;
      for (const p of e.players) { breakdown[p] = breakdown[p] || {}; breakdown[p][cat(e.feature)] = (breakdown[p][cat(e.feature)] || 0) + e.points; }
      renderTL();
      pendingFuture = rem.map((v, i) => v);
      for (const p of e.players) rem[p] -= e.points;
      pendingFuture = rem;
      await playScore(e);
    }
  }
  pendingFuture = [];
}

// ---------------------------------------------------------------- game flow
async function act(fn) {
  if (busy || !g) return;
  busy = true; clearTimeout(botT);
  const snap = g.figures.map(f => ({ ...f }));
  sel = null; markers = []; hoverMarker = -1; spots = []; spotMap = new Map();
  g._an = null; // core gap: analyze() cache goes stale (see report)
  try { fn(); } catch (err) { console.error(err); busy = false; buildSpots(); drawOverlays(); renderDock(); return; }
  const evs = g.takeEvents();
  renderTiles(true);
  syncFigs([...snap, ...g.figures.filter(f => !snap.some(s => s.id === f.id))]);
  drawOverlays(); renderDock(); renderPods();
  await playEvents(evs);
  dragonLocked = false;
  busy = false;
  disp = g.players.map(p => p.score);
  if (lastTurnP !== g.current) { focusP = g.current; lastTurnP = g.current; }
  syncFigs(g.figures); drawDragon(); renderPods(); buildSpots(); drawOverlays(); renderDock(); renderTL();
  if (g.phase === 'over') { setTimeout(showFinal, 900 * T()); return; }
  schedule();
}
function schedule() {
  clearTimeout(botT);
  if (!g || busy || g.phase === 'over') return;
  if (g.currentPlayer.bot || auto) botT = setTimeout(() => act(() => g.autoStep()), 700 * T());
}
function startGame() {
  clearTimeout(botT);
  $('#setup').classList.add('hidden'); $('#final').classList.add('hidden');
  g = new Game({ players: setup.players.map((p, i) => ({ name: p.name || 'P' + (i + 1), bot: p.bot, color: PAL[i] })), exp: setup.exp });
  setup._total = g.tilesLeft + 1;
  for (const m of [tileEls, figEls]) { for (const el of m.values()) el.remove(); m.clear(); }
  for (const id of ['gHl', 'gGhost', 'gFeat', 'gMarks', 'gFx']) L(id).innerHTML = '';
  dragonEl = fairyEl = null; dragonLocked = false;
  busy = false; auto = false; tl = []; tn = 0; curEntry = null; breakdown = g.players.map(() => ({})); disp = g.players.map(() => 0);
  focusP = 0; lastTurnP = 0; prefRot = 0; mKind = 'meeple'; wantB = wantP = false;
  g.takeEvents();
  renderTiles(false); fit(); cur.x = tgt.x; cur.y = tgt.y; cur.s = tgt.s; camDirty = true;
  updateTools(); renderPods(); buildSpots(); drawOverlays(); renderDock(); renderTL(); schedule();
  if (innerWidth < 900) $('#side').classList.add('shut');
}
function showFinal() {
  const ps = g.players.map((p, i) => ({ p, i, b: breakdown[i] })).sort((a, b) => b.p.score - a.p.score);
  const cats = { road: ['Roads', OCHRE], city: ['Cities', TERRA], monastery: ['Cloisters', TEAL], field: ['Fields', '#7a8f2a'], pig: ['Pigs', '#e8579a'], goods: ['Goods', RIVER], fairy: ['Fairy', '#888'], abbot: ['Abbot', '#555'] };
  const top = ps[0].p.score, winners = ps.filter(x => x.p.score === top).map(x => x.p.name).join(' & ');
  $('#finalCard').innerHTML = `<h2>Final scores</h2><div class="win">&#9733; ${esc(winners)} wins with ${top}</div>` +
    ps.map((x, r) => `<div class="rank"><div class="n">${r + 1}</div><div class="nm" style="border-left:8px solid ${x.p.color};padding-left:6px">${esc(x.p.name)}</div><div class="segs">${Object.entries(x.b).filter(([, v]) => v).map(([k, v]) => `<i title="${k}" style="flex:${v};background:${(cats[k] || ['', '#444'])[1]}">${v}</i>`).join('')}</div><div class="tot">${x.p.score}</div></div>`).join('') +
    `<div class="legend">${Object.values(cats).map(c => `<span><i style="--c:${c[1]}"></i>${c[0]}</span>`).join('')}</div><div class="bt" style="display:flex;gap:8px"><button class="btn" id="fView">View board</button><button class="btn pri" id="fAgain">Play again</button></div>`;
  $('#final').classList.remove('hidden');
  $('#fView').onclick = () => $('#final').classList.add('hidden');
  $('#fAgain').onclick = () => { $('#final').classList.add('hidden'); $('#setup').classList.remove('hidden'); };
}

// ---------------------------------------------------------------- tools, keys, setup
function updateTools() {
  document.querySelector('[data-t=auto]').classList.toggle('on', auto);
  document.querySelector('[data-t=auto]').innerHTML = auto ? '&#10074;&#10074;' : '&#9654;';
  document.querySelector('[data-t=speed]').innerHTML = SPEEDS[speedI] + '&times;';
}
function tool(t) {
  if (t === 'in') zoomAt(1.4); else if (t === 'out') zoomAt(1 / 1.4); else if (t === 'fit') fit();
  else if (t === 'auto') { auto = !auto; updateTools(); renderDock(); schedule(); }
  else if (t === 'speed') { speedI = (speedI + 1) % SPEEDS.length; updateTools(); }
  else if (t === 'help') $('#help').classList.toggle('hidden');
  else if (t === 'new') { clearTimeout(botT); $('#setup').classList.remove('hidden'); }
  else if (t === 'tl') $('#side').classList.toggle('shut');
}
$('#tools').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { b.blur(); tool(b.dataset.t); } });
$('#sideBtn').addEventListener('click', e => { e.target.blur(); tool('tl'); });
$('#help').addEventListener('click', () => $('#help').classList.add('hidden'));
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (!$('#setup').classList.contains('hidden') || !g) return;
  if (e.target.tagName === 'BUTTON') e.target.blur();
  const k = e.key;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (k === '?') { tool('help'); return; }
  if (k === 'Escape') { $('#help').classList.add('hidden'); $('#final').classList.add('hidden'); if (sel) { sel.locked = false; } return; }
  if (k === 'Tab') { e.preventDefault(); focusP = (focusP + 1) % g.players.length; renderPods(); return; }
  if (k === '+' || k === '=') return zoomAt(1.4);
  if (k === '-' || k === '_') return zoomAt(1 / 1.4);
  const kl = k.toLowerCase();
  if (kl === 'c') return fit();
  if (kl === 'a') return tool('auto');
  if (kl === 's') return tool('speed');
  if (kl === 't') return tool('tl');
  if (k.startsWith('Arrow') && e.shiftKey) { e.preventDefault(); const d = 220 / cur.s; const v = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k]; tgt.x += v[0] * d; tgt.y += v[1] * d; return; }
  if (busy || !humanTurn()) return;
  const dir = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 }[k];
  if (dir !== undefined) {
    e.preventDefault();
    if (g.phase === 'place' || g.phase === 'dragonReturn') moveSel(dir);
    else if (g.phase === 'dragonOrient') { const m = markers.find(m => m.dir === dir); if (m) m.act(); }
    return;
  }
  if (k === ' ' || kl === 'r') { e.preventDefault(); rotate(); return; }
  if (k === 'Enter') { e.preventDefault(); confirm(); return; }
  if (/^[1-9]$/.test(k)) { const m = markers[+k - 1]; if (m) m.act(); return; }
  if (k === '0') return skip();
  if (g.phase === 'meeple') {
    if (kl === 'f' && markers.kinds && markers.kinds.length > 1) { mKind = markers.kinds[(markers.kinds.indexOf(mKind) + 1) % markers.kinds.length]; buildSpots(); drawOverlays(); renderDock(); }
    if (kl === 'b') { wantB = !wantB; renderDock(); }
    if (kl === 'p') { wantP = !wantP; renderDock(); }
    if (kl === 'x' && markers.opts.some(o => o.kind === 'abbotReturn')) act(() => g.placeMeeple({ kind: 'abbotReturn' }));
  }
});
function renderSetup() {
  $('#plist').innerHTML = setup.players.map((p, i) => `<div class="prow"><span class="chip">${miniFig('meeple', PAL[i])}</span><input value="${esc(p.name)}" data-i="${i}" maxlength="14"><div class="seg"><button data-h="${i}" class="${p.bot ? '' : 'on'}">Human</button><button data-b="${i}" class="${p.bot ? 'on' : ''}">Bot</button></div>${setup.players.length > 2 ? `<button class="sq" data-rm="${i}">&times;</button>` : ''}</div>`).join('');
  $('#addP').style.display = setup.players.length >= 6 ? 'none' : '';
  const cols = { inns: OCHRE, traders: TEAL, dragon: RED, river: RIVER, abbot: INK };
  const items = [...EXPANSIONS.map(x => [x.key, x.name]), ...MINIS.map(x => [x.key, x.name])];
  $('#exps').innerHTML = items.map(([k, n]) => `<button class="ex ${setup.exp[k] ? 'on' : ''}" data-e="${k}" style="--c:${cols[k]}"><i></i>${n}</button>`).join('');
}
$('#setup').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.h !== undefined) setup.players[+d.h].bot = false;
  else if (d.b !== undefined) setup.players[+d.b].bot = true;
  else if (d.rm !== undefined) setup.players.splice(+d.rm, 1);
  else if (d.e) setup.exp[d.e] = !setup.exp[d.e];
  else if (b.id === 'addP') setup.players.push({ name: 'Bot ' + (setup.players.length + 1), bot: true });
  else if (b.id === 'start') return startGame();
  renderSetup();
});
$('#setup').addEventListener('input', e => { if (e.target.dataset.i) setup.players[+e.target.dataset.i].name = e.target.value; });
renderSetup();
requestAnimationFrame(loop);
window.__d = { setTurbo: v => { turbo = v; }, get g() { return g; }, startGame, setup, act, tool, setSpeed: i => { speedI = i; updateTools(); } };

import { Game, COLORS, DIRS } from '../../core/engine.js';
import { TILES, EXPANSIONS, MINIS, GOODS } from '../../core/tiles.js';
import { tileShapes } from '../../core/shapes.js';
import { DEFS, tileSymbol } from './art.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const table = $('#table'), world = $('#world');
const L = {}; for (const n of ['shadows', 'tiles', 'hl', 'zones', 'ghost', 'figs', 'fx']) L[n] = $('#' + n);
$('#gdefs').innerHTML = DEFS;
{
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='280' height='280'><filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='.9 .3' numOctaves='3' seed='6' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .3  0 0 0 0 .26  0 0 0 0 .2  0 0 0 1.3 -.55'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`;
  $('#grain').style.backgroundImage = `url("data:image/svg+xml,${svg.replace(/</g, '%3C').replace(/>/g, '%3E')}")`;
}
const key = (x, y) => `${x},${y}`;
const sleep = ms => new Promise(r => setTimeout(r, speed >= 30 ? 0 : ms / speed));
// A throttled or hidden tab can freeze the animation clock; never let that stall the game loop.
const settle = a => Promise.race([a.finished.catch(() => {}), new Promise(r => setTimeout(r, a.effect.getTiming().duration + 150))]);
const symDone = new Set();
function sym(id, rot) {
  const k = `${id}-${rot}`;
  if (!symDone.has(k)) { symDone.add(k); $('#tdefs').insertAdjacentHTML('beforeend', tileSymbol(id, rot)); }
  return '#tl-' + k;
}

let g = null, auto = false, speed = 1, busy = false, gen = 0;
let view = {}, ui = {};
const cfg = {
  players: [{ name: 'You', bot: false, ci: 0 }, { name: 'Robo', bot: true, ci: 1 }],
  exp: { inns: true, traders: true, dragon: true, river: true, abbot: true },
};

/* ---------------- camera ---------------- */
const cam = { x: 0, y: 0, k: 0.9 }, tgt = { x: 0, y: 0, k: 0.9 };
let camRaf = 0;
const clampK = k => Math.min(3, Math.max(0.2, k));
function applyCam() { world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.k})`; }
function kick() {
  if (camRaf) return;
  const step = () => {
    const a = 0.2;
    cam.x += (tgt.x - cam.x) * a; cam.y += (tgt.y - cam.y) * a; cam.k += (tgt.k - cam.k) * a;
    const done = Math.abs(tgt.x - cam.x) < .3 && Math.abs(tgt.y - cam.y) < .3 && Math.abs(tgt.k - cam.k) < .0008;
    if (done) { cam.x = tgt.x; cam.y = tgt.y; cam.k = tgt.k; }
    applyCam();
    camRaf = done ? 0 : requestAnimationFrame(step);
  };
  camRaf = requestAnimationFrame(step);
}
function zoomAt(cx, cy, f) {
  const nk = clampK(tgt.k * f), r = nk / tgt.k;
  tgt.x = cx - (cx - tgt.x) * r; tgt.y = cy - (cy - tgt.y) * r; tgt.k = nk; kick();
}
function zoomCenter(f) { const s = safe(); zoomAt((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, f); }
function safe() {
  const W = innerWidth, H = innerHeight, mob = W < 760;
  return { x0: (mob ? 6 : 220), y0: mob ? 80 : 56, x1: W - (mob ? 50 : 12), y1: H - $('#tray').offsetHeight - 34 };
}
function toWorld(cx, cy) { return [(cx - cam.x) / cam.k, (cy - cam.y) / cam.k]; }
function toScreen(wx, wy) { return [wx * cam.k + cam.x, wy * cam.k + cam.y]; }
function fitAll() {
  const ts = [...g.tiles.values()];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const t of ts) { x0 = Math.min(x0, t.x); x1 = Math.max(x1, t.x); y0 = Math.min(y0, t.y); y1 = Math.max(y1, t.y); }
  const s = safe(), w = (x1 - x0 + 1) * 100 + 80, h = (y1 - y0 + 1) * 100 + 80;
  const k = clampK(Math.min((s.x1 - s.x0) / w, (s.y1 - s.y0) / h, 1.3));
  tgt.k = k; tgt.x = (s.x0 + s.x1) / 2 - ((x0 + x1 + 1) * 50) * k; tgt.y = (s.y0 + s.y1) / 2 - ((y0 + y1 + 1) * 50) * k; kick();
}
function ensureVisible(cells) {
  if (!cells.length) return;
  const s = safe(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const c of cells) { x0 = Math.min(x0, c.x * 100); y0 = Math.min(y0, c.y * 100); x1 = Math.max(x1, c.x * 100 + 100); y1 = Math.max(y1, c.y * 100 + 100); }
  const m = 30;
  let sx0 = x0 * tgt.k + tgt.x, sx1 = x1 * tgt.k + tgt.x, sy0 = y0 * tgt.k + tgt.y, sy1 = y1 * tgt.k + tgt.y;
  if (sx1 - sx0 > s.x1 - s.x0 || sy1 - sy0 > s.y1 - s.y0) return;
  let dx = 0, dy = 0;
  if (sx0 < s.x0 + m) dx = s.x0 + m - sx0; else if (sx1 > s.x1 - m) dx = s.x1 - m - sx1;
  if (sy0 < s.y0 + m) dy = s.y0 + m - sy0; else if (sy1 > s.y1 - m) dy = s.y1 - m - sy1;
  if (dx || dy) { tgt.x += dx; tgt.y += dy; kick(); }
}
const ptrs = new Map(); let pan = null, pinch = null;
table.addEventListener('pointerdown', e => {
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  table.setPointerCapture(e.pointerId);
  if (ptrs.size === 1) pan = { sx: e.clientX, sy: e.clientY, cx: tgt.x, cy: tgt.y, moved: false, target: e.target };
  else if (ptrs.size === 2) {
    if (pan) pan.moved = true;
    const [a, b] = [...ptrs.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: tgt.k, wx: (mx - tgt.x) / tgt.k, wy: (my - tgt.y) / tgt.k };
  }
});
table.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const k = clampK(pinch.k * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d);
    tgt.k = cam.k = k; tgt.x = cam.x = mx - pinch.wx * k; tgt.y = cam.y = my - pinch.wy * k; applyCam();
  } else if (pan) {
    const dx = e.clientX - pan.sx, dy = e.clientY - pan.sy;
    if (!pan.moved && Math.hypot(dx, dy) > 6) { pan.moved = true; table.classList.add('grabbing'); }
    if (pan.moved) { tgt.x = cam.x = pan.cx + dx; tgt.y = cam.y = pan.cy + dy; applyCam(); }
  }
});
const endPtr = e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (ptrs.size === 0) {
    table.classList.remove('grabbing');
    if (pan && !pan.moved && e.type === 'pointerup') tap(pan.target);
    pan = null;
  }
};
table.addEventListener('pointerup', endPtr); table.addEventListener('pointercancel', endPtr);
table.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))); }, { passive: false });
$('#zin').onclick = () => zoomCenter(1.35);
$('#zout').onclick = () => zoomCenter(1 / 1.35);
$('#fit').onclick = () => g && fitAll();

/* ---------------- board rendering ---------------- */
const tileEls = new Map(), figEls = new Map();
const FIGCOL = id => g.players[id].color;
function addTileEl(t, anim) {
  const k = key(t.x, t.y), x = t.x * 100, y = t.y * 100;
  L.shadows.insertAdjacentHTML('beforeend', `<g data-k="${k}"><rect x="${x - 1.5}" y="${y + 1}" width="103" height="105" rx="4" fill="#06140e" opacity=".12"/><rect x="${x + 1}" y="${y + 3}" width="98" height="98" rx="3" fill="#06140e" opacity=".28"/></g>`);
  L.tiles.insertAdjacentHTML('beforeend', `<use data-k="${k}" href="${sym(t.id, t.rot)}" x="${x}" y="${y}" width="100" height="100"/>`);
  const u = L.tiles.lastElementChild;
  tileEls.set(k, u);
  if (anim && speed < 10) u.animate([{ transform: 'translateY(-46px) scale(1.12)', opacity: 0 }, { transform: 'translateY(-8px) scale(1.04)', opacity: 1, offset: .55 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'ease-out' });
}
function anchorOf(f) {
  const t = g.tileAt(f.x, f.y), a = tileShapes(t.id, t.rot).anchors[f.f];
  let px = f.x * 100 + a[0] * 100, py = f.y * 100 + a[1] * 100 + 8;
  if (f.kind === 'builder') { px += 13; py += 4; } else if (f.kind === 'pig') { px -= 13; py += 4; }
  return [px, py];
}
function addFigEl(f, anim) {
  const [px, py] = anchorOf(f);
  L.figs.insertAdjacentHTML('beforeend', `<g class="fig" data-fig="${f.id}" transform="translate(${px} ${py})"><g class="fi" style="--c:${FIGCOL(f.owner)}"><use href="#fgm-${f.kind}"/></g></g>`);
  const el = L.figs.lastElementChild; figEls.set(f.id, el);
  if (anim && speed < 10) el.firstElementChild.animate([{ transform: 'translateY(-40px) scale(1.5)', opacity: 0 }, { transform: 'translateY(0) scale(1)', opacity: 1, offset: .6 }, { transform: 'translateY(-5px)', offset: .8 }, { transform: 'none' }], { duration: 480, easing: 'ease-in' });
  return el;
}
function poof(el, spin = true) {
  if (!el) return;
  figEls.forEach((v, k) => { if (v === el) figEls.delete(k); });
  if (speed >= 10) return el.remove();
  const fi = el.firstElementChild, a = fi.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(-50px) rotate(${spin ? 200 : 0}deg) scale(.2)`, opacity: 0 }], { duration: 500, easing: 'ease-in' });
  a.onfinish = () => el.remove();
}
function syncFigs() {
  const live = new Set(g.figures.map(f => f.id));
  for (const [id, el] of [...figEls]) if (!live.has(id)) poof(el);
  syncFairy();
}
/* dragon & fairy */
function renderDragon() {
  let el = $('#dragon');
  const d = view.dragon;
  if (!d) { if (el) el.remove(); return; }
  const dir = g.dragon && g.dragon.dir;
  if (!el) {
    L.figs.insertAdjacentHTML('beforeend', `<g id="dragon" style="pointer-events:none"><g class="dp"><g class="dz"><g class="df"><use href="#dragon-art"/></g></g><g class="dd"></g></g></g>`);
    el = $('#dragon'); el.setAttribute('transform', `translate(${d.x * 100 + 50} ${d.y * 100 + 50})`);
    if (speed < 10) el.firstElementChild.animate([{ transform: 'translateY(-120px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 600, easing: 'cubic-bezier(.3,1.4,.5,1)' });
  }
  const df = el.querySelector('.df');
  if (dir === 3) df.setAttribute('transform', 'scale(-1 1)'); else if (dir === 1) df.removeAttribute('transform');
  el.querySelector('.dd').innerHTML = dir == null ? '' : `<g transform="translate(0 38) rotate(${dir * 90 - 90})"><path d="M10 0L-4 -7L-1 0L-4 7Z" fill="#fff3b0" stroke="#b9892b" stroke-width="1.5"/></g>`;
}
function syncFairy() {
  let el = $('#fairy');
  const fid = g.fairy, fe = fid && figEls.get(fid);
  if (!fe) { if (el) el.remove(); return; }
  const f = g.figures.find(x => x.id === fid); if (!f) return;
  const [px, py] = anchorOf(f);
  if (!el) {
    L.figs.insertAdjacentHTML('beforeend', `<g id="fairy" style="pointer-events:none"><g class="fz"><use href="#fairy-star"/></g></g>`);
    el = $('#fairy');
    if (speed < 10) el.animate([{ opacity: 0, transform: 'translateY(-60px) scale(2.4) rotate(120deg)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'ease-out' });
  }
  el.setAttribute('transform', `translate(${px + 15} ${py - 36})`);
}
function markLast(cells) {
  L.hl.querySelectorAll('.lastring').forEach(n => n.remove());
  for (const c of cells) L.hl.insertAdjacentHTML('beforeend', `<rect class="lastring" x="${c.x * 100 + 2}" y="${c.y * 100 + 2}" width="96" height="96" rx="4"/>`);
}
function resetBoard() {
  for (const n of Object.values(L)) n.innerHTML = '';
  $('#tdefs').innerHTML = ''; symDone.clear(); tileEls.clear(); figEls.clear();
  for (const t of g.tiles.values()) addTileEl(t, false);
  for (const f of g.figures) addFigEl(f, false);
}

/* ---------------- HUD ---------------- */
const SUPPLY = [['meeple', null], ['large', 'inns'], ['abbot', 'abbot'], ['builder', 'traders'], ['pig', 'traders']];
function buildHUD() {
  const box = $('#hud'); box.innerHTML = '';
  g.players.forEach((p, i) => box.insertAdjacentHTML('beforeend', `<div class="pc" id="pc${i}" style="--c:${p.color}"><div class="pc-top"><svg class="pav" viewBox="-16 -34 32 38"><use href="#fgm-meeple"/></svg><div class="pname">${esc(p.name)}${p.bot ? ' <i>bot</i>' : ''}</div><div class="pscore" id="ps${i}">0</div></div><div class="psup" id="sup${i}"></div></div>`));
}
function updateHUD() {
  g.players.forEach((p, i) => {
    $('#ps' + i).textContent = view.scores[i];
    $('#pc' + i).classList.toggle('active', view.turn === i && !view.over);
    let h = '';
    for (const [k, e] of SUPPLY) if (!e || g.exp[e]) h += `<span class="sp ${p.supply[k] ? '' : 'zero'}" title="${k}"><svg class="mini" viewBox="-17 -46 34 50"><use href="#fgm-${k}"/></svg>${p.supply[k]}</span>`;
    if (g.exp.traders) for (const gd of GOODS) h += `<span class="sp ${view.goods[i][gd] ? '' : 'zero'}" title="${gd}"><svg class="gd" viewBox="-9 -11 20 20"><use href="#gd-${gd}"/></svg>${view.goods[i][gd]}</span>`;
    $('#sup' + i).innerHTML = h;
  });
  $('#left').textContent = g.tilesLeft + (g.tile && view.hand ? 0 : 0);
}
function logLine(t) {
  if (!t) return;
  const n = $('#note'); n.insertAdjacentHTML('beforeend', `<div>${esc(t)}</div>`);
  while (n.children.length > 6) n.firstElementChild.remove();
}
let toastT = 0;
function toast(t) {
  const el = $('#toast'); el.textContent = t; el.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 1700 / Math.min(speed, 4));
}

/* ---------------- fx ---------------- */
const PAPER = ['#f2b035', '#e8654a', '#6cc4f0', '#8fb573', '#fbf6e6', '#b58ad8'];
function burst(sx, sy, col) {
  if (speed >= 6) return;
  const root = $('#fxs');
  for (let i = 0; i < 26; i++) {
    const d = document.createElement('div'); d.className = 'confetti';
    d.style.background = i % 3 ? PAPER[i % PAPER.length] : col;
    root.appendChild(d);
    const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 130, vx = Math.cos(a) * v, vy = Math.sin(a) * v;
    const an = d.animate([
      { transform: `translate(${sx}px,${sy}px) rotate(0) scale(.4)`, opacity: 1 },
      { transform: `translate(${sx + vx * .6}px,${sy + vy * .6 - 50}px) rotate(${Math.random() * 400}deg) scale(1)`, opacity: 1, offset: .4 },
      { transform: `translate(${sx + vx}px,${sy + vy + 90}px) rotate(${Math.random() * 900}deg) scale(.8)`, opacity: 0 }], { duration: 900 + Math.random() * 600, easing: 'ease-out' });
    an.onfinish = () => d.remove();
  }
}
async function flyChip(sx, sy, pts, pl) {
  const color = g.players[pl].color, target = $('#ps' + pl).getBoundingClientRect();
  const credit = () => { view.scores[pl] += pts; const s = $('#ps' + pl); s.textContent = view.scores[pl]; s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); };
  if (speed >= 6) { credit(); return; }
  const c = document.createElement('div'); c.className = 'chip'; c.style.setProperty('--c', color); c.textContent = '+' + pts;
  $('#fxs').appendChild(c);
  c.style.pointerEvents = 'none'; c.parentElement.style.pointerEvents = 'none';
  const tx = target.left + target.width / 2, ty = target.top + target.height / 2;
  const base = `translate(${sx}px,${sy}px) translate(-50%,-50%)`;
  await settle(c.animate([{ transform: `${base} rotateY(90deg) scale(.5)`, opacity: 0 }, { transform: `${base} rotateY(0) scale(1.25)`, opacity: 1 }], { duration: 420 / Math.min(speed, 3), easing: 'ease-out', fill: 'forwards' }));
  await sleep(250);
  await settle(c.animate([{ transform: `${base} rotateY(0) scale(1.25)`, opacity: 1 }, { transform: `translate(${tx}px,${ty}px) translate(-50%,-50%) rotateY(360deg) scale(.5)`, opacity: .9 }], { duration: 600 / Math.min(speed, 3), easing: 'ease-in', fill: 'forwards' }));
  c.remove(); credit();
}
function centroid(cells) {
  if (!cells.length) return null;
  let x = 0, y = 0;
  for (const k of cells) { const [a, b] = k.split(',').map(Number); x += a * 100 + 50; y += b * 100 + 50; }
  return [x / cells.length, y / cells.length];
}
const CAT = { road: 'Roads', city: 'Cities', monastery: 'Cloisters', garden: 'Cloisters', abbot: 'Cloisters', field: 'Fields', pig: 'Pigs', fairy: 'Fairy', goods: 'Goods' };
const TALLY_COLS = ['Roads', 'Cities', 'Cloisters', 'Fields', 'Pigs', 'Goods', 'Fairy'];

/* ---------------- event presentation ---------------- */
async function present(e) {
  logLine(e.text);
  switch (e.type) {
    case 'draw': view.hand = e.id; renderTray(); updateHUD(); await sleep(g.players[e.player]?.bot || auto ? 250 : 400); break;
    case 'place': {
      const cells = g.cellsFor(e.id, e.x, e.y, e.rot).map(c => ({ x: c.x, y: c.y }));
      for (const c of cells) { const t = g.tileAt(c.x, c.y); if (t && !tileEls.has(key(c.x, c.y))) addTileEl(t, true); }
      markLast(cells); ensureVisible(cells); view.hand = null; renderTray(); await sleep(450); break;
    }
    case 'meeple': { addFigEl(e.fig, true); updateHUD(); await sleep(380); break; }
    case 'score': {
      const cs = e.cells.map(k => k.split(',').map(Number)), mid = centroid(e.cells);
      const glow = [];
      for (const [x, y] of cs) { L.hl.insertAdjacentHTML('beforeend', `<rect class="sglow" x="${x * 100 + 3}" y="${y * 100 + 3}" width="94" height="94" rx="5"/>`); glow.push(L.hl.lastElementChild); }
      if (cs.length) ensureVisible(cs.map(([x, y]) => ({ x, y })));
      await sleep(e.final ? 120 : 260);
      let [sx, sy] = mid ? toScreen(mid[0], mid[1]) : [innerWidth / 2, innerHeight / 2];
      if (tgt.x !== cam.x) [sx, sy] = mid ? [mid[0] * tgt.k + tgt.x, mid[1] * tgt.k + tgt.y] : [sx, sy];
      burst(sx, sy, e.players.length ? g.players[e.players[0]].color : '#f2b035');
      await Promise.all(e.players.map((p, i) => flyChip(sx + i * 30, sy - i * 16, e.points, p)));
      for (const p of e.players) { const cat = CAT[e.feature] || 'Fields'; view.tally[p][cat] = (view.tally[p][cat] || 0) + e.points; }
      glow.forEach(n => n.remove());
      syncFigs(); updateHUD();
      await sleep(e.final ? 60 : 200); break;
    }
    case 'goods': for (const gd of e.goods) view.goods[e.player][gd]++; updateHUD(); toast('Goods traded!'); await sleep(400); break;
    case 'dragonWakes': toast('The dragon is hungry!'); await sleep(700); break;
    case 'dragonPlace': view.dragon = { x: e.x, y: e.y }; renderDragon(); await sleep(700); break;
    case 'dragonMove': {
      const el = $('#dragon');
      if (!el) break;
      for (let i = 1; i < e.path.length; i++) {
        const [x, y] = e.path[i];
        el.setAttribute('transform', `translate(${x * 100 + 50} ${y * 100 + 50})`);
        view.dragon = { x, y };
        if (speed < 10) el.firstElementChild.animate([{ transform: 'translate(-60px,0) translateY(-14px)' }, { transform: 'none' }], { duration: 300, easing: 'ease-out' });
        for (const r of e.removed.filter(r => r.x === x && r.y === y)) poof(figEls.get(r.id), true);
        await sleep(360);
      }
      syncFigs(); updateHUD(); await sleep(150); break;
    }
    case 'fairy': syncFairy(); toast('The fairy flutters in'); await sleep(600); break;
    case 'fairyScare': { const el = $('#dragon'); if (el && speed < 10) await settle(el.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-90px)' }], { duration: 500, fill: 'forwards' })); view.dragon = null; renderDragon(); toast('The fairy scares the dragon!'); await sleep(300); break; }
    case 'discard': toast('Tile has no home, back in the box'); view.hand = null; await sleep(800); break;
    case 'builder': toast('Builder: double turn!'); await sleep(500); break;
    case 'turn': view.turn = e.player; updateHUD(); if (!e.extra || true) { const p = g.players[e.player]; if (speed < 10) toast(e.extra ? `${p.name}: extra turn` : p.name === 'You' ? 'Your turn' : `${p.name}'s turn`); } await sleep(120); break;
    case 'over': view.over = true; break;
  }
  renderDragon(); syncFairy(); updateHUD();
}

/* ---------------- game loop ---------------- */
const isAuto = () => g.currentPlayer.bot || auto;
async function pump() {
  if (busy || !g) return;
  busy = true; const my = gen;
  clearBoardUI(); renderTray();
  try {
    for (;;) {
      if (my !== gen) return;
      const evs = g.takeEvents();
      if (evs.length) { for (const e of evs) { await present(e); if (my !== gen) return; } continue; }
      if (g.phase === 'over') break;
      if (isAuto()) { await sleep(500); if (my !== gen) return; g.autoStep(); renderDragon(); continue; }
      break;
    }
  } finally { if (my === gen) busy = false; }
  if (my !== gen) return;
  updateHUD();
  if (g.phase === 'over') return showFinal();
  renderTray();
}
function act(fn) { try { fn(); } catch (err) { console.error(err); toast('Not allowed'); } renderDragon(); pump(); }

/* ---------------- tray / phase UI ---------------- */
function clearBoardUI() { L.zones.innerHTML = ''; L.ghost.innerHTML = ''; ui.pending = null; table.classList.remove('dragging'); }
const LABEL = { road: 'road', city: 'city', field: 'field', monastery: 'cloister', garden: 'garden' };
const KLABEL = { meeple: 'Meeple', large: 'Large', abbot: 'Abbot' };
function handSvg(id, rot) {
  const cells = g.cellsFor(id, 0, 0, rot);
  const x0 = Math.min(...cells.map(c => c.x)), y0 = Math.min(...cells.map(c => c.y)), x1 = Math.max(...cells.map(c => c.x)), y1 = Math.max(...cells.map(c => c.y));
  return `<svg viewBox="0 0 ${(x1 - x0 + 1) * 100} ${(y1 - y0 + 1) * 100}">${cells.map(c => `<use href="${sym(c.id, rot)}" x="${(c.x - x0) * 100}" y="${(c.y - y0) * 100}" width="100" height="100"/>`).join('')}</svg>`;
}
function mode() { if (!g) return 'none'; if (busy || g.phase === 'over' || isAuto()) return 'wait'; return g.phase; }
function renderTray() {
  const m = mode(), tm = $('#trayMain');
  ui.mode = m;
  if (m === 'none') { tm.innerHTML = ''; return; }
  if (m === 'wait') {
    const id = view.hand;
    tm.innerHTML = `${id ? `<div class="hand dim">${handSvg(id, 0)}</div>` : ''}<div class="hinfo"><div class="tip">${g.phase === 'over' ? 'Game over' : esc(g.currentPlayer.name) + (g.currentPlayer.bot ? ' is thinking…' : auto ? ' (auto) is playing…' : ' is playing…')}</div></div>`;
    return;
  }
  if (m === 'place') return renderPlace();
  if (m === 'meeple') return renderMeeple();
  if (m === 'dragonOrient') return renderOrient();
  if (m === 'dragonReturn') return renderReturn();
  if (m === 'fairy') return renderFairy();
}
/* place */
function renderPlace() {
  if (!ui.legal || ui.legalFor !== g.turn + ':' + g.tile) {
    ui.legal = g.legalPlacements(); ui.legalFor = g.turn + ':' + g.tile; ui.rot = 0; ui.pending = null;
    ui.zones = new Map();
    for (const p of ui.legal) for (const c of p.cells) { const k = key(c.x, c.y); if (!ui.zones.has(k)) ui.zones.set(k, []); ui.zones.get(k).push(p); }
  }
  L.zones.innerHTML = [...ui.zones.keys()].map(k => { const [x, y] = k.split(',').map(Number); return `<rect class="zone" data-zone="${k}" x="${x * 100 + 4}" y="${y * 100 + 4}" width="92" height="92" rx="8"/>`; }).join('');
  $('#trayMain').innerHTML = `<div class="hand" id="hand"></div><div class="hinfo"><div class="tip" id="tip"></div><div class="btns"><button id="rotL" title="Rotate left (Q)">&#8634;</button><button id="rotR" title="Rotate (R)">&#8635;</button><button id="placeBtn" class="primary" disabled>Place</button></div></div>`;
  $('#rotL').onclick = () => rotate(-1); $('#rotR').onclick = () => rotate(1); $('#placeBtn').onclick = confirmPlace;
  bindHand(); updateHand(); updateGhost();
}
const rotsAt = k => [...new Set((ui.zones.get(k) || []).map(p => p.rot))].sort();
const chooseP = () => (ui.zones.get(ui.pending) || []).find(p => p.rot === ui.rot);
function snapRot() { const rs = rotsAt(ui.pending); if (!rs.includes(ui.rot)) ui.rot = rs.find(r => r > ui.rot) ?? rs[0]; }
function updateHand(spin) {
  const h = $('#hand'); if (!h) return;
  h.innerHTML = handSvg(g.tile, ui.rot);
  if (spin && speed < 10) h.firstElementChild.animate([{ transform: `rotate(${-90 * spin}deg)` }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
  const rs = ui.pending ? rotsAt(ui.pending) : null;
  $('#tip').innerHTML = ui.pending ? `Fits here in ${rs.length} way${rs.length > 1 ? 's' : ''}. Tap Place, or tap the tile.` : 'Drag the card onto a glowing spot, or tap a spot.';
  $('#placeBtn').disabled = !ui.pending;
}
function setPending(k) {
  if (ui.pending === k) return;
  ui.pending = k; if (k) snapRot();
  updateGhost(); updateHand();
}
function rotate(d) {
  if (ui.mode !== 'place') return;
  if (ui.pending) {
    const rs = rotsAt(ui.pending);
    if (rs.length < 2) { $('#hand')?.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 220 }); return; }
    let i = rs.indexOf(ui.rot); ui.rot = rs[(i + d + rs.length) % rs.length];
  } else ui.rot = (ui.rot + d + 4) % 4;
  updateHand(d); updateGhost(d);
}
function updateGhost(spin) {
  L.ghost.innerHTML = '';
  if (!ui.pending) return;
  const p = chooseP(); if (!p) return;
  const rs = rotsAt(ui.pending), c0 = p.cells[0];
  let s = '<g class="ghostg" data-ghost="1"><g class="gspin">';
  for (const c of p.cells) s += `<use href="${sym(c.id, p.rot)}" x="${c.x * 100}" y="${c.y * 100}" width="100" height="100"/><rect class="gframe" x="${c.x * 100 + 1.5}" y="${c.y * 100 + 1.5}" width="97" height="97" rx="3"/>`;
  s += '</g></g>';
  const cx = Math.min(...p.cells.map(c => c.x)) * 100 + (p.cells.length > 1 ? 100 : 50);
  s += '<g pointer-events="none">' + [0, 1, 2, 3].map(r => `<circle cx="${cx + (r - 1.5) * 12}" cy="${Math.max(...p.cells.map(c => c.y)) * 100 + 118}" r="4" fill="${r === p.rot ? '#ffd04a' : rs.includes(r) ? '#fff' : '#ffffff40'}" stroke="#3d3426" stroke-width="1"/>`).join('') + '</g>';
  L.ghost.innerHTML = s;
  const sp = L.ghost.querySelector('.gspin');
  if (spin && speed < 10) {
    const mx = p.cells.reduce((a, c) => a + c.x * 100 + 50, 0) / p.cells.length, my = p.cells.reduce((a, c) => a + c.y * 100 + 50, 0) / p.cells.length;
    sp.style.transformOrigin = `${mx}px ${my}px`;
    sp.animate([{ transform: `rotate(${-90 * spin}deg)` }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
  }
  void c0;
}
function confirmPlace() {
  const p = ui.pending && chooseP(); if (!p) return;
  act(() => g.placeTile(p.x, p.y, p.rot));
}
let floating = null;
function bindHand() {
  const hand = $('#hand'); if (!hand) return;
  let d = null;
  hand.addEventListener('pointerdown', e => { e.preventDefault(); hand.setPointerCapture(e.pointerId); d = { id: e.pointerId, sx: e.clientX, sy: e.clientY, drag: false, touch: e.pointerType === 'touch' }; });
  hand.addEventListener('pointermove', e => {
    if (!d || d.id !== e.pointerId) return;
    if (!d.drag && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) startDrag(d);
    if (d.drag) dragMove(d, e);
  });
  const end = cancel => e => {
    if (!d || d.id !== e.pointerId) return; const dd = d; d = null;
    if (dd.drag) endDrag(cancel);
    else if (!cancel) rotate(1);
  };
  hand.addEventListener('pointerup', end(false)); hand.addEventListener('pointercancel', end(true));
}
function startDrag(d) {
  d.drag = true; table.classList.add('dragging');
  const svg = $('#hand svg'), w = Math.min(150, Math.max(70, 100 * cam.k)), r = svg.viewBox.baseVal;
  floating = document.createElement('div'); floating.className = 'floatcard';
  floating.style.width = (w * r.width / 100 + 6) + 'px'; floating.style.height = (w * r.height / 100 + 6) + 'px';
  floating.innerHTML = svg.outerHTML; document.body.appendChild(floating);
  $('#hand').style.opacity = .35;
}
function dragMove(d, e) {
  const fw = floating.offsetWidth, fh = floating.offsetHeight, cy = e.clientY - (d.touch ? 50 : 0);
  floating.style.left = e.clientX - fw / 2 + 'px'; floating.style.top = cy - fh / 2 + 'px';
  const over = cy < $('#tray').getBoundingClientRect().top - 4;
  let k = null;
  if (over) { const [wx, wy] = toWorld(e.clientX, cy); const c = key(Math.floor(wx / 100), Math.floor(wy / 100)); if (ui.zones.has(c)) k = c; }
  setPending(k);
  floating.style.opacity = k ? 0 : 1;
}
function endDrag(cancel) {
  table.classList.remove('dragging'); $('#hand') && ($('#hand').style.opacity = 1);
  const f = floating; floating = null;
  if (!cancel && ui.pending) { f.remove(); confirmPlace(); return; }
  const h = $('#hand');
  if (h && f) { const r = h.getBoundingClientRect(), a = f.animate([{ transform: 'rotate(-3deg)' }, { transform: `translate(${r.left - f.offsetLeft}px,${r.top - f.offsetTop}px) rotate(0)` }], { duration: 250, easing: 'ease-out' }); a.onfinish = () => f.remove(); } else f?.remove();
}
/* meeple */
function spotPos(o) { const t = g.tileAt(o.x, o.y), a = tileShapes(t.id, t.rot).anchors[o.f]; return [o.x * 100 + a[0] * 100, o.y * 100 + a[1] * 100, t]; }
function cropCard(o, col, fig) {
  const [px, py, t] = spotPos(o);
  return `<svg viewBox="${px - 34} ${py - 34} 68 68" style="--c:${col}"><use href="${sym(t.id, t.rot)}" x="${t.x * 100}" y="${t.y * 100}" width="100" height="100"/><use href="#fgm-${fig}" transform="translate(${px} ${py + 12}) scale(.95)"/></svg>`;
}
function renderMeeple() {
  const opts = ui.opts = g.meepleOptions(), col = g.currentPlayer.color;
  ui.tb = ui.tb && opts.some(o => o.builder); ui.tp = ui.tp && opts.some(o => o.pig);
  const hasB = opts.some(o => o.builder), hasP = opts.some(o => o.pig);
  const cards = opts.map((o, i) => o.kind === 'abbotReturn'
    ? `<button class="mcard" data-i="${i}"><svg viewBox="-24 -50 48 60" style="--c:${col}"><use href="#fgm-abbot"/></svg><b>Recall abbot</b><span>score it now</span></button>`
    : `<button class="mcard" data-i="${i}" data-spot="${o.x},${o.y},${o.f}">${cropCard(o, col, o.kind)}<b>${KLABEL[o.kind]}</b><span>${o.portal ? 'portal: ' : ''}${LABEL[o.type]}</span></button>`).join('');
  $('#trayMain').innerHTML = `<div class="side"><div class="tip">Stand a figure on the tile, or skip.</div><div class="btns"><button id="tb" ${hasB ? '' : 'disabled'} class="${ui.tb ? 'on' : ''}">+ Builder</button><button id="tp" ${hasP ? '' : 'disabled'} class="${ui.tp ? 'on' : ''}">+ Pig</button><button id="skip" class="primary">Skip</button></div></div><div class="strip">${cards}</div>`;
  $('#tb').onclick = () => { ui.tb = !ui.tb; renderMeeple(); };
  $('#tp').onclick = () => { ui.tp = !ui.tp; renderMeeple(); };
  $('#skip').onclick = () => act(() => g.placeMeeple(null));
  document.querySelectorAll('.mcard').forEach(b => {
    const o = opts[+b.dataset.i];
    b.onclick = () => doMeeple(o);
    b.onmouseenter = () => spotHot(b.dataset.spot, true); b.onmouseleave = () => spotHot(b.dataset.spot, false);
  });
  const seen = new Set(); let s = '';
  for (const o of opts) {
    if (o.kind === 'abbotReturn') continue;
    const k = `${o.x},${o.y},${o.f}`; if (seen.has(k)) continue; seen.add(k);
    const [px, py] = spotPos(o);
    s += `<g class="spot" data-spot="${k}" style="--c:${col}"><circle class="ring" cx="${px}" cy="${py}" r="15"/><g class="gh" style="pointer-events:none"><use href="#fgm-${o.kind}" transform="translate(${px} ${py + 8}) scale(.8)" style="--c:${col}"/></g></g>`;
  }
  L.zones.innerHTML = s;
}
function spotHot(k, on) { L.zones.querySelectorAll('.spot').forEach(n => n.classList.toggle('hot', on && n.dataset.spot === k)); }
function doMeeple(o) { act(() => g.placeMeeple(o, { builder: !!(ui.tb && o.builder), pig: !!(ui.tp && o.pig) })); }
/* dragon */
const ARROW = ['&#9650;', '&#9654;', '&#9660;', '&#9664;'], DNAME = ['north', 'east', 'south', 'west'];
function renderOrient() {
  const opts = g.dragonOptions();
  $('#trayMain').innerHTML = `<div class="side"><div class="tip">Point the dragon: it will walk that way next time it wakes.</div></div><div class="dirs"><span></span><button data-d="0" ${opts.includes(0) ? '' : 'disabled'}>${ARROW[0]}</button><span></span><button data-d="3" ${opts.includes(3) ? '' : 'disabled'}>${ARROW[3]}</button><span></span><button data-d="1" ${opts.includes(1) ? '' : 'disabled'}>${ARROW[1]}</button><span></span><button data-d="2" ${opts.includes(2) ? '' : 'disabled'}>${ARROW[2]}</button><span></span></div>`;
  document.querySelectorAll('.dirs button[data-d]').forEach(b => b.onclick = () => act(() => g.orientDragon(+b.dataset.d)));
  const dr = g.dragon, cx = dr.x * 100 + 50, cy = dr.y * 100 + 50;
  L.zones.innerHTML = opts.map(d => { const [dx, dy] = DIRS[d]; return `<g class="arrow" data-dir="${d}"><circle cx="${cx + dx * 52}" cy="${cy + dy * 52}" r="16"/><path d="M${cx + dx * 52 + dx * 8} ${cy + dy * 52 + dy * 8}L${cx + dx * 52 - dx * 6 - dy * 8} ${cy + dy * 52 - dy * 6 + dx * 8}L${cx + dx * 52 - dx * 6 + dy * 8} ${cy + dy * 52 - dy * 6 - dx * 8}Z" fill="#b9892b"/></g>`; }).join('');
  ensureVisible([{ x: dr.x, y: dr.y }]);
}
function renderReturn() {
  const hs = g.hoardTiles();
  $('#trayMain').innerHTML = `<div class="side"><div class="tip">Return the dragon to a hoard.</div></div><div class="strip">${hs.map(t => `<button class="mcard" data-h="${t.x},${t.y}"><svg viewBox="0 0 100 100"><use href="${sym(t.id, t.rot)}"/></svg><b>Hoard</b></button>`).join('')}</div>`;
  document.querySelectorAll('[data-h]').forEach(b => b.onclick = () => retDragon(b.dataset.h));
  L.zones.innerHTML = hs.map(t => `<rect class="zone" data-hoard="${t.x},${t.y}" x="${t.x * 100 + 4}" y="${t.y * 100 + 4}" width="92" height="92" rx="8"/>`).join('');
}
const retDragon = k => { const [x, y] = k.split(',').map(Number); view.dragon = { x, y }; act(() => g.returnDragon(x, y)); };
function renderFairy() {
  const fs = g.fairyOptions(), col = g.currentPlayer.color;
  $('#trayMain').innerHTML = `<div class="side"><div class="tip">A feature slipped away. Call the fairy to one of your figures (+1 turn bonus, +3 per score).</div><div class="btns"><button id="fsk" class="primary">Skip</button></div></div><div class="strip">${fs.map(f => `<button class="mcard" data-f="${f.id}">${cropCard({ x: f.x, y: f.y, f: f.f }, col, f.kind)}<b>${KLABEL[f.kind] || f.kind}</b></button>`).join('')}</div>`;
  $('#fsk').onclick = () => act(() => g.placeFairy(null));
  document.querySelectorAll('[data-f]').forEach(b => b.onclick = () => act(() => g.placeFairy(+b.dataset.f)));
  fs.forEach(f => figEls.get(f.id)?.classList.add('pick'));
}
/* taps on the board */
function tap(t) {
  if (!g || busy) return;
  const z = t.closest?.('[data-zone]');
  if (ui.mode === 'place') {
    if (t.closest('[data-ghost]')) return confirmPlace();
    if (z) setPending(z.dataset.zone);
    return;
  }
  const sp = t.closest?.('[data-spot]');
  if (ui.mode === 'meeple' && sp) {
    const os = ui.opts.filter(o => o.kind !== 'abbotReturn' && `${o.x},${o.y},${o.f}` === sp.dataset.spot);
    if (os.length === 1) return doMeeple(os[0]);
    document.querySelectorAll(`.mcard[data-spot="${sp.dataset.spot}"]`).forEach(c => { c.classList.remove('flash'); void c.offsetWidth; c.classList.add('flash'); c.scrollIntoView({ block: 'nearest', inline: 'center' }); });
    toast('Pick the figure from the tray');
  } else if (ui.mode === 'dragonOrient') { const a = t.closest('[data-dir]'); if (a) act(() => g.orientDragon(+a.dataset.dir)); }
  else if (ui.mode === 'dragonReturn') { const h = t.closest('[data-hoard]'); if (h) retDragon(h.dataset.hoard); }
  else if (ui.mode === 'fairy') { const f = t.closest('[data-fig]'); if (f) act(() => g.placeFairy(+f.dataset.fig)); }
}
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === 'r' || e.key === 'R' || e.key === ' ') { rotate(1); e.preventDefault(); }
  else if (e.key === 'q' || e.key === 'Q') rotate(-1);
  else if (e.key === 'Enter') confirmPlace();
  else if (e.key === 'Escape' && ui.pending) setPending(null);
  else if (e.key === '+' || e.key === '=') zoomCenter(1.3);
  else if (e.key === '-') zoomCenter(1 / 1.3);
  else if (e.key === 'f' || e.key === 'F') g && fitAll();
});

/* ---------------- tools ---------------- */
$('#autoBtn').onclick = () => { auto = !auto; $('#autoBtn').classList.toggle('on', auto); if (g && !busy) { clearBoardUI(); pump(); } };
const SPEEDS = [1, 3, 12, 50];
$('#spdBtn').onclick = () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; $('#spdBtn').textContent = speed + '×'; };
$('#newBtn').onclick = () => { gen++; busy = false; $('#setup').classList.remove('hidden'); $('#final').classList.add('hidden'); };

/* ---------------- setup / start / final ---------------- */
function renderSetup() {
  const pr = $('#prow'); pr.innerHTML = '';
  cfg.players.forEach((p, i) => {
    pr.insertAdjacentHTML('beforeend', `<div class="prow"><button class="dot" data-c="${i}" style="background:${COLORS[p.ci].hex}" title="Change colour"></button><input value="${esc(p.name)}" data-n="${i}" maxlength="14"><button data-b="${i}">${p.bot ? 'Bot' : 'Human'}</button></div>`);
  });
  pr.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const i = +b.dataset.c; const used = new Set(cfg.players.map(p => p.ci)); let c = cfg.players[i].ci; do { c = (c + 1) % 6; } while (used.has(c)); cfg.players[i].ci = c; renderSetup(); });
  pr.querySelectorAll('[data-n]').forEach(b => b.oninput = () => cfg.players[+b.dataset.n].name = b.value);
  pr.querySelectorAll('[data-b]').forEach(b => b.onclick = () => { const p = cfg.players[+b.dataset.b]; p.bot = !p.bot; renderSetup(); });
  const chip = (list, host) => { $(host).innerHTML = list.map(x => `<button data-e="${x.key}" class="${cfg.exp[x.key] ? 'on' : ''}">${x.name}</button>`).join(''); $(host).querySelectorAll('button').forEach(b => b.onclick = () => { cfg.exp[b.dataset.e] = !cfg.exp[b.dataset.e]; renderSetup(); }); };
  chip(EXPANSIONS, '#exps'); chip(MINIS, '#minis');
}
$('#addP').onclick = () => { if (cfg.players.length >= 6) return; const used = new Set(cfg.players.map(p => p.ci)); const ci = [0, 1, 2, 3, 4, 5].find(c => !used.has(c)); cfg.players.push({ name: 'Bot ' + (cfg.players.length), bot: true, ci }); renderSetup(); };
$('#delP').onclick = () => { if (cfg.players.length > 2) cfg.players.pop(); renderSetup(); };
$('#startBtn').onclick = () => {
  gen++; busy = false;
  g = new Game({ players: cfg.players.map(p => ({ name: p.name || 'Player', color: COLORS[p.ci].hex, bot: p.bot })), exp: { ...cfg.exp } });
  view = { scores: g.players.map(() => 0), goods: g.players.map(() => ({ chicken: 0, grain: 0, cloth: 0 })), tally: g.players.map(() => ({})), turn: 0, hand: null, dragon: null, over: false };
  ui = {}; $('#note').innerHTML = '';
  $('#setup').classList.add('hidden'); $('#final').classList.add('hidden');
  resetBoard(); buildHUD(); updateHUD();
  centerStart();
  pump();
};
function centerStart() { const s = safe(); tgt.k = cam.k = 1; tgt.x = cam.x = (s.x0 + s.x1) / 2 - 50; tgt.y = cam.y = (s.y0 + s.y1) / 2 - 50; applyCam(); }
addEventListener('resize', () => { if (g && g.tiles.size === 1 && innerWidth) centerStart(); });
function showFinal() {
  g.players.forEach((p, i) => { view.scores[i] = p.score; });
  updateHUD(); clearBoardUI(); renderTray();
  const order = [...g.players].sort((a, b) => b.score - a.score), top = order[0].score;
  const winners = order.filter(p => p.score === top);
  const cols = TALLY_COLS.filter(c => g.players.some(p => view.tally[p.id][c]));
  $('#final .sheet').innerHTML = `<h1>${winners.map(w => esc(w.name)).join(' & ')} ${winners.length > 1 ? 'tie' : 'wins'}!</h1><div class="sub">final tally</div><table><tr><th></th>${cols.map(c => `<th>${c}</th>`).join('')}<th>Total</th></tr>${order.map(p => `<tr class="${p.score === top ? 'win' : ''}"><td style="color:${p.color === '#f0c419' ? '#a98600' : p.color}">${esc(p.name)}</td>${cols.map(c => `<td>${view.tally[p.id][c] || 0}</td>`).join('')}<td class="big-score">${p.score}</td></tr>`).join('')}</table><div class="row"><button id="again" class="primary big">Play again</button><button id="viewB" class="big">Look at the table</button></div>`;
  $('#final').classList.remove('hidden');
  $('#again').onclick = () => { $('#final').classList.add('hidden'); $('#setup').classList.remove('hidden'); };
  $('#viewB').onclick = () => { $('#final').classList.add('hidden'); fitAll(); };
  for (let i = 0; i < 4; i++) setTimeout(() => burst(innerWidth * (.2 + Math.random() * .6), innerHeight * .35, winners[0].color), i * 300);
}
renderSetup();
window.__c = { get g() { return g; }, get ui() { return ui; }, get view() { return view; }, get cam() { return cam; }, get tgt() { return tgt; }, setSpeed: s => { speed = s; $('#spdBtn').textContent = s + '×'; }, setAuto: a => { auto = a; $('#autoBtn').classList.toggle('on', a); if (g && !busy) pump(); }, setPending, confirmPlace, rotate, tap, get busy() { return busy; } };

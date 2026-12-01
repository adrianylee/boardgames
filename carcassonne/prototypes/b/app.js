import { Game, COLORS, DIRS } from '../../core/engine.js';
import { TILES, EXPANSIONS, MINIS, GOODS } from '../../core/tiles.js';
import { tileShapes } from '../../core/shapes.js';
import { getArt, drawIcon, iconSVG, drawDragon, GOOD_COL } from './art.js';

const $ = s => document.querySelector(s);
const cv = $('#c'), ctx = cv.getContext('2d'), mini = $('#mini'), mctx = mini.getContext('2d'), pv = $('#pv'), pctx = pv.getContext('2d');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const key = (x, y) => `${x},${y}`;
const rotOff = (dx, dy, rot) => { for (let i = 0; i < rot; i++) [dx, dy] = [-dy, dx]; return [dx, dy]; };
const now = () => performance.now();
const ease = t => 1 - Math.pow(1 - t, 3);
const backOut = t => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

let W = 0, H = 0, dpr = 1;
const ZMIN = 20, ZMAX = 300;
const cam = { x: .5, y: .5, z: 110 }, goal = { x: .5, y: .5, z: 110, anchor: null };
const SPEEDS = { slow: { bot: 1100, anim: 1.3 }, normal: { bot: 600, anim: 1 }, fast: { bot: 180, anim: .35 }, turbo: { bot: 0, anim: .01 } };
const FEATNAME = { city: 'city', road: 'road', field: 'field', monastery: 'monastery', garden: 'garden' };
const FEATLET = { city: 'C', road: 'R', field: 'F', monastery: 'M', garden: 'G' };

let g = null;
let cfg = { players: [{ name: 'You', bot: false, color: COLORS[0].hex }, { name: 'Luna', bot: true, color: COLORS[1].hex }], exp: { inns: true, traders: true, dragon: true, river: true, abbot: true } };
const ui = { rot: 0, mouse: null, selected: null, snap: null, speed: 'normal', autoplay: false, legal: null, byCell: new Map(), opts: null, ring: null, portal: false, builder: false, pig: false, orient: null, hoards: null, fairyOpts: null, fx: null };
const anim = { q: [], cur: null };
let held = [], pendingTiles = new Set(), pendingFigs = new Set();
let pops = new Map(), figPops = new Map(), beams = [], flies = [], floaters = [], sparks = [];
let vis = { dragon: null, fairy: null };
let dispScore = [], heat = [], bd = [], nextBot = 0, shownFinal = false, logIdx = 0, lastPlacedCells = [];

// ---------------------------------------------------------------- camera
const s2wx = sx => cam.x + (sx - W / 2) / cam.z, s2wy = sy => cam.y + (sy - H / 2) / cam.z;
const w2sx = wx => (wx - cam.x) * cam.z + W / 2, w2sy = wy => (wy - cam.y) * cam.z + H / 2;
function zoomAt(sx, sy, f) {
  goal.z = clamp(goal.z * f, ZMIN, ZMAX);
  goal.anchor = { sx, sy, wx: s2wx(sx), wy: s2wy(sy) };
}
function camUpdate(dt) {
  const k = 1 - Math.pow(0.0008, dt);
  cam.z *= Math.pow(goal.z / cam.z, k);
  if (Math.abs(goal.z / cam.z - 1) < 0.0005) cam.z = goal.z;
  if (goal.anchor) {
    const a = goal.anchor; cam.x = a.wx - (a.sx - W / 2) / cam.z; cam.y = a.wy - (a.sy - H / 2) / cam.z; goal.x = cam.x; goal.y = cam.y;
    if (cam.z === goal.z) goal.anchor = null;
  } else { cam.x += (goal.x - cam.x) * k; cam.y += (goal.y - cam.y) * k; }
}
function fit() {
  if (!g) return;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const t of g.tiles.values()) { x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y); x1 = Math.max(x1, t.x + 1); y1 = Math.max(y1, t.y + 1); }
  const side = W > 760 ? 260 : 0;
  goal.anchor = null;
  goal.z = clamp(Math.min((W - side * 2 - 40) / (x1 - x0 + 2), (H - 200) / (y1 - y0 + 2)), ZMIN, 130);
  goal.x = (x0 + x1) / 2; goal.y = (y0 + y1) / 2;
}
function focusOn(wx, wy, force) {
  const sx = w2sx(wx), sy = w2sy(wy);
  if (force || sx < W * .3 || sx > W * .7 || sy < H * .25 || sy > H * .75) { goal.anchor = null; goal.x = wx; goal.y = wy; }
}
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
}
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- setup
function renderSetup() {
  const c = $('#setupCard');
  const rows = cfg.players.map((p, i) => `<div class="prow" data-i="${i}"><button class="sw" data-a="col" style="background:${p.color}"></button><input value="${p.name}" data-a="name" maxlength="14"><button data-a="bot" class="${p.bot ? '' : 'on'}" style="width:78px">${p.bot ? 'Bot' : 'Human'}</button>${cfg.players.length > 2 ? '<button data-a="del" class="sq">×</button>' : '<span style="width:32px"></span>'}</div>`).join('');
  const chips = EXPANSIONS.map(e => `<button data-e="${e.key}" class="${cfg.exp[e.key] ? 'on' : ''}">${e.name}</button>`).join('') + MINIS.map(e => `<button data-e="${e.key}" class="${cfg.exp[e.key] ? 'on' : ''}">${e.name}</button>`).join('');
  c.innerHTML = `<h1>Lantern Night</h1><div class="sub">Carcassonne by moonlight · prototype B</div>
  <div class="sec">Players</div>${rows}${cfg.players.length < 6 ? '<button data-a="add" style="margin-top:6px">+ Add player</button>' : ''}
  <div class="sec">Expansions</div><div class="chips">${chips}</div>
  <button class="go" id="goBtn">Light the lanterns</button>`;
}
$('#setupCard').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const row = b.closest('.prow'), i = row ? +row.dataset.i : -1, a = b.dataset.a;
  if (b.id === 'goBtn') { startGame(); return; }
  if (b.dataset.e) cfg.exp[b.dataset.e] = !cfg.exp[b.dataset.e];
  else if (a === 'bot') cfg.players[i].bot = !cfg.players[i].bot;
  else if (a === 'del') cfg.players.splice(i, 1);
  else if (a === 'add') { const n = cfg.players.length; cfg.players.push({ name: ['Luna', 'Vesper', 'Sol', 'Nyx', 'Ember'][n - 1] || 'Player', bot: true, color: COLORS[n].hex }); }
  else if (a === 'col') { const used = new Set(cfg.players.map(p => p.color)); let j = COLORS.findIndex(c => c.hex === cfg.players[i].color); for (let k = 1; k <= 6; k++) { const c = COLORS[(j + k) % 6].hex; if (!used.has(c)) { cfg.players[i].color = c; break; } } }
  renderSetup();
});
$('#setupCard').addEventListener('input', e => { if (e.target.dataset.a === 'name') cfg.players[+e.target.closest('.prow').dataset.i].name = e.target.value || 'Player'; });

function startGame() {
  g = new Game({ players: cfg.players.map(p => ({ name: p.name, color: p.color, bot: p.bot })), exp: { ...cfg.exp } });
  anim.q = []; anim.cur = null; held = []; pendingTiles = new Set(); pendingFigs = new Set(); pops = new Map(); figPops = new Map();
  beams = []; flies = []; floaters = []; sparks = []; vis = { dragon: null, fairy: null }; shownFinal = false; logIdx = 0;
  dispScore = g.players.map(() => 0); heat = g.players.map(() => 0);
  bd = g.players.map(() => ({}));
  ui.rot = 0; ui.selected = null; ui.ring = null; ui.autoplay = false; $('#bAuto').classList.remove('on'); phaseKey = '';
  lastPlacedCells = [];
  nextBot = now() + 400;
  $('#setup').classList.add('hide'); $('#final').classList.add('hide');
  buildPlayers();
  g.takeEvents(); // initial draw event
  renderLog();
  cam.z = goal.z = 110; cam.x = goal.x = .5; cam.y = goal.y = .5; fit();
  toast(`${g.currentPlayer.name} begins`);
}

// ---------------------------------------------------------------- HUD
function buildPlayers() {
  const e = g.exp;
  $('#players').innerHTML = g.players.map((p, i) => `<div class="pc" data-i="${i}"><div class="row"><span class="dot" style="background:${p.color};color:${p.color}"></span><span class="nm">${p.name}</span>${p.bot ? '<span class="tag">bot</span>' : ''}<span class="sc">0</span></div><div class="sup"></div></div>`).join('');
}
let hudKey = '';
function updateHUD() {
  if (!g) return;
  const e = g.exp;
  g.players.forEach((p, i) => {
    const el = $(`.pc[data-i="${i}"]`); if (!el) return;
    el.classList.toggle('act', g.current === i && g.phase !== 'over');
    const sc = el.querySelector('.sc'), h = heat[i];
    if (sc.textContent !== String(Math.round(dispScore[i]))) sc.textContent = Math.round(dispScore[i]);
    sc.style.textShadow = h > .02 ? `0 0 ${4 + 18 * h}px rgba(255,214,120,${h}),0 0 ${2 + 6 * h}px rgba(255,255,200,${h})` : 'none';
    const ic = (n, v, c) => `<span title="${n}">${iconSVG(n, c, 13)}${v}</span>`;
    let s = ic('meeple', p.supply.meeple, p.color);
    if (e.inns) s += ic('meeple', p.supply.large, p.color).replace('width="13" height="13"', 'width="17" height="17"');
    if (e.abbot) s += ic('abbot', p.supply.abbot, p.color);
    if (e.traders) s += ic('builder', p.supply.builder, p.color) + ic('pig', p.supply.pig, p.color) + GOODS.map(gd => ic(gd, p.goods[gd], GOOD_COL[gd])).join('');
    const k = s; if (el.dataset.k !== k) { el.dataset.k = k; el.querySelector('.sup').innerHTML = s; }
  });
  for (let i = 0; i < heat.length; i++) heat[i] *= .94;
}
function renderLog() {
  const box = $('#logbox');
  const lines = g.log.slice(-6);
  box.innerHTML = lines.map(l => `<div>${l}</div>`).join('') || '<div>The night begins.</div>';
}
let toastT = 0;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 1600); }
let promptKey = '';
function setPrompt(html, k = html) { if (k === promptKey) return; promptKey = k; $('#prompt').innerHTML = html; }
$('#prompt').addEventListener('click', e => { if (e.target.id === 'pSkip') skip(); });

// ---------------------------------------------------------------- control & phases
const busy = () => !!(anim.cur || anim.q.length);
const humanControl = () => g && g.phase !== 'over' && !g.currentPlayer.bot && !ui.autoplay;
let phaseKey = '';
function ensurePhase() {
  const k = `${g.turn}|${g.phase}|${g.tile}|${g.tiles.size}|${g.figures.length}|${g.dragon ? g.dragon.x + ',' + g.dragon.y + ',' + g.dragon.dir : ''}`;
  if (k === phaseKey) return; phaseKey = k;
  ui.legal = null; ui.byCell = new Map(); ui.opts = null; ui.ring = null; ui.selected = null; ui.portal = false; ui.builder = false; ui.pig = false; ui.orient = null; ui.hoards = null; ui.fairyOpts = null;
  if (g.phase === 'place') {
    ui.legal = g.legalPlacements();
    for (const p of ui.legal) {
      const kk = key(p.x, p.y); let e = ui.byCell.get(kk);
      if (!e) ui.byCell.set(kk, e = { x: p.x, y: p.y, k: kk, rots: [], cells: {} });
      e.rots.push(p.rot); e.cells[p.rot] = p.cells;
    }
    const first = ui.legal[0]; if (first && g.turn <= 1) focusOn(first.x + .5, first.y + .5, false);
  } else if (g.phase === 'meeple') {
    ui.opts = g.meepleOptions(); ui.ring = buildRing();
    const c = ringCenterWorld(); focusOn(c.x, c.y, false);
  } else if (g.phase === 'dragonOrient') { ui.orient = g.dragonOptions(); if (g.dragon) focusOn(g.dragon.x + .5, g.dragon.y + .5, true); }
  else if (g.phase === 'dragonReturn') ui.hoards = g.hoardTiles();
  else if (g.phase === 'fairy') ui.fairyOpts = g.fairyOptions();
}

function act(fn) {
  const before = g.figures.map(f => ({ ...f }));
  try { fn(); } catch (e) { console.error(e); toast('Rule error: ' + e.message); }
  const cur = new Set(g.figures.map(f => f.id));
  for (const f of before) if (!cur.has(f.id)) held.push({ fig: f });
  const evs = g.takeEvents();
  for (const e of evs) enqueue(e);
  nextBot = now() + SPEEDS[ui.speed].bot;
  phaseKey = ''; ui.ring = null;
  renderLog();
}
function enqueue(e) {
  const q = anim.q;
  switch (e.type) {
    case 'place': { for (const c of g.cellsFor(e.id, e.x, e.y, e.rot)) pendingTiles.add(key(c.x, c.y)); q.push({ t: 'place', e, dur: .34 }); break; }
    case 'meeple': { pendingFigs.add(e.fig.id); if (!g.figures.some(f => f.id === e.fig.id)) held.push({ fig: e.fig }); q.push({ t: 'meeple', e, dur: .3 }); break; }
    case 'score': if (e.players.length) q.push({ t: 'score', e, dur: e.final ? .35 : 1.0 }); break;
    case 'goods': q.push({ t: 'goods', e, dur: .5 }); break;
    case 'dragonPlace': q.push({ t: 'dplace', e, dur: .8 }); break;
    case 'dragonMove': q.push({ t: 'dmove', e, dur: Math.max(.6, .5 * (e.path.length - 1) + .5) }); break;
    case 'fairy': q.push({ t: 'fairy', e, dur: .6 }); break;
    case 'fairyScare': q.push({ t: 'toast', text: 'The fairy chases the dragon away', dur: 1 }); break;
    case 'dragonWakes': q.push({ t: 'toast', text: 'The dragon wakes, hungry', dur: 1 }); break;
    case 'discard': q.push({ t: 'toast', text: 'No place for that tile, discarded', dur: .9 }); break;
    case 'builder': q.push({ t: 'toast', text: 'Builder: a double turn', dur: .9 }); break;
    case 'over': q.push({ t: 'over', dur: .2 }); break;
  }
  if (e.type === 'score') {
    const cat = e.feature === 'garden' || e.feature === 'monastery' || e.feature === 'abbot' ? 'cloister' : e.feature;
    for (const p of e.players) bd[p][cat] = (bd[p][cat] || 0) + e.points;
  }
}
const fcenter = cells => { let x = 0, y = 0; for (const c of cells) { const [a, b] = c.split(',').map(Number); x += a + .5; y += b + .5; } return { x: x / cells.length, y: y / cells.length }; };
function startItem(it, t) {
  const sp = SPEEDS[ui.speed].anim;
  const e = it.e;
  if (it.t === 'place') {
    for (const c of g.cellsFor(e.id, e.x, e.y, e.rot)) { pendingTiles.delete(key(c.x, c.y)); pops.set(key(c.x, c.y), t); }
    lastPlacedCells = g.cellsFor(e.id, e.x, e.y, e.rot).map(c => key(c.x, c.y));
    if (g.currentPlayer.bot || ui.autoplay) focusOn(e.x + .5, e.y + .5, false);
  } else if (it.t === 'meeple') { pendingFigs.delete(e.fig.id); figPops.set(e.fig.id, t); }
  else if (it.t === 'score') {
    const cells = e.cells.length ? e.cells : null;
    const c = cells ? fcenter(cells) : null;
    if (c && !e.final) focusOn(c.x, c.y, false);
    if (sp < .1) { for (const p of e.players) dispScore[p] = (dispScore[p] || 0) + e.points; return; }
    const col = e.players.length === 1 ? g.players[e.players[0]].color : '#ffe9a8';
    if (c) { beams.push({ wx: c.x, wy: c.y, t0: t, dur: 1100 * sp, cells, col }); floaters.push({ wx: c.x, wy: c.y, t0: t, text: '+' + e.points, col }); }
    const n = clamp(e.points, 4, 22);
    for (const p of e.players) for (let i = 0; i < n; i++) flies.push({ p, t0: t + 350 * sp + i * 45 * sp + Math.random() * 120, dur: (900 + Math.random() * 500) * sp, wx: c ? c.x : null, wy: c ? c.y : null, ox: (Math.random() - .5) * 220, oy: -80 - Math.random() * 160, val: e.points / n, done: false });
  } else if (it.t === 'goods') { heat[e.player] = 1; }
  else if (it.t === 'dplace') { vis.dragon = { x: e.x, y: e.y, dir: null }; focusOn(e.x + .5, e.y + .5, false); for (let i = 0; i < 14; i++) sparks.push({ wx: e.x + .5, wy: e.y + .5, vx: (Math.random() - .5) * .8, vy: -Math.random() * 1.1, t0: t, col: '#ff8a3a' }); }
  else if (it.t === 'dmove') { it.freed = new Set(); focusOn(e.path[0][0] + .5, e.path[0][1] + .5, false); }
  else if (it.t === 'fairy') { vis.fairy = e.fig; }
  else if (it.t === 'toast') toast(it.text);
}
function updateItem(it, p) {
  const e = it.e;
  if (it.t === 'dmove') {
    const path = e.path, n = path.length - 1;
    const u = n ? p * n : 0, i = Math.min(Math.floor(u), Math.max(n - 1, 0)), f = n ? u - i : 0;
    const a = path[i], b = path[Math.min(i + 1, n)];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    vis.dragon = { x: a[0] + dx * f, y: a[1] + dy * f, dir: n ? (dx > 0 ? 1 : dx < 0 ? 3 : dy > 0 ? 2 : 0) : (g.dragon && g.dragon.dir) || 0, moving: true };
    if (n) focusOn(vis.dragon.x + .5, vis.dragon.y + .5, false);
    for (const r of e.removed) if (!it.freed.has(r.id)) {
      const idx = path.findIndex(pt => pt[0] === r.x && pt[1] === r.y);
      if (u >= idx - .15) { it.freed.add(r.id); releaseHeld(r.id, true); }
    }
  }
}
function endItem(it) {
  const e = it.e;
  if (it.t === 'score') { for (const h of held.slice()) if (e.cells.includes(key(h.fig.x, h.fig.y))) releaseHeld(h.fig.id); }
  if (it.t === 'dmove') { const l = e.path[e.path.length - 1]; vis.dragon = { x: l[0], y: l[1], dir: null }; }
  if (it.t === 'over') { /* handled when idle */ }
}
function releaseHeld(id, eaten) {
  const h = held.find(h => h.fig.id === id); if (!h) return;
  held = held.filter(x => x !== h);
  const t = now();
  for (let i = 0; i < (eaten ? 16 : 8); i++) sparks.push({ wx: h.fig.x + .5, wy: h.fig.y + .5, vx: (Math.random() - .5) * .9, vy: -.3 - Math.random() * 1.1, t0: t, col: eaten ? '#ff6a3a' : g.players[h.fig.owner].color });
}
function runAnim() {
  const t = now(), sp = SPEEDS[ui.speed].anim;
  for (let guard = 0; guard < 200; guard++) {
    if (!anim.cur && anim.q.length) { anim.cur = anim.q.shift(); anim.cur.t0 = t; startItem(anim.cur, t); }
    const it = anim.cur; if (!it) break;
    const dur = it.dur * 1000 * sp, p = dur <= 0 ? 1 : (t - it.t0) / dur;
    updateItem(it, Math.min(p, 1));
    if (p < 1) break;
    endItem(it); anim.cur = null;
  }
  // particles
  for (const f of flies) if (!f.done && t >= f.t0 + f.dur) { f.done = true; dispScore[f.p] += f.val; heat[f.p] = 1; }
  flies = flies.filter(f => !f.done || t < f.t0 + f.dur + 300);
  beams = beams.filter(b => t < b.t0 + b.dur); floaters = floaters.filter(f => t < f.t0 + 1500); sparks = sparks.filter(s => t < s.t0 + 1100);
  const idle = !anim.cur && !anim.q.length;
  if (idle && g) {
    for (const h of held.slice()) releaseHeld(h.fig.id);
    vis.dragon = g.dragon ? { x: g.dragon.x, y: g.dragon.y, dir: g.dragon.dir } : null;
    vis.fairy = g.fairy;
    pendingTiles.clear(); pendingFigs.clear();
    if (!flies.some(f => !f.done)) g.players.forEach((p, i) => { dispScore[i] = p.score; });
  }
}

let lastTick = now();
function logic() {
  const t = now(), dt = Math.min((t - lastTick) / 1000, .1); lastTick = t;
  camUpdate(dt);
  if (!g) return;
  runAnim();
  updateHUD();
  if (!busy()) {
    if (g.phase === 'over') { if (!shownFinal && !flies.some(f => !f.done)) { shownFinal = true; showFinal(); } }
    else if (!humanControl()) { if (t >= nextBot) act(() => g.autoStep()); }
    else {
      ensurePhase();
      if (g.phase === 'meeple' && ui.opts && !ui.opts.length && t >= nextBot) { toast('Nothing to claim'); act(() => g.placeMeeple(null)); }
    }
  }
  calcSnap(); updatePrompt(); updatePreview();
}
setInterval(logic, 30);

function updatePrompt() {
  if (!g) return;
  const p = g.currentPlayer;
  if (g.phase === 'over') return setPrompt('Game over');
  const nm = `<b style="color:${p.color}">${p.name}</b>`;
  if (busy()) return setPrompt(`<span>${nm} …</span>`, 'busy' + p.name);
  if (!humanControl()) return setPrompt(`<span>${nm} is playing</span>`, 'bot' + p.name + g.phase);
  const m = { place: 'Move to a lantern, then click to place. Q / E or right-click turns the tile', meeple: 'Choose a follower from the ring, or skip', dragonOrient: 'Choose the dragon\'s heading', dragonReturn: 'Set the dragon back on a hoard', fairy: 'Call the fairy to one of your followers' }[g.phase] || '';
  const skip = g.phase === 'meeple' || g.phase === 'fairy' ? '<button id="pSkip">Skip</button>' : '';
  setPrompt(`<span>${nm}: ${m}</span>${skip}`, p.name + g.phase + g.turn);
}
function skip() {
  if (!humanControl() || busy()) return;
  if (g.phase === 'meeple') act(() => g.placeMeeple(null));
  else if (g.phase === 'fairy') act(() => g.placeFairy(null));
}

// ---------------------------------------------------------------- tile preview
let pvKey = '';
function updatePreview() {
  const id = g.tile, rot = ui.snap ? ui.snap.rot : ui.rot;
  const k = id + '|' + rot + '|' + g.tilesLeft + '|' + g.phase;
  $('#bRotL').disabled = $('#bRotR').disabled = !(humanControl() && g.phase === 'place' && !busy());
  if (k === pvKey) return; pvKey = k;
  pctx.clearRect(0, 0, 264, 264);
  if (id) {
    const def = TILES[id];
    if (def.pair) {
      const [dx, dy] = rotOff(1, 0, rot), s = 120;
      for (const [cid, ox, oy] of [[id, 0, 0], [def.pair, dx, dy]]) pctx.drawImage(getArt(cid, rot, 128), 132 - s / 2 - dx * s / 2 + ox * s, 132 - s / 2 - dy * s / 2 + oy * s, s, s);
    } else pctx.drawImage(getArt(id, rot, 224), 6, 6, 252, 252);
  }
  $('#pvMeta').textContent = `${g.tilesLeft} tiles left`;
}
$('#bRotL').onclick = () => rotate(-1); $('#bRotR').onclick = () => rotate(1);

// ---------------------------------------------------------------- placement snapping
function calcSnap() {
  ui.snap = null;
  if (!g || g.phase !== 'place' || !humanControl() || busy() || !ui.byCell.size) return;
  let cell = null;
  if (ui.mouse) {
    const wx = s2wx(ui.mouse.sx), wy = s2wy(ui.mouse.sy), th = Math.max(.75, 56 / cam.z);
    let best = th;
    for (const e of ui.byCell.values()) { const d = Math.hypot(e.x + .5 - wx, e.y + .5 - wy); if (d < best) { best = d; cell = e; } }
  } else if (ui.selected) cell = ui.byCell.get(ui.selected);
  if (!cell) return;
  let rot = cell.rots.includes(ui.rot) ? ui.rot : null;
  for (let i = 1; i < 4 && rot === null; i++) { const c = (ui.rot + i) % 4; if (cell.rots.includes(c)) rot = c; }
  ui.snap = { cell, rot };
}
function rotate(d) {
  if (!g || !humanControl() || g.phase !== 'place' || busy()) return;
  const s = ui.snap;
  if (s && s.cell.rots.length) { const r0 = s.rot; for (let i = 1; i <= 4; i++) { const c = (r0 + d * i + 8) % 4; if (s.cell.rots.includes(c)) { ui.rot = c; break; } } }
  else ui.rot = (ui.rot + d + 4) % 4;
}

// ---------------------------------------------------------------- ring menu
function figAnchor(o) { const t = g.tileAt(o.x, o.y), a = tileShapes(t.id, t.rot).anchors[o.f]; return { x: o.x + a[0], y: o.y + a[1] }; }
function ringCenterWorld() { const cs = g.lastPlaced.cells; return { x: cs.reduce((a, c) => a + c.x + .5, 0) / cs.length, y: cs.reduce((a, c) => a + c.y + .5, 0) / cs.length }; }
function buildRing(opts = ui.opts.filter(o => !o.portal && o.kind !== 'abbotReturn'), center = ringCenterWorld(), small = false) {
  const items = [];
  const sorted = opts.map(o => { const a = figAnchor(o); return { o, ang: ((Math.atan2(a.y - center.y, a.x - center.x) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI)) + (o.kind === 'large' ? .001 : 0) }; }).sort((a, b) => a.ang - b.ang);
  const N = sorted.length, w = Math.min(260 / Math.max(N, 1), 70) * Math.PI / 180, start = -Math.PI / 2 - N * w / 2;
  sorted.forEach((s, i) => items.push({ k: 'wedge', opt: s.o, a0: start + i * w, a1: start + (i + 1) * w }));
  const bub = [];
  if (!small) {
    const all = ui.opts || [];
    if (all.some(o => o.kind === 'abbotReturn')) bub.push({ id: 'recall', label: 'Recall' });
    if (all.some(o => o.builder)) bub.push({ id: 'builder', label: 'Builder', toggle: 'builder', icon: 'builder' });
    bub.push({ id: 'skip', label: 'Skip' });
    if (all.some(o => o.pig)) bub.push({ id: 'pig', label: 'Pig', toggle: 'pig', icon: 'pig' });
    if (all.some(o => o.portal)) bub.push({ id: 'portal', label: 'Portal' });
  } else bub.push({ id: 'back', label: 'Back' });
  bub.forEach((b, i) => { b.k = 'bubble'; b.ang = Math.PI / 2 + (i - (bub.length - 1) / 2) * 22 * Math.PI / 180; items.push(b); });
  return { cw: center, small, items, t0: now(), hover: null };
}
function ringGeom(r) {
  const cx = w2sx(r.cw.x), cy = w2sy(r.cw.y), half = cam.z / 2;
  if (r.small) return { cx, cy, rIn: 22, rOut: 56, rMid: 39 };
  const rIn = Math.max(56, half * 1.45 + 8), rOut = rIn + clamp(half * .5, 42, 54);
  return { cx, cy, rIn, rOut, rMid: (rIn + rOut) / 2 };
}
function ringHit(r, sx, sy) {
  const G = ringGeom(r), dx = sx - G.cx, dy = sy - G.cy, d = Math.hypot(dx, dy);
  let a = Math.atan2(dy, dx);
  for (const it of r.items) if (it.k === 'bubble') { const bx = G.cx + Math.cos(it.ang) * G.rMid, by = G.cy + Math.sin(it.ang) * G.rMid; if (Math.hypot(sx - bx, sy - by) <= (r.small ? 20 : 20)) return it; }
  if (d < G.rIn || d > G.rOut) return null;
  for (const it of r.items) if (it.k === 'wedge') { let x = a; while (x < it.a0) x += 2 * Math.PI; while (x > it.a0 + 2 * Math.PI) x -= 2 * Math.PI; if (x <= it.a1) return it; }
  return null;
}
function ringClick(it) {
  if (it.k === 'wedge') return placeOpt(it.opt);
  if (it.id === 'skip') return skip();
  if (it.id === 'builder') ui.builder = !ui.builder;
  else if (it.id === 'pig') ui.pig = !ui.pig;
  else if (it.id === 'recall') act(() => g.placeMeeple(ui.opts.find(o => o.kind === 'abbotReturn')));
  else if (it.id === 'portal') { ui.portal = true; ui.ring = { ...buildRing([], ringCenterWorld(), true), portalRoot: true }; }
  else if (it.id === 'back') { ui.portal = false; ui.ring = buildRing(); }
}
function placeOpt(o) { act(() => g.placeMeeple(o, { builder: ui.builder && o.builder, pig: ui.pig && o.pig })); }
function spotMarkers() {
  if (!ui.opts) return [];
  const out = new Map();
  for (const o of ui.opts) { if (o.kind === 'abbotReturn') continue; if (!!o.portal !== ui.portal) continue; const k = `${o.x},${o.y},${o.f}`; if (!out.has(k)) out.set(k, { opts: [], ...figAnchor(o) }); out.get(k).opts.push(o); }
  return [...out.values()];
}

// ---------------------------------------------------------------- input
const ptrs = new Map();
cv.addEventListener('pointerdown', e => {
  if (e.button === 2) return;
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, type: e.pointerType, t: now() });
  if (e.pointerType !== 'mouse') ui.mouse = null; else ui.mouse = { sx: e.clientX, sy: e.clientY };
});
cv.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') ui.mouse = { sx: e.clientX, sy: e.clientY };
  const p = ptrs.get(e.pointerId); if (!p) return;
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    const d0 = Math.hypot(a.x - b.x, a.y - b.y), mx0 = (a.x + b.x) / 2, my0 = (a.y + b.y) / 2;
    p.x = e.clientX; p.y = e.clientY;
    const d1 = Math.hypot(a.x - b.x, a.y - b.y), mx1 = (a.x + b.x) / 2, my1 = (a.y + b.y) / 2;
    const wx = s2wx(mx0), wy = s2wy(my0);
    cam.z = goal.z = clamp(cam.z * (d1 / (d0 || 1)), ZMIN, ZMAX); goal.anchor = null;
    cam.x = goal.x = wx - (mx1 - W / 2) / cam.z; cam.y = goal.y = wy - (my1 - H / 2) / cam.z;
    a.moved = b.moved = true; return;
  }
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  if (!p.moved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 6) p.moved = true;
  if (p.moved) { cam.x -= dx / cam.z; cam.y -= dy / cam.z; goal.x = cam.x; goal.y = cam.y; goal.anchor = null; }
  p.x = e.clientX; p.y = e.clientY;
});
const endPtr = e => {
  const p = ptrs.get(e.pointerId); ptrs.delete(e.pointerId); if (!p) return;
  if (!p.moved && e.type === 'pointerup' && ptrs.size === 0) onClick(e.clientX, e.clientY, p.type);
};
cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') ui.mouse = null; });
cv.addEventListener('wheel', e => { e.preventDefault(); const k = e.deltaMode === 1 ? 33 : 1; zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * k * .0016)); }, { passive: false });
cv.addEventListener('contextmenu', e => { e.preventDefault(); rotate(1); });
$('#bIn').onclick = () => zoomAt(W / 2, H / 2, 1.35); $('#bOut').onclick = () => zoomAt(W / 2, H / 2, 1 / 1.35); $('#bFit').onclick = fit;
$('#bAuto').onclick = e => { ui.autoplay = !ui.autoplay; e.target.classList.toggle('on', ui.autoplay); nextBot = now(); };
$('#sSpeed').onchange = e => { ui.speed = e.target.value; };
$('#bNew').onclick = () => { renderSetup(); $('#setup').classList.remove('hide'); };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === 'q') rotate(-1); else if (k === 'e' || k === 'r') rotate(1);
  else if (k === 's') skip(); else if (k === 'f') fit();
  else if (k === '+' || k === '=') zoomAt(W / 2, H / 2, 1.35); else if (k === '-') zoomAt(W / 2, H / 2, 1 / 1.35);
  else if (k === 'escape') ui.selected = null;
  else if (k.startsWith('arrow') && humanControl() && !busy() && g.phase === 'dragonOrient') { const d = { arrowup: 0, arrowright: 1, arrowdown: 2, arrowleft: 3 }[k]; if (ui.orient && ui.orient.includes(d)) act(() => g.orientDragon(d)); }
});

function onClick(sx, sy, type) {
  if (!g || !humanControl() || busy()) return;
  ensurePhase();
  const touch = type !== 'mouse';
  if (g.phase === 'place') {
    if (touch) {
      const wx = s2wx(sx), wy = s2wy(sy); let cell = null, best = Math.max(.6, 40 / cam.z);
      for (const e of ui.byCell.values()) { const d = Math.hypot(e.x + .5 - wx, e.y + .5 - wy); if (d < best) { best = d; cell = e; } }
      if (!cell) { ui.selected = null; return; }
      if (ui.selected === cell.k) { calcSnap(); if (ui.snap) { const s = ui.snap; act(() => g.placeTile(s.cell.x, s.cell.y, s.rot)); } }
      else ui.selected = cell.k;
    } else { calcSnap(); if (ui.snap) { const s = ui.snap; act(() => g.placeTile(s.cell.x, s.cell.y, s.rot)); } }
  } else if (g.phase === 'meeple') {
    if (ui.ring) { const it = ringHit(ui.ring, sx, sy); if (it) return ringClick(it); }
    for (const m of spotMarkers()) {
      if (Math.hypot(w2sx(m.x) - sx, w2sy(m.y) - sy) <= 16) {
        if (m.opts.length === 1 || !ui.portal) return placeOpt(m.opts[0]);
        ui.ring = buildRing(m.opts, { x: m.x, y: m.y }, true); ui.ring.sub = true; return;
      }
    }
  } else if (g.phase === 'dragonOrient' && ui.orient) {
    const dr = g.dragon;
    for (const d of ui.orient) { const px = w2sx(dr.x + .5 + DIRS[d][0] * .62), py = w2sy(dr.y + .5 + DIRS[d][1] * .62); if (Math.hypot(px - sx, py - sy) < Math.max(22, cam.z * .17)) return act(() => g.orientDragon(d)); }
  } else if (g.phase === 'dragonReturn' && ui.hoards) {
    for (const t of ui.hoards) if (Math.hypot(w2sx(t.x + .5) - sx, w2sy(t.y + .5) - sy) < Math.max(22, cam.z * .45)) return act(() => g.returnDragon(t.x, t.y));
  } else if (g.phase === 'fairy' && ui.fairyOpts) {
    for (const f of ui.fairyOpts) { const p = figPos(f); if (Math.hypot(p.x - sx, p.y - sy) < 22) return act(() => g.placeFairy(f.id)); }
  }
}

// ---------------------------------------------------------------- minimap
mini.addEventListener('pointerdown', e => { mini.setPointerCapture(e.pointerId); miniJump(e); });
mini.addEventListener('pointermove', e => { if (e.buttons) miniJump(e); });
let miniMap = null;
function miniJump(e) {
  if (!miniMap) return; const r = mini.getBoundingClientRect();
  const wx = miniMap.x0 + ((e.clientX - r.left) / r.width * mini.width - miniMap.ox) / miniMap.s, wy = miniMap.y0 + ((e.clientY - r.top) / r.height * mini.height - miniMap.oy) / miniMap.s;
  goal.anchor = null; goal.x = wx; goal.y = wy;
}
function drawMini() {
  const mw = mini.width, mh = mini.height;
  mctx.clearRect(0, 0, mw, mh);
  const bg = mctx.createLinearGradient(0, 0, 0, mh); bg.addColorStop(0, '#0d1236'); bg.addColorStop(1, '#161c4c'); mctx.fillStyle = bg; mctx.fillRect(0, 0, mw, mh);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const t of g.tiles.values()) { x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y); x1 = Math.max(x1, t.x + 1); y1 = Math.max(y1, t.y + 1); }
  const vx0 = s2wx(0), vy0 = s2wy(0), vx1 = s2wx(W), vy1 = s2wy(H);
  x0 = Math.min(x0, vx0) - 1; y0 = Math.min(y0, vy0) - 1; x1 = Math.max(x1, vx1) + 1; y1 = Math.max(y1, vy1) + 1;
  const s = Math.min(mw / (x1 - x0), mh / (y1 - y0)), ox = (mw - (x1 - x0) * s) / 2, oy = (mh - (y1 - y0) * s) / 2;
  miniMap = { x0, y0, s, ox, oy };
  for (const t of g.tiles.values()) { if (pendingTiles.has(key(t.x, t.y))) continue; mctx.drawImage(getArt(t.id, t.rot, 112), ox + (t.x - x0) * s, oy + (t.y - y0) * s, s + .6, s + .6); }
  for (const f of g.figures) { if (f.kind === 'builder' || f.kind === 'pig') continue; const t = g.tileAt(f.x, f.y); mctx.fillStyle = g.players[f.owner].color; mctx.strokeStyle = '#000'; mctx.beginPath(); mctx.arc(ox + (f.x + .5 - x0) * s, oy + (f.y + .5 - y0) * s, Math.max(2.5, s * .2), 0, 7); mctx.fill(); mctx.stroke(); }
  mctx.strokeStyle = '#ffcf7a'; mctx.lineWidth = 2; mctx.strokeRect(ox + (vx0 - x0) * s, oy + (vy0 - y0) * s, (vx1 - vx0) * s, (vy1 - vy0) * s);
}

// ---------------------------------------------------------------- drawing
const stars = Array.from({ length: 260 }, () => ({ x: Math.random(), y: Math.random(), d: .03 + Math.random() * .3, r: .4 + Math.random() * 1.3, ph: Math.random() * 6.3 }));
const lanternGlow = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,205,110,.85)'); gr.addColorStop(.35, 'rgba(255,170,70,.3)'); gr.addColorStop(1, 'rgba(255,150,40,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return c; })();
function makeLantern(hot) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 96; const x = c.getContext('2d');
  x.translate(32, 0);
  x.strokeStyle = '#2a2230'; x.lineWidth = 2.5; x.beginPath(); x.arc(0, 8, 6, Math.PI, 0); x.stroke();
  x.fillStyle = '#2a2230'; x.beginPath(); x.roundRect(-14, 12, 28, 7, 3); x.fill();
  const gr = x.createLinearGradient(0, 20, 0, 70); gr.addColorStop(0, hot ? '#fff6d0' : '#ffd77a'); gr.addColorStop(1, hot ? '#ffd27a' : '#e88a2a');
  x.fillStyle = gr; x.beginPath(); x.moveTo(-13, 19); x.lineTo(13, 19); x.quadraticCurveTo(18, 44, 10, 68); x.lineTo(-10, 68); x.quadraticCurveTo(-18, 44, -13, 19); x.fill();
  x.strokeStyle = 'rgba(60,30,10,.7)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(-4, 19); x.lineTo(-6, 68); x.moveTo(4, 19); x.lineTo(6, 68); x.stroke();
  x.fillStyle = 'rgba(255,255,230,.95)'; x.beginPath(); x.ellipse(0, 46, 5, 12, 0, 0, 7); x.fill();
  x.fillStyle = '#2a2230'; x.beginPath(); x.roundRect(-12, 68, 24, 7, 3); x.fill();
  return c;
}
const lanternA = makeLantern(false), lanternB = makeLantern(true);

function drawBG(t) {
  const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#060820'); bg.addColorStop(.6, '#0f1440'); bg.addColorStop(1, '#171d52');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const mg = ctx.createRadialGradient(W * .82, H * .14, 0, W * .82, H * .14, Math.max(W, H) * .5); mg.addColorStop(0, 'rgba(150,170,255,.22)'); mg.addColorStop(1, 'rgba(150,170,255,0)'); ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H);
  for (const s of stars) {
    const px = (((s.x * W - cam.x * 50 * s.d * (1 + cam.z / 200)) % W) + W) % W, py = (((s.y * H - cam.y * 50 * s.d * (1 + cam.z / 200)) % H) + H) % H;
    ctx.globalAlpha = .35 + .55 * (.5 + .5 * Math.sin(t * (.6 + s.d * 3) + s.ph)) * (.4 + s.d * 2);
    ctx.fillStyle = '#e8eeff'; ctx.beginPath(); ctx.arc(px, py, s.r * (.6 + s.d * 2), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function cellRect(x, y) { const x0 = Math.round(w2sx(x)), y0 = Math.round(w2sy(y)); return [x0, y0, Math.round(w2sx(x + 1)) - x0, Math.round(w2sy(y + 1)) - y0]; }
function figPos(f) {
  const t = g.tileAt(f.x, f.y); if (!t) return { x: -999, y: -999 };
  const a = tileShapes(t.id, t.rot).anchors[f.f] || [.5, .5];
  let wx = f.x + a[0], wy = f.y + a[1];
  if (f.attach) { const base = g.figures.find(b => b.id === f.attach) || held.find(h => h.fig.id === f.attach)?.fig; if (base) { const ba = tileShapes(t.id, t.rot).anchors[base.f] || a; wx = base.x + ba[0] + .17; wy = base.y + ba[1] + .1; } }
  return { x: w2sx(wx), y: w2sy(wy) };
}
function drawFig(f, tt, alpha = 1) {
  const p = figPos(f); if (p.x < -50 || p.x > W + 50 || p.y < -50 || p.y > H + 50) return;
  const col = g.players[f.owner].color, base = clamp(cam.z * .3, 10, 46);
  let s = base * (f.kind === 'large' ? 1.3 : f.attach ? .7 : 1);
  const pop = figPops.get(f.id); if (pop) { const u = (now() - pop) / 350; if (u < 1) s *= Math.max(.01, backOut(u)); else figPops.delete(f.id); }
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(0,0,10,.4)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + s * .45, s * .4, s * .13, 0, 0, 7); ctx.fill();
  ctx.globalCompositeOperation = 'lighter'; const gl = s * 1.5; ctx.globalAlpha = alpha * .5; ctx.drawImage(lanternGlow, p.x - gl, p.y - gl, gl * 2, gl * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = alpha;
  const name = f.kind === 'large' ? 'meeple' : f.kind;
  drawIcon(ctx, name, p.x, p.y - s * .1, s, col, f.kind === 'large' ? '#ffe39a' : 'rgba(5,8,25,.9)');
  if (f.kind === 'large') { ctx.strokeStyle = '#ffe39a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p.x, p.y - s * .1, s * .62, 0, 7); ctx.stroke(); }
  ctx.restore();
}
function drawWisp(p, t) {
  const s = clamp(cam.z * .2, 8, 30), x = p.x + s * .9, y = p.y - s * 1.1 + Math.sin(t * 3) * s * .15;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const gr = ctx.createRadialGradient(x, y, 0, x, y, s * 1.6); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(.25, 'rgba(210,240,255,.6)'); gr.addColorStop(1, 'rgba(160,210,255,0)');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, s * 1.6, 0, 7); ctx.fill();
  for (let i = 0; i < 5; i++) { const a = t * 2 + i * 1.26, r = s * (.7 + .3 * Math.sin(t * 4 + i)); ctx.fillStyle = 'rgba(235,250,255,.8)'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.6, 0, 7); ctx.fill(); }
  ctx.restore();
}
function featureCells(o) { const an = g.analyze(); const info = an.feats.get(an.rootOf(o.x, o.y, o.f)); return info ? [...info.cells] : []; }

function draw(t) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawBG(t);
  if (!g) return;
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  const z = cam.z, S = z > 128 ? 224 : 112, tn = now();
  const late = [];
  const newest = new Set(lastPlacedCells);
  for (const tl of g.tiles.values()) {
    const k = key(tl.x, tl.y); if (pendingTiles.has(k)) continue;
    const [x, y, w, h] = cellRect(tl.x, tl.y); if (x + w < 0 || y + h < 0 || x > W || y > H) continue;
    const pop = pops.get(k); const u = pop ? (tn - pop) / (340 * SPEEDS[ui.speed].anim + 1) : 1;
    if (u < 1 || newest.has(k)) { late.push({ tl, k, x, y, w, h, u }); continue; }
    if (pop) pops.delete(k);
    ctx.drawImage(getArt(tl.id, tl.rot, S), x, y, w, h);
  }
  for (const l of late) {
    ctx.save();
    if (newest.has(l.k)) { ctx.shadowColor = 'rgba(255,226,150,.95)'; ctx.shadowBlur = (16 + 6 * Math.sin(t * 2.5)) * Math.min(1, Math.max(.5, z / 80)); }
    let { x, y, w, h } = l;
    if (l.u < 1) { const sc = .7 + .3 * backOut(l.u), cx = x + w / 2, cy = y + h / 2; ctx.globalAlpha = Math.min(1, l.u * 3); w *= sc; h *= sc; x = cx - w / 2; y = cy - h / 2; }
    ctx.drawImage(getArt(l.tl.id, l.tl.rot, S), x, y, w, h); ctx.restore();
  }
  // river glints
  if (z > 40) {
    ctx.save(); ctx.strokeStyle = 'rgba(230,245,255,.55)'; ctx.lineWidth = Math.max(1, z * .018); ctx.setLineDash([z * .025, z * .12]); ctx.lineDashOffset = -t * z * .1; ctx.lineCap = 'round';
    for (const tl of g.tiles.values()) {
      if (!TILES[tl.id].river && !TILES[tl.id].features.some(f => f.type === 'river')) continue;
      const x = w2sx(tl.x), y = w2sy(tl.y); if (x + z < 0 || y + z < 0 || x > W || y > H) continue;
      for (const r of tileShapes(tl.id, tl.rot).rivers) if (!r.internal) for (const l of r.lines) { ctx.beginPath(); l.forEach((p, i) => (i ? ctx.lineTo(x + p[0] * z, y + p[1] * z) : ctx.moveTo(x + p[0] * z, y + p[1] * z))); ctx.stroke(); }
    }
    ctx.restore();
  }
  // beams: cell highlights
  for (const b of beams) {
    const u = (tn - b.t0) / b.dur, env = u < .25 ? u / .25 : 1 - (u - .25) / .75;
    ctx.save(); ctx.strokeStyle = b.col; ctx.fillStyle = b.col;
    for (const c of b.cells) { const [cx, cy] = c.split(',').map(Number); const [x, y, w, h] = cellRect(cx, cy); ctx.globalAlpha = .22 * env; ctx.fillRect(x, y, w, h); ctx.globalAlpha = .8 * env; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); }
    ctx.restore();
  }
  const ph = g.phase, hc = humanControl() && !busy();
  // legal lanterns + ghost
  if (ph === 'place' && hc && ui.byCell.size) {
    ctx.save();
    for (const e of ui.byCell.values()) {
      const [x, y, w, h] = cellRect(e.x, e.y); if (x + w < 0 || y + h < 0 || x > W || y > H) continue;
      const sn = ui.snap && ui.snap.cell === e, cx = x + w / 2, cy = y + h / 2, phs = (e.x * 7 + e.y * 13) % 6.28;
      const pulse = .5 + .5 * Math.sin(t * 2.2 + phs), L = clamp(z * .32, 15, 56) * (sn ? 1.25 : 1);
      ctx.strokeStyle = `rgba(255,205,120,${.18 + .15 * pulse})`; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 8); ctx.stroke(); ctx.setLineDash([]);
      if (sn) continue;
      const sway = Math.sin(t * 1.5 + phs) * .09;
      ctx.save(); ctx.translate(cx, cy - L * .5); ctx.rotate(sway);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .55 + .4 * pulse; const gl = L * (1.5 + .3 * pulse); ctx.drawImage(lanternGlow, -gl, -gl * .3, gl * 2, gl * 2);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = .85 + .15 * pulse;
      ctx.strokeStyle = 'rgba(200,190,170,.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -L * .4); ctx.lineTo(0, 0); ctx.stroke();
      ctx.drawImage(lanternA, -L / 2, 0, L, L * 1.5);
      ctx.restore();
    }
    ctx.restore();
    // ghost
    const sn = ui.snap;
    if (sn) {
      const cells = sn.cell.cells[sn.rot];
      ctx.save(); ctx.globalAlpha = .88;
      for (const c of cells) { const [x, y, w, h] = cellRect(c.x, c.y); ctx.shadowColor = 'rgba(255,214,130,.95)'; ctx.shadowBlur = 16 + 8 * Math.sin(t * 5); ctx.drawImage(getArt(c.id, sn.rot, S), x, y, w, h); }
      ctx.shadowBlur = 0; ctx.globalAlpha = 1; ctx.strokeStyle = '#ffe3a6'; ctx.lineWidth = 2;
      for (const c of cells) { const [x, y, w, h] = cellRect(c.x, c.y); ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); }
      // rotation pips
      const [x, y, w, h] = cellRect(sn.cell.x, sn.cell.y);
      sn.cell.rots.forEach((r, i) => { ctx.fillStyle = r === sn.rot ? '#ffe3a6' : 'rgba(255,227,166,.35)'; ctx.beginPath(); ctx.arc(x + w / 2 + (i - (sn.cell.rots.length - 1) / 2) * 12, y + h + 10, 3.5, 0, 7); ctx.fill(); });
      ctx.restore();
    } else if (ui.mouse && ui.mouse.sx > 0) {
      const def = TILES[g.tile], [dx, dy] = def.pair ? rotOff(1, 0, ui.rot) : [0, 0], s = z * .85;
      ctx.save(); ctx.globalAlpha = .38;
      const list = def.pair ? [[g.tile, 0, 0], [def.pair, dx, dy]] : [[g.tile, 0, 0]];
      for (const [id, ox, oy] of list) ctx.drawImage(getArt(id, ui.rot, S), ui.mouse.sx - s / 2 - (def.pair ? dx * s / 2 : 0) + ox * s, ui.mouse.sy - s / 2 - (def.pair ? dy * s / 2 : 0) + oy * s, s, s);
      ctx.restore();
    }
    if (ui.selected && !ui.mouse) { const e = ui.byCell.get(ui.selected); if (e && !ui.snap) { /* touch select handled by snap */ } }
  }
  // figures
  for (const f of g.figures) if (!pendingFigs.has(f.id)) drawFig(f, t);
  for (const h of held) if (!pendingFigs.has(h.fig.id) && !g.figures.some(f => f.id === h.fig.id)) drawFig(h.fig, t);
  const fid = vis.fairy; if (fid != null) { const f = g.figures.find(f => f.id === fid) || held.find(h => h.fig.id === fid)?.fig; if (f) drawWisp(figPos(f), t); }
  // dragon
  const d = vis.dragon;
  if (d) {
    const cx = w2sx(d.x + .5), cy = w2sy(d.y + .5);
    if (cx > -200 && cx < W + 200 && cy > -200 && cy < H + 200) drawDragon(ctx, cx, cy, z * .95, (d.dir == null ? 0 : d.dir) * Math.PI / 2 + Math.sin(t * 1.2) * .03, t);
  }
  if (ph === 'dragonOrient' && hc && ui.orient && g.dragon) {
    for (const dir of ui.orient) {
      const px = w2sx(g.dragon.x + .5 + DIRS[dir][0] * .62), py = w2sy(g.dragon.y + .5 + DIRS[dir][1] * .62), r = Math.max(18, z * .15);
      const hov = ui.mouse && Math.hypot(ui.mouse.sx - px, ui.mouse.sy - py) < r * 1.3;
      ctx.save(); ctx.translate(px, py); ctx.rotate(dir * Math.PI / 2);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .6 + .3 * Math.sin(t * 4); ctx.drawImage(lanternGlow, -r * 1.8, -r * 1.8, r * 3.6, r * 3.6); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.fillStyle = hov ? '#fff1c0' : '#ffb04a'; ctx.strokeStyle = '#4a1d08'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * .8, r * .6); ctx.lineTo(0, r * .2); ctx.lineTo(-r * .8, r * .6); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }
  }
  if (ph === 'dragonReturn' && hc && ui.hoards) for (const hd of ui.hoards) {
    const cx = w2sx(hd.x + .5), cy = w2sy(hd.y + .5), r = Math.max(14, z * .4);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .5 + .4 * Math.sin(t * 4); ctx.drawImage(lanternGlow, cx - r * 1.5, cy - r * 1.5, r * 3, r * 3); ctx.restore();
    drawDragon(ctx, cx, cy, z * .6, 0, t);
  }
  if (ph === 'fairy' && hc && ui.fairyOpts) for (const f of ui.fairyOpts) { const p = figPos(f); ctx.save(); ctx.strokeStyle = `rgba(200,235,255,${.6 + .4 * Math.sin(t * 5)})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p.x, p.y, 20 + 3 * Math.sin(t * 5), 0, 7); ctx.stroke(); ctx.restore(); }
  // meeple markers + ring
  if (ph === 'meeple' && hc && ui.opts) {
    const mouse = ui.mouse, ring = ui.ring;
    if (ring) ring.hover = mouse ? ringHit(ring, mouse.sx, mouse.sy) : null;
    const hoverOpt = ring && ring.hover && ring.hover.k === 'wedge' ? ring.hover.opt : null;
    if (hoverOpt) { ctx.save(); ctx.fillStyle = 'rgba(255,225,150,.18)'; ctx.strokeStyle = 'rgba(255,225,150,.8)'; ctx.lineWidth = 2; for (const c of featureCells(hoverOpt)) { const [cx, cy] = c.split(',').map(Number); const [x, y, w, h] = cellRect(cx, cy); ctx.fillRect(x, y, w, h); ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); } ctx.restore(); }
    const col = g.currentPlayer.color;
    for (const m of spotMarkers()) {
      const px = w2sx(m.x), py = w2sy(m.y), hov = (hoverOpt && m.opts.includes(hoverOpt)) || (mouse && Math.hypot(mouse.sx - px, mouse.sy - py) < 16);
      ctx.save(); const r = (hov ? 11 : 7) + 2 * Math.sin(t * 5);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .7; ctx.drawImage(lanternGlow, px - r * 2.4, py - r * 2.4, r * 4.8, r * 4.8); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.strokeStyle = ui.portal ? '#d6a8ff' : col; ctx.lineWidth = 2.5; ctx.fillStyle = 'rgba(10,14,40,.7)'; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
      if (hov && ring && !ui.portal) { const G = ringGeom(ring); const w = ring.items.find(i => i.k === 'wedge' && m.opts.includes(i.opt)); if (w) { const am = (w.a0 + w.a1) / 2; ctx.strokeStyle = 'rgba(255,225,150,.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(G.cx + Math.cos(am) * G.rIn, G.cy + Math.sin(am) * G.rIn); ctx.stroke(); } }
    }
    if (ring) drawRing(ring, t);
  }
  // beams (light columns), sparks, flies, floaters
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const b of beams) {
    const u = (tn - b.t0) / b.dur, env = u < .3 ? u / .3 : 1 - (u - .3) / .7, px = w2sx(b.wx), py = w2sy(b.wy), hgt = Math.min(H, z * 4.5) * Math.min(1, u * 4), wd = Math.max(8, z * .3) * (1 - .4 * u);
    const gr = ctx.createLinearGradient(0, py, 0, py - hgt); gr.addColorStop(0, 'rgba(255,240,190,.95)'); gr.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.globalAlpha = env * .85; ctx.fillStyle = gr; ctx.fillRect(px - wd / 2, py - hgt, wd, hgt);
    ctx.globalAlpha = env * .5; ctx.fillRect(px - wd * 1.2, py - hgt * .6, wd * 2.4, hgt * .6);
    const rg = ctx.createRadialGradient(px, py, 0, px, py, z * .6 * (.4 + u)); rg.addColorStop(0, 'rgba(255,240,190,.9)'); rg.addColorStop(1, 'rgba(255,220,140,0)'); ctx.globalAlpha = env; ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(px, py, z * .6 * (.4 + u), 0, 7); ctx.fill();
  }
  for (const s of sparks) { const u = (tn - s.t0) / 1000; ctx.globalAlpha = Math.max(0, 1 - u); ctx.fillStyle = s.col; ctx.beginPath(); ctx.arc(w2sx(s.wx + s.vx * u * .6), w2sy(s.wy + s.vy * u), 2.5, 0, 7); ctx.fill(); }
  for (const f of flies) {
    const u = (tn - f.t0) / f.dur; if (u < 0 || u > 1) continue;
    const el = document.querySelector(`.pc[data-i="${f.p}"] .sc`), r = el ? el.getBoundingClientRect() : { left: 60, top: 60, width: 20, height: 20 };
    const tx = r.left + r.width / 2, ty = r.top + r.height / 2;
    const sx0 = f.wx == null ? W / 2 : w2sx(f.wx), sy0 = f.wx == null ? H / 2 : w2sy(f.wy);
    const mx = (sx0 + tx) / 2 + f.ox, my = (sy0 + ty) / 2 + f.oy;
    for (let k = 0; k < 4; k++) { const v = Math.max(0, ease(u) - k * .03), a = 1 - v; const x = a * a * sx0 + 2 * a * v * mx + v * v * tx, y = a * a * sy0 + 2 * a * v * my + v * v * ty; ctx.globalAlpha = (1 - k * .25) * (u < .1 ? u * 10 : 1); ctx.fillStyle = k ? 'rgba(220,255,150,.7)' : '#f4ffb0'; ctx.beginPath(); ctx.arc(x, y, k ? 2 : 3.2, 0, 7); ctx.fill(); if (!k) { ctx.globalAlpha *= .5; ctx.drawImage(lanternGlow, x - 12, y - 12, 24, 24); } }
  }
  ctx.restore();
  for (const f of floaters) { const u = (tn - f.t0) / 1500; ctx.save(); ctx.globalAlpha = Math.max(0, 1 - u * u); ctx.font = `700 ${clamp(z * .3, 20, 40)}px Cinzel, serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff6d0'; ctx.shadowColor = f.col; ctx.shadowBlur = 14; ctx.fillText(f.text, w2sx(f.wx), w2sy(f.wy) - z * (.3 + u * 1.2)); ctx.restore(); }
}
function drawRing(r, t) {
  const G = ringGeom(r), u = Math.min(1, (now() - r.t0) / 220), sc = .6 + .4 * ease(u);
  ctx.save(); ctx.globalAlpha = u; ctx.translate(G.cx, G.cy); ctx.scale(sc, sc); ctx.translate(-G.cx, -G.cy);
  const col = g.currentPlayer.color;
  for (const it of r.items) {
    if (it.k === 'wedge') {
      const hov = r.hover === it, gap = .012;
      ctx.beginPath(); ctx.arc(G.cx, G.cy, G.rOut, it.a0 + gap, it.a1 - gap); ctx.arc(G.cx, G.cy, G.rIn, it.a1 - gap, it.a0 + gap, true); ctx.closePath();
      ctx.fillStyle = hov ? 'rgba(90,100,175,.96)' : 'rgba(16,22,56,.9)'; ctx.fill(); ctx.strokeStyle = hov ? '#ffe3a6' : 'rgba(255,207,122,.45)'; ctx.lineWidth = hov ? 2.5 : 1.2; ctx.stroke();
      const am = (it.a0 + it.a1) / 2, x = G.cx + Math.cos(am) * G.rMid, y = G.cy + Math.sin(am) * G.rMid;
      const sz = it.opt.kind === 'large' ? 27 : 22;
      drawIcon(ctx, it.opt.kind === 'abbot' ? 'abbot' : 'meeple', x, y - 3, sz, col, it.opt.kind === 'large' ? '#ffe39a' : 'rgba(5,8,25,.9)');
      ctx.fillStyle = '#ffe3a6'; ctx.font = '700 9px Cinzel, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(FEATLET[it.opt.type] || '?', G.cx + Math.cos(am) * (G.rOut - 8), G.cy + Math.sin(am) * (G.rOut - 8));
    } else {
      const x = G.cx + Math.cos(it.ang) * G.rMid, y = G.cy + Math.sin(it.ang) * G.rMid, hov = r.hover === it, on = it.toggle && ui[it.toggle];
      ctx.beginPath(); ctx.arc(x, y, 19, 0, 7); ctx.fillStyle = on ? 'rgba(255,200,110,.9)' : hov ? 'rgba(90,100,175,.96)' : 'rgba(16,22,56,.92)'; ctx.fill(); ctx.strokeStyle = hov || on ? '#ffe3a6' : 'rgba(255,207,122,.5)'; ctx.lineWidth = 1.8; ctx.stroke();
      if (it.icon) drawIcon(ctx, it.icon, x, y - 4, 13, on ? '#2a1a05' : col, null);
      ctx.fillStyle = on ? '#2a1a05' : '#ffe3a6'; ctx.font = '700 8.5px Cinzel, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(it.label, x, y + (it.icon ? 8 : 0));
    }
  }
  if (r.hover && r.hover.k === 'wedge') {
    const o = r.hover.opt, txt = `${o.kind === 'large' ? 'Large meeple' : o.kind === 'abbot' ? 'Abbot' : 'Meeple'} on ${FEATNAME[o.type] || o.type}${o.builder && ui.builder ? ' + builder' : ''}${o.pig && ui.pig ? ' + pig' : ''}`;
    ctx.font = '600 12px Inter'; const w = ctx.measureText(txt).width + 18; ctx.fillStyle = 'rgba(14,18,46,.92)'; ctx.beginPath(); ctx.roundRect(G.cx - w / 2, G.cy - G.rOut - 30, w, 22, 11); ctx.fill(); ctx.fillStyle = '#ffe3a6'; ctx.textAlign = 'center'; ctx.fillText(txt, G.cx, G.cy - G.rOut - 19);
  }
  ctx.restore();
}
function frame() {
  requestAnimationFrame(frame);
  const t = now() / 1000;
  draw(t);
  if (g) { if (!frame.n) frame.n = 0; if (frame.n++ % 3 === 0) drawMini(); }
}

// ---------------------------------------------------------------- final screen
function showFinal() {
  const ps = g.players.map((p, i) => ({ p, i, bd: bd[i] })).sort((a, b) => b.p.score - a.p.score);
  const top = ps[0].p.score, winners = ps.filter(x => x.p.score === top);
  const cols = [['road', 'Roads'], ['city', 'Cities'], ['cloister', 'Cloisters'], ['field', 'Fields'], ['pig', 'Pigs'], ['fairy', 'Fairy'], ['goods', 'Goods'], ['abbot', '']].filter(c => c[1] && ps.some(x => x.bd[c[0]]));
  $('#finalCard').innerHTML = `<h1>${winners.length > 1 ? 'A shared dawn' : winners[0].p.name + ' wins'}</h1><div class="sub">${winners.map(w => w.p.name).join(' & ')} carried the night with ${top} points</div>
  <table><tr><th></th>${cols.map(c => `<th>${c[1]}</th>`).join('')}<th>Total</th></tr>${ps.map(x => `<tr class="${x.p.score === top ? 'win' : ''}"><td><span style="color:${x.p.color}">●</span> ${x.p.name}</td>${cols.map(c => `<td>${x.bd[c[0]] || 0}</td>`).join('')}<td class="tot">${x.p.score}</td></tr>`).join('')}</table>
  <div style="display:flex;gap:10px;justify-content:center"><button id="fAgain" class="go" style="margin:6px 0 0">Play again</button><button id="fSetup" style="margin-top:6px">Setup</button><button id="fView" style="margin-top:6px">View the map</button></div>`;
  $('#final').classList.remove('hide');
  $('#fAgain').onclick = startGame; $('#fSetup').onclick = () => { $('#final').classList.add('hide'); renderSetup(); $('#setup').classList.remove('hide'); }; $('#fView').onclick = () => { $('#final').classList.add('hide'); fit(); };
  for (let i = 0; i < 40; i++) sparks.push({ wx: cam.x + (Math.random() - .5) * W / cam.z, wy: cam.y + H / cam.z / 2, vx: (Math.random() - .5) * .3, vy: -2 - Math.random() * 3, t0: now() + Math.random() * 2000, col: '#ffd27a' });
}

renderSetup();
requestAnimationFrame(frame);
window.__B = { get g() { return g; }, ui, cam, goal, act, startGame, cfg, anim, fit };

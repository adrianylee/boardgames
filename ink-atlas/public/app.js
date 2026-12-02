// Ink Atlas: table client. The server owns the game. From each state it sends, this page rebuilds a read-only copy of
// the rules object, so highlights and scoring outlines come from the same code that judges the moves.
import { Game, COLORS } from './core/engine.js';
import { TILES, EXPANSIONS } from './core/tiles.js';
import { tileShapes } from './core/shapes.js';
import { getArt, drawFigure, drawWyrm, drawSprite, drawCompass, INK } from './art.js';
import { RULES } from './rules.js';

const T = 100;
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const now = () => performance.now();
const key = (x, y) => x + ',' + y;
const rotOff = (dx, dy, rot) => { for (let i = 0; i < rot; i++) [dx, dy] = [-dy, dx]; return [dx, dy]; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const cv = $('#board'), ctx = cv.getContext('2d');
let W = 0, H = 0, dpr = 1;
const cam = { x: 50, y: 50, z: 1.2 }, tgt = { x: 50, y: 50, z: 1.2 };
let zoomAnchor = null;

const S = {
  g: null, busy: false, humanUI: false, pace: 1, speed: 1, gid: 0, fitted: false, seen: 0, games: -1,
  rot: 0, spots: new Map(), ghost: null, hover: null, hot: [],
  mopts: [], kinds: [], kind: 'meeple', withB: false, withP: false,
  tileT: new Map(), figT: new Map(), hl: null, extra: [], wyrm: null, sprite: null, turn: 0,
  disp: [], puffs: [], hand: null,
};
// V is the server's latest view that has been shown; S.g is the rules object rebuilt from it.
let V = null;

// ---------- icons ----------
const ICO = {
  meeple: '<svg viewBox="0 0 20 20"><path d="M10 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM6.4 9h7.2l4.4 5.2-3 1.8-1.8-1.8V19H6.8v-4.8L5 16l-3-1.8z"/></svg>',
  large: '<svg viewBox="0 0 20 20"><path d="M10 1a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8zM5.6 8.4h8.8l5 6-3.4 2-2-2V19.4H6l0-5-2 2-3.4-2z"/></svg>',
  hermit: '<svg viewBox="0 0 20 20"><path d="M10 .5l3.2 4H6.8zM10 4.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2zM6.6 10.4h6.8l4.2 5-2.8 1.7-1.7-1.7V19.5H6.9v-4.1l-1.7 1.7L2.4 15.4z"/></svg>',
  mason: '<svg viewBox="0 0 20 20"><path d="M10 2L2 18h16z"/></svg>',
  pig: '<svg viewBox="0 0 20 20"><ellipse cx="9" cy="11" rx="7" ry="5"/><circle cx="16.5" cy="11" r="2.4"/><path d="M12 6.4l1-3.6 2.6 3z"/></svg>',
  chicken: '<svg viewBox="0 0 20 20"><ellipse cx="9" cy="12" rx="5.8" ry="4.6"/><circle cx="14" cy="6" r="2.8"/><path d="M16.6 5.6L19.4 7l-2.8 1.2z"/></svg>',
  grain: '<svg viewBox="0 0 20 20"><path d="M10 19V6" fill="none"/><ellipse cx="10" cy="4" rx="1.8" ry="3"/><ellipse cx="6.5" cy="8" rx="1.6" ry="2.8"/><ellipse cx="13.5" cy="8" rx="1.6" ry="2.8"/><ellipse cx="6.5" cy="13" rx="1.6" ry="2.8"/><ellipse cx="13.5" cy="13" rx="1.6" ry="2.8"/></svg>',
  cloth: '<svg viewBox="0 0 20 20"><rect x="2" y="5" width="14" height="10" rx="1"/><ellipse cx="16" cy="10" rx="2.2" ry="5"/></svg>',
};
const KIND_NAMES = { meeple: 'Meeple', large: 'Large Meeple', hermit: 'Hermit' };
const iconCache = new Map();
function figIcon(kind, color) {
  const key = kind + color;
  if (!iconCache.has(key)) {
    const c = document.createElement('canvas'); c.width = c.height = 48;
    const s = { large: 9.5, pig: 13, mason: 13 }[kind] || 14;
    drawFigure(c.getContext('2d'), kind, kind === 'pig' ? 22 : 24, kind === 'pig' ? 26 : 22, s, color);
    iconCache.set(key, `<img class="fig" alt="${kind}" src="${c.toDataURL()}">`);
  }
  return iconCache.get(key);
}

// ---------- camera ----------
const w2s = (wx, wy) => [(wx - cam.x) * cam.z + W / 2, (wy - cam.y) * cam.z + H / 2];
const s2w = (sx, sy) => [(sx - W / 2) / cam.z + cam.x, (sy - H / 2) / cam.z + cam.y];
const safe = () => (W < 760 ? { l: 8, r: W - 8, t: 96, b: H - 190 } : { l: Math.min(280, W * 0.25), r: W - Math.min(256, W * 0.22), t: 60, b: H - 120 });

function focusWorld(wx, wy, { minZ = 0, force = false } = {}) {
  const sr = safe();
  const sx = (wx - tgt.x) * tgt.z + W / 2, sy = (wy - tgt.y) * tgt.z + H / 2;
  const inside = sx > sr.l + 40 && sx < sr.r - 40 && sy > sr.t + 40 && sy < sr.b - 40;
  if (force || !inside || tgt.z < minZ) {
    if (tgt.z < minZ) tgt.z = minZ;
    tgt.x = wx - ((sr.l + sr.r) / 2 - W / 2) / tgt.z;
    tgt.y = wy - ((sr.t + sr.b) / 2 - H / 2) / tgt.z;
    zoomAnchor = null;
  }
}

function fitAll(snap = false) {
  const g = S.g; if (!g) return;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const t of g.tiles.values()) { x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y); x1 = Math.max(x1, t.x + 1); y1 = Math.max(y1, t.y + 1); }
  const sr = safe();
  const z = clamp(Math.min((sr.r - sr.l) / ((x1 - x0 + 1.2) * T), (sr.b - sr.t) / ((y1 - y0 + 1.2) * T)), 0.2, 1.4);
  tgt.z = z;
  const wx = ((x0 + x1) / 2) * T, wy = ((y0 + y1) / 2) * T;
  tgt.x = wx - ((sr.l + sr.r) / 2 - W / 2) / z; tgt.y = wy - ((sr.t + sr.b) / 2 - H / 2) / z;
  zoomAnchor = null;
  if (snap) { cam.x = tgt.x; cam.y = tgt.y; cam.z = tgt.z; }
}

function stepCam(dt) {
  const k = 1 - Math.exp(-dt * 11);
  if (zoomAnchor) {
    cam.z += (tgt.z - cam.z) * k;
    if (Math.abs(tgt.z - cam.z) < 1e-4) { cam.z = tgt.z; }
    cam.x = zoomAnchor.wx - (zoomAnchor.sx - W / 2) / cam.z; cam.y = zoomAnchor.wy - (zoomAnchor.sy - H / 2) / cam.z;
    tgt.x = cam.x; tgt.y = cam.y;
    if (cam.z === tgt.z) zoomAnchor = null;
  } else {
    cam.x += (tgt.x - cam.x) * k; cam.y += (tgt.y - cam.y) * k; cam.z += (tgt.z - cam.z) * k;
  }
}

function zoomBy(f) {
  tgt.z = clamp(tgt.z * f, 0.2, 3);
  const [wx, wy] = s2w(W / 2, H / 2);
  zoomAnchor = { sx: W / 2, sy: H / 2, wx, wy };
}

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
}
window.addEventListener('resize', resize);

// ---------- paper textures ----------
let stainPat = null;
function makeTextures() {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), im = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const r = Math.random(); im.data[i * 4] = 255 - r * 42; im.data[i * 4 + 1] = 255 - r * 52; im.data[i * 4 + 2] = 255 - r * 78; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
  $('#grain').style.backgroundImage = `url(${c.toDataURL()})`;
  const m = 512, s = document.createElement('canvas'); s.width = s.height = m;
  const h = s.getContext('2d'); h.fillStyle = '#ecdcb0'; h.fillRect(0, 0, m, m);
  for (let i = 0; i < 34; i++) {
    const x = Math.random() * m, y = Math.random() * m, r = 40 + Math.random() * 110, col = Math.random() < 0.55 ? '186,146,86' : '255,246,214', a = Math.random() < 0.55 ? 0.1 : 0.2;
    for (const [ox, oy] of [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m], [m, m], [-m, -m], [m, -m], [-m, m]]) {
      const gr = h.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
      h.fillStyle = gr; h.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  h.fillStyle = 'rgba(80,55,30,.35)';
  for (let i = 0; i < 40; i++) { h.beginPath(); h.arc(Math.random() * m, Math.random() * m, Math.random() * 1.1 + 0.3, 0, 7); h.fill(); }
  stainPat = ctx.createPattern(s, 'repeat');
}

// ---------- async helpers ----------
const sleep = ms => new Promise(r => setTimeout(r, ms / S.speed));
const tween = (ms, fn) => new Promise(res => {
  const t0 = now(), d = ms / S.speed;
  const tick = () => { const u = Math.min(1, (now() - t0) / d); fn(u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2); if (u < 1) setTimeout(tick, 16); else res(); };
  tick();
});
function banner(text, ms = 1300) {
  const b = $('#banner'); b.textContent = text; b.classList.add('show');
  clearTimeout(banner.t); banner.t = setTimeout(() => b.classList.remove('show'), ms / S.speed);
}
function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 1800); }
function addLog(text) {
  if (!text) return;
  const p = document.createElement('p'); p.textContent = text;
  const b = $('#logbody'); b.prepend(p); while (b.children.length > 60) b.lastChild.remove();
}

// ---------- HUD ----------
function buildHUD() {
  const g = S.g, list = $('#plist2'); list.innerHTML = '';
  const ex = g.exp;
  g.players.forEach((p, i) => {
    const kinds = [['meeple', 'Meeples']];
    if (ex.taverns) kinds.push(['large', 'Large meeple']);
    if (ex.hermit) kinds.push(['hermit', 'Hermit']);
    if (ex.merchants) kinds.push(['mason', 'Mason'], ['pig', 'Pig']);
    const row = document.createElement('div'); row.className = 'prow'; row.id = 'prow' + i;
    row.innerHTML = `<span class="sw" style="--c:${p.color}">${figIcon('meeple', p.color)}</span><span class="nm">${esc(p.name)}${i === V.you ? '<i>(you)</i>' : ''}</span><span class="sc" id="sc${i}">0</span>
      <div class="sup">${kinds.map(([k, n]) => `<span class="it" data-k="${k}" title="${n} in supply">${figIcon(k, p.color)}<b>0</b></span>`).join('')}${ex.merchants ? ['chicken', 'grain', 'cloth'].map(k => `<span class="it g" data-g="${k}" title="${k} tokens">${ICO[k]}<b>0</b></span>`).join('') : ''}</div>`;
    list.appendChild(row);
  });
}
function updateHUD() {
  const g = S.g; if (!g) return;
  g.players.forEach((p, i) => {
    const row = $('#prow' + i); if (!row) return;
    row.classList.toggle('cur', i === S.turn);
    row.classList.toggle('away', !V.players[i]?.online);
    row.querySelectorAll('[data-k]').forEach(e => { e.lastChild.textContent = p.supply[e.dataset.k]; });
    row.querySelectorAll('[data-g]').forEach(e => { e.lastChild.textContent = p.goods[e.dataset.g]; });
  });
  $('#left').textContent = V.game.left + (g.tile ? 1 : 0);
}
function tickScore(p, pts) {
  const from = S.disp[p], to = from + pts; S.disp[p] = to;
  const el = $('#sc' + p); if (!el) return;
  const n = Math.max(1, Math.min(pts, 12)); let i = 0;
  const iv = setInterval(() => { i++; el.textContent = Math.round(from + (to - from) * i / n); if (i >= n) { clearInterval(iv); el.textContent = S.disp[p]; } }, 40 / S.speed);
  el.classList.add('bump'); setTimeout(() => el.classList.remove('bump'), 400);
}
function syncDisplay() {
  const g = S.g;
  S.extra = []; S.hl = null;
  S.wyrm = g.wyrm ? { x: g.wyrm.x, y: g.wyrm.y, dir: g.wyrm.dir ?? (S.wyrm ? S.wyrm.dir : 2) } : null;
  S.sprite = g.sprite; S.turn = g.current;
  g.players.forEach((p, i) => { S.disp[i] = p.score; const el = $('#sc' + i); if (el) el.textContent = p.score; });
  updateHUD();
}

const tileNote = id => {
  const d = TILES[id]; if (!d) return '';
  const n = [];
  if (d.exp && d.exp !== 'river') n.push(EXPANSIONS.find(e => e.key === d.exp)?.name);
  if (d.flags.wyrm) n.push('Wakes the wyrm');
  if (d.flags.hoard) n.push('Wyrm hoard');
  if (d.flags.portal) n.push('Magic portal');
  if (d.flags.tunnel) n.push('Tunnel');
  if (d.pair) n.push('Double tile');
  return n.filter(Boolean).join(' · ');
};

function renderPreview() {
  const g = S.g, c = $('#prev'), x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
  if (!g) return;
  if (g.tile) S.hand = g.tile;
  const id = S.hand; if (!id) return;
  const cells = [[0, 0, id]];
  if (TILES[id].pair) { const [dx, dy] = rotOff(1, 0, S.rot); cells.push([dx, dy, TILES[id].pair]); }
  const xs = cells.map(c => c[0]), ys = cells.map(c => c[1]);
  const mnx = Math.min(...xs), mny = Math.min(...ys), w = Math.max(...xs) - mnx + 1, h = Math.max(...ys) - mny + 1;
  const sz = Math.min(c.width / w, c.height / h) * 0.94, ox = (c.width - w * sz) / 2, oy = (c.height - h * sz) / 2;
  x.globalAlpha = g.tile ? 1 : 0.4;
  for (const [dx, dy, tid] of cells) { x.drawImage(getArt(tid, S.rot), ox + (dx - mnx) * sz, oy + (dy - mny) * sz, sz, sz); x.strokeStyle = INK; x.lineWidth = 2; x.strokeRect(ox + (dx - mnx) * sz, oy + (dy - mny) * sz, sz, sz); }
  x.globalAlpha = 1;
  $('#handnote').textContent = g.tile ? tileNote(id) : 'Placed.';
}

// ---------- action bar ----------
function renderActionBar() {
  const g = S.g, el = $('#acts'), pr = $('#prompt'), bar = $('#actionbar');
  el.innerHTML = '';
  if (!g || g.phase === 'over') { bar.classList.add('off'); return; }
  bar.classList.remove('off');
  const p = g.currentPlayer;
  if (S.busy || !S.humanUI) { pr.textContent = g.current === V.you ? '…' : `${p.name} ponders the map…`; return; }
  const btn = (label, cls, fn, title) => { const b = document.createElement('button'); b.className = 'btn ' + (cls || ''); b.textContent = label; if (title) b.title = title; b.onclick = fn; el.appendChild(b); };
  switch (g.phase) {
    case 'place': pr.textContent = 'Click a dotted circle to lay your tile there, click it again to rotate. Right-click turns it back.'; break;
    case 'meeple': {
      pr.textContent = 'Pin a follower to a feature, or leave the map as it stands.';
      if (S.kinds.length > 1) for (const k of S.kinds) btn(KIND_NAMES[k], S.kind === k ? 'on' : '', () => { S.kind = k; renderActionBar(); });
      const cur = S.mopts.filter(o => o.kind === S.kind);
      if (cur.some(o => o.mason)) btn('+ Mason', S.withB ? 'on' : '', () => { S.withB = !S.withB; renderActionBar(); }, 'Attach your mason to the follower');
      if (cur.some(o => o.pig)) btn('+ Pig', S.withP ? 'on' : '', () => { S.withP = !S.withP; renderActionBar(); }, 'Attach your pig to the follower');
      if (S.mopts.some(o => o.kind === 'hermitReturn')) btn('Recall Hermit', '', () => play({ type: 'recall' }));
      if (S.mopts.some(o => o.portal)) pr.textContent += ' The magic portal lets you pin any open feature.';
      btn('No follower', 'primary', () => play({ type: 'skip' }));
      break;
    }
    case 'wyrmOrient': pr.textContent = 'Click an arrow to point the wyrm.'; break;
    case 'wyrmReturn': pr.textContent = 'Click a hoard to send the wyrm home.'; break;
    case 'sprite': pr.textContent = 'Station the sprite beside one of your followers.'; btn('No sprite', 'primary', () => play({ type: 'skip' })); break;
  }
}

// ---------- turn flow ----------
function enterHuman() {
  const g = S.g;
  S.humanUI = true; S.ghost = null; S.spots = new Map(); S.mopts = []; S.hover = null;
  const lp = g.lastPlaced;
  if (g.phase === 'place') {
    for (const en of g.legalPlacements()) {
      const k = key(en.x, en.y); let sp = S.spots.get(k);
      if (!sp) S.spots.set(k, sp = { x: en.x, y: en.y, rots: [], byRot: {} });
      sp.rots.push(en.rot); sp.byRot[en.rot] = en;
    }
    if (lp) focusWorld((lp.x + 0.5) * T, (lp.y + 0.5) * T, { minZ: 0.5 });
  } else if (g.phase === 'meeple') {
    S.mopts = g.meepleOptions();
    S.kinds = [...new Set(S.mopts.filter(o => o.kind !== 'hermitReturn').map(o => o.kind))];
    if (!S.kinds.includes(S.kind)) S.kind = S.kinds[0] || 'meeple';
    S.withB = S.withP = false;
    if (lp) focusWorld((lp.x + 0.5) * T, (lp.y + 0.5) * T, { minZ: 0.7 });
  } else if (g.phase === 'wyrmOrient' && g.wyrm) focusWorld((g.wyrm.x + 0.5) * T, (g.wyrm.y + 0.5) * T, { minZ: 0.5 });
  else if (g.phase === 'wyrmReturn') { const h = g.hoardTiles()[0]; if (h) focusWorld((h.x + 0.5) * T, (h.y + 0.5) * T, { minZ: 0.5 }); }
  renderActionBar(); renderPreview(); updateHUD();
}

function next() {
  const g = S.g;
  syncDisplay();
  if (g.phase === 'over') { S.humanUI = false; renderActionBar(); renderPreview(); showEnd(); return; }
  if (g.current === V.you) enterHuman();
  else { S.humanUI = false; renderActionBar(); renderPreview(); }
}

// Sends the seat's move. The board answers when the server's next state arrives.
function play(a) {
  if (S.busy || !S.humanUI) return;
  S.humanUI = false; S.ghost = null; S.spots = new Map(); S.mopts = []; hideGhostBar(); renderActionBar();
  send(a);
}

function openBoard(g) {
  S.gid++;
  Object.assign(S, { g, busy: false, humanUI: false, fitted: false, rot: 0, spots: new Map(), ghost: null, hover: null, mopts: [], tileT: new Map(), figT: new Map(), hl: null, extra: [], puffs: [], hand: null, games: V.games, seen: V.seq });
  S.disp = g.players.map(p => p.score);
  $('#logbody').innerHTML = ''; addLog('The map is begun.');
  for (const e of V.log) addLog(e.text);
  $('#showres').hidden = true; $('#end').classList.remove('show');
  $('#label').textContent = `Ink Atlas · Table ${V.code}`;
  show('game'); buildHUD(); fitAll(true);
  if (g.tiles.size < 4) { tgt.z = cam.z = clamp(cam.z, 0.9, 1.3); focusWorld(50, 50, { force: true }); cam.x = tgt.x; cam.y = tgt.y; }
  next();
}

// States are shown in the order they arrive, each after the last one's animations, faster when a backlog builds.
const queue = [];
let pumping = false;
function onState(v) {
  queue.push(v);
  S.speed = S.pace * Math.min(8, 1 + 2 * (queue.length - 1));
  if (!pumping) pump();
}
async function pump() {
  pumping = true;
  while (queue.length) {
    const v = queue.shift();
    S.speed = S.pace * Math.min(8, 1 + 2 * queue.length);
    try { await apply(v); } catch (err) { console.error(err); S.busy = false; }
  }
  pumping = false;
}

async function apply(v) {
  const prev = S.g, same = prev && V && V.phase !== 'lobby' && S.games === v.games && v.seq >= S.seen;
  const quiet = same && v.seq === S.seen && v.game?.phase === prev.phase;
  V = v;
  if (v.phase === 'lobby') { S.g = null; S.gid++; S.busy = false; S.humanUI = false; hideGhostBar(); $('#end').classList.remove('show'); show('lobby'); renderLobby(); return; }
  // Someone came or went: nothing on the map changed, so a half-chosen placement stays as it is.
  if (quiet) { updateHUD(); return; }
  const g = Game.fromJSON({ ...v.game, deck: [], riverDeck: [] });
  if (!same) return openBoard(g);
  const gid = S.gid, before = prev.figures, beforeIds = new Set(before.map(f => f.id)), nT = prev.order.length;
  S.g = g; S.busy = true; S.humanUI = false; S.ghost = null; S.spots = new Map(); S.mopts = []; hideGhostBar();
  S.extra = before.filter(f => !g.figures.some(x => x.id === f.id));
  for (const f of g.figures) if (!beforeIds.has(f.id)) S.figT.set(f.id, now());
  for (const k of g.order.slice(nT)) S.tileT.set(k, now());
  const evs = v.log.filter(e => e.seq > S.seen);
  S.seen = v.seq;
  renderActionBar();
  for (const e of evs) { if (gid !== S.gid) return; await step(e); }
  if (gid !== S.gid) return;
  S.busy = false;
  next();
}

// ---------- event steps ----------
async function step(e) {
  const g = S.g;
  updateHUD();
  addLog(e.text);
  switch (e.type) {
    case 'place': focusWorld((e.x + 0.5) * T, (e.y + 0.5) * T, { minZ: 0.5 }); await sleep(420); break;
    case 'meeple': await sleep(420); break;
    case 'score': await scoreStep(e); break;
    case 'goods': {
      const info = e.cells.length ? centroid(e.cells) : null;
      if (info) { const [sx, sy] = w2s(info[0], info[1]); e.goods.forEach((gd, i) => floaty(`+ ${gd}`, sx + i * 40, sy)); }
      await sleep(600); break;
    }
    case 'wyrmPlace': S.wyrm = { x: e.x, y: e.y, dir: g.wyrm?.dir ?? 2 }; focusWorld((e.x + 0.5) * T, (e.y + 0.5) * T, { minZ: 0.5 }); await sleep(650); break;
    case 'wyrmWakes': banner('The wyrm is hungry!'); await sleep(1000); break;
    case 'wyrmMove': await wyrmStep(e); break;
    case 'sprite': S.sprite = e.fig; await sleep(500); break;
    case 'spriteScare': banner('The sprite chases the wyrm off!'); S.wyrm = null; await sleep(1000); break;
    case 'mason': banner('Mason: a double turn!'); await sleep(800); break;
    case 'discard': banner('No legal spot: tile discarded'); await sleep(900); break;
    case 'turn': S.turn = e.player; if (e.extra) banner('Double turn!'); else banner(e.player === V.you ? 'Your turn' : `${g.players[e.player].name}'s turn`, 800); await sleep(250); break;
    default: break;
  }
}

const centroid = cells => { let sx = 0, sy = 0; for (const c of cells) { const [x, y] = c.split(',').map(Number); sx += x; sy += y; } return [(sx / cells.length + 0.5) * T, (sy / cells.length + 0.5) * T]; };
function floaty(text, sx, sy) { const d = document.createElement('div'); d.className = 'floaty'; d.textContent = text; d.style.left = sx + 'px'; d.style.top = sy + 'px'; document.body.appendChild(d); setTimeout(() => d.remove(), 1300); }

async function wyrmStep(e) {
  const path = e.path;
  if (!S.wyrm) S.wyrm = { x: path[0][0], y: path[0][1], dir: 2 };
  S.wyrm.x = path[0][0]; S.wyrm.y = path[0][1];
  focusWorld((path[0][0] + 0.5) * T, (path[0][1] + 0.5) * T, { minZ: 0.5 });
  await sleep(350);
  for (let i = 1; i < path.length; i++) {
    const [x0, y0] = path[i - 1], [x1, y1] = path[i];
    S.wyrm.dir = x1 > x0 ? 1 : x1 < x0 ? 3 : y1 > y0 ? 2 : 0;
    await tween(520, u => { S.wyrm.x = x0 + (x1 - x0) * u; S.wyrm.y = y0 + (y1 - y0) * u; });
    const gone = e.removed.filter(f => f.x === x1 && f.y === y1);
    for (const f of gone) {
      const a = figPos(f); if (a) S.puffs.push({ wx: a[0], wy: a[1], t0: now() });
      S.extra = S.extra.filter(x => x.id !== f.id && x.attach !== f.id);
    }
    if (gone.length) { banner('Devoured!', 700); await sleep(450); }
    focusWorld((x1 + 0.5) * T, (y1 + 0.5) * T);
  }
  if (path.length === 1) await sleep(500);
}

function figPos(f) {
  const t = S.g.tileAt(f.x, f.y); if (!t) return null;
  const a = tileShapes(t.id, t.rot).anchors[f.f]; if (!a) return null;
  return [(f.x + a[0]) * T, (f.y + a[1]) * T];
}

function findInfo(e) {
  const g = S.g, an = g.analyze(), cells = new Set(e.cells);
  const wantField = e.feature === 'pig';
  let fallback = null;
  for (const info of an.feats.values()) {
    const ok = wantField ? info.type === 'field' : info.type === e.feature;
    if (!ok || info.cells.size !== cells.size || ![...info.cells].every(c => cells.has(c))) continue;
    const val = info.type === 'field' ? 3 * [...info.cityRoots].filter(r => an.feats.get(r).complete).length : g.featureValue(info, !!e.final);
    if (val === e.points) return info;
    fallback = fallback || info;
  }
  return fallback;
}

const inset = (x, y, d = 5) => ({ pts: [[x * T + d, y * T + d], [(x + 1) * T - d, y * T + d], [(x + 1) * T - d, (y + 1) * T - d], [x * T + d, (y + 1) * T - d]], closed: true });
function geometry(e, info) {
  const g = S.g, paths = []; let pt = null;
  if (info && (info.type === 'city' || info.type === 'road')) {
    let sx = 0, sy = 0, n = 0;
    for (const nd of info.nodes) {
      const t = g.tileAt(nd.x, nd.y), sh = tileShapes(t.id, t.rot);
      const W2 = p => [(nd.x + p[0]) * T, (nd.y + p[1]) * T];
      if (info.type === 'city') { const c = sh.cities.find(c => c.fi === nd.f); if (c) { paths.push({ pts: c.poly.map(W2), closed: true }); const a = W2(c.anchor); sx += a[0]; sy += a[1]; n++; } }
      else { const r = sh.roads.find(r => r.fi === nd.f); if (r) { for (const l of r.lines) paths.push({ pts: l.map(W2), closed: false }); const a = W2(r.anchor); sx += a[0]; sy += a[1]; n++; } }
    }
    if (n) pt = [sx / n, sy / n];
  } else if (info && (info.type === 'monastery' || info.type === 'garden')) {
    const [cx, cy] = e.cells[0].split(',').map(Number);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (g.tileAt(cx + dx, cy + dy)) paths.push(inset(cx + dx, cy + dy, 6));
    pt = [(cx + 0.5) * T, (cy + 0.5) * T];
  } else if (e.cells.length) {
    for (const c of e.cells) { const [x, y] = c.split(',').map(Number); paths.push(inset(x, y)); }
    pt = centroid(e.cells);
  }
  return { paths, pt };
}

function flySeal(sx, sy, p, pts, ms) {
  const pl = S.g.players[p], el = document.createElement('div');
  el.className = 'seal'; el.style.setProperty('--c', pl.color); el.style.left = sx + 'px'; el.style.top = sy + 'px'; el.textContent = '+' + pts;
  document.body.appendChild(el);
  const tr = ($('#sc' + p) || document.body).getBoundingClientRect();
  const dx = tr.left + tr.width / 2 - sx, dy = tr.top + tr.height / 2 - sy;
  const anim = el.animate([
    { transform: 'scale(0) rotate(-25deg)', opacity: 0, offset: 0 },
    { transform: 'scale(1.3) rotate(5deg)', opacity: 1, offset: 0.25 },
    { transform: 'scale(1) rotate(0)', opacity: 1, offset: 0.5 },
    { transform: `translate(${dx}px,${dy}px) scale(.35) rotate(20deg)`, opacity: 0.4, offset: 1 },
  ], { duration: Math.max(60, ms / S.speed), easing: 'ease-in-out', fill: 'forwards' });
  return new Promise(r => { anim.onfinish = () => { el.remove(); tickScore(p, pts); r(); }; });
}

async function scoreStep(e) {
  if (!e.players.length) return;
  const g = S.g, fast = !!e.final;
  if (e.final && !S.fitted) { S.fitted = true; fitAll(); await sleep(600); }
  const info = findInfo(e), geo = geometry(e, info);
  if (geo.pt && !fast) focusWorld(geo.pt[0], geo.pt[1]);
  S.hl = geo.paths.length ? { paths: geo.paths, t0: now() } : null;
  await sleep(fast ? 240 : 800);
  let [sx, sy] = geo.pt ? w2s(geo.pt[0], geo.pt[1]) : [W / 2, H / 2];
  sx = clamp(sx, 40, W - 40); sy = clamp(sy, 40, H - 40);
  if (info) {
    const an = g.analyze();
    S.extra = S.extra.filter(f => !(an.rootOf(f.x, f.y, f.f) === info.root) || (info.type === 'field' && f.kind !== 'pig'));
  } else if (e.cells.length) S.extra = S.extra.filter(f => !(e.cells.includes(key(f.x, f.y)) && (e.feature === 'hermit' ? f.kind === 'hermit' : false)));
  if (e.points > 0) {
    const n = e.players.length;
    await Promise.all(e.players.map((p, i) => flySeal(sx + (i - (n - 1) / 2) * 36, sy, p, e.points, fast ? 520 : 1100)));
  } else await sleep(200);
  S.hl = null;
}

// ---------- ghost placement ----------
const pickRot = (rots, from, dir = 1) => { for (let i = 0; i < 4; i++) { const r = (from + dir * i + 8) % 4; if (rots.includes(r)) return r; } return rots[0]; };
function selectSpot(sp) {
  if (S.ghost && S.ghost.sp === sp) return rotate(1);
  S.ghost = { sp, rot: pickRot(sp.rots, S.rot) };
  S.rot = S.ghost.rot; renderPreview(); updateGhostLabel();
}
function rotate(dir) {
  if (S.busy) return;
  if (S.ghost) {
    const { sp } = S.ghost;
    if (sp.rots.length === 1) toast('Only one rotation fits there.');
    S.ghost.rot = pickRot(sp.rots, (S.ghost.rot + dir + 4) % 4, dir); S.rot = S.ghost.rot; updateGhostLabel();
  } else S.rot = (S.rot + dir + 4) % 4;
  renderPreview();
}
function updateGhostLabel() {
  const g = S.ghost; if (!g) return;
  $('#rotlab').textContent = `fits ${g.sp.rots.indexOf(g.rot) + 1} of ${g.sp.rots.length}`;
}
function confirmGhost() {
  const gh = S.ghost; if (!gh || S.busy) return;
  play({ type: 'place', x: gh.sp.x, y: gh.sp.y, rot: gh.rot });
}
function cancelGhost() { S.ghost = null; hideGhostBar(); }
function hideGhostBar() { $('#ghostbar').classList.remove('show'); }

// ---------- rendering ----------
let last = 0;
function render(ts) {
  requestAnimationFrame(render);
  const dt = Math.min(0.05, (ts - last) / 1000); last = ts;
  if (!W) return;
  stepCam(dt);
  const t = ts / 1000, g = S.g, z = cam.z;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#ecdcb0'; ctx.fillRect(0, 0, W, H);
  if (stainPat) {
    ctx.save(); ctx.translate(-(((cam.x * z * 0.8) % 512) + 512) % 512, -(((cam.y * z * 0.8) % 512) + 512) % 512);
    ctx.fillStyle = stainPat; ctx.fillRect(0, 0, W + 520, H + 520); ctx.restore();
  }
  ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 - cam.x * z), dpr * (H / 2 - cam.y * z));
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  const vx0 = cam.x - W / 2 / z, vx1 = cam.x + W / 2 / z, vy0 = cam.y - H / 2 / z, vy1 = cam.y + H / 2 / z;
  if (z * T >= 34) {
    ctx.strokeStyle = 'rgba(90,65,35,.16)'; ctx.lineWidth = 1 / z; ctx.setLineDash([3 / z, 7 / z]); ctx.beginPath();
    for (let x = Math.floor(vx0 / T); x <= Math.ceil(vx1 / T); x++) { ctx.moveTo(x * T, vy0); ctx.lineTo(x * T, vy1); }
    for (let y = Math.floor(vy0 / T); y <= Math.ceil(vy1 / T); y++) { ctx.moveTo(vx0, y * T); ctx.lineTo(vx1, y * T); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  S.hot.length = 0;
  if (g) {
    const ix0 = Math.floor(vx0 / T) - 1, ix1 = Math.ceil(vx1 / T), iy0 = Math.floor(vy0 / T) - 1, iy1 = Math.ceil(vy1 / T);
    for (const tl of g.tiles.values()) {
      if (tl.x < ix0 || tl.x > ix1 || tl.y < iy0 || tl.y > iy1) continue;
      const art = getArt(tl.id, tl.rot), t0 = S.tileT.get(key(tl.x, tl.y)), age = t0 ? (now() - t0) / (350 / S.speed) : 1;
      if (age < 1) {
        const k = 1.14 - 0.14 * age;
        ctx.save(); ctx.globalAlpha = Math.min(1, age * 1.3); ctx.translate((tl.x + 0.5) * T, (tl.y + 0.5) * T); ctx.scale(k, k);
        ctx.drawImage(art, -T / 2, -T / 2, T + 0.6, T + 0.6); ctx.restore();
      } else ctx.drawImage(art, tl.x * T, tl.y * T, T + 0.6, T + 0.6);
    }
    if (g.lastPlaced) {
      ctx.strokeStyle = 'rgba(122,46,30,.7)'; ctx.lineWidth = 2 / z; ctx.setLineDash([6 / z, 4 / z]);
      for (const c of g.lastPlaced.cells) ctx.strokeRect(c.x * T + 3, c.y * T + 3, T - 6, T - 6);
      ctx.setLineDash([]);
    }
    if (S.hl) drawHL(t);
    if (S.humanUI && g.phase === 'place') { drawSpots(t); drawGhost(t); }
    drawFigures(t);
    if (S.wyrm) drawWyrm(ctx, (S.wyrm.x + 0.5) * T, (S.wyrm.y + 0.5) * T, S.wyrm.dir, t, 0.95);
    drawPuffs();
    if (S.humanUI) {
      if (g.phase === 'meeple') drawPins(t);
      else if (g.phase === 'wyrmOrient') drawArrows(t);
      else if (g.phase === 'wyrmReturn') drawHoards(t);
      else if (g.phase === 'sprite') drawSpriteTargets(t);
    }
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (W >= 760) { drawCompass(ctx, W - 80, H - 112, 38); drawScale(); }
  placeGhostBar();
}

function drawHL(t) {
  const h = S.hl, a = Math.min(1, (now() - h.t0) / 200);
  ctx.save(); ctx.globalAlpha = a; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass ? '#7a2118' : 'rgba(214,110,50,.28)'; ctx.lineWidth = (pass ? 3 : 10);
    ctx.setLineDash(pass ? [7, 5] : []); ctx.lineDashOffset = -t * 28;
    for (const p of h.paths) { ctx.beginPath(); p.pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); if (p.closed) ctx.closePath(); ctx.stroke(); }
  }
  ctx.restore();
}

function drawSpots(t) {
  const gh = S.ghost, rot = gh ? gh.rot : S.rot;
  for (const sp of S.spots.values()) {
    if (gh && gh.sp === sp) continue;
    const wx = (sp.x + 0.5) * T, wy = (sp.y + 0.5) * T;
    if (wx < cam.x - W / 2 / cam.z - T || wx > cam.x + W / 2 / cam.z + T || wy < cam.y - H / 2 / cam.z - T || wy > cam.y + H / 2 / cam.z + T) continue;
    const fits = sp.rots.includes(rot), hov = S.hover && S.hover.sp === sp;
    ctx.save();
    ctx.fillStyle = hov ? 'rgba(255,236,160,.5)' : fits ? 'rgba(255,240,180,.26)' : 'rgba(255,240,180,.1)';
    ctx.beginPath(); ctx.arc(wx, wy, 33, 0, 7); ctx.fill();
    ctx.strokeStyle = INK; ctx.globalAlpha = fits ? 0.9 : 0.45; ctx.lineWidth = fits ? 2.6 : 1.8; ctx.lineCap = 'round';
    ctx.setLineDash([0.1, 6]); ctx.lineDashOffset = -t * 4;
    ctx.beginPath(); ctx.arc(wx, wy, 34 + Math.sin(t * 3 + sp.x) * 1.2, 0, 7); ctx.stroke();
    ctx.restore();
    if (hov) { const en = sp.byRot[pickRot(sp.rots, S.rot)]; ctx.globalAlpha = 0.4; for (const c of en.cells) ctx.drawImage(getArt(c.id, en.rot), c.x * T, c.y * T, T, T); ctx.globalAlpha = 1; }
    S.hot.push({ wx, wy, r: 42, sp, tip: 'Lay the tile here', act: () => selectSpot(sp) });
  }
}

function drawGhost(t) {
  const gh = S.ghost; if (!gh) return;
  const en = gh.sp.byRot[gh.rot];
  ctx.save(); ctx.globalAlpha = 0.7 + Math.sin(t * 4) * 0.05;
  for (const c of en.cells) {
    ctx.drawImage(getArt(c.id, en.rot), c.x * T, c.y * T, T, T);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.setLineDash([6, 4]); ctx.lineDashOffset = -t * 14; ctx.strokeRect(c.x * T + 1, c.y * T + 1, T - 2, T - 2);
    S.hot.push({ wx: (c.x + 0.5) * T, wy: (c.y + 0.5) * T, r: 52, tip: 'Click to rotate', act: () => rotate(1) });
  }
  ctx.restore();
}

function placeGhostBar() {
  const bar = $('#ghostbar'), gh = S.ghost;
  if (!gh || S.busy || !S.humanUI) { bar.classList.remove('show'); return; }
  const cells = gh.sp.byRot[gh.rot].cells, xs = cells.map(c => c.x), ys = cells.map(c => c.y);
  const [sx, sy] = w2s(((Math.min(...xs) + Math.max(...xs) + 1) / 2) * T, (Math.max(...ys) + 1) * T);
  bar.classList.add('show');
  const bw = bar.offsetWidth, bh = bar.offsetHeight;
  let y = sy + 10; if (y + bh > H - 70) { y = w2s(0, Math.min(...ys) * T)[1] - bh - 10; }
  bar.style.transform = `translate(${clamp(sx - bw / 2, 6, W - bw - 6)}px,${clamp(y, 6, H - bh - 6)}px)`;
}

function drawFigures(t) {
  const g = S.g, figs = [...g.figures, ...S.extra].sort((a, b) => a.y - b.y || a.f - b.f);
  const pos = new Map();
  for (const f of figs) {
    const a = figPos(f); if (!a) continue;
    let [wx, wy] = a;
    if (f.kind === 'mason' || f.kind === 'pig') { wx += f.kind === 'pig' ? 15 : -14; wy += 5; }
    pos.set(f.id, [wx, wy]);
    if (wx < cam.x - W / 2 / cam.z - 20 || wx > cam.x + W / 2 / cam.z + 20 || wy < cam.y - H / 2 / cam.z - 20 || wy > cam.y + H / 2 / cam.z + 20) continue;
    const s0 = { mason: 8.5, pig: 9, large: 10.5 }[f.kind] || 11.5, t0 = S.figT.get(f.id), age = t0 ? (now() - t0) / 450 : 1;
    const k = age < 1 ? 1 + (1 - age) * (1 - age) * 1.2 : 1;
    drawFigure(ctx, f.kind, wx, wy - (age < 1 ? (1 - age) * 14 : 0), s0 * k, S.g.players[f.owner].color);
  }
  const fp = S.sprite != null && pos.get(S.sprite);
  if (fp) drawSprite(ctx, fp[0] + 15, fp[1] - 20, t);
}

function drawPuffs() {
  S.puffs = S.puffs.filter(p => now() - p.t0 < 700);
  for (const p of S.puffs) {
    const u = (now() - p.t0) / 700;
    ctx.save(); ctx.globalAlpha = 1 - u; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.arc(p.wx, p.wy, 6 + u * 26, 0, 7); ctx.stroke(); ctx.restore();
  }
}

function drawPin(wx, wy, col, kind, o, hov, t) {
  const s = (hov ? 1.3 : 1) + Math.sin(t * 4 + wx) * 0.06;
  ctx.save(); ctx.translate(wx, wy); ctx.scale(s, s); ctx.lineJoin = 'round';
  ctx.strokeStyle = o.portal ? '#6b3f9e' : INK; ctx.lineWidth = 1.3; ctx.setLineDash([2.5, 2.5]); ctx.lineDashOffset = -t * 8;
  ctx.beginPath(); ctx.ellipse(0, 0, 11, 4, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  const bob = Math.sin(t * 4 + wx) * 1.5;
  drawFigure(ctx, kind, 0, -10 + bob, kind === 'large' ? 7.5 : 8.5, col, hov ? 1 : 0.72);
  if (o.mason || o.pig) { ctx.fillStyle = INK; ctx.font = 'italic 8px "IM Fell English",serif'; ctx.fillText(o.pig ? '+pig' : '+mason', 10, -14); }
  ctx.restore();
}

function drawPins(t) {
  const g = S.g, col = g.currentPlayer.color;
  const ax = cam.x - W / 2 / cam.z - 20, bx = cam.x + W / 2 / cam.z + 20, ay = cam.y - H / 2 / cam.z - 20, by = cam.y + H / 2 / cam.z + 20;
  for (const o of S.mopts) {
    if (o.kind !== S.kind) continue;
    const tl = g.tileAt(o.x, o.y), a = tileShapes(tl.id, tl.rot).anchors[o.f];
    const wx = (o.x + a[0]) * T, wy = (o.y + a[1]) * T;
    if (wx < ax || wx > bx || wy < ay || wy > by) continue;
    const hov = S.hover && S.hover.o === o;
    drawPin(wx, wy, col, o.kind, o, hov, t);
    S.hot.push({ wx, wy: wy - 10, r: 13, o, tip: `${KIND_NAMES[o.kind]} on ${o.type}`, act: () => play({ type: 'meeple', x: o.x, y: o.y, f: o.f, kind: o.kind, mason: S.withB && o.mason, pig: S.withP && o.pig }) });
  }
}

function drawArrows(t) {
  const g = S.g; if (!g.wyrm) return;
  const cx = (g.wyrm.x + 0.5) * T, cy = (g.wyrm.y + 0.5) * T;
  for (const d of g.wyrmOptions()) {
    const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][d], wx = cx + dx * 66, wy = cy + dy * 66, hov = S.hover && S.hover.dir === d;
    ctx.save(); ctx.translate(wx, wy); ctx.scale(hov ? 1.3 : 1 + Math.sin(t * 5) * 0.06, hov ? 1.3 : 1 + Math.sin(t * 5) * 0.06);
    ctx.fillStyle = '#f2e5c0'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.fill(); ctx.stroke();
    ctx.rotate(d * Math.PI / 2); ctx.fillStyle = '#7a2e1e'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(7, 3); ctx.lineTo(2, 1); ctx.lineTo(2, 8); ctx.lineTo(-2, 8); ctx.lineTo(-2, 1); ctx.lineTo(-7, 3); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    S.hot.push({ wx, wy, r: 15, dir: d, tip: 'Point the wyrm this way', act: () => play({ type: 'orient', dir: d }) });
  }
}

function drawHoards(t) {
  const g = S.g;
  for (const h of g.hoardTiles()) {
    const wx = (h.x + 0.5) * T, wy = (h.y + 0.5) * T, hov = S.hover && S.hover.hx === h.x && S.hover.hy === h.y;
    ctx.save(); ctx.strokeStyle = '#b8892f'; ctx.lineWidth = hov ? 4 : 3; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -t * 20; ctx.beginPath(); ctx.arc(wx, wy, 40 + Math.sin(t * 4) * 2, 0, 7); ctx.stroke(); ctx.restore();
    S.hot.push({ wx, wy, r: 44, hx: h.x, hy: h.y, tip: 'Send the wyrm here', act: () => play({ type: 'roost', x: h.x, y: h.y }) });
  }
}

function drawSpriteTargets(t) {
  const g = S.g;
  for (const f of g.spriteOptions()) {
    const a = figPos(f); if (!a) continue;
    const hov = S.hover && S.hover.fid === f.id;
    ctx.save(); ctx.strokeStyle = '#d9a82c'; ctx.lineWidth = hov ? 3 : 2; ctx.setLineDash([3, 3]); ctx.lineDashOffset = -t * 12; ctx.beginPath(); ctx.arc(a[0], a[1], 15 + Math.sin(t * 5), 0, 7); ctx.stroke(); ctx.restore();
    S.hot.push({ wx: a[0], wy: a[1], r: 14, fid: f.id, tip: 'Call the sprite here', act: () => play({ type: 'sprite', fig: f.id }) });
  }
}

function drawScale() {
  const T1 = T * cam.z; let n = 1;
  for (const c of [1, 2, 5, 10, 20, 50]) { n = c; if (T1 * c >= 60) break; }
  const len = T1 * n, x = W - 80 - len / 2 + 0, y = H - 56;
  ctx.save(); ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = 1.2;
  const segs = Math.min(n, 4) || 1, sw = len / segs;
  for (let i = 0; i < segs; i++) { ctx.fillStyle = i % 2 ? '#efe1bd' : INK; ctx.fillRect(x + i * sw, y, sw, 5); ctx.strokeRect(x + i * sw, y, sw, 5); }
  ctx.fillStyle = INK; ctx.font = 'italic 13px "IM Fell English",serif'; ctx.textAlign = 'center';
  ctx.fillText(`${n} ${n === 1 ? 'league' : 'leagues'}`, x + len / 2, y - 4);
  ctx.restore();
}

// ---------- input ----------
const ptrs = new Map(); let drag = null, pinch = null;
function pickHot(sx, sy) {
  const [wx, wy] = s2w(sx, sy); let best = null, bd = 1e9;
  for (const h of S.hot) { const d = Math.hypot(h.wx - wx, h.wy - wy), rr = Math.max(h.r, 18 / cam.z); if (d < rr && d < bd) { best = h; bd = d; } }
  return best;
}
cv.addEventListener('pointerdown', e => {
  try { cv.setPointerCapture(e.pointerId); } catch {} ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) drag = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false };
  else if (ptrs.size === 2) {
    if (drag) drag.moved = true;
    const [a, b] = [...ptrs.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, [wx, wy] = s2w(mx, my);
    pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: cam.z, wx, wy };
  }
});
cv.addEventListener('pointermove', e => {
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()], z = clamp(pinch.z0 * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d0, 0.2, 3), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    cam.z = tgt.z = z; cam.x = tgt.x = pinch.wx - (mx - W / 2) / z; cam.y = tgt.y = pinch.wy - (my - H / 2) / z; zoomAnchor = null; return;
  }
  if (drag && ptrs.size === 1) {
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) > 6) drag.moved = true;
    if (drag.moved) { cam.x = tgt.x = drag.cx - dx / cam.z; cam.y = tgt.y = drag.cy - dy / cam.z; zoomAnchor = null; cv.style.cursor = 'grabbing'; }
  }
  if (!drag || !drag.moved) {
    const h = S.busy ? null : pickHot(e.clientX, e.clientY); S.hover = h;
    cv.style.cursor = h ? 'pointer' : 'grab';
    const tip = $('#tip'); if (h && h.tip) { tip.style.display = 'block'; tip.textContent = h.tip; tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 12 + 'px'; } else tip.style.display = 'none';
  }
});
const endPtr = e => {
  const wasClick = drag && !drag.moved && ptrs.size === 1 && e.type === 'pointerup';
  ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
  if (wasClick && !S.busy) {
    if (e.button === 2) { if (S.ghost) rotate(-1); }
    else { const h = pickHot(e.clientX, e.clientY); if (h) h.act(); }
  }
  if (ptrs.size === 0) { drag = null; cv.style.cursor = 'grab'; }
  else if (ptrs.size === 1) { const [p] = ptrs.values(); drag = { sx: p.x, sy: p.y, cx: cam.x, cy: cam.y, moved: true }; }
};
cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerleave', () => { S.hover = null; $('#tip').style.display = 'none'; });
cv.addEventListener('wheel', e => {
  e.preventDefault();
  tgt.z = clamp(tgt.z * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0016)), 0.2, 3);
  const [wx, wy] = s2w(e.clientX, e.clientY); zoomAnchor = { sx: e.clientX, sy: e.clientY, wx, wy };
}, { passive: false });
window.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || !S.g) return;
  const k = e.key.toLowerCase();
  if (k === 'r') rotate(e.shiftKey ? -1 : 1); else if (k === 'q') rotate(-1);
  else if (k === 'enter' && S.ghost) confirmGhost(); else if (k === 'escape') cancelGhost();
  else if (k === '+' || k === '=') zoomBy(1.3); else if (k === '-') zoomBy(1 / 1.3); else if (k === 'f') fitAll();
});
$('#zin').onclick = () => zoomBy(1.35); $('#zout').onclick = () => zoomBy(1 / 1.35); $('#zfit').onclick = () => fitAll();
$('#rotR').onclick = () => rotate(1); $('#rotL').onclick = () => rotate(-1); $('#prev').onclick = () => rotate(1); $('#gRot').onclick = () => rotate(1);
$('#gOk').onclick = confirmGhost; $('#gNo').onclick = cancelGhost;
$('#menubtn').onclick = () => $('#menu').classList.toggle('open');
document.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { S.pace = S.speed = +b.dataset.sp; document.querySelectorAll('[data-sp]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); });
$('#again').onclick = () => send({ type: 'again' });
$('#study').onclick = () => $('#end').classList.remove('show'); $('#showres').onclick = () => $('#end').classList.add('show');

// ---------- seat & connection ----------
const params = new URLSearchParams(location.search);
let room = (params.get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
let seat = null, ws = null, retry = 0, retryT = 0, lastMsg = Date.now();
const seatKey = code => 'ink-atlas-seat-' + code;
async function post(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(j.error || 'Something went wrong.');
  return j;
}
function enter(j) {
  seat = j; room = j.code;
  localStorage.setItem(seatKey(j.code), j.token);
  history.replaceState(null, '', '/?room=' + j.code);
  connect();
}
function leave(message) {
  if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  if (room) localStorage.removeItem(seatKey(room));
  seat = ws = V = null; S.g = null; queue.length = 0; S.gid++;
  history.replaceState(null, '', '/');
  showHome();
  if (message) $('#homeErr').textContent = message;
}
function connect() {
  clearTimeout(retryT);
  const old = ws;
  if (old) { old.onclose = old.onmessage = null; try { old.close(); } catch {} }
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const sock = (ws = new WebSocket(`${proto}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; lastMsg = Date.now(); };
  sock.onmessage = e => {
    lastMsg = Date.now();
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.type === 'state') onState(m.state);
    else if (m.type === 'error') {
      toast(m.message);
      if (S.g && !S.busy && V?.phase === 'play' && S.g.current === V.you) enterHuman();
    }
  };
  sock.onclose = e => {
    if (ws !== sock) return;
    if (e.code === 4002) return leave('The host removed you from the table.');
    if (e.code === 4001) return toast('This seat was opened in another tab.');
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
// Heartbeat: a socket that stops answering is replaced instead of silently going stale.
setInterval(() => {
  if (!seat || ws?.readyState !== 1) return;
  ws.send('ping');
  setTimeout(() => { if (ws?.readyState === 1 && Date.now() - lastMsg > 12000) connect(); }, 6000);
}, 15000);
function resync() {
  if (!seat || document.hidden) return;
  if (!ws || ws.readyState > 1) connect();
  else if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'sync' }));
}
document.addEventListener('visibilitychange', resync);
window.addEventListener('online', resync);
window.addEventListener('pageshow', resync);
const send = a => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); else toast('Reconnecting…'); };

async function boot() {
  requestAnimationFrame(render);
  const token = room && localStorage.getItem(seatKey(room));
  if (token) {
    try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); }
  }
  showHome();
}

// ---------- home & setup ----------
function show(id) {
  for (const k of ['home', 'lobby']) $('#' + k).classList.toggle('show', k === id);
  document.body.classList.toggle('pre', id !== 'game');
}
function showHome() {
  show('home');
  $('#nameInput').value = localStorage.getItem('ink-atlas-name') || '';
  $('#codeInput').value = room;
  syncSeatBtn();
}
const syncSeatBtn = () => { $('#seatBtn').textContent = $('#codeInput').value.trim() ? 'Join the table' : 'Open a table'; };
$('#codeInput').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); syncSeatBtn(); });
$('#seatForm').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('#nameInput').value.trim(), code = $('#codeInput').value.trim();
  $('#homeErr').textContent = '';
  if (code && code.length !== 4) return ($('#homeErr').textContent = 'Room codes are 4 letters.');
  localStorage.setItem('ink-atlas-name', name);
  $('#seatBtn').disabled = true;
  try { enter(await post(code ? `/api/${code}/join` : '/api/create', { name })); }
  catch (err) { $('#homeErr').textContent = err.message; }
  $('#seatBtn').disabled = false;
});

const SUPPLEMENTS = [
  ...EXPANSIONS.map(e => [e.key, e.name, ['Taverns double a road, spires triple a city, and everyone gets a large meeple', 'Goods to collect, a mason for double turns and a pig for richer fields', 'A wyrm that eats followers, a sprite that guards one, and magic portals'][e.n - 1], e.n]),
  ['river', 'The River', 'The map begins with a winding river'],
  ['hermit', 'The Hermit', 'A recluse for monasteries and gardens, who can be called home early'],
];
// Everyone sees every setting; only the host's controls are live.
function renderLobby() {
  const host = V.isHost, me = V.players[V.you], hostName = V.players.find(p => p.host)?.name ?? 'the host';
  $('#roomcode').textContent = V.code;
  $('#invitelink').value = `${location.origin}/?room=${V.code}`;
  $('#seats').innerHTML = V.players.map((p, i) => `<div class="prowS${p.online ? '' : ' away'}"><span class="sw">${figIcon('meeple', p.color)}</span><span class="nm">${esc(p.name)}${i === V.you ? '<i>(you)</i>' : ''}${p.bot ? `<i>${p.bot}</i>` : ''}${p.host ? '<i>host</i>' : ''}${p.online ? '' : '<i>away</i>'}</span>${host && i !== V.you ? `<button class="btn sm" type="button" data-kick="${i}" title="Remove ${esc(p.name)}">&#x2715;</button>` : ''}</div>`).join('');
  $('#colors').innerHTML = COLORS.map(c => {
    const taken = V.players.some((p, i) => i !== V.you && p.color === c.hex);
    return `<button class="swatch${me.color === c.hex ? ' on' : ''}" type="button" style="--c:${c.hex}" data-color="${c.hex}" title="${c.name}${taken ? ' (taken)' : ''}" aria-label="${c.name}" ${taken ? 'disabled' : ''}></button>`;
  }).join('');
  $('#botrow').hidden = !host || V.players.length >= 6;
  $('#exps').innerHTML = SUPPLEMENTS.map(([k, n, d, num]) => `<label class="erow${host ? '' : ' locked'}"><input type="checkbox" data-exp="${k}" ${V.opts[k] ? 'checked' : ''} ${host ? '' : 'disabled'}><span>${num ? `<i class="xseal" style="--c:${SEAL[num]}">${num}</i>` : ''}${n}<small>${d}</small></span></label>`).join('');
  const start = $('#start');
  start.disabled = !host || V.players.length < 2;
  start.textContent = host ? 'Unroll the Map' : `Waiting for ${hostName}`;
  $('#lobbynote').textContent = !host ? `${hostName} chooses the supplements and begins the map.` : V.players.length < 2 ? 'Add a bot or invite someone to begin.' : '';
}
$('#lobby').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.kick) send({ type: 'kick', seat: +b.dataset.kick });
  else if (b.dataset.color) send({ type: 'color', color: b.dataset.color });
  else if (b.dataset.bot) send({ type: 'addBot', level: b.dataset.bot });
  else if (b.id === 'start') send({ type: 'start' });
  else if (b.id === 'copyinvite') navigator.clipboard?.writeText($('#invitelink').value).then(() => toast('Invite link copied.'), () => $('#invitelink').select());
});
$('#lobby').addEventListener('change', e => { if (e.target.dataset.exp) send({ type: 'opts', key: e.target.dataset.exp, value: e.target.checked }); });

const SEAL = { 1: '#2f6fd0', 2: '#d6332f', 3: '#d9a21b' };
function openRules() {
  const exp = V ? (V.game ? V.game.exp : V.opts) : null;
  const col = COLORS[0].hex;
  $('#rulesbody').innerHTML = RULES.map(sec => {
    const on = !exp || !sec.key || exp[sec.key];
    const seal = sec.seal ? `<span class="xseal" style="--c:${SEAL[sec.seal]}">${sec.seal}</span>` : '';
    const items = sec.items.map(it => `<div class="rule">${it.fig ? figIcon(it.fig, col) : '<span class="nofig"></span>'}<p><b>${it.h}.</b> ${it.t}</p></div>`).join('');
    return `<section class="${on ? 'on' : 'off'}"><h2>${seal}${sec.title}<em>${!exp ? '' : on ? 'in play' : 'not in this game'}</em></h2>${items}</section>`;
  }).join('') + `<section class="on"><h2>Neutral pieces</h2>
    <div class="rule"><canvas class="neutral" data-n="wyrm" width="96" height="96"></canvas><p><b>The wyrm.</b> Purple, so it never looks like a player's piece.</p></div>
    <div class="rule"><canvas class="neutral" data-n="sprite" width="96" height="96"></canvas><p><b>The sprite.</b> White with blue wings, sitting beside the follower it protects.</p></div></section>`;
  for (const c of document.querySelectorAll('#rulesbody canvas.neutral')) {
    const x = c.getContext('2d');
    if (c.dataset.n === 'wyrm') drawWyrm(x, 48, 52, 0, 0.4, 0.95); else { x.scale(2.2, 2.2); drawSprite(x, 22, 24, 0.4); }
  }
  $('#rules').classList.add('show');
}
$('#rulesbtn').onclick = openRules; $('#setuprules').onclick = openRules; $('#homerules').onclick = openRules;
$('#rulesclose').onclick = () => $('#rules').classList.remove('show');
$('#rules').onclick = e => { if (e.target.id === 'rules') $('#rules').classList.remove('show'); };

function showEnd() {
  const g = S.g, cols = [['city', 'Cities'], ['road', 'Roads'], ['cloister', 'Cloisters'], ['field', 'Fields'], ['pig', 'Pigs'], ['goods', 'Trade'], ['sprite', 'Sprite']].filter(([k]) => ['city', 'road', 'cloister', 'field'].includes(k) || g.players.some(q => q.bd[k]));
  const rows = g.players.map((p, i) => ({ p, i })).sort((a, b) => b.p.score - a.p.score), top = rows[0].p.score;
  const winners = rows.filter(r => r.p.score === top);
  $('#winline').textContent = winners.length > 1 ? `A draw between ${winners.map(w => w.p.name).join(' and ')}, ${top} each` : `${winners[0].p.name} is crowned cartographer-in-chief with ${top}`;
  $('#endtable').innerHTML = `<table><tr><th></th>${cols.map(c => `<th>${c[1]}</th>`).join('')}<th>Total</th></tr>${rows.map(({ p, i }) => `<tr class="${p.score === top ? 'win' : ''}"><td><span style="color:${p.color}">&#9679;</span> ${esc(p.name)}</td>${cols.map(([k]) => `<td>${p.bd[k] || 0}</td>`).join('')}<td class="tot">${p.score}</td></tr>`).join('')}</table>`;
  $('#again').disabled = !V.isHost; $('#againnote').textContent = V.isHost ? '' : 'The host sets up the next map.';
  $('#end').classList.add('show'); $('#showres').hidden = false;
  fitAll();
}

// ---------- boot ----------
resize(); makeTextures();
requestAnimationFrame(render);
boot();

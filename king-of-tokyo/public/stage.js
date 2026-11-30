import { frames } from './sprites.js';
import { sfx } from './sound.js';

// The pixel city. setModel() says who stands where; the rest are one-shot effects.
// Seats split into a left and a right rooftop row, Tokyo City and Tokyo Bay sit in the middle.
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('quiet-motion');
const rnd = n => Math.floor(Math.random() * n);
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const MINI = { T: ['###', '.#.', '.#.', '.#.', '.#.'], O: ['###', '#.#', '#.#', '#.#', '###'], K: ['#.#', '#.#', '##.', '#.#', '#.#'], Y: ['#.#', '#.#', '.#.', '.#.', '.#.'], B: ['##.', '#.#', '##.', '#.#', '##.'], A: ['.#.', '#.#', '###', '#.#', '#.#'] };
const SKY = ['#07041a', '#0c0726', '#120a33', '#1b0e40', '#27124d', '#3a1658', '#561b60', '#7a2465', '#a93366', '#d9506a', '#ff7d5e'];
const ROOF = [26, 18, 22];
const PCOL = { plus: ['#4cff7a', '#c8ffd0'], star: ['#ffd23f', '#fff6a8'], spark: ['#ffffff', '#ffd23f'], dust: ['#8a7ad0', '#4b3a8a'], boom: ['#ff2e4d', '#ff9a4a', '#ffd23f'], bolt: ['#3ff0ff', '#c8ffff'], wick: ['#ff4fd8', '#ffb3f0'] };
const CROSS = [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]];
const LEG = { go: 300, strike: 230, back: 360 };
const ease = k => k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;

export function createStage(wrap) {
  const inner = wrap.querySelector('.stage-inner'), cv = inner.querySelector('canvas'), overlay = inner.querySelector('.overlay'), ctx = cv.getContext('2d');
  let W = 320, H = 120, SC = 4, layers = [], stars = [], vt = 0, last = performance.now(), freezeUntil = 0, shakeUntil = 0;
  let model = { monsters: [], bay: false }, views = new Map(), labels = new Map();
  const floatOff = new Map();
  let parts = [];

  function resize() {
    const r = wrap.getBoundingClientRect(); if (!r.width || !r.height) return;
    SC = Math.max(2, Math.min(Math.round(r.height / 120), Math.floor(r.width / 280)));
    W = Math.ceil(r.width / SC); H = Math.ceil(r.height / SC);
    cv.width = W; cv.height = H; cv.style.width = W * SC + 'px'; cv.style.height = H * SC + 'px';
    overlay.style.width = W * SC + 'px'; overlay.style.height = H * SC + 'px';
    genCity();
  }
  function genCity() {
    const r = mulberry32(1337);
    layers = [
      { sp: 3, col: '#22144c', top: '#2f1c63', win: '#4f3a96', lit: .22, hmin: .42, hmax: .74, wmin: 7, wmax: 15 },
      { sp: 9, col: '#150c33', top: '#27185c', win: '#ffb85c', lit: .16, hmin: .24, hmax: .5, wmin: 10, wmax: 22 }
    ].map(d => {
      const L = W + 80, b = []; let x = 0;
      while (x < L) {
        const w = d.wmin + Math.floor(r() * (d.wmax - d.wmin)), h = Math.floor(H * (d.hmin + r() * (d.hmax - d.hmin))), wins = [];
        for (let yy = 3; yy < h - 4; yy += 4) for (let xx = 2; xx < w - 2; xx += 3) if (r() < d.lit) wins.push([xx, yy, r()]);
        b.push({ x, w, h, wins, ant: r() < .3 }); x += w + Math.floor(r() * 3);
      }
      return { ...d, L, b };
    });
    stars = Array.from({ length: Math.floor(W * H / 220) }, () => [Math.floor(r() * W), Math.floor(r() * H * .5), r()]);
  }

  // Geometry, all in canvas pixels.
  const cityX = () => Math.round(W * (model.bay ? .43 : .5));
  const bayX = () => Math.round(W * .585);
  const cityTop = () => H - Math.max(40, Math.round(H * .4));
  const bayTop = () => H - Math.max(30, Math.round(H * .27));
  const big = () => H >= 100 ? 2 : 1;
  function slot(i) {
    const n = model.monsters.length, L = Math.ceil(n / 2), left = i < L, k = left ? i : i - L, m = left ? L : n - L;
    const [lo, hi] = left ? [.05, model.bay ? .3 : .31] : [model.bay ? .7 : .69, .95];
    const x = Math.round(W * (m === 1 ? (lo + hi) / 2 : lo + (hi - lo) * k / (m - 1)));
    return { x, y: H - ROOF[i % 3], w: Math.max(18, Math.min(34, Math.floor(W * .26 / Math.max(1, Math.max(L, n - L))) - 3)), left };
  }
  // Sprites run 16 to 30 pixels wide. With City and Bay both open, a monster drawn wider than the gap
  // between them would overlap its neighbour, so it stays at 1x on a narrow stage.
  const tokyoScale = m => model.bay && frames(m.key).idle[0].n.width * big() > bayX() - cityX() ? 1 : big();
  function target(m) {
    if (m.loc === 'city') return { x: cityX(), y: cityTop(), s: tokyoScale(m) };
    if (m.loc === 'bay') return { x: bayX(), y: bayTop(), s: tokyoScale(m) };
    const s = slot(m.i); return { x: s.x, y: s.y, s: 1 };
  }

  function setModel(next) {
    const resetAll = next.monsters.length !== model.monsters.length;
    model = next;
    if (resetAll) { views.clear(); labels.forEach(l => l.remove()); labels.clear(); }
    for (const m of model.monsters) {
      if (!views.has(m.i)) { const t = target(m); views.set(m.i, { ...t, loc: m.loc, hop: null, anim: 'idle', a0: 0, gone: !m.alive }); }
      const v = views.get(m.i);
      if (m.alive) v.gone = false;
      let lb = labels.get(m.i);
      if (!lb) { lb = document.createElement('div'); overlay.appendChild(lb); labels.set(m.i, lb); }
      lb.className = 'lbl' + (m.me ? ' me' : ''); lb.style.setProperty('--c', m.color); lb.textContent = m.label;
    }
  }
  const view = i => views.get(i);
  function anim(i, a) { const v = view(i); if (v) { v.anim = a; v.a0 = vt; } }

  function drawSky() {
    const bh = H * .9 / SKY.length;
    SKY.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, Math.floor(i * bh), W, Math.ceil(bh) + 1); });
    for (let i = 0; i < SKY.length - 1; i++) {
      const y = Math.floor((i + 1) * bh);
      for (let x = 0; x < W; x += 2) { ctx.fillStyle = SKY[i + 1]; ctx.fillRect(x, y - 1, 1, 1); ctx.fillStyle = SKY[i]; ctx.fillRect(x + 1, y, 1, 1); }
    }
    ctx.fillStyle = '#ff7d5e'; ctx.fillRect(0, Math.floor(H * .9), W, H);
    for (const [x, y, s] of stars) if (Math.sin(vt / 500 + s * 40) > -.3) { ctx.fillStyle = s > .8 ? '#fff' : '#a99ae0'; ctx.fillRect(x, y, 1, 1); }
    const mx = Math.round(W * .82), my = Math.round(H * .2), R = 8;
    ctx.fillStyle = 'rgba(255,230,170,.08)';
    for (let dy = -R - 4; dy <= R + 4; dy++) for (let dx = -R - 4; dx <= R + 4; dx++) if (dx * dx + dy * dy <= (R + 4) ** 2 && (dx + dy) % 2 === 0) ctx.fillRect(mx + dx, my + dy, 1, 1);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= R * R) {
      ctx.fillStyle = ((dx + 3) ** 2 + (dy + 2) ** 2 < 5 || (dx - 3) ** 2 + (dy - 3) ** 2 < 3 || (dx - 1) ** 2 + (dy + 4) ** 2 < 2) ? '#e8c98a' : '#ffe9b4';
      ctx.fillRect(mx + dx, my + dy, 1, 1);
    }
  }
  function drawLayer(l) {
    const off = reduced() ? 0 : Math.floor((vt / 1000 * l.sp) % l.L);
    for (const b of l.b) for (const bx of [b.x - off, b.x - off + l.L]) {
      if (bx + b.w < 0 || bx > W) continue;
      const top = H - b.h;
      ctx.fillStyle = l.col; ctx.fillRect(bx, top, b.w, b.h);
      ctx.fillStyle = l.top; ctx.fillRect(bx, top, b.w, 1);
      if (b.ant) ctx.fillRect(bx + (b.w >> 1), top - 4, 1, 4);
      ctx.fillStyle = l.win;
      for (const [wx, wy, s] of b.wins) if (Math.sin(vt / 900 * (1 + s * 3) + s * 50) > -.9) ctx.fillRect(bx + wx, top + wy, 1, 2);
    }
  }
  function drawText(t, x, y, col) { ctx.fillStyle = col; [...t].forEach((ch, k) => MINI[ch].forEach((r, j) => { for (let i = 0; i < 3; i++) if (r[i] === '#') ctx.fillRect(x + k * 4 + i, y + j, 1, 1); })); }
  function sign(text, cx, sy, on) {
    const sw = text.length * 4 + 3, sx = cx - (sw >> 1);
    ctx.fillStyle = '#0d0624'; ctx.fillRect(sx - 2, sy - 2, sw + 4, 9);
    ctx.fillStyle = on ? '#ff4fd8' : '#5a1a50'; ctx.fillRect(sx - 2, sy - 2, sw + 4, 1); ctx.fillRect(sx - 2, sy + 6, sw + 4, 1); ctx.fillRect(sx - 2, sy - 2, 1, 9); ctx.fillRect(sx + sw + 1, sy - 2, 1, 9);
    drawText(text, sx + 2, sy, on ? '#3ff0ff' : '#1c4a60');
  }
  function drawTower() {
    const cx = cityX(), tw = Math.min(54, Math.max(36, Math.floor(W * (model.bay ? .13 : .16)))), x0 = cx - (tw >> 1), top = cityTop();
    for (const side of [-1, 1]) {
      const ox = side < 0 ? x0 + 3 : x0 + tw - 3, a = side * (.35 + .22 * Math.sin(vt / 1700 + side));
      ctx.fillStyle = 'rgba(190,240,255,.07)';
      ctx.beginPath(); ctx.moveTo(ox, top); ctx.lineTo(ox + Math.sin(a - .09) * H * 1.4, top - Math.cos(a - .09) * H * 1.4); ctx.lineTo(ox + Math.sin(a + .09) * H * 1.4, top - Math.cos(a + .09) * H * 1.4); ctx.fill();
    }
    ctx.fillStyle = '#3b2c6e'; ctx.fillRect(cx + (tw >> 2), top - 26, 2, 26); ctx.fillRect(cx + (tw >> 2) - 3, top - 16, 8, 1); ctx.fillRect(cx + (tw >> 2) - 2, top - 9, 6, 1);
    if (Math.floor(vt / 600) % 2) { ctx.fillStyle = '#ff3b5c'; ctx.fillRect(cx + (tw >> 2), top - 28, 2, 2); }
    ctx.fillStyle = '#2a1d57'; ctx.fillRect(x0, top, tw, H - top);
    ctx.fillStyle = '#1a1140'; ctx.fillRect(x0 + tw - 5, top, 5, H - top);
    ctx.fillStyle = '#0b0614'; ctx.fillRect(x0 - 1, top, 1, H - top); ctx.fillRect(x0 + tw, top, 1, H - top);
    for (let y = top + 18; y < H - 4; y += 5) for (let x = x0 + 3; x < x0 + tw - 6; x += 4) {
      const h = Math.sin(x * 12.9 + y * 78.2) * 43758.5 % 1;
      if (Math.abs(h) < .45) { ctx.fillStyle = Math.abs(h) < .12 ? '#3ff0ff' : '#7a5fd0'; ctx.fillRect(x, y, 2, 2); }
    }
    sign('TOKYO', cx, top + 6, Math.sin(vt / 130) > -.85 || Math.floor(vt / 3000) % 3);
    ctx.fillStyle = '#4b3a8a'; ctx.fillRect(x0 - 3, top, tw + 6, 3);
    ctx.fillStyle = '#8a74e0'; ctx.fillRect(x0 - 3, top, tw + 6, 1);
    ctx.fillStyle = '#0b0614'; ctx.fillRect(x0 - 3, top + 3, tw + 6, 1);
  }
  function drawBay() {
    const cx = bayX(), bw = Math.max(26, Math.floor(W * .09)), x0 = cx - (bw >> 1), top = bayTop(), sea = H - 7;
    ctx.fillStyle = '#3b2c6e'; ctx.fillRect(x0 + 3, top - 18, 2, 18); ctx.fillRect(x0 + 3, top - 18, bw - 2, 2);
    ctx.fillRect(x0 + bw - 2, top - 16, 1, 8); ctx.fillStyle = '#ffd23f'; ctx.fillRect(x0 + bw - 3, top - 8, 3, 2);
    ctx.fillStyle = '#24184f'; ctx.fillRect(x0, top, bw, sea - top);
    ctx.fillStyle = '#170f38'; ctx.fillRect(x0 + bw - 4, top, 4, sea - top);
    ctx.fillStyle = '#0b0614'; ctx.fillRect(x0 - 1, top, 1, sea - top); ctx.fillRect(x0 + bw, top, 1, sea - top);
    for (let y = top + 14; y < sea - 3; y += 5) for (let x = x0 + 3; x < x0 + bw - 5; x += 4) if ((x * 7 + y * 3) % 5 < 2) { ctx.fillStyle = '#3ff0ff'; ctx.fillRect(x, y, 2, 1); }
    sign('BAY', cx, top + 5, Math.sin(vt / 170 + 2) > -.8);
    ctx.fillStyle = '#3a2a72'; ctx.fillRect(x0 - 3, top, bw + 6, 2); ctx.fillStyle = '#6a56b8'; ctx.fillRect(x0 - 3, top, bw + 6, 1);
    ctx.fillStyle = '#16205a'; ctx.fillRect(x0 - 14, sea, bw + 28, 7);
    for (let x = x0 - 14; x < x0 + bw + 14; x += 3) if (Math.sin(x * .9 + vt / 300) > .3) { ctx.fillStyle = '#3ff0ff'; ctx.fillRect(x, sea + 1 + (x % 2), 2, 1); }
  }
  function drawSide(i) {
    const { x: cx, y: top, w } = slot(i), x0 = cx - (w >> 1);
    ctx.fillStyle = '#1c1240'; ctx.fillRect(x0, top, w, H - top);
    ctx.fillStyle = '#140c30'; ctx.fillRect(x0 + w - 4, top, 4, H - top);
    ctx.fillStyle = '#3a2a72'; ctx.fillRect(x0 - 2, top, w + 4, 2);
    ctx.fillStyle = '#6a56b8'; ctx.fillRect(x0 - 2, top, w + 4, 1);
    for (let y = top + 5; y < H - 3; y += 5) for (let x = x0 + 3; x < x0 + w - 5; x += 5) {
      const h = Math.abs(Math.sin((x + i * 31) * 12.9 + y * 78.2) * 43758.5 % 1);
      if (h < .4) { ctx.fillStyle = h < .1 ? '#ffe9a0' : '#ffb85c'; ctx.fillRect(x, y, 2, 2); }
    }
  }
  function drawStreet() {
    ctx.fillStyle = '#0a0618'; ctx.fillRect(0, H - 3, W, 3);
    for (let k = 0; k < 4; k++) {
      const dir = k % 2 ? -1 : 1, sp = 18 + k * 7, x = ((vt / 1000 * sp + k * 97) % (W + 20)) - 10, px = dir > 0 ? x : W - x;
      ctx.fillStyle = dir > 0 ? '#ffe9a0' : '#ff3b5c'; ctx.fillRect(Math.round(px), H - 2, 3, 1);
    }
  }
  function drawMonster(m) {
    const v = view(m.i), lb = labels.get(m.i); if (!v) return;
    const f = frames(m.key), t = vt - v.a0, facing = v.script ? v.face : m.loc ? (v.x <= W / 2 ? 1 : -1) : (slot(m.i).left ? 1 : -1);
    let fr = f.idle[Math.floor(vt / f.tempo + m.i * .5) % f.idle.length], white = false, dx = 0, dy = 0, hide = v.gone;
    if (v.script) { const leg = v.script.leg; if (leg?.kind === 'strike') { const k = (vt - leg.t0) / leg.dur; fr = f.attack; dx = Math.round(Math.sin(Math.PI * Math.min(1, k * 2)) * 5) * facing; } else fr = f.idle[1]; }
    else if (v.anim === 'attack' && t < 380) { fr = f.attack; const k = Math.sin(Math.PI * Math.min(1, t / 380)); if (m.loc) dy = -Math.round(5 * k); else dx = Math.round(8 * k) * facing; }
    else if (v.anim === 'hurt' && t < 520) { fr = f.hurt; white = t < 110 || (t > 220 && t < 280); dx = -facing * (t < 300 ? 3 : 1); }
    else if (v.anim === 'ko') { fr = f.hurt; if (t > 1100) { v.gone = true; hide = true; } else { if (t > 300 && Math.floor(t / 70) % 2) hide = true; dy = Math.round(t / 1100 * 10); white = t < 100; } }
    else if (!m.alive && !v.hold) { v.gone = true; hide = true; }
    if (lb) lb.style.display = hide || !m.alive ? 'none' : '';
    if (hide) return;
    const img = white ? (facing > 0 ? fr.w : fr.wf) : (facing > 0 ? fr.n : fr.nf);
    const s = v.s, w = img.width * s, h = img.height * s, x = Math.round(v.x - w / 2 + dx * s), y = Math.round(v.y - h + 1 + dy * s);
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(Math.round(v.x - 7 * s), v.y - 1, 14 * s, 2);
    ctx.drawImage(img, x, y, w, h);
    if (v.anim === 'hurt' && t < 200) {
      const cx = Math.round(v.x), cy = Math.round(v.y - h / 2), r = 4 + Math.floor(t / 40);
      ctx.fillStyle = t < 100 ? '#fff' : '#ffd23f';
      for (let k = 2; k <= r; k++) { ctx.fillRect(cx + k, cy, 1, 1); ctx.fillRect(cx - k, cy, 1, 1); ctx.fillRect(cx, cy + k, 1, 1); ctx.fillRect(cx, cy - k, 1, 1); if (k < r - 1) { ctx.fillRect(cx + k, cy + k, 1, 1); ctx.fillRect(cx - k, cy - k, 1, 1); ctx.fillRect(cx + k, cy - k, 1, 1); ctx.fillRect(cx - k, cy + k, 1, 1); } }
    }
    if (lb) { const half = lb.offsetWidth / 2 + 2; lb.style.left = Math.min(W * SC - half, Math.max(half, v.x * SC)) + 'px'; lb.style.top = (v.y - h + 1 - 2) * SC + 'px'; }
  }
  function updateViews() {
    const hop = reduced() ? 1 : 560;
    for (const m of model.monsters) {
      const v = view(m.i), tg = target(m);
      if (v.script && runScript(v, tg)) continue;
      if (v.hold || (!m.alive && v.anim === 'ko')) { v.loc = m.loc; continue; }
      if (m.loc !== v.loc) { v.hop = { fx: v.x, fy: v.y, fs: v.s, t0: vt }; v.loc = m.loc; }
      if (v.hop) {
        const t = (vt - v.hop.t0) / hop;
        if (t >= 1) { v.hop = null; burst(m.i, 'dust', 8, tg); }
        else { v.x = v.hop.fx + (tg.x - v.hop.fx) * t; v.y = v.hop.fy + (tg.y - v.hop.fy) * t - Math.sin(Math.PI * t) * 24; v.s = t < .5 ? v.hop.fs : tg.s; continue; }
      }
      v.x = tg.x; v.y = tg.y; v.s = tg.s;
    }
  }
  // A scripted attack: hop beside each victim, strike (onHit fires once per strike), hop home.
  // Leg times run on vt, so the hit-stop freeze pauses the whole trip.
  function runScript(v, home) {
    const S = v.script;
    for (const l of S.legs) if (!l.fired && vt >= l.t0) {
      l.fired = true;
      if (l.kind === 'strike') { const tv = view(l.hit.i); if (tv) tv.hold = false; S.onHit(l.hit); }
      else { sfx('dash'); burst(S.i, 'dust', 6, { x: v.x, y: v.y, s: v.s }); }
    }
    const leg = S.legs.find(l => vt < l.t0 + l.dur);
    S.leg = leg;
    if (!leg) { v.script = null; v.x = home.x; v.y = home.y; v.s = home.s; return false; }
    const k = Math.max(0, Math.min(1, (vt - leg.t0) / leg.dur));
    if (leg.kind === 'strike') { v.x = leg.x; v.y = leg.y; v.face = leg.face; return true; }
    const to = leg.kind === 'back' ? home : leg, e = ease(k);
    v.x = leg.fx + (to.x - leg.fx) * e; v.y = leg.fy + (to.y - leg.fy) * e - Math.sin(Math.PI * k) * leg.arc;
    v.face = to.x >= leg.fx ? 1 : -1;
    if (leg.kind === 'back' && k > .5) v.s = home.s;
    return true;
  }
  function assault(a, hits, onHit) {
    const v = view(a);
    if (!v || reduced()) { hits.forEach(onHit); return 0; }
    if (v.script) v.script.legs.forEach(l => { if (l.kind === 'strike' && !l.fired) { l.fired = true; const tv = view(l.hit.i); if (tv) tv.hold = false; v.script.onHit(l.hit); } });
    const legs = []; let t = vt, px = v.x, py = v.y;
    for (const h of hits) {
      const tv = view(h.i); if (!tv) { onHit(h); continue; }
      tv.hold = true;
      const side = px >= tv.x ? 1 : -1, x = Math.round(tv.x + side * (9 * v.s + 7 * tv.s)), y = tv.y;
      legs.push({ kind: 'go', t0: t, dur: LEG.go, fx: px, fy: py, x, y, arc: 16 + Math.abs(x - px) * .12 });
      t += LEG.go;
      legs.push({ kind: 'strike', t0: t, dur: LEG.strike, x, y, face: -side, hit: h });
      t += LEG.strike; px = x; py = y;
    }
    if (!legs.length) return 0;
    legs.push({ kind: 'back', t0: t, dur: LEG.back, fx: px, fy: py, arc: 18 });
    v.script = { i: a, legs, onHit, leg: null }; v.hop = null;
    return t + LEG.back - vt + hits.length * 100;
  }

  // Pixel particles. Positions are a pure function of age, so freezes pause them too.
  function burst(i, kind, n = 10, at = view(i)) {
    if (reduced() || !at) return;
    const s = at.s || 1, cx = at.x, cy = kind === 'dust' ? at.y : at.y - 11 * s, cols = PCOL[kind];
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, p = { x: cx, y: cy, vx: 0, vy: 0, g: 0, t0: vt, life: 700, c: cols[k % cols.length], cross: false };
      if (kind === 'plus') Object.assign(p, { x: cx + (Math.random() - .5) * 18 * s, y: cy + Math.random() * 10 * s, vx: (Math.random() - .5) * .006, vy: -.025 - Math.random() * .025, life: 900 + Math.random() * 500, cross: true });
      else if (kind === 'star' || kind === 'bolt') Object.assign(p, { vx: Math.cos(a) * (.05 + Math.random() * .05), vy: Math.sin(a) * (.05 + Math.random() * .05) - .03, g: .00008, life: 750, cross: true });
      else if (kind === 'spark') Object.assign(p, { vx: Math.cos(a) * (.08 + Math.random() * .08), vy: Math.sin(a) * (.08 + Math.random() * .08), g: .0002, life: 380 });
      else if (kind === 'dust') Object.assign(p, { x: cx + (Math.random() - .5) * 12 * s, vx: (Math.random() - .5) * .05, vy: -.01 - Math.random() * .015, life: 450 + Math.random() * 200 });
      else if (kind === 'boom') Object.assign(p, { vx: Math.cos(a) * (.02 + Math.random() * .07), vy: Math.sin(a) * (.02 + Math.random() * .07) - .02, g: .00005, life: 900 + Math.random() * 300, big: true });
      else if (kind === 'wick') Object.assign(p, { x: cx + (Math.random() - .5) * 16 * s, vx: 0, vy: -.03 - Math.random() * .02, life: 800 });
      parts.push(p);
    }
  }
  function ring(i, color) { const v = view(i); if (v && !reduced()) parts.push({ ring: true, x: v.x, y: v.y - 11 * v.s, t0: vt, life: 560, c: color, r1: Math.max(W, H) * .7 }); }
  function drawParts() {
    parts = parts.filter(p => vt - p.t0 < p.life);
    for (const p of parts) {
      const age = vt - p.t0, left = 1 - age / p.life;
      ctx.fillStyle = p.c;
      if (p.ring) {
        const r = 4 + (p.r1 - 4) * ease(age / p.life), n = Math.max(24, Math.floor(r * 1.6));
        for (let k = 0; k < n; k++) if (k % 3 || left > .5) { const a = k / n * Math.PI * 2; ctx.fillRect(Math.round(p.x + Math.cos(a) * r), Math.round(p.y + Math.sin(a) * r * .6), 2, 2); }
        continue;
      }
      if (left < .3 && Math.floor(age / 60) % 2) continue;
      const x = Math.round(p.x + p.vx * age), y = Math.round(p.y + p.vy * age + p.g * age * age);
      if (p.cross) CROSS.forEach(([dx, dy]) => ctx.fillRect(x + dx, y + dy, 1, 1));
      else ctx.fillRect(x, y, p.big ? 2 : 1, p.big ? 2 : 1);
    }
  }
  function client(i) {
    const v = view(i); if (!v) return null;
    const r = cv.getBoundingClientRect();
    return { x: r.left + v.x * SC, y: r.top + (v.y - 11 * v.s) * SC };
  }

  function draw(now) {
    const dt = Math.max(0, Math.min(50, now - last)); last = now;
    if (now >= freezeUntil) vt += dt;
    ctx.imageSmoothingEnabled = false;
    drawSky(); layers.forEach(drawLayer); drawTower();
    if (model.bay) drawBay();
    model.monsters.forEach(m => drawSide(m.i));
    drawStreet(); updateViews();
    const moving = m => !!view(m.i)?.script;
    model.monsters.filter(m => !m.loc && !moving(m)).forEach(drawMonster);
    model.monsters.filter(m => m.loc && !moving(m)).forEach(drawMonster);
    model.monsters.filter(moving).forEach(drawMonster);
    drawParts();
    inner.style.transform = now < shakeUntil ? `translate(${(rnd(3) - 1) * SC}px,${(rnd(3) - 1) * SC}px)` : '';
  }

  function pop(text, cls = '') { const e = document.createElement('div'); e.className = 'pop ' + cls; e.textContent = text; overlay.appendChild(e); setTimeout(() => e.remove(), 1300); }
  function float(i, text, color) {
    const v = view(i); if (!v) return;
    const now = performance.now(), [off, at] = floatOff.get(i) || [0, 0], n = now - at < 500 ? off + 1 : 0; floatOff.set(i, [n, now]);
    const e = document.createElement('div'); e.className = 'float'; e.textContent = text; e.style.color = color;
    e.style.left = v.x * SC + 'px'; e.style.top = ((v.y - 22 * v.s) * SC - 22 - n * 14) + 'px';
    overlay.appendChild(e); setTimeout(() => e.remove(), 1200);
  }

  const ro = new ResizeObserver(resize); ro.observe(wrap); resize();
  return {
    setModel, draw, pop, float, assault, burst, ring, client,
    attack: i => anim(i, 'attack'), hurt: i => anim(i, 'hurt'), ko: i => anim(i, 'ko'),
    freeze: ms => { if (!reduced()) freezeUntil = performance.now() + ms; },
    shake: () => { if (!reduced()) shakeUntil = performance.now() + 280; },
    destroy: () => ro.disconnect()
  };
}

// The 3D table: one circuit built by the kit and dressed by its theme, the cars, the camera and every race
// animation. It knows nothing about rooms or rules. app.js tells it what to show, tools/theme-preview.html too.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {getTrack} from './tracks.js';
import {createKit, CAR_COLORS, HALF} from './kit.js';
import {loadTheme, buildTheme} from './themes/index.js';

const LANE = 0.24;
const CAR_SCALE = 0.52;
// The home view looks from the south, turned a little so the gantry and signs show some depth.
const HOME_TURN = 0.3;
export const latOf = spot => (spot === 0 ? LANE : -LANE);
const easeInOut = k => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const easeOut = k => 1 - (1 - k) ** 3;
const backOut = k => { const c = 1.9; return 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2; };

const MATS = new Map();
function M(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!MATS.has(key)) MATS.set(key, new THREE.MeshStandardMaterial({color, roughness: 0.82, metalness: 0, flatShading: true, ...opts}));
  return MATS.get(key);
}
function mesh(geo, m) { const x = new THREE.Mesh(geo, m); x.castShadow = true; x.receiveShadow = true; return x; }
function put(o, x, y, z, rx = 0, ry = 0, rz = 0) { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; }
const box = (w, h, d, m) => mesh(new THREE.BoxGeometry(w, h, d), m);
const cyl = (rt, rb, h, m, s = 8) => mesh(new THREE.CylinderGeometry(rt, rb, h, s), m);
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function numberTex(n) {
  return canvasTex(128, 128, (g, w) => {
    g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill();
    g.lineWidth = 8; g.strokeStyle = '#2e2a24'; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke();
    g.fillStyle = '#2e2a24'; g.font = '700 74px Fredoka, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(n, w / 2, 70);
  });
}

// Road Conditions and Weather token faces, as 24-unit SVG paths so the HUD (tokenSVG) and the 3D tokens (canvas
// Path2D) draw the same icon. `fill` and `stroke` are white on the token's colour; `text` replaces the icon.
const FLAME_D = 'M12.6 1.8c.7 3.6-2.9 5.6-2.9 9.3 0 1.6 1 2.8 2.3 2.8 1.5 0 2.3-1.2 2.1-2.9 2.9 1.7 4.6 4.6 4.6 7.4 0 3.7-3 5.8-6.7 5.8S5.3 22 5.3 18.4c0-6.4 7.9-8.5 7.3-16.6z';
const CLOUD_D = 'M6.5 19h11a4.5 4.5 0 00.6-8.96A6 6 0 006.6 8.6 5.2 5.2 0 006.5 19z';
const WX_ICON = {
  freezing: {stroke: 'M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5'},
  heavyRain: {fill: 'M6.5 13h11a3.5 3.5 0 00.4-7A5 5 0 007.7 5 4 4 0 006.5 13z', stroke: 'M8 16l-1.5 5M12.5 16L11 21M17 16l-1.5 5'},
  rain: {fill: 'M12 2.5C9 7.5 5.5 11 5.5 15a6.5 6.5 0 0013 0c0-4-3.5-7.5-6.5-12.5z'},
  fog: {stroke: 'M3 7h18M5 12h14M3 17h18'},
  cloudy: {fill: CLOUD_D},
  sunny: {fill: 'M12 7a5 5 0 100 10 5 5 0 000-10z', stroke: 'M12 1v3M12 20v3M1 12h3M20 12h3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1'},
};
const TOKEN_LOOK = {
  limitUp: {bg: '#43a84a', text: '+1'},
  limitDown: {bg: '#e2453c', text: '−1'},
  overheat: {bg: '#f0862a', fill: FLAME_D, badge: '+1'},
  slipBoost: {bg: '#1fb0bb', stroke: 'M5 5l7 7-7 7M12 5l7 7-7 7'},
  heatControl: {bg: '#3a7be0', fill: FLAME_D, stroke: 'M4 4l16 16'},
  weather: {bg: '#6f7f99', fill: CLOUD_D},
};
const tokenLook = (id, wx) => (id === 'weather' && WX_ICON[wx] ? {...TOKEN_LOOK.weather, fill: undefined, ...WX_ICON[wx]} : TOKEN_LOOK[id]);
export function tokenSVG(id, wx) {
  const t = tokenLook(id, wx);
  if (!t) return '';
  const body = t.text
    ? `<text x="12" y="16.6" text-anchor="middle" font-size="13" font-weight="700" font-family="Fredoka,sans-serif" fill="#fff">${t.text}</text>`
    : `<g transform="translate(5 5) scale(.583)">${t.fill ? `<path d="${t.fill}" fill="#fff"/>` : ''}${t.stroke ? `<path d="${t.stroke}" fill="none" stroke="${t.fill ? t.bg : '#fff'}" stroke-width="${t.fill ? 4.2 : 2.6}" stroke-linecap="round" stroke-linejoin="round"/>${t.fill ? `<path d="${t.stroke}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>` : ''}` : ''}</g>`;
  return `<svg class="tokico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11.2" fill="${t.bg}" stroke="#fff" stroke-width="1.6"/>${body}</svg>`;
}
function tokenTex(id, wx) {
  const t = tokenLook(id, wx);
  return canvasTex(256, 256, g => {
    g.fillStyle = '#fffaf1'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    g.fillStyle = t.bg; g.beginPath(); g.arc(128, 128, 108, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 5; g.beginPath(); g.arc(128, 128, 96, 0, 7); g.stroke();
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (t.text) { g.font = '700 128px Fredoka, Arial, sans-serif'; g.fillText(t.text, 128, 138); return; }
    g.save(); g.translate(50, 50); g.scale(6.5, 6.5); g.lineCap = 'round'; g.lineJoin = 'round';
    if (t.fill) g.fill(new Path2D(t.fill));
    if (t.stroke) {
      if (t.fill) { g.strokeStyle = t.bg; g.lineWidth = 4.2; g.stroke(new Path2D(t.stroke)); g.strokeStyle = '#fff'; g.lineWidth = 2; }
      else g.lineWidth = 2.6;
      g.stroke(new Path2D(t.stroke));
    }
    g.restore();
    if (t.badge) { g.fillStyle = '#2e2a24'; g.beginPath(); g.arc(196, 64, 40, 0, 7); g.fill(); g.fillStyle = '#ffd86b'; g.font = '700 46px Fredoka, Arial, sans-serif'; g.fillText(t.badge, 196, 68); }
  });
}
function spriteTex(inner, outer) {
  return canvasTex(64, 64, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, inner); r.addColorStop(1, outer);
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
}

// A little open-wheel racer pointing along +x, modelled at toy size and scaled down to fit one space.
function makeCar(color, number) {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const paint = M(color), dark = M('#3b3430'), tyre = M('#2b2724');
  const nose = mesh(new THREE.CylinderGeometry(0.09, 0.2, 0.62, 8), paint);
  body.add(put(nose, 0.62, 0.27, 0, 0, 0, -Math.PI / 2));
  body.add(put(box(0.82, 0.28, 0.4, paint), 0.06, 0.28, 0));
  body.add(put(mesh(new THREE.CylinderGeometry(0.2, 0.07, 0.5, 8), paint), -0.58, 0.29, 0, 0, 0, -Math.PI / 2));
  body.add(put(box(0.36, 0.06, 0.3, dark), -0.02, 0.43, 0));
  body.add(put(box(0.05, 0.14, 0.3, M('#cfe8f2', {roughness: 0.3})), 0.19, 0.48, 0, 0, 0, -0.4));
  body.add(put(mesh(new THREE.SphereGeometry(0.12, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.6), M('#fbf7ee')), -0.06, 0.46, 0));
  body.add(put(box(0.05, 0.05, 0.17, dark), 0.05, 0.52, 0));
  body.add(put(box(0.08, 0.04, 0.26, M('#ffffff')), -0.06, 0.58, 0));
  body.add(put(box(0.06, 0.2, 0.5, paint), -0.78, 0.5, 0));
  for (const z of [-0.1, 0.1]) body.add(put(cyl(0.035, 0.045, 0.34, M('#9a9aa2'), 6), -0.72, 0.22, z, 0, 0, Math.PI / 2 - 0.15));
  if (number != null) {
    const num = numberTex(number);
    for (const s of [1, -1]) {
      const pl = new THREE.Mesh(new THREE.CircleGeometry(0.14, 16), new THREE.MeshStandardMaterial({map: num, roughness: 0.8}));
      pl.position.set(0.05, 0.29, s * 0.203);
      pl.rotation.y = s > 0 ? 0 : Math.PI;
      body.add(pl);
    }
    const top = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), new THREE.MeshStandardMaterial({map: num, roughness: 0.8}));
    top.rotation.set(-Math.PI / 2 - 0.32, 0, -Math.PI / 2);
    top.position.set(0.6, 0.35, 0);
    body.add(top);
  }
  const wheels = [];
  for (const [x, r] of [[0.5, 0.16], [-0.42, 0.19]]) for (const z of [-0.3, 0.3]) {
    const piv = new THREE.Group();
    piv.position.set(x, r, z);
    piv.add(put(mesh(new THREE.CylinderGeometry(r, r, 0.15, 10), tyre), 0, 0, 0, Math.PI / 2));
    piv.add(put(mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.16, 6), M('#eee4cf')), 0, 0, 0, Math.PI / 2));
    g.add(piv);
    wheels.push({piv, r});
  }
  for (const z of [-0.18, 0.18]) g.add(put(box(0.5, 0.03, 0.04, dark), 0.05, 0.22, z));
  g.scale.setScalar(CAR_SCALE);
  return {g, body, wheels, d: 0, lat: 0, flag: null, parked: false, color};
}

export async function createTable(canvas, floatsEl) {
  await Promise.all([document.fonts.load('700 40px Fredoka'), document.fonts.load('800 20px Nunito')]).catch(() => {});
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true, powerPreference: 'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.2, 400);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {enableDamping: true, dampingFactor: 0.08, enablePan: false, minDistance: 3, maxDistance: 120, maxPolarAngle: 1.36, minPolarAngle: 0.15, rotateSpeed: 0.6});

  let kit = null, hooks = {}, trackId = null, loadToken = 0;
  const cars = new Map();
  const carLayer = new THREE.Group();
  scene.add(carLayer);
  const fx = new THREE.Group();
  scene.add(fx);

  // ---------- time ----------
  let speed = 1, instant = false, clock = 0, last = performance.now();
  const tweens = new Set();
  function tween(ms, fn, ease = easeInOut) {
    if (instant) { fn(1); return Promise.resolve(); }
    return new Promise(res => tweens.add({t0: performance.now(), ms: Math.max(1, ms / speed), fn, ease, res}));
  }
  const wait = ms => tween(ms, () => {});
  function stepTweens(t) {
    for (const tw of [...tweens]) {
      const k = Math.min(1, (t - tw.t0) / tw.ms);
      tw.fn(tw.ease(k));
      if (k >= 1) { tweens.delete(tw); tw.res(); }
    }
  }
  // rAF stops while the tab is hidden. Keep tweens resolving so the event queue never stalls.
  setInterval(() => { const t = performance.now(); if (t - last > 150) { last = t; stepTweens(t); } }, 100);

  // ---------- camera ----------
  const cam = {target: new THREE.Vector3(), dist: 40, follow: null, idle: true, easeUntil: 0, overview: false};
  const insets = {left: 0, right: 0, top: 0, bottom: 0};
  function homeDist() {
    const w = Math.max(200, innerWidth - insets.left - insets.right), h = Math.max(200, innerHeight - insets.top - insets.bottom);
    const fit = Math.max(kit.size.h * 0.9, kit.size.w / (w / h) * 1.22);
    return fit / (2 * Math.tan(THREE.MathUtils.degToRad(18))) * (innerHeight / h) + 1;
  }
  const centerVec = () => new THREE.Vector3(kit.center.x, 0, -kit.center.y);
  function focusHome(snap = false) {
    if (!kit) return;
    cam.follow = null; cam.target.copy(centerVec()); cam.dist = homeDist(); cam.idle = true; cam.easeUntil = clock + 2.5;
    if (snap) {
      controls.target.copy(cam.target);
      camera.position.set(cam.target.x + cam.dist * Math.cos(0.9) * Math.sin(HOME_TURN), cam.dist * Math.sin(0.9), cam.target.z + cam.dist * Math.cos(0.9) * Math.cos(HOME_TURN));
    }
  }
  // Frames a stretch of road, so the landing line is on screen from the car to its far end.
  function focusSpan(d0, d1) {
    if (!kit || cam.overview) return;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let d = d0; d <= d1 + 0.01; d += 0.5) { const p = kit.track.at(d); minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
    focusAt((minX + maxX) / 2, (minY + maxY) / 2, Math.max(15, Math.hypot(maxX - minX, maxY - minY) * 1.5 + 9));
  }
  function focusCar(seat, dist = 16) {
    const c = cars.get(seat);
    if (!c || cam.overview) return;
    if (cam.follow !== c || Math.abs(cam.dist - dist) > 0.5) cam.easeUntil = clock + 1.6;
    cam.follow = c; cam.dist = dist; cam.idle = false;
  }
  function focusAt(x, y, dist) {
    if (cam.overview) return;
    cam.follow = null; cam.target.set(x, 0, -y); cam.dist = dist; cam.idle = false; cam.easeUntil = clock + 2;
  }
  function setOverview(on) { cam.overview = false; if (on) focusHome(); cam.overview = on; }
  function layout() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.setViewOffset(w, h, (insets.right - insets.left) / 2, (insets.bottom - insets.top) / 2, w, h);
    camera.updateProjectionMatrix();
    if (kit && cam.idle) { cam.dist = homeDist(); cam.easeUntil = clock + 1.5; }
  }
  addEventListener('resize', layout);
  function setInsets(next) { Object.assign(insets, next); layout(); }

  // ---------- particles ----------
  const parts = [];
  const puffGeo = new THREE.IcosahedronGeometry(0.085, 0), streakGeo = new THREE.BoxGeometry(0.6, 0.012, 0.012), confGeo = new THREE.PlaneGeometry(0.1, 0.06), flameGeo = new THREE.ConeGeometry(0.055, 0.15, 5);
  function spawn(geo, color, pos, o) {
    if (instant) return;
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({color, transparent: true, opacity: o.op ?? 0.85, roughness: 1, flatShading: true, side: THREE.DoubleSide, depthWrite: false}));
    m.position.copy(pos);
    if (o.ry != null) m.rotation.y = o.ry;
    fx.add(m);
    parts.push({m, t: 0, ttl: o.ttl ?? 1, v: o.v ?? new THREE.Vector3(), grow: o.grow ?? 0, spin: o.spin, op: o.op ?? 0.85, grav: o.grav ?? 0});
  }
  const jitter = s => (Math.random() - 0.5) * s;
  function smoke(c, n = 3, color = '#f4efe6') {
    for (let i = 0; i < n; i++) spawn(puffGeo, color, c.g.position.clone().add(new THREE.Vector3(jitter(0.38), 0.12 + Math.random() * 0.12, jitter(0.38))), {ttl: 0.9 + Math.random() * 0.5, v: new THREE.Vector3(jitter(0.34), 0.38 + Math.random() * 0.25, jitter(0.34)), grow: 1.8, op: 0.55});
  }
  function streaks(c) {
    const a = c.g.rotation.y, fwd = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), side = new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a));
    const p = c.g.position.clone().addScaledVector(fwd, 0.4 + Math.random() * 0.4).addScaledVector(side, jitter(0.75));
    p.y = 0.08 + Math.random() * 0.3;
    spawn(streakGeo, '#ffffff', p, {ttl: 0.45, ry: a, v: fwd.multiplyScalar(-3.8), op: 0.9});
  }
  function heatPuff(seat, n = 1) {
    const c = cars.get(seat);
    if (!c) return;
    for (let i = 0; i < n * 3; i++) spawn(flameGeo, ['#e2453c', '#f0862a', '#f0b52e'][i % 3], c.g.position.clone().add(new THREE.Vector3(jitter(0.25), 0.2, jitter(0.25))), {ttl: 0.9, v: new THREE.Vector3(jitter(0.5), 0.9 + Math.random() * 0.4, jitter(0.5)), grow: -0.6, op: 1});
  }
  function coolPuff(seat, n = 1) {
    const c = cars.get(seat);
    if (!c) return;
    for (let i = 0; i < n * 3; i++) spawn(puffGeo, ['#3a7be0', '#9fd0ea', '#ffffff'][i % 3], c.g.position.clone().add(new THREE.Vector3(jitter(0.3), 0.5 + Math.random() * 0.3, jitter(0.3))), {ttl: 0.9, v: new THREE.Vector3(jitter(0.2), -0.45, jitter(0.2)), grow: -0.5, op: 0.9});
  }
  function confetti(n = 160) {
    if (!kit) return;
    const at = new THREE.Vector3(kit.podium.x, 0, -kit.podium.y);
    for (let i = 0; i < n; i++) spawn(confGeo, CAR_COLORS[i % 6], at.clone().add(new THREE.Vector3(jitter(1.4), 2 + Math.random() * 1.4, jitter(1.2))), {ttl: 3.5 + Math.random() * 2, v: new THREE.Vector3(jitter(3), 0.8 + Math.random() * 1.8, jitter(3)), grav: 1.9, spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8), op: 1});
  }
  function updateParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const q = parts[i];
      q.t += dt;
      const k = q.t / q.ttl;
      if (k >= 1) { fx.remove(q.m); q.m.material.dispose(); parts.splice(i, 1); continue; }
      q.v.y -= q.grav * dt;
      if (q.grav) q.v.multiplyScalar(1 - 1.6 * dt);
      q.m.position.addScaledVector(q.v, dt);
      if (q.m.position.y < 0.03) { q.m.position.y = 0.03; q.v.set(0, 0, 0); }
      if (q.grow) q.m.scale.setScalar(Math.max(0.05, 1 + q.grow * k));
      if (q.spin) { q.m.rotation.x += q.spin.x * dt; q.m.rotation.y += q.spin.y * dt; q.m.rotation.z += q.spin.z * dt; }
      q.m.material.opacity = q.op * (k > 0.6 ? (1 - k) / 0.4 : 1);
    }
  }

  // ---------- floating labels ----------
  const floats = [];
  const _v = new THREE.Vector3();
  function toScreen(v) { _v.copy(v).project(camera); return {x: (_v.x + 1) / 2 * innerWidth, y: (1 - _v.y) / 2 * innerHeight, behind: _v.z > 1}; }
  const above = (seat, h = 0.65) => { const c = cars.get(seat); return c ? c.g.position.clone().add(new THREE.Vector3(0, h, 0)) : new THREE.Vector3(); };
  function float(html, where, color = '#2e2a24', big = false) {
    if (instant || !floatsEl) return;
    const el = document.createElement('div');
    el.className = 'fl' + (big ? ' big' : '');
    el.style.color = color;
    el.innerHTML = html;
    floatsEl.appendChild(el);
    const pos = where?.isVector3 ? where.clone() : above(where);
    floats.push({el, pos, t0: performance.now(), ttl: (big ? 2.2 : 1.6) / Math.min(speed, 2)});
  }
  const screenOf = seat => toScreen(above(seat, 0.3));

  // ---------- cars ----------
  function setCars(list) {
    for (const c of cars.values()) carLayer.remove(c.g);
    cars.clear();
    for (const info of list) {
      const c = makeCar(info.color, info.seat + 1);
      carLayer.add(c.g);
      cars.set(info.seat, c);
    }
  }
  function setCar(c, d, lat, yaw = 0, hop = 0) {
    const p = kit.alongTrack(d, lat);
    const dd = d - c.d;
    c.d = d; c.lat = lat;
    c.g.position.set(p.x, hop, -p.y);
    c.g.rotation.set(0, p.angle + yaw, 0);
    for (const w of c.wheels) w.piv.rotation.z -= dd / (w.r * CAR_SCALE);
  }
  function placeCar(seat, pos, spot) {
    const c = cars.get(seat);
    if (!c || !kit) return;
    c.parked = false;
    c.body.rotation.set(0, 0, 0);
    setCar(c, pos + 0.5, latOf(spot));
  }
  async function moveCar(seat, from, fromSpot, to, spot, {slip = false} = {}) {
    const c = cars.get(seat);
    if (!c || !kit) return;
    const d0 = from + 0.5, d1 = to + 0.5, l0 = latOf(fromSpot), l1 = latOf(spot), n = Math.abs(to - from);
    if (!n && fromSpot === spot) return;
    let lastPuff = 0;
    await tween(Math.max(420, 180 + n * 210), k => {
      setCar(c, d0 + (d1 - d0) * k, l0 + (l1 - l0) * easeInOut(k), 0, Math.abs(Math.sin(k * Math.PI * n)) * 0.012);
      c.body.rotation.z = Math.sin(k * Math.PI) * 0.05;
      if (slip) streaks(c);
      if (k - lastPuff > 0.12 && k < 0.9) { lastPuff = k; smoke(c, 1, '#d8d1c4'); }
    });
    c.body.rotation.z = 0;
    setCar(c, d1, l1);
  }
  async function spinCar(seat, from, fromSpot, to, spot) {
    const c = cars.get(seat);
    if (!c || !kit) return;
    const d0 = from + 0.5, d1 = to + 0.5, l0 = latOf(fromSpot), l1 = latOf(spot);
    let lastPuff = -1;
    await tween(1500, k => {
      const e = easeOut(k);
      setCar(c, d0 + (d1 - d0) * e, l0 + (l1 - l0) * e + Math.sin(k * Math.PI) * 0.12, e * Math.PI * 4, 0);
      c.body.rotation.z = Math.sin(k * Math.PI * 6) * 0.12 * (1 - k);
      if (k - lastPuff > 0.05) { lastPuff = k; smoke(c, 2, '#efe9dd'); }
    }, k => k);
    c.body.rotation.z = 0;
    setCar(c, d1, l1);
  }

  const flagTex = canvasTex(64, 48, g => { for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { g.fillStyle = (i + j) % 2 ? '#2e2a24' : '#fff'; g.fillRect(i * 8, j * 8, 8, 8); } });
  function flag(seat) {
    const c = cars.get(seat);
    if (!c || c.flag) return;
    const f = new THREE.Group();
    f.add(put(cyl(0.02, 0.02, 0.9, M('#9a9aa2'), 5), 0, 0.45, 0));
    const geo = new THREE.PlaneGeometry(0.5, 0.34, 6, 1);
    const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({map: flagTex, side: THREE.DoubleSide, roughness: 0.9}));
    cloth.position.set(-0.26, 0.74, 0);
    f.add(cloth);
    f.position.set(-0.3, 0.45, 0);
    f.scale.setScalar(0.01);
    c.body.add(f);
    c.flag = {f, cloth, base: geo.attributes.position.array.slice()};
    tween(600, k => f.scale.setScalar(Math.max(0.01, k)), backOut);
  }

  // A finished car leaves the road for its podium step (places 4 to 6 park on the apron in front).
  async function toPodium(seat, place, {jump = false} = {}) {
    const c = cars.get(seat);
    if (!c || !kit) return;
    const s = kit.podium.spots[Math.min(place, kit.podium.spots.length) - 1];
    const end = new THREE.Vector3(s.x, s.h, -s.y);
    c.parked = true;
    c.body.rotation.set(0, 0, 0);
    if (jump || instant) { c.g.position.copy(end); c.g.rotation.set(0, s.rot, 0); return; }
    const a = c.g.position.clone(), yaw0 = c.g.rotation.y;
    const heading = Math.atan2(-(end.z - a.z), end.x - a.x);
    const span = a.distanceTo(end);
    await tween(900 + span * 90, k => {
      c.g.position.lerpVectors(a, end, k);
      c.g.position.y += Math.sin(k * Math.PI) * Math.min(2.2, 0.6 + span * 0.12);
      const turn = k < 0.2 ? yaw0 + shortest(yaw0, heading) * (k / 0.2) : k > 0.8 ? heading + shortest(heading, s.rot) * ((k - 0.8) / 0.2) : heading;
      c.g.rotation.set(0, turn, 0);
      for (const w of c.wheels) w.piv.rotation.z -= 0.3;
    });
    c.g.position.copy(end);
    c.g.rotation.set(0, s.rot, 0);
    smoke(c, 4);
  }
  const shortest = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  function focusPodium() { if (kit) { const o = cam.overview; cam.overview = false; focusAt(kit.podium.x, kit.podium.y - 0.2, 15); cam.overview = o; } }

  async function cornerPulse(line, bad, html) {
    const s = kit?.signs.find(x => x.corner.line === line);
    if (!s) return;
    s.halo.material.color.set(bad ? '#d8463a' : '#43a84a');
    s.board.material.emissive.set(bad ? 0x661010 : 0x0f3a12);
    if (html) float(html, s.g.position.clone().add(new THREE.Vector3(0, 1.95, 0)), bad ? '#d8463a' : '#3d8a2f', bad);
    await tween(bad ? 900 : 520, k => {
      const pulse = Math.abs(Math.sin(k * Math.PI * (bad ? 3 : 1)));
      s.g.scale.setScalar(1 + pulse * (bad ? 0.45 : 0.2));
      s.halo.material.opacity = pulse * 0.9;
    }, k => k);
    s.g.scale.setScalar(1);
    s.halo.material.opacity = 0;
    s.board.material.emissive.set(0);
  }

  // ---------- the landing line ----------
  const chevrons = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff'; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(18, 10); g.lineTo(44, 32); g.lineTo(18, 54); g.stroke();
  });
  chevrons.wrapS = THREE.RepeatWrapping;
  const landing = {group: new THREE.Group(), labels: [], mats: []};
  scene.add(landing.group);
  function stripGeo(d0, d1, lat0, lat1, width) {
    const n = Math.max(2, Math.ceil((d1 - d0) / 0.08)), pos = [], uv = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n, d = d0 + (d1 - d0) * k, blend = Math.min(1, (d - d0) / 1.2);
      const lat = lat0 + (lat1 - lat0) * easeInOut(blend);
      for (const s of [-1, 1]) { const p = kit.alongTrack(d, lat + s * width / 2); pos.push(p.x, 0, -p.y); uv.push((d - d0) / 0.5, s > 0 ? 1 : 0); }
    }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }
  function ghostCar(color, opacity) {
    const c = makeCar(color, null);
    const m = new THREE.MeshBasicMaterial({color, transparent: true, opacity, depthWrite: false});
    c.g.traverse(o => { if (o.isMesh) { o.material = m; o.castShadow = false; o.receiveShadow = false; } });
    return c;
  }
  function clearLanding() {
    for (const o of [...landing.group.children]) { landing.group.remove(o); o.traverse(x => { x.geometry?.dispose(); if (x.isMesh) x.material.dispose(); }); }
    for (const l of landing.labels) l.el.remove();
    landing.labels = [];
    landing.mats = [];
  }
  // {seat, from, spot, toMin, toMax, labelMin, labelMax, warnMin, warnMax}: a glowing ribbon from the car to the space
  // the selected cards reach, a dimmer stretch on to the furthest space Stress could add, and a ghost car on each.
  function setLanding(p) {
    clearLanding();
    const c = p && cars.get(p.seat);
    if (!c || !kit || p.toMin <= p.from && p.toMax <= p.from) return;
    const color = c.color, l0 = latOf(p.spot), l1 = latOf(0);
    const stripMat = (opacity, glow) => {
      const m = new THREE.MeshBasicMaterial({color, map: glow ? null : chevrons, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending});
      landing.mats.push({m, base: opacity, glow});
      return m;
    };
    const addStrip = (d0, d1, la, lb, opacity) => {
      if (d1 - d0 < 0.05) return;
      const glow = new THREE.Mesh(stripGeo(d0, d1, la, lb, 0.42), stripMat(opacity * 0.35, true));
      glow.position.y = 0.034;
      const line = new THREE.Mesh(stripGeo(d0, d1, la, lb, 0.2), stripMat(opacity, false));
      line.position.y = 0.04;
      landing.group.add(glow, line);
    };
    const addGhost = (space, opacity, html, warn) => {
      const g = ghostCar(color, opacity);
      const q = kit.alongTrack(space + 0.5, l1);
      g.g.position.set(q.x, 0.01, -q.y);
      g.g.rotation.y = q.angle;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.54, 28), stripMat(opacity, true));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(q.x, 0.045, -q.y);
      landing.group.add(g.g, ring);
      if (html && floatsEl) {
        const el = document.createElement('div');
        el.className = 'landing' + (warn ? ' warn' : '');
        el.style.setProperty('--pc', color);
        el.innerHTML = html;
        floatsEl.appendChild(el);
        landing.labels.push({el, pos: new THREE.Vector3(q.x, 0.62, -q.y)});
      }
    };
    addStrip(p.from + 0.5, p.toMin + 0.5, l0, l1, 0.92);
    if (p.toMin > p.from) addGhost(p.toMin, 0.8, p.labelMin, p.warnMin);
    if (p.toMax > p.toMin) {
      addStrip(p.toMin + 0.5, p.toMax + 0.5, p.toMin > p.from ? l1 : l0, l1, 0.4);
      addGhost(p.toMax, 0.4, p.labelMax, p.warnMax);
    }
  }

  // ---------- Road Conditions and Weather ----------
  // Road tokens stand by the track: a corner token on its corner sign's post, a sector token halfway along the
  // stretch from its corner line to the next, with a tinted edge line over that stretch. A corner whose limit moved
  // gets its sign repainted. Weather falls over the whole board and twice as thick over Weather sectors.
  const mods = {group: new THREE.Group(), signs: [], billboards: [], wx: null, lights: null};
  scene.add(mods.group);
  function sectorSpan(n) {
    const cs = kit.track.corners, i = cs.findIndex(c => c.n === n);
    const d0 = cs[i].line, d1 = i + 1 < cs.length ? cs[i + 1].line : cs[0].line + kit.track.length;
    return [d0, d1];
  }
  function signTex(corner, limit, ring) {
    return canvasTex(256, 384, x => {
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#2e2a24'; x.beginPath(); x.roundRect(30, 4, 196, 112, 30); x.fill();
      x.fillStyle = '#ffd86b'; x.font = '700 92px Fredoka, Arial, sans-serif'; x.fillText('T' + corner.n, 128, 66);
      x.fillStyle = ring; x.beginPath(); x.arc(128, 256, 124, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(128, 256, 96, 0, 7); x.fill();
      x.fillStyle = '#2e2a24'; x.font = '700 150px Fredoka, Arial, sans-serif'; x.fillText(limit, 128, 268);
    });
  }
  function coin(id, wx, r) {
    const face = new THREE.MeshStandardMaterial({map: tokenTex(id, wx), roughness: 0.55});
    const rim = new THREE.MeshStandardMaterial({color: '#fffaf1', roughness: 0.6});
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 0.26, 36), [rim, face, face]);
    m.rotation.set(Math.PI / 2, Math.PI / 2, 0);
    m.castShadow = true;
    return m;
  }
  function clearModules() {
    const shared = new Set(MATS.values());
    const drop = o => o.traverse(x => { x.geometry?.dispose(); if (x.material) for (const m of [x.material].flat()) if (!shared.has(m)) { m.map?.dispose(); m.dispose(); } });
    for (const s of mods.signs) { s.board.material.map.dispose(); s.board.material.map = s.map; s.board.material.needsUpdate = true; s.g.remove(s.token); drop(s.token); }
    mods.signs = []; mods.billboards = [];
    for (const o of [...mods.group.children]) { mods.group.remove(o); drop(o); }
    if (mods.lights) { for (const [l, i, c] of mods.lights) { l.intensity = i; l.color.copy(c); } mods.lights = null; }
    scene.fog = null;
    mods.wx = null;
  }
  function setModules({weather = null, road = {}} = {}) {
    clearModules();
    if (!kit) return;
    const palette = kit.palette;
    for (const corner of kit.track.corners) {
      const id = road?.[corner.n];
      if (!id) continue;
      const sign = kit.signs.find(s => s.corner.n === corner.n);
      if (id === 'limitUp' || id === 'limitDown' || id === 'overheat') {
        if (!sign) continue;
        const limit = Math.max(1, corner.limit + (id === 'limitUp' ? 1 : id === 'limitDown' ? -1 : 0));
        const ring = {limitUp: '#43a84a', limitDown: '#e2453c', overheat: '#f0862a'}[id] ?? palette.kerb[0];
        const token = coin(id, weather, 0.22);
        token.position.set(0, 0.66, 0.06);
        sign.g.add(token);
        mods.signs.push({...sign, map: sign.board.material.map, token});
        sign.board.material.map = signTex(corner, limit, ring);
        sign.board.material.needsUpdate = true;
      } else {
        const [d0, d1] = sectorSpan(corner.n), look = tokenLook(id, weather);
        const side = corner.turn > 0 ? 1 : -1;
        const p = kit.alongTrack((d0 + d1) / 2, side * (HALF + 0.5));
        const g = new THREE.Group();
        g.position.set(p.x, 0, -p.y);
        g.add(put(cyl(0.025, 0.03, 0.62, M('#9a9aa2'), 6), 0, 0.31, 0));
        g.add(put(cyl(0.12, 0.14, 0.04, M('#7a6c5b'), 10), 0, 0.02, 0));
        const token = coin(id, weather, 0.3);
        token.position.y = 0.88;
        g.add(token);
        mods.group.add(g);
        mods.billboards.push({g, token, phase: corner.n});
        const edge = new THREE.Mesh(stripGeo(d0 + 0.05, d1 - 0.05, side * (HALF - 0.05), side * (HALF - 0.05), 0.07), new THREE.MeshBasicMaterial({color: look.bg, transparent: true, opacity: 0.75, depthWrite: false}));
        edge.position.y = 0.036;
        mods.group.add(edge);
      }
    }
    if (weather) startWeather(weather, kit.track.corners.filter(c => road?.[c.n] === 'weather').map(c => sectorSpan(c.n)));
  }

  // Precipitation and haze. Each particle belongs to the whole board or to one weather sector, and respawns there.
  const WX = {
    rain: {drops: 900, local: 700, speed: [9, 12], sun: 0.75, color: '#d6e6f6', len: 0.32},
    heavyRain: {drops: 1700, local: 1300, speed: [12, 16], sun: 0.55, color: '#c3d6ea', len: 0.5, fog: 0.006},
    freezing: {flakes: 700, local: 900, speed: [0.5, 1.1], sun: 0.9, tint: '#dfeaff'},
    fog: {puffs: 26, local: 40, sun: 0.75, fog: 0.016},
    cloudy: {clouds: 9, local: 1, sun: 0.55},
    sunny: {glows: 0, local: 14, sun: 1.4, tint: '#fff0c4'},
  };
  function startWeather(id, sectors) {
    const cfg = WX[id];
    if (!cfg) return;
    const top = 8, {w, h} = kit.size, cx = kit.center.x, cy = kit.center.y;
    const where = local => {
      if (local && sectors.length) {
        const [d0, d1] = sectors[Math.floor(Math.random() * sectors.length)];
        const p = kit.alongTrack(d0 + Math.random() * (d1 - d0), jitter(3.2));
        return [p.x, -p.y];
      }
      return [cx + jitter(w * 1.05), -(cy + jitter(h * 1.05))];
    };
    const lights = [kit.sun];
    kit.root.traverse(o => { if (o.isHemisphereLight) lights.push(o); });
    mods.lights = lights.map(l => [l, l.intensity, l.color.clone()]);
    kit.sun.intensity *= cfg.sun;
    if (cfg.tint) kit.sun.color.lerp(new THREE.Color(cfg.tint), 0.6);
    if (cfg.fog) scene.fog = new THREE.FogExp2(id === 'fog' ? '#e9ecec' : '#b9c4cf', cfg.fog);
    const ups = [];
    const count = (n, l) => n + (sectors.length ? l : 0);
    if (cfg.drops || cfg.flakes) {
      const rain = !!cfg.drops, n = count(cfg.drops ?? cfg.flakes, cfg.local);
      const P = [...Array(n)].map((_, i) => { const local = i >= (cfg.drops ?? cfg.flakes); const [x, z] = where(local); return {x, z, y: Math.random() * top, v: cfg.speed[0] + Math.random() * (cfg.speed[1] - cfg.speed[0]), local, ph: Math.random() * 7}; });
      const pos = new Float32Array(n * (rain ? 6 : 3));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const obj = rain
        ? new THREE.LineSegments(geo, new THREE.LineBasicMaterial({color: cfg.color, transparent: true, opacity: id === 'heavyRain' ? 0.75 : 0.6, depthWrite: false}))
        : new THREE.Points(geo, new THREE.PointsMaterial({color: '#ffffff', size: 0.13, map: spriteTex('rgba(255,255,255,1)', 'rgba(255,255,255,0)'), transparent: true, depthWrite: false}));
      obj.frustumCulled = false;
      mods.group.add(obj);
      ups.push((dt, t) => {
        for (let i = 0; i < n; i++) {
          const q = P[i];
          q.y -= q.v * dt;
          if (q.y < 0) { q.y += top; [q.x, q.z] = where(q.local); }
          if (rain) { pos.set([q.x, q.y, q.z, q.x + 0.06, q.y + cfg.len, q.z], i * 6); }
          else pos.set([q.x + Math.sin(t * 1.3 + q.ph) * 0.35, q.y, q.z + Math.cos(t * 0.9 + q.ph) * 0.2], i * 3);
        }
        geo.attributes.position.needsUpdate = true;
      });
    }
    if (cfg.puffs) {
      const mat = (o, c) => new THREE.SpriteMaterial({map: spriteTex(c, 'rgba(240,242,242,0)'), transparent: true, opacity: o, depthWrite: false});
      const P = [...Array(count(cfg.puffs, cfg.local))].map((_, i) => {
        const local = i >= cfg.puffs, [x, z] = where(local);
        const s = new THREE.Sprite(mat(local ? 0.7 : 0.4, 'rgba(244,246,246,.95)'));
        const k = local ? 2.4 + Math.random() * 1.6 : 4 + Math.random() * 4;
        s.scale.set(k * 1.6, k * 0.7, 1);
        s.position.set(x, local ? 0.35 + Math.random() * 0.5 : 0.8 + Math.random() * 1.6, z);
        mods.group.add(s);
        return {s, x, v: 0.15 + Math.random() * 0.25, ph: Math.random() * 7};
      });
      ups.push((dt, t) => { for (const q of P) q.s.position.x = q.x + Math.sin(t * q.v * 0.6 + q.ph) * 1.4; });
    }
    if (cfg.clouds) {
      const make = (dark, sz) => {
        const g = new THREE.Group(), m = M(dark ? '#8b93a0' : '#ffffff', {roughness: 1});
        for (let k = 0; k < 5; k++) g.add(put(mesh(new THREE.IcosahedronGeometry(sz * (0.55 + Math.random() * 0.45), 0), m), (k - 2) * sz * 0.7, Math.random() * sz * 0.4, jitter(sz * 0.7)));
        mods.group.add(g);
        return g;
      };
      const P = [];
      for (let i = 0; i < cfg.clouds; i++) { const [x, z] = where(false); const g = make(false, 0.9 + Math.random() * 0.8); g.position.set(x, 6 + Math.random() * 2.5, z); P.push({g, v: 0.35 + Math.random() * 0.35}); }
      for (const [d0, d1] of sectors) {
        const p = kit.alongTrack((d0 + d1) / 2, 0), g = make(true, 1.3);
        g.position.set(p.x, 3.6, -p.y);
        P.push({g, v: 0, x: p.x, ph: Math.random() * 7});
      }
      const minX = cx - w * 0.7, span = w * 1.4;
      ups.push((dt, t) => {
        for (const q of P) {
          if (q.v) { q.g.position.x += q.v * dt; if (q.g.position.x > minX + span) q.g.position.x = minX; }
          else { q.g.position.x = q.x + Math.sin(t * 0.4 + q.ph) * 0.6; q.g.position.y = 3.6 + Math.sin(t * 0.7 + q.ph) * 0.15; }
        }
      });
    }
    if (cfg.local && id === 'sunny') {
      const tex = spriteTex('rgba(255,214,120,.9)', 'rgba(255,190,80,0)');
      const P = [...Array(sectors.length ? cfg.local * sectors.length : 0)].map(() => {
        const [x, z] = where(true);
        const s = new THREE.Sprite(new THREE.SpriteMaterial({map: tex, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending}));
        s.scale.setScalar(1.6 + Math.random());
        s.position.set(x, 0.25, z);
        mods.group.add(s);
        return {s, ph: Math.random() * 7};
      });
      ups.push((dt, t) => { for (const q of P) { q.s.material.opacity = 0.3 + 0.25 * Math.sin(t * 2.2 + q.ph); q.s.position.y = 0.25 + 0.08 * Math.sin(t * 1.4 + q.ph); } });
    }
    mods.wx = (dt, t) => ups.forEach(f => f(dt, t));
  }

  // ---------- loading a circuit ----------
  async function load(id) {
    if (id === trackId && kit) return kit.palette;
    const token = ++loadToken;
    const theme = await loadTheme(getTrack(id).theme);
    if (token !== loadToken) return null;
    clearModules();
    clearLanding();
    kit?.dispose();
    for (const p of parts) fx.remove(p.m);
    parts.length = 0;
    kit = createKit(THREE, scene, id, theme);
    hooks = buildTheme(theme, kit);
    kit.finish();
    trackId = id;
    for (const c of cars.values()) { c.parked = false; if (c.flag) { c.body.remove(c.flag.f); c.flag = null; } }
    cam.overview = false;
    focusHome(true);
    layout();
    return kit.palette;
  }
  function emit(e) { try { hooks.onEvent?.(e); } catch (err) { console.warn('theme onEvent failed', err); } }

  // ---------- frame ----------
  const up = new THREE.Vector3(0, 1, 0);
  function frame(t) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t; clock += dt;
    stepTweens(t);
    updateParts(dt);
    if (kit) {
      if (cam.follow) cam.target.lerp(cam.follow.g.position, 1 - Math.exp(-dt * 7));
      const off = camera.position.clone().sub(controls.target);
      const nt = controls.target.clone().lerp(new THREE.Vector3(cam.target.x, 0, cam.target.z), 1 - Math.exp(-dt * 5));
      if (clock < cam.easeUntil) { const len = off.length(); off.setLength(len + (cam.dist - len) * (1 - Math.exp(-dt * 2.6))); }
      if (cam.idle) off.applyAxisAngle(up, Math.cos(clock * 0.11) * 0.03 * dt);
      controls.target.copy(nt);
      camera.position.copy(nt).add(off);
      controls.update();
      for (const s of kit.signs) s.g.rotation.y = Math.atan2(camera.position.x - s.g.position.x, camera.position.z - s.g.position.z);
      for (const b of mods.billboards) { b.g.rotation.y = Math.atan2(camera.position.x - b.g.position.x, camera.position.z - b.g.position.z); b.token.position.y = 0.88 + Math.sin(clock * 1.8 + b.phase) * 0.04; }
      try { mods.wx?.(dt, clock); } catch (err) { console.warn('weather update failed', err); mods.wx = null; }
      kit.update(dt, clock);
      try { hooks.update?.(dt, clock); } catch (err) { console.warn('theme update failed', err); hooks.update = null; }
    }
    for (const c of cars.values()) if (c.flag) {
      const a = c.flag.cloth.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) { const x = c.flag.base[i * 3]; a.setZ(i, Math.sin(clock * 9 + x * 9) * 0.06 * (x + 0.25) * 2); }
      a.needsUpdate = true;
    }
    chevrons.offset.x = -clock * 1.6;
    for (const l of landing.mats) l.m.opacity = l.base * (l.glow ? 0.7 + 0.3 * Math.sin(clock * 4) : 1);
    for (const l of landing.labels) {
      const s = toScreen(l.pos);
      l.el.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-100%)`;
      l.el.style.visibility = s.behind ? 'hidden' : '';
    }
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i], k = (t - f.t0) / 1000 / f.ttl;
      if (k >= 1) { f.el.remove(); floats.splice(i, 1); continue; }
      const s = toScreen(f.pos.clone().add(new THREE.Vector3(0, k * 0.7, 0)));
      f.el.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-100%) scale(${0.8 + Math.min(1, k * 5) * 0.2})`;
      f.el.style.opacity = k < 0.15 ? k / 0.15 : k > 0.6 ? (1 - k) / 0.4 : 1;
    }
    renderer.render(scene, camera);
  }
  layout();
  requestAnimationFrame(frame);

  return {
    load, emit, setModules, setCars, placeCar, moveCar, spinCar, toPodium, flag, cornerPulse, setLanding, clearLanding,
    float, heatPuff, coolPuff, confetti, screenOf, tween, wait,
    focusCar, focusHome, focusAt, focusSpan, focusPodium, setOverview, setInsets, layout,
    smokeAt: (seat, n) => { const c = cars.get(seat); if (c) smoke(c, n); },
    get track() { return kit?.track ?? null; },
    get kit() { return kit; },
    get overview() { return cam.overview; },
    set speed(v) { speed = v; },
    get speed() { return speed; },
    set instant(v) { instant = v; },
    get instant() { return instant; },
  };
}

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Board coordinates follow the Reino en Relieve prototype; world = (x - 500) / 50, (y - 380) / 50.
const BOARD = {
  a: [90, 130], b: [260, 100], c: [300, 250], d: [200, 330], w: [150, 230], e: [430, 90], f: [580, 115], g: [540, 215],
  h: [410, 235], i: [560, 330], j: [430, 360], k: [330, 380], l: [690, 90], m: [730, 215], n: [690, 330], o: [800, 70],
  p: [900, 125], q: [870, 230], t: [830, 340], u: [790, 450], g1: [690, 560], z: [610, 520], y: [670, 420], a2: [450, 500],
  e2: [300, 480], a3: [520, 590], s1: [470, 690], s2: [340, 700], s3: [260, 640], s4: [250, 550], g2: [610, 650],
  pt1: [205, 668], pt2: [146, 585], pt3: [116, 440], pt4: [112, 318], fr1: [960, 40], fr2: [660, -40], fr3: [430, -20],
};
const LANDS = [
  { id: 'galicia', keys: 'a b c d w', h: 0.42, color: '#7f9650' },
  { id: 'pais-vasco', keys: 'b e f g h c', h: 0.34, color: '#bc8d52' },
  { id: 'aragon', keys: 'f l m n i g', h: 0.44, color: '#b97a6c' },
  { id: 'cataluna', keys: 'l o p q m', h: 0.38, color: '#9582b8' },
  { id: 'castilla-vieja', keys: 'c h g i j k d', h: 0.52, color: '#cdb15a' },
  { id: 'castilla-nueva', keys: 'k j i n y z a2 e2', h: 0.46, color: '#c79f70' },
  { id: 'valencia', keys: 'm q t u g1 z y n', h: 0.28, color: '#70ac9e' },
  { id: 'sevilla', keys: 'e2 a2 a3 s1 s2 s3 s4', h: 0.24, color: '#acba68' },
  { id: 'granada', keys: 'a2 z g1 g2 s1 a3', h: 0.4, color: '#b66f50' },
  { id: 'portugal', keys: 'w d k e2 s4 s3 pt1 pt2 pt3 pt4', h: 0.06, color: '#7b8174', foreign: 'Portugal' },
  { id: 'france', keys: 'e f l o p fr1 fr2 fr3', h: 0.08, color: '#7f7c80', foreign: 'Francia' },
];
const CASTILLO_BOARD = [858, 585];
// Courts sit on islets off the coast: Portugal and France are decoration and never hold pieces.
const CAMP_BOARD = [[330, 778], [1012, 318], [300, 22], [28, 380], [640, 778]];
const PYRENEES = [[455, 45], [560, 50], [625, 35], [700, 55], [880, 70], [930, 55], [835, 25]];
const SLAB_BEVEL = 0.05;
const MAX_SHOWN = 9;
const WATER_Y = 0.02;
const COL = {
  leather: '#4a3424', belt: '#2b1d14', skin: '#efcfa6', steel: '#c3cad3', wood: '#6b4b2e', stone: '#ddd2b6', plinth: '#a39a84',
  roof: '#b8402e', gold: '#e9b949', dark: '#2a2420', horse: '#6e4a30', mane: '#2e2018', earth: '#8f7856', rock: '#8b8270',
  sand: '#d9c497', shallow: '#2f8794', leaf: '#2f5a3a', leaf2: '#3f7046', snow: '#f2efe6',
};

const wx = (x) => (x - 500) / 50;
const wz = (y) => (y - 380) / 50;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, u) => a + (b - a) * u;
const easeInOut = (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
const easeOut = (u) => 1 - (1 - u) ** 3;
const easeBack = (u) => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;
const linear = (u) => u;

function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function strHash(str) { let h = 7; for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) % 100003; return h; }

function inPoly(x, z, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az; const L = dx * dx + dz * dz;
  const t = L ? clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1) : 0;
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}
function edgeDist(x, z, poly) {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; d = Math.min(d, segDist(x, z, a[0], a[1], b[0], b[1])); }
  return d;
}

// Shared edges get identical jitter from both sides, so neighbouring slabs still meet.
function buildPolygons() {
  const edgeUse = new Map();
  const ek = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  for (const land of LANDS) { const ks = land.keys.split(' '); ks.forEach((k, i) => { const key = ek(k, ks[(i + 1) % ks.length]); edgeUse.set(key, (edgeUse.get(key) || 0) + 1); }); }
  const edgePts = (k1, k2) => {
    const [c0, c1] = k1 < k2 ? [k1, k2] : [k2, k1];
    const A = BOARD[c0], B = BOARD[c1]; const dx = B[0] - A[0], dy = B[1] - A[1]; const len = Math.hypot(dx, dy);
    const shared = edgeUse.get(ek(k1, k2)) > 1; const segs = Math.max(2, Math.round(len / 34)); const amp = shared ? 6 : 12; const seed = strHash(c0 + c1);
    const pts = [];
    for (let s = 1; s < segs; s++) {
      const t = s / segs; const off = (hash(seed + s * 7.13) - 0.5) * 2 * amp * Math.sin(Math.PI * t);
      pts.push([A[0] + dx * t - (dy / len) * off, A[1] + dy * t + (dx / len) * off]);
    }
    return k1 === c0 ? pts : pts.reverse();
  };
  const out = {};
  for (const land of LANDS) {
    const ks = land.keys.split(' '); const poly = [];
    ks.forEach((k, i) => { poly.push(BOARD[k]); poly.push(...edgePts(k, ks[(i + 1) % ks.length])); });
    out[land.id] = poly.map(([x, y]) => [wx(x), wz(y)]);
  }
  return out;
}

// One shared vertex-coloured material keeps draw state small; every prop is a merged geometry.
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _eu = new THREE.Euler(), _sv = new THREE.Vector3(), _pv = new THREE.Vector3();
function part(geo, color, x = 0, y = 0, z = 0, o = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  _eu.set(o.rx || 0, o.ry || 0, o.rz || 0); _q.setFromEuler(_eu); _sv.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1); _pv.set(x, y, z);
  g.applyMatrix4(_m4.compose(_pv, _q, _sv));
  const c = new THREE.Color(color); const n = g.attributes.position.count; const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
function merge(parts) { const g = mergeGeometries(parts); for (const p of parts) p.dispose(); return g; }

function soldierGeo(color) {
  const dark = new THREE.Color(color).multiplyScalar(0.62);
  return merge([
    part(new THREE.BoxGeometry(0.055, 0.15, 0.06), COL.leather, -0.034, 0.075, 0),
    part(new THREE.BoxGeometry(0.055, 0.15, 0.06), COL.leather, 0.034, 0.075, 0),
    part(new THREE.CylinderGeometry(0.068, 0.09, 0.17, 6), color, 0, 0.235, 0),
    part(new THREE.CylinderGeometry(0.093, 0.093, 0.03, 6), COL.belt, 0, 0.165, 0),
    part(new THREE.IcosahedronGeometry(0.058, 0), COL.skin, 0, 0.37, 0),
    part(new THREE.ConeGeometry(0.07, 0.1, 6), COL.steel, 0, 0.43, 0),
    part(new THREE.BoxGeometry(0.018, 0.06, 0.08), color, 0, 0.49, 0),
    part(new THREE.BoxGeometry(0.026, 0.15, 0.115), dark, -0.1, 0.24, 0.025),
    part(new THREE.CylinderGeometry(0.009, 0.009, 0.5, 4), COL.wood, 0.1, 0.27, 0.025),
    part(new THREE.ConeGeometry(0.022, 0.07, 4), COL.steel, 0.1, 0.55, 0.025),
  ]);
}
function grandeGeo(color) {
  const dark = new THREE.Color(color).multiplyScalar(0.55);
  const legs = [[0.12, 0.06], [0.12, -0.06], [-0.12, 0.06], [-0.12, -0.06]].map(([x, z]) => part(new THREE.BoxGeometry(0.045, 0.22, 0.045), COL.horse, x, 0.11, z));
  return merge([
    ...legs,
    part(new THREE.BoxGeometry(0.34, 0.14, 0.15), COL.horse, 0, 0.29, 0),
    part(new THREE.BoxGeometry(0.3, 0.1, 0.172), color, -0.01, 0.27, 0),
    part(new THREE.BoxGeometry(0.08, 0.18, 0.08), COL.horse, 0.18, 0.4, 0, { rz: -0.5 }),
    part(new THREE.BoxGeometry(0.15, 0.07, 0.07), COL.horse, 0.26, 0.47, 0, { rz: -0.35 }),
    part(new THREE.BoxGeometry(0.03, 0.13, 0.03), COL.mane, -0.19, 0.27, 0, { rz: 0.45 }),
    part(new THREE.BoxGeometry(0.07, 0.07, 0.21), dark, 0, 0.38, 0),
    part(new THREE.CylinderGeometry(0.058, 0.075, 0.17, 6), color, 0, 0.46, 0),
    part(new THREE.IcosahedronGeometry(0.052, 0), COL.skin, 0, 0.6, 0),
    part(new THREE.ConeGeometry(0.062, 0.08, 6), COL.gold, 0, 0.66, 0),
    part(new THREE.BoxGeometry(0.02, 0.11, 0.02), color, 0, 0.74, 0),
    part(new THREE.CylinderGeometry(0.01, 0.01, 0.62, 4), COL.wood, 0.07, 0.55, 0.075, { rz: -1.15 }),
    part(new THREE.BoxGeometry(0.1, 0.055, 0.006), color, 0.31, 0.66, 0.075),
  ]);
}
function kingGeo() {
  const spikes = Array.from({ length: 5 }, (_, i) => { const a = (i / 5) * Math.PI * 2; return part(new THREE.ConeGeometry(0.018, 0.05, 4), COL.gold, Math.cos(a) * 0.058, 0.55, Math.sin(a) * 0.058); });
  return merge([
    part(new THREE.CylinderGeometry(0.17, 0.19, 0.04, 10), '#b8862c', 0, 0.02, 0),
    part(new THREE.ConeGeometry(0.15, 0.4, 8), COL.gold, 0, 0.24, 0),
    part(new THREE.CylinderGeometry(0.1, 0.13, 0.08, 8), '#c9952e', 0, 0.34, 0),
    part(new THREE.IcosahedronGeometry(0.06, 0), '#f3d9a6', 0, 0.44, 0),
    part(new THREE.CylinderGeometry(0.066, 0.06, 0.05, 8), COL.gold, 0, 0.51, 0),
    ...spikes,
    part(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 4), COL.gold, 0.12, 0.3, 0.04),
    part(new THREE.IcosahedronGeometry(0.025, 0), '#d9334a', 0.12, 0.49, 0.04),
  ]);
}
// Towers and keep height grow with the region's first-place value, so a richer region reads as a bigger castle.
function castleGeo(v, keep = true) {
  const parts = [part(new THREE.CylinderGeometry(0.4, 0.45, 0.07, 9), COL.plinth, 0, 0.035, 0)];
  const towers = clamp(v - 2, 1, 6); const th = 0.2 + v * 0.025; const r = 0.28;
  if (keep) {
    const hk = 0.18 + v * 0.05;
    parts.push(part(new THREE.BoxGeometry(0.24, hk, 0.24), COL.stone, 0, 0.07 + hk / 2, 0));
    for (const [x, z] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) parts.push(part(new THREE.BoxGeometry(0.06, 0.05, 0.06), COL.stone, x, 0.07 + hk + 0.025, z));
    parts.push(part(new THREE.ConeGeometry(0.17, 0.2, 4), COL.roof, 0, 0.07 + hk + 0.12, 0, { ry: Math.PI / 4 }));
    if (v >= 6) {
      parts.push(part(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 4), COL.dark, 0, 0.07 + hk + 0.3, 0));
      parts.push(part(new THREE.BoxGeometry(0.12, 0.07, 0.008), v >= 7 ? COL.gold : COL.roof, 0.065, 0.07 + hk + 0.39, 0));
    }
  }
  const pos = Array.from({ length: towers }, (_, i) => { const a = Math.PI / 2 + (i / towers) * Math.PI * 2 + (towers === 2 ? Math.PI / 2 : 0); return [Math.cos(a) * r, Math.sin(a) * r]; });
  pos.forEach(([x, z]) => {
    parts.push(part(new THREE.CylinderGeometry(0.062, 0.072, th, 6), COL.stone, x, 0.07 + th / 2, z));
    parts.push(part(new THREE.ConeGeometry(0.088, 0.14, 6), COL.roof, x, 0.07 + th + 0.07, z));
  });
  if (towers >= 3) pos.forEach(([x, z], i) => {
    const [x2, z2] = pos[(i + 1) % towers]; const len = Math.hypot(x2 - x, z2 - z);
    parts.push(part(new THREE.BoxGeometry(len, 0.1, 0.045), COL.stone, (x + x2) / 2, 0.12, (z + z2) / 2, { ry: -Math.atan2(z2 - z, x2 - x) }));
  });
  return merge(parts);
}
function treeGeo() {
  return merge([
    part(new THREE.CylinderGeometry(0.022, 0.03, 0.09, 5), COL.wood, 0, 0.045, 0),
    part(new THREE.ConeGeometry(0.13, 0.28, 6), COL.leaf, 0, 0.21, 0),
    part(new THREE.ConeGeometry(0.095, 0.22, 6), COL.leaf2, 0, 0.32, 0),
  ]);
}
function campGeo(color) {
  const dark = new THREE.Color(color).multiplyScalar(0.5);
  return merge([
    part(new THREE.CylinderGeometry(0.85, 0.92, 0.04, 12), COL.earth, 0, 0.02, 0),
    part(new THREE.ConeGeometry(0.36, 0.5, 6), color, 0, 0.29, -0.3),
    part(new THREE.ConeGeometry(0.12, 0.3, 3), dark, 0, 0.17, -0.06),
    part(new THREE.CylinderGeometry(0.012, 0.012, 0.95, 4), COL.wood, 0.42, 0.5, -0.38),
    part(new THREE.BoxGeometry(0.3, 0.18, 0.01), color, 0.58, 0.85, -0.38),
    part(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 4), COL.wood, -0.45, 0.37, -0.3),
    part(new THREE.BoxGeometry(0.2, 0.12, 0.01), color, -0.35, 0.64, -0.3),
    part(new THREE.CylinderGeometry(0.09, 0.1, 0.05, 6), COL.rock, -0.42, 0.045, 0.25),
  ]);
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const STYLE = `
.egs-root{position:absolute;inset:0;overflow:hidden;touch-action:none;background:#16233a}
.egs-root canvas{display:block;width:100%;height:100%;outline:none;touch-action:none}
.egs-ov{position:absolute;inset:0;pointer-events:none;overflow:hidden;font-family:Inter,system-ui,sans-serif}
.egs-ov>*{position:absolute;left:0;top:0;will-change:transform}
.egs-lbl{text-align:center;white-space:nowrap;transition:opacity .2s}
.egs-lbl b{display:block;font:700 17px/1.05 "Cormorant Garamond",Georgia,serif;color:#fff;letter-spacing:.03em;text-shadow:0 1px 3px #000,0 0 8px rgba(0,0,0,.8)}
.egs-lbl span{display:inline-block;margin-top:2px;padding:0 8px;border-radius:9px;background:rgba(10,14,24,.72);border:1px solid rgba(240,200,120,.5);color:#ffe3a8;font:700 12px/17px Inter,system-ui,sans-serif}
.egs-lbl span.tile{background:#e8b44a;color:#2a1a05;border-color:#fff3d0}
.egs-lbl.foreign b{font-style:italic;font-weight:600;font-size:14px;color:rgba(235,230,215,.72)}
.egs-lbl.pick b{color:#ffe3a8}.egs-lbl.sel b{color:#ff9bb8}
.egs-off .egs-lbl{opacity:0}
.egs-cb{min-width:20px;height:20px;padding:0 5px;border-radius:10px;background:rgba(10,14,24,.86);border:2px solid var(--pc);color:#fff;font:700 11.5px/16px Inter,system-ui,sans-serif;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,.45)}
.egs-cb.cas{border-color:#f0c878;padding:0 7px}.egs-cb.cas i{font-style:normal;margin-left:5px;color:var(--pc)}
.egs-pop{font:700 30px/1 "Cormorant Garamond",Georgia,serif;color:var(--pc);text-shadow:0 0 10px rgba(0,0,0,.95),0 2px 0 #000;white-space:nowrap}
.egs-pop small{font-size:15px;margin-left:2px}
`;

export function createScene(container, { pack, players, viewerId, audio } = {}) {
  if (!document.getElementById('egs-style')) document.head.append(Object.assign(document.createElement('style'), { id: 'egs-style', textContent: STYLE }));
  // Parallel skirmishes would fire dozens of identical sounds in one instant, so repeats are spaced out.
  const lastSfx = {};
  const sfx = (name) => {
    const now = performance.now(); if (now - (lastSfx[name] ?? -1e9) < 110) return; lastSfx[name] = now;
    try { audio?.play?.(name); } catch { /* audio is cosmetic */ }
  };
  const pids = players.map((p) => p.id);
  const pcolor = Object.fromEntries(players.map((p) => [p.id, p.color]));
  const regionIds = pack.regions.map((r) => r.id);
  const nPaid = players.length === 3 ? 2 : 3;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const root = document.createElement('div'); root.className = 'egs-root';
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  container.append(root);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // The sun never moves, so the shadow map is redrawn only while pieces move, not while the camera orbits.
  renderer.shadowMap.autoUpdate = false;
  let shadowDirty = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  root.append(renderer.domElement);
  const canvas = renderer.domElement;
  const overlay = document.createElement('div'); overlay.className = 'egs-ov'; root.append(overlay);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.3, 260);
  const disposables = new Set();
  const keep = (x) => { disposables.add(x); return x; };

  // Sky dome and fog share the horizon colour so the sea melts into the sky.
  const FOG = new THREE.Color('#3d5a78');
  scene.fog = new THREE.Fog(FOG, 42, 120);
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(170, 32, 16)), keep(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { cTop: { value: new THREE.Color('#0f1b2f') }, cMid: { value: new THREE.Color('#2d4a6c') }, cGlow: { value: new THREE.Color('#d9a271') }, cLow: { value: FOG } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 cTop,cMid,cGlow,cLow; varying vec3 vP; void main(){ float h=vP.y; vec3 c=mix(cLow,cGlow,smoothstep(-0.02,0.06,h)); c=mix(c,cMid,smoothstep(0.06,0.28,h)); c=mix(c,cTop,smoothstep(0.28,0.85,h)); gl_FragColor=vec4(c,1.0);\n#include <colorspace_fragment>\n}',
  })));
  sky.renderOrder = -1; scene.add(sky);

  scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x5a4630, 1.25));
  const sun = new THREE.DirectionalLight(0xffe0b0, 2.6);
  sun.position.set(-8, 17, 9); sun.target.position.set(1, 0, 0); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 12, bottom: -12, near: 2, far: 50 });
  scene.add(sun, sun.target);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = keep(pmrem.fromScene(new RoomEnvironment(), 0.04).texture); pmrem.dispose();
  const vcMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.72, metalness: 0.05 }));
  const goldMat = keep(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.32, metalness: 0.75, envMap: envTex, envMapIntensity: 1.3, emissive: 0x2a1c04 }));

  // Sea: waves are displaced in the vertex shader so idle frames cost nothing on the CPU.
  const seaTime = { value: 0 };
  const seaGeo = keep(new THREE.PlaneGeometry(240, 240, 150, 150)); seaGeo.rotateX(-Math.PI / 2);
  const seaMat = keep(new THREE.MeshStandardMaterial({ color: 0x1a5f7a, flatShading: true, roughness: 0.38, metalness: 0.12 }));
  seaMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = seaTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += sin(position.x*0.9+uTime*1.1)*0.035 + cos(position.z*0.75+uTime*0.85)*0.035 + sin((position.x+position.z)*1.7+uTime*1.6)*0.012;');
  };
  const sea = new THREE.Mesh(seaGeo, seaMat); sea.position.set(1, 0, 0); sea.receiveShadow = true; scene.add(sea);

  // Lands.
  const POLY = buildPolygons();
  const land = {};
  const pickMeshes = [];
  const shapeOf = (poly) => { const s = new THREE.Shape(); poly.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z))); s.closePath(); return s; };
  const sandMat = keep(new THREE.MeshStandardMaterial({ color: COL.sand, flatShading: true, roughness: 0.95 }));
  const shallowMat = keep(new THREE.MeshStandardMaterial({ color: COL.shallow, flatShading: true, roughness: 0.5 }));
  for (const L of LANDS) {
    const poly = POLY[L.id]; const shape = shapeOf(poly);
    const geo = keep(new THREE.ExtrudeGeometry(shape, { depth: L.h, bevelEnabled: true, bevelThickness: SLAB_BEVEL, bevelSize: SLAB_BEVEL, bevelSegments: 1 })); geo.rotateX(-Math.PI / 2);
    const top = keep(new THREE.MeshStandardMaterial({ color: L.color, flatShading: true, roughness: 0.88 }));
    const side = keep(new THREE.MeshStandardMaterial({ color: new THREE.Color(L.color).multiplyScalar(0.5), flatShading: true, roughness: 0.95 }));
    const mesh = new THREE.Mesh(geo, [top, side]); mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData.pick = L.foreign ? null : L.id; scene.add(mesh);
    const sandGeo = keep(new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.16, bevelSegments: 1 })); sandGeo.rotateX(-Math.PI / 2);
    const sand = new THREE.Mesh(sandGeo, sandMat); sand.position.y = 0.02; sand.receiveShadow = true; scene.add(sand);
    const shGeo = keep(new THREE.ExtrudeGeometry(shape, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.55, bevelSegments: 1 })); shGeo.rotateX(-Math.PI / 2);
    const shallow = new THREE.Mesh(shGeo, shallowMat); shallow.position.y = 0.0; shallow.receiveShadow = true; scene.add(shallow);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of poly) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
    land[L.id] = { ...L, poly, mesh, top, side, topY: L.h + SLAB_BEVEL, bbox: [minX, maxX, minZ, maxZ] };
    if (!L.foreign) pickMeshes.push(mesh);
  }
  for (const id of regionIds) if (!land[id]) throw new Error(`scene.js has no geometry for region ${id}`);

  // Castillo island, causeway and the Baleares camp island.
  const CP = { x: wx(CASTILLO_BOARD[0]), z: wz(CASTILLO_BOARD[1]) };
  const ISLAND_R = 1.3, ISLAND_TOP = 0.36;
  const landPt = (() => {
    let best = null;
    for (const id of ['valencia', 'granada']) {
      const poly = land[id].poly;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length]; const dx = b[0] - a[0], dz = b[1] - a[1]; const L2 = dx * dx + dz * dz;
        const t = clamp(((CP.x - a[0]) * dx + (CP.z - a[1]) * dz) / L2, 0, 1); const x = a[0] + dx * t, z = a[1] + dz * t; const d = Math.hypot(CP.x - x, CP.z - z);
        if (!best || d < best.d) best = { x, z, d, id };
      }
    }
    const ux = (best.x - CP.x) / best.d, uz = (best.z - CP.z) / best.d;
    return { x: best.x + ux * 0.35, z: best.z + uz * 0.35, ux, uz, id: best.id };
  })();
  const GATE = { x: CP.x + landPt.ux * 0.72, z: CP.z + landPt.uz * 0.72 };
  const ISLAND_EDGE = { x: CP.x + landPt.ux * (ISLAND_R - 0.1), z: CP.z + landPt.uz * (ISLAND_R - 0.1) };
  const castilloGroup = new THREE.Group(); castilloGroup.position.set(CP.x, 0, CP.z); scene.add(castilloGroup);
  {
    const rocks = [part(new THREE.CylinderGeometry(ISLAND_R, ISLAND_R + 0.35, 0.56, 11), COL.rock, 0, ISLAND_TOP - 0.28, 0)];
    for (let i = 0; i < 9; i++) { const a = i * 2.1 + 0.4; const r = ISLAND_R + 0.15 + hash(i) * 0.25; rocks.push(part(new THREE.DodecahedronGeometry(0.16 + hash(i + 9) * 0.14, 0), '#7a7262', Math.cos(a) * r, 0.08, Math.sin(a) * r)); }
    rocks.push(part(new THREE.CylinderGeometry(ISLAND_R - 0.05, ISLAND_R, 0.03, 11), '#a7a07a', 0, ISLAND_TOP, 0));
    const island = new THREE.Mesh(keep(merge(rocks)), vcMat); island.receiveShadow = true; island.castShadow = true; island.userData.pick = 'castillo'; castilloGroup.add(island); pickMeshes.push(island);
    const len = Math.hypot(landPt.x - ISLAND_EDGE.x, landPt.z - ISLAND_EDGE.z);
    const cw = new THREE.Mesh(keep(merge([
      part(new THREE.BoxGeometry(len + 0.3, 0.06, 0.34), '#8a6a45', 0, 0, 0),
      ...[-0.4, 0, 0.4].map((f) => part(new THREE.BoxGeometry(0.06, 0.3, 0.38), '#5b432b', f * len, -0.12, 0)),
    ])), vcMat);
    cw.position.set((landPt.x + ISLAND_EDGE.x) / 2, 0.2, (landPt.z + ISLAND_EDGE.z) / 2); cw.rotation.y = -Math.atan2(landPt.z - ISLAND_EDGE.z, landPt.x - ISLAND_EDGE.x);
    cw.castShadow = true; cw.receiveShadow = true; scene.add(cw);
  }
  const ISLETS = CAMP_BOARD.slice(0, pids.length).map(([bx, by]) => ({ x: wx(bx), z: wz(by) }));
  {
    const isleGeo = keep(merge([
      part(new THREE.CylinderGeometry(1.05, 1.3, 0.34, 9), COL.sand, 0, 0.04, 0),
      part(new THREE.CylinderGeometry(0.9, 1.0, 0.06, 9), '#8f9a62', 0, 0.22, 0),
    ]));
    for (const p of ISLETS) { const isle = new THREE.Mesh(isleGeo, vcMat); isle.position.set(p.x, 0, p.z); isle.rotation.y = p.x; isle.receiveShadow = true; isle.castShadow = true; scene.add(isle); }
  }

  const groundAt = (x, z) => {
    for (const L of Object.values(land)) { const [a, b, c, d] = L.bbox; if (x >= a && x <= b && z >= c && z <= d && inPoly(x, z, L.poly)) return L.topY; }
    if (Math.hypot(x - CP.x, z - CP.z) < ISLAND_R) return ISLAND_TOP + 0.02;
    if (ISLETS.some((p) => Math.hypot(x - p.x, z - p.z) < 0.95)) return 0.25;
    if (segDist(x, z, ISLAND_EDGE.x, ISLAND_EDGE.z, landPt.x, landPt.z) < 0.2) return 0.23;
    return WATER_Y;
  };

  // Slots: each region gets one castle spot, one cluster spot per seat, a King spot and a tile spot.
  const slots = {};
  for (const id of regionIds) {
    const L = land[id]; const [minX, maxX, minZ, maxZ] = L.bbox; const cand = [];
    let cx = 0, cz = 0; for (const [x, z] of L.poly) { cx += x; cz += z; } cx /= L.poly.length; cz /= L.poly.length;
    for (let x = minX; x <= maxX; x += 0.1) for (let z = minZ; z <= maxZ; z += 0.1) if (inPoly(x, z, L.poly)) cand.push({ x, z, e: edgeDist(x, z, L.poly) });
    const castle = cand.reduce((b, c) => (c.e - 0.18 * Math.hypot(c.x - cx, c.z - cz) - 0.12 * (c.z - cz) > b.e - 0.18 * Math.hypot(b.x - cx, b.z - cz) - 0.12 * (b.z - cz) ? c : b));
    const chosen = [castle];
    const pickSpots = (count, score, minEdge, minSep) => {
      const out = [];
      for (let relax = 1; out.length < count && relax > 0.3; relax -= 0.12) {
        const pool = cand.filter((c) => c.e >= minEdge * relax && chosen.concat(out).every((s) => Math.hypot(s.x - c.x, s.z - c.z) >= (s === castle ? 0.85 : minSep) * relax)).sort((a, b) => score(a) - score(b));
        for (const c of pool) { if (out.length >= count) break; if (chosen.concat(out).every((s) => Math.hypot(s.x - c.x, s.z - c.z) >= (s === castle ? 0.85 : minSep) * relax)) out.push(c); }
      }
      chosen.push(...out); return out;
    };
    const clusters = pickSpots(pids.length, (c) => Math.abs(Math.hypot(c.x - castle.x, c.z - castle.z) - 1.0) + 0.5 * Math.max(0, castle.z - c.z) - 0.05 * c.e, 0.33, 0.74);
    const [kingSpot] = pickSpots(1, (c) => Math.abs(Math.hypot(c.x - castle.x, c.z - castle.z) - 0.62) + 0.2 * (c.x - castle.x), 0.25, 0.5);
    const [tileSpot] = pickSpots(1, (c) => Math.abs(Math.hypot(c.x - castle.x, c.z - castle.z) - 0.6) - 0.2 * (c.x - castle.x), 0.22, 0.42);
    while (clusters.length < pids.length) clusters.push({ x: castle.x + (clusters.length - 1) * 0.5, z: castle.z + 0.8 });
    slots[id] = { castle, clusters, king: kingSpot || { x: castle.x - 0.6, z: castle.z }, tile: tileSpot || { x: castle.x + 0.6, z: castle.z }, y: L.topY };
  }
  const seatOf = Object.fromEntries(pids.map((p, i) => [p, i]));
  const order = [viewerId, ...pids.filter((p) => p !== viewerId)].filter((p) => pids.includes(p));
  const camps = {};
  order.forEach((pid, i) => {
    const [bx, by] = CAMP_BOARD[i]; const x = wx(bx), z = wz(by);
    const mesh = new THREE.Mesh(keep(campGeo(pcolor[pid])), vcMat); const y = groundAt(x, z); mesh.position.set(x, y, z);
    mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
    camps[pid] = { x, z, y, court: { x, z: z + 0.25 }, tent: { x, z: z - 0.3 } };
  });

  // Decorations: trees avoid every slot, mountains line the Pyrenees.
  {
    const spots = []; let seed = 17; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const L of Object.values(land)) {
      const sl = slots[L.id]; const [minX, maxX, minZ, maxZ] = L.bbox; const want = L.foreign ? 9 : 11; let n = 0;
      for (let g = 0; g < 600 && n < want; g++) {
        const x = minX + rnd() * (maxX - minX), z = minZ + rnd() * (maxZ - minZ);
        if (!inPoly(x, z, L.poly) || edgeDist(x, z, L.poly) < 0.14) continue;
        if (sl && (Math.hypot(x - sl.castle.x, z - sl.castle.z) < 0.62 || sl.clusters.some((s) => Math.hypot(x - s.x, z - s.z) < 0.5) || Math.hypot(x - sl.king.x, z - sl.king.z) < 0.34 || Math.hypot(x - sl.tile.x, z - sl.tile.z) < 0.4)) continue;
        if (Object.values(camps).some((c) => Math.hypot(x - c.x, z - c.z) < 1.0)) continue;
        if (L.id === 'france' && PYRENEES.some(([px, py]) => Math.hypot(x - wx(px), z - wz(py)) < 0.6)) continue;
        spots.push({ x, z, y: L.topY, s: 0.75 + rnd() * 0.6, c: 0.8 + rnd() * 0.35 }); n++;
      }
    }
    const trees = new THREE.InstancedMesh(keep(treeGeo()), vcMat, spots.length); const dm = new THREE.Object3D(); const tc = new THREE.Color();
    spots.forEach((t, i) => { dm.position.set(t.x, t.y, t.z); dm.scale.setScalar(t.s); dm.rotation.y = t.c * 9; dm.updateMatrix(); trees.setMatrixAt(i, dm.matrix); trees.setColorAt(i, tc.setScalar(t.c)); });
    trees.castShadow = true; trees.receiveShadow = true; scene.add(trees);
    const mtnGeo = keep(merge([part(new THREE.ConeGeometry(0.62, 1.1, 6), '#9a8f7c', 0, 0.55, 0), part(new THREE.ConeGeometry(0.25, 0.44, 6), COL.snow, 0, 0.885, 0)]));
    const mtn = new THREE.InstancedMesh(mtnGeo, vcMat, PYRENEES.length);
    PYRENEES.forEach(([px, py], i) => { const s = 0.75 + hash(i + 3) * 0.55; dm.position.set(wx(px), land.france.topY - 0.02, wz(py)); dm.scale.set(s, s * (0.85 + hash(i) * 0.4), s); dm.rotation.y = i; dm.updateMatrix(); mtn.setMatrixAt(i, dm.matrix); });
    mtn.castShadow = true; mtn.receiveShadow = true; scene.add(mtn);
  }

  // Castles, rebuilt when a region's first-place value changes.
  const castles = {};
  const castleAt = (loc) => (loc === 'castillo' ? { x: CP.x, z: CP.z, y: ISLAND_TOP } : { x: slots[loc].castle.x, z: slots[loc].castle.z, y: slots[loc].y });
  const castleScale = (loc, v) => (loc === 'castillo' ? 2.15 : 0.95 + (v - 4) * 0.12);
  function makeCastle(loc, v) {
    const mesh = new THREE.Mesh(castleGeo(v, loc !== 'castillo'), vcMat); const p = castleAt(loc);
    mesh.position.set(p.x, p.y, p.z); mesh.scale.setScalar(castleScale(loc, v)); mesh.castShadow = true; mesh.receiveShadow = true;
    if (loc === 'castillo') { mesh.rotation.y = -Math.atan2(landPt.uz, landPt.ux) + Math.PI / 6; mesh.userData.pick = 'castillo'; pickMeshes.push(mesh); }
    else mesh.rotation.y = hash(strHash(loc)) * 0.6 - 0.3;
    scene.add(mesh); return mesh;
  }
  function setCastle(loc, v) { const old = castles[loc]; if (old) { removePick(old.mesh); scene.remove(old.mesh); old.mesh.geometry.dispose(); } castles[loc] = { v, mesh: makeCastle(loc, v) }; shadowDirty = true; }
  const removePick = (m) => { const i = pickMeshes.indexOf(m); if (i >= 0) pickMeshes.splice(i, 1); };
  const tower = new THREE.Group(); tower.position.set(CP.x, ISLAND_TOP, CP.z); tower.rotation.y = -Math.atan2(landPt.uz, landPt.ux) + Math.PI / 2; scene.add(tower);
  const TOWER_TOP = ISLAND_TOP + 2.25;
  {
    const crenels = Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return part(new THREE.BoxGeometry(0.15, 0.16, 0.12), COL.stone, Math.cos(a) * 0.6, 2.24, Math.sin(a) * 0.6, { ry: -a }); });
    const body = new THREE.Mesh(keep(merge([
      part(new THREE.CylinderGeometry(0.56, 0.66, 2.1, 12), COL.stone, 0, 1.05, 0),
      part(new THREE.CylinderGeometry(0.66, 0.6, 0.12, 12), '#cfc3a5', 0, 2.1, 0),
      part(new THREE.CylinderGeometry(0.48, 0.48, 0.03, 12), '#1d1712', 0, 2.17, 0),
      ...crenels,
      part(new THREE.BoxGeometry(0.4, 0.55, 0.1), '#2a2018', 0, 0.28, 0.62),
      part(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 10, 1, false, 0, Math.PI), '#2a2018', 0, 0.55, 0.62, { rx: Math.PI / 2, rz: Math.PI / 2 }),
      part(new THREE.BoxGeometry(0.08, 0.1, 0.06), '#1d1712', 0.3, 1.5, 0.52),
      part(new THREE.BoxGeometry(0.08, 0.1, 0.06), '#1d1712', -0.25, 1.1, 0.55),
    ])), vcMat);
    body.castShadow = true; body.receiveShadow = true; body.userData.pick = 'castillo'; tower.add(body); pickMeshes.push(body);
  }
  const door = new THREE.Mesh(keep(new THREE.BoxGeometry(0.36, 0.5, 0.05)), keep(new THREE.MeshStandardMaterial({ color: '#7a5532', flatShading: true, roughness: 0.8 })));
  door.position.set(0, 0.26, 0.68); door.castShadow = true; tower.add(door);
  const flag = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.55, 0.32, 4, 1)), keep(new THREE.MeshStandardMaterial({ color: '#f0c050', side: THREE.DoubleSide, roughness: 0.6 })));
  flag.position.set(0.3, 2.75, 0); tower.add(flag);
  const pole = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.02, 0.02, 0.85, 5)), keep(new THREE.MeshStandardMaterial({ color: 0x3a3028 })));
  pole.position.set(0, 2.6, 0); tower.add(pole);

  for (const id of regionIds) setCastle(id, pack.regions.find((r) => r.id === id).scores[0]);
  setCastle('castillo', pack.castilloScores[0]);

  // Pick rims: an additive ribbon standing on each slab's top edge.
  const rims = {};
  function rimGeo(poly, y, height) {
    const pos = [], col = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      pos.push(a[0], y, a[1], b[0], y, b[1], b[0], y + height, b[1], a[0], y, a[1], b[0], y + height, b[1], a[0], y + height, a[1]);
      col.push(1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
  }
  const rimMat = (c) => keep(new THREE.MeshBasicMaterial({ color: c, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  for (const id of regionIds) {
    const m = new THREE.Mesh(keep(rimGeo(land[id].poly, land[id].topY + 0.004, 0.34)), rimMat(0xffc860)); m.visible = false; m.renderOrder = 2; scene.add(m); rims[id] = m;
  }
  {
    const ring = Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return [CP.x + Math.cos(a) * (ISLAND_R + 0.02), CP.z + Math.sin(a) * (ISLAND_R + 0.02)]; });
    const m = new THREE.Mesh(keep(rimGeo(ring, ISLAND_TOP, 0.5)), rimMat(0xffc860)); m.visible = false; m.renderOrder = 2; scene.add(m); rims.castillo = m;
  }

  // Figures.
  const sGeo = Object.fromEntries(pids.map((p) => [p, keep(soldierGeo(pcolor[p]))]));
  const gGeo = Object.fromEntries(pids.map((p) => [p, keep(grandeGeo(pcolor[p]))]));
  const newSoldier = (pid) => { const m = new THREE.Mesh(sGeo[pid], vcMat); m.castShadow = true; return m; };
  const king = new THREE.Group(); { const k = new THREE.Mesh(keep(kingGeo()), goldMat); k.castShadow = true; k.scale.setScalar(1.8); king.add(k); } king.visible = false; scene.add(king);
  const kingHalo = new THREE.Mesh(keep(new THREE.RingGeometry(0.2, 0.34, 24)), keep(new THREE.MeshBasicMaterial({ color: 0xffd86a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })));
  kingHalo.rotation.x = -Math.PI / 2; kingHalo.position.y = 0.012; king.add(kingHalo);
  const grandes = Object.fromEntries(pids.map((p) => { const m = new THREE.Mesh(gGeo[p], vcMat); m.castShadow = true; m.scale.setScalar(1.3); m.visible = false; scene.add(m); return [p, m]; }));

  const FORMATION = [[0, 0], [-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1], [0, 2], [-1, 2], [1, 2]].map(([c, r], i) => [c * 0.17 + (hash(i * 3.1) - 0.5) * 0.035, r * 0.16 - 0.06 + (hash(i * 5.7) - 0.5) * 0.03]);
  const clusterBase = (loc, pid) => {
    if (loc === 'court') { const c = camps[pid]; return { x: c.court.x, z: c.court.z, y: c.y + 0.04 }; }
    if (loc === 'province') { const c = camps[pid]; return { x: c.tent.x, z: c.tent.z, y: c.y + 0.04 }; }
    if (loc === 'castillo') return { x: CP.x, z: CP.z, y: TOWER_TOP };
    const s = slots[loc].clusters[seatOf[pid]]; return { x: s.x, z: s.z, y: slots[loc].y };
  };
  const clusters = {};
  const ckey = (loc, pid) => `${loc}|${pid}`;
  function makeCluster(loc, pid) {
    const base = clusterBase(loc, pid); const group = new THREE.Group(); group.position.set(base.x, base.y, base.z); scene.add(group);
    const badge = document.createElement('div'); badge.className = 'egs-cb'; badge.style.setProperty('--pc', pcolor[pid]); badge.style.display = 'none'; overlay.append(badge);
    return { loc, pid, base, group, meshes: [], count: 0, badge, hidden: loc === 'castillo' };
  }
  for (const loc of [...regionIds, 'castillo', 'court']) for (const pid of pids) clusters[ckey(loc, pid)] = makeCluster(loc, pid);
  const cluster = (loc, pid) => clusters[ckey(loc, pid)] || null;
  function setCount(cl, n, pop = false) {
    if (!cl) return;
    cl.count = Math.max(0, n);
    const want = cl.hidden ? 0 : Math.min(cl.count, MAX_SHOWN);
    while (cl.meshes.length > want) { const m = cl.meshes.pop(); cl.group.remove(m); }
    while (cl.meshes.length < want) {
      const m = newSoldier(cl.pid); const [fx, fz] = FORMATION[cl.meshes.length]; m.position.set(fx, 0, fz); m.rotation.y = (hash(cl.meshes.length + seatOf[cl.pid]) - 0.5) * 0.5;
      cl.group.add(m); cl.meshes.push(m);
      if (pop) { m.scale.setScalar(0.01); tween(0.35, (u) => m.scale.setScalar(Math.max(0.01, u)), easeBack); }
    }
    cl.badge.textContent = cl.count; cl.badge.style.display = cl.count > 0 && !cl.hidden ? '' : 'none';
    if (pop && cl.count > 0) bump(cl.group);
    kickShadow();
  }
  const addCount = (loc, pid, d, pop) => { const cl = cluster(loc, pid); if (cl) setCount(cl, cl.count + d, pop); };
  const casBadge = document.createElement('div'); casBadge.className = 'egs-cb cas'; casBadge.style.setProperty('--pc', pcolor[viewerId] || '#fff'); casBadge.style.display = 'none'; overlay.append(casBadge);
  function updateCasBadge() {
    const total = pids.reduce((n, p) => n + (cluster('castillo', p)?.count || 0), 0); const mine = cluster('castillo', viewerId)?.count || 0;
    casBadge.style.display = total > 0 ? '' : 'none';
    casBadge.innerHTML = `${total}${pids.includes(viewerId) ? `<i>you ${mine}</i>` : ''}`;
  }

  // Scoring tiles.
  const tileMeshes = {};
  const tileSpot = (loc) => (loc === 'castillo' ? { x: CP.x - landPt.uz * 1.0, z: CP.z + landPt.ux * 1.0, y: ISLAND_TOP + 0.04 } : { ...slots[loc].tile, y: slots[loc].y + 0.04 });
  function makeTile(t) {
    const txt = t.scores.filter((v, i) => v || i === 0).slice(0, nPaid).join('·');
    const tex = keep(canvasTex(128, 128, (x) => { x.fillStyle = '#e8b44a'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#7a5428'; x.lineWidth = 8; x.beginPath(); x.arc(64, 64, 54, 0, 7); x.stroke(); x.fillStyle = '#3a2508'; x.font = '700 44px Georgia,serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, 64, 68); }));
    const rim = keep(new THREE.MeshStandardMaterial({ color: 0xc78a2b, metalness: 0.6, roughness: 0.4, envMap: envTex }));
    const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 20)), [rim, keep(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 })), rim]);
    m.castShadow = true; m.visible = false; m.userData.tile = true; scene.add(m); return m;
  }

  // Labels.
  const labels = {};
  const labelAnchor = {};
  for (const id of [...regionIds, 'castillo']) {
    const d = document.createElement('div'); d.className = 'egs-lbl';
    const name = id === 'castillo' ? 'Castillo' : pack.regions.find((r) => r.id === id).name;
    d.innerHTML = '<b></b><span></span>'; d.querySelector('b').textContent = name; overlay.append(d); labels[id] = d;
    labelAnchor[id] = id === 'castillo' ? { x: CP.x, y: TOWER_TOP + 1.05, z: CP.z } : { x: slots[id].castle.x, y: slots[id].y + 1.2, z: slots[id].castle.z - 0.25 };
  }
  for (const L of LANDS.filter((l) => l.foreign)) {
    const d = document.createElement('div'); d.className = 'egs-lbl foreign'; d.innerHTML = '<b></b>'; d.querySelector('b').textContent = L.foreign; overlay.append(d); labels[L.id] = d;
    const [a, b, c, e] = land[L.id].bbox; labelAnchor[L.id] = L.id === 'france' ? { x: (a + b) / 2 - 1.5, y: 0.5, z: c + 0.55 } : { x: (a + b) / 2 - 0.3, y: 0.5, z: (c + e) / 2 + 0.9 };
  }
  const valuesFor = (view, loc) => view.tiles?.find((t) => t.location === loc)?.scores ?? (loc === 'castillo' ? pack.castilloScores : view.regions.find((r) => r.id === loc).scores);
  function setLabelValues(view) {
    for (const id of [...regionIds, 'castillo']) {
      const v = valuesFor(view, id); const tile = view.tiles?.some((t) => t.location === id);
      const sp = labels[id].querySelector('span'); sp.textContent = v.slice(0, nPaid).join(' · '); sp.classList.toggle('tile', !!tile);
    }
  }
  setLabelValues({ regions: pack.regions, tiles: [] });

  // Camera and controls.
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.09; controls.screenSpacePanning = false;
  controls.minDistance = 3.2; controls.maxPolarAngle = 1.28; controls.minPolarAngle = 0.08; controls.zoomSpeed = 1.1; controls.panSpeed = 1.1;
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
  const HOME = { target: new THREE.Vector3(0.9, 0, 0.35), polar: 0.74, azimuth: 0, dist: 20 };
  const bounds = { min: new THREE.Vector3(-8.5, 0, -8), max: new THREE.Vector3(11, 0, 7.5) };
  let atHome = true;
  function fitHome() {
    const a = camera.aspect; const v = THREE.MathUtils.degToRad(camera.fov) / 2; const h = Math.atan(Math.tan(v) * a);
    const dw = 10 / Math.tan(h) + 2.0, dd = (16.6 * Math.cos(HOME.polar) * 0.5 + 1.4) / Math.tan(v) + 4.5;
    HOME.dist = Math.max(dw, dd); controls.maxDistance = HOME.dist * 1.3;
  }
  const sph = new THREE.Spherical();
  function placeCamera(target, polar, az, dist) { sph.set(dist, polar, az); camera.position.setFromSpherical(sph).add(target); controls.target.copy(target); camera.lookAt(target); }
  let camTween = null;
  function flyCamera(target, dist, polar, az, dur = 0.8) {
    const off = camera.position.clone().sub(controls.target); const s0 = new THREE.Spherical().setFromVector3(off);
    const t0 = controls.target.clone(); let a0 = s0.theta; const a1 = az ?? a0; while (a0 - a1 > Math.PI) a0 -= Math.PI * 2; while (a1 - a0 > Math.PI) a0 += Math.PI * 2;
    const p1 = polar ?? s0.phi; const token = {}; camTween = token;
    return tween(reduced ? 0.01 : dur, (u) => {
      if (camTween !== token) return;
      const t = t0.clone().lerp(target, u); placeCamera(t, lerp(s0.phi, p1, u), lerp(a0, a1, u), lerp(s0.radius, dist, u));
    }, easeInOut, true).then(() => { if (camTween === token) camTween = null; });
  }
  controls.addEventListener('start', () => { camTween = null; atHome = false; interacting = true; kick(); });
  controls.addEventListener('end', () => { interacting = false; kick(); });
  controls.addEventListener('change', () => {
    const before = controls.target.clone(); controls.target.clamp(bounds.min, bounds.max); controls.target.y = 0;
    camera.position.add(controls.target.clone().sub(before)); kick();
  });

  // Tweens. Gameplay tweens follow the backlog-driven timeScale; camera tweens run in real time.
  const tweens = new Set();
  let instant = false;
  function tween(dur, update, ease = easeInOut, real = false) {
    return new Promise((res) => {
      if ((instant && !real) || dur <= 0 || disposed) { update(1); res(); return; }
      tweens.add({ t: 0, dur, update, ease, res, real }); kick();
    });
  }
  const wait = (s) => tween(s, () => {}, linear);
  function finishAllTweens() { for (const tw of [...tweens]) { tweens.delete(tw); try { tw.update(1); } catch { /* finishing */ } tw.res(); } }
  function bump(obj) { const s0 = obj.scale.x || 1; tween(0.32, (u) => obj.scale.setScalar(s0 * (1 + Math.sin(u * Math.PI) * 0.22)), linear); }

  // Floating effects (sword flashes, dust, disc reveals), all tweened and removed when done.
  const flashTex = keep(canvasTex(64, 64, (x) => {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.25, 'rgba(255,230,150,.9)'); g.addColorStop(1, 'rgba(255,200,80,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 3; x.beginPath(); x.moveTo(6, 32); x.lineTo(58, 32); x.moveTo(32, 6); x.lineTo(32, 58); x.moveTo(14, 14); x.lineTo(50, 50); x.moveTo(50, 14); x.lineTo(14, 50); x.stroke();
  }));
  const dustGeo = keep(new THREE.IcosahedronGeometry(0.1, 0));
  const coinGeo = keep(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 10));
  const discGeo = keep(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 16));
  function fxFlash(x, y, z, size = 0.55) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    m.position.set(x, y, z); m.scale.setScalar(0.01); scene.add(m);
    return tween(0.28, (u) => { m.scale.setScalar(Math.max(0.01, Math.sin(u * Math.PI) * size)); m.material.rotation = u * 2; }, linear).then(() => { scene.remove(m); m.material.dispose(); });
  }
  function fxDust(x, y, z, n = 5, spread = 0.35) {
    return Promise.all(Array.from({ length: n }, (_, i) => {
      const mat = new THREE.MeshStandardMaterial({ color: 0xd8c7a4, flatShading: true, transparent: true, opacity: 0.85, depthWrite: false, roughness: 1 });
      const m = new THREE.Mesh(dustGeo, mat); const a = Math.random() * 6.28, r = Math.random() * spread; m.position.set(x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r); scene.add(m);
      const s = 0.6 + Math.random() * 0.8;
      return wait(i * 0.05).then(() => tween(0.7, (u) => { m.scale.setScalar(s * (0.4 + u * 1.4)); m.position.y = y + 0.05 + u * 0.25; mat.opacity = 0.85 * (1 - u); }, easeOut)).then(() => { scene.remove(m); mat.dispose(); });
    }));
  }
  function fxCoins(x, y, z, n = 10) {
    return Promise.all(Array.from({ length: n }, (_, i) => {
      const m = new THREE.Mesh(coinGeo, goldMat); m.castShadow = true; scene.add(m);
      const a = (i / n) * Math.PI * 2, sp = 0.9 + (i % 3) * 0.4, vy = 3.4 + (i % 4) * 0.5;
      return tween(1.0, (u) => { const t = u * 1.0; m.position.set(x + Math.cos(a) * sp * t, Math.max(y, y + 0.2 + vy * t - 6 * t * t), z + Math.sin(a) * sp * t); m.rotation.x = u * 12; m.rotation.z = u * 7; m.scale.setScalar(u > 0.85 ? (1 - u) / 0.15 : 1); }, linear).then(() => scene.remove(m));
    }));
  }
  function fxRing(x, y, z, color = 0xf0c878, size = 1.6, life = 0.8) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    const m = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.33, 40), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.03, z); scene.add(m);
    return tween(life, (u) => { m.scale.setScalar(1 + u * size * 4); mat.opacity = 1 - u; }, easeOut).then(() => { scene.remove(m); m.geometry.dispose(); mat.dispose(); });
  }
  const pops = new Set();
  function fxPop(x, y, z, pid, pts, delay = 0) {
    return wait(delay).then(() => {
      const d = document.createElement('div'); d.className = 'egs-pop'; d.style.setProperty('--pc', pcolor[pid]); d.textContent = `+${pts}`; overlay.append(d);
      const p = { d, x, y, z, dy: 0, op: 0 }; pops.add(p); sfx('coin');
      return tween(1.5, (u) => { p.dy = -easeOut(Math.min(1, u * 1.6)) * 46; p.op = u < 0.12 ? u / 0.12 : u > 0.7 ? (1 - u) / 0.3 : 1; }, linear).then(() => { pops.delete(p); d.remove(); });
    });
  }

  // Walking: soldiers follow a polyline on the ground, bobbing, and face the way they go.
  function walk(mesh, pts, speed = 3.2, { fadeIn = false, fadeOut = false } = {}) {
    const lens = []; let L = 0; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); lens.push(l); L += l; }
    const dur = clamp(L / speed, 0.5, 2.8); const ph0 = Math.random() * 3;
    return tween(dur, (u) => {
      let s = u * L, i = 0; while (i < lens.length - 1 && s > lens[i]) { s -= lens[i]; i++; }
      const a = pts[i], b = pts[i + 1] || a; const f = lens[i] ? clamp(s / lens[i], 0, 1) : 1; const x = lerp(a.x, b.x, f), z = lerp(a.z, b.z, f);
      const ph = ph0 + u * L * 10; mesh.position.set(x, groundAt(x, z) + Math.abs(Math.sin(ph)) * 0.05, z);
      if (b !== a) mesh.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); mesh.rotation.z = Math.sin(ph) * 0.12;
      const sc = (fadeIn ? clamp(u * 6, 0.01, 1) : 1) * (fadeOut ? clamp((1 - u) * 6, 0.01, 1) : 1); mesh.scale.setScalar(sc);
    }, linear);
  }
  function arc(obj, from, to, height, dur, spin = 0) {
    const r0 = obj.rotation.y;
    return tween(dur, (u) => { obj.position.set(lerp(from.x, to.x, u), lerp(from.y, to.y, u) + 4 * height * u * (1 - u), lerp(from.z, to.z, u)); if (spin) obj.rotation.y = r0 + spin * u; }, easeInOut);
  }
  const jitter = (p, i) => ({ x: p.x + (hash(i * 1.7) - 0.5) * 0.3, z: p.z + (hash(i * 2.3) - 0.5) * 0.3 });

  async function animateFlow(f, i) {
    await wait(i * 0.14);
    const { pid, from, to, n } = f; const k = Math.min(n, 5);
    addCount(from, pid, -n); if (from === 'castillo' || to === 'castillo') updateCasBadge();
    const start = clusterBase(from, pid), end = clusterBase(to, pid);
    const travellers = Array.from({ length: k }, () => { const m = newSoldier(pid); m.scale.setScalar(0.01); scene.add(m); return m; });
    await Promise.all(travellers.map(async (m, j) => {
      await wait(j * 0.1);
      const pts = [];
      if (from === 'castillo') pts.push({ x: CP.x + landPt.ux * 0.45, z: CP.z + landPt.uz * 0.45 }, GATE, ISLAND_EDGE, landPt);
      else pts.push(jitter(start, j));
      if (to === 'castillo') {
        pts.push(jitter(landPt, j));
        await walk(m, pts, 3.4, { fadeIn: true });
        sfx('castle');
        await arc(m, m.position.clone(), { x: CP.x + (hash(j) - 0.5) * 0.3, y: TOWER_TOP + 0.1, z: CP.z + (hash(j + 4) - 0.5) * 0.3 }, 1.6, 0.6, 9);
        await tween(0.12, (u) => m.scale.setScalar(Math.max(0.01, 1 - u)), linear);
      } else {
        pts.push(jitter(end, j + 3));
        await walk(m, pts, 3.4, { fadeIn: true, fadeOut: true });
      }
      scene.remove(m);
    }));
    addCount(to, pid, n, true); if (to === 'castillo') updateCasBadge();
    if (to !== 'province' && to !== 'castillo') sfx('place');
  }

  async function skirmish(loc, fighters) {
    sfx('fight');
    const cls = fighters.map((p) => cluster(loc, p)).filter((c) => c && c.count > 0);
    const isCas = loc === 'castillo';
    const cx = isCas ? CP.x : cls.reduce((s, c) => s + c.base.x, 0) / cls.length;
    const cz = isCas ? CP.z : cls.reduce((s, c) => s + c.base.z, 0) / cls.length;
    const cy = isCas ? ISLAND_TOP : slots[loc].y;
    const dur = 1.2; const jobs = [];
    if (!isCas) jobs.push(tween(dur, (u) => {
      for (const c of cls) {
        const dx = cx - c.base.x, dz = cz - c.base.z; const d = Math.hypot(dx, dz) || 1; const l = Math.abs(Math.sin(u * Math.PI * 7)) * 0.13 * Math.sin(u * Math.PI);
        c.group.position.set(c.base.x + (dx / d) * l, c.base.y + Math.abs(Math.sin(u * Math.PI * 9)) * 0.05, c.base.z + (dz / d) * l);
        c.meshes.forEach((m, j) => { m.rotation.z = Math.sin(u * 40 + j) * 0.25 * Math.sin(u * Math.PI); m.rotation.x = Math.cos(u * 33 + j) * 0.12 * Math.sin(u * Math.PI); });
      }
    }, linear).then(() => { for (const c of cls) { c.group.position.set(c.base.x, c.base.y, c.base.z); c.meshes.forEach((m) => { m.rotation.z = 0; m.rotation.x = 0; }); } }));
    else jobs.push(tween(dur, (u) => { tower.position.x = CP.x + Math.sin(u * 60) * 0.03 * Math.sin(u * Math.PI); }, linear).then(() => { tower.position.x = CP.x; }));
    jobs.push(fxDust(cx, cy, cz, 6, isCas ? 1.0 : 0.45));
    for (let i = 0; i < 7; i++) {
      jobs.push(wait(i * 0.15).then(() => {
        if (i % 2 === 0) sfx('clash');
        const r = isCas ? 1.0 : 0.3; const a = hash(i * 3.3 + cx) * 6.28;
        return fxFlash(cx + Math.cos(a) * r * hash(i), cy + 0.35 + hash(i + 2) * 0.3, cz + Math.sin(a) * r * hash(i + 1), isCas ? 0.8 : 0.55);
      }));
    }
    await Promise.all(jobs);
  }

  function presentAt(loc) { return pids.filter((p) => (cluster(loc, p)?.count || 0) > 0); }

  async function scoringSequence(entries) {
    if (!entries.length) return;
    const contested = entries.filter((e) => presentAt(e.location).length >= 2);
    if (contested.length) await Promise.all(contested.map((e, i) => wait(i * 0.08).then(() => skirmish(e.location, presentAt(e.location)))));
    const jobs = entries.map((e, i) => wait(i * 0.3).then(() => {
      const loc = e.location; const scored = pids.filter((p) => (e.points[p] || 0) > 0);
      const c = loc === 'castillo' ? { x: CP.x, y: ISLAND_TOP, z: CP.z } : { x: slots[loc].castle.x, y: slots[loc].y, z: slots[loc].castle.z };
      sfx('score'); const sub = [fxRing(c.x, c.y, c.z, 0xf0c878, loc === 'castillo' ? 1.4 : 1.0, 0.9)];
      if (castles[loc]) sub.push(tween(0.5, (u) => castles[loc].mesh.position.setY(castleAt(loc).y + Math.sin(u * Math.PI) * 0.25), linear));
      if (scored.length) sub.push(fxCoins(c.x, c.y + 0.2, c.z, 6 + scored.length * 2));
      scored.forEach((p, j) => {
        const b = loc === 'castillo' ? { x: CP.x + (j - (scored.length - 1) / 2) * 0.7, y: TOWER_TOP + 0.4, z: CP.z } : { ...clusterBase(loc, p), y: slots[loc].y + 0.75 };
        sub.push(fxPop(b.x, b.y, b.z, p, e.points[p], j * 0.12));
      });
      return Promise.all(sub);
    }));
    await Promise.all(jobs);
  }

  async function revealDiscs(reveal) {
    const entries = Object.entries(reveal.choices || {}).filter(([, r]) => r && slots[r]);
    if (!entries.length) return;
    sfx('reveal');
    const perRegion = {};
    await Promise.all(entries.map(async ([pid, r], i) => {
      const k = (perRegion[r] = (perRegion[r] || 0) + 1) - 1;
      const mat = new THREE.MeshStandardMaterial({ color: pcolor[pid], flatShading: true, roughness: 0.4, metalness: 0.2, transparent: true });
      const m = new THREE.Mesh(discGeo, mat); m.castShadow = true; const s = slots[r].castle; const x = s.x + (k - 0.5) * 0.4, z = s.z + 0.15;
      m.position.set(x, slots[r].y + 3, z); m.scale.setScalar(0.01); scene.add(m);
      await wait(i * 0.18); sfx('disc');
      await tween(0.45, (u) => { m.scale.setScalar(Math.max(0.01, u)); m.position.y = slots[r].y + 3 - u * 1.8; m.rotation.x = (1 - u) * 6; }, easeBack);
      await wait(1.0);
      await tween(0.35, (u) => { mat.opacity = 1 - u; m.position.y = slots[r].y + 1.2 + u * 0.4; }, linear);
      scene.remove(m); mat.dispose();
    }));
  }

  const kingPos = (r) => ({ x: slots[r].king.x, y: slots[r].y, z: slots[r].king.z });
  const grandePos = (r, pid) => {
    const b = clusterBase(r, pid); const c = slots[r].castle; const d = Math.hypot(b.x - c.x, b.z - c.z) || 1; const ux = (b.x - c.x) / d, uz = (b.z - c.z) / d;
    const x = b.x + ux * 0.3 - uz * 0.26, z = b.z + uz * 0.3 + ux * 0.26; return { x, y: groundAt(x, z), z };
  };
  const tilePos = (loc) => tileSpot(loc);

  // Displayed model and the diff that drives animations.
  let shown = null;
  let castleVals = {};
  const countsOf = (view) => {
    const c = {}; for (const r of view.regions) c[r.id] = { ...r.pieces };
    c.castillo = {}; c.court = {}; c.province = {};
    for (const p of view.players) {
      const field = view.regions.reduce((n, r) => n + (r.pieces[p.id] || 0), 0);
      c.court[p.id] = p.court; c.province[p.id] = p.province;
      c.castillo[p.id] = view.castillo?.[p.id] ?? Math.max(0, 30 - p.court - p.province - field);
    }
    return c;
  };
  const kindOf = (loc) => (loc === 'court' || loc === 'province' || loc === 'castillo' ? loc : 'region');
  const PREF = [['castillo', 'region'], ['court', 'region'], ['court', 'castillo'], ['region', 'region'], ['region', 'castillo'], ['region', 'province'], ['province', 'court'], ['region', 'court'], ['court', 'province'], ['castillo', 'court'], ['castillo', 'province'], ['province', 'region'], ['province', 'castillo']];
  function diffFlows(a, b, events) {
    const flows = [];
    for (const pid of pids) {
      const src = [], dst = [];
      for (const loc of Object.keys(b)) { const d = (b[loc][pid] || 0) - (a[loc]?.[pid] || 0); if (d < 0) src.push({ loc, n: -d }); else if (d > 0) dst.push({ loc, n: d }); }
      const take = (s, t, cap = Infinity) => { const n = Math.min(s.n, t.n, cap); if (n > 0) { s.n -= n; t.n -= n; flows.push({ pid, from: s.loc, to: t.loc, n }); } };
      for (const e of events || []) {
        if (e?.player !== pid) continue;
        const from = e.from ?? (e.type === 'place' ? 'court' : e.type === 'recruit' ? 'province' : null);
        const to = e.to ?? (e.type === 'return' ? 'province' : e.type === 'recruit' ? 'court' : e.region);
        const s = src.find((x) => x.loc === from), t = dst.find((x) => x.loc === to);
        if (s && t) take(s, t, e.count || Infinity);
      }
      for (const [sk, tk] of PREF) for (const s of src) if (kindOf(s.loc) === sk) for (const t of dst) if (kindOf(t.loc) === tk) take(s, t);
      for (const s of src) for (const t of dst) take(s, t);
    }
    return flows;
  }

  function syncTo(view) {
    const c = countsOf(view);
    for (const loc of [...regionIds, 'castillo', 'court']) for (const pid of pids) { const cl = cluster(loc, pid); if (cl.count !== (c[loc][pid] || 0) || cl.meshes.length !== (cl.hidden ? 0 : Math.min(cl.count, MAX_SHOWN))) setCount(cl, c[loc][pid] || 0); cl.group.position.set(cl.base.x, cl.base.y, cl.base.z); }
    updateCasBadge();
    for (const loc of [...regionIds, 'castillo']) { const v = valuesFor(view, loc)[0]; if (castles[loc].v !== v) setCastle(loc, v); castles[loc].mesh.position.y = castleAt(loc).y; }
    setLabelValues(view);
    if (view.king && slots[view.king]) { const k = kingPos(view.king); king.position.set(k.x, k.y, k.z); king.visible = true; }
    for (const p of view.players) { const g = grandes[p.id]; if (!g) continue; if (p.grande && slots[p.grande]) { const q = grandePos(p.grande, p.id); g.position.set(q.x, q.y, q.z); g.rotation.y = -0.6; g.visible = true; } else g.visible = false; }
    for (const t of view.tiles || []) {
      tileMeshes[t.id] ??= makeTile(t); const m = tileMeshes[t.id];
      if (t.location) { const q = tilePos(t.location); m.position.set(q.x, q.y, q.z); m.visible = true; } else m.visible = false;
    }
    shown = { view, counts: c };
    kickShadow();
  }

  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  async function transition(prev, next, events) {
    const a = countsOf(prev), b = countsOf(next);
    const jobs = [];
    // Scoreboard changes rebuild castles (sink, then rise) and fly the tile.
    for (const t of next.tiles || []) {
      const old = prev.tiles?.find((x) => x.id === t.id);
      if ((old?.location ?? null) === (t.location ?? null)) continue;
      tileMeshes[t.id] ??= makeTile(t); const m = tileMeshes[t.id];
      const from = old?.location ? tilePos(old.location) : t.location ? { ...tilePos(t.location), y: tilePos(t.location).y + 4 } : null;
      if (!t.location) { m.visible = false; continue; }
      m.visible = true; if (from) m.position.set(from.x, from.y, from.z);
      jobs.push(arc(m, m.position.clone(), tilePos(t.location), 1.6, 1.0, 6));
    }
    if (jobs.length) { sfx('place'); await Promise.all(jobs); jobs.length = 0; }
    for (const loc of [...regionIds, 'castillo']) {
      const v = valuesFor(next, loc)[0]; if (castles[loc].v === v) continue;
      const old = castles[loc]; const p = castleAt(loc); const s0 = old.mesh.scale.x;
      jobs.push((async () => {
        await tween(0.3, (u) => old.mesh.scale.set(s0, s0 * Math.max(0.02, 1 - u), s0), easeInOut);
        setCastle(loc, v); const m = castles[loc].mesh; const s1 = m.scale.x; sfx('castle');
        fxDust(p.x, p.y, p.z, 6, loc === 'castillo' ? 1.2 : 0.4);
        await tween(0.55, (u) => m.scale.set(s1, s1 * Math.max(0.02, easeBack(u)), s1), linear);
      })());
    }
    if (!same(prev.tiles, next.tiles) || !same(prev.regions.map((r) => r.scores), next.regions.map((r) => r.scores))) setLabelValues(next);
    if (jobs.length) { await Promise.all(jobs); jobs.length = 0; }

    if (next.king && prev.king !== next.king && slots[next.king]) {
      sfx('king'); const from = king.position.clone(); const to = kingPos(next.king);
      jobs.push(arc(king, from, to, 1.4 + from.distanceTo(new THREE.Vector3(to.x, to.y, to.z)) * 0.08, 1.1, Math.PI * 2).then(() => fxRing(to.x, to.y, to.z, 0xffd86a, 0.8, 0.7)));
    }
    for (const p of next.players) {
      const old = prev.players.find((q) => q.id === p.id); const g = grandes[p.id];
      if (!g || !old || old.grande === p.grande || !slots[p.grande]) continue;
      sfx('march'); const to = grandePos(p.grande, p.id); g.visible = true;
      jobs.push(arc(g, g.position.clone(), to, 1.2, 1.1).then(() => fxDust(to.x, to.y, to.z, 4, 0.2)));
    }
    if (jobs.length) { await Promise.all(jobs); jobs.length = 0; }

    const newReveal = next.lastReveal && !same(prev.lastReveal, next.lastReveal);
    const newScoring = (next.lastScoring?.length > 0) && (!same(prev.lastScoring, next.lastScoring) || next.players.some((p) => p.score !== prev.players.find((q) => q.id === p.id)?.score));
    if (newReveal) await revealDiscs(next.lastReveal);

    const flows = diffFlows(a, b, events);
    const general = newScoring && next.lastScoring.some((e) => e.location === 'castillo') && flows.some((f) => f.from === 'castillo');
    let entries = newScoring ? next.lastScoring : [];
    if (general) {
      await scoringSequence(entries.filter((e) => e.location === 'castillo'));
      entries = entries.filter((e) => e.location !== 'castillo');
    }
    if (flows.length) {
      const gate = flows.some((f) => f.from === 'castillo');
      if (gate) { sfx('gate'); await tween(0.45, (u) => { door.position.y = 0.26 + u * 0.48; }, easeOut); }
      sfx('march');
      await Promise.all(flows.map((f, i) => animateFlow(f, i)));
      if (gate) tween(0.4, (u) => { door.position.y = 0.74 - u * 0.48; }, easeInOut);
      const brawls = [...new Set(flows.filter((f) => kindOf(f.to) === 'region' && kindOf(f.from) === 'region').map((f) => f.to))].filter((r) => presentAt(r).length >= 2);
      if (!newScoring && brawls.length) await Promise.all(brawls.map((r) => skirmish(r, presentAt(r))));
    }
    if (entries.length) await scoringSequence(entries);
    if (next.phase === 'finished' && prev.phase !== 'finished') await celebrate(next.winners || []);
  }

  async function celebrate(winners) {
    sfx('win');
    const jobs = [fxCoins(CP.x, TOWER_TOP, CP.z, 24)];
    for (const pid of winners) for (const loc of regionIds) { const cl = cluster(loc, pid); if (cl?.count) jobs.push(tween(1.2, (u) => cl.group.position.setY(cl.base.y + Math.abs(Math.sin(u * Math.PI * 4)) * 0.18), linear)); }
    for (let i = 0; i < 10; i++) jobs.push(wait(i * 0.12).then(() => fxFlash(lerp(-6, 8, hash(i * 7)), 2.5 + hash(i) * 2, lerp(-5, 5, hash(i * 3)), 1.4)));
    await Promise.all(jobs);
  }

  // Job queue: every update is one job, played in order; a growing backlog speeds play up, and a large one skips straight to the latest view.
  const jobs = [];
  let running = false;
  let idleWaiters = [];
  const backlogScale = () => (jobs.length === 0 ? 1 : jobs.length === 1 ? 1.7 : jobs.length < 4 ? 3 : 8);
  async function pump() {
    if (running) return; running = true;
    while (jobs.length && !disposed) {
      const { view, events } = jobs.shift();
      instant = jobs.length >= 6 || document.hidden || !shown;
      try { if (shown && !instant) await transition(shown.view, view, events); }
      catch (err) { console.error('scene transition failed', err); }
      finishAllTweensOfGameplay();
      syncTo(view);
      instant = false;
    }
    running = false;
    settleIdle();
  }
  function finishAllTweensOfGameplay() { for (const tw of [...tweens]) if (!tw.real) { tweens.delete(tw); try { tw.update(1); } catch { /* finishing */ } tw.res(); } }
  function settleIdle() { if (running || jobs.length || [...tweens].some((t) => !t.real)) return; const w = idleWaiters; idleWaiters = []; for (const r of w) r(); }

  // Picking and hover.
  let pick = { regions: new Set(), castillo: false, multi: false };
  const selected = new Set();
  const pickCbs = new Set(), hoverCbs = new Set();
  let hoverId = null;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function hitAt(cx, cy) {
    const r = canvas.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickMeshes, false)[0]; return hit?.object.userData.pick ?? null;
  }
  const pickable = (id) => !!id && (id === 'castillo' ? pick.castillo : pick.regions.has(id));
  const pickActive = () => pick.regions.size > 0 || pick.castillo;
  function setHover(id, e) {
    if (id === hoverId) return; hoverId = id;
    canvas.style.cursor = pickable(id) ? 'pointer' : '';
    for (const cb of hoverCbs) try { cb(id, e ? { x: e.clientX, y: e.clientY } : null); } catch (err) { console.error(err); }
    kick();
  }
  let down = null, interacting = false, hoverQueued = null;
  const onDown = (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), button: e.button }; };
  const onUp = (e) => {
    const d = down; down = null; if (!d || e.button !== d.button) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.t > 600) return;
    const id = hitAt(e.clientX, e.clientY); if (!id || !pickActive()) return;
    if (!pickable(id)) { sfx('error'); return; }
    sfx('click');
    if (pick.multi) { if (selected.has(id)) selected.delete(id); else selected.add(id); } else { selected.clear(); selected.add(id); }
    refreshPickLabels();
    for (const cb of pickCbs) try { cb(id, { selected: [...selected] }); } catch (err) { console.error(err); }
    kick();
  };
  const onMove = (e) => { if (e.buttons) return; hoverQueued = e; kick(); };
  const onLeave = () => { hoverQueued = null; setHover(null); };
  const onDbl = (e) => { const id = hitAt(e.clientX, e.clientY); if (id) api.focus(id); };
  const onCtx = (e) => e.preventDefault();
  canvas.addEventListener('pointerdown', onDown); canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave); canvas.addEventListener('dblclick', onDbl); canvas.addEventListener('contextmenu', onCtx);
  function refreshPickLabels() {
    for (const id of [...regionIds, 'castillo']) { labels[id].classList.toggle('pick', pickable(id)); labels[id].classList.toggle('sel', selected.has(id)); }
  }
  const onVis = () => { if (document.hidden) finishAllTweensOfGameplay(); };
  document.addEventListener('visibilitychange', onVis);

  // Rendering on demand: frames run only while something moves.
  let raf = 0, last = 0, elapsed = 0, disposed = false;
  const tmpV = new THREE.Vector3();
  const kick = () => { if (!raf && !disposed) raf = requestAnimationFrame(frame); };
  const kickShadow = () => { shadowDirty = true; kick(); };
  function project(x, y, z, el, w, h) {
    tmpV.set(x, y, z).project(camera);
    if (tmpV.z > 1 || tmpV.x < -1.3 || tmpV.x > 1.3 || tmpV.y < -1.3 || tmpV.y > 1.3) { el.style.visibility = 'hidden'; return; }
    el.style.visibility = ''; el.style.transform = `translate(${((tmpV.x + 1) / 2) * w}px,${((1 - tmpV.y) / 2) * h}px) translate(-50%,-100%)`;
  }
  function updateOverlay() {
    const w = root.clientWidth, h = root.clientHeight; camera.updateMatrixWorld();
    if (labelsOn) for (const id in labels) { const a = labelAnchor[id]; project(a.x, a.y, a.z, labels[id], w, h); }
    for (const k in clusters) { const c = clusters[k]; if (c.badge.style.display === 'none') continue; const p = c.group.position; project(p.x, p.y + 0.66, p.z, c.badge, w, h); }
    if (casBadge.style.display !== 'none') project(CP.x, TOWER_TOP + 0.45, CP.z, casBadge, w, h);
    for (const p of pops) { project(p.x, p.y, p.z, p.d, w, h); p.d.style.transform += ` translateY(${p.dy}px)`; p.d.style.opacity = p.op; }
  }
  function frame(now) {
    raf = 0; if (disposed) return;
    const dt = Math.min(0.1, last ? (now - last) / 1000 : 0.016); last = now; elapsed += dt;
    const scale = backlogScale();
    for (const tw of [...tweens]) {
      if (!tw.real) shadowDirty = true;
      tw.t += dt * (tw.real ? 1 : scale); const u = Math.min(1, tw.t / tw.dur);
      try { tw.update(tw.ease(u)); } catch (err) { console.error(err); }
      if (u >= 1) { tweens.delete(tw); tw.res(); }
    }
    if (hoverQueued && !interacting) { const e = hoverQueued; hoverQueued = null; setHover(hitAt(e.clientX, e.clientY), e); }
    const moving = controls.update();
    seaTime.value = elapsed;
    flag.rotation.y = Math.sin(elapsed * 2) * 0.35;
    if (king.visible) kingHalo.material.opacity = 0.4 + Math.sin(elapsed * 3) * 0.15;
    const active = pickActive(); const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.2);
    for (const id in rims) {
      const on = pickable(id); const rim = rims[id]; rim.visible = on;
      if (on) rim.material.opacity = selected.has(id) ? 0.95 : 0.35 + pulse * 0.5;
      if (id === 'castillo') continue;
      const L = land[id]; const e = selected.has(id) ? 0x5a1a2e : on && hoverId === id ? 0x4a3a12 : on ? (Math.round(16 + pulse * 26) << 16) | (Math.round(12 + pulse * 18) << 8) : hoverId === id ? 0x1c1c1c : 0;
      L.top.emissive.setHex(e);
    }
    if (shadowDirty) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
    renderer.render(scene, camera);
    updateOverlay();
    settleIdle();
    if (tweens.size || moving || interacting || active || running || jobs.length || hoverQueued) kick();
    else last = 0;
  }

  // Resize.
  function resize() {
    const w = Math.max(1, root.clientWidth), h = Math.max(1, root.clientHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix(); fitHome();
    if (atHome) placeCamera(HOME.target, HOME.polar, HOME.azimuth, HOME.dist);
    kick();
  }
  const ro = new ResizeObserver(resize); ro.observe(root);
  resize();

  // Effect materials compile on first use, which stalls the first skirmish by ~300 ms; compiling look-alikes up front avoids that.
  {
    const warm = [
      new THREE.Mesh(dustGeo, keep(new THREE.MeshStandardMaterial({ color: 0xd8c7a4, flatShading: true, transparent: true, opacity: 0.85, depthWrite: false, roughness: 1 }))),
      new THREE.Mesh(discGeo, keep(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.4, metalness: 0.2, transparent: true }))),
      new THREE.Mesh(dustGeo, keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }))),
      new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }))),
      new THREE.Mesh(coinGeo, goldMat), newSoldier(pids[0]),
      ...pack.scoringTiles.map((scores, i) => (tileMeshes[`tile-${i + 1}`] = makeTile({ scores }))),
    ];
    for (const m of warm) { m.position.set(0, -3, 0); m.visible = true; scene.add(m); }
    renderer.compile(scene, camera);
    for (const m of warm) { if (m.userData.tile) m.visible = false; else scene.remove(m); }
  }

  let labelsOn = true;
  const api = {
    update(view, events = []) { if (!disposed && view) { jobs.push({ view, events }); pump(); } },
    setPick({ regions = [], castillo = false, multi = false } = {}) {
      pick = { regions: new Set(regions.filter((r) => slots[r])), castillo: !!castillo, multi: !!multi };
      for (const id of [...selected]) if (!pickable(id)) selected.delete(id);
      if (!pickActive()) selected.clear();
      canvas.style.cursor = pickable(hoverId) ? 'pointer' : '';
      refreshPickLabels(); kick();
    },
    onPick(cb) { pickCbs.add(cb); return () => pickCbs.delete(cb); },
    onHover(cb) { hoverCbs.add(cb); return () => hoverCbs.delete(cb); },
    setLabels(on) { labelsOn = !!on; root.classList.toggle('egs-off', !labelsOn); kick(); },
    focus(regionId) {
      const t = regionId === 'castillo' ? new THREE.Vector3(CP.x, 0, CP.z) : slots[regionId] ? new THREE.Vector3(slots[regionId].castle.x, 0, slots[regionId].castle.z + 0.3) : null;
      if (!t) return Promise.resolve(); atHome = false;
      return flyCamera(t, Math.max(controls.minDistance, 7.5), Math.min(0.85, Math.max(0.5, new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)).phi)));
    },
    resetCamera() { atHome = true; return flyCamera(HOME.target, HOME.dist, HOME.polar, HOME.azimuth); },
    whenIdle() { return new Promise((r) => { idleWaiters.push(r); settleIdle(); }); },
    dispose() {
      if (disposed) return; disposed = true;
      cancelAnimationFrame(raf); raf = 0; ro.disconnect(); controls.dispose();
      document.removeEventListener('visibilitychange', onVis);
      for (const [ev, fn] of [['pointerdown', onDown], ['pointerup', onUp], ['pointermove', onMove], ['pointerleave', onLeave], ['dblclick', onDbl], ['contextmenu', onCtx]]) canvas.removeEventListener(ev, fn);
      jobs.length = 0; finishAllTweens(); const w = idleWaiters; idleWaiters = []; for (const r of w) r();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of mats) { m.map?.dispose(); m.dispose(); }
      });
      for (const d of disposables) d.dispose?.();
      renderer.dispose(); renderer.forceContextLoss(); root.remove();
      pickCbs.clear(); hoverCbs.clear();
    },
  };
  return api;
}

// The Low-Poly Archipelago table (catan/prototypes/c.html), driven by the server's board frame and game view.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const TCOL = { science: "#3e9a57", trade: "#e0aa1e", politics: "#3f74c9" };
const css = getComputedStyle(document.documentElement);
export const COL = Object.fromEntries(["brick", "lumber", "wool", "grain", "ore", "paper", "cloth", "coin"].map((k) => [k, css.getPropertyValue("--" + k).trim()]));
export const isLight = (hex) => { const v = parseInt(hex.slice(1), 16); return ((v >> 16) * 299 + ((v >> 8) & 255) * 587 + (v & 255) * 114) / 1000 > 190; };

/* ---------- renderer ---------- */
export const canvas = document.querySelector("#scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const SKY = 0xcbe6f4;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 55, 120);
export const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.5, 300);
export const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = false;
controls.minPolarAngle = 0.25; controls.maxPolarAngle = 1.08;
controls.minAzimuthAngle = -0.75; controls.maxAzimuthAngle = 0.75;
controls.rotateSpeed = 0.6; controls.zoomSpeed = 0.7;

scene.add(new THREE.HemisphereLight(0xeaf6ff, 0xc9b48c, 1.55));
const sun = new THREE.DirectionalLight(0xfff0d6, 2.5);
sun.position.set(-12, 24, 13);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 14, bottom: -14, near: 1, far: 70 });
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
scene.add(sun); scene.add(sun.target);

const LAMBERT = new THREE.MeshLambertMaterial({ vertexColors: true });
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();

const PRISM = (() => {
  const A = (x) => [x, -0.5, -0.5], B = (x) => [x, -0.5, 0.5], C = (x) => [x, 0.5, 0];
  const L = -0.5, R = 0.5, t = [];
  const tri = (a, b, c) => t.push(...a, ...b, ...c);
  tri(A(R), C(R), B(R)); tri(A(L), B(L), C(L));
  tri(A(L), C(L), C(R)); tri(A(L), C(R), A(R));
  tri(B(L), B(R), C(R)); tri(B(L), C(R), C(L));
  tri(A(L), A(R), B(R)); tri(A(L), B(R), B(L));
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(t, 3)); return g;
})();
const BOX = new THREE.BoxGeometry(1, 1, 1);

class Kit {
  constructor() { this.parts = []; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e); _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    this.parts.push({ geo, color, matrix: _m.clone() }); return this;
  }
  box(w, h, d, c, x, y, z, ry = 0, rx = 0, rz = 0) { return this.add(BOX, c, x, y, z, rx, ry, rz, w, h, d); }
  cyl(rt, rb, h, seg, c, x, y, z, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z, rx, ry, rz); }
  cone(r, h, seg, c, x, y, z, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.ConeGeometry(r, h, seg), c, x, y, z, rx, ry, rz); }
  ico(r, c, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) { return this.add(new THREE.IcosahedronGeometry(r, 0), c, x, y, z, 0, ry, 0, sx, sy, sz); }
  prism(w, h, d, c, x, y, z, ry = 0) { return this.add(PRISM, c, x, y, z, 0, ry, 0, w, h, d); }
  torus(r, t, c, x, y, z) { return this.add(new THREE.TorusGeometry(r, t, 4, 14), c, x, y, z, Math.PI / 2, 0, 0); }
  geometry() {
    const pos = [], col = [], pt = new THREE.Vector3();
    for (const part of this.parts) {
      const flat = part.geo.index ? part.geo.toNonIndexed() : part.geo;
      const src = flat.getAttribute("position");
      _c.set(part.color);
      for (let i = 0; i < src.count; i++) { pt.fromBufferAttribute(src, i).applyMatrix4(part.matrix); pos.push(pt.x, pt.y, pt.z); col.push(_c.r, _c.g, _c.b); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  mesh(mat = LAMBERT) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = true; m.receiveShadow = true; return m; }
}
const shade = (hex, k) => { const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l * k))); return c.getHex(); };
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();
const hexNum = (s) => parseInt(s.slice(1), 16);
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function radial(inner, outer) {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, inner); gr.addColorStop(1, outer);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
const GLOW_TEX = radial("rgba(255,230,140,1)", "rgba(255,200,80,0)");
const HALO_TEX = radial("rgba(255,248,210,.95)", "rgba(255,220,120,0)");

const texCache = {};
function discTex(key, draw) {
  if (texCache[key]) return texCache[key];
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
  draw(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (texCache[key] = t);
}
const pipCount = (n) => 6 - Math.abs(7 - n);
const tokenTex = (n) => discTex("n" + n, (g) => {
  g.fillStyle = "#f6ead2"; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
  g.strokeStyle = "#e2cfa8"; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke();
  const hot = n === 6 || n === 8;
  g.fillStyle = hot ? "#c8312a" : "#3b3029"; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `700 ${n >= 10 ? 104 : 118}px Fredoka`; g.fillText(String(n), 128, 116);
  const p = pipCount(n); for (let i = 0; i < p; i++) { g.beginPath(); g.arc(128 + (i - (p - 1) / 2) * 22, 196, 8, 0, 7); g.fill(); }
});
const signTex = (type) => discTex("h" + type, (g) => {
  const c = type === "3:1" ? "#16324f" : COL[type];
  g.fillStyle = "#fffdf7"; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
  g.strokeStyle = c; g.lineWidth = 22; g.beginPath(); g.arc(128, 128, 110, 0, 7); g.stroke();
  g.fillStyle = "#16324f"; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = "700 88px Fredoka"; g.fillText(type === "3:1" ? "3:1" : "2:1", 128, type === "3:1" ? 128 : 108);
  if (type !== "3:1") { g.fillStyle = c; g.font = '700 36px "DM Sans"'; g.fillText(type.toUpperCase(), 128, 172); }
});

/* ---------- board ---------- */
export let geo = null;
let opts = { ck: false, seafarers: false }, CX = 0, CY = 0, HW = 0, HH = 0, MAINX = 0, MAINTOP = 0;
export const TOP = 0.3;
export const wpos = (x, y, h = 0) => new THREE.Vector3(x - CX, h, y - CY);
let board = null;
const pieces = new THREE.Group(), fx = new THREE.Group(), markers = new THREE.Group();
scene.add(pieces, fx, markers);
let tokens = [], goldGlows = [], foamMat, water, waterBase, buoyPos = [];

const TERR = {
  forest: { top: 0x6aa955 }, pasture: { top: 0xa6d870 }, fields: { top: 0xe2c062 }, hills: { top: 0xd28a5e },
  mountains: { top: 0xa39e95 }, desert: { top: 0xf0dca2 }, gold: { top: 0x75737e },
};
const P3 = { pine: 0x3f8f58, pine2: 0x4fa46a, trunk: 0x8c5c3e, white: 0xfaf6ee, dark: 0x474b55, wheat: 0xf6d465, wheat2: 0xfbe28a, clay: 0x8f4c34, brick: 0xc8664a, rock: 0xa9a59c, rock2: 0x8d8982, snow: 0xfbfbf7, sand: 0xf1dfa6, sand2: 0xe6cf8f, cactus: 0x5d9e5a, gold: 0xf7bb2f, timber: 0x8c5c3e, wood: 0xc9925f, stone: 0xbab3a6, leaf: 0x74c267 };

function scatter(r, n, minD, rMin = 0.36, rMax = 0.74) {
  const pts = []; let guard = 0;
  while (pts.length < n && guard++ < 400) {
    const a = r() * Math.PI * 2, d = rMin + r() * (rMax - rMin);
    const p = [Math.cos(a) * d, Math.sin(a) * d];
    if (pts.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > minD)) pts.push(p);
  }
  return pts;
}

function buildProps(k, glowK, h, r) {
  const c = wpos(h.x, h.y), X = c.x, Z = c.z, T = TOP;
  const at = (p) => [X + p[0], Z + p[1]];
  switch (h.terrain) {
    case "forest":
      scatter(r, 7, 0.24).forEach((p) => { const [x, z] = at(p), s = 0.8 + r() * 0.45;
        k.cyl(0.03 * s, 0.04 * s, 0.1 * s, 5, P3.trunk, x, T + 0.05 * s, z);
        k.cone(0.17 * s, 0.24 * s, 6, P3.pine, x, T + 0.2 * s, z, 0, r() * 3);
        k.cone(0.13 * s, 0.2 * s, 6, P3.pine2, x, T + 0.32 * s, z, 0, r() * 3);
        k.cone(0.08 * s, 0.15 * s, 6, P3.pine2, x, T + 0.43 * s, z); });
      break;
    case "pasture":
      scatter(r, 3, 0.32, 0.38, 0.66).forEach((p) => { const [x, z] = at(p), ry = r() * 6.28;
        const dx = Math.cos(ry), dz = -Math.sin(ry);
        k.box(0.17, 0.11, 0.12, P3.white, x, T + 0.1, z, ry);
        k.box(0.06, 0.07, 0.07, P3.dark, x + dx * 0.11, T + 0.13, z + dz * 0.11, ry);
        [[-0.05, -0.035], [-0.05, 0.035], [0.05, -0.035], [0.05, 0.035]].forEach(([a, b]) => k.box(0.025, 0.06, 0.025, P3.dark, x + dx * a - dz * b, T + 0.03, z + dz * a + dx * b, ry)); });
      scatter(r, 3, 0.25, 0.45, 0.76).forEach((p) => { const [x, z] = at(p); k.ico(0.07 + r() * 0.04, P3.leaf, x, T + 0.05, z, 1, 0.8, 1); });
      for (let i = 0; i < 3; i++) { const x = X - 0.55 + i * 0.16, z = Z + 0.46 + i * 0.05; k.box(0.03, 0.1, 0.03, P3.wood, x, T + 0.05, z); if (i < 2) k.box(0.17, 0.02, 0.02, P3.wood, x + 0.08, T + 0.08, z + 0.025, -0.3); }
      break;
    case "fields":
      for (let row = -3; row <= 3; row++) { const z = row * 0.17, half = Math.sqrt(Math.max(0, 0.7 * 0.7 - z * z));
        if (half < 0.15) continue;
        k.box(half * 2 - 0.08, 0.08, 0.07, row % 2 ? P3.wheat : P3.wheat2, X, T + 0.04, Z + z); }
      k.cyl(0.08, 0.1, 0.1, 7, 0xe8c25a, X + 0.5, T + 0.13, Z - 0.28); k.cone(0.09, 0.08, 7, 0xd7af45, X + 0.5, T + 0.22, Z - 0.28);
      break;
    case "hills":
      scatter(r, 3, 0.34, 0.4, 0.65).forEach((p) => { const [x, z] = at(p);
        k.cyl(0.16, 0.13, 0.025, 7, P3.clay, x, T + 0.012, z);
        k.ico(0.1, 0xc07454, x + 0.12, T + 0.03, z + 0.05, 1.2, 0.5, 1); });
      scatter(r, 2, 0.3, 0.5, 0.7).forEach((p) => { const [x, z] = at(p), ry = r() * 3;
        k.box(0.18, 0.06, 0.1, P3.brick, x, T + 0.03, z, ry); k.box(0.18, 0.06, 0.1, 0xd9785b, x, T + 0.09, z, ry + 0.2); k.box(0.12, 0.06, 0.1, P3.brick, x, T + 0.15, z, ry); });
      break;
    case "mountains":
      [[0, 0.45, 0.62, 0.36], [2.15, 0.48, 0.5, 0.3], [4.2, 0.46, 0.42, 0.27]].forEach(([a, d, hh, rr], i) => {
        const x = X + Math.cos(a + 0.4) * d, z = Z + Math.sin(a + 0.4) * d;
        k.cone(rr, hh, 5, i % 2 ? P3.rock2 : P3.rock, x, T + hh / 2, z, 0, a);
        k.cone(rr * 0.36, hh * 0.36, 5, P3.snow, x, T + hh - hh * 0.18 + 0.005, z, 0, a); });
      scatter(r, 3, 0.2, 0.3, 0.75).forEach((p) => { const [x, z] = at(p); k.ico(0.06 + r() * 0.04, 0x8a867f, x, T + 0.03, z); });
      break;
    case "desert":
      scatter(r, 3, 0.35, 0.4, 0.68).forEach((p) => { const [x, z] = at(p); k.ico(0.22, P3.sand2, x, T - 0.02, z, 1.3, 0.35, 0.9, r() * 3); });
      { const x = X - 0.42, z = Z + 0.3; k.cyl(0.045, 0.05, 0.3, 6, P3.cactus, x, T + 0.15, z); k.cyl(0.03, 0.03, 0.12, 6, P3.cactus, x + 0.07, T + 0.18, z, 0, 0, -0.9); k.cyl(0.03, 0.03, 0.1, 6, P3.cactus, x + 0.1, T + 0.25, z); }
      k.ico(0.07, 0xc9b383, X + 0.5, T + 0.03, Z - 0.3);
      break;
    case "gold": {
      scatter(r, 3, 0.3, 0.5, 0.72).forEach((p) => { const [x, z] = at(p); k.ico(0.15, 0x5f6883, x, T + 0.06, z, 1, 0.9, 1, r() * 3); });
      const mx = X - 0.1, mz = Z - 0.45;
      k.ico(0.34, 0x6c6e7d, mx, T + 0.1, mz - 0.06, 1.3, 0.85, 0.9);
      k.box(0.24, 0.2, 0.04, 0x241f24, mx, T + 0.1, mz + 0.2);
      k.box(0.04, 0.24, 0.04, P3.timber, mx - 0.14, T + 0.12, mz + 0.22); k.box(0.04, 0.24, 0.04, P3.timber, mx + 0.14, T + 0.12, mz + 0.22);
      k.box(0.34, 0.05, 0.06, P3.timber, mx, T + 0.25, mz + 0.22);
      k.box(0.2, 0.08, 0.12, 0x7a6a5a, X + 0.42, T + 0.08, Z + 0.25, 0.4);
      [[0.42, 0.25, 0.12], [0.36, 0.22, 0.12], [0.47, 0.3, 0.13], [-0.4, 0.3, 0.02], [-0.3, 0.42, 0.02], [0.05, -0.2, 0.02]].forEach(([a, b, y], i) => glowK.ico(0.05 + (i % 3) * 0.012, P3.gold, X + a, T + y + 0.03, Z + b));
      break; }
  }
}

function disposeBoard() {
  if (!board) return;
  scene.remove(board);
  board.traverse((o) => { if (o.geometry && o.geometry !== BOX) o.geometry.dispose(); });
  board = null;
}
/** `g` is the board frame (or a local preview with the same shape); `numbers` maps hex id to its token. */
function buildBoard(g, numbers) {
  disposeBoard();
  board = new THREE.Group(); scene.add(board);
  tokens = []; goldGlows = [];
  const b = g.bounds; CX = (b.minX + b.maxX) / 2; CY = (b.minY + b.maxY) / 2;
  HW = (b.maxX - b.minX) / 2 + 0.35; HH = (b.maxY - b.minY) / 2 + 0.35;
  const mains = g.hexes.filter((h) => h.island === g.mainIsland);
  MAINX = mains.reduce((s, h) => s + h.x, 0) / mains.length - CX;
  MAINTOP = Math.min(...mains.map((h) => h.y)) - CY;
  const r = rng(11), k = new Kit(), glowK = new Kit();
  g.hexes.forEach((h) => {
    const c = wpos(h.x, h.y);
    if (h.land) {
      const coast = h.nbrs.some((id) => !g.hexes[id].land) || h.nbrs.length < 6;
      k.cyl(0.995, 1.0, 0.5, 6, coast ? 0xead39a : 0xcaa775, c.x, -0.03, c.z);
      const tc = new THREE.Color(TERR[h.terrain].top).offsetHSL(0, 0, (r() - 0.5) * 0.04).getHex();
      k.cyl(0.93, 0.975, 0.08, 6, tc, c.x, TOP - 0.04, c.z);
      buildProps(k, glowK, h, r);
      if (h.terrain === "gold") {
        const light = new THREE.PointLight(0xffc94a, 2.2, 3.2, 1.6); light.position.set(c.x, TOP + 0.5, c.z); board.add(light);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW_TEX, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.6 }));
        sp.position.set(c.x, TOP + 0.25, c.z); sp.scale.set(1.9, 1.9, 1); board.add(sp); goldGlows.push({ light, sp });
      }
      const n = numbers[h.id];
      if (n) {
        const tg = new THREE.Group(); tg.position.set(c.x, TOP, c.z); tg.rotation.order = "YXZ";
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.44, 5), LAMBERT_SOLID(0x8c5c3e)); stake.position.y = 0.2; stake.castShadow = true; tg.add(stake);
        const disc = new THREE.Group(); disc.position.y = 0.5; tg.add(disc);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.07, 14), LAMBERT_SOLID(0xe8d3aa)); body.rotation.x = Math.PI / 2; body.castShadow = true; disc.add(body);
        const face = new THREE.Mesh(new THREE.CircleGeometry(0.285, 28), new THREE.MeshBasicMaterial({ map: tokenTex(n), transparent: true })); face.position.z = 0.037; disc.add(face);
        disc.rotation.x = -0.55; disc.scale.setScalar(1.2);
        board.add(tg); tokens.push(tg);
      }
    } else if (h.nbrs.some((id) => g.hexes[id].land)) k.cyl(0.98, 1.0, 0.06, 6, 0xd9e7bf, c.x, -0.2, c.z);
  });
  g.harbors.forEach((hb) => {
    const e = g.edges[hb.edge], s = g.hexes[hb.sea], m = wpos(e.x, e.y), sc = wpos(s.x, s.y);
    const d = sc.clone().sub(m).setY(0).normalize(), ry = Math.atan2(-d.z, d.x);
    [0.16, 0.34].forEach((t) => k.box(0.2, 0.04, 0.26, P3.wood, m.x + d.x * t, 0.1, m.z + d.z * t, ry));
    [-0.1, 0.1].forEach((o) => k.cyl(0.03, 0.03, 0.34, 5, P3.timber, m.x + d.x * 0.42 - d.z * o, 0.03, m.z + d.z * 0.42 + d.x * o));
    const hg = new THREE.Group(); hg.position.set(m.x + d.x * 0.6, 0.02, m.z + d.z * 0.6); hg.rotation.order = "YXZ";
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.4, 5), LAMBERT_SOLID(P3.timber)); post.position.y = 0.2; hg.add(post);
    const disc = new THREE.Group(); disc.position.y = 0.46; hg.add(disc);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.06, 14), LAMBERT_SOLID(0xf3ead8)); body.rotation.x = Math.PI / 2; body.castShadow = true; disc.add(body);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.24, 28), new THREE.MeshBasicMaterial({ map: signTex(hb.type === "any" ? "3:1" : hb.type), transparent: true })); face.position.z = 0.032; disc.add(face);
    disc.rotation.x = -0.5; board.add(hg); tokens.push(hg);
  });
  const fw = P3.wood, ft = 0xe2b47e, beam = 0.42;
  [[0, -HH - beam / 2, 2 * HW + 2 * beam, beam], [0, HH + beam / 2, 2 * HW + 2 * beam, beam], [-HW - beam / 2, 0, beam, 2 * HH], [HW + beam / 2, 0, beam, 2 * HH]].forEach(([x, z, w, d]) => {
    k.box(w, 0.34, d, fw, x, 0.05, z); k.box(w + 0.04, 0.06, d + 0.04, ft, x, 0.24, z);
  });
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => { const x = sx * (HW + beam / 2), z = sz * (HH + beam / 2); k.cyl(0.32, 0.36, 0.5, 8, P3.timber, x, 0.15, z); k.cone(0.34, 0.2, 8, 0xd06a4e, x, 0.5, z); });
  for (let x = -HW + 2; x < HW - 1; x += 3.2) [-1, 1].forEach((sz) => k.cyl(0.09, 0.09, 0.46, 6, P3.timber, x, 0.1, sz * (HH + beam / 2)));
  buoyPos = [];
  const z0 = -HH - 1.55;
  for (let i = 0; i <= 7; i++) {
    const x = HW + 1.2 + ((MAINX - (HW + 1.2)) * i) / 7; buoyPos.push(new THREE.Vector3(x, 0, z0));
    if (opts.ck && i > 0) { const bx = x, bz = z0 + 0.62; k.cyl(0.1, 0.14, 0.24, 7, i === 7 ? 0xc2493b : 0xfaf6ee, bx, 0.06, bz); k.cyl(0.06, 0.1, 0.12, 7, i === 7 ? 0x2b2b33 : 0xe55a50, bx, 0.24, bz); }
  }
  board.add(k.mesh());
  const gm = new THREE.Mesh(glowK.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffb820, emissiveIntensity: 0.8 }));
  board.add(gm); goldGlows.forEach((gl) => (gl.mesh = gm));
  const fk = new Kit();
  g.edges.forEach((e) => {
    const land = e.hexes.find((id) => g.hexes[id].land);
    if (land == null || !e.hexes.some((id) => !g.hexes[id].land) && e.hexes.length === 2) return;
    const lh = g.hexes[land], m = wpos(e.x, e.y), lc = wpos(lh.x, lh.y), d = m.clone().sub(lc).normalize();
    fk.box(1.02, 0.02, 0.1, 0xffffff, m.x + d.x * 0.05, 0.035, m.z + d.z * 0.05, -e.angle);
  });
  foamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false });
  board.add(new THREE.Mesh(fk.geometry(), foamMat));
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), new THREE.MeshLambertMaterial({ color: 0x6fbfcc }));
  bed.rotation.x = -Math.PI / 2; bed.position.y = -0.5; bed.receiveShadow = true; board.add(bed);
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(2 * HW, 2 * HH), new THREE.MeshLambertMaterial({ color: 0x9ad7d6 }));
  inner.rotation.x = -Math.PI / 2; inner.position.y = -0.46; inner.receiveShadow = true; board.add(inner);
  const wg = new THREE.PlaneGeometry(110, 80, 110, 80).toNonIndexed(); wg.rotateX(-Math.PI / 2);
  waterBase = wg.getAttribute("position").array.slice();
  water = new THREE.Mesh(wg, new THREE.MeshPhongMaterial({ color: 0x3fb1d3, specular: 0xbfe8ff, shininess: 70, flatShading: true, transparent: true, opacity: 0.74 }));
  water.receiveShadow = true; water.position.z = -6; board.add(water);
}
const solidCache = {};
function LAMBERT_SOLID(c) { return solidCache[c] || (solidCache[c] = new THREE.MeshLambertMaterial({ color: c })); }

/* ---------- pieces ---------- */
let colors = [];
const pcol = (seat) => hexNum(colors[seat] || "#888888");
function makeSettlement(c) {
  const k = new Kit(), roof = shade(c, 0.72);
  k.box(0.26, 0.18, 0.24, c, 0, 0.09, 0);
  k.prism(0.32, 0.14, 0.3, roof, 0, 0.25, 0);
  k.box(0.05, 0.1, 0.05, 0x8c5c3e, 0.08, 0.3, -0.05);
  k.box(0.07, 0.1, 0.012, 0x5a3a28, 0, 0.05, 0.121);
  return k.mesh();
}
function makeCity(c, b) {
  const k = new Kit(), roof = shade(c, 0.72);
  k.box(0.38, 0.2, 0.28, c, -0.05, 0.1, 0.02);
  k.prism(0.42, 0.14, 0.32, roof, -0.05, 0.27, 0.02);
  const th = b.metropolis ? 0.66 : 0.44;
  k.box(0.18, th, 0.18, c, 0.15, th / 2, -0.05);
  k.cone(0.15, 0.2, 4, roof, 0.15, th + 0.1, -0.05, 0, Math.PI / 4);
  k.box(0.06, 0.08, 0.012, 0x3a3340, 0.15, th - 0.12, 0.041);
  k.box(0.06, 0.08, 0.012, 0x3a3340, -0.12, 0.1, 0.161);
  k.box(0.06, 0.08, 0.012, 0x3a3340, 0.0, 0.1, 0.161);
  if (b.metropolis) {
    const tc = hexNum(TCOL[b.metropolis]);
    k.cyl(0.012, 0.012, 0.26, 4, 0xc99a3f, 0.15, th + 0.3, -0.05);
    k.box(0.14, 0.08, 0.01, tc, 0.22, th + 0.37, -0.05);
    k.cyl(0.2, 0.2, 0.04, 8, 0xf7bb2f, 0.15, 0.02, -0.05);
  }
  if (b.wall) {
    const R = 0.34, side = 2 * R * Math.tan(Math.PI / 8);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + Math.PI / 8, x = Math.cos(a) * R, z = Math.sin(a) * R, ry = -(a + Math.PI / 2);
      k.box(side + 0.02, 0.1, 0.06, P3.stone, x, 0.05, z, ry);
      k.box(0.06, 0.05, 0.065, 0xa49c8e, x, 0.12, z, ry);
    }
    k.box(0.02, 0.1, 0.01, c, R + 0.02, 0.2, 0);
  }
  return k.mesh();
}
function makeBuilding(b, bonus) {
  const c = pcol(b.owner), g = new THREE.Group();
  g.add(b.type === "city" ? makeCity(c, b) : makeSettlement(c));
  // Seafarers island bonus: gold chips under the settlement that earned them.
  if (bonus) { const k = new Kit(); k.cyl(0.2, 0.2, 0.025, 10, 0xf7bb2f, 0.02, 0.0, 0.02); k.cyl(0.17, 0.17, 0.025, 10, 0xe9a21a, -0.03, 0.026, -0.02); g.add(k.mesh()); }
  return g;
}
function makeRoad(c) { const k = new Kit(); k.box(0.64, 0.13, 0.17, c, 0, 0.065, 0); k.box(0.64, 0.02, 0.08, shade(c, 1.18), 0, 0.135, 0); return k.mesh(); }
function makeShip(c, sail = c, hull = 0x8c5c3e, scale = 1) {
  const k = new Kit();
  k.box(0.42, 0.09, 0.17, hull, 0, 0.045, 0);
  k.prism(0.16, 0.17, 0.09, hull, 0.25, 0.045, 0, 0);
  k.box(0.44, 0.03, 0.19, c, 0, 0.1, 0);
  k.cyl(0.012, 0.014, 0.4, 4, 0x6b4a33, 0.02, 0.3, 0);
  k.box(0.015, 0.22, 0.26, sail, 0.04, 0.32, 0);
  k.box(0.06, 0.04, 0.01, c, 0.02, 0.52, 0);
  const m = k.mesh(); m.scale.setScalar(scale); return m;
}
function makeKnight(kn) {
  const pc = pcol(kn.owner), c = kn.active ? pc : mix(pc, 0x7d8590, 0.55), steel = kn.active ? 0xb7c2cd : 0x8f979f;
  const k = new Kit();
  k.cyl(0.12, 0.135, 0.05, 8, c, 0, 0.025, 0);
  k.cyl(0.06, 0.1, 0.22, 7, c, 0, 0.16, 0);
  k.ico(0.07, c, 0, 0.3, 0);
  k.cyl(0.074, 0.08, 0.07, 7, steel, 0, 0.32, 0);
  k.cone(0.074, 0.07, 7, steel, 0, 0.39, 0);
  k.box(0.07, 0.014, 0.02, 0x2a2630, 0, 0.315, 0.072);
  k.box(0.018, 0.07, 0.09, c, 0, 0.43, 0);
  for (let i = 0; i < kn.level; i++) k.torus(0.11 - i * 0.008, 0.02, 0xf7bb2f, 0, 0.065 + i * 0.05, 0);
  const g = new THREE.Group(); g.add(k.mesh());
  if (kn.active) {
    const t = new Kit(); t.cyl(0.013, 0.016, 0.26, 4, 0x6b4a33, 0.12, 0.25, 0.03, 0, 0, -0.15); g.add(t.mesh());
    const flame = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 0), new THREE.MeshBasicMaterial({ color: 0xffa83a }));
    flame.position.set(0.14, 0.41, 0.03); g.add(flame);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: HALO_TEX, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9 }));
    halo.position.copy(flame.position); halo.scale.set(0.5, 0.5, 1); g.add(halo);
    g.userData.torch = { flame, halo, ph: Math.random() * 6 };
  }
  return g;
}
function makeRobber() {
  const k = new Kit();
  k.cyl(0.16, 0.18, 0.05, 8, 0x2a2630, 0, 0.025, 0);
  k.cone(0.15, 0.46, 7, 0x3b3644, 0, 0.27, 0);
  k.ico(0.09, 0x2f2a35, 0, 0.5, 0);
  k.cone(0.11, 0.2, 7, 0x332e3a, 0, 0.6, 0);
  k.box(0.1, 0.03, 0.02, 0x15131a, 0, 0.49, 0.08);
  const g = new THREE.Group(); g.add(k.mesh()); return g;
}
function makePirate() { const g = new THREE.Group(); g.add(makeShip(0x2b2b33, 0x1b1b20, 0x2b2b33, 1.5)); const k = new Kit(); k.box(0.02, 0.06, 0.06, 0xfaf6ee, 0.07, 0.48, 0); k.box(0.02, 0.02, 0.1, 0xfaf6ee, 0.07, 0.42, 0); const s = k.mesh(); s.scale.setScalar(1.5); g.add(s); return g; }
function makeMerchant(c) {
  const k = new Kit();
  k.cyl(0.12, 0.14, 0.05, 8, 0xe8d3aa, 0, 0.025, 0);
  k.cone(0.12, 0.34, 7, c, 0, 0.22, 0);
  k.ico(0.075, 0xf1d2b0, 0, 0.42, 0);
  k.cyl(0.13, 0.13, 0.02, 8, 0xc9925f, 0, 0.47, 0); k.cyl(0.07, 0.08, 0.08, 8, 0xc9925f, 0, 0.51, 0);
  k.box(0.14, 0.1, 0.08, 0x8c5c3e, 0.13, 0.16, 0);
  const g = new THREE.Group(); g.add(k.mesh()); return g;
}
function makeLongship() {
  const k = new Kit(), wood = 0x9a6a45, dk = 0x6b4a33;
  k.box(1.3, 0.14, 0.32, wood, 0, 0.07, 0);
  k.box(1.36, 0.04, 0.36, dk, 0, 0.15, 0);
  [[0.68, 0.14], [0.76, 0.24], [0.82, 0.36], [0.85, 0.48]].forEach(([x, y]) => k.box(0.12, 0.12, 0.12, dk, x, y, 0));
  k.box(0.16, 0.08, 0.09, 0x2e6b3a, 0.92, 0.54, 0); k.box(0.03, 0.06, 0.03, 0xe55a50, 1.0, 0.5, 0);
  [[-0.68, 0.14], [-0.75, 0.25], [-0.78, 0.36]].forEach(([x, y]) => k.box(0.11, 0.11, 0.11, dk, x, y, 0));
  for (let i = 0; i < 6; i++) { const x = -0.5 + i * 0.2, c = [0xe55a50, 0xf9d458, 0xfaf6ee][i % 3];
    [-1, 1].forEach((s) => { k.cyl(0.07, 0.07, 0.025, 8, c, x, 0.17, s * 0.185, Math.PI / 2); k.box(0.02, 0.02, 0.28, 0xc9925f, x + 0.1, 0.05, s * 0.3, 0, s * 0.5); }); }
  k.cyl(0.02, 0.025, 0.9, 5, dk, 0, 0.6, 0);
  for (let i = 0; i < 5; i++) k.box(0.015, 0.5, 0.11, i % 2 ? 0xfaf6ee : 0xd2453a, 0.03, 0.72, -0.22 + i * 0.11);
  k.box(0.02, 0.02, 0.6, dk, 0.03, 0.98, 0);
  const g = new THREE.Group(); const m = k.mesh(); m.scale.setScalar(1.15); g.add(m); return g;
}

const pm = { b: {}, r: {}, k: {} };
let robberObj = null, pirateObj = null, merchantObj = null, longship = null, bobbers = [], torches = [];
let robberAt = null, pirateAt = null, merchantSig = null, barbShown = 0;
export const vpos = (vid) => { const v = geo.vertices[vid]; return wpos(v.x, v.y, TOP); };
function epos(e, kind) {
  if (kind === "ship") {
    const p = wpos(e.x, e.y, 0.02), sea = e.hexes.map((id) => geo.hexes[id]).filter((h) => !h.land);
    if (sea.length === 1) { const sc = wpos(sea[0].x, sea[0].y); p.add(sc.sub(p).setY(0).multiplyScalar(0.2)); }
    return p;
  }
  return wpos(e.x, e.y, TOP);
}
export const robberPos = (hid) => { const h = geo.hexes[hid]; return wpos(h.x, h.y, TOP).add(new THREE.Vector3(0.42, 0, -0.08)); };
const piratePos = (hid) => { const h = geo.hexes[hid]; return wpos(h.x, h.y, 0.02); };
const merchantPos = (hid) => { const h = geo.hexes[hid]; return wpos(h.x, h.y, TOP).add(new THREE.Vector3(-0.42, 0, 0.12)); };
export const hexPos = (hid, h = TOP) => { const x = geo.hexes[hid]; return wpos(x.x, x.y, h); };

function clearPieces() {
  pieces.clear(); pm.b = {}; pm.r = {}; pm.k = {}; bobbers = []; torches = [];
  robberObj = pirateObj = merchantObj = longship = null; robberAt = pirateAt = merchantSig = null;
}
/**
 * Brings the 3D pieces in line with `b` (game.board). New or changed pieces pop in when `animate`;
 * the robber, pirate and merchant travel to their new hex. `bonus` is the set of island-bonus vertex ids.
 */
export function syncPieces(b, { animate = true, bonus = new Set() } = {}) {
  if (!geo) return;
  for (const [vid, bd] of Object.entries(b.buildings)) {
    const sig = `${bd.type}|${bd.owner}|${bd.wall}|${bd.metropolis}|${bonus.has(+vid)}`, old = pm.b[vid];
    if (old && old.sig === sig) continue;
    const g = makeBuilding(bd, bonus.has(+vid)); g.scale.setScalar(1.4); g.userData.s = 1.4; g.position.copy(vpos(vid)); g.rotation.y = ((String(vid).length * 7) % 5) * 0.4 - 0.8;
    if (old) pieces.remove(old.obj);
    pieces.add(g); pm.b[vid] = { sig, obj: g };
    if (animate) { pop(g); dust(g.position); if (old && old.sig.startsWith("city") && bd.type === "settlement") quake(g.position); }
  }
  for (const vid of Object.keys(pm.b)) if (!b.buildings[vid]) { if (animate) quake(pm.b[vid].obj.position); pieces.remove(pm.b[vid].obj); delete pm.b[vid]; }
  for (const [eid, r] of Object.entries(b.roads)) {
    const sig = `${r.owner}|${r.kind}`, old = pm.r[eid];
    if (old && old.sig === sig) continue;
    const e = geo.edges[eid], c = pcol(r.owner);
    const g = new THREE.Group(); g.add(r.kind === "ship" ? makeShip(c, isLight(colors[r.owner] || "#888888") ? 0xfaf6ee : mix(c, 0xffffff, 0.15)) : makeRoad(c));
    g.position.copy(epos(e, r.kind)); g.rotation.y = -e.angle;
    if (r.kind === "ship") { g.scale.setScalar(1.3); g.userData.s = 1.3; g.rotation.y = -e.angle + ((+eid) % 2 ? 0 : Math.PI); bobbers.push({ o: g, y: g.position.y, ph: (+eid % 7), amp: 1 }); }
    if (old) { pieces.remove(old.obj); bobbers = bobbers.filter((x) => x.o !== old.obj); }
    pieces.add(g); pm.r[eid] = { sig, obj: g };
    if (animate) { pop(g); dust(g.position); }
  }
  for (const eid of Object.keys(pm.r)) if (!b.roads[eid]) { const o = pm.r[eid].obj; if (animate) dust(o.position); pieces.remove(o); bobbers = bobbers.filter((x) => x.o !== o); delete pm.r[eid]; }
  for (const [vid, kn] of Object.entries(b.knights || {})) {
    const sig = `${kn.owner}|${kn.level}|${kn.active}`, old = pm.k[vid];
    if (old && old.sig === sig) continue;
    const g = makeKnight(kn); g.scale.setScalar(1.35); g.userData.s = 1.35; g.position.copy(vpos(vid)); g.rotation.y = 0.3;
    if (old) { pieces.remove(old.obj); torches = torches.filter((t) => t.g !== old.obj); }
    if (g.userData.torch) torches.push({ g, ...g.userData.torch });
    pieces.add(g); pm.k[vid] = { sig, obj: g };
    if (animate) { pop(g); if (kn.active) sparkle(g.position); }
  }
  for (const vid of Object.keys(pm.k)) if (!(b.knights || {})[vid]) { const o = pm.k[vid].obj; if (animate) dust(o.position); pieces.remove(o); torches = torches.filter((t) => t.g !== o); delete pm.k[vid]; }
  if (!robberObj) { robberObj = makeRobber(); robberObj.scale.setScalar(1.35); pieces.add(robberObj); robberObj.position.copy(robberPos(b.robber)); robberAt = b.robber; }
  else if (robberAt !== b.robber) { robberAt = b.robber; if (animate) moveArc(robberObj, robberPos(b.robber), 760, 1.3).then(() => dust(robberObj.position)); else robberObj.position.copy(robberPos(b.robber)); }
  if (b.pirate != null) {
    if (!pirateObj) { pirateObj = makePirate(); pieces.add(pirateObj); pirateObj.position.copy(piratePos(b.pirate)); pirateObj.rotation.y = 2.4; bobbers.push({ o: pirateObj, y: 0.02, ph: 1, amp: 1.3 }); pirateAt = b.pirate; }
    else if (pirateAt !== b.pirate) { pirateAt = b.pirate; if (animate) sail(pirateObj, piratePos(b.pirate), 1100); else pirateObj.position.copy(piratePos(b.pirate)); }
  }
  const msig = b.merchant ? `${b.merchant.hex}|${b.merchant.owner}` : null;
  if (msig !== merchantSig) {
    if (merchantObj) pieces.remove(merchantObj);
    merchantObj = null; merchantSig = msig;
    if (b.merchant) { merchantObj = makeMerchant(pcol(b.merchant.owner)); merchantObj.scale.setScalar(1.3); merchantObj.userData.s = 1.3; merchantObj.position.copy(merchantPos(b.merchant.hex)); pieces.add(merchantObj); if (animate) { pop(merchantObj); sparkle(merchantObj.position); } }
  }
  if (opts.ck && !longship) { longship = makeLongship(); pieces.add(longship); longship.position.copy(buoyPos[barbShown]); longship.rotation.y = Math.PI; bobbers.push({ o: longship, y: 0, ph: 2, amp: 1.6 }); }
}
/** The longship's place on the barbarian lane, 0 to 7. */
export async function setBarbarian(pos, animate = true) {
  pos = Math.max(0, Math.min(7, pos));
  if (pos === barbShown && longship) return;
  barbShown = pos;
  if (!longship) return;
  if (animate) await sail(longship, buoyPos[pos], 900, false); else longship.position.copy(buoyPos[pos]);
}

/* ---------- tweens & effects ---------- */
let tweens = [];
export const ease = { out: (t) => 1 - (1 - t) ** 3, inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), back: (t) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2 };
export function tween(ms, fn) { return new Promise((res) => { if (reduced) ms = Math.min(ms, 60); tweens.push({ t0: performance.now(), ms, fn, res }); }); }
function clearTweens() { tweens.forEach((t) => t.res()); tweens = []; }
function pop(g) { const y = g.position.y, s0 = g.userData.s || 1; g.scale.setScalar(0.01); tween(620, (t) => { const e = ease.back(t); g.scale.setScalar(Math.max(0.01, e) * s0); g.position.y = y + (1 - ease.out(t)) * 0.6; }); }
const dustMat = new THREE.MeshLambertMaterial({ color: 0xf3ead8, transparent: true });
export function dust(p, n = 8, col) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 0), col ? new THREE.MeshLambertMaterial({ color: col, transparent: true }) : dustMat.clone());
    const a = (i / n) * Math.PI * 2; m.position.copy(p); fx.add(m);
    tween(700, (t) => { const e = ease.out(t); m.position.set(p.x + Math.cos(a) * e * 0.45, p.y + 0.05 + Math.sin(t * Math.PI) * 0.15, p.z + Math.sin(a) * e * 0.45); m.scale.setScalar(1 + e); m.material.opacity = 1 - t; }).then(() => fx.remove(m));
  }
}
export function sparkle(p) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: HALO_TEX, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.position.copy(p).add(new THREE.Vector3(0, 0.35, 0)); fx.add(s);
  tween(800, (t) => { s.scale.setScalar(0.4 + ease.out(t) * 1.6); s.material.opacity = 1 - t; }).then(() => fx.remove(s));
}
export function quake(p) { dust(p, 12, 0x8b8378); }
function hop(obj) { if (!obj) return; const y = obj.position.y; tween(420, (t) => { obj.position.y = y + Math.sin(t * Math.PI) * 0.22; const s0 = obj.userData.s || 1; obj.scale.set(s0 * (1 + Math.sin(t * Math.PI * 2) * 0.08), s0 * (1 - Math.sin(t * Math.PI * 2) * 0.08), s0 * (1 + Math.sin(t * Math.PI * 2) * 0.08)); }).then(() => { obj.position.y = y; obj.scale.setScalar(obj.userData.s || 1); }); }
export const hopBuilding = (vid) => hop(pm.b[vid]?.obj);
export const knightSparkle = (seat) => Object.entries(pm.k).forEach(([vid, o]) => { if (o.sig.startsWith(seat + "|")) sparkle(o.obj.position); });
export const quakeAt = (vid) => quake(vpos(vid));
function moveArc(obj, to, ms, h) { const from = obj.position.clone(); return tween(ms, (t) => { const e = ease.inOut(t); obj.position.lerpVectors(from, to, e); obj.position.y = from.y + (to.y - from.y) * e + Math.sin(e * Math.PI) * h; }); }
function sail(obj, to, ms, face = true) {
  const from = obj.position.clone(), d = to.clone().sub(from);
  if (face && d.length() > 0.01) { const r0 = obj.rotation.y, r1 = Math.atan2(-d.z, d.x); const dr = ((r1 - r0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI; tween(Math.min(500, ms), (t) => { obj.rotation.y = r0 + dr * ease.out(t); }); }
  const b = bobbers.find((x) => x.o === obj);
  return tween(ms, (t) => { const e = ease.inOut(t); obj.position.x = from.x + d.x * e; obj.position.z = from.z + d.z * e; if (b) b.y = from.y + d.y * e; });
}

/* ---------- camera ---------- */
let camHome = null, camBusy = false, lastInteract = performance.now(), driftPh = 0;
let REGION = { x: 296, y: 72, w: 848, h: 600 };
export let hudScale = 1, hudLeft = 0, hudTop = 0;
const hud = document.querySelector("#hud");
export function layout() {
  const w = innerWidth, h = innerHeight;
  hudScale = Math.min(w / 1440, h / 900); hudLeft = (w - 1440 * hudScale) / 2; hudTop = (h - 900 * hudScale) / 2;
  hud.style.transform = `translate(${hudLeft}px,${hudTop}px) scale(${hudScale})`;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const rcx = hudLeft + (REGION.x + REGION.w / 2) * hudScale, rcy = hudTop + (REGION.y + REGION.h / 2) * hudScale;
  camera.setViewOffset(w, h, w / 2 - rcx, h / 2 - rcy, w, h);
  camera.updateProjectionMatrix();
}
/** The free stretch of the HUD the board must fit into, in 1440x900 layout pixels. */
export function setRegion(r) { REGION = r; frameCamera(); }
export function frameCamera() {
  layout();
  if (!geo) return;
  const w = innerWidth, h = innerHeight, rw = REGION.w * hudScale, rh = REGION.h * hudScale;
  const tv = Math.tan((camera.fov * Math.PI) / 360), th = tv * camera.aspect, phi = 0.66;
  const bw = 2 * HW + 1.2, bd = 2 * HH + 3.2;
  const d = Math.max((bw * w) / (2 * th * rw), (bd * Math.cos(phi) * h) / (2 * tv * rh)) * 0.9;
  const target = new THREE.Vector3(0, 0, -0.8);
  // Refine the estimate by projecting what has to stay visible (the frame, and the barbarian lane behind it)
  // and pulling the camera back or sliding it until that fits the free region between the panels.
  const edge = 0.5, far = opts.ck ? -HH - 1.9 : -HH - edge;
  const must = [[-HW - edge, 0.3, far], [HW + edge, 0.3, far], [-HW - edge, 0.3, HH + edge], [HW + edge, 0.3, HH + edge], [0, opts.ck ? 1.2 : 0.6, far]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
  let dist = d;
  for (let pass = 0; pass < 6; pass++) {
    camera.position.copy(target).add(new THREE.Vector3().setFromSphericalCoords(dist, phi, 0)); camera.lookAt(target); camera.updateMatrixWorld();
    const pts = must.map((v) => v.clone().project(camera)), ys = pts.map((q) => ((1 - q.y) / 2) * h), xs = pts.map((q) => ((q.x + 1) / 2) * w);
    const top = Math.min(...ys), bottom = Math.max(...ys), left = Math.min(...xs), right = Math.max(...xs);
    const unit = Math.abs(new THREE.Vector3(0, 0, target.z + 1).project(camera).y - target.clone().project(camera).y) * h / 2;
    target.z += ((top + bottom) / 2 - (hudTop + (REGION.y + REGION.h / 2) * hudScale)) / unit;
    dist *= Math.max(0.9, Math.max((bottom - top) / (rh - 16 * hudScale), (right - left) / (rw + 50 * hudScale)));
  }
  controls.target.copy(target);
  camera.position.copy(target).add(new THREE.Vector3().setFromSphericalCoords(dist, phi, 0));
  controls.minDistance = dist * 0.5; controls.maxDistance = dist * 1.2;
  camHome = { pos: camera.position.clone(), target: target.clone() };
  controls.update();
  sun.target.position.set(0, 0, 0); sun.position.set(-12, 24, 13);
}
export const onCameraStart = [];
controls.addEventListener("start", () => { lastInteract = performance.now(); onCameraStart.forEach((f) => f()); });
async function camTo(pos, target, ms) {
  camBusy = true; controls.enabled = false; onCameraStart.forEach((f) => f());
  const p0 = camera.position.clone(), t0 = controls.target.clone();
  await tween(ms, (t) => { const e = ease.inOut(t); camera.position.lerpVectors(p0, pos, e); controls.target.lerpVectors(t0, target, e); camera.lookAt(controls.target); });
}
function camRelease() { camBusy = false; controls.enabled = true; lastInteract = performance.now(); }

/** The barbarian landing: the camera follows the longship to the main island's coast. Resolves once it is there. */
export async function barbariansLand() {
  const coast = new THREE.Vector3(MAINX + 0.4, 0, MAINTOP - 1.25);
  const dir = camera.position.clone().sub(controls.target);
  const camT = coast.clone().add(new THREE.Vector3(0, 0, 1.2));
  const camP = camT.clone().add(dir.clone().multiplyScalar(0.55));
  const saved = { pos: camera.position.clone(), target: controls.target.clone() };
  camTo(camP, camT, 1700);
  if (longship) await sail(longship, coast, 2100); else await new Promise((r) => setTimeout(r, 1700));
  return async () => {
    barbShown = 0;
    if (longship) { longship.position.copy(buoyPos[0]).add(new THREE.Vector3(3, 0, -1)); longship.rotation.y = Math.PI; sail(longship, buoyPos[0], 1400, false); }
    await camTo(saved.pos, saved.target, 1400);
    camRelease();
  };
}

/* ---------- picking ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let mode = null, hovered = null;
const MK = { v: 0xffd230, e: 0xffd230, robber: 0xffb02e, pirate: 0x7ee3ff, k: 0x9effa0, bad: 0xff6b5a, hex: 0xffd230, ship: 0x1f5bff, road: 0xffd230 };
export const markerMode = () => mode;
/**
 * Glowing, clickable spots. `kind` is "v" (vertex), "e" (edge) or "hex"; each item is { id, pos, angle?, type? }.
 * `onPick(id, type)` runs on a click. Escape cancels unless `forced`.
 */
export function showMarkers(kind, items, onPick, { key = null, forced = false, tint = null } = {}) {
  clearMarkers();
  mode = { kind, onPick, forced, key };
  items.forEach(({ id, pos, angle, type }) => {
    const col = MK[tint || type || kind];
    const g = new THREE.Group(); g.position.copy(pos); g.userData = { id, type: type || kind };
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, depthWrite: false });
    let vis;
    if (kind === "e") { vis = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.16), mat); vis.rotation.y = -angle; vis.position.y = 0.04; }
    else if (kind === "hex") { const thin = type === "pirate"; vis = new THREE.Mesh(new THREE.TorusGeometry(thin ? 0.42 : 0.6, thin ? 0.03 : 0.06, 6, 6), mat); if (thin) mat.opacity = 0.55; vis.rotation.x = Math.PI / 2; vis.rotation.z = Math.PI / 6; vis.position.y = 0.06; }
    else { vis = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 16), mat); vis.position.y = 0.04; }
    vis.renderOrder = 5; g.add(vis);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: HALO_TEX, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }));
    halo.position.y = 0.12; halo.scale.setScalar(kind === "hex" ? 1.0 : 0.85); if (type === "pirate") halo.visible = false; g.add(halo);
    const hit = new THREE.Mesh(kind === "hex" ? new THREE.CylinderGeometry(0.8, 0.8, 0.3, 6) : new THREE.SphereGeometry(kind === "e" ? 0.2 : 0.22, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.1; g.add(hit);
    g.userData.vis = vis; g.userData.halo = halo; g.userData.ph = Math.random() * 6;
    markers.add(g);
  });
}
export function clearMarkers() { markers.clear(); mode = null; hovered = null; canvas.style.cursor = ""; }
function pickAt(ev) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(markers.children, true)[0];
  if (!hit) return null; let o = hit.object; while (o && o.parent !== markers) o = o.parent; return o;
}
let downAt = null;
canvas.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; lastInteract = performance.now(); });
canvas.addEventListener("pointerup", (e) => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
  if (!mode) return; const g = pickAt(e); if (!g) return;
  const m = mode; clearMarkers(); m.onPick(g.userData.id, g.userData.type);
});
canvas.addEventListener("pointermove", (e) => { if (!mode) return; const g = pickAt(e); hovered = g; canvas.style.cursor = g ? "pointer" : ""; });
/** Screen points of the current markers, for tests and tools. */
export const markerScreens = () => markers.children.map((m) => { const p = toScreen(m.getWorldPosition(new THREE.Vector3())); return [Math.round(p.x), Math.round(p.y), m.userData.type, m.userData.id]; });

/* ---------- water ---------- */
const WATER_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const DROP_GEO = new THREE.IcosahedronGeometry(1, 0);
export const RING_GEO = new THREE.RingGeometry(0.8, 1, 18);
const RING_THIN = new THREE.RingGeometry(0.93, 1, 18);
const CROWN_GEO = new THREE.CylinderGeometry(1, 0.66, 1, 7, 1, true); CROWN_GEO.translate(0, 0.5, 0);
export const sea = { ripples: [], floaters: [], sceneRect: null };
export function waterPoint(sx, sy) {
  const r = sea.sceneRect || canvas.getBoundingClientRect();
  ndc.set(((sx - r.left) / r.width) * 2 - 1, -((sy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.ray.intersectPlane(WATER_PLANE, new THREE.Vector3());
}
/** Distance from a water-plane point to the nearest land hex centre, in hex units. */
export function landClearance(p) { let d = 99; if (geo) for (const h of geo.hexes) if (h.land) d = Math.min(d, Math.hypot(p.x + CX - h.x, p.z + CY - h.y)); return d; }
export const onLand = (p) => landClearance(p) < 0.95;
export function foamRing(p, r0, r1, opacity, ms, thin = false) {
  const m = new THREE.Mesh(thin ? RING_THIN : RING_GEO, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.09, p.z); m.renderOrder = 3; m.scale.setScalar(r0); fx.add(m);
  return tween(ms, (t) => { m.scale.setScalar(r0 + (r1 - r0) * ease.out(t)); m.material.opacity = opacity * (1 - t) ** 1.4; }).then(() => { fx.remove(m); m.material.dispose(); });
}
/** A die hits the water at p: droplets, a foam ring, two ripples and a crown, sized by k (impact 0..1) and R (the die's half width). */
export function splash(p, k, R) {
  const drops = Math.round(14 + 20 * k);
  for (let i = 0; i < drops; i++) {
    const m = new THREE.Mesh(DROP_GEO, new THREE.MeshLambertMaterial({ color: 0xf2fcff, emissive: 0x7fcfe6, emissiveIntensity: 0.35, transparent: true }));
    const a = Math.random() * Math.PI * 2, out = (0.5 + Math.random() * 1.6) * (0.6 + k) * R, up = (2.6 + Math.random() * 3) * (0.55 + 0.6 * k);
    const size = (0.09 + Math.random() * 0.12) * (0.8 + 0.5 * k) * R, air = (2 * up) / 9.5;
    m.scale.setScalar(size); fx.add(m);
    tween(air * 1000 + 60, (t) => {
      const s = t * air;
      m.position.set(p.x + Math.cos(a) * (R * 0.75 + out * s), 0.05 + up * s - 4.75 * s * s, p.z + Math.sin(a) * (R * 0.75 + out * s));
      m.rotation.set(s * 5, s * 3, 0); m.material.opacity = t > 0.8 ? (1 - t) * 5 : 1;
    }).then(() => { fx.remove(m); m.material.dispose(); });
  }
  foamRing(p, R * 0.8, R * (1.7 + 1.5 * k), 0.95, 850);
  setTimeout(() => foamRing(p, R, R * (2.3 + 1.9 * k), 0.5, 1250, true), 150);
  setTimeout(() => foamRing(p, R, R * (2.8 + 2.3 * k), 0.32, 1550, true), 340);
  const crown = new THREE.Mesh(CROWN_GEO, new THREE.MeshLambertMaterial({ color: 0xf4fdff, emissive: 0x8fd3ea, emissiveIntensity: 0.3, transparent: true, opacity: 0.85, side: THREE.DoubleSide, flatShading: true, depthWrite: false }));
  crown.position.set(p.x, 0.02, p.z); fx.add(crown);
  tween(420 + 220 * k, (t) => { const w = R * (0.95 + 0.7 * ease.out(t)); crown.scale.set(w, Math.max(0.01, R * (0.5 + 0.9 * k) * Math.sin(Math.PI * Math.min(1, t * 1.15))), w); crown.material.opacity = 0.85 * (1 - t); }).then(() => { fx.remove(crown); crown.material.dispose(); });
  sea.ripples.push({ x: p.x, z: p.z, t0: performance.now() / 1000, amp: 0.05 + 0.13 * k, life: 1.6 + k });
}
/** A foam collar that keeps a landed die company until `remove` is called. */
export function collar(p) {
  const m = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.09, p.z); m.renderOrder = 3; fx.add(m);
  return { mesh: m, remove: () => { fx.remove(m); m.material.dispose(); } };
}
export const tableTop = (p) => new THREE.Vector3(p.x, TOP + 0.02, p.z);

export function toScreen(v) { const p = v.clone().project(camera); const r = canvas.getBoundingClientRect(); return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height }; }

/** Replaces the whole board: a new game, a new number layout (Inventor), or the lobby preview. */
export function setBoard(g, numbers, o) {
  geo = g; opts = { ck: !!o.ck, seafarers: !!o.seafarers };
  clearTweens(); clearMarkers(); clearPieces(); fx.clear(); sea.ripples = []; sea.floaters = [];
  barbShown = Math.max(0, Math.min(7, o.barbarian ?? 0));
  buildBoard(g, numbers);
  frameCamera();
}
/** The Inventor swapped two tokens: rebuild the terrain, keep the pieces. */
export function setNumbers(numbers) { if (!geo) return; buildBoard(geo, numbers); }
export function setColors(c) { colors = c; }
export const hasBoard = () => !!geo;

/* ---------- loop ---------- */
export const liveDice = { count: 0 };
const sph = new THREE.Spherical(), off = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  const t = now / 1000;
  for (let i = tweens.length - 1; i >= 0; i--) { const tw = tweens[i], k = Math.min(1, (now - tw.t0) / tw.ms); tw.fn(k); if (k >= 1) { tweens.splice(i, 1); tw.res(); } }
  if (water) {
    const a = water.geometry.getAttribute("position"), arr = a.array;
    sea.ripples = sea.ripples.filter((r) => t - r.t0 < r.life);
    const wz = water.position.z;
    for (let i = 0; i < arr.length; i += 3) {
      const x = waterBase[i], z = waterBase[i + 2];
      let y = Math.sin(x * 0.9 + t * 1.1) * 0.035 + Math.sin(z * 1.3 - t * 0.8 + x * 0.3) * 0.03;
      for (const r of sea.ripples) {
        const dx = x - r.x, dz = z + wz - r.z, age = t - r.t0, reach = age * 2.4 + 1.3;
        if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
        const w = Math.hypot(dx, dz) - age * 2.4;
        if (w < 1.3 && w > -1.3) y += r.amp * Math.cos(w * 2.4) * (1 - Math.abs(w) / 1.3) * (1 - age / r.life);
      }
      arr[i + 1] = y;
    }
    a.needsUpdate = true; foamMat.opacity = 0.45 + Math.sin(t * 1.6) * 0.15;
  }
  sea.floaters.forEach((f) => {
    const s = Math.min(1, (t - f.born) * 2.5);
    f.collar.mesh.scale.setScalar(f.R * (1.3 + Math.sin(t * 2.2 + f.phase) * 0.06));
    f.collar.mesh.material.opacity = s * (0.5 + Math.sin(t * 2.2 + f.phase) * 0.14);
    if (t > f.next) { f.next = t + 1.9; foamRing(f.p, f.R * 1.3, f.R * 2.3, 0.3, 1600, true); sea.ripples.push({ x: f.p.x, z: f.p.z, t0: t, amp: 0.035, life: 1.4 }); }
  });
  bobbers.forEach((b) => { b.o.position.y = b.y + Math.sin(t * 1.7 + b.ph) * 0.025 * b.amp; b.o.rotation.z = Math.sin(t * 1.3 + b.ph) * 0.05 * b.amp; b.o.rotation.x = Math.cos(t * 1.1 + b.ph) * 0.03 * b.amp; });
  torches.forEach((tc) => { const f = 1 + Math.sin(t * 13 + tc.ph) * 0.12 + Math.sin(t * 23 + tc.ph) * 0.08; tc.flame.scale.set(1, f * 1.2, 1); tc.halo.scale.setScalar(0.5 * f); });
  goldGlows.forEach((g) => { const p = 0.5 + Math.sin(t * 2.2) * 0.5; g.light.intensity = 1.6 + p * 1.6; g.sp.material.opacity = 0.35 + p * 0.35; if (g.mesh) g.mesh.material.emissiveIntensity = 0.5 + p * 0.6; });
  markers.children.forEach((m) => { const s = 1 + Math.sin(t * 5 + m.userData.ph) * 0.1 + (m === hovered ? 0.3 : 0); m.userData.vis.scale.setScalar(s); if (m.userData.type === "pirate") m.userData.vis.material.opacity = m === hovered ? 1 : 0.5; m.userData.halo.material.opacity = m === hovered ? 1 : 0.55 + Math.sin(t * 5 + m.userData.ph) * 0.2; });
  const az = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  tokens.forEach((g) => { g.rotation.y = az; });
  if (!camBusy && now - lastInteract > 4500 && !reduced && !liveDice.count) {
    const dp = 0.0035, a0 = Math.sin(driftPh), a1 = Math.sin(driftPh + dp); driftPh += dp;
    off.copy(camera.position).sub(controls.target); sph.setFromVector3(off); sph.theta += (a1 - a0) * 0.09; sph.phi += (Math.cos(driftPh * 0.7 + dp) - Math.cos(driftPh * 0.7)) * 0.02;
    off.setFromSpherical(sph); camera.position.copy(controls.target).add(off);
  }
  if (!camBusy) controls.update();
  renderer.render(scene, camera);
}
addEventListener("resize", () => frameCamera());
requestAnimationFrame(frame);

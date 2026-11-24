/* Terrace Cliffs: three stepped terraces of square-cut, faceted pale-stone blocks capped with flat grass, after machi-koro-2/src/client/city3d/island.ts.
   Every facet is one solid colour; the water mirrors the island with a second, flipped render pass.
   Each box splits into one lane per seat, for two to five seats. */
import * as THREE from 'https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.module.min.js';
import { OPEN, SEAT_IDS } from './scenario.js';

export const QS = new URLSearchParams(location.search);
export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
export const PCOL = { p1: '#ff4cab', p2: '#269dff', p3: '#ff8a1f', p4: '#36b86a', p5: '#9a6cf0' };
export const PSHAPE = { p1: 'round', p2: 'point', p3: 'square', p4: 'drum', p5: 'diamond' };
export const PSHAPE_NAME = { p1: 'Round caps', p2: 'Pointed hats', p3: 'Square caps', p4: 'Drum hats', p5: 'Diamond caps' };
export { THREE };

export const Scene = (() => {
  const canvas = document.querySelector('#scene'), holder = document.querySelector('#board'), overlay = document.querySelector('#overlay');
  const api = { fast: false, onHover: null, onPick: null, ready: false, seats: SEAT_IDS.slice(0, 3) };
  const still = () => REDUCED.matches || QS.get('noanim') === '1' || api.fast;

  /* ---------- world layout: terraces, rows of boxes, roads, stairs ---------- */
  const SAND = 0.16, LY = 0.75, MY = 2.05, TY = 3.35;
  const TERRACES = [
    { id: 'lower', x0: -21.2, x1: 14.0, z0: -2, z1: 13.6, y: LY },
    { id: 'middle', x0: -19.0, x1: 14.4, z0: -13.2, z1: 5.4, y: MY },
    { id: 'top', x0: -13.4, x1: 10.4, z0: -12.6, z1: -2.8, y: TY },
  ];
  const BEACHES = [{ x0: -22.5, x1: 15.0, z0: -2, z1: 14.9 }, { x0: -20.3, x1: 15.0, z0: -14.4, z1: 6 }, { x0: 19.6, x1: 22.4, z0: -14.0, z1: 0.4 }, { x0: 15.0, x1: 22.4, z0: -14.4, z1: -12.4 }, { x0: 15.0, x1: 22.4, z0: -1.0, z1: 0.9 }];
  const LAGOON = { x0: 15.0, x1: 19.6, z0: -12.4, z1: -1.0 };
  const ZL = 12.4, ZM = 4.3, ZT = -3.9, RL = 9.8, RM = 1.6, RT = -6.6;
  const B = (x, z, w, d, roadZ, label, level, extra = {}) => ({ x, z, w, d, road: [x, roadZ], label, level, cols: 1, rows: 3, lanes: 3, ...extra });
  const BOXES = {
    storehouse: B(-16.6, RL, 5.2, 3.2, ZL, 'Storehouse', LY),
    forest: B(-10.6, RL, 5.2, 3.2, ZL, 'Forest', LY),
    'tax-stand': B(-3.6, RL, 4.6, 3.2, ZL, 'Tax Stand', LY),
    mines: B(2.4, RL, 5.2, 3.2, ZL, 'Mines', LY),
    quarry: B(10.8, RL, 5.2, 3.2, ZL, 'Quarry', LY),
    workshop: B(-15.0, RM, 5.2, 3.2, ZM, 'Workshop', MY),
    'town-centre': B(-8.2, RM, 5.2, 3.2, ZM, 'Town Centre', MY),
    captives: B(-3.6, RM, 3.3, 3.2, ZM, 'Captured', MY, { passive: true }),
    guildhall: B(1.0, RM, 5.4, 3.2, ZM, 'Guildhall', MY),
    bm0: B(6.6, RM + 0.3, 1.9, 2.6, ZM, 'Stall 1', MY, { lanes: 1, rows: 1, small: true }),
    bm1: B(8.8, RM + 0.3, 1.9, 2.6, ZM, 'Stall 2', MY, { lanes: 1, rows: 1, small: true }),
    bm2: B(11.0, RM + 0.3, 1.9, 2.6, ZM, 'Stall 3', MY, { lanes: 1, rows: 1, small: true }),
    silversmith: B(-9.2, RT, 5.2, 3.2, ZT, 'Silversmith', TY),
    cathedral: B(-3.0, RT, 4.4, 1.7, ZT, 'Cathedral', TY, { passive: true }),
    guardhouse: B(2.6, RT, 4.6, 3.2, ZT, 'Watch Keep', TY),
    prison: B(7.4, RT, 3.6, 3.2, ZT, 'Prison', TY, { passive: true }),
  };
  /* Stairs run down toward the camera (+z) from an upper terrace's front cliff. */
  const STAIRS = [
    { x: -7.0, zTop: 5.4, yTop: MY, yBot: LY },
    { x: 6.6, zTop: 5.4, yTop: MY, yBot: LY },
    { x: -11.6, zTop: -2.8, yTop: TY, yBot: MY },
    { x: 4.6, zTop: -2.8, yTop: TY, yBot: MY },
  ].map((s) => ({ ...s, w: 1.3, zBot: s.zTop + (s.yTop - s.yBot) * 1.3 }));
  const DOCK = [-23.6, ZL], PIER_Y = 0.5;
  const CHX = BOXES.cathedral.x, CHZ = RT - 3.9;
  const FALL = { z: -9.8, topX: 10.4, edgeX: 14.4 };

  /* road graph */
  const G = new Map();
  const nkey = (x, z) => x.toFixed(1) + ',' + z.toFixed(1);
  const node = (x, z) => { const k = nkey(x, z); if (!G.has(k)) G.set(k, { x, z, k, e: [] }); return k; };
  const link = (a, b) => { G.get(a).e.push(b); G.get(b).e.push(a); };
  const row = (z, xs) => xs.forEach((x, i) => { node(x, z); if (i) link(nkey(xs[i - 1], z), nkey(x, z)); });
  const rowXs = (rz, extra) => [...new Set([...Object.values(BOXES).filter((b) => b.road[1] === rz).map((b) => b.x), ...extra])].sort((a, b) => a - b);
  row(ZL, rowXs(ZL, [DOCK[0], -7.0, 6.6]));
  row(ZM, rowXs(ZM, [-7.0, 6.6, -11.6, 4.6]));
  row(ZT, rowXs(ZT, [-11.6, 4.6]));
  for (const x of [-7.0, 6.6]) link(nkey(x, ZL), nkey(x, ZM));
  for (const x of [-11.6, 4.6]) link(nkey(x, ZM), nkey(x, ZT));
  const ROADS = []; for (const n of G.values()) for (const k of n.e) if (n.k < k) { const m = G.get(k); ROADS.push([n.x, n.z, m.x, m.z]); }
  function route(a, b) {
    const dist = new Map([[a, 0]]), prev = new Map(), open = new Set([a]);
    while (open.size) {
      let cur = null; for (const k of open) if (cur === null || dist.get(k) < dist.get(cur)) cur = k;
      open.delete(cur); if (cur === b) break;
      const n = G.get(cur);
      for (const k of n.e) { const m = G.get(k), nd = dist.get(cur) + Math.abs(n.x - m.x) + Math.abs(n.z - m.z); if (nd < (dist.get(k) ?? 1e9)) { dist.set(k, nd); prev.set(k, cur); open.add(k); } }
    }
    const out = []; for (let k = b; k !== undefined; k = prev.get(k)) out.unshift(G.get(k)); return out;
  }

  /* ---------- ground height: the terraces are flat, stairs are ramps for walking ---------- */
  const lerp = (a, b, t) => a + (b - a) * t;
  const inRect = (r, x, z, pad = 0) => x >= r.x0 + pad && x <= r.x1 - pad && z >= r.z0 + pad && z <= r.z1 - pad;
  const terraceAt = (x, z) => { for (let i = TERRACES.length - 1; i >= 0; i--) if (inRect(TERRACES[i], x, z)) return TERRACES[i]; return null; };
  function gh(x, z) {
    for (const s of STAIRS) if (Math.abs(x - s.x) < s.w / 2 && z >= s.zTop && z <= s.zBot) return lerp(s.yTop, s.yBot, (z - s.zTop) / (s.zBot - s.zTop));
    const t = terraceAt(x, z); if (t) return t.y;
    return BEACHES.some((r) => inRect(r, x, z)) ? SAND : 0;
  }
  const deckY = (x, z) => (x < TERRACES[0].x0 && x > DOCK[0] - 1.4 && Math.abs(z - ZL) < 0.7 ? PIER_Y : -9);
  const walkY = (x, z) => Math.max(gh(x, z), deckY(x, z));
  function roadDist(x, z) {
    let best = 9;
    for (const [x1, z1, x2, z2] of ROADS) {
      const dx = x2 - x1, dz = z2 - z1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - x1 - dx * t, z - z1 - dz * t));
    }
    return best;
  }

  /* ---------- renderer, lights, camera ---------- */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.autoClear = false;
  const scene = new THREE.Scene(), world = new THREE.Group(); scene.add(world);
  const SKY = { light: 0xa9d6ee, dark: 0x1c2a35 };
  /* The sky is the clear colour, not scene.background: a Color background forces a clear on every render and would wipe the mirrored pass. */
  renderer.setClearColor(SKY.light); scene.fog = new THREE.Fog(SKY.light, 90, 190);
  const camera = new THREE.PerspectiveCamera(30, 1.5, 0.5, 400);
  const hemi = new THREE.HemisphereLight(0xf4fbff, 0xc9bfa8, 1.7); world.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.3);
  sun.position.set(-14, 30, 18); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 24, bottom: -24, near: 1, far: 90 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; world.add(sun, sun.target);

  const view = { az: 0, pol: 0.62, zoom: 1 }, goal = { az: 0, pol: 0.62, zoom: 1 }, TARGET = new THREE.Vector3(-1.8, 1.4, 0.6);
  let fitDist = 60, camDirty = true;
  function placeCamera() {
    const d = fitDist * view.zoom, s = Math.sin(view.pol);
    camera.position.set(TARGET.x + d * s * Math.sin(view.az), TARGET.y + d * Math.cos(view.pol), TARGET.z + d * s * Math.cos(view.az));
    camera.lookAt(TARGET); camera.updateMatrixWorld(); camDirty = true;
  }
  function resize() {
    const w = holder.clientWidth, h = holder.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    const tv = Math.tan(Math.PI / 12);
    fitDist = Math.max(25.8 / (tv * camera.aspect), (16.2 * Math.cos(0.62) + 3.0) / tv);
    placeCamera();
  }
  new ResizeObserver(resize).observe(holder);

  /* ---------- flat-shaded kit ---------- */
  const LAMBERT = new THREE.MeshLambertMaterial({ vertexColors: true });
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
  const PRISM = (() => {
    const A = (x) => [x, -0.5, -0.5], Bq = (x) => [x, -0.5, 0.5], C = (x) => [x, 0.5, 0], L = -0.5, R = 0.5, t = [];
    const tri = (a, b, c) => t.push(...a, ...b, ...c);
    tri(A(R), C(R), Bq(R)); tri(A(L), Bq(L), C(L)); tri(A(L), C(L), C(R)); tri(A(L), C(R), A(R));
    tri(Bq(L), Bq(R), C(R)); tri(Bq(L), C(R), C(L)); tri(A(L), A(R), Bq(R)); tri(A(L), Bq(R), Bq(L));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); return g;
  })();
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  class Kit {
    constructor() { this.parts = []; this.raw = []; this.ox = 0; this.oy = 0; this.oz = 0; }
    at(x, y, z) { this.ox = x; this.oy = y; this.oz = z; return this; }
    add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
      _e.set(rx, ry, rz); _q.setFromEuler(_e); _m.compose(_p.set(x + this.ox, y + this.oy, z + this.oz), _q, _s.set(sx, sy, sz));
      this.parts.push({ geo, color, matrix: _m.clone() }); return this;
    }
    /* A raw triangle in world coordinates, wound so its face points along `out`. */
    tri(a, b, c, color, out) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      this.raw.push(nx * out[0] + ny * out[1] + nz * out[2] >= 0 ? [a, b, c, color] : [a, c, b, color]); return this;
    }
    quad(a, b, c, d, color, out) { return this.tri(a, b, c, color, out).tri(a, c, d, color, out); }
    box(w, h, d, c, x, y, z, ry = 0, rx = 0, rz = 0) { return this.add(BOX, c, x, y, z, rx, ry, rz, w, h, d); }
    cyl(rt, rb, h, seg, c, x, y, z, rx = 0, ry = 0, rz = 0) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z, rx, ry, rz); }
    cone(r, h, seg, c, x, y, z, ry = 0, rx = 0) { return this.add(new THREE.ConeGeometry(r, h, seg), c, x, y, z, rx, ry, 0); }
    ico(r, c, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) { return this.add(new THREE.IcosahedronGeometry(r, 0), c, x, y, z, 0, ry, 0, sx, sy, sz); }
    prism(w, h, d, c, x, y, z, ry = 0) { return this.add(PRISM, c, x, y, z, 0, ry, 0, w, h, d); }
    geometry() {
      const pos = [], col = [], pt = new THREE.Vector3();
      for (const part of this.parts) {
        const flat = part.geo.index ? part.geo.toNonIndexed() : part.geo, srcPos = flat.getAttribute('position');
        _c.set(part.color);
        for (let i = 0; i < srcPos.count; i++) { pt.fromBufferAttribute(srcPos, i).applyMatrix4(part.matrix); pos.push(pt.x, pt.y, pt.z); col.push(_c.r, _c.g, _c.b); }
      }
      for (const [a, b, c, color] of this.raw) { _c.set(color); for (const v of [a, b, c]) { pos.push(...v); col.push(_c.r, _c.g, _c.b); } }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals(); return g;
    }
    mesh(mat = LAMBERT) { const m = new THREE.Mesh(this.geometry(), mat); m.castShadow = true; m.receiveShadow = true; return m; }
  }
  const shade = (hex, k) => { const c = new THREE.Color(hex), hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l * k))); return c.getHex(); };
  const hexNum = (s) => parseInt(s.slice(1), 16);
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const P3 = { pine: 0x3f9a5a, pine2: 0x5cb36f, trunk: 0x8c5c3e, cream: 0xfaf1dd, wood: 0xc9925f, timber: 0x8c5c3e, stone: 0xd6cfc1, stone2: 0xb9b2a5, dark: 0x474b55, slate: 0x5d7fa3, terracotta: 0xc9683f, brick: 0xc8664a, gold: 0xf2b630, red: 0xd84a3f, white: 0xfffaf0, marble: 0xf4f1ea, iron: 0x5a6068, clay: 0xc98058, purple: 0x8d61a2, teal: 0x2f9d94, green: 0x5a8e58 };
  const LAND = { grass: 0x8fd14a, lip: 0x76b83c, hang: 0x5fa83a, cliff: [0xefe5cf, 0xe2d5ba, 0xd6c7a9], sand: 0xf1dfaa, sandSide: 0xe2c98d, road: 0xf2e6c6, boulder: [0x9d968a, 0x8a8478, 0xb0a99b], water: 0x9fd3ee, lagoon: 0x8fdcd4, fall: [0xd8f2fb, 0xb4e2f4, 0xffffff] };

  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), c);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }

  /* ---------- faceted blocks: a square-cut outline extruded into stepped, slightly flared facets ---------- */
  function outline(r, seed, chamfer = 0.7, step = 1.7, jitter = 0.13) {
    const rnd = rng(seed), pts = [];
    const corners = [[r.x0, r.z1], [r.x1, r.z1], [r.x1, r.z0], [r.x0, r.z0]], normals = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    for (let e = 0; e < 4; e++) {
      const [ax, az] = corners[e], [bx, bz] = corners[(e + 1) % 4], n = normals[e], len = Math.hypot(bx - ax, bz - az);
      const ux = (bx - ax) / len, uz = (bz - az) / len, inner = len - chamfer * 2, count = Math.max(1, Math.round(inner / step));
      const dp = normals[(e + 3) % 4], dn = normals[(e + 1) % 4], diag = (a, b) => { const x = a[0] + b[0], z = a[1] + b[1], l = Math.hypot(x, z); return [x / l, z / l]; };
      for (let i = 0; i <= count; i++) {
        const t = chamfer + inner * i / count, j = i === 0 || i === count ? 0 : (rnd() - 0.5) * 2 * jitter;
        const nn = i === 0 ? diag(n, dp) : i === count ? diag(n, dn) : n;
        pts.push({ x: ax + ux * t + n[0] * j, z: az + uz * t + n[1] * j, n: nn, side: e });
      }
    }
    return pts;
  }
  /* Rings from the lip down to the sea: each pushed a little further out, with jittered heights, so every band breaks into flat facets. */
  function block(k, r, top, opts) {
    const { seed, cap, lip = 0, colors, bands, flare = 0.4, hang = 0, overhang = 0.06 } = opts, rnd = rng(seed + 7), pts = outline(r, seed);
    const ringAt = (y, push, wob) => pts.map((p) => { const d = push + (wob ? (rnd() - 0.3) * wob : 0); return [p.x + p.n[0] * d, y + (wob ? (rnd() - 0.5) * wob * 0.6 : 0), p.z + p.n[1] * d]; });
    const capPts = pts.map((p) => [p.x + p.n[0] * overhang, top, p.z + p.n[1] * overhang]), cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    for (let i = 0; i < pts.length; i++) k.tri([cx, top, cz], capPts[i], capPts[(i + 1) % pts.length], cap, [0, 1, 0]);
    const rings = [];
    if (lip) { rings.push(capPts.map(([x, , z]) => [x, top - lip, z])); for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; k.quad(capPts[i], capPts[j], rings[0][j], rings[0][i], opts.lipColor, [pts[i].n[0], 0, pts[i].n[1]]); } }
    else rings.push(capPts);
    const y0 = top - lip;
    for (let b = 1; b <= bands; b++) rings.push(ringAt(y0 * (1 - b / bands), flare * b / bands, b === bands ? 0 : 0.22));
    for (let b = 0; b < bands; b++) {
      const up = rings[b], dn = rings[b + 1], col = colors[b % colors.length];
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length, out = [pts[i].n[0] + pts[j].n[0], 0, pts[i].n[1] + pts[j].n[1]];
        if (rnd() < 0.5) k.tri(up[i], up[j], dn[j], col, out).tri(up[i], dn[j], dn[i], col, out);
        else k.tri(up[i], up[j], dn[i], col, out).tri(up[j], dn[j], dn[i], col, out);
      }
    }
    if (hang) for (const p of pts) {
      if (p.side === 2 || rnd() > hang) continue;
      const h = 0.3 + rnd() * 0.55, rr = 0.16 + rnd() * 0.16, x = p.x + p.n[0] * (overhang + 0.04), z = p.z + p.n[1] * (overhang + 0.04);
      k.add(new THREE.ConeGeometry(rr, h, 4), LAND.hang, x, top - lip - h / 2 + 0.02, z, Math.PI, rnd() * 3, 0, 1, 1, 0.55);
      if (rnd() < 0.5) k.ico(0.16 + rnd() * 0.1, LAND.lip, x - p.n[0] * 0.1, top + 0.05, z - p.n[1] * 0.1, 1.2, 0.7, 1.2, rnd() * 3);
    }
  }

  /* ---------- water, beaches, terraces ---------- */
  let water, lagoon;
  function buildLand() {
    const k = new Kit();
    BEACHES.forEach((r, i) => block(k, r, SAND, { seed: 300 + i, cap: LAND.sand, colors: [LAND.sandSide], bands: 1, flare: 0.5, overhang: 0 }));
    TERRACES.forEach((t, i) => block(k, t, t.y, { seed: 100 + i * 17, cap: LAND.grass, lip: 0.16, lipColor: LAND.lip, colors: LAND.cliff, bands: Math.max(2, Math.round(t.y / 0.62)), flare: 0.45, hang: 0.55 }));
    const land = k.mesh(); land.castShadow = true; world.add(land);
    water = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: LAND.water, transparent: true, opacity: 0.72 }));
    water.rotation.x = -Math.PI / 2; water.receiveShadow = true; scene.add(water);
    const lg = new THREE.PlaneGeometry(LAGOON.x1 - LAGOON.x0 + 0.6, LAGOON.z1 - LAGOON.z0 + 0.6); lg.rotateX(-Math.PI / 2);
    lagoon = new THREE.Mesh(lg, new THREE.MeshLambertMaterial({ color: LAND.lagoon, transparent: true, opacity: 0.88 }));
    lagoon.position.set((LAGOON.x0 + LAGOON.x1) / 2, 0.02, (LAGOON.z0 + LAGOON.z1) / 2); lagoon.receiveShadow = true; scene.add(lagoon);
  }

  /* ---------- roads, stairs, the waterfall ---------- */
  const fallStreaks = [];
  function buildPaths() {
    const k = new Kit();
    for (const [x1, z1, x2, z2] of ROADS) {
      if (z1 !== z2) continue;
      const a = Math.max(Math.min(x1, x2), TERRACES[0].x0 + 0.45), b = Math.max(x1, x2);
      k.box(b - a + 0.9, 0.04, 0.9, LAND.road, (a + b) / 2, gh((a + b) / 2, z1) + 0.02, z1);
    }
    for (const s of STAIRS) {
      const upper = s.yTop === MY ? ZM : ZT, lowerZ = s.yBot === LY ? ZL : ZM;
      k.box(0.9, 0.04, s.zTop - upper, LAND.road, s.x, s.yTop + 0.02, (s.zTop + upper) / 2);
      k.box(0.9, 0.04, lowerZ - s.zBot, LAND.road, s.x, s.yBot + 0.02, (s.zBot + lowerZ) / 2);
      const n = Math.round((s.yTop - s.yBot) / 0.2), dz = (s.zBot - s.zTop) / n, dh = (s.yTop - s.yBot) / n;
      for (let i = 0; i < n; i++) {
        const top = s.yTop - (i + 0.5) * dh, h = top - s.yBot + 0.05;
        k.box(s.w, h, dz + 0.02, i % 2 ? 0xe7dcc6 : 0xddd1b8, s.x, s.yBot - 0.05 + h / 2, s.zTop + (i + 0.5) * dz);
      }
      for (const sx of [-1, 1]) {
        const x = s.x + sx * (s.w / 2 + 0.14);
        k.box(0.28, 0.18, 0.4, P3.stone2, x, s.yTop + 0.09, s.zTop - 0.1);
        const len = Math.hypot(s.zBot - s.zTop, s.yTop - s.yBot), ang = Math.atan2(s.yTop - s.yBot, s.zBot - s.zTop);
        k.box(0.28, 0.3, len + 0.2, P3.stone2, x, (s.yTop + s.yBot) / 2 + 0.08, (s.zTop + s.zBot) / 2, 0, ang);
        k.box(0.3, 0.26, 0.3, 0xa79f92, x, s.yBot + 0.13, s.zBot + 0.05);
      }
    }
    /* pier and harbour */
    const px0 = TERRACES[0].x0, pz = ZL;
    k.box(px0 - DOCK[0] + 1.6, 0.12, 1.3, P3.wood, (px0 + DOCK[0] - 1.6) / 2, PIER_Y, pz);
    for (let x = DOCK[0] - 1.2; x < px0; x += 1.1) for (const sz of [-0.55, 0.55]) k.cyl(0.08, 0.08, 0.9, 5, P3.timber, x, 0.1, pz + sz);
    k.at(DOCK[0] - 0.4, 0, pz - 1.8).box(2.3, 0.36, 0.86, P3.timber, 0, 0.16, 0).box(1.7, 0.12, 0.66, P3.wood, 0, 0.36, 0).cyl(0.05, 0.05, 1.8, 5, P3.timber, 0.1, 1.1, 0).prism(1.1, 1.2, 0.05, P3.white, 0.1, 1.35, 0, Math.PI / 2).at(0, 0, 0);
    k.at(DOCK[0] + 0.4, 0, pz + 2.2).box(1.6, 0.28, 0.7, 0xc0563f, 0, 0.12, 0).box(1.2, 0.08, 0.5, P3.wood, 0, 0.3, 0).at(0, 0, 0);
    /* waterfall: spring on the top terrace, a fall to the middle, a channel, a tall fall into the lagoon */
    const fz = FALL.z;
    k.cyl(0.75, 0.8, 0.06, 7, LAND.water, FALL.topX - 1.2, TY + 0.02, fz);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.ico(0.22 + (i % 2) * 0.08, LAND.boulder[i % 3], FALL.topX - 1.2 + Math.cos(a) * 0.95, TY + 0.1, fz + Math.sin(a) * 0.95, 1.2, 0.8, 1, a); }
    k.box(1.0, 0.05, 0.75, LAND.water, FALL.topX - 0.5, TY + 0.03, fz);
    k.box(FALL.edgeX - FALL.topX + 0.2, 0.05, 0.8, LAND.water, (FALL.topX + FALL.edgeX) / 2, MY + 0.03, fz);
    for (const sz of [-0.55, 0.55]) k.box(FALL.edgeX - FALL.topX - 0.4, 0.14, 0.24, P3.stone2, (FALL.topX + FALL.edgeX) / 2 + 0.1, MY + 0.07, fz + sz);
    const sheet = (x, yTop, yBot, push) => {
      const h = yTop - yBot, n = Math.max(2, Math.round(h / 0.5));
      for (let i = 0; i < n; i++) { const y = yTop - (i + 0.5) * h / n; k.box(0.18, h / n + 0.02, 0.8 - i * 0.02, LAND.fall[i % 2], x + 0.12 + push * (i / n), y, fz); }
      for (let i = 0; i < 5; i++) k.ico(0.2 + (i % 3) * 0.07, LAND.fall[2], x + 0.25 + push + (i % 2) * 0.3, yBot + 0.06, fz - 0.5 + i * 0.25, 1.3, 0.7, 1.3, i);
      for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.12), new THREE.MeshBasicMaterial({ color: 0xffffff })); m.userData = { x: x + 0.24, yTop, yBot, push, z: fz - 0.3 + i * 0.2, o: i / 4 }; world.add(m); fallStreaks.push(m); }
    };
    sheet(FALL.topX, TY, MY, 0.25);
    sheet(FALL.edgeX, MY, 0.02, 0.45);
    world.add(k.mesh());
  }

  /* ---------- white dotted boxes, ground labels, hit planes ---------- */
  const WHITE = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const hits = [], fills = {};
  function labelMesh(text, height) {
    const font = '800 60px "DM Sans", sans-serif', probe = document.createElement('canvas').getContext('2d'); probe.font = font;
    const tw = Math.ceil(probe.measureText(text.toUpperCase()).width + 44) + 28;
    const tex = canvasTex(tw, 96, (g) => {
      g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      if ('letterSpacing' in g) g.letterSpacing = '4px';
      g.strokeStyle = 'rgba(43,46,51,.66)'; g.lineWidth = 12; g.strokeText(text.toUpperCase(), tw / 2, 50);
      g.fillStyle = '#fff'; g.fillText(text.toUpperCase(), tw / 2, 50);
    });
    const w = height * tw / 96, m = new THREE.Mesh(new THREE.PlaneGeometry(w, height), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.userData.w = w; m.renderOrder = 2; return m;
  }
  function buildBoxes() {
    for (const [id, b] of Object.entries(BOXES)) {
      const y = b.level + 0.05, x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
      const label = labelMesh(b.label, 0.92), fitK = Math.min(1, (b.w - 0.5) / label.userData.w); label.scale.setScalar(fitK); label.position.set(b.x, y + 0.01, z1); world.add(label);
      const gap = label.userData.w * fitK / 2 + 0.05, k = new Kit(), dash = 0.4, space = 0.26;
      const edge = (ax, az, bx, bz, skip) => {
        const len = Math.hypot(bx - ax, bz - az), count = Math.max(1, Math.round((len + space) / (dash + space))), step = len / count, ry = Math.atan2(-(bz - az), bx - ax);
        for (let i = 0; i < count; i++) {
          const t = (i + 0.5) * step / len, px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
          if (skip && Math.abs(px - b.x) < gap) continue;
          k.box(step - space, 0.05, 0.19, 0xffffff, px, y, pz, ry);
        }
      };
      edge(x0, z0, x1, z0); edge(x1, z0, x1, z1); edge(x0, z1, x1, z1, true); edge(x0, z0, x0, z1);
      world.add(new THREE.Mesh(k.geometry(), WHITE));
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(b.w - 0.16, b.d - 0.16), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      fill.rotation.x = -Math.PI / 2; fill.position.set(b.x, y - 0.02, b.z); fill.userData.box = id; fill.renderOrder = 1; world.add(fill);
      fills[id] = fill; hits.push(fill);
    }
    const bm = labelMesh('Black Market', 0.8); bm.position.set(BOXES.bm1.x, MY + 0.06, BOXES.bm1.z - BOXES.bm1.d / 2 - 0.45); world.add(bm);
  }

  /* ---------- scenery ---------- */
  function finial(k, shape, c, x, y, z, s = 1) {
    if (shape === 'round') k.ico(0.17 * s, c, x, y + 0.15 * s, z);
    else if (shape === 'point') k.cone(0.17 * s, 0.4 * s, 6, c, x, y + 0.2 * s, z);
    else if (shape === 'drum') k.cyl(0.17 * s, 0.17 * s, 0.24 * s, 8, c, x, y + 0.12 * s, z);
    else if (shape === 'diamond') k.cone(0.18 * s, 0.22 * s, 4, c, x, y + 0.11 * s, z, Math.PI / 4, Math.PI).cone(0.18 * s, 0.22 * s, 4, c, x, y + 0.33 * s, z, Math.PI / 4);
    else k.box(0.28 * s, 0.28 * s, 0.28 * s, c, x, y + 0.14 * s, z);
  }
  function tree(k, x, z, s, r) {
    const y = gh(x, z) - 0.03;
    if (r() < 0.35) { k.at(x, y, z).cyl(0.07 * s, 0.1 * s, 0.5 * s, 5, P3.trunk, 0, 0.25 * s, 0).ico(0.45 * s, r() < 0.5 ? 0x6cbf4f : 0x5aae48, 0, 0.8 * s, 0, 1, 0.95, 1, r() * 3).at(0, 0, 0); return; }
    k.at(x, y, z).cyl(0.07 * s, 0.1 * s, 0.4 * s, 5, P3.trunk, 0, 0.2 * s, 0)
      .cone(0.5 * s, 0.85 * s, 6, r() < 0.5 ? P3.pine : 0x378551, 0, 0.75 * s, 0, r() * 3).cone(0.36 * s, 0.75 * s, 6, r() < 0.5 ? P3.pine2 : 0x63b578, 0, 1.25 * s, 0, r() * 3).at(0, 0, 0);
  }
  function boulder(k, x, y, z, s, r) {
    k.add(new THREE.DodecahedronGeometry(s, 0), LAND.boulder[Math.floor(r() * 3)], x, y + s * 0.35, z, r() * 0.6, r() * 3, r() * 0.6, 1.1, 0.8 + r() * 0.4, 1);
  }
  const blocked = [];
  function free(x, z, pad = 0.7) {
    const t = terraceAt(x, z); if (!t || !inRect(t, x, z, 0.65)) return false;
    for (const u of TERRACES) if (u.y > t.y && inRect({ x0: u.x0 - 0.9, x1: u.x1 + 0.9, z0: u.z0 - 0.9, z1: u.z1 + 0.9 }, x, z)) return false;
    if (roadDist(x, z) < 0.95) return false;
    for (const s of STAIRS) if (Math.abs(x - s.x) < s.w / 2 + 0.7 && z > s.zTop - 0.8 && z < s.zBot + 0.6) return false;
    if (Math.abs(z - FALL.z) < 1.4 && x > FALL.topX - 2.3) return false;
    for (const b of Object.values(BOXES)) if (Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad) return false;
    for (const [bx, bz, br] of blocked) if (Math.hypot(x - bx, z - bz) < br + pad * 0.6) return false;
    return true;
  }
  const behind = (id) => BOXES[id].z - BOXES[id].d / 2 - 1.45;
  let smokeAt = null, taxAt = null;
  const LOTS = [];
  function buildScenery() {
    const k = new Kit(), r = rng(31), glow = new Kit();
    for (const s of STAIRS) blocked.push([s.x, s.zBot + 0.4, 0.9]);
    const site = (id, rad = 2.1, back = 1.45) => { const b = BOXES[id], z = b.z - b.d / 2 - back; blocked.push([b.x, z, rad]); return [b.x, gh(b.x, z) - 0.02, z]; };

    /* harbour storehouse: long barn, crates and barrels */
    { const [x, y, z] = site('storehouse', 2.3); k.at(x, y, z);
      k.box(3.0, 1.1, 1.5, 0xe8c9a0, -0.3, 0.55, 0).prism(1.9, 0.9, 3.3, P3.slate, -0.3, 1.55, 0, Math.PI / 2).box(0.9, 0.8, 0.06, P3.timber, -0.3, 0.4, 0.76)
        .box(0.5, 0.5, 0.5, P3.wood, 1.7, 0.25, 0.3).box(0.44, 0.44, 0.44, 0xd9a86c, 1.75, 0.72, 0.3, 0.4).box(0.5, 0.5, 0.5, 0xd9a86c, 2.25, 0.25, -0.2)
        .cyl(0.22, 0.22, 0.5, 8, P3.timber, 1.5, 0.25, -0.5).cyl(0.22, 0.22, 0.5, 8, 0xa06a42, -2.3, 0.25, 0.4); }

    /* forest: logging camp; pines fill the bank behind and climb the terraces on the left */
    { const [x, y, z] = site('forest', 1.2); k.at(x, y, z);
      for (let i = 0; i < 3; i++) k.cyl(0.13, 0.13, 1.5, 6, P3.wood, -0.9, 0.14 + (i === 2 ? 0.24 : 0), -0.14 + (i === 2 ? 0 : i * 0.28), 0, 0, Math.PI / 2);
      k.cyl(0.24, 0.28, 0.3, 7, P3.trunk, 0.9, 0.15, 0.1).cyl(0.22, 0.22, 0.03, 7, 0xe6c9a0, 0.9, 0.31, 0.1).box(0.06, 0.5, 0.06, P3.timber, 1.0, 0.55, 0.1, 0, 0, 0.5).box(0.26, 0.2, 0.05, P3.iron, 1.2, 0.78, 0.1, 0, 0, 0.5); }
    k.at(0, 0, 0);

    /* tax stand: striped awning booth at the foot of the town stairs */
    { const [x, y, z] = site('tax-stand', 1.7); k.at(x, y, z);
      for (const [px, pz] of [[-0.9, -0.5], [0.9, -0.5], [-0.9, 0.5], [0.9, 0.5]]) k.box(0.1, 1.3, 0.1, P3.timber, px, 0.65, pz);
      for (let i = 0; i < 6; i++) k.box(0.34, 0.08, 1.4, i % 2 ? P3.white : P3.terracotta, -0.85 + i * 0.34, 1.36, 0, 0, 0.18);
      k.box(1.8, 0.6, 0.4, P3.wood, 0, 0.3, 0.4).box(0.5, 0.3, 0.3, P3.timber, 0.5, 0.75, 0.4).box(0.5, 0.06, 0.3, P3.gold, 0.5, 0.92, 0.4);
      taxAt = new THREE.Vector3(x - 0.45, y + 0.6, z + 0.4); }

    /* mines: a timber adit cut into the middle cliff, a cart on rails */
    { const [x, y, z] = site('mines', 1.9); k.at(x, y, z);
      k.box(1.5, 1.2, 0.7, 0x2b2b33, 0, 0.6, -0.75).box(0.22, 1.4, 0.24, P3.timber, -0.8, 0.7, -0.35).box(0.22, 1.4, 0.24, P3.timber, 0.8, 0.7, -0.35).box(2.1, 0.24, 0.3, P3.timber, 0, 1.46, -0.35)
        .box(0.07, 0.05, 2.2, P3.iron, -0.28, 0.03, 0.5).box(0.07, 0.05, 2.2, P3.iron, 0.28, 0.03, 0.5);
      for (let i = 0; i < 4; i++) k.box(0.8, 0.04, 0.12, P3.timber, 0, 0.02, -0.2 + i * 0.5);
      k.box(0.74, 0.4, 0.8, P3.wood, 0, 0.36, 0.7).ico(0.2, P3.gold, -0.1, 0.62, 0.6).ico(0.17, P3.clay, 0.16, 0.6, 0.86).ico(0.15, P3.gold, 0.1, 0.66, 0.5);
      for (const sx of [-0.3, 0.3]) for (const sz of [0.45, 0.95]) k.cyl(0.12, 0.12, 0.08, 8, P3.iron, sx, 0.12, sz, 0, 0, Math.PI / 2);
      k.add(new THREE.DodecahedronGeometry(0.42, 0), P3.clay, -1.6, 0.2, 0.2, 0, 0, 0, 1.2, 0.6, 1).add(new THREE.DodecahedronGeometry(0.3, 0), P3.gold, 1.6, 0.15, 0.3, 0, 1, 0, 1.2, 0.6, 1); }

    /* quarry: stepped benches of pale stone cut out of the middle cliff, blocks and a crane */
    { const [x, y, z] = site('quarry', 2.4); k.at(x, y, z);
      [[3.6, 1.05, -0.95], [2.8, 0.72, -0.45], [2.0, 0.38, 0.05]].forEach(([w, h, dz], i) => k.box(w, h, 1.2, [0xe9e6de, 0xdcd8cf, 0xcfcac0][i], -0.3, h / 2, dz));
      for (const [bx, bz, s] of [[0.9, 0.7, 0.42], [1.6, 0.4, 0.36], [-1.5, 0.8, 0.4]]) k.box(s * 1.5, s, s, P3.marble, bx, s / 2, bz, r() * 0.6);
      k.box(0.16, 2.2, 0.16, P3.timber, 1.7, 1.1, -0.2).box(2.0, 0.14, 0.14, P3.timber, 1.0, 2.15, -0.2, 0, 0, -0.1).box(0.04, 0.9, 0.04, P3.dark, 0.2, 1.65, -0.2).box(0.44, 0.32, 0.36, P3.marble, 0.2, 1.1, -0.2); }

    /* workshop: timber shed, sawhorse and planks */
    { const [x, y, z] = site('workshop'); k.at(x, y, z);
      k.box(2.6, 1.1, 1.5, P3.cream, -0.3, 0.55, 0).prism(1.9, 0.9, 3.0, P3.terracotta, -0.3, 1.55, 0, Math.PI / 2).box(0.5, 0.8, 0.06, P3.timber, -0.9, 0.4, 0.76).box(2.62, 0.12, 0.08, P3.timber, -0.3, 1.04, 0.76)
        .box(0.9, 0.08, 0.3, P3.wood, 1.6, 0.5, 0.4).box(0.07, 0.5, 0.07, P3.timber, 1.25, 0.25, 0.4, 0, 0, 0.2).box(0.07, 0.5, 0.07, P3.timber, 1.95, 0.25, 0.4, 0, 0, -0.2);
      glow.at(x, y, z).box(0.5, 0.4, 0.04, 0xfff0b0, 0.2, 0.62, 0.77); }

    /* town centre: fountain with two townhouses */
    { const [x, y, z] = site('town-centre', 2.6); k.at(x, y, z);
      k.cyl(0.85, 0.9, 0.3, 10, P3.stone, 0, 0.15, 0.25).cyl(0.7, 0.7, 0.06, 10, LAND.water, 0, 0.32, 0.25).cyl(0.14, 0.2, 0.9, 6, P3.stone2, 0, 0.6, 0.25).cyl(0.4, 0.18, 0.14, 8, P3.stone, 0, 1.05, 0.25).ico(0.14, LAND.water, 0, 1.2, 0.25);
      for (const [hx, c, rc] of [[-1.9, 0xf8e3c4, P3.slate], [1.9, 0xfde9d6, P3.terracotta]]) k.box(1.1, 1.2, 1.0, c, hx, 0.6, -0.2).prism(1.2, 0.7, 1.1, rc, hx, 1.55, -0.2).box(0.3, 0.5, 0.05, P3.timber, hx, 0.25, 0.31);
      glow.at(x, y, z).box(0.24, 0.24, 0.04, 0xfff0b0, -1.9, 0.85, 0.31).box(0.24, 0.24, 0.04, 0xfff0b0, 1.9, 0.85, 0.31); }

    /* guildhall: the great hall with gold banners */
    { const [x, y, z] = site('guildhall', 2.5); k.at(x, y, z);
      k.box(4.0, 0.2, 1.7, P3.stone, 0, 0.1, 0).box(3.6, 1.5, 1.4, P3.cream, 0, 0.95, 0).prism(1.8, 1.2, 3.9, P3.slate, 0, 2.3, 0, Math.PI / 2)
        .box(0.7, 1.0, 0.08, P3.timber, 0, 0.7, 0.71).box(3.62, 0.14, 0.1, P3.timber, 0, 1.64, 0.71).box(0.14, 1.5, 0.1, P3.timber, -1.76, 0.95, 0.71).box(0.14, 1.5, 0.1, P3.timber, 1.76, 0.95, 0.71)
        .box(0.4, 0.8, 0.05, P3.gold, -1.1, 1.05, 0.74).box(0.4, 0.8, 0.05, P3.gold, 1.1, 1.05, 0.74).cyl(0.05, 0.05, 1.0, 5, P3.timber, 0, 3.3, 0).box(0.6, 0.36, 0.04, P3.terracotta, 0.32, 3.55, 0); }

    /* black market: three tents behind the stalls */
    [P3.purple, P3.teal, 0xc0563f].forEach((c, i) => { const b = BOXES['bm' + i], z = b.z - b.d / 2 - 1.6, y = gh(b.x, z) - 0.02; blocked.push([b.x, z, 1.1]); k.at(b.x, y, z);
      k.cone(0.85, 1.2, 4, c, 0, 0.6, 0, Math.PI / 4).cone(0.28, 0.3, 4, shade(c, 1.25), 0, 1.3, 0, Math.PI / 4).box(0.4, 0.55, 0.05, 0x2b2b33, 0, 0.28, 0.6).box(0.34, 0.28, 0.34, P3.wood, 0.7, 0.14, 0.55, 0.3); });
    k.at(0, 0, 0);

    /* silversmith: stone forge with a chimney */
    { const [x, y, z] = site('silversmith', 2.2, 1.7); k.at(x, y, z);
      k.box(2.2, 1.2, 1.6, P3.stone, 0, 0.6, 0).prism(1.9, 0.8, 2.4, P3.slate, 0, 1.6, 0, Math.PI / 2).box(0.5, 1.6, 0.5, P3.stone2, 0.7, 1.9, -0.3).box(0.62, 0.14, 0.62, P3.dark, 0.7, 2.74, -0.3)
        .box(0.6, 0.3, 0.3, P3.iron, -1.7, 0.45, 0.5).box(0.3, 0.3, 0.26, P3.dark, -1.7, 0.16, 0.5).box(0.4, 0.18, 0.3, 0xdfe5ee, 1.6, 0.1, 0.6).box(0.4, 0.18, 0.3, 0xdfe5ee, 1.7, 0.28, 0.55);
      glow.at(x, y, z).box(0.7, 0.5, 0.04, 0xffb347, -0.3, 0.55, 0.81);
      smokeAt = new THREE.Vector3(x + 0.7, y + 2.9, z - 0.3); }

    /* the watch keep: a tall round tower with a gate, battlements and a pennant */
    { const [x, y, z] = site('guardhouse', 2.0, 1.8); k.at(x, y, z);
      k.cyl(1.0, 1.15, 0.3, 8, P3.stone2, 0, 0.15, 0).cyl(0.9, 1.0, 3.0, 8, P3.stone, 0, 1.6, 0).cyl(1.12, 1.12, 0.26, 8, P3.stone2, 0, 3.2, 0).box(0.6, 0.9, 0.1, 0x2b2b33, 0, 0.6, 0.98)
        .box(0.16, 0.38, 0.06, 0x2b2b33, 0, 2.2, 0.92).box(0.16, 0.38, 0.06, 0x2b2b33, -0.62, 1.8, 0.66, -0.75);
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; k.box(0.3, 0.32, 0.3, P3.stone, Math.sin(a) * 1.0, 3.48, Math.cos(a) * 1.0, a); }
      k.cone(0.7, 1.1, 8, P3.terracotta, 0, 4.0, 0, Math.PI / 8).cyl(0.04, 0.04, 0.9, 5, P3.timber, 0, 4.9, 0).box(0.6, 0.34, 0.04, P3.terracotta, 0.32, 5.15, 0); }

    /* prison: an iron cage around its box, open to the camera side */
    { const b = BOXES.prison, y = b.level; k.at(b.x, y, b.z);
      const hw = b.w / 2 - 0.08, hd = b.d / 2 - 0.08, top = 1.5;
      for (let i = 0; i <= 8; i++) k.cyl(0.035, 0.035, top, 5, P3.iron, -hw + i * hw / 4, top / 2, -hd);
      for (let i = 1; i <= 6; i++) { k.cyl(0.035, 0.035, top, 5, P3.iron, -hw, top / 2, -hd + i * hd / 3); k.cyl(0.035, 0.035, top, 5, P3.iron, hw, top / 2, -hd + i * hd / 3); }
      k.box(b.w - 0.1, 0.08, 0.08, P3.dark, 0, top, -hd).box(0.08, 0.08, b.d - 0.1, P3.dark, -hw, top, 0).box(0.08, 0.08, b.d - 0.1, P3.dark, hw, top, 0).box(b.w - 0.1, 0.08, 0.08, P3.dark, 0, top, hd)
        .box(0.12, top, 0.12, P3.dark, -hw, top / 2, hd).box(0.12, top, 0.12, P3.dark, hw, top / 2, hd); }

    /* captured: a hitching rail with rope coils */
    { const b = BOXES.captives; k.at(b.x, b.level, b.z - b.d / 2 + 0.25);
      k.box(0.12, 0.9, 0.12, P3.timber, -1.3, 0.45, 0).box(0.12, 0.9, 0.12, P3.timber, 1.3, 0.45, 0).box(2.8, 0.1, 0.1, P3.timber, 0, 0.8, 0).cyl(0.16, 0.16, 0.1, 8, 0xd9b98a, -0.6, 0.86, 0, Math.PI / 2).cyl(0.16, 0.16, 0.1, 8, 0xd9b98a, 0.7, 0.86, 0, Math.PI / 2); }
    k.at(0, 0, 0);
    blocked.push([CHX, CHZ, 2.6]);

    /* building lots: free ground nearest the middle of the island, at least two apart */
    const cands = [];
    for (let x = -18.5; x <= 13.5; x += 0.5) for (let z = -12.5; z <= 8.5; z += 0.5) if (free(x, z, 1.0)) cands.push([x, z]);
    cands.sort((a, b) => Math.hypot(a[0] + 1, a[1] + 2) - Math.hypot(b[0] + 1, b[1] + 2));
    for (const c of cands) { if (LOTS.length >= 22) break; if (LOTS.every((l) => Math.hypot(l[0] - c[0], l[1] - c[1]) > 2.3)) LOTS.push(c); }
    for (const [x, z] of LOTS) blocked.push([x, z, 1.0]);

    /* forest pines behind the forest box and up the left terraces */
    let placed = 0, guard = 0;
    while (placed < 44 && guard++ < 2500) {
      const x = -19 + r() * 9.5, z = -13 + r() * 21;
      if ((z > 5.5 || x < -13.6) && free(x, z, 0.3)) { tree(k, x, z, 0.85 + r() * 0.6, r); blocked.push([x, z, 0.3]); placed++; }
    }
    placed = 0; guard = 0;
    while (placed < 34 && guard++ < 2500) {
      const x = -19 + r() * 33, z = -13 + r() * 21;
      if (free(x, z, 0.7)) { if (r() < 0.6) tree(k, x, z, 0.7 + r() * 0.45, r); else if (r() < 0.5) boulder(k, x, gh(x, z), z, 0.26 + r() * 0.16, r); else k.ico(0.3, 0x74c267, x, gh(x, z) + 0.14, z, 1.2, 0.8, 1, r() * 3); blocked.push([x, z, 0.4]); placed++; }
    }
    /* chunky boulders on the beaches and around the lagoon */
    const rocks = [[-22.0, 6.4, 0.55], [-21.6, 9.0, 0.38], [-22.1, 14.2, 0.5], [-16.0, 14.5, 0.42], [-8.2, 14.6, 0.6], [-7.1, 14.3, 0.35], [1.0, 14.5, 0.48], [8.4, 14.4, 0.36], [14.5, 14.1, 0.55], [14.7, 11.3, 0.4],
      [20.8, -11.6, 0.7], [21.3, -9.6, 0.5], [20.4, -6.4, 0.62], [21.5, -4.1, 0.46], [20.6, -1.6, 0.55], [16.2, -13.4, 0.5], [18.4, -13.6, 0.4], [16.8, 0.1, 0.48], [-20.2, -6, 0.5], [-19.8, -10.6, 0.42], [-20, 0.8, 0.36]];
    for (const [x, z, s] of rocks) boulder(k, x, gh(x, z) - 0.05, z, s, r);
    for (const [x, z, s] of [[17.3, -5.4, 0.36], [18.6, -9.2, 0.3], [16.1, -2.6, 0.26]]) boulder(k, x, -0.05, z, s, r);

    world.add(k.mesh());
    glowMesh = new THREE.Mesh(glow.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true })); world.add(glowMesh);
  }
  let glowMesh;

  /* ---------- tweens ---------- */
  let tweens = [];
  const ease = { out: (t) => 1 - (1 - t) ** 3, inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), back: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2 };
  function tween(ms, fn, delay = 0) {
    return new Promise((res) => { if (still() || ms <= 0) { fn(1); res(); return; } tweens.push({ t0: performance.now() + delay, ms, fn, res }); });
  }
  function runTweens(now) {
    for (const t of tweens) { const u = (now - t.t0) / t.ms; if (u < 0) continue; t.fn(Math.min(1, u)); if (u >= 1) { t.done = true; t.res(); } }
    tweens = tweens.filter((t) => !t.done);
  }
  const fx = new THREE.Group(); world.add(fx);
  function dust(x, y, z, color = 0xf3e3b3) {
    if (still()) return;
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshLambertMaterial({ color, transparent: true, flatShading: true })), a = i / 7 * Math.PI * 2;
      m.position.set(x, y + 0.1, z); fx.add(m);
      tween(620, (t) => { const e = ease.out(t); m.position.set(x + Math.cos(a) * e * 0.9, y + 0.1 + e * 0.5, z + Math.sin(a) * e * 0.9); m.scale.setScalar(1 + e); m.material.opacity = 1 - t; }).then(() => { fx.remove(m); m.geometry.dispose(); m.material.dispose(); });
    }
  }
  function rise(obj, ms = 760, delay = 0) {
    const y = obj.position.y; obj.scale.set(1, 0.01, 1);
    return tween(ms, (t) => { const e = ease.back(t); obj.scale.set(0.82 + 0.18 * Math.min(1, e), Math.max(0.01, e), 0.82 + 0.18 * Math.min(1, e)); obj.position.y = y; }, delay).then(() => obj.scale.set(1, 1, 1));
  }

  /* ---------- workers ---------- */
  const workerGeo = {}, tokens = new Map(), pieces = new THREE.Group(); world.add(pieces);
  const RING = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.05, 5, 10), new THREE.MeshLambertMaterial({ color: 0x3b3029, flatShading: true }));
  function makeWorker(pid) {
    if (!workerGeo[pid]) {
      const c = hexNum(PCOL[pid]), k = new Kit(), skin = 0xffd9b3;
      k.cyl(0.3, 0.3, 0.07, 10, 0xffffff, 0, 0.035, 0).cyl(0.13, 0.25, 0.56, 7, c, 0, 0.35, 0);
      if (PSHAPE[pid] === 'round') k.ico(0.25, c, 0, 0.82, 0);
      else if (PSHAPE[pid] === 'point') k.ico(0.17, skin, 0, 0.74, 0).cone(0.24, 0.52, 6, c, 0, 1.1, 0);
      else if (PSHAPE[pid] === 'drum') k.ico(0.17, skin, 0, 0.74, 0).cyl(0.32, 0.32, 0.06, 10, shade(c, 0.82), 0, 0.9, 0).cyl(0.2, 0.2, 0.26, 10, c, 0, 1.05, 0);
      else if (PSHAPE[pid] === 'diamond') k.ico(0.17, skin, 0, 0.74, 0).cone(0.22, 0.22, 4, c, 0, 0.98, 0, Math.PI / 4, Math.PI).cone(0.22, 0.3, 4, c, 0, 1.24, 0, Math.PI / 4);
      else k.ico(0.17, skin, 0, 0.74, 0).box(0.5, 0.1, 0.5, shade(c, 0.82), 0, 0.92, 0).box(0.3, 0.16, 0.3, c, 0, 1.03, 0);
      workerGeo[pid] = k.geometry();
    }
    const m = new THREE.Mesh(workerGeo[pid], LAMBERT); m.castShadow = true; m.scale.setScalar(1.7 * Math.min(1, 3.6 / Math.max(3, api.seats.length)));
    const ring = RING.clone(); ring.rotation.x = Math.PI / 2; ring.position.y = 0.42; ring.visible = false; m.add(ring);
    pieces.add(m); return { mesh: m, ring, owner: pid, key: null };
  }
  const zoneBox = (zone) => (zone.startsWith('cap-') ? 'captives' : zone);
  const ownerIdx = (pid) => api.seats.indexOf(pid);
  const cap = (zone) => { const b = BOXES[zoneBox(zone)]; return b.cols * b.rows; };
  const laneW = (b) => (b.lanes === 1 ? b.w : b.w / api.seats.length);
  function laneX(b, pid) { return b.lanes === 1 ? b.x : b.x - b.w / 2 + (ownerIdx(pid) + 0.5) * laneW(b); }
  function slotPos(boxId, pid, i) {
    const b = BOXES[boxId], lw = laneW(b), col = i % b.cols, rowI = Math.floor(i / b.cols);
    const gapZ = b.rows > 1 ? Math.min(1.0, (b.d - 1.25) / (b.rows - 1)) : 0;
    return new THREE.Vector3(laneX(b, pid) + (b.cols === 1 ? 0 : (col - 0.5) * lw * 0.48), b.level + 0.02, b.z + b.d / 2 - 0.68 - rowI * gapZ - (b.rows === 1 ? b.d / 2 - 0.68 : 0));
  }
  function desired(s) {
    const m = new Map(), add = (zone, owner, n) => { if (n > 0) m.set(zone + '|' + owner, (m.get(zone + '|' + owner) || 0) + n); };
    for (const l of OPEN) for (const p of s.players) add(l, p.id, s.board[l][p.id]);
    s.guildhall.forEach((pid) => add('guildhall', pid, 1));
    s.marketWorkers.forEach((pid, i) => { if (pid) add('bm' + i, pid, 1); });
    for (const p of s.players) { add('prison', p.id, p.prison); for (const o of s.players) add('cap-' + p.id, o.id, p.captured[o.id]); }
    return m;
  }
  function travel(tok, pts) {
    const lens = [0]; for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const total = lens[lens.length - 1] || 0.001, hops = Math.max(2, Math.round(total / 1.15)), m = tok.mesh, last = pts[pts.length - 1];
    return tween(Math.max(380, Math.min(1250, total * 46)), (t) => {
      const dist = ease.inOut(t) * total; let i = 1; while (i < pts.length - 1 && lens[i] < dist) i++;
      const f = (dist - lens[i - 1]) / Math.max(1e-4, lens[i] - lens[i - 1]), x = lerp(pts[i - 1].x, pts[i].x, f), z = lerp(pts[i - 1].z, pts[i].z, f);
      const base = i === pts.length - 1 ? lerp(walkY(pts[i - 1].x, pts[i - 1].z), last.y, f) : walkY(x, z);
      m.position.set(x, base + Math.abs(Math.sin(t * hops * Math.PI)) * 0.42, z);
    }).then(() => m.position.copy(last));
  }
  const roadPoint = (n) => new THREE.Vector3(n.x, walkY(n.x, n.z), n.z);
  const accessKey = (boxId) => nkey(...BOXES[boxId].road);
  const dockKey = nkey(...DOCK);

  function syncWorkers(s, animate) {
    const want = desired(s), keys = new Set([...want.keys(), ...tokens.keys()]), surplus = Object.fromEntries(api.seats.map((p) => [p, []])), deficit = Object.fromEntries(api.seats.map((p) => [p, []]));
    for (const key of keys) {
      const [zone, owner] = key.split('|'), list = tokens.get(key) || [], w = Math.min(cap(zone), want.get(key) || 0);
      while (list.length > w) surplus[owner].push(list.pop());
      for (let i = list.length; i < w; i++) deficit[owner].push(key);
      if (!tokens.has(key)) tokens.set(key, list);
    }
    const moves = [];
    for (const owner of Object.keys(surplus)) {
      for (const key of deficit[owner]) {
        const tok = surplus[owner].pop() || makeWorker(owner), from = tok.key;
        tok.key = key; tokens.get(key).push(tok); moves.push({ tok, from });
      }
      for (const tok of surplus[owner]) {
        const start = tok.mesh.position.clone(), path = [start, ...route(accessKey(zoneBox(tok.key.split('|')[0])), dockKey).map(roadPoint)];
        tok.ring.visible = false;
        (animate ? travel(tok, path) : Promise.resolve()).then(() => { pieces.remove(tok.mesh); });
      }
    }
    const lane = new Map();
    for (const [key, list] of tokens) { const [zone, owner] = key.split('|'), lk = zoneBox(zone) + '|' + owner; if (!lane.has(lk)) lane.set(lk, []); lane.get(lk).push(...list); }
    for (const [lk, list] of lane) { const [boxId, owner] = lk.split('|'); list.forEach((tok, i) => { tok.slot = slotPos(boxId, owner, i); tok.ring.visible = tok.key.startsWith('cap-'); }); }
    const moving = new Set(moves.map((m) => m.tok));
    for (const { tok, from } of moves) {
      const toBox = zoneBox(tok.key.split('|')[0]);
      if (!animate) { tok.mesh.position.copy(tok.slot); continue; }
      const fromKey = from ? accessKey(zoneBox(from.split('|')[0])) : dockKey, nodes = route(fromKey, accessKey(toBox)).map(roadPoint);
      const start = from ? tok.mesh.position.clone() : nodes[0].clone(); if (!from) tok.mesh.position.copy(start);
      travel(tok, [start, ...nodes, tok.slot]).then(() => dust(tok.slot.x, tok.slot.y, tok.slot.z, 0xffffff));
    }
    for (const list of tokens.values()) for (const tok of list) {
      if (moving.has(tok) || tok.mesh.position.distanceTo(tok.slot) < 0.01) continue;
      const a = tok.mesh.position.clone(), bq = tok.slot; if (!animate) { tok.mesh.position.copy(bq); continue; }
      tween(260, (t) => { tok.mesh.position.lerpVectors(a, bq, ease.out(t)); });
    }
  }

  /* ---------- built plans rise as their shared models, the cathedral grows, the tax pile ---------- */
  const built = new Map(), cathStages = [], cathMarks = new THREE.Group(), taxPile = new THREE.Group(); world.add(cathMarks, taxPile);
  let cathShown = 0, taxShown = -1, cathLevels = '';
  function makeBuilt(id, pid) {
    const c = hexNum(PCOL[pid]), g = new THREE.Group(), k = new Kit();
    k.cyl(0.95, 1.0, 0.1, 10, shade(c, 1.3), 0, 0.05, 0).cyl(0.035, 0.035, 0.9, 5, P3.timber, 0.82, 0.55, 0.62).box(0.42, 0.26, 0.03, c, 1.03, 0.86, 0.62);
    finial(k, PSHAPE[pid], c, 0.82, 1.0, 0.62, 0.9);
    const model = ARCH_BUILDINGS.model(id, THREE); model.scale.setScalar(1.6); model.position.y = 0.1;
    model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.add(k.mesh(), model); return g;
  }
  function buildCathedral() {
    const y = TY, z = CHZ, stone = 0xf1ead9, parts = [
      (k) => k.box(3.6, 0.22, 2.3, P3.stone, 0, 0.11, 0).box(0.07, 1.5, 0.07, P3.timber, -1.6, 0.85, 1.0).box(0.07, 1.5, 0.07, P3.timber, 1.6, 0.85, 1.0).box(3.3, 0.06, 0.06, P3.timber, 0, 1.3, 1.0),
      (k) => k.box(3.1, 0.9, 1.9, stone, 0, 0.67, 0).box(0.6, 0.7, 0.06, P3.timber, 0, 0.57, 0.96),
      (k) => { k.box(3.1, 0.9, 1.9, stone, 0, 1.57, 0); for (const sx of [-1.2, -0.4, 0.4, 1.2]) k.box(0.3, 0.6, 0.06, 0x7fb6e6, sx, 1.6, 0.96); for (const sx of [-1.66, 1.66]) k.box(0.22, 1.7, 0.4, shade(stone, 0.9), sx, 1.05, 0.4).box(0.22, 1.7, 0.4, shade(stone, 0.9), sx, 1.05, -0.5); },
      (k) => k.prism(2.1, 1.2, 3.3, P3.slate, 0, 2.62, 0, Math.PI / 2).cyl(0.34, 0.34, 0.06, 10, 0xffd98a, 0, 2.5, 0.99, Math.PI / 2),
      (k) => k.box(0.8, 3.2, 0.8, stone, -1.2, 1.82, 0.75).box(0.8, 3.2, 0.8, stone, 1.2, 1.82, 0.75).box(0.9, 0.14, 0.9, P3.stone2, -1.2, 3.46, 0.75).box(0.9, 0.14, 0.9, P3.stone2, 1.2, 3.46, 0.75).box(0.3, 0.5, 0.05, 0x7fb6e6, -1.2, 2.7, 1.16).box(0.3, 0.5, 0.05, 0x7fb6e6, 1.2, 2.7, 1.16),
      (k) => k.cone(0.52, 1.5, 4, P3.slate, -1.2, 4.28, 0.75, Math.PI / 4).cone(0.52, 1.5, 4, P3.slate, 1.2, 4.28, 0.75, Math.PI / 4).cone(0.3, 1.6, 6, P3.slate, 0, 3.9, -0.5).box(0.06, 0.5, 0.06, P3.gold, 0, 4.95, -0.5).box(0.3, 0.06, 0.06, P3.gold, 0, 5.0, -0.5).ico(0.1, P3.gold, -1.2, 5.08, 0.75).ico(0.1, P3.gold, 1.2, 5.08, 0.75),
    ];
    parts.forEach((draw, i) => { const k = new Kit(); draw(k); const m = k.mesh(); m.position.set(CHX, y, z); m.visible = i === 0; world.add(m); cathStages.push(m); });
  }
  function syncBuilt(s, animate) {
    for (const p of s.players) for (const id of p.buildings) {
      if (built.has(id)) continue;
      const lot = LOTS[built.size % LOTS.length], m = makeBuilt(id, p.id);
      m.position.set(lot[0], gh(lot[0], lot[1]) - 0.03, lot[1]); world.add(m); built.set(id, { mesh: m, lot, owner: p.id });
      if (animate) { rise(m); dust(lot[0], m.position.y, lot[1]); }
    }
    const top = Math.max(...s.players.map((p) => p.cathedral));
    for (let i = cathShown + 1; i <= top; i++) { const m = cathStages[i]; m.visible = true; if (animate) { rise(m, 900, (i - cathShown - 1) * 260); dust(CHX, TY + 0.2, CHZ + 0.6, 0xf1ead9); } }
    cathShown = Math.max(cathShown, top);
    const sig = s.players.map((p) => p.cathedral).join(',');
    if (sig !== cathLevels) {
      cathLevels = sig; cathMarks.clear(); const b = BOXES.cathedral, k = new Kit();
      for (const p of s.players) {
        if (!p.cathedral) continue; const x = laneX(b, p.id), c = hexNum(PCOL[p.id]);
        for (let i = 0; i < p.cathedral; i++) k.box(0.7, 0.2, 0.7, i % 2 ? P3.marble : 0xe4dfd3, x, b.level + 0.12 + i * 0.21, b.z, i * 0.3);
        const topY = b.level + 0.02 + p.cathedral * 0.21; k.cyl(0.04, 0.04, 0.6, 5, P3.timber, x, topY + 0.3, b.z).box(0.44, 0.3, 0.04, c, x + 0.25, topY + 0.46, b.z);
        finial(k, PSHAPE[p.id], c, x, topY + 0.6, b.z, 1.2);
      }
      if (k.parts.length) cathMarks.add(k.mesh());
    }
    if (s.tax !== taxShown && taxAt) {
      taxShown = s.tax; taxPile.clear(); const k = new Kit(), n = Math.min(18, s.tax);
      for (let i = 0; i < n; i++) k.cyl(0.13, 0.13, 0.05, 8, i % 2 ? 0xdfe5ee : 0xc9d2de, taxAt.x + (i % 3) * 0.28 - 0.28, taxAt.y + 0.03 + Math.floor(i / 3) * 0.055, taxAt.z);
      if (n) taxPile.add(k.mesh());
    }
  }

  /* ---------- HTML badges projected from the boxes ---------- */
  let badges = [];
  const rings = new THREE.Group(); world.add(rings);
  const SOFT = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 20, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,.8)'); gr.addColorStop(0.72, 'rgba(255,255,255,.95)'); gr.addColorStop(0.86, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  function groundRing(b, pid, n) {
    const shown = Math.min(n, b.cols * b.rows), gapZ = b.rows > 1 ? Math.min(1.0, (b.d - 1.25) / (b.rows - 1)) : 0, depth = 1.25 + (shown - 1) * gapZ, lw = laneW(b);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(lw - 0.1, 1.6), depth), new THREE.MeshBasicMaterial({ map: SOFT, color: hexNum(PCOL[pid]), transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 3; m.position.set(laneX(b, pid), b.level + 0.045, b.rows === 1 ? b.z : b.z + b.d / 2 - 0.68 - (shown - 1) * gapZ / 2); rings.add(m);
  }
  const _v = new THREE.Vector3();
  function project(x, y, z) { _v.set(x, y, z).project(camera); return { x: (_v.x + 1) / 2 * holder.clientWidth, y: (1 - _v.y) / 2 * holder.clientHeight, ok: _v.z < 1 }; }
  function syncBadges(s) {
    const rows = [];
    const push = (boxId, pid, n, note = '') => { if (n > 0) rows.push({ boxId, pid, n, note }); };
    for (const l of OPEN) for (const p of s.players) push(l, p.id, s.board[l][p.id]);
    for (const p of s.players) {
      push('guildhall', p.id, s.guildhall.filter((x) => x === p.id).length);
      push('prison', p.id, p.prison, 'jailed');
      push('captives', p.id, s.players.reduce((t, q) => t + q.captured[p.id], 0), 'held');
      if (p.cathedral) rows.push({ boxId: 'cathedral', pid: p.id, n: p.cathedral, level: true });
    }
    s.marketWorkers.forEach((pid, i) => { if (pid) push('bm' + i, pid, 1); });
    overlay.querySelectorAll('.badge').forEach((el) => el.remove());
    for (const m of rings.children) { m.geometry.dispose(); m.material.dispose(); } rings.clear();
    for (const rw of rows) if (!rw.level) groundRing(BOXES[rw.boxId], rw.pid, rw.n);
    badges = rows.map((rw) => {
      const el = document.createElement('div'); el.className = 'badge' + (rw.note ? ' ' + rw.note : ''); el.style.setProperty('--pc', PCOL[rw.pid]); el.dataset.p = rw.pid;
      el.innerHTML = `${shapeSvg(rw.pid)}<b>${rw.level ? 'Lv ' + rw.n : '×' + rw.n}</b>${rw.note ? `<i>${rw.note}</i>` : ''}`;
      overlay.appendChild(el);
      const b = BOXES[rw.boxId], tall = rw.level ? 0.5 + rw.n * 0.21 + 1.0 : 2.15;
      return { el, x: laneX(b, rw.pid), y: b.level + tall, z: b.z - (b.rows > 1 ? b.d * 0.12 : 0) };
    });
    camDirty = true;
  }
  function placeBadges() {
    for (const bd of badges) { const p = project(bd.x, bd.y, bd.z); bd.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`; bd.el.style.display = p.ok ? '' : 'none'; }
  }

  /* ---------- pointer: orbit with a clamped tilt, hover and pick ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let drag = null, hoverBox = null, legal = new Set();
  function boxAt(ev) {
    const r = canvas.getBoundingClientRect(); ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera); const hit = ray.intersectObjects(hits, false)[0]; return hit ? hit.object.userData.box : null;
  }
  canvas.addEventListener('pointerdown', (ev) => { drag = { x: ev.clientX, y: ev.clientY, moved: false, az: goal.az, pol: goal.pol }; canvas.setPointerCapture(ev.pointerId); });
  canvas.addEventListener('pointermove', (ev) => {
    if (drag) {
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      drag.moved = true; canvas.classList.add('dragging');
      goal.az = Math.max(-0.75, Math.min(0.75, drag.az - dx * 0.005)); goal.pol = Math.max(0.3, Math.min(1.08, drag.pol - dy * 0.004));
      api.onHover?.(null, ev); return;
    }
    const id = boxAt(ev); hoverBox = id; canvas.style.cursor = id && legal.has(id) ? 'pointer' : id ? 'help' : 'grab'; api.onHover?.(id, ev);
  });
  canvas.addEventListener('pointerup', (ev) => { const d = drag; drag = null; canvas.classList.remove('dragging'); if (d && !d.moved) api.onPick?.(boxAt(ev), ev); });
  canvas.addEventListener('pointerleave', (ev) => { hoverBox = null; api.onHover?.(null, ev); });
  canvas.addEventListener('wheel', (ev) => { ev.preventDefault(); goal.zoom = Math.max(0.5, Math.min(1.12, goal.zoom * (ev.deltaY > 0 ? 1.08 : 0.93))); }, { passive: false });

  /* ---------- frame loop: a flipped pass for the reflection, then the island over translucent water ---------- */
  const smoke = [];
  function buildSmoke() {
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, flatShading: true })); m.userData.o = i / 4; world.add(m); smoke.push(m); }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    runTweens(now);
    const calm = REDUCED.matches || QS.get('noanim') === '1', t = now / 1000;
    for (const k of ['az', 'pol', 'zoom']) { const d = goal[k] - view[k]; if (Math.abs(d) > 1e-4) { view[k] += d * (calm ? 1 : 0.16); camDirty = true; } }
    if (camDirty) placeCamera();
    for (const m of smoke) { const u = calm ? m.userData.o : (t * 0.22 + m.userData.o) % 1; m.position.set(smokeAt.x + Math.sin(u * 5) * 0.2 + u * 0.5, smokeAt.y + u * 1.9, smokeAt.z); m.scale.setScalar(0.6 + u * 1.3); m.material.opacity = 0.8 * (1 - u); }
    for (const m of fallStreaks) { const d = m.userData, u = calm ? d.o : (t * 0.9 + d.o) % 1; m.position.set(d.x + d.push * u, lerp(d.yTop - 0.2, d.yBot + 0.2, u), d.z); }
    const pulse = calm ? 0.2 : 0.17 + 0.09 * Math.sin(t * 3.4);
    for (const [id, f] of Object.entries(fills)) f.material.opacity = legal.has(id) ? (id === hoverBox ? 0.46 : pulse) : id === hoverBox ? 0.14 : 0;
    renderer.clear();
    world.scale.y = -1; water.visible = false; lagoon.visible = false;
    renderer.render(scene, camera);
    world.scale.y = 1; water.visible = true; lagoon.visible = true;
    renderer.clearDepth();
    renderer.render(scene, camera);
    if (camDirty) { placeBadges(); camDirty = false; }
  }

  Object.assign(api, {
    BOXES,
    async init() {
      await Promise.race([document.fonts.load('800 60px "DM Sans"'), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
      buildLand(); buildPaths(); buildBoxes(); buildScenery(); buildCathedral(); buildSmoke();
      resize(); api.ready = true; requestAnimationFrame(frame);
    },
    sync(s, animate) { animate = animate && !still(); syncWorkers(s, animate); syncBuilt(s, animate); syncBadges(s); },
    /* A new game: clear pieces from the last one and split the boxes into one lane per seat. */
    reset(seats) {
      api.seats = [...seats];
      for (const list of tokens.values()) for (const t of list) pieces.remove(t.mesh);
      tokens.clear(); for (const k of Object.keys(workerGeo)) delete workerGeo[k];
      for (const { mesh } of built.values()) world.remove(mesh);
      built.clear(); cathStages.forEach((m, i) => { m.visible = i === 0; }); cathShown = 0; cathLevels = ''; cathMarks.clear(); taxShown = -1; taxPile.clear();
    },
    setLegal(ids) { legal = new Set(ids); },
    projectWorld: (x, y, z) => { const p = project(x, y, z); return { x: p.x, y: p.y }; },
    screenOf(boxId) { const b = BOXES[boxId] ?? BOXES.guildhall, p = project(b.x, b.level + 0.8, b.z), r = holder.getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; },
    setTheme(dark) {
      const bg = dark ? SKY.dark : SKY.light; renderer.setClearColor(bg); scene.fog.color.set(bg);
      water.material.color.set(dark ? 0x2c475a : LAND.water); lagoon.material.color.set(dark ? 0x2f6a6a : LAND.lagoon);
      hemi.intensity = dark ? 0.8 : 1.7; sun.intensity = dark ? 1.25 : 2.3; sun.color.set(dark ? 0xbfd3ff : 0xfff4e0);
    },
    resetView() { goal.az = 0; goal.pol = 0.62; goal.zoom = 1; },
    setView({ az = 0, pol = 0.62, zoom = 1 } = {}) { Object.assign(goal, { az, pol, zoom }); Object.assign(view, { az, pol, zoom }); camDirty = true; },
    counts: () => ({ tokens: [...tokens.values()].reduce((n, l) => n + l.length, 0), built: built.size, cathedral: cathShown, badges: badges.length, lots: LOTS.length }),
  });
  return api;
})();

const SHAPE_SVG = {
  round: '<circle cx="12" cy="12" r="8.5"/>', point: '<path d="M12 2.5L21.5 20.5H2.5Z"/>', square: '<rect x="3.5" y="3.5" width="17" height="17" rx="1.5"/>',
  drum: '<path d="M4 6.5h16v11H4z"/><ellipse cx="12" cy="6.5" rx="8" ry="2.6"/>', diamond: '<path d="M12 2.5L21 12L12 21.5L3 12Z"/>',
};
export function shapeSvg(pid, size = 14) {
  const c = PCOL[pid], body = SHAPE_SVG[PSHAPE[pid]];
  return `<svg class="shape" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${c}" stroke="#2b2e33" stroke-width="2.4" stroke-linejoin="round">${body}</svg>`;
}

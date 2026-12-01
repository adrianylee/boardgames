// The shared diorama kit: everything a race needs on any circuit (plinth, road, signs, gantry, podium, lights),
// plus the helpers a theme uses to dress the board around it. The contract is public/themes/CONTRACT.md.
// World units are track units (one space = one unit). Track (x, y) sits at world (x, 0, -y).
import {getTrack} from './tracks.js';

export const CLEAR = 0.95;
export const HALF = 0.55;
export const CAR_COLORS = ['#e2453c', '#3a7be0', '#e9b213', '#43a84a', '#8b58cf', '#f0862a'];
export const DEFAULT_PALETTE = {
  sky: ['#9fd0ea', '#cfe7e9', '#f4e6cb'],
  fog: '#f2e3c7',
  grass: '#7dbb58', soil: '#b07a4b', base: '#8c6a55',
  verge: '#e8d2a0',
  asphalt: '#5b5550', line: '#fffaf0',
  kerb: ['#e2453c', '#fffaf1'],
  accent: '#d8463a',
  sun: {color: '#ffdcaa', intensity: 2.5},
  // hemi (the sky light) defaults to {sky: '#fff1d8', ground: palette.grass, intensity: 1.35}.
};
const MARGIN = 5;
const INK = '#2e2a24';

function seedOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry(a) {
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createKit(THREE, scene, trackId, theme = {}) {
  const track = getTrack(trackId);
  const palette = {...DEFAULT_PALETTE, ...(theme.palette ?? {})};
  palette.sun = {...DEFAULT_PALETTE.sun, ...palette.sun};
  palette.hemi = {sky: '#fff1d8', ground: palette.grass, intensity: 1.35, ...palette.hemi};
  const L = track.length;
  const rng = mulberry(seedOf(track.id));
  const root = new THREE.Group();
  const group = new THREE.Group();
  root.add(group);
  scene.add(root);

  const b = track.bounds;
  const ground = {minX: b.minX - MARGIN, maxX: b.maxX + MARGIN, minY: b.minY - MARGIN, maxY: b.maxY + MARGIN + 1};
  const center = {x: (ground.minX + ground.maxX) / 2, y: (ground.minY + ground.maxY) / 2};
  const size = {w: ground.maxX - ground.minX, h: ground.maxY - ground.minY};
  const CORNER_R = 1.7;

  // ---------- materials and small builders ----------
  const mats = new Map();
  function mat(color, opts = {}) {
    const key = String(color) + JSON.stringify(opts);
    if (!mats.has(key)) {
      const o = {color, roughness: 0.82, metalness: 0, flatShading: true};
      if (opts.emissive !== undefined) o.emissive = opts.emissive;
      if (opts.emissiveIntensity !== undefined) o.emissiveIntensity = opts.emissiveIntensity;
      if (opts.opacity !== undefined && opts.opacity < 1) { o.transparent = true; o.opacity = opts.opacity; }
      if (opts.vertexColors) o.vertexColors = true;
      if (opts.double) o.side = THREE.DoubleSide;
      mats.set(key, new THREE.MeshStandardMaterial(o));
    }
    return mats.get(key);
  }
  const paint = m => (typeof m === 'string' ? mat(m) : m);
  const mesh = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, paint(m)); o.position.set(x, y, z); return o; };
  const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const cyl = (rt, rb, h, m, x, y, z, seg = 8) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z);
  const ico = (r, m, x, y, z) => mesh(new THREE.IcosahedronGeometry(r, 0), m, x, y, z);
  const put = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const noCast = o => { o.userData.noCast = true; return o; };
  // A unit gable roof: 1 long on x, 1 deep on z, 1 high, base at 0, ridge along x.
  const gable = (() => {
    const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
    const g = new THREE.ExtrudeGeometry(s, {depth: 1, bevelEnabled: false});
    g.translate(0, 0, -0.5);
    g.rotateY(Math.PI / 2);
    return g;
  })();
  const prism = (len, h, deep, m, x, y, z) => { const o = mesh(gable, m, x, y, z); o.scale.set(len, h, deep); return o; };
  // Colours each radial segment of a round geometry in turn (balloon, carousel and maypole stripes). Use it with
  // mat('#ffffff', {vertexColors: true}).
  function stripes(geo, colors, n) {
    const g = geo.toNonIndexed(), p = g.attributes.position, out = [], c = new THREE.Color();
    for (let i = 0; i < p.count; i += 3) {
      const x = p.getX(i) + p.getX(i + 1) + p.getX(i + 2), z = p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2);
      const k = Math.floor((Math.atan2(z, x) / (2 * Math.PI) + 1) * n) % n;
      c.set(colors[k % colors.length]);
      for (let j = 0; j < 3; j++) out.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(out, 3));
    return g;
  }
  const pick = list => list[Math.floor(rng() * list.length)];
  const between = (a, b) => a + rng() * (b - a);
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  // ---------- geometry queries ----------
  const alongTrack = (d, lateral = 0) => {
    const c = track.at(d);
    return {x: c.x - Math.sin(c.angle) * lateral, y: c.y + Math.cos(c.angle) * lateral, angle: c.angle};
  };
  const NS = Math.round(L / 0.1);
  const sx = new Float32Array(NS), sy = new Float32Array(NS);
  for (let i = 0; i < NS; i++) { const c = track.at(i * L / NS); sx[i] = c.x; sy[i] = c.y; }
  function distToTrack(x, y) {
    let m = Infinity;
    for (let i = 0; i < NS; i++) { const dx = sx[i] - x, dy = sy[i] - y, q = dx * dx + dy * dy; if (q < m) m = q; }
    return Math.sqrt(m);
  }
  function inside(x, y) {
    let hit = false;
    for (let i = 0, j = (NS - 1) & ~1; i < NS; j = i, i += 2) {
      if ((sy[i] > y) !== (sy[j] > y) && x < (sx[j] - sx[i]) * (y - sy[i]) / (sy[j] - sy[i]) + sx[i]) hit = !hit;
    }
    return hit;
  }
  // Distance in from the plinth's rounded edge. Negative is off the board.
  function edgeDist(x, y) {
    const dx = Math.min(x - ground.minX, ground.maxX - x), dy = Math.min(y - ground.minY, ground.maxY - y);
    if (dx < CORNER_R && dy < CORNER_R) return CORNER_R - Math.hypot(CORNER_R - dx, CORNER_R - dy);
    return Math.min(dx, dy);
  }

  const circles = [];
  const cells = new Map();
  const cellKey = (x, y) => Math.floor(x) + ':' + Math.floor(y);
  const reserve = (x, y, radius) => { circles.push({x, y, r: radius}); };
  function open(x, y, spacing) {
    for (const c of circles) if (Math.hypot(c.x - x, c.y - y) < c.r + spacing) return false;
    const reach = Math.ceil(spacing);
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
      const list = cells.get(cellKey(x + i, y + j));
      if (list) for (const p of list) if (Math.hypot(p.x - x, p.y - y) < spacing) return false;
    }
    return true;
  }
  function scatter(count, {where = 'any', min = CLEAR, max = Infinity, spacing = 0.6} = {}) {
    const out = [];
    for (let tries = 0; out.length < count && tries < count * 40 + 400; tries++) {
      const x = ground.minX + rng() * size.w, y = ground.minY + rng() * size.h;
      if (edgeDist(x, y) < 0.25 || !open(x, y, spacing)) continue;
      const d = distToTrack(x, y);
      if (d < min || d > max) continue;
      if (where !== 'any' && inside(x, y) !== (where === 'inside')) continue;
      const key = cellKey(x, y);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push({x, y});
      out.push({x, y});
    }
    return out;
  }
  // The radius of open ground around (x, y): the distance to the nearest of the plinth edge (less 0.2), the track's
  // clear zone and every reserved area (podium, name sign, corner signs, gantry, and whatever the theme reserved).
  // Stops early and returns a partial answer once it is below `need`.
  function room(x, y, need = -Infinity) {
    let r = edgeDist(x, y) - 0.2;
    if (r < need) return r;
    for (const c of circles) r = Math.min(r, Math.hypot(c.x - x, c.y - y) - c.r);
    if (r < need) return r;
    return Math.min(r, distToTrack(x, y) - CLEAR);
  }
  const isFree = (x, y, r = 0) => room(x, y, r) >= r;
  // True when a disc of radius r at (x, y) touches a reserved area. Unlike isFree it ignores the track and the edge.
  const reserved = (x, y, r = 0) => circles.some(c => Math.hypot(c.x - x, c.y - y) < c.r + r);
  function freeSpot(radius = 2, {where = 'any'} = {}) {
    let best = {x: center.x, y: center.y, r: 0};
    for (let x = ground.minX + 0.5; x < ground.maxX; x += 0.5) for (let y = ground.minY + 0.5; y < ground.maxY; y += 0.5) {
      const r = room(x, y, best.r);
      if (r <= best.r) continue;
      if (where !== 'any' && inside(x, y) !== (where === 'inside')) continue;
      best = {x, y, r};
    }
    return best;
  }
  // The nearest free spot of radius r within `reach` of (x, y), searched in rings, or null.
  function nearestFree(x, y, r, reach = 8) {
    for (let ring = 0; ring <= reach; ring += 0.3) {
      const n = Math.max(1, Math.round(ring * 6));
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2, px = x + Math.cos(a) * ring, py = y + Math.sin(a) * ring;
        if (isFree(px, py, r)) return {x: px, y: py};
      }
    }
    return null;
  }
  // A landmark of radius r on the outside of the named corner when there is room, otherwise on the largest open
  // ground. The spot comes back reserved.
  function byCorner(name, r) {
    const c = track.corners.find(k => k.name === name);
    const side = c && c.turn < 0 ? 1 : -1;
    const p = alongTrack(c ? c.line : L / 2, side * (CLEAR + r + 0.5));
    const spot = nearestFree(p.x, p.y, r) ?? freeSpot(r);
    reserve(spot.x, spot.y, r);
    return spot;
  }
  function closestD(x, y) {
    let best = 0, m = Infinity;
    for (let i = 0; i < NS; i++) { const dx = sx[i] - x, dy = sy[i] - y, q = dx * dx + dy * dy; if (q < m) { m = q; best = i; } }
    return best * L / NS;
  }
  // The rot that turns an object's front (local +z) from (x, y) toward (tx, ty).
  const toward = (x, y, tx, ty) => Math.atan2(tx - x, -(ty - y));
  const angleDiff = (a, c) => { let d = c - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

  // ---------- the plinth edges, and coasts along them ----------
  // Each edge has its inward normal (nx, ny), its length, at(t) the point t along it, dist(x, y) how far in from it a
  // point is, and t(x, y) where along it a point is. t runs with +x on bottom and top, with +y on left and right.
  const edges = {
    left: {nx: 1, ny: 0, len: size.h, at: t => ({x: ground.minX, y: ground.minY + t}), dist: x => x - ground.minX, t: (x, y) => y - ground.minY},
    right: {nx: -1, ny: 0, len: size.h, at: t => ({x: ground.maxX, y: ground.minY + t}), dist: x => ground.maxX - x, t: (x, y) => y - ground.minY},
    bottom: {nx: 0, ny: 1, len: size.w, at: t => ({x: ground.minX + t, y: ground.minY}), dist: (x, y) => y - ground.minY, t: x => x - ground.minX},
    top: {nx: 0, ny: -1, len: size.w, at: t => ({x: ground.minX + t, y: ground.maxY}), dist: (x, y) => ground.maxY - y, t: x => x - ground.minX},
  };
  // How far in from `edge` at t the ground stays clear of the track (by CLEAR + 0.5) and of every reserved area, up
  // to max. With no t, the least such depth along the whole edge, 1.2 in from each end.
  function openDepth(edge, t, max = 6) {
    if (t === undefined) {
      let least = max;
      for (let u = 1.2; u < edge.len - 1.2; u += 0.5) least = Math.min(least, openDepth(edge, u, least));
      return least;
    }
    const p = edge.at(t);
    let s = 0.3;
    for (; s < max; s += 0.1) {
      const x = p.x + edge.nx * s, y = p.y + edge.ny * s;
      if (distToTrack(x, y) < CLEAR + 0.5 || reserved(x, y)) break;
    }
    return s;
  }
  const INSET = 0.14, COAST_R = CORNER_R - 0.08;
  function onPlinth(x, y) {
    const x0 = ground.minX + INSET, x1 = ground.maxX - INSET, y0 = ground.minY + INSET, y1 = ground.maxY - INSET;
    x = Math.max(x0, Math.min(x1, x)); y = Math.max(y0, Math.min(y1, y));
    const cx = x < x0 + COAST_R ? x0 + COAST_R : x > x1 - COAST_R ? x1 - COAST_R : null, cy = y < y0 + COAST_R ? y0 + COAST_R : y > y1 - COAST_R ? y1 - COAST_R : null;
    if (cx !== null && cy !== null) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > COAST_R) { x = cx + (x - cx) / d * COAST_R; y = cy + (y - cy) / d * COAST_R; }
    }
    return {x, y};
  }
  // Water along one or more plinth edges, with flat bands (wet sand, beach, promenade) drawn under it. A grid over the
  // board keeps the triangles that touch a band and snaps their outer corners onto its shore, so the water has inner
  // vertices to ripple and a smooth coastline. Each sea is {edge, depth, beach, wobble(t), from, to}; wobble bends the
  // shoreline, from..to limits it to part of the edge. A band's `extra` is how much wider than the water it is, a
  // number or sea => number. The coast reserves its ground.
  function coast({seas, water: {shallow, deep = shallow, fade = 1.3, h: waterH = 0.05}, bands = []}) {
    const step = 0.3, nx = Math.ceil(size.w / step), ny = Math.ceil(size.h / step), Wd = nx + 1;
    const span = s => [s.from ?? -Infinity, s.to ?? Infinity];
    const wobble = (s, t) => (s.wobble ? s.wobble(t) : 0);
    function band(extra, h, color) {
      const px = [], py = [], fv = [], fk = [];
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
        const x = Math.min(ground.minX + i * step, ground.maxX), y = Math.min(ground.minY + j * step, ground.maxY);
        let v = Infinity, k = 0;
        seas.forEach((s, n) => {
          const t = s.edge.t(x, y), [t0, t1] = span(s);
          const d = Math.max(s.edge.dist(x, y) - s.depth - extra(s) - wobble(s, t), t0 - t, t - t1);
          if (d < v) { v = d; k = n; }
        });
        px.push(x); py.push(y); fv.push(v); fk.push(k);
      }
      const tris = [], used = new Map();
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const a = j * Wd + i, b = a + 1, c = a + Wd, d = c + 1;
        for (const t of [[a, b, c], [b, d, c]]) {
          if (!t.some(n => fv[n] < 0)) continue;
          tris.push(t);
          for (const n of t) if (!used.has(n)) used.set(n, used.size);
        }
      }
      const pos = new Float32Array(used.size * 3), col = new Float32Array(used.size * 3), depth = new Float32Array(used.size);
      for (const [n, u] of used) {
        let x = px[n], y = py[n];
        if (fv[n] > 0) {
          const s = seas[fk[n]], e = s.edge, t = e.t(x, y), [t0, t1] = span(s);
          const out = e.dist(x, y) - s.depth - extra(s) - wobble(s, t), along = t < t0 ? t0 - t : t > t1 ? t1 - t : 0;
          if (out > 0) { x -= e.nx * out; y -= e.ny * out; }
          x += Math.abs(e.ny) * along; y += Math.abs(e.nx) * along;
        }
        ({x, y} = onPlinth(x, y));
        pos[u * 3] = x; pos[u * 3 + 1] = h; pos[u * 3 + 2] = -y;
        depth[u] = Math.max(0, -fv[n]);
        if (color) tint.set(color); else tint.set(shallow).lerp(deepColor, Math.min(1, depth[u] / fade));
        col[u * 3] = tint.r; col[u * 3 + 1] = tint.g; col[u * 3 + 2] = tint.b;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(tris.flatMap(t => t.map(n => used.get(n))));
      geo.computeVertexNormals();
      group.add(noCast(mesh(geo, mat('#ffffff', {vertexColors: true}))));
      return {geo, depth};
    }
    const deepColor = new THREE.Color(deep), widths = bands.map(b => (typeof b.extra === 'function' ? b.extra : () => b.extra ?? 0));
    const sea = band(() => 0, waterH);
    bands.forEach((b, i) => band(widths[i], b.h, b.color));
    for (const s of seas) {
      const wide = s.depth + Math.max(0, ...widths.map(w => w(s))), [t0, t1] = span(s);
      for (let t = Math.max(0, t0); t <= Math.min(s.edge.len, t1); t += 0.6) {
        const p = s.edge.at(t);
        reserve(p.x + s.edge.nx * wide / 2, p.y + s.edge.ny * wide / 2, wide / 2 + 0.4);
      }
    }
    // A point on the shoreline of sea s at t, pushed `extra` inland (negative is out to sea), with the yaw that runs
    // along the shore and the yaw that faces the water.
    function shore(s, t, extra = 0) {
      const p = s.edge.at(t), e = s.edge, d = s.depth + wobble(s, t) + extra;
      return {x: p.x + e.nx * d, y: p.y + e.ny * d, along: Math.atan2(-e.nx, e.ny), seaward: Math.atan2(-e.ny, -e.nx)};
    }
    // Rolls the water's inner vertices; call it from the theme's update.
    function ripple(time, amp = 0.011) {
      const a = sea.geo.attributes.position, arr = a.array;
      for (let i = 0; i < a.count; i++) {
        const x = arr[i * 3], z = arr[i * 3 + 2], k = Math.min(1, sea.depth[i] / 0.5);
        arr[i * 3 + 1] = waterH + amp * k * (Math.sin(time * 1.4 + x * 1.9 - z * 0.7) + 0.6 * Math.sin(time * 2.3 - x * 0.8 + z * 2.6));
      }
      a.needsUpdate = true;
    }
    return {seas, shore, ripple};
  }

  // ---------- placing things ----------
  function place(object, x, y, {h = 0, rot = 0, scale = 1} = {}) {
    object.position.set(x, h, -y);
    object.rotation.y = rot;
    if (scale !== 1) object.scale.setScalar(scale);
    group.add(object);
    return object;
  }
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  dummy.rotation.order = 'YXZ';
  // The matrix for one item {x, y, h, rot, rx, rz, scale}: yaw `rot`, then pitch `rx` and roll `rz` in the item's own
  // frame. Inside a parent group, x, h and -y are the parent's local x, y and z.
  function matrix(it, out = new THREE.Matrix4()) {
    dummy.position.set(it.x ?? 0, it.h ?? 0, -(it.y ?? 0));
    dummy.rotation.set(it.rx ?? 0, it.rot ?? 0, it.rz ?? 0);
    if (Array.isArray(it.scale)) dummy.scale.set(...it.scale); else dummy.scale.setScalar(it.scale ?? 1);
    dummy.updateMatrix();
    return out.copy(dummy.matrix);
  }
  // `options` is the parent object, or {parent, live}. A live mesh is one the theme re-poses every frame.
  function instanced(geometry, material, list, options = {}) {
    const {parent = group, live = false} = options.isObject3D ? {parent: options} : options;
    const im = new THREE.InstancedMesh(geometry, material, Math.max(1, list.length));
    im.count = list.length;
    list.forEach((it, i) => {
      im.setMatrixAt(i, matrix(it, dummy.matrix));
      if (it.color !== undefined) im.setColorAt(i, tint.set(it.color));
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    if (live) { im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; }
    im.castShadow = true; im.receiveShadow = true;
    parent.add(im);
    return im;
  }
  // Several instanced parts that move as one body, n copies. Each part is {geo, mat or color, at, colors?, key?,
  // cast?}, `at` its rest pose as a matrix() item. pose(i, base, over) places copy i at matrix `base`; `over` swaps
  // a part's rest matrix by its key (a wing mid-flap).
  function rig(parts, n, {parent = group} = {}) {
    const rest = parts.map(p => matrix(p.at ?? {}));
    const ims = parts.map(p => {
      const im = instanced(p.geo, p.mat ?? mat(p.color ?? '#ffffff'), Array.from({length: n}, (_, i) => ({...p.at, color: p.colors?.[i]})), {parent, live: true});
      if (p.cast === false) im.userData.noCast = true;
      return im;
    });
    const tmp = new THREE.Matrix4();
    return {
      pose(i, base, over) { parts.forEach((p, k) => ims[k].setMatrixAt(i, tmp.multiplyMatrices(base, over?.[p.key] ?? rest[k]))); },
      done() { for (const im of ims) im.instanceMatrix.needsUpdate = true; },
    };
  }
  function label(text, {size = 0.4, color = INK, bg = '#fffaf1'} = {}) {
    const px = 96, font = `700 ${px}px Fredoka, Arial, sans-serif`;
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = font;
    const w = Math.ceil(probe.measureText(text).width + px * 0.9), h = Math.ceil(px * 1.5);
    const tex = canvasTex(w, h, g => {
      if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, w, h, px * 0.3); g.fill(); }
      g.fillStyle = color; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, w / 2, h / 2 + px * 0.06);
    });
    return mesh(new THREE.PlaneGeometry(size * w / h, size), new THREE.MeshStandardMaterial({map: tex, transparent: !bg, roughness: 0.85, side: THREE.DoubleSide}));
  }

  // ---------- light, sky, fog ----------
  const span = Math.max(size.w, size.h);
  scene.fog = new THREE.Fog(palette.fog, span * 1.7, span * 4);
  const hemi = new THREE.HemisphereLight(palette.hemi.sky, palette.hemi.ground, palette.hemi.intensity);
  const sun = new THREE.DirectionalLight(palette.sun.color, palette.sun.intensity);
  sun.position.set(center.x + span * 0.35, span * 0.75, -center.y - span * 0.45);
  sun.target.position.set(center.x, 0, -center.y);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const reach = span * 0.62 + 2;
  Object.assign(sun.shadow.camera, {left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: span * 2.4});
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  root.add(hemi, sun, sun.target);

  const clouds = [];
  const cloudMat = mat('#ffffff');
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    for (let k = 0; k < 4; k++) g.add(put(mesh(new THREE.IcosahedronGeometry(0.6 + rng() * 0.6, 0), cloudMat), k * 0.8 - 1.2, rng() * 0.35, rng() * 0.5));
    g.position.set(ground.minX + rng() * size.w, span * 0.42 + rng() * 3, -ground.maxY - 2 - rng() * 8);
    g.userData = {v: 0.15 + rng() * 0.25, noShadow: true};
    root.add(g);
    clouds.push(g);
  }

  // ---------- plinth ----------
  function roundRect(x0, y0, x1, y1, r) {
    const s = new THREE.Shape();
    s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r); s.lineTo(x1, y1 - r);
    s.quadraticCurveTo(x1, y1, x1 - r, y1); s.lineTo(x0 + r, y1); s.quadraticCurveTo(x0, y1, x0, y1 - r);
    s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
    return s;
  }
  function layer(inset, depth, bevel, top, color, smooth) {
    const sh = roundRect(ground.minX + inset, ground.minY + inset, ground.maxX - inset, ground.maxY - inset, CORNER_R - inset * 0.5);
    const geo = new THREE.ExtrudeGeometry(sh, {depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 12});
    const m = mesh(geo, smooth ? new THREE.MeshStandardMaterial({color, roughness: 1, metalness: 0}) : mat(color));
    m.rotation.x = -Math.PI / 2;
    m.position.y = top - depth - bevel;
    m.receiveShadow = true;
    m.userData.noCast = true;
    root.add(m);
  }
  layer(0.12, 0.3, 0.12, 0, palette.grass, true);
  layer(0.1, 1.1, 0.06, -0.32, palette.soil, false);
  layer(0.4, 0.7, 0.12, -1.5, palette.base, false);

  // ---------- the road ----------
  const road = new THREE.Group();
  root.add(road);
  function ribbon(offsets, y, colorAt, step = 0.06) {
    const N = Math.round(L / step), k = offsets.length, pos = [], col = [], idx = [], c = new THREE.Color();
    for (let i = 0; i <= N; i++) {
      const d = i * L / N;
      for (let j = 0; j < k; j++) {
        const p = alongTrack(d, offsets[j]);
        pos.push(p.x, y, -p.y);
        colorAt(c, d, j);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < k - 1; j++) { const a = i * k + j, n = a + k; idx.push(a, a + 1, n, a + 1, n + 1, n); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = mesh(g, new THREE.MeshStandardMaterial({vertexColors: true, roughness: 1, side: THREE.DoubleSide}));
    m.receiveShadow = true;
    m.userData.noCast = true;
    road.add(m);
    return m;
  }
  const flat = (geo, color, list) => { const im = instanced(geo, mat(color), list, road); im.userData.noCast = true; return im; };

  ribbon([-HALF - 0.3, HALF + 0.3], 0.012, c => c.set(palette.verge));
  const band = [0.94, 1.03, 1.03, 0.97];
  ribbon([-HALF, -0.02, 0.02, HALF], 0.022, (c, d, j) => c.set(palette.asphalt).multiplyScalar(band[j] * (0.96 + rng() * 0.06)));
  ribbon([-HALF + 0.03, -HALF + 0.06], 0.026, c => c.set(palette.line));
  ribbon([HALF - 0.06, HALF - 0.03], 0.026, c => c.set(palette.line));

  const cornerAt = new Set(track.corners.map(c => c.line));
  const dividers = [], dashes = [];
  for (let k = 0; k < L; k++) {
    const q = alongTrack(k + 0.5);
    dashes.push({x: q.x, y: q.y, h: 0.028, rot: q.angle});
    if (k === 0 || cornerAt.has(k)) continue;
    const p = alongTrack(k);
    dividers.push({x: p.x, y: p.y, h: 0.028, rot: p.angle});
  }
  flat(new THREE.BoxGeometry(0.035, 0.008, HALF * 2 * 0.94), palette.line, dividers);
  flat(new THREE.BoxGeometry(0.34, 0.008, 0.03), palette.line, dashes);

  const curvature = d => angleDiff(track.at(d - 0.1).angle, track.at(d + 0.1).angle) / 0.2;
  const kerbs = [];
  for (let d = 0, n = 0; d < L; d += 0.14) {
    if (Math.abs(curvature(d)) < 0.1) continue;
    for (const lat of [-HALF - 0.05, HALF + 0.05]) {
      const p = alongTrack(d, lat);
      kerbs.push({x: p.x, y: p.y, h: 0.035, rot: p.angle, color: palette.kerb[n % 2]});
    }
    n++;
  }
  const kerbMesh = instanced(new THREE.BoxGeometry(0.15, 0.035, 0.12), mat('#ffffff'), kerbs, road);
  kerbMesh.userData.noCast = true;

  // Start/finish line, grid boxes and the gantry.
  const start = track.at(0);
  const startGroup = new THREE.Group();
  startGroup.position.set(start.x, 0, -start.y);
  startGroup.rotation.y = start.angle;
  road.add(startGroup);
  const chequer = canvasTex(64, 256, (g, w, h) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 16; j++) { g.fillStyle = (i + j) % 2 ? INK : '#fbf7ee'; g.fillRect(i * 16, j * 16, 16, 16); }
  });
  const strip = mesh(new THREE.PlaneGeometry(0.28, HALF * 2), new THREE.MeshStandardMaterial({map: chequer, roughness: 1}));
  strip.rotation.x = -Math.PI / 2;
  strip.position.y = 0.03;
  strip.receiveShadow = true;
  startGroup.add(strip);
  const postZ = HALF + 0.3, white = mat('#fbf7ee');
  for (const z of [-postZ, postZ]) startGroup.add(put(cyl(0.05, 0.065, 1.5, white), 0, 0.75, z));
  const bannerTex = canvasTex(1024, 192, (g, w, h) => {
    g.fillStyle = palette.accent; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 64; i++) for (const y of [0, h - 16]) { g.fillStyle = i % 2 ? INK : '#fff'; g.fillRect(i * 16, y, 16, 16); }
    g.fillStyle = '#fff'; g.font = '700 104px Fredoka, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('START  ·  FINISH', w / 2, h / 2 + 6, w - 60);
  });
  const bannerW = postZ * 2 + 0.16;
  startGroup.add(put(box(0.08, 0.36, bannerW, mat(palette.accent)), 0, 1.38, 0));
  for (const s of [1, -1]) {
    const pl = mesh(new THREE.PlaneGeometry(bannerW - 0.06, 0.33), new THREE.MeshStandardMaterial({map: bannerTex, roughness: 0.9}));
    pl.position.set(s * 0.045, 1.38, 0);
    pl.rotation.y = s * Math.PI / 2;
    pl.userData.noCast = true;
    startGroup.add(pl);
  }
  // A board along the top, so the gantry also reads from the side of the straight.
  startGroup.add(put(box(0.5, 0.2, 0.05, mat(INK)), 0, 1.66, 0));
  for (const s of [1, -1]) {
    const top = mesh(new THREE.PlaneGeometry(0.18, 0.48), new THREE.MeshStandardMaterial({map: chequer, roughness: 1}));
    top.rotation.z = Math.PI / 2;
    top.position.set(0, 1.66, s * 0.03);
    if (s < 0) top.rotation.y = Math.PI;
    top.userData.noCast = true;
    startGroup.add(top);
  }
  for (const lat of [-postZ, postZ]) { const p = alongTrack(0, lat); reserve(p.x, p.y, 0.3); }

  const gridMarks = [];
  for (let k = 1; k <= 3; k++) for (const spot of [0, 1]) {
    const p = track.spacePose(-k, spot);
    const fx = Math.cos(p.angle), fy = Math.sin(p.angle);
    gridMarks.push({x: p.x + fx * 0.44, y: p.y + fy * 0.44, h: 0.029, rot: p.angle, scale: [0.04, 1, 0.36]});
    for (const side of [-0.18, 0.18]) gridMarks.push({x: p.x + fx * 0.3 - fy * side, y: p.y + fy * 0.3 + fx * side, h: 0.029, rot: p.angle, scale: [0.3, 1, 0.035]});
  }
  flat(new THREE.BoxGeometry(1, 0.008, 1), palette.line, gridMarks);

  // Corner lines and the signs that show each turn's number and limit.
  const signs = [];
  for (const corner of track.corners) {
    const line = [];
    for (let j = 0; j < 8; j++) {
      const q = alongTrack(corner.line, -HALF + (j + 0.5) * (2 * HALF / 8));
      line.push({x: q.x, y: q.y, h: 0.03, rot: q.angle, color: palette.kerb[j % 2]});
    }
    const lm = instanced(new THREE.BoxGeometry(0.07, 0.012, 2 * HALF / 8 * 0.98), mat('#ffffff'), line, road);
    lm.userData.noCast = true;
    const outside = corner.turn > 0 ? -1 : 1;
    const sp = alongTrack(corner.line, outside * (HALF + 0.3));
    reserve(sp.x, sp.y, 0.45);
    const g = new THREE.Group();
    g.position.set(sp.x, 0, -sp.y);
    road.add(g);
    g.add(cyl(0.03, 0.03, 0.9, mat('#9a9aa2'), 0, 0.45, 0, 6));
    const tex = canvasTex(256, 384, x => {
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = INK; x.beginPath(); x.roundRect(30, 4, 196, 112, 30); x.fill();
      x.fillStyle = '#ffd86b'; x.font = '700 92px Fredoka, Arial, sans-serif'; x.fillText('T' + corner.n, 128, 66);
      x.fillStyle = palette.kerb[0]; x.beginPath(); x.arc(128, 256, 124, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.beginPath(); x.arc(128, 256, 96, 0, 7); x.fill();
      x.fillStyle = INK; x.font = '700 150px Fredoka, Arial, sans-serif'; x.fillText(corner.limit, 128, 268);
    });
    const board = mesh(new THREE.PlaneGeometry(0.8, 1.2), new THREE.MeshStandardMaterial({map: tex, transparent: true, alphaTest: 0.4, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x000000}));
    board.position.y = 1.4;
    g.add(board);
    const halo = mesh(new THREE.RingGeometry(0.4, 0.56, 28), new THREE.MeshBasicMaterial({color: palette.kerb[0], transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false}));
    halo.position.set(0, 1.2, -0.01);
    halo.userData.noCast = true;
    g.add(halo);
    signs.push({g, board, halo, corner});
  }

  // ---------- the name sign, a postcard billboard on the far edge ----------
  const signPos = {x: center.x, y: ground.maxY - 1.15};
  const nameSign = new THREE.Group();
  nameSign.position.set(signPos.x, 0, -signPos.y);
  root.add(nameSign);
  const cardW = Math.min(7.2, size.w * 0.3), cardH = cardW * 0.44;
  const postcard = canvasTex(1024, 450, (g, w, h) => {
    g.fillStyle = palette.accent; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fffaf1'; g.beginPath(); g.roundRect(18, 18, w - 36, h - 36, 26); g.fill();
    const sky = g.createLinearGradient(0, 30, 0, h - 30);
    sky.addColorStop(0, palette.sky[0]); sky.addColorStop(0.6, palette.sky[1]); sky.addColorStop(1, palette.sky[2]);
    g.fillStyle = sky; g.beginPath(); g.roundRect(34, 34, w - 68, h - 68, 16); g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = INK; g.font = '800 34px Nunito, Arial, sans-serif';
    g.fillText('G R E E T I N G S   F R O M', w / 2, 86);
    let px = 150;
    do { g.font = `700 ${px}px Fredoka, Arial, sans-serif`; px -= 6; } while (g.measureText(track.name).width > w - 130 && px > 60);
    g.lineJoin = 'round'; g.lineWidth = 20; g.strokeStyle = '#fffaf1'; g.strokeText(track.name, w / 2, 212);
    g.fillStyle = INK; g.globalAlpha = 0.25; g.fillText(track.name, w / 2 + 5, 220); g.globalAlpha = 1;
    g.fillStyle = palette.accent; g.fillText(track.name, w / 2, 212);
    g.fillStyle = INK; g.font = '700 46px Fredoka, Arial, sans-serif';
    g.fillText(track.place.toUpperCase(), w / 2, 332, w - 140);
    for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? INK : '#fffaf1'; g.fillRect(52 + i * 23, h - 66, 23, 14); }
  });
  nameSign.add(put(box(cardW + 0.14, cardH + 0.14, 0.1, mat('#fffaf1')), 0, 1.0 + cardH / 2, 0));
  const face = mesh(new THREE.PlaneGeometry(cardW, cardH), new THREE.MeshStandardMaterial({map: postcard, roughness: 0.85}));
  face.position.set(0, 1.0 + cardH / 2, 0.056);
  face.userData.noCast = true;
  nameSign.add(face);
  for (const x of [-cardW * 0.36, cardW * 0.36]) nameSign.add(cyl(0.07, 0.09, 1.1, mat('#8a5a36'), x, 0.5, -0.02, 6));
  for (const x of [-cardW * 0.33, 0, cardW * 0.33]) reserve(signPos.x + x, signPos.y, cardW * 0.2 + 0.4);

  // ---------- the podium, on the nearest open ground to the start line ----------
  const POD_W = 4.9, POD_D = 2.3;
  function podiumFits(x, y) {
    for (const [dx, dy] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1], [0.5, 1], [-0.5, 1], [0.5, -1], [-0.5, -1]]) {
      const px = x + dx * POD_W / 2, py = y + dy * POD_D / 2;
      if (edgeDist(px, py) < 0.3 || distToTrack(px, py) < CLEAR + 0.1) return false;
      for (const c of circles) if (Math.hypot(c.x - px, c.y - py) < c.r) return false;
    }
    return true;
  }
  let podPos = null;
  const gridMid = track.at(L - 1.5);
  for (let x = ground.minX + 0.5; x < ground.maxX; x += 0.5) for (let y = ground.minY + 0.5; y < ground.maxY; y += 0.5) {
    const d = Math.hypot(x - gridMid.x, y - gridMid.y);
    if (podPos && d >= podPos.d) continue;
    if (podiumFits(x, y)) podPos = {x, y, d};
  }
  podPos ??= {x: center.x, y: ground.minY + 1.6, d: 0};
  const pod = new THREE.Group();
  pod.position.set(podPos.x, 0, -podPos.y);
  root.add(pod);
  pod.add(put(box(POD_W - 0.2, 0.1, POD_D - 0.2, mat('#fffaf1')), 0, 0.05, 0));
  const steps = [[0, 0.62, '#f0b52e', '1'], [-1.4, 0.44, '#c9ced6', '2'], [1.4, 0.3, '#c98a4f', '3']];
  const spots = [];
  for (const [x, h, color, n] of steps) {
    pod.add(put(box(1.3, h, 1.0, mat(color)), x, 0.1 + h / 2, -0.4));
    const t = canvasTex(128, 128, (q, w) => { q.fillStyle = '#fff'; q.font = '700 100px Fredoka, Arial, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(n, w / 2, 72); });
    const plaque = mesh(new THREE.PlaneGeometry(Math.min(0.5, h * 0.9), Math.min(0.5, h * 0.9)), new THREE.MeshBasicMaterial({map: t, transparent: true}));
    plaque.position.set(x, 0.1 + h / 2, 0.105);
    plaque.userData.noCast = true;
    pod.add(plaque);
    spots.push({x: podPos.x + x, y: podPos.y + 0.4, h: 0.1 + h, rot: -0.12});
  }
  for (const x of [-1.4, 0, 1.4]) spots.push({x: podPos.x + x, y: podPos.y - 0.62, h: 0.1, rot: -0.12});
  const backTex = canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = palette.accent; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 32; i++) { g.fillStyle = i % 2 ? INK : '#fff'; g.fillRect(i * 16, 0, 16, 16); }
    g.fillStyle = '#fff'; g.font = '700 84px Fredoka, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('PODIUM', w / 2, h / 2 + 12);
  });
  pod.add(put(box(POD_W - 0.5, 1.2, 0.08, mat(palette.accent)), 0, 1.5, -1.0));
  const back = mesh(new THREE.PlaneGeometry(POD_W - 0.56, 1.14), new THREE.MeshStandardMaterial({map: backTex, roughness: 0.9}));
  back.position.set(0, 1.5, -0.955);
  back.userData.noCast = true;
  pod.add(back);
  for (const x of [-(POD_W - 0.7) / 2, (POD_W - 0.7) / 2]) pod.add(cyl(0.05, 0.06, 2.1, white, x, 1.05, -1.0, 6));
  for (const dx of [-1.5, 0, 1.5]) reserve(podPos.x + dx, podPos.y, 1.45);
  const podium = {x: podPos.x, y: podPos.y, spots};

  function finish() {
    root.traverse(o => {
      if (!o.isMesh) return;
      let skip = false;
      for (let p = o; p && !skip; p = p.parent) skip = !!p.userData.noShadow;
      if (skip) return;
      o.castShadow = !o.userData.noCast;
      o.receiveShadow = true;
    });
  }
  function update(dt) {
    for (const c of clouds) { c.position.x += c.userData.v * dt; if (c.position.x > ground.maxX + 12) c.position.x = ground.minX - 12; }
  }
  function dispose() {
    scene.remove(root);
    scene.fog = null;
    root.traverse(o => {
      o.geometry?.dispose();
      for (const m of [].concat(o.material ?? [])) { m.map?.dispose(); m.dispose(); }
    });
    sun.shadow.map?.dispose();
  }

  return {
    THREE, group, track, ground, rng, mat, place, distToTrack, inside, scatter, reserve, freeSpot, alongTrack, instanced, label, CLEAR,
    palette, root, center, size, signs, podium, sun, finish, update, dispose,
    edgeDist, room, isFree, reserved, nearestFree, byCorner, closestD, toward, angleDiff, edges, openDepth, coast, matrix, rig,
    pick, between, mesh, box, cyl, ico, prism, gable, stripes, noCast, canvasTex,
  };
}

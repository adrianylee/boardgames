// The room around the table. Level 0 is the plain bar; levels 1 and 2 dress it up as The Muddy Trough.
import * as THREE from "three";

export const TABLE_TOP = 1.06;
const T = TABLE_TOP, TABLE_R = 2.0, PI = Math.PI, TAU = PI * 2;
const BAR = PI, HEARTH = -PI / 2, JUKEBOX = PI / 2;
const FONT = '"Arial Rounded MT Bold", "Trebuchet MS", Arial, sans-serif';
const CHALK = '"Segoe Print", "Comic Sans MS", "Chalkboard SE", cursive';

function canvasTex(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { tex: t, canvas: c };
}
function glow(color) {
  return canvasTex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, color); r.addColorStop(0.4, color.replace(/[\d.]+\)$/, "0.5)")); r.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }).tex;
}
function seeded(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
const flick = (t, s) => 0.5 + 0.3 * Math.sin(t * 7.3 + s) * Math.sin(t * 3.1 + s * 1.7) + 0.2 * Math.sin(t * 17.9 + s * 3.1);
const smooth = (k) => k * k * (3 - 2 * k);

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

// Parts are [geometry, color, position, rotation, scale]; missing axes default to 0 (or 1 for scale). Rotation is applied
// yaw last, so a part can be tilted and then turned.
function merge(parts) {
  const pos = [], nor = [], uv = [], col = [];
  for (const [g, color, p = [0, 0, 0], r = [0, 0, 0], s = 1] of parts) {
    const ng = g.index ? g.toNonIndexed() : g.clone();
    ng.applyMatrix4(_m.compose(_p.set(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0), _q.setFromEuler(_e.set(r[0] ?? 0, r[1] ?? 0, r[2] ?? 0, "YXZ")), typeof s === "number" ? _s.setScalar(s) : _s.set(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1)));
    _c.set(color);
    const P = ng.attributes.position, N = ng.attributes.normal, U = ng.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      nor.push(N.getX(i), N.getY(i), N.getZ(i));
      uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      col.push(_c.r, _c.g, _c.b);
    }
    ng.dispose();
  }
  for (const [g] of parts) g.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return geo;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, n = 10) => new THREE.CylinderGeometry(rt, rb, h, n);
const ball = (r, n = 12) => new THREE.SphereGeometry(r, n, Math.max(6, n * 0.7 | 0));
const rock = () => new THREE.DodecahedronGeometry(1, 0);
const flatMat = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, ...o });
const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };

// Stands an object against the wall at angle `a` (0 faces +z), with its local +z pointing at the table.
function onWall(obj, a, r, y) {
  obj.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
  obj.rotation.y = a + PI;
  return obj;
}
function sprite(tex, color, sx, sy, opacity) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, opacity, ...additive }));
  s.scale.set(sx, sy, 1);
  return s;
}

export function buildRoom(scene, level = 2) {
  const group = new THREE.Group();
  group.name = "room";
  const anim = [];
  const base = buildBase(group, level);
  if (level > 0) {
    const ctx = { root: group, level, anim, rand: seeded(1887), soft: glow("rgba(255,255,255,1)"), ...base };
    for (const build of [timber, rug, neonSign, fireplace, jukebox, wallArt, sconceBrackets, farmyard, ceilingFan, fairyLights, regulars]) build(ctx);
    if (level > 1) { dust(ctx); lampBeam(ctx); sconceFlicker(ctx); }
  }
  scene.add(group);
  const update = (dt, t) => { for (const f of anim) f(dt, t); };
  update(0, 0);
  return {
    group,
    update,
    dispose() {
      scene.remove(group);
      group.traverse((o) => {
        // Sprites share one geometry inside three.js, so it is not ours to free.
        if (!o.isSprite) o.geometry?.dispose();
        for (const m of [].concat(o.material ?? [])) {
          for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
          m.dispose();
        }
        if (o.isLight || o.isInstancedMesh) o.dispose();
      });
    },
  };
}

function buildBase(root, level) {
  const wood = (w, h, base, line) => canvasTex(w, h, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      g.fillStyle = line; g.fillRect(0, y, w, 2);
      for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(0,0,0,${0.04 + Math.random() * 0.06})`; g.fillRect(Math.random() * w, y + 4 + Math.random() * 24, 40 + Math.random() * 120, 1.5); }
    }
  }).tex;
  const floorTex = wood(512, 512, "#3b2416", "#21130b");
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(6, 6);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 48), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.8 }));
  floor.rotation.x = -PI / 2;
  floor.receiveShadow = true;
  root.add(floor);
  let wallTex;
  if (level > 0) {
    wallTex = tavernWall();
    wallTex.wrapS = THREE.RepeatWrapping;
    wallTex.repeat.set(12, 1);
  } else {
    wallTex = wood(512, 256, "#2a1a10", "#170d07");
    wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
    wallTex.repeat.set(10, 2);
    wallTex.rotation = PI / 2;
  }
  const walls = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 6, 40, 1, true), new THREE.MeshStandardMaterial({ map: wallTex, side: THREE.BackSide, roughness: 0.9 }));
  walls.position.y = 3;
  root.add(walls);

  const bar = new THREE.Group();
  bar.position.set(0, 0, -6.6);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(7, 1.1, 0.9), new THREE.MeshStandardMaterial({ color: 0x4a2a17, roughness: 0.5 }));
  counter.position.y = 0.55;
  const top = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.08, 1.05), new THREE.MeshStandardMaterial({ color: 0x6b3d20, roughness: 0.3 }));
  top.position.y = 1.12;
  bar.add(counter, top);
  const hues = [0x7a2a10, 0x2c6a2a, 0x9a7a20, 0x3a2a6a, 0x8a1a2a, 0xc0a060];
  for (let shelf = 0; shelf < 3; shelf++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.06, 0.35), new THREE.MeshStandardMaterial({ color: 0x3a2112 }));
    plank.position.set(0, 1.8 + shelf * 0.7, -0.75);
    bar.add(plank);
    for (let k = 0; k < 16; k++) {
      const hgt = 0.3 + Math.random() * 0.2, color = hues[(k * 7 + shelf * 3) % hues.length];
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, hgt, 10), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.15, transparent: true, opacity: 0.85 }));
      b.position.set(-3 + k * 0.4 + Math.random() * 0.1, 1.83 + hgt / 2 + shelf * 0.7, -0.75);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.12, 8), b.material);
      neck.position.y = hgt / 2 + 0.06;
      b.add(neck);
      bar.add(b);
    }
  }
  const glowBar = new THREE.PointLight(0xff8a3a, 8, 6, 1.6);
  glowBar.position.set(0, 2.6, -0.2);
  bar.add(glowBar);
  root.add(bar);

  for (const [x, z] of [[-5.2, 3.6], [5.4, 3.2], [-5.6, -2.8], [5.8, -3.4]]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.1, 20), new THREE.MeshStandardMaterial({ color: 0x5b3820, roughness: 0.8 }));
    barrel.position.set(x, 0.55, z);
    for (const y of [-0.35, 0.35]) { const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.025, 6, 24), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.6 })); hoop.rotation.x = PI / 2; hoop.position.y = y; barrel.add(hoop); }
    root.add(barrel);
  }
  const halos = [];
  for (const a of [0.9, 2.2, 4.1, 5.4]) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffc070 }));
    bulb.position.set(Math.sin(a) * 7.6, 2.6, Math.cos(a) * 7.6);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow("rgba(255,170,80,0.9)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.copy(bulb.position);
    halo.scale.setScalar(1.6);
    root.add(bulb, halo);
    halos.push({ a, halo });
  }

  const table = new THREE.Group();
  const felt = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_R - 0.12, TABLE_R - 0.12, 0.04, 64), new THREE.MeshStandardMaterial({ color: 0x5e1d24, roughness: 0.95 }));
  felt.position.y = T - 0.02;
  felt.receiveShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(TABLE_R - 0.06, 0.09, 12, 72), new THREE.MeshStandardMaterial({ color: 0x3a1f10, roughness: 0.4 }));
  rim.rotation.x = PI / 2;
  rim.position.y = T - 0.01;
  rim.castShadow = rim.receiveShadow = true;
  const slab = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_R, TABLE_R - 0.1, 0.12, 64), new THREE.MeshStandardMaterial({ color: 0x4a2814, roughness: 0.6 }));
  slab.position.y = T - 0.1;
  slab.castShadow = true;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, T - 0.15, 16), new THREE.MeshStandardMaterial({ color: 0x3a1f10 }));
  post.position.y = (T - 0.15) / 2;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.08, 24), new THREE.MeshStandardMaterial({ color: 0x2c170b }));
  foot.position.y = 0.04;
  table.add(felt, rim, slab, post, foot);
  root.add(table);

  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.45, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x1d3a2a, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.4 }));
  shade.position.set(0, 4.35, 0);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe0a0 }));
  bulb.position.set(0, 4.2, 0);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 2, 6), new THREE.MeshBasicMaterial({ color: 0x111111 }));
  cord.position.set(0, 5.5, 0);
  root.add(shade, bulb, cord);
  return { halos, wood };
}

// Brick wainscot, a dado rail and upright planks, darkening towards the ceiling. Tiles every 1/12 of the wall.
function tavernWall() {
  return canvasTex(512, 1024, (g, w, h) => {
    const R = seeded(7), brickTop = h - 240;
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = `hsl(22, 40%, ${11 + R() * 6}%)`; g.fillRect(x, 0, 32, brickTop);
      g.fillStyle = "#140a05"; g.fillRect(x, 0, 2, brickTop);
      for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(0,0,0,${0.06 + R() * 0.08})`; g.fillRect(x + 4 + R() * 24, R() * brickTop, 1.5, 40 + R() * 180); }
      g.fillStyle = "#140a05"; g.fillRect(x, R() * brickTop, 32, 2);
      if (R() < 0.3) { g.fillStyle = "rgba(20,10,5,.6)"; g.beginPath(); g.ellipse(x + 16, R() * brickTop, 4, 7, 0, 0, TAU); g.fill(); }
    }
    g.fillStyle = "#1e1009"; g.fillRect(0, brickTop, w, 240);
    for (let row = 0; row * 20 < 240; row++) {
      for (let x = row % 2 ? -16 : 0; x < w; x += 32) {
        g.fillStyle = `hsl(${10 + R() * 10}, ${40 + R() * 15}%, ${17 + R() * 10}%)`;
        g.fillRect(x + 2, brickTop + row * 20 + 2, 28, 16);
      }
    }
    g.fillStyle = "#4a2a16"; g.fillRect(0, brickTop - 16, w, 16);
    g.fillStyle = "#6b3d20"; g.fillRect(0, brickTop - 16, w, 3);
    g.fillStyle = "#140a05"; g.fillRect(0, brickTop, w, 3);
    const shadow = g.createLinearGradient(0, 0, 0, h);
    shadow.addColorStop(0, "rgba(0,0,0,.75)"); shadow.addColorStop(0.45, "rgba(0,0,0,0)"); shadow.addColorStop(0.9, "rgba(0,0,0,0)"); shadow.addColorStop(1, "rgba(0,0,0,.45)");
    g.fillStyle = shadow; g.fillRect(0, 0, w, h);
  }).tex;
}

function timber({ root, wood }) {
  const ceilTex = wood(512, 512, "#24150c", "#120904");
  ceilTex.wrapS = ceilTex.wrapT = THREE.RepeatWrapping;
  ceilTex.repeat.set(5, 5);
  const ceiling = new THREE.Mesh(new THREE.CircleGeometry(8, 40), new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.95 }));
  ceiling.rotation.x = PI / 2;
  ceiling.position.y = 6;
  const parts = [];
  for (let k = 0; k < 12; k++) {
    const a = (k + 0.5) * TAU / 12;
    if (Math.abs(a - BAR) < 0.6) continue;
    parts.push([box(0.24, 6, 0.2), 0x2e1a0d, [Math.sin(a) * 7.86, 3, Math.cos(a) * 7.86], [0, a, 0]]);
  }
  for (let k = 0; k < 8; k++) {
    const a = k * TAU / 8 + TAU / 16;
    parts.push([box(0.2, 0.24, 7.5), 0x2a170b, [Math.sin(a) * 4.25, 5.88, Math.cos(a) * 4.25], [0, a, 0]]);
  }
  root.add(ceiling, new THREE.Mesh(merge(parts), flatMat()));
}

function rug({ root }) {
  const tex = canvasTex(512, 512, (g) => {
    const c = 256, px = 256 / 3.4;
    const ring = (r0, r1, color) => { g.fillStyle = color; g.beginPath(); g.arc(c, c, r1 * px, 0, TAU); g.arc(c, c, r0 * px, 0, TAU, true); g.fill(); };
    ring(0, 3.4, "#e2c79a");
    ring(0, 3.3, "#5a1616");
    ring(3.05, 3.2, "#c8923e");
    ring(2.25, 3.05, "#2b0c0c");
    ring(2.15, 2.25, "#c8923e");
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * TAU, r = 2.65 * px, x = c + Math.cos(a) * r, y = c + Math.sin(a) * r;
      g.save(); g.translate(x, y); g.rotate(a + PI / 2);
      if (k % 2) {
        g.fillStyle = "#d9a24a"; g.beginPath(); g.ellipse(0, 0, 13, 9, 0, 0, TAU); g.fill();
        g.fillStyle = "#2b0c0c"; for (const dx of [-4.5, 4.5]) { g.beginPath(); g.ellipse(dx, 0, 2.2, 4, 0, 0, TAU); g.fill(); }
      } else {
        g.fillStyle = "#8a2a1e"; g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 0); g.lineTo(0, 12); g.lineTo(-8, 0); g.fill();
      }
      g.restore();
    }
    ring(0, 2.15, "#6a1c18");
    g.strokeStyle = "rgba(200,146,62,.35)"; g.lineWidth = 3;
    for (const r of [1.3, 1.7]) { g.beginPath(); g.arc(c, c, r * px, 0, TAU); g.stroke(); }
    g.strokeStyle = "#e2c79a"; g.lineWidth = 2;
    for (let k = 0; k < 160; k++) { const a = (k / 160) * TAU; g.beginPath(); g.moveTo(c + Math.cos(a) * 3.3 * px, c + Math.sin(a) * 3.3 * px); g.lineTo(c + Math.cos(a) * 3.42 * px, c + Math.sin(a) * 3.42 * px); g.stroke(); }
  }).tex;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 1, alphaTest: 0.05, polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(3.45, 64), mat);
  mesh.rotation.x = -PI / 2;
  mesh.position.y = 0.006;
  mesh.receiveShadow = true;
  root.add(mesh);
}

// Draws a stroke three times, wide and blurred, then the tube, then a hot core, so it reads as glass neon.
function neon(g, color, width, draw) {
  g.save();
  g.lineCap = g.lineJoin = "round";
  g.strokeStyle = g.shadowColor = color;
  g.globalAlpha = 0.4; g.lineWidth = width * 2.6; g.shadowBlur = 40; draw();
  g.globalAlpha = 1; g.lineWidth = width; g.shadowBlur = 16; draw();
  g.shadowBlur = 0; g.strokeStyle = "rgba(255,246,232,.9)"; g.lineWidth = width * 0.32; draw();
  g.restore();
}

function neonSign({ root, level, anim, soft }) {
  const W = 1024, H = 384, PINK = "#ff4f9a", AMBER = "#ffae34";
  const text = (g, s, size, y) => { g.font = `bold ${size}px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; if ("letterSpacing" in g) g.letterSpacing = `${size * 0.08}px`; return () => g.strokeText(s, 650, y); };
  const steady = canvasTex(W, H, (g) => {
    const cx = 175, cy = 200, path = (fn) => () => { g.beginPath(); fn(); g.stroke(); };
    neon(g, PINK, 9, path(() => g.arc(cx, cy, 118, 0, TAU)));
    neon(g, PINK, 9, path(() => { g.moveTo(cx - 98, cy - 66); g.lineTo(cx - 118, cy - 168); g.lineTo(cx - 40, cy - 112); }));
    neon(g, PINK, 9, path(() => { g.moveTo(cx + 98, cy - 66); g.lineTo(cx + 118, cy - 168); g.lineTo(cx + 40, cy - 112); }));
    neon(g, PINK, 9, path(() => g.ellipse(cx, cy + 32, 52, 36, 0, 0, TAU)));
    neon(g, PINK, 7, path(() => { g.ellipse(cx - 18, cy + 32, 6, 11, 0, 0, TAU); g.moveTo(cx + 24, cy + 32); g.ellipse(cx + 18, cy + 32, 6, 11, 0, 0, TAU); }));
    neon(g, PINK, 8, path(() => { g.moveTo(cx - 64, cy - 30); g.quadraticCurveTo(cx - 46, cy - 48, cx - 28, cy - 30); }));
    neon(g, PINK, 8, path(() => g.arc(cx + 46, cy - 34, 8, 0, TAU)));
    neon(g, AMBER, 7, text(g, "THE MUDDY", 82, 120));
  });
  const trough = canvasTex(W, H, (g) => neon(g, AMBER, 9, text(g, "TROUGH", 150, 270)));
  // Hung on chains over the bar rather than on the wall, so it sits inside a seated pig's default view.
  const sign = onWall(new THREE.Group(), BAR, 6.35, 3.3);
  const geo = new THREE.PlaneGeometry(3.3, 1.24);
  geo.translate(0, 0, 0.05);
  const a = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: steady.tex, toneMapped: false, ...additive }));
  const b = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: trough.tex, toneMapped: false, ...additive }));
  const board = new THREE.Mesh(merge([
    [box(3.5, 1.32, 0.05), 0x140a06, [0, 0, 0]],
    [box(3.6, 0.07, 0.08), 0x4a2a16, [0, 0.68, 0]], [box(3.6, 0.07, 0.08), 0x4a2a16, [0, -0.68, 0]],
    [box(0.07, 1.42, 0.08), 0x4a2a16, [-1.78, 0, 0]], [box(0.07, 1.42, 0.08), 0x4a2a16, [1.78, 0, 0]],
    ...[-1.5, 1.5].map((x) => [cyl(0.012, 0.012, 2.0, 4), 0x3a3a3a, [x, 1.7, 0]]),
  ]), flatMat({ roughness: 0.6 }));
  const halo = sprite(soft, 0xff5a8a, 5.5, 2.4, 0.12);
  halo.position.z = 0.15;
  sign.add(board, halo, a, b);
  let light = null;
  if (level > 1) {
    light = new THREE.PointLight(0xff5f96, 5, 6, 1.6);
    light.position.set(0, -0.4, 0.8);
    sign.add(light);
  }
  root.add(sign);
  anim.push((dt, t) => {
    const hum = 0.93 + 0.07 * Math.sin(t * 61) * Math.sin(t * 2.3);
    // Every seven seconds TROUGH stutters for half a second, like a tired transformer.
    const p = t % 7.3, dead = p > 6.6 && Math.sin(t * 47) + Math.sin(t * 29) > 0.3;
    a.material.color.setScalar(hum);
    b.material.color.setScalar(dead ? 0.12 : hum);
    halo.material.opacity = 0.12 * hum;
    if (light) light.intensity = dead ? 3.6 : 5 * hum;
  });
}

function portraitTex(o) {
  return canvasTex(256, 320, (g, w, h) => {
    g.fillStyle = o.bg; g.fillRect(0, 0, w, h);
    const v = g.createRadialGradient(w / 2, h * 0.42, 20, w / 2, h * 0.45, 200);
    v.addColorStop(0, "rgba(255,220,170,.18)"); v.addColorStop(1, "rgba(0,0,0,.55)");
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    const cx = w / 2, cy = 140, ell = (x, y, rx, ry, c, rot = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };
    ell(cx, 300, 100, 70, o.coat);
    if (o.collar) { g.fillStyle = o.collar; g.beginPath(); g.moveTo(cx - 34, 232); g.lineTo(cx, 280); g.lineTo(cx + 34, 232); g.fill(); }
    for (const s of [-1, 1]) { g.fillStyle = o.skin; g.beginPath(); g.moveTo(cx + s * 40, cy - 52); g.lineTo(cx + s * 64, cy - 100); g.lineTo(cx + s * 72, cy - 34); g.fill(); }
    ell(cx, cy, 74, 68, o.skin);
    ell(cx - 44, cy + 20, 14, 9, "rgba(230,90,110,.45)");
    ell(cx + 44, cy + 20, 14, 9, "rgba(230,90,110,.45)");
    ell(cx, cy + 22, 30, 21, o.snout);
    ell(cx - 10, cy + 22, 4.5, 8, "#5a2a2a");
    ell(cx + 10, cy + 22, 4.5, 8, "#5a2a2a");
    for (const s of [-1, 1]) { ell(cx + s * 26, cy - 16, 7, 8, "#1a1010"); ell(cx + s * 26 + 2, cy - 19, 2.2, 2.2, "#fff"); }
    o.extra?.(g, cx, cy, ell);
    g.fillStyle = "#b8893a"; g.fillRect(58, h - 42, w - 116, 26);
    g.fillStyle = "#2a1808"; g.font = `bold 15px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(o.name, cx, h - 29);
  }).tex;
}
const PORTRAITS = [
  { name: "SIR OINKSWORTH", bg: "#20382a", skin: "#f2b5ab", snout: "#e08f86", coat: "#1c1c22", collar: "#f4efe8", extra: (g, cx, cy, ell) => {
    g.fillStyle = "#141418"; g.fillRect(cx - 50, cy - 140, 100, 78); ell(cx, cy - 62, 82, 12, "#141418");
    g.fillStyle = "#7a1a1a"; g.fillRect(cx - 50, cy - 80, 100, 10);
    g.strokeStyle = "#d8b860"; g.lineWidth = 3; g.beginPath(); g.arc(cx + 26, cy - 16, 13, 0, TAU); g.moveTo(cx + 37, cy - 8); g.lineTo(cx + 44, cy + 50); g.stroke();
  } },
  { name: "MADAME TRUFFLE", bg: "#47202c", skin: "#f7ddd4", snout: "#eeb1a6", coat: "#5a1d4a", extra: (g, cx, cy, ell) => {
    for (let k = 0; k < 9; k++) ell(cx - 48 + k * 12, 232 + Math.sin(k / 8 * PI) * 12, 6, 6, "#f4efe8");
    ell(cx + 54, cy - 60, 18, 14, "#e8506a"); ell(cx + 54, cy - 60, 6, 6, "#ffd36a");
  } },
  { name: "BIG HAM", bg: "#262c44", skin: "#a4502b", snout: "#8a3f22", coat: "#3a2a1a", collar: "#c8a050", extra: (g, cx, cy, ell) => {
    ell(cx, cy - 66, 66, 12, "#2a1e14"); ell(cx, cy - 86, 44, 28, "#2a1e14");
    g.fillStyle = "#c8a050"; g.fillRect(cx + 20, cy + 40, 46, 9); ell(cx + 68, cy + 44, 5, 5, "#ff7a2a");
  } },
  { name: "GRANNY SOW", bg: "#463619", skin: "#c9a77c", snout: "#8b6a4c", coat: "#4a5a3a", collar: "#f4efe8", extra: (g, cx, cy) => {
    g.strokeStyle = "#e0d0a0"; g.lineWidth = 3;
    g.beginPath(); g.arc(cx - 26, cy - 16, 14, 0, TAU); g.moveTo(cx + 40, cy - 16); g.arc(cx + 26, cy - 16, 14, 0, TAU); g.moveTo(cx - 12, cy - 18); g.lineTo(cx + 12, cy - 18); g.stroke();
    g.fillStyle = "#e8e0d0"; g.beginPath(); g.arc(cx, cy - 40, 78, PI * 1.05, PI * 1.95); g.lineTo(cx, cy - 70); g.fill();
  } },
  { name: "OL' MUDDY  EST. 1887", bg: "#3a1a10", skin: "#f2b5ab", snout: "#e08f86", coat: "#5a3520", collar: "#d9a24a", extra: (g, cx, cy) => {
    g.fillStyle = "#3a2214"; g.beginPath(); g.moveTo(cx, cy + 40); g.quadraticCurveTo(cx - 60, cy + 30, cx - 74, cy + 52); g.quadraticCurveTo(cx - 40, cy + 62, cx, cy + 46); g.quadraticCurveTo(cx + 40, cy + 62, cx + 74, cy + 52); g.quadraticCurveTo(cx + 60, cy + 30, cx, cy + 40); g.fill();
    g.fillStyle = "rgba(70,40,20,.85)"; for (const [x, y, r] of [[cx - 50, cy - 40, 12], [cx + 40, cy + 50, 9], [cx + 58, cy - 10, 7]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  } },
];

function wallArt({ root, level, soft }) {
  const frameGeo = merge([
    [box(0.76, 0.07, 0.06), 0xb8893a, [0, 0.465, 0]], [box(0.76, 0.07, 0.06), 0xb8893a, [0, -0.465, 0]],
    [box(0.07, 1.0, 0.06), 0xb8893a, [-0.345, 0, 0]], [box(0.07, 1.0, 0.06), 0xb8893a, [0.345, 0, 0]],
    [box(0.7, 0.9, 0.02), 0x1a0e08, [0, 0, -0.02]],
  ]);
  const spots = [[0.18, 7.86, 2.55], [-0.18, 7.86, 2.55], [2.5, 7.86, 2.6], [-2.5, 7.86, 2.6], [HEARTH, 7.07, 2.95]];
  const frames = new THREE.InstancedMesh(frameGeo, flatMat({ roughness: 0.45, metalness: 0.25 }), spots.length);
  const dummy = new THREE.Object3D();
  spots.forEach(([a, r, y], i) => {
    onWall(dummy, a, r, y).updateMatrix();
    frames.setMatrixAt(i, dummy.matrix);
    const pic = onWall(new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.8), new THREE.MeshStandardMaterial({ map: portraitTex(PORTRAITS[i]), roughness: 0.75 })), a, r - 0.035, y);
    root.add(pic);
    if (level > 1) {
      // A little brass picture lamp washing the canvas, done with an emissive bar and a sprite instead of a light.
      const lamp = onWall(new THREE.Group(), a, r - 0.1, y + 0.56);
      lamp.add(new THREE.Mesh(cyl(0.025, 0.025, 0.34, 8).rotateZ(PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })));
      const wash = sprite(soft, 0xffb060, 0.9, 1.0, 0.16);
      wash.position.set(0, -0.42, 0.02);
      lamp.add(wash);
      root.add(lamp);
    }
  });
  root.add(frames);

  const chalk = canvasTex(512, 384, (g, w, h) => {
    g.fillStyle = "#1c2420"; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.03})`; g.fillRect(Math.random() * w, Math.random() * h, 60 + Math.random() * 120, 10 + Math.random() * 20); }
    g.fillStyle = "#f0ece0"; g.textAlign = "center"; g.font = `bold 46px ${CHALK}`; g.fillText("BLUFF NIGHT", w / 2, 70);
    g.fillStyle = "#ffcf7a"; g.font = `26px ${CHALK}`; g.fillText("tonight, every night", w / 2, 108);
    g.textAlign = "left"; g.fillStyle = "#f0ece0"; g.font = `28px ${CHALK}`;
    [["Slop of the day", "2"], ["Truffle stew", "5"], ["Mud pie", "3"], ["Acorn ale", "1"]].forEach(([s, p], k) => { g.fillText(s, 40, 170 + k * 46); g.textAlign = "right"; g.fillText(`${p} ac`, w - 40, 170 + k * 46); g.textAlign = "left"; });
    g.fillStyle = "#ff9a9a"; g.textAlign = "center"; g.font = `22px ${CHALK}`; g.fillText("no credit for wolves", w / 2, h - 18);
  }).tex;
  const board = onWall(new THREE.Group(), -0.55, 7.86, 2.3);
  board.add(new THREE.Mesh(merge([
    [box(1.24, 0.08, 0.07), 0x5a3520, [0, 0.46, 0]], [box(1.24, 0.08, 0.07), 0x5a3520, [0, -0.46, 0]],
    [box(0.08, 1.0, 0.07), 0x5a3520, [-0.6, 0, 0]], [box(0.08, 1.0, 0.07), 0x5a3520, [0.6, 0, 0]],
    [box(0.9, 0.05, 0.1), 0x4a2a16, [0, -0.52, 0.04]],
  ]), flatMat()));
  const slate = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.86), new THREE.MeshStandardMaterial({ map: chalk, roughness: 0.95, emissive: 0xffffff, emissiveMap: chalk, emissiveIntensity: 0.12 }));
  slate.position.z = 0.01;
  board.add(slate);
  root.add(board);

  const dart = canvasTex(256, 256, (g) => {
    const c = 128, seg = (r0, r1, a0, a1, color) => { g.fillStyle = color; g.beginPath(); g.arc(c, c, r1, a0, a1); g.arc(c, c, r0, a1, a0, true); g.fill(); };
    g.fillStyle = "#141414"; g.beginPath(); g.arc(c, c, 128, 0, TAU); g.fill();
    for (let k = 0; k < 20; k++) {
      const a0 = (k - 0.5) / 20 * TAU - PI / 2, a1 = a0 + TAU / 20, odd = k % 2;
      seg(10, 100, a0, a1, odd ? "#e8dcc0" : "#1a1a1a");
      seg(56, 64, a0, a1, odd ? "#2a7a3a" : "#b8282a");
      seg(92, 100, a0, a1, odd ? "#2a7a3a" : "#b8282a");
    }
    g.fillStyle = "#2a7a3a"; g.beginPath(); g.arc(c, c, 10, 0, TAU); g.fill();
    g.fillStyle = "#b8282a"; g.beginPath(); g.arc(c, c, 5, 0, TAU); g.fill();
    g.fillStyle = "#e8dcc0"; g.font = "bold 14px Arial"; g.textAlign = "center"; g.textBaseline = "middle";
    [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5].forEach((n, k) => { const a = k / 20 * TAU - PI / 2; g.fillText(n, c + Math.cos(a) * 114, c + Math.sin(a) * 114); });
  }).tex;
  const dartboard = onWall(new THREE.Group(), 0.55, 7.86, 2.25);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.3, 40), new THREE.MeshStandardMaterial({ map: dart, roughness: 0.9 }));
  face.position.z = 0.051;
  const darts = [[0.05, 0.08, 0xd03030], [-0.1, -0.03, 0x3070d0], [0.02, -0.14, 0xd03030]];
  dartboard.add(face, new THREE.Mesh(merge([
    [cyl(0.36, 0.36, 0.05, 24), 0x2a1a10, [0, 0, 0.0], [PI / 2, 0, 0]],
    ...darts.flatMap(([x, y, c]) => [
      [cyl(0.008, 0.008, 0.16, 5), 0xc0c0c0, [x, y, 0.13], [PI / 2, 0, 0]],
      [box(0.002, 0.05, 0.05), c, [x, y, 0.2]], [box(0.05, 0.002, 0.05), c, [x, y, 0.2]],
    ]),
  ]), flatMat({ roughness: 0.6 })));
  root.add(dartboard);
}

function fireplace({ root, level, anim, rand, soft }) {
  const fp = onWall(new THREE.Group(), HEARTH, 7.25, 0);
  const parts = [], stone = () => _c.setHSL(0.07, 0.12 + rand() * 0.1, 0.22 + rand() * 0.14).getHex();
  parts.push([box(2.7, 0.14, 1.1), 0x3a3430, [0, 0.07, 0.2]]);
  for (const side of [-1, 1]) for (let row = 0; row < 5; row++) {
    parts.push([rock(), stone(), [side * (0.85 + (rand() - 0.5) * 0.06), 0.3 + row * 0.29, 0.02], [rand() * 0.3, rand() * 3, rand() * 0.3], [0.3, 0.17, 0.32]]);
  }
  for (let k = 0; k < 6; k++) parts.push([rock(), stone(), [-1.0 + k * 0.4, 1.68, 0.03], [rand() * 0.3, rand() * 3, rand() * 0.3], [0.24, 0.18, 0.32]]);
  parts.push([box(1.25, 1.4, 0.06), 0x0c0806, [0, 0.8, -0.32]]);
  parts.push([box(2.0, 4.2, 0.5), 0x2e2622, [0, 3.95, -0.2]]);
  for (let row = 0; row < 10; row++) for (let k = 0; k < 4; k++) {
    parts.push([rock(), stone(), [-0.72 + k * 0.48 + (row % 2) * 0.24 - 0.12, 2.15 + row * 0.4, 0.04], [rand() * 0.3, rand() * 3, rand() * 0.3], [0.24, 0.17, 0.12]]);
  }
  parts.push([box(2.6, 0.12, 0.56), 0x5a3520, [0, 1.96, 0.14]]);
  for (const x of [-1.05, 1.05]) parts.push([box(0.12, 0.2, 0.4), 0x4a2a16, [x, 1.82, 0.12]]);
  for (const [x, ry, ty] of [[-0.12, 0.25, 0.24], [0.14, -0.3, 0.24], [0, 0, 0.36]]) parts.push([cyl(0.08, 0.08, 0.85, 7), 0x4a2a16, [x, ty, -0.08], [0, PI / 2 + ry, PI / 2]]);
  for (const x of [-0.9, 0.95]) parts.push([cyl(0.04, 0.045, x < 0 ? 0.22 : 0.16, 8), 0xf0e6cc, [x, 2.14 - (x < 0 ? 0 : 0.03), 0.18]]);
  parts.push([ball(0.1), 0xf2b5ab, [-0.45, 2.1, 0.18], 0, [1, 0.85, 1.1]], [ball(0.06), 0xf2b5ab, [-0.45, 2.16, 0.27]], [cyl(0.03, 0.03, 0.03, 8), 0xe08f86, [-0.45, 2.15, 0.33], [PI / 2, 0, 0]]);
  fp.add(new THREE.Mesh(merge(parts), flatMat()));

  const flameGeo = new THREE.ConeGeometry(1, 1, 6, 1).translate(0, 0.5, 0);
  const P = flameGeo.attributes.position, fc = [];
  for (let i = 0; i < P.count; i++) { const k = P.getY(i); fc.push(1, 0.9 - 0.55 * k, 0.55 - 0.5 * k); }
  flameGeo.setAttribute("color", new THREE.Float32BufferAttribute(fc, 3));
  const flames = [
    [-0.28, -0.05, 0.15, 0.5, 0xff5a1a], [0.0, -0.08, 0.18, 0.65, 0xff6a1a], [0.27, -0.04, 0.14, 0.48, 0xff5a1a], [-0.12, 0.02, 0.13, 0.55, 0xff7a20],
    [0.14, 0.02, 0.13, 0.5, 0xff7a20], [-0.06, 0.06, 0.08, 0.38, 0xffc040], [0.08, 0.06, 0.08, 0.34, 0xffc040], [0.0, 0.1, 0.06, 0.26, 0xffe080],
  ].map(([x, z, r, h, c], i) => ({ x, z, r, h, c, s: i * 1.37 }));
  const fire = new THREE.InstancedMesh(flameGeo, new THREE.MeshBasicMaterial({ vertexColors: true, opacity: 0.9, ...additive }), flames.length);
  flames.forEach((f, i) => fire.setColorAt(i, _c.set(f.c)));
  fire.position.y = 0.26;
  fire.frustumCulled = false;
  const glowS = sprite(soft, 0xff7a2a, 2.4, 2.0, 0.5);
  glowS.position.set(0, 0.7, 0.35);
  const candles = [[-0.9, 2.3], [0.95, 2.24]].map(([x, y]) => { const s = sprite(soft, 0xffb050, 0.22, 0.3, 0.9); s.position.set(x, y, 0.18); return s; });
  const light = new THREE.PointLight(0xff7a30, 9, 7, 1.5);
  light.position.set(0, 0.8, 0.9);
  fp.add(fire, glowS, light, ...candles);

  let embers = null;
  if (level > 1) {
    const n = 28, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), life = Array.from({ length: n }, () => rand());
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    embers = { n, pos, col, life, geo, seed: Array.from({ length: n }, () => rand() * TAU) };
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: soft, size: 0.06, vertexColors: true, ...additive }));
    pts.frustumCulled = false;
    fp.add(pts);
  }
  root.add(fp);
  anim.push((dt, t) => {
    flames.forEach((f, i) => {
      const k = flick(t * 1.6, f.s);
      _m.compose(
        _p.set(f.x + Math.sin(t * 5 + f.s) * 0.02, 0, f.z),
        _q.setFromEuler(_e.set(Math.sin(t * 4.3 + f.s) * 0.12, t * 0.8 + f.s, Math.sin(t * 3.7 + f.s) * 0.12, "XYZ")),
        _s.set(f.r * (0.85 + 0.3 * k), f.h * (0.7 + 0.6 * k), f.r * (0.85 + 0.3 * k)),
      );
      fire.setMatrixAt(i, _m);
    });
    fire.instanceMatrix.needsUpdate = true;
    const k = flick(t * 2.2, 0.3);
    light.intensity = 9 * (0.72 + 0.45 * k);
    glowS.material.opacity = 0.32 + 0.3 * k;
    candles.forEach((c, i) => { c.material.opacity = 0.7 + 0.3 * flick(t * 3, i * 4); });
    if (!embers) return;
    const { n, pos, col, life, geo, seed } = embers;
    for (let i = 0; i < n; i++) {
      life[i] += dt * (0.35 + (i % 5) * 0.06);
      if (life[i] > 1) life[i] -= 1;
      const L = life[i];
      pos[i * 3] = Math.sin(seed[i]) * 0.35 + Math.sin(t * 2 + seed[i]) * 0.08 * L;
      pos[i * 3 + 1] = 0.35 + L * 1.15;
      pos[i * 3 + 2] = -0.05 + Math.cos(seed[i]) * 0.12;
      const b = L < 0.1 ? L * 10 : (1 - L) * 1.1;
      col[i * 3] = b; col[i * 3 + 1] = b * 0.55; col[i * 3 + 2] = b * 0.15;
    }
    geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
  });
}

function jukebox({ root, level, anim, soft }) {
  const W = 300, H = 510;
  const arch = (g, inset, bottom) => { g.beginPath(); g.moveTo(inset, bottom); g.lineTo(inset, 150); g.arc(150, 150, 150 - inset, PI, 0); g.lineTo(W - inset, bottom); g.closePath(); };
  const glass = (g) => {
    const wg = g.createLinearGradient(0, 40, 0, 300);
    wg.addColorStop(0, "#ffe08a"); wg.addColorStop(0.5, "#ff9a3a"); wg.addColorStop(1, "#d8401a");
    arch(g, 42, 300); g.fillStyle = wg; g.fill();
    g.fillStyle = "rgba(60,15,5,.85)"; g.beginPath(); g.ellipse(150, 205, 74, 26, 0, 0, TAU); g.fill();
    g.fillStyle = "rgba(255,230,160,.9)"; g.beginPath(); g.ellipse(150, 205, 12, 5, 0, 0, TAU); g.fill();
    for (let k = 0; k < 7; k++) { g.fillStyle = "rgba(255,250,220,.35)"; g.fillRect(64 + k * 26, 60, 6, 110); }
    for (let k = 0; k < 9; k++) { g.fillStyle = "#ffcf6a"; g.fillRect(56 + k * 22, 352 + 0, 14, 8); }
    for (let k = 0; k < 6; k++) { g.fillStyle = "rgba(255,170,70,.55)"; g.fillRect(60, 384 + k * 16, 180, 5); }
  };
  const color = canvasTex(W, H, (g) => {
    arch(g, 0, H); const wood = g.createLinearGradient(0, 0, W, 0);
    wood.addColorStop(0, "#3a120a"); wood.addColorStop(0.5, "#6e2814"); wood.addColorStop(1, "#3a120a");
    g.fillStyle = wood; g.fill();
    g.fillStyle = "#1a0806"; g.fillRect(48, 376, 204, 108);
    glass(g);
    g.fillStyle = "#d9a24a"; g.fillRect(70, 316, 160, 26);
    g.fillStyle = "#2a1006"; g.font = `bold 17px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("PIG-O-PHONE", 150, 330);
  }).tex;
  const emissive = canvasTex(W, H, (g) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    glass(g);
  }).tex;
  const jb = onWall(new THREE.Group(), JUKEBOX, 7.35, 0);
  jb.add(new THREE.Mesh(merge([
    [box(1.0, 1.2, 0.56), 0x4a1a0e, [0, 0.6, 0]],
    [new THREE.CylinderGeometry(0.5, 0.5, 0.56, 20, 1, false, PI / 2, PI), 0x4a1a0e, [0, 1.2, 0], [PI / 2, 0, 0]],
    [box(1.08, 0.08, 0.62), 0xa8a8a8, [0, 0.04, 0]],
  ]), flatMat({ roughness: 0.5 })));
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.7), new THREE.MeshStandardMaterial({ map: color, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 1.2, alphaTest: 0.5, roughness: 0.4 }));
  panel.position.set(0, 0.85, 0.283);
  const arcMat = new THREE.MeshBasicMaterial({ toneMapped: false }), sideMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.035, 6, 24, PI), arcMat);
  arc.position.set(0, 1.2, 0.3);
  const sides = new THREE.Mesh(merge([[cyl(0.035, 0.035, 1.12, 6), 0xffffff, [-0.5, 0.64, 0.3]], [cyl(0.035, 0.035, 1.12, 6), 0xffffff, [0.5, 0.64, 0.3]]]), sideMat);
  const bloom = sprite(soft, 0xffffff, 2.2, 2.8, 0.18);
  bloom.position.set(0, 1.0, 0.45);
  jb.add(panel, arc, sides, bloom);
  let light = null, notes = [];
  if (level > 1) {
    light = new THREE.PointLight(0xffffff, 3, 4.5, 1.6);
    light.position.set(0, 1.2, 0.9);
    const noteTex = canvasTex(64, 64, (g) => {
      g.fillStyle = "#fff"; g.strokeStyle = "#fff"; g.lineWidth = 5;
      g.beginPath(); g.ellipse(22, 48, 11, 8, -0.4, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(31, 46); g.lineTo(31, 10); g.quadraticCurveTo(44, 16, 50, 28); g.stroke();
    }).tex;
    notes = [0, 1, 2].map((i) => { const s = sprite(noteTex, 0xffffff, 0.22, 0.22, 0); s.userData.phase = i / 3; jb.add(s); return s; });
    jb.add(light);
  }
  root.add(jb);
  anim.push((dt, t) => {
    const h = (t * 0.06) % 1;
    arcMat.color.setHSL(h, 0.9, 0.6);
    sideMat.color.setHSL((h + 0.33) % 1, 0.9, 0.55);
    bloom.material.color.setHSL(h, 0.8, 0.5);
    if (light) light.color.setHSL(h, 0.8, 0.6);
    for (const n of notes) {
      const k = (t / 3.2 + n.userData.phase) % 1;
      n.position.set(Math.sin(k * 7 + n.userData.phase * 9) * 0.25, 1.85 + k * 1.0, 0.35);
      n.material.opacity = Math.sin(k * PI) * 0.9;
      n.material.color.setHSL((h + n.userData.phase) % 1, 0.8, 0.7);
    }
  });
}

function sconceBrackets({ root, halos }) {
  const geo = merge([
    [box(0.16, 0.34, 0.04), 0x8a6a3a, [0, -0.06, -0.36]],
    [cyl(0.015, 0.015, 0.32, 6), 0x6a5030, [0, -0.16, -0.2], [PI / 2, 0, 0]],
    [cyl(0.11, 0.05, 0.08, 10), 0xb8893a, [0, -0.15, 0]],
  ]);
  const inst = new THREE.InstancedMesh(geo, flatMat({ roughness: 0.4, metalness: 0.3 }), halos.length);
  const dummy = new THREE.Object3D();
  halos.forEach(({ a }, i) => { onWall(dummy, a, 7.6, 2.6).updateMatrix(); inst.setMatrixAt(i, dummy.matrix); });
  root.add(inst);
}

function sconceFlicker({ anim, halos }) {
  anim.push((dt, t) => halos.forEach(({ halo }, i) => {
    const k = flick(t * 1.3, i * 2.1);
    halo.scale.setScalar(1.45 + 0.3 * k);
    halo.material.opacity = 0.75 + 0.25 * k;
  }));
}

function farmyard({ root, rand }) {
  const straw = canvasTex(128, 128, (g) => {
    g.fillStyle = "#c9a24a"; g.fillRect(0, 0, 128, 128);
    for (let k = 0; k < 220; k++) { g.strokeStyle = `hsla(${38 + rand() * 12}, 60%, ${30 + rand() * 40}%, .8)`; g.lineWidth = 1 + rand(); const x = rand() * 128, y = rand() * 128, a = (rand() - 0.5) * 0.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 30, y + Math.sin(a) * 30); g.stroke(); }
  }).tex;
  const bales = [[-0.5, 0.25, 0, 0.05], [0.5, 0.25, 0.05, -0.08], [0.05, 0.75, 0, 0.12]];
  const hay = onWall(new THREE.Group(), -2.32, 6.95, 0);
  hay.add(new THREE.Mesh(merge(bales.flatMap(([x, y, z, ry]) => [
    [box(0.95, 0.5, 0.55), 0xffffff, [x, y, z], [0, ry, 0]],
    ...[-0.25, 0.25].map((dx) => [box(0.03, 0.52, 0.57), 0x6a4a20, [x + Math.cos(ry) * dx, y, z - Math.sin(ry) * dx], [0, ry, 0]]),
  ])), flatMat({ map: straw, roughness: 1 })));
  root.add(hay);

  const trough = onWall(new THREE.Group(), 2.42, 6.75, 0);
  const plank = 0x5a3820, legs = [-0.55, 0.55].flatMap((x) => [[box(0.06, 0.5, 0.06), 0x3a2212, [x, 0.22, 0.18], [0.35, 0, 0]], [box(0.06, 0.5, 0.06), 0x3a2212, [x, 0.22, -0.18], [-0.35, 0, 0]]]);
  trough.add(new THREE.Mesh(merge([
    ...legs,
    [box(1.4, 0.05, 0.4), plank, [0, 0.4, 0]],
    [box(1.4, 0.32, 0.05), plank, [0, 0.55, 0.22], [-0.35, 0, 0]],
    [box(1.4, 0.32, 0.05), plank, [0, 0.55, -0.22], [0.35, 0, 0]],
    [box(0.05, 0.34, 0.6), plank, [-0.72, 0.55, 0]], [box(0.05, 0.34, 0.6), plank, [0.72, 0.55, 0]],
    [box(1.38, 0.04, 0.5), 0x3a2210, [0, 0.62, 0]],
    ...[[-0.4, 0.05], [0.1, -0.08], [0.45, 0.1]].map(([x, z]) => [ball(0.07, 8), 0x4a2c14, [x, 0.64, z], 0, [1, 0.4, 1]]),
  ]), flatMat({ roughness: 0.6 })));
  root.add(trough);
}

function ceilingFan({ root, anim }) {
  const fan = new THREE.Group();
  fan.position.set(3.6, 0, 3.0);
  fan.add(new THREE.Mesh(merge([
    [cyl(0.025, 0.025, 0.55, 6), 0x2a2a2a, [0, 5.72, 0]],
    [cyl(0.12, 0.17, 0.2, 10), 0x6a5030, [0, 5.42, 0]],
    [ball(0.09, 8), 0xffd9a0, [0, 5.3, 0]],
  ]), flatMat({ roughness: 0.4, metalness: 0.3 })));
  const blades = new THREE.Mesh(merge([0, 1, 2, 3].flatMap((k) => {
    const a = k * PI / 2, c = Math.cos(a), s = -Math.sin(a);
    return [[box(0.8, 0.02, 0.2), 0x5a3520, [c * 0.62, 0, s * 0.62], [0.18, a, 0]], [box(0.26, 0.03, 0.05), 0x2a2a2a, [c * 0.2, 0.01, s * 0.2], [0, a, 0]]];
  })), flatMat());
  blades.position.y = 5.38;
  fan.add(blades);
  root.add(fan);
  anim.push((dt, t) => { blades.rotation.y = t * 1.4; });
}

function sagging(a, b, sag, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const u = i / n; pts.push(new THREE.Vector3().lerpVectors(a, b, u).setY(a.y + (b.y - a.y) * u - 4 * sag * u * (1 - u))); }
  return pts;
}

function fairyLights({ root, level, anim, rand, soft }) {
  const spans = [], N = 16, R = 7.7;
  const anchor = (k) => { const a = k * TAU / N; return new THREE.Vector3(Math.sin(a) * R, k % 2 ? 3.55 : 3.75, Math.cos(a) * R); };
  for (let k = 0; k < N; k++) {
    const mid = (k + 0.5) * TAU / N;
    if (Math.abs(mid - BAR) < 0.45 || Math.abs(mid - (HEARTH + TAU)) < 0.35) continue;
    spans.push([anchor(k), anchor(k + 1), 0.28]);
  }
  if (level > 1) {
    for (let k = 0; k < 6; k++) {
      const a = PI / 6 + k * PI / 3;
      if (Math.abs(a - (HEARTH + TAU)) < 0.2) continue;
      spans.push([new THREE.Vector3(Math.sin(a) * 0.3, 5.75, Math.cos(a) * 0.3), new THREE.Vector3(Math.sin(a) * 7.7, 5.35, Math.cos(a) * 7.7), 0.38]);
    }
  }
  const wire = [], bulbs = [];
  for (const [a, b, sag] of spans) {
    const line = sagging(a, b, sag, 16);
    for (let i = 0; i < 16; i++) wire.push(line[i], line[i + 1]);
    const n = Math.round(a.distanceTo(b) / 0.34);
    for (const p of sagging(a, b, sag, n).slice(1, -1)) bulbs.push(p.setY(p.y - 0.03));
  }
  root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wire), new THREE.LineBasicMaterial({ color: 0x140c08 })));
  const palette = [0xffb347, 0xffc870, 0xff8a3d, 0xffe2a0, 0xffb347, 0xff6a3a];
  const inst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.032, 0), new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }), bulbs.length);
  const pos = new Float32Array(bulbs.length * 3), col = new Float32Array(bulbs.length * 3), base = [], phase = [];
  bulbs.forEach((p, i) => {
    _m.makeTranslation(p.x, p.y, p.z);
    inst.setMatrixAt(i, _m);
    _c.set(palette[(rand() * palette.length) | 0]);
    inst.setColorAt(i, _c);
    p.toArray(pos, i * 3);
    base.push(_c.clone().multiplyScalar(0.55));
    phase.push(rand() * TAU);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const halos = new THREE.Points(geo, new THREE.PointsMaterial({ map: soft, size: 0.32, vertexColors: true, ...additive }));
  root.add(inst, halos);
  anim.push((dt, t) => {
    for (let i = 0; i < base.length; i++) {
      // Level 1 keeps a slow breathing glow; level 2 adds a quick twinkle on a few bulbs at a time.
      let k = 0.85 + 0.15 * Math.sin(t * 0.7 + phase[i]);
      if (level > 1) k *= 0.7 + 0.3 * Math.max(0, Math.sin(t * 2.3 + phase[i] * 3)) + 0.25 * Math.max(0, Math.sin(t * 5.1 + phase[i] * 7)) ** 8;
      col[i * 3] = base[i].r * k; col[i * 3 + 1] = base[i].g * k; col[i * 3 + 2] = base[i].b * k;
    }
    geo.attributes.color.needsUpdate = true;
  });
}

// A seated pig in the same rounded style as the players: a body and a separate head so it can glance around.
function pigParts(skin, snout, extra = []) {
  const body = merge([
    [ball(1, 18), skin, [0, 0.45, 0], 0, [0.44, 0.5, 0.42]],
    [new THREE.TorusGeometry(0.06, 0.02, 6, 12), snout, [0, 0.5, -0.43]],
    ...[-1, 1].map((s) => [ball(0.09, 10), skin, [s * 0.36, 0.32, 0.2], 0, [1, 1.3, 1]]),
    ...extra,
  ]);
  const head = merge([
    [ball(1, 18), skin, [0, 0.2, 0.06], 0, 0.3],
    [cyl(0.11, 0.12, 0.1, 14), snout, [0, 0.16, 0.37], [PI / 2, 0, 0]],
    ...[-1, 1].flatMap((s) => [
      [ball(0.02, 6), 0x4a2020, [s * 0.04, 0.16, 0.42]],
      [new THREE.ConeGeometry(0.1, 0.2, 8), skin, [s * 0.18, 0.46, 0.04], [0, 0, -s * 0.5]],
      [ball(0.035, 8), 0x1a1010, [s * 0.11, 0.27, 0.31]],
    ]),
  ]);
  return { body, head };
}

function regulars({ root, level, anim }) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
  const pigs = [];
  const seat = (skin, snout, x, y, z, ry, extra) => {
    const { body, head } = pigParts(skin, snout, extra);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    const h = new THREE.Mesh(head, mat);
    h.position.set(0, 0.82, 0.05);
    g.add(new THREE.Mesh(body, mat), h);
    root.add(g);
    pigs.push({ g, h, ry });
    return g;
  };
  const stools = [[-2.3, -5.7], [2.5, -5.75]];
  root.add(new THREE.Mesh(merge(stools.flatMap(([x, z]) => [
    [cyl(0.26, 0.24, 0.08, 12), 0x5a3520, [x, 0.72, z]],
    [cyl(0.05, 0.07, 0.7, 6), 0x2e1a0d, [x, 0.35, z]],
    [new THREE.TorusGeometry(0.17, 0.015, 4, 12), 0x2e1a0d, [x, 0.3, z], [PI / 2, 0, 0]],
  ])), flatMat()));
  seat(0xa4502b, 0x8a3f22, -2.3, 0.68, -5.7, PI + 0.15);
  seat(0x2b2930, 0xf2ece4, 2.5, 0.68, -5.75, PI - 0.2);
  const keeper = seat(0xf7ddd4, 0xeeb1a6, 1.0, 0.95, -6.95, 0, [
    ...[-1, 1].map((s) => [new THREE.ConeGeometry(0.045, 0.09, 4), 0xb02020, [s * 0.05, 0.84, 0.3], [0, 0, s * PI / 2]]),
  ]);
  const rag = new THREE.Mesh(merge([
    [ball(0.08, 10), 0xf7ddd4, [0, 0, 0]],
    [cyl(0.06, 0.05, 0.14, 10), 0xd8e8f0, [0, 0.1, 0.03]],
    [box(0.12, 0.1, 0.02), 0xe8e0d0, [0.04, 0.05, 0.08]],
  ]), mat);
  keeper.add(rag);
  anim.push((dt, t) => {
    rag.position.set(0.28 + Math.cos(t * 3) * 0.04, 0.42 + Math.sin(t * 3) * 0.03, 0.42);
    if (level < 2) return;
    const [lefty, righty, bartender] = pigs;
    bartender.h.rotation.y = 0.45 * Math.sin(t * 0.37);
    bartender.g.rotation.z = 0.03 * Math.sin(t * 3);
    // Each regular glances back at the table now and then: a long rest, a quick turn, a held look, a slow return.
    [[lefty, 0, 1.1], [righty, 4.5, -1.0]].forEach(([p, off, amt]) => {
      const c = (t + off) % 9, k = c < 1 ? smooth(c) : c < 3.2 ? 1 : c < 4.4 ? 1 - smooth((c - 3.2) / 1.2) : 0;
      p.h.rotation.y = amt * k;
      p.g.scale.y = 1 + 0.015 * Math.sin(t * 1.8 + off);
    });
  });
}

function dust({ root, anim, rand, soft }) {
  const n = 60, pos = new Float32Array(n * 3), seeds = [];
  for (let i = 0; i < n; i++) seeds.push({ y: rand(), a: rand() * TAU, r: Math.sqrt(rand()), s: rand() * TAU, v: 0.6 + rand() * 0.8 });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: soft, size: 0.03, color: 0xffd9a0, opacity: 0.45, ...additive }));
  pts.frustumCulled = false;
  root.add(pts);
  anim.push((dt, t) => {
    seeds.forEach((d, i) => {
      // Motes fill the lamp's cone: narrow under the shade, widening towards the felt.
      const y = 1.3 + ((d.y + t * 0.012 * d.v) % 1) * 2.75, spread = 0.35 + (4.1 - y) * 0.5;
      const a = d.a + t * 0.05 * d.v;
      pos[i * 3] = Math.cos(a) * d.r * spread + Math.sin(t * 0.3 + d.s) * 0.08;
      pos[i * 3 + 1] = y + Math.sin(t * 0.5 + d.s) * 0.05;
      pos[i * 3 + 2] = Math.sin(a) * d.r * spread + Math.cos(t * 0.27 + d.s) * 0.08;
    });
    geo.attributes.position.needsUpdate = true;
  });
}

function lampBeam({ root }) {
  const fade = canvasTex(4, 128, (g) => {
    const v = g.createLinearGradient(0, 0, 0, 128);
    v.addColorStop(0, "#fff"); v.addColorStop(0.6, "#555"); v.addColorStop(1, "#000");
    g.fillStyle = v; g.fillRect(0, 0, 4, 128);
  }).tex;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 2.1, 3.0, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc47a, alphaMap: fade, opacity: 0.05, side: THREE.DoubleSide, ...additive }));
  beam.position.y = 2.65;
  root.add(beam);
}

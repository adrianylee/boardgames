// Generated capture copy of long-shot/public/scene.js. Run prepare.mjs to refresh.
// Long Shot: the Sunlit Toy Racecourse. Builds the three.js scene and exposes the handful of animations the table
// plays: the dice throw, a horse galloping between spaces, a finisher walking to the winner's circle.
// It knows nothing about rules or the network; app.js drives it from the event queue.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const COATS = [[0x8b5a36, 0x3a2416], [0xdcc6a2, 0xf6eedd], [0x5b3a26, 0x1f140c], [0xf1ede5, 0xcfc6b8], [0xa8683c, 0x5e3519], [0x2f2925, 0x121212], [0xc46b2c, 0xf0d9b0], [0x9a9aa2, 0x55555c]];
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function seeded(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// `colors` are the eight horse colours the HUD uses, so silks, dice and tote board match the cards.
export function createScene(canvas, floatsEl, colors) {
  const LOOKS = COATS.map(([coat, mane], i) => ({ coat, mane, color: colors[i] }));
  let TRACK = 20, NOBET = 15, epoch = 0;
  const small = Math.min(innerWidth, innerHeight) < 520;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xf2e3c7, 70, 150);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.5, 500);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, minDistance: 8, maxDistance: 190, maxPolarAngle: 1.36, minPolarAngle: 0.2, rotateSpeed: 0.6 });

  scene.add(new THREE.HemisphereLight(0xfff1d8, 0x86a86e, 1.35));
  const sun = new THREE.DirectionalLight(0xffdcaa, 2.5);
  sun.position.set(-20, 34, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 30, bottom: -30, near: 5, far: 110 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  sun.target.position.set(0, 0, -1);
  scene.add(sun, sun.target);

  const MATS = new Map();
  function mat(c, o = {}) { const k = c + JSON.stringify(o); if (!MATS.has(k)) MATS.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, metalness: 0, flatShading: true, ...o })); return MATS.get(k); }
  function mesh(geo, m, cast = true, recv = true) { const x = new THREE.Mesh(geo, m); x.castShadow = cast; x.receiveShadow = recv; return x; }
  function at(o, x, y, z, rx = 0, ry = 0, rz = 0, sc) { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); if (sc) o.scale.set(...sc); return o; }
  const box = (w, h, d, m) => mesh(new THREE.BoxGeometry(w, h, d), m);
  const cyl = (rt, rb, h, m, s = 8) => mesh(new THREE.CylinderGeometry(rt, rb, h, s), m);
  function canvasTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
  const WHITE = mat(0xfbf7ee), CREAM = mat(0xeee4cf), RED = mat(0xd2443a), GOLD = mat(0xf0b52e, { metalness: 0.3, roughness: 0.45 });

  // ---- track: a stadium oval. The line is on the grandstand straight and horses run anticlockwise from it. ----
  const A = 9, R = 8, W = 5.2, P = 4 * A + 2 * Math.PI * R;
  function centerAt(u) {
    u = ((u % P) + P) % P;
    const arc = Math.PI * R;
    if (u < A) return { x: -u, z: -R, tx: -1, tz: 0 };
    u -= A;
    if (u < arc) { const th = -Math.PI / 2 - u / R; return { x: -A + R * Math.cos(th), z: R * Math.sin(th), tx: Math.sin(th), tz: -Math.cos(th) }; }
    u -= arc;
    if (u < 2 * A) return { x: -A + u, z: R, tx: 1, tz: 0 };
    u -= 2 * A;
    if (u < arc) { const th = Math.PI / 2 - u / R; return { x: A + R * Math.cos(th), z: R * Math.sin(th), tx: Math.sin(th), tz: -Math.cos(th) }; }
    u -= arc;
    return { x: A - u, z: -R, tx: -1, tz: 0 };
  }
  function trackAt(u, off) { const c = centerAt(u); return { x: c.x - c.tz * off, z: c.z + c.tx * off, tx: c.tx, tz: c.tz }; }
  // Space 0 is the start box just past the line, as on the printed board; the last space is the box just before it,
  // so a horse only reaches the line by finishing.
  const spaceU = (s) => ((s + 0.5) / TRACK) * P;
  const onTrack = (x, z, pad) => { const px = Math.max(-A, Math.min(A, x)); return Math.abs(Math.hypot(x - px, z) - R) < W / 2 + pad; };

  const PLINTH = { x0: -27, x1: 27, z0: -20.5, z1: 17.5 };
  const POND = { x: 2.6, z: 1.8, rx: 4.4, rz: 2.3 };
  const WC = new THREE.Vector3(-3.6, 0, -2.4);
  const TRAY = { x: 15, z: 13.6, y: 0.2, hx: 2.4, hz: 1.4 };
  const blocked = (x, z) => onTrack(x, z, 0.5)
    || ((x - POND.x) / (POND.rx + 0.5)) ** 2 + ((z - POND.z) / (POND.rz + 0.5)) ** 2 < 1
    || (x > -11 && x < 11 && z < -11) || Math.hypot(x - WC.x, z - WC.z) < 2.6
    || (x > TRAY.x - 3 && x < TRAY.x + 3 && z > TRAY.z - 2.1 && z < TRAY.z + 2.1)
    || (x > 6.7 && x < 12.5 && z > -2.6 && z < -0.6)
    || (x < -21 && z > -10.5 && z < -1.5) || (x > 19.5 && z > -11.5 && z < -4.5);

  function roundRect(x0, y0, x1, y1, r) {
    const s = new THREE.Shape();
    s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r); s.lineTo(x1, y1 - r); s.quadraticCurveTo(x1, y1, x1 - r, y1);
    s.lineTo(x0 + r, y1); s.quadraticCurveTo(x0, y1, x0, y1 - r); s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
    return s;
  }
  function buildPlinth() {
    const layer = (sh, depth, bevel, top, color, smooth) => {
      const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 12 });
      const m = mesh(g, mat(color, smooth ? { flatShading: false, roughness: 1 } : {}), false, true);
      m.rotation.x = -Math.PI / 2; m.position.y = top - depth - bevel; scene.add(m);
    };
    layer(roundRect(PLINTH.x0, -PLINTH.z1, PLINTH.x1, -PLINTH.z0, 4), 0.7, 0.3, 0, 0x7dbb58, true);
    layer(roundRect(PLINTH.x0 + 0.2, -PLINTH.z1 + 0.2, PLINTH.x1 - 0.2, -PLINTH.z0 - 0.2, 3.8), 2.6, 0.15, -0.75, 0xb07a4b);
    layer(roundRect(PLINTH.x0 + 0.9, -PLINTH.z1 + 0.9, PLINTH.x1 - 0.9, -PLINTH.z0 - 0.9, 3.2), 1.6, 0.3, -3.5, 0x8c6a55);
  }
  const d = new THREE.Object3D();
  function buildTrack() {
    const N = 360, pos = [], col = [], idx = [], c = new THREE.Color();
    for (let i = 0; i <= N; i++) {
      const u = (i / N) * P;
      for (const [off, shade] of [[-W / 2, 0.93], [0, 1.03], [W / 2, 0.9]]) {
        const p = trackAt(u, off); pos.push(p.x, 0.04, p.z);
        c.set(0xcf9a64).multiplyScalar(shade * (0.96 + Math.random() * 0.06)); col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < N; i++) { const k = i * 3; idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3, k + 1, k + 2, k + 4, k + 2, k + 5, k + 4); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    scene.add(mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), false, true));

    const checker = canvasTex(64, 512, (x) => { for (let i = 0; i < 2; i++) for (let j = 0; j < 16; j++) { x.fillStyle = (i + j) % 2 ? "#222" : "#fff"; x.fillRect(i * 32, j * 32, 32, 32); } });
    const fin = mesh(new THREE.PlaneGeometry(0.7, W), new THREE.MeshStandardMaterial({ map: checker, roughness: 1 }), false, true);
    fin.rotation.x = -Math.PI / 2; fin.position.set(0, 0.06, -R); scene.add(fin);

    const railY = [[0.64, 0.065], [0.36, 0.045]], posts = [];
    const rail = (off, u0, u1, closed) => {
      const pts = [], n = Math.ceil((u1 - u0) / 0.5);
      for (let i = 0; i < (closed ? n : n + 1); i++) { const p = trackAt(u0 + ((u1 - u0) * i) / n, off); pts.push(new THREE.Vector3(p.x, 0, p.z)); }
      const curve = new THREE.CatmullRomCurve3(pts, closed);
      for (const [y, r] of railY) { const tg = new THREE.TubeGeometry(curve, n * 2, r, 6, closed); tg.translate(0, y, 0); scene.add(mesh(tg, WHITE, true, false)); }
      for (let u = u0; u < u1 - 0.2; u += 1.45) posts.push(trackAt(u, off));
    };
    rail(W / 2 + 0.25, 0, P, true);
    rail(-W / 2 - 0.25, 4.6, P + 0.8, false);
    const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.06, 0.68, 6), WHITE, posts.length);
    posts.forEach((p, i) => { d.position.set(p.x, 0.34, p.z); d.rotation.set(0, 0, 0); d.scale.setScalar(1); d.updateMatrix(); pm.setMatrixAt(i, d.matrix); });
    pm.castShadow = true; scene.add(pm);

    const fp = new THREE.Group(); fp.position.set(0, 0, -R + W / 2 + 0.7);
    fp.add(at(cyl(0.07, 0.08, 3, WHITE), 0, 1.5, 0));
    const disc = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 20), [RED, WHITE, WHITE]); disc.rotation.x = Math.PI / 2; disc.position.y = 3.1; fp.add(disc);
    scene.add(fp);
  }
  // Everything that depends on how many spaces the track has: the space lines, the No Bet line and the markers.
  let marks = null;
  function buildMarks() {
    if (marks) { scene.remove(marks); marks.traverse((o) => { o.geometry?.dispose?.(); }); }
    marks = new THREE.Group(); scene.add(marks);
    const lines = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.02, W * 0.96), new THREE.MeshStandardMaterial({ color: 0xfff7e6, roughness: 1, transparent: true, opacity: 0.75 }), TRACK - 1);
    for (let k = 1; k < TRACK; k++) {
      const p = trackAt((k / TRACK) * P, 0); d.position.set(p.x, 0.055, p.z); d.rotation.set(0, Math.atan2(-p.tz, p.tx), 0); d.scale.setScalar(1); d.updateMatrix(); lines.setMatrixAt(k - 1, d.matrix);
    }
    lines.receiveShadow = true; marks.add(lines);
    const nbU = (NOBET / TRACK) * P, nb = trackAt(nbU, 0);
    const nbLine = box(0.22, 0.03, W, mat(0xd8463a)); nbLine.castShadow = false;
    nbLine.position.set(nb.x, 0.06, nb.z); nbLine.rotation.y = Math.atan2(-nb.tz, nb.tx); marks.add(nbLine);
    const nbo = trackAt(nbU, W / 2 + 1.1);
    const sign = new THREE.Group(); sign.position.set(nbo.x, 0, nbo.z);
    sign.add(at(cyl(0.06, 0.06, 1.8, WHITE), 0, 0.9, 0));
    const signTex = canvasTex(256, 128, (x, w, h) => { x.fillStyle = "#d8463a"; x.fillRect(0, 0, w, h); x.fillStyle = "#fff"; x.fillRect(8, 8, w - 16, h - 16); x.fillStyle = "#d8463a"; x.font = "700 58px Fredoka, Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("NO BET", w / 2, h / 2 + 4); });
    const face = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.8 });
    const board = mesh(new THREE.BoxGeometry(1.5, 0.75, 0.06), [WHITE, WHITE, WHITE, WHITE, face, face]);
    board.position.y = 1.85; sign.add(board); sign.rotation.y = -0.45; marks.add(sign);
    for (let k = 5; k < TRACK; k += 5) {
      const p = trackAt(spaceU(k), W / 2 + 1.0);
      const t = canvasTex(128, 96, (x, w, h) => { x.fillStyle = "#fffaf0"; x.fillRect(0, 0, w, h); x.strokeStyle = "#2e2a24"; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6); x.fillStyle = "#2e2a24"; x.font = "700 62px Fredoka, Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(k, w / 2, h / 2 + 4); });
      const g = new THREE.Group(); g.position.set(p.x, 0, p.z);
      g.add(at(cyl(0.04, 0.04, 0.9, WHITE), 0, 0.45, 0));
      const pl = mesh(new THREE.PlaneGeometry(0.7, 0.52), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide }), true, false); pl.position.y = 1.05; g.add(pl);
      marks.add(g);
    }
  }

  // The Muddy Track event's pit: a sunken brown puddle across one space, with a signpost on the rail.
  let mud = null, mudAt = null;
  function setMud(space) {
    if (space === mudAt) return;
    if (mud) { scene.remove(mud); mud.traverse((o) => { o.geometry?.dispose?.(); }); mud = null; }
    mudAt = space;
    if (space == null) return;
    const p = trackAt(spaceU(space), 0), len = P / TRACK;
    mud = new THREE.Group(); mud.position.set(p.x, 0, p.z); mud.rotation.y = Math.atan2(-p.tz, p.tx);
    const DARK = mat(0x5a3a22, { roughness: 0.55 }), WET = mat(0x7a5232, { roughness: 0.35 });
    const pool = mesh(new THREE.CylinderGeometry(1, 1, 0.05, 14), DARK, false, true); pool.scale.set(len * 0.46, 1, W * 0.47); pool.position.y = 0.062; mud.add(pool);
    [[-0.2, 0.9, 0.5], [0.25, -0.6, 0.62], [0.05, 0.1, 0.4], [-0.3, -1.5, 0.45], [0.3, 1.7, 0.36], [-0.05, -2.0, 0.3]].forEach(([x, z, r], i) => {
      const blob = mesh(new THREE.SphereGeometry(r, 7, 5), i % 2 ? WET : DARK, false, true); blob.scale.y = 0.16; blob.position.set(x * len, 0.09, z); mud.add(blob);
    });
    const tex = canvasTex(192, 96, (x, w, h) => { x.fillStyle = "#6b4526"; x.fillRect(0, 0, w, h); x.fillStyle = "#fff3d6"; x.fillRect(7, 7, w - 14, h - 14); x.fillStyle = "#6b4526"; x.font = "700 56px Fredoka, Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("MUD", w / 2, h / 2 + 4); });
    const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
    const sign = new THREE.Group(); sign.position.set(0, 0, W / 2 + 1.0);
    sign.add(at(cyl(0.05, 0.05, 1.3, WHITE), 0, 0.65, 0));
    const board = mesh(new THREE.BoxGeometry(0.06, 0.55, 1.1), [face, face, WHITE, WHITE, WHITE, WHITE]); board.position.y = 1.4; sign.add(board);
    mud.add(sign); scene.add(mud);
  }

  function gable(span, rise, len, m) {
    const s = new THREE.Shape(); s.moveTo(-span / 2, 0); s.lineTo(span / 2, 0); s.lineTo(0, rise); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }); g.translate(0, 0, -len / 2);
    return mesh(g, m);
  }
  function whiteHouse(x, z, w, dd, h, ry, opts = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    g.add(at(box(w, h, dd, WHITE), 0, h / 2, 0));
    const roof = gable(w + 0.5, h * 0.62, dd + 0.4, RED); roof.position.y = h; g.add(roof);
    const win = mat(0x5d7f95, { roughness: 0.3 });
    const n = Math.max(2, Math.floor(dd / 1.4));
    for (let i = 0; i < n; i++) {
      const zz = -dd / 2 + ((i + 0.5) * dd) / n;
      const isDoor = opts.stalls ? true : i === Math.floor(n / 2);
      const wnd = box(0.08, isDoor ? h * 0.55 : h * 0.3, 0.62, isDoor && opts.stalls ? mat(0x8d5a33) : win);
      wnd.position.set(w / 2 + 0.02, isDoor ? h * 0.28 : h * 0.55, zz); g.add(wnd);
      if (opts.stalls) { const top = box(0.1, 0.08, 0.7, WHITE); top.position.set(w / 2 + 0.04, h * 0.56, zz); g.add(top); }
    }
    if (opts.cupola) {
      const c = box(0.9, 0.7, 0.9, WHITE); c.position.y = h + h * 0.62 + 0.1; g.add(c);
      const cap = cyl(0, 0.8, 0.7, RED, 4); cap.rotation.y = Math.PI / 4; cap.position.y = c.position.y + 0.7; g.add(cap);
    }
    scene.add(g);
  }

  let crowd, flag, flagBase;
  function bunting(pts, sag) {
    const pos = [], col = [], c = new THREE.Color();
    let ci = 0;
    const along = (a, b, t) => new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0));
    for (let s = 0; s < pts.length - 1; s++) {
      const a = pts[s], b = pts[s + 1], n = 7;
      for (let k = 0; k < n; k++) {
        const t0 = (k + 0.1) / n, t1 = (k + 0.9) / n, p0 = along(a, b, t0), p1 = along(a, b, t1), pmid = along(a, b, (t0 + t1) / 2).add(new THREE.Vector3(0, -0.42, 0));
        pos.push(p0.x, p0.y, p0.z, pmid.x, pmid.y, pmid.z, p1.x, p1.y, p1.z);
        c.set(LOOKS[ci++ % 8].color); for (let v = 0; v < 3; v++) col.push(c.r, c.g, c.b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }), true, false);
    const linePts = [];
    for (let s = 0; s < pts.length - 1; s++) for (let k = 0; k <= 10; k++) linePts.push(along(pts[s], pts[s + 1], k / 10));
    const grp = new THREE.Group(); grp.add(m, new THREE.Line(new THREE.BufferGeometry().setFromPoints(linePts), new THREE.LineBasicMaterial({ color: 0x8a7a66 })));
    return grp;
  }
  function buildGrandstand() {
    const g = new THREE.Group(); g.position.set(0, 0, -11.55); scene.add(g);
    g.add(at(box(21.5, 0.6, 7.2, CREAM), 0, 0.3, -3.6));
    for (let i = 0; i < 5; i++) { const h = 0.42 * (i + 1); g.add(at(box(20.4, h, 1, i % 2 ? CREAM : WHITE), 0, 0.6 + h / 2, -1.1 - i)); }
    g.add(at(box(21.4, 5.4, 0.3, WHITE), 0, 0.6 + 2.7, -6.9));
    for (const sx of [-1, 1]) g.add(at(box(0.3, 3.2, 6.6, WHITE), sx * 10.55, 2.2, -3.6));
    for (let k = 0; k < 8; k++) g.add(at(cyl(0.13, 0.15, 4.9, WHITE), -9.9 + k * 2.83, 0.6 + 2.45, -0.35));
    const roof = box(22.6, 0.28, 7.9, RED); roof.position.set(0, 5.75, -3.4); roof.rotation.x = -0.09; g.add(roof);
    const fascia = box(22.6, 0.45, 0.14, WHITE); fascia.position.set(0, 5.95, 0.52); g.add(fascia);
    const stripe = mat(0xf6efe0);
    for (let k = 0; k < 15; k++) { const s = box(0.75, 0.24, 0.9, k % 2 ? RED : stripe); s.position.set(-10.5 + k * 1.5, 5.62, 0.2); g.add(s); }
    const cu = box(2.2, 1.5, 2.2, WHITE); cu.position.set(0, 6.8, -3.6); g.add(cu);
    for (const [x, z, ry] of [[1.12, 0, Math.PI / 2], [-1.12, 0, Math.PI / 2], [0, 1.12, 0]]) { const w = box(0.7, 0.8, 0.06, mat(0x5d7f95, { roughness: 0.3 })); w.position.set(x, 6.85, -3.6 + z); w.rotation.y = ry; g.add(w); }
    const cap = cyl(0, 1.75, 1.3, RED, 4); cap.rotation.y = Math.PI / 4; cap.position.set(0, 8.2, -3.6); g.add(cap);
    const ball = mesh(new THREE.SphereGeometry(0.16, 10, 8), GOLD); ball.position.set(0, 8.95, -3.6); g.add(ball);
    const pole = cyl(0.03, 0.03, 1.5, WHITE); pole.position.set(0, 9.7, -3.6); g.add(pole);
    const fg = new THREE.PlaneGeometry(1.2, 0.7, 10, 3); fg.translate(0.6, 0, 0);
    flag = mesh(fg, new THREE.MeshStandardMaterial({ color: 0xd8463a, side: THREE.DoubleSide, roughness: 0.9 }), true, false);
    flag.position.set(0.03, 10.1, -3.6); g.add(flag); flagBase = fg.attributes.position.array.slice();

    const people = [], shirts = [0xe86a5a, 0x5a8fe0, 0xf3c74e, 0x6fbf73, 0xf29ac1, 0xffffff, 0x9b7be0, 0xf0995a, 0x7fd0d6], skins = [0xf3d0b0, 0xd9a47c, 0xa56b44, 0x7a4a2c, 0xf6dcc4];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 24; j++) {
      if (Math.random() < 0.12) continue;
      people.push({ x: -9.3 + j * 0.81 + (Math.random() - 0.5) * 0.2, y: 0.6 + 0.42 * (i + 1), z: -1.15 - i, ph: Math.random() * 6.28, hat: Math.random() < 0.35, shirt: shirts[Math.floor(Math.random() * shirts.length)], skin: skins[Math.floor(Math.random() * skins.length)], hatC: [0xffffff, 0xf29ac1, 0xf3c74e, 0x8fd3e8, 0xe86a5a][Math.floor(Math.random() * 5)] });
    }
    const body = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.38, 0.24), mat(0xffffff), people.length);
    const head = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.13, 1), mat(0xffffff), people.length);
    const hatPeople = people.filter((p) => p.hat);
    const hats = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.24, 0.1, 10), mat(0xffffff), hatPeople.length);
    const c = new THREE.Color();
    people.forEach((p, i) => { body.setColorAt(i, c.set(p.shirt)); head.setColorAt(i, c.set(p.skin)); });
    hatPeople.forEach((p, i) => hats.setColorAt(i, c.set(p.hatC)));
    [body, head, hats].forEach((m) => { m.castShadow = true; m.receiveShadow = true; g.add(m); });
    crowd = { people, body, head, hats, cheer: 0 };
    const posts = [];
    for (let k = 0; k < 8; k++) posts.push(new THREE.Vector3(-9.9 + k * 2.83, 5.25, -0.2));
    g.add(bunting(posts, 0.55));
  }

  const ducks = [], ripples = [];
  function buildInfield() {
    const sand = mesh(new THREE.CircleGeometry(1, 40), mat(0xe8d6a6, { flatShading: false }), false, true);
    sand.rotation.x = -Math.PI / 2; sand.scale.set(POND.rx + 0.55, POND.rz + 0.55, 1); sand.position.set(POND.x, 0.02, POND.z); scene.add(sand);
    const water = mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshStandardMaterial({ color: 0x5fb9cc, roughness: 0.12, metalness: 0.05, emissive: 0x174a5a, emissiveIntensity: 0.25 }), false, true);
    water.rotation.x = -Math.PI / 2; water.scale.set(POND.rx, POND.rz, 1); water.position.set(POND.x, 0.05, POND.z); scene.add(water);
    const stones = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.24, 0), mat(0xc9c2b4), 26);
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; d.position.set(POND.x + Math.cos(a) * (POND.rx + 0.25), 0.08, POND.z + Math.sin(a) * (POND.rz + 0.25)); d.rotation.set(Math.random(), Math.random(), 0); d.scale.setScalar(0.75 + Math.random() * 0.5); d.updateMatrix(); stones.setMatrixAt(i, d.matrix); }
    stones.castShadow = true; stones.receiveShadow = true; scene.add(stones);
    for (const [dx, dz] of [[-2.2, 0.6], [1.8, -0.9], [2.6, 0.7], [-0.8, -1.2]]) { const l = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 9, 1, false, 0.4, 5.6), mat(0x5aa54a), false, true); l.position.set(POND.x + dx, 0.07, POND.z + dz); scene.add(l); }
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      g.add(at(mesh(new THREE.SphereGeometry(0.22, 8, 6), WHITE), 0, 0, 0, 0, 0, 0, [1, 0.75, 1.3]));
      g.add(at(mesh(new THREE.SphereGeometry(0.13, 8, 6), WHITE), 0, 0.22, 0.2));
      g.add(at(mesh(new THREE.ConeGeometry(0.05, 0.14, 4), mat(0xf0a030)), 0, 0.2, 0.36, Math.PI / 2));
      scene.add(g); ducks.push({ g, a: i * 3, r: 0.55 + i * 0.2 });
    }
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.position.set(POND.x + (Math.random() - 0.5) * 3, 0.07, POND.z + (Math.random() - 0.5) * 1.5); scene.add(r); ripples.push({ m: r, t: i / 3 });
    }
    const wc = new THREE.Group(); wc.position.copy(WC); scene.add(wc);
    wc.add(at(cyl(2.2, 2.3, 0.16, WHITE, 28), 0, 0.08, 0));
    wc.add(at(mesh(new THREE.TorusGeometry(2.2, 0.1, 6, 32), mat(0x4f9a3f)), 0, 0.18, 0, Math.PI / 2));
    const steps = [[0, 0.9, GOLD, "1"], [-1.15, 0.6, mat(0xc7ced6, { metalness: 0.3, roughness: 0.45 }), "2"], [1.15, 0.42, mat(0xc98a52, { metalness: 0.2, roughness: 0.5 }), "3"]];
    for (const [x, h, m, label] of steps) {
      const b = box(1.1, h, 1.1, WHITE); b.position.set(x, 0.16 + h / 2, 0.2); wc.add(b);
      const top = box(1.12, 0.06, 1.12, m); top.position.set(x, 0.16 + h + 0.03, 0.2); wc.add(top);
      const t = canvasTex(64, 64, (c2, w, hh) => { c2.fillStyle = "#fff"; c2.fillRect(0, 0, w, hh); c2.fillStyle = "#2e2a24"; c2.font = "700 46px Fredoka, Arial"; c2.textAlign = "center"; c2.textBaseline = "middle"; c2.fillText(label, w / 2, hh / 2 + 3); });
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshStandardMaterial({ map: t })); f.position.set(x, 0.16 + h / 2, 0.76); wc.add(f);
    }
    const arch = mesh(new THREE.TorusGeometry(1.7, 0.16, 6, 24, Math.PI), mat(0x3f8a3a)); arch.position.set(0, 0.2, -0.75); wc.add(arch);
    const fl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.12, 0), mat(0xffffff), 46);
    const cc = new THREE.Color(), fcol = [0xd8463a, 0xf6efe0, 0xee6fab, 0xd8463a];
    d.rotation.set(0, 0, 0); d.scale.setScalar(1);
    for (let i = 0; i < 26; i++) { const a = (i / 25) * Math.PI; d.position.set(Math.cos(a) * 1.7, 0.2 + Math.sin(a) * 1.7, -0.6); d.updateMatrix(); fl.setMatrixAt(i, d.matrix); fl.setColorAt(i, cc.set(fcol[i % 4])); }
    for (let i = 26; i < 46; i++) { const a = ((i - 26) / 20) * Math.PI * 2; d.position.set(Math.cos(a) * 2.45, 0.12, Math.sin(a) * 2.45); d.updateMatrix(); fl.setMatrixAt(i, d.matrix); fl.setColorAt(i, cc.set([0xf3c74e, 0xee6fab, 0xffffff][i % 3])); }
    fl.castShadow = true; wc.add(fl);
    const bpts = [new THREE.Vector3(-2.2, 2.4, 1.6), new THREE.Vector3(0, 2.7, 1.9), new THREE.Vector3(2.2, 2.4, 1.6)];
    for (const p of [bpts[0], bpts[2]]) wc.add(at(cyl(0.05, 0.05, 2.4, WHITE), p.x, 1.2, p.z));
    wc.add(bunting([bpts[0], bpts[2]], 0.3));
  }

  let toteTex, toteCtx;
  function buildTote() {
    const g = new THREE.Group(); g.position.set(9.6, 0, -1.6); g.rotation.y = -0.12; scene.add(g);
    for (const x of [-2, 2]) g.add(at(cyl(0.12, 0.14, 1.1, WHITE), x, 0.55, 0));
    g.add(at(box(5.4, 2.5, 0.3, mat(0x2a5141)), 0, 2.3, 0));
    g.add(at(box(5.7, 0.22, 0.5, RED), 0, 3.65, 0));
    const c = document.createElement("canvas"); c.width = 640; c.height = 288; toteCtx = c.getContext("2d");
    toteTex = new THREE.CanvasTexture(c); toteTex.colorSpace = THREE.SRGBColorSpace; toteTex.anisotropy = 4;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 2.3), new THREE.MeshBasicMaterial({ map: toteTex, toneMapped: false })); face.position.set(0, 2.3, 0.16); g.add(face);
  }
  // `t`: { title, horses: [{ pos, place, odds }] }
  function drawTote(t) {
    const x = toteCtx, w = 640, h = 288;
    x.fillStyle = "#1f4436"; x.fillRect(0, 0, w, h);
    x.fillStyle = "#f6e7c1"; x.font = "700 30px Fredoka, Arial"; x.textBaseline = "middle"; x.textAlign = "left";
    x.fillText("TOTE BOARD", 22, 32);
    x.textAlign = "right"; x.font = "600 22px Fredoka, Arial"; x.fillText(t.title, w - 22, 32);
    t.horses.forEach((hh, i) => {
      const cx = 44 + i * 79;
      x.fillStyle = LOOKS[i].color; x.beginPath(); x.arc(cx, 88, 24, 0, Math.PI * 2); x.fill();
      x.fillStyle = "#fff"; x.textAlign = "center"; x.font = "700 28px Fredoka, Arial"; x.fillText(i + 1, cx, 90);
      x.fillStyle = "#ffd86b"; x.font = "700 40px Fredoka, Arial"; x.fillText(hh.place ? ["1st", "2nd", "3rd"][hh.place - 1] : hh.pos, cx, 152);
      x.fillStyle = "#cfe3d4"; x.font = "600 19px Fredoka, Arial"; x.fillText(hh.odds.join("-"), cx, 196);
      if (!hh.place && hh.pos >= NOBET) { x.fillStyle = "#ff8a7a"; x.font = "700 16px Fredoka, Arial"; x.fillText("NO BET", cx, 228); }
      x.fillStyle = "rgba(255,255,255,.12)"; x.fillRect(cx - 30, 250, 60, 10);
      x.fillStyle = LOOKS[i].color; x.fillRect(cx - 30, 250, 60 * Math.min(1, hh.pos / TRACK), 10);
    });
    toteTex.needsUpdate = true;
  }

  function buildTreesAndGrass() {
    const trees = [[-25, 12], [-21.5, 14.6], [-17, 15.3], [-12, 15.8], [-6.5, 15.6], [-1.5, 15.9], [3.5, 15.5], [8.2, 15.7], [24.5, 13.5], [22, 15.6], [25, 4], [25.2, -1.5], [-25.3, 3], [-25.2, -14], [-22, -18], [25, -15.5], [21.5, -18.6], [-14.5, -18.6], [14.5, -18.6], [-17.5, -15], [17.5, -15], [-11.5, 1.8], [-12.6, -1.2], [-10, -2.8], [12.9, 2.4], [-24.5, 8.2], [24.8, 9.2]];
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.18, 1, 6), mat(0x8b5e3c), trees.length);
    const blobs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat(0xffffff), trees.length * 3 + 30);
    const c = new THREE.Color(), greens = [0x5ea84a, 0x6fb653, 0x4f9a3f, 0x7cbf5a, 0x8cc865];
    let bi = 0;
    trees.forEach(([x, z], i) => {
      const s = 0.85 + Math.random() * 0.5;
      d.position.set(x, 0.6 * s, z); d.scale.set(s, 1.2 * s, s); d.rotation.set(0, 0, 0); d.updateMatrix(); trunks.setMatrixAt(i, d.matrix);
      for (let k = 0; k < 3; k++) {
        const r = (k ? 0.7 : 1.05) * s;
        d.position.set(x + (k ? (k === 1 ? 0.55 : -0.5) * s : 0), (1.9 + (k ? -0.35 : 0.25)) * s, z + (k ? (Math.random() - 0.5) * 0.6 : 0));
        d.scale.setScalar(r); d.rotation.set(Math.random(), Math.random(), 0); d.updateMatrix();
        blobs.setMatrixAt(bi, d.matrix); blobs.setColorAt(bi++, c.set(greens[Math.floor(Math.random() * greens.length)]));
      }
    });
    let tries = 0;
    while (bi < trees.length * 3 + 30 && tries++ < 2000) {
      const x = PLINTH.x0 + 1.5 + Math.random() * (PLINTH.x1 - PLINTH.x0 - 3), z = PLINTH.z0 + 1.5 + Math.random() * (PLINTH.z1 - PLINTH.z0 - 3);
      if (blocked(x, z) || onTrack(x, z, 1.4)) continue;
      const r = 0.35 + Math.random() * 0.3; d.position.set(x, r * 0.6, z); d.scale.set(r, r * 0.8, r); d.rotation.set(Math.random(), Math.random(), 0); d.updateMatrix();
      blobs.setMatrixAt(bi, d.matrix); blobs.setColorAt(bi++, c.set(greens[Math.floor(Math.random() * greens.length)]));
    }
    blobs.count = bi;
    [trunks, blobs].forEach((m) => { m.castShadow = true; m.receiveShadow = true; scene.add(m); });

    const NG = small ? 1200 : 2200;
    const tufts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.08, 0.34, 3), mat(0xffffff), NG);
    let gi = 0; tries = 0;
    const gcol = [0x6aae4c, 0x82c45f, 0x5c9f42, 0x94cf6a, 0x76b955];
    while (gi < NG && tries++ < 20000) {
      const x = PLINTH.x0 + 0.6 + Math.random() * (PLINTH.x1 - PLINTH.x0 - 1.2), z = PLINTH.z0 + 0.6 + Math.random() * (PLINTH.z1 - PLINTH.z0 - 1.2);
      if (blocked(x, z)) continue;
      const s = 0.6 + Math.random() * 0.9; d.position.set(x, 0.13 * s, z); d.scale.set(s, s, s); d.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 3, (Math.random() - 0.5) * 0.5); d.updateMatrix();
      tufts.setMatrixAt(gi, d.matrix); tufts.setColorAt(gi++, c.set(gcol[Math.floor(Math.random() * gcol.length)]));
    }
    tufts.count = gi; scene.add(tufts);
    const flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.08, 0), mat(0xffffff), 260);
    let fi = 0; tries = 0;
    while (fi < 260 && tries++ < 5000) {
      const x = PLINTH.x0 + 1 + Math.random() * (PLINTH.x1 - PLINTH.x0 - 2), z = PLINTH.z0 + 1 + Math.random() * (PLINTH.z1 - PLINTH.z0 - 2);
      if (blocked(x, z)) continue;
      d.position.set(x, 0.12, z); d.scale.setScalar(1); d.rotation.set(0, 0, 0); d.updateMatrix(); flowers.setMatrixAt(fi, d.matrix);
      flowers.setColorAt(fi, c.set([0xffffff, 0xf3c74e, 0xee6fab, 0xd8463a, 0xb9a4f0][fi % 5])); fi++;
    }
    flowers.count = fi; scene.add(flowers);
  }

  const clouds = [];
  function buildClouds() {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, transparent: true, opacity: 0.92, fog: false });
    for (let i = 0; i < 5; i++) {
      const g = new THREE.Group();
      for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6 + Math.random(), 0), m); b.position.set(k * 1.9 - 3, Math.random() * 0.6, Math.random()); b.scale.y = 0.7; g.add(b); }
      g.position.set(-60 + i * 30, 16 + Math.random() * 8, -45 - Math.random() * 25); scene.add(g); clouds.push(g);
    }
  }
  function buildTray() {
    const g = new THREE.Group(); g.position.set(TRAY.x, 0, TRAY.z); scene.add(g);
    const wood = mat(0xa8703f), felt = mat(0x2f7a4c, { roughness: 1 });
    g.add(at(box(TRAY.hx * 2, 0.2, TRAY.hz * 2, felt), 0, 0.1, 0));
    for (const sx of [-1, 1]) g.add(at(box(0.22, 0.55, TRAY.hz * 2 + 0.44, wood), sx * (TRAY.hx + 0.11), 0.27, 0));
    for (const sz of [-1, 1]) g.add(at(box(TRAY.hx * 2, 0.55, 0.22, wood), 0, 0.27, sz * (TRAY.hz + 0.11)));
  }

  // ---- dice: the tumble is simulated, then the faces are relabelled so the server's numbers land on top ----
  const UP = new THREE.Vector3(0, 1, 0);
  let d8, d6;
  function buildDice() {
    const og = new THREE.OctahedronGeometry(0.55, 0), uv = [];
    for (let f = 0; f < 8; f++) { uv.push(0, 0, 1, 0, 0.5, 0.866); og.addGroup(f * 3, 3, f); }
    og.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    const normals = [], p = og.attributes.position;
    for (let f = 0; f < 8; f++) {
      const a = new THREE.Vector3().fromBufferAttribute(p, f * 3), b = new THREE.Vector3().fromBufferAttribute(p, f * 3 + 1), c = new THREE.Vector3().fromBufferAttribute(p, f * 3 + 2);
      normals.push(a.add(b).add(c).normalize());
    }
    const m8 = LOOKS.map((h, i) => new THREE.MeshStandardMaterial({ roughness: 0.35, map: canvasTex(128, 128, (x, w, hh) => {
      x.fillStyle = "#fff6e4"; x.fillRect(0, 0, w, hh);
      x.fillStyle = h.color; x.font = "700 50px Fredoka, Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(i + 1, w / 2, hh * 0.7 + 2);
      if (i === 5) x.fillRect(w / 2 - 12, hh * 0.7 + 24, 24, 4);
    }) }));
    d8 = mesh(og, m8); d8.userData = { normals, vals: [1, 2, 3, 4, 5, 6, 7, 8], r: 0.42, rest: 0.55 / Math.sqrt(3) };
    const m6 = [1, 2, 3].map((v) => new THREE.MeshStandardMaterial({ roughness: 0.35, map: canvasTex(128, 128, (x, w, hh) => {
      x.fillStyle = "#d6493c"; x.fillRect(0, 0, w, hh);
      x.fillStyle = "#fff";
      for (const [sx, sy] of { 1: [[0.5, 0.5]], 2: [[0.27, 0.27], [0.73, 0.73]], 3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]] }[v]) { x.beginPath(); x.arc(sx * w, sy * hh, 13, 0, Math.PI * 2); x.fill(); }
    }) }));
    d6 = mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), m6);
    d6.userData = { normals: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((v) => new THREE.Vector3(...v)), vals: [1, 1, 2, 2, 3, 3], r: 0.42, rest: 0.35 };
    applyFaceVals(d8); applyFaceVals(d6);
    d8.quaternion.setFromUnitVectors(d8.userData.normals[0], UP); d8.position.set(TRAY.x - 0.7, TRAY.y + d8.userData.rest, TRAY.z);
    d6.position.set(TRAY.x + 0.7, TRAY.y + 0.35, TRAY.z + 0.2); d6.rotation.y = 0.4;
    scene.add(d8, d6);
  }
  function applyFaceVals(m) { m.geometry.groups.forEach((g, i) => { g.materialIndex = m.userData.vals[i] - 1; }); }
  function setTopValue(m, face, value) {
    const v = m.userData.vals;
    if (v[face] !== value) { const j = v.indexOf(value); [v[face], v[j]] = [v[j], v[face]]; }
    applyFaceVals(m);
  }
  const topFace = (m) => { let bestI = 0, by = -2; m.userData.normals.forEach((n, i) => { const y = n.clone().applyQuaternion(m.quaternion).y; if (y > by) { by = y; bestI = i; } }); return bestI; };
  function showDice(h, m) { setTopValue(d8, topFace(d8), h); setTopValue(d6, topFace(d6), m); }
  function simulateThrow(rnd) {
    const dt = 1 / 120, bodies = [d8, d6].map((m, i) => ({
      m, r: m.userData.r,
      p: new THREE.Vector3(TRAY.x - 2.1, TRAY.y + 1.7 + i * 0.35, TRAY.z - 0.45 + i * 0.9 + (rnd() - 0.5) * 0.3),
      v: new THREE.Vector3(6 + rnd() * 2.5, 1 + rnd() * 1.5, (rnd() - 0.5) * 2.4),
      w: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(13 + rnd() * 8),
      q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)),
    }));
    const frames = [], dq = new THREE.Quaternion(), ax = new THREE.Vector3();
    const lim = { x0: TRAY.x - TRAY.hx, x1: TRAY.x + TRAY.hx, z0: TRAY.z - TRAY.hz, z1: TRAY.z + TRAY.hz };
    for (let step = 0; step < 300; step++) {
      for (const b of bodies) {
        b.v.y -= 30 * dt; b.p.addScaledVector(b.v, dt);
        const floor = TRAY.y + b.r;
        if (b.p.y < floor) {
          b.p.y = floor;
          if (b.v.y < 0) { b.v.y *= b.v.y < -2 ? -0.38 : 0; b.v.x *= 0.8; b.v.z *= 0.8; b.w.multiplyScalar(0.72); b.w.x += b.v.z * 2.2; b.w.z -= b.v.x * 2.2; }
        }
        if (b.p.y <= floor + 0.01) { const f = 1 - 2.6 * dt; b.v.x *= f; b.v.z *= f; b.w.multiplyScalar(1 - 2.4 * dt); }
        if (b.p.x < lim.x0 + b.r) { b.p.x = lim.x0 + b.r; b.v.x = Math.abs(b.v.x) * 0.5; b.w.y += 3; }
        if (b.p.x > lim.x1 - b.r) { b.p.x = lim.x1 - b.r; b.v.x = -Math.abs(b.v.x) * 0.5; b.w.y -= 3; }
        if (b.p.z < lim.z0 + b.r) { b.p.z = lim.z0 + b.r; b.v.z = Math.abs(b.v.z) * 0.5; b.w.x += 2; }
        if (b.p.z > lim.z1 - b.r) { b.p.z = lim.z1 - b.r; b.v.z = -Math.abs(b.v.z) * 0.5; b.w.x -= 2; }
        const ang = b.w.length() * dt;
        if (ang > 1e-6) { dq.setFromAxisAngle(ax.copy(b.w).normalize(), ang); b.q.premultiply(dq); }
      }
      const [a, b] = bodies, dd = new THREE.Vector3().subVectors(b.p, a.p), dist = dd.length(), minD = a.r + b.r;
      if (dist < minD && dist > 1e-5) {
        dd.divideScalar(dist); const push = (minD - dist) / 2; a.p.addScaledVector(dd, -push); b.p.addScaledVector(dd, push);
        const vn = new THREE.Vector3().subVectors(b.v, a.v).dot(dd);
        if (vn < 0) { const J = (-1.5 * vn) / 2; a.v.addScaledVector(dd, -J); b.v.addScaledVector(dd, J); a.w.addScaledVector(dd, 4); b.w.addScaledVector(dd, -4); }
      }
      frames.push(bodies.map((x) => ({ p: x.p.clone(), q: x.q.clone() })));
      if (step > 80 && bodies.every((x) => x.v.length() < 0.35 && x.w.length() < 2 && x.p.y < TRAY.y + x.r + 0.02)) break;
    }
    const tops = bodies.map((b) => {
      const ns = b.m.userData.normals;
      let bestI = 0, by = -2;
      ns.forEach((n, i) => { const y = n.clone().applyQuaternion(b.q).y; if (y > by) { by = y; bestI = i; } });
      b.target = b.q.clone().premultiply(new THREE.Quaternion().setFromUnitVectors(ns[bestI].clone().applyQuaternion(b.q), UP));
      return bestI;
    });
    const last = frames[frames.length - 1];
    for (let k = 1; k <= 36; k++) {
      const t = 1 - (1 - k / 36) ** 3;
      frames.push(bodies.map((b, i) => {
        const p = last[i].p.clone(); p.y = THREE.MathUtils.lerp(last[i].p.y, TRAY.y + b.m.userData.rest, t);
        return { p, q: last[i].q.clone().slerp(b.target, t) };
      }));
    }
    return { frames, tops };
  }
  // The same seed gives the same tumble on every screen.
  async function throwDice(h, m, seed = 1) {
    const my = epoch;
    camAt(new THREE.Vector3(TRAY.x, 0, TRAY.z), 13);
    await wait(550);
    if (my !== epoch) return showDice(h, m);
    const sim = simulateThrow(seeded(seed * 7919 + 13));
    setTopValue(d8, sim.tops[0], h); setTopValue(d6, sim.tops[1], m);
    const from = [d8, d6].map((x) => ({ p: x.position.clone(), q: x.quaternion.clone() }));
    await tween(0.3, (k) => [d8, d6].forEach((x, i) => { x.position.lerpVectors(from[i].p, sim.frames[0][i].p, k); x.position.y += Math.sin(k * Math.PI) * 0.8; x.quaternion.slerpQuaternions(from[i].q, sim.frames[0][i].q, k); }), easeOut);
    const n = sim.frames.length;
    await tween(n / 120, (k) => { const f = sim.frames[Math.min(n - 1, Math.floor(k * (n - 1)))]; [d8, d6].forEach((x, i) => { x.position.copy(f[i].p); x.quaternion.copy(f[i].q); }); });
    if (my !== epoch) return;
    floatText(new THREE.Vector3(TRAY.x, 1.4, TRAY.z), `#${h} moves ${m}`, LOOKS[h - 1].color, true);
    await wait(500);
  }

  // ---- horses ----
  const numTex = LOOKS.map((_, i) => canvasTex(64, 64, (x) => { x.fillStyle = "#fff"; x.beginPath(); x.arc(32, 32, 30, 0, Math.PI * 2); x.fill(); x.fillStyle = "#2e2a24"; x.font = "700 40px Fredoka, Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(i + 1, 32, 35); }));
  function makeHorse(h, i) {
    const root = new THREE.Group(), rig = new THREE.Group(); root.add(rig);
    const coat = mat(h.coat), mane = mat(h.mane), silk = mat(h.color, { roughness: 0.6 }), skin = mat(0xf0c8a0), hoof = mat(0x2b2522), pants = mat(0xfaf6ee);
    const body = mesh(new THREE.CapsuleGeometry(0.2, 0.5, 3, 8), coat); body.rotation.x = Math.PI / 2; body.position.y = 0.66; rig.add(body);
    const cloth = box(0.43, 0.2, 0.34, silk); cloth.position.set(0, 0.78, -0.02); rig.add(cloth);
    for (const sx of [-1, 1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.17), new THREE.MeshStandardMaterial({ map: numTex[i], transparent: true })); pl.position.set(sx * 0.218, 0.76, -0.04); pl.rotation.y = (sx * Math.PI) / 2; rig.add(pl); }
    const headG = new THREE.Group(); headG.position.set(0, 0.76, 0.3); rig.add(headG);
    const neck = box(0.15, 0.44, 0.2, coat); neck.position.set(0, 0.15, 0.08); neck.rotation.x = 0.55; headG.add(neck);
    const mn = box(0.05, 0.42, 0.07, mane); mn.position.set(0, 0.2, -0.02); mn.rotation.x = 0.55; headG.add(mn);
    const head = box(0.15, 0.15, 0.36, coat); head.position.set(0, 0.34, 0.27); head.rotation.x = 0.5; headG.add(head);
    const nose = box(0.13, 0.11, 0.1, mane); nose.position.set(0, 0.23, 0.42); nose.rotation.x = 0.5; headG.add(nose);
    for (const sx of [-1, 1]) { const ear = mesh(new THREE.ConeGeometry(0.035, 0.11, 4), coat); ear.position.set(sx * 0.045, 0.45, 0.15); headG.add(ear); }
    const tailP = new THREE.Group(); tailP.position.set(0, 0.74, -0.44); tailP.rotation.x = -2.25; rig.add(tailP);
    const tail = mesh(new THREE.ConeGeometry(0.07, 0.44, 5), mane); tail.position.y = 0.2; tail.rotation.x = Math.PI; tailP.add(tail);
    const legs = [];
    for (const [lx, lz] of [[0.1, 0.27], [-0.1, 0.27], [0.1, -0.27], [-0.1, -0.27]]) {
      const piv = new THREE.Group(); piv.position.set(lx, 0.6, lz); rig.add(piv);
      const leg = cyl(0.05, 0.04, 0.52, coat, 5); leg.position.y = -0.26; piv.add(leg);
      const hf = cyl(0.052, 0.058, 0.07, hoof, 6); hf.position.y = -0.555; piv.add(hf);
      legs.push(piv);
    }
    const jockey = new THREE.Group(); jockey.position.set(0, 0.88, 0.02); rig.add(jockey);
    for (const sx of [-1, 1]) { const th = box(0.07, 0.2, 0.09, pants); th.position.set(sx * 0.15, -0.02, 0.05); th.rotation.x = -0.9; jockey.add(th); }
    const torso = box(0.2, 0.26, 0.15, silk); torso.position.set(0, 0.15, 0.04); torso.rotation.x = 0.75; jockey.add(torso);
    for (const sx of [-1, 1]) { const arm = box(0.055, 0.055, 0.22, silk); arm.position.set(sx * 0.1, 0.2, 0.17); arm.rotation.x = 0.5; jockey.add(arm); }
    const jh = mesh(new THREE.IcosahedronGeometry(0.075, 1), skin); jh.position.set(0, 0.3, 0.17); jockey.add(jh);
    const cap = mesh(new THREE.SphereGeometry(0.085, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), silk); cap.position.set(0, 0.31, 0.165); jockey.add(cap);
    const visor = box(0.12, 0.015, 0.06, silk); visor.position.set(0, 0.31, 0.26); jockey.add(visor);
    root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    root.scale.setScalar(1.25);
    scene.add(root);
    return { root, rig, legs, headG, tailP, jockey, s: 0, lane: (i - 3.5) * 0.57, gallop: 0, gallopT: 0, phase: Math.random() * 6, mode: "track", seed: Math.random() * 10, trot: false };
  }
  const podium = (place) => WC.clone().add(new THREE.Vector3([0, -1.15, 1.15][place - 1], [0.96, 0.66, 0.48][place - 1], 0.2));

  // ---- particles ----
  const DUST_N = 90, dust = { life: new Float32Array(DUST_N), pos: [], vel: [] };
  const CONF_N = 220, conf = { life: new Float32Array(CONF_N), pos: [], vel: [], rot: [], rv: [] };
  let dustMesh, confMesh;
  function buildParticles() {
    dustMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.12, 0), new THREE.MeshStandardMaterial({ color: 0xdcbf94, roughness: 1, flatShading: true }), DUST_N);
    for (let i = 0; i < DUST_N; i++) { dust.pos.push(new THREE.Vector3()); dust.vel.push(new THREE.Vector3()); }
    confMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.1), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), CONF_N);
    const c = new THREE.Color(), cols = [...LOOKS.map((h) => h.color), "#ffffff", "#f0b52e"];
    for (let i = 0; i < CONF_N; i++) { conf.pos.push(new THREE.Vector3()); conf.vel.push(new THREE.Vector3()); conf.rot.push(new THREE.Euler()); conf.rv.push(new THREE.Vector3()); confMesh.setColorAt(i, c.set(cols[i % cols.length])); }
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < DUST_N; i++) dustMesh.setMatrixAt(i, zero);
    for (let i = 0; i < CONF_N; i++) confMesh.setMatrixAt(i, zero);
    dustMesh.frustumCulled = false; confMesh.frustumCulled = false;
    scene.add(dustMesh, confMesh);
  }
  function spawnDust(x, z) { const i = dust.life.findIndex((l) => l <= 0); if (i < 0) return; dust.life[i] = 0.7; dust.pos[i].set(x + (Math.random() - 0.5) * 0.3, 0.08, z + (Math.random() - 0.5) * 0.3); dust.vel[i].set((Math.random() - 0.5) * 0.4, 0.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.4); }
  function burstConfetti(where, n = 120) {
    let made = 0;
    for (let i = 0; i < CONF_N && made < n; i++) if (conf.life[i] <= 0) {
      conf.life[i] = 2.6 + Math.random(); conf.pos[i].copy(where).add(new THREE.Vector3((Math.random() - 0.5) * 1.5, Math.random(), (Math.random() - 0.5) * 1.5));
      conf.vel[i].set((Math.random() - 0.5) * 7, 6 + Math.random() * 5, (Math.random() - 0.5) * 7); conf.rot[i].set(Math.random() * 6, Math.random() * 6, 0); conf.rv[i].set(Math.random() * 10, Math.random() * 10, 0); made++;
    }
  }

  // ---- tweens and camera ----
  const tweens = [];
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  const easeOut = (t) => 1 - (1 - t) ** 3;
  // A hidden tab stops the frame loop, so a tween never holds the event queue for longer than it should take.
  function tween(dur, fn, ease = (x) => x) {
    dur = Math.max(dur, 0.001);
    return new Promise((res) => {
      const tw = { t: 0, dur, fn, ease, res: () => { clearTimeout(tw.cap); res(); } };
      tw.cap = setTimeout(() => { const i = tweens.indexOf(tw); if (i >= 0) { tweens.splice(i, 1); fn(1); res(); } }, dur * 1000 + 400);
      tweens.push(tw);
    });
  }
  const HOME_T = new THREE.Vector3(0, 0, -0.5);
  let homeDist = 52;
  const cam = { target: HOME_T.clone(), dist: 52, follow: null, hold: 0 };
  const inset = { l: 0, r: 0, t: 0, b: 0 };
  function camHome() { cam.follow = null; cam.target.copy(HOME_T); cam.dist = homeDist; }
  function camFollow(obj, dist = 17) { cam.follow = obj; cam.dist = dist; }
  function camAt(v, dist) { cam.follow = null; cam.target.copy(v); cam.dist = dist; }
  controls.addEventListener("start", () => { cam.hold = 1e9; });
  controls.addEventListener("end", () => { cam.hold = 4; });
  // The HUD covers the edges of the canvas, so the picture is centred in the part left open and pulled back to fit it.
  function resize() {
    const w = innerWidth, h = innerHeight, fw = Math.max(120, w - inset.l - inset.r), fh = Math.max(120, h - inset.t - inset.b);
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.setViewOffset(w, h, (inset.r - inset.l) / 2, (inset.b - inset.t) / 2, w, h);
    camera.updateProjectionMatrix();
    const wasHome = !cam.follow && cam.target.equals(HOME_T);
    homeDist = Math.min(175, 50 * Math.max((h / fh) * 0.86, ((1.6 * h) / fw) ** 0.78));
    scene.fog.near = homeDist * 1.15; scene.fog.far = homeDist * 2.9;
    if (wasHome) cam.dist = homeDist;
  }
  function setInsets(next) { if (["l", "r", "t", "b"].every((k) => Math.abs(next[k] - inset[k]) < 2)) return; Object.assign(inset, next); resize(); }
  addEventListener("resize", resize);

  const clock = new THREE.Clock(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const floats = [];
  // The browser stops calling the frame loop for a tab it is not painting, even one that does not report as hidden.
  let lastFrame = performance.now();
  const stalled = () => document.hidden || performance.now() - lastFrame > 700;
  function floatText(pos, text, color, big) {
    if (stalled()) return;
    const el = document.createElement("div"); el.className = "fl"; el.textContent = text; el.style.color = color;
    if (big) el.style.fontSize = "22px";
    floatsEl.appendChild(el); floats.push({ el, pos: pos.clone(), t: 0, dur: big ? 2.2 : 1.6 });
  }
  function frame() {
    lastFrame = performance.now();
    const dt = Math.min(clock.getDelta(), 1 / 20), t = clock.elapsedTime;
    for (let i = tweens.length - 1; i >= 0; i--) { const tw = tweens[i]; tw.t += dt; const k = Math.min(1, tw.t / tw.dur); tw.fn(tw.ease(k)); if (k >= 1) { tweens.splice(i, 1); tw.res(); } }
    for (const v of VIS) {
      v.gallop += (v.gallopT - v.gallop) * Math.min(1, dt * 7);
      const g = v.gallop, rate = v.trot ? 9 : 15;
      v.phase += dt * (2 + rate * g);
      const ph = v.phase;
      v.legs[0].rotation.x = g * Math.sin(ph) * 0.85; v.legs[1].rotation.x = g * Math.sin(ph + 0.6) * 0.85;
      v.legs[2].rotation.x = g * Math.sin(ph + Math.PI) * 0.75; v.legs[3].rotation.x = g * Math.sin(ph + Math.PI + 0.6) * 0.75;
      v.rig.position.y = g * Math.abs(Math.sin(ph)) * 0.08;
      v.rig.rotation.x = g * Math.sin(ph) * 0.05;
      v.headG.rotation.x = g * Math.sin(ph + 1) * 0.16 + (1 - g) * (Math.sin(t * 1.1 + v.seed) * 0.06 - 0.05);
      v.tailP.rotation.z = Math.sin(t * 2.2 + v.seed) * (0.15 + g * 0.1);
      v.jockey.position.y = 0.88 + g * Math.abs(Math.sin(ph + 0.8)) * 0.04;
      if (v.mode === "track") {
        const p = trackAt(spaceU(v.s), v.lane);
        v.root.position.set(p.x, 0, p.z);
        v.root.rotation.y = Math.atan2(p.tx, p.tz);
      }
      if (g > 0.5 && Math.random() < dt * 22) spawnDust(v.root.position.x, v.root.position.z);
    }
    for (let i = 0; i < DUST_N; i++) {
      if (dust.life[i] <= 0) continue;
      dust.life[i] -= dt; dust.pos[i].addScaledVector(dust.vel[i], dt);
      const k = Math.max(0, dust.life[i] / 0.7), s = k > 0 ? (1.6 - k) * k * 1.8 : 0;
      d.position.copy(dust.pos[i]); d.rotation.set(0, 0, 0); d.scale.setScalar(s); d.updateMatrix(); dustMesh.setMatrixAt(i, d.matrix);
    }
    dustMesh.instanceMatrix.needsUpdate = true;
    let anyConf = false;
    for (let i = 0; i < CONF_N; i++) {
      if (conf.life[i] <= 0) continue;
      anyConf = true; conf.life[i] -= dt;
      conf.vel[i].y -= 9 * dt; conf.vel[i].multiplyScalar(1 - 1.6 * dt); conf.pos[i].addScaledVector(conf.vel[i], dt);
      if (conf.pos[i].y < 0.05) { conf.pos[i].y = 0.05; conf.vel[i].set(0, 0, 0); conf.rv[i].set(0, 0, 0); }
      conf.rot[i].x += conf.rv[i].x * dt; conf.rot[i].y += conf.rv[i].y * dt;
      d.position.copy(conf.pos[i]); d.rotation.copy(conf.rot[i]); d.scale.setScalar(conf.life[i] > 0 ? Math.min(1, conf.life[i] * 2) : 0); d.updateMatrix(); confMesh.setMatrixAt(i, d.matrix);
    }
    if (anyConf) confMesh.instanceMatrix.needsUpdate = true;
    crowd.cheer = Math.max(0, crowd.cheer - dt);
    const ch = Math.min(1, crowd.cheer);
    let hi = 0;
    d.rotation.set(0, 0, 0); d.scale.setScalar(1);
    crowd.people.forEach((p, i) => {
      const j = ch > 0 ? Math.max(0, Math.sin(t * 13 + p.ph)) * 0.28 * ch : Math.max(0, Math.sin(t * 1.8 + p.ph)) * 0.025;
      d.position.set(p.x, p.y + 0.19 + j, p.z); d.updateMatrix(); crowd.body.setMatrixAt(i, d.matrix);
      d.position.y = p.y + 0.5 + j; d.updateMatrix(); crowd.head.setMatrixAt(i, d.matrix);
      if (p.hat) { d.position.y = p.y + 0.62 + j; d.updateMatrix(); crowd.hats.setMatrixAt(hi++, d.matrix); }
    });
    crowd.body.instanceMatrix.needsUpdate = crowd.head.instanceMatrix.needsUpdate = crowd.hats.instanceMatrix.needsUpdate = true;
    const fa = flag.geometry.attributes.position;
    for (let i = 0; i < fa.count; i++) { const x = flagBase[i * 3]; fa.array[i * 3 + 2] = Math.sin(x * 4 - t * 5) * 0.12 * x; }
    fa.needsUpdate = true; flag.geometry.computeVertexNormals();
    ducks.forEach((k, i) => { k.a += dt * (0.22 + i * 0.05); const x = POND.x + Math.cos(k.a) * POND.rx * k.r, z = POND.z + Math.sin(k.a) * POND.rz * k.r; k.g.position.set(x, 0.1 + Math.sin(t * 3 + i) * 0.015, z); k.g.rotation.y = Math.atan2(-Math.sin(k.a) * POND.rx, Math.cos(k.a) * POND.rz); });
    ripples.forEach((r) => { r.t = (r.t + dt * 0.3) % 1; r.m.scale.setScalar(0.2 + r.t * 0.9); r.m.material.opacity = 0.45 * (1 - r.t); });
    clouds.forEach((c, i) => { c.position.x += dt * (0.4 + i * 0.08); if (c.position.x > 80) c.position.x = -80; });

    // Ease the orbit target toward the focus and keep whatever angle the user has turned to.
    const want = cam.follow ? tmp.copy(cam.follow.position).add(tmp2.set(0, 0.7, 0)) : cam.target;
    const k = 1 - Math.exp(-dt * 3.2);
    const before = tmp2.copy(controls.target);
    controls.target.lerp(want, k);
    camera.position.add(before.sub(controls.target).negate());
    cam.hold -= dt;
    const off = tmp2.subVectors(camera.position, controls.target);
    if (cam.hold <= 0) {
      off.setLength(THREE.MathUtils.lerp(off.length(), cam.dist, 1 - Math.exp(-dt * 2.4)));
      if (!REDUCED) off.applyAxisAngle(UP, Math.cos(t * 0.11) * 0.035 * dt);
      camera.position.copy(controls.target).add(off);
    }
    controls.update();
    renderer.render(scene, camera);

    const w = innerWidth, h = innerHeight;
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i]; f.t += dt;
      const k2 = f.t / f.dur;
      if (k2 >= 1) { f.el.remove(); floats.splice(i, 1); continue; }
      tmp.copy(f.pos); tmp.y += k2 * 1.4; tmp.project(camera);
      f.el.style.left = ((tmp.x + 1) / 2) * w + "px"; f.el.style.top = ((1 - tmp.y) / 2) * h + "px";
      f.el.style.opacity = k2 < 0.15 ? k2 / 0.15 : 1 - Math.max(0, (k2 - 0.6) / 0.4);
      f.el.style.transform = `translate(-50%,-100%) scale(${0.8 + Math.min(1, k2 * 5) * 0.2})`;
    }
    /* Capture tool renders explicit still frames. */
  }

  // ---- what app.js calls ----
  async function moveHorse(n, from, to, { follow = true, fast = false } = {}) {
    const v = VIS[n - 1], my = epoch;
    if (to === from) return;
    const finishing = to >= TRACK, end = finishing ? TRACK - 0.1 : to;
    if (follow) camFollow(v.root, 16);
    v.mode = "track"; v.gallopT = 1; v.trot = false;
    await tween((fast ? 0.3 : 0.44) * Math.abs(end - from) + 0.25, (k) => { v.s = from + (end - from) * k; }, easeInOut);
    if (my !== epoch) return;
    if (!finishing) v.gallopT = 0;
    floatText(v.root.position.clone().add(new THREE.Vector3(0, 1.4, 0)), finishing ? "Finish!" : `${to > from ? "+" : "−"}${Math.abs(to - from)}`, LOOKS[n - 1].color);
  }
  async function finishHorse(n, place) {
    const v = VIS[n - 1], my = epoch;
    crowd.cheer = 3; burstConfetti(new THREE.Vector3(0, 1.5, -R), 140);
    camFollow(v.root, 13);
    v.gallopT = 0.8; v.trot = true;
    const s0 = v.s;
    await tween(0.9, (k) => { v.s = s0 + k * 1.6; });
    if (my !== epoch) return;
    v.mode = "free";
    const spot = podium(place), p0 = v.root.position.clone(), mid = new THREE.Vector3((p0.x + spot.x) / 2, 0, (p0.z + spot.z) / 2 + 0.6);
    await tween(1.6, (k) => {
      const a = p0.clone().lerp(mid, k), b = mid.clone().lerp(spot, k), p = a.clone().lerp(b, k), dir = b.sub(a), up = Math.min(1, Math.max(0, (k - 0.75) / 0.25));
      p.y = spot.y * up + Math.sin(up * Math.PI) * 0.3;
      v.root.position.copy(p);
      if (dir.lengthSq() > 1e-6) v.root.rotation.y = Math.atan2(dir.x, dir.z);
    }, easeInOut);
    if (my !== epoch) return;
    v.gallopT = 0;
    const y1 = v.root.rotation.y;
    await tween(0.5, (k) => { v.root.rotation.y = y1 * (1 - k); });
    burstConfetti(spot.clone().add(new THREE.Vector3(0, 1, 0)), 70);
  }
  // Puts every horse where the state says with no animation: a new race, a reload, or a queue that fell behind.
  function reset(horses) {
    epoch++;
    for (const tw of tweens.splice(0)) tw.res();
    VIS.forEach((v, i) => {
      const h = horses?.[i] ?? { pos: 0, place: null };
      v.gallopT = 0;
      if (h.place) { v.mode = "free"; v.root.position.copy(podium(h.place)); v.root.rotation.y = 0; }
      else { v.mode = "track"; v.s = h.pos; v.root.position.y = 0; }
    });
  }
  function horseScreen(n) { tmp.copy(VIS[n - 1].root.position); tmp.y += 1.2; tmp.project(camera); return { x: ((tmp.x + 1) / 2) * innerWidth, y: ((1 - tmp.y) / 2) * innerHeight }; }

  buildPlinth(); buildTrack(); buildMarks(); buildGrandstand(); buildInfield(); buildTote(); buildTreesAndGrass(); buildClouds(); buildTray(); buildDice(); buildParticles();
  whiteHouse(-23.6, -6, 3.8, 7, 2.4, 0, { stalls: true, cupola: true });
  whiteHouse(23.2, -8, 4.2, 5, 2.8, Math.PI, {});
  const VIS = LOOKS.map((h, i) => makeHorse(h, i));
  reset();
  resize();
  controls.target.copy(HOME_T);
  camera.position.copy(HOME_T).add(new THREE.Vector3().setFromSphericalCoords(homeDist * 1.25, 0.92, -0.35));
  /* Capture tool renders explicit still frames. */

  return {
    async captureView(spec) {
      frame();
      VIS.forEach((v, i) => { v.root.visible = spec.horse === undefined || i === spec.horse; });
      const target = spec.duck === undefined ? (spec.horse === undefined ? new THREE.Vector3(...spec.target) : VIS[spec.horse].root.position.clone().add(new THREE.Vector3(0, .85, 0))) : ducks[spec.duck].g.position.clone().add(new THREE.Vector3(0, .1, 0));
      const offset = new THREE.Vector3(...spec.offset);
      renderer.setPixelRatio(1);
      renderer.setSize(900, 700, false);
      camera.clearViewOffset(); camera.aspect = 900 / 700;
      camera.position.copy(target).add(offset); camera.lookAt(target); camera.updateProjectionMatrix();
      scene.background = new THREE.Color(0xf4e8ce);
      if (spec.dice) { d8.visible = true; d6.visible = true; }
      renderer.render(scene, camera);
      await new Promise(resolve => requestAnimationFrame(resolve));
      renderer.render(scene, camera);
      return new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    },
    ok: true,
    setTrack(track, nobet) { if (track === TRACK && nobet === NOBET) return; TRACK = track; NOBET = nobet; buildMarks(); const m = mudAt; setMud(null); setMud(m); },
    setInsets, setMud, reset, stalled, throwDice, showDice, moveHorse, finishHorse, drawTote, camHome, horseScreen,
    focusHorse(n, dist = 12) { camFollow(VIS[n - 1].root, dist); cam.hold = 0; },
    overview() { camAt(new THREE.Vector3(0, 0, 0), homeDist * (innerWidth < 760 ? 0.92 : 0.72)); },
    cheer(sec = 2) { crowd.cheer = Math.max(crowd.cheer, sec); },
    floatAtHorse(n, text, color) { floatText(VIS[n - 1].root.position.clone().add(new THREE.Vector3(0, 1.8, 0)), text, color ?? LOOKS[n - 1].color); },
    celebrate() { crowd.cheer = 5; burstConfetti(WC.clone().add(new THREE.Vector3(0, 2, 0)), 200); },
  };
}

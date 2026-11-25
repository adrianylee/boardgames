// Voidwake 3D tabletop: the board, pieces, dice and camera. app.js owns the rules view and the HUD;
// this module only draws what it is given and reports clicks and hovers on systems.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { IC, RES_INFO, DICE, ALL_SYSTEMS, RIFT_PAIRS } from "./art.js";

export function createBoard(canvas, hooks = {}) {
const colors = hooks.colors ?? ["#e0a43a", "#4fb3d9", "#d9534f", "#8fca5a"];
const center = { x: () => (hooks.center?.().x ?? W() / 2), y: () => (hooks.center?.().y ?? H() / 2) };
const V = { RES_INFO, DICE, RES: Object.keys(RES_INFO) };
const pc = (pid) => (pid == null || pid < 0 ? "#776a5c" : colors[pid]);
let VIEW = null;
const game = {
  map: ALL_SYSTEMS([]),
  inPlay: (id) => !!game.map.byId[id] && !game.map.byId[id].out,
  controller: (id) => VIEW?.board?.[id]?.control ?? null,
};
const S = () => ({ pieces: VIEW ? piecesOf(VIEW) : {} });
function piecesOf(v) {
  const out = {};
  for (const [id, b] of Object.entries(v.board)) {
    out[id] = {
      ships: Object.fromEntries(Object.entries(b.ships).map(([p, [f, d]]) => [p, { fresh: f, damaged: d }])),
      buildings: b.buildings.map((x) => ({ owner: x.p, kind: x.kind, damaged: !x.fresh, id: x.id })),
    };
  }
  return out;
}
const drawPathIcons = IC;
/* ================= 3D scene ================= */
const W = () => canvas.clientWidth || innerWidth, H = () => canvas.clientHeight || innerHeight;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.setSize(W(), H(), false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c0806);
scene.fog = new THREE.Fog(0x0c0806, 13, 26);
const camera = new THREE.PerspectiveCamera(33, W() / H(), 0.1, 80);
const HOME = { pos: new THREE.Vector3(0, 10.1, 9.1), target: new THREE.Vector3(0, 0, 0.32) };
camera.position.copy(HOME.pos);
function layoutCam() {
  const w = W(), h = H();
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // centre the board in the free region between the HUD columns
  const cx = center.x(), cy = center.y();
  camera.setViewOffset(w, h, w / 2 - cx, h / 2 - cy, w, h);
  camera.updateProjectionMatrix();
}
layoutCam();
addEventListener("resize", layoutCam);
new ResizeObserver(layoutCam).observe(canvas);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(HOME.target);
controls.enablePan = false;
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 7; controls.maxDistance = 14.5;
controls.minPolarAngle = 0.32; controls.maxPolarAngle = 0.98;
controls.minAzimuthAngle = -0.75; controls.maxAzimuthAngle = 0.75;
controls.rotateSpeed = 0.6;
controls.update();

scene.add(new THREE.HemisphereLight(0xaab6ff, 0x3a2414, 0.55));
const lamp = new THREE.SpotLight(0xffd3a0, 420, 40, 0.6, 0.6, 1.7);
lamp.position.set(1.8, 12, 4.2);
lamp.target.position.set(0, 0, 0.2);
lamp.castShadow = true;
lamp.shadow.mapSize.set(2048, 2048);
lamp.shadow.bias = -0.0003; lamp.shadow.normalBias = 0.01;
lamp.shadow.radius = 5;
lamp.shadow.camera.near = 5; lamp.shadow.camera.far = 22;
scene.add(lamp, lamp.target);
const rim = new THREE.DirectionalLight(0x7d8cff, 0.45); rim.position.set(-6, 5, -7); scene.add(rim);
const fill = new THREE.PointLight(0xff9a50, 6, 14, 2); fill.position.set(-4, 2.5, 4); scene.add(fill);

function cvs(w, h = w) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
function rnd(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// --- wooden table
(function table() {
  const [c, g] = cvs(1024); const r = rnd(11);
  const planks = 5, pw = 1024 / planks;
  for (let p = 0; p < planks; p++) {
    const base = [58 + r() * 14, 34 + r() * 8, 20 + r() * 6];
    g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`; g.fillRect(p * pw, 0, pw, 1024);
    for (let i = 0; i < 70; i++) {
      const x0 = p * pw + r() * pw, a = 0.6 + r() * 0.6, ph = r() * 6;
      g.strokeStyle = `rgba(${r() < 0.5 ? "20,10,4" : "110,70,40"},${0.08 + r() * 0.16})`; g.lineWidth = 0.6 + r() * 2.2;
      g.beginPath(); for (let y = 0; y <= 1024; y += 16) { const x = x0 + Math.sin(y / 90 * a + ph) * 6 + Math.sin(y / 23 + ph) * 1.5; y ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    }
    if (r() < 0.7) { const kx = p * pw + 20 + r() * (pw - 40), ky = r() * 1024; const gr = g.createRadialGradient(kx, ky, 1, kx, ky, 18); gr.addColorStop(0, "rgba(20,10,4,.6)"); gr.addColorStop(1, "rgba(20,10,4,0)"); g.fillStyle = gr; g.beginPath(); g.ellipse(kx, ky, 10, 22, 0, 0, 7); g.fill(); }
    g.fillStyle = "rgba(0,0,0,.55)"; g.fillRect(p * pw, 0, 2, 1024);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, metalness: 0.02, color: 0xc9b29c }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; scene.add(m);
})();

// --- board
const R = 3.12, SC = 3.2, BY = 0.15; // board radius, map scale, board top y
const wpos = (sys) => new THREE.Vector3(sys.x * SC, BY, sys.y * SC);
const boardGroup = new THREE.Group(); scene.add(boardGroup);
const [bc, bg] = cvs(2048);
const boardTex = new THREE.CanvasTexture(bc); boardTex.colorSpace = THREE.SRGBColorSpace; boardTex.anisotropy = 8;
{
  const edgeC = cvs(512, 32); const g = edgeC[1];
  for (let y = 0; y < 32; y++) { g.fillStyle = y % 4 < 2 ? "#2c2533" : "#3a3240"; g.fillRect(0, y, 512, 1); }
  g.fillStyle = "#c79a4e"; g.fillRect(0, 0, 512, 3);
  const et = new THREE.CanvasTexture(edgeC[0]); et.colorSpace = THREE.SRGBColorSpace; et.wrapS = THREE.RepeatWrapping; et.repeat.set(10, 1);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.02, BY - 0.002, 160, 1),
    [new THREE.MeshStandardMaterial({ map: et, roughness: 0.85 }), new THREE.MeshStandardMaterial({ color: 0x15121a, roughness: 0.9 }), new THREE.MeshStandardMaterial({ color: 0x15121a })]);
  body.position.y = (BY - 0.002) / 2; body.castShadow = true; body.receiveShadow = true; boardGroup.add(body);
  const top = new THREE.Mesh(new THREE.CircleGeometry(R, 160), new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.55, metalness: 0.05 }));
  top.rotation.x = -Math.PI / 2; top.position.y = BY; top.receiveShadow = true; boardGroup.add(top);
}
// dice tray in the core
const TRAY_R = 0.6;
{
  const felt = new THREE.Mesh(new THREE.CircleGeometry(TRAY_R, 6), new THREE.MeshStandardMaterial({ color: 0x14402f, roughness: 1 }));
  felt.rotation.x = -Math.PI / 2; felt.rotation.z = Math.PI / 6; felt.position.y = BY + 0.006; felt.receiveShadow = true; boardGroup.add(felt);
  const wallM = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.5, metalness: 0.1 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc89b52, roughness: 0.3, metalness: 0.8 });
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, len = TRAY_R * 1.08;
    const w = new THREE.Mesh(new THREE.BoxGeometry(len + 0.06, 0.1, 0.05), wallM);
    const d = TRAY_R * Math.cos(Math.PI / 6) + 0.025;
    w.position.set(Math.cos(a) * d, BY + 0.05, Math.sin(a) * d); w.rotation.y = -a + Math.PI / 2; w.castShadow = true; w.receiveShadow = true; boardGroup.add(w);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.08, 0.012, 0.062), brass);
    cap.position.copy(w.position); cap.position.y = BY + 0.106; cap.rotation.y = w.rotation.y; boardGroup.add(cap);
  }
}

function drawPath(g, name, x, y, s, color) { g.save(); g.translate(x - s / 2, y - s / 2); g.scale(s / 24, s / 24); g.fillStyle = color; const tmp = document.createElement("div"); tmp.innerHTML = `<svg>${IC[name]}</svg>`; for (const p of tmp.querySelectorAll("path")) { g.globalAlpha = +(p.getAttribute("opacity") || 1); g.fill(new Path2D(p.getAttribute("d")), p.getAttribute("fill-rule") === "evenodd" ? "evenodd" : "nonzero"); } g.restore(); }
function drawBoard() {
  const g = bg, N = 2048, C = N / 2, k = C / R; // px per world unit
  const P2 = (x, z) => [C + x * k, C + z * k];
  g.clearRect(0, 0, N, N);
  const sky = g.createRadialGradient(C, C, 100, C, C, C); sky.addColorStop(0, "#1d2040"); sky.addColorStop(0.6, "#121530"); sky.addColorStop(1, "#0a0b1c");
  g.fillStyle = sky; g.fillRect(0, 0, N, N);
  const r = rnd(5);
  const neb = ["#5a3d9a", "#2a6a8a", "#8a3a5a", "#3a6a4a", "#8a6a2a", "#4a4aa0"];
  for (let s = 0; s < 6; s++) { const a = (-60 + s * 60) * Math.PI / 180; const [x, y] = P2(Math.cos(a) * 2.1, Math.sin(a) * 2.1); const gr = g.createRadialGradient(x, y, 10, x, y, 520); gr.addColorStop(0, neb[s] + "55"); gr.addColorStop(1, neb[s] + "00"); g.fillStyle = gr; g.fillRect(0, 0, N, N); }
  for (let i = 0; i < 1400; i++) { const x = r() * N, y = r() * N, s = r(); g.fillStyle = `rgba(255,${230 + r() * 25},${200 + r() * 55},${0.25 + s * 0.6})`; g.beginPath(); g.arc(x, y, s < 0.97 ? 0.6 + s * 1.3 : 2.6, 0, 7); g.fill(); }
  // rim
  g.lineWidth = 26; g.strokeStyle = "#191427"; g.beginPath(); g.arc(C, C, C - 13, 0, 7); g.stroke();
  g.lineWidth = 3; g.strokeStyle = "#c79a4e"; g.beginPath(); g.arc(C, C, C - 28, 0, 7); g.stroke();
  g.lineWidth = 1.5; g.beginPath(); g.arc(C, C, C - 4, 0, 7); g.stroke();
  for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2; g.strokeStyle = i % 5 ? "rgba(199,154,78,.35)" : "#c79a4e"; g.lineWidth = i % 5 ? 1.5 : 3; g.beginPath(); g.moveTo(C + Math.cos(a) * (C - 26), C + Math.sin(a) * (C - 26)); g.lineTo(C + Math.cos(a) * (C - (i % 5 ? 16 : 8)), C + Math.sin(a) * (C - (i % 5 ? 16 : 8))); g.stroke(); }
  // sector wedge borders
  for (let s = 0; s < 6; s++) {
    const a = (-90 + s * 60) * Math.PI / 180;
    g.strokeStyle = "rgba(199,154,78,.5)"; g.lineWidth = 3; g.setLineDash([18, 12]);
    g.beginPath(); g.moveTo(C + Math.cos(a) * 0.86 * k, C + Math.sin(a) * 0.86 * k); g.lineTo(C + Math.cos(a) * (R - 0.12) * k, C + Math.sin(a) * (R - 0.12) * k); g.stroke(); g.setLineDash([]);
  }
  // inner ring
  g.strokeStyle = "rgba(199,154,78,.55)"; g.lineWidth = 4; g.beginPath(); g.arc(C, C, 0.8 * k, 0, 7); g.stroke();
  g.fillStyle = "#0b0d1a"; g.beginPath(); g.arc(C, C, 0.78 * k, 0, 7); g.fill();
  // lanes
  const sys = game.map.systems, done = new Set();
  for (const a of sys) for (const bId of a.adj) {
    const key = [a.id, bId].sort().join("-"); if (done.has(key)) continue; done.add(key);
    const b = game.map.byId[bId]; const [x1, y1] = P2(a.x * SC, a.y * SC), [x2, y2] = P2(b.x * SC, b.y * SC);
    const gate = a.kind === "gate" && b.kind === "gate";
    g.strokeStyle = gate ? "rgba(120,200,255,.55)" : "rgba(230,220,200,.32)"; g.lineWidth = gate ? 7 : 5;
    g.setLineDash(gate ? [] : [14, 10]); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.setLineDash([]);
  }
  // broken borders (walls)
  for (const [aId, bId] of RIFT_PAIRS) {
    const a = game.map.byId[aId], b = game.map.byId[bId]; const mx = (a.x + b.x) / 2 * SC, mz = (a.y + b.y) / 2 * SC;
    const dir = new THREE.Vector2(mx, mz).normalize();
    const [x1, y1] = P2(mx - dir.x * 0.5, mz - dir.y * 0.5), [x2, y2] = P2(mx + dir.x * 0.42, mz + dir.y * 0.42);
    g.strokeStyle = "#0a0a12"; g.lineWidth = 30; g.lineCap = "round"; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    g.strokeStyle = "#c79a4e"; g.lineWidth = 6; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.lineCap = "butt";
  }
  // systems
  for (const s of sys) {
    const [x, y] = P2(s.x * SC, s.y * SC);
    if (s.kind === "gate") {
      const rr = 0.27 * k;
      const gr = g.createRadialGradient(x, y, 4, x, y, rr * 1.5); gr.addColorStop(0, "rgba(120,210,255,.65)"); gr.addColorStop(0.5, "rgba(60,120,200,.25)"); gr.addColorStop(1, "rgba(60,120,200,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr * 1.5, 0, 7); g.fill();
      g.fillStyle = "#101a30"; g.strokeStyle = "#8fd6ff"; g.lineWidth = 6;
      g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); g.stroke();
      g.lineWidth = 3; g.strokeStyle = "rgba(143,214,255,.6)"; g.beginPath(); g.arc(x, y, rr * 0.62, 0, 7); g.stroke();
      g.beginPath(); g.arc(x, y, rr * 0.32, 0, 7); g.stroke();
      g.fillStyle = "rgba(220,240,255,.85)"; g.font = "700 30px Inter, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      const ang = Math.atan2(s.y, s.x); g.fillText(["I", "II", "III", "IV", "V", "VI"][s.sector - 1], x - Math.cos(ang) * rr * 1.75, y - Math.sin(ang) * rr * 1.75);
    } else {
      const col = V.RES_INFO[s.type].color, rr = 0.3 * k;
      g.fillStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.arc(x + 6, y + 8, rr * 1.05, 0, 7); g.fill();
      const pg = g.createRadialGradient(x - rr * 0.35, y - rr * 0.4, rr * 0.1, x, y, rr); pg.addColorStop(0, "#fff7e8"); pg.addColorStop(0.25, col); pg.addColorStop(1, "#140d10");
      g.fillStyle = pg; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
      g.strokeStyle = "rgba(255,240,210,.8)"; g.lineWidth = 4; g.beginPath(); g.arc(x, y, rr, 0, 7); g.stroke();
      g.save(); g.translate(x, y); g.rotate(-0.4); g.strokeStyle = "rgba(255,240,210,.35)"; g.lineWidth = 4; g.beginPath(); g.ellipse(0, 0, rr * 1.35, rr * 0.38, 0, 0, 7); g.stroke(); g.restore();
      drawPath(g, s.type, x, y, rr * 0.95, "rgba(255,255,255,.92)");
      // slots on the outer side
      const u = new THREE.Vector2(s.x, s.y).normalize(), t = new THREE.Vector2(-u.y, u.x);
      for (let i = 0; i < s.slots; i++) { const off = s.slots === 2 ? (i ? 0.13 : -0.13) : 0; const sx = s.x * SC + u.x * 0.42 + t.x * off, sz = s.y * SC + u.y * 0.42 + t.y * off; const [px, py] = P2(sx, sz); g.save(); g.translate(px, py); g.rotate(Math.atan2(u.y, u.x)); g.fillStyle = "rgba(10,8,20,.7)"; g.strokeStyle = "#e3c58a"; g.lineWidth = 3; g.beginPath(); g.roundRect(-0.075 * k, -0.075 * k, 0.15 * k, 0.15 * k, 10); g.fill(); g.stroke(); g.restore(); }
      // label
      g.font = "700 28px Inter, sans-serif"; g.fillStyle = "rgba(255,240,210,.85)"; g.textAlign = "center"; g.textBaseline = "middle";
      const lx = x - u.x * rr * 1.45 + t.x * rr * 0.9, ly = y - u.y * rr * 1.45 + t.y * rr * 0.9;
      g.fillStyle = "rgba(10,8,20,.6)"; g.beginPath(); g.roundRect(lx - 24, ly - 17, 48, 34, 8); g.fill();
      g.fillStyle = "rgba(255,240,210,.9)"; g.fillText(s.id.toUpperCase(), lx, ly + 1);
    }
  }
  g.font = "700 34px Fraunces, Georgia, serif"; g.fillStyle = "rgba(199,154,78,.8)"; g.textAlign = "center";
  boardTex.needsUpdate = true;
}

// --- sector covers (out of play)
const covers = [];
const coverTex = (() => { const [c, g] = cvs(256); g.fillStyle = "#3a3026"; g.fillRect(0, 0, 256, 256); for (let i = -256; i < 512; i += 24) { g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 10; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 256, 256); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.2, 1.2); return t; })();
function makeCovers(animate) {
  covers.splice(0).forEach((m) => scene.remove(m));
  for (const sec of game.map.sectors) {
    if (!sec.out) continue;
    const a0 = (sec.angle - 30) * Math.PI / 180, a1 = (sec.angle + 30) * Math.PI / 180, r0 = 0.86, r1 = R - 0.05;
    const sh = new THREE.Shape(); sh.absarc(0, 0, r1, a0, a1, false); sh.absarc(0, 0, r0, a1, a0, true);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 40 });
    geo.rotateX(Math.PI / 2);
    const [lc, lg] = cvs(512, 128); lg.fillStyle = "rgba(0,0,0,0)"; lg.clearRect(0, 0, 512, 128); lg.font = "700 46px Fraunces, Georgia, serif"; lg.fillStyle = "#e3c58a"; lg.textAlign = "center"; lg.textBaseline = "middle"; lg.fillText("OUT OF PLAY", 256, 52); lg.font = "600 24px Inter, sans-serif"; lg.fillStyle = "rgba(227,197,138,.7)"; lg.fillText(`Sector ${["I", "II", "III", "IV", "V", "VI"][sec.id - 1]} · fewer than 4 players`, 256, 98);
    const lt = new THREE.CanvasTexture(lc); lt.colorSpace = THREE.SRGBColorSpace;
    const grp = new THREE.Group();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.95, color: 0xb8a58c }));
    m.castShadow = true; m.receiveShadow = true; grp.add(m);
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.375), new THREE.MeshBasicMaterial({ map: lt, transparent: true }));
    const am = sec.angle * Math.PI / 180; lab.rotation.x = -Math.PI / 2; lab.rotation.z = -am - Math.PI / 2; lab.position.set(Math.cos(am) * 2.0, 0.07, Math.sin(am) * 2.0);
    grp.add(lab);
    grp.position.y = BY + 0.068 - 0.05; // extrude goes downward after rotate: top sits at y
    grp.position.y = BY + 0.002 + 0.05;
    scene.add(grp); covers.push(grp);
    if (animate) { grp.position.y += 2.5; grp.rotation.z = 0.2; const y0 = grp.position.y; tween(700, (e) => { grp.position.y = y0 + (BY + 0.052 - y0) * e; grp.rotation.z = 0.2 * (1 - e); }, easeOutBounce); }
  }
}

/* ================= tweens ================= */
const tweens = [];
const now = () => performance.now();
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
function easeOutBounce(x) { const n1 = 7.5625, d1 = 2.75; if (x < 1 / d1) return n1 * x * x; if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75; if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375; return n1 * (x -= 2.625 / d1) * x + 0.984375; }
function tween(dur, fn, ease = easeInOut, delay = 0) { return new Promise((res) => tweens.push({ t0: now() + delay, dur, fn, ease, res })); }
const tasks = new Set(); // per-frame callbacks (dt) returning false to stop

/* ================= pieces ================= */
const shipGeo = {
  hull: new THREE.CylinderGeometry(0.012, 0.045, 0.2, 10).rotateZ(-Math.PI / 2),
  wing: new THREE.BoxGeometry(0.075, 0.012, 0.19),
  fin: new THREE.BoxGeometry(0.07, 0.05, 0.01),
  pod: new THREE.SphereGeometry(0.024, 12, 8),
  eng: new THREE.SphereGeometry(0.02, 8, 6),
  pole: new THREE.CylinderGeometry(0.006, 0.006, 0.05, 6),
  base: new THREE.CylinderGeometry(0.05, 0.056, 0.016, 18),
};
const matCache = {};
function mats(pid) {
  if (matCache[pid]) return matCache[pid];
  const c = new THREE.Color(pc(pid));
  const dc = c.clone().lerp(new THREE.Color(0x3a3a3a), 0.45);
  return (matCache[pid] = {
    fresh: new THREE.MeshStandardMaterial({ color: c, roughness: 0.32, metalness: 0.05 }),
    dmg: new THREE.MeshStandardMaterial({ color: dc, roughness: 0.7, metalness: 0.05 }),
    dark: new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.45), roughness: 0.5 }),
    light: new THREE.MeshStandardMaterial({ color: c.clone().lerp(new THREE.Color(0xffffff), 0.35), roughness: 0.35 }),
    eng: new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x6fd8ff, emissiveIntensity: 2.2 }),
  });
}
const podMat = new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.1, metalness: 0.6 });
const clearMat = new THREE.MeshStandardMaterial({ color: 0xdde8ff, roughness: 0.1, transparent: true, opacity: 0.45 });
function makeShip(pid, damaged) {
  const m = mats(pid);
  const g = new THREE.Group(); const pivot = new THREE.Group(); g.add(pivot);
  const body = new THREE.Group(); body.position.y = 0.075; pivot.add(body);
  const hull = new THREE.Mesh(shipGeo.hull, m.fresh); body.add(hull);
  const wing = new THREE.Mesh(shipGeo.wing, m.fresh); wing.position.x = -0.035; body.add(wing);
  const fin = new THREE.Mesh(shipGeo.fin, m.fresh); fin.position.set(-0.06, 0.03, 0); body.add(fin);
  const pod = new THREE.Mesh(shipGeo.pod, podMat); pod.position.set(0.025, 0.018, 0); pod.scale.set(1.4, 0.7, 0.8); body.add(pod);
  const eng = new THREE.Mesh(shipGeo.eng, m.eng); eng.position.x = -0.1; body.add(eng);
  const pole = new THREE.Mesh(shipGeo.pole, clearMat); pole.position.y = 0.04; pivot.add(pole);
  const base = new THREE.Mesh(shipGeo.base, m.dark); base.position.y = 0.008; pivot.add(base);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData = { pivot, colored: [hull, wing, fin], eng, pid };
  g.scale.setScalar(1.25);
  setShipDamaged(g, damaged, 1);
  return g;
}
function setShipDamaged(g, d, k) { // k: 0..1 progress toward d
  const { pivot, colored, eng, pid } = g.userData; const m = mats(pid);
  const tip = d ? k : 1 - k;
  pivot.rotation.x = tip * 1.5;
  pivot.position.y = Math.sin(tip * Math.PI / 2) * 0.05 + Math.sin(tip * Math.PI) * 0.06;
  const dm = tip > 0.5; colored.forEach((o) => (o.material = dm ? m.dmg : m.fresh)); eng.visible = !dm;
}
const cityGeo = { base: new THREE.CylinderGeometry(0.13, 0.14, 0.07, 8), t1: new RoundedBoxGeometry(0.06, 0.06, 0.06, 2, 0.01), t2: new RoundedBoxGeometry(0.05, 0.085, 0.05, 2, 0.01), under: new THREE.CylinderGeometry(0.128, 0.128, 0.006, 8) };
const portGeo = { base: new THREE.CylinderGeometry(0.13, 0.14, 0.07, 6), ring: new THREE.TorusGeometry(0.075, 0.016, 8, 24).rotateX(Math.PI / 2), mast: new THREE.CylinderGeometry(0.008, 0.012, 0.1, 6), under: new THREE.CylinderGeometry(0.128, 0.128, 0.006, 6) };
const rubbleTex = (() => { const [c, g] = cvs(128); g.fillStyle = "#3b3a3f"; g.fillRect(0, 0, 128, 128); const r = rnd(3); g.strokeStyle = "#16161a"; g.lineWidth = 3; for (let i = 0; i < 6; i++) { g.beginPath(); let x = 64, y = 64; g.moveTo(x, y); for (let j = 0; j < 5; j++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); } g.fillStyle = "#d0483b"; g.beginPath(); g.arc(64, 64, 10, 0, 7); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const rubbleMat = new THREE.MeshStandardMaterial({ map: rubbleTex, roughness: 0.9 });
function makeBuilding(owner, kind, damaged) {
  const m = mats(owner); const g = new THREE.Group(); const pivot = new THREE.Group(); g.add(pivot);
  if (kind === "city") {
    const b = new THREE.Mesh(cityGeo.base, m.fresh); b.position.y = 0.035; pivot.add(b);
    [[-0.045, 0.025, cityGeo.t1, 0.1], [0.03, -0.02, cityGeo.t2, 0.112], [0.045, 0.05, cityGeo.t1, 0.1]].forEach(([x, z, geo, y]) => { const t = new THREE.Mesh(geo, m.light); t.position.set(x, y, z); pivot.add(t); });
    const u = new THREE.Mesh(cityGeo.under, rubbleMat); u.position.y = -0.002; u.rotation.x = Math.PI; pivot.add(u);
  } else {
    const b = new THREE.Mesh(portGeo.base, m.fresh); b.position.y = 0.035; pivot.add(b);
    const ring = new THREE.Mesh(portGeo.ring, m.light); ring.position.y = 0.075; pivot.add(ring);
    const mast = new THREE.Mesh(portGeo.mast, m.light); mast.position.set(0, 0.11, 0); pivot.add(mast);
    const u = new THREE.Mesh(portGeo.under, rubbleMat); u.position.y = -0.002; pivot.add(u);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  g.userData = { pivot }; g.scale.setScalar(1.15);
  setBldFlip(g, damaged, 1);
  return g;
}
function setBldFlip(g, d, k) { const f = d ? k : 1 - k; const p = g.userData.pivot; p.rotation.x = f * Math.PI; p.position.y = f * (kindH(g)) + Math.sin(f * Math.PI) * 0.22; }
const kindH = () => 0.13;
// count badge sprite
function badgeTex(pid, n, d) {
  const [c, g] = cvs(96); g.beginPath(); g.arc(48, 48, 40, 0, 7); g.fillStyle = d ? "#2a2426" : "#14110e"; g.fill(); g.lineWidth = 9; g.strokeStyle = pc(pid); g.stroke();
  g.fillStyle = d ? "#c9b9a6" : "#fff"; g.font = "800 46px Inter, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), 48, 51);
  if (d) { g.strokeStyle = "#d0483b"; g.lineWidth = 5; g.beginPath(); g.moveTo(22, 76); g.lineTo(74, 20); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeBadge(pid, n, d) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex(pid, n, d), depthTest: false })); s.scale.setScalar(0.17); s.renderOrder = 10; return s; }
const ringGeo = { planet: new THREE.RingGeometry(0.31, 0.37, 48).rotateX(-Math.PI / 2), gate: new THREE.RingGeometry(0.27, 0.32, 6, 1, Math.PI / 6).rotateX(-Math.PI / 2) };
function makeRing(sys, pid) { const m = new THREE.Mesh(ringGeo[sys.kind], new THREE.MeshBasicMaterial({ color: pc(pid), transparent: true, opacity: 0.9, depthWrite: false })); return m; }

// highlight + hit discs
const hitDiscs = [], hlMeshes = {};
const hitGeo = new THREE.CircleGeometry(0.42, 24).rotateX(-Math.PI / 2);
const hlGeo = new THREE.RingGeometry(0.4, 0.47, 48).rotateX(-Math.PI / 2);
const hlFill = new THREE.CircleGeometry(0.4, 40).rotateX(-Math.PI / 2);
function buildHits() {
  hitDiscs.splice(0).forEach((m) => scene.remove(m));
  Object.values(hlMeshes).forEach((m) => scene.remove(m));
  for (const s of game.map.systems) {
    const p = wpos(s);
    const d = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })); d.position.copy(p).y += 0.01; d.userData.sys = s.id; scene.add(d); hitDiscs.push(d);
    const hg = new THREE.Group(); hg.position.copy(p).y += 0.008; hg.visible = false;
    hg.add(new THREE.Mesh(hlGeo, new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending })));
    hg.add(new THREE.Mesh(hlFill, new THREE.MeshBasicMaterial({ color: 0xffc35a, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending })));
    scene.add(hg); hlMeshes[s.id] = hg;
  }
}
let hlSet = new Set(), hlKind = "gold";
function setHighlights(ids, kind = "gold") {
  hlSet = new Set(ids || []); hlKind = kind;
  for (const [id, g] of Object.entries(hlMeshes)) { g.visible = hlSet.has(id); const col = kind === "red" ? 0xff6a5a : kind === "src" ? 0x8fd6ff : 0xffd27a; g.children[0].material.color.set(col); g.children[1].material.color.set(col); }
}

// layout helpers
function frame(sys) { const c = wpos(sys); const u = new THREE.Vector3(c.x, 0, c.z).normalize(); const t = new THREE.Vector3(-u.z, 0, u.x); return { c, u, t }; }
const SPOTS = {
  planet: [[-0.11, -0.12], [0.11, -0.12], [-0.26, 0.04], [0.26, 0.04], [0, -0.3], [-0.24, -0.27], [0.24, -0.27], [0, 0.08]],
  gate: [[-0.12, -0.02], [0.12, -0.02], [0, 0.2], [0, -0.22], [-0.24, 0.15], [0.24, 0.15], [-0.24, -0.18], [0.24, -0.18]],
};
const CLUSTER = [[0, 0], [0.075, 0.06], [-0.075, 0.06]];
function spotPos(sys, si, i) { const { c, u, t } = frame(sys); const [a, b] = SPOTS[sys.kind][si % 8]; const [ca, cb] = CLUSTER[i]; return c.clone().addScaledVector(t, a + ca).addScaledVector(u, b + cb); }
function slotPos(sys, bi) { const { c, u, t } = frame(sys); const off = (sys.slots || 1) === 2 ? (bi ? 0.13 : -0.13) : 0; return c.clone().addScaledVector(u, 0.42).addScaledVector(t, off); }
function heading(sys, i) { const { t } = frame(sys); return Math.atan2(-t.z, t.x) + (i - 1) * 0.25; }

function desired() {
  const st = S(), out = new Map();
  for (const sys of game.map.systems) {
    const pcs = st.pieces[sys.id]; if (!pcs || !game.inPlay(sys.id)) continue; // covered sectors hide their pieces
    const stacks = [];
    for (const [pid, e] of Object.entries(pcs.ships)) { if (e.fresh > 0) stacks.push({ pid: +pid, d: 0, n: e.fresh }); if (e.damaged > 0) stacks.push({ pid: +pid, d: 1, n: e.damaged }); }
    stacks.sort((a, b) => a.pid - b.pid || a.d - b.d);
    stacks.forEach((s, si) => {
      const vis = Math.min(s.n, 3);
      for (let i = 0; i < vis; i++) out.set(`s|${sys.id}|${s.pid}|${s.d}|${i}`, { type: "ship", sys: sys.id, pid: s.pid, d: s.d, i, pos: spotPos(sys, si, i), rot: heading(sys, i) });
      if (s.n > 1) { const p = spotPos(sys, si, 0); p.y += 0.36; out.set(`c|${sys.id}|${s.pid}|${s.d}`, { type: "count", sys: sys.id, pid: s.pid, d: s.d, n: s.n, pos: p }); }
    });
    pcs.buildings.forEach((b, bi) => out.set(`b|${sys.id}|${bi}`, { type: "bld", sys: sys.id, owner: b.owner, kind: b.kind, damaged: b.damaged, pos: slotPos(sys, bi), rot: Math.atan2(-frame(sys).u.z, frame(sys).u.x) }));
    const ctl = game.controller(sys.id); if (ctl != null) { const p = wpos(sys); p.y += 0.004; out.set(`r|${sys.id}`, { type: "ring", sys: sys.id, pid: ctl, pos: p }); }
  }
  return out;
}
const meshes = new Map();
let hidden = new Map(); // stackKey -> meshes hidden until ghost arrival
function createFor(w) {
  let o;
  if (w.type === "ship") { o = makeShip(w.pid, w.d); o.rotation.y = w.rot; }
  else if (w.type === "bld") { o = makeBuilding(w.owner, w.kind, w.damaged); o.rotation.y = w.rot; }
  else if (w.type === "count") o = makeBadge(w.pid, w.n, w.d);
  else o = makeRing(game.map.byId[w.sys], w.pid);
  o.position.copy(w.pos); o.traverse((c) => (c.userData.sys = w.sys));
  scene.add(o); return { ...w, obj: o };
}
function dropIn(o, delay = 0, h = 1.4) { const y = o.position.y; o.position.y = y + h; o.visible = false; return tween(560, (e) => { o.visible = true; o.position.y = y + h * (1 - e); }, easeOutBounce, delay); }
function removeObj(m, how) {
  const o = m.obj;
  if (how === "instant") return scene.remove(o);
  if (how === "boom") { explode(o.position.clone(), m.pid ?? m.owner); return tween(260, (e) => o.scale.setScalar((1 - e) * 1.3 + 0.001), easeOut).then(() => scene.remove(o)); }
  const s0 = o.scale.x; tween(280, (e) => { o.scale.setScalar(s0 * (1 - e) + 0.001); }, easeInOut).then(() => scene.remove(o));
}
function pathPoints(fromId, toId) {
  const prev = { [fromId]: null }, q = [fromId];
  while (q.length) { const c = q.shift(); if (c === toId) break; for (const n of game.map.byId[c].adj) if (!(n in prev)) { prev[n] = c; q.push(n); } }
  const ids = []; let c = toId; if (!(c in prev)) return [fromId, toId]; while (c != null) { ids.unshift(c); c = prev[c]; } return ids;
}
function travel(o, fromPos, toPos, via, delay = 0, rot) {
  const h = 0.55;
  const pts = [fromPos.clone(), fromPos.clone().setY(fromPos.y + h)];
  via.forEach((v) => pts.push(v.clone().setY(BY + h)));
  pts.push(toPos.clone().setY(toPos.y + h), toPos.clone());
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.3);
  const dur = 650 + via.length * 260;
  const look = new THREE.Vector3();
  return tween(dur, (e) => { curve.getPointAt(e, o.position); if (e < 0.97) { curve.getTangentAt(Math.min(0.99, e + 0.01), look); o.rotation.y = Math.atan2(-look.z, look.x); } }, easeInOut, delay)
    .then(() => { if (rot != null) o.rotation.y = rot; const y = o.position.y; return tween(260, (e) => (o.position.y = y + Math.sin(e * Math.PI) * 0.07 * (1 - e)), easeOut); });
}
function sync(opt = {}) {
  const want = desired();
  const removed = [];
  for (const [k, m] of meshes) if (!want.has(k)) { removed.push(m); meshes.delete(k); }
  const pool = removed.filter((m) => m.type === "ship");
  const others = removed.filter((m) => m.type !== "ship");
  let stagger = 0;
  for (const [k, w] of want) {
    let m = meshes.get(k);
    if (m) { // existing: update
      if (w.type === "bld" && (m.owner !== w.owner || m.kind !== w.kind)) { removeObj(m, opt.battleSys === m.sys ? "boom" : "fade"); m = null; meshes.delete(k); }
      else {
        if (w.type === "count" && m.n !== w.n) { m.obj.material.map.dispose(); m.obj.material.map = badgeTex(w.pid, w.n, w.d); m.obj.material.needsUpdate = true; pulse(m.obj); }
        if (w.type === "ring" && m.pid !== w.pid) m.obj.material.color.set(pc(w.pid));
        if (w.type === "bld" && m.damaged !== w.damaged) { const o = m.obj, d = w.damaged; tween(700, (e) => setBldFlip(o, d, e), easeInOut); }
        if (!m.obj.position.equals(w.pos) && !m.moving) { const o = m.obj, a = o.position.clone(), b = w.pos.clone(); tween(380, (e) => o.position.lerpVectors(a, b, e)); }
        Object.assign(m, w, { obj: m.obj }); continue;
      }
    }
    if (w.type === "ship") {
      let idx = pool.findIndex((p) => p.sys === w.sys && p.pid === w.pid && p.d !== w.d);
      if (idx < 0 && !opt.instant && !opt.move) idx = pool.findIndex((p) => p.pid === w.pid && p.sys !== w.sys && p.d === w.d);
      if (idx >= 0) {
        const p = pool.splice(idx, 1)[0], o = p.obj; const nm = { ...w, obj: o }; meshes.set(k, nm); o.traverse((c) => (c.userData.sys = w.sys));
        if (p.sys === w.sys) { const d = w.d, a = o.position.clone(), b = w.pos.clone(); tween(650, (e) => { setShipDamaged(o, d, e); o.position.lerpVectors(a, b, e); }, easeOutBack); if (!d) sparkle(b); }
        else { nm.moving = true; const via = pathPoints(p.sys, w.sys).slice(1, -1).map((id) => wpos(game.map.byId[id])); travel(o, o.position.clone(), w.pos.clone(), via, 0, w.rot).then(() => (nm.moving = false)); }
        continue;
      }
    }
    const nm = createFor(w); meshes.set(k, nm);
    const sk = `${w.sys}|${w.pid}|${w.d}`;
    if (opt.instant) continue;
    if (opt.hide && w.type !== "ring" && opt.hide.has(sk)) { nm.obj.visible = false; (hidden.get(sk) || hidden.set(sk, []).get(sk)).push(nm.obj); continue; }
    if (w.type === "ring") { const o = nm.obj; o.scale.setScalar(0.01); tween(500, (e) => o.scale.setScalar(0.01 + e), easeOutBack); }
    else if (w.type === "count") { pulse(nm.obj); }
    else { dropIn(nm.obj, opt.stagger ? (stagger++) * 18 : 0, w.type === "bld" ? 1.0 : 1.3); }
  }
  pool.forEach((m) => removeObj(m, opt.move && m.sys === opt.move.from && m.pid === opt.move.pid ? "instant" : opt.battleSys === m.sys ? "boom" : "fade"));
  others.forEach((m) => removeObj(m, opt.battleSys === m.sys && m.type === "bld" ? "boom" : m.type === "ship" ? "fade" : "fade"));
  if (opt.battleSys) {}
}
function pulse(o) { const s = o.scale.x || 0.17; const base = o.isSprite ? 0.17 : s; tween(380, (e) => o.scale.setScalar(base * (1 + Math.sin(e * Math.PI) * 0.45)), easeOut); }
function clearAll() { for (const m of meshes.values()) scene.remove(m.obj); meshes.clear(); hidden.clear(); }

// particles
const partGeo = new THREE.BoxGeometry(0.03, 0.03, 0.03);
function explode(p, pid) {
  const parts = [];
  const flash = new THREE.PointLight(0xffa040, 8, 2.5, 2); flash.position.copy(p).y += 0.2; scene.add(flash);
  for (let i = 0; i < 22; i++) {
    const m = new THREE.Mesh(partGeo, new THREE.MeshStandardMaterial({ color: i % 3 ? 0xffa040 : pc(pid), emissive: i % 3 ? 0xff6a10 : 0x000000, emissiveIntensity: 2, transparent: true }));
    m.position.copy(p).y += 0.08; const a = Math.random() * 6.28, v = 0.6 + Math.random() * 1.2;
    m.userData.v = new THREE.Vector3(Math.cos(a) * v, 1 + Math.random() * 1.8, Math.sin(a) * v); scene.add(m); parts.push(m);
  }
  let t = 0;
  tasks.add(function f(dt) { t += dt; flash.intensity = Math.max(0, 8 - t * 20); for (const m of parts) { m.userData.v.y -= 5 * dt; m.position.addScaledVector(m.userData.v, dt); if (m.position.y < BY + 0.02) { m.position.y = BY + 0.02; m.userData.v.multiplyScalar(0.4); } m.rotation.x += dt * 8; m.material.opacity = Math.max(0, 1 - t / 1.1); } if (t > 1.1) { parts.forEach((m) => scene.remove(m)); scene.remove(flash); return false; } });
}
function sparkle(p) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.08, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9fffd0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.position.copy(p).y = BY + 0.02; scene.add(ring);
  tween(700, (e) => { ring.scale.setScalar(1 + e * 5); ring.material.opacity = 1 - e; }, easeOut).then(() => scene.remove(ring));
}
function burstAt(sysId, color = 0xffd27a) {
  const p = wpos(game.map.byId[sysId]);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.36, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.position.copy(p).y += 0.02; scene.add(ring);
  tween(800, (e) => { ring.scale.setScalar(1 + e * 1.4); ring.material.opacity = 1 - e; }, easeOut).then(() => scene.remove(ring));
}

// decorative card decks on the table (thin boxes)
function cardBackTex() { const [c, g] = cvs(256, 360); const gr = g.createRadialGradient(128, 180, 10, 128, 180, 220); gr.addColorStop(0, "#4a3b70"); gr.addColorStop(1, "#1a1430"); g.fillStyle = gr; g.fillRect(0, 0, 256, 360); g.strokeStyle = "#e3b766"; g.lineWidth = 6; g.strokeRect(14, 14, 228, 332); g.beginPath(); g.arc(128, 180, 60, 0, 7); g.stroke(); g.font = "700 30px Fraunces, Georgia, serif"; g.fillStyle = "#e3b766"; g.textAlign = "center"; g.fillText("VOIDWAKE", 128, 300); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
{
  const back = new THREE.MeshStandardMaterial({ map: cardBackTex(), roughness: 0.5 }); const edge = new THREE.MeshStandardMaterial({ color: 0xe9e0cc, roughness: 0.8 });
  [[-3.9, -1.6, 0.25, 22], [-3.75, -0.2, -0.15, 14], [3.9, -1.5, -0.2, 18]].forEach(([x, z, r, n]) => {
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.008, 0.88), [edge, edge, back, edge, edge, edge]); m.position.set(x + (Math.random() - 0.5) * 0.015, 0.004 + i * 0.009, z + (Math.random() - 0.5) * 0.015); m.rotation.y = r + (Math.random() - 0.5) * 0.03; m.castShadow = true; m.receiveShadow = true; scene.add(m); }
  });
  // a little pile of resource tokens
  const r = rnd(9);
  for (let i = 0; i < 26; i++) { const res = V.RES[i % 5]; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.035, 16), new THREE.MeshStandardMaterial({ color: V.RES_INFO[res].color, roughness: 0.4 })); const a = r() * 6.28, d = r() * 0.4; m.position.set(4.0 + Math.cos(a) * d, 0.02 + (i > 18 ? 0.035 : 0), 0.6 + Math.sin(a) * d); m.rotation.set((r() - 0.5) * 0.2, 0, (r() - 0.5) * 0.2); m.castShadow = true; scene.add(m); }
}

/* ================= dice ================= */
const DIE_S = 0.15;
const dieFaceTex = {};
function faceTex(type, k) {
  const key = type + k; if (dieFaceTex[key]) return dieFaceTex[key];
  const [c, g] = cvs(128); const bgc = { skirmish: "#ebe1ca", assault: "#a8262b", raid: "#2b2b31" }[type], fg = { skirmish: "#8e1f1f", assault: "#fff1d6", raid: "#f0c36a" }[type];
  g.fillStyle = bgc; g.fillRect(0, 0, 128, 128); g.strokeStyle = "rgba(0,0,0,.18)"; g.lineWidth = 6; g.strokeRect(3, 3, 122, 122);
  const face = V.DICE[type][k];
  if (!face.length) { g.fillStyle = fg; g.globalAlpha = 0.25; g.beginPath(); g.arc(64, 64, 8, 0, 7); g.fill(); g.globalAlpha = 1; }
  const n = face.length, sz = n === 1 ? 80 : n === 2 ? 54 : 42;
  const pos = n === 1 ? [[64, 64]] : n === 2 ? [[40, 42], [88, 86]] : [[36, 38], [92, 38], [64, 92]];
  face.forEach((sym, i) => drawPath(g, sym, pos[i][0], pos[i][1], sz, sym === "self" ? (type === "skirmish" ? "#c26a10" : "#ffb35a") : fg));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (dieFaceTex[key] = t);
}
const dieGeo = new RoundedBoxGeometry(DIE_S, DIE_S, DIE_S, 3, 0.022);
const FACE_N = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1)];
let diceMeshes = [];
function clearDice() { diceMeshes.forEach((d) => scene.remove(d)); diceMeshes = []; }
function rollDice(roll) {
  clearDice();
  const UP = new THREE.Vector3(0, 1, 0), floor = BY + 0.006 + DIE_S / 2, wall = TRAY_R * 0.8 - DIE_S * 0.6;
  const dice = roll.map((r, i) => {
    const mats6 = [0, 1, 2, 3, 4, 5].map((k) => new THREE.MeshStandardMaterial({ map: faceTex(r.type, k), roughness: 0.35 }));
    const m = new THREE.Mesh(dieGeo, mats6); m.castShadow = true; m.receiveShadow = true; scene.add(m); diceMeshes.push(m);
    const a = Math.random() * 6.28;
    m.position.set(Math.cos(a) * 1.6, BY + 1.3 + Math.random() * 0.4, Math.sin(a) * 1.6 + 0.6);
    m.quaternion.setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
    const toward = new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4).sub(m.position).setY(0).normalize();
    const face = r.face;
    return { m, v: toward.multiplyScalar(2.6 + Math.random()).setY(0.5), w: new THREE.Vector3(Math.random() * 18 - 9, Math.random() * 18 - 9, Math.random() * 18 - 9), face: face < 0 ? 2 : face, t: -i * 0.08 };
  });
  return new Promise((res) => {
    let T = 0; const SETTLE = 1.05, END = 1.55;
    const step = (dt) => {
      T += dt;
      for (const d of dice) {
        d.t += dt; if (d.t < 0) continue;
        if (T < SETTLE) {
          d.v.y -= 9 * dt; d.m.position.addScaledVector(d.v, dt);
          if (d.m.position.y < floor) { d.m.position.y = floor; d.v.y = Math.abs(d.v.y) * 0.42; d.v.x *= 0.72; d.v.z *= 0.72; d.w.multiplyScalar(0.7); }
          const hr = Math.hypot(d.m.position.x, d.m.position.z);
          if (hr > wall && d.m.position.y < floor + 0.6) { const n = new THREE.Vector3(d.m.position.x, 0, d.m.position.z).normalize(); const vn = d.v.dot(n); if (vn > 0) d.v.addScaledVector(n, -1.7 * vn); d.m.position.x = n.x * wall; d.m.position.z = n.z * wall; d.w.multiplyScalar(0.8); }
          const ang = d.w.length() * dt; if (ang > 0) { const q = new THREE.Quaternion().setFromAxisAngle(d.w.clone().normalize(), ang); d.m.quaternion.premultiply(q); }
        } else {
          if (!d.q0) { d.q0 = d.m.quaternion.clone(); d.p0 = d.m.position.clone(); const yaw = new THREE.Euler().setFromQuaternion(d.q0, "YXZ").y; d.qt = new THREE.Quaternion().setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromUnitVectors(FACE_N[d.face], UP)); const hr = Math.hypot(d.p0.x, d.p0.z); d.pt = d.p0.clone().setY(floor); if (hr > wall) d.pt.multiplyScalar(wall / hr).setY(floor); }
          const k = easeOut(Math.min(1, (T - SETTLE) / (END - SETTLE)));
          d.m.quaternion.slerpQuaternions(d.q0, d.qt, k); d.m.position.lerpVectors(d.p0, d.pt, k); d.m.position.y = floor + Math.sin(k * Math.PI) * 0.05;
        }
      }
      // keep dice apart
      for (let i = 0; i < dice.length; i++) for (let j = i + 1; j < dice.length; j++) { const a = dice[i].m.position, b = dice[j].m.position; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), min = DIE_S * 1.25; if (d < min && d > 1e-4 && Math.abs(a.y - b.y) < DIE_S) { const push = (min - d) / 2; a.x -= dx / d * push; a.z -= dz / d * push; b.x += dx / d * push; b.z += dz / d * push; } }
    };
    tasks.add((dt) => { dt = Math.min(dt, 0.35); const n = Math.ceil(dt / (1 / 120)); for (let i = 0; i < n; i++) step(dt / n); if (T >= END + 0.05) { res(); return false; } });
  });
}
function camTo(pos, target, dur = 700) {
  const p0 = camera.position.clone(), t0 = controls.target.clone();
  controls.enabled = false;
  return tween(dur, (e) => { camera.position.lerpVectors(p0, pos, e); controls.target.lerpVectors(t0, target, e); }, easeInOut).then(() => { controls.enabled = true; });
}
let camSaved = null;
function zoomTray(on) {
  if (on) { camSaved = { p: camera.position.clone(), t: controls.target.clone() }; const dir = camera.position.clone().sub(controls.target).normalize(); const tgt = new THREE.Vector3(0, BY, 0.0); return camTo(tgt.clone().addScaledVector(dir, 4.6), tgt, 650); }
  const s = camSaved || { p: HOME.pos, t: HOME.target }; camSaved = null; return camTo(s.p, s.t, 750);
}

/* ================= render loop ================= */
let last = now();
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
function loop() {
  const t = now(), dt = (t - last) / 1000; last = t;
  for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; let k = (t - w.t0) / w.dur; if (k < 0) continue; if (k > 1) k = 1; w.fn(w.ease(k), k); if (k >= 1) { tweens.splice(i, 1); w.res(); } }
  for (const f of [...tasks]) if (f(dt) === false) tasks.delete(f);
  const ph = (Math.sin(t / 260) + 1) / 2;
  for (const id of hlSet) { const g = hlMeshes[id]; if (!g) continue; g.children[0].material.opacity = 0.55 + ph * 0.45; g.children[1].material.opacity = 0.1 + ph * 0.16; g.scale.setScalar(1 + ph * 0.05); }
  if (controls.enabled) controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
function toScreen(v) { const p = v.clone().project(camera); return { x: (p.x + 1) / 2 * W(), y: (1 - p.y) / 2 * H() }; }
function sysScreen(id) { return toScreen(wpos(game.map.byId[id]).setY(BY + 0.1)); }
// picking
let downAt = null, hoverSys = null;
function pick(e) {
  mouse.set(e.clientX / W() * 2 - 1, -(e.clientY / H()) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const hits = ray.intersectObjects(hitDiscs, false);
  return hits.length ? hits[0].object.userData.sys : null;
}
canvas.addEventListener("pointerdown", (e) => (downAt = [e.clientX, e.clientY]));
canvas.addEventListener("pointermove", (e) => {
  const s = pick(e); hoverSys = s; canvas.style.cursor = s && hlSet.has(s) ? "pointer" : s ? "help" : "grab";
  hooks.onHover?.(s, e);
});
canvas.addEventListener("pointerleave", () => hooks.onHover?.(null));
canvas.addEventListener("pointerup", (e) => { if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return; const s = pick(e); if (s) hooks.onPick?.(s); });

// ---------- public api ----------
let started = false, mapKey = "";
function setMap(v) {
  const key = (v.out || []).join(",") + "|" + Object.entries(v.map).map(([k, m]) => k + m.type).join(",");
  if (key === mapKey) return;
  mapKey = key;
  game.map = ALL_SYSTEMS(v.out || [], v.map);
  drawBoard(); buildHits(); makeCovers(false); clearAll();
}
function update(v, opt = {}) {
  setMap(v);
  VIEW = v;
  sync(opt);
  if (!started) { started = true; requestAnimationFrame(loop); }
}
return {
  update, setMap, highlight: setHighlights, roll: rollDice, clearDice, burst: burstAt, explodeAt: (sys, pid) => explode(wpos(game.map.byId[sys]).setY(BY + 0.1), pid),
  screenOf: sysScreen, zoomTray, layout: layoutCam, get hovered() { return hoverSys; },
};
}

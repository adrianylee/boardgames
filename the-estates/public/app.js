// The Estates table client (Golden-hour Construction Site).
// Two states: S is the server's latest word, D is what is drawn. New events play one by one from D toward S,
// so every bid, cheque and crane lift is seen by everyone. The 3D site is always laid out from D.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as R from "/rules.js";

const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (v) => (v > 0 ? "+" + v : String(v));
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const CO = R.COMPANIES, SEAT_COLORS = ["#ff8a1f", "#3aa0ff", "#e84d6b", "#2fbf71", "#b07cff"];
const CONFETTI = [...CO.map((c) => c.color), "#ffc21a", "#231b14"];
const V3 = THREE.Vector3;

let S = null, D = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, first = true;
let queue = [], playing = false, shownSeq = 0, lastNudge = 0, nudgeAt = 0, overShown = 0, myBid = 1, note = "";
let soundOn = localStorage.getItem("es-sound") !== "off";
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "es-seat-" + c;

// ---------- connection ----------
async function post(path, body) { const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "Something went wrong."); return j; }
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT); if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; };
  sock.onmessage = (e) => {
    if (e.data === "pong") return;
    const m = JSON.parse(e.data);
    if (m.type === "state") onState(m.state);
    else if (m.type === "congrats") onCongrats(m);
    else if (m.type === "error") toast(esc(m.message));
  };
  sock.onclose = (e) => {
    if (ws !== sock) return;
    if (e.code === 4001) return openModal(`<h2>Seat opened elsewhere</h2><p>This seat is open in another tab.</p><div class="foot"><button class="btn primary" data-act="retake">Play here</button></div>`);
    if (e.code === 4002) { seat = null; localStorage.removeItem(seatKey(room)); return openModal(`<h2>Removed</h2><p>The host removed you from this table.</p><div class="foot"><a class="btn primary" href="/">Back to the start</a></div>`); }
    retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++));
  };
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); });
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); };
async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("es-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the site" : "Open a site"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => {
  e.preventDefault(); const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim();
  localStorage.setItem("es-name", name);
  try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; }
};

// ---------- sound ----------
let actx = null;
function tone(f, at = 0, dur = 0.2, type = "sine", g = 0.07) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur); } catch {} }
function noise(at, dur, g = 0.15, f = 2000) { if (!soundOn) return; try { actx ??= new AudioContext(); const t = actx.currentTime + at, b = actx.createBuffer(1, Math.ceil(actx.sampleRate * dur), actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length); const s = actx.createBufferSource(), fl = actx.createBiquadFilter(), v = actx.createGain(); s.buffer = b; fl.type = "bandpass"; fl.frequency.value = f; v.gain.value = g; s.connect(fl).connect(v).connect(actx.destination); s.start(t); } catch {} }
const sfx = {
  pick: () => { tone(660, 0, 0.1, "triangle", 0.06); tone(880, 0.08, 0.16, "triangle", 0.06); },
  bid: () => { tone(1175, 0, 0.07, "triangle", 0.06); tone(1568, 0.05, 0.1, "triangle", 0.05); },
  pass: () => tone(220, 0, 0.14, "sine", 0.05),
  gavel: () => { noise(0, 0.07, 0.3, 900); noise(0.16, 0.09, 0.35, 700); },
  cash: () => { noise(0, 0.18, 0.12, 4200); tone(1319, 0.05, 0.12, "triangle", 0.04); },
  thud: () => { noise(0, 0.22, 0.3, 320); tone(98, 0, 0.2, "sine", 0.12); },
  crumble: () => noise(0, 0.5, 0.22, 500),
  done: () => [523, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.25, "triangle", 0.07)),
  turn: () => { tone(587, 0, 0.18, "triangle"); tone(880, 0.12, 0.28, "triangle"); },
  nudge: () => [0, 0.2].forEach((a) => tone(1046, a, 0.45, "sine", 0.09)),
  fanfare: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.14, i === 3 ? 0.8 : 0.2, "triangle", 0.08)),
};
const syncSound = () => { $("#soundBtn").classList.toggle("off", !soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn)); };
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("es-sound", soundOn ? "on" : "off"); syncSound(); };
syncSound();

// ---------- three.js site ----------
const EASE = { io: (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2), out: (k) => 1 - Math.pow(1 - k, 3), lin: (k) => k };
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rng = mulberry(7);
const stage = $("#stage");
const PHONE = () => innerWidth <= 760;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
stage.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf2b47e, 62, 120);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.04).texture;
const camera = new THREE.PerspectiveCamera(24, 1, 1, 200);

scene.add(new THREE.HemisphereLight(0xffe2b8, 0x4c3a28, 0.95));
const sun = new THREE.DirectionalLight(0xffc27a, 2.8);
sun.position.set(-16, 11, 9);
sun.target.position.set(1, 0, -2);
scene.add(sun, sun.target);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(PHONE() ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 15, bottom: -15, near: 1, far: 64 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;

const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...o });
function sh(m, cast = true, recv = true) { m.castShadow = cast; m.receiveShadow = recv; return m; }
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const FONT = "800 76px Archivo, 'Arial Black', sans-serif";
const stripeTex = canvasTex(64, 64, (g) => {
  g.fillStyle = "#231b14"; g.fillRect(0, 0, 64, 64); g.fillStyle = "#ffc21a";
  for (let i = -64; i < 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i + 16 - 64, 64); g.lineTo(i - 64, 64); g.closePath(); g.fill(); }
});
stripeTex.wrapS = stripeTex.wrapT = THREE.RepeatWrapping;
const softTex = canvasTex(64, 64, (g) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.4, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
});

// Board geometry. x runs from Main Street (west) across the site, the river and the meadow; z runs row 1 to row 3.
const BX = 1.05, BZ = -2.25, BW = 20.3, BD = 16, RIVER_X = 1.0, RIVER_Z = -4.5, EAST = BX + BW / 2;
const lotX = (i) => (i < R.SITE ? -4.9 + i * 1.5 : 2.4 + (i - R.SITE) * 1.5);
const rowZ = (r) => -2.6 + r * 2.6;
const slab = sh(new THREE.Mesh(new RoundedBoxGeometry(BW, 1.7, BD, 4, 0.4), lam(0x5b3d26)), false, true);
slab.position.set(BX, -1.0, BZ); scene.add(slab);
const topSlab = sh(new THREE.Mesh(new RoundedBoxGeometry(BW + 0.1, 0.34, BD + 0.1, 4, 0.15), lam(0x86ad52)), false, true);
topSlab.position.set(BX, -0.17, BZ); scene.add(topSlab);
const strata = new THREE.Mesh(new THREE.BoxGeometry(BW - 0.3, 0.12, BD - 0.3), lam(0x8a5f3a));
strata.position.set(BX, -0.62, BZ); strata.scale.set(1.012, 1, 1.012); scene.add(strata);
function flat(w, d, mat, x, z, y = 0.01) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), typeof mat === "number" ? lam(mat) : mat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; scene.add(m); return m;
}
flat(6.5, 8.0, 0x9c6b42, -2.65, 0, 0.008);
flat(1.9, BD, 0x3d3b40, -7.25, BZ, 0.012);
flat(0.5, BD, 0xcfc3ad, -6.05, BZ, 0.014);
flat(0.42, BD, 0xcfc3ad, -8.45, BZ, 0.014);
for (let z = -9.8; z < 5.6; z += 1.1) flat(0.07, 0.5, 0xf5d36a, -7.25, z, 0.016);
const YARD_X = 2.9, YARD_W = 16.2;
flat(YARD_W, 4.2, 0xb5a58a, YARD_X, -7.7, 0.012);
const kerb = new THREE.Mesh(new THREE.BoxGeometry(YARD_W, 0.14, 0.16), new THREE.MeshLambertMaterial({ map: stripeTex.clone() }));
kerb.material.map.repeat.set(30, 1); kerb.material.map.needsUpdate = true;
kerb.position.set(YARD_X, 0.07, -5.55); sh(kerb); scene.add(kerb);
// The Mayor's three spots on the Main Street pavement, one in front of each row.
for (let r = 0; r < R.ROWS; r++) {
  const spot = new THREE.Mesh(new THREE.CircleGeometry(0.56, 24), lam(0xe9e1cf)); spot.rotation.x = -Math.PI / 2; spot.position.set(-6.05, 0.018, rowZ(r)); spot.receiveShadow = true; scene.add(spot);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.5, 24), lam(0x8d8674)); ring.rotation.x = -Math.PI / 2; ring.position.set(-6.05, 0.02, rowZ(r)); scene.add(ring);
}

/* river: south along the site, then east behind the meadow */
const waterMat = new THREE.MeshStandardMaterial({ color: 0x2f7fa3, roughness: 0.28, metalness: 0, envMapIntensity: 0.3 });
const riverLen = 5.8 - RIVER_Z, backLen = EAST - RIVER_X;
flat(1.3, riverLen + 0.9, 0xd9c08a, RIVER_X, RIVER_Z + riverLen / 2 - 0.45, 0.009); flat(backLen + 0.65, 1.7, 0xd9c08a, RIVER_X + backLen / 2 - 0.3, RIVER_Z, 0.009);
flat(0.95, riverLen + 0.55, waterMat, RIVER_X, RIVER_Z + riverLen / 2 - 0.25, 0.02); flat(backLen + 0.3, 1.3, waterMat, RIVER_X + backLen / 2 - 0.15, RIVER_Z, 0.02);
const foam = [], foamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }), pathLen = backLen + riverLen;
for (let i = 0; i < 18; i++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.45), foamMat);
  m.rotation.x = -Math.PI / 2; scene.add(m);
  foam.push({ m, s: rng() * pathLen, off: (rng() - 0.5) * 0.7, sp: 0.5 + rng() * 0.4 });
}
const wood = lam(0xa87a4f), stone = lam(0xb8ad9c);
{
  const deck = sh(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.62), wood)); deck.position.set(RIVER_X, 0.3, 1.3); scene.add(deck);
  for (const z of [1.02, 1.58]) {
    const arch = sh(new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.07, 5, 12, Math.PI), stone)); arch.position.set(RIVER_X, -0.28, z); scene.add(arch);
    const rail = sh(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.05, 0.05), wood)); rail.position.set(RIVER_X, 0.58, z); scene.add(rail);
    for (const dx of [-0.8, 0, 0.8]) { const post = sh(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.06), wood)); post.position.set(RIVER_X + dx, 0.44, z); scene.add(post); }
  }
}

/* development lots: brown on the site, grass in the meadow, pale for the five white-dirt lots */
const padGeo = new RoundedBoxGeometry(1.3, 0.07, 1.3, 1, 0.03), lotPads = [];
for (let r = 0; r < R.ROWS; r++) {
  lotPads.push([]);
  for (let i = 0; i < R.LOTS; i++) {
    const m = sh(new THREE.Mesh(padGeo, lam(0xa87146)), false, true);
    m.position.set(lotX(i), 0.025, rowZ(r)); scene.add(m); lotPads[r].push(m);
  }
}
function paintLots() {
  const rows = D?.board.rows;
  lotPads.forEach((pads, r) => pads.forEach((m, i) => {
    const open = i < (rows ? R.requirement(rows[r]) : R.SITE), white = R.isWhite(r, i), site = i < R.SITE;
    m.material.color.setHex(white ? (open ? 0xf1e7d0 : 0xd3ccb2) : site ? (open ? 0xa87146 : 0x7e6448) : open ? 0xa98a4e : 0x97b860);
  }));
}

/* trees fill the meadow wherever there is no lot */
{
  const trng = mulberry(42), pts = [];
  const onLot = (x, z) => [0, 1, 2].some((r) => Math.abs(z - rowZ(r)) < 0.98) && x > 1.5 && x < 10.8;
  let tries = 0;
  while (pts.length < 34 && tries++ < 2000) {
    const x = 1.9 + trng() * 8.9, z = -3.6 + trng() * 9.1;
    if (onLot(x, z) || (Math.abs(z - 1.3) < 0.5 && x < 2.6)) continue;
    const s = z > 3.5 ? 0.5 + trng() * 0.55 : 0.34 + trng() * 0.14;
    if (pts.some((t) => Math.hypot(t.x - x, t.z - z) < (s + t.s) * 0.62)) continue;
    pts.push({ x, z, s });
  }
  [[-8.85, -8.2], [-8.8, 4.9], [-8.85, -0.9], [-5.6, 5.0], [10.7, -9.4]].forEach(([x, z]) => pts.push({ x, z, s: 0.55 }));
  const fol = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.55, 0), lam(0xffffff), pts.length);
  const tr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.09, 0.5, 5).translate(0, 0.25, 0), lam(0x6b4a2e), pts.length);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color(), greens = [0x6f9e3c, 0x86b04a, 0x5d8c3a, 0x9cbf55, 0x7aa144];
  pts.forEach((p, i) => {
    q.setFromEuler(new THREE.Euler(0, trng() * 6, 0));
    M.compose(new V3(p.x, 0, p.z), q, new V3(p.s, p.s * 1.1, p.s)); tr.setMatrixAt(i, M);
    M.compose(new V3(p.x, p.s, p.z), q, new V3(p.s, p.s * (1 + trng() * 0.4), p.s)); fol.setMatrixAt(i, M);
    fol.setColorAt(i, col.setHex(greens[i % greens.length]));
  });
  sh(fol); sh(tr); scene.add(fol, tr);
}

/* streetlights, cars, site props */
const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0 });
{
  const glowMat = new THREE.SpriteMaterial({ map: softTex, color: 0xffc46b, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }), poleMat = lam(0x3a3633);
  for (const z of [-9, -5.8, -1.3, 1.3, 3.9]) {
    const p = sh(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.5, 6), poleMat)); p.position.set(-8.5, 0.75, z); scene.add(p);
    const arm = sh(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.04), poleMat)); arm.position.set(-8.3, 1.48, z); scene.add(arm);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.1), bulbMat); b.position.set(-8.1, 1.44, z); scene.add(b);
    const s = new THREE.Sprite(glowMat); s.scale.set(0.9, 0.9, 1); s.position.set(-8.1, 1.4, z); scene.add(s);
  }
}
const cars = [];
{
  const wg = new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8).rotateZ(Math.PI / 2), wm = lam(0x1c1c1c), glass = lam(0x2c3a46);
  [[0xe2513b, -7.7, 1], [0x3a7bd5, -7.7, 1], [0xf3d24a, -6.8, -1], [0xf4f1e8, -6.8, -1], [0x4fae6b, -7.7, 1]].forEach(([color, x, dir], i) => {
    const g = new THREE.Group();
    const body = sh(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.84), new THREE.MeshStandardMaterial({ color, roughness: 0.35, flatShading: true }))); body.position.y = 0.18; g.add(body);
    const cab = sh(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.17, 0.44), glass)); cab.position.set(0, 0.36, -0.05); g.add(cab);
    for (const [wx, wz] of [[-0.24, 0.27], [0.24, 0.27], [-0.24, -0.27], [0.24, -0.27]]) { const w = new THREE.Mesh(wg, wm); w.position.set(wx, 0.09, wz); g.add(w); }
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.02), bulbMat); hl.position.set(0, 0.2, 0.43); g.add(hl);
    g.rotation.y = dir > 0 ? 0 : Math.PI; scene.add(g);
    cars.push({ g, x, dir, z: -10 + i * 3.4, sp: 0.9 + rng() * 0.5 });
  });
}
{
  const coneMat = lam(0xff7a1a), white = lam(0xf5f0e6);
  for (const [x, z] of [[-3.3, 4.2], [-2.9, 4.9], [-0.6, 4.3], [0.1, -3.9], [-2.3, -3.95]]) {
    const c = sh(new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.36, 8), coneMat)); c.position.set(x, 0.18, z); scene.add(c);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.06, 8), white); band.position.set(x, 0.2, z); scene.add(band);
  }
  const pile = sh(new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.55, 7), lam(0xd8b77a))); pile.position.set(-4.6, 0.27, 4.8); scene.add(pile);
  const doz = new THREE.Group(), yel = new THREE.MeshStandardMaterial({ color: 0xf3b11c, roughness: 0.5, flatShading: true });
  const db = sh(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.55), yel)); db.position.y = 0.32; doz.add(db);
  const dc = sh(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.35, 0.48), yel)); dc.position.set(-0.15, 0.66, 0); doz.add(dc);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.2, 0.5), lam(0x2c3a46)); glass.position.set(-0.15, 0.7, 0); doz.add(glass);
  const blade = sh(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.8), lam(0x3a3633))); blade.position.set(0.6, 0.2, 0); doz.add(blade);
  for (const z of [-0.3, 0.3]) { const t = sh(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.2, 0.14), lam(0x222222))); t.position.set(-0.05, 0.1, z); doz.add(t); }
  doz.position.set(-1.6, 0, 4.75); doz.rotation.y = 0.35; scene.add(doz);
}

/* tower crane, standing in the yard behind the river */
const CX = 5.0, CZ = -6.7, MAST_H = 8.25, JIB_Y = 8.4, TRAVEL_Y = 7.3;
const craneMat = new THREE.MeshStandardMaterial({ color: 0xf3b11c, roughness: 0.5, metalness: 0.15, flatShading: true });
function beam(a, b, t) {
  const d = new V3().subVectors(b, a), len = d.length(), g = new THREE.BoxGeometry(t, len, t);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5); g.translate(m.x, m.y, m.z); return g;
}
const crane = { theta: 2.4, r: 8, hy: TRAVEL_Y, vel: 0, sway: 0 };
let craneTop, trolley, pivot, cable, hook, carried = null;
{
  const base = sh(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 1.5), lam(0x9d988f))); base.position.set(CX, 0.22, CZ); scene.add(base);
  const mg = [], w = 0.3, c = [[-w, -w], [w, -w], [w, w], [-w, w]], step = 0.75;
  for (const [x, z] of c) mg.push(beam(new V3(x, 0, z), new V3(x, MAST_H, z), 0.08));
  for (let y = 0; y < MAST_H - 0.01; y += step) for (let k = 0; k < 4; k++) {
    const [x1, z1] = c[k], [x2, z2] = c[(k + 1) % 4];
    mg.push(beam(new V3(x1, y + step, z1), new V3(x2, y + step, z2), 0.05));
    mg.push(beam(new V3(x1, y, z1), new V3(x2, y + step, z2), 0.04));
  }
  const mast = sh(new THREE.Mesh(mergeGeometries(mg), craneMat)); mast.position.set(CX, 0.45, CZ); scene.add(mast);
  craneTop = new THREE.Group(); craneTop.position.set(CX, JIB_Y, CZ); scene.add(craneTop);
  const jg = [], L = 15.6;
  for (const z of [-0.22, 0.22]) jg.push(beam(new V3(-0.2, 0, z), new V3(L, 0, z), 0.07));
  jg.push(beam(new V3(-0.2, 0.5, 0), new V3(L - 0.6, 0.5, 0), 0.07));
  jg.push(beam(new V3(L - 0.6, 0.5, 0), new V3(L, 0, 0), 0.05));
  for (let x = 0; x < L - 0.6; x += 1) {
    jg.push(beam(new V3(x, 0, -0.22), new V3(x, 0, 0.22), 0.04));
    for (const z of [-0.22, 0.22]) { jg.push(beam(new V3(x, 0, z), new V3(x + 0.5, 0.5, 0), 0.035)); jg.push(beam(new V3(x + 0.5, 0.5, 0), new V3(x + 1, 0, z), 0.035)); }
  }
  for (const z of [-0.3, 0.3]) jg.push(beam(new V3(-4.2, 0, z), new V3(0, 0, z), 0.08));
  for (let x = -4.2; x < 0; x += 0.7) jg.push(beam(new V3(x, 0, -0.3), new V3(x, 0, 0.3), 0.05));
  for (const [x, z] of [[-0.25, -0.25], [0.25, -0.25], [0.25, 0.25], [-0.25, 0.25]]) jg.push(beam(new V3(x, 0, z), new V3(0, 2.4, 0), 0.07));
  jg.push(beam(new V3(0, 2.4, 0), new V3(11, 0.5, 0), 0.03));
  for (const z of [-0.3, 0.3]) jg.push(beam(new V3(0, 2.4, 0), new V3(-4, 0.05, z), 0.03));
  craneTop.add(sh(new THREE.Mesh(mergeGeometries(jg), craneMat)));
  const cw = sh(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 0.9), lam(0x9d988f))); cw.position.set(-3.5, -0.2, 0); craneTop.add(cw);
  const cab = sh(new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.65), craneMat)); cab.position.set(0.55, -0.42, 0.62); craneTop.add(cab);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.3, 0.5), lam(0x2c3a46)); win.position.set(0.93, -0.35, 0.62); craneTop.add(win);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.42, 0.04), new THREE.MeshLambertMaterial({ map: canvasTex(256, 48, (g) => {
    g.fillStyle = "#231b14"; g.fillRect(0, 0, 256, 48); g.fillStyle = "#ffc21a"; g.font = "800 30px Archivo, 'Arial Black'"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("ESTATES CO.", 128, 26);
  }) }));
  sign.position.set(2.4, 0.25, 0.26); craneTop.add(sign);
  trolley = sh(new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.55), lam(0x3a3633))); trolley.position.y = -0.08; craneTop.add(trolley);
  pivot = new THREE.Group(); craneTop.add(pivot);
  cable = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 4).translate(0, -0.5, 0), lam(0x222222)); pivot.add(cable);
  hook = new THREE.Group(); pivot.add(hook);
  const hb = sh(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.3, 0.26), new THREE.MeshLambertMaterial({ map: stripeTex }))); hook.add(hb);
  const hk = sh(new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 5, 10, Math.PI * 1.4), lam(0x555555))); hk.position.y = -0.22; hook.add(hk);
}
function applyCrane(dt) {
  craneTop.rotation.y = crane.theta;
  trolley.position.x = crane.r;
  crane.sway += (-crane.vel * 0.35 - crane.sway) * Math.min(1, dt * 3);
  pivot.position.set(crane.r, -0.16, 0);
  pivot.rotation.x = crane.sway;
  const len = Math.max(0.05, JIB_Y - 0.16 - crane.hy - 0.15);
  cable.scale.y = len;
  hook.position.y = -(len + 0.15);
  if (carried) carried.rotation.y = -crane.theta;
}

/* tweens: every animation is a tween stepped by the render loop */
const tweens = [];
function tween(dur, fn, ease = EASE.io) { return new Promise((res) => tweens.push({ t: 0, dur: Math.max(0.01, dur), fn, ease, res })); }
function craneTo(p, hy) {
  const dx = p.x - CX, dz = p.z - CZ, th = Math.atan2(-dz, dx), r = clamp(Math.hypot(dx, dz), 1.6, 15.1), t0 = crane.theta, r0 = crane.r, h0 = crane.hy;
  let d = th - t0; d = (((d + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  let lastTh = t0;
  return tween(0.45 + Math.abs(d) * 0.6 + Math.abs(r - r0) * 0.04, (k) => {
    crane.theta = t0 + d * k; crane.r = r0 + (r - r0) * k; crane.hy = h0 + (hy - h0) * k;
    crane.vel = (crane.theta - lastTh) * 60; lastTh = crane.theta;
  }).then(() => { crane.vel = 0; });
}
function hookTo(hy, dur = 0.7, ease = EASE.io) { const h0 = crane.hy; return tween(dur, (k) => { crane.hy = h0 + (hy - h0) * k; }, ease); }

/* piece meshes, one per wooden piece, keyed like the rules key but with each rooftop told apart */
const GEO = {
  cube: new RoundedBoxGeometry(0.96, 1, 0.96, 3, 0.1).translate(0, 0.5, 0),
  roofCap: new RoundedBoxGeometry(1.08, 0.28, 1.08, 2, 0.07).translate(0, 0.14, 0),
  roofPyr: new THREE.ConeGeometry(0.68, 0.18, 4, 1).rotateY(Math.PI / 4).translate(0, 0.37, 0),
  decal: new THREE.PlaneGeometry(0.6, 0.2),
  cancel: new RoundedBoxGeometry(0.66, 0.66, 0.66, 2, 0.08).translate(0, 0.33, 0),
};
{
  const s = new THREE.Shape();
  s.moveTo(-0.22, 0); s.lineTo(0.22, 0); s.lineTo(0.13, 0.1); s.lineTo(0.08, 0.5); s.lineTo(-0.08, 0.5); s.lineTo(-0.13, 0.1); s.closePath();
  GEO.barrier = new THREE.ExtrudeGeometry(s, { depth: 1.15, bevelEnabled: false }).translate(0, 0, -0.575);
}
const texCache = {};
function cubeTex(c, v) {
  return (texCache[`c${c}${v}`] ??= canvasTex(128, 128, (g) => {
    g.fillStyle = CO[c].color; g.fillRect(0, 0, 128, 128);
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, "rgba(255,255,255,.28)"); gr.addColorStop(0.55, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(0,0,0,.16)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "rgba(255,255,255,.4)"; g.lineWidth = 5; g.beginPath(); g.roundRect(15, 15, 98, 98, 18); g.stroke();
    g.font = FONT; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "rgba(0,0,0,.25)"; g.fillText(v, 67, 72);
    g.fillStyle = CO[c].id === "gol" ? "#3a2a00" : "#fff"; g.fillText(v, 64, 68);
  }));
}
function roofTex(text) {
  return (texCache["roof" + text] ??= canvasTex(192, 64, (g) => {
    g.fillStyle = "#1f1e22"; g.fillRect(0, 0, 192, 64);
    g.fillStyle = "#f5c542"; g.font = "800 50px Archivo, 'Arial Black'"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 96, 35);
  }));
}
function roofTopTex(text) {
  return (texCache["rooftop" + text] ??= canvasTex(96, 96, (g) => {
    g.fillStyle = "#2a2930"; g.fillRect(0, 0, 96, 96);
    g.fillStyle = "#f5c542"; g.font = "800 60px Archivo, 'Arial Black'"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 48, 52);
  }));
}
const permitTex = (v) => (texCache["permit" + v] ??= canvasTex(160, 100, (g) => {
  g.fillStyle = "#ffc21a"; g.fillRect(0, 0, 160, 100);
  g.strokeStyle = "#231b14"; g.lineWidth = 8; g.strokeRect(4, 4, 152, 92);
  g.fillStyle = "#231b14"; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = "800 20px Archivo, 'Arial Black'"; g.fillText("PERMIT", 80, 24);
  g.font = "800 50px Archivo, 'Arial Black'"; g.fillText(v, 80, 64);
}));
const cancelTex = canvasTex(128, 128, (g) => {
  g.fillStyle = "#f5efe6"; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = "#d23a2f"; g.lineWidth = 18; g.lineCap = "round";
  g.beginPath(); g.moveTo(34, 34); g.lineTo(94, 94); g.moveTo(94, 34); g.lineTo(34, 94); g.stroke();
});
const roofMat = new THREE.MeshPhysicalMaterial({ color: 0x2a2930, roughness: 0.35, clearcoat: 0.8, flatShading: true });
const meshes = new Map();
const meshKey = (p) => (p.k === "cube" ? `c${p.c}${p.v}` : p.k === "roof" ? `r${p.n}` : p.k === "permit" ? `p${p.v}` : p.k);
function makeMesh(key, p) {
  const g = new THREE.Group(), mats = [];
  g.userData = { key, mats, h: 1, base: new V3() };
  const add = (geo, mat) => { const m = sh(new THREE.Mesh(geo, mat)); g.add(m); if (mat.emissive) mats.push(mat); return m; };
  if (p.k === "cube") {
    add(GEO.cube, new THREE.MeshPhysicalMaterial({ map: cubeTex(p.c, p.v), roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.25, envMapIntensity: 0.35 }));
  } else if (p.k === "roof") {
    const mat = roofMat.clone();
    add(GEO.roofCap, mat); add(GEO.roofPyr, mat);
    // The number is printed on the front and, for the overhead camera, on the cap. Face-down rooftops are blank.
    if (p.v) {
      const front = new THREE.Mesh(GEO.decal, new THREE.MeshBasicMaterial({ map: roofTex(String(p.v)) })); front.position.set(0, 0.14, 0.548); g.add(front);
      const cap = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), new THREE.MeshBasicMaterial({ map: roofTopTex(String(p.v)) })); cap.rotation.x = -Math.PI / 2; cap.position.y = 0.468; g.add(cap);
    }
    g.userData.h = 0.46;
  } else if (p.k === "permit") {
    add(GEO.barrier, new THREE.MeshStandardMaterial({ color: 0xc4beb3, roughness: 0.9, flatShading: true }));
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 1.16), new THREE.MeshLambertMaterial({ map: stripeTex })); stripe.position.y = 0.38; g.add(stripe);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), lam(0x3a3633)); post.position.set(0, 0.64, 0); g.add(post);
    const grey = lam(0x8a857d), pm = new THREE.MeshLambertMaterial({ map: permitTex(p.v) });
    const sign = sh(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.03), [grey, grey, grey, grey, pm, grey])); sign.position.set(0, 0.9, 0); sign.rotation.x = -0.6; g.add(sign);
    g.userData.h = 1.05;
  } else if (p.k === "mayor") {
    const blk = new THREE.MeshPhysicalMaterial({ color: 0x18171b, roughness: 0.3, clearcoat: 1 });
    add(new THREE.CylinderGeometry(0.48, 0.48, 0.05, 20).translate(0, 0.025, 0), blk);
    add(new THREE.CylinderGeometry(0.3, 0.32, 0.56, 20).translate(0, 0.33, 0), blk);
    add(new THREE.CylinderGeometry(0.325, 0.33, 0.1, 20).translate(0, 0.12, 0), new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.5 }));
    g.userData.h = 0.62;
  } else {
    add(GEO.cancel, new THREE.MeshStandardMaterial({ map: cancelTex, roughness: 0.35 }));
    g.userData.h = 0.66;
  }
  scene.add(g); meshes.set(key, g);
  return g;
}
function dropMesh(key) {
  const m = meshes.get(key); if (!m) return;
  m.removeFromParent(); meshes.delete(key);
  m.traverse((o) => { if (o.isMesh && o.geometry && !Object.values(GEO).includes(o.geometry) && o.geometry.type !== "PlaneGeometry") o.geometry.dispose(); });
}

/* where every piece belongs for the drawn state D */
const slotPos = (y, x) => new V3(-4.6 + x * 1.12, 0.02, -8.65 + y * 1.15);
const roofPos = (i) => new V3(7.1 + (i % 3) * 1.15, 0.02 + Math.floor(i / 3) * 0.47, -6.3);
const permitYard = (v) => new V3(6.9 + (v - 1) * 0.95, 0.02, -8.45);
const MAYOR_YARD = new V3(10.35, 0.02, -8.2), CANCEL_YARD = new V3(9.5, 0.02, -8.5);
const mayorPos = (r) => new V3(-6.05, 0.02, rowZ(r));
const lotPos = (r, i, level) => new V3(lotX(i), 0.06 + level, rowZ(r));
const permitPos = (r, req, j, count) => new V3(lotX(req) + (j - (count - 1) / 2) * 0.42, 0.06, rowZ(r));
function layout() {
  const m = new Map(), b = D.board, au = D.auction;
  const set = (piece, pos) => m.set(meshKey(piece), { piece, pos });
  b.yard.forEach((slots, y) => slots.forEach((c, x) => { if (c) set({ k: "cube", ...c }, slotPos(y, x)); }));
  const stack = b.roofsLeft - (au?.piece.k === "roof" ? 1 : 0);
  for (let i = 0; i < stack; i++) m.set(`s${i}`, { piece: { k: "roof" }, pos: roofPos(i) });
  if (au?.piece.k === "roof") set(au.piece, roofPos(stack));
  for (const v of b.spare.permits) set({ k: "permit", v }, permitYard(v));
  if (b.spare.mayor) set({ k: "mayor" }, MAYOR_YARD);
  if (b.spare.cancel) set({ k: "cancel" }, CANCEL_YARD);
  b.rows.forEach((row, r) => {
    row.lots.forEach((l, i) => {
      l.cubes.forEach((c, k) => set({ k: "cube", ...c }, lotPos(r, i, k)));
      if (l.roof) set({ k: "roof", ...l.roof }, lotPos(r, i, l.cubes.length));
    });
    const req = R.requirement(row);
    row.permits.forEach((pm, j) => set({ k: "permit", v: pm.v }, permitPos(r, req, j, row.permits.length)));
  });
  if (b.mayor != null) set({ k: "mayor" }, mayorPos(b.mayor));
  return m;
}
const liftedKey = () => (D?.auction && ["bid", "decide", "place"].includes(D.stage) ? meshKey(D.auction.piece) : null);
// Moves every mesh to where D says it is. With `glide`, pieces that changed place slide there instead of jumping.
function syncScene(glide = false) {
  if (!D) return;
  const L = layout(), lift = liftedKey();
  for (const key of [...meshes.keys()]) if (!L.has(key) && meshes.get(key) !== carried) dropMesh(key);
  for (const [key, { piece, pos }] of L) {
    const had = meshes.has(key), m = meshes.get(key) ?? makeMesh(key, piece);
    m.userData.base = pos;
    if (m === carried) continue;
    m.scale.set(1, 1, 1);
    if (key === lift && had) continue;
    if (glide && had && m.position.distanceTo(pos) > 0.02) { const from = m.position.clone(); tween(0.5, (k) => m.position.lerpVectors(from, pos, k)); }
    else m.position.copy(pos);
    m.rotation.set(0, 0, 0);
  }
  paintLots();
}
// Ends every running animation and puts the site exactly where D says. Runs after each event, so a hidden tab,
// which stops the render loop, can never leave a piece hanging from the crane.
function settle(glide = false) {
  tweens.length = 0; crane.vel = 0;
  if (carried) { scene.attach(carried); carried = null; }
  syncScene(glide);
}

/* dust and squash */
const bursts = [];
function dust(pos, n = 34, color = 0xe8cfa5, spread = 1) {
  const g = new THREE.BufferGeometry(), arr = new Float32Array(n * 3), v = [];
  for (let i = 0; i < n; i++) {
    arr[i * 3] = pos.x; arr[i * 3 + 1] = pos.y + 0.05; arr[i * 3 + 2] = pos.z;
    const a = Math.random() * Math.PI * 2, s = (0.8 + Math.random() * 1.7) * spread;
    v.push(Math.cos(a) * s, 0.3 + Math.random() * 1.2, Math.sin(a) * s);
  }
  g.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: softTex, color, size: 0.45, transparent: true, depthWrite: false, opacity: 0.9 }));
  scene.add(pts); bursts.push({ pts, v, t: 0, life: 1.3 });
}
const squash = (m) => tween(0.4, (k) => { const s = Math.sin(k * Math.PI) * (1 - k); m.scale.set(1 + s * 0.14, 1 - s * 0.24, 1 + s * 0.14); }, EASE.lin);

/* camera: looks down on the whole board and leans toward the action */
const OVER = new V3(2.0, 0, -3.1), OFFSET = new V3(0, 35, 16.5), NEED_W = 18.8, NEED_H = 14.4, VIS = 2 * Math.tan((12 * Math.PI) / 180) * OFFSET.length();
const cam = { target: OVER.clone(), goal: OVER.clone(), zoom: 1, goalZoom: 1, fit: 1 };
function focus(p, zoom = 0.82) { cam.goal.copy(OVER).lerp(p, PHONE() ? 0.7 : 0.45); cam.goal.y = 0; cam.goalZoom = PHONE() ? zoom * 0.72 : zoom; }
function overview() { cam.goal.copy(OVER); cam.goalZoom = 1; }
const pointer = { x: 0, y: 0 };
// Fits the board into the part of the window the HUD panels leave free, and centres it there.
function fit() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  const wide = !PHONE() && !$("#game").hidden;
  const l = wide ? $("#left").getBoundingClientRect().right + 6 : 0, r = wide ? w - $("#right").getBoundingClientRect().left + 6 : 0;
  const t = wide ? 46 : PHONE() && !$("#game").hidden ? 40 : 0, b = wide ? h - ($("#rowsBar").getBoundingClientRect().top || h) + 4 : 0;
  const fw = Math.max(160, w - l - r), fh = Math.max(140, h - t - b);
  cam.fit = Math.max(NEED_W / (VIS * (fw / h)), NEED_H / (VIS * (fh / h)));
  camera.setViewOffset(w, h, w / 2 - (l + fw / 2), h / 2 - (t + fh / 2), w, h);
  camera.updateProjectionMatrix();
}
new ResizeObserver(fit).observe(stage);
addEventListener("resize", fit);

/* markers: the legal spots for the piece you are about to place */
let markers = [], markerTargets = [], hoverTi = -1;
const ghostMat = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.45, depthWrite: false });
const ringMat = new THREE.MeshBasicMaterial({ color: 0xffc21a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
function targetPos(b, p, t) {
  const row = b.rows[t.row];
  if (p.k === "cube") return lotPos(t.row, t.lot, t.lot === row.lots.length ? 0 : row.lots[t.lot].cubes.length);
  if (p.k === "roof") return lotPos(t.row, t.lot, row.lots[t.lot].cubes.length);
  if (p.k === "permit") return permitPos(t.row, t.req, row.permits.length, row.permits.length + 1);
  if (p.k === "mayor") return mayorPos(t.row);
  return permitPos(t.row, R.requirement(row), row.permits.findIndex((pm) => pm.v === t.v), row.permits.length).setY(1.15);
}
function clearMarkers() { markers.forEach((m) => scene.remove(m)); markers = []; markerTargets = []; hoverTi = -1; }
function showMarkers(piece, ts) {
  clearMarkers();
  const src = meshes.get(meshKey(piece)); if (!src) return;
  markerTargets = ts;
  ts.forEach((t, i) => {
    const pos = targetPos(S.board, piece, t), g = new THREE.Group(), narrow = piece.k === "cancel" || piece.k === "permit";
    const ghost = src.clone(true); ghost.traverse((o) => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; } });
    ghost.position.copy(pos); ghost.rotation.set(0, 0, 0); ghost.scale.set(1, 1, 1); g.add(ghost);
    const ring = new THREE.Mesh(new THREE.RingGeometry(narrow ? 0.3 : 0.56, narrow ? 0.42 : 0.7, 28), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, piece.k === "cancel" ? 0.09 : Math.max(0.09, pos.y + 0.02), pos.z); g.add(ring);
    const hh = pos.y + 1.4, hw = piece.k === "cancel" ? 0.42 : narrow ? 0.9 : 1.3;
    const hit = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, 1.3), hitMat); hit.position.set(pos.x, hh / 2, pos.z); hit.userData.ti = i; g.add(hit);
    g.userData = { ghost, ring, hit, i, y: pos.y };
    scene.add(g); markers.push(g);
  });
}

/* picking pieces and spots with the pointer */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pickHit(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  if (markers.length) {
    const h = ray.intersectObjects(markers.map((m) => m.userData.hit), false)[0];
    return h ? { kind: "place", v: h.object.userData.ti } : null;
  }
  if (canChoose()) {
    const byMesh = new Map(R.offers(S.board).map((o) => [meshes.get(o.k === "roof" ? `s${S.board.roofsLeft - 1}` : meshKey(o)), R.pieceKey(o)]));
    const h = ray.intersectObjects([...byMesh.keys()].filter(Boolean), true)[0];
    if (!h) return null;
    let o = h.object; while (o && !byMesh.has(o)) o = o.parent;
    return o ? { kind: "pick", v: byMesh.get(o) } : null;
  }
  return null;
}
renderer.domElement.addEventListener("pointermove", (e) => {
  const r = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1; pointer.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  const h = pickHit(e);
  renderer.domElement.style.cursor = h ? "pointer" : "default";
  hoverTi = h?.kind === "place" ? h.v : -1;
});
renderer.domElement.addEventListener("click", (e) => {
  const h = pickHit(e); if (!h) return;
  if (h.kind === "pick") send({ type: "pick", key: h.v });
  else if (markerTargets[h.v]) send({ type: "place", target: markerTargets[h.v] });
});
function toScreen(v) {
  const p = v.clone().project(camera), r = renderer.domElement.getBoundingClientRect();
  return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
}

/* render loop */
let last = performance.now(), T = 0, manual = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!manual) tick(dt);
}
// A browser can stop painting a tab without marking it hidden. Animations are skipped while no frame has run lately.
const stalled = () => !manual && performance.now() - last > 600;
function tick(dt) {
  T += dt;
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i]; tw.t += dt; const k = Math.min(1, tw.t / tw.dur); tw.fn(tw.ease(k));
    if (k >= 1) { const at = tweens.indexOf(tw); if (at >= 0) tweens.splice(at, 1); tw.res(); }
  }
  applyCrane(dt);
  for (const c of cars) {
    c.z += c.dir * c.sp * dt;
    if (c.dir > 0 && c.z > 5.7) c.z = -10.2; if (c.dir < 0 && c.z < -10.2) c.z = 5.7;
    c.g.position.set(c.x, 0, c.z); c.g.scale.setScalar(clamp(Math.min(c.z + 10.2, 5.7 - c.z) / 0.5, 0, 1));
  }
  for (const f of foam) {
    f.s = (f.s + f.sp * dt) % pathLen;
    if (f.s < backLen) { f.m.position.set(EAST - f.s, 0.03, RIVER_Z + f.off); f.m.rotation.z = Math.PI / 2; }
    else { f.m.position.set(RIVER_X + f.off * 0.8, 0.03, RIVER_Z + (f.s - backLen)); f.m.rotation.z = 0; }
  }
  waterMat.color.setHSL(0.55, 0.55, 0.36 + Math.sin(T * 1.3) * 0.015);
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i]; b.t += dt; const a = b.pts.geometry.attributes.position;
    for (let j = 0; j < a.count; j++) {
      a.array[j * 3] += b.v[j * 3] * dt; a.array[j * 3 + 1] = Math.max(0, a.array[j * 3 + 1] + b.v[j * 3 + 1] * dt); a.array[j * 3 + 2] += b.v[j * 3 + 2] * dt;
      b.v[j * 3] *= 1 - dt * 2.4; b.v[j * 3 + 2] *= 1 - dt * 2.4; b.v[j * 3 + 1] -= dt * 0.9;
    }
    a.needsUpdate = true;
    b.pts.material.opacity = 0.9 * (1 - b.t / b.life); b.pts.material.size = 0.45 + b.t * 0.55;
    if (b.t >= b.life) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1); }
  }
  const lift = liftedKey(), lm = lift && meshes.get(lift);
  if (lm && lm !== carried) { lm.position.set(lm.userData.base.x, lm.userData.base.y + 0.4 + Math.sin(T * 2.4) * 0.08, lm.userData.base.z); lm.rotation.y += dt * 0.8; }
  const glow = canChoose() ? new Set(R.offers(S.board).map((o) => (o.k === "roof" ? `s${S.board.roofsLeft - 1}` : meshKey(o)))) : null;
  meshes.forEach((m, key) => {
    const on = glow?.has(key), lit = key === lift;
    for (const mat of m.userData.mats) { mat.emissive.setHex(0xffa020); mat.emissiveIntensity = on ? 0.22 + 0.18 * Math.sin(T * 5) : lit ? 0.18 : 0; }
  });
  markers.forEach((g) => {
    const { ghost, ring, i, y } = g.userData;
    ghost.position.y = y + 0.12 + Math.sin(T * 3 + i) * 0.06;
    ring.scale.setScalar((i === hoverTi ? 1.15 : 1) + Math.sin(T * 4 + i) * 0.05);
  });
  ghostMat.opacity = 0.32 + Math.sin(T * 4) * 0.12;
  const k = 1 - Math.exp(-dt * 2.2);
  cam.target.lerp(cam.goal, k); cam.zoom += (cam.goalZoom - cam.zoom) * k;
  camera.position.copy(cam.target).addScaledVector(OFFSET, Math.max(cam.zoom * cam.fit, 0.5));
  camera.position.x += pointer.x * 0.7 + Math.sin(T * 0.15) * 0.3; camera.position.y += -pointer.y * 0.4;
  camera.lookAt(cam.target);
  renderer.render(scene, camera);
}

// ---------- model helpers ----------
const n = () => S.players.length;
const nameOf = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const nm = (i) => `<b style="color:${shade(i)}">${nameOf(i)}</b>`;
const shade = (i) => ["#c2600a", "#1f6fc4", "#c22d4c", "#1f8a50", "#7a4fd0"][i % 5];
const verb = (i, s) => (i === S.you ? s : s + "s");
const drawn = () => ({ board: structuredClone(S.board), turn: S.turn, stage: S.stage, auction: structuredClone(S.auction), players: S.players.map((p) => ({ cash: p.cash, stash: p.stash })) });
const live = () => S?.phase === "play" && !playing;
const canChoose = () => live() && S.stage === "choose" && S.turn === S.you;
const canBid = () => live() && S.stage === "bid" && S.auction.next === S.you;
const canDecide = () => live() && S.stage === "decide" && S.turn === S.you;
const canPlace = () => live() && S.stage === "place" && S.auction.winner === S.you;
const waitingSeat = () => (S.phase !== "play" ? null : S.stage === "bid" ? S.auction.next : S.stage === "place" ? S.auction.winner : S.turn);
const myMove = () => live() && waitingSeat() === S.you;

// ---------- state ----------
function onState(next) {
  const prev = S; S = next;
  $("#home").hidden = true; $("#game").hidden = false;
  const evs = S.events.filter((e) => e.seq > lastSeq), gap = evs.length && evs[0].seq !== lastSeq + 1;
  lastSeq = S.seq;
  const wasFirst = first; first = false;
  if (wasFirst || !D || S.phase === "lobby" || gap || evs.length > 40 || evs.some((e) => e.t === "start") || (prev && prev.players.length !== S.players.length)) {
    queue = []; D = drawn(); shownSeq = S.seq; note = ""; settle(); overview(); render(); fit();
    if (!wasFirst && evs.some((e) => e.t === "start")) { closeModal(); sfx.pick(); if (myMove()) sfx.turn(); }
    if (wasFirst && S.phase === "over") overShown = S.games;
  } else { queue.push(...evs); render(); pump(); }
  const nid = S.nudge?.id ?? 0;
  if (!wasFirst && nid > lastNudge) {
    nudgeAt = Date.now(); setTimeout(() => S && render(), 1600);
    if (S.nudge.to === S.you) {
      sfx.nudge(); toast(`<b>${nameOf(S.nudge.from)}</b> nudged you${S.nudge.count > 1 ? ` ×${S.nudge.count}` : ""}. It's your move!`);
      for (const el of [$("#hud"), stage]) { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }
    }
  }
  lastNudge = nid;
}
async function pump() {
  if (playing) return;
  playing = true; render();
  while (queue.length) { const e = queue.shift(); await step(e); shownSeq = e.seq; }
  D = drawn(); playing = false; settle(); render();
  if (myMove()) sfx.turn();
  if (S.phase === "over" && overShown !== S.games) { overShown = S.games; sfx.fanfare(); celebrate({ seed: 1, ribbons: true }); setTimeout(() => S.phase === "over" && openModal(resultsHTML()), 900); }
}
// Animations are stepped by the render loop, which a hidden tab stops, so nothing waits on one for longer than `ms`.
const within = (p, ms) => Promise.race([p, sleep(ms)]);
async function step(e) {
  const fast = REDUCED || document.hidden || stalled() || queue.length > 8, beat = (ms) => sleep(fast ? 25 : ms);
  const au = D.auction, cash = (i, d) => { if (D.players[i].cash != null) D.players[i].cash += d; };
  if (e.t === "turn") {
    D.turn = e.by; D.stage = "choose"; D.auction = null; note = ""; overview(); render(); await beat(350);
  } else if (e.t === "stash") {
    const from = centerOf(`.pcard[data-i="${e.by}"] .cheque:not(.box)`), to = centerOf(`.pcard[data-i="${e.by}"] .box`);
    cash(e.by, -1); if (D.players[e.by].stash != null) D.players[e.by].stash++;
    bubble(e.by, "stashes $1M"); sfx.cash();
    if (!fast && from && to) await within(flyEl(chequeEl("CASH BOX", 1), from, to, 700, -40), 900);
    render(); await beat(250);
  } else if (e.t === "pick") {
    D.turn = e.by; D.stage = "bid"; D.auction = { piece: e.piece, bids: [], high: null, winner: null }; note = "";
    syncScene(false); render(); sfx.pick();
    const m = meshes.get(meshKey(e.piece));
    if (m) focus(m.userData.base, 0.9);
    if (m && e.piece.k === "roof" && !fast) await within(tween(0.6, (k) => { m.rotation.z = k * Math.PI * 2; }), 800);
    await beat(800);
  } else if (e.t === "bid" || e.t === "pass") {
    au.bids.push({ seat: e.by, amount: e.amount ?? 0 });
    if (e.t === "bid") { au.high = { seat: e.by, amount: e.amount }; bubble(e.by, `$${e.amount}M`); sfx.bid(); } else { bubble(e.by, "pass", true); sfx.pass(); }
    render(); await beat(700);
  } else if (e.t === "free") {
    au.winner = e.by; D.stage = "place"; note = `Everyone passed. ${nameOf(e.by)} ${verb(e.by, "take")} it for free.`; sfx.gavel(); render(); await beat(700);
  } else if (e.t === "sold" || e.t === "kept") {
    const payer = e.t === "sold" ? e.to : e.by, payee = e.t === "sold" ? e.by : e.to;
    au.winner = payer; D.stage = "place"; sfx.gavel();
    note = e.t === "sold" ? `${nameOf(e.by)} ${verb(e.by, "sell")} to ${nameOf(e.to)} for $${e.amount}M.` : `${nameOf(e.by)} ${verb(e.by, "keep")} it and ${verb(e.by, "pay")} ${nameOf(e.to)} $${e.amount}M.`;
    render();
    const from = centerOf(`.pcard[data-i="${payer}"] .cheque`), to = centerOf(`.pcard[data-i="${payee}"] .cheque`);
    cash(payer, -e.amount);
    if (!fast && from && to) { render(); sfx.cash(); await within(flyEl(chequeEl(`PAY ${S.players[payee].name.split(" ")[0].toUpperCase().slice(0, 9)}`, e.amount), from, to, 900), 1100); }
    cash(payee, e.amount); render(); await beat(300);
  } else if (e.t === "place") {
    const key = meshKey(e.piece), m = meshes.get(key), to = targetPos(D.board, e.piece, e.target);
    D.stage = "crane"; clearMarkers(); render();
    if (m && !fast) await within(craneDeliver(m, to), 12000);
    const doomed = e.piece.k === "cancel" ? meshes.get(`p${e.target.v}`)?.position.clone() : null;
    R.place(D.board, e.piece, e.target, e.by);
    D.auction = null; D.stage = "placed";
    if (doomed && !fast) { dust(doomed, 50, 0xcfc7ba, 1.3); sfx.crumble(); }
    settle(!fast && (e.piece.k === "permit" || e.piece.k === "cancel")); render();
    if (!fast) {
      const landed = meshes.get(key);
      if (landed) { dust(new V3(to.x, Math.max(0.06, to.y), to.z), e.piece.k === "cube" && to.y < 0.1 ? 46 : 30, 0xe8cfa5, 1); squash(landed); }
      hookTo(TRAVEL_Y, 0.7); sfx.thud();
      if (e.cert != null) certFly(e.cert, e.by, to.clone().add(new V3(0, 0.6, 0)));
      for (const r of e.completed) { sfx.done(); D.board.rows[r].lots.forEach((l, i) => dust(lotPos(r, i, l.cubes.length + 0.5), 26, 0xffd36a, 0.7)); document.querySelector(`.rowcard[data-row="${r}"]`)?.classList.add("flash"); }
    }
    await beat(e.cert != null || e.completed.length ? 1100 : 600);
  } else if (e.t === "discard") {
    const m = meshes.get(meshKey(e.piece));
    D.stage = "crane"; clearMarkers(); note = `${nameOf(e.by)} ${verb(e.by, "remove")} ${R.pieceLabel(e.piece)} from the game${e.forced ? ": there is nowhere to put it" : ""}.`; render();
    if (m && !fast) { dust(m.position.clone(), 40, 0xcfc7ba, 1.1); sfx.crumble(); await within(tween(0.5, (k) => m.scale.setScalar(Math.max(0.01, 1 - k))), 700); }
    R.discard(D.board, e.piece); D.auction = null; D.stage = "placed"; settle(); render(); await beat(600);
  } else if (e.t === "over") {
    D = drawn(); settle(); overview(); render();
  }
  if (fast) settle();
}
async function craneDeliver(m, to) {
  const h = m.userData.h, from = m.userData.base.clone();
  m.position.copy(from); m.rotation.set(0, 0, 0);
  focus(from, 0.9);
  await craneTo(from, TRAVEL_Y);
  await hookTo(from.y + h + 0.15, 0.55);
  hook.attach(m); m.position.set(0, -(0.15 + h), 0); m.rotation.set(0, -crane.theta, 0); carried = m;
  await hookTo(TRAVEL_Y, 0.6);
  focus(to, 0.9);
  await craneTo(to, TRAVEL_Y);
  await hookTo(to.y + h + 0.15, 0.8, EASE.out);
}

// ---------- DOM effects ----------
const fx = $("#fx");
function centerOf(q) { const el = document.querySelector(q); if (!el) return null; const r = el.getBoundingClientRect(); return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null; }
function chequeEl(label, amt) { const el = document.createElement("div"); el.className = "fly chq"; el.innerHTML = `${esc(label)}<b>$${amt}M</b>`; return el; }
function flyEl(el, from, to, dur = 800, lift = -70) {
  fx.appendChild(el);
  const w = el.offsetWidth / 2, h = el.offsetHeight / 2, mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) + lift };
  const a = el.animate([
    { transform: `translate(${from.x - w}px,${from.y - h}px) scale(.6) rotate(-8deg)`, opacity: 0 },
    { transform: `translate(${mid.x - w}px,${mid.y - h}px) scale(1.1) rotate(4deg)`, opacity: 1, offset: 0.5 },
    { transform: `translate(${to.x - w}px,${to.y - h}px) scale(.8) rotate(0)`, opacity: 0.9 },
  ], { duration: dur, easing: "cubic-bezier(.4,.1,.3,1)" });
  return Promise.race([a.finished.catch(() => {}), sleep(dur + 150)]).then(() => el.remove());
}
function bubble(i, text, pass) {
  const c = document.querySelector(`.pcard[data-i="${i}"]`); if (!c || document.hidden) return;
  const r = c.getBoundingClientRect(), el = document.createElement("div");
  el.className = "bubble" + (pass ? " pass" : ""); el.textContent = text;
  if (PHONE()) { el.style.left = r.left + 14 + "px"; el.style.top = r.top - 12 + "px"; } else { el.style.left = r.right + 8 + "px"; el.style.top = r.top + 14 + "px"; }
  fx.appendChild(el);
  const a = el.animate([{ transform: "scale(.4)", opacity: 0 }, { transform: "scale(1.1)", opacity: 1, offset: 0.15 }, { transform: "scale(1)", opacity: 1, offset: 0.8 }, { transform: "translateY(-10px)", opacity: 0 }], { duration: 1600, easing: "ease-out" });
  Promise.race([a.finished.catch(() => {}), sleep(1800)]).then(() => el.remove());
}
function certFly(c, pl, world) {
  const el = document.createElement("div"); el.className = "fly certfly";
  el.style.background = CO[c].color; if (CO[c].id === "gol") el.style.color = "#3a2a00";
  el.textContent = `${CO[c].name} certificate`;
  const to = centerOf(`.pcard[data-i="${pl}"]`);
  if (to) flyEl(el, toScreen(world), to, 1100, -120);
}
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 3400); setTimeout(() => t.remove(), 3900); }
function openModal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { $("#modal").hidden = true; }
$("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
function copyInvite(btn) {
  const url = `${location.origin}/?room=${S.code}`, old = btn.textContent;
  navigator.clipboard?.writeText(url).then(() => { btn.textContent = "Link copied!"; setTimeout(() => (btn.textContent = old), 1400); }, () => toast(esc(url)));
}
function onCongrats(m) {
  const ribbons = m.n % 2 === 0;
  celebrate({ seed: m.n, ribbons, sound: ribbons ? "/confetti-pop-sound-effect.mp3" : "/confetti-pop.mp3" });
  for (const b of document.querySelectorAll(".cheer")) {
    b.querySelector(".celebrate-count")?.remove();
    const badge = Object.assign(document.createElement("span"), { className: "celebrate-count", textContent: "×" + m.n });
    b.append(badge); setTimeout(() => badge.remove(), 2000);
  }
}
// Confetti and streamers from the Wits & Wagers congratulate button, in the six company colours.
function celebrate({ seed = 0, ribbons = true, sound, colors = CONFETTI } = {}) {
  if (sound && soundOn) { const a = new Audio(sound); a.volume = 0.2; a.play().catch(() => {}); }
  if (REDUCED) return;
  const width = innerWidth, height = innerHeight, layer = document.createElement("div");
  layer.className = "celebrate-layer"; layer.setAttribute("aria-hidden", "true"); document.body.append(layer);
  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement("i"), early = i % 4 === 0, dir = i % 8 === 0 ? -1 : 1;
    const origin = early ? width * (dir < 0 ? 0.1 : 0.9) : Math.random() * width, drift = early ? dir * width * 0.26 : (Math.random() - 0.5) * width * 0.14;
    const sway = 16 + Math.random() * 27, phase = Math.random() * Math.PI * 2, spin = (Math.random() - 0.5) * 980;
    flake.style.background = colors[(i + seed) % colors.length]; layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, f) => { const p = f / 20; return { transform: `translate(${origin + drift * p + sway * Math.sin(p * Math.PI * 7 + phase)}px,${height * (early ? 0.77 : 1.07) * p}px) rotate(${p * spin}deg)`, opacity: p === 1 ? 0 : 1 }; });
    flake.animate(frames, { duration: early ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000, delay: (i % 13) * 21, fill: "both" }).finished.then(() => flake.remove(), () => flake.remove());
  }
  if (ribbons) {
    const canvas = document.createElement("canvas"), scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale; canvas.height = height * scale;
    const ink = canvas.getContext("2d");
    if (ink) {
      ink.scale(scale, scale); ink.lineCap = "round"; ink.lineJoin = "round"; layer.append(canvas);
      const list = Array.from({ length: 14 }, (_, i) => { const left = (i + seed) % 2 === 0; return { x: left ? -8 : width + 8, y: height * (0.48 + Math.random() * 0.3), vx: (left ? 1 : -1) * Math.min(width, 950) * (0.36 + Math.random() * 0.45), vy: -height * (0.46 + Math.random() * 0.47), phase: Math.random() * Math.PI * 2, thickness: 2 + Math.random() * 3, points: [] }; });
      const start = performance.now(); let previous = start;
      const draw = (now) => {
        const age = (now - start) / 1000; if (!layer.isConnected || age >= 4) return;
        const dt = Math.min((now - previous) / 1000, 0.05); previous = now;
        ink.clearRect(0, 0, width, height); ink.globalAlpha = Math.min(1, (4 - age) * 2);
        list.forEach((r, i) => {
          const time = age - i * 0.026; if (time < 0) return;
          r.vx += (Math.sin(time * 7 + r.phase) * 235 - r.vx * 0.7) * dt; r.vy += (height * 0.64 - r.vy * 0.36) * dt;
          r.x += r.vx * dt; r.y += r.vy * dt; r.points.unshift({ x: r.x, y: r.y, time: age });
          while (r.points.at(-1)?.time < age - 0.36) r.points.pop();
          ink.strokeStyle = colors[i % colors.length]; ink.lineWidth = r.thickness; ink.beginPath();
          r.points.forEach((pt, j) => { const curl = Math.sin(time * 9 - j * 0.5 + r.phase) * Math.min(j * 1.3, 13); if (j === 0) ink.moveTo(pt.x, pt.y); else ink.lineTo(pt.x + curl, pt.y + curl * 0.4); });
          ink.stroke();
        });
        requestAnimationFrame(draw);
      };
      requestAnimationFrame(draw);
    }
  }
  setTimeout(() => layer.remove(), 4250);
}

// ---------- HUD ----------
const hat = (c) => `<svg width="18" height="14" viewBox="0 0 24 18"><path d="M3 14a9 9 0 0 1 18 0" fill="${c}" stroke="#231b14" stroke-width="1.6"/><rect x="1" y="13" width="22" height="3.5" rx="1.5" fill="${c}" stroke="#231b14" stroke-width="1.6"/><path d="M12 5v8" stroke="#231b14" stroke-width="1.4"/></svg>`;
const icon = {
  roof: '<svg width="22" height="14" viewBox="0 0 24 16"><path d="M2 9 12 3l10 6v5H2z" fill="#2a2930"/></svg>',
  permit: '<svg width="22" height="14" viewBox="0 0 24 16"><path d="M4 15 7 5h10l3 10z" fill="#b8b2a7" stroke="#6b665e"/><rect x="8" y="6" width="8" height="3" fill="#ffc21a"/></svg>',
  mayor: '<svg width="22" height="14" viewBox="0 0 24 16"><rect x="7" y="1" width="10" height="11" rx="1" fill="#18171b"/><rect x="7" y="9" width="10" height="2" fill="#f2c230"/><rect x="2" y="12" width="20" height="3" rx="1.5" fill="#18171b"/></svg>',
  cancel: '<svg width="22" height="14" viewBox="0 0 24 16"><rect x="5" y="1" width="14" height="14" rx="2" fill="#f5efe6" stroke="#bbb"/><path d="M8 4l8 8M16 4l-8 8" stroke="#d23a2f" stroke-width="2.4"/></svg>',
};
function bigChip(p) {
  if (p.k === "cube") return `<div class="chipbig" style="background:${CO[p.c].color};${CO[p.c].id === "gol" ? "color:#3a2a00" : ""}">${p.v}</div>`;
  if (p.k === "roof") return `<div class="chipbig" style="background:#2a2930;color:#f5c542">${p.v}</div>`;
  if (p.k === "permit") return `<div class="chipbig" style="background:#ffc21a;color:#231b14">${p.v}</div>`;
  return `<div class="chipbig" style="background:${p.k === "mayor" ? "#18171b" : "#f5efe6"}">${icon[p.k]}</div>`;
}
function pieceBlurb(p) {
  if (p.k === "cube") { const o = D.board.certs[p.c]; return o == null ? `Floor cube. The first ${CO[p.c].name} on the board takes its certificate.` : `Floor cube. Scores for ${nameOf(o)} wherever it is the top floor.`; }
  if (p.k === "roof") return "Rooftop. Finishes a building and adds its number.";
  if (p.k === "permit") return `Building permit. Makes one row ${p.v} lot${p.v > 1 ? "s" : ""} longer or shorter.`;
  if (p.k === "mayor") return "Doubles every building in one row, for better or worse.";
  return "Removes one permit from the board for good.";
}
function renderPlayers() {
  const tot = R.buildingScores(D.board, n()), w = live() ? waitingSeat() : null, nd = S.nudge, mine = nd && nd.from === S.you && Date.now() - nudgeAt < 1500;
  $("#players").innerHTML = S.players.map((p, i) => {
    const d = D.players[i] ?? {}, certs = CO.filter((_, c) => D.board.certs[c] === i).map((c) => `<span class="cert ${c.id}" style="--c:${c.color}">${c.name}</span>`).join("") || '<span class="nocert">no certificates</span>';
    const tag = p.bot ? "<em>bot</em>" : p.auto ? "<em>bot cover</em>" : !p.online ? "<em>away</em>" : i === S.you ? "<em>you</em>" : "";
    const human = !p.bot && !p.auto && i !== S.you;
    const extra = w === i && human ? `<button class="nudge" data-act="nudge">Nudge${mine && nd.count > 1 ? ` ×${nd.count}` : ""}</button>` : "";
    const cover = S.isHost && S.phase === "play" && !p.bot && i !== S.you && (!p.online || p.auto) ? `<button class="cover" data-cover="${i}" data-on="${p.auto ? 0 : 1}">${p.auto ? "Stop bot cover" : "Let a bot cover"}</button>` : "";
    return `<div class="pcard ${S.phase === "play" && i === D.turn ? "active" : ""} ${w === i ? "wait" : ""} ${p.online ? "" : "off"}" data-i="${i}" style="--pc:${SEAT_COLORS[i]}">
      <div class="pc-top">${hat(SEAT_COLORS[i])}<b>${esc(p.name)}</b>${tag}<span class="pts ${tot[i] < 0 ? "neg" : ""}" title="Building points if the game ended now">${fmt(tot[i])}</span></div>
      <div class="money"><div class="cheque" title="${d.cash == null ? "Money is private" : "Your cheques"}"><span>CHEQUES</span><b>${d.cash == null ? "$?" : `$${d.cash}M`}</b></div>
        <div class="cheque box" title="${d.stash == null ? "A cash box is never inspected" : "Your cash box: 1 point each at the end"}"><span>BOX</span><b>${d.stash == null ? "sealed" : `$${d.stash}M`}</b></div></div>
      <div class="certs">${certs}${extra}${cover}</div></div>`;
  }).join("");
}
function renderSupply() {
  const b = D.board, offs = new Set(R.offers(b).map(R.pieceKey)), can = canChoose(), sel = D.auction ? R.pieceKey(D.auction.piece) : null;
  const cube = (c, y, x) => { const key = R.pieceKey({ k: "cube", ...c }), ok = offs.has(key); return `<button class="cube ${CO[c.c].id} ${ok ? "end" : ""} ${can && ok ? "can" : ""} ${sel === key ? "sel" : ""}" style="--c:${CO[c.c].color}" data-pick="${key}" ${can && ok ? "" : 'tabindex="-1"'} title="${CO[c.c].name} ${c.v}">${c.v}</button>`; };
  const rows = b.yard.map((slots, y) => `<div class="srow">${slots.map((c, x) => (c ? cube(c, y, x) : '<span class="slot"></span>')).join("")}</div>`).join("");
  const sp = (key, ic, label, sub) => { const ok = offs.has(key); return `<button class="sp ${ok && can ? "can" : ""} ${sel === key ? "sel" : ""}" data-pick="${key}" ${ok ? "" : "disabled"} title="${label}">${ic}${label}<small>${sub}</small></button>`; };
  const where = (v) => (b.spare.permits.includes(v) ? "±" + v + " lots" : b.rows.some((r) => r.permits.some((p) => p.v === v)) ? "placed" : "gone");
  $("#supply").innerHTML = rows + `<div class="specials">
    ${sp("roof", icon.roof, "Roof", b.roofsLeft + " left")}
    ${[1, 2, 3].map((v) => sp("p" + v, icon.permit, "Permit " + v, where(v))).join("")}
    ${sp("mayor", icon.mayor, "Mayor", b.spare.mayor ? "×2 a row" : b.mayor != null ? "row " + (b.mayor + 1) : "gone")}
    ${sp("cancel", icon.cancel, "Cancel", b.spare.cancel ? "−1 permit" : "gone")}</div>`;
}
function describe(e) {
  const P = (p) => esc(R.pieceLabel(p));
  if (e.t === "start") return `New site. ${nameOf(e.by)} ${verb(e.by, "start")}.`;
  if (e.t === "stash") return `${nameOf(e.by)} ${verb(e.by, "stash")} $1M in the cash box.`;
  if (e.t === "pick") return `${nameOf(e.by)} ${verb(e.by, "auction")} ${P(e.piece)}.`;
  if (e.t === "bid") return `${nameOf(e.by)} ${verb(e.by, "bid")} $${e.amount}M.`;
  if (e.t === "pass") return `${nameOf(e.by)} ${e.by === S.you ? "pass" : "passes"}.`;
  if (e.t === "free") return `Everyone passed: ${nameOf(e.by)} ${verb(e.by, "take")} it free.`;
  if (e.t === "sold") return `${nameOf(e.by)} ${verb(e.by, "sell")} to ${nameOf(e.to)} for $${e.amount}M.`;
  if (e.t === "kept") return `${nameOf(e.by)} ${verb(e.by, "keep")} it, paying ${nameOf(e.to)} $${e.amount}M.`;
  if (e.t === "discard") return `${P(e.piece)} leaves the game.`;
  if (e.t === "place") {
    const t = e.target, row = `row ${t.row + 1}`, bits = [];
    if (e.piece.k === "cube" || e.piece.k === "roof") bits.push(`${nameOf(e.by)}: ${P(e.piece)} on ${row}, lot ${t.lot + 1}.`);
    else if (e.piece.k === "permit") bits.push(`${nameOf(e.by)}: Permit ${e.piece.v} makes ${row} ${t.req} lots long.`);
    else if (e.piece.k === "mayor") bits.push(`${nameOf(e.by)} ${verb(e.by, "send")} the Mayor to ${row}.`);
    else bits.push(`${nameOf(e.by)} ${verb(e.by, "cancel")} permit ${t.v}: ${row} is ${t.req} lots long.`);
    if (e.cert != null) bits.push(`${CO[e.cert].name} certificate won.`);
    for (const r of e.completed) bits.push(`Row ${r + 1} is complete!`);
    for (const r of e.reopened) bits.push(`Row ${r + 1} is open again.`);
    return bits.join(" ");
  }
  return "";
}
function renderAuction() {
  const au = D.auction, me = S.players[S.you], cashNow = me?.cash ?? 0;
  let h = "";
  if (S.phase === "over" && !playing) {
    const r = S.result;
    h = `<p class="hint big"><b>${r.winners.map(nameOf).join(" & ")} ${r.winners.length === 1 && r.winners[0] !== S.you ? "wins" : "win"}.</b> ${endText(r.why)}</p>
      <div class="targets"><button class="btn primary" data-act="results">Final tally</button><button class="btn cheer" data-act="cheer" style="position:relative">Congratulate</button>
      ${S.isHost ? '<button class="btn" data-act="start">Rematch</button>' : '<p class="hint">The host can start a rematch.</p>'}</div>`;
  } else if (S.phase !== "play") h = "";
  else if (D.stage === "choose" || D.stage === "placed") {
    if (canChoose()) h = `<p class="hint big"><b>Your turn to auction.</b> Pick a cube from either end of a yard row, a rooftop, a permit, the Mayor or the Cancel cube: tap it here or on the glowing piece in the yard.</p>
      <button class="btn wide" data-act="stash" ${S.stashed || cashNow < 1 ? "disabled" : ""}>Stash $1M first<small>${S.stashed ? "done this turn" : "illegal earnings: 1 point at the end, never spendable again"}</small></button>`;
    else h = `<p class="hint">${nm(D.turn)} ${D.turn === S.you ? "are" : "is"} sizing up the yard...</p>`;
  } else if (au) {
    const p = au.piece, a = D.turn, order = Array.from({ length: n() - 1 }, (_, k) => (a + 1 + k) % n()), thinking = D.stage === "bid" ? order[au.bids.length] : null;
    h += `<div class="lot">${bigChip(p)}<div class="meta"><b>${esc(R.pieceLabel(p))}</b><span>${pieceBlurb(p)}</span></div></div>`;
    h += `<p class="hint" style="margin-top:0">Auctioneer ${nm(a)}. Each rival bids once, clockwise.</p>`;
    h += `<ul class="bids">${order.map((s) => { const b = au.bids.find((x) => x.seat === s), st = b ? (b.amount ? "bid" : "pass") : s === thinking ? "thinking" : "waiting"; return `<li class="${st} ${b?.amount && au.high?.seat === s ? "high" : ""}"><span class="dot" style="--pc:${SEAT_COLORS[s]}"></span>${nameOf(s)}<em>${st === "bid" ? `$${b.amount}M` : st === "pass" ? "pass" : st === "thinking" ? "thinking" : "-"}</em></li>`; }).join("")}</ul>`;
    if (canBid()) {
      const min = (S.auction.high?.amount ?? 0) + 1;
      if (cashNow < min) h += `<p class="hint">You cannot top $${min - 1}M with $${cashNow}M.</p><button class="btn primary wide" data-act="pass">Pass</button>`;
      else { myBid = clamp(myBid, min, cashNow); h += `<div class="bidbox"><button class="btn" data-act="dec" aria-label="Lower">−</button><b>$${myBid}M</b><button class="btn" data-act="inc" aria-label="Raise">+</button></div>
        <div class="row2"><button class="btn primary" data-act="bid">Bid $${myBid}M</button><button class="btn" data-act="pass">Pass</button></div><p class="hint">You hold $${cashNow}M. One bid only.</p>`; }
    } else if (canDecide()) {
      const hb = S.auction.high;
      h += `<p class="hint">High bid: ${nm(hb.seat)} at $${hb.amount}M. Sell it to them, or keep it and pay them the same.</p>
        <div class="row2"><button class="btn primary" data-act="sell">Sell<small>you collect $${hb.amount}M</small></button>
        <button class="btn" data-act="keep" ${cashNow < hb.amount ? "disabled" : ""}>Keep<small>${cashNow < hb.amount ? `you only have $${cashNow}M` : `pay ${esc(S.players[hb.seat].name.split(" ")[0])} $${hb.amount}M`}</small></button></div>`;
    } else if (D.stage === "decide" || (D.stage === "bid" && au.bids.length === order.length && au.high)) h += `<p class="hint">${nm(a)} ${a === S.you ? "weigh" : "weighs"} it: sell to ${nm(au.high.seat)} or keep...</p>`;
    if (note) h += `<p class="hint"><b>${note}</b></p>`;
    if (canPlace()) {
      const ts = R.targets(S.board, S.auction.piece);
      h += `<p class="hint">Tap a glowing spot on the site, or choose:</p><div class="targets">${ts.map((t, i) => `<button class="btn" data-target="${i}">${esc(R.targetLabel(S.board, S.auction.piece, t))}</button>`).join("")}
        ${R.canDiscard(S.auction.piece) ? '<button class="btn" data-act="discard">Remove it from the game instead</button>' : ""}</div>`;
    } else if (D.stage === "place" && au.winner != null) h += `<p class="hint">${nm(au.winner)} ${au.winner === S.you ? "are" : "is"} choosing a spot...</p>`;
    if (D.stage === "crane") h += `<div class="cranebusy"><svg width="34" height="26" viewBox="0 0 34 26"><path d="M4 25V4h2v21M2 4h30M5 4l6-3 21 3M26 4v9" stroke="#231b14" stroke-width="2" fill="none"/><rect x="23" y="13" width="6" height="6" fill="#ffc21a" stroke="#231b14"/></svg>The crane is moving ${esc(R.pieceLabel(p))}...</div>`;
  } else if (note) h = `<p class="hint"><b>${note}</b></p>`;
  const log = S.events.filter((e) => e.seq <= shownSeq).map(describe).filter(Boolean).slice(-5);
  if (S.phase !== "lobby") h += `<div class="log">${log.map((l) => `<div>${l}</div>`).join("")}</div>`;
  $("#auction").innerHTML = h;
  $("#turnNo").textContent = S.phase === "play" ? `${24 - D.board.yard.flat().filter(Boolean).length}/24 cubes out` : "";
}
function renderRows() {
  $("#rowsBar").innerHTML = D.board.rows.map((row, r) => {
    const comp = R.rowComplete(row), sc = R.rowScores(D.board, r, n()), req = R.requirement(row), roofed = row.lots.filter((l) => l.roof).length;
    const prog = Array.from({ length: req }, (_, i) => { const l = row.lots[i]; return `<i class="${l ? (l.roof ? "r" : "b") : ""}"></i>`; }).join("");
    return `<div class="rowcard panel ${comp ? "done" : ""}" data-row="${r}"><div class="rc-h"><b>Row ${r + 1}</b>${D.board.mayor === r ? '<span class="tag">MAYOR ×2</span>' : ""}${row.permits.map((p) => `<span class="tag permit">PERMIT ${p.sign > 0 ? "+" : "−"}${p.v}</span>`).join("")}${comp ? '<span class="stamp">COMPLETE</span>' : ""}</div>
      <div class="prog">${prog}</div><div class="rc-sub">${row.lots.length}/${req} built · ${roofed} roofed · ${comp ? "scores +" : "scores −"}</div>
      <div class="rc-sc">${sc.map((v, i) => `<span style="--pc:${SEAT_COLORS[i]}" class="${v < 0 ? "neg" : v > 0 ? "pos" : ""}" title="${esc(S.players[i].name)}">${fmt(v)}</span>`).join("")}</div></div>`;
  }).join("");
}
function banner() {
  let t = "";
  if (S.phase === "lobby") t = "Waiting in the site office";
  else if (S.phase === "over" && !playing) t = "Site closed. The final tally is in.";
  else {
    const a = D.turn, au = D.auction, who = (i) => `<span class="dot" style="--pc:${SEAT_COLORS[i]}"></span><b>${nameOf(i)}</b>`;
    if (!au) t = `${who(a)} ${canChoose() ? ": pick a piece to auction" : a === S.you ? "are picking a piece" : "is picking a piece"}`;
    else if (D.stage === "bid") t = canBid() ? `${who(S.you)}: bid or pass on ${esc(R.pieceLabel(au.piece))}` : `${who(a)} ${verb(a, "auction")} ${esc(R.pieceLabel(au.piece))}`;
    else if (D.stage === "decide") t = `${who(a)}: sell or keep`;
    else t = `${who(au.winner ?? a)} · ${verb(au.winner ?? a, "build")} with ${esc(R.pieceLabel(au.piece))}`;
  }
  $("#banner").innerHTML = t;
}
function renderLobby() {
  const el = $("#lobby"), show = S.phase === "lobby";
  el.hidden = !show; if (!show) return;
  const host = S.isHost, k = n();
  $("#lobbyCard").innerHTML = `<h3>Site office <small>2 to 5 tycoons</small></h3><h2>Room <span class="code">${S.code}</span></h2>
    <ul class="seats">${S.players.map((p, i) => `<li><span class="dot" style="--pc:${SEAT_COLORS[i]}"></span><b>${esc(p.name)}${i === S.you ? " (you)" : ""}</b>${p.bot ? "<em>bot</em>" : p.host ? "<em>host</em>" : p.online ? "" : "<em>away</em>"}${host && i !== S.you ? `<button class="btn sm" data-kick="${i}">Remove</button>` : ""}</li>`).join("")}
    ${Array.from({ length: 5 - k }, () => `<li class="empty">open seat</li>`).join("")}</ul>
    <div class="rowbtns"><button class="btn" data-act="copy">Copy invite link</button>${host ? `<button class="btn" data-act="addBot" ${k >= 5 ? "disabled" : ""}>Add a bot</button><button class="btn primary" data-act="start" ${k < 2 ? "disabled" : ""}>Break ground</button>` : ""}</div>
    <p class="hint" style="margin-bottom:0">${host ? (k < 2 ? "Share the code, or add a bot, to fill a second seat." : "Everyone starts with $12M in cheques.") : "Waiting for the host to start."}</p>
    <p class="fine">${LEGAL}</p>`;
}
function render() {
  if (!S || !D) return;
  $("#roomTag").textContent = `Room ${S.code}`;
  renderLobby(); renderPlayers(); renderSupply(); renderAuction(); renderRows(); banner();
  if (canPlace()) { const key = R.pieceKey(S.auction.piece) + "|" + S.seq; if (render.shown !== key) { render.shown = key; showMarkers(S.auction.piece, R.targets(S.board, S.auction.piece)); if (PHONE()) overview(); else focus(new V3(1, 0, 0), 0.96); } }
  else if (markers.length) { clearMarkers(); render.shown = null; }
}
const endText = (why) => (why === "rows" ? "Two rows are complete, and the third is torn down." : why === "roofs" ? "The last rooftop is placed, so no building can be finished." : "Nothing is left that could finish a building.");
function resultsHTML() {
  const r = S.result; if (!r) return "";
  const rows = [...r.rows].sort((a, b) => b.score - a.score || b.checks - a.checks);
  return `<h3>Final tally <small>ties go to the most cheques</small></h3><h2>${r.winners.map(nameOf).join(" & ")} ${r.winners.length === 1 && r.winners[0] !== S.you ? "tops the skyline" : "top the skyline"}!</h2>
    <p>${endText(r.why)}</p>
    ${rows.map((x) => `<div class="stand ${r.winners.includes(x.seat) ? "win" : ""}">${hat(SEAT_COLORS[x.seat])}<b>${nameOf(x.seat)}<small>buildings ${fmt(x.buildings)} · cash box +${x.stash}</small></b><span class="pts ${x.score < 0 ? "neg" : ""}">${fmt(x.score)}</span><span class="m">$${x.checks}M<small>cheques</small></span></div>`).join("")}
    <div class="rowsum">${r.board.map((b, i) => `<div><b>Row ${i + 1}: ${b.complete ? "complete" : "torn down"}</b>${b.scores.map((v, s) => (v ? `${nameOf(s)} ${fmt(v)}` : "")).filter(Boolean).join(", ") || "no points"}</div>`).join("")}</div>
    <div class="foot"><button class="btn cheer" data-act="cheer">Congratulate</button>${S.isHost ? '<button class="btn primary" data-act="start">Rematch</button>' : ""}<button class="btn" data-act="close">Close</button></div>`;
}
const LEGAL = `Not affiliated with Capstone Games. Made using AI assistance. Please support the original creators and buy the game here: <a href="https://capstone-games.com/board-games/the-estates/" target="_blank" rel="noopener noreferrer">capstone-games.com</a>`;
const RULES = `<h3>How to play <small>The Estates, by Klaus Zoch</small></h3>
  <p>Three rows of buildings go up between Main Street and the river. When two rows are complete the game ends: buildings in complete rows score plus, buildings in the unfinished row score minus.</p>
  <h4>Your turn</h4><ul><li>You may first stash $1M in your cash box. It is worth 1 point at the end and can never be spent.</li><li>Pick one piece and auction it: a floor cube from either end of a yard row, a rooftop, a building permit, the Mayor or the Cancel cube.</li><li>Going clockwise, every other player bids once, higher than the last bid, or passes. Nobody can bid more than they hold.</li><li>You then sell it to the high bidder, who pays you, or keep it and pay the high bidder that amount. If everyone passed, it is yours for free.</li><li>Whoever ends up with the piece places it at once.</li></ul>
  <h4>Building</h4><ul><li>Each row starts 4 lots long and fills from the street with no gaps.</li><li>A cube stacks only on a higher number, up to 6 floors. The 5 pale white-dirt lots hold one cube.</li><li>The first cube of a colour on the board wins that company's certificate.</li><li>A rooftop finishes a building. Nothing goes on a rooftop.</li><li>A permit makes a row 1, 2 or 3 lots longer or shorter, out into the meadow if need be. It stands on the lot just past the row's end. It cannot cut a row below the lots already built on.</li><li>The Mayor doubles one row. The Cancel cube removes one permit. Permits, the Mayor and the Cancel cube may be thrown away instead of placed.</li></ul>
  <h4>Scoring</h4><ul><li>A row is complete when it is built to its full length and every building has a rooftop.</li><li>A building scores for whoever holds the certificate of its top floor: every floor plus the rooftop.</li><li>Add $1M per cheque in your cash box. Ties go to the most cheques, cash box included.</li><li>Money is private. Other players see only what you bid and pay.</li></ul>
  <p class="fine">${LEGAL}</p>
  <div class="foot"><button class="btn primary" data-act="close">Got it</button></div>`;
$("#rulesBtn").onclick = () => openModal(RULES);
$("#roomTag").onclick = () => copyInvite($("#roomTag"));

// ---------- input ----------
document.addEventListener("click", (e) => {
  const pick = e.target.closest("[data-pick]"); if (pick && !pick.disabled) { if (canChoose()) send({ type: "pick", key: pick.dataset.pick }); return; }
  const tg = e.target.closest("[data-target]"); if (tg) { const t = R.targets(S.board, S.auction.piece)[Number(tg.dataset.target)]; if (t && canPlace()) send({ type: "place", target: t }); return; }
  const kick = e.target.closest("[data-kick]"); if (kick) { send({ type: "kick", seat: Number(kick.dataset.kick) }); return; }
  const cover = e.target.closest("[data-cover]"); if (cover) { send({ type: "cover", seat: Number(cover.dataset.cover), on: cover.dataset.on === "1" }); return; }
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "close") closeModal();
  else if (a === "retake") { closeModal(); connect(); }
  else if (a === "copy") copyInvite(b);
  else if (a === "results") openModal(resultsHTML());
  else if (a === "cheer") send({ type: "congrats" });
  else if (a === "inc" || a === "dec") { myBid += a === "inc" ? 1 : -1; renderAuction(); }
  else if (a === "bid") { if (canBid()) send({ type: "bid", amount: myBid }); }
  else if (a === "pass") { if (canBid()) send({ type: "pass" }); }
  else if (a === "stash") { if (canChoose()) send({ type: "stash" }); }
  else if (a === "sell" || a === "keep") { if (canDecide()) send({ type: a }); }
  else if (a === "discard") { if (canPlace()) send({ type: "discard" }); }
  else { send({ type: a }); if (a === "start") closeModal(); }
});

await Promise.race([document.fonts.load(FONT), sleep(1500)]);
// Test hook: step the site by hand, for drivers whose browser does not paint on its own.
window.__estates = { async advance(seconds) { manual = true; for (let t = 0; t < seconds; t += 0.05) { tick(0.05); await null; await null; } }, release() { manual = false; } };
paintLots();
fit();
requestAnimationFrame(frame);
boot();

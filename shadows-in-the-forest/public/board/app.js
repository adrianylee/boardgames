// Shadows in the Forest: 3D pastel client (three.js r128 global + the shared map module).
import * as M from "./shared/map.js";
const { STONES, NEXT, RED, HIDERS, TOUCH } = M;
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>';
const NUDGE_WINDOW = 1500;
// Moved here from a hub lobby table: the lobby page owns the banner and invites, as on the live game.
if (parent !== window) document.head.insertAdjacentHTML("beforeend", "<style>.topbar, [data-act=copy] { display: none !important; }</style>");
let S = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, first = true, skew = 0, lastNudge = 0, nudgeAt = 0, sentTimeout = false;
let soundOn = localStorage.getItem("sf-sound") !== "off", sel = null, safeZones = true, lightKey = "";
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "sfb-seat-" + c;
async function post(path, body) { const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "Something went wrong."); return j; }
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/board/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT); if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/b/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; };
  sock.onmessage = (e) => { if (e.data === "pong") return; const m = JSON.parse(e.data); if (m.type === "state") onState(m.state); else if (m.type === "error") toast(esc(m.message)); };
  sock.onclose = (e) => { if (ws !== sock) return; if (e.code === 4001) return modal(`<h2>Seat opened elsewhere</h2><p>This seat is open in another tab.</p><div class="foot"><button class="btn primary" data-act="retake">Play here</button></div>`); retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++)); };
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); });
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); };
async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/b/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("sf-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the forest" : "Start a forest"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => { e.preventDefault(); const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim(); localStorage.setItem("sf-name", name); try { enter(await post(code ? `/api/b/${code}/join` : "/api/b/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; } };

// ---------- sound ----------
let actx = null;
const AC = () => { try { actx ??= new AudioContext(); if (actx.state === "suspended") actx.resume(); return actx; } catch { return null; } };
function tone(f, at = 0, dur = 0.2, type = "triangle", g = 0.08, f2 = 0) { if (!soundOn || !AC()) return; const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur + 0.05); }
function noise(at, dur, g, f, type = "bandpass", q = 1) { if (!soundOn || !AC()) return; const t = actx.currentTime + at, b = actx.createBuffer(1, Math.ceil(actx.sampleRate * dur), actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2; const s = actx.createBufferSource(), fl = actx.createBiquadFilter(), v = actx.createGain(); s.buffer = b; fl.type = type; fl.frequency.value = f; fl.Q.value = q; v.gain.value = g; s.connect(fl).connect(v).connect(actx.destination); s.start(t); }
const sfx = {
  step: () => { noise(0, 0.12, 0.5, 300, "lowpass"); tone(190, 0, 0.12, "sine", 0.12, 140); },
  walk: (n = 3) => { for (let i = 0; i < n; i++) noise(i * 0.16, 0.05, 0.25, 900 + Math.random() * 300, "bandpass", 3); },
  punch: () => { noise(0, 0.08, 0.6, 2400); tone(160, 0, 0.18, "sine", 0.4, 60); noise(0.03, 0.2, 0.25, 600, "lowpass"); },
  whoosh: () => noise(0, 0.3, 0.25, 1400, "bandpass", 0.8),
  freeze: () => { [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, i * 0.05, 0.5, "sine", 0.05)); noise(0, 0.5, 0.18, 6000, "highpass"); },
  thaw: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.4, "triangle", 0.07)),
  roll: () => { for (let i = 0; i < 8; i++) noise(i * 0.07, 0.04, 0.35, 1800 + Math.random() * 1500, "bandpass", 4); },
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.12, 0.5, "triangle", 0.09)),
  bell: () => [0, 0.22].forEach((a) => tone(1046, a, 0.5, "sine", 0.1)),
  tick: () => tone(1400, 0, 0.04, "square", 0.03), turn: () => { tone(660, 0, 0.15, "triangle", 0.07); tone(880, 0.12, 0.25, "triangle", 0.07); },
};
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("sf-sound", soundOn ? "on" : "off"); $("#soundBtn").classList.toggle("on", soundOn); };
$("#soundBtn").classList.toggle("on", soundOn);

// ---------- three.js scene ----------
const canvas = $("#scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
let rot = Math.PI / 4, rotView = rot, pan = { x: 0, z: 0 };
function resize() { const w = innerWidth, h = innerHeight, s = 15.5; renderer.setSize(w, h, false); camera.left = (-s * w) / h; camera.right = (s * w) / h; camera.top = s; camera.bottom = -s; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();
const amb = new THREE.AmbientLight(0x7fa3bf, 0.28), hemi = new THREE.HemisphereLight(0xfff3e0, 0x55707a, 0.18);
scene.add(amb, hemi);
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, metalness: 0, ...extra });
const shadowy = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
function rng(seed) { let x = seed; return () => ((x = (x * 16807) % 2147483647) / 2147483647); }
// Board
{
  const shape = new THREE.Shape(); M.BOARD.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.0, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.3, bevelThickness: 0.22, curveSegments: 4 });
  geo.rotateX(-Math.PI / 2);
  const board = new THREE.Mesh(geo, [mat(0x7dbb8a), mat(0xe9cfa3)]); board.position.y = -1.22; board.receiveShadow = true; scene.add(board);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(24, 21, 0.7, 14), mat(0xd9b98a)); base.scale.z = 0.72; base.position.y = -1.7; scene.add(base);
}
// Stones
const stoneMesh = new Map();
{
  const r = rng(5), cols = { stone: 0xf2efe6, moss: 0x9ccf72, red: 0xe0614f };
  for (const s of STONES) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.5, 0.14, 7), mat(cols[s.kind]));
    m.position.set(s.x, 0.04, s.z); m.rotation.y = r() * 3; m.scale.set(0.92 + r() * 0.2, 1, 0.88 + r() * 0.2); m.receiveShadow = true; m.userData.stone = s.id;
    if (s.kind === "moss") { const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.16, 5, 4), mat(0x7fbf5a)); tuft.position.set(0.15, 0.1, -0.1); tuft.scale.y = 0.5; m.add(tuft); }
    scene.add(m); stoneMesh.set(s.id, m);
  }
}
// Hiding places (foliage reaches the ground so the drawn shadow matches the rule)
const hiderMeshes = [];
{
  const leaf = [0x6fae6a, 0x8cc47a, 0x5c9a5f];
  for (const h of HIDERS) {
    const g = new THREE.Group(); g.position.set(h.x, 0, h.z); g.rotation.y = (h.x * 3 + h.z) % 6.28;
    if ("LMS".includes(h.type)) {
      const tiers = h.type === "L" ? 4 : h.type === "M" ? 3 : 2;
      for (let k = 0; k < tiers; k++) { const rr = h.r * (1 - k * 0.2), hh = h.h * 0.45, c = shadowy(new THREE.Mesh(new THREE.ConeGeometry(rr, hh, 7), mat(leaf[k % 3]))); c.position.y = hh / 2 + k * (h.h - hh) / Math.max(1, tiers - 1); c.rotation.y = k * 0.5; g.add(c); }
    } else if (h.type === "R") {
      const r = rng(h.id + 3);
      for (let k = 0; k < 5; k++) { const s = h.r * (0.45 + r() * 0.3), m = shadowy(new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat(k % 2 ? 0xc9c3b8 : 0xb8b1a5))); const a = (k / 5) * 6.28; m.position.set(Math.cos(a) * h.r * 0.45, s * 0.8 + (k === 4 ? h.h * 0.45 : 0), Math.sin(a) * h.r * 0.45); if (k === 4) m.position.set(0, h.h - s * 0.8, 0); m.scale.y = 1.25; m.rotation.set(r() * 3, r() * 3, r() * 3); g.add(m); }
    } else {
      const s = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(h.r * 0.9, h.r, h.h, 9), mat(0xb07d55))); s.position.y = h.h / 2; g.add(s);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(h.r * 0.88, h.r * 0.88, 0.03, 9), mat(0xe2c08f)); top.position.y = h.h + 0.01; g.add(top);
    }
    scene.add(g); hiderMeshes.push(g);
  }
}
// Grass, flowers and the glow-in-the-dark die
{
  const r = rng(11);
  for (let i = 0; i < 260; i++) {
    const x = (r() - 0.5) * 38, z = (r() - 0.5) * 26;
    if (!M.inBoard(x, z, 0.6) || STONES.some((s) => Math.hypot(s.x - x, s.z - z) < 0.7) || HIDERS.some((h) => Math.hypot(h.x - x, h.z - z) < h.r + 0.3)) continue;
    const c = shadowy(new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 4), mat(i % 3 ? 0x8fcd7c : 0xa5d68a))); c.position.set(x, 0.15, z); scene.add(c);
    if (i % 9 === 0) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.08, 5, 4), mat([0xffb3c7, 0xfff27a, 0xe1c6ff][i % 3])); f.position.set(x + 0.15, 0.08, z); scene.add(f); }
  }
  const die = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshStandardMaterial({ color: 0xe9ffd0, emissive: 0x9cff7a, emissiveIntensity: 0.2 })));
  die.position.set(17.8, 0.3, 4.5); die.rotation.y = 0.5; scene.add(die);
}
// Exact safe-zone map (the rules' light test, drawn over the board)
const SZ = { x0: -20.5, z0: -14.5, w: 164, h: 116, c: 0.25 };
const szCanvas = document.createElement("canvas"); szCanvas.width = SZ.w; szCanvas.height = SZ.h;
const szTex = new THREE.CanvasTexture(szCanvas); szTex.magFilter = THREE.LinearFilter;
const szPlane = new THREE.Mesh(new THREE.PlaneGeometry(SZ.w * SZ.c, SZ.h * SZ.c), new THREE.MeshBasicMaterial({ map: szTex, transparent: true, depthWrite: false }));
szPlane.rotation.x = -Math.PI / 2; szPlane.position.set(SZ.x0 + (SZ.w * SZ.c) / 2, 0.025, SZ.z0 + (SZ.h * SZ.c) / 2); szPlane.renderOrder = 2; scene.add(szPlane);
function drawSafeZones(L) {
  const ctx = szCanvas.getContext("2d"), img = ctx.createImageData(SZ.w, SZ.h);
  for (let j = 0; j < SZ.h; j++) for (let i = 0; i < SZ.w; i++) {
    const x = SZ.x0 + (i + 0.5) * SZ.c, z = SZ.z0 + (j + 0.5) * SZ.c, k = (j * SZ.w + i) * 4;
    if (M.walkable(x, z) && !M.bodyLit(L, x, z)) { img.data[k] = 40; img.data[k + 1] = 52; img.data[k + 2] = 110; img.data[k + 3] = 95; }
  }
  ctx.putImageData(img, 0, 0); szTex.needsUpdate = true;
}
// Lantern
const lantern = new THREE.Group();
{
  const base = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.26, 10), mat(0xc8302a, { roughness: 0.5 }))); base.position.y = 0.13; lantern.add(base);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.58, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 1.7, roughness: 0.2 })); glass.position.y = 0.55; lantern.add(glass);
  const cap = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 0.2, 10), mat(0xc8302a, { roughness: 0.5 }))); cap.position.y = 0.94; lantern.add(cap);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 3), mat(0xffffff)); arrow.rotation.x = Math.PI / 2; arrow.position.set(0, 1.1, 0.12); lantern.add(arrow);
}
const lamp = new THREE.PointLight(0xffd9a0, 2.5, 70, 1.15); lamp.position.y = M.LIGHT_Y; lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.bias = -0.004; lamp.shadow.radius = 3; lamp.shadow.camera.near = 0.2;
lantern.add(lamp); lantern.visible = false; scene.add(lantern);
const hops = []; let hop = null;
// Highlight rings for the Seeker's next stones / hide zones
const ringGeo = new THREE.RingGeometry(0.55, 0.72, 28);
const ringPool = [];
function setRings(list) {
  while (ringPool.length < list.length) { const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; scene.add(m); ringPool.push(m); }
  ringPool.forEach((m, i) => { const r = list[i]; m.visible = !!r; if (r) { m.position.set(r.x, 0.14, r.z); m.scale.setScalar(r.s ?? 1); m.material.color.setHex(r.c ?? 0xffe08a); } });
}
// Path preview dots
const dotGeo = new THREE.SphereGeometry(0.07, 6, 4), dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff }), dots = [];
const marker = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.42, 24), new THREE.MeshBasicMaterial({ color: 0x8cffb0, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false })); marker.rotation.x = -Math.PI / 2; marker.visible = false; scene.add(marker);
function showPath(pts, okColor) {
  let n = 0;
  if (pts) for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], d = Math.hypot(b.x - a.x, b.z - a.z); for (let t = 0; t < d; t += 0.45) { if (!dots[n]) { dots[n] = new THREE.Mesh(dotGeo, dotMat); scene.add(dots[n]); } dots[n].position.set(a.x + ((b.x - a.x) * t) / d, 0.1, a.z + ((b.z - a.z) * t) / d); dots[n].visible = true; n++; } }
  for (let k = n; k < dots.length; k++) dots[k].visible = false;
  marker.material.color.setHex(okColor);
}

// ---------- Shadowlings ----------
const shMesh = new Map();
function makeShadowling(sh) {
  const owner = S.players[sh.owner], g = new THREE.Group(), body = new THREE.Group(), hopG = new THREE.Group();
  const blobMat = mat(0x2b2d3a, { roughness: 0.6 }), blob = shadowy(new THREE.Mesh(new THREE.SphereGeometry(0.4, 9, 7), blobMat)); blob.scale.set(1, 1.25, 0.95); blob.position.y = 0.5; body.add(blob);
  for (const sx of [-1, 1]) { const ear = shadowy(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 5), blobMat)); ear.position.set(0.21 * sx, 0.98, 0); ear.rotation.z = -0.25 * sx; body.add(ear); const foot = shadowy(new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), blobMat)); foot.position.set(0.17 * sx, 0.07, 0.1); foot.scale.y = 0.6; body.add(foot); }
  const arms = [-1, 1].map((sx) => { const a = shadowy(new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), blobMat)); a.position.set(0.42 * sx, 0.48, 0.05); body.add(a); return a; });
  const mask = new THREE.Group(), maskFace = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 7), mat(0xffffff, { roughness: 0.4 })); maskFace.scale.set(1.05, 0.62, 0.42); mask.add(maskFace);
  const eyes = [-1, 1].map((sx) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), mat(0x111111, { roughness: 0.3 })); e.position.set(0.12 * sx, 0.02, 0.12); e.scale.set(1, 1.3, 0.5); mask.add(e); return e; });
  mask.position.set(0, 0.68, 0.29); body.add(mask);
  const iceEyes = [-1, 1].map((sx) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff })); e.position.set(0.12 * sx, 0.7, 0.36); e.visible = false; body.add(e); return e; });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 24), new THREE.MeshBasicMaterial({ color: owner?.color ?? "#ffffff", side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  const reach = new THREE.Mesh(new THREE.RingGeometry(TOUCH - 0.04, TOUCH, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.5, depthWrite: false })); reach.rotation.x = -Math.PI / 2; reach.position.y = 0.05; reach.visible = false; g.add(reach);
  hopG.add(body); g.add(hopG); g.position.set(sh.x, 0, sh.z); g.userData.sid = sh.id; scene.add(g);
  return { g, body, hopG, blobMat, mask, eyes, iceEyes, arms, ring, reach, pos: { x: sh.x, z: sh.z }, queue: [], slide: null, lunge: 0, phase: Math.random() * 6, frozen: false, face: 0 };
}
function setFrozen(m, f) {
  m.frozen = f; m.mask.visible = !f; m.iceEyes.forEach((e) => (e.visible = f));
  m.blobMat.color.setHex(f ? 0x9fd3ff : 0x2b2d3a); m.blobMat.emissive.setHex(f ? 0x2a6f9f : 0x000000);
}
function syncShadowlings() {
  const seen = new Set();
  for (const sh of S.sh) {
    if (sh.x == null) continue; seen.add(sh.id);
    let m = shMesh.get(sh.id); if (!m) { m = makeShadowling(sh); shMesh.set(sh.id, m); }
    if (m.frozen !== sh.frozen && !m.slide) setFrozen(m, sh.frozen);
    m.ring.material.color.set(S.players[sh.owner]?.color ?? "#fff");
    m.ring.material.opacity = sel === sh.id ? 1 : 0.6; m.ring.scale.setScalar(sel === sh.id ? 1.25 : 1);
    m.reach.visible = sel === sh.id && S.phase === "shadows";
  }
  for (const [id, m] of shMesh) if (!seen.has(id)) { scene.remove(m.g); shMesh.delete(id); }
}

// ---------- camera input ----------
let down = null, hoverT = 0;
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, b: e.button, rot, pan: { ...pan }, moved: false }; canvas.setPointerCapture(e.pointerId); AC(); });
canvas.addEventListener("pointermove", (e) => {
  if (down) {
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (Math.hypot(dx, dy) > 6) down.moved = true;
    if (down.moved && down.b === 0) rot = down.rot + dx * 0.006;
    if (down.moved && down.b !== 0) {
      // Pan in screen space: right-drag moves the forest under the cursor.
      const k = 31 / innerHeight / camera.zoom, fx = -Math.cos(rot), fz = -Math.sin(rot), rx = -fz, rz = fx;
      pan.x = down.pan.x - dx * k * rx + dy * k * fx * 1.4; pan.z = down.pan.z - dx * k * rz + dy * k * fz * 1.4;
    }
    return;
  }
  if (performance.now() - hoverT > 90) { hoverT = performance.now(); hover(e); }
});
canvas.addEventListener("pointerup", (e) => { const d = down; down = null; if (d && !d.moved && d.b === 0) click(e); });
canvas.addEventListener("wheel", (e) => { camera.zoom = Math.max(0.7, Math.min(3.2, camera.zoom * (e.deltaY > 0 ? 0.9 : 1.1))); camera.updateProjectionMatrix(); }, { passive: true });
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function aim(e) { ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); }
function groundAt(e) { aim(e); const p = new THREE.Vector3(); return ray.ray.intersectPlane(ground, p) ? { x: p.x, z: p.z } : null; }
function shAt(e) { aim(e); const hit = ray.intersectObjects([...shMesh.values()].map((m) => m.g), true)[0]; let o = hit?.object; while (o && o.userData.sid == null) o = o.parent; return o?.userData.sid ?? null; }
function stoneAt(e) { const g = groundAt(e); if (!g) return null; let best = null, bd = 0.75; for (const s of STONES) { const d = Math.hypot(s.x - g.x, s.z - g.z); if (d < bd) { bd = d; best = s.id; } } return best; }

// ---------- game helpers ----------
const now = () => Date.now() - skew;
const me = () => S.players[S.you];
const pname = (i) => (i === S.you ? "You" : esc(S.players[i]?.name ?? "?"));
const mine = (sh) => sh && sh.owner === S.you;
const L = () => (S.lantern ? STONES[S.lantern.at] : null);
function validNext() { const at = S.lantern.at, prev = S.lantern.prev; return NEXT[at].filter((n) => n !== prev || STONES[at].kind === "moss"); }
const seekerCanStep = () => S.isSeeker && S.phase === "seek" && S.roll && !S.roll.needRoll && S.roll.left > 0;
function autoSelect() {
  const own = S.sh.filter((x) => mine(x));
  if (S.phase === "hide") { if (!own.some((x) => x.id === sel && x.x == null)) sel = own.find((x) => x.x == null)?.id ?? null; }
  else if (S.phase === "shadows") { if (!own.some((x) => x.id === sel && !x.frozen)) sel = own.find((x) => !x.frozen)?.id ?? null; }
  else sel = null;
}
function hover(e) {
  if (!S || S.isSeeker) { marker.visible = false; showPath(null); return; }
  const p = groundAt(e); if (!p || sel == null) { marker.visible = false; showPath(null); return; }
  const Lt = L(); if (!Lt) return;
  marker.position.set(p.x, 0.12, p.z); marker.visible = S.phase === "hide" || S.phase === "shadows";
  if (S.phase === "hide") { const h = M.hiderUnder(p.x, p.z), taken = S.sh.some((o) => o.id !== sel && o.x != null && M.hiderUnder(o.x, o.z) === h); showPath(null, M.darkOk(Lt, p.x, p.z) && h != null && !taken ? 0x8cffb0 : 0xff6b6b); return; }
  if (S.phase === "shadows") { const sh = S.sh.find((x) => x.id === sel), m = shMesh.get(sel); const from = m ? m.pos : sh; const path = M.darkPath(Lt, { x: from.x, z: from.z }, p); showPath(path, path ? 0x8cffb0 : 0xff6b6b); }
}
function click(e) {
  if (!S) return;
  if (S.isSeeker) {
    if (S.phase === "light") { const st = stoneAt(e); if (st != null && RED.includes(st)) send({ type: "lantern", stone: st }); else toast("Click one of the two red stones at the edge."); }
    else if (seekerCanStep()) { const st = stoneAt(e); if (st != null && validNext().includes(st)) send({ type: "step", to: st }); else if (st != null) toast(STONES[S.lantern.at].kind === "moss" ? "Click a glowing stone next to the lantern." : "Keep going the same way: click a glowing stone."); }
    return;
  }
  const hit = shAt(e);
  if (hit != null) {
    const sh = S.sh.find((x) => x.id === hit);
    if (mine(sh) && !sh.frozen && (S.phase === "shadows" || (S.phase === "hide" && sh.x == null))) { sel = hit; render(); return; }
    if (S.phase === "shadows" && sel != null && hit !== sel) { send({ type: "punch", sid: sel, target: hit }); return; }
    if (mine(sh) && sh.frozen) toast("Frozen! Bring a friend to touch it, and stay together until your next turn.");
  }
  const p = groundAt(e); if (!p || sel == null) return;
  if (S.phase === "hide") send({ type: "place", sid: sel, x: p.x, z: p.z });
  else if (S.phase === "shadows") send({ type: "move", sid: sel, x: p.x, z: p.z });
}
addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() !== "f" || !S || S.phase !== "shadows" || sel == null || e.target.tagName === "INPUT") return;
  const a = S.sh.find((x) => x.id === sel); let best = null, bd = TOUCH;
  for (const b of S.sh) if (b.id !== sel && !b.frozen) { const d = Math.hypot(b.x - a.x, b.z - a.z); if (d <= bd) { bd = d; best = b; } }
  if (best) send({ type: "punch", sid: sel, target: best.id }); else toast("Nobody in reach to punch.");
});

// ---------- state + events ----------
function onState(next) {
  const prev = S; S = next; skew = Date.now() - S.now;
  $("#home").hidden = true; $("#game").hidden = false;
  const evs = S.events.filter((e) => e.seq > lastSeq); lastSeq = S.seq;
  const nid = S.nudge?.id ?? 0;
  if (!first && nid > lastNudge) { nudgeAt = Date.now(); setTimeout(() => S && renderHud(), NUDGE_WINDOW + 50); if (S.nudge.to === S.you) { sfx.bell(); toast(`${pname(S.nudge.from)} nudged you${S.nudge.count > 1 ? ` ×${S.nudge.count}` : ""}. It's your move!`); const g = $("#game"); g.classList.remove("shake"); void g.offsetWidth; g.classList.add("shake"); } }
  lastNudge = nid;
  if (S.phase !== "shadows") sentTimeout = false;
  if (first || !prev || prev.phase === "lobby" || prev.phase === "over") { for (const [, m] of shMesh) scene.remove(m.g); shMesh.clear(); hops.length = 0; hop = null; }
  autoSelect();
  syncShadowlings();
  if (!first) for (const e of evs) handle(e);
  if (S.lantern && (first || !lantern.visible || !hops.length && !hop)) { const st = STONES[S.lantern.at]; if (!hop && !hops.length) lantern.position.set(st.x, 0.1, st.z); lantern.visible = true; }
  if (!S.lantern) lantern.visible = false;
  first = false;
  render();
}
function screenOf(x, z, y = 1) { const v = new THREE.Vector3(x, y, z).project(camera); return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight }; }
function pop(x, z, text, ice) { const s = screenOf(x, z, 1.2), d = document.createElement("div"); d.className = "pow" + (ice ? " ice" : ""); d.textContent = text; d.style.left = s.x + "px"; d.style.top = s.y + "px"; document.body.append(d); setTimeout(() => d.remove(), 800); }
function handle(e) {
  switch (e.t) {
    case "start": toast(e.seeker === S.you ? "You are the Seeker. Place the lantern on a red stone." : `${pname(e.seeker)} is the Seeker. Get ready to hide!`); break;
    case "lantern": { const st = STONES[e.at]; lantern.position.set(st.x, 0.1, st.z); sfx.step(); break; }
    case "step": hops.push(e.at); break;
    case "roll": showDie(e.v); sfx.roll(); break;
    case "rollAgain": toast("You rolled a 1: roll once more!"); break;
    case "move": { const m = shMesh.get(e.id); if (m) { m.queue.push(...e.path.slice(1)); sfx.walk(Math.min(5, e.path.length + 1)); } break; }
    case "place": { const m = shMesh.get(e.id), sh = S.sh.find((x) => x.id === e.id); if (m && sh) { m.pos = { x: sh.x, z: sh.z }; } sfx.walk(2); break; }
    case "punch": {
      const a = shMesh.get(e.by), b = shMesh.get(e.target);
      if (a) { a.lunge = 1; if (b) a.face = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z); }
      if (b && e.to) { b.queue.length = 0; b.slide = { from: { ...(e.from ?? b.pos) }, to: e.to, t0: performance.now() + 120, dur: 520, frozen: e.frozen }; }
      sfx.punch(); setTimeout(sfx.whoosh, 120);
      const at = e.to ?? e.from; if (at) pop(at.x, at.z, e.bonk ? "BONK!" : "POW!");
      break;
    }
    case "freeze": for (const f of e.at ?? []) { setTimeout(() => { const m = shMesh.get(f.id); if (m) setFrozen(m, true); pop(f.x, f.z, "FROZEN!", true); sfx.freeze(); }, e.why === "punch" ? 650 : 280); } break;
    case "unfreeze": { const m = shMesh.get(e.id); if (m) { setFrozen(m, false); pop(m.pos.x, m.pos.z, "Mask back on!"); } sfx.thaw(); break; }
    case "rescue": toast("A friend reached a frozen Shadowling. Stay together until your next turn!"); break;
    case "seekTurn": if (S.isSeeker) { sfx.turn(); toast("Your turn: roll the die and swing the lantern."); } break;
    case "shadowTurn": if (!S.isSeeker) { sfx.turn(); toast("Shadowlings' turn: move through the shadows!"); } break;
    case "timeUp": toast("Time's up!"); break;
    case "hidden": toast(S.isSeeker ? "Everyone is hidden. Open your eyes!" : "Everyone is hidden. Hold your breath…"); break;
    case "win": sfx.win(); setTimeout(() => modal(`<h2>${e.side === "seeker" ? "The Seeker wins!" : "The Shadowlings win!"}</h2><p>${e.side === "seeker" ? "Every Shadowling was caught in the light." : "All the Shadowlings gathered under one hiding place with their masks on."}</p><div class="foot">${S.isHost ? '<button class="btn primary" data-act="start">Play again (next Seeker)</button>' : ""}<button class="btn" data-act="close">Close</button></div>`), 900); break;
  }
}
function showDie(v) {
  const pips = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] }[v];
  const d = $("#die"); d.innerHTML = Array.from({ length: 9 }, (_, k) => (pips.includes(k + 1) ? "<i></i>" : "<span></span>")).join("");
  $("#dice").hidden = false; d.classList.remove("spin"); void d.offsetWidth; d.classList.add("spin");
  clearTimeout(showDie.t); showDie.t = setTimeout(() => ($("#dice").hidden = true), 1500);
}

// ---------- HUD ----------
function render() { if (!S) return; applyMood(); renderHud(); }
function applyMood() {
  const dark = S.isSeeker;
  scene.background = new THREE.Color(dark ? 0x04060a : 0xa9ddd2);
  amb.intensity = dark ? 0.012 : 0.28; hemi.intensity = dark ? 0 : 0.18; lamp.intensity = dark ? 2.9 : 2.5;
  const showSZ = !dark && safeZones && S.lantern && (S.phase === "hide" || S.phase === "shadows");
  szPlane.visible = !!showSZ;
  const key = S.lantern ? `${S.lantern.at}` : ""; if (showSZ && key !== lightKey) { lightKey = key; drawSafeZones(L()); }
  $("#eyes").hidden = !(S.isSeeker && (S.phase === "hide" || S.phase === "shadows"));
  $("#eyesText").textContent = S.phase === "hide" ? "The Shadowlings are choosing their hiding places…" : "The Shadowlings are creeping through the forest…";
  if (S.isSeeker && S.phase === "light") setRings(RED.map((id) => ({ x: STONES[id].x, z: STONES[id].z, c: 0xff8a7a, s: 1.1 })));
  else if (seekerCanStep()) setRings(validNext().map((id) => ({ x: STONES[id].x, z: STONES[id].z })));
  else if (!S.isSeeker && S.phase === "hide" && sel != null) { const used = new Set(S.sh.filter((o) => o.x != null).map((o) => M.hiderUnder(o.x, o.z))); setRings(HIDERS.filter((h) => !used.has(h.id)).map((h) => ({ x: h.x, z: h.z, s: (h.r + 0.9) / 0.64, c: 0x8cffb0 }))); }
  else setRings([]);
}
function renderHud() {
  const ph = S.phase, labels = { lobby: "Gathering", light: "Placing the lantern", hide: "Hiding", seek: "Seeker's turn", shadows: "Shadowlings' turn", over: "Game over" };
  $("#roomTag").textContent = `Room ${S.code}`; $("#phaseTag").textContent = labels[ph] + (S.round ? ` · round ${S.round}` : "");
  const wIdx = waitingIdx(), nd = S.nudge, mineN = nd && nd.from === S.you && Date.now() - nudgeAt < NUDGE_WINDOW;
  $("#nudge").innerHTML = wIdx >= 0 && wIdx !== S.you && !(ph === "shadows" && S.isSeeker) ? `<button class="btn nudgebtn" data-act="nudge">${BELL}Nudge ${esc(S.players[wIdx].name)}${mineN && nd.count > 0 ? ` ×${nd.count}` : ""}</button>` : "";
  $("#timer").hidden = ph !== "shadows";
  // Lobby card
  let lob = $("#lobbyCard");
  if (ph === "lobby") {
    if (!lob) { lob = document.createElement("div"); lob.id = "lobbyCard"; lob.className = "card lobby-card"; $("#game").append(lob); }
    lob.innerHTML = `<h2>The forest gathers</h2><p class="note">2 to 7 players. One is the Seeker with the lantern; everyone else shares the Shadowlings.</p>
      ${S.players.map((p, i) => `<div class="pl ${p.online ? "" : "off"}" style="--c:${p.color}"><i></i>${esc(p.name)}${i === S.you ? " (you)" : ""}${p.host ? '<small>host</small>' : ""}</div>`).join("")}
      <div class="row"><b>Shadowlings</b><span class="seg">${[3, 4, 5, 6].map((n) => `<button data-count="${n}" class="${S.settings.count === n ? "on" : ""}" ${S.isHost ? "" : "disabled"}>${n}</button>`).join("")}</span></div>
      <div class="row"><b>Seeker</b><select id="seekerPick" ${S.isHost ? "" : "disabled"} style="width:auto;margin:0"><option value="">Random</option>${S.players.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join("")}</select></div>
      <div class="row">${S.isHost ? `<button class="btn primary" data-act="start" ${S.players.length < 2 ? "disabled" : ""}>Start the night</button>` : "<span class='note'>Waiting for the host…</span>"}<button class="btn" data-act="copy">Copy invite</button></div>`;
  } else lob?.remove();
  $("#help").hidden = ph === "lobby";
  // Side panel
  const own = S.sh.filter((x) => mine(x));
  const players = S.players.map((p, i) => `<div class="pl ${p.online ? "" : "off"}" style="--c:${p.color}"><i></i>${esc(p.name)}${i === S.you ? " (you)" : ""}${p.role ? `<span class="role ${p.role}">${p.role === "seeker" ? "Seeker" : "Shadow"}</span>` : ""}${ph === "shadows" && p.role === "shadow" ? `<small>${p.done ? "done ✓" : "moving…"}</small>` : ""}</div>`).join("");
  let body = "";
  if (ph !== "lobby") {
    if (S.isSeeker) body = `<h3>Masks collected</h3><div class="masks">${Array.from({ length: S.total }, (_, k) => `<span class="${k < S.frozenCount ? "" : "empty"}"></span>`).join("")}</div><p class="note">Freeze every Shadowling with the lantern's light to win. You only ever see the ones the light has touched.</p>`;
    else body = `<h3>Shadowlings</h3><div class="shl">${S.sh.map((x) => `<button class="shb ${x.frozen ? "frozen" : ""} ${mine(x) ? "mine" : ""} ${sel === x.id ? "sel" : ""}" style="--c:${S.players[x.owner]?.color}" data-sel="${x.id}" ${mine(x) && !x.frozen ? "" : "disabled"}><span class="dot"></span>${mine(x) ? "Yours" : esc(S.players[x.owner]?.name ?? "")}<small>${x.x == null ? "not hidden" : x.frozen ? "frozen" : "hidden"}</small></button>`).join("")}</div>
      <p class="note">Win by getting <b>every</b> Shadowling, masks on, under the <b>same</b> hiding place. A frozen friend is saved when one of you touches it and you both stay put until your next turn.</p>
      <label class="note" style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="szToggle" ${safeZones ? "checked" : ""} style="width:auto;margin:0"> Show safe shadows (exact)</label>`;
  }
  $("#panel").hidden = ph === "lobby";
  $("#panel").innerHTML = `<h3>Players</h3>${players}${body}`;
  // Action bar
  let bar = "";
  if (ph === "light") bar = S.isSeeker ? `<span class="msg">Click a glowing red stone to place the lantern.</span>` : `<span class="msg">${pname(S.seeker)} is placing the lantern…</span>`;
  else if (ph === "hide") bar = S.isSeeker ? `<span class="msg">Keep your eyes closed.</span>` : own.some((x) => x.x == null) ? `<span class="msg">Click under a hiding place to hide your Shadowling.</span><span class="sub">It must be in the dark, and each Shadowling needs its own hiding place.</span>` : `<span class="msg">Hidden! Waiting for the others…</span>`;
  else if (ph === "seek") {
    if (S.isSeeker) bar = S.roll.needRoll ? `<button class="btn warm" data-act="roll">Roll the die${S.roll.rolls ? " again" : ""}</button><span class="sub">Light that touches any part of a Shadowling freezes it.</span>` : `<span class="msg">Move ${S.roll.left} more stone${S.roll.left === 1 ? "" : "s"}: click a glowing stone.</span><span class="sub">${STONES[S.lantern.at].kind === "moss" ? "You're on moss: you may turn back here." : "Keep going the same way; you can only turn back on a moss stone."}</span>`;
    else bar = `<span class="msg">${pname(S.seeker)} is swinging the lantern… hold still!</span>`;
  } else if (ph === "shadows") {
    if (S.isSeeker) bar = `<span class="msg">Eyes closed while the Shadowlings move.</span>`;
    else { const done = S.done.includes(S.you); bar = `<span class="msg">${sel != null ? "Click the ground to sneak there through the shadows." : "All your Shadowlings are frozen."}</span><span class="sub">Punch: click another Shadowling in reach (or press F). Shoving someone into the light freezes them!</span><button class="btn ${done ? "" : "primary"}" data-act="done">${done ? "Waiting… (undo)" : "Done moving"}</button>`; }
  } else if (ph === "over") bar = `<span class="msg">${S.winner === "seeker" ? "The Seeker wins!" : "The Shadowlings win!"}</span>${S.isHost ? '<button class="btn primary" data-act="start">Play again (next Seeker)</button>' : ""}`;
  $("#actionbar").innerHTML = bar;
}
function waitingIdx() {
  if (S.phase === "light" || S.phase === "seek") return S.seeker;
  if (S.phase === "hide") return S.sh.find((x) => x.x == null)?.owner ?? -1;
  if (S.phase === "shadows") return S.players.findIndex((p, i) => p.role === "shadow" && !S.done.includes(i));
  return -1;
}
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 3200); setTimeout(() => t.remove(), 3700); }
function modal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
document.addEventListener("change", (e) => { if (e.target.id === "szToggle") { safeZones = e.target.checked; lightKey = ""; applyMood(); } });
document.addEventListener("click", (e) => {
  const sb = e.target.closest("[data-sel]"); if (sb && !sb.disabled) { sel = Number(sb.dataset.sel); render(); syncShadowlings(); return; }
  const c = e.target.closest("[data-count]"); if (c && !c.disabled) return send({ type: "settings", count: Number(c.dataset.count) });
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "start") { const v = $("#seekerPick")?.value; send(v !== undefined && v !== "" ? { type: "start", seeker: Number(v) } : { type: "start" }); $("#modal").hidden = true; }
  else if (a === "close") $("#modal").hidden = true;
  else if (a === "copy") { navigator.clipboard?.writeText(`${location.origin}/board/?room=${S.code}`); b.textContent = "Copied!"; }
  else if (a === "retake") { $("#modal").hidden = true; connect(); }
  else if (a === "nudge") { send({ type: "nudge" }); nudgeAt = Date.now(); }
  else send({ type: a });
});
setInterval(() => {
  if (!S || S.phase !== "shadows" || !S.deadline) return;
  const left = S.deadline - now(), el = $("#timer");
  el.querySelector("i").style.width = Math.max(0, Math.min(100, (left / 45000) * 100)) + "%"; el.querySelector("b").textContent = Math.max(0, Math.ceil(left / 1000)) + "s"; el.classList.toggle("hot", left < 10000);
  if (left < 5000 && left > 0 && Math.ceil(left / 1000) !== Math.ceil((left + 250) / 1000)) sfx.tick();
  if (left <= 0 && !sentTimeout) { sentTimeout = true; send({ type: "timeout" }); }
}, 250);

// ---------- frame loop: smooth movement, light physics ----------
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.05, clock.getDelta()), T = clock.elapsedTime, tnow = performance.now();
  rotView += (rot - rotView) * 0.15;
  camera.position.set(pan.x + Math.cos(rotView) * 40, 36, pan.z + Math.sin(rotView) * 40); camera.lookAt(pan.x, 0, pan.z);
  if (!hop && hops.length) { const to = hops.shift(), st = STONES[to]; hop = { from: lantern.position.clone(), to: new THREE.Vector3(st.x, 0.1, st.z), t: 0 }; lantern.rotation.y = Math.atan2(st.x - hop.from.x, st.z - hop.from.z); }
  if (hop) { hop.t = Math.min(1, hop.t + dt / 0.34); const k = hop.t < 0.5 ? 2 * hop.t * hop.t : 1 - (-2 * hop.t + 2) ** 2 / 2; lantern.position.lerpVectors(hop.from, hop.to, k); lantern.position.y = 0.1 + Math.sin(hop.t * Math.PI) * 0.45; if (hop.t >= 1) { hop = null; sfx.step(); } }
  lamp.intensity *= 1 + Math.sin(T * 9) * 0.004;
  if (S) for (const sh of S.sh) {
    const m = shMesh.get(sh.id); if (!m) continue;
    let walking = false;
    if (m.slide && tnow >= m.slide.t0) {
      const t = Math.min(1, (tnow - m.slide.t0) / m.slide.dur), k = 1 - (1 - t) ** 3;
      m.pos = { x: m.slide.from.x + (m.slide.to.x - m.slide.from.x) * k, z: m.slide.from.z + (m.slide.to.z - m.slide.from.z) * k };
      m.hopG.rotation.z = Math.sin(t * Math.PI) * 0.5;
      if (t >= 1) { m.slide = null; m.hopG.rotation.z = 0; }
    } else if (!m.slide) {
      const target = m.queue[0] ?? (sh.x != null ? { x: sh.x, z: sh.z } : null);
      if (target) {
        const dx = target.x - m.pos.x, dz = target.z - m.pos.z, d = Math.hypot(dx, dz), sp = 4.6 * dt;
        if (d > 0.01) { walking = true; const k = Math.min(1, sp / d); m.pos = { x: m.pos.x + dx * k, z: m.pos.z + dz * k }; m.face = Math.atan2(dx, dz); }
        else if (m.queue.length) m.queue.shift();
        if (d > 6 && !m.queue.length) m.pos = { ...target };
      }
    }
    m.g.position.set(m.pos.x, 0, m.pos.z);
    let dr = m.face - m.hopG.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); m.hopG.rotation.y += dr * 0.2;
    const bob = walking ? Math.abs(Math.sin(T * 11 + m.phase)) * 0.16 : m.frozen ? 0 : Math.abs(Math.sin(T * 2.2 + m.phase)) * 0.05;
    m.body.position.y = bob; m.body.scale.y = m.frozen ? 1 : 1 - bob * 0.25;
    if (m.lunge > 0) { m.lunge = Math.max(0, m.lunge - dt * 4.5); const k = Math.sin(m.lunge * Math.PI); m.arms[1].position.z = 0.05 + k * 0.55; m.body.position.z = k * 0.25; } else { m.arms[1].position.z = 0.05; m.body.position.z = 0; }
    const blink = !m.frozen && (T * 0.6 + m.phase) % 4 < 0.12; m.eyes.forEach((e) => (e.scale.y = blink ? 0.15 : 1.3));
  }
  for (const r of ringPool) if (r.visible) r.material.opacity = 0.55 + Math.sin(T * 5) * 0.35;
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
window.__sf = { get S() { return S; }, send, get sel() { return sel; } };
boot();

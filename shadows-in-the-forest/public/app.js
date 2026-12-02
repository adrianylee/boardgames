// Shadows in the Forest: real-time 3D client (three.js r128 global + the shared map module).
// The lit ground is drawn from the same ray cast the rules use, so what glows is exactly what freezes.
import * as M from "./shared/map.js";
const $ = (q) => document.querySelector(q);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let S = null, ws = null, seat = null, retry = 0, retryT = 0, lastSeq = 0, first = true;
let soundOn = localStorage.getItem("sf-sound") !== "off";
const params = new URLSearchParams(location.search);
let room = (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
const seatKey = (c) => "sf-seat-" + c;
async function post(path, body) { const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || "Something went wrong."); return j; }
let homeMode = ["team", "solo"].includes(params.get("mode")) ? params.get("mode") : localStorage.getItem("sf-mode") === "solo" ? "solo" : "team";
function syncTabs() { document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === homeMode)); }
document.addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { homeMode = b.dataset.tab; localStorage.setItem("sf-mode", homeMode); syncTabs(); } });
syncTabs();
let pickedMode = false;
// The host picked the board game: this seat moves to the board game room under the same code and token.
function toBoard(code) { localStorage.setItem("sfb-seat-" + code, seat.token); location.replace("/board/?room=" + code); }
function enter(j) { seat = j; room = j.code; localStorage.setItem(seatKey(j.code), j.token); history.replaceState(null, "", "/?room=" + j.code); connect(); }
function connect() {
  clearTimeout(retryT); if (ws) { ws.onclose = ws.onmessage = null; try { ws.close(); } catch {} }
  const sock = (ws = new WebSocket(`${location.protocol === "https:" ? "wss:" : "ws:"}//${location.host}/api/${room}/socket?token=${encodeURIComponent(seat.token)}`));
  sock.onopen = () => { retry = 0; sentDir = null; };
  sock.onmessage = (e) => { if (e.data === "pong") return; const m = JSON.parse(e.data); if (m.type === "state") onState(m.state); else if (m.type === "tick") onTick(m.state); else if (m.type === "error") toast(esc(m.message)); else if (m.type === "moved") toBoard(m.code); };
  sock.onclose = (e) => { if (ws !== sock) return; if (e.code === 4001) return modal(`<h2>Seat opened elsewhere</h2><p>This seat is open in another tab.</p><div class="foot"><button class="btn primary" data-act="retake">Play here</button></div>`); retryT = setTimeout(connect, Math.min(8000, 600 * 2 ** retry++)); };
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && seat && (!ws || ws.readyState > 1)) connect(); });
const send = (a) => { if (ws?.readyState === 1) ws.send(JSON.stringify(a)); };
async function boot() {
  const token = room && localStorage.getItem(seatKey(room));
  if (token) { try { return enter(await post(`/api/${room}/resume`, { token })); } catch { localStorage.removeItem(seatKey(room)); } }
  $("#home").hidden = false; $("#nameInput").value = localStorage.getItem("sf-name") || ""; $("#codeInput").value = room; syncSeat();
}
const syncSeat = () => { $("#seatBtn").textContent = $("#codeInput").value.trim() ? "Join the forest" : "Start a forest"; };
$("#codeInput").oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); syncSeat(); };
$("#seatForm").onsubmit = async (e) => { e.preventDefault(); const name = $("#nameInput").value.trim(), code = $("#codeInput").value.trim(); localStorage.setItem("sf-name", name); try { enter(await post(code ? `/api/${code}/join` : "/api/create", { name })); } catch (err) { $("#homeErr").textContent = err.message; } };

// ---------- sound ----------
let actx = null;
const AC = () => { try { actx ??= new AudioContext(); if (actx.state === "suspended") actx.resume(); return actx; } catch { return null; } };
function tone(f, at = 0, dur = 0.2, type = "triangle", g = 0.08, f2 = 0) { if (!soundOn || !AC()) return; const t = actx.currentTime + at, o = actx.createOscillator(), v = actx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(g, t + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(actx.destination); o.start(t); o.stop(t + dur + 0.05); }
function noise(at, dur, g, f, type = "bandpass", q = 1) { if (!soundOn || !AC()) return; const t = actx.currentTime + at, b = actx.createBuffer(1, Math.ceil(actx.sampleRate * dur), actx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2; const s = actx.createBufferSource(), fl = actx.createBiquadFilter(), v = actx.createGain(); s.buffer = b; fl.type = type; fl.frequency.value = f; fl.Q.value = q; v.gain.value = g; s.connect(fl).connect(v).connect(actx.destination); s.start(t); }
const sfx = {
  shove: () => { noise(0, 0.08, 0.6, 2400); tone(160, 0, 0.18, "sine", 0.4, 60); noise(0.05, 0.3, 0.25, 1400, "bandpass", 0.8); },
  freeze: () => { [1568, 2093, 2637, 3136].forEach((f, i) => tone(f, i * 0.05, 0.5, "sine", 0.05)); noise(0, 0.5, 0.18, 6000, "highpass"); },
  thaw: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.08, 0.4, "triangle", 0.07)),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.12, 0.5, "triangle", 0.09)),
  tick: () => tone(1400, 0, 0.04, "square", 0.03),
  go: () => { tone(660, 0, 0.15, "triangle", 0.07); tone(880, 0.12, 0.25, "triangle", 0.07); },
  thump: () => { noise(0, 0.18, 0.7, 180, "lowpass"); tone(90, 0, 0.25, "sine", 0.35, 50); },
  gather: () => [392, 523, 659].forEach((f, i) => tone(f, i * 0.07, 0.3, "sine", 0.06)),
};
$("#soundBtn").onclick = () => { soundOn = !soundOn; localStorage.setItem("sf-sound", soundOn ? "on" : "off"); $("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn)); };
$("#soundBtn").classList.toggle("on", soundOn); $("#soundBtn").setAttribute("aria-pressed", String(soundOn));

// ---------- three.js scene ----------
const canvas = $("#scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
let rot = Math.PI / 4, rotView = rot, look = { x: 0, z: 0 };
camera.zoom = 1.4;
function resize() { const w = innerWidth, h = innerHeight, s = 15.5; renderer.setSize(w, h, false); camera.left = (-s * w) / h; camera.right = (s * w) / h; camera.top = s; camera.bottom = -s; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();
const amb = new THREE.AmbientLight(0x7fa3bf, 0.3), hemi = new THREE.HemisphereLight(0xfff3e0, 0x55707a, 0.2);
scene.add(amb, hemi);
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, metalness: 0, ...extra });
const solid = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
// Static scenery is merged into one vertex-coloured mesh: one draw call instead of hundreds,
// in the main pass and in each face of the lantern's shadow pass.
const bakedMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85, metalness: 0 });
function bake(group) {
  group.updateMatrixWorld(true);
  const parts = [];
  let n = 0;
  group.traverse((o) => {
    if (!o.isMesh) return;
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
    parts.push([g, o.material.color]); n += g.attributes.position.count;
    o.geometry.dispose(); o.material.dispose();
  });
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let k = 0;
  for (const [g, c] of parts) {
    const p = g.attributes.position.array, m = p.length / 3;
    pos.set(p, k * 3);
    for (let i = 0; i < m; i++) { col[(k + i) * 3] = c.r; col[(k + i) * 3 + 1] = c.g; col[(k + i) * 3 + 2] = c.b; }
    k += m; g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, bakedMat); mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}
function rng(seed) { let x = seed % 2147483647 || 1; return () => ((x = (x * 16807) % 2147483647) / 2147483647); }
// The ground ignores the lantern's real light; the exact lit area is drawn on top of it instead.
const groundMat = new THREE.MeshBasicMaterial({ color: 0x5f8f6c });
{
  const shape = new THREE.Shape(); M.BOARD.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.0, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.3, bevelThickness: 0.22, curveSegments: 4 });
  geo.rotateX(-Math.PI / 2);
  const board = new THREE.Mesh(geo, [groundMat, mat(0xe9cfa3)]); board.position.y = -1.22; scene.add(board);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(34, 30, 0.7, 14), mat(0xd9b98a)); base.scale.z = 0.72; base.position.y = -1.7; scene.add(base);
  const ring = rng(5), stones = new THREE.Group();
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2, s = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.14, 7), mat(0xf2efe6));
    s.position.set(Math.cos(a) * M.STONE_RING, 0.04, Math.sin(a) * M.STONE_RING); s.rotation.y = ring() * 3; s.scale.set(0.9 + ring() * 0.25, 1, 0.85 + ring() * 0.25); stones.add(s);
  }
  scene.add(bake(stones));
}
// The forest, rebuilt for every new map.
const forest = new THREE.Group(); scene.add(forest);
let forestSeed = null;
function buildForest(map) {
  forestSeed = map.seed;
  for (const old of [...forest.children]) { forest.remove(old); old.geometry.dispose(); }
  const tmp = new THREE.Group(), leaf = [0x6fae6a, 0x8cc47a, 0x5c9a5f], r = rng(map.seed + 11);
  for (const o of map.obstacles) {
    const g = new THREE.Group(); g.position.set(o.x, 0, o.z);
    if ("LMS".includes(o.type)) {
      g.rotation.y = r() * 6;
      const tiers = o.type === "L" ? 4 : o.type === "M" ? 3 : 2;
      for (let k = 0; k < tiers; k++) { const rr = o.r * (1 - k * 0.2), hh = o.h * 0.45, c = solid(new THREE.Mesh(new THREE.ConeGeometry(rr, hh, 7), mat(leaf[k % 3]))); c.position.y = hh / 2 + (k * (o.h - hh)) / Math.max(1, tiers - 1); c.rotation.y = k * 0.5; g.add(c); }
    } else if (o.type === "R") {
      for (let k = 0; k < 5; k++) { const s = o.r * (0.45 + r() * 0.3), m = solid(new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), mat(k % 2 ? 0xc9c3b8 : 0xb8b1a5))); const a = (k / 5) * 6.28; m.position.set(Math.cos(a) * o.r * 0.45, s * 0.8, Math.sin(a) * o.r * 0.45); if (k === 4) m.position.set(0, o.h - s * 0.8, 0); m.scale.y = 1.25; m.rotation.set(r() * 3, r() * 3, r() * 3); g.add(m); }
    } else if (o.type === "T") {
      const s = solid(new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.9, o.r, o.h, 9), mat(0xb07d55))); s.position.y = o.h / 2; g.add(s);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.88, o.r * 0.88, 0.03, 9), mat(0xe2c08f)); top.position.y = o.h + 0.01; g.add(top);
    } else if (o.type === "G") {
      const len = 2 * Math.hypot(o.ux, o.uz);
      g.rotation.y = -Math.atan2(o.uz, o.ux);
      const log = solid(new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r, len, 10), mat(0x9a6a45))); log.rotation.z = Math.PI / 2; log.position.y = o.r; g.add(log);
      for (const sx of [-1, 1]) { const end = new THREE.Mesh(new THREE.CircleGeometry(o.r * 0.92, 10), mat(0xe2c08f)); end.rotation.y = (sx * Math.PI) / 2; end.position.set((sx * len) / 2 + sx * 0.01, o.r, 0); g.add(end); const cap = solid(new THREE.Mesh(new THREE.SphereGeometry(o.r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x9a6a45))); cap.rotation.z = (-sx * Math.PI) / 2; cap.scale.y = 0.15; cap.position.set((sx * len) / 2, o.r, 0); g.add(cap); }
      const moss = new THREE.Mesh(new THREE.SphereGeometry(o.r * 0.5, 6, 4), mat(0x8cc47a)); moss.scale.set(2, 0.4, 1); moss.position.set(len * 0.15, o.r * 1.85, 0); g.add(moss);
    } else if (o.type === "U") {
      const stem = solid(new THREE.Mesh(new THREE.CylinderGeometry(o.r * 0.42, o.r * 0.55, o.h * 0.6, 9), mat(0xf3e6cf))); stem.position.y = o.h * 0.3; g.add(stem);
      const cap = solid(new THREE.Mesh(new THREE.SphereGeometry(o.r, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe0614f))); cap.scale.y = 0.75; cap.position.y = o.h * 0.42; g.add(cap);
      const rim = solid(new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r * 0.96, o.h * 0.1, 12), mat(0xf3e6cf))); rim.position.y = o.h * 0.4; g.add(rim);
      for (let k = 0; k < 5; k++) { const d = new THREE.Mesh(new THREE.SphereGeometry(o.r * 0.13, 6, 4), mat(0xffffff)); const a = r() * 6.28, rr = o.r * (0.2 + r() * 0.5); d.position.set(Math.cos(a) * rr, o.h * 0.42 + o.r * 0.75 * Math.sqrt(1 - (rr / o.r) ** 2), Math.sin(a) * rr); d.scale.y = 0.4; g.add(d); }
      for (let k = 0; k < 4; k++) { const a = (k / 4) * 6.28 + r(), s = new THREE.Mesh(new THREE.ConeGeometry(o.r * 0.18, o.r * 0.5, 6), mat(0xe0614f)); s.position.set(Math.cos(a) * o.r * 0.8, o.r * 0.25, Math.sin(a) * o.r * 0.8); g.add(s); }
    } else if (o.type === "B") {
      for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.28 + r(), s = o.r * (0.45 + r() * 0.2), b = solid(new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), mat(leaf[k % 3]))); b.position.set(Math.cos(a) * (o.r - s), s * 0.9, Math.sin(a) * (o.r - s)); g.add(b); }
      const top = solid(new THREE.Mesh(new THREE.IcosahedronGeometry(o.r * 0.6, 0), mat(0x7fbf5a))); top.position.y = o.h - o.r * 0.6; g.add(top);
      if (o.id % 2) for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 5, 4), mat(0xd94a6a)); b.position.set(Math.cos(k * 2) * o.r * 0.7, o.h * 0.6, Math.sin(k * 2) * o.r * 0.7); g.add(b); }
    }
    tmp.add(g);
  }
  for (let i = 0; i < 520; i++) {
    const x = (r() - 0.5) * 2 * M.EXTENT.x, z = (r() - 0.5) * 2 * M.EXTENT.z;
    if (!M.inBoard(x, z, 0.6) || Math.hypot(x, z) < M.STONE_RING + 0.7 || !M.walkable(map, x, z, 0.3)) continue;
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 4), mat(i % 3 ? 0x8fcd7c : 0xa5d68a)); c.position.set(x, 0.15, z); tmp.add(c);
    if (i % 9 === 0) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.08, 5, 4), mat([0xffb3c7, 0xfff27a, 0xe1c6ff][i % 3])); f.position.set(x + 0.15, 0.08, z); tmp.add(f); }
  }
  forest.add(bake(tmp));
  lightKey = "";
}
// Exact lit ground: a fan of triangles from the lantern out to where each ray first meets an obstacle.
const glowTex = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"), grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, "rgba(255,236,190,1)"); grd.addColorStop(0.3, "rgba(255,222,160,0.85)"); grd.addColorStop(0.92, "rgba(255,206,130,0.6)"); grd.addColorStop(0.95, "rgba(255,250,235,0.95)"); grd.addColorStop(1, "rgba(255,206,130,0.6)");
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
})();
const lightMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.6, depthWrite: false }));
lightMesh.position.y = 0.02; lightMesh.renderOrder = 2; lightMesh.frustumCulled = false; scene.add(lightMesh);
let lightKey = "";
function drawLight(map, L) {
  const key = `${forestSeed}:${L.x.toFixed(2)}:${L.z.toFixed(2)}`; if (key === lightKey) return; lightKey = key;
  const fan = M.castLight(map, L, 360), n = fan.ang.length, glow = L.reach * 1.05, pos = new Float32Array((n + 1) * 3), uv = new Float32Array((n + 1) * 2), idx = [];
  const put = (k, x, z) => { pos[k * 3] = x; pos[k * 3 + 1] = 0; pos[k * 3 + 2] = z; uv[k * 2] = 0.5 + (x - L.x) / (2 * glow); uv[k * 2 + 1] = 0.5 - (z - L.z) / (2 * glow); };
  put(0, L.x, L.z);
  for (let i = 0; i < n; i++) put(i + 1, L.x + Math.cos(fan.ang[i]) * fan.dist[i], L.z + Math.sin(fan.ang[i]) * fan.dist[i]);
  for (let i = 0; i < n; i++) idx.push(0, ((i + 1) % n) + 1, i + 1);
  const geo = lightMesh.geometry; geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeBoundingSphere();
}
// Lantern
const lantern = new THREE.Group();
{
  const base = solid(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.26, 10), mat(0xc8302a, { roughness: 0.5 }))); base.position.y = 0.13; lantern.add(base);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.58, 10), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffd9a0, emissiveIntensity: 1.7, roughness: 0.2 })); glass.position.y = 0.55; lantern.add(glass);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.36, 0.2, 10), mat(0xc8302a, { roughness: 0.5 })); cap.position.y = 0.94; lantern.add(cap);
}
const lamp = new THREE.PointLight(0xffd9a0, 0, M.RULES.reach, 1.2); lamp.position.y = M.LIGHT_Y; lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.004; lamp.shadow.camera.near = 0.2;
lantern.add(lamp); lantern.visible = false; scene.add(lantern);
const lampPos = { x: 0, z: 0 };
let lampPower = 0;

// Rings around punched obstacles. Basic material, so they show in the lantern's pitch black too.
const pingGeo = new THREE.RingGeometry(1, 1.28, 56), pingRings = [];
function syncPings() {
  const list = S.phase === "play" ? S.pings ?? [] : [];
  while (pingRings.length < list.length) { const m = new THREE.Mesh(pingGeo, new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = 4; scene.add(m); pingRings.push(m); }
  pingRings.forEach((m, k) => {
    const p = list[k], o = p && S.map?.obstacles[p.id];
    m.visible = !!o;
    if (o) { m.position.set(o.x, 0.06, o.z); m.userData.r = o.r + Math.hypot(o.ux, o.uz) + 0.45; m.userData.left = p.left; }
  });
}
// ---------- Shadowlings ----------
// They never cast shadows: light passes through Shadowlings, frozen or not.
const shMesh = new Map();
const fig = (m) => { m.castShadow = false; m.receiveShadow = true; return m; };
function makeShadowling(sh) {
  const g = new THREE.Group(), body = new THREE.Group(), hopG = new THREE.Group();
  const blobMat = mat(0x2b2d3a, { roughness: 0.6 }), blob = fig(new THREE.Mesh(new THREE.SphereGeometry(0.4, 9, 7), blobMat)); blob.scale.set(1, 1.25, 0.95); blob.position.y = 0.5; body.add(blob);
  for (const sx of [-1, 1]) { const ear = fig(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 5), blobMat)); ear.position.set(0.21 * sx, 0.98, 0); ear.rotation.z = -0.25 * sx; body.add(ear); const foot = fig(new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), blobMat)); foot.position.set(0.17 * sx, 0.07, 0.1); foot.scale.y = 0.6; body.add(foot); }
  const arms = [-1, 1].map((sx) => { const a = fig(new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), blobMat)); a.position.set(0.42 * sx, 0.48, 0.05); body.add(a); return a; });
  const mask = new THREE.Group(), maskFace = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 7), mat(0xffffff, { roughness: 0.4 })); maskFace.scale.set(1.05, 0.62, 0.42); mask.add(maskFace);
  const eyes = [-1, 1].map((sx) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), mat(0x111111, { roughness: 0.3 })); e.position.set(0.12 * sx, 0.02, 0.12); e.scale.set(1, 1.3, 0.5); mask.add(e); return e; });
  mask.position.set(0, 0.68, 0.29); body.add(mask);
  const iceEyes = [-1, 1].map((sx) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff })); e.position.set(0.12 * sx, 0.7, 0.36); e.visible = false; body.add(e); return e; });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.54, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  const thaw = new THREE.Mesh(new THREE.CircleGeometry(M.RULES.touch, 32), new THREE.MeshBasicMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.45, depthWrite: false })); thaw.rotation.x = -Math.PI / 2; thaw.position.y = 0.04; thaw.visible = false; g.add(thaw);
  const you = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 4), new THREE.MeshBasicMaterial({ color: 0xffffff })); you.rotation.x = Math.PI; you.position.y = 1.55; you.visible = false; g.add(you);
  hopG.add(body); g.add(hopG); g.position.set(sh.x, 0, sh.z); scene.add(g);
  return { g, body, hopG, blobMat, mask, eyes, iceEyes, arms, ring, thaw, you, pos: { x: sh.x, z: sh.z }, lunge: 0, phase: Math.random() * 6, frozen: false, face: 0, walking: 0 };
}
function setFrozen(m, f) {
  m.frozen = f; m.mask.visible = !f; m.iceEyes.forEach((e) => (e.visible = f));
  m.blobMat.color.setHex(f ? 0x9fd3ff : 0x2b2d3a); m.blobMat.emissive.setHex(f ? 0x2a6f9f : 0x000000);
}
const ownerColor = (sh) => (sh.owner >= 0 ? S.players[sh.owner]?.color : "#d6dde0") ?? "#fff";
function syncShadowlings() {
  const seen = new Set();
  for (const sh of S.sh ?? []) {
    seen.add(sh.id);
    let m = shMesh.get(sh.id); if (!m) { m = makeShadowling(sh); shMesh.set(sh.id, m); }
    if (m.frozen !== sh.frozen) setFrozen(m, sh.frozen);
    m.ring.material.color.set(sh.leader && S.isSeeker ? "#ffd23f" : ownerColor(sh));
    m.g.visible = !sh.lamp;
    m.safe = sh.safe > 0;
    m.you.visible = sh.owner === S.you && !S.isSeeker;
    m.you.material.color.set(ownerColor(sh));
    m.thaw.visible = sh.frozen && sh.thaw > 0;
    if (m.thaw.visible) m.thaw.scale.setScalar(Math.max(0.05, sh.thaw / S.rules.thaw));
  }
  for (const [id, m] of shMesh) if (!seen.has(id)) { scene.remove(m.g); shMesh.delete(id); }
}

// ---------- input ----------
// Keys or a held pointer set a walking direction; the server moves you at your speed.
const keys = new Set();
let hold = null, sentDir = null, sentAt = 0;
const KEYMAP = { w: [0, 1], arrowup: [0, 1], s: [0, -1], arrowdown: [0, -1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function groundAt(x, y) { ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); const p = new THREE.Vector3(); return ray.ray.intersectPlane(groundPlane, p) ? { x: p.x, z: p.z } : null; }
// Your own sprite (or lantern) moves on your screen the moment you press a key, using the same
// movement code as the server, and is eased back toward the server's position as replies arrive.
const pred = { x: 0, z: 0, key: "" };
function ownEntity() {
  if (!S || S.phase === "lobby" || !S.map) return null;
  if (S.isSeeker) return S.lamp ? { key: `${S.map.seed}:lamp`, at: S.lamp, speed: S.lamp.speed || M.lampSpeed(S.rules), r: M.LAMP_R, free: true } : null;
  const x = S.sh?.find((o) => o.owner === S.you);
  return x ? { key: `${S.map.seed}:${x.id}`, id: x.id, at: x, speed: S.rules.shadowSpeed, r: M.SH_R, free: !x.frozen && !x.sliding } : null;
}
function predict(own, dt, k) {
  if (pred.key !== own.key) { pred.key = own.key; pred.x = own.at.x; pred.z = own.at.z; }
  const moving = S.phase === "play" && own.free && (curDir[0] || curDir[1]);
  if (moving) Object.assign(pred, M.moveBody(S.map, pred, curDir[0] * own.speed * dt, curDir[1] * own.speed * dt, own.r));
  const ex = own.at.x - pred.x, ez = own.at.z - pred.z, e = Math.hypot(ex, ez);
  if (e > 3) { pred.x = own.at.x; pred.z = own.at.z; return; }
  if (!own.free) { pred.x += ex * k; pred.z += ez * k; return; }
  const slack = moving ? 0.8 : 0;
  if (e > slack) { const c = ((e - slack) / e) * (1 - Math.exp(-dt * (moving ? 3 : 6))); pred.x += ex * c; pred.z += ez * c; }
}
function myPos() { if (!S) return null; if (S.isSeeker) return S.lamp ? lampPos : null; const m = [...(S.sh ?? [])].find((x) => x.owner === S.you); return m ? shMesh.get(m.id)?.pos ?? m : null; }
function wantDir() {
  if (!S || (S.phase !== "play" && S.phase !== "ready")) return [0, 0];
  let fwd = 0, side = 0;
  for (const k of keys) { const v = KEYMAP[k]; if (v) { side += v[0]; fwd += v[1]; } }
  const fx = -Math.cos(rotView), fz = -Math.sin(rotView), rx = -fz, rz = fx;
  if (fwd || side) { const x = fwd * fx + side * rx, z = fwd * fz + side * rz, d = Math.hypot(x, z); return [x / d, z / d]; }
  if (hold) { const g = groundAt(hold.x, hold.y), p = myPos(); if (g && p) { const dx = g.x - p.x, dz = g.z - p.z, d = Math.hypot(dx, dz); if (d > 0.35) return [dx / d, dz / d]; } }
  return [0, 0];
}
let curDir = [0, 0];
function pushInput(force = false) {
  const [x, z] = (curDir = wantDir()), q = `${x.toFixed(2)},${z.toFixed(2)}`, now = performance.now();
  if (q === sentDir && !force) return;
  if (!force && now - sentAt < 60 && q !== "0.00,0.00") return;
  sentDir = q; sentAt = now; send({ type: "input", x: +x.toFixed(2), z: +z.toFixed(2) });
}
const shoveNow = () => { if (S?.phase === "play" && !S.isSeeker) send({ type: "shove" }); };
const boostNow = () => { if (S?.phase === "play") send({ type: "boost" }); };
addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
  const k = e.key.toLowerCase();
  if (k === " ") { e.preventDefault(); if (!e.repeat) boostNow(); return; }
  if (k === "f") { e.preventDefault(); if (!e.repeat) shoveNow(); return; }
  if (k === "q") rot -= 0.35; if (k === "e") rot += 0.35;
  if (KEYMAP[k]) { e.preventDefault(); keys.add(k); pushInput(); }
});
addEventListener("keyup", (e) => { keys.delete(e.key.toLowerCase()); pushInput(); });
addEventListener("blur", () => { keys.clear(); hold = null; pushInput(true); });
let drag = null;
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  AC(); canvas.setPointerCapture(e.pointerId);
  if (e.button === 0) { hold = { x: e.clientX, y: e.clientY, id: e.pointerId }; pushInput(); }
  else drag = { x: e.clientX, y: e.clientY, rot };
});
canvas.addEventListener("pointermove", (e) => {
  if (drag) rot = drag.rot + (e.clientX - drag.x) * 0.006;
  if (hold && hold.id === e.pointerId) { hold.x = e.clientX; hold.y = e.clientY; }
});
const release = (e) => {
  if (hold && hold.id === e.pointerId) { hold = null; pushInput(); }
  if (drag && e.type === "pointerup" && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) shoveNow();
  drag = null;
};
canvas.addEventListener("pointerup", release); canvas.addEventListener("pointercancel", release);
canvas.addEventListener("wheel", (e) => { camera.zoom = Math.max(0.55, Math.min(3, camera.zoom * (e.deltaY > 0 ? 0.9 : 1.1))); camera.updateProjectionMatrix(); }, { passive: true });

// ---------- state + events ----------
const me = () => S.players[S.you];
const pname = (i) => (i === S.you ? "You" : i < 0 ? "A bot" : esc(S.players[i]?.name ?? "?"));
const shName = (sh) => (sh.owner === S.you ? "You" : sh.owner < 0 ? esc(sh.bot?.name ?? "Bot") : esc(S.players[sh.owner]?.name ?? "?"));
const solo = () => S.mode === "solo";
let lanternPick = "";
const penaltyFor = (n) => M.soloPenalty(S.rules, n);
const bodyOf = (id) => S.board?.find((x) => x.id === id) ?? S.sh?.find((x) => x.id === id);
const lampOwner = () => (solo() ? bodyOf(S.lampBy)?.owner : S.seeker);
function onState(next) {
  const prev = S; S = next;
  if (!pickedMode && S.phase === "lobby" && S.isHost) { pickedMode = true; if (S.mode !== homeMode) send({ type: "mode", mode: homeMode }); }
  $("#home").hidden = true; $("#game").hidden = false;
  if (S.map && S.map.seed !== forestSeed) { buildForest(S.map); for (const [, m] of shMesh) scene.remove(m.g); shMesh.clear(); }
  if (!prev || prev.phase !== S.phase) { if (S.lamp) Object.assign(lampPos, S.lamp); for (const sh of S.sh ?? []) { const m = shMesh.get(sh.id); if (m) m.pos = { x: sh.x, z: sh.z }; } }
  absorb(prev);
  render();
}
function onTick(t) {
  if (!S) return;
  const prev = S; S = { ...S, ...t };
  absorb(prev);
  if (prev.isSeeker !== S.isSeeker || prev.lampBy !== S.lampBy) renderHud();
  renderLive();
}
function absorb(prev) {
  const evs = (S.events ?? []).filter((e) => e.seq > lastSeq);
  lastSeq = Math.max(lastSeq, S.seq ?? 0);
  syncShadowlings();
  syncPings();
  if (!first) for (const e of evs) handle(e);
  first = false;
  if (prev && prev.phase !== S.phase) render();
}
function screenOf(x, z, y = 1) { const v = new THREE.Vector3(x, y, z).project(camera); return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight }; }
function pop(x, z, text, ice) { const s = screenOf(x, z, 1.2), d = document.createElement("div"); d.className = "pow" + (ice ? " ice" : ""); d.textContent = text; d.style.left = s.x + "px"; d.style.top = s.y + "px"; document.body.append(d); setTimeout(() => d.remove(), 800); }
const shById = (id) => S.sh?.find((x) => x.id === id);
function handle(e) {
  switch (e.t) {
    case "start": {
      $("#modal").hidden = true;
      const who = e.mode === "solo" ? bodyOf(e.lampBy) : null;
      if (who) toast(who.owner === S.you ? "You carry the lantern first. Catch someone to pass it on!" : `${shName(who)} carries the lantern first. Every shadow for itself!`);
      else toast(e.seeker === S.you ? "You carry the lantern. It lights up in a moment!" : `${pname(e.seeker)} carries the lantern. Hide behind the trees!`);
      break;
    }
    case "caught": { const sh = shById(e.id), m = shMesh.get(e.id); if (sh) pop((m?.pos ?? sh).x, (m?.pos ?? sh).z, "CAUGHT!", true); sfx.freeze(); break; }
    case "handover": {
      const next = bodyOf(e.id), prev = bodyOf(e.from);
      sfx.go();
      if (next?.owner === S.you) toast("You carry the lantern now. Catch someone to pass it on!");
      else if (prev?.owner === S.you) toast(`You're a Shadowling again, safe for ${S.rules.grace} seconds. Hide!`);
      else if (next) toast(`${shName(next)} carries the lantern now.`);
      break;
    }
    case "go": sfx.go(); toast(S.isSeeker ? "The lantern is lit. Hunt them down!" : solo() ? "The lantern is lit. Stay in the dark!" : "The lantern is lit. Gather together in the dark!"); break;
    case "freeze": for (const id of e.ids) { const sh = shById(id), m = shMesh.get(id); if (sh) pop((m?.pos ?? sh).x, (m?.pos ?? sh).z, "FROZEN!", true); } sfx.freeze(); break;
    case "thaw": { const sh = shById(e.id), m = shMesh.get(e.id); if (sh) pop((m?.pos ?? sh).x, (m?.pos ?? sh).z, "Thawed!"); sfx.thaw(); break; }
    case "shove": { const a = shMesh.get(e.by), b = shMesh.get(e.target); if (a) { a.lunge = 1; if (b) a.face = Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z); } if (b) pop(b.pos.x, b.pos.z, "SHOVE!"); sfx.shove(); break; }
    case "gather": sfx.gather(); break;
    case "ping": sfx.thump(); if (S.isSeeker) toast("Something thumped in the forest. Look for the ring!"); break;
    case "win": if (e.side === "solo") { sfx.win(); setTimeout(() => modal(soloResults(e)), 700); break; }
      sfx.win(); setTimeout(() => modal(`<h2>${e.side === "seeker" ? "The lantern wins!" : "The Shadowlings win!"}</h2><p>${e.side === "seeker" ? (e.why === "time" ? "At least half the Shadowlings were frozen when the night ran out." : "Every Shadowling was caught in the light.") : e.why === "time" ? "Fewer than half the Shadowlings were frozen when the night ran out." : `The Shadowlings gathered in the dark and held still for ${S.rules.hold} seconds.`}</p><div class="foot">${S.isHost ? '<button class="btn primary" data-act="start">Play again (next lantern)</button>' : ""}<button class="btn" data-act="close">Close</button></div>`), 700); break;
  }
}

function soloResults(e) {
  const rows = e.ranking.map((id, k) => { const b = bodyOf(id) ?? { id, owner: -1 }; return `<div class="pl" style="--c:${ownerColor(b)}"><i></i>${k + 1}. ${shName(b)}<small>${e.scores[id].toFixed(1)}s</small></div>`; }).join("");
  const top = bodyOf(e.ranking[0]) ?? { id: e.ranking[0], owner: -1 };
  return `<h2>${top.owner === S.you ? "You win!" : `${shName(top)} wins!`}</h2><p>Most seconds spent as a free Shadowling.</p><div style="text-align:left;margin-top:8px">${rows}</div><div class="foot">${S.isHost ? '<button class="btn primary" data-act="start">Play again</button>' : ""}<button class="btn" data-act="close">Close</button></div>`;
}
// ---------- HUD ----------
function render() { if (!S) return; renderHud(); renderLive(); }
// The lantern sees pitch black beyond its light: no ambient light, black ground and sky, and the
// lamp's real light cut off at its reach and blocked by the forest's shadows.
let moodKey = "";
function applyMood() {
  const dark = S.isSeeker && (S.phase === "ready" || S.phase === "play"), lit = S.phase === "play" || S.phase === "over";
  const key = `${dark}:${lit}:${!!S.lamp}:${S.rules.reach}`;
  if (key === moodKey) return;
  moodKey = key;
  scene.background = new THREE.Color(dark ? 0x000000 : 0x121c24);
  groundMat.color.setHex(dark ? 0x000000 : 0x1b2f26);
  amb.intensity = dark ? 0 : 0.2; hemi.intensity = dark ? 0 : 0.14;
  lampPower = lit ? 2.4 : 0; lamp.distance = S.rules.reach;
  lightMesh.visible = lit && !!S.lamp; lightMesh.material.opacity = dark ? 0.9 : 0.8;
}
let readyShown = -1, gatherTick = -1;
function renderLive() {
  applyMood();
  lantern.visible = !!S.lamp && S.phase !== "lobby";
  const ph = S.phase;
  const clock = $("#clock"), limit = S.rules.timeLimit;
  clock.hidden = !limit || (ph !== "play" && ph !== "ready");
  if (!clock.hidden) { const left = Math.max(0, Math.ceil(limit - S.t)), txt = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; if (clock.textContent !== txt) clock.textContent = txt; clock.classList.toggle("hot", left <= 20); }
  // Ready countdown
  const cd = $("#count");
  if (ph === "ready") { const n = Math.max(1, Math.ceil(S.ready)); cd.hidden = false; if (n !== readyShown) { readyShown = n; cd.innerHTML = `<b>${n}</b><span>${S.isSeeker ? "The lantern lights in…" : "Get behind a tree!"}</span>`; sfx.tick(); } }
  else { cd.hidden = true; readyShown = -1; }
  // Gathering countdown: everyone sees it, the lantern too.
  const g = $("#gather"), left = Math.max(0, S.rules.hold - S.gather);
  if (ph === "play" && S.handover) {
    const who = bodyOf(S.handover.id), l = S.handover.left;
    g.hidden = false; g.querySelector("i").style.width = `${(100 * (S.rules.catchFreeze - l)) / S.rules.catchFreeze}%`;
    g.querySelector("b").textContent = who?.owner === S.you ? `Caught! You carry the lantern in ${l.toFixed(1)}s` : `${who ? shName(who) : "Someone"} was caught. They take the lantern in ${l.toFixed(1)}s`;
  } else if (ph === "play" && S.gather > 0) {
    g.hidden = false; g.querySelector("i").style.width = `${(100 * S.gather) / S.rules.hold}%`;
    g.querySelector("b").textContent = S.isSeeker ? `The Shadowlings have gathered! ${left.toFixed(1)}s` : `Gathered! Hold still… ${left.toFixed(1)}s`;
    const n = Math.ceil(left); if (n !== gatherTick) { gatherTick = n; sfx.tick(); }
  } else { g.hidden = true; gatherTick = -1; }
  const mineSh = !S.isSeeker && S.sh?.find((x) => x.owner === S.you), sb = $("#shoveBtn");
  if (sb) { const cdLeft = mineSh?.cd ?? 0; sb.disabled = !mineSh || mineSh.frozen || cdLeft > 0; }
  const bb = $("#boostBtn"), bo = S.boost;
  if (bb) {
    const txt = !bo ? "Boost (Space)" : bo.allowed === false ? "Boost: bottom half only" : bo.ready ? "Boost (Space)" : `Boost in ${Math.ceil(bo.wait)}s`;
    if (bb.textContent !== txt) bb.textContent = txt;
    bb.disabled = !bo?.ready;
  }
  const st = $("#myStatus");
  if (st) { const v = statusLine(); if (st.dataset.v !== v) { st.dataset.v = v; st.innerHTML = v; } }
  renderPanelBody();
}
function statusLine() {
  if (solo()) {
    if (S.isSeeker) return `You carry the lantern. Catch anyone in your light to pass it on; you score nothing while you carry it. The current leader always shows (gold ring) unless you lead. <b>Space</b> boosts after ${S.rules.lampBoostAfter}s with the lantern.`;
    const x = S.sh?.find((s) => s.owner === S.you);
    if (!x) return "";
    if (x.frozen) return "Caught! You take the lantern in a moment.";
    if (x.safe > 0) return `Safe for ${x.safe.toFixed(1)}s. Get into the dark!`;
    return `Every second as a free Shadowling scores. <b>Right-click</b> shoves a rival in reach into the light, or punches a tree to ring it. ${S.boost?.allowed === false ? "You're in the top half: no boost." : "You're in the bottom half: <b>Space</b> boosts."}`;
  }
  if (S.isSeeker) return `Walk the lantern with <b>WASD</b>, the arrow keys, or hold the mouse. You only see Shadowlings once the light freezes them.`;
  const x = S.sh?.find((s) => s.owner === S.you);
  if (!x) return "";
  if (x.frozen) return x.thaw > 0 ? `Frozen! A friend is thawing you… ${(S.rules.thaw - x.thaw).toFixed(1)}s` : `Frozen! A friend must touch you for ${S.rules.thaw} seconds. You can still be shoved.`;
  const frozen = S.sh.filter((s) => s.frozen && s.id !== x.id);
  return frozen.length ? `${frozen.length} friend${frozen.length > 1 ? "s are" : " is"} frozen. Touch them for ${S.rules.thaw}s to thaw them. If they are in the light, wait for it to move on.` : `Gather with every Shadowling and hold still for ${S.rules.hold}s. Stay out of the light! <b>Space</b> boosts you two obstacles' length every ${S.rules.teamBoostCd}s: you can't be frozen mid-boost, but the lantern sees you. <b>Right-click</b> by a tree punches it to ring it for the lantern.`;
}
let panelKey = "";
function renderPanelBody() {
  if (S.phase === "lobby") return;
  let body;
  if (solo()) body = `<h3>Scores</h3>${[...(S.board ?? [])].sort((a, b) => b.score - a.score).map((x) => `<div class="pl" style="--c:${ownerColor(x)}"><i></i>${shName(x)}${x.lamp ? '<span class="role seeker">Lantern</span>' : x.frozen ? '<span class="role">Caught</span>' : ""}<small>${x.score.toFixed(1)}s</small></div>`).join("")}<p class="note">Most seconds as a free Shadowling after ${Math.round(S.rules.timeLimit / 60)} minutes wins. Everyone but the first lantern starts ${penaltyFor(S.board?.length ?? 4)}s behind.</p>`;
  else if (S.isSeeker) body = `<h3>Frozen</h3><div class="masks">${Array.from({ length: S.total }, (_, k) => `<span class="${k < S.frozenCount ? "" : "empty"}"></span>`).join("")}</div><p class="note">Freeze all ${S.total} Shadowlings to win. If they gather and hold still for ${S.rules.hold}s, or last ${Math.round(S.rules.timeLimit / 60)} minutes, they win.</p>`;
  else body = `<h3>Shadowlings</h3><div class="shl">${(S.sh ?? []).map((x) => `<div class="shb ${x.frozen ? "frozen" : ""} ${x.owner === S.you ? "mine" : ""}" style="--c:${ownerColor(x)}"><span class="dot"></span>${shName(x)}<small>${x.frozen ? (x.thaw > 0 ? "thawing" : "frozen") : "free"}</small></div>`).join("")}</div>`;
  const key = body;
  if (key === panelKey) return; panelKey = key;
  $("#panelBody").innerHTML = body;
}
function renderHud() {
  const ph = S.phase, labels = { lobby: "Gathering", ready: "Get ready", play: "Night", over: "Game over" };
  $("#roomTag").textContent = `Room ${S.code}`; $("#phaseTag").textContent = labels[ph];
  $("#nudge").innerHTML = "";
  let lob = $("#lobbyCard");
  if (ph === "lobby") {
    if (!lob) { lob = document.createElement("div"); lob.id = "lobbyCard"; lob.className = "card lobby-card"; $("#game").append(lob); }
    const n = S.players.length, isSolo = solo(), added = S.bots ?? [], full = n + added.length >= S.rules.maxContestants;
    if (!isSolo && lanternPick.startsWith("b:") && !added.some((b) => "b:" + b.id === lanternPick)) lanternPick = "";
    const field = n + added.length - (isSolo ? 0 : 1), auto = Math.max(0, S.rules.minShadows - field);
    const modes = `<div class="row"><b>Mode</b><span class="seg">${[["team", "Team"], ["solo", "Every shadow for itself"]].map(([m, label]) => `<button data-mode="${m}" class="${S.mode === m ? "on" : ""}" ${S.isHost ? "" : "disabled"}>${label}</button>`).join("")}<button data-board ${S.isHost && !added.length ? "" : "disabled"} title="${added.length ? "The board game has no bots. Remove the bots to play it." : "The original turn-based board game, with dice and stepping stones"}">Board game</button></span></div>`;
    const speed = isSolo
      ? `<p class="note">The lantern starts at ${Math.round(S.rules.soloRatio * 100)}% of a Shadowling's speed and reaches full speed after ${S.rules.rampTime} seconds in the same hands.</p>`
      : `<div class="row"><b>Lantern speed</b><input type="range" id="speedSlider" min="50" max="100" step="5" value="${Math.round(S.rules.lampRatio * 100)}" ${S.isHost ? "" : "disabled"} style="width:150px;margin:0"><span class="note" id="speedVal" style="margin:0">${Math.round(S.rules.lampRatio * 100)}% of a Shadowling</span></div>`;
    const botRows = added.map((b) => `<div class="pl"><i style="background:#d6dde0"></i>${esc(b.name)}<span class="seg mini">${["normal", "hard"].map((l) => `<button data-bot="${b.id}" data-level="${l}" class="${b.level === l ? "on" : ""}">${l === "normal" ? "Normal" : "Hard"}</button>`).join("")}</span>${!isSolo && lanternPick === "b:" + b.id ? '<span class="role seeker">Lantern</span>' : ""}<button class="xbtn" data-unbot="${b.id}" title="Remove ${esc(b.name)}">✕</button></div>`).join("");
    const lanternRow = isSolo ? "" : `<div class="row"><b>Lantern</b><select id="seekerPick" ${S.isHost ? "" : "disabled"} style="width:auto;margin:0"><option value="">Random player</option>${S.players.map((p, i) => `<option value="${i}" ${lanternPick === String(i) ? "selected" : ""}>${esc(p.name)}</option>`).join("")}${added.map((b) => `<option value="b:${b.id}" ${lanternPick === "b:" + b.id ? "selected" : ""}>${esc(b.name)} (${b.level} bot)</option>`).join("")}</select></div>`;
    const rules = isSolo
      ? `<p class="note">Everyone plays for themselves. A random player starts with the lantern, and it reaches the whole forest. Whoever it catches freezes for ${S.rules.catchFreeze} seconds, then carries the lantern. Right-click shoves a rival into the light, or punches a tree to ring it for the lantern. The lantern starts at ${Math.round(S.rules.soloRatio * 100)}% of a Shadowling's speed and reaches ${Math.round(S.rules.rampTo * 100)}% after ${S.rules.rampTime}s; after ${S.rules.lampBoostAfter}s it can boost with Space every ${S.rules.soloBoostCd}s, and it always sees where the leader is (every tied leader, nobody while it leads). Shadowlings in the bottom half of the scores (rounded up) can boost every ${S.rules.soloBoostCd}s until they reach the top half. Nobody can be caught mid-boost. Most seconds as a free Shadowling after ${Math.round(S.rules.timeLimit / 60)} minutes wins; everyone but the first lantern starts ${penaltyFor(n + added.length + auto)}s behind.</p>`
      : `<p class="note">Shadowlings win by gathering together and holding still for ${S.rules.hold} seconds. The lantern freezes anyone its light touches; when the ${Math.round(S.rules.timeLimit / 60)}-minute night ends, the lantern wins if at least half the Shadowlings (rounded down) are frozen, otherwise the Shadowlings win. Touch a frozen friend for ${S.rules.thaw} seconds to thaw them. <b>Space</b> boosts a Shadowling two obstacles' length every ${S.rules.teamBoostCd} seconds: nobody can be frozen mid-boost, but the lantern sees them. <b>Right-click</b> punches a tree, rock or log to ring it for the lantern.</p>`;
    lob.innerHTML = `<h2>The forest gathers</h2>${modes}<p class="note">2 to 5 players, plus bots. ${isSolo ? "One lantern, passed to whoever it catches." : "One carries the lantern; everyone else is a Shadowling."}</p>
      ${S.players.map((p, i) => `<div class="pl ${p.online ? "" : "off"}" style="--c:${p.color}"><i></i>${esc(p.name)}${i === S.you ? " (you)" : ""}${p.host ? "<small>host</small>" : ""}</div>`).join("")}
      ${botRows}
      <div class="row"><button class="btn" data-act="addBot" ${full ? "disabled" : ""}>Add a bot</button>${auto ? `<span class="note" style="margin:0">${auto} normal bot${auto > 1 ? "s" : ""} will join so there are ${S.rules.minShadows} ${isSolo ? "players" : "Shadowlings"}.</span>` : ""}</div>
      ${lanternRow}
      ${speed}
      ${rules}
      <div class="row">${S.isHost ? `<button class="btn primary" data-act="start" ${n < 2 ? "disabled" : ""}>Start the night</button>` : "<span class='note'>Waiting for the host…</span>"}<button class="btn" data-act="copy">Copy invite</button></div>`;
  } else lob?.remove();
  $("#help").hidden = ph === "lobby";
  $("#panel").hidden = ph === "lobby";
  const holderNow = lampOwner(), botLamp = !solo() && S.seekerBot && ph !== "lobby" ? `<div class="pl"><i style="background:#d6dde0"></i>${esc(S.seekerBot.name)} <small>${S.seekerBot.level} bot</small><span class="role seeker">Lantern</span></div>` : "";
  const players = S.players.map((p, i) => ({ ...p, role: p.role && (i === holderNow ? "seeker" : "shadow") })).map((p, i) => `<div class="pl ${p.online ? "" : "off"}" style="--c:${p.color}"><i></i>${esc(p.name)}${i === S.you ? " (you)" : ""}${p.role ? `<span class="role ${p.role}">${p.role === "seeker" ? "Lantern" : "Shadow"}</span>` : ""}${!p.online && p.role === "shadow" ? "<small>bot minding</small>" : ""}</div>`).join("");
  $("#panel").innerHTML = `<h3>Players</h3>${players}${botLamp}<div id="panelBody"></div>`; panelKey = "";
  let bar = "";
  if (ph === "ready" || ph === "play") bar = `<span class="msg" id="myStatus"></span>${S.isSeeker && !solo() ? "" : '<button class="btn warm" id="boostBtn" data-act="boost">Boost</button>'}${S.isSeeker ? "" : `<button class="btn" id="shoveBtn" data-act="shove">${solo() ? "Shove / punch" : "Punch"} <small>(right-click)</small></button>`}`;
  else if (ph === "over") bar = `<span class="msg">${S.winner === "solo" ? soloWinner() : S.winner === "seeker" ? "The lantern wins!" : "The Shadowlings win!"}</span>${S.isHost ? '<button class="btn primary" data-act="start">Play again (next lantern)</button>' : ""}`;
  $("#actionbar").innerHTML = bar;
}
function soloWinner() { const top = bodyOf(S.ranking?.[0]); return top ? (top.owner === S.you ? "You win!" : `${shName(top)} wins!`) : "Game over"; }
document.addEventListener("input", (e) => { if (e.target.id === "speedSlider") $("#speedVal").textContent = `${e.target.value}% of a Shadowling`; });
document.addEventListener("change", (e) => {
  if (e.target.id === "speedSlider") send({ type: "settings", lampRatio: Number(e.target.value) / 100 });
  if (e.target.id === "seekerPick") { lanternPick = e.target.value; renderHud(); }
});
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.innerHTML = msg; $("#toasts").append(t); setTimeout(() => t.classList.add("out"), 3200); setTimeout(() => t.remove(), 3700); }
function modal(html) { $("#modalCard").innerHTML = html; $("#modal").hidden = false; }
document.addEventListener("click", (e) => {
  const mb = e.target.closest("[data-mode]"); if (mb && !mb.disabled) return send({ type: "mode", mode: mb.dataset.mode });
  const bb = e.target.closest("[data-board]"); if (bb && !bb.disabled) return send({ type: "board" });
  const lb = e.target.closest("[data-level]"); if (lb) return send({ type: "botLevel", id: lb.dataset.bot, level: lb.dataset.level });
  const rb = e.target.closest("[data-unbot]"); if (rb) return send({ type: "removeBot", id: rb.dataset.unbot });
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "start") { send(!solo() && lanternPick !== "" && S.phase === "lobby" ? { type: "start", seeker: lanternPick } : { type: "start" }); $("#modal").hidden = true; }
  else if (a === "addBot") send({ type: "addBot" });
  else if (a === "close") $("#modal").hidden = true;
  else if (a === "copy") { navigator.clipboard?.writeText(`${location.origin}/?room=${S.code}`); b.textContent = "Copied!"; }
  else if (a === "retake") { $("#modal").hidden = true; connect(); }
  else if (a === "shove") shoveNow();
  else if (a === "boost") boostNow();
});

// ---------- frame loop ----------
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.05, clock.getDelta()), T = clock.elapsedTime, k = 1 - Math.exp(-dt * 14);
  rotView += (rot - rotView) * 0.15;
  pushInput();
  const own = ownEntity();
  if (own) predict(own, dt, k);
  if (S?.lamp) {
    if (own && own.id == null) { lampPos.x = pred.x; lampPos.z = pred.z; } else { lampPos.x += (S.lamp.x - lampPos.x) * k; lampPos.z += (S.lamp.z - lampPos.z) * k; } lantern.position.set(lampPos.x, 0.05, lampPos.z); if (S.map && lightMesh.visible) drawLight(S.map, { ...lampPos, reach: S.rules.reach }); }
  if (S) for (const sh of S.sh ?? []) {
    const m = shMesh.get(sh.id); if (!m) continue;
    const mine = own && own.id === sh.id, tx = mine ? pred.x : sh.x, tz = mine ? pred.z : sh.z, dx = tx - m.pos.x, dz = tz - m.pos.z, d = Math.hypot(dx, dz);
    if (mine || d > 8) { if (d > 0.01 && !m.frozen) m.face = Math.atan2(dx, dz); m.pos = { x: tx, z: tz }; } else { m.pos = { x: m.pos.x + dx * k, z: m.pos.z + dz * k }; if (d > 0.03 && !m.frozen) m.face = Math.atan2(dx, dz); }
    m.walking += ((d > (mine ? 0.01 : 0.05) && !m.frozen ? 1 : 0) - m.walking) * 0.2;
    m.g.position.set(m.pos.x, 0, m.pos.z);
    let dr = m.face - m.hopG.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); m.hopG.rotation.y += dr * 0.2;
    m.hopG.rotation.z = sh.sliding ? Math.sin(T * 20) * 0.25 : 0;
    const bob = m.frozen ? 0 : m.walking > 0.3 ? Math.abs(Math.sin(T * 11 + m.phase)) * 0.16 : Math.abs(Math.sin(T * 2.2 + m.phase)) * 0.05;
    m.body.position.y = bob; m.body.scale.y = m.frozen ? 1 : 1 - bob * 0.25;
    if (m.lunge > 0) { m.lunge = Math.max(0, m.lunge - dt * 4.5); const q = Math.sin(m.lunge * Math.PI); m.arms[1].position.z = 0.05 + q * 0.55; m.body.position.z = q * 0.25; } else { m.arms[1].position.z = 0.05; m.body.position.z = 0; }
    const blink = !m.frozen && (T * 0.6 + m.phase) % 4 < 0.12; m.eyes.forEach((e) => (e.scale.y = blink ? 0.15 : 1.3));
    if (m.you.visible) m.you.position.y = 1.55 + Math.sin(T * 4) * 0.08;
    m.ring.material.opacity = m.safe ? 0.5 + Math.sin(T * 12) * 0.45 : 0.85;
  }
  for (const m of pingRings) if (m.visible) { const k = (T * 1.6) % 1; m.scale.setScalar(m.userData.r * (1 + k * 0.35)); m.material.opacity = Math.min(1, m.userData.left) * (0.55 + 0.45 * (1 - k)); }
  const focus = S && S.phase !== "lobby" ? myPos() : null;
  const tx = focus ? focus.x : 0, tz = focus ? focus.z : 0;
  look.x += (tx - look.x) * 0.12; look.z += (tz - look.z) * 0.12;
  camera.position.set(look.x + Math.cos(rotView) * 40, 36, look.z + Math.sin(rotView) * 40); camera.lookAt(look.x, 0, look.z);
  lamp.intensity = lampPower * (1 + Math.sin(T * 9) * 0.02);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();
window.__sf = { get S() { return S; }, send };
boot();

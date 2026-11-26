// The bar: a round table under a hanging lamp, six stools, and everything on the felt. scene.js mirrors the table in
// `model`, applies each server event to it, plays that event's animation, and then eases every prop to where the
// model says it rests. reset() rebuilds the model from a server view, so the picture can never drift from the rules.
import * as THREE from "three";
import { makePig, makeSkeleton, makeBacon, SEAT_COLORS } from "./pigs.js";
import { makePest, makeCrown, PESTS, claimName } from "./pests.js";

const T = 1.06, SEAT_R = 2.62, TABLE_R = 2.0;
const KIND_ORDER = ["cockroach", "mosquito", "fly", "lice", "rat", "scorpion", "spider", "stinkbug"];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const easeIO = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const lerp = (a, b, k) => a + (b - a) * k;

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

// Coaster art, shared by the 3D coasters and the HUD buttons.
export function drawCoaster(g, s, face, color) {
  g.clearRect(0, 0, s, s);
  g.save();
  g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2); g.clip();
  if (face === "back") {
    g.fillStyle = color; g.fillRect(0, 0, s, s);
    g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = s * 0.03;
    for (const r of [0.42, 0.34]) { g.beginPath(); g.arc(s / 2, s / 2, s * r, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = "rgba(255,255,255,.85)";
    g.beginPath(); g.ellipse(s / 2, s / 2, s * 0.17, s * 0.13, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = color;
    for (const dx of [-1, 1]) { g.beginPath(); g.ellipse(s / 2 + dx * s * 0.06, s / 2, s * 0.03, s * 0.055, 0, 0, Math.PI * 2); g.fill(); }
  } else {
    g.fillStyle = "#f4e9d2"; g.fillRect(0, 0, s, s);
    g.strokeStyle = color; g.lineWidth = s * 0.07; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - s * 0.04, 0, Math.PI * 2); g.stroke();
    if (face === "T") {
      g.fillStyle = "#4a2f1f";
      g.beginPath();
      for (let k = 0; k <= 24; k++) { const a = (k / 24) * Math.PI * 2, r = s * (0.22 + 0.025 * Math.sin(k * 2.7)); g.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r * 0.85); }
      g.fill();
      g.fillStyle = "#6b4630";
      for (let k = 0; k < 14; k++) { const a = k * 2.4, r = s * 0.15 * ((k * 37) % 10) / 10; g.beginPath(); g.arc(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r * 0.8, s * 0.022, 0, 7); g.fill(); }
    } else {
      g.save(); g.translate(s / 2, s / 2); g.rotate(-0.6);
      g.fillStyle = "#d62a1e";
      g.beginPath(); g.moveTo(-s * 0.26, -s * 0.02); g.quadraticCurveTo(0, -s * 0.16, s * 0.28, s * 0.1); g.quadraticCurveTo(0, s * 0.06, -s * 0.26, s * 0.08); g.closePath(); g.fill();
      g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.ellipse(-s * 0.06, -s * 0.04, s * 0.12, s * 0.02, -0.15, 0, 7); g.fill();
      g.fillStyle = "#3d8a2a"; g.fillRect(-s * 0.34, -s * 0.02, s * 0.1, s * 0.08);
      g.restore();
    }
  }
  g.restore();
}

export function createWorld(canvas, labelsEl, hooks) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x120a07);
  scene.fog = new THREE.Fog(0x120a07, 7, 17);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 60);

  buildRoom(scene);
  const ambient = new THREE.HemisphereLight(0xffd9a8, 0x1c0f0a, 0.55);
  scene.add(ambient);
  const lamp = new THREE.SpotLight(0xffc27a, 70, 9, 0.95, 0.55, 1.6);
  lamp.position.set(0, 4.2, 0);
  lamp.target.position.set(0, T, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.0004;
  lamp.shadow.radius = 4;
  scene.add(lamp, lamp.target);
  const fill = new THREE.PointLight(0xff9a5a, 6, 9, 1.8);
  fill.position.set(0, 2.6, 0);
  scene.add(fill);

  // ---------------------------------------------------------------- tweens and particles
  const tasks = new Set();
  function tween(dur, fn, ease = easeIO) {
    if (dur <= 0 || hidden()) { fn(1); return Promise.resolve(); }
    return new Promise((res) => tasks.add({ t: 0, dur, fn, ease, res }));
  }
  const hidden = () => document.hidden || fast;
  let fast = false;

  const TEX = { fire: glow("rgba(255,150,40,1)"), steam: glow("rgba(240,240,240,0.9)"), spark: glow("rgba(255,225,120,1)"), smoke: glow("rgba(90,80,75,0.8)"), dust: glow("rgba(200,180,150,0.8)") };
  const parts = [];
  function emitParticles(kind, at, n, opt = {}) {
    if (hidden()) return;
    for (let k = 0; k < n; k++) {
      const additive = kind === "fire" || kind === "spark";
      const sm = new THREE.SpriteMaterial({ map: TEX[kind], transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
      if (opt.color) sm.color.set(opt.color);
      const s = new THREE.Sprite(sm), spread = opt.spread ?? 0.2;
      s.position.set(at.x + (Math.random() - 0.5) * spread, at.y + (Math.random() - 0.5) * spread * 0.6, at.z + (Math.random() - 0.5) * spread);
      const size = (opt.size ?? 0.25) * (0.6 + Math.random() * 0.8);
      s.scale.setScalar(size);
      const v = new THREE.Vector3((Math.random() - 0.5) * (opt.vx ?? 0.3), (opt.vy ?? 0.8) * (0.6 + Math.random() * 0.8), (Math.random() - 0.5) * (opt.vx ?? 0.3));
      scene.add(s);
      parts.push({ s, v, life: (opt.life ?? 1) * (0.7 + Math.random() * 0.6), age: -(opt.delay ?? 0) * Math.random(), size, grow: opt.grow ?? 1, g: opt.gravity ?? 0 });
    }
  }
  const confettiGeo = new THREE.PlaneGeometry(0.05, 0.08);
  function confetti(at) {
    if (hidden()) return;
    for (let k = 0; k < 90; k++) {
      const m = new THREE.Mesh(confettiGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(Math.random(), 0.8, 0.6), side: THREE.DoubleSide, transparent: true }));
      m.position.copy(at);
      scene.add(m);
      parts.push({ s: m, mesh: true, v: new THREE.Vector3((Math.random() - 0.5) * 3, 2.5 + Math.random() * 2.5, (Math.random() - 0.5) * 3), life: 3.2, age: 0, spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, 0), g: -4.5 });
    }
  }
  function stepParticles(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.age += dt;
      if (p.age < 0) { p.s.visible = false; continue; }
      p.s.visible = true;
      p.v.y += p.g * dt;
      if (p.mesh) { p.v.multiplyScalar(0.985); p.s.rotation.x += p.spin.x * dt; p.s.rotation.y += p.spin.y * dt; }
      p.s.position.addScaledVector(p.v, dt);
      const k = p.age / p.life;
      if (p.mesh) p.s.material.opacity = Math.min(1, (1 - k) * 3);
      else { p.s.material.opacity = Math.sin(Math.min(1, k) * Math.PI); p.s.scale.setScalar(p.size * (1 + k * p.grow)); }
      if (k >= 1) { scene.remove(p.s); p.s.material.dispose(); parts.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------- seats, pigs, labels
  let seats = [], me = 0, n = 0, mode = null, model = null;
  const seatAngle = (i) => ((i - me) * Math.PI * 2) / n;
  const dirOf = (i) => new THREE.Vector3(Math.sin(seatAngle(i)), 0, Math.cos(seatAngle(i)));
  const sideOf = (i) => { const d = dirOf(i); return new THREE.Vector3(d.z, 0, -d.x); };
  const at = (i, r, side = 0, y = T) => dirOf(i).multiplyScalar(r).add(sideOf(i).multiplyScalar(side)).setY(y);
  const headOf = (i) => (seats[i] ? seats[i].pig.head.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 1.8, 0));

  function setTable(players, mySeat) {
    const key = players.map((p) => p.pig + p.name).join("|") + "@" + mySeat;
    if (key === setTable.key) return;
    setTable.key = key;
    for (const s of seats) { scene.remove(s.root); s.label.remove(); }
    me = Math.max(0, mySeat);
    n = players.length;
    seats = players.map((p, i) => {
      const color = SEAT_COLORS[p.pig];
      const pig = makePig(p.pig, color), root = pig.root;
      root.position.copy(dirOf(i).multiplyScalar(SEAT_R));
      root.rotation.y = seatAngle(i) + Math.PI;
      scene.add(root);
      if (i === mySeat) root.visible = false;
      pig.pig.traverse((o) => { o.userData.pick = { kind: "pig", seat: i }; });
      const label = document.createElement("div");
      label.className = "seat-label";
      label.style.setProperty("--seat", color);
      label.innerHTML = `<div class="bubble" hidden></div><div class="emote" hidden></div><div class="tag"><b></b><small></small></div>`;
      label.querySelector("b").textContent = p.name + (i === mySeat ? " (you)" : "");
      labelsEl.append(label);
      return { i, pig, root, color, label, look: null, lookAt: 0, gone: null, glance: Math.random() * 3, glanceSeat: null };
    });
    resetCamera();
    clearProps();
  }

  // ---------------------------------------------------------------- camera: you sit at your stool and look around
  const BASE_PITCH = 0.47;
  const cam = { yaw: 0, pitch: BASE_PITCH, ty: 0, tp: BASE_PITCH, high: 0, th: 0 };
  function resetCamera() { cam.ty = 0; cam.tp = BASE_PITCH; }
  let drag = null, sent = 0;
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId }; });
  addEventListener("pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (!e.buttons) { drag = null; canvas.classList.remove("dragging"); return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.moved > 6) { canvas.setPointerCapture?.(e.pointerId); canvas.classList.add("dragging"); }
    cam.ty = Math.max(-1.35, Math.min(1.35, cam.ty - dx * 0.0042));
    cam.tp = Math.max(-0.2, Math.min(1.1, cam.tp + dy * 0.0036));
  });
  addEventListener("pointercancel", () => { drag = null; canvas.classList.remove("dragging"); });
  addEventListener("pointerup", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    canvas.classList.remove("dragging");
    if (drag.moved < 6) pick(e);
    drag = null;
  });
  canvas.addEventListener("dblclick", resetCamera);

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let pickable = { pig: new Set(), mat: new Set(), pile: new Set() };
  function setPickable(p) { pickable = { pig: new Set(p.pig ?? []), mat: new Set(p.mat ?? []), pile: new Set(p.pile ?? []) }; refreshHighlights(); }
  function hitOf(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    for (const h of ray.intersectObjects(scene.children, true)) {
      const p = h.object.userData.pick;
      if (p && pickable[p.kind]?.has(p.seat)) return p;
    }
    return null;
  }
  function pick(e) { const p = hitOf(e); if (p) hooks.onPick?.(p); }
  canvas.addEventListener("pointermove", (e) => { if (!drag) canvas.style.cursor = hitOf(e) ? "pointer" : ""; });

  // ---------------------------------------------------------------- props
  const props = new THREE.Group();
  scene.add(props);
  const coasterGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.034, 40);
  const coasterTex = new Map();
  function coasterMat(face, color) {
    const key = face + color;
    if (!coasterTex.has(key)) coasterTex.set(key, new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g, s) => drawCoaster(g, s, face, color)).tex, roughness: 0.55 }));
    return coasterTex.get(key);
  }
  let coasters = [], plates = [], decks = [], cards = new Map(), cup = null, cupPest = null, penaltyPile = null, extras = [];
  const sideMat = new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.8 });
  function clearProps() {
    props.clear();
    coasters = []; plates = []; decks = []; cards = new Map(); cup = null; cupPest = null; penaltyPile = null;
    for (const x of extras) scene.remove(x);
    extras = [];
  }

  function makePlate(color) {
    const pts = [[0, 0.004], [0.2, 0.004], [0.22, 0.008], [0.3, 0.032], [0.345, 0.048], [0.35, 0.044], [0.3, 0.026], [0.22, 0.0], [0, 0.0]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.Group();
    const dish = new THREE.Mesh(new THREE.LatheGeometry(pts, 48), new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.25, metalness: 0.05, side: THREE.DoubleSide }));
    g.add(dish);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.012, 8, 48), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.046;
    g.add(rim);
    const under = new THREE.Mesh(new THREE.CircleGeometry(0.2, 36), new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.5 }));
    under.rotation.x = Math.PI / 2;
    under.position.y = -0.001;
    g.add(under);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  }

  const cardGeo = new THREE.BoxGeometry(0.17, 0.004, 0.24);
  const cardBack = new THREE.MeshStandardMaterial({ map: canvasTex(128, 180, (g, w, h) => {
    g.fillStyle = "#1c1430"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#e0b54a"; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = "#e0b54a"; g.font = "bold 46px Georgia"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("?", w / 2, h / 2);
  }).tex, roughness: 0.6 });
  const cardEdge = new THREE.MeshStandardMaterial({ color: 0x0f0b18 });
  const cardFaces = new Map();
  // Card faces carry a snapshot of the same 3D pest, so the hand, the table and the bugs all match.
  const iconRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  iconRenderer.setSize(200, 200);
  iconRenderer.outputColorSpace = THREE.SRGBColorSpace;
  const iconScene = new THREE.Scene(), iconCam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  iconScene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2.2));
  const iconSun = new THREE.DirectionalLight(0xffffff, 1.6); iconSun.position.set(2, 3, 2); iconScene.add(iconSun);
  iconCam.position.set(1.4, 1.6, 2.2); iconCam.lookAt(0, 0.25, 0);
  function cardCanvas(info) {
    const key = info.k + (info.royal ? "*" : "");
    if (cardFaces.has(key)) return cardFaces.get(key);
    const p = PESTS[info.k];
    const pest = makePest(info.k, info.royal);
    if (info.k === "rat" || info.k === "scorpion") pest.root.scale.setScalar(0.8);
    pest.root.rotation.y = -0.5;
    iconScene.add(pest.root);
    pest.update(0.3);
    iconRenderer.render(iconScene, iconCam);
    iconScene.remove(pest.root);
    const { tex, canvas: c } = canvasTex(256, 360, (g, w, h) => {
      g.fillStyle = "#15101f"; g.fillRect(0, 0, w, h);
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, p.color); grad.addColorStop(1, "#1a1424");
      g.fillStyle = grad;
      g.beginPath(); g.roundRect(12, 12, w - 24, h - 24, 18); g.fill();
      g.fillStyle = "rgba(255,255,255,.16)"; g.beginPath(); g.arc(w / 2, 150, 92, 0, 7); g.fill();
      if (info.k !== "blank") g.drawImage(iconRenderer.domElement, 28, 40, 200, 200);
      g.fillStyle = "#fff"; g.font = "bold 34px Georgia, serif"; g.textAlign = "center";
      g.shadowColor = "rgba(0,0,0,.7)"; g.shadowBlur = 6;
      g.fillText(info.royal ? "Royal " + p.name : p.name, w / 2, 300, w - 30);
      if (info.royal) { g.font = "40px serif"; g.fillText("👑", 44, 62); g.fillText("👑", w - 44, 62); }
      if (info.sp === "joker") { g.font = "20px Georgia"; g.fillText("Any pest but Royal", w / 2, 334); }
      if (info.sp === "blank") { g.font = "20px Georgia"; g.fillText("Always wrong", w / 2, 334); }
    });
    const entry = { tex, url: c.toDataURL("image/png"), mat: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }) };
    cardFaces.set(key, entry);
    return entry;
  }
  function makeCard(info) {
    const face = info ? cardCanvas(info).mat : cardBack;
    const m = new THREE.Mesh(cardGeo, [cardEdge, cardEdge, face, cardBack, cardEdge, cardEdge]);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function makeCup() {
    const pts = [];
    for (let k = 0; k <= 10; k++) pts.push(new THREE.Vector2(lerp(0.2, 0.15, k / 10), (k / 10) * 0.42));
    pts.push(new THREE.Vector2(0.0, 0.42));
    const g = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({ color: 0xd8202a, roughness: 0.35, metalness: 0.05, side: THREE.DoubleSide, transparent: true });
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), red);
    g.add(body);
    for (const y of [0.12, 0.2]) {
      const ridge = new THREE.Mesh(new THREE.TorusGeometry(lerp(0.2, 0.15, y / 0.42) + 0.004, 0.006, 6, 40), red);
      ridge.rotation.x = Math.PI / 2; ridge.position.y = y; g.add(ridge);
    }
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 8, 40), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, transparent: true }));
    lip.rotation.x = Math.PI / 2; lip.position.y = 0.006; g.add(lip);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    g.userData.mats = [red, lip.material];
    return g;
  }

  // ---------------------------------------------------------------- layout: where everything rests for the current model
  function coasterRest(i) {
    const s = model.seats[i], out = [];
    const plate = at(i, 1.42), base = s.plate ? T + 0.01 : T + 0.05;
    for (let k = 0; k < s.down; k++) out.push({ pos: plate.clone().setY(base + 0.018 + k * 0.036), up: false });
    const r = s.shown.length;
    for (let k = 0; k < r; k++) {
      const slot = r - 1 - k;
      out.push({ pos: at(i, 1.02, (slot - (r - 1) / 2) * 0.36, T + 0.018), up: true, face: s.shown[slot] });
    }
    for (let k = 0; k < s.hand; k++) out.push({ pos: at(i, 1.66, 0.5, T + 0.018 + (s.hand - 1 - k) * 0.036), up: false });
    return out;
  }
  function cardRest(i) {
    const out = [], rows = {};
    for (const c of model.rows[i]) (rows[c.k] ??= []).push(c);
    const kinds = KIND_ORDER.filter((k) => model.kinds.includes(k));
    kinds.forEach((k, slot) => (rows[k] ?? []).forEach((c, depth) => {
      const p = at(i, 1.5 - depth * 0.06, (slot - (kinds.length - 1) / 2) * 0.19, T + 0.003 + depth * 0.005);
      out.push({ id: c.id, info: c, pos: p, rot: seatAngle(i) });
    }));
    return out;
  }
  const deckPos = (i) => at(i, 1.75, 0.62);
  const cupRest = () => (model.cup ? at(model.cup.at, 1.0, 0, T) : at(model.turn ?? 0, 1.0, 0, T));

  const quatFrom = (up, yaw) => new THREE.Quaternion().setFromEuler(new THREE.Euler(up ? Math.PI : 0, 0, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
  const targets = new Map();
  function layout() {
    targets.clear();
    if (mode === "pepper") {
      model.seats.forEach((s, i) => {
        const pl = plates[i];
        targets.set(pl, { pos: at(i, 1.42, 0, s.plate ? T : T + 0.048), quat: quatFrom(!s.plate, seatAngle(i)) });
        const rest = coasterRest(i);
        coasters[i].forEach((c, k) => {
          const r = rest[k];
          if (!r) { c.visible = false; return; }
          c.visible = true;
          if (r.face) c.material[2] = coasterMat(r.face, seats[i].color);
          targets.set(c, { pos: r.pos, quat: quatFrom(r.up, seatAngle(i) + (r.up ? Math.PI : 0)) });
        });
      });
    }
    if (mode === "pest") {
      const live = new Set();
      model.rows.forEach((_, i) => cardRest(i).forEach((r) => {
        let m = cards.get(r.id);
        if (!m) { m = makeCard(r.info); cards.set(r.id, m); props.add(m); m.position.copy(deckPos(i)); }
        live.add(r.id);
        targets.set(m, { pos: r.pos, quat: quatFrom(false, r.rot + Math.PI) });
      }));
      for (const [id, m] of cards) if (!live.has(id)) { props.remove(m); cards.delete(id); }
      decks.forEach((d, i) => {
        const h = Math.max(0.001, model.deck[i] * 0.0045);
        d.scale.y = h / 0.01;
        d.visible = model.deck[i] > 0;
        targets.set(d, { pos: deckPos(i).setY(T + h / 2), quat: quatFrom(false, seatAngle(i)) });
      });
      if (cup) targets.set(cup, { pos: cupRest(), quat: new THREE.Quaternion() });
      if (penaltyPile) {
        penaltyPile.base.visible = model.penalty.n > 1;
        penaltyPile.base.scale.y = Math.max(1, model.penalty.n - 1);
        setPenaltyTop(model.penalty.top);
      }
    }
  }
  function setPenaltyTop(info) {
    const key = info ? info.k + (info.royal ? "*" : "") : "";
    if (penaltyPile.key === key) return;
    penaltyPile.key = key;
    if (penaltyPile.top) props.remove(penaltyPile.top);
    penaltyPile.top = info ? makeCard(info) : null;
    if (penaltyPile.top) { penaltyPile.top.position.set(0, T + 0.004 + Math.max(0, model.penalty.n - 1) * 0.004, 0); penaltyPile.top.rotation.y = 0.3; props.add(penaltyPile.top); }
  }
  // Ease every prop from where it is to where the model puts it, with a small hop for anything that travels.
  function settle(dur = 0.55, stagger = 0) {
    layout();
    const moves = [];
    for (const [o, t] of targets) {
      const d = o.position.distanceTo(t.pos), a = o.quaternion.angleTo(t.quat);
      if (d < 0.002 && a < 0.01) continue;
      moves.push({ o, p0: o.position.clone(), q0: o.quaternion.clone(), t, lift: Math.min(0.35, d * 0.3) + (a > 1 ? 0.12 : 0) });
    }
    if (!moves.length) return Promise.resolve();
    return Promise.all(moves.map((m, k) => (stagger ? wait(k * stagger * 1000) : Promise.resolve()).then(() => tween(dur, (e) => {
      m.o.position.lerpVectors(m.p0, m.t.pos, e);
      m.o.position.y += Math.sin(e * Math.PI) * m.lift;
      m.o.quaternion.slerpQuaternions(m.q0, m.t.quat, e);
    }))));
  }
  function snap() { layout(); for (const [o, t] of targets) { o.position.copy(t.pos); o.quaternion.copy(t.quat); } }

  // ---------------------------------------------------------------- building a mode's props from scratch
  function build(nextMode, m) {
    clearProps();
    mode = nextMode;
    model = m;
    if (mode === "pepper") {
      seats.forEach((s, i) => {
        const pl = makePlate(s.color);
        pl.traverse((o) => { o.userData.pick = { kind: "mat", seat: i }; });
        props.add(pl);
        plates.push(pl);
        coasters.push(Array.from({ length: 4 }, () => {
          const c = new THREE.Mesh(coasterGeo, [sideMat, coasterMat("back", s.color), coasterMat("back", s.color)]);
          c.castShadow = true; c.receiveShadow = true;
          c.userData.pick = { kind: "mat", seat: i };
          props.add(c);
          return c;
        }));
      });
    }
    if (mode === "pest") {
      seats.forEach((s, i) => {
        const d = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.01, 0.24), [cardEdge, cardEdge, cardBack, cardBack, cardEdge, cardEdge]);
        d.castShadow = true;
        props.add(d);
        decks.push(d);
      });
      cup = makeCup();
      cup.traverse((o) => { o.userData.pick = { kind: "pile", seat: -1 }; });
      props.add(cup);
      if (m.royal) {
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.004, 0.24), [cardEdge, cardEdge, cardBack, cardBack, cardEdge, cardEdge]);
        base.geometry.translate(0, 0.002, 0);
        base.position.set(0, T, 0); base.rotation.y = 0.3;
        props.add(base);
        penaltyPile = { base, top: null, key: null };
      }
    }
    for (const s of seats) restorePig(s);
    snap();
  }
  function restorePig(s) {
    if (s.gone) { scene.remove(s.gone); s.gone = null; }
    s.pig.pig.visible = s.i !== me;
    s.pig.flush(0); s.pig.droop(0);
    s.pig.pig.scale.setScalar(s.pig.size);
  }

  // ---------------------------------------------------------------- the mirror model
  function modelFromView(v) {
    const g = v.game;
    if (g.kind === "pepper") return {
      seats: g.seats.map((s) => ({ hand: s.hand, down: s.mat - s.shown.length, shown: [...s.shown], plate: s.plate, out: s.out })),
    };
    return {
      royal: g.royal, kinds: g.royal ? KIND_ORDER.filter((k) => k !== "spider") : KIND_ORDER,
      rows: g.table.map((r) => r.map((c) => ({ ...c }))), deck: [...g.hands], penalty: { ...g.penalty },
      cup: g.offer ? { at: g.offer.to } : null, turn: g.turn ?? g.loser, loser: g.loser,
    };
  }
  function reset(v) {
    if (!v.game) { clearProps(); mode = null; model = null; for (const s of seats) restorePig(s); return; }
    build(v.game.kind, modelFromView(v));
    // A pig that went out earlier in this game stays out after a reload.
    if (mode === "pepper") model.seats.forEach((s, i) => { if (s.out) showBacon(seats[i], false); });
    if (mode === "pest" && v.game.loser !== null && v.game.loser !== undefined) seats[v.game.loser].pig.pig.visible = false;
    setKnown(v);
  }

  // The cup turns see-through, with the bug inside, for pigs who know what is under it.
  function setKnown(v) {
    if (mode !== "pest" || !cup) return;
    const card = v?.game?.offer?.card ?? null;
    const key = card ? card.id : null;
    if (cupPest && cupPest.key !== key) { cup.remove(cupPest.pest.root); cupPest = null; }
    if (card && !cupPest && card.k !== "blank") {
      const pest = makePest(card.k, card.royal);
      pest.root.scale.setScalar(0.27);
      pest.root.rotation.y = Math.random() * 6;
      cup.add(pest.root);
      cupPest = { pest, key };
    }
    for (const m of cup.userData.mats) m.opacity = card ? 0.42 : 1;
    for (const m of cup.userData.mats) m.depthWrite = !card;
  }

  // ---------------------------------------------------------------- shared little effects
  function bubble(i, text, ms = 2200) {
    const s = seats[i];
    if (!s) return;
    const b = s.label.querySelector(".bubble");
    b.textContent = text;
    b.hidden = false;
    b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
    clearTimeout(s.bubbleT);
    s.bubbleT = setTimeout(() => { b.hidden = true; }, ms);
  }
  const EMO = { laugh: "😂", angry: "😡", shock: "😱", love: "😍", cry: "😭", smug: "😏" };
  function emote(i, e) {
    const s = seats[i];
    if (!s || !EMO[e]) return;
    const el = s.label.querySelector(".emote");
    el.textContent = EMO[e];
    el.hidden = false;
    el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
    clearTimeout(s.emoT);
    s.emoT = setTimeout(() => { el.hidden = true; }, 2400);
    if (e === "laugh") s.pig.shake(0.9);
    if (e === "shock") s.pig.hop();
    if (e === "angry") { s.pig.flush(0.7); setTimeout(() => s.pig.flush(0), 1500); emitParticles("steam", headOf(i).add(new THREE.Vector3(0, 0.25, 0)), 8, { size: 0.2, vy: 0.6 }); }
    if (e === "love") emitParticles("spark", headOf(i).add(new THREE.Vector3(0, 0.3, 0)), 10, { color: "#ff6b9a", vy: 0.5 });
    if (e === "cry") { s.pig.droop(0.35); setTimeout(() => s.pig.droop(0), 1800); }
    if (e === "smug") s.pig.nod(0.6);
  }
  let focus = null;
  function setFocus(i, from = null) { focus = { seat: i, from }; }

  const chiliGeo = (() => {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.09, 0.02, 0), new THREE.Vector3(-0.02, 0.03, 0), new THREE.Vector3(0.05, 0.015, 0), new THREE.Vector3(0.1, -0.02, 0)]);
    const g = new THREE.TubeGeometry(curve, 16, 0.025, 8);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), k = (0.12 - x) / 0.21; const c = curve.getPoint(Math.max(0, Math.min(1, (x + 0.09) / 0.19))); pos.setY(i, c.y + (pos.getY(i) - c.y) * Math.max(0.25, k)); pos.setZ(i, pos.getZ(i) * Math.max(0.25, k)); }
    g.computeVertexNormals();
    return g;
  })();
  const chiliMat = new THREE.MeshStandardMaterial({ color: 0xd42318, roughness: 0.25 }), stemMat = new THREE.MeshStandardMaterial({ color: 0x3f8a2a });
  function makeChili() {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(chiliGeo, chiliMat));
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.05, 6), stemMat);
    stem.rotation.z = Math.PI / 2; stem.position.set(-0.11, 0.02, 0);
    g.add(stem);
    g.traverse((o) => { o.castShadow = true; });
    return g;
  }
  const truffleGeo = (() => { const g = new THREE.IcosahedronGeometry(0.05, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); v.multiplyScalar(1 + (Math.sin(v.x * 140) * Math.cos(v.z * 120) + Math.sin(v.y * 90)) * 0.08); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; })();
  const truffleMat = new THREE.MeshStandardMaterial({ color: 0x4b3022, roughness: 0.95, flatShading: true });
  const makeTruffle = () => { const m = new THREE.Mesh(truffleGeo, truffleMat); m.castShadow = true; return m; };

  // A thing flies from `from` into a pig's mouth and the pig chews it down.
  async function feed(i, obj, from, dur = 0.7) {
    const s = seats[i];
    scene.add(obj);
    obj.position.copy(from);
    s.pig.lookAt(from);
    const p0 = from.clone();
    await tween(dur, (e) => {
      const mouth = s.pig.mouthWorld().add(dirOf(i).multiplyScalar(0.04));
      obj.position.lerpVectors(p0, mouth, e);
      obj.position.y += Math.sin(e * Math.PI) * 0.3;
      obj.rotation.y += 0.15;
      obj.scale.setScalar(1 - e * 0.55);
    });
    s.pig.chew(1.1);
    await tween(0.35, (e) => obj.scale.setScalar(0.45 * (1 - e)));
    scene.remove(obj);
  }

  async function gulpWater(i, times = 3) {
    const s = seats[i], glass = new THREE.Group();
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1, depthWrite: false });
    glass.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.2, 20, 1, true), glassMat));
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.17, 20), new THREE.MeshStandardMaterial({ color: 0x5fb6ff, transparent: true, opacity: 0.7, roughness: 0.1 }));
    water.geometry.translate(0, 0.085, 0);
    water.position.y = -0.095;
    glass.add(water);
    scene.add(glass);
    const rest = at(i, 1.75, -0.35, T + 0.1), arm = seats[i].pig.arms[0];
    glass.position.copy(rest).setY(T + 1.2);
    await tween(0.35, (e) => glass.position.lerpVectors(rest.clone().setY(T + 1.2), rest, easeOut(e)));
    for (let k = 0; k < times; k++) {
      s.pig.reach(0, new THREE.Euler(-2.1, 0, 0.25));
      const p0 = glass.position.clone();
      await tween(0.4, (e) => { glass.position.lerpVectors(p0, s.pig.mouthWorld().add(new THREE.Vector3(0, -0.05, 0)).add(dirOf(i).multiplyScalar(0.12)), e); glass.rotation.x = 0; });
      await tween(0.55, (e) => { glass.rotation.set(-e * 1.4 * Math.cos(seatAngle(i)), 0, e * 1.4 * Math.sin(seatAngle(i))); water.scale.y = 1 - e * 0.95; });
      s.pig.chew(0.4);
      if (i !== me) emitParticles("steam", headOf(i).add(new THREE.Vector3(0, 0.3, 0)), 6, { size: 0.22, vy: 0.7, life: 0.9 });
      await tween(0.35, (e) => { glass.rotation.set(-(1 - e) * 1.4 * Math.cos(seatAngle(i)), 0, (1 - e) * 1.4 * Math.sin(seatAngle(i))); glass.position.lerpVectors(glass.position.clone(), rest, e); });
      await tween(0.25, (e) => { water.scale.y = 0.05 + e * 0.95; });
    }
    s.pig.reach(0, null);
    void arm;
    await tween(0.3, (e) => { glassMat.opacity = 0.35 * (1 - e); water.material.opacity = 0.7 * (1 - e); });
    scene.remove(glass);
  }

  function showBacon(s, animate) {
    s.pig.pig.visible = false;
    const b = makeBacon();
    b.position.copy(s.root.position);
    b.rotation.y = s.root.rotation.y + 0.4;
    scene.add(b);
    s.gone = b;
    if (animate) emitParticles("smoke", b.position.clone().setY(1.1), 24, { size: 0.5, vy: 0.5, life: 2.4, spread: 0.5 });
  }

  // ---------------------------------------------------------------- Pepper events
  async function pepperEvent(e) {
    const S = model.seats;
    switch (e.t) {
      case "place": {
        const s = seats[e.seat];
        setFocus(e.seat);
        s.pig.reach(1, new THREE.Euler(-1.55, 0, 0.1));
        S[e.seat].hand--; S[e.seat].down++;
        await settle(0.6);
        s.pig.reach(1, null);
        return;
      }
      case "turns": setFocus(e.seat); bubble(e.seat, "My move…", 1400); return;
      case "bid": setFocus(e.seat); bubble(e.seat, `I can eat ${e.n}!`, 2600); seats[e.seat].pig.nod(0.5); await wait(700); return;
      case "pass": bubble(e.seat, "Pass", 1800); seats[e.seat].pig.shake(0.6); await wait(450); return;
      case "challenge": setFocus(e.seat); bubble(e.seat, `Flipping ${e.n}. Truffles only!`, 2800); seats[e.seat].pig.hop(); await wait(900); return;
      case "flip": {
        setFocus(e.seat, e.by);
        const s = seats[e.by];
        s.pig.lookAt(at(e.seat, 1.42));
        s.pig.reach(1, new THREE.Euler(-1.6, 0, 0.1));
        S[e.seat].down--; S[e.seat].shown.push(e.face);
        await settle(0.75);
        s.pig.reach(1, null);
        const spot = coasters[e.seat][S[e.seat].down].position.clone();
        if (e.face === "T") { emitParticles("spark", spot.clone().setY(T + 0.1), 14, { size: 0.12, vy: 0.5, life: 0.8 }); await wait(250); return; }
        // A pepper: the challenger has to eat it, right now.
        emitParticles("fire", spot.clone().setY(T + 0.08), 10, { size: 0.18, vy: 0.4, life: 0.6 });
        const chili = makeChili();
        await feed(e.by, chili, spot.clone().setY(T + 0.12), 0.75);
        s.pig.flush(1); s.pig.shake(1.0); s.pig.hop();
        bubble(e.by, "HOT HOT HOT!", 2200);
        if (e.by === me) hooks.onHeat?.(6000);
        else emitParticles("steam", headOf(e.by).add(new THREE.Vector3(0, 0.25, 0)), 22, { size: 0.3, vy: 0.9, life: 1.3, spread: 0.4 });
        await wait(500);
        await gulpWater(e.by, 3);
        return;
      }
      case "spice": {
        hooks.onBanner?.(`${hooks.name(e.seat)} is distracted by the spice, remove one of their coasters`, e.owner);
        return;
      }
      case "discard": {
        const s = S[e.seat], c = coasters[e.seat];
        // Every coaster of the challenger gathers into the hand stack, then one flies off into the dark.
        const total = s.hand + s.down + s.shown.length;
        Object.assign(s, { hand: total, down: 0, shown: [] });
        await settle(0.55, 0.04);
        const lost = c[total - 1], p0 = lost.position.clone(), out = dirOf(e.seat).multiplyScalar(4.5).setY(2.4);
        s.hand = e.left;
        await tween(0.9, (k) => { lost.position.lerpVectors(p0, out, k); lost.rotation.x += 0.3; lost.rotation.z += 0.2; }, easeIO);
        lost.visible = false;
        seats[e.seat].pig.flush(0.25);
        await settle(0.35);
        return;
      }
      case "eliminated": {
        const s = seats[e.seat], plateAt = at(e.seat, 1.42, 0, T + 0.1);
        bubble(e.seat, "No more coasters…", 1800);
        setFocus(e.seat);
        // The plate piles up with peppers, the pig eats every one, and catches fire.
        const pile = [];
        for (let k = 0; k < 14; k++) {
          const c = makeChili(), a = Math.random() * Math.PI * 2, r = Math.random() * 0.2;
          c.position.set(plateAt.x + Math.cos(a) * r, T + 1.6 + k * 0.08, plateAt.z + Math.sin(a) * r);
          c.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
          c.userData.y = T + 0.08 + k * 0.012;
          scene.add(c); pile.push(c);
        }
        await tween(0.9, (k) => pile.forEach((c, j) => { const kk = Math.min(1, Math.max(0, k * 1.6 - j * 0.04)); c.position.y = lerp(T + 1.6 + j * 0.08, c.userData.y, easeOut(kk)); }));
        s.pig.lookAt(plateAt);
        s.pig.droop(0.35);
        for (let k = 0; k < pile.length; k += 2) {
          const pair = pile.slice(k, k + 2);
          s.pig.chew(0.5);
          await tween(0.28, (x) => pair.forEach((c) => c.scale.setScalar(1 - x)));
          pair.forEach((c) => scene.remove(c));
          s.pig.flush(Math.min(1, 0.3 + k / pile.length));
          if (k % 4 === 0 && e.seat !== me) emitParticles("steam", headOf(e.seat).add(new THREE.Vector3(0, 0.25, 0)), 6, { size: 0.25, vy: 0.8 });
        }
        s.pig.droop(0);
        s.pig.shake(2.5);
        bubble(e.seat, "🔥🔥🔥", 2400);
        const body = s.root.position.clone().setY(1.3);
        for (let k = 0; k < 10; k++) { emitParticles("fire", body, 12, { size: 0.55, vy: 1.6, life: 0.9, spread: 0.7, grow: 0.4 }); await wait(180); }
        emitParticles("smoke", body.clone().setY(1.6), 30, { size: 0.7, vy: 0.6, life: 2.6, spread: 0.8 });
        showBacon(s, true);
        S[e.seat].out = true; S[e.seat].hand = 0;
        await settle(0.3);
        await wait(700);
        return;
      }
      case "success": {
        const s = seats[e.seat];
        bubble(e.seat, e.win ? "TRUFFLE FEAST!" : "All truffles!", 2400);
        s.pig.hop();
        S[e.seat].plate = true;
        if (!e.win) {
          // Return the flipped coasters first, so the plate can turn over cleanly.
          for (const x of S) { x.hand += x.down + x.shown.length; x.down = 0; x.shown = []; }
          await settle(0.5, 0.02);
          await settle(0.7);
          emitParticles("spark", at(e.seat, 1.42, 0, T + 0.15), 26, { size: 0.16, vy: 0.9, life: 1 });
        }
        return;
      }
      case "round": {
        for (const x of S) { x.hand += x.down + x.shown.length; x.down = 0; x.shown = []; }
        setFocus(e.starter);
        await settle(0.6, 0.02);
        bubble(e.starter, "I start!", 1500);
        return;
      }
      case "over": {
        const w = seats[e.winner];
        setFocus(e.winner);
        for (const x of S) { x.hand += x.down + x.shown.length; x.down = 0; x.shown = []; }
        S[e.winner].plate = true;
        await settle(0.5);
        const plateAt = at(e.winner, 1.42, 0, T + 0.03), pile = [];
        for (let k = 0; k < 40; k++) {
          const t = makeTruffle(), a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.24, h = (0.24 - r) * 0.7 + Math.random() * 0.05;
          t.position.set(plateAt.x + Math.cos(a) * r, T + 2 + k * 0.05, plateAt.z + Math.sin(a) * r);
          t.userData.y = T + 0.05 + h;
          t.rotation.set(Math.random() * 3, Math.random() * 3, 0);
          scene.add(t); pile.push(t); extras.push(t);
        }
        await tween(1.1, (k) => pile.forEach((t, j) => { const kk = Math.min(1, Math.max(0, k * 1.8 - j * 0.02)); t.position.y = lerp(T + 2 + j * 0.05, t.userData.y, easeOut(kk)); }));
        confetti(at(e.winner, 1.2, 0, T + 0.4));
        w.pig.lookAt(plateAt);
        w.pig.droop(0.3);
        pile.sort((a, b) => b.position.y - a.position.y);
        for (let k = 0; k < pile.length; k += 4) {
          w.pig.chew(0.45);
          const bite = pile.slice(k, k + 4);
          await tween(0.22, (x) => bite.forEach((t) => t.scale.setScalar(1 - x)));
          bite.forEach((t) => scene.remove(t));
        }
        w.pig.droop(0);
        w.pig.hop();
        bubble(e.winner, "Oink! I win!", 3000);
        return;
      }
    }
  }

  // ---------------------------------------------------------------- Pest Poker events
  async function underCup(from, to, claimText) {
    bubble(from, claimText, 2600);
    seats[from].pig.lookAt(headOf(to));
    setFocus(to, from);
    await settle(0.85);
  }
  async function attack(info, victim, startPos, scaleTo = 1.6) {
    const pest = info.k === "blank" ? null : makePest(info.k, info.royal);
    if (!pest) { emitParticles("dust", startPos.clone().setY(T + 0.1), 18, { size: 0.3, vy: 0.4, life: 1.2, spread: 0.3 }); await wait(700); return; }
    const root = pest.root;
    root.position.copy(startPos).setY(T);
    root.scale.setScalar(0.27);
    scene.add(root);
    live.add(pest);
    await wait(350);
    // It escapes, grows to full size, and goes for the pig that guessed wrong.
    const target = at(victim, 1.85, 0, T);
    root.lookAt(target.clone().setY(T));
    pest.walking = true;
    await tween(0.55, (e) => root.scale.setScalar(lerp(0.27, scaleTo, e)), easeOut);
    const p0 = root.position.clone();
    await tween(0.6, (e) => root.position.lerpVectors(p0, target, e));
    pest.frenzy = 1;
    const s = seats[victim];
    s.pig.shake(1.4); s.pig.flush(0.6);
    bubble(victim, "OUCH!", 1500);
    for (let k = 0; k < 3; k++) {
      await tween(0.16, (e) => { root.position.y = T + Math.sin(e * Math.PI) * 0.35; root.position.lerpVectors(target, s.pig.mouthWorld().setY(T + 0.2), Math.sin(e * Math.PI) * 0.35); });
      emitParticles("dust", s.pig.mouthWorld().add(new THREE.Vector3(0, -0.2, 0)), 5, { size: 0.15, vy: 0.4, life: 0.5 });
    }
    s.pig.flush(0);
    pest.frenzy = 0;
    const p1 = root.position.clone(), rowPos = at(victim, 1.5, 0, T);
    await tween(0.5, (e) => { root.position.lerpVectors(p1, rowPos, e); root.scale.setScalar(lerp(scaleTo, 0.05, e)); });
    scene.remove(root);
    live.delete(pest);
  }
  const live = new Set();

  async function pestEvent(e) {
    const M = model;
    switch (e.t) {
      case "offer": {
        const s = seats[e.from];
        s.pig.reach(1, new THREE.Euler(-1.5, 0, 0.1));
        M.deck[e.from]--;
        M.cup = { at: e.from };
        await settle(0.35);
        const card = makeCard(null), p0 = deckPos(e.from).setY(T + 0.05), p1 = at(e.from, 1.0, 0, T + 0.004);
        card.rotation.set(Math.PI, seatAngle(e.from), 0);
        props.add(card);
        await tween(0.45, (k) => { card.position.lerpVectors(p0, p1, k); card.position.y += Math.sin(k * Math.PI) * 0.15; });
        // The cup comes down over the card, and the card wakes up as a tiny pest underneath.
        const c0 = cup.position.clone(), cupUp = p1.clone().setY(T + 0.45);
        await tween(0.3, (k) => cup.position.lerpVectors(c0, cupUp, k));
        await tween(0.25, (k) => cup.position.lerpVectors(cupUp, p1.clone().setY(T), k), easeOut);
        props.remove(card);
        s.pig.reach(1, null);
        M.cup = { at: e.to };
        await underCup(e.from, e.to, `It's a ${claimName(e.claim)}!`);
        return;
      }
      case "peek": {
        const s = seats[e.seat];
        bubble(e.seat, "Let me peek…", 1500);
        s.pig.droop(0.25);
        s.pig.reach(1, new THREE.Euler(-1.6, 0, 0.1));
        const q0 = cup.quaternion.clone(), axis = sideOf(e.seat), tilted = new THREE.Quaternion().setFromAxisAngle(axis, -0.7);
        const p0 = cup.position.clone();
        await tween(0.35, (k) => { cup.quaternion.slerpQuaternions(q0, tilted, k); cup.position.copy(p0).add(dirOf(e.seat).multiplyScalar(0.12 * k)).setY(T + 0.08 * k); });
        await wait(700);
        await tween(0.3, (k) => { cup.quaternion.slerpQuaternions(tilted, q0, k); cup.position.copy(p0).add(dirOf(e.seat).multiplyScalar(0.12 * (1 - k))).setY(T + 0.08 * (1 - k)); });
        s.pig.droop(0); s.pig.reach(1, null);
        return;
      }
      case "pass": {
        M.cup = { at: e.to };
        await underCup(e.from, e.to, `It's a ${claimName(e.claim)}!`);
        return;
      }
      case "call": {
        const caller = seats[e.seat];
        bubble(e.seat, e.says ? `It IS a ${claimName(e.claim)}!` : `It's NOT a ${claimName(e.claim)}!`, 2400);
        caller.pig.nod(0.5);
        await wait(900);
        setKnownCard(null);
        // The cup lifts and flips away, revealing the pest to every pig.
        const p0 = cup.position.clone(), p1 = p0.clone().setY(T + 0.9);
        caller.pig.reach(1, new THREE.Euler(-1.7, 0, 0.1));
        await tween(0.45, (k) => { cup.position.lerpVectors(p0, p1, k); cup.rotation.x = k * Math.PI * 0.9; }, easeOut);
        caller.pig.reach(1, null);
        bubble(e.seat, e.correct ? "Called it!" : "Oh no…", 1800);
        if (e.correct) caller.pig.hop(); else caller.pig.shake(0.8);
        await attack(e.card, e.to, p0);
        cup.rotation.x = 0;
        if (e.card.sp) M.deck[e.to]++;
        else { M.rows[e.to].push(e.card); const m = makeCard(e.card); m.position.copy(at(e.to, 1.5, 0, T + 0.01)); cards.set(e.card.id, m); props.add(m); }
        M.cup = null; M.turn = e.to;
        cup.position.copy(at(e.to, 1.0, 0, T + 0.8));
        await settle(0.5);
        setFocus(e.to);
        return;
      }
      case "penalty": {
        bubble(e.seat, "A royal! Penalty card…", 1800);
        const card = makeCard(e.card), p0 = new THREE.Vector3(0, T + 0.02, 0);
        props.add(card);
        card.position.copy(p0);
        M.penalty.n--; M.penalty.top = e.top;
        if (penaltyPile) setPenaltyTop(e.top);
        const p1 = at(e.seat, 1.5, 0, T + 0.01);
        await tween(0.7, (k) => { card.position.lerpVectors(p0, p1, k); card.position.y += Math.sin(k * Math.PI) * 0.4; card.rotation.y = lerp(0.3, seatAngle(e.seat) + Math.PI, k); });
        props.remove(card);
        if (e.card.sp) M.deck[e.seat]++;
        else M.rows[e.seat].push(e.card);
        await settle(0.35);
        return;
      }
      case "special":
        bubble(e.seat, e.sp === "joker" ? "The Shadow Joker!" : "Nothing at all!", 2400);
        return;
      case "placed": {
        M.deck[e.seat] -= e.cards.length;
        M.turn = e.seat;
        M.rows[e.seat].push(...e.cards);
        for (const c of e.cards) { const m = makeCard(c); m.position.copy(deckPos(e.seat).setY(T + 0.05)); cards.set(c.id, m); props.add(m); }
        await settle(0.7, 0.15);
        return;
      }
      case "over": {
        const loser = e.loser, s = seats[loser];
        setFocus(loser);
        bubble(loser, e.reason === "set" ? "That's too many pests!" : "I'm out of cards!", 2600);
        await wait(900);
        // Every pest on the table wakes up and swarms the loser.
        const swarm = [];
        for (const [id, m] of cards) {
          const info = M.rows.flat().find((c) => c.id === id);
          if (!info) continue;
          const pest = makePest(info.k, info.royal);
          pest.root.position.copy(m.position).setY(T);
          pest.root.scale.setScalar(0.2);
          scene.add(pest.root);
          live.add(pest);
          pest.walking = true;
          swarm.push({ pest, from: m.position.clone().setY(T), off: new THREE.Vector3((Math.random() - 0.5) * 0.9, 0, (Math.random() - 0.5) * 0.5) });
          props.remove(m);
        }
        cards.clear();
        await tween(0.6, (k) => swarm.forEach((w) => w.pest.root.scale.setScalar(lerp(0.2, 0.8, k))));
        const target = at(loser, 2.05, 0, T);
        await tween(1.3, (k) => swarm.forEach((w, j) => {
          const kk = Math.min(1, Math.max(0, k * 1.4 - (j % 6) * 0.06));
          const to = target.clone().add(w.off);
          w.pest.root.position.lerpVectors(w.from, to, easeIO(kk));
          w.pest.root.lookAt(to.x, w.pest.root.position.y, to.z);
        }));
        for (const w of swarm) w.pest.frenzy = 1;
        s.pig.shake(3);
        bubble(loser, "AAAAH!", 2000);
        for (let k = 0; k < 8; k++) {
          for (const w of swarm) w.pest.root.position.y = T + Math.abs(Math.sin(k * 1.7 + w.off.x * 9)) * 0.45;
          emitParticles("dust", s.root.position.clone().setY(1.3), 6, { size: 0.35, vy: 0.5, spread: 0.6 });
          await wait(170);
        }
        for (const w of swarm) w.pest.root.position.y = T;
        // When the swarm clears, only a pig skeleton is left, and then that fades away too.
        s.pig.pig.visible = false;
        const bones = makeSkeleton(s.pig.size);
        bones.position.copy(s.root.position);
        bones.rotation.y = s.root.rotation.y;
        scene.add(bones);
        s.gone = bones;
        await tween(0.8, (k) => swarm.forEach((w) => w.pest.root.scale.setScalar(0.8 * (1 - k))));
        for (const w of swarm) { scene.remove(w.pest.root); live.delete(w.pest); }
        await wait(1600);
        await tween(1.8, (k) => bones.userData.mats.forEach((m) => { m.opacity = 1 - k; }));
        bones.visible = false;
        return;
      }
    }
  }
  function setKnownCard() { if (cupPest) { cup.remove(cupPest.pest.root); cupPest = null; } for (const m of cup.userData.mats) { m.opacity = 1; m.depthWrite = true; } }

  async function play(e) {
    if (e.t === "start" || e.t === "lobby") return;
    if (!model) return;
    if (mode === "pepper") return pepperEvent(e);
    if (mode === "pest") return pestEvent(e);
  }

  // ---------------------------------------------------------------- per-frame
  const clock = new THREE.Clock();
  let cupJiggle = 2 + Math.random() * 3, wantLook = { yaw: 0, pitch: BASE_PITCH };
  const camHigh = () => mode === "pepper" && model?.seats[me]?.out;
  function frame() {
    const raw = Math.min(0.25, clock.getDelta()), dt = Math.min(0.05, raw), t = clock.elapsedTime;
    for (const task of [...tasks]) {
      task.t += raw;
      const k = Math.min(1, task.t / task.dur);
      task.fn(task.ease(k));
      if (k >= 1) { tasks.delete(task); task.res(); }
    }
    cam.yaw += (cam.ty - cam.yaw) * (1 - Math.exp(-10 * dt));
    cam.pitch += (cam.tp - cam.pitch) * (1 - Math.exp(-10 * dt));
    cam.th = camHigh() ? 1 : 0;
    cam.high += (cam.th - cam.high) * (1 - Math.exp(-2 * dt));
    if (n) {
      const a = seatAngle(me), eyeR = SEAT_R + 1.45 + cam.high * 0.5, eyeY = 2.95 + cam.high * 0.7;
      camera.position.set(Math.sin(a) * eyeR, eyeY, Math.cos(a) * eyeR);
      const p = cam.pitch + cam.high * 0.12, y = cam.yaw;
      const dir = new THREE.Vector3(-Math.sin(y) * Math.cos(p), -Math.sin(p), -Math.cos(y) * Math.cos(p)).applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
      camera.lookAt(camera.position.clone().add(dir));
      if (Math.abs(wantLook.yaw - cam.yaw) > 0.03 || Math.abs(wantLook.pitch - cam.pitch) > 0.03) {
        if (t - sent > 0.12) { sent = t; wantLook = { yaw: cam.yaw, pitch: cam.pitch }; hooks.onLook?.(cam.yaw, cam.pitch - BASE_PITCH); }
      }
    }
    // Heads: people follow where their player is looking, everyone else follows the action.
    for (const s of seats) {
      if (s.i === me) continue;
      if (s.look && t - s.lookAt < 8) { s.pig.lookAngles(s.look.yaw, s.look.pitch + 0.2); }
      else {
        s.glance -= dt;
        if (s.glance < 0) { s.glance = 1.5 + Math.random() * 3.5; s.glanceSeat = Math.random() < 0.3 ? Math.floor(Math.random() * n) : null; }
        let target;
        if (s.glanceSeat !== null && s.glanceSeat !== s.i) target = headOf(s.glanceSeat);
        else if (focus && focus.seat === s.i && focus.from !== null && focus.from !== undefined) target = headOf(focus.from);
        else if (focus && focus.seat !== s.i && focus.seat !== null) target = focus.from === s.i ? headOf(focus.seat) : headOf(focus.seat).lerp(at(focus.seat, 1.3), 0.4);
        else target = new THREE.Vector3(0, T, 0);
        s.pig.lookAt(target);
      }
      s.pig.update(dt, t);
    }
    if (seats[me]) seats[me].pig.update(dt, t);
    for (const p of live) p.update(dt);
    if (cupPest) cupPest.pest.update(dt);
    // The party cup shuffles now and then: there is something alive under it.
    if (mode === "pest" && cup && model?.cup && !tasks.size) {
      cupJiggle -= dt;
      if (cupJiggle < 0) {
        cupJiggle = 1.6 + Math.random() * 3.2;
        const base = cupRest(), dx = (Math.random() - 0.5) * 0.08, dz = (Math.random() - 0.5) * 0.08;
        tween(0.5, (k) => {
          const w = Math.sin(k * Math.PI);
          cup.position.set(base.x + dx * w, T + Math.abs(Math.sin(k * Math.PI * 3)) * 0.035 * (1 - k), base.z + dz * w);
          cup.rotation.set(Math.sin(k * Math.PI * 4) * 0.06 * (1 - k), 0, Math.cos(k * Math.PI * 4) * 0.05 * (1 - k));
        }, (k) => k);
      }
    }
    stepParticles(dt);
    renderer.render(scene, camera);
    placeLabels();
    requestAnimationFrame(frame);
  }

  const v3 = new THREE.Vector3();
  function placeLabels() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const s of seats) {
      v3.copy(s.root.position).setY(2.35 * s.pig.size);
      if (s.i === me) v3.copy(at(me, 2.25, 0, T));
      v3.project(camera);
      const vis = v3.z < 1 && Math.abs(v3.x) < 1.2 && Math.abs(v3.y) < 1.2;
      s.label.style.display = vis ? "" : "none";
      if (vis) s.label.style.transform = `translate(${((v3.x + 1) / 2) * w}px, ${((1 - v3.y) / 2) * h}px) translate(-50%, -100%)`;
    }
  }
  function refreshHighlights() {
    seats.forEach((s) => s.label.classList.toggle("pickable", pickable.pig.has(s.i)));
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 78 : w / h < 1.5 ? 62 : 55;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  requestAnimationFrame(frame);

  // After the queue drains, ease to the server's own picture of the table in case anything was skipped.
  function sync(v) {
    if (!v.game || !model || v.game.kind !== mode) return reset(v);
    model = modelFromView(v);
    setKnown(v);
    return settle(0.3);
  }

  return {
    setTable, reset, sync, play, setKnown, bubble, emote, setPickable, setFocus,
    set fast(v) { fast = v; },
    status(i, text, flags = {}) {
      const s = seats[i];
      if (!s) return;
      s.label.querySelector("small").textContent = text;
      s.label.classList.toggle("turn", !!flags.turn);
      s.label.classList.toggle("out", !!flags.out);
      s.label.classList.toggle("offline", !!flags.offline);
    },
    remoteLook(i, yaw, pitch) { const s = seats[i]; if (s) { s.look = { yaw, pitch }; s.lookAt = clock.elapsedTime; } },
    cardImage: (info) => cardCanvas(info).url,
  };
}

function buildRoom(scene) {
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
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const wallTex = wood(512, 256, "#2a1a10", "#170d07");
  wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
  wallTex.repeat.set(10, 2);
  wallTex.rotation = Math.PI / 2;
  const walls = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 6, 40, 1, true), new THREE.MeshStandardMaterial({ map: wallTex, side: THREE.BackSide, roughness: 0.9 }));
  walls.position.y = 3;
  scene.add(walls);

  // The back bar: a counter, shelves of glowing bottles and a mirror.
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
  scene.add(bar);

  for (const [x, z] of [[-5.2, 3.6], [5.4, 3.2], [-5.6, -2.8], [5.8, -3.4]]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1.1, 20), new THREE.MeshStandardMaterial({ color: 0x5b3820, roughness: 0.8 }));
    barrel.position.set(x, 0.55, z);
    for (const y of [-0.35, 0.35]) { const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.025, 6, 24), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.6 })); hoop.rotation.x = Math.PI / 2; hoop.position.y = y; barrel.add(hoop); }
    scene.add(barrel);
  }
  for (const a of [0.9, 2.2, 4.1, 5.4]) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffc070 }));
    bulb.position.set(Math.sin(a) * 7.6, 2.6, Math.cos(a) * 7.6);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow("rgba(255,170,80,0.9)"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.copy(bulb.position);
    halo.scale.setScalar(1.6);
    scene.add(bulb, halo);
  }

  // The table: a round wooden top with burgundy felt, a padded rail and a pedestal.
  const table = new THREE.Group();
  const felt = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_R - 0.12, TABLE_R - 0.12, 0.04, 64), new THREE.MeshStandardMaterial({ color: 0x5e1d24, roughness: 0.95 }));
  felt.position.y = T - 0.02;
  felt.receiveShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(TABLE_R - 0.06, 0.09, 12, 72), new THREE.MeshStandardMaterial({ color: 0x3a1f10, roughness: 0.4 }));
  rim.rotation.x = Math.PI / 2;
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
  scene.add(table);

  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.45, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x1d3a2a, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.4 }));
  shade.position.set(0, 4.35, 0);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe0a0 }));
  bulb.position.set(0, 4.2, 0);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 2, 6), new THREE.MeshBasicMaterial({ color: 0x111111 }));
  cord.position.set(0, 5.5, 0);
  scene.add(shade, bulb, cord);
}

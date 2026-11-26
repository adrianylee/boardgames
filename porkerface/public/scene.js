// The bar: a round table under a hanging lamp, up to ten stools, and everything on the felt. The scene keeps a mirror
// of the table (`model`), lets the current game's module animate each server event against it, then eases every prop
// to where the model says it rests. reset() rebuilds the mirror from a server view, so the picture never drifts.
import * as THREE from "three";
import { makePig, makeSkeleton, makeBacon, pigMods, SEAT_COLORS, PIG_LOOKS } from "./pigs.js";
import { makePest } from "./pests.js";
import { createViewmodel } from "./viewmodel.js";
import { drawPestCard, drawPestBack, drawPigCard, drawPigBack, CARD_W, CARD_H } from "./cardart.js";
import pepperMode from "./mode-pepper.js";
import pestMode from "./mode-pest.js";
import hsMode from "./mode-hs.js";

const MODES = { pepper: pepperMode, pest: pestMode, hs: hsMode };
const T = 1.06, SEAT_R = 2.62, TABLE_R = 2.0, BASE_PITCH = 0.47;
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

// Coaster art, shared by the 3D coasters, the coasters in your hooves and the HUD.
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
  scene.add(camera);

  buildRoom(scene);
  scene.add(new THREE.HemisphereLight(0xffd9a8, 0x1c0f0a, 0.55));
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
  const handLight = new THREE.PointLight(0xffd8a8, 1.6, 2, 1.5);
  handLight.position.set(0, 0.3, 0.2);
  camera.add(handLight);

  // ---------------------------------------------------------------- tweens and particles
  const tasks = new Set();
  let fast = false;
  const hidden = () => document.hidden || fast;
  function tween(dur, fn, ease = easeIO) {
    if (dur <= 0 || hidden()) { fn(1); return Promise.resolve(); }
    return new Promise((res) => tasks.add({ t: 0, dur, fn, ease, res }));
  }
  const TEX = { fire: glow("rgba(255,150,40,1)"), steam: glow("rgba(240,240,240,0.9)"), spark: glow("rgba(255,225,120,1)"), smoke: glow("rgba(90,80,75,0.8)"), dust: glow("rgba(200,180,150,0.8)"), stink: glow("rgba(150,200,60,0.9)") };
  const parts = [];
  function emitParticles(kind, at, count, opt = {}) {
    if (hidden()) return;
    for (let k = 0; k < count; k++) {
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
  function confetti(at, count = 90) {
    if (hidden()) return;
    for (let k = 0; k < count; k++) {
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
  let seats = [], me = 0, n = 0, mode = null, model = null, vm = null, view = null, myMods = {};
  const seatAngle = (i) => ((i - me) * Math.PI * 2) / n;
  const dirOf = (i) => new THREE.Vector3(Math.sin(seatAngle(i)), 0, Math.cos(seatAngle(i)));
  const sideOf = (i) => { const d = dirOf(i); return new THREE.Vector3(d.z, 0, -d.x); };
  const at = (i, r, side = 0, y = T) => dirOf(i).multiplyScalar(r).add(sideOf(i).multiplyScalar(side)).setY(y);
  const headOf = (i) => (seats[i] ? seats[i].pig.head.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0, 1.8, 0));
  // Where a pig's held cards are: in its hooves, or for you, in the hooves at the bottom of your screen.
  const heldPos = (i) => (i === me && vm ? vm.fanWorld() : seats[i] ? seats[i].pig.heldWorld() : new THREE.Vector3());

  function setTable(players, mySeat) {
    const key = players.map((p) => p.pig + ":" + p.color + p.name).join("|") + "@" + mySeat;
    if (key === setTable.key) return;
    setTable.key = key;
    for (const s of seats) { scene.remove(s.root); s.label.remove(); if (s.gone) scene.remove(s.gone); }
    me = Math.max(0, mySeat);
    n = players.length;
    seats = players.map((p, i) => {
      const color = SEAT_COLORS[p.color ?? p.pig];
      const pig = makePig(p.pig, color, pigMods(p.name)), root = pig.root;
      root.position.copy(dirOf(i).multiplyScalar(SEAT_R));
      root.rotation.y = seatAngle(i) + Math.PI;
      scene.add(root);
      if (i === mySeat) root.visible = false;
      pig.pig.traverse((o) => { o.userData.pick = { kind: "pig", seat: i }; });
      const label = document.createElement("div");
      label.className = "seat-label";
      label.style.setProperty("--seat", color);
      label.innerHTML = `<div class="callout" hidden></div><div class="bubble" hidden></div><div class="emote" hidden></div><div class="tag"><b></b><small></small></div>`;
      label.querySelector("b").textContent = p.name + (i === mySeat ? " (you)" : "");
      labelsEl.append(label);
      return { i, pig, root, color, label, look: null, lookAt: 0, gone: null, glance: Math.random() * 3, glanceSeat: null };
    });
    if (vm) camera.remove(vm.root);
    const mine = PIG_LOOKS[players[me]?.pig ?? 0];
    myMods = pigMods(players[me]?.name);
    vm = createViewmodel(camera, { skin: mine.skin, hoof: mine.points ?? 0x1a1214, thick: myMods.fat ? 2 : 1 });
    vm.hide(mySeat < 0);
    resetCamera();
    props.clear();
    mode = null;
    model = null;
  }

  // ---------------------------------------------------------------- camera: drag or push the mouse to an edge to look, wheel to zoom
  const cam = { yaw: 0, pitch: BASE_PITCH, ty: 0, tp: BASE_PITCH, high: 0, zoom: 0, tz: 0, kick: 0, kickYaw: 0, kickKind: null };
  function resetCamera() { cam.ty = 0; cam.tp = BASE_PITCH; }
  let drag = null, sent = 0, pointer = null;
  canvas.addEventListener("pointerdown", (e) => { if (e.button === 0) drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId }; });
  addEventListener("pointermove", (e) => {
    pointer = e.target === canvas ? { x: e.clientX, y: e.clientY } : null;
    if (!drag || drag.id !== e.pointerId) return;
    if (!e.buttons) { drag = null; canvas.classList.remove("dragging"); return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.moved > 6) { canvas.setPointerCapture?.(e.pointerId); canvas.classList.add("dragging"); }
    if (drag.moved > 6) { cam.ty = clampYaw(cam.ty - dx * 0.0042); cam.tp = clampPitch(cam.tp + dy * 0.0036); }
  });
  canvas.addEventListener("pointerleave", () => { pointer = null; });
  addEventListener("pointercancel", () => { drag = null; canvas.classList.remove("dragging"); });
  addEventListener("pointerup", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    canvas.classList.remove("dragging");
    if (drag.moved < 6) pick(e);
    drag = null;
  });
  canvas.addEventListener("dblclick", resetCamera);
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoomBy(-Math.sign(e.deltaY) * 0.12); }, { passive: false });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("auxclick", (e) => { if (e.button === 1) zoomBy(cam.tz > 0.5 ? -1 : 1); });
  const clampYaw = (v) => Math.max(-1.45, Math.min(1.45, v));
  const clampPitch = (v) => Math.max(-0.2, Math.min(1.15, v));
  function zoomBy(d) { cam.tz = Math.max(0, Math.min(1, cam.tz + d)); }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let pickable = { pig: new Set(), mat: new Set(), pile: new Set(), hand: false };
  function setPickable(p) { pickable = { pig: new Set(p.pig ?? []), mat: new Set(p.mat ?? []), pile: new Set(p.pile ?? []), hand: !!p.hand }; refreshHighlights(); }
  function hitOf(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    for (const h of ray.intersectObjects(scene.children, true)) {
      const p = h.object.userData.pick;
      if (!p) continue;
      if (p.kind === "hand") return handSelectable ? p : null;
      if (pickable[p.kind]?.has(p.seat)) return p;
    }
    return null;
  }
  function pick(e) { const p = hitOf(e); if (p) hooks.onPick?.(p); }
  canvas.addEventListener("pointermove", (e) => { if (!drag) canvas.style.cursor = hitOf(e) ? "pointer" : ""; });

  // ---------------------------------------------------------------- shared materials
  const props = new THREE.Group();
  scene.add(props);
  const coasterTex = new Map();
  function coasterMat(face, color) {
    const key = face + color;
    if (!coasterTex.has(key)) coasterTex.set(key, new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g, s) => drawCoaster(g, s, face, color)).tex, roughness: 0.55 }));
    return coasterTex.get(key);
  }
  const cardEdge = new THREE.MeshStandardMaterial({ color: 0xf3ead8 });
  const backs = {
    pest: new THREE.MeshStandardMaterial({ map: canvasTex(CARD_W, CARD_H, (g) => drawPestBack(g)).tex, roughness: 0.6 }),
    pig: new THREE.MeshStandardMaterial({ map: canvasTex(CARD_W, CARD_H, (g) => drawPigBack(g)).tex, roughness: 0.6 }),
  };
  const faces = new Map();
  const isPig = (info) => "r" in info;
  function cardFace(info) {
    const key = isPig(info) ? `p${info.r}.${info.s}` : info.k + (info.royal ? "*" : "");
    if (!faces.has(key)) {
      const { tex, canvas: c } = canvasTex(CARD_W, CARD_H, (g) => (isPig(info) ? drawPigCard(g, info) : drawPestCard(g, info)));
      faces.set(key, { url: null, canvas: c, mat: new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }) });
    }
    return faces.get(key);
  }
  const backMat = (kind) => backs[kind];
  const cardGeo = new THREE.BoxGeometry(0.17, 0.004, 0.24);
  function makeCard(info, kind = info && isPig(info) ? "pig" : "pest") {
    const face = info ? cardFace(info).mat : backs[kind];
    const m = new THREE.Mesh(cardGeo, [cardEdge, cardEdge, face, backs[kind], cardEdge, cardEdge]);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }

  // ---------------------------------------------------------------- layout and settle
  const quatFrom = (up, yaw) => new THREE.Quaternion().setFromEuler(new THREE.Euler(up ? Math.PI : 0, 0, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
  const targets = new Map();
  function layout() {
    targets.clear();
    if (!mode) return;
    MODES[mode].layout(kit, targets);
    seats.forEach((s, i) => {
      const h = MODES[mode].held?.(kit, i);
      if (i !== me) s.pig.setHeld(h?.n ?? 0, h?.kind ?? "card", h?.mat);
    });
  }
  // Ease every prop from where it is to where the model puts it, with a small hop for anything that travels.
  function settle(dur = 0.55, stagger = 0) {
    layout();
    const moves = [];
    for (const [o, t] of targets) {
      if (t.show) o.visible = true;
      const d = o.position.distanceTo(t.pos), a = o.quaternion.angleTo(t.quat);
      if (d < 0.002 && a < 0.01) { if (t.hide) o.visible = false; continue; }
      moves.push({ o, p0: o.position.clone(), q0: o.quaternion.clone(), t, lift: t.lift ?? Math.min(0.35, d * 0.3) + (a > 1 ? 0.12 : 0) });
    }
    if (!moves.length) return Promise.resolve();
    return Promise.all(moves.map((m, k) => (stagger ? wait(k * stagger * 1000) : Promise.resolve()).then(() => tween(dur, (e) => {
      m.o.position.lerpVectors(m.p0, m.t.pos, e);
      m.o.position.y += Math.sin(e * Math.PI) * m.lift;
      m.o.quaternion.slerpQuaternions(m.q0, m.t.quat, e);
      if (e >= 1 && m.t.hide) m.o.visible = false;
    }))));
  }
  function snap() {
    layout();
    for (const [o, t] of targets) { o.position.copy(t.pos); o.quaternion.copy(t.quat); if (t.show) o.visible = true; if (t.hide) o.visible = false; }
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
  // A shouted call: big comic lettering over the pig, a slam on the table and a sting in the soundtrack.
  function callout(i, text, { big = false, ms = 2400 } = {}) {
    const s = seats[i];
    if (!s) return;
    const el = s.label.querySelector(".callout");
    el.textContent = text;
    el.className = "callout" + (big ? " big" : "");
    el.hidden = false;
    void el.offsetWidth; el.classList.add("pop");
    clearTimeout(s.calloutT);
    s.calloutT = setTimeout(() => { el.hidden = true; }, ms);
    hooks.sfx?.(big ? "hogshit" : "thud");
    if (i === me) { cam.kick = big ? 0.5 : 0.25; cam.kickKind = "slam"; return; }
    s.pig.hop();
    if (big) {
      s.pig.reach(0, new THREE.Euler(-2.6, 0, 0.3, "YXZ"));
      s.pig.reach(1, new THREE.Euler(-2.6, 0, -0.3, "YXZ"));
      setTimeout(() => { s.pig.reach(0, new THREE.Euler(-1.0, 0, 0.2, "YXZ")); s.pig.reach(1, new THREE.Euler(-1.0, 0, -0.2, "YXZ")); emitParticles("dust", at(i, 1.85, 0, T + 0.05), 10, { size: 0.25, vy: 0.4 }); }, 260);
      setTimeout(() => { s.pig.reach(0, null); s.pig.reach(1, null); }, 900);
    } else s.pig.nod(0.5);
  }
  const EMO = { laugh: "😂", angry: "😡", shock: "😱", love: "😍", cry: "😭", smug: "😏" };
  function emote(i, e) {
    const s = seats[i];
    if (s && e.startsWith("pest:")) return pestEmote(s, e.slice(5));
    if (!s || !EMO[e]) return;
    const el = s.label.querySelector(".emote");
    el.textContent = EMO[e];
    el.hidden = false;
    el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
    clearTimeout(s.emoT);
    s.emoT = setTimeout(() => { el.hidden = true; }, 2400);
    hooks.sfx?.("pop");
    if (e === "laugh") s.pig.shake(0.9);
    if (e === "shock") s.pig.hop();
    if (e === "angry") { s.pig.flush(0.7); setTimeout(() => s.pig.flush(spicy?.seat === i ? 1 : 0), 1500); if (i !== me) emitParticles("steam", headOf(i).add(new THREE.Vector3(0, 0.25, 0)), 8, { size: 0.2, vy: 0.6 }); }
    if (e === "love") emitParticles("spark", (i === me ? at(me, 1.9, 0, T + 0.4) : headOf(i)).add(new THREE.Vector3(0, 0.3, 0)), 10, { color: "#ff6b9a", vy: 0.5 });
    if (e === "cry") { s.pig.droop(0.35); setTimeout(() => s.pig.droop(0), 1800); }
    if (e === "smug") s.pig.nod(0.6);
  }
  function pestEmote(s, kind) {
    hooks.sfx?.("pop");
    const pest = makePest(kind, false), root = pest.root;
    const spot = (s.i === me ? at(me, 1.95, 0.85, T + 0.55) : s.root.position.clone().setY(2.35 * s.pig.size * (s.pig.mods?.tall ? 1.85 : 1) + 0.15));
    root.position.copy(spot);
    root.lookAt(camera.position.x, spot.y, camera.position.z);
    root.scale.setScalar(0.01);
    scene.add(root);
    live.add(pest);
    pest.frenzy = 0.6;
    tween(2.4, (k) => {
      const pop = k < 0.15 ? k / 0.15 : k > 0.85 ? (1 - k) / 0.15 : 1;
      root.scale.setScalar(0.45 * Math.min(1, pop * 1.15));
      root.position.y = spot.y + Math.abs(Math.sin(k * Math.PI * 4)) * 0.08;
    }, (k) => k).then(() => { scene.remove(root); live.delete(pest); });
  }
  // Gestures move the 3D pig for everyone else; for you they move your hooves or the camera.
  function gesture(i, g, yaw = 0, pitch = 0) {
    const s = seats[i];
    if (!s) return;
    if (i !== me) { s.pig.gesture(g, yaw, pitch); return; }
    vm?.gesture(g);
    if (g === "nod" || g === "shake" || g === "roll") { cam.kick = 1; cam.kickKind = g; }
  }
  let focus = null;
  function setFocus(i, from = null) { focus = { seat: i, from }; }

  function showBacon(s, animate) {
    s.pig.pig.visible = false;
    const b = makeBacon();
    b.position.copy(s.root.position);
    b.rotation.y = s.root.rotation.y + 0.4;
    scene.add(b);
    s.gone = b;
    if (animate) emitParticles("smoke", b.position.clone().setY(1.1), 24, { size: 0.5, vy: 0.5, life: 2.4, spread: 0.5 });
  }
  function showSkeleton(s) {
    s.pig.pig.visible = false;
    const bones = makeSkeleton(s.pig.size);
    bones.position.copy(s.root.position);
    bones.rotation.y = s.root.rotation.y;
    scene.add(bones);
    s.gone = bones;
    return bones;
  }

  // The spiced pig: redder and redder, gulping glass after glass until a coaster is chosen.
  let spicy = null;
  const glasses = new Map();
  function setSpicy(seat, startedAt = Date.now()) {
    if ((spicy?.seat ?? null) === seat) return;
    if (spicy) { const s = seats[spicy.seat]; s?.pig.flush(0.25); s?.pig.reach(0, null); setTimeout(() => s?.pig.flush(0), 2500); }
    vm?.drink(seat === me && seat !== null);
    hooks.onHeat?.(seat === me && seat !== null);
    spicy = seat === null || seat === undefined ? null : { seat, t0: startedAt };
  }
  function makeGlass() {
    const glass = new THREE.Group();
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1, depthWrite: false });
    glass.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.2, 20, 1, true), glassMat));
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.17, 20).translate(0, 0.085, 0), new THREE.MeshStandardMaterial({ color: 0x5fb6ff, transparent: true, opacity: 0.7, roughness: 0.1 }));
    water.position.y = -0.095;
    glass.add(water);
    glass.userData.water = water;
    return glass;
  }
  function stepSpicy(dt, t) {
    for (const [i, g] of glasses) if (spicy?.seat !== i) { scene.remove(g.obj); glasses.delete(i); }
    if (!spicy) return;
    const i = spicy.seat, s = seats[i];
    if (!s) return;
    const heat = Math.min(1, (Date.now() - spicy.t0) / 10000);
    s.pig.flush(0.55 + heat * 0.45);
    if (Math.random() < dt * (2 + heat * 6) && i !== me) emitParticles("steam", headOf(i).add(new THREE.Vector3(0, 0.28, 0)), 2, { size: 0.24, vy: 0.9, life: 0.9 });
    if (i === me) return;
    let g = glasses.get(i);
    if (!g) { g = { obj: makeGlass(), t: 0 }; scene.add(g.obj); glasses.set(i, g); }
    g.t += dt * (1 + heat * 0.8);
    const k = (g.t % 3) / 3, sip = Math.sin(Math.min(1, k * 1.8) * Math.PI);
    const rest = at(i, 1.8, -0.32, T + 0.12), mouth = s.pig.mouthWorld().add(new THREE.Vector3(0, -0.06, 0)).add(dirOf(i).multiplyScalar(0.1));
    g.obj.position.lerpVectors(rest, mouth, Math.min(1, sip * 1.3));
    g.obj.rotation.set(-sip * 1.3 * Math.cos(seatAngle(i)), 0, sip * 1.3 * Math.sin(seatAngle(i)));
    g.obj.userData.water.scale.y = Math.max(0.06, 1 - k);
    s.pig.reach(0, sip > 0.15 ? new THREE.Euler(-2.1, 0, 0.25, "YXZ") : null);
    if (sip > 0.6) s.pig.chew(0.2);
    if (k < 0.02) hooks.sfx?.("gulp", { vol: 0.5 });
  }

  // ---------------------------------------------------------------- the kit every game module animates with
  const live = new Set();
  const kit = {
    THREE, T, scene, props, camera, tween, wait, easeIO, easeOut, lerp, emitParticles, confetti, settle, snap, quatFrom,
    at, dirOf, sideOf, seatAngle, headOf, heldPos, bubble, callout, setFocus, makeCard, cardFace, backMat, coasterMat,
    showBacon, showSkeleton, setSpicy, live, hooks,
    get seats() { return seats; }, get me() { return me; }, get n() { return n; }, get model() { return model; }, set model(m) { model = m; },
    get view() { return view; }, get vm() { return vm; }, get hidden() { return hidden(); },
    sfx: (name, opt) => hooks.sfx?.(name, opt),
  };

  function restorePig(s) {
    if (s.gone) { scene.remove(s.gone); s.gone = null; }
    s.pig.pig.visible = true;
    s.pig.flush(0); s.pig.droop(0); s.pig.holdUp(false);
    s.pig.reach(0, null); s.pig.reach(1, null);
  }
  function reset(v) {
    view = v;
    props.clear();
    for (const s of seats) restorePig(s);
    setSpicy(null);
    mode = v.game ? v.game.kind : null;
    model = null;
    if (!mode) { snap(); setHand(v); return; }
    model = MODES[mode].modelFromView(v);
    MODES[mode].build(kit, v);
    snap();
    setHand(v);
  }
  function sync(v) {
    view = v;
    if (!v.game || v.game.kind !== mode || !model) return reset(v);
    model = MODES[mode].modelFromView(v);
    MODES[mode].sync?.(kit, v);
    setHand(v);
    return settle(0.3);
  }
  async function play(e, v) {
    view = v;
    if (!mode || !model || e.t === "start" || e.t === "lobby") return;
    await MODES[mode].play(kit, e);
  }

  // Your own hand: the cards (or coasters) you hold, with the selection lifted out of the fan.
  let handSel = new Set(), handSelectable = false;
  function setHand(v = view, selected = handSel, selectable = handSelectable) {
    handSel = selected;
    handSelectable = selectable;
    if (!vm) return;
    const items = v?.game && mode ? MODES[mode].myItems?.(kit, v) ?? [] : [];
    vm.setItems(items, selected, selectable);
  }

  // ---------------------------------------------------------------- per-frame
  const clock = new THREE.Clock();
  let wantLook = { yaw: 0, pitch: BASE_PITCH, zoom: 0 }, lastHandTop = -1;
  const camHigh = () => mode && MODES[mode].spectating?.(kit);
  function frame() {
    const raw = Math.min(0.25, clock.getDelta()), dt = Math.min(0.05, raw), t = clock.elapsedTime;
    for (const task of [...tasks]) {
      task.t += raw;
      const k = Math.min(1, task.t / task.dur);
      task.fn(task.ease(k));
      if (k >= 1) { tasks.delete(task); task.res(); }
    }
    if (pointer && !drag) {
      const w = canvas.clientWidth, h = canvas.clientHeight, edge = Math.max(28, w * 0.035);
      if (pointer.x < edge) cam.ty = clampYaw(cam.ty + dt * 1.6 * (1 - pointer.x / edge));
      if (pointer.x > w - edge) cam.ty = clampYaw(cam.ty - dt * 1.6 * (1 - (w - pointer.x) / edge));
      const top = canvas.getBoundingClientRect().top;
      if (pointer.y - top < edge + 60) cam.tp = clampPitch(cam.tp - dt * 0.9 * (1 - Math.max(0, pointer.y - top - 60) / edge));
      // The bottom edge only brings an upward look back down to the normal view, never below it.
      if (pointer.y - top > h - edge && cam.tp < BASE_PITCH) cam.tp = Math.min(BASE_PITCH, cam.tp + dt * 0.9 * (1 - (h - (pointer.y - top)) / edge));
    }
    cam.yaw += (cam.ty - cam.yaw) * (1 - Math.exp(-10 * dt));
    cam.pitch += (cam.tp - cam.pitch) * (1 - Math.exp(-10 * dt));
    cam.zoom += (cam.tz - cam.zoom) * (1 - Math.exp(-8 * dt));
    cam.high += ((camHigh() ? 1 : 0) - cam.high) * (1 - Math.exp(-2 * dt));
    cam.kick = Math.max(0, cam.kick - dt * (cam.kickKind === "slam" ? 3 : 1.1));
    if (n) {
      const a = seatAngle(me), eyeR = SEAT_R + 1.45 + cam.high * 0.5, eyeY = 2.95 + cam.high * 0.7 + (myMods.tall ? 1.3 : 0);
      let p = cam.pitch + cam.high * 0.12, y = cam.yaw, roll = 0;
      const kk = cam.kick;
      if (cam.kickKind === "nod") p += Math.sin(kk * 18) * 0.12 * kk;
      if (cam.kickKind === "shake") y += Math.sin(kk * 24) * 0.1 * kk;
      if (cam.kickKind === "roll") { p -= Math.sin(kk * Math.PI) * 0.5; roll = Math.sin(kk * Math.PI * 2) * 0.12; }
      const slam = cam.kickKind === "slam" ? Math.sin(kk * 40) * 0.03 * kk : 0;
      camera.position.set(Math.sin(a) * eyeR, eyeY + slam, Math.cos(a) * eyeR);
      const dir = new THREE.Vector3(-Math.sin(y) * Math.cos(p), -Math.sin(p), -Math.cos(y) * Math.cos(p)).applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
      camera.up.set(Math.sin(roll), Math.cos(roll), 0);
      camera.lookAt(camera.position.clone().add(dir));
      camera.up.set(0, 1, 0);
      const fov = baseFov * (1 - cam.zoom * 0.6);
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      const moved = Math.abs(wantLook.yaw - cam.yaw) > 0.03 || Math.abs(wantLook.pitch - cam.pitch) > 0.03 || Math.abs(wantLook.zoom - cam.zoom) > 0.03;
      if (moved && t - sent > 0.12) { sent = t; wantLook = { yaw: cam.yaw, pitch: cam.pitch, zoom: cam.zoom }; hooks.onLook?.(cam.yaw, cam.pitch - BASE_PITCH, cam.zoom); }
    }
    for (const s of seats) {
      if (s.i === me) { s.pig.update(dt, t); continue; }
      const looking = s.look && t - s.lookAt < 8;
      s.pig.stretchEyes(looking ? s.look.zoom ?? 0 : 0);
      if (looking) s.pig.lookAngles(s.look.yaw, s.look.pitch + 0.2);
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
    vm?.update(dt, t);
    const handTop = Math.round((vm?.top ?? 0) * canvas.clientHeight);
    if (handTop !== lastHandTop) { lastHandTop = handTop; document.documentElement.style.setProperty("--hand-top", handTop + "px"); }
    for (const p of live) p.update(dt);
    if (mode) MODES[mode].frame?.(kit, dt, t, tasks.size === 0);
    stepSpicy(dt, t);
    stepParticles(dt);
    renderer.render(scene, camera);
    placeLabels();
    requestAnimationFrame(frame);
  }

  const v3 = new THREE.Vector3();
  function placeLabels() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const s of seats) {
      v3.copy(s.root.position).setY(2.35 * s.pig.size * (s.pig.mods?.tall ? 1.85 : 1));
      if (s.i === me) v3.copy(at(me, 1.95, 0.85, T + 0.05));
      v3.project(camera);
      const vis = v3.z < 1 && Math.abs(v3.x) < 1.2 && Math.abs(v3.y) < 1.2;
      s.label.style.display = vis ? "" : "none";
      if (vis) s.label.style.transform = `translate(${((v3.x + 1) / 2) * w}px, ${((1 - v3.y) / 2) * h}px) translate(-50%, -100%)`;
    }
  }
  function refreshHighlights() { seats.forEach((s) => s.label.classList.toggle("pickable", pickable.pig.has(s.i))); }
  let baseFov = 58;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    baseFov = w / h < 0.8 ? 78 : w / h < 1.5 ? 62 : 55;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  requestAnimationFrame(frame);

  return {
    setTable, reset, sync, play, setHand, bubble, emote, gesture, setPickable, setFocus, setSpicy,
    set fast(v) { fast = v; },
    status(i, text, flags = {}) {
      const s = seats[i];
      if (!s) return;
      s.label.querySelector("small").textContent = text;
      s.label.classList.toggle("turn", !!flags.turn);
      s.label.classList.toggle("out", !!flags.out);
      s.label.classList.toggle("offline", !!flags.offline);
    },
    remoteLook(i, yaw, pitch, zoom = 0) { const s = seats[i]; if (s) { s.look = { yaw, pitch, zoom }; s.lookAt = clock.elapsedTime; } },
    setHold(i, up) { if (i !== me) seats[i]?.pig.holdUp(up); },
    raiseHand(up) { vm?.raise(up); },
    get handRaised() { return !!vm?.raised; },
    zoomBy,
    look() { return { yaw: cam.yaw, pitch: cam.pitch - BASE_PITCH }; },
    cardImage(info) { const f = cardFace(info); f.url ??= f.canvas.toDataURL("image/png"); return f.url; },
  };
}

export function buildRoom(scene) {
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

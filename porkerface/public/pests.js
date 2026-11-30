// Eight low-detail pests, one flat colour each, plus the Royal edition's crown, joker and blank. Each faces +z, is
// about one unit long, and stands on y = 0. Colours follow the card art in the rulebooks.
import * as THREE from "three";

export const PESTS = {
  cockroach: { name: "Cockroach", color: "#e8772e" },
  mosquito: { name: "Mosquito", color: "#8a6fd6" },
  fly: { name: "Fly", color: "#1fb0ad" },
  lice: { name: "Lice", color: "#d2c03c" },
  rat: { name: "Rat", color: "#9c6a42" },
  scorpion: { name: "Scorpion", color: "#e4dcc0" },
  spider: { name: "Spider", color: "#3b3a46" },
  stinkbug: { name: "Stink Bug", color: "#62c04a" },
  joker: { name: "Shadow Joker", color: "#1a1620" },
  blank: { name: "Nothing", color: "#888888" },
};
export const claimName = (c) => (c === "royal" ? "Royal" : PESTS[c].name);

const BALL = new THREE.SphereGeometry(1, 16, 12);
const LEG = new THREE.CylinderGeometry(0.022, 0.016, 1, 5);
LEG.translate(0, -0.5, 0);

export function makeCrown(size = 1) {
  const gold = new THREE.MeshStandardMaterial({ color: 0xf4c430, metalness: 0.7, roughness: 0.3, emissive: 0x3a2800 });
  const g = new THREE.Group();
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.08, 14, 1, true), gold);
  band.material.side = THREE.DoubleSide;
  g.add(band);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2, spike = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 5), gold);
    spike.position.set(Math.cos(a) * 0.135, 0.09, Math.sin(a) * 0.135);
    g.add(spike);
    const gem = new THREE.Mesh(BALL, gold);
    gem.scale.setScalar(0.02);
    gem.position.set(Math.cos(a) * 0.135, 0.15, Math.sin(a) * 0.135);
    g.add(gem);
  }
  g.scale.setScalar(size);
  return g;
}

export function makePest(kind, royal = false) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const info = PESTS[kind] ?? PESTS.blank;
  const m = new THREE.MeshStandardMaterial({ color: info.color, roughness: 0.6, flatShading: true });
  const eyeM = new THREE.MeshBasicMaterial({ color: kind === "joker" ? 0xffe14a : 0x111111 });
  const legs = [], wings = [];
  const blob = (sx, sy, sz, x, y, z, mm = m) => { const b = new THREE.Mesh(BALL, mm); b.scale.set(sx, sy, sz); b.position.set(x, y, z); body.add(b); return b; };
  const leg = (x, y, z, len, out, fwd, phase) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const l = new THREE.Mesh(LEG, m);
    l.scale.set(1, len, 1);
    pivot.add(l);
    const side = Math.sign(x) || 1;
    pivot.userData = { rest: new THREE.Euler(fwd, 0, side * out), phase, side };
    pivot.rotation.copy(pivot.userData.rest);
    body.add(pivot);
    legs.push(pivot);
  };
  const eyes = (x, y, z, r) => { for (const sx of [-1, 1]) blob(r, r, r, sx * x, y, z, eyeM); };
  const sixLegs = (y, spread, len) => [-0.22, 0, 0.22].forEach((z, i) => { leg(-spread, y, z, len, 1.0, 0, i); leg(spread, y, z, len, 1.0, 0, i + 1); });
  const antennae = (y, z, len) => { for (const sx of [-1, 1]) { const a = new THREE.Mesh(LEG, m); a.scale.set(0.6, len, 0.6); a.position.set(sx * 0.06, y, z); a.rotation.set(-2.2, 0, sx * 0.4); body.add(a); } };
  const wing = (sx, y, z, w, l) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.05, y, z);
    const p = new THREE.Mesh(new THREE.CircleGeometry(1, 12), new THREE.MeshStandardMaterial({ color: info.color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, roughness: 0.3 }));
    p.scale.set(w, l, 1);
    p.position.set(sx * w, 0, 0);
    p.rotation.x = -Math.PI / 2;
    pivot.add(p);
    pivot.userData.side = sx;
    body.add(pivot);
    wings.push(pivot);
  };

  let headY = 0.3, headZ = 0.4;
  switch (kind) {
    case "cockroach":
      blob(0.26, 0.12, 0.42, 0, 0.2, 0); blob(0.13, 0.09, 0.12, 0, 0.2, 0.44);
      eyes(0.07, 0.25, 0.53, 0.025); sixLegs(0.18, 0.2, 0.32); antennae(0.24, 0.52, 0.6);
      headY = 0.32; headZ = 0.42; break;
    case "mosquito":
      blob(0.07, 0.07, 0.36, 0, 0.42, -0.12); blob(0.1, 0.09, 0.12, 0, 0.44, 0.22); blob(0.07, 0.07, 0.07, 0, 0.46, 0.36);
      { const p = new THREE.Mesh(LEG, m); p.scale.set(0.5, 0.35, 0.5); p.position.set(0, 0.44, 0.42); p.rotation.x = -2.0; body.add(p); }
      eyes(0.045, 0.49, 0.4, 0.022);
      [-0.0, 0.18, 0.3].forEach((z, i) => { leg(-0.06, 0.42, z, 0.55, 0.7, (i - 1) * 0.4, i); leg(0.06, 0.42, z, 0.55, 0.7, (i - 1) * 0.4, i + 1); });
      wing(-1, 0.52, 0.18, 0.22, 0.08); wing(1, 0.52, 0.18, 0.22, 0.08);
      headY = 0.55; headZ = 0.36; break;
    case "fly":
      blob(0.2, 0.17, 0.26, 0, 0.26, -0.05); blob(0.15, 0.14, 0.13, 0, 0.3, 0.24);
      blob(0.075, 0.08, 0.06, -0.1, 0.34, 0.31, eyeM); blob(0.075, 0.08, 0.06, 0.1, 0.34, 0.31, eyeM);
      sixLegs(0.2, 0.13, 0.26); wing(-1, 0.42, 0.0, 0.24, 0.12); wing(1, 0.42, 0.0, 0.24, 0.12);
      headY = 0.45; headZ = 0.24; break;
    case "lice":
      blob(0.16, 0.1, 0.28, 0, 0.13, -0.05); blob(0.1, 0.08, 0.1, 0, 0.13, 0.27);
      for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.15 - k * 0.03, 0.012, 4, 16), m); r.rotation.x = Math.PI / 2; r.position.set(0, 0.19, -0.18 + k * 0.12); body.add(r); }
      eyes(0.05, 0.16, 0.35, 0.02); sixLegs(0.1, 0.13, 0.16);
      headY = 0.24; headZ = 0.27; break;
    case "rat":
      blob(0.24, 0.22, 0.38, 0, 0.27, -0.05); blob(0.15, 0.14, 0.2, 0, 0.3, 0.36);
      { const n = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 10), m); n.rotation.x = Math.PI / 2; n.position.set(0, 0.28, 0.6); body.add(n); }
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 12), m); e.rotation.set(Math.PI / 2, 0, 0); e.position.set(sx * 0.11, 0.45, 0.32); body.add(e); }
      eyes(0.08, 0.35, 0.5, 0.025);
      { const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.22, -0.4), new THREE.Vector3(0.1, 0.12, -0.7), new THREE.Vector3(-0.1, 0.08, -0.95), new THREE.Vector3(0.05, 0.12, -1.15)]);
        body.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.025, 5), m)); }
      [[-0.15, 0.2], [0.15, 0.2], [-0.15, -0.25], [0.15, -0.25]].forEach(([x, z], i) => leg(x, 0.16, z, 0.17, 0.15, 0, i));
      headY = 0.45; headZ = 0.45; break;
    case "scorpion":
      blob(0.2, 0.1, 0.34, 0, 0.16, 0); blob(0.14, 0.08, 0.12, 0, 0.17, 0.34);
      eyes(0.05, 0.22, 0.43, 0.02); sixLegs(0.15, 0.17, 0.22);
      for (const sx of [-1, 1]) {
        const arm = new THREE.Mesh(LEG, m); arm.scale.set(1.6, 0.32, 1.6); arm.position.set(sx * 0.12, 0.18, 0.4); arm.rotation.set(-1.6, 0, sx * 0.5); body.add(arm);
        blob(0.08, 0.05, 0.12, sx * 0.26, 0.18, 0.68);
        const pin = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.14, 5), m); pin.rotation.x = Math.PI / 2; pin.position.set(sx * 0.22, 0.18, 0.8); body.add(pin);
      }
      { // The tail: overlapping segments along one arc up from the rump and over the back, ending in the sting.
        const arc = new THREE.CatmullRomCurve3([[0, 0.17, -0.3], [0, 0.34, -0.5], [0, 0.6, -0.46], [0, 0.72, -0.22], [0, 0.64, -0.02]].map((p) => new THREE.Vector3(...p)));
        for (let k = 0; k <= 10; k++) { const p = arc.getPoint(k / 10), r = 0.075 - k * 0.0025; blob(r, r, r, p.x, p.y, p.z); }
        const st = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 5), m); st.position.set(0, 0.58, 0.04); st.rotation.x = 2.5; body.add(st); }
      headY = 0.26; headZ = 0.36; break;
    case "spider":
      blob(0.26, 0.22, 0.3, 0, 0.32, -0.22); blob(0.14, 0.11, 0.15, 0, 0.28, 0.14);
      for (let k = 0; k < 4; k++) for (const sx of [-0.04, 0.04]) blob(0.018, 0.018, 0.018, sx * (k % 2 ? 2 : 1), 0.34 + (k > 1 ? 0.035 : 0), 0.27, eyeM);
      [0.24, 0.12, 0.0, -0.12].forEach((z, i) => { leg(-0.1, 0.34, z + 0.1, 0.42, 1.25, (i - 1.5) * 0.35, i); leg(0.1, 0.34, z + 0.1, 0.42, 1.25, (i - 1.5) * 0.35, i + 1); });
      headY = 0.42; headZ = 0.14; break;
    case "stinkbug":
      { const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.12, 0.1, 6), m); shell.scale.set(1, 1, 1.4); shell.position.set(0, 0.2, 0); shell.rotation.y = Math.PI / 6; body.add(shell); }
      blob(0.09, 0.07, 0.09, 0, 0.2, 0.42); eyes(0.06, 0.24, 0.49, 0.02); sixLegs(0.16, 0.2, 0.24); antennae(0.23, 0.48, 0.4);
      headY = 0.3; headZ = 0.36; break;
    case "joker":
      blob(0.3, 0.3, 0.3, 0, 0.32, 0); eyes(0.1, 0.4, 0.26, 0.045);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; leg(Math.cos(a) * 0.2, 0.2, Math.sin(a) * 0.2, 0.28, 0.9, 0, k); }
      { const c = makeCrown(1.1); c.position.set(0, 0.62, 0); body.add(c);
        const x = new THREE.MeshBasicMaterial({ color: 0xe0452c });
        for (const r of [0.7, -0.7]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.04), x); bar.position.set(0, 0.7, 0.16); bar.rotation.z = r; body.add(bar); } }
      headY = 0.62; headZ = 0; break;
    default:
      headY = 0.1; headZ = 0;
  }
  if (royal) { const c = makeCrown(0.9); c.position.set(0, headY + 0.08, headZ); body.add(c); }
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  const state = { walk: 0, frenzy: 0, t: Math.random() * 10 };
  return {
    root, kind, royal,
    set walking(v) { state.walk = v ? 1 : 0; },
    set frenzy(v) { state.frenzy = v; },
    update(dt) {
      state.t += dt;
      const t = state.t, speed = 6 + state.walk * 10 + state.frenzy * 14, amp = 0.12 + state.walk * 0.25 + state.frenzy * 0.2;
      for (const l of legs) {
        const { rest, phase } = l.userData, s = Math.sin(t * speed + phase * Math.PI);
        l.rotation.set(rest.x + s * amp, rest.y, rest.z + Math.max(0, -s) * amp * 0.5);
      }
      for (const w of wings) w.rotation.z = w.userData.side * (0.2 + Math.sin(t * 50) * 0.35);
      body.position.y = Math.abs(Math.sin(t * speed * 0.5)) * (0.01 + state.walk * 0.03 + state.frenzy * 0.05);
      body.rotation.z = Math.sin(t * 2.3) * 0.04 + Math.sin(t * speed) * 0.05 * state.frenzy;
    },
  };
}

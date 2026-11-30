// Your own two hooves, attached to the camera: they hold your cards (or coasters) and bring a glass of water up when a
// pepper burns. Lowered, the hand is an arc peeking up from the bottom of the screen; raised (Space), the cards lie in
// flat rows sized to the screen, so even a huge hand stays readable. Cards always draw over the hooves.
import * as THREE from "three";
import { roundedCard } from "./cardgeo.js";

const ease = (k, dt) => 1 - Math.exp(-k * dt);
const lerp = (a, b, k) => a + (b - a) * k;
const CARD_W = 0.1, CARD_H = 0.14, COASTER_W = 0.12;
const CARD = roundedCard(CARD_W, CARD_H, CARD_W * 0.086, "z"), COASTER = new THREE.CylinderGeometry(COASTER_W / 2, COASTER_W / 2, 0.012, 32).rotateX(Math.PI / 2);
const ARM = new THREE.CylinderGeometry(0.045, 0.055, 1, 12).translate(0, 0.5, 0).rotateX(Math.PI / 2);
const DEPTH = 0.56;

// The hand uses its own copies of the card materials with depth testing off, so the hooves can never cover a card.
const onTop = new WeakMap();
function overlay(mat) {
  if (!onTop.has(mat)) { const m = mat.clone(); m.depthTest = false; m.depthWrite = false; onTop.set(mat, m); }
  return onTop.get(mat);
}

export function createViewmodel(camera, { skin, hoof, thick = 1 }) {
  const root = new THREE.Group();
  camera.add(root);
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7 }), hoofMat = new THREE.MeshStandardMaterial({ color: hoof, roughness: 0.4 });
  const edge = new THREE.MeshStandardMaterial({ color: 0xf3ead8 });
  const fan = new THREE.Group();
  root.add(fan);
  const arms = [-1, 1].map((side) => {
    const arm = new THREE.Mesh(ARM, skinMat), cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.06, 14).rotateX(Math.PI / 2), hoofMat);
    cap.scale.set(thick, thick, 1);
    root.add(arm, cap);
    return { side, arm, cap, shoulder: new THREE.Vector3(), at: new THREE.Vector3(side * 0.2, -0.4, -0.6) };
  });
  const glass = new THREE.Group();
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false });
  glass.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.036, 0.12, 20, 1, true), glassMat));
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.034, 0.1, 20).translate(0, 0.05, 0), new THREE.MeshStandardMaterial({ color: 0x5fb6ff, transparent: true, opacity: 0.75 }));
  water.position.y = -0.055;
  glass.add(water);
  glass.visible = false;
  root.add(glass);

  const st = { up: 0, tup: 0, items: [], meshes: new Map(), selected: new Set(), gesture: null, drink: false, drinkT: 0, hidden: false, top: 0 };

  function setItems(items, selected = new Set()) {
    st.selected = selected;
    const keys = new Set(items.map((x) => x.key));
    for (const [key, m] of st.meshes) if (!keys.has(key)) { fan.remove(m); st.meshes.delete(key); }
    st.items = items;
    items.forEach((x, i) => {
      let m = st.meshes.get(x.key);
      if (!m || m.userData.face !== x.face) {
        if (m) fan.remove(m);
        const e = overlay(edge), f = overlay(x.face), b = overlay(x.back);
        m = x.kind === "coaster" ? new THREE.Mesh(COASTER, [e, f, b]) : new THREE.Mesh(CARD, [f, b]);
        m.userData = { face: x.face, pick: { kind: "hand", seat: x.key } };
        m.position.set(0, -0.6, -0.66);
        fan.add(m);
        st.meshes.set(x.key, m);
      }
      m.userData.index = i;
    });
  }

  // Where every item rests, in camera space, lowered (an arc at the bottom) and raised (flat rows across the screen).
  function slots(n, halfW, halfH, w) {
    const lowered = [], raised = [];
    // Lowered, only the top edge of the hand peeks in from the bottom of the screen.
    const step = n ? Math.min(0.15, 2.1 / n) : 0, R = 0.3, baseY = -halfH - CARD_H * 0.36;
    const fit = (k) => (k > 1 ? Math.min(w * 0.82, (halfW * 2 - w - 0.02) / (k - 1)) : 0);
    let rows = 1, perRow = n, gap = fit(n);
    while (rows < 3 && n > 1 && gap < 0.03) { rows++; perRow = Math.ceil(n / rows); gap = fit(perRow); }
    const rowH = CARD_H * 0.58;
    for (let i = 0; i < n; i++) {
      const a = -(i - (n - 1) / 2) * step;
      lowered.push({ x: -Math.sin(a) * R, y: Math.cos(a) * R - R + baseY + 0.02, z: -0.66, rot: a });
      const r = Math.floor(i / perRow), c = i - r * perRow, inRow = r < rows - 1 ? perRow : n - perRow * (rows - 1);
      raised.push({ x: (c - (inRow - 1) / 2) * gap, y: -halfH + CARD_H / 2 + 0.02 + (rows - 1 - r) * rowH, z: -DEPTH, rot: 0 });
    }
    return { lowered, raised };
  }

  function update(dt) {
    st.up += (st.tup - st.up) * ease(9, dt);
    const halfH = DEPTH * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), halfW = halfH * camera.aspect * 0.94;
    const n = st.items.length, w = st.items[0]?.kind === "coaster" ? COASTER_W : CARD_W;
    const { lowered, raised } = slots(n, halfW, halfH, w);
    fan.visible = !st.hidden;
    for (const [key, m] of st.meshes) {
      const i = m.userData.index, lo = lowered[i], hi = raised[i], lift = st.selected.has(key) ? 0.035 : 0;
      if (!lo) continue;
      const tx = lerp(lo.x, hi.x, st.up), ty = lerp(lo.y, hi.y, st.up) + lift, rot = lerp(lo.rot, hi.rot, st.up);
      m.position.x += (tx - m.position.x) * ease(14, dt);
      m.position.y += (ty - m.position.y) * ease(14, dt);
      m.position.z = lerp(lo.z, hi.z, st.up) + i * 0.0003;
      m.rotation.z += (rot - m.rotation.z) * ease(14, dt);
      m.renderOrder = 10 + i;
    }
    // How high the hand reaches, as a fraction of the screen height from the bottom, so the HUD can sit above it.
    // Measured from where the cards are right now, so the HUD never overlaps them mid-slide.
    const tanHalf = halfH / DEPTH;
    let reach = -1;
    for (const m of st.meshes.values()) reach = Math.max(reach, (m.position.y + CARD_H / 2 + 0.01) / (-m.position.z * tanHalf));
    st.top = n ? (Math.max(-1, Math.min(1, reach)) + 1) / 2 : 0;

    const g = st.gesture;
    if (g) { g.t += dt; if (g.t > g.len) st.gesture = null; }
    for (const a of arms) a.shoulder.set(a.side * halfW * 0.95, -halfH - 0.3, -0.3);
    const xs = [...st.meshes.values()].map((m) => m.position.x), minX = xs.length ? Math.min(...xs) : -0.2, maxX = xs.length ? Math.max(...xs) : 0.2;
    const lowY = -halfH + 0.02, gripZ = lerp(-0.62, -DEPTH + 0.02, st.up);
    arms[0].at.set(minX - w * 0.35, lowY, gripZ);
    arms[1].at.set(maxX + w * 0.35, lowY, gripZ);
    if (g?.g === "point") arms[1].at.set(0.1, -0.06 + Math.sin(Math.min(1, g.t * 4) * Math.PI / 2) * 0.03, -0.95);
    if (g?.g === "wave") arms[1].at.set(halfW * 0.5 + Math.sin(g.t * 13) * 0.08, 0.1, -0.7);
    if (st.drink) {
      // One slow sip every 3.2 seconds.
      st.drinkT += dt;
      const k = (st.drinkT % 3.2) / 3.2, sip = Math.sin(Math.min(1, k * 2) * Math.PI);
      glass.visible = true;
      glass.position.set(lerp(-halfW * 0.6, -0.03, sip), lerp(-halfH * 0.9, -0.12, sip), lerp(-0.6, -0.36, sip));
      glass.rotation.set(sip * 1.1, 0, -sip * 0.3);
      water.scale.y = Math.max(0.08, 1 - k * 0.9);
      arms[0].at.copy(glass.position).add(new THREE.Vector3(-0.02, -0.05, 0.02));
    } else glass.visible = false;
    for (const a of arms) {
      a.arm.position.copy(a.shoulder);
      a.arm.lookAt(root.localToWorld(a.at.clone()));
      a.arm.scale.set(thick, thick, a.shoulder.distanceTo(a.at));
      a.cap.position.copy(a.at);
      a.cap.lookAt(root.localToWorld(a.at.clone().add(a.at.clone().sub(a.shoulder))));
      a.arm.visible = a.cap.visible = !st.hidden;
    }
  }

  return {
    root, update, setItems,
    raise(up) { st.tup = up ? 1 : 0; },
    get raised() { return st.tup > 0.5; },
    get top() { return st.hidden ? 0 : st.top; },
    gesture(name) { if (name === "point" || name === "wave") st.gesture = { g: name, t: 0, len: name === "point" ? 1.8 : 1.6 }; },
    drink(on) { st.drink = on; if (!on) st.drinkT = 0; },
    hide(v) { st.hidden = v; },
    fanWorld() {
      const m = [...st.meshes.values()][Math.floor(st.meshes.size / 2)];
      return m ? m.getWorldPosition(new THREE.Vector3()) : root.localToWorld(new THREE.Vector3(0, -0.3, -0.6));
    },
  };
}

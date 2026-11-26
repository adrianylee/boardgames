// Your own two hooves, attached to the camera: they hold your cards (or coasters) in a fan you can click, raise them
// with Space, point and wave, and bring a glass of water up when a pepper burns. Other players see none of this
// except whether your cards are up, which the scene relays as a pose on your pig.
import * as THREE from "three";

const ease = (k, dt) => 1 - Math.exp(-k * dt);
const lerp = (a, b, k) => a + (b - a) * k;
const CARD = new THREE.BoxGeometry(0.1, 0.14, 0.0012), COASTER = new THREE.CylinderGeometry(0.06, 0.06, 0.012, 32).rotateX(Math.PI / 2);
const ARM = new THREE.CylinderGeometry(0.045, 0.055, 1, 12).translate(0, 0.5, 0).rotateX(Math.PI / 2);

export function createViewmodel(camera, { skin, hoof }) {
  const root = new THREE.Group();
  camera.add(root);
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7 }), hoofMat = new THREE.MeshStandardMaterial({ color: hoof, roughness: 0.4 });
  const edge = new THREE.MeshStandardMaterial({ color: 0xf3ead8 });
  const fan = new THREE.Group();
  root.add(fan);
  const arms = [-1, 1].map((side) => {
    const arm = new THREE.Mesh(ARM, skinMat), cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.06, 14).rotateX(Math.PI / 2), hoofMat);
    root.add(arm, cap);
    return { side, arm, cap, shoulder: new THREE.Vector3(side * 0.46, -0.66, -0.25), at: new THREE.Vector3(side * 0.2, -0.4, -0.6) };
  });
  const glass = new THREE.Group();
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false });
  glass.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.036, 0.12, 20, 1, true), glassMat));
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.034, 0.1, 20).translate(0, 0.05, 0), new THREE.MeshStandardMaterial({ color: 0x5fb6ff, transparent: true, opacity: 0.75 }));
  water.position.y = -0.055;
  glass.add(water);
  glass.visible = false;
  root.add(glass);

  const st = { up: 0, tup: 0, items: [], meshes: new Map(), selected: new Set(), selectable: false, gesture: null, drink: false, drinkT: 0, hidden: false };
  for (const o of [fan, glass]) o.traverse((m) => { m.renderOrder = 2; });

  function setItems(items, selected = new Set(), selectable = false) {
    st.selected = selected;
    st.selectable = selectable;
    const ids = new Set(items.map((x) => x.key));
    for (const [key, m] of st.meshes) if (!ids.has(key)) { fan.remove(m); st.meshes.delete(key); }
    st.items = items;
    items.forEach((x, i) => {
      let m = st.meshes.get(x.key);
      if (!m || m.userData.face !== x.face) {
        if (m) fan.remove(m);
        m = x.kind === "coaster" ? new THREE.Mesh(COASTER, [edge, x.face, x.back]) : new THREE.Mesh(CARD, [edge, edge, edge, edge, x.face, x.back]);
        m.userData = { face: x.face, pick: { kind: "hand", seat: x.key } };
        m.renderOrder = 2;
        fan.add(m);
        st.meshes.set(x.key, m);
      }
      m.userData.index = i;
    });
  }

  function update(dt, t) {
    st.up += (st.tup - st.up) * ease(9, dt);
    const n = st.items.length, step = n ? Math.min(0.15, 2.1 / n) : 0, R = 0.3;
    fan.position.set(0, lerp(-0.47, -0.2, st.up), lerp(-0.66, -0.56, st.up));
    fan.scale.setScalar(lerp(0.85, 1.1, st.up));
    fan.visible = !st.hidden;
    for (const [key, m] of st.meshes) {
      const i = m.userData.index, a = -(i - (n - 1) / 2) * step, lift = st.selected.has(key) ? 0.045 : 0;
      const tx = -Math.sin(a) * (R + lift), ty = Math.cos(a) * (R + lift) - R, tz = i * 0.0016;
      m.position.x += (tx - m.position.x) * ease(14, dt);
      m.position.y += (ty - m.position.y) * ease(14, dt);
      m.position.z = tz;
      m.rotation.z += (a - m.rotation.z) * ease(14, dt);
    }
    const g = st.gesture;
    if (g) { g.t += dt; if (g.t > g.len) st.gesture = null; }
    const half = n ? Math.min(0.24, Math.sin(Math.min(1.3, ((n - 1) / 2) * step)) * R + 0.04) : 0.16;
    const fy = fan.position.y, fz = fan.position.z;
    arms[0].at.set(-half * fan.scale.x, fy + 0.02, fz + 0.02);
    arms[1].at.set(half * fan.scale.x, fy + 0.02, fz + 0.02);
    if (!n) { arms[0].at.set(-0.24, -0.45, -0.55); arms[1].at.set(0.24, -0.45, -0.55); }
    if (g?.g === "point") arms[1].at.set(0.1, -0.06 + Math.sin(Math.min(1, g.t * 4) * Math.PI / 2) * 0.03, -0.95);
    if (g?.g === "wave") arms[1].at.set(0.28 + Math.sin(g.t * 13) * 0.08, 0.1, -0.7);
    if (st.drink) {
      st.drinkT += dt;
      const k = (st.drinkT % 1.6) / 1.6, sip = Math.sin(Math.min(1, k * 2) * Math.PI);
      glass.visible = true;
      glass.position.set(lerp(-0.26, -0.03, sip), lerp(-0.42, -0.12, sip), lerp(-0.6, -0.36, sip));
      glass.rotation.set(sip * 1.1, 0, -sip * 0.3);
      water.scale.y = Math.max(0.08, 1 - k * 0.9);
      arms[0].at.copy(glass.position).add(new THREE.Vector3(-0.02, -0.05, 0.02));
    } else glass.visible = false;
    for (const a of arms) {
      a.arm.position.copy(a.shoulder);
      const len = a.shoulder.distanceTo(a.at);
      a.arm.lookAt(root.localToWorld(a.at.clone()));
      a.arm.scale.set(1, 1, len);
      a.cap.position.copy(a.at);
      a.cap.lookAt(root.localToWorld(a.at.clone().add(a.at.clone().sub(a.shoulder))));
      a.arm.visible = a.cap.visible = !st.hidden;
    }
  }

  return {
    root, update, setItems,
    raise(up) { st.tup = up ? 1 : 0; },
    get raised() { return st.tup > 0.5; },
    gesture(name) { if (name === "point" || name === "wave") st.gesture = { g: name, t: 0, len: name === "point" ? 1.8 : 1.6 }; },
    drink(on) { st.drink = on; if (on && !st.drinkT) st.drinkT = 0; if (!on) st.drinkT = 0; },
    hide(v) { st.hidden = v; },
    worldOf(key) { const m = st.meshes.get(key); return m ? m.getWorldPosition(new THREE.Vector3()) : fan.getWorldPosition(new THREE.Vector3()); },
    fanWorld() { return fan.getWorldPosition(new THREE.Vector3()); },
  };
}

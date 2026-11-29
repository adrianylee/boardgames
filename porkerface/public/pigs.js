// One pig model with six breed looks. Every pig shares the same body plan; breeds change skin, hair, ears and size.
import * as THREE from "three";

export const SEAT_COLORS = ["#e0453a", "#3b82e6", "#3fb35c", "#f0c43a", "#a05ae0", "#f08a2c", "#2ec4c4", "#e85aa8", "#8bc34a", "#f5f0e6"];
export const PIG_LOOKS = [
  { breed: "Landrace", skin: 0xf2b5ab, snout: 0xe89a90, size: 1.1, ears: "flop", hair: null },
  { breed: "Berkshire", skin: 0x2b2930, snout: 0xf2ece4, size: 0.86, ears: "up", hair: "mohawk", points: 0xf2ece4 },
  { breed: "Large White", skin: 0xf7ddd4, snout: 0xeeb1a6, size: 1.05, ears: "up", hair: null },
  { breed: "Duroc", skin: 0xa4502b, snout: 0x8a3f22, size: 1.04, ears: "flop", hair: "tuft" },
  { breed: "Mangalica", skin: 0xc9a77c, snout: 0x8b6a4c, size: 0.96, ears: "up", hair: "wool" },
  { breed: "Hampshire", skin: 0x24232a, snout: 0x3a3840, size: 1.16, ears: "up", hair: "bristle", belt: 0xf4efe8 },
];

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0, ...o });
function seeded(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
const ease = (k, dt) => 1 - Math.exp(-k * dt);
const BODY = new THREE.SphereGeometry(1, 28, 20), BALL = new THREE.SphereGeometry(1, 16, 12);
const lerp = (a, b, k) => a + (b - a) * k;
const CARD_HELD = new THREE.BoxGeometry(0.17, 0.24, 0.004).translate(0, 0.12, 0), COASTER_HELD = new THREE.CylinderGeometry(0.11, 0.11, 0.024, 24).translate(0, 0, -0.11);

// Points on the ellipsoid surface with their normals, for wool.
function surface(rand, radii, filter = () => true) {
  for (;;) {
    const u = rand() * 2 - 1, th = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    const n = new THREE.Vector3(s * Math.cos(th), u, s * Math.sin(th));
    if (!filter(n)) continue;
    return { p: new THREE.Vector3(n.x * radii.x, n.y * radii.y, n.z * radii.z), n: new THREE.Vector3(n.x / radii.x, n.y / radii.y, n.z / radii.z).normalize() };
  }
}
function addWool(parent, rand, radii, center, color, count, r0) {
  const geo = new THREE.IcosahedronGeometry(1, 1), inst = new THREE.InstancedMesh(geo, mat(color, { roughness: 0.95, flatShading: true }), count);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const { p } = surface(rand, radii, (v) => v.y > -0.6);
    const r = r0 * (0.7 + rand() * 0.6);
    q.setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, rand() * 3));
    m4.compose(p.add(center), q, new THREE.Vector3(r, r, r));
    inst.setMatrixAt(i, m4);
    inst.setColorAt(i, tint.set(color).offsetHSL(0, 0, (rand() - 0.5) * 0.12));
  }
  inst.castShadow = true;
  parent.add(inst);
}

// A seated pig, facing +z. The root sits on the floor at the stool; the table edge is about 0.62 in front of it.
// Some regulars get a custom pig: the names are matched case-insensitively, so every client builds the same pig.
const FAT = new Set(["mike", "michael", "thebo", "dcha", "dcha35", "derrick", "cha"]), TALL = new Set(["jason", "big j"]);
export function pigMods(name) {
  const n = String(name ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return { fat: FAT.has(n), tall: TALL.has(n) };
}

// `detail` 2 adds flat painted touches (blush, inner ears, brows, split hooves) for the High graphics setting.
export function makePig(index, color, mods = {}, detail = 2) {
  const look = PIG_LOOKS[index], rand = seeded(97 + index * 131);
  const skin = mat(look.skin), snoutMat = mat(look.snout), dark = mat(0x161214, { roughness: 0.4 }), white = mat(0xffffff, { roughness: 0.3 });
  const scarf = mat(color, { roughness: 0.6 });
  const root = new THREE.Group(), pig = new THREE.Group();
  root.add(pig);
  pig.scale.set(look.size, look.size * (mods.tall ? 2 : 1), look.size);
  const wide = mods.fat ? 2 : 1;

  const stool = new THREE.Group();
  const wood = mat(0x5a3720, { roughness: 0.6 }), leather = mat(0x7a1f22, { roughness: 0.5 });
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.32, 0.1, 24), leather);
  seat.position.y = 0.78;
  stool.add(seat);
  for (let k = 0; k < 4; k++) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.76, 8), wood), a = k * Math.PI / 2 + Math.PI / 4;
    leg.position.set(Math.cos(a) * 0.22, 0.38, Math.sin(a) * 0.22);
    leg.rotation.set(Math.sin(a) * 0.1, 0, -Math.cos(a) * 0.1);
    stool.add(leg);
  }
  stool.traverse((m) => { m.castShadow = m.receiveShadow = true; });
  root.add(stool);

  const bodyR = new THREE.Vector3(0.4 * wide, 0.46, 0.36 * (mods.fat ? 1.7 : 1)), bodyC = new THREE.Vector3(0, 1.18, -0.02);
  const body = new THREE.Mesh(BODY, skin);
  body.scale.copy(bodyR);
  body.position.copy(bodyC);
  pig.add(body);
  const belly = new THREE.Mesh(BODY, skin);
  belly.scale.set(0.37 * wide, 0.3, 0.3 * (mods.fat ? 1.8 : 1));
  belly.position.set(0, 1.0, mods.fat ? 0.2 : 0.08);
  pig.add(belly);
  for (const sx of [-1, 1]) {
    const thigh = new THREE.Mesh(BODY, skin);
    thigh.scale.set(0.15 * wide, 0.13, 0.26);
    thigh.position.set(sx * 0.2 * wide, 0.92, 0.16);
    pig.add(thigh);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.09, 12), look.points ? mat(look.points) : dark);
    hoof.position.set(sx * 0.2 * wide, 0.9, 0.42);
    hoof.scale.set(wide, 1, wide);
    hoof.rotation.x = Math.PI / 2;
    pig.add(hoof);
  }
  if (look.belt) {
    const band = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0.5, 0.55), mat(look.belt));
    band.scale.copy(bodyR).multiplyScalar(1.015);
    band.position.copy(bodyC);
    pig.add(band);
  }
  if (look.hair === "wool") addWool(pig, rand, bodyR, bodyC, look.skin, 150, 0.075);

  const tail = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 6, 16, Math.PI * 1.7), skin);
  tail.position.set(0, 0.98, -0.4 * (mods.fat ? 1.7 : 1));
  tail.rotation.y = Math.PI / 2;
  pig.add(tail);

  const neck = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.06, 10, 24), scarf);
  neck.rotation.x = Math.PI / 2 - 0.15;
  neck.position.set(0, 1.55, 0.02);
  neck.scale.set(mods.fat ? 1.5 : 1, mods.fat ? 1.5 : 1, 1);
  pig.add(neck);
  const knot = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.2, 3), scarf);
  knot.position.set(0, 1.44, mods.fat ? 0.4 : 0.25);
  knot.rotation.set(Math.PI + 0.3, 0, 0);
  pig.add(knot);

  // Arms hang from the shoulder pivot so they can reach for the table, a plate, a glass or a cup.
  const arms = [-1, 1].map((sx) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * (mods.fat ? 0.74 : 0.36), 1.42, 0.04);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.38, 4, 10), skin);
    upper.scale.set(wide, 1, wide);
    upper.position.y = -0.22;
    pivot.add(upper);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.08, 12), look.points ? mat(look.points) : dark);
    hoof.position.y = -0.46;
    hoof.scale.set(wide, 1, wide);
    pivot.add(hoof);
    pivot.rotation.order = "YXZ";
    pivot.rotation.set(-1.05, 0, -sx * 0.12);
    pig.add(pivot);
    return { pivot, rest: new THREE.Euler(-1.05, 0, -sx * 0.12, "YXZ"), side: sx,
      down: new THREE.Euler(-1.2, 0, -sx * (mods.fat ? 1.0 : 0.6), "YXZ"), up: new THREE.Euler(-2.42, 0, -sx * (mods.fat ? 0.9 : 0.5), "YXZ") };
  });

  const head = new THREE.Group();
  head.position.set(0, 1.78, 0.03);
  if (mods.tall) head.scale.y = 0.5;
  pig.add(head);
  const skull = new THREE.Mesh(BODY, skin);
  skull.scale.set(0.34, 0.31, 0.32);
  head.add(skull);
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(BODY, skin);
    cheek.scale.set(0.14, 0.12, 0.12);
    cheek.position.set(sx * 0.17, -0.1, 0.14);
    head.add(cheek);
  }
  if (look.hair === "wool") addWool(head, rand, new THREE.Vector3(0.33, 0.3, 0.31), new THREE.Vector3(0, 0.03, -0.04), look.skin, 46, 0.06);

  const snout = new THREE.Group();
  snout.position.set(0, -0.04, 0.3);
  head.add(snout);
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.13, 20), snoutMat);
  nose.rotation.x = Math.PI / 2;
  snout.add(nose);
  for (const sx of [-1, 1]) {
    const nostril = new THREE.Mesh(BALL, dark);
    nostril.scale.set(0.026, 0.036, 0.015);
    nostril.position.set(sx * 0.045, 0, 0.066);
    snout.add(nostril);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 16, Math.PI), dark);
  mouth.position.set(0, -0.13, 0.25);
  mouth.rotation.set(0, 0, Math.PI);
  head.add(mouth);

  const eyes = [-1, 1].map((sx) => {
    const g = new THREE.Group();
    g.position.set(sx * 0.12, 0.07, 0.26);
    const ball = new THREE.Mesh(BALL, white);
    ball.scale.setScalar(0.058);
    g.add(ball);
    const pupil = new THREE.Mesh(BALL, dark);
    pupil.scale.setScalar(0.032);
    pupil.position.z = 0.035;
    g.add(pupil);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), skin);
    lid.scale.setScalar(0.064);
    lid.rotation.x = -1.4;
    g.add(lid);
    head.add(g);
    // Zoomed-in pigs push their eyes out on stalks, so everyone can see who is squinting at what.
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 1, 8), skin);
    stalk.rotation.x = Math.PI / 2;
    stalk.visible = false;
    head.add(stalk);
    return { g, lid, pupil, stalk, x: sx * 0.12 };
  });

  const ears = [-1, 1].map((sx) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 0.2, 0.22, -0.02);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(look.ears === "flop" ? 0.13 : 0.1, look.ears === "flop" ? 0.28 : 0.22, 3), skin);
    ear.scale.z = 0.35;
    ear.position.y = 0.1;
    pivot.add(ear);
    const rest = look.ears === "flop" ? new THREE.Euler(1.2, 0, -sx * 0.7) : new THREE.Euler(0.15, 0, -sx * 0.45);
    pivot.rotation.copy(rest);
    head.add(pivot);
    return { pivot, rest, side: sx };
  });

  const hair = new THREE.Group();
  head.add(hair);
  const hairMat = mat(new THREE.Color(look.skin).offsetHSL(0, 0, look.skin === 0x24232a || look.skin === 0x2b2930 ? 0.06 : -0.18));
  if (look.hair === "mohawk") for (let k = 0; k < 5; k++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.15, 6), hairMat);
    spike.position.set(0, 0.3, 0.12 - k * 0.07);
    spike.rotation.x = -0.25 - k * 0.12;
    hair.add(spike);
  }
  if (look.hair === "curl") {
    const curl = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.015, 6, 14, Math.PI * 1.6), hairMat);
    curl.position.set(0, 0.34, 0.06);
    hair.add(curl);
  }
  if (look.hair === "tuft") for (let k = 0; k < 4; k++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.17, 5), hairMat);
    t.position.set((k - 1.5) * 0.035, 0.31, 0.05);
    t.rotation.set(0.4, 0, (k - 1.5) * 0.25);
    hair.add(t);
  }
  if (look.hair === "bristle") for (let k = 0; k < 7; k++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.09, 4), hairMat);
    t.position.set(0, 0.3 - k * 0.005, 0.14 - k * 0.05);
    t.rotation.x = -0.4 - k * 0.12;
    hair.add(t);
  }

  if (detail >= 2) {
    // Everything here lies flat on the skin: decals a hair above the surface, never bumps.
    const decal = (color, opacity = 1) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, transparent: opacity < 1, opacity, polygonOffset: true, polygonOffsetFactor: -2 });
    const blush = decal(0xff7a8a, 0.55), inner = decal(new THREE.Color(look.snout).offsetHSL(0, 0.1, -0.05)), brow = decal(0x2a1a18);
    for (const sx of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.CircleGeometry(0.05, 18), blush);
      b.position.set(sx * 0.2, -0.08, 0.235);
      b.lookAt(b.position.clone().multiplyScalar(2));
      head.add(b);
      const br = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.016), brow);
      br.position.set(sx * 0.12, 0.155, 0.27);
      br.rotation.set(-0.5, sx * 0.4, -sx * 0.18);
      head.add(br);
    }
    for (const e of ears) {
      const tri = new THREE.Mesh(new THREE.CircleGeometry(0.06, 3), inner);
      tri.position.set(0, 0.09, 0.02);
      tri.rotation.z = Math.PI / 2;
      e.pivot.add(tri);
    }
    const split = decal(0x000000, 0.7);
    for (const a of arms) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.008, 0.085), split);
      line.position.set(0, -0.505, 0);
      line.rotation.x = -Math.PI / 2;
      a.pivot.add(line);
    }
  }
  pig.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });

  const flushMats = [skin];
  const baseColor = new THREE.Color(look.skin), hot = new THREE.Color(0xff2a10);
  const st = {
    yaw: 0, pitch: 0, ty: 0, tp: 0, blink: 1 + rand() * 3, chew: 0, flush: 0, tflush: 0, bounce: 0, shake: 0, droop: 0,
    sway: rand() * 6, nod: 0, reach: [null, null], hold: 0, thold: 0, stretch: 0, tstretch: 0, gesture: null,
  };

  // The cards (or coasters) a pig holds: a fan of backs between its hooves, lowered at the chest or raised over the eyes.
  const held = new THREE.Group();
  if (mods.tall) held.scale.y = 0.5;
  pig.add(held);
  let heldKey = "";
  function setHeld(n, kind, material) {
    const key = n + kind + (material?.uuid ?? "");
    if (key === heldKey) return;
    heldKey = key;
    held.clear();
    const shown = Math.min(n, 14), step = Math.min(0.16, 1.1 / Math.max(1, shown));
    for (let i = 0; i < shown; i++) {
      const m = kind === "coaster" ? new THREE.Mesh(COASTER_HELD, material) : new THREE.Mesh(CARD_HELD, material);
      const a = -(i - (shown - 1) / 2) * step;
      m.rotation.z = a;
      m.position.set(-Math.sin(a) * 0.04, 0, i * 0.004);
      if (kind === "coaster") m.rotation.x = Math.PI / 2;
      m.castShadow = true;
      held.add(m);
    }
  }

  function update(dt, t) {
    st.yaw += (st.ty - st.yaw) * ease(7, dt);
    st.pitch += (st.tp - st.pitch) * ease(7, dt);
    st.chew = Math.max(0, st.chew - dt);
    st.shake = Math.max(0, st.shake - dt);
    st.bounce = Math.max(0, st.bounce - dt);
    st.nod = Math.max(0, st.nod - dt);
    st.flush += (st.tflush - st.flush) * ease(3, dt);
    const breathe = Math.sin(t * 2.1 + st.sway) * 0.012;
    body.scale.set(bodyR.x * (1 + breathe), bodyR.y * (1 - breathe * 0.5), bodyR.z * (1 + breathe));
    const shake = st.shake > 0 ? Math.sin(t * 38) * 0.08 * Math.min(1, st.shake * 3) : 0;
    const nod = st.nod > 0 ? Math.sin(st.nod * 14) * 0.25 : 0;
    head.rotation.set(st.pitch + st.droop + nod + (st.chew > 0 ? Math.sin(t * 16) * 0.05 : 0), st.yaw + shake, Math.sin(t * 0.9 + st.sway) * 0.03);
    head.position.y = 1.78 + Math.sin(t * 2.1 + st.sway) * 0.008;
    pig.position.y = st.bounce > 0 ? Math.sin((1 - st.bounce / 0.5) * Math.PI) * 0.22 : 0;
    snout.scale.y = st.chew > 0 ? 1 + Math.sin(t * 18) * 0.12 : 1;
    mouth.scale.y = st.chew > 0 ? 1 + Math.abs(Math.sin(t * 18)) * 1.6 : 1;
    st.blink -= dt;
    const closed = st.blink < 0.12;
    if (st.blink < 0) st.blink = 2 + rand() * 4;
    st.hold += (st.thold - st.hold) * ease(8, dt);
    st.stretch += (st.tstretch - st.stretch) * ease(6, dt);
    const g = st.gesture;
    if (g) { g.t += dt; if (g.t > g.len) st.gesture = null; }
    const rolling = st.gesture?.g === "roll" ? st.gesture.t / st.gesture.len : -1;
    for (const e of eyes) {
      e.lid.rotation.x = closed && rolling < 0 ? -0.2 : rolling >= 0 ? -0.9 : -1.4;
      const out = st.stretch * 0.9;
      e.g.position.set(e.x, 0.07 + out * 0.05, 0.26 + out);
      e.stalk.visible = out > 0.03;
      e.stalk.scale.y = out + 0.02;
      e.stalk.position.set(e.x, 0.07 + out * 0.025, 0.24 + out / 2);
      e.g.scale.setScalar(1 + st.stretch * 0.6);
      if (rolling >= 0) { const a = rolling * Math.PI * 2 + Math.PI / 2; e.pupil.position.set(Math.cos(a) * 0.026, Math.sin(a) * 0.026 + 0.012, 0.03); }
      else e.pupil.position.set(0, 0, 0.035);
    }
    held.visible = held.children.length > 0;
    held.position.set(0, 1.33 + st.hold * 0.47, (mods.fat ? 0.62 : 0.42) - st.hold * 0.05);
    held.rotation.set(-1.05 * (1 - st.hold), 0, 0);
    for (const e of ears) e.pivot.rotation.set(e.rest.x + Math.sin(t * 3 + e.side) * 0.04, e.rest.y, e.rest.z + (st.shake > 0 ? Math.sin(t * 30) * 0.2 : 0));
    const gestureArm = (i) => {
      if (!g || i !== 1) return null;
      if (g.g === "point") return new THREE.Euler(-Math.PI / 2 + g.pitch, g.yaw, 0, "YXZ");
      if (g.g === "wave") return new THREE.Euler(-2.9, 0, -0.25 + Math.sin(g.t * 13) * 0.4, "YXZ");
      return null;
    };
    arms.forEach((a, i) => {
      const r = gestureArm(i) ?? st.reach[i];
      const holding = held.children.length > 0;
      const pose = holding ? new THREE.Euler(lerp(a.down.x, a.up.x, st.hold), 0, lerp(a.down.z, a.up.z, st.hold), "YXZ") : a.rest;
      const target = r ? r : pose;
      a.pivot.rotation.x += (target.x - a.pivot.rotation.x) * ease(9, dt);
      a.pivot.rotation.y += (target.y - a.pivot.rotation.y) * ease(9, dt);
      a.pivot.rotation.z += (target.z - a.pivot.rotation.z) * ease(9, dt);
    });
    for (const m of flushMats) m.color.copy(baseColor).lerp(hot, st.flush * 0.65);
  }

  const headWorld = new THREE.Vector3();
  return {
    root, pig, head, snout, arms, look, color, size: look.size, mods,
    update,
    // Turn the head toward a world point, within what a seated pig can manage.
    lookAt(world) {
      const local = root.worldToLocal(world.clone());
      const hy = 1.78 * look.size * (mods.tall ? 2 : 1);
      st.ty = Math.max(-1.3, Math.min(1.3, Math.atan2(local.x, local.z)));
      st.tp = Math.max(-0.7, Math.min(0.55, -Math.atan2(local.y - hy, Math.hypot(local.x, local.z))));
    },
    lookAngles(yaw, pitch) { st.ty = yaw; st.tp = pitch; },
    mouthWorld() { return snout.getWorldPosition(headWorld).clone(); },
    chew(sec) { st.chew = Math.max(st.chew, sec); },
    nod(sec = 0.5) { st.nod = sec; },
    shake(sec = 0.6) { st.shake = sec; },
    hop() { st.bounce = 0.5; },
    flush(v) { st.tflush = v; },
    droop(v) { st.droop = v; },
    reach(i, euler) { st.reach[i] = euler; },
    setHeld,
    heldWorld() { return held.getWorldPosition(new THREE.Vector3()); },
    holdUp(up) { st.thold = up ? 1 : 0; },
    stretchEyes(v) { st.tstretch = Math.max(0, Math.min(1, v)); },
    gesture(name, yaw = 0, pitch = 0) {
      st.gesture = { g: name, t: 0, len: name === "roll" ? 1.3 : name === "point" ? 1.8 : 1.6, yaw, pitch };
      if (name === "nod") st.nod = 0.9;
      if (name === "shake") st.shake = 1.0;
    },
  };
}

// The remains of a pig who lost Pest Poker: a bone-white skull and ribcage on the stool.
export function makeSkeleton(size) {
  const g = new THREE.Group(), bone = mat(0xeee6d2, { roughness: 0.55, transparent: true }), hole = mat(0x111111, { transparent: true });
  const s = new THREE.Group();
  s.scale.setScalar(size);
  g.add(s);
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 8), bone);
  spine.position.set(0, 1.25, -0.12);
  s.add(spine);
  for (let k = 0; k < 5; k++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.3 - Math.abs(k - 2) * 0.04, 0.025, 6, 20, Math.PI * 1.5), bone);
    rib.rotation.set(Math.PI / 2, 0, Math.PI * 0.75);
    rib.position.set(0, 1.0 + k * 0.11, 0);
    s.add(rib);
  }
  const skull = new THREE.Mesh(BODY, bone);
  skull.scale.set(0.3, 0.26, 0.3);
  skull.position.set(0, 1.78, 0.03);
  s.add(skull);
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.18, 14), bone);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, 1.72, 0.32);
  s.add(snout);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(BALL, hole);
    eye.scale.set(0.07, 0.08, 0.04);
    eye.position.set(sx * 0.11, 1.82, 0.26);
    s.add(eye);
    const n = new THREE.Mesh(BALL, hole);
    n.scale.set(0.025, 0.035, 0.02);
    n.position.set(sx * 0.04, 1.72, 0.41);
    s.add(n);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), bone);
    arm.position.set(sx * 0.33, 1.25, 0.18);
    arm.rotation.x = -1.0;
    s.add(arm);
  }
  g.userData.mats = [bone, hole];
  return g;
}

// A strip of passed-out bacon, left on the stool of a pig who ate every pepper.
export function makeBacon() {
  const geo = new THREE.PlaneGeometry(0.9, 0.24, 36, 4), pos = geo.attributes.position, colors = [];
  const fat = new THREE.Color(0xf6d7c0), lean = new THREE.Color(0xb3302a), crisp = new THREE.Color(0x7a2416);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    pos.setZ(i, Math.sin(x * 11) * 0.06);
    const band = Math.abs(y) < 0.03 || Math.abs(y) > 0.1 ? fat : lean;
    const c = band.clone().lerp(crisp, Math.max(0, Math.abs(x) - 0.3) * 1.5);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.86;
  m.castShadow = true;
  const g = new THREE.Group();
  g.add(m);
  // Two little x-eyes so it reads as a passed-out pig.
  const x = new THREE.MeshBasicMaterial({ color: 0x2a0c08 });
  for (const sx of [-1, 1]) for (const r of [0.7, -0.7]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.012), x);
    bar.position.set(0.3 + sx * 0.05, 0.92, 0);
    bar.rotation.y = r;
    g.add(bar);
  }
  return g;
}

// Pepper on the table: plates, coasters, the peppers you eat and the truffle feast. Coasters a pig still holds sit in
// its hooves (yours in your first-person hooves); the table only carries plates and played coasters.
import * as THREE from "three";

const coasterGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.034, 40);
const sideMat = new THREE.MeshStandardMaterial({ color: 0xe9dcc0, roughness: 0.8 });
let P = { plates: [], coasters: [] };
// Flipped coasters lie on an arc around the plate's table-centre side, far enough out that none overlaps the plate.
const PLATE_R = 0.35, COASTER_R = 0.16, SHOWN_R = PLATE_R + COASTER_R + 0.03, SHOWN_STEP = 2 * Math.asin((COASTER_R + 0.02) / SHOWN_R);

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

function makePlate(color) {
  const pts = [[0, 0.004], [0.2, 0.004], [0.22, 0.008], [0.3, 0.032], [0.345, 0.048], [0.35, 0.044], [0.3, 0.026], [0.22, 0.0], [0, 0.0]].map(([x, y]) => new THREE.Vector2(x, y));
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 48), new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.25, metalness: 0.05, side: THREE.DoubleSide })));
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

// A thing flies from `from` into a pig's mouth and the pig chews it down.
async function feed(k, i, obj, from, dur = 0.7) {
  const s = k.seats[i];
  k.scene.add(obj);
  obj.position.copy(from);
  s.pig.lookAt(from);
  const p0 = from.clone();
  await k.tween(dur, (e) => {
    const mouth = i === k.me ? k.camera.position.clone().add(new THREE.Vector3(0, -0.3, 0)) : s.pig.mouthWorld().add(k.dirOf(i).multiplyScalar(0.04));
    obj.position.lerpVectors(p0, mouth, e);
    obj.position.y += Math.sin(e * Math.PI) * 0.3;
    obj.rotation.y += 0.15;
    obj.scale.setScalar(1 - e * 0.55);
  });
  s.pig.chew(1.1);
  k.sfx("crunch");
  await k.tween(0.35, (e) => obj.scale.setScalar(0.45 * (1 - e)));
  k.scene.remove(obj);
}

function resetToHands(S) { for (const x of S) { x.hand += x.down + x.shown.length; x.down = 0; x.shown = []; } }

export default {
  modelFromView(v) {
    return { seats: v.game.seats.map((s) => ({ hand: s.hand, down: s.mat - s.shown.length, shown: [...s.shown], plate: s.plate, out: s.out })) };
  },
  build(k, v) {
    P = { plates: [], coasters: [] };
    k.seats.forEach((s, i) => {
      const pl = makePlate(s.color);
      pl.traverse((o) => { o.userData.pick = { kind: "mat", seat: i }; });
      k.props.add(pl);
      P.plates.push(pl);
      P.coasters.push(Array.from({ length: 4 }, () => {
        const c = new THREE.Mesh(coasterGeo, [sideMat, k.coasterMat("back", s.color), k.coasterMat("back", s.color)]);
        c.castShadow = true; c.receiveShadow = true;
        c.userData.pick = { kind: "mat", seat: i };
        c.visible = false;
        k.props.add(c);
        return c;
      }));
    });
    k.model.seats.forEach((s, i) => { if (s.out) k.showBacon(k.seats[i], false); });
    k.setSpicy(v.game.stage === "discard" ? v.game.challenger : null);
  },
  sync(k, v) { k.setSpicy(v.game.stage === "discard" ? v.game.challenger : null); },
  layout(k, targets) {
    const { T, at, seatAngle, quatFrom } = k;
    k.model.seats.forEach((s, i) => {
      targets.set(P.plates[i], { pos: at(i, 1.42, 0, s.plate ? T : T + 0.048), quat: quatFrom(!s.plate, seatAngle(i)) });
      const plate = at(i, 1.42), base = s.plate ? T + 0.01 : T + 0.05, held = k.heldPos(i);
      const rest = [];
      for (let j = 0; j < s.down; j++) rest.push({ pos: plate.clone().setY(base + 0.018 + j * 0.036), up: false });
      const r = s.shown.length;
      for (let j = 0; j < r; j++) {
        const slot = r - 1 - j, a = (slot - (r - 1) / 2) * SHOWN_STEP;
        rest.push({ pos: at(i, 1.42 - SHOWN_R * Math.cos(a), SHOWN_R * Math.sin(a), T + 0.018), up: true, face: s.shown[slot] });
      }
      for (let j = 0; j < s.hand; j++) rest.push({ pos: held.clone(), up: false, held: true });
      P.coasters[i].forEach((c, j) => {
        const t = rest[j];
        if (!t) { c.visible = false; return; }
        if (t.face) c.material[2] = k.coasterMat(t.face, k.seats[i].color);
        targets.set(c, { pos: t.pos, quat: quatFrom(t.up, seatAngle(i) + (t.up ? Math.PI : 0)), ...(t.held ? { hide: true } : { show: true }) });
      });
    });
  },
  held(k, i) {
    const s = k.model.seats[i];
    return { n: s.out ? 0 : s.hand, kind: "coaster", mat: k.coasterMat("back", k.seats[i].color) };
  },
  myItems(k, v) {
    const s = v.game.seats[k.me];
    if (!s || s.out) return [];
    const color = k.seats[k.me].color;
    return s.myHand.map((f, i) => ({ key: "c" + i, kind: "coaster", face: k.coasterMat(f, color), back: k.coasterMat("back", color) }));
  },
  spectating(k) { return k.model?.seats[k.me]?.out; },

  async play(k, e) {
    const S = k.model.seats, { T, at, seats, tween, wait, bubble, callout, setFocus, emitParticles } = k;
    switch (e.t) {
      case "place": {
        const s = seats[e.seat];
        setFocus(e.seat);
        s.pig.reach(1, new THREE.Euler(-1.55, 0, 0.1, "YXZ"));
        S[e.seat].hand--; S[e.seat].down++;
        const c = P.coasters[e.seat][S[e.seat].down - 1];
        c.position.copy(k.heldPos(e.seat));
        c.visible = true;
        k.sfx("coaster");
        await k.settle(0.6);
        s.pig.reach(1, null);
        return;
      }
      case "turns": setFocus(e.seat); bubble(e.seat, "My move…", 1400); return;
      case "bid": setFocus(e.seat); callout(e.seat, `I can eat ${e.n}!`); await wait(700); return;
      case "pass": bubble(e.seat, "Pass", 1800); seats[e.seat].pig.shake(0.6); await wait(450); return;
      case "challenge": setFocus(e.seat); callout(e.seat, `${e.n} truffles. No peppers!`, { big: true, ms: 2800 }); k.hooks.onTension?.(1); await wait(1000); return;
      case "flip": {
        setFocus(e.seat, e.by);
        const s = seats[e.by];
        s.pig.lookAt(at(e.seat, 1.42));
        s.pig.reach(1, new THREE.Euler(-1.6, 0, 0.1, "YXZ"));
        S[e.seat].down--; S[e.seat].shown.push(e.face);
        k.sfx("coasterFlip");
        await k.settle(0.75);
        s.pig.reach(1, null);
        const spot = P.coasters[e.seat][S[e.seat].down].position.clone();
        if (e.face === "T") { emitParticles("spark", spot.clone().setY(T + 0.1), 14, { size: 0.12, vy: 0.5, life: 0.8 }); k.sfx("reveal", { vol: 0.5 }); await wait(250); return; }
        emitParticles("fire", spot.clone().setY(T + 0.08), 10, { size: 0.18, vy: 0.4, life: 0.6 });
        k.sfx("sizzle");
        await feed(k, e.by, makeChili(), spot.clone().setY(T + 0.12), 0.75);
        s.pig.shake(1.0); s.pig.hop();
        callout(e.by, "HOT HOT HOT!", { big: true });
        k.sfx("fire");
        return;
      }
      case "spice": {
        k.setSpicy(e.seat);
        k.hooks.onBanner?.(`${k.hooks.name(e.seat)} is distracted by the spice, remove one of their coasters`, e.owner);
        return;
      }
      case "discard": {
        k.setSpicy(null);
        k.hooks.onTension?.(0);
        const s = S[e.seat], c = P.coasters[e.seat];
        const total = s.hand + s.down + s.shown.length;
        Object.assign(s, { hand: 0, down: total, shown: [] });
        await k.settle(0.5, 0.04);
        const lost = c[total - 1], p0 = lost.position.clone(), out = k.dirOf(e.seat).multiplyScalar(4.5).setY(2.4);
        if (e.auto) bubble(e.seat, "Too slow! One is picked for you", 1800);
        k.sfx("whoosh");
        await tween(0.9, (t) => { lost.position.lerpVectors(p0, out, t); lost.rotation.x += 0.3; lost.rotation.z += 0.2; });
        lost.visible = false;
        Object.assign(s, { hand: e.left, down: 0 });
        await k.settle(0.4);
        return;
      }
      case "eliminated": {
        const s = seats[e.seat], plateAt = at(e.seat, 1.42, 0, T + 0.1);
        bubble(e.seat, "No more coasters…", 1800);
        setFocus(e.seat);
        const pile = [];
        for (let j = 0; j < 14; j++) {
          const c = makeChili(), a = Math.random() * Math.PI * 2, r = Math.random() * 0.2;
          c.position.set(plateAt.x + Math.cos(a) * r, T + 1.6 + j * 0.08, plateAt.z + Math.sin(a) * r);
          c.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
          c.userData.y = T + 0.08 + j * 0.012;
          k.scene.add(c); pile.push(c);
        }
        await tween(0.9, (t) => pile.forEach((c, j) => { const kk = Math.min(1, Math.max(0, t * 1.6 - j * 0.04)); c.position.y = k.lerp(T + 1.6 + j * 0.08, c.userData.y, k.easeOut(kk)); }));
        s.pig.lookAt(plateAt);
        s.pig.droop(0.35);
        for (let j = 0; j < pile.length; j += 2) {
          const pair = pile.slice(j, j + 2);
          s.pig.chew(0.5);
          k.sfx("chomp", { vol: 0.6 });
          await tween(0.28, (x) => pair.forEach((c) => c.scale.setScalar(1 - x)));
          pair.forEach((c) => k.scene.remove(c));
          s.pig.flush(Math.min(1, 0.3 + j / pile.length));
          if (j % 4 === 0 && e.seat !== k.me) emitParticles("steam", k.headOf(e.seat).add(new THREE.Vector3(0, 0.25, 0)), 6, { size: 0.25, vy: 0.8 });
        }
        s.pig.droop(0);
        s.pig.shake(2.5);
        callout(e.seat, "🔥🔥🔥", { big: true });
        k.sfx("fire");
        const body = s.root.position.clone().setY(1.3);
        for (let j = 0; j < 10; j++) { emitParticles("fire", body, 12, { size: 0.55, vy: 1.6, life: 0.9, spread: 0.7, grow: 0.4 }); await wait(180); }
        emitParticles("smoke", body.clone().setY(1.6), 30, { size: 0.7, vy: 0.6, life: 2.6, spread: 0.8 });
        k.showBacon(s, true);
        S[e.seat].out = true; S[e.seat].hand = 0;
        await k.settle(0.3);
        await wait(700);
        return;
      }
      case "success": {
        const s = seats[e.seat];
        callout(e.seat, e.win ? "TRUFFLE FEAST!" : "All truffles!", { big: e.win });
        k.hooks.onTension?.(0);
        s.pig.hop();
        S[e.seat].plate = true;
        if (!e.win) {
          resetToHands(S);
          await k.settle(0.5, 0.02);
          k.sfx("plate");
          await k.settle(0.7);
          emitParticles("spark", at(e.seat, 1.42, 0, T + 0.15), 26, { size: 0.16, vy: 0.9, life: 1 });
        }
        return;
      }
      case "round": {
        resetToHands(S);
        setFocus(e.starter);
        k.hooks.onTension?.(0);
        await k.settle(0.6, 0.02);
        bubble(e.starter, "I start!", 1500);
        return;
      }
      case "over": {
        const w = seats[e.winner];
        setFocus(e.winner);
        resetToHands(S);
        S[e.winner].plate = true;
        await k.settle(0.5);
        const plateAt = at(e.winner, 1.42, 0, T + 0.03), pile = [];
        for (let j = 0; j < 40; j++) {
          const t = makeTruffle(), a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.24, h = (0.24 - r) * 0.7 + Math.random() * 0.05;
          t.position.set(plateAt.x + Math.cos(a) * r, T + 2 + j * 0.05, plateAt.z + Math.sin(a) * r);
          t.userData.y = T + 0.05 + h;
          t.rotation.set(Math.random() * 3, Math.random() * 3, 0);
          k.props.add(t); pile.push(t);
        }
        await tween(1.1, (x) => pile.forEach((t, j) => { const kk = Math.min(1, Math.max(0, x * 1.8 - j * 0.02)); t.position.y = k.lerp(T + 2 + j * 0.05, t.userData.y, k.easeOut(kk)); }));
        k.confetti(at(e.winner, 1.2, 0, T + 0.4));
        k.sfx("win");
        w.pig.lookAt(plateAt);
        w.pig.droop(0.3);
        pile.sort((a, b) => b.position.y - a.position.y);
        for (let j = 0; j < pile.length; j += 4) {
          w.pig.chew(0.9);
          k.sfx("chomp", { vol: 0.4 });
          const bite = pile.slice(j, j + 4);
          await tween(0.44, (x) => bite.forEach((t) => t.scale.setScalar(1 - x)));
          bite.forEach((t) => k.props.remove(t));
        }
        w.pig.droop(0);
        w.pig.hop();
        callout(e.winner, "Oink! I win!", { big: true, ms: 3000 });
        return;
      }
    }
  },
};

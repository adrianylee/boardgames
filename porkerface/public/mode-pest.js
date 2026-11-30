// Pest Poker on the table: the party cup, face-up rows of pests and the Royal penalty pile. Hands live in the pigs'
// hooves. Every pest has its own attack when it gets loose.
import * as THREE from "three";
import { makePest, claimName, PESTS } from "./pests.js";
import { LOOK } from "./pestcards.js";
import { pestIconUrl } from "./pesticons.js";

const KIND_ORDER = ["cockroach", "mosquito", "fly", "lice", "rat", "scorpion", "spider", "stinkbug"];
const FULL = 1.4, MINI = 0.27;
let P = { cards: new Map(), cup: null, cupPest: null, penalty: null, jiggle: 2 };

function makeCup() {
  const pts = [];
  for (let k = 0; k <= 10; k++) pts.push(new THREE.Vector2(0.2 + (0.15 - 0.2) * (k / 10), (k / 10) * 0.42));
  pts.push(new THREE.Vector2(0.0, 0.42));
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xd8202a, roughness: 0.35, metalness: 0.05, side: THREE.DoubleSide, transparent: true });
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 40), red));
  for (const y of [0.12, 0.2]) {
    const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.2 - 0.05 * (y / 0.42) + 0.004, 0.006, 6, 40), red);
    ridge.rotation.x = Math.PI / 2; ridge.position.y = y; g.add(ridge);
  }
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 8, 40), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, transparent: true }));
  lip.rotation.x = Math.PI / 2; lip.position.y = 0.006; g.add(lip);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData.mats = [red, lip.material];
  return g;
}

// The cup turns see-through, with the bug inside, for pigs who know what is under it.
function setKnown(card) {
  const cup = P.cup;
  if (!cup) return;
  const key = card ? card.id : null;
  if (P.cupPest && P.cupPest.key !== key) { cup.remove(P.cupPest.pest.root); P.cupPest = null; }
  if (card && !P.cupPest && card.k !== "blank") {
    const pest = makePest(card.k, card.royal);
    pest.root.scale.setScalar(MINI);
    pest.root.position.y = 0.005;
    pest.root.rotation.y = Math.random() * 6;
    pest.root.traverse((o) => { o.renderOrder = 1; });
    cup.add(pest.root);
    P.cupPest = { pest, key };
  }
  for (const m of cup.userData.mats) { m.opacity = card ? 0.32 : 1; m.depthWrite = !card; }
  cup.children[0].renderOrder = 3;
}
const knownCard = (k) => { const o = k.view?.game?.offer; return o?.card && o.seen?.includes(k.me) ? o.card : null; };

const cupRest = (k) => (k.model.cup ? k.at(k.model.cup.at, 1.0, 0, k.T) : k.at(k.model.turn ?? 0, 1.0, 0, k.T));
function victimPoint(k, v) {
  if (v === k.me) return k.camera.position.clone().add(k.camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(0.9)).add(new THREE.Vector3(0, -0.25, 0));
  return k.seats[v].pig.mouthWorld();
}

async function walkTo(k, pest, to, dur, wobble = 0) {
  const root = pest.root, p0 = root.position.clone();
  root.lookAt(to.x, root.position.y, to.z);
  pest.walking = true;
  const side = new THREE.Vector3().subVectors(to, p0).cross(new THREE.Vector3(0, 1, 0)).normalize();
  await k.tween(dur, (e) => {
    root.position.lerpVectors(p0, to, e);
    if (wobble) root.position.addScaledVector(side, Math.sin(e * Math.PI * 6) * wobble * (1 - e));
  }, (x) => x);
  pest.walking = false;
}

// Each pest gets loose its own way. `start` is where the cup was, `v` the pig who guessed wrong.
const ATTACKS = {
  async cockroach(k, pest, v) {
    k.sfx("skitter");
    await walkTo(k, pest, k.at(v, 1.75, 0, k.T), 0.7, 0.25);
    const head = victimPoint(k, v);
    pest.frenzy = 1;
    await k.tween(1.3, (e) => {
      const a = e * Math.PI * 6;
      pest.root.position.set(head.x + Math.cos(a) * 0.32, head.y + 0.15 + Math.abs(Math.sin(a * 2)) * 0.05, head.z + Math.sin(a) * 0.32);
      pest.root.rotation.y = -a;
    }, (x) => x);
    if (v !== k.me) k.seats[v].pig.shake(1.2);
  },
  async mosquito(k, pest, v) {
    k.sfx("buzz");
    const head = victimPoint(k, v), hover = head.clone().add(new THREE.Vector3(0, 0.7, 0));
    const p0 = pest.root.position.clone();
    await k.tween(0.8, (e) => { pest.root.position.lerpVectors(p0, hover, e); pest.root.position.y += Math.sin(e * 20) * 0.04; });
    pest.root.lookAt(head);
    for (let j = 0; j < 3; j++) {
      await k.tween(0.18, (e) => pest.root.position.lerpVectors(hover, head.clone().add(new THREE.Vector3(0, 0.1, 0)), Math.sin(e * Math.PI) * 0.85));
      k.sfx("sting", { vol: 0.6 });
    }
    if (v !== k.me) {
      const bump = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshStandardMaterial({ color: 0xff3030 }));
      k.seats[v].pig.head.add(bump);
      bump.position.set(0.08, 0.28, 0.12);
      setTimeout(() => k.seats[v].pig.head.remove(bump), 4000);
      k.seats[v].pig.hop();
    }
  },
  async fly(k, pest, v) {
    k.sfx("buzz");
    const head = victimPoint(k, v), p0 = pest.root.position.clone();
    await k.tween(0.5, (e) => pest.root.position.lerpVectors(p0, head.clone().add(new THREE.Vector3(0.4, 0.2, 0)), e));
    pest.frenzy = 1;
    await k.tween(1.4, (e) => {
      const a = e * Math.PI * 4;
      pest.root.position.set(head.x + Math.cos(a) * 0.45, head.y + 0.15 + Math.sin(a * 3) * 0.12, head.z + Math.sin(a) * 0.45);
      pest.root.lookAt(head);
    }, (x) => x);
    for (let j = 0; j < 3; j++) {
      const from = pest.root.position.clone();
      await k.tween(0.12, (e) => pest.root.position.lerpVectors(from, head, Math.sin(e * Math.PI) * 0.8));
      k.sfx("thud", { vol: 0.4 });
    }
    if (v !== k.me) k.seats[v].pig.shake(0.8);
  },
  async lice(k, pest, v) {
    const target = k.at(v, 1.8, 0, k.T), p0 = pest.root.position.clone(), crew = [pest];
    for (let j = 1; j <= 4; j++) {
      const from = p0.clone().lerp(target, (j - 1) / 4), to = p0.clone().lerp(target, j / 4);
      pest.root.lookAt(to.x, pest.root.position.y, to.z);
      await k.tween(0.25, (e) => { pest.root.position.lerpVectors(from, to, e); pest.root.position.y += Math.sin(e * Math.PI) * 0.35; });
      k.sfx("skitter", { vol: 0.4 });
    }
    for (let j = 0; j < 2; j++) {
      const twin = makePest("lice", false);
      twin.root.scale.setScalar(FULL * 0.6);
      twin.root.position.copy(target);
      k.scene.add(twin.root);
      k.live.add(twin);
      crew.push(twin);
    }
    const head = victimPoint(k, v);
    await k.tween(0.6, (e) => crew.forEach((c, j) => {
      const a = (j / crew.length) * Math.PI * 2;
      c.root.position.lerpVectors(target, head.clone().add(new THREE.Vector3(Math.cos(a) * 0.18, 0.22, Math.sin(a) * 0.18)), e);
      c.root.position.y += Math.sin(e * Math.PI) * 0.4;
      c.root.scale.setScalar(FULL * 0.6 * (1 - e * 0.5));
    }));
    if (v !== k.me) {
      const pig = k.seats[v].pig;
      pig.reach(1, new THREE.Euler(-2.8, 0, -0.6, "YXZ"));
      pig.shake(1.0);
      await k.wait(900);
      pig.reach(1, null);
    } else await k.wait(900);
    for (const c of crew.slice(1)) { k.scene.remove(c.root); k.live.delete(c); }
  },
  async rat(k, pest, v) {
    k.sfx("hiss");
    await walkTo(k, pest, k.at(v, 1.7, 0.1, k.T), 0.45);
    const head = victimPoint(k, v), ear = head.clone().add(new THREE.Vector3(0, 0.22, 0)), p0 = pest.root.position.clone();
    await k.tween(0.35, (e) => { pest.root.position.lerpVectors(p0, ear, e); pest.root.position.y += Math.sin(e * Math.PI) * 0.4; });
    pest.frenzy = 1;
    k.sfx("chomp");
    if (v !== k.me) { k.seats[v].pig.hop(); k.seats[v].pig.shake(0.9); }
    k.sfx("squeal");
    await k.tween(0.9, (e) => { pest.root.position.copy(ear).add(new THREE.Vector3(Math.sin(e * 30) * 0.05, 0, 0)); });
  },
  async scorpion(k, pest, v) {
    await walkTo(k, pest, k.at(v, 1.7, 0, k.T), 1.1);
    pest.frenzy = 0;
    k.sfx("hiss", { vol: 0.6 });
    await k.tween(0.5, (e) => { pest.root.rotation.x = -e * 0.5; });
    const p0 = pest.root.position.clone(), head = victimPoint(k, v);
    await k.tween(0.16, (e) => pest.root.position.lerpVectors(p0, head, e * 0.45));
    k.sfx("sting");
    if (v !== k.me) { k.seats[v].pig.hop(); k.seats[v].pig.flush(0.9); }
    k.emitParticles("spark", head, 10, { size: 0.12, vy: 0.5, color: "#c8ff6a" });
    await k.tween(0.3, (e) => { pest.root.position.lerpVectors(head, p0, e); pest.root.rotation.x = -0.5 * (1 - e); }, (x) => x);
  },
  async spider(k, pest, v) {
    const head = victimPoint(k, v), top = head.clone().setY(4), p0 = pest.root.position.clone();
    await k.tween(0.6, (e) => pest.root.position.lerpVectors(p0, p0.clone().setY(4), e));
    const thread = new THREE.Line(new THREE.BufferGeometry().setFromPoints([top, top]), new THREE.LineBasicMaterial({ color: 0xffffff }));
    k.scene.add(thread);
    pest.root.position.copy(top);
    pest.root.rotation.set(Math.PI, 0, 0);
    const low = head.clone().add(new THREE.Vector3(0, 0.55, 0));
    await k.tween(0.9, (e) => {
      pest.root.position.lerpVectors(top, low, k.easeOut(e));
      thread.geometry.setFromPoints([top, pest.root.position]);
    }, (x) => x);
    pest.frenzy = 1;
    await k.tween(1.0, (e) => {
      pest.root.position.copy(low).add(new THREE.Vector3(Math.sin(e * 12) * 0.12, -Math.sin(e * Math.PI) * 0.3, 0));
      thread.geometry.setFromPoints([top, pest.root.position]);
    }, (x) => x);
    if (v !== k.me) k.seats[v].pig.shake(1.0);
    k.sfx("chomp", { vol: 0.5 });
    k.scene.remove(thread);
    pest.root.rotation.set(0, 0, 0);
  },
  async stinkbug(k, pest, v) {
    await walkTo(k, pest, k.at(v, 1.65, 0, k.T), 0.9);
    const head = victimPoint(k, v), y0 = pest.root.rotation.y;
    await k.tween(0.4, (e) => { pest.root.rotation.y = y0 + e * Math.PI; });
    k.sfx("stink");
    for (let j = 0; j < 6; j++) { k.emitParticles("stink", pest.root.position.clone().add(new THREE.Vector3(0, 0.3, 0)).lerp(head, j / 6), 6, { size: 0.5, vy: 0.3, life: 1.6, spread: 0.5, grow: 1.5 }); await k.wait(120); }
    if (v !== k.me) { const pig = k.seats[v].pig; pig.droop(0.35); pig.shake(1.4); setTimeout(() => pig.droop(0), 1500); }
    await k.wait(600);
  },
  async joker(k, pest, v) {
    await walkTo(k, pest, k.at(v, 1.8, 0, k.T), 0.8);
    k.sfx("whoosh");
    await k.tween(0.6, (e) => pest.root.scale.setScalar(FULL * (1 + e * 1.5)));
    k.emitParticles("smoke", victimPoint(k, v), 30, { size: 0.8, vy: 0.4, life: 1.6, spread: 0.8, color: "#2a2038" });
    if (v !== k.me) k.seats[v].pig.shake(1.2);
    await k.wait(700);
    await k.tween(0.4, (e) => pest.root.scale.setScalar(FULL * (2.5 - e * 1.5)));
  },
};

async function attack(k, info, victim, startPos) {
  if (info.k === "blank") {
    k.emitParticles("dust", startPos.clone().setY(k.T + 0.1), 18, { size: 0.3, vy: 0.4, life: 1.2, spread: 0.3 });
    k.bubble(victim, "…there was nothing there!", 1800);
    await k.wait(900);
    return;
  }
  const pest = makePest(info.k, info.royal), root = pest.root;
  root.position.copy(startPos).setY(k.T);
  root.scale.setScalar(MINI);
  k.scene.add(root);
  k.live.add(pest);
  await k.wait(300);
  root.lookAt(k.at(victim, 1.8, 0, k.T));
  await k.tween(0.5, (e) => root.scale.setScalar(k.lerp(MINI, FULL, e)), k.easeOut);
  if (victim !== k.me) { k.seats[victim].pig.flush(0.5); }
  else k.hooks.onHit?.();
  k.bubble(victim, "OUCH!", 1400);
  await ATTACKS[info.k](k, pest, victim);
  pest.frenzy = 0;
  if (victim !== k.me) k.seats[victim].pig.flush(0);
  const p1 = root.position.clone(), rowPos = k.at(victim, 1.5, 0, k.T);
  await k.tween(0.45, (e) => { root.position.lerpVectors(p1, rowPos, e); root.scale.setScalar(k.lerp(root.scale.x, 0.05, e)); });
  k.scene.remove(root);
  k.live.delete(pest);
}

export default {
  modelFromView(v) {
    const g = v.game;
    return {
      royal: g.royal, kinds: g.royal ? KIND_ORDER.filter((x) => x !== "spider") : KIND_ORDER,
      rows: g.table.map((r) => r.map((c) => ({ ...c }))), deck: [...g.hands], penalty: { ...g.penalty },
      cup: g.offer ? { at: g.offer.to } : null, turn: g.turn ?? g.loser, loser: g.loser,
    };
  },
  build(k, v) {
    P = { cards: new Map(), cup: makeCup(), cupPest: null, penalty: null, jiggle: 2 };
    P.cup.traverse((o) => { o.userData.pick = { kind: "pile", seat: -1 }; });
    k.props.add(P.cup);
    if (v.game.royal) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.004, 0.24).translate(0, 0.002, 0), k.backMat("pest"));
      base.position.set(0, k.T, 0); base.rotation.y = 0.3;
      k.props.add(base);
      P.penalty = { base, top: null, key: null };
    }
    if (v.game.loser !== null && v.game.loser !== undefined) k.seats[v.game.loser].pig.pig.visible = false;
    setKnown(knownCard(k));
  },
  sync(k) { setKnown(knownCard(k)); },
  layout(k, targets) {
    const { T, at, seatAngle, quatFrom } = k, M = k.model, live = new Set();
    M.rows.forEach((row, i) => {
      const rows = {};
      for (const c of row) (rows[c.k] ??= []).push(c);
      const kinds = KIND_ORDER.filter((x) => M.kinds.includes(x));
      kinds.forEach((kind, slot) => (rows[kind] ?? []).forEach((c, depth) => {
        let m = P.cards.get(c.id);
        if (!m) { m = k.makeCard(c, "pest"); P.cards.set(c.id, m); k.props.add(m); m.position.copy(k.heldPos(i)); }
        m.userData.tip = { seat: i };
        live.add(c.id);
        targets.set(m, { pos: at(i, 1.5 - depth * 0.06, (slot - (kinds.length - 1) / 2) * 0.19, T + 0.003 + depth * 0.005), quat: quatFrom(false, seatAngle(i) + Math.PI) });
      }));
    });
    for (const [id, m] of P.cards) if (!live.has(id)) { k.props.remove(m); P.cards.delete(id); }
    if (P.cup) targets.set(P.cup, { pos: cupRest(k), quat: new THREE.Quaternion() });
    if (P.penalty) {
      P.penalty.base.visible = M.penalty.n > 1;
      P.penalty.base.scale.y = Math.max(1, M.penalty.n - 1);
      const info = M.penalty.top, key = info ? info.k + (info.royal ? "*" : "") : "";
      if (P.penalty.key !== key) {
        P.penalty.key = key;
        if (P.penalty.top) k.props.remove(P.penalty.top);
        P.penalty.top = info ? k.makeCard(info, "pest") : null;
        if (P.penalty.top) { P.penalty.top.position.set(0, T + 0.004 + Math.max(0, M.penalty.n - 1) * 0.004, 0); P.penalty.top.rotation.y = 0.3; k.props.add(P.penalty.top); }
      }
    }
  },
  // Hovering a pig's face-up row: who it is and what they have, the pest closest to four first.
  tip(k, { seat }) {
    const row = k.model?.rows?.[seat];
    if (!row?.length) return null;
    const count = {}, per = {};
    for (const c of row) {
      const key = c.k + (c.royal ? "*" : "");
      count[key] = (count[key] ?? 0) + 1;
      per[c.k] = (per[c.k] ?? 0) + 1;
    }
    const kindOf = (key) => key.replace("*", "");
    const keys = Object.keys(count).sort((a, b) => per[kindOf(b)] - per[kindOf(a)] || count[b] - count[a]);
    const name = (k.view?.players?.[seat]?.name ?? "Pig").replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
    const lines = keys.map((key) => {
      const kind = kindOf(key);
      return `<li class="${per[kind] >= 3 ? "danger" : ""}"><img src="${pestIconUrl(kind, LOOK[kind]?.icon ?? "#ccc", 48)}" alt=""><b>${count[key]}×</b> ${key.endsWith("*") ? "Royal " : ""}${PESTS[kind]?.name ?? kind}</li>`;
    });
    return `<h4>${name}</h4><ul>${lines.join("")}</ul><small>${row.length} face up · four of one pest loses</small>`;
  },
  held(k, i) { return { n: k.model.loser === i ? 0 : k.model.deck[i], kind: "card", mat: k.backMat("pest") }; },
  myItems(k, v) {
    const order = (c) => (KIND_ORDER.indexOf(c.k) + 1 || 99) * 2 + (c.royal ? 1 : 0);
    return [...v.game.myHand].sort((a, b) => order(a) - order(b)).map((c) => ({ key: c.id, kind: "card", face: k.cardFace(c).mat, back: k.backMat("pest") }));
  },
  frame(k, dt, t, idle) {
    if (P.cupPest) P.cupPest.pest.update(dt);
    if (!P.cup || !k.model?.cup || !idle) return;
    P.jiggle -= dt;
    if (P.jiggle > 0) return;
    // The party cup shuffles now and then: there is something alive under it.
    P.jiggle = 1.6 + Math.random() * 3.2;
    const base = cupRest(k), dx = (Math.random() - 0.5) * 0.08, dz = (Math.random() - 0.5) * 0.08, cup = P.cup;
    k.sfx("cup", { vol: 0.25 });
    k.tween(0.5, (e) => {
      const w = Math.sin(e * Math.PI);
      cup.position.set(base.x + dx * w, k.T + Math.abs(Math.sin(e * Math.PI * 3)) * 0.035 * (1 - e), base.z + dz * w);
      cup.rotation.set(Math.sin(e * Math.PI * 4) * 0.06 * (1 - e), 0, Math.cos(e * Math.PI * 4) * 0.05 * (1 - e));
    }, (x) => x);
  },

  async play(k, e) {
    const M = k.model, { T, at, seats, tween, wait, bubble, callout, setFocus } = k, cup = P.cup;
    switch (e.t) {
      case "offer": {
        const s = seats[e.from];
        s.pig.reach(1, new THREE.Euler(-1.5, 0, 0.1, "YXZ"));
        M.deck[e.from]--;
        M.cup = { at: e.from };
        await k.settle(0.35);
        // No card slides across: the cup comes down on the spot, and for the pig who knows, the mini pest is already inside.
        const p1 = at(e.from, 1.0, 0, T), c0 = cup.position.clone(), up = p1.clone().setY(T + 0.45);
        k.sfx("cardSlide");
        await tween(0.3, (t) => cup.position.lerpVectors(c0, up, t));
        if (e.from === k.me) setKnown(knownCard(k));
        await tween(0.25, (t) => cup.position.lerpVectors(up, p1, t), k.easeOut);
        k.sfx("cup");
        s.pig.reach(1, null);
        M.cup = { at: e.to };
        callout(e.from, `It's a ${claimName(e.claim)}!`);
        s.pig.lookAt(k.headOf(e.to));
        setFocus(e.to, e.from);
        await k.settle(0.85);
        return;
      }
      case "peek": {
        const s = seats[e.seat], mine = e.seat === k.me;
        bubble(e.seat, "Let me peek…", 1500);
        if (mine) setKnown(knownCard(k));
        s.pig.droop(0.25);
        s.pig.reach(1, new THREE.Euler(-1.6, 0, 0.1, "YXZ"));
        // You tip the cup right back toward yourself so you can see the pest; others only see the cup tilt.
        const q0 = cup.quaternion.clone(), tilt = new THREE.Quaternion().setFromAxisAngle(k.sideOf(e.seat), mine ? -1.15 : -0.6);
        const p0 = cup.position.clone();
        k.sfx("cupLift");
        await tween(0.35, (t) => { cup.quaternion.slerpQuaternions(q0, tilt, t); cup.position.copy(p0).add(k.dirOf(e.seat).multiplyScalar(0.14 * t)).setY(T + 0.1 * t); });
        await wait(mine ? 1300 : 800);
        await tween(0.3, (t) => { cup.quaternion.slerpQuaternions(tilt, q0, t); cup.position.copy(p0).add(k.dirOf(e.seat).multiplyScalar(0.14 * (1 - t))).setY(T + 0.1 * (1 - t)); });
        s.pig.droop(0); s.pig.reach(1, null);
        return;
      }
      case "pass": {
        M.cup = { at: e.to };
        callout(e.from, `It's a ${claimName(e.claim)}!`);
        seats[e.from].pig.lookAt(k.headOf(e.to));
        setFocus(e.to, e.from);
        k.sfx("cardSlide", { vol: 0.6 });
        await k.settle(0.85);
        return;
      }
      case "call": {
        const caller = seats[e.seat];
        callout(e.seat, e.says ? `IT IS A ${claimName(e.claim).toUpperCase()}!` : `IT'S NOT A ${claimName(e.claim).toUpperCase()}!`, { big: true });
        k.hooks.onTension?.(1);
        await wait(1000);
        setKnown(null);
        const p0 = cup.position.clone(), p1 = p0.clone().setY(T + 0.9);
        caller.pig.reach(1, new THREE.Euler(-1.7, 0, 0.1, "YXZ"));
        k.sfx("cupLift");
        await tween(0.45, (t) => { cup.position.lerpVectors(p0, p1, t); cup.rotation.x = t * Math.PI * 0.9; }, k.easeOut);
        caller.pig.reach(1, null);
        k.sfx("reveal");
        bubble(e.seat, e.correct ? "Called it!" : "Oh no…", 1800);
        if (e.correct) caller.pig.hop(); else caller.pig.shake(0.8);
        await attack(k, e.card, e.to, p0);
        k.hooks.onTension?.(0);
        cup.rotation.x = 0;
        if (e.card.sp) M.deck[e.to]++;
        else { M.rows[e.to].push(e.card); const m = k.makeCard(e.card, "pest"); m.position.copy(at(e.to, 1.5, 0, T + 0.01)); P.cards.set(e.card.id, m); k.props.add(m); }
        M.cup = null; M.turn = e.to;
        cup.position.copy(at(e.to, 1.0, 0, T + 0.8));
        await k.settle(0.5);
        k.sfx("cup", { vol: 0.5 });
        setFocus(e.to);
        return;
      }
      case "penalty": {
        bubble(e.seat, "A royal! Penalty card…", 1800);
        const card = k.makeCard(e.card, "pest"), p0 = new THREE.Vector3(0, T + 0.02, 0);
        k.props.add(card);
        card.position.copy(p0);
        M.penalty.n--; M.penalty.top = e.top;
        const p1 = at(e.seat, 1.5, 0, T + 0.01);
        k.sfx("cardFlip");
        await tween(0.7, (t) => { card.position.lerpVectors(p0, p1, t); card.position.y += Math.sin(t * Math.PI) * 0.4; card.rotation.y = k.lerp(0.3, k.seatAngle(e.seat) + Math.PI, t); });
        k.props.remove(card);
        if (e.card.sp) M.deck[e.seat]++;
        else M.rows[e.seat].push(e.card);
        await k.settle(0.35);
        return;
      }
      case "special":
        callout(e.seat, e.sp === "joker" ? "The Shadow Joker!" : "Nothing at all!");
        return;
      case "placed": {
        const src = k.heldPos(e.seat);
        M.deck[e.seat] -= e.cards.length;
        M.rows[e.seat].push(...e.cards);
        M.turn = e.seat;
        for (const c of e.cards) { const m = k.makeCard(c, "pest"); m.position.copy(src); P.cards.set(c.id, m); k.props.add(m); }
        k.sfx("cardDeal");
        await k.settle(0.7, 0.15);
        return;
      }
      case "over": {
        const loser = e.loser, s = seats[loser], home = s.root.position.clone();
        setFocus(loser);
        if (P.cup) P.cup.visible = false;
        // The loser watches it happen to their own pig, from across the table.
        if (loser === k.me) k.cinematic(at(loser, -1.2, 0, 2.6), home.clone().setY(1.5));
        callout(loser, e.reason === "set" ? "TOO MANY PESTS!" : "OUT OF CARDS!", { big: true });
        await wait(800);
        // The loser flings their pest cards, which scatter all over the room.
        s.pig.reach(0, new THREE.Euler(-2.9, 0, 0.4, "YXZ"));
        s.pig.reach(1, new THREE.Euler(-2.9, 0, -0.4, "YXZ"));
        s.pig.hop();
        const mine = new Set(M.rows[loser].map((c) => c.id)), flights = [];
        for (const [id, m] of P.cards) {
          if (!mine.has(id)) continue;
          const a = Math.random() * Math.PI * 2, wall = Math.random() < 0.3, r = wall ? 7.7 : 3.8 + Math.random() * 3.4;
          const to = new THREE.Vector3(Math.cos(a) * r, wall ? 0.8 + Math.random() * 2.2 : 0.02, Math.sin(a) * r);
          flights.push({ m, from: m.position.clone(), to, q0: m.quaternion.clone(), spin: new THREE.Vector3(Math.random() * 14, Math.random() * 14, Math.random() * 14), wall, a });
        }
        k.sfx("whoosh");
        await tween(1.2, (t) => flights.forEach((f) => {
          f.m.position.lerpVectors(f.from, f.to, t);
          f.m.position.y += Math.sin(t * Math.PI) * 2.2;
          f.m.rotation.set(f.spin.x * t, f.spin.y * t, f.spin.z * t);
        }), (x) => x);
        for (const f of flights) if (f.wall) f.m.rotation.set(Math.PI / 2, 0, -f.a - Math.PI / 2);
        s.pig.reach(0, null); s.pig.reach(1, null);
        await wait(500);
        // Every pest card in the room comes alive at once.
        const swarm = [];
        for (const [id, m] of P.cards) {
          const info = M.rows.flat().find((c) => c.id === id);
          if (!info) continue;
          const pest = makePest(info.k, info.royal);
          pest.root.position.copy(m.position);
          pest.root.scale.setScalar(0.05);
          k.scene.add(pest.root);
          k.live.add(pest);
          pest.frenzy = 1;
          k.emitParticles("dust", m.position.clone().add(new THREE.Vector3(0, 0.1, 0)), 4, { size: 0.3, vy: 0.4 });
          k.props.remove(m);
          swarm.push({ pest, from: m.position.clone(), phase: Math.random() * Math.PI * 2, h: Math.random() });
        }
        P.cards.clear();
        k.sfx("skitter");
        await tween(0.5, (t) => swarm.forEach((w) => w.pest.root.scale.setScalar(k.lerp(0.05, 0.55, t))));
        // They whip up into a tornado around the loser.
        k.sfx("buzz");
        s.pig.shake(4);
        s.pig.flush(0.8);
        bubble(loser, "AAAAH!", 2400);
        let bones = null;
        const spin = (t, pull) => swarm.forEach((w) => {
          const h = w.h * 2.8, ang = w.phase + t * 9 * (1 + w.h * 0.6), r = 0.35 + w.h * 0.75;
          const spot = new THREE.Vector3(home.x + Math.cos(ang) * r, 0.3 + h + Math.sin(t * 7 + w.phase) * 0.08, home.z + Math.sin(ang) * r);
          w.pest.root.position.lerpVectors(w.from, spot, pull);
          w.pest.root.rotation.y = -ang;
        });
        await tween(0.9, (t) => spin(t * 0.9, k.easeIO(t)), (x) => x);
        await tween(2.6, (t) => {
          spin(0.9 + t * 2.6, 1);
          if (Math.random() < 0.35) k.emitParticles("smoke", home.clone().setY(0.4 + Math.random() * 2.5), 1, { size: 0.6, vy: 0.6, vx: 2.5, life: 0.9, spread: 1.2 });
          if (!bones && t > 0.55) { bones = k.showSkeleton(s); k.sfx("squeal"); }
        }, (x) => x);
        k.sfx("lose");
        // The tornado blows apart and the pests scatter away.
        await tween(0.8, (t) => swarm.forEach((w) => {
          const away = w.pest.root.position.clone().sub(home).setY(0).normalize();
          w.pest.root.position.addScaledVector(away, 0.12);
          w.pest.root.scale.setScalar(0.55 * (1 - t));
        }), (x) => x);
        for (const w of swarm) { k.scene.remove(w.pest.root); k.live.delete(w.pest); }
        await wait(1400);
        await tween(1.8, (t) => bones.userData.mats.forEach((m) => { m.opacity = 1 - t; }));
        bones.visible = false;
        return;
      }
    }
  },
};

// Hogshit on the table: one face-down stack in the middle, and whatever a call flips over. Everything else is held.
import * as THREE from "three";

const NAMES = ["Joker", "Ace", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Jack", "Queen", "King"];
export const rankName = (r, n = 1) => (n === 1 ? NAMES[r] : r === 6 ? "Sixes" : NAMES[r] + "s");
const MAX_SHOWN = 80;
let P = { pile: [], shown: [] };
const jitter = (j) => { const a = Math.sin(j * 12.9898) * 43758.5453; return a - Math.floor(a); };

function pileSpot(k, j) {
  return { pos: new THREE.Vector3((jitter(j) - 0.5) * 0.1, k.T + 0.003 + j * 0.0034, (jitter(j + 7) - 0.5) * 0.1), quat: k.quatFrom(true, (jitter(j + 3) - 0.5) * 1.2) };
}
function ensurePile(k, count) {
  while (P.pile.length < Math.min(count, MAX_SHOWN)) {
    const m = k.makeCard(null, "pig");
    m.visible = false;
    k.props.add(m);
    P.pile.push(m);
  }
}
function clearShown(k) { for (const m of P.shown) k.props.remove(m); P.shown = []; }

export default {
  modelFromView(v) {
    const g = v.game;
    return { hands: [...g.hands], pile: g.pile, finished: [...g.finished], loser: g.loser };
  },
  build(k) {
    P = { pile: [], shown: [] };
    ensurePile(k, k.model.pile);
    for (const i of k.model.finished) k.seats[i]?.pig.setHeld(0, "card");
  },
  layout(k, targets) {
    ensurePile(k, k.model.pile);
    P.pile.forEach((m, j) => {
      if (j < Math.min(k.model.pile, MAX_SHOWN)) { const s = pileSpot(k, j); targets.set(m, { ...s, show: true }); }
      else m.visible = false;
    });
  },
  held(k, i) { return { n: k.model.hands[i], kind: "card", mat: k.backMat("pig") }; },
  myItems(k, v) { return v.game.myHand.map((c) => ({ key: c.id, kind: "card", face: k.cardFace(c).mat, back: k.backMat("pig") })); },
  spectating(k) { return k.model?.finished.includes(k.me); },

  async play(k, e) {
    const M = k.model, { T, seats, tween, wait, bubble, callout, setFocus } = k;
    switch (e.t) {
      case "hsplay": {
        setFocus(e.seat);
        clearShown(k);
        const src = k.heldPos(e.seat), s = seats[e.seat];
        callout(e.seat, `${e.n === 1 ? "One" : e.n} ${rankName(e.claim, e.n)}!`, { ms: 2200 });
        if (e.seat !== k.me) s.pig.reach(1, new THREE.Euler(-1.45, 0, 0.1, "YXZ"));
        const first = M.pile;
        M.hands[e.seat] -= e.n;
        M.pile += e.n;
        ensurePile(k, M.pile);
        for (let j = first; j < Math.min(M.pile, MAX_SHOWN); j++) { P.pile[j].position.copy(src); P.pile[j].visible = true; }
        k.sfx("cardSlide");
        await k.settle(0.55, 0.06);
        s.pig.reach(1, null);
        return;
      }
      case "hspass": bubble(e.seat, "Pass", 1500); seats[e.seat].pig.shake(0.5); await wait(350); return;
      case "lastcards": callout(e.seat, "LAST CARDS!", { ms: 2000 }); k.hooks.onTension?.(0.7); return;
      case "hogshit": {
        k.hooks.onTension?.(1);
        setFocus(e.target, e.by);
        callout(e.by, "HOGSHIT!", { big: true, ms: 2600 });
        const caller = seats[e.by];
        if (e.by !== k.me) { caller.pig.lookAt(k.headOf(e.target)); }
        await wait(650);
        // The caller reaches over and flips the last play face up for everyone.
        if (e.by !== k.me) caller.pig.reach(1, new THREE.Euler(-1.75, 0, 0.1, "YXZ"));
        const top = Math.min(M.pile, MAX_SHOWN), from = P.pile.slice(Math.max(0, top - e.cards.length), top);
        const side = k.sideOf(e.by), center = new THREE.Vector3(0, T + 0.06, 0).add(k.dirOf(e.by).multiplyScalar(0.35));
        clearShown(k);
        e.cards.forEach((c, j) => {
          const m = k.makeCard(c, "pig");
          m.position.copy(from[j]?.position ?? center);
          m.quaternion.copy(from[j]?.quaternion ?? new THREE.Quaternion());
          k.props.add(m);
          P.shown.push(m);
          if (from[j]) from[j].visible = false;
        });
        k.sfx("cardFlip");
        const spread = (j) => center.clone().add(side.clone().multiplyScalar((j - (e.cards.length - 1) / 2) * 0.2));
        const faceUp = k.quatFrom(false, k.seatAngle(e.by) + Math.PI);
        await Promise.all(P.shown.map((m, j) => {
          const p0 = m.position.clone(), q0 = m.quaternion.clone(), to = spread(j);
          return tween(0.55, (t) => { m.position.lerpVectors(p0, to, t); m.position.y += Math.sin(t * Math.PI) * 0.3; m.quaternion.slerpQuaternions(q0, faceUp, t); });
        }));
        caller.pig.reach(1, null);
        k.sfx("reveal");
        await wait(500);
        if (e.truthful) { callout(e.target, "HONEST HOG!", { big: true }); bubble(e.by, "Oh no…", 1600); caller.pig.shake(0.8); }
        else { callout(e.target, "BUSTED!", { big: true }); bubble(e.by, "Called it!", 1600); caller.pig.hop(); }
        await wait(1300);
        // Whoever was wrong takes the whole stack into their hooves.
        const dest = k.heldPos(e.taker);
        k.sfx("shuffle");
        const flying = [...P.pile.filter((m) => m.visible), ...P.shown];
        await Promise.all(flying.map((m, j) => wait(j * 12).then(() => {
          const p0 = m.position.clone();
          return tween(0.5, (t) => { m.position.lerpVectors(p0, dest, t); m.position.y += Math.sin(t * Math.PI) * 0.4; m.scale.setScalar(1 - t * 0.4); });
        })));
        for (const m of flying) { m.visible = false; m.scale.setScalar(1); }
        clearShown(k);
        M.hands[e.taker] += e.n;
        M.pile = 0;
        if (e.taker !== k.me) { seats[e.taker].pig.flush(0.6); seats[e.taker].pig.droop(0.3); setTimeout(() => { seats[e.taker]?.pig.flush(0); seats[e.taker]?.pig.droop(0); }, 1500); }
        k.hooks.onTension?.(0);
        await k.settle(0.3);
        return;
      }
      case "binned": {
        bubble(e.seat, "Into the trough!", 1600);
        const away = k.dirOf(e.seat).multiplyScalar(-6).setY(T + 1.5);
        k.sfx("whoosh");
        const flying = P.pile.filter((m) => m.visible);
        await Promise.all(flying.map((m, j) => wait(j * 8).then(() => {
          const p0 = m.position.clone();
          return tween(0.7, (t) => { m.position.lerpVectors(p0, away, t); m.rotation.z += 0.2; });
        })));
        for (const m of flying) m.visible = false;
        M.pile = 0;
        await k.settle(0.2);
        return;
      }
      case "finished": {
        M.finished.push(e.seat);
        M.hands[e.seat] = 0;
        callout(e.seat, e.place === 1 ? "I'M OUT! 🏆" : "I'M OUT!", { big: true, ms: 2800 });
        k.confetti((e.seat === k.me ? k.at(k.me, 1.9) : seats[e.seat].root.position.clone()).setY(T + 0.8), 50);
        k.sfx("win");
        k.hooks.onTension?.(0);
        await k.settle(0.3);
        await wait(800);
        return;
      }
      case "voted": if (!e.go) k.sfx("vote"); return;
      case "over": {
        if (e.loser === null || e.loser === undefined) return;
        callout(e.loser, "HOGSHIT…", { big: true, ms: 3000 });
        seats[e.loser].pig.droop(0.4);
        k.sfx("lose");
        k.confetti(new THREE.Vector3(0, T + 0.5, 0), 70);
        await wait(1200);
        return;
      }
    }
  },
};

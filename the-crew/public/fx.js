import { $, reducedMotion } from "./util.js";
import { play } from "./sound.js";
import { app, rerender, announce, nameOf } from "./shell.js";
import { cardName } from "./art.js";

const HOLD_MS = 1300;

export function startSea() {
  const box = $(".sea .bubbles");
  if (reducedMotion()) return;
  const spawn = () => {
    if (document.hidden || box.childElementCount > 26) return;
    const b = document.createElement("i");
    const size = 4 + Math.random() * 14;
    b.style.cssText = `left:${Math.random() * 100}%;width:${size}px;height:${size}px;animation-duration:${9 + Math.random() * 12}s;--sway:${(Math.random() * 60 - 30).toFixed(0)}px`;
    box.append(b);
    b.addEventListener("animationend", () => b.remove());
  };
  for (let i = 0; i < 8; i++) setTimeout(spawn, i * 400);
  setInterval(spawn, 900);
}

// Runs before render: a finished trick is held in the centre for a moment so everyone sees
// the winning card, even though the server has already cleared it.
export function beforeRender(events, S) {
  const g = S.game;
  const trick = events.findLast((e) => e.type === "trick");
  if (trick && g?.lastTrick) {
    app.ui.hold = { plays: g.lastTrick.plays, winner: g.lastTrick.winner, id: trick.id };
    clearTimeout(beforeRender.t);
    beforeRender.t = setTimeout(() => sweep(trick.id), HOLD_MS);
  } else if (events.some((e) => e.type === "play") && app.ui.hold) {
    app.ui.hold = null;
  }
  if (events.some((e) => ["mission", "deal", "reshuffle"].includes(e.type))) { app.ui.hold = null; app.ui.sel = null; app.ui.commPick = false; }
}

function sweep(id) {
  const hold = app.ui.hold;
  if (!hold || hold.id !== id) return;
  const target = document.querySelector(`[data-seat="${hold.winner}"]`);
  const cards = [...document.querySelectorAll(".trick-area.held .tslot")];
  const done = () => { if (app.ui.hold?.id === id) { app.ui.hold = null; rerender(); } };
  if (!target || !cards.length || reducedMotion()) return done();
  const t = target.getBoundingClientRect();
  let left = cards.length;
  cards.forEach((el, k) => {
    const r = el.getBoundingClientRect();
    const dx = t.left + t.width / 2 - (r.left + r.width / 2), dy = t.top + t.height / 2 - (r.top + r.height / 2);
    el.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(.25) rotate(${k * 14 - 20}deg)`, opacity: 0 }],
      { duration: 520, delay: k * 50, easing: "cubic-bezier(.5,0,.75,.4)", fill: "forwards" }).finished.then(() => { if (!--left) done(); }, done);
  });
  target.animate([{ boxShadow: "0 0 0 0 var(--glow)" }, { boxShadow: "0 0 0 10px transparent" }], { duration: 700, delay: 420 });
}

// Runs after render, once per new log entry. Old entries are never replayed on load.
export function afterRender(events, S, prev) {
  const g = S.game, motion = !reducedMotion();
  for (const e of events) {
    switch (e.type) {
      case "play": {
        play(e.card[0] === "s" ? "sub" : "swish");
        if (!motion) break;
        const slot = document.querySelector(`.trick-area [data-card="${e.card}"]`);
        const from = e.p === S.you ? app.ui.handRects[e.card] : document.querySelector(`[data-seat="${e.p}"]`)?.getBoundingClientRect();
        if (slot && from) {
          const r = slot.getBoundingClientRect();
          const dx = from.left + from.width / 2 - (r.left + r.width / 2), dy = from.top + from.height / 2 - (r.top + r.height / 2);
          slot.animate([{ transform: `translate(${dx}px,${dy}px) scale(.6) rotate(-8deg)`, opacity: 0.4 }, { transform: "none", opacity: 1 }], { duration: 430, easing: "cubic-bezier(.2,.8,.25,1)" });
        }
        if (e.card[0] === "s" && slot) slot.animate([{ filter: "brightness(2.2) drop-shadow(0 0 18px #9ff)" }, { filter: "none" }], { duration: 800, delay: 300 });
        if (e.card[0] === "s") flash();
        delete app.ui.handRects[e.card];
        break;
      }
      case "trick":
        setTimeout(() => play("trick"), 250);
        announce(`${e.winner === S.you ? "You win" : `${nameOf(e.winner)} wins`} trick ${e.idx + 1}.`);
        break;
      case "comm": {
        play("ping", e.pos);
        announce(`${nameOf(e.p)} communicates the ${cardName(e.card)}${e.pos ? `, ${e.pos === "only" ? "only card" : e.pos === "top" ? "highest" : "lowest"}` : ""}.`);
        if (!motion) break;
        const seat = document.querySelector(`[data-seat="${e.p}"]`);
        if (seat) ripple(seat);
        const tok = document.querySelector(`[data-comm="${e.p}-${e.card}"] .tok`);
        tok?.animate([{ transform: "translateY(-46px) scale(1.8)", opacity: 0 }, { transform: "translateY(4px) scale(.9)", opacity: 1, offset: 0.7 }, { transform: "none" }], { duration: 650, easing: "cubic-bezier(.3,.7,.3,1.3)" });
        break;
      }
      case "task": {
        play(e.status === "done" ? "chime" : "thump");
        const el = document.querySelector(`.task[data-task="${e.task}"] .stamp`);
        if (el && motion) el.animate([{ transform: "scale(2.6) rotate(-24deg)", opacity: 0 }, { transform: "scale(.9) rotate(-12deg)", opacity: 1, offset: 0.7 }, { transform: "rotate(-12deg)" }], { duration: 480, easing: "cubic-bezier(.3,.6,.3,1.4)" });
        break;
      }
      case "success":
        play("fanfare");
        announce(`Mission ${e.n} complete.`);
        if (motion) { burst(); celebrate({ seed: e.id }); }
        break;
      case "fail":
        setTimeout(() => play("dive"), 200);
        announce(`Mission failed. ${e.reason}`);
        if (motion) failFx();
        break;
      case "deal": case "redeal": case "reshuffle": play("deal"); break;
      case "mission": play("bubble"); break;
      case "distress": if (e.dir !== "none") play("buoy"); break;
      case "passed": play("swish"); break;
      case "go": play("ping", "only"); break;
      case "pick": case "volunteer": case "predict": case "pass": case "replace": play("task"); break;
    }
  }
  if (prev && g && S.waitingOn && !prev.waitingOn) announce("Your move.");
}

function ripple(seat) {
  for (let k = 0; k < 3; k++) {
    const r = document.createElement("span");
    r.className = "ripple";
    seat.append(r);
    r.animate([{ transform: "translate(-50%,-50%) scale(.2)", opacity: 0.9 }, { transform: "translate(-50%,-50%) scale(2.6)", opacity: 0 }], { duration: 1400, delay: k * 260, easing: "ease-out" })
      .finished.then(() => r.remove(), () => r.remove());
  }
}

function flash() {
  const f = document.createElement("div");
  f.className = "sub-flash";
  document.body.append(f);
  f.animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 650, easing: "ease-out" }).finished.then(() => f.remove());
}

function failFx() {
  $(".flood").animate([{ opacity: 0 }, { opacity: 0.75, offset: 0.25 }, { opacity: 0.35, offset: 0.55 }, { opacity: 0.6, offset: 0.7 }, { opacity: 0 }], { duration: 1800, easing: "ease-in-out" });
  $("#table").animate([0, -9, 8, -6, 5, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 520 });
}

function burst() {
  const layer = document.createElement("div");
  layer.className = "burst";
  document.body.append(layer);
  for (let i = 0; i < 40; i++) {
    const b = document.createElement("i");
    const size = 6 + Math.random() * 22;
    b.style.cssText = `left:${10 + Math.random() * 80}%;width:${size}px;height:${size}px`;
    layer.append(b);
    b.animate([{ transform: "translateY(0) scale(.4)", opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: `translate(${Math.random() * 80 - 40}px,-${60 + Math.random() * 50}vh) scale(1)`, opacity: 0 }],
      { duration: 1600 + Math.random() * 1600, delay: Math.random() * 500, easing: "cubic-bezier(.3,.1,.5,1)", fill: "both" });
  }
  setTimeout(() => layer.remove(), 4000);
}

// The shared celebrate() effect from the confetti-celebrate skill, tinted with the suit colours.
// Sound comes from the synthesized fanfare instead of an audio clip.
export function celebrate({ seed = 0, ribbons = true, colors = ["#ffd35c", "#ff7ac8", "#6ee39a", "#59b8ff"] } = {}) {
  if (reducedMotion()) return;
  const width = innerWidth, height = innerHeight;
  const layer = document.createElement("div");
  layer.className = "celebrate-layer";
  layer.setAttribute("aria-hidden", "true");
  document.body.append(layer);
  for (let i = 0; i < 48; i += 1) {
    const flake = document.createElement("i");
    const leavesEarly = i % 4 === 0, direction = i % 8 === 0 ? -1 : 1;
    const origin = leavesEarly ? width * (direction < 0 ? 0.1 : 0.9) : Math.random() * width;
    const drift = leavesEarly ? direction * width * 0.26 : (Math.random() - 0.5) * width * 0.14;
    const sway = 16 + Math.random() * 27, phase = Math.random() * Math.PI * 2, spin = (Math.random() - 0.5) * 980;
    flake.style.background = colors[(i + seed) % colors.length];
    layer.append(flake);
    const frames = Array.from({ length: 21 }, (_, f) => {
      const p = f / 20;
      const x = origin + drift * p + sway * Math.sin(p * Math.PI * 7 + phase);
      const y = height * (leavesEarly ? 0.77 : 1.07) * p;
      return { transform: `translate(${x}px,${y}px) rotate(${p * spin}deg)`, opacity: p === 1 ? 0 : 1 };
    });
    flake.animate(frames, { duration: leavesEarly ? 1750 + Math.random() * 450 : 2900 + Math.random() * 1000, delay: (i % 13) * 21, fill: "both" })
      .finished.then(() => flake.remove(), () => flake.remove());
  }
  if (ribbons) {
    const canvas = document.createElement("canvas");
    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = width * scale; canvas.height = height * scale;
    const ink = canvas.getContext("2d");
    if (ink) {
      ink.scale(scale, scale); ink.lineCap = "round"; ink.lineJoin = "round";
      layer.append(canvas);
      const list = Array.from({ length: 14 }, (_, i) => {
        const left = (i + seed) % 2 === 0;
        return { x: left ? -8 : width + 8, y: height * (0.48 + Math.random() * 0.3), vx: (left ? 1 : -1) * Math.min(width, 950) * (0.36 + Math.random() * 0.45),
          vy: -height * (0.46 + Math.random() * 0.47), phase: Math.random() * Math.PI * 2, thickness: 2 + Math.random() * 3, points: [] };
      });
      const start = performance.now();
      let previous = start;
      const frame = (now) => {
        const age = (now - start) / 1000;
        if (!layer.isConnected || age >= 4) return;
        const dt = Math.min((now - previous) / 1000, 0.05);
        previous = now;
        ink.clearRect(0, 0, width, height);
        ink.globalAlpha = Math.min(1, (4 - age) * 2);
        list.forEach((r, i) => {
          const time = age - i * 0.026;
          if (time < 0) return;
          r.vx += (Math.sin(time * 7 + r.phase) * 235 - r.vx * 0.7) * dt;
          r.vy += (height * 0.64 - r.vy * 0.36) * dt;
          r.x += r.vx * dt; r.y += r.vy * dt;
          r.points.unshift({ x: r.x, y: r.y, time: age });
          while (r.points.at(-1)?.time < age - 0.36) r.points.pop();
          ink.strokeStyle = colors[i % colors.length];
          ink.lineWidth = r.thickness;
          ink.beginPath();
          r.points.forEach((pt, j) => {
            const curl = Math.sin(time * 9 - j * 0.5 + r.phase) * Math.min(j * 1.3, 13);
            if (j === 0) ink.moveTo(pt.x, pt.y); else ink.lineTo(pt.x + curl, pt.y + curl * 0.4);
          });
          ink.stroke();
        });
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }
  }
  setTimeout(() => layer.remove(), 4250);
}

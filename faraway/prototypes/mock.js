// Shared mock for the three Faraway table prototypes: a 3-player game in round 6, with Beyond the Veil on.
// Scoring numbers come from the real engine, so the night-by-night reveal shows true fame.
import { CARDS } from "../public/cards.js";
import { score, count, units } from "../src/engine.js";

const IMG = "../public/cards/";
const $ = (q, r = document) => r.querySelector(q);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const ICON = {
  stone: '<svg viewBox="0 0 24 24"><path d="M9 3h6l2 5-1 13H8L7 8z" fill="#3b8fb8" stroke="#1d3d55" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="10" r="2.2" fill="#e9f6ff"/></svg>',
  chimera: '<svg viewBox="0 0 24 24"><path d="M4 3c1 5 3 7 6 8l2 9 2-9c3-1 5-3 6-8-2 2-4 3-6 3h-4C8 6 6 5 4 3z" fill="#c8402f" stroke="#5a1710" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  thistle: '<svg viewBox="0 0 24 24"><path d="M6 21c0-4 2-7 6-7s6 3 6 7z" fill="#3f9a5a" stroke="#173d23" stroke-width="1.5"/><path d="M12 14V4M12 14 7 6M12 14l5-8M12 14 4 10M12 14l8-4" stroke="#3f9a5a" stroke-width="2.2" stroke-linecap="round"/></svg>',
  clue: '<svg viewBox="0 0 24 24"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="#f2c23a" stroke="#5c4300" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 4v14M15 6v14" stroke="#5c4300" stroke-width="1.2"/><path d="M11 10l2 2m0-2-2 2" stroke="#b33" stroke-width="1.6"/></svg>',
  night: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="#2c3a66" stroke-width="2.6"/><path d="M16 5a7 7 0 1 0 3 9 5.5 5.5 0 1 1-3-9z" fill="#2c3a66"/></svg>',
};

export const GAME = {
  round: 6, you: 0,
  hand: ["r8", "r33", "r57"],
  market: ["r14", "r29", "r41", "r66"],
  spirits: ["v5", "v6"], vtop: "v8",
  players: [
    { name: "You", color: "#e0703a", played: ["r5", "r17", "r26", "r38", "r50"], sanct: ["s11", "s22"], under: {} },
    { name: "Inês", color: "#3b82c4", played: ["r3", "r21", "r44", "r9", "r52"], sanct: ["s30", "s7", "s15"], under: { 2: "v3" }, ready: true },
    { name: "Tomás", color: "#3f9a5a", played: ["r12", "r34", "r19", "r61", "r65"], sanct: ["s40"], under: {} },
  ],
  log: [
    ["Tomás", "#3f9a5a", "took Region 66 from the market."],
    ["Inês", "#3b82c4", "kept a Sanctuary and claimed the <b>Bat</b> spirit."],
    [null, null, "<b>Round 6</b>. Explore a Region."],
    ["Inês", "#3b82c4", "has chosen a Region."],
  ],
};

export function cardHTML(id, cls = "") {
  const c = CARDS[id];
  if (id[0] === "v") {
    const cond = `<span class="vc-cond">${c.cond.n}× ${ICON[c.cond.key] ?? `<i class="sw b-${c.cond.key}"></i>`}</span>`;
    const gives = Object.keys(c.w ?? {}).map((k) => ICON[k]).join("") + (c.clue ? ICON.clue : "");
    const f = c.f.per ? `${c.f.flat ? c.f.flat + " + " : ""}${ICON[c.f.per] ?? "✦"}=${c.f.pts}` : c.f.flat;
    return `<div class="card spirit ${cls}" data-id="${id}" style="--hue:${c.hue}"><div class="vc-gives">${gives}</div>${SPIRIT_FACE}<b class="vc-name">${c.name}</b>${cond}<span class="vc-fame">${f}</span></div>`;
  }
  const kind = id[0] === "s" ? "sanct" : "region";
  return `<div class="card ${kind} ${cls}" data-id="${id}"><img src="${IMG}${c.img}" alt="${kind === "region" ? "Region " + c.n : "Sanctuary"}" draggable="false"></div>`;
}
const SPIRIT_FACE = '<svg class="vc-face" viewBox="0 0 60 44"><path d="M8 6l10 12h24L52 6l-2 22c-3 9-11 14-20 14S13 37 10 28z" fill="#fff8" stroke="#2a2340" stroke-width="2" stroke-linejoin="round"/><path d="M19 24c3-3 7-3 9 0M32 24c2-3 6-3 9 0" stroke="#2a2340" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M27 33h6l-3 4z" fill="#2a2340"/></svg>';

export function tally(p) {
  const us = units(p);
  return `<span class="tally">${["stone", "chimera", "thistle", "clue", "night"].map((k) => `<span title="${k}">${ICON[k]}${count(k, us)}</span>`).join("")}</span>`;
}

export const hooks = {};
// Fills whichever of the known slots the layout provides, then lets the layout paint its own parts.
export function render(root = document) {
  hooks.before?.();
  const me = GAME.players[0];
  const fill = (sel, html) => { const el = $(sel, root); if (el) el.innerHTML = html; };
  fill("#hand", GAME.hand.map((id) => cardHTML(id, "in-hand")).join(""));
  fill("#market", GAME.market.map((id) => cardHTML(id, "pickable")).join(""));
  fill("#spirits", GAME.spirits.map((id) => cardHTML(id)).join("") + `<div class="vtop" title="Next spirit">${cardHTML(GAME.vtop, "peek")}</div>`);
  if (!hooks.before) fill("#mine", tableauHTML(me, true));
  if (!hooks.before) fill("#msanct", me.sanct.map((id) => cardHTML(id)).join(""));
  fill("#mytally", tally(me));
  fill("#opps", GAME.players.slice(1).map((p) => `<section class="opp" style="--pc:${p.color}"><header><i class="dot"></i><b>${p.name}</b>${p.ready ? '<em class="ready">ready</em>' : '<em>choosing…</em>'}${tally(p)}</header>
    <div class="row">${tableauHTML(p)}</div><div class="osanct">${p.sanct.map((id) => cardHTML(id)).join("")}</div></section>`).join(""));
  fill("#log", GAME.log.map(([who, c, t]) => who ? `<li class="pl" style="--pc:${c}"><b>${who}</b> ${t}</li>` : `<li>${t}</li>`).join(""));
  hooks.after?.();
}
export function tableauHTML(p, big) {
  return Array.from({ length: 8 }, (_, i) => {
    const id = p.played[i], sp = p.under[i];
    return `<div class="slot ${id ? "full" : ""}" data-slot="${i}">${id ? `${sp ? cardHTML(sp, "tucked") : ""}${cardHTML(id)}` : `<span class="slot-n">${i + 1}</span>`}</div>`;
  }).join("");
}

// ---------- animations ----------
function flyTo(el, dest, { dur = 650, lift = 60, flip = false } = {}) {
  const a = el.getBoundingClientRect(), b = dest.getBoundingClientRect();
  const ghost = el.cloneNode(true);
  ghost.classList.add("flyer");
  Object.assign(ghost.style, { position: "fixed", left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px", margin: 0, zIndex: 50 });
  document.body.append(ghost);
  const dx = b.left - a.left + (b.width - a.width) / 2, dy = b.top - a.top + (b.height - a.height) / 2, sc = b.width / a.width;
  return ghost.animate([
    { transform: "none" },
    { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - lift}px) rotate(-6deg) scale(${(1 + sc) / 2 * 1.08})${flip ? " rotateY(90deg)" : ""}`, offset: 0.55 },
    { transform: `translate(${dx}px, ${dy}px) scale(${sc})` },
  ], { duration: dur, easing: "cubic-bezier(.3,.6,.25,1)", fill: "forwards" }).finished.then(() => ghost.remove());
}
export function floatAt(el, text, cls = "") {
  const r = el.getBoundingClientRect(), f = document.createElement("div");
  f.className = "float " + cls; f.innerHTML = text;
  Object.assign(f.style, { left: r.left + r.width / 2 + "px", top: r.top + r.height * 0.35 + "px" });
  document.body.append(f); setTimeout(() => f.remove(), 1600);
}

let busy = false;
// Explore: the chosen Region lies face down, then everyone flips together and it slides into the next slot.
export async function playCard(cardEl) {
  if (busy) return; busy = true;
  const me = GAME.players[0], id = cardEl.dataset.id, slot = $(`#mine [data-slot="${me.played.length}"]`);
  if (!slot) { busy = false; return; }
  cardEl.classList.add("chosen");
  await sleep(250);
  await flyTo(cardEl, slot, { flip: true });
  GAME.hand = GAME.hand.filter((x) => x !== id); me.played.push(id);
  render();
  const placed = $(`#mine [data-slot="${me.played.length - 1}"] .card`);
  placed?.classList.add("flip-in");
  const prev = CARDS[me.played.at(-2)]?.n ?? 99;
  if (CARDS[id].n > prev) setTimeout(() => placed && floatAt(placed, "Sanctuary found!", "find"), 550);
  busy = false;
}
export async function draftCard(cardEl) {
  if (busy || GAME.hand.length >= 3) return; busy = true;
  const id = cardEl.dataset.id, hand = $("#hand");
  await flyTo(cardEl, hand.lastElementChild ?? hand, { lift: 30 });
  GAME.market = GAME.market.filter((x) => x !== id); GAME.hand.push(id);
  render(); $("#hand .card:last-child")?.classList.add("flip-in");
  busy = false;
}
// The night-by-night reveal: every Region turns face down, then they come back one at a time from the right.
export async function reveal(onTotal) {
  if (busy) return; busy = true;
  const me = GAME.players[0], r = score(me), board = $("#mine");
  const slots = [...board.querySelectorAll(".slot.full")];
  board.classList.add("revealing");
  slots.forEach((s) => s.classList.add("down"));
  r.steps.filter((x) => x.lit).forEach((x) => slots[x.at]?.classList.remove("down"));
  let total = 0; onTotal?.(0);
  await sleep(700);
  for (const st of r.steps) {
    if (st.at == null) {
      const el = $(`#msanct [data-id="${st.id}"]`);
      el?.classList.add("glow"); if (st.pts) floatAt(el, "+" + st.pts);
    } else {
      const s = slots[st.at]; s.classList.remove("down"); s.classList.add("now");
      setTimeout(() => s.classList.remove("now"), 900);
      floatAt(s, st.ok ? `+${st.pts + st.spiritPts}` : st.pts === 0 && CARDS[st.id].q ? "quest unmet" : "+0", st.ok && st.pts ? "" : "zero");
    }
    total += st.pts + (st.spiritPts ?? 0); onTotal?.(total);
    await sleep(820);
  }
  board.classList.remove("revealing");
  busy = false;
}
export function reset() { location.reload(); }

export function wire({ onTotal } = {}) {
  render();
  document.addEventListener("click", (e) => {
    const h = e.target.closest("#hand .card"); if (h) return playCard(h);
    const m = e.target.closest("#market .card"); if (m) return draftCard(m);
    const b = e.target.closest("[data-demo]"); if (!b) return;
    if (b.dataset.demo === "reveal") reveal(onTotal); else reset();
  });
}

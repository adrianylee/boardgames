// Table animations for Paper & Cloth, after style 4 of the origami prototypes (prototypes/origami5,
// #4): cards pop with a cloth wobble when they score or get played, a folded boat sails across the
// sea on a boat duo, a folded shark glides through the victim of a steal, and gold sparks burst over
// a mermaid win. The cards you take use the standard draw, not the prototype's unfold: the card
// slides off the deck face down, turns over and flies to its place. Only the player who takes a card
// sees it move; everyone else's table just updates.
// app.js calls onEvents with each batch of new game events right after it has re-rendered the table,
// in the same task, so a card that is about to fly is hidden before the browser paints it. Every
// motion is one Web Animations timeline of transform and opacity; nothing here changes the game.
(() => {
const kit = ((window.ThemeKits ??= {}).origami ??= {});
const quiet = matchMedia("(prefers-reduced-motion: reduce)");
let layer = null;
const fxLayer = () => (layer?.isConnected ? layer : (layer = document.body.appendChild(Object.assign(document.createElement("div"), { className: "ori-fx" }))));
const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
const ease = "cubic-bezier(.45,.05,.35,1)";
const done = (a) => a.finished.catch(() => {});
// The events of one batch play 320 ms apart, as app.js plays their sounds and banners.
const STAGGER = 320;

// The prototype's pop: a lift with a cloth skew and wobble. Cards in your hand pop without the turn and skew:
// they are already turned about a point below the hand, where a further turn would swing them out of
// the hand's box.
const POP = [{ transform: "none" }, { transform: "translateY(-12px) rotate(-3deg) skewX(2deg) scale(1.06)", offset: 0.3 }, { transform: "translateY(-4px) rotate(2deg) skewX(-1.5deg)", offset: 0.65 }, { transform: "none" }];
const HAND_POP = [{ transform: "none" }, { transform: "translateY(-14px) scale(1.03)", offset: 0.3 }, { transform: "translateY(-4px)", offset: 0.65 }, { transform: "none" }];
function pop(els, delay = 0, stagger = 70) {
  els.filter(Boolean).forEach((el, i) => el.animate(el.closest("#hand") ? HAND_POP : POP, { duration: 700, delay: delay + i * stagger, easing: "ease-in-out" }));
}
// A copy of a card for flight: no ids, data or roles, so nothing can mistake it for the real one.
function ghostOf(el) {
  const c = el.cloneNode(true);
  for (const n of [c, ...c.querySelectorAll("*")]) for (const a of [...n.attributes]) if (a.name.startsWith("data-") || a.name === "role" || a.name === "tabindex" || a.name === "id") n.removeAttribute(a.name);
  c.classList.remove("new", "can", "sel", "under", "ghost");
  c.style.removeProperty("--k"); c.style.removeProperty("--k2");
  return c;
}
// Fly a ghost of `card` from the rect `a` to the element `to`, which stays hidden until it lands, on
// the prototype's arc with its cloth sway (a fading skew while it travels).
// faceDown: the ghost leaves showing the cloth back, slides off the deck and turns over on the way.
function fly(a, to, card, { faceDown = false, delay = 0, d = 700 } = {}) {
  if (!a || !to) return;
  // The flight replaces the card's own entry animation, which would also skew the measured landing spot.
  to.style.animation = "none";
  const b = to.getBoundingClientRect();
  if (!a.width || !b.width) return;
  to.style.visibility = "hidden";
  const g = document.createElement("div");
  g.style.cssText = `width:${b.width}px;height:${b.height}px`;
  const face = ghostOf(card);
  face.classList.add("ori-face");
  g.append(face);
  let back = null;
  if (faceDown) { back = Object.assign(document.createElement("span"), { className: "back big ori-backface" }); g.append(back); }
  fxLayer().append(g);
  const s0 = a.width / b.width, x0 = a.left + (a.width - b.width) / 2, y0 = a.top + (a.height - b.height) / 2, x1 = b.left, y1 = b.top;
  const at = (x, y, r, sx, sy, k = 0) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${r}deg) skewX(${k.toFixed(2)}deg) scale(${sx.toFixed(3)},${sy.toFixed(3)})`;
  const lift = Math.min(y0, y1) - 40, opts = { duration: d, delay, fill: "both" };
  const keys = faceDown
    ? [
      { transform: at(x0, y0, -3, s0, s0), offset: 0, easing: "ease-out" },
      { transform: at(x0 + 16, y0 - 22, -5, s0 * 1.04, s0 * 1.04, 4), offset: 0.22, easing: "ease-in" },
      { transform: at(x0 + (x1 - x0) * 0.22, lift + (y0 - lift) * 0.4, -2, 0.02, (s0 + 1) / 2 * 1.06), offset: 0.38, easing: "ease-out" },
      { transform: at(x0 + (x1 - x0) * 0.5, lift, 2, (s0 + 1) / 2 * 1.08, (s0 + 1) / 2 * 1.08, -3), offset: 0.58, easing: ease },
      { transform: at(x1, y1, 0, 1, 1), offset: 1 },
    ]
    : [
      { transform: at(x0, y0, -2, s0, s0), offset: 0, easing: ease },
      { transform: at((x0 + x1) / 2, lift, 2, (s0 + 1) / 2 * 1.06, (s0 + 1) / 2 * 1.06, 5), offset: 0.5, easing: ease },
      { transform: at(x1, y1, 0, 1, 1), offset: 1 },
    ];
  const anims = [g.animate(keys, { ...opts, easing: "linear" })];
  // The back shows until the ghost is edge-on (38 percent of the way), then the face.
  if (back) anims.push(back.animate([{ opacity: 1 }, { opacity: 1, offset: 0.379 }, { opacity: 0, offset: 0.38 }, { opacity: 0 }], opts), face.animate([{ opacity: 0 }, { opacity: 0, offset: 0.379 }, { opacity: 1, offset: 0.38 }, { opacity: 1 }], opts));
  // A tab in the background can hold animations back; never leave the real card hidden longer than the flight.
  Promise.race([Promise.all(anims.map(done)), new Promise((r) => setTimeout(r, delay + d + 400))]).then(() => {
    if (to.isConnected) to.style.visibility = "";
    requestAnimationFrame(() => g.remove());
  });
}
const rect = (el) => el?.getBoundingClientRect() ?? null;
const deck = () => $("#table .deck .back");
const pileCard = (k) => $$("#table > .pile:not(.deck):not(.evpile)")[k]?.querySelector(".card");
// The newest card in your hand that no flight has claimed yet.
const freshInHand = () => { const el = $$("#hand .card.new").find((c) => !c.dataset.oriFlown); if (el) el.dataset.oriFlown = "1"; return el; };
// Where the two drawn cards sat in the keep picker when you chose a pile: the picker closes before the
// keep event arrives, so the kept card flies to your hand and the other to its pile from there.
let picked = new Map();
document.addEventListener("click", (e) => {
  if (!e.target.closest?.("[data-keep-pile]")) return;
  picked = new Map($$("#modalCard [data-keep]").map((el) => [Number(el.dataset.keep), { r: el.getBoundingClientRect() }]));
}, true);

// The prototype's boat duo: a folded boat sails left to right across the sea, bobbing on the waves.
function sail(delay) {
  const sea = $("#table"); if (!sea) return;
  const r = sea.getBoundingClientRect(), g = document.createElement("div");
  g.innerHTML = Origami.iconHTML("boat", "navy", "sailboat"); fxLayer().append(g);
  const y = r.top + 2, w = r.width - 110;
  const frames = Array.from({ length: 31 }, (_, i) => { const t = i / 30, e = -(Math.cos(Math.PI * t) - 1) / 2; return { transform: `translate(${r.left + 10 + w * e}px,${y + Math.sin(t * Math.PI * 4) * 6}px) rotate(${Math.sin(t * Math.PI * 4 + 1) * 7}deg)`, opacity: t < 0.1 ? t * 10 : t > 0.9 ? (1 - t) * 10 : 1 }; });
  done(g.animate(frames, { duration: 2100, delay, easing: "linear", fill: "both" })).then(() => g.remove());
}
// The prototype's steal: a folded shark glides through a player's area (an opponent's panel, or your hand).
function shark(el, delay) {
  if (!el) return;
  const r = el.getBoundingClientRect(), g = document.createElement("div");
  g.innerHTML = Origami.iconHTML("shark", "navy", "sharkfin"); fxLayer().append(g);
  const y = r.top + r.height / 2 - 48;
  done(g.animate([{ transform: `translate(${r.left - 40}px,${y}px)`, opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: `translate(${r.left + r.width * 0.5}px,${y + 4}px) rotate(2deg)`, offset: 0.55 }, { transform: `translate(${r.right - 50}px,${y}px)`, opacity: 0 }],
    { duration: 1500, delay, easing: ease, fill: "both" })).then(() => g.remove());
}
// The prototype's mermaid shimmer: gold sparks burst out from a card.
function sparks(el, delay, n = 12) {
  const r = rect(el); if (!r?.width) return;
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  for (let i = 0; i < n; i++) {
    const s = Object.assign(document.createElement("i"), { className: "spark" }), a = (i / n) * Math.PI * 2, d = 64 + (i % 3) * 18, x = Math.cos(a) * d, y = Math.sin(a) * d * 1.25;
    fxLayer().append(s);
    done(s.animate([{ transform: `translate(${cx}px,${cy}px) scale(0)`, opacity: 0 }, { transform: `translate(${cx + x * 0.7}px,${cy + y * 0.7}px) scale(1)`, opacity: 1, offset: 0.4 }, { transform: `translate(${cx + x}px,${cy + y}px) scale(0)`, opacity: 0 }],
      { duration: 1100, delay: delay + i * 45, fill: "both" })).then(() => s.remove());
  }
}

function one(e, S, delay) {
  const me = e.by === S.you;
  switch (e.t) {
    case "drawDeck":
      if (me) $$("#modalCard [data-keep]").forEach((el, i) => fly(rect(deck()), el, el, { faceDown: true, delay: delay + i * 150 }));
      break;
    case "keep":
      if (me) {
        const kept = freshInHand(), from = kept && picked.get(Number(kept.dataset.id));
        if (kept) fly(from?.r ?? rect(deck()), kept, kept, { delay, d: 600 });
        const gone = picked.get(e.card?.id), top = pileCard(e.pile);
        if (gone && top) fly(gone.r, top, top, { delay, d: 560 });
        picked = new Map();
      }
      break;
    case "drawTop": case "fishDraw": case "dolphins": case "lobsterTake":
      if (me) { const el = freshInHand(); if (el) fly(rect(deck()), el, el, { faceDown: e.t !== "lobsterTake", delay }); }
      break;
    case "takeDiscard": case "crabTake": case "angelTake": case "hermitTake":
      if (me) { const el = freshInHand(); if (el) fly(rect(pileCard(e.pile ?? 0) ?? deck()), el, el, { delay }); }
      break;
    case "steal":
      shark(e.from === S.you ? $("#hand") : $(`[data-p="${e.from}"]`), delay);
      if (me) { const el = freshInHand(); if (el) fly(rect($(`[data-p="${e.from}"] .ohand`)), el, el, { faceDown: true, delay: delay + 500 }); }
      break;
    case "duo":
      if (e.kind === "boat") sail(delay);
      pop([me ? $("#played .duo:last-child") : $(`[data-p="${e.by}"] .oplayed .duo:last-child`)], delay);
      break;
    case "lastChance": pop([...$$(".opp"), ...$$("#hand .card")], delay); break;
    case "stop": pop($$("#hand .card"), delay); break;
    case "mermaids": pop($$('.card[data-t="mermaid"]'), delay, 120); $$('#hand .card[data-t="mermaid"], .opp .card[data-t="mermaid"]').slice(0, 4).forEach((m, i) => sparks(m, delay + i * 200)); break;
  }
}
kit.onEvents = (evs, S) => {
  if (quiet.matches || !S) return;
  evs.forEach((e, i) => one(e, S, i * STAGGER));
};
})();

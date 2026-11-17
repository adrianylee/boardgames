// Table animations for the paper-and-cloth theme, after style 4 of the origami prototypes: cards
// pop when they score or get played, a paper boat sails across the sea on a boat duo, a shark fin
// cuts through the victim of a steal, and the cards you take use a standard draw: the card slides off
// the deck face down, turns over and flies to its place. Only the player who takes a card sees it
// move; everyone else's table just updates.
// app.js calls onEvents with each batch of new game events right after it has re-rendered the table,
// in the same task, so a card that is about to fly is hidden before the browser paints it. Every
// motion is one Web Animations timeline of transform and opacity; nothing here changes the game.
(() => {
const kit = ((window.ThemeKits ??= {})["paper-cloth"] ??= {});
const quiet = matchMedia("(prefers-reduced-motion: reduce)");
let layer = null;
const fxLayer = () => (layer?.isConnected ? layer : (layer = document.body.appendChild(Object.assign(document.createElement("div"), { className: "pc-fx" }))));
const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
const ease = "cubic-bezier(.3,.1,.25,1)";
const done = (a) => a.finished.catch(() => {});
// The events of one batch play 320 ms apart, as app.js plays their sounds and banners.
const STAGGER = 320;

function pop(els, delay = 0, stagger = 70) {
  els.filter(Boolean).forEach((el, i) => el.animate([{ transform: "none" }, { transform: "translateY(-12px) rotate(-3deg) scale(1.06)", offset: 0.3 }, { transform: "translateY(-4px) rotate(2deg)", offset: 0.65 }, { transform: "none" }],
    { duration: 560, delay: delay + i * stagger, easing: "ease-in-out" }));
}
// A copy of a card for flight: no ids, data or roles, so nothing can mistake it for the real one.
function ghostOf(el) {
  const c = el.cloneNode(true);
  for (const n of [c, ...c.querySelectorAll("*")]) for (const a of [...n.attributes]) if (a.name.startsWith("data-") || a.name === "role" || a.name === "tabindex" || a.name === "id") n.removeAttribute(a.name);
  c.classList.remove("new", "can", "sel", "under", "ghost");
  return c;
}
// Fly a ghost of `card` from the rect `a` to the element `to`, which stays hidden until it lands.
// faceDown: the ghost leaves showing the cloth back, slides off the deck and turns over on the way.
function fly(a, to, card, { faceDown = false, delay = 0, d = 620 } = {}) {
  if (!a || !to) return;
  // The flight replaces the card's own entry animation, which would also skew the measured landing spot.
  to.style.animation = "none";
  const b = to.getBoundingClientRect();
  if (!a.width || !b.width) return;
  to.style.visibility = "hidden";
  const g = document.createElement("div");
  g.className = "pc-ghost";
  g.style.cssText = `width:${b.width}px;height:${b.height}px`;
  const face = ghostOf(card);
  face.classList.add("pc-face");
  g.append(face);
  let back = null;
  if (faceDown) { back = Object.assign(document.createElement("span"), { className: "back big pc-backface" }); g.append(back); }
  fxLayer().append(g);
  const s0 = a.width / b.width, x0 = a.left + (a.width - b.width) / 2, y0 = a.top + (a.height - b.height) / 2, x1 = b.left, y1 = b.top;
  const at = (x, y, r, sx, sy) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${r}deg) scale(${sx.toFixed(3)},${sy.toFixed(3)})`;
  const lift = Math.min(y0, y1) - 40, opts = { duration: d, delay, fill: "both" };
  const keys = faceDown
    ? [
      { transform: at(x0, y0, -3, s0, s0), offset: 0, easing: "ease-out" },
      { transform: at(x0 + 16, y0 - 22, -5, s0 * 1.04, s0 * 1.04), offset: 0.22, easing: "ease-in" },
      { transform: at(x0 + (x1 - x0) * 0.22, lift + (y0 - lift) * 0.4, -2, 0.02, (s0 + 1) / 2 * 1.06), offset: 0.38, easing: "ease-out" },
      { transform: at(x0 + (x1 - x0) * 0.5, lift, 2, (s0 + 1) / 2 * 1.08, (s0 + 1) / 2 * 1.08), offset: 0.58, easing: ease },
      { transform: at(x1, y1, 0, 1, 1), offset: 1 },
    ]
    : [
      { transform: at(x0, y0, -2, s0, s0), offset: 0, easing: ease },
      { transform: at((x0 + x1) / 2, lift, 2, (s0 + 1) / 2 * 1.06, (s0 + 1) / 2 * 1.06), offset: 0.5, easing: ease },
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
const freshInHand = () => { const el = $$("#hand .card.new").find((c) => !c.dataset.pcFlown); if (el) el.dataset.pcFlown = "1"; return el; };
// Where the two drawn cards sat in the keep picker when you chose a pile: the picker closes before the
// keep event arrives, so the kept card flies to your hand and the other to its pile from there.
let picked = new Map();
document.addEventListener("click", (e) => {
  if (!e.target.closest?.("[data-keep-pile]")) return;
  picked = new Map($$("#modalCard [data-keep]").map((el) => [Number(el.dataset.keep), { r: el.getBoundingClientRect(), el: ghostOf(el) }]));
}, true);

// A paper boat on its strip of sea, sailing left to right across the deck swatch.
function sail(delay) {
  const sea = $("#table"); if (!sea) return;
  const r = sea.getBoundingClientRect(), g = document.createElement("div");
  g.innerHTML = PaperCloth.figureSVG("boat", "navy", "sailboat"); fxLayer().append(g);
  const y = r.top + 6, w = r.width - 110;
  const frames = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return { transform: `translate(${r.left + 10 + w * t}px,${y + Math.sin(t * Math.PI * 4) * 6}px) rotate(${Math.sin(t * Math.PI * 4 + 1) * 7}deg)`, opacity: t < 0.08 ? t / 0.08 : t > 0.9 ? (1 - t) * 10 : 1 }; });
  done(g.animate(frames, { duration: 2100, delay, easing: "linear", fill: "both" })).then(() => g.remove());
}
// A shark fin gliding through a player's area (an opponent's panel, or your hand).
function fin(el, delay) {
  if (!el) return;
  const r = el.getBoundingClientRect(), g = document.createElement("div");
  g.innerHTML = `<svg class="sharkfin" viewBox="0 0 100 100" aria-hidden="true"><polygon points="30,78 58,18 64,78" fill="#c6d3df" stroke="rgba(60,40,20,.3)" stroke-width=".6"/><polygon points="58,18 76,78 64,78" fill="#8ea2b5" stroke="rgba(60,40,20,.3)" stroke-width=".6"/>`
    + `<path d="M4 80Q16 72 28 80T52 80T76 80T100 80V92H4Z" fill="#e9f4f7" opacity=".85"/></svg>`;
  fxLayer().append(g);
  const y = r.top + r.height / 2 - 45;
  done(g.animate([{ transform: `translate(${r.left - 40}px,${y}px)`, opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: `translate(${r.left + r.width * 0.5}px,${y + 4}px) rotate(-3deg)`, offset: 0.55 }, { transform: `translate(${r.right - 50}px,${y}px)`, opacity: 0 }],
    { duration: 1500, delay, easing: ease, fill: "both" })).then(() => g.remove());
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
        if (kept) fly(from?.r ?? rect(deck()), kept, kept, { delay, d: 520 });
        const gone = picked.get(e.card?.id), top = pileCard(e.pile);
        if (gone && top) fly(gone.r, top, top, { delay, d: 480 });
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
      fin(e.from === S.you ? $("#hand") : $(`[data-p="${e.from}"]`), delay);
      if (me) { const el = freshInHand(); if (el) fly(rect($(`[data-p="${e.from}"] .ohand`)), el, el, { faceDown: true, delay: delay + 500 }); }
      break;
    case "duo":
      if (e.kind === "boat") sail(delay);
      pop([me ? $("#played .duo:last-child") : $(`[data-p="${e.by}"] .oplayed .duo:last-child`)], delay);
      break;
    case "lastChance": pop([...$$(".opp"), ...$$("#hand .card")], delay); break;
    case "stop": pop($$("#hand .card"), delay); break;
    case "mermaids": pop($$('.card[data-t="mermaid"]'), delay, 120); break;
  }
}
kit.onEvents = (evs, S) => {
  if (quiet.matches || !S) return;
  evs.forEach((e, i) => one(e, S, i * STAGGER));
};
})();

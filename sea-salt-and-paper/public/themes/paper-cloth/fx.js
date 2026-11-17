// Table animations for the paper-and-cloth theme, after style 4 of the origami prototypes: cards
// pop when they score or get played, a paper boat sails across the sea on a boat duo, a shark fin
// cuts through the victim of a steal, and drawn cards use a standard draw (the card slides off the
// deck face down, flips, and flies to your hand or the keep picker). app.js hands every game event
// to onEvent after the table has been re-rendered for it; nothing here changes the game.
(() => {
const kit = ((window.ThemeKits ??= {})["paper-cloth"] ??= {});
const quiet = matchMedia("(prefers-reduced-motion: reduce)");
let layer = null;
const fxLayer = () => (layer?.isConnected ? layer : (layer = document.body.appendChild(Object.assign(document.createElement("div"), { className: "pc-fx" }))));
const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
const ease = "cubic-bezier(.45,.05,.35,1)";
const done = (a) => a.finished.catch(() => {});

function pop(els, stagger = 70) {
  els.filter(Boolean).forEach((el, i) => setTimeout(() => { el.classList.remove("pc-pop"); void el.offsetWidth; el.classList.add("pc-pop"); setTimeout(() => el.classList.remove("pc-pop"), 600); }, i * stagger));
}
// A ghost the size of `to` starts over `from` and lands on `to`. Face-down ghosts show the cloth back
// and turn over on the way; the real card stays hidden until the ghost lands.
async function fly(from, to, html, { faceDown = false, delay = 0, d = 720, keep = true } = {}) {
  if (!from || !to) return;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  if (!a.width || !b.width) return;
  if (keep) { to.style.animation = "none"; to.style.visibility = "hidden"; }
  const g = document.createElement("div");
  g.style.cssText = `width:${b.width}px;height:${b.height}px;perspective:900px`;
  g.innerHTML = faceDown ? `<div class="flip"><span class="backface"><span class="back big"></span></span><span class="face">${html}</span></div>` : `<div class="flip">${html}</div>`;
  fxLayer().append(g);
  const s0 = a.width / b.width, x0 = a.left + (a.width - b.width) / 2, y0 = a.top + (a.height - b.height) / 2, x1 = b.left, y1 = b.top;
  const at = (x, y, s, r) => `translate(${x}px,${y}px) scale(${s}) rotate(${r}deg)`;
  const path = g.animate([
    { transform: at(x0, y0, s0, -3), offset: 0 },
    { transform: at(x0 + 14, y0 - 26, s0 * 1.04, -7), offset: 0.28 },
    { transform: at((x0 + x1) / 2, Math.min(y0, y1) - 60, (s0 + 1) / 2 * 1.08, 4), offset: 0.62 },
    { transform: at(x1, y1, 1, 0), offset: 1 },
  ], { duration: d, delay, easing: ease, fill: "both" });
  const turn = faceDown ? g.firstElementChild.animate([{ transform: "rotateY(0)", offset: 0 }, { transform: "rotateY(0)", offset: 0.28 }, { transform: "rotateY(180deg)", offset: 0.66 }, { transform: "rotateY(180deg)", offset: 1 }], { duration: d, delay, easing: ease, fill: "both" }) : null;
  // A hidden tab can hold animations back; never leave the real card hidden longer than the flight.
  await Promise.race([Promise.all([done(path), turn && done(turn)]), new Promise((r) => setTimeout(r, delay + d + 400))]);
  g.remove();
  if (keep && to.isConnected) to.style.visibility = "";
}
const deck = () => $("#table .deck .back");
const pileEl = (k) => $$("#table > .pile:not(.deck):not(.evpile)")[k]?.querySelector(".card");
// The newest card in your hand that no flight has claimed yet.
const freshInHand = () => { const el = $$("#hand .card.new").find((c) => !c.dataset.pcFlown); if (el) el.dataset.pcFlown = "1"; return el; };

// A paper boat on its strip of sea, sailing left to right across the deck swatch.
function sail() {
  const sea = $("#table"); if (!sea) return;
  const r = sea.getBoundingClientRect(), g = document.createElement("div");
  g.innerHTML = PaperCloth.figureSVG("boat", "navy", "sailboat"); fxLayer().append(g);
  const y = r.top + 6, w = r.width - 110;
  const frames = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return { transform: `translate(${r.left + 10 + w * t}px,${y + Math.sin(t * Math.PI * 4) * 6}px) rotate(${Math.sin(t * Math.PI * 4 + 1) * 7}deg) skewX(${7 * Math.sin(t * Math.PI * 3) * (1 - t)}deg)`, opacity: t < 0.08 ? t / 0.08 : t > 0.9 ? (1 - t) * 10 : 1 }; });
  done(g.animate(frames, { duration: 2100, easing: "linear", fill: "both" })).then(() => g.remove());
}
// A shark fin gliding through a player's area (an opponent's panel, or your hand).
function fin(el) {
  if (!el) return;
  const r = el.getBoundingClientRect(), g = document.createElement("div");
  g.innerHTML = `<svg class="sharkfin" viewBox="0 0 100 100" aria-hidden="true"><polygon points="30,78 58,18 64,78" fill="#c6d3df" stroke="rgba(60,40,20,.3)" stroke-width=".6"/><polygon points="58,18 76,78 64,78" fill="#8ea2b5" stroke="rgba(60,40,20,.3)" stroke-width=".6"/>`
    + `<path d="M4 80Q16 72 28 80T52 80T76 80T100 80V92H4Z" fill="#e9f4f7" opacity=".85"/></svg>`;
  fxLayer().append(g);
  const y = r.top + r.height / 2 - 45;
  done(g.animate([{ transform: `translate(${r.left - 40}px,${y}px)`, opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: `translate(${r.left + r.width * 0.5}px,${y + 4}px) rotate(-3deg)`, offset: 0.55 }, { transform: `translate(${r.right - 50}px,${y}px)`, opacity: 0 }],
    { duration: 1500, easing: ease, fill: "both" })).then(() => g.remove());
}

kit.onEvent = (e, S) => {
  if (quiet.matches || !S) return;
  const me = e.by === S.you;
  switch (e.t) {
    case "drawDeck":
      if (me) $$("#modalCard [data-keep]").forEach((el, i) => fly(deck(), el, el.outerHTML.replace(/\snew\b/, ""), { faceDown: true, delay: i * 140 }));
      else fly(deck(), $(`[data-p="${e.by}"] .ohand`), '<span class="back big"></span>', { keep: false, d: 620 });
      break;
    case "drawTop": case "fishDraw": case "dolphins": case "lobsterTake":
      if (me) { const el = freshInHand(); if (el) fly(deck(), el, el.outerHTML, { faceDown: e.t !== "lobsterTake" }); }
      break;
    case "takeDiscard": case "crabTake": case "angelTake": case "hermitTake":
      if (me) { const el = freshInHand(); if (el) fly(pileEl(e.pile ?? 0) ?? deck(), el, el.outerHTML); }
      break;
    case "steal":
      fin(e.from === S.you ? $("#hand") : $(`[data-p="${e.from}"]`));
      if (me) { const el = freshInHand(); if (el) fly($(`[data-p="${e.from}"] .ohand`), el, el.outerHTML, { faceDown: true, delay: 500 }); }
      break;
    case "duo":
      if (e.kind === "boat") sail();
      pop([me ? $("#played .duo:last-child") : $(`[data-p="${e.by}"] .oplayed .duo:last-child`)]);
      break;
    case "lastChance": pop([...$$(".opp"), ...$$("#hand .card")]); break;
    case "stop": pop($$("#hand .card")); break;
    case "mermaids": pop($$('.card[data-t="mermaid"]'), 120); break;
  }
};
})();

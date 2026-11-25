// Shared DOM renderer for the 2D prototypes (A, D, E). Each page supplies its own
// CSS and creature style; the markup is the same so the comparison is about look.
import { CARDS, FOODS, FOOD_SVG, NEST_SVG, NESTS, HABITATS, EGG_COST, POWER_COLORS, createTable, creatureSVG, costHTML, poolFaceHTML } from "./mock.js";

const artCache = new Map();
function art(id, style) { const k = id + style; if (!artCache.has(k)) artCache.set(k, creatureSVG(id, style)); return artCache.get(k); }

export function cardHTML(id, style, opts = {}) {
  const c = CARDS[id]; const pw = POWER_COLORS[c.power.c];
  const habs = c.hab.map((h) => `<i class="hb hb-${h}" title="${HABITATS[h].name}"></i>`).join("");
  const eggs = opts.placed ? Array.from({ length: c.eggs }, (_, i) => `<i class="egg ${i < opts.placed.eggs ? "on" : ""}"></i>`).join("") : "";
  return `<article class="card ${opts.cls ?? ""} ${c.hab.map((h) => "in-" + h).join(" ")}" data-id="${id}" ${opts.attrs ?? ""}>
    <header class="c-head"><span class="c-habs">${habs}</span><span class="c-cost">${costHTML(c)}</span></header>
    <h3 class="c-name">${c.name}</h3><p class="c-latin">${c.latin}</p>
    <div class="c-art">${art(id, style)}</div>
    <div class="c-stats"><b class="c-pts" title="Points">${c.pts}</b><span class="c-nest" title="${NESTS[c.nest].name}">${NEST_SVG[c.nest]}</span><span class="c-eggcap" title="Egg limit">${c.eggs}</span><span class="c-len" title="Length">${c.len} cm</span>${c.predator ? '<span class="c-tag">Predator</span>' : ""}${c.school ? '<span class="c-tag">Schooling</span>' : ""}</div>
    <p class="c-power pw-${c.power.c}"><b>${pw.label}:</b> ${c.power.t}</p>
    ${opts.placed ? `<div class="c-eggs">${eggs}</div>${opts.placed.tucked ? `<span class="c-tuck">+${opts.placed.tucked} tucked</span>` : ""}` : ""}
  </article>`;
}

export function mount(root, { style = "flat", labels = {} } = {}) {
  const L = { pool: "Feeding pool", supply: "Your food", tray: "Shallows", hand: "Your hand", goals: "Round goals", ...labels };
  let T;
  const render = (S) => {
    const sel = S.selected, pend = S.pending;
    root.querySelector("#round").innerHTML = `Round <b>${S.round}</b> of 4 · <b>${S.cubesLeft}</b> actions left`;
    root.querySelector("#score").textContent = T.score();
    root.querySelector("#supply").innerHTML = `<h4>${L.supply}</h4><div class="foods">${Object.entries(S.food).map(([k, n]) => `<span class="food ${n ? "" : "zero"}" title="${FOODS[k].name}">${FOOD_SVG[k]}<b>${n}</b></span>`).join("")}</div>`;
    root.querySelector("#pool").innerHTML = `<h4>${L.pool}</h4><div class="dice">${S.pool.map((f, i) => `<button class="die ${pend?.row === "reef" ? "live" : ""}" data-die="${i}" aria-label="Take ${f}">${poolFaceHTML(f)}</button>`).join("")}</div>`;
    root.querySelector("#tray").innerHTML = `<h4>${L.tray}</h4><div class="tray">${S.tray.map((id, i) => cardHTML(id, style, { cls: `mini ${pend?.row === "river" ? "live" : ""}`, attrs: `data-tray="${i}"` })).join("")}<button class="deck ${pend?.row === "river" ? "live" : ""}" data-tray="deck">Deck<small>draw blind</small></button></div>`;
    root.querySelector("#goals").innerHTML = `<h4>${L.goals}</h4><ol class="goals">${S.goals.map((g, i) => `<li class="${i + 1 === S.round ? "now" : i + 1 < S.round ? "done" : ""}"><span>${g.text}</span><em>${g.scores.join(" · ")}</em></li>`).join("")}</ol><div class="bonus"><b>Bonus · ${S.bonus.name}</b><span>${S.bonus.text}</span><em>${S.bonus.tiers}</em></div>`;
    root.querySelector("#mat").innerHTML = Object.entries(HABITATS).map(([row, h]) => {
      const cards = S.board[row];
      const n = h.gains[cards.length];
      const slots = Array.from({ length: 5 }, (_, i) => {
        const b = cards[i];
        if (b) return `<div class="slot filled">${cardHTML(b.id, style, { placed: b, cls: `placed ${pend?.row === "marsh" && b.eggs < CARDS[b.id].eggs ? "live" : ""}`, attrs: `data-egg="${row}:${i}"` })}</div>`;
        const open = i === cards.length && sel && CARDS[sel].hab.includes(row);
        return `<div class="slot ${open ? "open" : ""}" data-slot="${row}"><span class="slot-cost">${EGG_COST[i] ? `${EGG_COST[i]}×${FOOD_SVG.egg}` : ""}</span><span class="slot-gain">+${h.gains[i + 1] ?? h.gains[5]}</span></div>`;
      }).join("");
      return `<section class="row row-${row} ${S.cubes[row] ? "used" : ""}"><button class="row-head" data-act="${row}"><b>${h.name}</b><span>${h.action}</span><em>${n} ${FOOD_SVG[h.icon]}</em><span class="cubes">${"●".repeat(S.cubes[row])}</span></button><div class="slots">${slots}</div></section>`;
    }).join("");
    root.querySelector("#hand").innerHTML = `<h4>${L.hand} <small>${S.hand.length}</small></h4><div class="hand">${S.hand.map((id) => cardHTML(id, style, { cls: `inhand ${sel === id ? "sel" : ""} ${T.canAfford(id) ? "" : "poor"}`, attrs: `data-hand="${id}"` })).join("")}</div>`;
    root.querySelector("#rivals").innerHTML = S.rivals.map((r) => `<div class="rival" style="--pc:${r.color}"><b>${r.name}</b><span>${r.score} pts · ${r.eggs} eggs · ${r.cards} cards · ${r.food} food</span><div class="rboard">${Object.entries(r.board).map(([row, ids]) => `<div class="rrow r-${row}">${ids.map((id) => `<i title="${CARDS[id].name}">${art(id, style)}</i>`).join("")}</div>`).join("")}</div></div>`).join("");
    root.querySelector("#log").innerHTML = S.log.slice(0, 7).map(([w, c, t]) => `<li>${w ? `<b style="color:${c}">${w}</b> ` : ""}${t}</li>`).join("");
    const toast = root.querySelector("#toast"); toast.textContent = S.toast; toast.hidden = !S.toast;
    root.querySelector("#play").classList.toggle("on", !!sel);
  };
  T = createTable(render);
  root.addEventListener("click", (e) => {
    const t = e.target.closest("[data-die],[data-tray],[data-egg],[data-hand],[data-slot],[data-act],#play,#reroll");
    if (!t) return;
    if (t.dataset.die) T.takeDie(+t.dataset.die);
    else if (t.dataset.tray) T.draw(t.dataset.tray === "deck" ? "deck" : +t.dataset.tray);
    else if (t.dataset.egg) { const [r, i] = t.dataset.egg.split(":"); if (T.state.pending?.row === "marsh") T.layEgg(r, +i); }
    else if (t.dataset.hand) T.select(t.dataset.hand);
    else if (t.dataset.slot) T.playTo(t.dataset.slot);
    else if (t.dataset.act) T.action(t.dataset.act);
    else if (t.id === "reroll") T.reroll();
    else if (t.id === "play") T.state.toast = "Click a card in your hand, then a lit space.", render(T.state);
  });
  render(T.state);
  return T;
}

export const SKELETON = `
<div class="table">
  <header class="bar"><h1 class="brand">Finspan</h1><p id="round"></p><p class="you">You · <b id="score"></b> pts</p><button id="play" class="btn">Play a creature</button></header>
  <aside class="side"><div id="rivals"></div><h4>Log</h4><ol id="log"></ol></aside>
  <section class="top"><div id="pool"></div><div id="supply"></div><div id="tray"></div><div id="goals"></div></section>
  <main id="mat"></main>
  <section id="hand"></section>
  <p id="toast" role="status" hidden></p>
</div>`;

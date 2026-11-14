// Shared tile art + mock game state for the three Ra design prototypes.
// Glyphs are original line/shape icons on a 48x48 grid, drawn with currentColor.
const S = 'fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"';
const F = 'fill="currentColor"';
window.TILES = {
  ra:        { name: "Ra", cat: "ra", g: `<circle cx="24" cy="24" r="9" ${F}/><g ${S}><path d="M24 4v6M24 38v6M4 24h6M38 24h6M10 10l4 4M34 34l4 4M38 10l-4 4M14 34l-4 4"/></g>` },
  pharaoh:   { name: "Pharaoh", cat: "pharaoh", g: `<path ${F} d="M24 5c-9 0-14 7-14 16v17h8v-9a6 6 0 0 1 12 0v9h8V21c0-9-5-16-14-16z"/><path ${F} d="M21.5 33h5v10h-5z"/>` },
  nile:      { name: "Nile", cat: "nile", g: `<g ${S}><path d="M5 19q4.75-7 9.5 0t9.5 0 9.5 0 9.5 0"/><path d="M5 31q4.75-7 9.5 0t9.5 0 9.5 0 9.5 0"/></g>` },
  flood:     { name: "Flood", cat: "flood", g: `<g ${S}><path d="M5 14q4.75-6 9.5 0t9.5 0 9.5 0 9.5 0"/><path d="M5 25q4.75-6 9.5 0t9.5 0 9.5 0 9.5 0"/><path d="M5 36q4.75-6 9.5 0t9.5 0 9.5 0 9.5 0"/></g>` },
  gold:      { name: "Gold", cat: "gold", g: `<circle cx="11" cy="24" r="7.5" ${F}/><circle cx="24" cy="24" r="7.5" ${F}/><circle cx="37" cy="24" r="7.5" ${F}/>` },
  god:       { name: "God", cat: "god", g: `<g ${S}><path d="M5 22q19-15 38 0q-19 12-38 0z"/><path d="M6 12q18-8 36 0"/><path d="M24 30v10M30 30q2 11 12 8"/></g><circle cx="24" cy="21.5" r="5" ${F}/>` },
  art:       { name: "Art", cat: "civ", g: `<path ${F} d="M18 6h12v5c0 4 7 8 7 17s-6 14-13 14-13-5-13-14 7-13 7-17z"/>` },
  religion:  { name: "Religion", cat: "civ", g: `<g ${S} stroke-width="4.4"><ellipse cx="24" cy="13" rx="6" ry="8"/><path d="M24 21v22M13 28h22"/></g>` },
  writing:   { name: "Writing", cat: "civ", g: `<g ${S}><path d="M12 8h20a4 4 0 0 1 4 4v28H16a4 4 0 0 1-4-4z"/><path d="M18 16h12M18 23h12M18 30h7"/></g>` },
  agriculture:{ name: "Agriculture", cat: "civ", g: `<g ${S}><path d="M24 44V14"/></g><g ${F}><ellipse cx="24" cy="9" rx="4" ry="6"/><ellipse cx="16" cy="18" rx="4" ry="6.5" transform="rotate(-35 16 18)"/><ellipse cx="32" cy="18" rx="4" ry="6.5" transform="rotate(35 32 18)"/><ellipse cx="16" cy="29" rx="4" ry="6.5" transform="rotate(-35 16 29)"/><ellipse cx="32" cy="29" rx="4" ry="6.5" transform="rotate(35 32 29)"/></g>` },
  astronomy: { name: "Astronomy", cat: "civ", g: `<path ${F} d="M24 5l5.3 11.6 12.7 1.4-9.5 8.6 2.7 12.4L24 32.6 12.8 39l2.7-12.4L6 18l12.7-1.4z"/>` },
  sphinx:    { name: "Sphinx", cat: "mon", g: `<path ${F} d="M4 40v-7h13v-9c0-5 3-9 8-9s8 4 8 9v2h5v7h6v7z"/><circle cx="25" cy="11" r="5" ${F}/>` },
  pyramids:  { name: "Pyramids", cat: "mon", g: `<path ${F} d="M3 40L19 11l8.5 15 3.5-6 14 20z"/>` },
  obelisks:  { name: "Obelisks", cat: "mon", g: `<path ${F} d="M10 42l2-30 4-6 4 6 2 30zM27 42l2-24 4-6 4 6 2 24z"/>` },
  statues:   { name: "Statues", cat: "mon", g: `<g ${F}><path d="M6 42V24h3v-6a5 5 0 0 1 10 0v6h3v18z"/><path d="M26 42V24h3v-6a5 5 0 0 1 10 0v6h3v18z"/><circle cx="14" cy="9" r="4"/><circle cx="34" cy="9" r="4"/></g>` },
  mortuary:  { name: "Mortuary", cat: "mon", g: `<path ${F} d="M3 42v-7h8v-7h8v-7h10v7h8v7h8v7H28V31h-8v11z"/><path ${F} d="M19 14h10v4H19z"/>` },
  shrine:    { name: "Shrine", cat: "mon", g: `<path ${F} d="M9 42V20h30v22H29V29h-10v13zM6 10h36l-3 7H9z"/>` },
  temple:    { name: "Temple", cat: "mon", g: `<path ${F} d="M3 42L7 10h11l2 15h8l2-15h11l4 32H29V31H19v11z"/>` },
  steppyramid:{ name: "Step Pyramid", cat: "mon", g: `<path ${F} d="M3 42v-8h6v-8h6v-8h6v-8h6v8h6v8h6v8h6v8z"/>` },
  funeral:   { name: "Funeral", cat: "dis", hits: "pharaoh", g: `<path ${F} d="M24 4c7 0 10 5 10 12 0 11-4 28-10 28S14 27 14 16C14 9 17 4 24 4z"/><g fill="none" stroke="var(--tile-bg,#fff)" stroke-width="2.6"><path d="M15 22h18M17 31h14"/></g>` },
  drought:   { name: "Drought", cat: "dis", hits: "nile", g: `<circle cx="24" cy="15" r="8" ${F}/><g ${S}><path d="M5 34h38M13 34l5 9M27 34l-4 9M35 34l4 7"/></g>` },
  war:       { name: "War", cat: "dis", hits: "civ", g: `<g ${S} stroke-width="4.6"><path d="M9 9l30 30M39 9L9 39"/></g><g ${S}><path d="M7 17l10-10M41 17L31 7"/></g>` },
  earthquake:{ name: "Earthquake", cat: "dis", hits: "mon", g: `<g ${S} stroke-width="4"><path d="M26 3l-8 12 10 7-10 9 9 6-5 8"/></g><g ${F}><path d="M5 34h8v8H5zM35 30h8v12h-8z"/></g>` },
};

window.tileHTML = function (id, extra = "") {
  const t = TILES[id];
  return `<div class="tile c-${t.cat} ${extra}" title="${t.name}"><svg viewBox="0 0 48 48" aria-hidden="true">${t.g}</svg><span class="tn">${t.name}</span></div>`;
};

window.MOCK = {
  epoch: 2, raSpaces: 8, raCount: 5, centerDisk: 6,
  auction: ["pharaoh", "nile", "gold", "pyramids", "religion", "war", null, null],
  players: [
    { name: "You", me: true, turn: true, color: "#e2574c", disks: [{ v: 13 }, { v: 8 }, { v: 5, used: true }, { v: 2 }],
      hold: [["pharaoh", 3], ["nile", 4], ["flood", 1], ["god", 2], ["gold", 1], ["art", 1], ["writing", 1], ["astronomy", 1], ["sphinx", 2], ["obelisks", 1], ["temple", 1]] },
    { name: "Nefertari", color: "#2a9d8f", disks: [{ v: 12 }, { v: 9, used: true }, { v: 4, used: true }, { v: 3 }],
      hold: [["pharaoh", 5], ["nile", 2], ["gold", 2], ["agriculture", 1], ["religion", 1], ["pyramids", 3], ["statues", 1]] },
    { name: "Khufu", color: "#e9a23b", disks: [{ v: 11 }, { v: 10 }, { v: 7, used: true }, { v: 1, used: true }],
      hold: [["pharaoh", 1], ["nile", 6], ["flood", 2], ["god", 1], ["art", 1], ["steppyramid", 2], ["shrine", 1], ["mortuary", 1]] },
  ],
  log: ["Khufu drew a <b>Pyramids</b> tile.", "Nefertari drew <b>Ra</b> — auction!", "Khufu won 4 tiles with sun <b>7</b>.", "You drew a <b>War</b> tile."],
};

const boat = `<svg class="boat" viewBox="0 0 64 40" aria-hidden="true"><path fill="currentColor" d="M4 22c8 6 14 8 28 8s20-2 28-8c-2 10-10 16-28 16S6 32 4 22z"/><circle cx="32" cy="12" r="9" fill="var(--sun,#f6a623)"/><path d="M32 22v6" stroke="currentColor" stroke-width="3"/></svg>`;

window.raTrackHTML = function () {
  const m = MOCK; let h = "";
  for (let i = 0; i < m.raSpaces; i++) {
    const last = i === m.raSpaces - 1;
    h += `<div class="rs ${i < m.raCount ? "on" : ""} ${last ? "end" : ""}">${i < m.raCount ? `<svg viewBox="0 0 48 48">${TILES.ra.g}</svg>` : last ? `<span class="ep">⏳</span>` : ""}${i === m.raCount - 1 ? boat : ""}</div>`;
  }
  return `<div class="ratrack" aria-label="Ra track">${h}</div>`;
};
window.auctionHTML = function () {
  return `<div class="auction" aria-label="Auction track">${MOCK.auction.map((t, i) => `<div class="slot">${t ? tileHTML(t, i === 5 ? "new" : "") : ""}</div>`).join("")}</div>`;
};
window.diskHTML = (d, extra = "") => `<span class="disk ${d.used ? "used" : ""} ${extra}">${d.used ? "" : d.v}</span>`;
window.playerHTML = function (p) {
  return `<section class="player ${p.me ? "me" : ""} ${p.turn ? "turn" : ""}" style="--pc:${p.color}">
    <header><span class="avatar">${p.name[0]}</span><span class="pname">${p.name}</span>${p.turn ? '<span class="turnflag">Taking a turn</span>' : ""}<span class="disks">${p.disks.map(d => diskHTML(d)).join("")}</span></header>
    <div class="hold">${p.hold.map(([id, n]) => `<span class="hg">${tileHTML(id)}${n > 1 ? `<b>×${n}</b>` : ""}</span>`).join("")}</div>
  </section>`;
};
window.actionsHTML = () => `<div class="actions">
  <button class="act draw"><span>Draw a tile</span><small>from the bag</small></button>
  <button class="act invoke"><span>Invoke Ra</span><small>start an auction</small></button>
  <button class="act god"><span>Spend a God</span><small>take any 1 tile</small></button></div>`;
window.logHTML = () => `<ul class="log">${MOCK.log.map(l => `<li>${l}</li>`).join("")}</ul>`;
window.epochHTML = () => `<div class="epoch">${[1, 2, 3].map(e => `<i class="${e === MOCK.epoch ? "cur" : e < MOCK.epoch ? "done" : ""}">${["I", "II", "III"][e - 1]}</i>`).join("")}<span>Epoch ${MOCK.epoch} of 3</span></div>`;
window.sunHTML = () => `<div class="centersun"><small>Sun on the board</small>${diskHTML({ v: MOCK.centerDisk }, "big")}</div>`;

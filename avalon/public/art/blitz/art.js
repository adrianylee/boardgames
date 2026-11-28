// Card art in the rubber-stamp pop-art style: a farm boy (red and blue cards) and a farm girl (yellow and green cards)
// drawn as 1930s rubber-hose characters, plus one stamped motif per deck. Everything is defined once as SVG symbols
// in a hidden sprite and reused with <use>, so a full table of cards stays cheap to redraw.
import { DECKS, colorOf, valueOf, deckOf, isBoy } from "./rules.js";

export const SUIT = ["#ec3b2f", "#2f5fe0", "#ffc72c", "#1faa59"];
export const SUIT_NAME = ["Red", "Blue", "Yellow", "Green"];
export const SEAT = ["#ec3b2f", "#2f5fe0", "#1faa59", "#ff7b1c", "#7a3fe0", "#13b3a8", "#ff4fa0", "#8a5a2b"];
export const MOTIF = ["pump", "carriage", "pail", "plow", "windmill", "lantern", "churn", "barn"];

const SK = "#ffc49a", HAT = "#2a2160", CR = "#fff1d0", PK = "#ff7fb6";
const eye = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="4.2" ry="6.2" fill="#fff"/><ellipse cx="${x + 0.9}" cy="${y + 1.4}" rx="2.4" ry="4" fill="#111" stroke="none"/><path d="M${x + 0.9} ${y + 1.4}l2.4-2.3v2.3z" fill="#fff" stroke="none"/>`;
const hose = (d, c, w = 6) => `<path d="${d}" fill="none" stroke="#111" stroke-width="${w + 5}"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const glove = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-6 5Q0 12 6 5Z" fill="#fff"/><circle r="7" fill="#fff"/><path d="M-3 -1.5v-3.2M0 -2v-3.8M3 -1.5v-3.2" fill="none" stroke-width="1.5"/></g>`;
const face = `${eye(-8, -58)}${eye(8, -58)}<circle cx="-15" cy="-47" r="4" fill="${PK}" stroke="none"/><circle cx="15" cy="-47" r="4" fill="${PK}" stroke="none"/><path d="M-8 -45Q0 -34 8 -45Z" fill="#111" stroke-width="2"/><path d="M-4 -41q4 3 8 0" fill="#ff5b73" stroke="none"/>`;
const ink = (s) => `<g stroke="#111" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${s}</g>`;

// Origin is the bottom middle of the art window; figures stand about 100 units tall.
const BOY = ink(`
  ${hose("M-22 -22Q-38 -12 -34 4", SK, 7)}
  <path d="M-28 0Q-30 -34 -14 -36H14Q30 -34 28 0Z" fill="currentColor"/>
  <path d="M-12 -35L-9 0M12 -35L9 0" stroke="#fff1d0" stroke-width="5"/><path d="M-12 -35L-9 0M12 -35L9 0" fill="none" stroke-width="1.4"/>
  <circle cx="-9" cy="-12" r="2.4" fill="#ffe600" stroke-width="1.5"/><circle cx="9" cy="-12" r="2.4" fill="#ffe600" stroke-width="1.5"/>
  ${hose("M22 -26Q40 -40 36 -62", SK, 7)}${glove(36, -66, 10)}
  <circle cx="0" cy="-55" r="22" fill="${SK}"/>
  <path d="M-20 -62Q-14 -74 0 -73Q14 -74 20 -62Q12 -66 6 -62Q0 -67 -6 -62Q-12 -66 -20 -62Z" fill="#ffb347"/>
  <ellipse cx="0" cy="-73" rx="31" ry="6.5" fill="${HAT}"/>
  <path d="M-16 -74V-90Q0 -96 16 -90V-74Z" fill="${HAT}"/><path d="M-16 -78H16" stroke="currentColor" stroke-width="3.4"/>
  ${face}`);

const GIRL = ink(`
  <path d="M-25 -48Q-38 -32 -30 -18" fill="none" stroke="#111" stroke-width="10"/><path d="M-25 -48Q-38 -32 -30 -18" fill="none" stroke="#c9782f" stroke-width="5.5"/>
  <path d="M25 -48Q38 -32 30 -18" fill="none" stroke="#111" stroke-width="10"/><path d="M25 -48Q38 -32 30 -18" fill="none" stroke="#c9782f" stroke-width="5.5"/>
  <path d="M-30 -20l-7 -5v10zM-30 -20l7 -5v10z" fill="currentColor" stroke-width="2"/><path d="M30 -20l-7 -5v10zM30 -20l7 -5v10z" fill="currentColor" stroke-width="2"/>
  ${hose("M-20 -24Q-34 -18 -30 2", SK, 7)}
  <path d="M-30 0Q-26 -36 -12 -36H12Q26 -36 30 0Z" fill="currentColor"/>
  <path d="M-12 0Q-13 -22 -9 -30H9Q13 -22 12 0Z" fill="#fff"/><path d="M-9 -30Q0 -26 9 -30" fill="none" stroke-width="2"/>
  ${hose("M20 -28Q38 -40 35 -63", SK, 7)}${glove(35, -67, 8)}
  <path d="M-27 -50Q-30 -86 0 -88Q30 -86 27 -50Q22 -70 0 -72Q-22 -70 -27 -50Z" fill="${CR}"/>
  <circle cx="0" cy="-55" r="21" fill="${SK}"/>
  <path d="M-19 -62Q-12 -73 0 -71Q12 -73 19 -62Q10 -66 0 -64Q-10 -66 -19 -62Z" fill="#c9782f"/>
  <path d="M-25 -66Q-27 -92 0 -93Q27 -92 25 -66Q20 -80 0 -80Q-20 -80 -25 -66Z" fill="${CR}"/>
  <path d="M-14 -36q14 7 28 0" fill="none" stroke="currentColor" stroke-width="4"/>
  ${face}`);

// Deck motifs, each a small stamp on a 40x40 grid, keylined in navy.
const M = {
  pump: `<rect x="13" y="12" width="12" height="24" rx="2" fill="#2f5fe0"/><path d="M25 16h8v5" fill="none" stroke-width="3.4"/><path d="M13 15L4 8" stroke-width="3.4"/><circle cx="4" cy="8" r="2.5" fill="#ffc72c"/><rect x="11" y="8" width="16" height="5" rx="2" fill="#ffc72c"/><path d="M33 24q2 4 0 6" fill="#3fd6ff" stroke-width="2"/>`,
  carriage: `<path d="M8 10h22l3 14H6z" fill="#ec3b2f"/><path d="M6 10h28" stroke-width="3.4"/><circle cx="11" cy="29" r="6.5" fill="#fffaf0"/><circle cx="29" cy="29" r="6.5" fill="#fffaf0"/><path d="M11 23v12M5 29h12M29 23v12M23 29h12" stroke-width="1.6"/>`,
  pail: `<path d="M9 14h22l-3 22H12z" fill="#ffc72c"/><path d="M9 14Q20 -2 31 14" fill="none" stroke-width="2.6"/><path d="M11 22h18" stroke-width="2"/><ellipse cx="20" cy="14" rx="11" ry="3" fill="#3fd6ff"/>`,
  plow: `<path d="M4 12L24 22" stroke-width="3.4"/><path d="M3 9l4 6" stroke-width="3"/><path d="M20 18l12 4-4 12-12-6z" fill="#1faa59"/><path d="M28 34l8 0" stroke-width="3"/><circle cx="12" cy="30" r="5" fill="#fffaf0"/>`,
  windmill: `<path d="M15 36l2-18h6l2 18z" fill="#ff7b1c"/><g transform="translate(20 16)"><path d="M0 0L-3 -15h6zM0 0L15 -3v6zM0 0L3 15h-6zM0 0L-15 3v-6z" fill="#fffaf0"/><circle r="2.8" fill="#ff4fa0"/></g>`,
  lantern: `<path d="M14 9h12" stroke-width="3"/><path d="M20 4v5" stroke-width="2.6"/><rect x="12" y="11" width="16" height="22" rx="4" fill="#ffc72c"/><path d="M20 15q5 6 0 12q-5 -6 0 -12z" fill="#ff7b1c" stroke-width="1.8"/><path d="M11 34h18" stroke-width="3.4"/>`,
  churn: `<path d="M11 14h18l-2 22H13z" fill="#7a3fe0"/><path d="M20 2v14" stroke-width="3"/><path d="M15 6h10" stroke-width="3"/><path d="M11 22h18M12 30h16" stroke-width="2"/><ellipse cx="20" cy="14" rx="9" ry="2.6" fill="#fffaf0"/>`,
  barn: `<path d="M5 18L20 6l15 12v18H5z" fill="#ec3b2f"/><rect x="14" y="22" width="12" height="14" fill="#fffaf0"/><path d="M14 22l12 14M26 22L14 36" stroke-width="2"/><path d="M17 14h6" stroke-width="2.4"/>`,
};

export function spriteSVG() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <symbol id="boy" viewBox="-46 -100 92 104" overflow="visible">${BOY}</symbol>
    <symbol id="girl" viewBox="-46 -100 92 104" overflow="visible">${GIRL}</symbol>
    ${MOTIF.map((m) => `<symbol id="m-${m}" viewBox="0 0 40 40"><g stroke="#1d1838" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${M[m]}</g></symbol>`).join("")}
    <symbol id="burst" viewBox="-50 -50 100 100"><polygon points="${starPts(48, 34, 12)}"/></symbol>
  </defs></svg>`;
}
function starPts(r1, r2, n) {
  return Array.from({ length: n * 2 }, (_, i) => { const a = (Math.PI * i) / n - Math.PI / 2, r = i % 2 ? r2 : r1; return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`; }).join(" ");
}

export const motifSVG = (deck, cls = "mot") => `<svg class="${cls}" viewBox="0 0 40 40" aria-hidden="true"><use href="#m-${MOTIF[deck]}"/></svg>`;
export const figureSVG = (boy, color, cls = "fig") => `<svg class="${cls}" viewBox="-46 -100 92 104" style="color:${color}" aria-hidden="true"><use href="#${boy ? "boy" : "girl"}" x="-46" y="-100" width="92" height="104"/></svg>`;
export const cardLabel = (id) => `${SUIT_NAME[colorOf(id)]} ${valueOf(id)} (${DECKS[deckOf(id)].name} deck)`;

// One face-up card. `attrs` is extra markup for the element (data attributes for drag and drop).
export function cardHTML(id, cls = "", attrs = "") {
  if (id == null) return "";
  if (id < 0) return `<div class="card back ${cls}" ${attrs}></div>`;
  const c = colorOf(id), v = valueOf(id), d = deckOf(id);
  return `<div class="card face s${c} ${DECKS[d].set === 2 ? "set2" : ""} ${cls}" style="--suit:${SUIT[c]}" aria-label="${cardLabel(id)}" ${attrs}>`
    + `<b class="n tl">${v}</b><b class="n br">${v}</b>${figureSVG(isBoy(id), SUIT[c])}${motifSVG(d)}${DECKS[d].set === 2 ? '<i class="mk">II</i>' : ""}</div>`;
}
// A card back. The first set has pink dotted backs, the second set teal striped backs marked II.
export function backHTML(deck, cls = "", attrs = "") {
  const set2 = DECKS[deck]?.set === 2;
  return `<div class="card back ${set2 ? "set2" : "set1"} ${cls}" ${attrs}><svg class="bk" viewBox="-50 -50 100 100" aria-hidden="true"><use href="#burst" class="burst" x="-50" y="-50" width="100" height="100"/>`
    + `<svg x="-26" y="-26" width="52" height="52" viewBox="0 0 40 40"><use href="#m-${MOTIF[deck] ?? "pump"}"/></svg></svg>${set2 ? '<i class="mk">II</i>' : ""}</div>`;
}

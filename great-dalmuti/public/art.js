// Original 2D court art for The Great Dalmuti: twelve court characters and a Jester on parchment cards,
// class hats from crown to straw hat, seat backs from throne to crate, and the card back.
// Everything is flat-filled inline SVG, so any number of cards on screen share nothing but one clipPath.

export const RANK_NAMES = { 1: "Dalmuti", 2: "Archbishop", 3: "Earl Marshal", 4: "Baroness", 5: "Abbess", 6: "Knight", 7: "Seamstress", 8: "Mason", 9: "Cook", 10: "Shepherdess", 11: "Stonecutter", 12: "Peasants", 13: "Jester" };
export const CLASSES = ["Greater Dalmuti", "Lesser Dalmuti", "Merchant", "Lesser Peon", "Greater Peon"];
export const CLASS_KEY = { "Greater Dalmuti": "gd", "Lesser Dalmuti": "ld", Merchant: "m", "Lesser Peon": "lp", "Greater Peon": "gp" };
export const CLASS_COLOR = { gd: "#e2b13c", ld: "#9a62c7", m: "#3d9aa3", lp: "#8f9a4c", gp: "#b98a4e" };
export const CLASS_SHORT = { gd: "Crown", ld: "Coronet", m: "Feathered cap", lp: "Hood", gp: "Straw hat" };

const TIER = { 1: "#c99a2e", 2: "#6d3a9c", 3: "#b0302f", 4: "#2c61a8", 5: "#44404c", 6: "#66727f", 7: "#c0527a", 8: "#7f5a3a", 9: "#cf7f25", 10: "#4b8a4a", 11: "#7d7568", 12: "#8a6a3c", 13: "#d94a8c" };
export const tierColor = (r) => TIER[r] ?? TIER[13];
const INK = "#2a1a12", SKIN = "#f1c79c";
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const head = (skin = SKIN, extra = "") => `<circle cx="50" cy="56" r="11" fill="${skin}" stroke="${INK}" stroke-width="1.2"/><circle cx="46" cy="55" r="1.3" fill="${INK}"/><circle cx="54" cy="55" r="1.3" fill="${INK}"/><path d="M46.5 61 q3.5 3 7 0" fill="none" stroke="${INK}" stroke-width="1.2" stroke-linecap="round"/>${extra}`;
const body = (robe, extra = "") => `<path d="M16 100 C18 80 34 72 50 72 C66 72 82 80 84 100Z" fill="${robe}" stroke="${INK}" stroke-width="1.2"/>${extra}`;
const stroke = `stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"`;

// Each character is drawn inside the 72 x 82 arch window (x 14..86, y 18..100) of a card.
const FIGURES = {
  1: () => body("#b0302f", `<path d="M30 74 Q50 86 70 74 L66 84 Q50 94 34 84Z" fill="#fff" ${stroke}/><g fill="${INK}"><circle cx="40" cy="82" r="1.2"/><circle cx="50" cy="86" r="1.2"/><circle cx="60" cy="82" r="1.2"/></g>`)
    + head(SKIN, `<path d="M42 61 q8 5 16 0 q-3 7 -8 7 q-5 0 -8 -7z" fill="#f4f1ea" ${stroke}/>`)
    + `<path d="M37 47 L39 33 L45 41 L50 30 L55 41 L61 33 L63 47Z" fill="#e9b93f" stroke="#7a5510" stroke-width="1.3" stroke-linejoin="round"/><circle cx="50" cy="38" r="2.2" fill="#c0312c"/><circle cx="41.5" cy="43" r="1.5" fill="#2c61a8"/><circle cx="58.5" cy="43" r="1.5" fill="#3d9a5a"/>`,
  2: () => body("#6d3a9c", `<path d="M40 73 L50 90 L60 73" fill="none" stroke="#f4efe4" stroke-width="5" stroke-linejoin="round"/><path d="M50 82 v12" stroke="#e9b93f" stroke-width="2"/>`)
    + head() + `<path d="M39 47 Q50 12 61 47Z" fill="#f4eccc" ${stroke}/><path d="M40 44 H60" stroke="#c99a2e" stroke-width="3"/><path d="M50 22 v14 M45 28 h10" stroke="#c99a2e" stroke-width="2.2" stroke-linecap="round"/>`,
  3: () => body("#b0302f", `<path d="M50 72 V100 M34 80 L50 94 L66 80" fill="none" stroke="#e9b93f" stroke-width="3"/><circle cx="50" cy="86" r="4" fill="#e9b93f" ${stroke}/>`)
    + head() + `<path d="M40 49 Q50 33 60 49Z" fill="#33333d" ${stroke}/><ellipse cx="50" cy="48" rx="18" ry="4" fill="#33333d" ${stroke}/><path d="M61 42 Q74 32 72 20 Q66 32 58 38Z" fill="#f4f1ea" ${stroke}/><path d="M72 98 L76 72" stroke="#e9b93f" stroke-width="3" stroke-linecap="round"/>`,
  4: () => body("#2c61a8", `<path d="M30 76 Q50 90 70 76" fill="none" stroke="#e9b93f" stroke-width="3"/><circle cx="50" cy="86" r="2.5" fill="#e9b93f"/>`)
    + head() + `<path d="M43 48 L51 14 L58 48Z" fill="#c0527a" ${stroke}/><path d="M51 14 Q70 24 66 56 Q62 34 53 20Z" fill="#fff" fill-opacity=".85" ${stroke}/><path d="M43 48 H58" stroke="#e9b93f" stroke-width="2.4"/>`,
  5: () => body("#2a2830", `<path d="M44 74 Q50 82 56 74" fill="#f4efe4"/><path d="M50 80 v12 M45 84 h10" stroke="#e9b93f" stroke-width="2.2" stroke-linecap="round"/>`)
    + `<path d="M37 70 Q36 44 50 44 Q64 44 63 70Z" fill="#f4efe4" ${stroke}/>` + head(SKIN) + `<path d="M35 62 Q33 38 50 38 Q67 38 65 62 Q64 50 58 48 Q50 44 42 48 Q36 50 35 62Z" fill="#2a2830" ${stroke}/>`,
  6: () => body("#8a929c", `<path d="M36 74 L50 98 L64 74Z" fill="#f4f1ea" ${stroke}/><path d="M50 78 v16 M43 86 h14" stroke="#b0302f" stroke-width="3"/>`)
    + `<path d="M38 62 V46 Q50 30 62 46 V62 Q50 70 38 62Z" fill="#aab2bd" ${stroke}/><rect x="40" y="49" width="20" height="4" rx="1.5" fill="${INK}"/><path d="M50 53 V64" stroke="${INK}" stroke-width="1.3"/><path d="M50 33 Q62 18 72 26 Q62 26 56 36Z" fill="#b0302f" ${stroke}/><path d="M74 100 V68" stroke="#d6dbe2" stroke-width="3" stroke-linecap="round"/>`,
  7: () => body("#c0527a", `<path d="M34 78 Q50 70 66 78" fill="none" stroke="#f4eccc" stroke-width="4"/>`)
    + head() + `<path d="M38 56 Q36 40 50 40 Q64 40 62 56 Q58 48 50 48 Q42 48 38 56Z" fill="#f4eccc" ${stroke}/><g fill="#b0302f"><circle cx="43" cy="44" r="1.4"/><circle cx="50" cy="43" r="1.4"/><circle cx="57" cy="44" r="1.4"/></g><path d="M68 78 L80 96" stroke="#d6dbe2" stroke-width="2" stroke-linecap="round"/><path d="M68 78 Q60 70 66 66 Q74 66 70 74" fill="none" stroke="#b0302f" stroke-width="1.4"/>`,
  8: () => body("#7f5a3a", `<path d="M36 76 H64 L68 100 H32Z" fill="#b98a56" ${stroke}/>`)
    + head() + `<path d="M39 49 Q50 36 61 49Z" fill="#6b5b49" ${stroke}/><path d="M38 49 H64" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/><path d="M68 92 L80 82 L84 90 L72 98Z" fill="#aab2bd" ${stroke}/><path d="M70 96 L66 100" stroke="#6b5b49" stroke-width="3" stroke-linecap="round"/>`,
  9: () => body("#f4f1ea", `<path d="M40 73 L50 82 L60 73 L56 80 L50 86 L44 80Z" fill="#b0302f" ${stroke}/><path d="M30 94 L70 94" stroke="#d8d2c2" stroke-width="2"/>`)
    + head(SKIN, `<circle cx="42.5" cy="59" r="2.6" fill="#e58a8a" fill-opacity=".7"/><circle cx="57.5" cy="59" r="2.6" fill="#e58a8a" fill-opacity=".7"/>`)
    + `<g fill="#fff" ${stroke}><circle cx="42" cy="40" r="7"/><circle cx="58" cy="40" r="7"/><circle cx="50" cy="35" r="8.5"/><path d="M41 49 V42 H59 V49Z"/></g><path d="M72 100 L78 76" stroke="#8a5a2a" stroke-width="3" stroke-linecap="round"/><ellipse cx="79" cy="72" rx="4" ry="5.5" fill="#b98a56" ${stroke}/>`,
  10: () => body("#4b8a4a", `<path d="M36 76 H64" stroke="#e9d9a5" stroke-width="4"/>`)
    + head() + `<ellipse cx="50" cy="47" rx="22" ry="5" fill="#e3c470" ${stroke}/><path d="M39 47 Q50 32 61 47Z" fill="#edd388" ${stroke}/><path d="M39 45 H61" stroke="#b0302f" stroke-width="2.6"/><path d="M76 100 V66 Q76 56 68 58" fill="none" stroke="#8a5a2a" stroke-width="3" stroke-linecap="round"/><g ${stroke}><circle cx="22" cy="90" r="5" fill="#f4f1ea"/><circle cx="28" cy="92" r="5" fill="#f4f1ea"/><circle cx="25" cy="87" r="5" fill="#f4f1ea"/><circle cx="19" cy="88" r="3" fill="#33333d"/></g>`,
  11: () => body("#7d7568", `<path d="M34 94 H66" stroke="#5c564c" stroke-width="3"/>`)
    + head() + `<path d="M37 62 Q35 40 50 40 Q65 40 63 62 Q58 49 50 49 Q42 49 37 62Z" fill="#5c564c" ${stroke}/><path d="M16 100 V86 H36 V100Z" fill="#b8b3a6" ${stroke}/><path d="M16 92 H36 M26 86 V92" stroke="#7d7568" stroke-width="1"/><path d="M68 98 L74 74" stroke="#8a5a2a" stroke-width="3" stroke-linecap="round"/><path d="M70 74 L82 72" stroke="#aab2bd" stroke-width="4" stroke-linecap="round"/>`,
  12: () => body("#8a6a3c", `<rect x="40" y="82" width="9" height="9" fill="#c9a463" ${stroke}/><path d="M36 76 H64" stroke="#5c4526" stroke-width="3"/>`)
    + head() + `<ellipse cx="50" cy="47" rx="19" ry="4.5" fill="#d9bb68" ${stroke}/><path d="M40 47 Q50 36 60 47Z" fill="#e3c97e" ${stroke}/><path d="M52 41 l3 4" stroke="${INK}" stroke-width="1"/><path d="M78 100 V62 M72 62 V54 M78 62 V52 M84 62 V54 M72 62 H84" fill="none" stroke="#6b4a2a" stroke-width="2.2" stroke-linecap="round"/>`,
  13: () => `<path d="M16 100 C18 80 34 72 50 72 C66 72 82 80 84 100Z" fill="#d94a8c" ${stroke}/><path d="M50 72 C66 72 82 80 84 100 H50Z" fill="#3aa6b9" ${stroke}/><g fill="#f4d34a" ${stroke}><path d="M38 86 l5 -6 l5 6 l-5 6z"/><path d="M52 90 l5 -6 l5 6 l-5 6z"/></g>`
    + head("#f7d5b4", `<path d="M44 59 q6 7 12 0" fill="#fff" ${stroke}/>`)
    + `<path d="M40 49 Q50 38 60 49Z" fill="#f4d34a" ${stroke}/><path d="M40 49 Q26 40 24 58 Q32 52 42 52Z" fill="#d94a8c" ${stroke}/><path d="M60 49 Q74 40 76 58 Q68 52 58 52Z" fill="#3aa6b9" ${stroke}/><circle cx="24" cy="59" r="3.2" fill="#f4d34a" ${stroke}/><circle cx="76" cy="59" r="3.2" fill="#f4d34a" ${stroke}/><circle cx="50" cy="38" r="3" fill="#f4d34a" ${stroke}/>`,
};

export function cardSvg(rank, { cls = "" } = {}) {
  const t = tierColor(rank), name = RANK_NAMES[rank] ?? "?", jest = rank === 13, label = jest ? "J" : String(rank);
  const sub = jest ? "wild, or 13 alone" : rank === 12 ? "12 of 12" : `${rank} of ${rank}`;
  const badge = (x, y, turn) => `<g transform="translate(${x} ${y})${turn ? " rotate(180)" : ""}"><circle r="11" fill="${t}" stroke="${INK}" stroke-width="1.6"/><text y="5.2" text-anchor="middle" font-size="${label.length > 1 ? 12 : 14}" font-weight="700" fill="#fff" font-family="Almendra, Georgia, serif">${label}</text></g>`;
  return `<svg class="card-svg ${cls}" viewBox="0 0 100 140" role="img" aria-label="${esc(name)}, rank ${jest ? "13 alone, wild in a set" : rank}" xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="gd-win"><path d="M14 100 V36 Q14 18 50 18 Q86 18 86 36 V100Z"/></clipPath></defs>
<rect x="1.5" y="1.5" width="97" height="137" rx="9" fill="#f6ebd0" stroke="${INK}" stroke-width="2.2"/><rect x="5.5" y="5.5" width="89" height="129" rx="6" fill="none" stroke="${t}" stroke-width="2"/>
<path d="M14 100 V36 Q14 18 50 18 Q86 18 86 36 V100Z" fill="${t}" fill-opacity=".26"/>
<g clip-path="url(#gd-win)"><circle cx="50" cy="64" r="44" fill="${t}" fill-opacity=".18"/><g stroke="${t}" stroke-opacity=".35" stroke-width="1.4"><path d="M50 64 L50 10 M50 64 L14 22 M50 64 L86 22 M50 64 L6 56 M50 64 L94 56"/></g>${(FIGURES[rank] ?? FIGURES[13])()}</g>
<path d="M14 100 V36 Q14 18 50 18 Q86 18 86 36 V100Z" fill="none" stroke="${INK}" stroke-width="1.6"/>
${badge(17, 17, false)}${badge(85, 122, true)}
<rect x="12" y="104" width="63" height="17" rx="3" fill="${t}" stroke="${INK}" stroke-width="1.4"/><text x="43.5" y="115.8" text-anchor="middle" font-size="${Math.min(9.6, (57 / name.length / 0.82)).toFixed(2)}" font-weight="700" fill="#fff" letter-spacing=".4" font-family="Almendra SC, Almendra, Georgia, serif">${esc(name.toUpperCase())}</text>
<text x="50" y="131" text-anchor="middle" font-size="6.6" fill="#5a4630" font-family="Alegreya, Georgia, serif" font-style="italic">${sub}</text></svg>`;
}

export function backSvg(cls = "") {
  return `<svg class="card-svg back ${cls}" viewBox="0 0 100 140" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><rect x="1.5" y="1.5" width="97" height="137" rx="9" fill="#7a1530" stroke="${INK}" stroke-width="2.2"/><rect x="7" y="7" width="86" height="126" rx="5" fill="none" stroke="#e2b13c" stroke-width="1.8"/>
<g stroke="#e2b13c" stroke-opacity=".5" stroke-width="1"><path d="M12 40 L50 12 L88 40 M12 70 L50 42 L88 70 M12 100 L50 72 L88 100 M12 130 L50 102 L88 130"/><path d="M12 12 L50 40 L88 12 M12 42 L50 70 L88 42 M12 72 L50 100 L88 72 M12 102 L50 130 L88 102"/></g>
<circle cx="50" cy="70" r="20" fill="#7a1530" stroke="#e2b13c" stroke-width="2"/><path d="M38 78 L40 62 L45 69 L50 58 L55 69 L60 62 L62 78Z" fill="#e2b13c" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
}

// ----- class hats, 48 x 40 -----
const HATS = {
  gd: `<path d="M6 34 L8 12 L18 22 L24 6 L30 22 L40 12 L42 34Z" fill="#f0c24a" stroke="#6b4a0c" stroke-width="2" stroke-linejoin="round"/><rect x="6" y="30" width="36" height="6" rx="1.5" fill="#d9a93b" stroke="#6b4a0c" stroke-width="2"/><circle cx="24" cy="14" r="2.8" fill="#c0312c"/><circle cx="14" cy="26" r="2" fill="#2c61a8"/><circle cx="34" cy="26" r="2" fill="#3d9a5a"/>`,
  ld: `<path d="M8 32 Q8 12 24 12 Q40 12 40 32Z" fill="#8a4fb0" stroke="#3b1f55" stroke-width="2"/><path d="M6 32 H42 L40 37 H8Z" fill="#e9c456" stroke="#6b4a0c" stroke-width="2" stroke-linejoin="round"/><path d="M12 32 L14 24 L19 29 L24 21 L29 29 L34 24 L36 32Z" fill="#f0c24a" stroke="#6b4a0c" stroke-width="1.6" stroke-linejoin="round"/><circle cx="24" cy="12" r="2.6" fill="#f4efe4" stroke="#3b1f55" stroke-width="1.4"/>`,
  m: `<path d="M5 33 Q6 14 24 13 Q40 13 43 33Z" fill="#2f8a92" stroke="#12393d" stroke-width="2"/><path d="M5 33 H43 L41 37 H7Z" fill="#1d5f66" stroke="#12393d" stroke-width="2" stroke-linejoin="round"/><path d="M30 17 Q44 5 46 2 Q40 12 34 22Z" fill="#f4efe4" stroke="#12393d" stroke-width="1.6" stroke-linejoin="round"/>`,
  lp: `<path d="M8 34 Q6 12 24 11 Q42 12 40 34 Q32 24 24 24 Q16 24 8 34Z" fill="#8f9a4c" stroke="#3d4519" stroke-width="2" stroke-linejoin="round"/><path d="M14 22 Q24 16 34 22" fill="none" stroke="#3d4519" stroke-width="1.4"/>`,
  gp: `<ellipse cx="24" cy="31" rx="21" ry="5.5" fill="#e0c070" stroke="#6b4a1a" stroke-width="2"/><path d="M11 31 Q12 12 24 12 Q36 12 37 31Z" fill="#edd388" stroke="#6b4a1a" stroke-width="2" stroke-linejoin="round"/><path d="M11 28 H37" stroke="#9a3a2e" stroke-width="3"/><path d="M4 33 l-3 3 M10 36 l-2 3 M40 36 l2 3 M45 33 l3 3" stroke="#6b4a1a" stroke-width="1.6" stroke-linecap="round"/>`,
};
export const hatSvg = (key, cls = "") => `<svg class="hat ${cls}" viewBox="0 0 48 40" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${HATS[key] ?? ""}</svg>`;

// ----- a small person with a class hat, sitting on that class's seat, 64 x 72 -----
const TONES = ["#f1c79c", "#e4b184", "#cf9a6c", "#a8714c", "#f6d4b6", "#8a5a3b"];
const TUNICS = ["#8a3b3b", "#3b6a8a", "#5a7a3a", "#7a4a8a", "#a8793e", "#3b7a6a", "#8a6a3b", "#5a4a7a"];
const hashOf = (str) => { let h = 7; for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
const SEATS = {
  gd: `<path d="M12 70 V10 Q12 2 32 2 Q52 2 52 10 V70Z" fill="#e2b13c" stroke="#6b4a0c" stroke-width="2"/><path d="M18 66 V14 Q18 8 32 8 Q46 8 46 14 V66Z" fill="#b0302f" stroke="#6b4a0c" stroke-width="1.4"/><rect x="8" y="62" width="48" height="8" rx="3" fill="#e2b13c" stroke="#6b4a0c" stroke-width="2"/>`,
  ld: `<path d="M14 70 V16 Q14 8 32 8 Q50 8 50 16 V70Z" fill="#8a4fb0" stroke="#3b1f55" stroke-width="2"/><rect x="10" y="62" width="44" height="8" rx="3" fill="#6d3a9c" stroke="#3b1f55" stroke-width="2"/>`,
  m: `<path d="M16 70 V24 H48 V70Z" fill="#9a6a3c" stroke="#4a2f16" stroke-width="2"/><rect x="12" y="62" width="40" height="8" rx="2" fill="#b98250" stroke="#4a2f16" stroke-width="2"/>`,
  lp: `<rect x="12" y="62" width="40" height="8" rx="2" fill="#b98250" stroke="#4a2f16" stroke-width="2"/><path d="M16 70 V72 M48 70 V72" stroke="#4a2f16" stroke-width="3"/>`,
  gp: `<path d="M14 62 H50 L47 72 H17Z" fill="#a8793e" stroke="#4a2f16" stroke-width="2" stroke-linejoin="round"/><path d="M24 62 L26 72 M32 62 V72 M40 62 L38 72" stroke="#4a2f16" stroke-width="1.4"/>`,
};
export function avatarSvg(key, name, { dim = false } = {}) {
  const h = hashOf(name), skin = TONES[h % TONES.length], tunic = TUNICS[(h >> 3) % TUNICS.length];
  return `<svg class="avatar" viewBox="0 0 64 72" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"${dim ? ' opacity=".55"' : ""}>${SEATS[key] ?? SEATS.m}<path d="M14 64 C14 50 24 44 32 44 C40 44 50 50 50 64Z" fill="${tunic}" stroke="${INK}" stroke-width="1.6"/><circle cx="32" cy="32" r="12" fill="${skin}" stroke="${INK}" stroke-width="1.6"/><circle cx="27.5" cy="31" r="1.5" fill="${INK}"/><circle cx="36.5" cy="31" r="1.5" fill="${INK}"/><path d="M27 37.5 q5 3.5 10 0" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/><svg x="13" y="${key === "gd" ? 0 : 3}" width="38" height="31.7" viewBox="0 0 48 40">${HATS[key] ?? ""}</svg></svg>`;
}

// ----- table decoration -----
export const crestSvg = () => `<svg viewBox="0 0 64 72" class="crest" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><path d="M6 6 H58 V38 Q58 60 32 68 Q6 60 6 38Z" fill="#7a1530" stroke="#e2b13c" stroke-width="3" stroke-linejoin="round"/><path d="M32 6 V68 M6 28 H58" stroke="#e2b13c" stroke-opacity=".6" stroke-width="2"/><path d="M20 34 L22 22 L27 28 L32 18 L37 28 L42 22 L44 34Z" fill="#e2b13c" stroke="#2a1a12" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
export const medalSvg = (place) => `<svg class="medal" viewBox="0 0 28 34" aria-hidden="true"><path d="M7 0 L14 12 L21 0Z" fill="#b0302f"/><circle cx="14" cy="21" r="10" fill="${place === 1 ? "#f0c24a" : place === 2 ? "#cfd5dc" : place === 3 ? "#c98a52" : "#a79a86"}" stroke="#2a1a12" stroke-width="1.6"/><text x="14" y="26" text-anchor="middle" font-size="13" font-weight="700" fill="#2a1a12" font-family="Almendra, Georgia, serif">${place}</text></svg>`;

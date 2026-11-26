// Every drawing is original inline SVG. Bodies paint with currentColor; .hi and .dk parts take
// their light and dark tints from CSS so one drawing serves every suit, size and theme.
const svg = (vb, body, cls = "", label = "") =>
  `<svg class="ic ${cls}" viewBox="${vb}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'} focusable="false">${body}</svg>`;
const line = (body, cls = "", label = "") =>
  svg("0 0 24 24", `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</g>`, cls, label);

const starPath = (() => {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 11 : 27, a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push([32 + r * Math.cos(a), 35 + r * Math.sin(a)].map((v) => v.toFixed(1)).join(" "));
  }
  return "M" + pts.join("L") + "Z";
})();

export const CREATURES = {
  p: `<path d="M10 33C10 17 20 8 32 8s22 9 22 25c-3 3-7 0-11 2-3-2-7 0-11-1-4 1-8-1-11 1-4-2-7 1-11-2z" fill="currentColor"/>
      <path class="hi" d="M17 27c1-7 6-12 13-14 1 0 1 1 0 2-5 2-9 6-11 12-1 1-2 1-2 0z"/>
      <circle class="hi" cx="40" cy="20" r="2.4"/><circle class="hi" cx="45" cy="27" r="1.6"/><circle class="hi" cx="34" cy="23" r="1.4"/>
      <g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round">
        <path d="M17 36c-3 5 3 8 0 13s2 8 0 12"/><path d="M27 37c-2 5 3 7 1 12s2 7 1 11"/>
        <path d="M37 37c2 5-3 7-1 12s-2 7-1 11"/><path d="M47 36c3 5-3 8 0 13s-2 8 0 12"/>
      </g>
      <g fill="none" class="hi-s" stroke-width="1.4" stroke-linecap="round"><path d="M22 37c-1 4 2 6 0 10"/><path d="M42 37c1 4-2 6 0 10"/></g>`,
  b: `<path d="M32 13c5 0 8 5 12 9 5 4 12 5 19 6-6 4-13 5-18 9-4 3-7 7-9 11h-8c-2-4-5-8-9-11-5-4-12-5-18-9 7-1 14-2 19-6 4-4 7-9 12-9z" fill="currentColor"/>
      <path d="M27 16c-3-4-6-5-8-3M37 16c3-4 6-5 8-3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M32 47c0 6 1 10 4 15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <path class="hi" d="M44 24c5 3 10 4 14 5-5 1-9 2-13 4z"/><path class="hi" d="M20 24c-5 3-10 4-14 5 5 1 9 2 13 4z"/>
      <circle class="dk" cx="27.5" cy="21" r="1.7"/><circle class="dk" cx="36.5" cy="21" r="1.7"/>
      <path class="dk-s" d="M28 31h8M28.5 34h7M29 37h6" fill="none" stroke-width="1.2" stroke-linecap="round"/>`,
  g: `<ellipse cx="20" cy="25" rx="10" ry="4.2" transform="rotate(-38 20 25)" fill="currentColor"/>
      <ellipse cx="44" cy="25" rx="10" ry="4.2" transform="rotate(38 44 25)" fill="currentColor"/>
      <ellipse cx="22" cy="49" rx="7" ry="3.2" transform="rotate(40 22 49)" fill="currentColor"/>
      <ellipse cx="42" cy="49" rx="7" ry="3.2" transform="rotate(-40 42 49)" fill="currentColor"/>
      <path d="M32 50l-3 7h6z" fill="currentColor"/>
      <ellipse cx="32" cy="12" rx="5.5" ry="6.5" fill="currentColor"/>
      <circle class="dk" cx="29.6" cy="10.5" r="1.1"/><circle class="dk" cx="34.4" cy="10.5" r="1.1"/>
      <ellipse cx="32" cy="35" rx="14.5" ry="17" fill="currentColor"/>
      <ellipse class="dk" cx="32" cy="35" rx="11.5" ry="14"/>
      <g class="hi-s" fill="none" stroke-width="1.6" stroke-linejoin="round">
        <path d="M32 27l6 4v7l-6 4-6-4v-7z"/><path d="M32 27v-6M38 31l5-3M38 38l5 3M32 42v6M26 38l-5 3M26 31l-5-3"/>
      </g>
      <path class="hi" d="M24 25c2-3 5-5 8-5v2c-3 0-5 2-7 4z"/>`,
  y: `<path d="${starPath}" fill="currentColor" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
      <g class="dk"><circle cx="32" cy="35" r="3"/><circle cx="32" cy="22" r="1.6"/><circle cx="32" cy="15" r="1.2"/>
      <circle cx="44.3" cy="31" r="1.6"/><circle cx="51" cy="29" r="1.2"/><circle cx="19.7" cy="31" r="1.6"/><circle cx="13" cy="29" r="1.2"/>
      <circle cx="39.6" cy="45.5" r="1.6"/><circle cx="43.5" cy="51.5" r="1.2"/><circle cx="24.4" cy="45.5" r="1.6"/><circle cx="20.5" cy="51.5" r="1.2"/></g>
      <path class="hi" d="M29 18c1-3 2-6 3-8 1 2 1 4 1 6-2 0-3 1-4 2z"/>`,
  s: `<path d="M7 37c0-7 9-12 23-12h12c9 0 15 5 15 12s-6 12-15 12H30C16 49 7 44 7 37z" fill="currentColor"/>
      <path d="M25 25v-7c0-2 2-3 4-3h9c2 0 3 1 3 3v7z" fill="currentColor"/>
      <path d="M35 15V7h7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M6 37H2M2 31v12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M46 49l4 6h-9z" fill="currentColor"/>
      <g class="glass"><circle cx="22" cy="37" r="3.6"/><circle cx="33" cy="37" r="3.6"/><circle cx="44" cy="37" r="3.6"/></g>
      <path class="hi" d="M14 33c3-3 8-5 14-5v2c-6 0-10 2-13 4z"/>
      <path class="lamp" d="M57 35l7-4v12l-7-4z"/>`,
};
export const SUIT_NAME = { p: "jellyfish", b: "manta", g: "turtle", y: "starfish", s: "submarine" };
export const COLOR_WORD = { p: "pink", b: "blue", g: "green", y: "yellow", s: "submarine" };
export const creature = (s, cls = "") => svg("0 0 64 64", CREATURES[s], `creature ${cls}`);

export const cardName = (c) => (c[0] === "s" ? `submarine ${c[1]}` : `${COLOR_WORD[c[0]]} ${c[1]}`);

export function card(c, { tag = "span", cls = "", attrs = "" } = {}) {
  const s = c[0], v = c[1];
  return `<${tag} class="card s-${s} ${cls}" data-card="${c}" aria-label="${cardName(c)}" ${attrs}>
    <span class="ci tl">${v}${creature(s, "mini")}</span>
    <span class="art">${creature(s)}</span>
    <span class="big">${v}</span>
    <span class="ci br">${v}${creature(s, "mini")}</span>
  </${tag}>`;
}
export const miniCard = (c, cls = "") =>
  `<span class="mcard s-${c[0]} ${cls}" title="${cardName(c)}" aria-label="${cardName(c)}"><b>${c[1]}</b>${creature(c[0], "mini")}</span>`;
export const cardBack = (cls = "") => `<span class="card back ${cls}" aria-hidden="true"><span class="hull"></span></span>`;

export const token = (face = "green", cls = "") =>
  svg("0 0 32 32", face === "red"
    ? `<circle cx="16" cy="16" r="14" class="tok-red"/><circle cx="16" cy="16" r="10.5" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.2"/>
       <path d="M8 13c3-3 5 3 8 0s5 3 8 0M8 19c3-3 5 3 8 0s5 3 8 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`
    : `<circle cx="16" cy="16" r="14" class="tok-green"/><circle cx="16" cy="16" r="10.5" fill="none" stroke="#fff" stroke-opacity=".4" stroke-width="1.2"/>
       <circle cx="16" cy="16" r="6" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.2"/>
       <path d="M16 16L16 4A12 12 0 0 1 26.4 10z" fill="#fff" fill-opacity=".55"/><circle cx="16" cy="16" r="1.8" fill="#fff"/>`,
    `token ${cls}`, face === "red" ? "sonar token, red side" : "sonar token");

export const helm = (cls = "") => svg("0 0 32 32",
  `<g stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none">
     <circle cx="16" cy="16" r="9"/><circle cx="16" cy="16" r="3" fill="currentColor"/>
     ${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path transform="rotate(${a} 16 16)" d="M16 13V2.5"/>`).join("")}
   </g>`, `helm ${cls}`, "captain");

export const buoy = (cls = "") => svg("0 0 32 32",
  `<path d="M16 2v4" stroke="#ffd35c" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="3" r="2.2" class="buoy-light"/>
   <path d="M10 22l3-14h6l3 14z" fill="#f1f4f6"/><path d="M11.3 16h9.4l-.8-4h-7.8zM10.4 20.5h11.2l-.6-2.6H11z" fill="#e5483f"/>
   <path d="M5 24c3-2 6 2 11 0s8-2 11 0v2c-3-2-6 2-11 0s-8 2-11 0z" fill="currentColor" opacity=".85"/>`,
  `buoy ${cls}`, "distress buoy");

export const lifeRing = (n, cls = "") => svg("0 0 40 40",
  `<circle cx="20" cy="20" r="15" fill="none" stroke="#f4f1ea" stroke-width="8"/>
   <circle cx="20" cy="20" r="15" fill="none" stroke="#e5483f" stroke-width="8" stroke-dasharray="11.78 11.78" transform="rotate(-22 20 20)"/>
   <circle cx="20" cy="20" r="19" fill="none" stroke="#00000033" stroke-width="1"/><circle cx="20" cy="20" r="11" class="ring-hole"/>
   <text x="20" y="24.5" text-anchor="middle" class="ring-num">${n ?? "?"}</text>`,
  `lifering ${cls}`, n == null ? "difficulty varies" : `difficulty ${n}`);

export const porthole = (n, cls = "") => svg("0 0 48 48",
  `<circle cx="24" cy="24" r="22" class="ph-brass"/><circle cx="24" cy="24" r="16.5" class="ph-glass"/>
   ${[0, 60, 120, 180, 240, 300].map((a) => `<circle transform="rotate(${a} 24 24)" cx="24" cy="4.6" r="1.6" class="ph-bolt"/>`).join("")}
   <path d="M14 18c2-4 6-6 10-6" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2" stroke-linecap="round"/>
   <text x="24" y="${String(n).length > 2 ? 28.5 : 29.5}" text-anchor="middle" class="ph-num ${String(n).length > 2 ? "small" : ""}">${n}</text>`,
  `porthole ${cls}`, `mission ${n}`);

export const GROUP = {
  compare: ["Compare trick counts", `<path d="M4 20V12M10 20V6"/><path d="M15 9l5 3-5 3"/><path d="M3 20h18"/>`],
  trick: ["Win a trick with a property", `<rect x="3" y="6" width="8" height="12" rx="1.5" transform="rotate(-12 7 12)"/><rect x="8" y="5" width="8" height="12" rx="1.5"/><rect x="13" y="6" width="8" height="12" rx="1.5" transform="rotate(12 17 12)"/>`],
  cards: ["Win specific cards", `<rect x="6" y="3" width="12" height="18" rx="2"/><circle cx="12" cy="12" r="3.5"/><circle cx="12" cy="12" r=".6" fill="currentColor"/>`],
  count: ["Win a number of cards", `<path d="M5 5v14M9 5v14M13 5v14M17 5v14M3 15l17-6"/>`],
  position: ["Win particular tricks", `<path d="M3 18h18"/><circle cx="5" cy="18" r="1.2" fill="currentColor"/><circle cx="12" cy="18" r="1.2" fill="currentColor"/><path d="M19 18V4l-6 3 6 3"/>`],
  tricks: ["Win a number of tricks", `<rect x="5" y="9" width="14" height="10" rx="1.5"/><path d="M7 6h10M9 3h6"/>`],
  avoid: ["Avoid winning something", `<circle cx="12" cy="12" r="8.5"/><path d="M6 18L18 6"/>`],
  lead: ["Do not open with", `<rect x="4" y="8" width="10" height="13" rx="1.5"/><path d="M14 10l6-6M15 4h5v5"/>`],
  subs: ["Submarine task", `<path d="M3 15c0-3 3-5 8-5h4c3 0 6 2 6 5s-3 5-6 5h-4c-5 0-8-2-8-5z"/><path d="M11 10V5h4"/><circle cx="10" cy="15" r="1"/><circle cx="15" cy="15" r="1"/>`],
  predict: ["Predict your tricks", `<circle cx="12" cy="10" r="7"/><path d="M7 20h10M9 17l-1 3M15 17l1 3"/><path d="M10 7.5a3 3 0 0 1 3-1"/>`],
  balance: ["Balance colours", `<path d="M12 4v16M8 20h8M4 8h16"/><path d="M4 8l-2.5 6h5zM20 8l-2.5 6h5z"/>`],
};
export const groupIcon = (g, cls = "") => line(GROUP[g]?.[1] ?? GROUP.cards[1], `grp ${cls}`, GROUP[g]?.[0] ?? "task");

export const COMM_ICON = {
  normal: `<circle cx="12" cy="19" r="1.6" fill="currentColor"/><path d="M8 15a5.5 5.5 0 0 1 8 0M5 12a9.5 9.5 0 0 1 14 0M2 9a13.5 13.5 0 0 1 20 0"/>`,
  currents: `<path d="M3 7c3-3 5 3 9 0s6 3 9 0M3 12c3-3 5 3 9 0s6 3 9 0M3 17c3-3 5 3 9 0s6 3 9 0"/>`,
  rapture: `<path d="M12 12c0-1 1.5-1.5 2-.5s-.5 3-2.5 2.5-2.5-3.5-.5-5 5.5-.5 6 2.5-2 6.5-5.5 6-6-4-5-7.5 4-7 7.5-6"/>`,
  none: `<circle cx="12" cy="19" r="1.6" fill="currentColor"/><path d="M8 15a5.5 5.5 0 0 1 8 0M5 12a9.5 9.5 0 0 1 14 0"/><path d="M4 4l16 16"/>`,
  unfamiliar: `<circle cx="12" cy="12" r="9"/><path d="M12 5l2.2 7L12 19l-2.2-7z" fill="currentColor" fill-opacity=".35"/><path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21"/>`,
};
export const commIcon = (m, cls = "") => line(COMM_ICON[m] ?? COMM_ICON.normal, `comm-ic ${cls}`);

export const stopwatch = (cls = "") => line(`<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M10 2.5h4M12 2.5V6M18.5 6.5l1.5-1.5"/>`, `watch ${cls}`, "real time");
export const octopus = (cls = "") => svg("0 0 64 64",
  `<path d="M14 30c0-12 8-21 18-21s18 9 18 21c0 5-3 8-6 9H20c-3-1-6-4-6-9z" fill="currentColor"/>
   <g fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"><path d="M20 38c-4 6-10 7-12 4"/><path d="M27 40c-1 8-6 12-9 11"/><path d="M37 40c1 8 6 12 9 11"/><path d="M44 38c4 6 10 7 12 4"/></g>
   <circle cx="26" cy="27" r="3.4" fill="#fff"/><circle cx="38" cy="27" r="3.4" fill="#fff"/><circle cx="26.6" cy="27.6" r="1.6" fill="#08232f"/><circle cx="38.6" cy="27.6" r="1.6" fill="#08232f"/>
   <path class="hi" d="M22 20c2-5 6-7 10-7v3c-4 0-6 2-8 5z"/>`, `octo ${cls}`, "free choice");
export const handIcon = (cls = "") => line(`<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v8c0 4-2.5 7-6 7-3 0-4.5-1.5-6-4l-2-3.5a1.4 1.4 0 0 1 2.3-1.6L8 14"/>`, cls, "volunteer");

export const titleMark = (cls = "") => svg("0 0 64 64",
  `<circle cx="32" cy="32" r="30" class="ph-brass"/><circle cx="32" cy="32" r="23" class="ph-glass"/>
   ${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<circle transform="rotate(${a} 32 32)" cx="32" cy="5.5" r="1.8" class="ph-bolt"/>`).join("")}
   <g transform="translate(13 15) scale(.6)" class="mark-sub">${CREATURES.s}</g>
   <path d="M18 46c4-2 7 2 14 0s10-2 14 0" fill="none" stroke="#7ff3e3" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/>`,
  `mark ${cls}`, "The Crew");

const ui = {
  sound: `<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" fill-opacity=".2"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>`,
  mute: `<path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" fill-opacity=".2"/><path d="M17 10l4 4M21 10l-4 4"/>`,
  sun: `<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`,
  moon: `<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>`,
  help: `<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><circle cx="12" cy="17.2" r=".6" fill="currentColor"/>`,
  exit: `<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/>`,
  link: `<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>`,
  gear: `<circle cx="12" cy="12" r="3"/><path d="M10.3 2.8h3.4l.5 2.6 1.9.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.9 2.6.5v3.4l-2.6.5-.8 1.9 1.5 2.2-2.4 2.4-2.2-1.5-1.9.8-.5 2.6h-3.4l-.5-2.6-1.9-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.9-2.6-.5v-3.4l2.6-.5.8-1.9-1.5-2.2 2.4-2.4 2.2 1.5 1.9-.8z"/>`,
  check: `<path d="M5 12.5l4.5 4.5L19 7"/>`,
  cross: `<path d="M6 6l12 12M18 6L6 18"/>`,
  trophy: `<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4v3h-4z"/>`,
  eye: `<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>`,
  chev: `<path d="M6 9l6 6 6-6"/>`,
  user: `<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>`,
  dice: `<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1" fill="currentColor"/><circle cx="15" cy="15" r="1" fill="currentColor"/><circle cx="15" cy="9" r="1" fill="currentColor"/><circle cx="9" cy="15" r="1" fill="currentColor"/>`,
  redo: `<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>`,
  skip: `<path d="M5 5l9 7-9 7zM17 5v14"/>`,
  lock: `<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>`,
  copy: `<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>`,
  anchor: `<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 11h8M4 14a8 8 0 0 0 16 0"/>`,
  flag: `<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>`,
  log: `<path d="M5 4h11l3 3v13H5z"/><path d="M8 10h8M8 14h8M8 18h5"/>`,
  trash: `<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>`,
};
export const icon = (name, cls = "", label = "") => line(ui[name] ?? "", cls, label);

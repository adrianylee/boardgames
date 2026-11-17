// Paper & Cloth card art: style 4 of the origami card-art prototypes (prototypes/origami5, #4).
// Each model is the facet geometry of the built-in folded-paper art (window.ART in /cards.js), laid
// as deckle-cut paper on a linen card with soft lifted shadows and a fibre texture. The seahorse is
// its own model, and Extra Pepper event cards get emblems drawn the same way.
// Every card face, back and emblem is built once into a standalone SVG image (a blob URL), so the
// browser parses and rasterises it once and every copy on the page reuses it. The role word, colour
// dot and name are HTML over the image: they need the page's web fonts.
(() => {
const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => "#" + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => { const A = hx(a), B = hx(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const lum = (h) => { const [r, g, b] = hx(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const rng = (seed) => { let a = hash(seed); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const ps = (pts) => pts.map((p) => `${+p[0].toFixed(2)},${+p[1].toFixed(2)}`).join(" ");
const ngon = (c, r, n) => Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos(Math.PI / n + (i * 2 * Math.PI) / n), c[1] + r * Math.sin(Math.PI / n + (i * 2 * Math.PI) / n)]);

// A model is a list of shapes on a 100x100 square: {k:'poly', pts, shade 0-3 (lit to deep fold), fill?,
// glow?, skin?} | {k:'dot'|'ring', c, r} | {k:'line', pts}.
function parseArt(str) {
  const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${str}</svg>`, "image/svg+xml"), out = [];
  const walk = (node, T) => {
    for (const el of node.children) {
      const tag = el.tagName, cls = el.getAttribute("class") || "", st = el.getAttribute("style") || "", P = ([x, y]) => [T[0] + x * T[2], T[1] + y * T[2]];
      if (tag === "g") { const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)\s*scale\(([-\d.]+)\)/.exec(el.getAttribute("transform")); walk(el, [T[0] + +m[1] * T[2], T[1] + +m[2] * T[2], T[2] * +m[3]]); continue; }
      const fill = /fill:\s*(#[0-9a-f]{6}|#[0-9a-f]{3})/i.exec(st)?.[1]?.replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3");
      if (tag === "polygon") {
        const n = el.getAttribute("points").trim().split(/[\s,]+/).map(Number), pts = [];
        for (let i = 0; i < n.length; i += 2) pts.push(P([n[i], n[i + 1]]));
        out.push({ k: "poly", pts, shade: +(/f(\d)/.exec(cls)?.[1] ?? 0), fill, glow: /opacity/.test(st) });
      } else if (tag === "circle") {
        const c = P([+el.getAttribute("cx"), +el.getAttribute("cy")]), r = +el.getAttribute("r") * T[2];
        if (cls.includes("ring")) out.push({ k: "ring", c, r });
        else if (cls.includes("skin")) out.push({ k: "poly", pts: ngon(c, r, 8), shade: 0, fill, skin: true });
        else out.push({ k: "dot", c, r });
      } else if (tag === "path") {
        for (const seg of el.getAttribute("d").split("M").filter((s) => s.trim())) { const n = seg.trim().split(/[\s,]+/).map(Number), pts = []; for (let i = 0; i < n.length; i += 2) pts.push(P([n[i], n[i + 1]])); out.push({ k: "line", pts }); }
      }
    }
  };
  walk(doc.documentElement, [0, 0, 1]);
  return out;
}
const poly = (shade, ...pts) => ({ k: "poly", pts, shade });
const move = (geo, dx, dy, s = 1) => geo.map((g) => ({ ...g, ...(g.pts && { pts: g.pts.map(([x, y]) => [dx + x * s, dy + y * s]) }), ...(g.c && { c: [dx + g.c[0] * s, dy + g.c[1] * s], r: g.r * s }) }));

// A tube along a spine of [x, y, width] points, cut into chevron plates like a seahorse's armour:
// each plate's front (left, towards the light) half alternates the two lit tones, its back half is in
// shade. Tones are soft: the seahorse is folded from one pale sheet.
function tube(spine) {
  const side = spine.map(([x, y, w], i) => {
    const a = spine[Math.max(0, i - 1)], b = spine[Math.min(spine.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / d, ty = (b[1] - a[1]) / d;
    const p = [x - ty * (w / 2), y + tx * (w / 2)], q = [x + ty * (w / 2), y - tx * (w / 2)];
    const [front, back] = p[0] <= q[0] ? [p, q] : [q, p];
    return { m: [x + tx * w * 0.22, y + ty * w * 0.22], front, back };
  });
  const out = [];
  for (let i = 0; i < side.length - 1; i++) {
    const p = side[i], q = side[i + 1];
    out.push(soft(2, p.m, p.back, q.back, q.m), soft(i % 2, p.front, p.m, q.m, q.front));
  }
  return out;
}
const soft = (tone, ...pts) => ({ k: "poly", pts, shade: tone, tone });
// The seahorse, after the owner's reference: a white folded seahorse with a pointed crest, a long
// straight snout angled forward and down, a slim neck into a rounder belly with angular plates down
// the front, and a tail curled into a tight spiral of small segments. Lit from the upper left. No face.
const SEAHORSE = [
  ...tube([[57, 30, 10], [55, 38, 13], [53.5, 47, 20], [54, 56, 24], [56, 65, 21], [58, 73, 14], [58, 80, 9.5], [57.5, 86, 8],
    // the tail curls into a tightening spiral
    ...Array.from({ length: 12 }, (_, i) => { const t = i / 11, th = ((140 - 400 * t) * Math.PI) / 180, r = 8.5 - 6.6 * t; return [67.5 + r * Math.cos(th), 89 + r * Math.sin(th), 7 - 5.3 * t]; })]),
  soft(1, [64, 45], [73, 48], [68, 52]), soft(2, [68, 52], [73, 48], [72, 57], [65, 58]),
  soft(0, [56, 12], [60, 2.5], [60.5, 12.5]), soft(2, [60, 2.5], [64.5, 14], [60.5, 12.5]),
  soft(0, [51.5, 15.5], [57, 11], [65, 14.5], [58, 20]),
  soft(3, [58, 20], [65, 14.5], [66.5, 23.5], [62, 30], [58, 30]),
  soft(1, [51.5, 15.5], [58, 20], [58, 30], [52, 30], [50.5, 24]),
  soft(0, [51.5, 16.5], [23, 35], [51, 20.5]), soft(2, [51, 20.5], [23, 35], [24.5, 37], [51, 24.5]),
];
const GEO = Object.fromEntries(Object.keys(ART).map((t) => [t, parseArt(ART[t])]));
GEO.seahorse = SEAHORSE;

// Emblems for the Extra Pepper events, in the same facet language.
const ring = (cx, cy, rx, ry, n, rot = 0) => Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * 2 * Math.PI; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
const fan = (c, pts, shades) => pts.map((p, i) => poly(shades[i % shades.length], c, p, pts[(i + 1) % pts.length]));
const EMBLEM = {
  hermit: () => [...move(GEO.shell, 6, -2, 0.88), ...move(GEO.crab, 22, 42, 0.56)],
  sunfish: () => [poly(1, [50, 18], [70, 30], [50, 50]), poly(3, [50, 82], [70, 70], [50, 50]), ...fan([46, 50], ring(46, 50, 28, 26, 8, Math.PI / 8), [0, 1, 2, 1]), poly(2, [72, 40], [88, 34], [86, 66], [72, 60])],
  rodeo: () => GEO.swimmer, shells: () => GEO.shell, kraken: () => GEO.octopus, mermaids3: () => GEO.mermaid,
  tornado: () => Array.from({ length: 9 }, (_, i) => { const y = 12 + i * 9, w = 46 - i * 4.4, x = 50 + Math.sin(i * 0.9) * 6; return poly(i % 2 ? 1 : 0, [x - w / 2, y], [x + w / 2, y + 1.5], [x + w / 2 - 2.5, y + 8.5], [x - w / 2 + 2.5, y + 7]); }),
  chest: () => [{ ...poly(3, [18, 44], [82, 44], [80, 84], [20, 84]), fill: "#8a5a32" }, { ...poly(0, [18, 42], [82, 42], [78, 22], [50, 15], [22, 22]), fill: "#b07a46" },
    { ...poly(1, [30, 44], [37, 44], [37, 84], [30, 84]), fill: "#e7c46a" }, { ...poly(1, [63, 44], [70, 44], [70, 84], [63, 84]), fill: "#e7c46a" }, { ...poly(2, [44, 48], [56, 48], [56, 60], [44, 60]), fill: "#c9a24e" }],
  diodon: () => [...Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * 2 * Math.PI, b = a + 0.18; return poly(2, [46 + 27 * Math.cos(a - 0.18), 52 + 25 * Math.sin(a - 0.18)], [46 + 38 * Math.cos(a), 52 + 35 * Math.sin(a)], [46 + 27 * Math.cos(b), 52 + 25 * Math.sin(b)]); }),
    ...fan([44, 48], ring(46, 52, 28, 26, 10), [0, 1, 0, 1, 2]), poly(2, [74, 46], [90, 38], [90, 64], [74, 58])],
  angelfish: () => [poly(1, [50, 10], [60, 40], [42, 40]), poly(3, [50, 92], [60, 62], [42, 62]), poly(0, [20, 52], [50, 30], [76, 52]), poly(2, [20, 52], [76, 52], [50, 72]), poly(1, [76, 52], [92, 38], [92, 66])],
  dolphins: () => [poly(0, [10, 58], [40, 34], [76, 36], [88, 48]), poly(2, [10, 58], [88, 48], [62, 60]), poly(1, [46, 34], [58, 20], [62, 36]), poly(3, [76, 48], [94, 34], [90, 52]), poly(1, [76, 48], [90, 52], [94, 66]), poly(2, [6, 58], [10, 54], [12, 60]), poly(3, [6, 82], [24, 74], [44, 82], [64, 74], [94, 82], [94, 90], [6, 90])],
  reef: () => [...[[30, 10, 0], [50, 6, 1], [70, 14, 0]].flatMap(([x, y, s]) => [poly(s, [x, y], [x + 6, 90], [x - 6, 90]), poly(s + 2, [x, y], [x + 6, 90], [x + 2, 90])]),
    poly(1, [36, 50], [14, 34], [20, 30]), poly(1, [64, 54], [88, 36], [84, 32]), poly(0, [56, 40], [72, 26], [68, 22]), poly(3, [8, 92], [92, 92], [84, 82], [16, 82])],
};
const EV_COLOR = { duo: "#f6bd8c", points: "#f1c84b", rule: "#f0a9c0", new: "#9ccf8e" };

// Linen weave and paper fibre, drawn once into small tiles.
const texture = (n, draw) => { const cv = document.createElement("canvas"); cv.width = cv.height = n; draw(cv.getContext("2d"), n); return cv.toDataURL(); };
const LINEN = texture(96, (g, n) => { const r = rng("linen"); for (let y = 0; y < n; y += 2) { g.fillStyle = `rgba(90,60,30,${0.05 + r() * 0.08})`; g.fillRect(0, y, n, 1); } for (let x = 0; x < n; x += 2) { g.fillStyle = `rgba(255,255,255,${0.06 + r() * 0.12})`; g.fillRect(x, 0, 1, n); } for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(60,40,20,${r() * 0.14})`; g.fillRect(r() * n, r() * n, 1 + r() * 2, 1); } });
const FIBRE = texture(128, (g, n) => { const r = rng("fibre"); g.lineWidth = 0.7; for (let i = 0; i < 280; i++) { const x = r() * n, y = r() * n, a = r() * Math.PI, l = 3 + r() * 10; g.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${0.18 + r() * 0.3})` : `rgba(80,55,30,${0.07 + r() * 0.13})`; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (Math.cos(a + 0.7) * l) / 2, y + (Math.sin(a + 0.7) * l) / 2, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } });
const DEFS = `<pattern id="linen" patternUnits="userSpaceOnUse" width="48" height="48"><image href="${LINEN}" width="48" height="48"/></pattern>
<pattern id="fibre" patternUnits="userSpaceOnUse" width="64" height="64"><image href="${FIBRE}" width="64" height="64"/></pattern>
<filter id="cut" x="-10%" y="-10%" width="120%" height="125%"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="2" seed="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.5" xChannelSelector="R" yChannelSelector="G" result="d"/><feDropShadow in="d" dx=".5" dy="1.1" stdDeviation=".8" flood-color="#3a2410" flood-opacity=".45"/></filter>
<filter id="lift" x="-15%" y="-15%" width="130%" height="135%"><feDropShadow dx=".4" dy=".9" stdDeviation=".6" flood-color="#3a2410" flood-opacity=".4"/></filter>
<filter id="lift2" x="-15%" y="-15%" width="130%" height="140%"><feDropShadow dx=".8" dy="1.8" stdDeviation="1.3" flood-color="#3a2410" flood-opacity=".38"/></filter>`;

// ---------- style 4 renderers: icon on a 100x100 square, card face and back on 100x140 ----------
const ramp4 = (hex) => [mix(hex, "#fffaf0", 0.84), mix(hex, "#fffaf0", 0.48), hex, mix(hex, "#3b2a1a", 0.28)];
function icon(geo, hex) {
  const ramp = ramp4(hex), softRamp = [mix(hex, "#fffaf0", 0.7), mix(hex, "#3b2a1a", 0.07), mix(hex, "#3b2a1a", 0.15), mix(hex, "#3b2a1a", 0.25)], polys = geo.filter((s) => s.k === "poly"), under = polys.filter((s) => !s.skin && (s.fill ? lum(s.fill) < 0.5 : s.shade >= 2));
  const face = (s) => `<polygon points="${ps(s.pts)}" fill="${s.fill ?? (s.tone != null ? softRamp[s.tone] : ramp[s.shade])}" stroke="rgba(60,40,20,.28)" stroke-width=".45" stroke-linejoin="round"${s.glow ? ' opacity=".7"' : ""}/>`;
  const rest = geo.filter((s) => s.k !== "poly").map((s) => s.k === "dot" ? `<circle cx="${s.c[0]}" cy="${s.c[1]}" r="${s.r}" fill="#2a2018"/>` : s.k === "ring" ? `<circle cx="${s.c[0]}" cy="${s.c[1]}" r="${s.r}" fill="none" stroke="${ramp[3]}" stroke-width="3.4"/>` : `<polyline points="${ps(s.pts)}" fill="none" stroke="#2a2018" stroke-width="1.5" stroke-linecap="round"/>`).join("");
  return `<g filter="url(#lift2)">${under.map(face).join("")}</g><g filter="url(#lift)">${polys.filter((s) => !under.includes(s)).map(face).join("")}</g>${rest}`;
}
function face(t, c) {
  const hex = COLORS[c][0];
  return `<rect width="100" height="140" fill="#eee4cf"/><rect width="100" height="140" fill="url(#linen)"/>`
    + `<rect x="7" y="7" width="86" height="103" rx="4" fill="${mix(hex, "#fffaf0", 0.3)}" filter="url(#cut)"/>`
    + `<path d="M7 88Q13.5 83 20 88T33 88T46 88T59 88T72 88T85 88T93 88V110H7Z" fill="${mix(hex, "#fffaf0", 0.58)}" filter="url(#cut)"/>`
    + `<g transform="translate(14 12) scale(.72)">${icon(GEO[t], hex)}</g>`
    + '<rect x="14" y="114" width="72" height="18" rx="2" fill="#fbf5e6" filter="url(#lift)"/><rect x="16.5" y="116.5" width="67" height="13" rx="1.5" fill="none" stroke="#a08a6a" stroke-width=".5" stroke-dasharray="1.6 1.2"/>'
    + '<rect width="100" height="140" fill="url(#fibre)" opacity=".6"/>';
}
function back() {
  const w = (y, c) => `<path d="M-2 ${y}Q8 ${y - 6} 18 ${y}T38 ${y}T58 ${y}T78 ${y}T98 ${y}T118 ${y}V142H-2Z" fill="${c}" filter="url(#cut)"/>`;
  return `<rect width="100" height="140" fill="#2a6f6b"/><rect width="100" height="140" fill="url(#linen)"/>${w(84, "#3f8d86")}${w(102, "#5aa39b")}${w(120, "#86c0b6")}<g transform="translate(26 34) scale(.48)">${icon(GEO.boat, "#f3ead6")}</g><rect x="5" y="5" width="90" height="130" rx="6" fill="none" stroke="#f3ead6" stroke-width=".7" stroke-dasharray="2 1.5" opacity=".8"/><rect width="100" height="140" fill="url(#fibre)" opacity=".5"/>`;
}

const urls = new Map();
const image = (key, w, h, body) => {
  if (!urls.has(key)) urls.set(key, URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" overflow="visible"><defs>${DEFS}</defs>${body()}</svg>`], { type: "image/svg+xml" })));
  return urls.get(key);
};
const faceURL = (t, c) => image(`face|${t}|${c}`, 100, 140, () => face(t, c));
const backURL = () => image("back", 100, 140, back);
const iconURL = (t, c) => image(`icon|${t}|${c}`, 100, 100, () => icon(GEO[t], COLORS[c][0]));
const emblemURL = (key, group) => image(`ev|${key}`, 100, 100, () => icon(EMBLEM[key]?.() ?? GEO.shell, EV_COLOR[group] ?? "#7cc4e8"));

// Same element, classes, data attributes and aria label as the built-in card, so selection, hover
// details and the hand layout all work unchanged.
function card(c, extra = "", attrs = "") {
  const [name, role] = CARD_INFO[c.t], [hex, colorName] = COLORS[c.c];
  return `<div class="card ${extra}" data-id="${c.id}" data-t="${c.t}" data-c="${c.c}" style="--c:${hex}" ${attrs} aria-label="${name}, ${colorName}"><span class="ori-b"><span class="ori-f">`
    + `<img class="ori-art" src="${faceURL(c.t, c.c)}" alt="" draggable="false"><span class="ori-role">${role}</span><span class="ori-dot" title="${colorName}"></span><span class="cname">${name}</span><i class="ori-shine"></i></span></span></div>`;
}
const eventArt = (key, group) => `<img class="evart" src="${emblemURL(key, group)}" alt="" draggable="false">`;
const iconHTML = (t, c, cls = "") => `<img class="${cls}" src="${iconURL(t, c)}" alt="" draggable="false">`;

// The home and lobby notes show a little fan of cards in place of the built-in folded boat.
function mountHeroes() {
  const fanHTML = (cards) => `<div class="ori-hero ori-only" aria-hidden="true">${cards.map(([t, c], i) => `<span class="ori-fancard" style="--i:${i - (cards.length - 1) / 2}"><img src="${faceURL(t, c)}" alt=""></span>`).join("")}</div>`;
  for (const [sel, cards] of [["#home .note.big h1", [["fish", "sky"], ["boat", "navy"], ["crab", "yellow"]]], ["#lobby .note.big h1", [["shell", "green"], ["mermaid", "white"], ["seahorse", "white"], ["starfish", "pink"]]]]) {
    const h = document.querySelector(sel);
    if (h && !h.previousElementSibling?.classList.contains("ori-hero")) h.insertAdjacentHTML("beforebegin", fanHTML(cards));
  }
}
document.documentElement.style.setProperty("--ori-linen", `url(${LINEN})`);
document.documentElement.style.setProperty("--ori-back", `url(${backURL()})`);
mountHeroes();
window.Origami = { GEO, EMBLEM, faceURL, backURL, iconURL, emblemURL, iconHTML, face, back, icon, DEFS };
(window.ThemeKits ??= {}).origami = Object.assign(window.ThemeKits.origami ?? {}, { card, eventArt });
})();

// Five origami card-art styles for Sea Salt & Paper behind one switcher. Throwaway prototype.
// Every style renders the same facet geometry (parsed from the game's own original art in cards.js),
// so the comparison is the style alone.
(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
window.__errs = [];
addEventListener("error", (e) => __errs.push(String(e.message)));
addEventListener("unhandledrejection", (e) => __errs.push(String(e.reason?.stack || e.reason)));

// ---------- the real card set (src/engine.js DECK + SALT_DECK) ----------
const DECK = {
  crab: ["navy", "navy", "sky", "sky", "yellow", "yellow", "black", "green", "grey"],
  boat: ["navy", "navy", "sky", "sky", "black", "black", "yellow", "yellow"],
  fish: ["navy", "navy", "black", "black", "sky", "yellow", "green"],
  swimmer: ["navy", "sky", "black", "yellow", "lorange"],
  shark: ["navy", "sky", "black", "green", "purple"],
  shell: ["navy", "sky", "black", "yellow", "green", "grey"],
  octopus: ["sky", "yellow", "green", "purple", "grey"],
  penguin: ["pink", "lorange", "purple"],
  sailor: ["pink", "orange"],
  lighthouse: ["purple"], shoal: ["grey"], colony: ["green"], captain: ["lorange"],
  mermaid: ["white", "white", "white", "white"],
};
const SALT = { jellyfish: ["purple", "sky"], lobster: ["black"], castcrabs: ["yellow"], seahorse: ["white"], starfish: ["navy", "green", "pink"] };
const ALL = { ...DECK, ...SALT };
const KIND = { crab: "duo", boat: "duo", fish: "duo", swimmer: "duo", shark: "duo", jellyfish: "duo", lobster: "duo", shell: "collector", octopus: "collector", penguin: "collector", sailor: "collector",
  lighthouse: "multiplier", shoal: "multiplier", colony: "multiplier", captain: "multiplier", castcrabs: "multiplier", mermaid: "mermaid", seahorse: "special", starfish: "trio" };
const ACC = "#2f8f8a";
const STYLES = {
  1: ["Low poly", "Flat-shaded faceted folds on a triangulated sea. Motion: facet snap with overshoot, facets twinkle."],
  2: ["Pixel origami", "Folded paper rasterised to a 32-pixel sprite with an ink outline. Motion: whole-pixel steps, 8 frames a move."],
  3: ["Minimal mono", "One hue per card, hairline creases, lots of white. Motion: slow, precise easing, no spin."],
  4: ["Paper & cloth", "Linen-weave card, deckle-cut paper layers with soft shadows, fibre texture. Motion: cloth sway."],
  5: ["Fine origami", "Gradient-lit facets, valley-fold crease lines, gold double frame. Motion: refined glide and a gold sheen."],
};

// ---------- colour, randomness, geometry ----------
const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => "#" + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => { const A = hx(a), B = hx(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const lum = (h) => { const [r, g, b] = hx(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const rng = (seed) => { let a = hash(seed); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const ps = (pts) => pts.map((p) => `${+p[0].toFixed(2)},${+p[1].toFixed(2)}`).join(" ");
const cen = (pts) => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const area = (t) => Math.abs((t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) - (t[2][0] - t[0][0]) * (t[1][1] - t[0][1])) / 2;
const ngon = (c, r, n) => Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos(Math.PI / n + (i * 2 * Math.PI) / n), c[1] + r * Math.sin(Math.PI / n + (i * 2 * Math.PI) / n)]);
const split4 = ([a, b, c]) => { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]]; };
const tris = (pts) => (pts.length === 3 ? [pts] : pts.map((p, i) => [cen(pts), p, pts[(i + 1) % pts.length]])).flatMap((t) => (area(t) > 70 ? split4(t) : [t]));
const pip = (p, pts) => { let a = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) a = !a; } return a; };
const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const hit = (sh, p) => sh.k === "poly" ? pip(p, sh.pts) : sh.k === "dot" ? Math.hypot(p[0] - sh.c[0], p[1] - sh.c[1]) <= sh.r + 1.2
  : sh.k === "ring" ? Math.abs(Math.hypot(p[0] - sh.c[0], p[1] - sh.c[1]) - sh.r) <= 2.2 : sh.pts.slice(1).some((b, i) => segD(p, sh.pts[i], b) <= 1.4);

// Shape list per card type: {k:'poly', pts, shade 0-3, fill?, glow?} | {k:'dot'|'ring', c, r} | {k:'line', pts}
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
const GEO = Object.fromEntries(Object.keys(ART).map((t) => [t, parseArt(ART[t])]));
const HEX = (c) => COLORS[c][0];

// ---------- shared SVG defs (textures, filters, gradients) ----------
const texture = (n, draw) => { const cv = document.createElement("canvas"); cv.width = cv.height = n; draw(cv.getContext("2d"), n); return cv.toDataURL(); };
const LINEN = texture(96, (g, n) => { const r = rng("linen"); for (let y = 0; y < n; y += 2) { g.fillStyle = `rgba(90,60,30,${0.05 + r() * 0.08})`; g.fillRect(0, y, n, 1); } for (let x = 0; x < n; x += 2) { g.fillStyle = `rgba(255,255,255,${0.06 + r() * 0.12})`; g.fillRect(x, 0, 1, n); } for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(60,40,20,${r() * 0.14})`; g.fillRect(r() * n, r() * n, 1 + r() * 2, 1); } });
const FIBRE = texture(128, (g, n) => { const r = rng("fibre"); g.lineWidth = 0.7; for (let i = 0; i < 280; i++) { const x = r() * n, y = r() * n, a = r() * Math.PI, l = 3 + r() * 10; g.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${0.18 + r() * 0.3})` : `rgba(80,55,30,${0.07 + r() * 0.13})`; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (Math.cos(a + 0.7) * l) / 2, y + (Math.sin(a + 0.7) * l) / 2, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } });
document.documentElement.style.setProperty("--linen", `url(${LINEN})`);
const BASE_DEFS = `<pattern id="linen" patternUnits="userSpaceOnUse" width="48" height="48"><image href="${LINEN}" width="48" height="48"/></pattern>
<pattern id="fibre" patternUnits="userSpaceOnUse" width="64" height="64"><image href="${FIBRE}" width="64" height="64"/></pattern>
<filter id="cut" x="-10%" y="-10%" width="120%" height="125%"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="2" seed="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.5" xChannelSelector="R" yChannelSelector="G" result="d"/><feDropShadow in="d" dx=".5" dy="1.1" stdDeviation=".8" flood-color="#3a2410" flood-opacity=".45"/></filter>
<filter id="lift" x="-15%" y="-15%" width="130%" height="135%"><feDropShadow dx=".4" dy=".9" stdDeviation=".6" flood-color="#3a2410" flood-opacity=".4"/></filter>
<filter id="lift2" x="-15%" y="-15%" width="130%" height="140%"><feDropShadow dx=".8" dy="1.8" stdDeviation="1.3" flood-color="#3a2410" flood-opacity=".38"/></filter>`;
const GRADS = new Map();
let gradsDirty = true;
const grad = (kind, hex) => {
  const id = kind + hex.slice(1);
  if (!GRADS.has(id)) {
    GRADS.set(id, kind === "g" ? `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(hex, "#ffffff", 0.24)}"/><stop offset=".55" stop-color="${hex}"/><stop offset="1" stop-color="${mix(hex, "#000000", 0.12)}"/></linearGradient>`
      : `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(hex, "#ffffff", 0.62)}"/><stop offset="1" stop-color="${mix(hex, "#ffffff", 0.12)}"/></linearGradient>`);
    gradsDirty = true;
  }
  return `url(#${id})`;
};
const flushDefs = () => { if (gradsDirty) { $("#defs defs").innerHTML = BASE_DEFS + [...GRADS.values()].join(""); gradsDirty = false; } };

// ---------- renderers: card(t,c) and back() draw on a 100x140 card; icon(t,c) on a 100x100 square ----------
function mesh(x0, y0, w, h, cols, rows, hex, rnd, amp) {
  const P = [];
  for (let j = 0; j <= rows; j++) { const row = []; for (let i = 0; i <= cols; i++) row.push([x0 + (i * w) / cols + (i > 0 && i < cols ? (rnd() - 0.5) * (w / cols) * 0.7 : 0), y0 + (j * h) / rows + (j > 0 && j < rows ? (rnd() - 0.5) * (h / rows) * 0.7 : 0)]); P.push(row); }
  let s = "";
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = P[j][i], b = P[j][i + 1], c = P[j + 1][i + 1], d = P[j + 1][i];
    for (const tr of (i + j) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
      const base = mix(hex, "#ffffff", 0.42 - ((cen(tr)[1] - y0) / h) * 0.3), l = (rnd() - 0.5) * amp, col = l > 0 ? mix(base, "#ffffff", l) : mix(base, "#000000", -l * 0.8);
      s += `<polygon points="${ps(tr)}" fill="${col}" stroke="${col}" stroke-width=".35"/>`;
    }
  }
  return s;
}
const R = {};
R[1] = {
  icon(t, c, rnd = rng("1" + t + c), hex = HEX(c)) {
    const ramp = [mix(hex, "#ffffff", 0.86), mix(hex, "#ffffff", 0.48), hex, mix(hex, "#10202e", 0.32)];
    let s = "";
    for (const sh of GEO[t]) {
      if (sh.k === "poly") {
        const base = sh.fill ?? ramp[sh.shade], pc = cen(sh.pts);
        for (const tr of tris(sh.pts)) {
          const tc = cen(tr), dx = tc[0] - pc[0], dy = tc[1] - pc[1], d = Math.hypot(dx, dy) || 1, l = ((-0.6 * dx - 0.8 * dy) / d) * 0.6 + (rnd() - 0.5) * 0.35;
          const col = l > 0 ? mix(base, "#ffffff", l * 0.32) : mix(base, "#06121c", -l * 0.26);
          s += `<polygon points="${ps(tr)}" fill="${col}" stroke="${col}" stroke-width=".4" stroke-linejoin="round"${sh.glow ? ' opacity=".7"' : ""}${rnd() < 0.16 ? ` class="tw" style="animation-delay:${(-rnd() * 4).toFixed(2)}s"` : ""}/>`;
        }
      } else if (sh.k === "dot") s += `<polygon points="${ps(ngon(sh.c, sh.r * 1.1, 6))}" fill="#1c2430"/>`;
      else if (sh.k === "ring") s += `<polygon points="${ps(ngon(sh.c, sh.r, 8))}" fill="none" stroke="${mix(hex, "#10202e", 0.4)}" stroke-width="3" stroke-linejoin="bevel"/>`;
      else s += `<polyline points="${ps(sh.pts)}" fill="none" stroke="#1c2430" stroke-width="1.6"/>`;
    }
    return s;
  },
  card(t, c) {
    const hex = HEX(c), rnd = rng("1" + t + c);
    return mesh(5, 5, 90, 130, 4, 6, hex, rnd, 0.2) + '<polygon points="5,112 95,112 90,121 95,130 5,130 10,121" fill="#fff"/><polygon points="5,112 10,121 5,130" fill="#d9dee5"/><polygon points="95,112 90,121 95,130" fill="#d9dee5"/>'
      + `<g transform="translate(12 13) scale(.76)">${this.icon(t, c, rnd, hex)}</g>`;
  },
  back() { const rnd = rng("1back"); return mesh(0, 0, 100, 140, 5, 7, ACC, rnd, 0.26) + `<polygon points="${ps(ngon([50, 70], 33, 6))}" fill="#fff" opacity=".14"/><g transform="translate(26 46) scale(.48)">${this.icon("boat", "white", rnd, "#dff0ec")}</g>`; },
};

const INK = "#1d1b26";
function raster(geo, ramp, n) {
  const u = 100 / n, sub = new Array(n * n).fill(null), out = new Array(n * n).fill(null);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const p = [(x + 0.5) * u, (y + 0.5) * u];
    for (let k = geo.length - 1; k >= 0; k--) { const sh = geo[k]; if (hit(sh, p)) { sub[y * n + x] = sh.k === "poly" ? sh.fill ?? ramp[sh.shade] : sh.k === "ring" ? ramp[3] : INK; break; } }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    out[i] = sub[i] ?? ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => sub[(y + dy) * n + x + dx] && x + dx >= 0 && x + dx < n && y + dy >= 0 && y + dy < n) ? INK : null);
  }
  return out;
}
function emit(g, W, H, cell) {
  const by = {};
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = g[y * W + x]; if (!c) continue;
    let x2 = x; while (x2 + 1 < W && g[y * W + x2 + 1] === c) x2++;
    const w = (x2 - x + 1) * cell; by[c] = (by[c] ?? "") + `M${x * cell} ${y * cell}h${w}v${cell}h-${w}z`; x = x2;
  }
  return Object.entries(by).map(([c, d]) => `<path fill="${c}" d="${d}"/>`).join("");
}
const pxRamp = (hex) => [mix(hex, "#ffffff", 0.9), mix(hex, "#ffffff", 0.55), hex, mix(hex, "#000000", 0.38)];
function pixelCard(geo, hex, back) {
  const W = 40, H = 56, g = new Array(W * H), light = mix(hex, "#ffffff", 0.72), bg1 = mix(hex, "#ffffff", back ? 0.08 : 0.5), bg2 = mix(hex, "#ffffff", back ? 0 : 0.28), foam = mix(hex, "#ffffff", back ? 0.4 : 0.72);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c = y < 33 ? bg1 : y === 33 || y === 35 ? ((x + y) % 2 ? bg1 : bg2) : y === 34 ? ((x + y) % 2 ? bg2 : bg1) : bg2;
    if ((y === 38 && (x + 1) % 7 < 3) || (y === 39 && (x + 4) % 7 < 2)) c = foam;
    if (back && y % 9 === 4 && (x + y) % 6 < 2) c = foam;
    if (x < 2 || y < 2 || x > W - 3 || y > H - 3) c = x === 0 || y === 0 || x === W - 1 || y === H - 1 ? INK : light;
    g[y * W + x] = c;
  }
  const n = back ? 24 : 32, ox = back ? 8 : 4, oy = back ? 16 : 5, sub = raster(geo, back ? ["#ffffff", "#e8f1ef", "#cfe3df", "#9fc7c1"] : pxRamp(hex), n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (sub[y * n + x]) g[(oy + y) * W + ox + x] = sub[y * n + x];
  if (!back) for (let y = 44; y <= 50; y++) for (let x = 3; x <= 36; x++) g[y * W + x] = y === 44 ? light : INK;
  return emit(g, W, H, 2.5);
}
R[2] = {
  icon(t, c) { return emit(raster(GEO[t], pxRamp(HEX(c)), 32), 32, 32, 100 / 32); },
  card(t, c) { return pixelCard(GEO[t], HEX(c), false); },
  back() { return pixelCard(GEO.boat, ACC, true); },
};

const PAPER3 = "#fbfaf6";
const hue3 = (c) => (c === "white" ? "#9a9a96" : HEX(c));
R[3] = {
  icon(t, c) {
    const hue = hue3(c), ink = mix(hue, "#000000", 0.38), tint = [PAPER3, mix(hue, PAPER3, 0.9), mix(hue, PAPER3, 0.76), mix(hue, PAPER3, 0.55)];
    let s = `<g stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">`;
    for (const sh of GEO[t]) {
      if (sh.k === "poly") {
        s += `<polygon points="${ps(sh.pts)}" fill="${sh.fill ? mix(hue, PAPER3, 0.3 + 0.65 * lum(sh.fill)) : tint[sh.shade]}" stroke-width="1.1"${sh.glow ? ' opacity=".55"' : ""}/>`;
        if (sh.pts.length >= 4 && !sh.skin) s += `<line x1="${sh.pts[0][0]}" y1="${sh.pts[0][1]}" x2="${sh.pts[2][0]}" y2="${sh.pts[2][1]}" stroke-width=".6" opacity=".45"/>`;
      } else if (sh.k === "dot") s += `<circle cx="${sh.c[0]}" cy="${sh.c[1]}" r="${sh.r * 0.8}" fill="${ink}" stroke="none"/>`;
      else if (sh.k === "ring") s += `<circle cx="${sh.c[0]}" cy="${sh.c[1]}" r="${sh.r}" fill="none" stroke-width="2"/>`;
      else s += `<polyline points="${ps(sh.pts)}" fill="none" stroke-width="1.1"/>`;
    }
    return s + "</g>";
  },
  card(t, c) { return `<rect width="100" height="140" fill="${PAPER3}"/><g transform="translate(23 25) scale(.54)">${this.icon(t, c)}</g><line x1="45" y1="95" x2="55" y2="95" stroke="${hue3(c)}" stroke-width=".6"/>`; },
  back() {
    const k = "#2f8f8a";
    return `<rect width="100" height="140" fill="${PAPER3}"/><g fill="none" stroke="${k}" stroke-width=".5" opacity=".8"><rect x="22" y="42" width="56" height="56"/><path d="M22 42 78 98M78 42 22 98"/><path d="M50 42v56M22 70h56" stroke-dasharray="1.6 1.4"/><path d="M50 42 22 70 50 98 78 70Z" stroke-dasharray="3 1.2 .6 1.2"/></g><text x="50" y="124" text-anchor="middle" font-family="Josefin Sans" font-weight="300" font-size="5" letter-spacing="2.2" fill="${k}">SEA SALT &amp; PAPER</text>`;
  },
};

const ramp4 = (hex) => [mix(hex, "#fffaf0", 0.84), mix(hex, "#fffaf0", 0.48), hex, mix(hex, "#3b2a1a", 0.28)];
R[4] = {
  icon(t, c, hex = HEX(c)) {
    const ramp = ramp4(hex), polys = GEO[t].filter((s) => s.k === "poly"), under = polys.filter((s) => !s.skin && (s.fill ? lum(s.fill) < 0.5 : s.shade >= 2));
    const poly = (s) => `<polygon points="${ps(s.pts)}" fill="${s.fill ?? ramp[s.shade]}" stroke="rgba(60,40,20,.28)" stroke-width=".45" stroke-linejoin="round"${s.glow ? ' opacity=".7"' : ""}/>`;
    const rest = GEO[t].filter((s) => s.k !== "poly").map((s) => s.k === "dot" ? `<circle cx="${s.c[0]}" cy="${s.c[1]}" r="${s.r}" fill="#2a2018"/>` : s.k === "ring" ? `<circle cx="${s.c[0]}" cy="${s.c[1]}" r="${s.r}" fill="none" stroke="${ramp[3]}" stroke-width="3.4"/>` : `<polyline points="${ps(s.pts)}" fill="none" stroke="#2a2018" stroke-width="1.5" stroke-linecap="round"/>`).join("");
    return `<g filter="url(#lift2)">${under.map(poly).join("")}</g><g filter="url(#lift)">${polys.filter((s) => !under.includes(s)).map(poly).join("")}</g>${rest}`;
  },
  card(t, c) {
    const hex = HEX(c);
    return `<rect width="100" height="140" fill="#eee4cf"/><rect width="100" height="140" fill="url(#linen)"/>`
      + `<rect x="7" y="7" width="86" height="103" rx="4" fill="${mix(hex, "#fffaf0", 0.3)}" filter="url(#cut)"/>`
      + `<path d="M7 88Q13.5 83 20 88T33 88T46 88T59 88T72 88T85 88T93 88V110H7Z" fill="${mix(hex, "#fffaf0", 0.58)}" filter="url(#cut)"/>`
      + `<g transform="translate(14 12) scale(.72)">${this.icon(t, c, hex)}</g>`
      + '<rect x="14" y="114" width="72" height="18" rx="2" fill="#fbf5e6" filter="url(#lift)"/><rect x="16.5" y="116.5" width="67" height="13" rx="1.5" fill="none" stroke="#a08a6a" stroke-width=".5" stroke-dasharray="1.6 1.2"/>'
      + '<rect width="100" height="140" fill="url(#fibre)" opacity=".6"/>';
  },
  back() {
    const w = (y, c) => `<path d="M-2 ${y}Q8 ${y - 6} 18 ${y}T38 ${y}T58 ${y}T78 ${y}T98 ${y}T118 ${y}V142H-2Z" fill="${c}" filter="url(#cut)"/>`;
    return `<rect width="100" height="140" fill="#2a6f6b"/><rect width="100" height="140" fill="url(#linen)"/>${w(84, "#3f8d86")}${w(102, "#5aa39b")}${w(120, "#86c0b6")}<g transform="translate(26 34) scale(.48)">${this.icon("boat", "white", "#f3ead6")}</g><rect x="5" y="5" width="90" height="130" rx="6" fill="none" stroke="#f3ead6" stroke-width=".7" stroke-dasharray="2 1.5" opacity=".8"/><rect width="100" height="140" fill="url(#fibre)" opacity=".5"/>`;
  },
};

const GOLD = "#b08d4a";
const ramp5 = (hex) => [mix(hex, "#ffffff", 0.9), mix(hex, "#ffffff", 0.55), hex, mix(hex, "#0a0f1a", 0.3)];
const frame5 = (stroke = GOLD) => `<rect x="3" y="3" width="94" height="134" rx="5" fill="none" stroke="${stroke}" stroke-width=".9"/><rect x="5.2" y="5.2" width="89.6" height="129.6" rx="3.8" fill="none" stroke="${stroke}" stroke-width=".35"/>`
  + [[5.2, 5.2], [94.8, 5.2], [5.2, 134.8], [94.8, 134.8]].map(([x, y]) => `<path d="M${x} ${y - 2.2}l2.2 2.2-2.2 2.2-2.2-2.2z" fill="${stroke}"/>`).join("");
R[5] = {
  icon(t, c, hex = HEX(c)) {
    const ramp = ramp5(hex);
    let s = "";
    for (const sh of GEO[t]) {
      if (sh.k === "poly") {
        const base = sh.fill ?? ramp[sh.shade], p = sh.pts;
        s += `<polygon points="${ps(p)}" fill="${grad("g", base)}" stroke="#fff" stroke-opacity=".75" stroke-width=".55" stroke-linejoin="miter"${sh.glow ? ' opacity=".7"' : ""}/>`;
        if (!sh.skin && !sh.glow) {
          const far = p.length === 3 ? mid(p[1], p[2]) : p[2];
          s += `<line x1="${p[0][0]}" y1="${p[0][1]}" x2="${far[0]}" y2="${far[1]}" stroke="${mix(base, "#000000", 0.45)}" stroke-opacity=".5" stroke-width=".38" stroke-dasharray="1.6 1"/>`;
        }
      } else if (sh.k === "dot") s += `<circle cx="${sh.c[0]}" cy="${sh.c[1]}" r="${sh.r}" fill="#141824"/><circle cx="${sh.c[0] - sh.r * 0.3}" cy="${sh.c[1] - sh.r * 0.3}" r="${sh.r * 0.3}" fill="#fff"/>`;
      else if (sh.k === "ring") s += `<circle cx="${sh.c[0]}" cy="${sh.c[1]}" r="${sh.r}" fill="none" stroke="${GOLD}" stroke-width="2.6"/>`;
      else s += `<polyline points="${ps(sh.pts)}" fill="none" stroke="#141824" stroke-width="1.1" stroke-linecap="round"/>`;
    }
    return s;
  },
  card(t, c) {
    const hex = HEX(c);
    return `<rect width="100" height="140" fill="#f8f3e7"/><rect x="8" y="13" width="84" height="90" rx="2.5" fill="${grad("p", hex)}"/><ellipse cx="50" cy="42" rx="38" ry="28" fill="#fff" opacity=".2"/><rect x="8" y="13" width="84" height="90" rx="2.5" fill="none" stroke="${GOLD}" stroke-width=".5"/>`
      + frame5() + `<g transform="translate(15 15) scale(.7)">${this.icon(t, c, hex)}</g><line x1="32" y1="127" x2="68" y2="127" stroke="${GOLD}" stroke-width=".4"/><path d="M50 125.4l1.6 1.6-1.6 1.6-1.6-1.6z" fill="${GOLD}"/>`;
  },
  back() {
    const g = "#d4b26a";
    return `<rect width="100" height="140" fill="#17223a"/><rect width="100" height="140" fill="${grad("p", "#24365c")}" opacity=".35"/>${frame5(g)}<g fill="none" stroke="${g}" stroke-width=".45"><path d="M50 36 84 70 50 104 16 70Z"/><path d="M50 36v68M16 70h68"/><path d="M50 36 36.5 70 50 104 63.5 70Z" stroke-dasharray="1.6 1"/><path d="M33 53 67 87M67 53 33 87" stroke-dasharray="1.6 1" opacity=".7"/></g><circle cx="50" cy="70" r="2" fill="${g}"/>`;
  },
};

// ---------- markup ----------
const CACHE = new Map();
const memo = (k, f) => { if (!CACHE.has(k)) CACHE.set(k, f()); return CACHE.get(k); };
const artOf = (t, c) => memo(`${S.style}|${t}|${c}`, () => R[S.style].card(t, c));
const backArt = () => memo(`${S.style}|back`, () => R[S.style].back());
const iconOf = (t, c) => memo(`${S.style}|icon|${t}|${c}`, () => R[S.style].icon(t, c));
function cardHTML(card, cls = "") {
  const [name, role] = CARD_INFO[card.t], [hex, cname] = COLORS[card.c], hk = card.c === "white" ? "#5d5d5a" : mix(hex, "#000000", 0.38);
  const html = `<div class="oc ${cls}" data-id="${card.id}" data-t="${card.t}" data-c="${card.c}" style="--c:${hex};--hk:${hk}" aria-label="${name}, ${cname}"><div class="oc-b"><div class="oc-f"><svg class="oc-svg" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">${artOf(card.t, card.c)}</svg><span class="oc-role">${role}</span><span class="oc-dot" title="${cname}"></span><span class="oc-name">${name}</span><i class="oc-shine"><b></b></i></div></div></div>`;
  flushDefs();
  return html;
}
const backHTML = (cls = "", st = "") => { const h = `<span class="ob ${cls}" style="${st}"><svg viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">${backArt()}</svg></span>`; flushDefs(); return h; };
const iconHTML = (t, c) => { const h = `<div class="sail"><svg viewBox="0 0 100 100" aria-hidden="true">${iconOf(t, c)}</svg></div>`; flushDefs(); return h; };
function fit(root = document) {
  for (const n of $$(".oc:not(.mini) .oc-name", root)) {
    n.style.fontSize = "";
    let s = parseFloat(getComputedStyle(n).fontSize);
    const max = n.parentElement.offsetWidth - 16, range = document.createRange(), scale = n.getBoundingClientRect().width / n.offsetWidth || 1;
    range.selectNodeContents(n);
    while (range.getBoundingClientRect().width / scale > max && s > 7) { s -= 0.5; n.style.fontSize = s + "px"; }
  }
}

// ---------- state ----------
let uid = 100, pick = rng("deal");
const mk = (t, c) => ({ id: ++uid, t, c: c ?? ALL[t][Math.floor(pick() * ALL[t].length)] });
const deal = () => { const types = Object.keys(DECK); return mk(types[Math.floor(pick() * types.length)]); };
const S = { style: 1, hand: [], discards: [[], []], played: [], opps: [], deck: 34, my: 12, sort: 0, busy: false };
function reset() {
  uid = 100; pick = rng("deal");
  S.hand = [mk("crab", "navy"), mk("boat", "yellow"), mk("shell", "green"), mk("mermaid", "white"), mk("crab", "sky"), mk("lighthouse", "purple"), mk("octopus", "sky")];
  S.discards = [[mk("penguin", "pink"), mk("shell", "grey"), mk("fish", "black")], [mk("octopus", "yellow"), mk("shark", "green"), mk("swimmer", "lorange"), mk("boat", "navy")]];
  S.played = [[mk("fish", "navy"), mk("fish", "yellow")]];
  S.opps = [{ name: "Ines", color: "#2f8f8a", n: 6, score: 18, played: [[mk("shark", "navy"), mk("swimmer", "sky")]] }, { name: "Theo", color: "#d79a2b", n: 5, score: 9, played: [] }];
  S.deck = 34; S.my = 12; S.sort = 0;
}
const TARGET = 35;

// ---------- rendering ----------
const say = (t) => { $("#status").textContent = t; };
const log = (t) => { $("#log").insertAdjacentHTML("afterbegin", `<li>${t}</li>`); const l = $$("#log li"); if (l.length > 6) l.at(-1).remove(); };
function renderAside() {
  const row = (name, pts, me, id) => `<div class="srow ${me ? "me" : ""}"><span>${name}</span><b ${id ? `id="${id}"` : ""}>${pts}</b><div class="bar"><i ${id ? `id="${id}Bar"` : ""} style="transform:scaleX(${Math.min(1, pts / TARGET)})"></i></div></div>`;
  $("#score").innerHTML = row("You", S.my, true, "myScore") + S.opps.map((o) => row(o.name, o.score)).join("");
}
function renderOpps() {
  $("#opps").innerHTML = S.opps.map((o, i) => `<div class="opp ${i === 0 ? "" : ""}" style="--pc:${o.color}"><div class="oname"><i>${o.name[0]}</i>${o.name}<b>${o.score}</b></div>
    <div class="ohand">${Array.from({ length: o.n }, (_, k) => backHTML("sm", `--i:${k};--n:${o.n}`)).join("")}</div><div class="oplayed">${o.played.map((d) => `<div class="duo">${d.map((c) => cardHTML(c, "mini")).join("")}</div>`).join("")}</div><small>${o.n} cards in hand</small></div>`).join("");
}
function renderPiles() {
  const pile = (k) => { const d = S.discards[k], top = d.at(-1), under = d.at(-2); return `<div class="pile" id="pile${k}"><div class="stack">${under ? cardHTML(under, "under") : ""}${top ? cardHTML(top, "top") : '<div class="oc empty"></div>'}</div><small>${k ? "Right" : "Left"} discard · ${d.length}</small></div>`; };
  $("#table").innerHTML = pile(0) + `<div class="pile deck" id="deck"><div class="stack">${backHTML("big under")}${backHTML("big top")}</div><b aria-hidden="true">${S.deck}<i>left</i></b><small>Draw pile</small><span class="deckleft">${S.deck} cards left</span></div>` + pile(1);
  fit($("#table"));
}
const setDeck = (n) => { S.deck = n; const b = $("#deck b"); if (b) b.innerHTML = `${n}<i>left</i>`; const l = $("#deck .deckleft"); if (l) l.textContent = `${n} cards left`; };
function renderPlayed(hideLast) {
  $("#played").innerHTML = S.played.length ? S.played.map((d, i) => `<div class="duo ${hideLast && i === S.played.length - 1 ? "hide" : ""}">${d.map((c) => cardHTML(c, "mini")).join("")}</div>`).join("") : '<p class="hint">No duos yet.</p>';
}
const ROT = () => (S.style === 2 ? 0 : 3.2);
const slotOf = (card) => $(`#hand .slot[data-id="${card.id}"]`);
const cardIn = (slot) => $(".oc", slot);
const rotOf = (slot) => +slot.style.getPropertyValue("--k") * ROT();
function layoutHand() {
  const hand = $("#hand"), n = S.hand.length, w = hand.clientWidth || 600, open = Math.min(100, (w - 130) / Math.max(1, n - 1));
  hand.style.setProperty("--sp-open", open + "px"); hand.style.setProperty("--sp", open * 0.72 + "px");
  const have = new Map($$(".slot", hand).map((s) => [+s.dataset.id, s]));
  S.hand.forEach((card, i) => {
    let s = have.get(card.id);
    if (!s) { s = document.createElement("div"); s.className = "slot"; s.dataset.id = card.id; s.innerHTML = `<div class="lift">${cardHTML(card)}</div>`; hand.append(s); fit(s); }
    have.delete(card.id);
    const k = i - (n - 1) / 2;
    s.style.setProperty("--k", k); s.style.setProperty("--ak", Math.abs(k)); s.style.setProperty("--i", i); s.style.zIndex = i + 1;
  });
  for (const s of have.values()) s.remove();
}
const GALLERY = ["crab", "boat", "fish", "shark", "swimmer", "shell", "octopus", "penguin", "sailor", "lighthouse", "shoal", "colony", "captain", "mermaid", "jellyfish", "lobster", "castcrabs", "seahorse", "starfish"];
function renderGallery() {
  $("#gtitle").textContent = `Card gallery · ${S.style}. ${STYLES[S.style][0]}`;
  $("#grid").innerHTML = GALLERY.map((t) => {
    const counts = {}; ALL[t].forEach((c) => (counts[c] = (counts[c] || 0) + 1));
    const [name, role] = CARD_INFO[t];
    return `<div class="grow"><div class="glabel"><b>${name}</b><span>${KIND[t].startsWith(role.toLowerCase()) ? KIND[t] : `${role} · ${KIND[t]}`}</span><span>${ALL[t].length} card${ALL[t].length > 1 ? "s" : ""}${SALT[t] ? " · Extra Salt" : ""}</span></div><div class="gcards">${Object.entries(counts).map(([c, n]) => `<figure>${cardHTML({ id: 0, t, c })}<figcaption>${COLORS[c][1]} ×${n}</figcaption></figure>`).join("")}</div></div>`;
  }).join("") + `<div class="grow"><div class="glabel"><b>Card back</b><span>Deck, opponents' hands</span></div><div class="gcards"><figure>${backHTML("big")}<figcaption>Back</figcaption></figure><figure class="smallbacks">${backHTML("sm", "--i:0;--n:3")}${backHTML("sm", "--i:1;--n:3")}${backHTML("sm", "--i:2;--n:3")}<figcaption>Opponent hand size</figcaption></figure></div></div>`;
  fit($("#grid"));
}
function renderAll() { $("#hand").innerHTML = ""; renderAside(); renderOpps(); renderPiles(); renderPlayed(); layoutHand(); renderGallery(); fit(); $("#turnTitle").textContent = "Your turn"; }

// ---------- motion ----------
const E = {
  backOut: (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; },
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  outQuint: (t) => 1 - (1 - t) ** 5,
  outQuad: (t) => 1 - (1 - t) ** 2,
};
// Motion personality per style: duration multiplier, easing, pixel steps and snap, arc height, spin, cloth sway.
const MOTION = {
  1: { k: 1, ease: E.backOut, css: "cubic-bezier(.34,1.56,.64,1)", arc: 1, spin: 12, sway: 0 },
  2: { k: 1.1, ease: E.outQuad, css: "steps(3, end)", steps: 8, snap: 4, arc: 1, spin: 0, sway: 0 },
  3: { k: 1.7, ease: E.inOutCubic, css: "cubic-bezier(.65,0,.35,1)", arc: 0.3, spin: 0, sway: 0 },
  4: { k: 1.25, ease: E.inOutSine, css: "cubic-bezier(.45,.05,.35,1)", arc: 0.8, spin: 5, sway: 7 },
  5: { k: 1.1, ease: E.outQuint, css: "cubic-bezier(.2,.8,.2,1)", arc: 0.55, spin: 3, sway: 0 },
};
const M = () => MOTION[S.style];
const RM = () => document.documentElement.classList.contains("rm");
let FROZEN = false;
const sleep = (ms) => (FROZEN ? new Promise(() => {}) : new Promise((r) => setTimeout(r, RM() ? Math.min(ms, 120) : ms * M().k)));
const lerp = (a, b, t) => a + (b - a) * t;
const tf = (s) => `translate(${s.x}px,${s.y}px) rotate(${s.r}deg) skewX(${s.k || 0}deg) scale(${s.s})`;
// Every scripted animation goes through A: it applies the style's easing or pixel steps and,
// under reduced motion, swaps the movement for a short fade to the end state.
function A(el, frames, o = {}) {
  const m = M();
  let anim;
  if (RM()) {
    const a = frames[0], z = frames.at(-1);
    anim = el.animate([{ opacity: a.opacity ?? 1, transform: z.transform ?? "none" }, { opacity: z.opacity ?? 1, transform: z.transform ?? "none" }], { duration: 140, fill: o.fill ?? "none" });
  } else {
    const fr = o.raw ? frames : frames.map((f) => ({ easing: o.dense ? (m.steps ? "steps(1, end)" : "linear") : m.steps ? "steps(3, end)" : o.easing ?? m.css, ...f }));
    anim = el.animate(fr, { duration: (o.d ?? 500) * m.k, delay: (o.delay ?? 0) * m.k, fill: o.fill ?? "none" });
  }
  if (FROZEN) anim.pause();
  return anim;
}
function path(fn) {
  const m = M(), N = m.steps ? m.steps + 1 : 30;
  return Array.from({ length: N }, (_, i) => {
    const t = i / (N - 1), s = fn(t, m.ease(t));
    if (m.snap) { s.x = Math.round(s.x / m.snap) * m.snap; s.y = Math.round(s.y / m.snap) * m.snap; }
    return { transform: tf(s), opacity: s.o ?? 1, offset: t };
  });
}
const box = (el) => { const r = el.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: el.offsetWidth || r.width }; };
const at = (g, b, extra = {}) => ({ x: b.cx - g._c[0], y: b.cy - g._c[1], s: b.w / 118, r: 0, o: 1, ...extra });
function ghost(html, b, o = {}) {
  const el = document.createElement("div");
  el.className = "ghost " + (o.cls || ""); el.innerHTML = `<div class="gin">${html}</div>`;
  el.style.left = b.cx - 59 + "px"; el.style.top = b.cy - 82 + "px";
  el._c = [b.cx, b.cy]; el._st = { x: 0, y: 0, s: b.w / 118, r: o.r || 0, o: 1 }; el.style.transform = tf(el._st);
  $("#fx").append(el); fit(el);
  return el;
}
function move(el, to, o = {}) {
  const from = { ...el._st }, m = M(), arc = (o.arc ?? 70) * m.arc, spin = (o.spin ?? 1) * m.spin;
  const fr = path((t, e) => ({ x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e) - arc * Math.sin(Math.PI * t), s: lerp(from.s, to.s, e), r: lerp(from.r, to.r, e) + spin * Math.sin(Math.PI * t), k: m.sway * Math.sin(t * Math.PI * 3) * (1 - t), o: lerp(from.o ?? 1, to.o ?? 1, t) }));
  el._st = { ...to };
  return A(el, fr, { d: o.d ?? 620, delay: o.delay, fill: "forwards", dense: true }).finished;
}
const POP = {
  1: [{ transform: "none" }, { transform: "translateY(-16px) scale(1.12) rotate(-3deg)", offset: 0.35 }, { transform: "none" }],
  2: [{ transform: "none" }, { transform: "translateY(-12px) scale(1.1)", offset: 0.3 }, { transform: "translateY(-4px)", offset: 0.65 }, { transform: "none" }],
  3: [{ transform: "none" }, { transform: "translateY(-9px) scale(1.04)", offset: 0.45 }, { transform: "none" }],
  4: [{ transform: "none" }, { transform: "translateY(-12px) rotate(-3deg) skewX(2deg) scale(1.06)", offset: 0.3 }, { transform: "translateY(-4px) rotate(2deg) skewX(-1.5deg)", offset: 0.65 }, { transform: "none" }],
  5: [{ transform: "none" }, { transform: "translateY(-11px) scale(1.07)", offset: 0.4 }, { transform: "none" }],
};
const pop = (el, delay = 0) => A(el, POP[S.style], { d: 560, delay }).finished;
const FLUTTER = {
  1: [{ transform: "none" }, { transform: "rotate(-4deg) scale(1.03)", offset: 0.2 }, { transform: "rotate(3deg)", offset: 0.45 }, { transform: "rotate(-1.5deg)", offset: 0.7 }, { transform: "none" }],
  2: [{ transform: "none" }, { transform: "translateX(3px)", offset: 0.25 }, { transform: "translateX(-3px)", offset: 0.5 }, { transform: "translateX(3px)", offset: 0.75 }, { transform: "none" }],
  3: [{ transform: "none" }, { transform: "rotate(-1.4deg)", offset: 0.5 }, { transform: "none" }],
  4: [{ transform: "none" }, { transform: "skewX(5deg) rotate(-2deg)", offset: 0.2 }, { transform: "skewX(-4deg) rotate(1.5deg)", offset: 0.45 }, { transform: "skewX(2deg) rotate(-.5deg)", offset: 0.7 }, { transform: "none" }],
  5: [{ transform: "none" }, { transform: "rotate(-2deg) translateY(-3px)", offset: 0.3 }, { transform: "rotate(1deg)", offset: 0.65 }, { transform: "none" }],
};
const SHINE = [{ transform: "translateX(-160%) skewX(-14deg)", opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: "translateX(360%) skewX(-14deg)", opacity: 0 }];
const BANNER = {
  1: [{ transform: "scale(2.2) rotate(-16deg)", opacity: 0 }, { transform: "scale(.94) rotate(-3deg)", opacity: 1, offset: 0.16 }, { transform: "scale(1) rotate(-4deg)", opacity: 1, offset: 0.24 }, { transform: "scale(1) rotate(-4deg)", opacity: 1, offset: 0.8 }, { transform: "scale(.9) rotate(-4deg) translateY(-30px)", opacity: 0 }],
  2: [{ transform: "scale(3)", opacity: 0 }, { transform: "scale(2)", opacity: 1, offset: 0.05 }, { transform: "scale(1.4)", opacity: 1, offset: 0.1 }, { transform: "scale(1)", opacity: 1, offset: 0.15 }, { transform: "scale(1)", opacity: 0, offset: 0.2 }, { transform: "scale(1)", opacity: 1, offset: 0.25 }, { transform: "scale(1)", opacity: 1, offset: 0.85 }, { transform: "translateY(-16px)", opacity: 0 }].map((f) => ({ ...f, easing: "steps(1, end)" })),
  3: [{ transform: "translateY(14px)", opacity: 0 }, { transform: "none", opacity: 1, offset: 0.25 }, { transform: "none", opacity: 1, offset: 0.8 }, { transform: "translateY(-8px)", opacity: 0 }],
  4: [{ transform: "translateY(-120%) rotate(-12deg)", opacity: 0 }, { transform: "rotate(6deg)", opacity: 1, offset: 0.18 }, { transform: "rotate(-3deg)", opacity: 1, offset: 0.28 }, { transform: "rotate(1.5deg)", opacity: 1, offset: 0.38 }, { transform: "rotate(0deg)", opacity: 1, offset: 0.48 }, { transform: "rotate(0deg)", opacity: 1, offset: 0.82 }, { transform: "translateY(30px) rotate(4deg)", opacity: 0 }],
  5: [{ transform: "scale(.92)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: 0.2 }, { transform: "scale(1)", opacity: 1, offset: 0.82 }, { transform: "scale(1.03)", opacity: 0 }],
};
async function banner(big, small, d = 1900) {
  const b = $("#obanner"), inner = b.firstElementChild;
  $("b", inner).textContent = big; $("span", inner).textContent = small; b.hidden = false;
  const sheen = $("i", inner);
  A(sheen, SHINE, { d: 900, delay: 300 });
  await A(inner, BANNER[S.style], { d, raw: S.style === 2, easing: "ease-in-out" }).finished;
  b.hidden = true;
}
function float(text, b, delay = 0) {
  const el = document.createElement("div");
  el.className = "float"; el.textContent = text; el.style.left = b.cx + "px"; el.style.top = b.cy + "px"; $("#fx").append(el);
  return A(el, [{ transform: "translate(-50%,-50%) scale(.6)", opacity: 0 }, { transform: "translate(-50%,-50%) translateY(-30px) scale(1.1)", opacity: 1, offset: 0.3 }, { transform: "translate(-50%,-50%) translateY(-50px)", opacity: 1, offset: 0.75 }, { transform: "translate(-50%,-50%) translateY(-70px)", opacity: 0 }], { d: 1400, delay, fill: "both" }).finished.then(() => el.remove());
}
function sparks(b, n = 12) {
  return Promise.all(Array.from({ length: n }, (_, i) => {
    const el = document.createElement("i"), a = (i / n) * Math.PI * 2, r = 64 + (i % 3) * 18, x = Math.cos(a) * r, y = Math.sin(a) * r * 1.25;
    el.className = "spark"; el.style.left = b.cx + "px"; el.style.top = b.cy + "px"; $("#fx").append(el);
    return A(el, [{ transform: "translate(0,0) scale(0)", opacity: 0 }, { transform: `translate(${x * 0.7}px,${y * 0.7}px) scale(1) rotate(45deg)`, opacity: 1, offset: 0.4 }, { transform: `translate(${x}px,${y}px) scale(0) rotate(90deg)`, opacity: 0 }], { d: 1100, delay: i * 45, fill: "both" }).finished.then(() => el.remove());
  }));
}
const foldHTML = (card) => `<div class="fold"><div class="fh ft"><div class="ff">${cardHTML(card)}</div></div><div class="fh fb"><div class="ff" style="top:-82px">${cardHTML(card)}</div><div class="fbk">${backHTML("big")}</div></div></div>`;
async function unfold(g, delay = 0, d = 560) {
  const px = !!M().steps;
  await Promise.all([A($(".fb", g), [{ transform: "scaleY(-1)", easing: px ? "steps(2, end)" : "cubic-bezier(.5,0,.9,.6)" }, { transform: "scaleY(0)", offset: 0.5, easing: px ? "steps(2, end)" : M().css }, { transform: "scaleY(1)" }], { d, delay, fill: "forwards", raw: true }).finished,
    A($(".fbk", g), [{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], { d, delay, fill: "forwards", raw: true }).finished]);
}
const flipHTML = (card) => `<div class="flip"><div class="fl-face">${cardHTML(card)}</div><div class="fl-back">${backHTML("big")}</div></div>`;
async function flip(g, d = 380) {
  const inner = $(".flip", g);
  await A(inner, [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { d: d / 2, fill: "forwards", easing: "ease-in" }).finished;
  $(".fl-face", g).style.opacity = 1; $(".fl-back", g).style.opacity = 0;
  await A(inner, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { d: d / 2, fill: "forwards", easing: "ease-out" }).finished;
}
async function flipEl(el, swap, d = 320) {
  await A(el, [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { d: d / 2, fill: "forwards", easing: "ease-in" }).finished;
  swap();
  await A(el, [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { d: d / 2, fill: "forwards", easing: "ease-out" }).finished;
}
async function land(g, card, o = {}) {
  S.hand.push(card); layoutHand();
  const slot = slotOf(card); slot.classList.add("pending");
  await move(g, at(g, box(cardIn(slot)), { r: rotOf(slot) }), { d: 640, ...o });
  slot.classList.remove("pending"); g.remove();
}
const nm = (c) => CARD_INFO[c.t][0].toLowerCase();

// ---------- actions ----------
async function drawOne(card, quick) {
  const g = ghost(foldHTML(card), box($("#deck .ob.top"))); setDeck(S.deck - 1);
  await move(g, { x: 0, y: -70, s: 1, r: 0, o: 1 }, { d: quick ? 360 : 480, arc: 20 });
  await unfold(g, 0, quick ? 380 : 560);
  await land(g, card, { d: quick ? 500 : 640 });
}
async function ensure(types) {
  const have = [...S.hand];
  for (const t of types) { const i = have.findIndex((c) => c.t === t); if (i >= 0) have.splice(i, 1); else await drawOne(mk(t), true); }
}
const ACT = {
  async flutter() { say("Paper flutter: each card in hand ripples like a loose sheet."); await Promise.all(S.hand.map((c, i) => A($(".oc-f", slotOf(c)), FLUTTER[S.style], { d: 900, delay: i * 70 }).finished)); },
  async fan() { say("Hover the hand: it fans out. Hover a card: it lifts."); const h = $("#hand"); h.classList.add("open"); await sleep(1400); h.classList.remove("open"); await sleep(450); },
  async lift() { say("Hover lift."); const s = slotOf(S.hand[Math.floor(S.hand.length / 2)]); s.classList.add("hov"); await sleep(1100); s.classList.remove("hov"); await sleep(400); },
  async select() { say("Click a card to select it: it rises."); const ss = S.hand.slice(0, 2).map(slotOf); for (const s of ss) { s.classList.add("sel"); await sleep(220); } await sleep(900); ss.forEach((s) => s.classList.remove("sel")); await sleep(400); },
  async shimmer() { say("Crease shimmer: light runs along the folds."); await Promise.all(S.hand.map((c, i) => A($(".oc-shine b", slotOf(c)), SHINE, { d: 900, delay: i * 90 }).finished)); },
  async reorder() {
    const ORDER = Object.keys(ALL); S.sort = (S.sort + 1) % 3;
    S.hand.sort([(a, b) => ORDER.indexOf(a.t) - ORDER.indexOf(b.t), (a, b) => a.c.localeCompare(b.c), (a, b) => b.id - a.id][S.sort]);
    say(`Reorder: hand sorted by ${["type", "colour", "newest"][S.sort]}; cards slide to their new places.`); layoutHand(); await sleep(800);
  },
  async draw() {
    say("Draw: two cards unfold from the deck. Keep one, discard the other.");
    const keep = deal(), toss = deal(), d = box($("#deck .ob.top"));
    const g1 = ghost(foldHTML(keep), d), g2 = ghost(foldHTML(toss), d); setDeck(S.deck - 2);
    await Promise.all([move(g1, { x: -74, y: -80, s: 1, r: -4, o: 1 }, { d: 520, arc: 30 }), move(g2, { x: 74, y: -80, s: 1, r: 4, o: 1 }, { d: 520, arc: 30, delay: 80 })]);
    await Promise.all([unfold(g1), unfold(g2, 110)]);
    await sleep(250);
    const pileBox = box($("#pile0 .stack"));
    await Promise.all([land(g1, keep), move(g2, at(g2, pileBox, { r: -3 }), { delay: 140 }).then(() => { S.discards[0].push(toss); renderPiles(); g2.remove(); })]);
    log(`You drew and kept a <b>${nm(keep)}</b>.`);
  },
  async discard() {
    const k = S.discards[1].length ? 1 : 0, d = S.discards[k]; if (!d.length) return;
    say("Pick from a discard pile: the top card peels off and arcs into your hand.");
    const card = d.pop(), g = ghost(cardHTML(card), box($(`#pile${k} .top`))); renderPiles();
    await move(g, { x: 0, y: -36, s: 1.06, r: -6, o: 1 }, { d: 320, arc: 0 });
    await land(g, card, { arc: 90 });
    log(`You took a <b>${nm(card)}</b> from a discard pile.`);
  },
  crab: () => duo("crab"), boat: () => duo("boat"), fish: () => duo("fish"), shark: () => duo("shark"),
  async mermaid() {
    await ensure(["mermaid"]);
    say("Mermaid shimmer: she scores one point per card of your most common colour.");
    const m = S.hand.find((c) => c.t === "mermaid"), slot = slotOf(m), card = cardIn(slot);
    slot.classList.add("sel"); await sleep(380);
    const b = box(card);
    await Promise.all([A($(".oc-shine b", card), SHINE, { d: 700 }).finished, A($(".oc-shine b", card), SHINE, { d: 700, delay: 600 }).finished, sparks(b, 12)]);
    const counts = {}; S.hand.forEach((c) => { if (c.t !== "mermaid") counts[c.c] = (counts[c.c] || 0) + 1; });
    const [best, n] = Object.entries(counts).sort((a, z) => z[1] - a[1])[0] ?? ["navy", 0];
    await Promise.all([...S.hand.filter((c) => c.c === best && c.t !== "mermaid").map((c, i) => pop($(".oc-b", slotOf(c)), i * 140)), float(`+${n} · ${COLORS[best][1]}`, { cx: b.cx, cy: b.cy - 100 })]);
    slot.classList.remove("sel"); await sleep(300);
  },
  async collector() {
    await ensure(["shell", "shell", "shell"]);
    say("Collector pop: shells score 0, 2, 4 … as the set grows.");
    const shells = S.hand.filter((c) => c.t === "shell").slice(0, 3), LAD = [0, 0, 2, 4];
    const pops = [];
    for (const [i, c] of shells.entries()) { const s = slotOf(c); pops.push(pop($(".oc-b", s)), float(i ? "+2" : "+0", { cx: box(cardIn(s)).cx, cy: box(cardIn(s)).cy - 110 })); await sleep(330); }
    const hb = box($("#hand")); pops.push(float(`Shells · ${LAD[shells.length]} points`, { cx: hb.cx, cy: hb.cy - 150 }, 200));
    await Promise.all(pops);
  },
  async multiplier() {
    await ensure(["lighthouse", "boat", "boat"]);
    say("Multiplier pop: the lighthouse scores 1 point per boat.");
    const lh = S.hand.find((c) => c.t === "lighthouse"), boats = S.hand.filter((c) => c.t === "boat"), ls = slotOf(lh);
    ls.classList.add("sel"); await sleep(350);
    const lb = box(cardIn(ls)), beam = document.createElement("i"); beam.className = "beam"; beam.style.left = lb.cx + "px"; beam.style.top = lb.cy - 50 + "px"; $("#fx").append(beam);
    const sweep = A(beam, [{ transform: "rotate(-150deg) scaleX(.2)", opacity: 0 }, { transform: "rotate(-120deg) scaleX(1)", opacity: 0.9, offset: 0.25 }, { transform: "rotate(-60deg) scaleX(1)", opacity: 0.9, offset: 0.8 }, { transform: "rotate(-40deg) scaleX(.5)", opacity: 0 }], { d: 1500, fill: "both", easing: "ease-in-out" }).finished;
    const pops = [pop($(".oc-b", ls))];
    for (const c of boats) { const s = slotOf(c), bb = box(cardIn(s)); pops.push(pop($(".oc-b", s)), float("×1", { cx: bb.cx, cy: bb.cy - 110 })); await sleep(300); }
    pops.push(float(`Lighthouse · +${boats.length}`, { cx: lb.cx, cy: lb.cy - 130 }));
    await Promise.all([...pops, sweep]); beam.remove(); ls.classList.remove("sel"); await sleep(300);
  },
  async stop() {
    say("STOP: the round ends; every hand is revealed and scored.");
    const ban = banner("STOP!", "The round ends. Everyone reveals and scores.", 2100);
    await sleep(700); await revealOpps(); await ban; log("You said <b>STOP</b>.");
  },
  async last() {
    say("LAST CHANCE: everyone else gets one more turn; you bet on scoring most.");
    const ban = banner("LAST CHANCE", "Everyone else takes one more turn.", 2100);
    await sleep(600);
    await Promise.all([...$$(".opp").map((o, i) => pop(o, i * 200)), ...S.hand.map((c, i) => pop($(".oc-b", slotOf(c)), 300 + i * 70))]);
    await ban; log("You called <b>LAST CHANCE</b>.");
  },
  async shuffle() {
    say("Shuffle: the discards and played duos go back into the deck, which riffles; one card turns up on each discard pile.");
    const deckB = box($("#deck .ob.top"));
    const srcs = [...$$("#table .pile:not(.deck) .oc:not(.empty)"), ...$$("#played .oc")];
    const gs = srcs.map((el) => { const c = { id: 0, t: el.dataset.t, c: el.dataset.c }, g = ghost(cardHTML(c), box(el)); el.style.opacity = 0; return g; });
    await Promise.all(gs.map((g, i) => move(g, at(g, deckB, { r: ((i % 5) - 2) * 6 }), { d: 620, delay: i * 70, arc: 50 })));
    gs.forEach((g) => g.remove());
    const gathered = S.discards[0].length + S.discards[1].length + S.played.flat().length;
    S.played = []; S.discards = [[], []]; renderPiles(); renderPlayed(); setDeck(S.deck + gathered);
    const stack = $("#deck .stack"); stack.style.opacity = 0;
    const L = ghost(backHTML("big"), deckB), Rg = ghost(backHTML("big"), deckB);
    await Promise.all([move(L, { x: -72, y: 0, s: 1, r: -8, o: 1 }, { d: 380, arc: 10 }), move(Rg, { x: 72, y: 0, s: 1, r: 8, o: 1 }, { d: 380, arc: 10 })]);
    const drops = [];
    for (let i = 0; i < 8; i++) { const from = i % 2 ? Rg : L, g = ghost(backHTML("big"), { cx: deckB.cx + from._st.x, cy: deckB.cy, w: 118 }, { r: from._st.r }); drops.push(move(g, at(g, deckB, { r: 0 }), { d: 300, delay: i * 70, arc: 18 }).then(() => g.remove())); }
    await Promise.all(drops);
    await Promise.all([move(L, { x: 0, y: 0, s: 1, r: 0, o: 1 }, { d: 260, arc: 0 }), move(Rg, { x: 0, y: 0, s: 1, r: 0, o: 1 }, { d: 260, arc: 0 })]);
    L.remove(); Rg.remove(); stack.style.opacity = "";
    for (const k of [0, 1]) {
      const c = deal(), g = ghost(flipHTML(c), box($("#deck .ob.top"))); setDeck(S.deck - 1);
      await move(g, at(g, box($(`#pile${k} .stack`)), { r: k ? 3 : -3 }), { d: 520, arc: 40 });
      await flip(g); S.discards[k].push(c); renderPiles(); g.remove();
    }
    log("The deck was <b>shuffled</b>.");
  },
  async score() {
    say("Scoring tally: each line counts up, the cards that earn it pop, and your score bar fills.");
    const lines = scoreLines(), panel = $("#tally");
    panel.innerHTML = `<h2>Round score</h2>${lines.map((l) => `<div class="tline"><span>${l.label}</span><b>0</b></div>`).join("")}<div class="ttotal"><span>Total</span><b>0</b></div>`;
    panel.hidden = false;
    await A(panel, [{ transform: "translate(-50%,-50%) scale(.85)", opacity: 0 }, { transform: "translate(-50%,-50%)", opacity: 1 }], { d: 420, fill: "both" }).finished;
    let total = 0;
    for (const [i, row] of $$(".tline", panel).entries()) {
      await A(row, [{ opacity: 0, transform: "translateX(-14px)" }, { opacity: 1, transform: "none" }], { d: 300, fill: "both" }).finished;
      lines[i].cards.forEach((c, j) => { const s = slotOf(c); if (s) pop($(".oc-b", s), j * 60); });
      await count($("b", row), 0, lines[i].pts); total += lines[i].pts;
    }
    const tb = $(".ttotal b", panel); await count(tb, 0, total); await pop(tb);
    const old = S.my; S.my += total;
    await Promise.all([A($("#myScoreBar"), [{ transform: `scaleX(${Math.min(1, old / TARGET)})` }, { transform: `scaleX(${Math.min(1, S.my / TARGET)})` }], { d: 800, fill: "forwards" }).finished, count($("#myScore"), old, S.my)]);
    await sleep(900);
    await A(panel, [{ transform: "translate(-50%,-50%)", opacity: 1 }, { transform: "translate(-50%,-50%) translateY(-12px)", opacity: 0 }], { d: 380, fill: "forwards" }).finished;
    panel.hidden = true; log(`You scored <b>${total}</b> this round.`);
  },
};
const DUO = { crab: ["crab", "crab", "Crab duo!", "Search a discard pile and take any card."], boat: ["boat", "boat", "Boat duo!", "Take another turn."], fish: ["fish", "fish", "Fish duo!", "Draw the top card of the deck."], shark: ["shark", "swimmer", "Shark + swimmer!", "Steal a random card from an opponent."] };
async function duo(kind) {
  const [a, b, big, small] = DUO[kind];
  await ensure([a, b]);
  say(`${big} The pair flies to the table, then: ${small.toLowerCase()}`);
  const pair = []; for (const t of [a, b]) pair.push(S.hand.find((c) => c.t === t && !pair.includes(c)));
  const slots = pair.map(slotOf);
  for (const s of slots) { s.classList.add("sel"); await sleep(200); }
  await sleep(260);
  const gs = pair.map((c, i) => ghost(cardHTML(c), box(cardIn(slots[i])), { r: rotOf(slots[i]) }));
  S.hand = S.hand.filter((c) => !pair.includes(c)); layoutHand();
  S.played.push(pair); renderPlayed(true);
  const targets = $$("#played .duo:last-child .oc");
  await Promise.all(gs.map((g, i) => move(g, at(g, box(targets[i]), { r: i ? 6 : 0 }), { d: 700, delay: i * 110, arc: 60 })));
  $("#played .duo:last-child").classList.remove("hide"); gs.forEach((g) => g.remove());
  const ban = banner(big, small, 1500);
  await sleep(520);
  await EFFECT[kind]();
  await ban;
  log(`You played a <b>${kind === "shark" ? "shark + swimmer" : kind}</b> duo.`);
}
const EFFECT = {
  async crab() {
    const k = S.discards[0].length >= S.discards[1].length ? 0 : 1, pile = S.discards[k]; if (!pile.length) return;
    const show = pile.slice(-5), b = box($(`#pile${k} .stack`)), gs = show.map((c) => ghost(cardHTML(c), b));
    S.discards[k] = pile.slice(0, -show.length); renderPiles();
    const n = gs.length;
    await Promise.all(gs.map((g, i) => move(g, { x: (i - (n - 1) / 2) * 60, y: -180, s: 0.72, r: (i - (n - 1) / 2) * 7, o: 1 }, { d: 560, delay: i * 60, arc: 20 })));
    const pi = Math.min(1, n - 1), chosen = show[pi];
    await pop(gs[pi].firstElementChild);
    await Promise.all([land(gs[pi], chosen), ...gs.filter((_, i) => i !== pi).map((g, i) => move(g, { x: 0, y: 0, s: 1, r: 0, o: 1 }, { d: 480, delay: 200 + i * 50, arc: 10 }))]);
    S.discards[k].push(...show.filter((c) => c !== chosen)); renderPiles(); gs.forEach((g) => g.remove());
  },
  async boat() {
    const sea = $("#table").getBoundingClientRect(), W = sea.width - 140, m = M();
    const g = ghost(iconHTML("boat", "navy"), { cx: sea.left + 70, cy: sea.top + 34, w: 118 });
    const fr = path((t, e) => ({ x: W * (m.steps ? t : E.inOutSine(t)), y: Math.sin(t * Math.PI * 4) * 6, r: m.spin ? Math.sin(t * Math.PI * 4 + 1) * 7 : 0, s: 0.55, o: t < 0.1 ? t * 10 : t > 0.9 ? (1 - t) * 10 : 1 }));
    const title = $("#turnTitle"), tag = $("#again");
    title.textContent = "Your turn again"; tag.hidden = false;
    await Promise.all([A(g, fr, { d: 1700, dense: true, fill: "forwards" }).finished, pop(tag), A($("svg", tag), [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { d: 900, delay: 200 }).finished]);
    g.remove(); await sleep(400); tag.hidden = true; title.textContent = "Your turn";
  },
  fish: () => drawOne(deal()),
  async shark() {
    const opp = $(".opp"), victim = $$(".ohand .ob", opp).at(-1), ob = opp.getBoundingClientRect(), vb = box(victim);
    const fin = ghost(iconHTML("shark", "navy"), { cx: ob.left + 40, cy: vb.cy + 6, w: 70 });
    await move(fin, at(fin, { cx: vb.cx - 34, cy: vb.cy + 6, w: 70 }), { d: 800, arc: 0, spin: 2 });
    victim.style.opacity = 0;
    const card = deal(), g = ghost(flipHTML(card), vb);
    move(fin, { ...fin._st, x: fin._st.x + 220, o: 0 }, { d: 700, arc: 0 }).then(() => fin.remove());
    await move(g, { x: 0, y: 70, s: 0.8, r: 0, o: 1 }, { d: 420, arc: 0 });
    await flip(g);
    await land(g, card);
    S.opps[0].n--; renderOpps(); log(`You stole a <b>${nm(card)}</b> from Ines.`);
  },
};
async function revealOpps() {
  const backs = $$(".ohand .ob"), faces = backs.map(() => deal());
  await Promise.all(backs.map((b, i) => sleep(i * 50).then(() => flipEl(b, () => { b.classList.add("face"); b.innerHTML = `<svg viewBox="0 0 100 140" preserveAspectRatio="none">${artOf(faces[i].t, faces[i].c)}</svg>`; flushDefs(); }))));
  await sleep(1100);
  await Promise.all(backs.map((b, i) => sleep(i * 40).then(() => flipEl(b, () => { b.classList.remove("face"); b.innerHTML = `<svg viewBox="0 0 100 140" preserveAspectRatio="none">${backArt()}</svg>`; }))));
}
function scoreLines() {
  const h = S.hand, all = [...h, ...S.played.flat()], n = (t, list = h) => list.filter((c) => c.t === t).length, L = [];
  const add = (label, pts, cards) => { if (pts) L.push({ label, pts, cards }); };
  add(`Played duos ×${S.played.length}`, S.played.length, []);
  for (const t of ["crab", "boat", "fish"]) { const k = Math.floor(n(t) / 2); add(`${CARD_INFO[t][0]} pairs in hand`, k, h.filter((c) => c.t === t).slice(0, k * 2)); }
  add("Shark + swimmer in hand", Math.min(n("shark"), n("swimmer")), h.filter((c) => c.t === "shark" || c.t === "swimmer"));
  const LAD = { shell: [0, 0, 2, 4, 6, 8, 10], octopus: [0, 0, 3, 6, 9, 12], penguin: [0, 1, 3, 5], sailor: [0, 0, 5] };
  for (const t in LAD) { const k = Math.min(n(t), LAD[t].length - 1); add(`${CARD_INFO[t][0]} ×${k}`, LAD[t][k], h.filter((c) => c.t === t)); }
  const MUL = { lighthouse: ["boat", 1], shoal: ["fish", 1], colony: ["penguin", 2], captain: ["sailor", 3] };
  for (const t in MUL) if (n(t)) add(`${CARD_INFO[t][0]} × ${MUL[t][0]}s`, n(t) * n(MUL[t][0], all) * MUL[t][1], h.filter((c) => c.t === t || c.t === MUL[t][0]));
  if (n("mermaid")) { const counts = {}; all.forEach((c) => { if (c.t !== "mermaid") counts[c.c] = (counts[c.c] || 0) + 1; }); const [best, k] = Object.entries(counts).sort((a, z) => z[1] - a[1])[0] ?? ["navy", 0]; add(`Mermaid · ${COLORS[best][1].toLowerCase()} ×${k}`, k, h.filter((c) => c.t === "mermaid" || c.c === best)); }
  return L;
}
async function count(el, from, to) { const steps = Math.max(1, Math.min(12, Math.abs(to - from))); for (let i = 1; i <= steps; i++) { await sleep(320 / steps); el.textContent = Math.round(from + ((to - from) * i) / steps); } }

// ---------- lab controls ----------
const ACTIONS = [
  ["hand", "flutter", "Paper flutter"], ["hand", "fan", "Fan out"], ["hand", "lift", "Hover lift"], ["hand", "select", "Select raise"], ["hand", "shimmer", "Crease shimmer"], ["hand", "reorder", "Reorder slide"],
  ["play", "draw", "Draw (unfold)"], ["play", "discard", "Pick discard"], ["play", "crab", "Crab duo · search"], ["play", "boat", "Boat duo · extra turn"], ["play", "fish", "Fish duo · draw"], ["play", "shark", "Shark + swimmer · steal"],
  ["play", "mermaid", "Mermaid shimmer"], ["play", "collector", "Collector pop"], ["play", "multiplier", "Multiplier pop"], ["play", "stop", "Stop"], ["play", "last", "Last chance"], ["play", "shuffle", "Shuffle"], ["play", "score", "Scoring tally"],
];
async function run(name) {
  if (S.busy) return false;
  S.busy = true; document.body.classList.add("busy");
  try { await ACT[name](); } catch (e) { __errs.push(`${name}: ${e.stack || e}`); console.error(e); }
  finally { S.busy = false; document.body.classList.remove("busy"); }
  return true;
}
async function runAll() {
  reset(); renderAll();
  for (const [, name] of ACTIONS) { await run(name); await sleep(200); if (name === "multiplier") { reset(); renderAll(); } }
  return __errs.slice();
}
function setStyle(n) {
  n = +n; if (!R[n]) n = 1;
  S.style = n; document.documentElement.dataset.s = n;
  $$(".tab").forEach((b) => b.setAttribute("aria-selected", String(+b.dataset.s === n)));
  $("#blurb").innerHTML = `<b>${n}. ${STYLES[n][0]}.</b> ${STYLES[n][1]}`;
  if (location.hash !== "#" + n) history.replaceState(null, "", location.pathname + location.search + "#" + n);
  renderAll();
}
function init() {
  $("#tabs").innerHTML = Object.entries(STYLES).map(([n, [name]]) => `<button class="tab" role="tab" data-s="${n}"><kbd>${n}</kbd>${name}</button>`).join("");
  const group = (g) => ACTIONS.filter((a) => a[0] === g).map(([, id, label]) => `<button class="act" data-act="${id}">${label}</button>`).join("");
  $("#acts").innerHTML = `<span class="grp">In hand</span>${group("hand")}<span class="grp">When played</span>${group("play")}<span class="grp">Lab</span><button class="act alt" id="runAll">Run all</button><button class="act alt" id="reset">Reset table</button>`;
  $("#tabs").addEventListener("click", (e) => { const b = e.target.closest(".tab"); if (b) setStyle(b.dataset.s); });
  $("#acts").addEventListener("click", (e) => { const b = e.target.closest(".act[data-act]"); if (b) run(b.dataset.act); });
  $("#runAll").addEventListener("click", () => runAll());
  $("#reset").addEventListener("click", () => { if (!S.busy) { reset(); renderAll(); } });
  $("#hand").addEventListener("click", (e) => { const s = e.target.closest(".slot"); if (s && !S.busy) s.classList.toggle("sel"); });
  $("#playDuo").addEventListener("click", () => {
    const sel = $$("#hand .slot.sel").map((s) => S.hand.find((c) => c.id === +s.dataset.id));
    const kind = sel.length === 2 && (sel[0].t === sel[1].t ? ["crab", "boat", "fish"].find((k) => k === sel[0].t) : sel.every((c) => c.t === "shark" || c.t === "swimmer") && sel[0].t !== sel[1].t ? "shark" : null);
    if (kind) { $$("#hand .slot.sel").forEach((s) => s.classList.remove("sel")); run(kind); } else { say("Select two matching cards (or a shark and a swimmer) first."); A($("#hand"), FLUTTER[S.style], { d: 500 }); }
  });
  $("#endTurn").addEventListener("click", () => run("stop"));
  addEventListener("hashchange", () => setStyle(location.hash.slice(1)));
  addEventListener("keydown", (e) => { if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[1-5]$/.test(e.key) && !/INPUT|TEXTAREA/.test(e.target.tagName)) setStyle(e.key); });
  const rmQ = matchMedia("(prefers-reduced-motion: reduce)"), rmBox = $("#rmToggle");
  rmBox.checked = rmQ.matches; document.documentElement.classList.toggle("rm", rmQ.matches);
  rmBox.addEventListener("change", () => document.documentElement.classList.toggle("rm", rmBox.checked));
  let rz; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(layoutHand, 120); });
  reset(); setStyle(location.hash.slice(1) || 1);
  window.lab = { run, runAll, setStyle, S, errors: () => __errs.slice() };
  // ?shot=<action>@<ms> runs one action and freezes every animation at that moment, for screenshots.
  const shot = new URLSearchParams(location.search).get("shot");
  if (shot) { const [name, ms] = shot.split("@"); document.fonts.ready.then(() => { run(name); setTimeout(() => { FROZEN = true; document.getAnimations().forEach((a) => a.pause()); document.body.classList.add("frozen"); }, +ms || 600); }); }
}
document.fonts.ready.then(() => fit());
init();
})();

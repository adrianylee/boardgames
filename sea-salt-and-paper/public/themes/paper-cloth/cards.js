// Paper & cloth card art for Sea Salt & Paper. Card layout follows the published game's conventions:
// a white linen border around a flat, saturated field in the card's colour, a white badge top left
// with the card's role word over a folded icon, one large faceless folded model in the middle on a
// prop, and the card's name on a stitched paper label at the bottom. Point values live in the hover
// details, not on the card.
// Per card type, drawn from the card's colour tones k:
//   model(k)      the folded figure, drawn in any coordinates
//   prop(k, f)    optional pieces behind the model (a rock, grass), in card units (100 x 140)
//   front(k, f)   optional pieces in front of it (water lapping a hull)
// f is fit(t): f.at(x, y) maps a model point to card units and f.box is the model's box on the card.
// Nobody places a model by hand: fit(t) scales the model's bounding box to fill box(t), so every
// figure has the same size and is centred in the same box, clear of the badge and the label. Props
// may run under the badge and the label: those are painted after the art, so text is always on top.
(() => {
const CREAM = "#fffaf0", UMBER = "#3b2a1a", EDGE = "rgba(60,40,20,.28)";
const FIELD = { x: 3.4, y: 3.4, w: 93.2, h: 133.2, rx: 5.2 };
const SIZE = 70.4, SIZES = { shell: 51.2 }, GROUND = 107;
const box = (t) => { const s = SIZES[t] ?? SIZE; return { cx: 50, cy: GROUND - s / 2, w: s, h: s }; };
// The small 50 px cards drop the badge, label and props and give the model most of the field.
const MINI = { cx: 50, cy: 72, w: 70, h: 70 };
// The role badge and the name label keep their areas clear of the model.
const BADGE = { x: 6.5, y: 8, w: 17, h: 18, word: 5.2 };
const LABEL = { x: 12, y: 114.5, w: 76, h: 17.5 };
const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => "#" + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => { const A = hx(a), B = hx(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const toHsl = (hex) => {
  const [r, g, b] = hx(hex).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
};
const fromHsl = (h, s, l) => {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return toHex([r + m, g + m, b + m].map((v) => v * 255));
};
// The deck colour pushed toward full saturation. Near-white is left alone so white still reads as
// white, and the near-neutrals (black, grey) get only a little more so they stay neutral.
function vivid(hex) {
  const [h, s, l] = toHsl(hex);
  if (l > 0.9) return hex;
  return fromHsl(h, s < 0.2 ? s * 1.25 : Math.min(1, s * 1.3 + 0.06), l > 0.6 ? l - 0.04 : l);
}
const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const rng = (seed) => { let a = hash(seed); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const quad = (a, c, b, t) => [(1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];
const P = (pts) => pts.map((p) => `${+p[0].toFixed(2)},${+p[1].toFixed(2)}`).join(" ");
const ellipse = (cx, cy, rx, ry, n = 12, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + (i / n) * Math.PI * 2; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });

// Fine detail (stitches, creases, scales) is left out of the 50 px mini cards, where it turns to noise.
let DETAIL = true;
// A model facet has a hairline paper edge; a backdrop piece does not.
const facet = (pts, fill) => `<polygon points="${P(pts)}" fill="${fill}" stroke="${EDGE}" stroke-width=".4" stroke-linejoin="round"/>`;
const piece = (pts, fill) => `<polygon points="${P(pts)}" fill="${fill}"/>`;
const stitch = (pts, color, w = 0.55) => (DETAIL ? `<polyline points="${P(pts)}" fill="none" stroke="${color}" stroke-width="${w}" stroke-dasharray="1.5 1.1" stroke-linecap="round"/>` : "");
const crease = (a, b, color, op = 0.55) => (DETAIL ? `<line x1="${+a[0].toFixed(2)}" y1="${+a[1].toFixed(2)}" x2="${+b[0].toFixed(2)}" y2="${+b[1].toFixed(2)}" stroke="${color}" stroke-width=".35" stroke-opacity="${op}" stroke-dasharray="1.3 .9"/>` : "");
const centroid = (pts) => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
const inset = (pts, d) => { const c = centroid(pts); return pts.map((p) => { const L = Math.hypot(p[0] - c[0], p[1] - c[1]) || 1; return lerp(c, p, Math.max(0, 1 - d / L)); }); };
// A cloth panel: the facet, a linen weave over it and a running stitch just inside its edge.
const patch = (pts, fill, thread, op = 0.6, d = 1.3) => facet(pts, fill) + `<polygon points="${P(pts)}" fill="url(#pc-linen)" opacity="${op}"/>` + stitch([...inset(pts, d), inset(pts, d)[0]], thread, 0.45);
// Felt: a matt fibre overlay instead of the weave.
const felt = (pts, fill) => facet(pts, fill) + `<polygon points="${P(pts)}" fill="url(#pc-fibre)" opacity=".55"/>`;

const lum = (hex) => { const [r, g, b] = hx(hex).map((u) => { u /= 255; return u > 0.04045 ? ((u + 0.055) / 1.055) ** 2.4 : u / 12.92; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
// The field is the vivid card colour itself. The badge icon and the point numbers switch to a dark
// tint of it on light cards so they stay readable.
function tones(hex) {
  const v = vivid(hex), L = lum(v);
  return {
    hex: v, hi: mix(v, CREAM, 0.64), lit: mix(v, CREAM, 0.34), mid: mix(v, CREAM, 0.08), shade: mix(v, UMBER, 0.22), deep: mix(v, UMBER, 0.46),
    icon: L > 0.6 ? mix(v, UMBER, 0.42) : v,
  };
}
// Accent cloths and papers for patches, scarves, flags, seaweed and stripes: the swatches whose hue is
// farthest from the card's own, so they contrast with the field. Each comes as a folded pair
// (lit, dark). Near-neutral cards (black, grey, white) take the warm swatches.
const SWATCHES = [["coral", "#e8775c"], ["gold", "#f0b440"], ["teal", "#2fa39a"], ["plum", "#8d5bb0"], ["leaf", "#6aa84f"], ["rose", "#e46f9a"], ["sky", "#4f9fd8"]];
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
const accentCache = new Map();
function accents(k) {
  if (accentCache.has(k.hex)) return accentCache.get(k.hex);
  const [h, sat] = toHsl(k.hex), ranked = sat < 0.2 ? SWATCHES.slice(0, 3) : [...SWATCHES].sort((p, q) => hueGap(toHsl(q[1])[0], h) - hueGap(toHsl(p[1])[0], h));
  const pair = (hex) => ({ hi: mix(hex, CREAM, 0.35), lit: hex, dark: mix(hex, UMBER, 0.3) });
  const out = { a: pair(ranked[0][1]), b: pair(ranked[1][1]), c: pair(ranked[2][1]) };
  accentCache.set(k.hex, out);
  return out;
}
// Cream paper for skin, sails and bellies, folded the same way as the coloured paper.
const PAPER = { hi: "#fffdf7", lit: "#f7f1e4", mid: "#ece3d2", shade: "#ddd3c1", deep: "#c4b59c", hex: "#f3ecdd" };
const FELT = { gold: "#f0b440", goldDark: "#c98a1e", coral: "#e8775c", coralDark: "#b9533c", wood: "#b07a46", woodDark: "#7f5329", rope: "#c9a36a" };
// Facets are lit from the upper left.
const LIGHT = [-0.74, -0.67];
const facing = (k, nx, ny) => { const d = (nx * LIGHT[0] + ny * LIGHT[1]) / (Math.hypot(nx, ny) || 1); return d > 0.45 ? k.hi : d > 0.05 ? k.lit : d > -0.4 ? k.mid : k.shade; };

// Catmull-Rom through [x, y, width] control points, `sub` samples per span.
function catmull(C, sub) {
  const out = [];
  for (let i = 0; i < C.length - 1; i++) {
    const p0 = C[i - 1] ?? C[i], p1 = C[i], p2 = C[i + 1], p3 = C[i + 2] ?? C[i + 1];
    for (let s = 0; s < sub; s++) {
      const t = s / sub, t2 = t * t, t3 = t2 * t;
      out.push(p1.map((_, j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  out.push(C.at(-1));
  return out;
}
// A body folded from stacked plates along a spine. Each plate splits into a front and a back facet
// along the spine; plates are drawn tail first so each overlaps the one below, the front edge of a
// wide plate juts out like a scale, and small ridges run down the back.
function plated(k, ctrl, sub, ridges = true) {
  const pts = catmull(ctrl, sub);
  const J = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty) || 1;
    const n = [-ty / L, tx / L], t = [tx / L, ty / L], h = p[2] / 2;
    return { c: [p[0], p[1]], f: [p[0] + n[0] * h, p[1] + n[1] * h], b: [p[0] - n[0] * h, p[1] - n[1] * h], n, t, w: p[2] };
  });
  let s = "";
  for (let i = J.length - 2; i >= 0; i--) {
    const A = J[i], B = J[i + 1], nx = A.n[0] + B.n[0], ny = A.n[1] + B.n[1], tone = (c) => (i % 2 ? mix(c, UMBER, 0.08) : c);
    const lip = A.w > 6 ? [A.f[0] + A.n[0] * 1.2 - A.t[0] * 0.5, A.f[1] + A.n[1] * 1.2 - A.t[1] * 0.5] : A.f;
    s += facet([A.c, B.c, B.b, A.b], tone(facing(k, -nx, -ny)));
    s += facet([lip, B.f, B.c, A.c], tone(facing(k, nx, ny)));
    if (ridges && i > 0 && A.w > 2.5) s += facet([[A.b[0] - A.t[0], A.b[1] - A.t[1]], [A.b[0] - A.n[0] * 1.8, A.b[1] - A.n[1] * 1.8], [A.b[0] + A.t[0], A.b[1] + A.t[1]]], k.shade);
  }
  return s;
}
// A pleated paper fan: stripes from a root line out to a curved edge, alternately lit.
function fan(root0, root1, out0, ctl, out1, n, tonesAB) {
  let s = "";
  for (let j = 0; j < n; j++) s += facet([lerp(root0, root1, j / n), quad(out0, ctl, out1, j / n), quad(out0, ctl, out1, (j + 1) / n), lerp(root0, root1, (j + 1) / n)], tonesAB[j % 2]);
  return s;
}
// An accordion-folded paper strip rising from the sea floor.
function kelp(fills, x0, y0, h, sway, w0, n, phase) {
  const J = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x0 + Math.sin(t * Math.PI * 1.4 + phase) * sway * t, y0 - h * t, w0 * (1 - t * 0.55), i % 2 ? 1.7 : -1.7]; });
  let s = "";
  for (let i = 0; i < n; i++) {
    const [x1, y1, w1, k1] = J[i], [x2, y2, w2, k2] = J[i + 1];
    s += piece([[x1 - w1 / 2, y1 + k1], [x1 + w1 / 2, y1 - k1], [x2 + w2 / 2, y2 - k2], [x2 - w2 / 2, y2 + k2]], fills[i % 2]);
  }
  const [xt, yt, wt, kt] = J[n];
  return s + piece([[xt - wt / 2, yt + kt], [xt + wt / 2, yt - kt], [xt + sway * 0.3, yt - 7]], fills[n % 2]);
}
// A short strip of sea folded into sharp crests, tapered at both ends: each crest is a mountain fold,
// lit on the left face.
function waveBand(x0, x1, y0, amp, period, depth, fill) {
  const n = Math.max(2, Math.round((x1 - x0) / period)), p = (x1 - x0) / n, lo = y0 + amp * 0.4, lit = mix(fill, CREAM, 0.25), lee = mix(fill, UMBER, 0.1);
  const top = [], folds = [];
  for (let i = 0; i < n; i++) {
    const a = x0 + i * p, peak = [a + p * 0.45, y0 - amp], foot = [a + p * 0.58, lo + 0.6];
    top.push([a, lo], peak);
    folds.push(piece([[a, lo], peak, foot], lit), piece([peak, [a + p, lo], foot], lee));
  }
  top.push([x1, lo]);
  return `<g filter="url(#pc-lift)">${piece([...top, [x1 - 2.5, y0 + depth], [x0 + 2.5, y0 + depth]], fill)}${folds.join("")}</g>`;
}
const darker = (k, t) => Object.fromEntries(Object.entries(k).map(([key, v]) => [key, mix(v, UMBER, t)]));
const inPoly = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
const bubbles = (list) => list.map(([x, y, r]) => `<circle cx="${+x.toFixed(2)}" cy="${+y.toFixed(2)}" r="${r}" fill="${CREAM}" fill-opacity=".14" stroke="${CREAM}" stroke-opacity=".7" stroke-width=".55"/>`).join("");
// A paper rock in a stone grey leaning toward the card colour, with felt moss in an accent colour on
// its ridge. A low rock (h up to 20) is facets fanned from the middle of its base up to the ridge; a
// tall one is a boulder: a lit band of facets under the ridge, darker faces below it down to the base,
// and stitched strata across them.
function rock(x0, x1, top, h, k, moss = true) {
  const stone = mix("#a39b8e", k.hex, 0.6), base = top + h, w = x1 - x0;
  const st = { hi: mix(stone, CREAM, 0.42), lit: mix(stone, CREAM, 0.22), mid: stone, shade: mix(stone, UMBER, 0.14), deep: mix(stone, UMBER, 0.26) };
  let s, ridge;
  if (h <= 20) {
    ridge = [[0, 1], [0.06, 0.5], [0.2, 0.14], [0.42, 0], [0.6, 0.1], [0.8, 0.28], [0.95, 0.62], [1, 1]].map(([u, v]) => [x0 + w * u, top + v * h]);
    const c = [x0 + w * 0.52, base], fills = [st.hi, st.lit, st.mid, st.shade, st.deep];
    s = ridge.slice(0, -1).map((A, i) => facet([A, ridge[i + 1], c], fills[Math.min(4, Math.max(0, i - 1))])).join("");
  } else {
    const crest = Math.min(h * 0.5, 22);
    ridge = [[0, 0.62], [0.07, 0.22], [0.2, 0.05], [0.38, 0], [0.56, 0.06], [0.74, 0.14], [0.9, 0.34], [1, 0.66]].map(([u, v]) => [x0 + w * u, top + v * crest]);
    const shoulder = ridge.map(([x, y], i) => [x + (i === 0 ? 0 : i === ridge.length - 1 ? 0 : (i < 4 ? 1.2 : -1.2)), y + 9 + (i % 2) * 2.2]);
    s = "";
    for (let i = 0; i < ridge.length - 1; i++) {
      const A = ridge[i], B = ridge[i + 1], dx = B[0] - A[0], dy = B[1] - A[1];
      s += facet([A, B, shoulder[i + 1], shoulder[i]], facing(st, dy - 0.3 * dx, -dx * 0.6 - Math.abs(dy)));
      s += facet([shoulder[i], shoulder[i + 1], [shoulder[i + 1][0], base], [shoulder[i][0], base]], i % 2 ? st.shade : mix(st.mid, st.shade, 0.4));
    }
    s += [0.4, 0.7].map((t) => stitch(shoulder.map(([x, y], i) => [x, y + t * (base - y) + (i % 2 ? 1.5 : -1)]), st.deep, 0.5)).join("");
  }
  if (moss) {
    const m = accents(k).b, big = h > 20, tuft = (A, B, d) => { const L = lerp(A, B, 0.12), R = lerp(A, B, 0.88), M = lerp(A, B, 0.5); return felt([L, [L[0] + 0.4, L[1] - d * 0.5], [M[0], M[1] - d], [R[0] - 0.4, R[1] - d * 0.6], R, [M[0], M[1] + d * 0.6]], m.lit); };
    s += tuft(ridge[2], ridge[3], big ? 3.4 : 2.2) + tuft(ridge[4], ridge[5], big ? 2.8 : 1.8);
  }
  return `<g filter="url(#pc-lift)">${s}</g>`;
}
// A slab of folded ice: a lit top face and a shaded front, faintly tinted toward the card colour.
function floe(x0, x1, top, h, k) {
  const ice = mix("#e9f4f7", k.hex, 0.12), d = 3;
  const topFace = [[x0 + 2, top + d], [x0 + 6, top], [x1 - 3, top], [x1, top + d]];
  return `<g filter="url(#pc-lift)">${facet(topFace, mix(ice, "#ffffff", 0.5))}${facet([[x0 + 2, top + d], [x1, top + d], [x1 - 2, top + h], [x0 + 4, top + h]], mix(ice, "#7f9fb0", 0.25))}`
    + `${facet([[x0 + 2, top + d], [x0 + 4, top + h], [x0, top + h * 0.6]], mix(ice, "#7f9fb0", 0.4))}${crease([x0 + (x1 - x0) * 0.4, top + d], [x0 + (x1 - x0) * 0.36, top + h], "#5d7f90", 0.5)}</g>`;
}
// An ice shelf across the whole field from `top` down: a lit top face, a pale blue front cut into
// facets with icicles hanging from the lip, faintly tinted toward the card colour.
function shelf(top, k) {
  const ice = mix("#dcecf3", k.hex, 0.14), x0 = FIELD.x - 1, x1 = FIELD.x + FIELD.w + 1, lip = top + 5, bottom = FIELD.y + FIELD.h + 1;
  const topFace = [[x0, lip], [x0 + 4, top + 1.2], [30, top], [62, top + 0.8], [x1 - 3, top - 0.2], [x1, lip]];
  const cuts = [x0, 18, 33, 50, 64, 80, x1], tonesF = [mix(ice, "#7f9fb0", 0.18), mix(ice, "#ffffff", 0.25), mix(ice, "#7f9fb0", 0.3), mix(ice, "#ffffff", 0.1), mix(ice, "#7f9fb0", 0.22), mix(ice, "#ffffff", 0.3)];
  let s = facet(topFace, mix(ice, "#ffffff", 0.6));
  for (let i = 0; i < cuts.length - 1; i++) s += facet([[cuts[i], lip], [cuts[i + 1], lip], [cuts[i + 1] + (i % 2 ? 2 : -2), bottom], [cuts[i] + (i % 2 ? -1 : 2), bottom]], tonesF[i]);
  s += [10, 26, 44, 57, 72, 88].map((x, i) => facet([[x - 2.2, lip], [x + 2.2, lip], [x + 0.3, lip + 4 + (i % 3) * 1.6]], mix(ice, "#ffffff", 0.45))).join("");
  s += crease([x0 + 2, lip + 0.2], [x1 - 2, lip + 0.2], "#5d7f90", 0.5) + crease([40, lip + 6], [37, bottom], "#5d7f90", 0.35) + crease([70, lip + 4], [73, bottom], "#5d7f90", 0.35);
  return `<g filter="url(#pc-lift)">${s}</g>`;
}
const grassTones = (k) => { const g = mix("#5d8f4e", k.hex, 0.22); return [g, mix(g, UMBER, 0.22)]; };
// A blade of sea grass from the floor: two facets split along the midrib.
function blade(x0, y0, h, bend, w, fills) {
  const L = [], R = [], M = [];
  for (let i = 0; i <= 9; i++) { const t = i / 9, x = x0 + bend * t * t, y = y0 - h * t, ww = (w * (1 - t) ** 0.8) / 2, dx = 2 * bend * t / h; L.push([x - ww, y - ww * dx]); R.push([x + ww, y + ww * dx]); M.push([x, y]); }
  return piece([...L, ...[...M].reverse()], fills[0]) + piece([...M, ...[...R].reverse()], fills[1]);
}
// A segmented limb: tapering plates (see plated) with a row of suckers along the +normal side.
function tentacle(k, ctrl, sub, side, suckers) {
  let s = plated(k, ctrl, sub, false);
  if (!suckers || !DETAIL) return s;
  const pts = catmull(ctrl, sub);
  for (let i = 2; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i + 1], tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty) || 1, w = pts[i][2];
    if (w < 1.7) continue;
    const x = pts[i][0] - (ty / L) * side * w * 0.5, y = pts[i][1] + (tx / L) * side * w * 0.5, r = w * 0.2;
    const ac = accents(k).a;
    s += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r.toFixed(2)}" fill="${ac.hi}" stroke="${k.shade}" stroke-width=".35"/><circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${(r * 0.42).toFixed(2)}" fill="${ac.lit}"/>`;
  }
  return s;
}
// A straight jointed segment (leg, arm, claw arm), folded along its length, banded with creases.
function segment(a, b, wa, wb, [lit, dark], bands = 2) {
  const tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty) || 1, n = [-ty / L, tx / L];
  const off = (p, w, s) => [p[0] + n[0] * (w / 2) * s, p[1] + n[1] * (w / 2) * s];
  let s = facet([off(a, wa, -1), off(b, wb, -1), b, a], lit) + facet([a, b, off(b, wb, 1), off(a, wa, 1)], dark);
  for (let j = 1; j <= bands; j++) { const t = j / (bands + 1), p = lerp(a, b, t), w = wa + (wb - wa) * t; s += crease(off(p, w, -1), off(p, w, 1), UMBER, 0.45); }
  return s;
}
const joint = (p, r, fill) => `<circle cx="${+p[0].toFixed(2)}" cy="${+p[1].toFixed(2)}" r="${r.toFixed(2)}" fill="${fill}" stroke="${EDGE}" stroke-width=".35"/>`;
// A pincer pointing up in its own frame (palm 0..8 below the wrist, fingers above), placed with a
// transform. The fixed finger is on the left, the hinged one on the right.
function pincer([hi, lit, mid, shade]) {
  const palm = facet([[-7.5, 6], [0, 7.5], [0, -1], [-8.5, -2]], lit) + facet([[0, 7.5], [7.5, 6], [8.5, -2], [0, -1]], mid) + facet([[-8.5, -2], [0, -1], [8.5, -2], [6, -8], [-6, -8]], hi);
  const fingerL = facet([[-6, -8], [-1.5, -8], [-3.2, -14], [-2.2, -21], [0, -27.5], [-4.5, -22]], lit) + facet([[-6, -8], [-4.5, -22], [0, -27.5], [-6.5, -23], [-8.5, -15]], mid);
  const fingerR = facet([[1.5, -8], [6, -8], [8.5, -14], [7, -20], [3.5, -25.5], [4.5, -19]], shade) + facet([[1.5, -8], [4.5, -19], [3.5, -25.5], [3.4, -14]], mid);
  const teeth = [[-3, -12], [-2.6, -17]].map(([x, y]) => facet([[x, y], [x + 1.6, y + 1], [x + 0.2, y + 2.2]], hi)).join("") + [[3.6, -12.5], [4.2, -17.5]].map(([x, y]) => facet([[x, y], [x - 1.6, y + 1], [x - 0.2, y + 2.2]], hi)).join("");
  return palm + fingerL + fingerR + teeth + joint([0, -8], 1.3, shade) + crease([-6.5, 2], [6.5, 2], UMBER, 0.4);
}
// A faceless head: an oval folded down the middle, lit on the left. Nothing is drawn on it.
function head(cx, cy, rx, ry, t = PAPER) {
  const o = ellipse(cx, cy, rx, ry, 14, -Math.PI / 2), top = o[0], bot = o[7];
  return facet([top, ...o.slice(8), bot], t.lit) + facet([top, ...o.slice(1, 7), bot], t.shade) + facet([[cx - rx * 0.15, cy - ry * 0.95], [cx - rx * 0.75, cy - ry * 0.3], [cx - rx * 0.2, cy - ry * 0.1]], t.hi);
}

const TYPES = {
  // A seahorse beside one strip of folded kelp.
  seahorse: {
    prop(k, f) {
      const b = f.box, g = grassTones(k);
      return `<g filter="url(#pc-lift)">${kelp(g, b.x1 + 4, b.y1 + 3, (b.y1 - b.y0) * 0.75, -3, 4.2, 7, 0.8)}</g>`;
    },
    model(k) {
      const acc = accents(k), dorsal = fan([62, 42], [63.5, 61], [69, 39], [82, 50], [70, 63], 7, [acc.a.hi, acc.a.lit]);
      const pectoral = fan([62, 31], [63, 37.5], [66.5, 28.5], [72, 33], [67, 39], 3, [k.lit, k.hi]);
      const spine = [[60, 27, 9], [60, 35, 10], [55, 45, 20], [52.5, 55, 25], [55, 65, 21], [61, 74, 13], [62, 83, 8], [57, 89, 7], [50, 91, 6], [45, 87, 5], [46, 81, 4], [51, 80, 3], [52.5, 84, 1.4]];
      const crest = facet([[55.5, 13.5], [55, 7.5], [59, 12]], k.lit) + facet([[58.5, 12], [60.5, 3.5], [63, 11.5]], k.hi) + facet([[62.5, 11.8], [67, 6], [66.5, 13.6]], k.shade);
      const snout = facet([[51, 16.5], [23, 29.5], [51, 21]], k.hi) + facet([[51, 21], [23, 29.5], [52, 25]], k.mid) + crease([50, 21], [27, 28.6], k.deep, 0.45);
      const skull = facet([[61, 11], [70, 15], [68, 24], [64, 29], [58, 25]], k.shade) + facet([[61, 11], [58, 25], [51, 22], [51, 15]], k.hi) + facet([[51, 22], [58, 25], [64, 29], [56, 31], [51, 26]], k.lit);
      const belly = stitch(catmull(spine.slice(2, 8), 3).map(([x, y, w]) => [x - w * 0.32, y]), k.hi, 0.45);
      return `<g filter="url(#pc-lift2)">${dorsal}${plated(k, spine, 2)}${belly}</g><g filter="url(#pc-lift)">${pectoral}${crest}${snout}${skull}</g>`;
    },
  },
  // A sailing boat on a short strip of folded sea.
  boat: {
    model(k) {
      const sail = [[52.5, 11], [66, 24], [76, 37], [84, 53], [52.5, 53]];
      const acc = accents(k);
      const main = `<polygon points="${P(sail)}" fill="${k.hi}"/>${piece([[52.5, 36], [75.2, 36], [78.5, 42], [52.5, 42]], acc.a.lit)}<polygon points="${P(sail)}" fill="url(#pc-linen)" opacity=".55"/>`
        + piece([[52.5, 11], [58.5, 30], [58.5, 53], [52.5, 53]], mix(k.lit, k.hi, 0.45)) + `<polygon points="${P(sail)}" fill="none" stroke="${EDGE}" stroke-width=".4"/>`
        + (DETAIL ? [[22, 63.9], [33, 72.9], [44, 79.5]].map(([y, x]) => `<line x1="52.5" y1="${y}" x2="${x}" y2="${y + 1.2}" stroke="${k.shade}" stroke-width=".35" stroke-opacity=".55"/>`).join("") : "")
        + stitch([[54, 14], [65.2, 25.3], [74.9, 38], [81.8, 51.8]], k.shade) + stitch([[54, 51.6], [81, 51.6]], k.shade);
      const jib = facet([[47.5, 15], [33, 52], [19, 52]], k.lit) + facet([[47.5, 15], [47.5, 52], [33, 52]], k.hi) + crease([47.5, 15], [33, 52], k.deep) + stitch([[21.5, 50.6], [46.3, 50.6]], k.shade);
      const rig = DETAIL ? `<g stroke="${k.deep}" stroke-width=".4" stroke-opacity=".6"><line x1="50" y1="9" x2="9" y2="57"/><line x1="50" y1="9" x2="91" y2="60"/></g>` : "";
      const spars = piece([[49.2, 7], [50.8, 7], [51.2, 61], [48.8, 61]], k.deep) + piece([[50, 53], [86, 53.6], [86, 55.2], [50, 55]], k.deep)
        + facet([[50.8, 7.5], [63.5, 10.5], [50.8, 10.5]], acc.b.lit) + facet([[50.8, 10.5], [63.5, 10.5], [50.8, 13.5]], acc.b.dark);
      const G0 = [5, 56], G1 = [93, 59.5], R0 = [10, 60], R1 = [90, 63.5], K0 = [27, 83], K1 = [76, 83], M0 = [38, 61.6], M1 = [66, 62.8], KM = [52, 83];
      const planks = DETAIL ? [[68, 15.9, 86.8], [76, 21.8, 81]].map(([y, x0, x1]) => `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y + 1.5}" stroke="${k.deep}" stroke-width=".35" stroke-opacity=".5"/>`).join("") : "";
      const hull = facet([R0, R1, K1, K0], k.shade) + planks + facet([M0, M1, KM], k.lit) + crease(M0, KM, k.deep) + crease(M1, KM, k.deep)
        + facet([G0, R0, K0], k.mid) + facet([G1, R1, K1], k.deep) + facet([G0, G1, R1, R0], k.hi) + stitch([[12, 62.2], [88, 65.6]], k.hi, 0.6);
      return `${rig}<g filter="url(#pc-lift2)">${main}${jib}</g>${spars}<g filter="url(#pc-lift2)">${hull}</g>`;
    },
    // The near strip laps the keel; a wider, paler one sits just below it.
    front(k, f) {
      const keel = f.at(52, 83)[1], { x0, x1 } = f.box;
      return waveBand(x0 - 5, x1 + 5, keel + 3.4, 1.8, 6.5, 5.5, k.hi) + waveBand(x0 + 3, x1 - 3, keel - 1.2, 2, 6, 5.5, k.lit);
    },
  },
  // A scallop among a few blades of sea grass.
  shell: {
    prop(k, f) {
      const b = f.box, g = grassTones(k), [d, l] = g, base = b.y1 + 2;
      return `<g filter="url(#pc-lift)">${blade(b.x0 + 3, base, 26, -6, 3.6, [l, d])}${blade(b.x0 + 8, base, 18, -3, 3, g)}${blade(b.x1 - 4, base, 30, 6, 3.8, g)}${blade(b.x1 + 1, base, 17, 4, 3, [l, d])}</g>`;
    },
    model(k) {
      const C = [50, 44], r = 34, H = [50, 78], n = 13, a0 = (150 * Math.PI) / 180, a1 = (390 * Math.PI) / 180;
      const on = (a, rr = r, c = C) => [c[0] + rr * Math.cos(a), c[1] + rr * Math.sin(a)];
      const ang = (i) => a0 + ((a1 - a0) * i) / n;
      // The lower valve, lined with cloth, shows as a stitched rim around the paper ribs.
      const lining = [[50, 83], ...Array.from({ length: 49 }, (_, i) => on(a0 - 0.16 + ((a1 - a0 + 0.32) * i) / 48, r + 5.5, [50, 46.5]))];
      const cloth = `<polygon points="${P(lining)}" fill="${accents(k).a.hi}" stroke="${EDGE}" stroke-width=".4"/><polygon points="${P(lining)}" fill="url(#pc-linen)" opacity=".7"/>`
        + stitch(Array.from({ length: 40 }, (_, i) => on(a0 - 0.1 + ((a1 - a0 + 0.2) * i) / 39, r + 3.4, [50, 46.5])), k.shade, 0.5);
      const ear = (pts, tone) => facet(pts, tone) + crease(lerp(pts[0], pts[1], 0.5), lerp(pts[2], pts[3], 0.5), k.deep, 0.5);
      const ears = ear([[50, 79], [34, 80], [31, 72.5], [42, 70]], k.lit) + ear([[50, 79], [66, 80], [69, 72.5], [58, 70]], k.mid);
      let ribs = "", grooves = "";
      for (let i = 0; i < n; i++) {
        const e0 = on(ang(i)), e1 = on(ang(i + 1)), am = (ang(i) + ang(i + 1)) / 2, crest = on(am, r + 2.6), ctl = on(am, r + 5.2);
        const lip = Array.from({ length: 7 }, (_, j) => quad(e0, ctl, e1, j / 6));
        const d = [crest[0] - H[0], crest[1] - H[1]];
        ribs += facet([H, ...lip.slice(0, 4)], facing(k, d[1], -d[0])) + facet([H, ...lip.slice(3)], facing(k, -d[1], d[0]));
        grooves += crease(H, e0, k.deep, 0.5);
      }
      const growth = [0.42, 0.66, 0.86].map((f) => stitch(Array.from({ length: n + 1 }, (_, i) => lerp(H, on(ang(i), r + 1.2), f)), k.deep, 0.45)).join("");
      const hinge = facet([[46, 79], [54, 79], [50, 84]], k.shade);
      return `<g filter="url(#pc-lift2)">${cloth}</g><g filter="url(#pc-lift)">${ears}${ribs}</g>${grooves}${growth}${hinge}`;
    },
  },
  // A fish in open water, a few bubbles rising ahead of it.
  fish: {
    prop(k, f) {
      const [x, y] = f.at(6, 51);
      return bubbles([[x - 3, y - 7, 1.3], [x - 1, y - 13, 2], [x - 4, y - 20, 1.5], [x - 1.5, y - 26, 1]]);
    },
    model(k) {
      const top = [[6, 51], [16, 38], [28, 29], [40, 25], [52, 25.5], [63, 31], [72, 40], [79, 46.5]];
      const bot = [[6, 51], [16, 63], [28, 70], [40, 73.5], [52, 72.5], [63, 66], [72, 58.5], [79, 53.5]];
      const mid = top.map((p, i) => (i ? [p[0], (p[1] + bot[i][1]) / 2 + 1.5] : p));
      const body = [...top, ...[...bot].reverse()];
      const acc = accents(k), dorsal = fan([30, 29], [64, 31.6], [33, 12], [50, 3], [73, 27], 10, [acc.a.hi, acc.a.lit]);
      const anal = fan([48, 72.8], [70, 59.8], [53, 86], [66, 85], [78, 64], 7, [k.mid, k.shade]);
      const pelvic = fan([29, 70], [38, 73], [27, 82], [33, 85], [42, 80], 4, [k.lit, k.mid]);
      const tail = fan([77, 42.5], [77, 57.5], [97, 24], [85, 50], [97, 76], 10, [k.lit, k.mid]) + stitch([[95.5, 26.5], [87, 50], [95.5, 73.5]], k.shade, 0.5);
      let panels = "";
      for (let i = 0; i < top.length - 1; i++) panels += facet([top[i], top[i + 1], mid[i + 1], mid[i]], i % 2 ? k.lit : k.hi) + facet([mid[i], mid[i + 1], bot[i + 1], bot[i]], i % 2 ? k.shade : k.mid);
      let scales = "";
      if (DETAIL) for (let row = 0, y = 27.5; y < 73; y += 3.4, row++) for (let x = 31 + (row % 2) * 2.1; x < 76; x += 4.2) {
        if (![[x, y - 2.2], [x, y + 2.2], [x - 2.2, y], [x + 2.2, y]].every((p) => inPoly(p, body))) continue;
        scales += `<path d="M${x.toFixed(2)} ${(y - 1.9).toFixed(2)}A1.9 1.9 0 0 0 ${x.toFixed(2)} ${(y + 1.9).toFixed(2)}" fill="none" stroke="${y < mid[4][1] ? k.shade : k.deep}" stroke-width=".42" stroke-opacity=".5"/>`;
      }
      const gill = (DETAIL ? `<path d="M28 30Q21 50 28 70" fill="none" stroke="${k.deep}" stroke-width=".55" stroke-opacity=".6"/>` : "") + facet([[28, 30], [24, 50], [28, 70], [25, 50]], k.shade);
      const lateral = stitch(mid.slice(2), k.hi, 0.55);
      const pectoral = fan([31, 53], [33.5, 58.5], [42, 53], [48, 59], [43, 67], 4, [acc.b.hi, acc.b.lit]);
      return `<g filter="url(#pc-lift2)">${dorsal}${anal}${pelvic}${tail}${panels}</g>${scales}${lateral}${gill}<g filter="url(#pc-lift)">${pectoral}</g>`;
    },
  },
  // An octopus beside a tall rock on the right, seaweed growing out of the rock.
  octopus: {
    prop(k, f) {
      const b = f.box, x0 = b.x1 - (b.x1 - b.x0) * 0.22, x1 = FIELD.x + FIELD.w + 6, top = b.y0 + (b.y1 - b.y0) * 0.6, sea = accents(k);
      const weed = `<g filter="url(#pc-lift)">${kelp(grassTones(k), x0 + 6, top + 4, 30, -5, 3.4, 7, 0.4)}${kelp([sea.a.lit, sea.a.dark], x0 + 13, top + 2, 38, 4, 3.8, 8, 1.6)}${kelp(grassTones(k), x0 + 20, top + 6, 24, 6, 3, 6, 2.6)}</g>`;
      return weed + rock(x0, x1, top, FIELD.y + FIELD.h + 2 - top, k);
    },
    model(k) {
      const kb = darker(k, 0.08);
      const back = [
        [[40, 47, 10], [29, 50, 9], [19, 48, 7.5], [11, 42, 6], [8, 33, 4.5], [12, 26, 3.2], [18, 28, 2.2], [16, 33, 1.3]],
        [[60, 47, 10], [71, 50, 9], [81, 48, 7.5], [89, 42, 6], [92, 33, 4.5], [88, 26, 3.2], [82, 28, 2.2], [84, 33, 1.3]],
        [[46, 54, 10], [44, 68, 8.5], [46, 81, 7], [51, 91, 5], [58, 94, 3.4], [61, 89, 2.2], [57, 87.5, 1.3]],
        [[54, 54, 10], [56, 68, 8.5], [54, 81, 7], [49, 91, 5], [42, 94, 3.4], [39, 89, 2.2], [43, 87.5, 1.3]],
      ];
      const front = [
        [[39, 50, 12], [28, 58, 11], [18, 64, 9.5], [10, 73, 8], [8, 84, 6.2], [13, 92, 4.6], [20, 91, 3.3], [21, 85, 2.2], [17, 85, 1.3]],
        [[45, 53, 12], [39, 66, 11], [33, 78, 9.2], [30, 90, 7], [34, 99, 5], [41, 100, 3.5], [43, 94, 2.3], [39, 93.5, 1.3]],
        [[55, 53, 12], [61, 66, 11], [67, 78, 9.2], [70, 90, 7], [66, 99, 5], [59, 100, 3.5], [57, 94, 2.3], [61, 93.5, 1.3]],
        [[61, 50, 12], [72, 58, 11], [82, 64, 9.5], [90, 73, 8], [92, 84, 6.2], [87, 92, 4.6], [80, 91, 3.3], [79, 85, 2.2], [83, 85, 1.3]],
      ];
      const sides = [1, 1, -1, -1];
      const prof = [[0, 0], [0.12, 13], [0.26, 20], [0.42, 24], [0.58, 24], [0.72, 21.5], [0.86, 18], [1, 16]];
      const mer = (u) => prof.map(([t, w]) => [50 + u * w, 52 * t]);
      const us = [-90, -60, -30, 0, 30, 60, 90].map((d) => Math.sin((d * Math.PI) / 180));
      let mantle = "";
      for (let g = 0; g < 6; g++) {
        const A = mer(us[g]), B = mer(us[g + 1]), nx = (us[g] + us[g + 1]) / 2;
        mantle += facet([...A.slice(0, 5), ...B.slice(0, 5).reverse()], facing(k, nx, -0.6)) + facet([...A.slice(4), ...B.slice(4).reverse()], facing(k, nx + 0.15, 0.35));
      }
      mantle += stitch(Array.from({ length: 9 }, (_, i) => { const t = 0.14 + i * 0.07; return [50 - 0.72 * (13 + 11 * Math.sin(Math.min(1, t / 0.45) * Math.PI / 2)), 52 * t]; }), k.hi, 0.5);
      const skirt = facet([[34, 49], [66, 49], [71, 56], [50, 61], [29, 56]], k.deep);
      return `<g filter="url(#pc-lift)">${back.map((c) => tentacle(kb, c, 2, 1, false)).join("")}${skirt}</g>`
        + `<g filter="url(#pc-lift2)">${front.map((c, i) => tentacle(k, c, 2, sides[i], true)).join("")}</g>`
        + `<g filter="url(#pc-lift2)">${mantle}</g>`;
    },
  },
  // A crab perched on a big paper boulder that runs down the card under the label.
  crab: {
    prop(k, f) {
      const b = f.box, w = b.x1 - b.x0, top = b.y1 - 12;
      return rock(b.x0 + w * 0.02, b.x1 - w * 0.02, top, FIELD.y + FIELD.h + 2 - top, k);
    },
    model(k) { return crabModel(k); },
  },
  // A striped lighthouse on a paper block, its beam reaching across the field.
  lighthouse: {
    prop(k, f) {
      const [x, y] = f.at(56.5, 27), b = f.box, bw = (b.x1 - b.x0) * 0.95, cx = (b.x0 + b.x1) / 2, top = b.y1 - 0.6, d = 3.2;
      const beam = `<polygon points="${P([[x, y - 1.6], [FIELD.x + FIELD.w, y - 15], [FIELD.x + FIELD.w, y + 6], [x, y + 1.6]])}" fill="${CREAM}" fill-opacity=".2"/>`;
      const block = facet([[cx - bw, top], [cx + bw - d, top], [cx + bw, top - d], [cx - bw + d, top - d]], "#fbf6ea") + facet([[cx - bw, top], [cx + bw - d, top], [cx + bw - d, top + 8], [cx - bw, top + 8]], "#e6dccb") + facet([[cx + bw - d, top], [cx + bw, top - d], [cx + bw, top + 5], [cx + bw - d, top + 8]], "#cbbfaa");
      return beam + `<g filter="url(#pc-lift)">${block}</g>`;
    },
    model(k) {
      const acc = accents(k).a, W = { hi: "#fffdf7", lit: "#f7f1e4", shade: "#ddd3c1" }, C = { hi: acc.hi, lit: acc.lit, shade: acc.dark };
      const hw = (y) => 8 + ((y - 36) / (92 - 36)) * 5;
      let tower = "";
      [36, 47, 58, 70, 81, 92].forEach((y, i, ys) => {
        if (i === ys.length - 1) return;
        const y1 = ys[i + 1], t = i % 2 ? C : W, a = hw(y), b = hw(y1), m = 46.5;
        tower += facet([[50 - a, y], [m, y], [m, y1], [50 - b, y1]], t.lit) + facet([[m, y], [50 + a * 0.35, y], [50 + b * 0.35, y1], [m, y1]], t.hi) + facet([[50 + a * 0.35, y], [50 + a, y], [50 + b, y1], [50 + b * 0.35, y1]], t.shade);
      });
      const door = `<path d="M47.4 92V86.5A2.6 2.6 0 0 1 52.6 86.5V92Z" fill="${k.deep}"/>`, slit = piece([[48.8, 61], [51.2, 61], [51.2, 66], [48.8, 66]], k.deep);
      const gallery = facet([[38.5, 33], [61.5, 33], [59, 31], [41, 31]], W.hi) + facet([[38.5, 33], [61.5, 33], [61.5, 36], [38.5, 36]], k.deep);
      const rail = `<g stroke="${k.deep}" stroke-width=".7">${[41.5, 45, 48.5, 52, 55.5, 59].map((x) => `<line x1="${x}" y1="31" x2="${x}" y2="26.5"/>`).join("")}<line x1="40.5" y1="26.5" x2="59.5" y2="26.5"/></g>`;
      const lantern = facet([[44, 31], [50, 31], [50, 20], [44, 20]], "#fff1b0") + facet([[50, 31], [56, 31], [56, 20], [50, 20]], "#f1d77a") + `<g stroke="${k.deep}" stroke-width=".55" stroke-opacity=".8"><line x1="47" y1="20" x2="47" y2="31"/><line x1="53" y1="20" x2="53" y2="31"/></g>`;
      const roof = facet([[41.5, 20.5], [50, 20.5], [50, 9]], k.mid) + facet([[50, 20.5], [58.5, 20.5], [50, 9]], k.shade) + piece([[49.4, 9.5], [50.6, 9.5], [50, 4]], k.deep);
      const flag = patch([[50, 4.6], [58, 6.2], [50, 8.2]], FELT.coral, FELT.coralDark, 0.4, 0.6);
      return `<g filter="url(#pc-lift2)">${tower}</g>${door}${slit}<g filter="url(#pc-lift)">${rail}${gallery}${lantern}${roof}${flag}</g>`;
    },
  },

  // ---------- figures and animals added for the full deck ----------
  // A swimmer doing the crawl: a cloth cap, a raised arm, a striped suit, kicking a splash behind.
  swimmer: {
    prop(k, f) {
      const [x, y] = f.at(8, 58);
      return bubbles([[x + 2, y - 9, 1.2], [x - 2, y - 15, 1.8], [x + 3, y - 21, 1.1]]);
    },
    model(k) {
      const back = facet([[20, 62], [28, 55], [42, 51.5], [56, 52.5], [64, 58], [62, 63], [22, 64]], k.shade) + facet([[28, 55], [42, 51.5], [56, 52.5], [52, 56], [32, 57.5]], k.mid);
      const suit = patch([[30, 55.2], [44, 52], [52, 53], [50, 61.5], [31, 62.5]], accents(k).a.lit, k.deep, 0.65, 1.1)
        + (DETAIL ? [0.35, 0.65].map((t) => `<line x1="${30 + 21 * t}" y1="${54.7 - 2.6 * t}" x2="${31 + 19 * t}" y2="${62.4 - 1 * t}" stroke="${k.deep}" stroke-width=".9" stroke-opacity=".35"/>`).join("") : "");
      const legs = segment([22, 60], [10, 57], 5.5, 4.2, [PAPER.lit, PAPER.shade], 1) + facet([[10, 57], [4, 53], [3.5, 58], [9, 59.5]], PAPER.mid);
      const splash = [[[2, 52], [6, 44], [7, 51]], [[6, 50], [11, 42], [10.5, 50]], [[0, 56], [-4, 50], [3, 54]]].map((p, i) => facet(p, i % 2 ? k.hi : PAPER.hi)).join("");
      const arm = segment([56, 53], [50, 30], 6, 5.2, [PAPER.lit, PAPER.shade], 1) + joint([50, 30], 2.6, PAPER.mid) + segment([50, 30], [80, 36], 5.2, 4, [PAPER.hi, PAPER.mid], 2)
        + facet([[80, 33.6], [87, 37], [84.5, 41.5], [79.5, 38.6]], PAPER.lit);
      const reach = segment([62, 60], [92, 61], 4.6, 3.6, [PAPER.mid, PAPER.shade], 1);
      const cap = patch([[61.5, 52.5], [62.5, 45.5], [68, 41.6], [75, 42], [79.5, 47], [73, 48.5], [66, 52.5]], FELT.coral, CREAM, 0.5, 1);
      return `<g filter="url(#pc-lift)">${legs}${splash}${reach}</g><g filter="url(#pc-lift2)">${back}${suit}</g><g filter="url(#pc-lift2)">${head(70, 51, 9.5, 8.5)}${cap}</g><g filter="url(#pc-lift2)">${arm}</g>`;
    },
    front(k, f) {
      const water = f.at(40, 63)[1], { x0, x1 } = f.box;
      return waveBand(x0 - 4, x1 + 4, water + 3, 1.5, 6.5, 4.5, k.hi) + waveBand(x0 + 8, x1 - 10, water + 0.2, 1.4, 6, 3.2, k.lit);
    },
  },
  // A shark gliding left, pale belly folded under, no eye and no mouth.
  shark: {
    prop(k, f) {
      const [x, y] = f.at(10, 44);
      return bubbles([[x - 1, y - 6, 1.4], [x + 2, y - 12, 1], [x - 2, y - 18, 1.7]]);
    },
    model(k) {
      const top = [[3, 54], [10, 47], [22, 41], [36, 37.5], [50, 37], [64, 39.5], [76, 44], [86, 49]];
      const bot = [[3, 54], [10, 58], [22, 62], [36, 64.5], [50, 64], [64, 60.5], [76, 56], [86, 52]];
      const mid = top.map((p, i) => (i ? [p[0], (p[1] + bot[i][1]) / 2 + 0.8] : p));
      let panels = "";
      for (let i = 0; i < top.length - 1; i++) panels += facet([top[i], top[i + 1], mid[i + 1], mid[i]], i % 2 ? k.mid : k.lit) + facet([mid[i], mid[i + 1], bot[i + 1], bot[i]], i % 2 ? PAPER.shade : PAPER.lit);
      const dorsal = facet([[38, 37.5], [50, 14], [52, 37]], k.lit) + facet([[50, 14], [60, 38.6], [52, 37]], k.shade) + crease([50, 14], [52, 37], k.deep);
      const second = facet([[70, 42], [75, 34.5], [76, 44]], k.shade);
      const tail = facet([[84, 48], [100, 27], [93, 49]], k.lit) + facet([[84, 48], [93, 49], [91, 51]], k.mid) + facet([[86, 52], [98, 69], [91, 51]], k.shade);
      const pectoral = facet([[30, 61], [26, 78], [42, 63.5]], k.shade) + facet([[30, 61], [33, 69], [42, 63.5]], k.mid);
      const pelvic = facet([[60, 61], [63, 69], [67, 59]], k.shade);
      const gills = [22, 25.5, 29].map((x) => crease([x, 46 + (x - 22) * 0.2], [x - 1.5, 57], k.deep, 0.6)).join("");
      const seam = stitch(mid.slice(1), k.hi, 0.5), acc = accents(k);
      const darn = patch([[54, 41], [66, 42.5], [65, 49.5], [53.5, 48.6]], acc.a.lit, acc.a.hi, 0.55, 0.9);
      return `<g filter="url(#pc-lift)">${second}${pelvic}</g><g filter="url(#pc-lift2)">${dorsal}${tail}${panels}</g>${seam}${gills}${darn}<g filter="url(#pc-lift)">${pectoral}</g>`;
    },
  },
  // A standing penguin on an ice shelf that fills the bottom of the card: dark folded back, a linen
  // belly, a felt scarf, a felt beak for a nose (no eyes, no mouth) and felt feet.
  penguin: {
    prop(k, f) { return shelf(f.box.y1 - 3, k); },
    model(k) { return penguinModel(k, false, accents(k).a); },
  },
  // Three penguins huddled on one slab of ice.
  colony: {
    prop(k, f) { const b = f.box, w = b.x1 - b.x0; return floe(b.x0 - w * 0.06, b.x1 + w * 0.06, b.y1 - 2.5, 7.5, k); },
    model(k) {
      const back = darker(k, 0.12);
      const sc = accents(k);
      return `<g transform="translate(-30 6) scale(.86)">${penguinModel(back, false, sc.b)}</g><g transform="translate(60 6) scale(.86)">${penguinModel(back, true, sc.c)}</g><g transform="translate(14 14)">${penguinModel(k, false, sc.a)}</g>`;
    },
  },
  // A sailor on the deck boards: white cap, square collar, striped cloth shirt, a signal flag held up
  // in one hand.
  sailor: {
    prop(k, f) {
      const y = f.at(50, 97)[1], b = f.box;
      let s = "";
      for (let i = 0; i < 3; i++) { const y0 = y + i * 4.2; s += facet([[b.x0 - 10 + i * 2, y0], [b.x1 + 10 - i * 2, y0], [b.x1 + 9 - i * 2, y0 + 3.6], [b.x0 - 9 + i * 2, y0 + 3.6]], i % 2 ? FELT.woodDark : FELT.wood) + crease([b.x0 - 6 + i * 9, y0 + 0.4], [b.x0 - 6 + i * 9, y0 + 3.2], UMBER, 0.4); }
      return `<g filter="url(#pc-lift)">${s}</g>`;
    },
    model(k) {
      const trousers = patch([[36, 64], [64, 64], [63, 93], [53, 93], [50, 72], [47, 93], [37, 93]], k.deep, k.hi, 0.6, 1.2) + crease([50, 66], [50, 72], k.hi, 0.6);
      const shoes = facet([[36, 93], [48, 93], [48, 97], [33, 97]], UMBER) + facet([[52, 93], [64, 93], [67, 97], [52, 97]], mix(UMBER, "#000000", 0.2));
      let shirt = facet([[37, 36], [63, 36], [65, 65], [35, 65]], PAPER.lit) + `<polygon points="${P([[37, 36], [63, 36], [65, 65], [35, 65]])}" fill="url(#pc-linen)" opacity=".6"/>`;
      for (const y of [44, 51, 58]) shirt += piece([[35.6 + (y - 36) * -0.02, y], [64.4, y], [64.6, y + 3.2], [35.4, y + 3.2]], k.mid);
      shirt += facet([[50, 36], [63, 36], [65, 65], [50, 65]], "rgba(60,40,20,.12)");
      const collar = patch([[37, 35], [63, 35], [62, 45], [50, 52], [38, 45]], k.hex, PAPER.hi, 0.5, 1.4) + felt([[46.5, 47], [53.5, 47], [50, 55]], FELT.coral);
      const arm = segment([37, 37], [32, 61], 7, 5.6, [PAPER.lit, k.mid], 2) + facet([[34.5, 61], [29.5, 61], [30.5, 66], [34, 66]], PAPER.mid);
      // The raised arm holds a short pole with a two-colour signal flag split on the diagonal.
      const sig = accents(k), pole = piece([[73.2, 4], [74.8, 4], [75.2, 46], [72.8, 46]], FELT.woodDark) + `<circle cx="74" cy="3.6" r="1.6" fill="${FELT.gold}" stroke="${EDGE}" stroke-width=".35"/>`;
      const flag = patch([[75, 5.5], [96, 7.5], [75, 24]], sig.a.lit, sig.a.hi, 0.5, 0.9) + patch([[96, 7.5], [95, 25.5], [75, 24]], sig.b.lit, sig.b.hi, 0.5, 0.9) + crease([75, 24], [96, 7.5], UMBER, 0.4);
      const raised = segment([63, 38], [72, 25], 7, 5.6, [k.mid, k.shade], 2) + facet([[70, 31], [77, 29], [77, 23], [70.5, 22.5]], PAPER.mid);
      const hat = facet([[40.5, 18], [59.5, 18], [60, 14], [57, 11], [43, 11], [40, 14]], PAPER.hi) + facet([[50, 11], [57, 11], [60, 14], [59.5, 18], [50, 18]], PAPER.shade)
        + facet([[39, 18], [61, 18], [61, 20.5], [39, 20.5]], k.deep) + stitch([[39.8, 19.3], [60.2, 19.3]], PAPER.hi, 0.4);
      return `<g filter="url(#pc-lift)">${shoes}${trousers}</g><g filter="url(#pc-lift2)">${arm}${shirt}${collar}</g><g filter="url(#pc-lift2)">${head(50, 27, 7.5, 8)}${hat}</g><g filter="url(#pc-lift2)">${pole}${flag}${raised}</g>`;
    },
  },
  // A captain in a cloth coat and peaked cap, standing at the ship's wheel.
  captain: {
    prop(k, f) {
      const c = f.at(76, 66), r = 15 * f.s, wood = FELT.wood, dark = FELT.woodDark;
      let s = `<circle cx="${c[0]}" cy="${c[1]}" r="${r}" fill="none" stroke="${dark}" stroke-width="${3.4 * f.s}"/><circle cx="${c[0]}" cy="${c[1]}" r="${r}" fill="none" stroke="${wood}" stroke-width="${2.2 * f.s}"/>`;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2, p = [c[0] + Math.cos(a) * r * 1.42, c[1] + Math.sin(a) * r * 1.42];
        s += `<line x1="${c[0]}" y1="${c[1]}" x2="${p[0].toFixed(2)}" y2="${p[1].toFixed(2)}" stroke="${wood}" stroke-width="${1.5 * f.s}" stroke-linecap="round"/>`;
      }
      s += `<circle cx="${c[0]}" cy="${c[1]}" r="${3.6 * f.s}" fill="${wood}" stroke="${dark}" stroke-width=".5"/>`;
      return `<g filter="url(#pc-lift)">${s}</g>`;
    },
    model(k) {
      const legs = facet([[39, 72], [49, 72], [48, 94], [39, 94]], k.deep) + facet([[51, 72], [61, 72], [61, 94], [52, 94]], mix(k.deep, UMBER, 0.15));
      const boots = facet([[38, 93], [49, 93], [49, 97], [35, 97]], UMBER) + facet([[51, 93], [62, 93], [65, 97], [51, 97]], mix(UMBER, "#000000", 0.2));
      const coat = patch([[37, 36], [63, 36], [66, 78], [34, 78]], k.shade, k.hi, 0.65, 1.3);
      const lapels = facet([[42, 36], [50, 36], [50, 56], [44, 44]], k.mid) + facet([[50, 36], [58, 36], [56, 44], [50, 56]], k.deep) + felt([[46, 36], [54, 36], [50, 44]], accents(k).a.lit);
      const buttons = DETAIL ? [56, 63, 70].flatMap((y) => [[45.5, y], [54.5, y]]).map(([x, y]) => facet([[x, y - 1.3], [x + 1.3, y], [x, y + 1.3], [x - 1.3, y]], FELT.gold)).join("") : "";
      const belt = facet([[34.6, 66], [65.4, 66], [65.6, 69], [34.4, 69]], k.deep);
      const arm = (s) => segment([50 + 13 * s, 38], [50 + 19 * s, 60], 7.4, 6, s < 0 ? [k.mid, k.shade] : [k.shade, k.deep], 1) + facet([[50 + 16 * s, 60], [50 + 21.5 * s, 60], [50 + 20.5 * s, 65], [50 + 16.5 * s, 65]], PAPER.mid)
        + stitch([[50 + 17 * s, 57], [50 + 21 * s, 57]], FELT.gold, 0.5);
      const epaulets = felt([[36, 35], [42, 35], [42, 38.5], [35.5, 38.5]], FELT.gold) + felt([[58, 35], [64, 35], [64.5, 38.5], [58, 38.5]], FELT.gold);
      const cap = patch([[40, 19], [60, 19], [62.5, 13], [57, 9.5], [43, 9.5], [37.5, 13]], k.deep, k.hi, 0.55, 1) + facet([[39, 19], [61, 19], [58, 22.5], [42, 22.5]], UMBER)
        + felt([[50, 12], [52.5, 14.5], [50, 17], [47.5, 14.5]], FELT.gold);
      return `<g filter="url(#pc-lift)">${boots}${legs}</g><g filter="url(#pc-lift2)">${arm(-1)}${arm(1)}${coat}${lapels}${belt}${buttons}${epaulets}</g><g filter="url(#pc-lift2)">${head(50, 28, 7.5, 8)}${cap}</g>`;
    },
  },
  // A mermaid sitting on a rock: felt hair down her back, a folded tail curling into its fluke.
  mermaid: {
    prop(k, f) {
      const b = f.box, w = b.x1 - b.x0;
      return rock(b.x0 + w * 0.02, b.x0 + w * 0.62, b.y1 - 13, 15, k);
    },
    model(k) {
      const tk = { hi: mix(k.hi, "#bfe3dc", 0.45), lit: mix(k.lit, "#8ccfc2", 0.45), mid: mix(k.mid, "#56b3a4", 0.45), shade: mix(k.shade, "#2f8f86", 0.45), deep: mix(k.deep, "#1f6a63", 0.45) };
      const tail = plated(tk, [[46, 56, 17], [50, 66, 16], [58, 76, 13], [68, 84, 10], [80, 87, 7], [88, 84, 4.5], [92, 78, 3]], 3);
      const fluke = fan([90, 80], [93, 77], [86, 64], [98, 62], [102, 72], 5, [tk.hi, tk.lit]) + fan([92, 79], [94, 82], [104, 78], [108, 88], [99, 94], 5, [tk.lit, tk.mid]);
      const scales = DETAIL ? [[48, 63], [53, 69], [59, 75], [66, 80]].map(([x, y]) => `<path d="M${x - 3} ${y}q3 3 6 0" fill="none" stroke="${tk.deep}" stroke-width=".45" stroke-opacity=".55"/>`).join("") : "";
      const hairBack = felt([[42, 20], [36, 30], [33, 46], [35, 56], [41, 52], [43, 36]], FELT.coralDark);
      const torso = facet([[43, 33], [57, 33], [58, 46], [55, 57], [44, 57], [42, 46]], PAPER.lit) + facet([[50, 33], [57, 33], [58, 46], [55, 57], [50, 57]], PAPER.shade);
      const wrap = patch([[42.5, 40], [57.5, 40], [57.8, 46], [42.2, 46]], accents(k).a.lit, k.deep, 0.65, 0.9);
      const arm = segment([56, 36], [63, 50], 5, 4.2, [PAPER.mid, PAPER.shade], 1) + segment([63, 50], [58, 58], 4.2, 3.6, [PAPER.lit, PAPER.shade], 0) + segment([44, 36], [38, 50], 5, 4.2, [PAPER.hi, PAPER.lit], 1);
      const hairFront = felt([[42, 18], [52, 14.5], [58, 18], [57.5, 24], [50, 19.5], [44, 24], [41.5, 34], [39, 30]], FELT.coral) + stitch([[44, 18], [41, 28]], FELT.coralDark, 0.45);
      return `<g filter="url(#pc-lift)">${hairBack}${fluke}</g><g filter="url(#pc-lift2)">${tail}${scales}</g><g filter="url(#pc-lift2)">${torso}${wrap}${arm}</g><g filter="url(#pc-lift2)">${head(50, 24, 7, 8)}${hairFront}</g>`;
    },
  },
  // A shoal: three fish swimming together.
  shoal: {
    prop(k, f) {
      const [x, y] = f.at(8, 10);
      return bubbles([[x, y + 2, 1.3], [x + 3, y - 4, 1.8], [x - 1, y - 10, 1.1]]);
    },
    model(k) {
      const back = darker(k, 0.1), fish = (kk) => TYPES.fish.model(kk);
      return `<g transform="translate(40 0) scale(.55)">${fish(back)}</g><g transform="translate(2 22) scale(.55)">${fish(back)}</g><g transform="translate(36 42) scale(.62)">${fish(k)}</g>`;
    },
  },
  // A jellyfish: a pleated paper bell, cloth ribbon arms and fine trailing strands.
  jellyfish: {
    prop(k, f) {
      const [x, y] = f.at(84, 22);
      return bubbles([[x, y, 1.5], [x + 3, y - 7, 1.1], [x - 1, y - 13, 1.8]]);
    },
    model(k) {
      const C = [50, 40], r = 25, n = 10, a0 = Math.PI, a1 = Math.PI * 2;
      const on = (a, rr = r) => [C[0] + rr * Math.cos(a), C[1] + rr * Math.sin(a) * 0.92];
      let bell = "";
      for (let i = 0; i < n; i++) {
        const a = a0 + ((a1 - a0) * i) / n, b = a0 + ((a1 - a0) * (i + 1)) / n, m = (a + b) / 2;
        bell += facet([[50, 44], on(a), on(m, r + 1.6)], facing(k, Math.cos(m) - 0.2, Math.sin(m))) + facet([[50, 44], on(m, r + 1.6), on(b)], facing(k, Math.cos(m) + 0.3, Math.sin(m)));
      }
      const rim = Array.from({ length: 8 }, (_, i) => { const x = 26 + i * 6.1; return facet([[x, 40.5], [x + 6.1, 40.5], [x + 3, 45]], i % 2 ? k.mid : k.lit); }).join("") + stitch([[27, 41.2], [74, 41.2]], k.deep, 0.45);
      const strands = [[30, 3], [37, -2.5], [63, 2.5], [70, -3]].map(([x, s]) => tentacle(darker(k, 0.08), [[x, 44, 2.2], [x + s, 58, 1.8], [x - s, 72, 1.4], [x + s * 0.6, 86, 1], [x, 96, 0.5]], 3, 1, false)).join("");
      const acc = accents(k).a, ribbon = (x, s) => { const pts = catmull([[x, 44, 6], [x + 4 * s, 58, 6.5], [x - 3 * s, 72, 5.5], [x + 3 * s, 86, 4], [x + s, 94, 2]], 3); return plated({ ...k, hi: acc.hi, lit: acc.hi, mid: acc.lit, shade: acc.dark }, pts.map((p) => [...p]), 1, false); };
      const ribbons = ribbon(45, 1) + ribbon(55, -1);
      const linen = `<polygon points="${P([[25, 40], ...Array.from({ length: 11 }, (_, i) => on(a0 + (Math.PI * i) / 10)), [75, 40]])}" fill="url(#pc-linen)" opacity=".45"/>`;
      return `<g filter="url(#pc-lift)">${strands}</g><g filter="url(#pc-lift2)">${ribbons}</g><g filter="url(#pc-lift2)">${bell}${linen}${rim}</g>`;
    },
  },
  // A lobster standing tail down, claws raised, on a low rock.
  lobster: {
    prop(k, f) { const b = f.box, w = b.x1 - b.x0; return rock(b.x0 - w * 0.05, b.x1 + w * 0.05, b.y1 - 3, 8, k); },
    model(k) {
      const legs = [0, 1, 2].map((i) => { const y = 46 + i * 5; return segment([44, y], [32 - i * 2, y + 8], 2.6, 1.6, [k.mid, k.shade], 1) + segment([56, y], [68 + i * 2, y + 8], 2.6, 1.6, [k.shade, k.deep], 1); }).join("");
      const antennae = `<path d="M47 27Q34 14 18 4" fill="none" stroke="${k.deep}" stroke-width=".9" stroke-linecap="round"/><path d="M53 27Q66 14 82 4" fill="none" stroke="${k.deep}" stroke-width=".9" stroke-linecap="round"/>`;
      const tail = plated(k, [[50, 56, 15], [50, 62, 14], [50, 68, 13], [50, 74, 12], [50, 80, 10.5], [50, 85, 9]], 1);
      const fanTail = fan([45.5, 86], [54.5, 86], [36, 95], [50, 102], [64, 95], 5, [k.lit, k.mid]) + stitch([[39, 95.5], [50, 100], [61, 95.5]], k.deep, 0.45);
      const carapace = plated(k, [[50, 30, 9], [50, 36, 15], [50, 44, 17], [50, 52, 16]], 2);
      const rostrum = facet([[46.5, 31], [50, 21], [50, 31]], k.hi) + facet([[50, 21], [53.5, 31], [50, 31]], k.shade);
      const stalks = segment([47, 31], [44, 25], 2, 0.8, [k.lit, k.mid], 0) + segment([53, 31], [56, 25], 2, 0.8, [k.mid, k.shade], 0);
      const claw = (m, t) => {
        const g = `${segment([44, 40], [34, 34], 5, 5.6, [t[1], t[2]], 1)}${joint([34, 34], 2.9, t[2])}${segment([34, 34], [30, 24], 5.6, 6.2, [t[1], t[2]], 1)}<g transform="translate(30 21) rotate(-14) scale(.85)">${pincer(t)}</g>`;
        return m ? `<g transform="matrix(-1 0 0 1 100 0)">${g}</g>` : g;
      };
      return `${antennae}<g filter="url(#pc-lift)">${legs}</g><g filter="url(#pc-lift2)">${claw(false, [k.hi, k.lit, k.mid, k.shade])}${claw(true, [k.lit, k.mid, k.shade, k.deep])}</g>`
        + `<g filter="url(#pc-lift2)">${fanTail}${tail}${carapace}${stalks}${rostrum}</g>`;
    },
  },
  // The cast of crabs: three small crabs piled on one rock.
  castcrabs: {
    prop(k, f) { const b = f.box, w = b.x1 - b.x0; return rock(b.x0 + w * 0.04, b.x1 - w * 0.04, b.y1 - 4, 9, k); },
    model(k) {
      const back = darker(k, 0.12);
      return `<g transform="translate(-4 0) scale(.6)">${crabModel(back)}</g><g transform="translate(44 0) scale(.6)">${crabModel(back)}</g><g transform="translate(17 24) scale(.66)">${crabModel(k)}</g>`;
    },
  },
  // A starfish standing on its two lower arms on a pebble, each arm folded along a ridge.
  starfish: {
    prop(k, f) { const b = f.box, w = b.x1 - b.x0; return rock(b.x0 + w * 0.22, b.x1 - w * 0.22, b.y1 - 3.5, 7, k); },
    model(k) {
      const C = [50, 52], R = 44, r = 15;
      const tip = (i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5; return [C[0] + R * Math.cos(a), C[1] + R * Math.sin(a)]; };
      const notch = (i) => { const a = -Math.PI / 2 + ((i + 0.5) * 2 * Math.PI) / 5; return [C[0] + r * Math.cos(a), C[1] + r * Math.sin(a)]; };
      let s = "", dots = "";
      for (let i = 0; i < 5; i++) {
        const t = tip(i), L = notch(i - 1 < 0 ? 4 : i - 1), Rn = notch(i), d = [t[0] - C[0], t[1] - C[1]];
        s += facet([C, L, t], facing(k, d[1], -d[0])) + facet([C, t, Rn], facing(k, -d[1], d[0]));
        if (DETAIL) for (let j = 1; j <= 5; j++) { const p = lerp(C, t, 0.2 + j * 0.13); dots += `<circle cx="${p[0].toFixed(2)}" cy="${p[1].toFixed(2)}" r="${(1.3 - j * 0.14).toFixed(2)}" fill="${accents(k).a.hi}" stroke="${k.shade}" stroke-width=".3"/>`; }
      }
      const outline = Array.from({ length: 10 }, (_, i) => (i % 2 ? notch((i - 1) / 2) : tip(i / 2)));
      const cloth = `<polygon points="${P(outline)}" fill="url(#pc-linen)" opacity=".5"/>` + stitch([...inset(outline, 2.2), inset(outline, 2.2)[0]], k.deep, 0.45);
      return `<g filter="url(#pc-lift2)">${s}${cloth}</g>${dots}`;
    },
  },
};

// The crab and the penguin are shared by the cards that show several of them.
function crabModel(k) {
  const LIT = [k.hi, k.lit], DARK = [k.mid, k.shade];
  const legs = [[[27, 55], [13, 49], [6, 60], 4.4], [[26, 61], [11, 58.5], [5, 71], 4.2], [[29, 66], [15, 68], [10, 81], 4], [[35, 70], [23, 76.5], [20, 88], 3.8]];
  const leg = ([hip, knee, tip, w], tones) => segment(hip, knee, w, w * 0.85, tones, 2) + segment(knee, tip, w * 0.8, 0.6, tones, 2) + joint(knee, w * 0.48, tones[1]);
  const legsSvg = legs.map((l) => leg(l, LIT)).join("") + legs.map(([h, kn, t, w]) => leg([[100 - h[0], h[1]], [100 - kn[0], kn[1]], [100 - t[0], t[1]], w], DARK)).join("");
  // The claw: arm, wrist and pincer opening toward the middle; the right one is the left mirrored.
  const claw = (m, t) => {
    const arm = segment([31, 50], [17, 42], 6, 6.8, [t[1], t[2]], 1) + segment([17, 42], [19, 32], 6.8, 7.4, [t[1], t[2]], 1) + joint([17, 42], 3.4, t[2]);
    const g = `${arm}<g transform="translate(19.5 26) rotate(-6)">${pincer(t)}</g>`;
    return m ? `<g transform="matrix(-1 0 0 1 100 0)">${g}</g>` : g;
  };
  const O = [[34, 47], [42, 44], [50, 43.5], [58, 44], [66, 47], [73, 51], [77, 57], [74, 63], [67, 69], [58, 72.5], [50, 73], [42, 72.5], [33, 69], [26, 63], [23, 57], [27, 51]];
  const Cc = [50, 55.5], I = O.map(([x, y]) => [50 + (x - 50) * 0.56, 56.5 + (y - 56.5) * 0.52 - 1.5]);
  let shell = "";
  for (let i = 0; i < O.length; i++) {
    const j = (i + 1) % O.length, mx = (O[i][0] + O[j][0]) / 2 - 50, my = (O[i][1] + O[j][1]) / 2 - 57;
    shell += facet([O[i], O[j], I[j], I[i]], facing(k, mx, my)) + facet([I[i], I[j], Cc], facing(k, mx * 0.5 + LIGHT[0] * 9, my * 0.5 + LIGHT[1] * 9));
  }
  const spine = (a, b, s) => { const m = lerp(a, b, 0.5), tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty); return facet([lerp(a, b, 0.2), [m[0] + (ty / L) * 2.6 * s, m[1] - (tx / L) * 2.6 * s], lerp(a, b, 0.8)], k.mid); };
  const spines = [[13, 14], [14, 15], [15, 0], [4, 5], [5, 6], [6, 7]].map(([a, b]) => spine(O[a], O[b], -1)).join("");
  const stalk = (x0, x1) => segment([x0, 45], [x1, 36], 2.6, 0.8, [k.lit, k.mid], 0);
  return `<g filter="url(#pc-lift)">${legsSvg}</g><g filter="url(#pc-lift2)">${claw(false, [k.hi, k.lit, k.mid, k.shade])}${claw(true, [k.lit, k.mid, k.shade, k.deep])}</g>`
    + `${stalk(44.5, 42)}${stalk(55.5, 58)}<g filter="url(#pc-lift2)">${spines}${shell}</g>`;
}
function penguinModel(k, flip = false, scarf = null) {
  const backL = facet([[50, 10], [40, 18], [36, 32], [32, 58], [36, 84], [44, 90], [42, 34]], k.shade), backR = facet([[50, 10], [60, 18], [64, 32], [68, 58], [64, 84], [56, 90], [58, 34]], k.deep);
  const crown = facet([[50, 10], [40, 18], [42, 26], [50, 22]], k.mid) + facet([[50, 10], [60, 18], [58, 26], [50, 22]], k.shade);
  const belly = [[44, 28], [50, 24], [56, 28], [61, 52], [58, 80], [50, 87], [42, 80], [39, 52]];
  const front = patch(belly, PAPER.hi, PAPER.deep, 0.65, 1.4) + facet([[50, 24], [56, 28], [61, 52], [58, 80], [50, 87]], "rgba(60,40,20,.08)");
  const beak = `<g class="pc-nose">${felt([[44, 18.6], [29, 22.8], [43.5, 23.4]], FELT.coral)}${facet([[43.5, 23.4], [29, 22.8], [43, 26.6]], FELT.coralDark)}</g>`;
  const wrap = scarf ? patch([[38.6, 27], [61.4, 27], [62, 31.6], [38, 31.6]], scarf.lit, scarf.hi, 0.5, 0.8) + patch([[55, 30], [60.5, 30.5], [62.5, 44], [57.5, 44.5]], scarf.dark, scarf.hi, 0.5, 0.8) : "";
  const flipL = facet([[37, 36], [24, 64], [30, 67], [40, 46]], k.mid) + crease([37, 38], [27, 64], k.deep, 0.5), flipR = facet([[63, 36], [74, 62], [69, 66], [60, 46]], k.deep);
  const feet = felt([[38, 88], [32, 95], [46, 95], [46, 89]], FELT.gold) + felt([[54, 89], [54, 95], [66, 95], [61, 88]], FELT.gold);
  const g = `<g filter="url(#pc-lift)">${feet}${flipR}</g><g filter="url(#pc-lift2)">${backL}${backR}${front}${crown}${beak}</g><g filter="url(#pc-lift)">${wrap}${flipL}</g>`;
  return flip ? `<g transform="matrix(-1 0 0 1 100 0)">${g}</g>` : g;
}

// Extra Pepper emblems: small folded models for the event cards, reusing the deck's models where an
// event is about one of them.
const EMBLEMS = {
  hermit: (k) => `<g transform="translate(0 6)">${TYPES.shell.model(darker(k, 0.05))}</g><g transform="translate(18 34) scale(.66)">${crabModel(k)}</g>`,
  sunfish: (k) => TYPES.fish.model(k),
  rodeo: (k) => TYPES.swimmer.model(k),
  shells: (k) => TYPES.shell.model(k),
  kraken: (k) => TYPES.octopus.model(k),
  mermaids3: (k) => TYPES.mermaid.model(k),
  tornado: (k) => {
    let s = "";
    for (let i = 0; i < 9; i++) { const y = 12 + i * 9, w = 44 - i * 4.2, x = 50 + Math.sin(i * 0.9) * 6; s += facet([[x - w / 2, y], [x + w / 2, y + 1.5], [x + w / 2 - 2.5, y + 8.5], [x - w / 2 + 2.5, y + 7]], i % 2 ? k.lit : k.hi); }
    return `<g filter="url(#pc-lift2)">${s}</g>`;
  },
  chest: (k) => {
    const lid = patch([[18, 40], [82, 40], [78, 22], [50, 16], [22, 22]], FELT.wood, FELT.gold, 0.5, 1.4), body = patch([[18, 42], [82, 42], [80, 82], [20, 82]], FELT.woodDark, FELT.gold, 0.5, 1.4);
    const bands = facet([[30, 42], [36, 42], [36, 82], [30, 82]], FELT.gold) + facet([[64, 42], [70, 42], [70, 82], [64, 82]], FELT.gold) + facet([[45, 46], [55, 46], [55, 58], [45, 58]], FELT.goldDark);
    const coins = [[34, 38], [44, 35], [56, 36], [66, 38]].map(([x, y]) => facet(ellipse(x, y, 5, 2.4, 8), FELT.gold)).join("");
    return `<g filter="url(#pc-lift2)">${coins}${body}${bands}${lid}</g>`;
  },
  diodon: (k) => {
    let s = "";
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, p = [50 + Math.cos(a) * 30, 50 + Math.sin(a) * 28], q = [50 + Math.cos(a) * 40, 50 + Math.sin(a) * 38]; s += facet([lerp([50, 50], p, 0.95).map((v, j) => v + (j ? -Math.cos(a) : Math.sin(a)) * 2.5), q, lerp([50, 50], p, 0.95).map((v, j) => v - (j ? -Math.cos(a) : Math.sin(a)) * 2.5)], k.shade); }
    const body = ellipse(50, 50, 31, 29, 16);
    let b = "";
    for (let i = 0; i < 16; i++) b += facet([[50, 50], body[i], body[(i + 1) % 16]], facing(k, body[i][0] - 50, body[i][1] - 50));
    return `<g filter="url(#pc-lift)">${s}</g><g filter="url(#pc-lift2)">${b}</g>${facet([[80, 46], [94, 36], [92, 50], [94, 64], [80, 54]], k.mid)}`;
  },
  angelfish: (k) => {
    const body = facet([[14, 50], [50, 18], [62, 50], [50, 82]], k.hi) + facet([[14, 50], [62, 50], [50, 82]], k.mid);
    const fins = facet([[38, 28], [56, 2], [60, 40]], k.lit) + facet([[38, 72], [56, 98], [60, 60]], k.shade) + facet([[60, 50], [84, 34], [80, 50], [84, 66]], k.lit);
    const stripes = [30, 44].map((x) => facet([[x, 50 - (x - 14) * 0.9], [x + 4, 50 - (x - 10) * 0.9], [x + 4, 50 + (x - 10) * 0.9], [x, 50 + (x - 14) * 0.9]], k.deep)).join("");
    return `<g filter="url(#pc-lift2)">${fins}${body}${stripes}</g>`;
  },
  dolphins: (k) => {
    const d = plated(k, [[8, 70, 4], [22, 52, 13], [42, 40, 17], [62, 40, 15], [80, 50, 10], [90, 64, 5]], 3, false);
    return `<g filter="url(#pc-lift2)">${facet([[44, 40], [52, 22], [58, 40]], k.shade)}${d}${facet([[88, 62], [100, 56], [96, 70], [100, 80], [88, 68]], k.mid)}${facet([[6, 72], [12, 64], [16, 70]], k.lit)}</g>`;
  },
  reef: (k) => {
    const coral = (x, h, s) => tentacle({ hi: mix(FELT.coral, CREAM, 0.5), lit: mix(FELT.coral, CREAM, 0.25), mid: FELT.coral, shade: FELT.coralDark, deep: FELT.coralDark }, [[x, 96, 7], [x + s * 4, 96 - h * 0.4, 5.5], [x - s * 3, 96 - h * 0.75, 4], [x + s * 2, 96 - h, 2]], 3, 1, false);
    return `<g filter="url(#pc-lift2)">${coral(30, 60, 1)}${coral(50, 82, -1)}${coral(70, 55, 1)}</g><g transform="translate(26 40) scale(.5)">${TYPES.shell.model(k)}</g>`;
  },
};

// fit(t): the model's bounding box, measured once per type (geometry does not depend on colour),
// scaled to fill a target box on its longer side and centred on it. f.box is where it lands.
const bboxes = {};
function measure(key, markup) {
  if (bboxes[key]) return bboxes[key];
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("style", "position:absolute;width:0;height:0;visibility:hidden");
  svg.innerHTML = `<g>${markup}</g>`;
  document.body.append(svg);
  const b = svg.firstChild.getBBox();
  svg.remove();
  return (bboxes[key] = { x: b.x, y: b.y, width: b.width, height: b.height });
}
function place(b, B) {
  const s = Math.min(B.w / b.width, B.h / b.height), x = B.cx - (b.x + b.width / 2) * s, y = B.cy - (b.y + b.height / 2) * s;
  return { s, x, y, at: (mx, my) => [x + mx * s, y + my * s], box: { x0: x + b.x * s, y0: y + b.y * s, x1: x + (b.x + b.width) * s, y1: y + (b.y + b.height) * s } };
}
const fits = {};
const fit = (t) => (fits[t] ??= place(measure(t, TYPES[t].model(tones("#808080"))), box(t)));
const miniFit = (t) => place(measure(t, TYPES[t].model(tones("#808080"))), MINI);

// ---------- role badge and name label ----------
// The role comes from the live card data (CARD_INFO): "Duo", "Collect", "×Boat", "Special", "Trio",
// "Mermaid".
const kindOf = (t) => { const r = CARD_INFO[t][1]; return r.startsWith("×") ? "multiplier" : { Duo: "duo", Collect: "collector", Special: "special", Trio: "trio", Mermaid: "mermaid" }[r]; };
const diamond = (cx, cy, r, a, b) => piece([[cx, cy - r], [cx, cy + r], [cx - r, cy]], a) + piece([[cx, cy - r], [cx + r, cy], [cx, cy + r]], b);
// Small folded-paper role icons, drawn around (0, 0) within ±6, in two tones of the card colour.
const ICONS = {
  duo: (a, b, c) => `<g stroke="#fff" stroke-width=".7" stroke-linejoin="round">${diamond(-2.4, 0, 4.6, c, a)}${diamond(2.4, 0, 4.6, a, b)}</g>`,
  collector: (a, b, c) => [-22, 0, 22].map((r, i) => `<g transform="rotate(${r} 0 5)"><g stroke="#fff" stroke-width=".6">${piece([[-2.6, -5], [0, -5], [0, 4.5], [-2.6, 4.5]], i === 1 ? a : c)}${piece([[0, -5], [2.6, -5], [2.6, 4.5], [0, 4.5]], i === 1 ? b : a)}</g></g>`).join(""),
  multiplier: (a, b) => [45, -45].map((r) => `<g transform="rotate(${r})">${piece([[-6, -1.5], [6, -1.5], [6, 0], [-6, 0]], a)}${piece([[-6, 0], [6, 0], [6, 1.5], [-6, 1.5]], b)}</g>`).join(""),
  special: (a, b) => [0, 90, 180, 270].map((r) => `<g transform="rotate(${r})">${piece([[0, -6.2], [0, 0], [-1.7, -1.7]], a)}${piece([[0, -6.2], [1.7, -1.7], [0, 0]], b)}</g>`).join(""),
  trio: (a, b, c) => [[-3.1, 3], [3.1, 3], [0, -2.6]].map(([x, y], i) => `<g stroke="#fff" stroke-width=".5">${piece([[x, y - 3.2], [x, y + 2.2], [x - 3.2, y + 2.2]], i === 2 ? c : a)}${piece([[x, y - 3.2], [x + 3.2, y + 2.2], [x, y + 2.2]], b)}</g>`).join(""),
  mermaid: (a, b) => piece([[-1.2, 6], [1.2, 6], [0.7, 0.5], [-0.7, 0.5]], b) + piece([[0, 1.2], [-6, -5.4], [-2.6, -4.6], [0, -1.6]], a) + piece([[0, 1.2], [0, -1.6], [2.6, -4.6], [6, -5.4]], b),
};
// Text widths in card units, from the real font once it has loaded and an average glyph width before.
const ctx = document.createElement("canvas").getContext("2d");
function textWidth(str, font, size, em) {
  if (!document.fonts?.check(`${font.weight} 20px ${font.family}`)) return str.length * size * em;
  ctx.font = `${font.weight} 100px ${font.family}`;
  return (ctx.measureText(str).width / 100) * size;
}
const NUNITO = { weight: 900, family: "Nunito" }, JOSEFIN = { weight: 700, family: "'Josefin Sans'" };
const tile = (X, Y, W, H, r) => `<rect x="${X}" y="${Y}" width="${W}" height="${H}" rx="${r}" fill="#fffdf8"/><rect x="${X}" y="${Y}" width="${W}" height="${H}" rx="${r}" fill="url(#pc-linen)" opacity=".35"/>`;
// A cloth appliqué sewn onto the card: a patch cut with slightly uneven edges, a weave over it, a
// running stitch just inside its edge, whip stitches that go over the edge and into the card, and a
// shadow only a hair deep so it lies flush. Drawn in its own box from (x, y), w by h.
function sewn(x, y, w, h, cloth, thread, seed) {
  const r = rng(seed), j = () => (r() - 0.5) * 0.5, x1 = x + w, y1 = y + h;
  const edge = [[x + 0.4, y + j()], [x + w * 0.35, y + j()], [x + w * 0.7, y + j()], [x1 - 0.4, y + j()], [x1 + j(), y + h * 0.5], [x1 - 0.4, y1 + j()], [x + w * 0.62, y1 + j()], [x + w * 0.3, y1 + j()], [x + 0.4, y1 + j()], [x + j(), y + h * 0.5]];
  let whip = "";
  if (DETAIL) {
    const n = Math.max(3, Math.round(w / 3.2)), st = (a, b) => `M${+a[0].toFixed(2)} ${+a[1].toFixed(2)}L${+b[0].toFixed(2)} ${+b[1].toFixed(2)}`;
    for (let i = 0; i < n; i++) { const u = x + 1.6 + ((w - 3.2) * (i + 0.5)) / n; whip += st([u, y + 0.75], [u + 0.45, y - 0.85]) + st([u + 0.3, y1 - 0.75], [u - 0.15, y1 + 0.85]); }
    for (const yy of [y + h * 0.5]) whip += st([x + 0.75, yy], [x - 0.85, yy - 0.4]) + st([x1 - 0.75, yy], [x1 + 0.85, yy + 0.4]);
  }
  return `<g filter="url(#pc-flush)"><polygon points="${P(edge)}" fill="${cloth}"/></g><polygon points="${P(edge)}" fill="url(#pc-linen)" opacity=".5"/>`
    + (DETAIL ? `<rect x="${x + 1.1}" y="${y + 1.1}" width="${+(w - 2.2).toFixed(2)}" height="${+(h - 2.2).toFixed(2)}" rx=".6" fill="none" stroke="${thread}" stroke-opacity=".85" stroke-width=".38" stroke-dasharray="1.2 .85" stroke-linecap="round"/>`
      + `<path d="${whip}" fill="none" stroke="${thread}" stroke-width=".42" stroke-linecap="round" stroke-opacity=".95"/>` : "");
}
// Embroidered lettering: thread-coloured capitals with a darker satin edge under them.
const embroider = (cls, x, y, word, font, weight, size, spacing, fill, edge, fit = "") =>
  `<text class="${cls}" x="${x}" y="${y}" text-anchor="middle" font-family="${font}" font-weight="${weight}" font-size="${size}" letter-spacing="${spacing}" fill="${fill}" stroke="${edge}" stroke-width=".32" stroke-linejoin="round" paint-order="stroke"${fit}>${word}</text>`;
// The role word is embroidered on a dark cloth tag sewn over the top of the icon tile; the colour
// swatch takes the top right corner.
function badge(t, k) {
  const kind = kindOf(t), word = CARD_INFO[t][1].toUpperCase(), { x, y, w, h, word: size } = BADGE;
  const b = mix(k.icon, UMBER, 0.28), c = mix(k.icon, "#ffffff", 0.38);
  const tw = Math.min(textWidth(word, NUNITO, size, 0.72) + word.length * 0.3, 36), tagW = tw + 6.4, tagH = 8.6, tx = x - 2, ty = y - 3.8;
  const tag = `<g class="pc-tag" transform="rotate(-3 ${tx} ${ty + tagH})">${sewn(tx, ty, +tagW.toFixed(2), tagH, "#3a2c1c", "#f1e2c0", "tag" + word)}`
    + embroider("pc-word", +(tx + tagW / 2).toFixed(2), +(ty + 6.15).toFixed(2), word, "Nunito,system-ui,sans-serif", 900, size, 0.3, "#fbf0d6", "#1e140a", ` textLength="${+tw.toFixed(2)}" lengthAdjust="spacingAndGlyphs"`) + `</g>`;
  const icon = `<g class="pc-icon" data-kind="${kind}" transform="translate(${x + w / 2} ${y + h / 2 + 2.6}) scale(1.05)">${ICONS[kind](k.icon, b, c)}</g>`;
  const sx = FX + FW - 11.5, sy = y;
  const swatch = `<g filter="url(#pc-lift)">${tile(sx, sy, 8.5, 8.5, 2.2)}</g><circle cx="${sx + 4.25}" cy="${sy + 4.25}" r="2.6" fill="${k.hex}" stroke="${k.deep}" stroke-opacity=".75" stroke-width=".45"/>`;
  const tileStitch = DETAIL ? `<rect x="${x + 1.2}" y="${y + 1.2}" width="${w - 2.4}" height="${h - 2.4}" rx="2.6" fill="none" stroke="#a08a6a" stroke-width=".35" stroke-dasharray="1.1 .8"/>` : "";
  return `<g class="pc-badge"><g filter="url(#pc-flush)">${tile(x, y, w, h, 3.6)}</g>${tileStitch}${icon}${tag}${swatch}</g>`;
}
// The name embroidered in Josefin Sans capitals (font 5, as on the Craft Table cards) on a linen label
// sewn across the bottom of the card, to match the role tag. Long names are pinned inside the label
// with textLength.
function label(name) {
  const { x, y, w, h } = LABEL, size = 7.6, word = name.toUpperCase(), spacing = 0.5, max = w - 9;
  const est = textWidth(word, JOSEFIN, size, 0.66) + spacing * (word.length - 1);
  const fitW = est > max ? ` textLength="${max}" lengthAdjust="spacingAndGlyphs"` : "";
  return `<g class="pc-label">${sewn(x, y, w, h, "#fbf5e6", "#9a7f5c", "label" + name)}`
    + embroider("pc-name", 50, +(y + h / 2 + size * 0.36).toFixed(2), word, "'Josefin Sans',system-ui,sans-serif", 700, size, spacing, "#3a2c1c", "#c9b48f", fitW) + `</g>`;
}

// ---------- the shared frame ----------
const texture = (n, draw) => { const cv = document.createElement("canvas"); cv.width = cv.height = n; draw(cv.getContext("2d"), n); return cv.toDataURL(); };
const LINEN = texture(96, (g, n) => { const r = rng("linen"); for (let y = 0; y < n; y += 2) { g.fillStyle = `rgba(90,60,30,${0.05 + r() * 0.08})`; g.fillRect(0, y, n, 1); } for (let x = 0; x < n; x += 2) { g.fillStyle = `rgba(255,255,255,${0.06 + r() * 0.12})`; g.fillRect(x, 0, 1, n); } for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(60,40,20,${r() * 0.14})`; g.fillRect(r() * n, r() * n, 1 + r() * 2, 1); } });
const FIBRE = texture(128, (g, n) => { const r = rng("fibre"); g.lineWidth = 0.7; for (let i = 0; i < 280; i++) { const x = r() * n, y = r() * n, a = r() * Math.PI, l = 3 + r() * 10; g.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${0.18 + r() * 0.3})` : `rgba(80,55,30,${0.07 + r() * 0.13})`; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (Math.cos(a + 0.7) * l) / 2, y + (Math.sin(a + 0.7) * l) / 2, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } });
const { x: FX, y: FY, w: FW, h: FH, rx: FR } = FIELD;
const DEFS = `<pattern id="pc-linen" patternUnits="userSpaceOnUse" width="48" height="48"><image href="${LINEN}" width="48" height="48"/></pattern>
<pattern id="pc-fibre" patternUnits="userSpaceOnUse" width="64" height="64"><image href="${FIBRE}" width="64" height="64"/></pattern>
<linearGradient id="pc-sheen" x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#2a1a0a" stop-opacity=".08"/></linearGradient>
<clipPath id="pc-field"><rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" rx="${FR}"/></clipPath>
<filter id="pc-lift" x="-15%" y="-15%" width="130%" height="135%"><feDropShadow dx=".4" dy=".9" stdDeviation=".6" flood-color="#3a2410" flood-opacity=".4"/></filter>
<filter id="pc-flush" x="-5%" y="-10%" width="112%" height="135%"><feDropShadow dx=".2" dy=".35" stdDeviation=".22" flood-color="#2a1a0a" flood-opacity=".45"/></filter>
<filter id="pc-lift2" x="-15%" y="-15%" width="130%" height="140%"><feDropShadow dx=".8" dy="1.8" stdDeviation="1.3" flood-color="#3a2410" flood-opacity=".38"/></filter>`;
// White linen border, then the flat field: card colour, a soft sheen and paper grain.
const frame = (fill) => `<rect width="100" height="140" fill="#fdfaf3"/><rect width="100" height="140" fill="url(#pc-linen)" opacity=".6"/>`
  + `<rect class="pc-field" x="${FX}" y="${FY}" width="${FW}" height="${FH}" rx="${FR}" fill="${fill}"/>`
  + `<rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" rx="${FR}" fill="url(#pc-sheen)"/><rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" rx="${FR}" fill="url(#pc-fibre)" opacity=".11"/>`
  + `<rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" rx="${FR}" fill="none" stroke="rgba(60,40,20,.16)" stroke-width=".35"/>`;
const modelAt = (f, inner) => `<g class="pc-model" transform="translate(${+f.x.toFixed(3)} ${+f.y.toFixed(3)}) scale(${+f.s.toFixed(4)})">${inner}</g>`;

// opts.model = false draws the card without its figure, opts.art = false without figure and props
// (the checks diff these against the full card).
// A card face is two layers: the art (frame, props, model; no text) and the text (role badge and
// name label) painted over it. On the page the art is a cached SVG image and the text a small inline
// SVG after it; cardSVG puts both in one document for the checks.
function artSVG(t, c, opts = {}) {
  const T = TYPES[t], k = tones(COLORS[c][0]), f = fit(t), art = opts.art !== false;
  return frame(k.hex)
    + (art && T.prop ? `<g class="pc-prop" clip-path="url(#pc-field)">${T.prop(k, f)}</g>` : "")
    + (art && opts.model !== false ? modelAt(f, T.model(k)) : "")
    + (art && T.front ? `<g class="pc-front" clip-path="url(#pc-field)">${T.front(k, f)}</g>` : "")
    + '<rect class="pc-grain" width="100" height="140" fill="url(#pc-fibre)" opacity=".05"/>';
}
const textSVG = (t, c) => badge(t, tones(COLORS[c][0])) + label(CARD_INFO[t][0]);
const cardSVG = (t, c, opts = {}) => artSVG(t, c, opts) + textSVG(t, c);
// The 50 px card: the colour field and a larger model, nothing else.
function miniSVG(t, c) {
  DETAIL = false;
  try {
    const k = tones(COLORS[c][0]);
    return `<rect width="100" height="140" fill="#fdfaf3"/><rect class="pc-field" x="${FX}" y="${FY}" width="${FW}" height="${FH}" rx="${FR}" fill="${k.hex}"/><rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" rx="${FR}" fill="url(#pc-sheen)"/>`
      + modelAt(miniFit(t), TYPES[t].model(k));
  } finally { DETAIL = true; }
}
// An event emblem in a square, in the tones of its group's colour.
const EVENT_TONE = { duo: "#2f8fb8", points: "#e0a526", rule: "#c8553d", new: "#3f9d6a" };
function emblemSVG(key, group) {
  const k = tones(EVENT_TONE[group] ?? "#2f8fb8"), inner = EMBLEMS[key](k), f = place(measure("ev:" + key, EMBLEMS[key](tones("#808080"))), { cx: 50, cy: 50, w: 92, h: 92 });
  return `<svg class="evart" viewBox="0 0 100 100" aria-hidden="true">${modelAt(f, inner)}</svg>`;
}

// One card type's model alone in a square, for animations.
function figureSVG(t, c, cls = "") {
  const k = tones(COLORS[c][0]), f = place(measure(t, TYPES[t].model(tones("#808080"))), { cx: 50, cy: 50, w: 96, h: 96 });
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true">${modelAt(f, TYPES[t].model(k))}</svg>`;
}

// Each card's art is built once into a standalone SVG image (a blob URL per type, colour and size), so
// the browser parses and rasterises it once and every copy (hand, table, picker, a card in flight)
// reuses the decoded image instead of hundreds of inline polygons each. The text layer stays inline:
// it needs the page's web fonts, which an SVG image cannot load. Text widths measured before the
// fonts arrived are redone after.
const artURLs = new Map(), texts = new Map();
document.fonts?.ready.then(() => texts.clear());
const artURL = (t, c, mini) => {
  const key = `${t}|${c}|${mini ? 1 : 0}`;
  if (!artURLs.has(key)) {
    const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="140" viewBox="0 0 100 140" preserveAspectRatio="none"><defs>${DEFS}</defs>${mini ? miniSVG(t, c) : artSVG(t, c)}</svg>`;
    artURLs.set(key, URL.createObjectURL(new Blob([doc], { type: "image/svg+xml" })));
  }
  return artURLs.get(key);
};
const svgTag = (t, c, cls, mini = false) => {
  const img = `<img class="${cls}" src="${artURL(t, c, mini)}" alt="" draggable="false">`;
  if (mini) return img;
  const key = `${t}|${c}`;
  if (!texts.has(key)) texts.set(key, textSVG(t, c));
  return img + `<svg class="${cls} pctext" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">${texts.get(key)}</svg>`;
};
// Same element, data attributes and aria label as the live card, so selection, hover details and
// the layout all work unchanged; only the drawing inside differs and the corner, dot and name
// overlays are drawn into the art instead.
function card(c, extra = "", attrs = "") {
  const [name] = CARD_INFO[c.t], [hex, colorName] = COLORS[c.c], mini = /(^|\s)mini(\s|$)/.test(extra);
  return `<div class="card ${extra}" data-id="${c.id}" data-t="${c.t}" data-c="${c.c}" style="--c:${hex}" ${attrs} aria-label="${name}, ${colorName}"><span class="pcb">${svgTag(c.t, c.c, "pcart", mini)}</span></div>`;
}
// One hidden <svg> holds the shared patterns, filters and clip for every card on the page.
function mountDefs() {
  if (document.getElementById("pc-defs")) return;
  document.body.insertAdjacentHTML("afterbegin", `<svg id="pc-defs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${DEFS}</defs></svg>`);
}
// A self-contained SVG document of one card face, for drawing into a canvas (the checks).
const standalone = (t, c, w, h, opts) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 100 140" preserveAspectRatio="none"><defs>${DEFS}</defs>${cardSVG(t, c, opts)}</svg>`;

mountDefs();
document.documentElement.style.setProperty("--linen", `url(${LINEN})`);
window.PaperCloth = { TYPES, EMBLEMS, fit, miniFit, box, MINI, FIELD, LABEL, BADGE, kindOf, tones, accents, vivid, cardSVG, miniSVG, svgTag, emblemSVG, figureSVG, standalone, LINEN, mix };
(window.ThemeKits ??= {})["paper-cloth"] = Object.assign(window.ThemeKits["paper-cloth"] ?? {}, { card, eventArt: emblemSVG });
})();

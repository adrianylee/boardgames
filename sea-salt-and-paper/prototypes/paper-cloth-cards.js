// Paper & cloth card art for Sea Salt & Paper. Card layout follows the published game's conventions:
// a white linen border around a flat, saturated field in the card's colour, a white badge top left
// with the card's role, a column of point values under it for collections and multipliers, and one
// small folded model sitting low in the middle on a minimal prop. No name on the art.
// Per card type, drawn from the card's colour:
//   model(k)      the folded figure, drawn in any coordinates
//   prop(k, f)    optional pieces behind the model (a rock, grass), in card units (100 x 140)
//   front(k, f)   optional pieces in front of it (water lapping a hull)
// f is fit(t): f.at(x, y) maps a model point to card units and f.box is the model's box on the card.
// Nobody places a model by hand: fit(t) scales the model's bounding box to fill box(t), so every
// figure has the same size and sits on the same ground line. The shell sits smaller, as in the game.
(() => {
const CREAM = "#fffaf0", UMBER = "#3b2a1a", EDGE = "rgba(60,40,20,.28)";
const FIELD = { x: 3.4, y: 3.4, w: 93.2, h: 133.2, rx: 5.2 };
const SIZE = 44, SIZES = { shell: 32 }, GROUND = 103;
const box = (t) => { const s = SIZES[t] ?? SIZE; return { cx: 50, cy: GROUND - s / 2, w: s, h: s }; };
// The role badge, and the point column under it, keep this corner clear of the model.
const BADGE = { x: 6.5, y: 6.5, w: 17, h: 17 }, COL = { x: 15, y0: 32, step: 7.4 }, CORNER = { x1: 25, y1: 75 };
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

// A model facet has a hairline paper edge; a backdrop piece does not.
const facet = (pts, fill) => `<polygon points="${P(pts)}" fill="${fill}" stroke="${EDGE}" stroke-width=".4" stroke-linejoin="round"/>`;
const piece = (pts, fill) => `<polygon points="${P(pts)}" fill="${fill}"/>`;
const stitch = (pts, color, w = 0.55) => `<polyline points="${P(pts)}" fill="none" stroke="${color}" stroke-width="${w}" stroke-dasharray="1.5 1.1" stroke-linecap="round"/>`;
const crease = (a, b, color, op = 0.55) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${color}" stroke-width=".35" stroke-opacity="${op}" stroke-dasharray="1.3 .9"/>`;

const lum = (hex) => { const [r, g, b] = hx(hex).map((u) => { u /= 255; return u > 0.04045 ? ((u + 0.055) / 1.055) ** 2.4 : u / 12.92; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
// The field is the vivid card colour itself. The badge icon and the point numbers switch to a dark
// tint of it on light cards so they stay readable.
function tones(hex) {
  const v = vivid(hex), L = lum(v);
  return {
    hex: v, hi: mix(v, CREAM, 0.78), lit: mix(v, CREAM, 0.45), mid: mix(v, CREAM, 0.08), shade: mix(v, UMBER, 0.22), deep: mix(v, UMBER, 0.46),
    icon: L > 0.6 ? mix(v, UMBER, 0.42) : v, num: L > 0.5 ? mix(v, UMBER, 0.58) : CREAM,
  };
}
// Facets are lit from the upper left, like the reference photo.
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
// A low paper rock: facets fanned from the middle of the base up to a ridge line, in a stone grey
// leaning toward the card colour.
function rock(x0, x1, top, h, k) {
  const stone = mix("#a39b8e", k.hex, 0.22), base = top + h, w = x1 - x0, c = [x0 + w * 0.52, base];
  const ridge = [[x0, base], [x0 + w * 0.06, top + h * 0.5], [x0 + w * 0.2, top + h * 0.14], [x0 + w * 0.42, top], [x0 + w * 0.6, top + h * 0.1], [x0 + w * 0.8, top + h * 0.28], [x0 + w * 0.95, top + h * 0.62], [x1, base]];
  const fills = [mix(stone, CREAM, 0.4), mix(stone, CREAM, 0.2), stone, mix(stone, UMBER, 0.12), mix(stone, UMBER, 0.24)];
  return `<g filter="url(#pc-lift)">${ridge.slice(0, -1).map((A, i) => facet([A, ridge[i + 1], c], fills[Math.min(fills.length - 1, Math.max(0, i - 1))])).join("")}</g>`;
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
  if (!suckers) return s;
  const pts = catmull(ctrl, sub);
  for (let i = 2; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i + 1], tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty) || 1, w = pts[i][2];
    if (w < 1.7) continue;
    const x = pts[i][0] - (ty / L) * side * w * 0.5, y = pts[i][1] + (tx / L) * side * w * 0.5, r = w * 0.2;
    s += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r.toFixed(2)}" fill="${k.hi}" stroke="${k.shade}" stroke-width=".35"/><circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${(r * 0.42).toFixed(2)}" fill="${k.lit}"/>`;
  }
  return s;
}
// A straight jointed segment (crab leg or claw arm), folded along its length, banded with creases.
function segment(a, b, wa, wb, [lit, dark], bands = 2) {
  const tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty) || 1, n = [-ty / L, tx / L];
  const off = (p, w, s) => [p[0] + n[0] * (w / 2) * s, p[1] + n[1] * (w / 2) * s];
  let s = facet([off(a, wa, -1), off(b, wb, -1), b, a], lit) + facet([a, b, off(b, wb, 1), off(a, wa, 1)], dark);
  for (let j = 1; j <= bands; j++) { const t = j / (bands + 1), p = lerp(a, b, t), w = wa + (wb - wa) * t; s += crease(off(p, w, -1).map((v) => +v.toFixed(2)), off(p, w, 1).map((v) => +v.toFixed(2)), UMBER, 0.45); }
  return s;
}

const TYPES = {
  // A seahorse beside one strip of folded kelp.
  seahorse: {
    prop(k, f) {
      const b = f.box, g = grassTones(k);
      return `<g filter="url(#pc-lift)">${kelp(g, b.x1 + 4, b.y1 + 3, (b.y1 - b.y0) * 0.75, -3, 4.2, 7, 0.8)}</g>`;
    },
    model(k) {
      const dorsal = fan([62, 42], [63.5, 61], [69, 39], [82, 50], [70, 63], 7, [k.hi, k.lit]);
      const pectoral = fan([62, 31], [63, 37.5], [66.5, 28.5], [72, 33], [67, 39], 3, [k.lit, k.hi]);
      const spine = [[60, 27, 9], [60, 35, 10], [55, 45, 20], [52.5, 55, 25], [55, 65, 21], [61, 74, 13], [62, 83, 8], [57, 89, 7], [50, 91, 6], [45, 87, 5], [46, 81, 4], [51, 80, 3], [52.5, 84, 1.4]];
      const crest = facet([[55.5, 13.5], [55, 7.5], [59, 12]], k.lit) + facet([[58.5, 12], [60.5, 3.5], [63, 11.5]], k.hi) + facet([[62.5, 11.8], [67, 6], [66.5, 13.6]], k.shade);
      const snout = facet([[51, 16.5], [23, 29.5], [51, 21]], k.hi) + facet([[51, 21], [23, 29.5], [52, 25]], k.mid) + crease([50, 21], [27, 28.6], k.deep, 0.45);
      const skull = facet([[61, 11], [70, 15], [68, 24], [64, 29], [58, 25]], k.shade) + facet([[61, 11], [58, 25], [51, 22], [51, 15]], k.hi) + facet([[51, 22], [58, 25], [64, 29], [56, 31], [51, 26]], k.lit);
      return `<g filter="url(#pc-lift2)">${dorsal}${plated(k, spine, 2)}</g><g filter="url(#pc-lift)">${pectoral}${crest}${snout}${skull}</g>`;
    },
  },
  // A sailing boat on a short strip of folded sea.
  boat: {
    model(k) {
      const sail = [[52.5, 11], [66, 24], [76, 37], [84, 53], [52.5, 53]];
      const main = `<polygon points="${P(sail)}" fill="${k.hi}"/><polygon points="${P(sail)}" fill="url(#pc-linen)" opacity=".55"/>`
        + piece([[52.5, 11], [58.5, 30], [58.5, 53], [52.5, 53]], mix(k.lit, k.hi, 0.45)) + `<polygon points="${P(sail)}" fill="none" stroke="${EDGE}" stroke-width=".4"/>`
        + [[22, 63.9], [33, 72.9], [44, 79.5]].map(([y, x]) => `<line x1="52.5" y1="${y}" x2="${x}" y2="${y + 1.2}" stroke="${k.shade}" stroke-width=".35" stroke-opacity=".55"/>`).join("")
        + stitch([[54, 14], [65.2, 25.3], [74.9, 38], [81.8, 51.8]], k.shade) + stitch([[54, 51.6], [81, 51.6]], k.shade);
      const jib = facet([[47.5, 15], [33, 52], [19, 52]], k.lit) + facet([[47.5, 15], [47.5, 52], [33, 52]], k.hi) + crease([47.5, 15], [33, 52], k.deep) + stitch([[21.5, 50.6], [46.3, 50.6]], k.shade);
      const rig = `<g stroke="${k.deep}" stroke-width=".4" stroke-opacity=".6"><line x1="50" y1="9" x2="9" y2="57"/><line x1="50" y1="9" x2="91" y2="60"/></g>`;
      const spars = piece([[49.2, 7], [50.8, 7], [51.2, 61], [48.8, 61]], k.deep) + piece([[50, 53], [86, 53.6], [86, 55.2], [50, 55]], k.deep)
        + facet([[50.8, 7.5], [63.5, 10.5], [50.8, 10.5]], k.mid) + facet([[50.8, 10.5], [63.5, 10.5], [50.8, 13.5]], k.shade);
      const G0 = [5, 56], G1 = [93, 59.5], R0 = [10, 60], R1 = [90, 63.5], K0 = [27, 83], K1 = [76, 83], M0 = [38, 61.6], M1 = [66, 62.8], KM = [52, 83];
      const planks = [[68, 15.9, 86.8], [76, 21.8, 81]].map(([y, x0, x1]) => `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y + 1.5}" stroke="${k.deep}" stroke-width=".35" stroke-opacity=".5"/>`).join("");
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
      const cloth = `<polygon points="${P(lining)}" fill="${k.hi}" stroke="${EDGE}" stroke-width=".4"/><polygon points="${P(lining)}" fill="url(#pc-linen)" opacity=".7"/>`
        + stitch(Array.from({ length: 40 }, (_, i) => on(a0 - 0.1 + ((a1 - a0 + 0.2) * i) / 39, r + 3.4, [50, 46.5])), k.shade, 0.5);
      const ear = (pts, tones) => facet(pts, tones[0]) + crease(lerp(pts[0], pts[1], 0.5).map((v) => +v.toFixed(2)), lerp(pts[2], pts[3], 0.5).map((v) => +v.toFixed(2)), k.deep, 0.5);
      const ears = ear([[50, 79], [34, 80], [31, 72.5], [42, 70]], [k.lit]) + ear([[50, 79], [66, 80], [69, 72.5], [58, 70]], [k.mid]);
      let ribs = "", grooves = "";
      for (let i = 0; i < n; i++) {
        const e0 = on(ang(i)), e1 = on(ang(i + 1)), am = (ang(i) + ang(i + 1)) / 2, crest = on(am, r + 2.6), ctl = on(am, r + 5.2);
        const lip = Array.from({ length: 7 }, (_, j) => quad(e0, ctl, e1, j / 6));
        const d = [crest[0] - H[0], crest[1] - H[1]];
        ribs += facet([H, ...lip.slice(0, 4)], facing(k, d[1], -d[0])) + facet([H, ...lip.slice(3)], facing(k, -d[1], d[0]));
        grooves += crease(H, e0.map((v) => +v.toFixed(2)), k.deep, 0.5);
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
      const dorsal = fan([30, 29], [64, 31.6], [33, 12], [50, 3], [73, 27], 10, [k.lit, k.mid]);
      const anal = fan([48, 72.8], [70, 59.8], [53, 86], [66, 85], [78, 64], 7, [k.mid, k.shade]);
      const pelvic = fan([29, 70], [38, 73], [27, 82], [33, 85], [42, 80], 4, [k.lit, k.mid]);
      const tail = fan([77, 42.5], [77, 57.5], [97, 24], [85, 50], [97, 76], 10, [k.lit, k.mid]) + stitch([[95.5, 26.5], [87, 50], [95.5, 73.5]], k.shade, 0.5);
      let panels = "";
      for (let i = 0; i < top.length - 1; i++) panels += facet([top[i], top[i + 1], mid[i + 1], mid[i]], i % 2 ? k.lit : k.hi) + facet([mid[i], mid[i + 1], bot[i + 1], bot[i]], i % 2 ? k.shade : k.mid);
      let scales = "";
      for (let row = 0, y = 27.5; y < 73; y += 3.4, row++) for (let x = 31 + (row % 2) * 2.1; x < 76; x += 4.2) {
        if (![[x, y - 2.2], [x, y + 2.2], [x - 2.2, y], [x + 2.2, y]].every((p) => inPoly(p, body))) continue;
        scales += `<path d="M${x.toFixed(2)} ${(y - 1.9).toFixed(2)}A1.9 1.9 0 0 0 ${x.toFixed(2)} ${(y + 1.9).toFixed(2)}" fill="none" stroke="${y < mid[4][1] ? k.shade : k.deep}" stroke-width=".42" stroke-opacity=".5"/>`;
      }
      const gill = `<path d="M28 30Q21 50 28 70" fill="none" stroke="${k.deep}" stroke-width=".55" stroke-opacity=".6"/>` + facet([[28, 30], [24, 50], [28, 70], [25, 50]], k.shade);
      const lateral = stitch(mid.slice(2), k.hi, 0.55);
      const pectoral = fan([31, 53], [33.5, 58.5], [42, 53], [48, 59], [43, 67], 4, [k.hi, k.lit]);
      return `<g filter="url(#pc-lift2)">${dorsal}${anal}${pelvic}${tail}${panels}</g>${scales}${lateral}${gill}<g filter="url(#pc-lift)">${pectoral}</g>`;
    },
  },
  // An octopus on a low rock, one blade of grass beside it.
  octopus: {
    prop(k, f) {
      const b = f.box, w = b.x1 - b.x0;
      return blade(b.x1 - 2, b.y1 + 1, 24, 5, 3.4, grassTones(k)) + rock(b.x0 + w * 0.08, b.x1 - w * 0.08, b.y1 - 4, 9, k);
    },
    model(k) {
      const kb = darker(k, 0.14);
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
  // A crab on a paper rock.
  crab: {
    prop(k, f) {
      const b = f.box, w = b.x1 - b.x0;
      return rock(b.x0 + w * 0.12, b.x1 - w * 0.12, b.y1 - 3.5, 8.5, k);
    },
    model(k) {
      const LIT = [k.hi, k.lit], DARK = [k.mid, k.shade];
      const legs = [
        [[27, 55], [13, 49], [6, 60], 4.4],
        [[26, 61], [11, 58.5], [5, 71], 4.2],
        [[29, 66], [15, 68], [10, 81], 4],
        [[35, 70], [23, 76.5], [20, 88], 3.8],
      ];
      const leg = ([hip, knee, tip, w], tones) => segment(hip, knee, w, w * 0.85, tones, 2) + segment(knee, tip, w * 0.8, 0.6, tones, 2) + `<circle cx="${knee[0]}" cy="${knee[1]}" r="${(w * 0.48).toFixed(2)}" fill="${tones[1]}" stroke="${EDGE}" stroke-width=".35"/>`;
      const legsSvg = legs.map((l) => leg(l, LIT)).join("") + legs.map(([h, kn, t, w]) => leg([[100 - h[0], h[1]], [100 - kn[0], kn[1]], [100 - t[0], t[1]], w], DARK)).join("");
      // The claw: arm, wrist, palm, a fixed finger and a hinged one, opening toward the middle.
      // Drawn pointing up in its own frame (palm 0..14 below the wrist, fingers above), then placed on the
      // arm; the right claw is the left one mirrored, in darker tones.
      const claw = (m, [hi, lit, mid, shade]) => {
        const arm = segment([31, 50], [17, 42], 6, 6.8, [lit, mid], 1) + segment([17, 42], [19, 32], 6.8, 7.4, [lit, mid], 1) + `<circle cx="17" cy="42" r="3.4" fill="${mid}" stroke="${EDGE}" stroke-width=".35"/>`;
        const palm = facet([[-7.5, 6], [0, 7.5], [0, -1], [-8.5, -2]], lit) + facet([[0, 7.5], [7.5, 6], [8.5, -2], [0, -1]], mid) + facet([[-8.5, -2], [0, -1], [8.5, -2], [6, -8], [-6, -8]], hi);
        const fingerL = facet([[-6, -8], [-1.5, -8], [-3.2, -14], [-2.2, -21], [0, -27.5], [-4.5, -22]], lit) + facet([[-6, -8], [-4.5, -22], [0, -27.5], [-6.5, -23], [-8.5, -15]], mid);
        const fingerR = facet([[1.5, -8], [6, -8], [8.5, -14], [7, -20], [3.5, -25.5], [4.5, -19]], shade) + facet([[1.5, -8], [4.5, -19], [3.5, -25.5], [3.4, -14]], mid);
        const teeth = [[-3, -12], [-2.6, -17]].map(([x, y]) => facet([[x, y], [x + 1.6, y + 1], [x + 0.2, y + 2.2]], hi)).join("") + [[3.6, -12.5], [4.2, -17.5]].map(([x, y]) => facet([[x, y], [x - 1.6, y + 1], [x - 0.2, y + 2.2]], hi)).join("");
        const joint = `<circle cx="0" cy="-8" r="1.3" fill="${shade}" stroke="${EDGE}" stroke-width=".3"/>` + crease([-6.5, 2], [6.5, 2], UMBER, 0.4);
        const g = `${arm}<g transform="translate(19.5 26) rotate(-6)">${palm}${fingerL}${fingerR}${teeth}${joint}</g>`;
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
    },
  },
  // A striped lighthouse (the live card's white-and-colour bands, folded) on a paper block, its beam
  // reaching across the field.
  lighthouse: {
    prop(k, f) {
      const [x, y] = f.at(56.5, 27), b = f.box, bw = (b.x1 - b.x0) * 0.95, cx = (b.x0 + b.x1) / 2, top = b.y1 - 0.6, d = 3.2;
      const beam = `<polygon points="${P([[x, y - 1.6], [FIELD.x + FIELD.w, y - 15], [FIELD.x + FIELD.w, y + 6], [x, y + 1.6]])}" fill="${CREAM}" fill-opacity=".2"/>`;
      const block = facet([[cx - bw, top], [cx + bw - d, top], [cx + bw, top - d], [cx - bw + d, top - d]], "#fbf6ea") + facet([[cx - bw, top], [cx + bw - d, top], [cx + bw - d, top + 8], [cx - bw, top + 8]], "#e6dccb") + facet([[cx + bw - d, top], [cx + bw, top - d], [cx + bw, top + 5], [cx + bw - d, top + 8]], "#cbbfaa");
      return beam + `<g filter="url(#pc-lift)">${block}</g>`;
    },
    model(k) {
      const W = { hi: "#fffdf7", lit: "#f7f1e4", shade: "#ddd3c1" }, C = { hi: k.lit, lit: k.mid, shade: k.shade };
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
      return `<g filter="url(#pc-lift2)">${tower}</g>${door}${slit}<g filter="url(#pc-lift)">${rail}${gallery}${lantern}${roof}</g>`;
    },
  },
};

// Card types without their own art yet: the live client's facet figure (window.ART), folded in
// the card's tones, so a whole table can be mocked up. Marked as placeholders. The live art's dark
// dots (the figures' eyes) are dropped.
const FACET_TONE = ["hi", "lit", "mid", "shade"];
function placeholder(t) {
  return {
    placeholder: true,
    model(k) {
      const art = window.ART[t].replace(/<circle[^>]*class="ink"[^>]*\/>/g, "")
        .replace(/class="f(\d)"/g, (_, n) => `fill="${k[FACET_TONE[n]]}" stroke="${EDGE}" stroke-width=".5" stroke-linejoin="round"`)
        .replace(/class="ink"/g, `stroke="${k.deep}"`).replace(/class="ring"/g, `stroke="${k.deep}" stroke-width="3"`).replace(/class="skin"/g, `stroke="${EDGE}" stroke-width=".5"`);
      return `<g filter="url(#pc-lift2)">${art}</g>`;
    },
  };
}
const placeholders = {};
const art = (t) => TYPES[t] ?? (placeholders[t] ??= placeholder(t));

// fit(t): the model's bounding box, measured once per type (geometry does not depend on colour),
// scaled to fill box(t) on its longer side and centred on it. f.box is where it lands on the card.
const fits = {};
function fit(t) {
  if (fits[t]) return fits[t];
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("style", "position:absolute;width:0;height:0;visibility:hidden");
  svg.innerHTML = `<g>${art(t).model(tones("#808080"))}</g>`;
  document.body.append(svg);
  const b = svg.firstChild.getBBox();
  svg.remove();
  const B = box(t), s = Math.min(B.w / b.width, B.h / b.height), x = B.cx - (b.x + b.width / 2) * s, y = B.cy - (b.y + b.height / 2) * s;
  return (fits[t] = { s, x, y, at: (mx, my) => [x + mx * s, y + my * s], box: { x0: x + b.x * s, y0: y + b.y * s, x1: x + (b.x + b.width) * s, y1: y + (b.y + b.height) * s } });
}

// ---------- role badge and point column ----------
// The role comes from the live card data (CARD_INFO): "Duo", "Collect", "×Boat", "Special", "Trio",
// "Mermaid". Point values are read from the same card's rule text; the checks compare them with the
// rules engine.
const kindOf = (t) => { const r = CARD_INFO[t][1]; return r.startsWith("×") ? "multiplier" : { Duo: "duo", Collect: "collector", Special: "special", Trio: "trio", Mermaid: "mermaid" }[r]; };
function points(t) {
  const rule = CARD_INFO[t][2], kind = kindOf(t);
  if (kind === "collector") return rule.match(/^([\d /]+) points/)[1].split("/").map((v) => v.trim());
  if (kind === "multiplier") return ["×" + rule.match(/^(\d+) points? per/)[1]];
  return [];
}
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
function badge(t, k, opts) {
  const kind = kindOf(t), { x, y, w, h } = BADGE, cx = x + w / 2, cy = y + h / 2, b = mix(k.icon, UMBER, 0.28), c = mix(k.icon, "#ffffff", 0.38);
  const tile = (X, Y, W, H, r) => `<rect x="${X}" y="${Y}" width="${W}" height="${H}" rx="${r}" fill="#fffdf8"/><rect x="${X}" y="${Y}" width="${W}" height="${H}" rx="${r}" fill="url(#pc-linen)" opacity=".35"/>`;
  const icon = `<g class="pc-icon" data-kind="${kind}" transform="translate(${cx} ${cy}) scale(1.05)">${ICONS[kind](k.icon, b, c)}</g>`;
  const swatch = `<g filter="url(#pc-lift)">${tile(x + w + 2, y, 8.5, 8.5, 2.2)}</g><circle cx="${x + w + 6.25}" cy="${y + 4.25}" r="2.6" fill="${k.hex}" stroke="${k.deep}" stroke-opacity=".75" stroke-width=".45"/>`;
  const vals = points(t);
  const col = vals.length ? `<g class="pc-col" data-values="${vals.join(",")}" font-family="Nunito,system-ui,sans-serif" font-weight="900" font-size="${vals.length > 1 ? 6.6 : 7.4}" text-anchor="middle" fill="${k.num}">${vals.map((v, i) => `<text x="${COL.x}" y="${COL.y0 + i * COL.step}">${v}</text>`).join("")}</g>` : "";
  return `<g filter="url(#pc-lift)">${tile(x, y, w, h, 3.6)}</g>${icon}${swatch}${col}`;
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
<filter id="pc-lift2" x="-15%" y="-15%" width="130%" height="140%"><feDropShadow dx=".8" dy="1.8" stdDeviation="1.3" flood-color="#3a2410" flood-opacity=".38"/></filter>`;
// White linen border, then the flat field: card colour, a soft sheen and paper grain.
const frame = (fill) => `<rect width="100" height="140" fill="#fdfaf3"/><rect width="100" height="140" fill="url(#pc-linen)" opacity=".6"/>`
  + `<rect class="pc-field" x="${FX}" y="${FY}" width="${FW}" height="${FH}" rx="${FR}" fill="${fill}"/>`
  + `<rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" rx="${FR}" fill="url(#pc-sheen)"/><rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" rx="${FR}" fill="url(#pc-fibre)" opacity=".11"/>`
  + `<rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" rx="${FR}" fill="none" stroke="rgba(60,40,20,.16)" stroke-width=".35"/>`;

// opts.model = false draws the card without its figure (the centring check diffs the two).
function cardSVG(t, c, opts = {}) {
  const T = art(t), k = tones(COLORS[c][0]), f = fit(t);
  return frame(k.hex)
    + `<g clip-path="url(#pc-field)">${T.prop ? T.prop(k, f) : ""}</g>`
    + (opts.model === false ? "" : `<g class="pc-model" transform="translate(${+f.x.toFixed(3)} ${+f.y.toFixed(3)}) scale(${+f.s.toFixed(4)})">${T.model(k)}</g>`)
    + (T.front ? `<g clip-path="url(#pc-field)">${T.front(k, f)}</g>` : "")
    + badge(t, k)
    + '<rect width="100" height="140" fill="url(#pc-fibre)" opacity=".05"/>';
}
// The back: the same frame in deep sea blue, faint crease lines from an unfolded sheet, and the
// boat folded in plain white paper on its strip of sea.
const BACK = "#1f5f86";
function backSVG() {
  const k = tones("#f6f3ea"), f = fit("boat"), sea = tones(BACK);
  const creases = [[[FX, FY], [FX + FW, FY + FH]], [[FX + FW, FY], [FX, FY + FH]], [[50, FY], [50, FY + FH]], [[FX, 70], [FX + FW, 70]], [[50, FY], [FX, 70]], [[50, FY], [FX + FW, 70]], [[FX, 70], [50, FY + FH]], [[FX + FW, 70], [50, FY + FH]]]
    .map(([a, b]) => `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#fff" stroke-opacity=".09" stroke-width=".5"/>`).join("");
  return frame(sea.hex) + `<g clip-path="url(#pc-field)">${creases}</g>`
    + `<g class="pc-model" transform="translate(${+f.x.toFixed(3)} ${+(f.y - 8).toFixed(3)}) scale(${+f.s.toFixed(4)})">${TYPES.boat.model(k)}</g>`
    + `<g clip-path="url(#pc-field)" transform="translate(0 -8)">${TYPES.boat.front(sea, f)}</g>`
    + '<rect width="100" height="140" fill="url(#pc-fibre)" opacity=".05"/>';
}
const svgTag = (t, c, cls) => `<svg class="${cls}" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">${cardSVG(t, c)}</svg>`;
function cardHTML(card, cls = "") {
  const [name, role] = CARD_INFO[card.t], [hex, cname] = COLORS[card.c];
  return `<div class="pc ${cls}" data-t="${card.t}" data-c="${card.c}" style="--c:${hex}" aria-label="${name}, ${role}, ${cname}"><div class="pc-f">${svgTag(card.t, card.c, "pc-svg")}</div></div>`;
}
const backHTML = (cls = "") => `<div class="pc pc-back ${cls}" aria-label="Card back"><div class="pc-f"><svg class="pc-svg" viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">${backSVG()}</svg></div></div>`;
// One hidden <svg> holds the shared patterns, filters and clip for every card on the page.
function mountDefs() {
  if (document.getElementById("pc-defs")) return;
  document.body.insertAdjacentHTML("afterbegin", `<svg id="pc-defs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${DEFS}</defs></svg>`);
}
// A self-contained SVG document of one card face, for drawing into a canvas.
const standalone = (t, c, w, h, opts) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 100 140" preserveAspectRatio="none"><defs>${DEFS}</defs>${cardSVG(t, c, opts)}</svg>`;

window.PaperCloth = { TYPES, art, fit, box, FIELD, CORNER, kindOf, points, tones, vivid, cardSVG, svgTag, cardHTML, backHTML, mountDefs, standalone, LINEN, mix };
})();

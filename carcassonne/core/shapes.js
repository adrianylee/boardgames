// Tile geometry in unit coordinates (0..1, y down) for renderers.
// tileShapes(id, rot) -> { cities, roads, rivers, center, fields, anchors, flags }
// Every polygon/polyline is already rotated. anchors[featureIndex] = [x, y]
// is where a figure on that feature should stand.
import { TILES } from './tiles.js';

const C = [[0, 0], [1, 0], [1, 1], [0, 1]];
const MID = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]];
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const quad = (a, c, b, n = 14) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, u = 1 - t;
  return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
});
const rotPt = ([x, y], r) => { for (let i = 0; i < r; i++) [x, y] = [1 - y, x]; return [x, y]; };
const slotPt = s => { const d = (s / 3) | 0, k = s % 3; return lerp(C[d], C[(d + 1) % 4], [1 / 6, 1 / 2, 5 / 6][k]); };
const mean = pts => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];

function cityPoly(sides) {
  const has = d => sides.includes(d);
  if (sides.length === 4) return [...C];
  if (sides.length === 1) {
    const d = sides[0];
    return [C[d], ...quad(C[(d + 1) % 4], lerp(MID[d], [0.5, 0.5], 1.1), C[d]).slice(0, -1)];
  }
  if (sides.length === 3) {
    const m = [0, 1, 2, 3].find(d => !has(d));
    return [C[(m + 1) % 4], C[(m + 2) % 4], C[(m + 3) % 4], ...quad(C[m], lerp(MID[m], [0.5, 0.5], 0.75), C[(m + 1) % 4]).slice(0, -1)];
  }
  const [a, b] = sides;
  if ((a + 2) % 4 === b) {
    const ca = lerp(MID[(a + 1) % 4], [0.5, 0.5], 0.55), cb = lerp(MID[(a + 3) % 4], [0.5, 0.5], 0.55);
    return [C[a], ...quad(C[(a + 1) % 4], ca, C[(a + 2) % 4]), ...quad(C[(a + 3) % 4], cb, C[a]).slice(0, -1)];
  }
  const d = (a + 1) % 4 === b ? a : b;
  const corner = C[(d + 1) % 4];
  return [C[d], corner, ...quad(C[(d + 2) % 4], lerp([0.5, 0.5], corner, -0.12), C[d]).slice(0, -1)];
}

function build(id) {
  const def = TILES[id];
  const centerFeat = def.features.findIndex(f => f.type === 'monastery' || f.type === 'garden');
  const out = { cities: [], roads: [], rivers: [], fields: [], center: null, anchors: {}, flags: def.flags, pairOf: def.pairOf || null, pair: def.pair || null };
  let internal = 0;
  def.features.forEach((f, i) => {
    if (f.type === 'city') {
      const poly = cityPoly(f.sides);
      const anchor = f.sides.length === 4 ? [0.5, 0.5] : lerp(mean(f.sides.map(d => MID[d])), [0.5, 0.5], f.sides.length === 1 ? 0.42 : 0.5);
      out.cities.push({ fi: i, sides: f.sides, poly, shield: f.shield || 0, cathedral: !!f.cathedral, goods: f.goods || [], anchor });
      out.anchors[i] = anchor;
    } else if (f.type === 'road' || f.type === 'river') {
      let lines;
      if (f.internal) {
        const x = 0.4 + 0.2 * internal++;
        lines = [[[x, 0.55], [x + 0.05, 0.85]]];
      } else if (f.sides.length === 2) {
        lines = [quad(MID[f.sides[0]], [0.5, 0.5], MID[f.sides[1]])];
      } else {
        const stop = centerFeat >= 0 ? 0.62 : f.sides.length === 1 && f.type === 'road' && !def.flags.hoard ? 0.8 : 1;
        lines = f.sides.map(d => [MID[d], lerp(MID[d], [0.5, 0.5], stop)]);
      }
      const main = lines[0];
      const anchor = f.sides.length === 2 && f.sides[0] === (f.sides[1] + 2) % 4
        ? lerp(main[0], main[main.length - 1], 0.3)
        : main[Math.floor(main.length / 2)];
      const item = { fi: i, sides: f.sides, lines, inn: !!f.inn, internal: !!f.internal, end: f.sides.length === 1, anchor };
      (f.type === 'road' ? out.roads : out.rivers).push(item);
      out.anchors[i] = anchor;
    } else if (f.type === 'field') {
      const anchor = lerp(mean(f.slots.map(slotPt)), [0.5, 0.5], 0.32);
      out.fields.push({ fi: i, slots: f.slots, anchor });
      out.anchors[i] = anchor;
    } else {
      out.center = { fi: i, type: f.type };
      out.anchors[i] = [0.5, 0.5];
    }
  });
  const ends = out.roads.filter(r => r.end && !r.internal).map(r => r.lines[0][r.lines[0].length - 1])
    .filter(p => !out.cities.some(c => inPoly(p, c.poly)));
  const spot = out.center || def.flags.hoard || !ends.length ? null : ends.length > 1 ? [0.5, 0.5] : ends[0];
  const ring = spot && [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]].map(([dx, dy]) => [spot[0] + dx, spot[1] + dy]);
  out.hamlet = spot && !ring.some(p => out.cities.some(c => inPoly(p, c.poly))) ? spot : null;
  placeAnchors(out);
  return out;
}

// Stand each city and field figure at the point of its region farthest from any edge,
// so figures sit clearly inside walls and away from roads, rivers and buildings.
const G = 32;
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function inPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function bestPoint(region) {
  const d = new Float64Array(G * G);
  for (let k = 0; k < G * G; k++) {
    const i = k % G, j = (k / G) | 0;
    d[k] = region[k] ? Math.min(i + 0.5, j + 0.5, G - i - 0.5, G - j - 0.5) : 0;
  }
  const relax = (k, n, w) => { if (d[n] + w < d[k]) d[k] = d[n] + w; };
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const k = j * G + i;
    if (i > 0) relax(k, k - 1, 1);
    if (j > 0) { relax(k, k - G, 1); if (i > 0) relax(k, k - G - 1, 1.414); if (i < G - 1) relax(k, k - G + 1, 1.414); }
  }
  for (let j = G - 1; j >= 0; j--) for (let i = G - 1; i >= 0; i--) {
    const k = j * G + i;
    if (i < G - 1) relax(k, k + 1, 1);
    if (j < G - 1) { relax(k, k + G, 1); if (i < G - 1) relax(k, k + G + 1, 1.414); if (i > 0) relax(k, k + G - 1, 1.414); }
  }
  let best = -1;
  for (let k = 0; k < G * G; k++) if (region[k] && (best < 0 || d[k] > d[best] + 1e-9)) best = k;
  return best < 0 ? null : [((best % G) + 0.5) / G, (((best / G) | 0) + 0.5) / G];
}
function placeAnchors(out) {
  const cell = k => [((k % G) + 0.5) / G, (((k / G) | 0) + 0.5) / G];
  const lines = [...out.roads, ...out.rivers].flatMap(r => r.lines);
  const nearLine = (p, w) => lines.some(l => l.some((q, n) => n > 0 && segDist(p, l[n - 1], q) < w));
  const cityOf = new Int16Array(G * G).fill(-1);
  for (let k = 0; k < G * G; k++) { const p = cell(k); out.cities.forEach((c, ci) => { if (cityOf[k] < 0 && inPoly(p, c.poly)) cityOf[k] = ci; }); }
  out.cities.forEach((c, ci) => {
    if (c.sides.length === 4) return;
    const region = Array.from({ length: G * G }, (_, k) => cityOf[k] === ci && !nearLine(cell(k), 0.06));
    const p = bestPoint(region);
    if (p) { c.anchor = p; out.anchors[c.fi] = p; }
  });
  const open = Array.from({ length: G * G }, (_, k) => {
    const p = cell(k);
    if (cityOf[k] >= 0 || nearLine(p, 0.085)) return false;
    if (out.center && Math.hypot(p[0] - 0.5, p[1] - 0.5) < 0.24) return false;
    if ((out.hamlet || out.flags.hoard) && Math.hypot(p[0] - (out.hamlet || [0.5])[0], p[1] - (out.hamlet || [0.5, 0.5])[1]) < 0.17) return false;
    return true;
  });
  const owner = new Int16Array(G * G).fill(-1);
  out.fields.forEach((f, fi) => {
    const queue = [];
    for (const s of f.slots) {
      const p = lerp(slotPt(s), [0.5, 0.5], 0.04);
      const k = Math.min(G - 1, (p[1] * G) | 0) * G + Math.min(G - 1, (p[0] * G) | 0);
      if (open[k] && owner[k] < 0) { owner[k] = fi; queue.push(k); }
    }
    while (queue.length) {
      const k = queue.pop(), i = k % G;
      for (const n of [i > 0 ? k - 1 : -1, i < G - 1 ? k + 1 : -1, k - G, k + G]) if (n >= 0 && n < G * G && open[n] && owner[n] < 0) { owner[n] = fi; queue.push(n); }
    }
    const p = bestPoint(Array.from({ length: G * G }, (_, k) => owner[k] === fi));
    if (p) { f.anchor = p; out.anchors[f.fi] = p; }
  });
}

function rotate(s, r) {
  const R = p => rotPt(p, r);
  const rs = d => (d + r) % 4;
  const anchors = {};
  for (const k in s.anchors) anchors[k] = R(s.anchors[k]);
  return {
    ...s,
    cities: s.cities.map(c => ({ ...c, sides: c.sides.map(rs), poly: c.poly.map(R), anchor: R(c.anchor) })),
    roads: s.roads.map(c => ({ ...c, sides: c.sides.map(rs), lines: c.lines.map(l => l.map(R)), anchor: R(c.anchor) })),
    rivers: s.rivers.map(c => ({ ...c, sides: c.sides.map(rs), lines: c.lines.map(l => l.map(R)), anchor: R(c.anchor) })),
    fields: s.fields.map(c => ({ ...c, slots: c.slots.map(x => (x + 3 * r) % 12), anchor: R(c.anchor) })),
    hamlet: s.hamlet && R(s.hamlet),
    anchors,
  };
}

const cache = new Map();
export function tileShapes(id, rot = 0) {
  const k = id + ':' + rot;
  if (!cache.has(k)) cache.set(k, rotate(build(id), rot));
  return cache.get(k);
}

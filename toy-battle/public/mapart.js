// Crayon scenery behind each map. Every scene is generated from the map's own id, so it never changes between visits.
// Strokes carry pathLength="1" and a --i delay: CSS draws them on one after another, then fades the colour in.
import { terrainById } from "./terrains.js";

const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
const f = (n) => Math.round(n * 10) / 10;
const circle = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0z`;
const blob = (x, y, rx, ry, rnd) => {
  const pts = Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2, k = 0.78 + rnd() * 0.4; return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]; });
  return pts.map((p, i) => { const q = pts[(i + 1) % pts.length], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; return `${i ? "Q" : `M${f(m[0])} ${f(m[1])}Q`}${f(q[0])} ${f(q[1])} ${f((q[0] + pts[(i + 2) % pts.length][0]) / 2)} ${f((q[1] + pts[(i + 2) % pts.length][1]) / 2)}`; }).join("") + "z";
};

// A motif returns pieces: { d, c: stroke colour key, fill: colour key or null, w: stroke width }.
const M = {
  cloud: (x, y, s) => [{ d: `M${x - 30 * s} ${y + 10 * s}a${14 * s} ${14 * s} 0 0 1 ${4 * s} ${-24 * s}a${18 * s} ${18 * s} 0 0 1 ${34 * s} ${-6 * s}a${14 * s} ${14 * s} 0 0 1 ${24 * s} ${14 * s}a${10 * s} ${10 * s} 0 0 1 ${-2 * s} ${16 * s}z`, fill: "a" }],
  tree: (x, y, s) => [{ d: `M${x} ${y + 22 * s}V${y}`, c: "ink", w: 4 }, { d: circle(x, y - 14 * s, 17 * s), fill: "a" }, { d: circle(x - 9 * s, y - 6 * s, 10 * s), fill: "a" }],
  bush: (x, y, s) => [{ d: `M${x - 22 * s} ${y + 8 * s}q${-4 * s} ${-18 * s} ${10 * s} ${-18 * s}q${4 * s} ${-14 * s} ${16 * s} ${-6 * s}q${14 * s} ${-6 * s} ${16 * s} ${8 * s}q${6 * s} ${8 * s} ${-2 * s} ${16 * s}z`, fill: "a" }],
  flower: (x, y, s) => [{ d: `M${x} ${y + 18 * s}V${y}`, c: "ink" }, ...[0, 1, 2, 3, 4].map((i) => ({ d: circle(x + Math.cos(i * 1.256) * 7 * s, y + Math.sin(i * 1.256) * 7 * s, 5 * s), fill: "b" })), { d: circle(x, y, 3.5 * s), fill: "c" }],
  tower: (x, y, s) => [{ d: `M${x - 14 * s} ${y + 22 * s}V${y - 12 * s}h${6 * s}v${-8 * s}h${6 * s}v${8 * s}h${8 * s}v${-8 * s}h${6 * s}v${8 * s}h${-2 * s}V${y + 22 * s}z`, fill: "b" }, { d: `M${x - 4 * s} ${y + 22 * s}v${-10 * s}h${8 * s}v${10 * s}`, c: "ink" }],
  sun: (x, y, s) => [{ d: circle(x, y, 16 * s), fill: "c" }, ...Array.from({ length: 8 }, (_, i) => ({ d: `M${f(x + Math.cos(i * 0.785) * 22 * s)} ${f(y + Math.sin(i * 0.785) * 22 * s)}L${f(x + Math.cos(i * 0.785) * 32 * s)} ${f(y + Math.sin(i * 0.785) * 32 * s)}`, c: "c" }))],
  palm: (x, y, s) => [{ d: `M${x} ${y + 26 * s}q${8 * s} ${-14 * s} ${2 * s} ${-30 * s}`, c: "ink", w: 4 }, ...[-70, -35, 0, 35, 70].map((a) => { const r = ((a - 90) * Math.PI) / 180; return { d: `M${x + 2 * s} ${y - 4 * s}q${f(Math.cos(r) * 18 * s)} ${f(Math.sin(r) * 18 * s - 8 * s)} ${f(Math.cos(r) * 30 * s)} ${f(Math.sin(r) * 22 * s)}`, c: "a", w: 5 }; })],
  lava: (x, y, s, r) => [{ d: blob(x, y, 30 * s, 18 * s, r), fill: "b" }, { d: circle(x - 6 * s, y - 2 * s, 3 * s), c: "c" }, { d: circle(x + 9 * s, y + 3 * s, 2 * s), c: "c" }],
  volcano: (x, y, s) => [{ d: `M${x - 34 * s} ${y + 22 * s}L${x - 9 * s} ${y - 16 * s}h${18 * s}L${x + 34 * s} ${y + 22 * s}z`, fill: "a" }, { d: `M${x - 9 * s} ${y - 16 * s}q${9 * s} ${8 * s} ${18 * s} 0`, c: "b" }, { d: `M${x} ${y - 22 * s}q${-8 * s} ${-10 * s} ${2 * s} ${-18 * s}q${10 * s} ${-8 * s} ${2 * s} ${-18 * s}`, c: "ink" }],
  fern: (x, y, s) => [{ d: `M${x} ${y + 16 * s}Q${x + 2 * s} ${y} ${x + 14 * s} ${y - 14 * s}`, c: "a", w: 4 }, ...[0.25, 0.5, 0.75].map((t) => ({ d: `M${x + 14 * s * t} ${y + 16 * s - 30 * s * t}l${-10 * s} ${-3 * s}M${x + 14 * s * t} ${y + 16 * s - 30 * s * t}l${8 * s} ${-6 * s}`, c: "a" }))],
  stone: (x, y, s) => [{ d: `M${x - 12 * s} ${y + 18 * s}V${y - 4 * s}a${12 * s} ${12 * s} 0 0 1 ${24 * s} 0V${y + 18 * s}z`, fill: "a" }, { d: `M${x} ${y - 2 * s}v${10 * s}M${x - 5 * s} ${y + 2 * s}h${10 * s}`, c: "ink" }],
  pumpkin: (x, y, s) => [{ d: `M${x - 18 * s} ${y}a${18 * s} ${15 * s} 0 1 0 ${36 * s} 0a${18 * s} ${15 * s} 0 1 0 ${-36 * s} 0z`, fill: "b" }, { d: `M${x - 2 * s} ${y - 14 * s}l${3 * s} ${-8 * s}`, c: "ink" }, { d: `M${x - 9 * s} ${y - 3 * s}l${4 * s} ${-4 * s}l${4 * s} ${4 * s}zM${x + 1 * s} ${y - 3 * s}l${4 * s} ${-4 * s}l${4 * s} ${4 * s}zM${x - 9 * s} ${y + 6 * s}q${9 * s} ${7 * s} ${18 * s} 0`, c: "ink" }],
  bat: (x, y, s) => [{ d: `M${x - 24 * s} ${y - 6 * s}q${8 * s} ${-6 * s} ${12 * s} ${4 * s}q${6 * s} ${-8 * s} ${12 * s} 0q${6 * s} ${-8 * s} ${12 * s} ${-4 * s}q${-2 * s} ${14 * s} ${-12 * s} ${12 * s}q${-6 * s} ${6 * s} ${-12 * s} 0q${-10 * s} ${2 * s} ${-12 * s} ${-12 * s}z`, fill: "a" }],
  moon: (x, y, s) => [{ d: `M${x} ${y - 20 * s}a${20 * s} ${20 * s} 0 1 0 ${14 * s} ${34 * s}a${16 * s} ${16 * s} 0 0 1 ${-14 * s} ${-34 * s}z`, fill: "c" }],
  deadtree: (x, y, s) => [{ d: `M${x} ${y + 24 * s}V${y - 10 * s}M${x} ${y + 4 * s}l${-14 * s} ${-14 * s}M${x} ${y - 4 * s}l${12 * s} ${-14 * s}M${x - 9 * s} ${y - 6 * s}l${-6 * s} ${-10 * s}`, c: "ink", w: 4 }],
  wave: (x, y, s) => [{ d: `M${x - 30 * s} ${y}q${10 * s} ${-12 * s} ${20 * s} 0t${20 * s} 0t${20 * s} 0`, c: "a", w: 4, cls: "wig" }],
  duck: (x, y, s) => [{ d: `M${x - 18 * s} ${y + 6 * s}a${20 * s} ${12 * s} 0 0 0 ${38 * s} 0q${-6 * s} ${-2 * s} ${-14 * s} ${-2 * s}q${-2 * s} ${-18 * s} ${-14 * s} ${-14 * s}q${-8 * s} ${8 * s} ${-10 * s} ${16 * s}z`, fill: "c" }, { d: `M${x - 18 * s} ${y - 6 * s}l${-8 * s} ${3 * s}l${8 * s} ${3 * s}`, c: "b" }, { d: circle(x - 8 * s, y - 10 * s, 1.6 * s), c: "ink" }],
  ring: (x, y, s) => [{ d: circle(x, y, 20 * s), fill: "b" }, { d: circle(x, y, 8 * s), c: "ink" }, { d: `M${x - 20 * s} ${y}h${12 * s}M${x + 8 * s} ${y}h${12 * s}M${x}${y - 20 * s}v${12 * s}M${x} ${y + 8 * s}v${12 * s}`, c: "a" }],
  bubble: (x, y, s) => [{ d: circle(x, y, 7 * s), c: "a", w: 3 }, { d: `M${x - 3 * s} ${y - 2 * s}q${1 * s} ${-3 * s} ${4 * s} ${-3 * s}`, c: "a", w: 2 }],
  shell: (x, y, s) => [{ d: `M${x - 14 * s} ${y + 10 * s}q${-2 * s} ${-20 * s} ${14 * s} ${-22 * s}q${16 * s} ${2 * s} ${14 * s} ${22 * s}z`, fill: "b" }, { d: `M${x} ${y + 10 * s}V${y - 10 * s}M${x - 8 * s} ${y + 10 * s}l${-2 * s} ${-16 * s}M${x + 8 * s} ${y + 10 * s}l${2 * s} ${-16 * s}`, c: "ink", w: 2 }],
  star: (x, y, s) => [{ d: `M${x} ${y - 12 * s}L${x + 3.5 * s} ${y - 3.5 * s}L${x + 12 * s} ${y}L${x + 3.5 * s} ${y + 3.5 * s}L${x} ${y + 12 * s}L${x - 3.5 * s} ${y + 3.5 * s}L${x - 12 * s} ${y}L${x - 3.5 * s} ${y - 3.5 * s}z`, fill: "c" }],
  starfish: (x, y, s) => [{ d: Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 7 * s : 16 * s, a = (i / 10) * Math.PI * 2 - 1.57; return `${i ? "L" : "M"}${f(x + Math.cos(a) * r)} ${f(y + Math.sin(a) * r)}`; }).join("") + "z", fill: "b" }],
  bucket: (x, y, s) => [{ d: `M${x - 14 * s} ${y - 10 * s}h${28 * s}l${-4 * s} ${22 * s}h${-20 * s}z`, fill: "b" }, { d: `M${x - 12 * s} ${y - 10 * s}q${12 * s} ${-18 * s} ${24 * s} 0`, c: "ink" }],
  dune: (x, y, s) => [{ d: `M${x - 40 * s} ${y}q${20 * s} ${-18 * s} ${40 * s} 0t${40 * s} 0`, c: "a", w: 4 }],
  rainbow: (x, y, s) => ["a", "b", "c"].map((c, i) => ({ d: `M${x - (34 - i * 8) * s} ${y}a${(34 - i * 8) * s} ${(34 - i * 8) * s} 0 0 1 ${(68 - i * 16) * s} 0`, c, w: 5 })),
  heart: (x, y, s) => [{ d: `M${x} ${y + 12 * s}C${x - 22 * s} ${y - 4 * s} ${x - 8 * s} ${y - 20 * s} ${x} ${y - 8 * s}C${x + 8 * s} ${y - 20 * s} ${x + 22 * s} ${y - 4 * s} ${x} ${y + 12 * s}z`, fill: "b" }],
  gear: (x, y, s) => [{ d: Array.from({ length: 16 }, (_, i) => { const r = i % 2 ? 14 * s : 19 * s, a = (i / 16) * Math.PI * 2; return `${i ? "L" : "M"}${f(x + Math.cos(a) * r)} ${f(y + Math.sin(a) * r)}`; }).join("") + "z", fill: "a" }, { d: circle(x, y, 6 * s), c: "ink" }],
  bolt: (x, y, s) => [{ d: Array.from({ length: 6 }, (_, i) => `${i ? "L" : "M"}${f(x + Math.cos(i * 1.047) * 10 * s)} ${f(y + Math.sin(i * 1.047) * 10 * s)}`).join("") + "z", fill: "a" }, { d: circle(x, y, 3.5 * s), c: "ink" }],
  planet: (x, y, s) => [{ d: circle(x, y, 15 * s), fill: "b" }, { d: `M${x - 26 * s} ${y + 6 * s}q${26 * s} ${-14 * s} ${52 * s} ${-12 * s}`, c: "c", w: 4 }],
  rocket: (x, y, s) => [{ d: `M${x} ${y - 24 * s}q${12 * s} ${12 * s} ${8 * s} ${34 * s}h${-16 * s}q${-4 * s} ${-22 * s} ${8 * s} ${-34 * s}z`, fill: "a" }, { d: circle(x, y - 6 * s, 4 * s), c: "ink" }, { d: `M${x - 8 * s} ${y + 4 * s}l${-8 * s} ${10 * s}M${x + 8 * s} ${y + 4 * s}l${8 * s} ${10 * s}M${x} ${y + 12 * s}v${10 * s}`, c: "b" }],
  fish: (x, y, s) => [{ d: `M${x - 16 * s} ${y}q${14 * s} ${-14 * s} ${28 * s} 0q${-14 * s} ${14 * s} ${-28 * s} 0zM${x + 12 * s} ${y}l${10 * s} ${-8 * s}v${16 * s}z`, fill: "b" }],
  anchor: (x, y, s) => [{ d: `M${x} ${y - 16 * s}v${32 * s}M${x - 10 * s} ${y - 6 * s}h${20 * s}M${x - 16 * s} ${y + 6 * s}q${16 * s} ${18 * s} ${32 * s} 0`, c: "ink", w: 4 }, { d: circle(x, y - 19 * s, 3.5 * s), c: "ink" }],
  rock: (x, y, s, r) => [{ d: blob(x, y, 18 * s, 12 * s, r), fill: "a" }],
  ship: (x, y, s) => [{ d: `M${x - 22 * s} ${y + 4 * s}h${44 * s}l${-8 * s} ${12 * s}h${-28 * s}z`, fill: "b" }, { d: `M${x} ${y + 4 * s}V${y - 22 * s}M${x} ${y - 20 * s}l${16 * s} ${14 * s}h${-16 * s}`, c: "ink" }],
};

const THEMES = {
  meadow: { wash: "#cdeea0", ink: "#4a5a2a", a: "#6dbb4a", b: "#ff8fb3", c: "#ffd23f", mix: ["bush", "flower", "tree", "cloud", "tower", "sun"], sky: ["cloud", "sun"], extra: "bush" },
  jungle: { wash: "#ffd4a1", ink: "#5a3a1e", a: "#3f9d4a", b: "#ff7a2f", c: "#ffd23f", mix: ["palm", "lava", "fern", "volcano", "fern", "lava"], extra: "fern" },
  graveyard: { wash: "#c9c2ee", ink: "#2c2a55", a: "#7f86b8", b: "#ff8a1f", c: "#fff3a8", mix: ["stone", "pumpkin", "bat", "deadtree", "stone", "moon"], extra: "stone" },
  clouds: { wash: "#ffd9f0", ink: "#7a4a8a", a: "#b7e4ff", b: "#ff7fb6", c: "#ffe56b", mix: ["cloud", "rainbow", "heart", "star", "cloud", "star"], extra: "cloud" },
  beach: { wash: "#fde3a8", ink: "#8a5a22", a: "#e8c27a", b: "#ff9d6e", c: "#fff2c4", mix: ["dune", "shell", "starfish", "bucket", "palm", "dune"], extra: "dune" },
  pool: { wash: "#b8e4ff", ink: "#1f5f9a", a: "#6cc1ff", b: "#ff6b6b", c: "#ffd23f", mix: ["wave", "duck", "ring", "bubble", "wave", "bubble"], extra: "wave" },
  caribbean: { wash: "#a8dcf0", ink: "#1f4e70", a: "#4aa8d8", b: "#ff9d4a", c: "#f6e27a", mix: ["wave", "rock", "fish", "anchor", "ship", "wave"], extra: "wave" },
  metalx: { wash: "#cfd3ee", ink: "#2d2f5e", a: "#8d92c8", b: "#ff6fb1", c: "#6ee7ff", mix: ["gear", "bolt", "planet", "star", "rocket", "gear"], extra: "bolt" },
};

const segDist = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a.x) * dx + (p[1] - a.y) * dy) / l)); return Math.hypot(p[0] - (a.x + t * dx), p[1] - (a.y + t * dy)); };

export function mapArtHTML(id) {
  const t = terrainById(id), th = THEMES[t.id] ?? THEMES.meadow, rnd = rng(hash(t.id));
  const nodes = Object.values(t.nodes);
  const free = (x, y, r) => x > 28 && x < 972 && y > 28 && y < 572 && nodes.every((n) => Math.hypot(n.x - x, n.y - y) > r + 62) && t.edges.every(([a, b]) => segDist([x, y], t.nodes[a], t.nodes[b]) > r + 22);
  const col = { ink: th.ink, a: th.a, b: th.b, c: th.c };
  let i = 0;
  const out = [];
  // Scribbled colour wash first, as if the page was coloured in with a crayon.
  const hatch = [];
  for (let y = 24; y < 590; y += 17) hatch.push(`M${f(14 + rnd() * 18)} ${f(y + rnd() * 5)}L${f(986 - rnd() * 18)} ${f(y - 8 + rnd() * 8)}`);
  out.push(`<g class="wash">${hatch.map((d, k) => `<path d="${d}" pathLength="1" style="--i:${k * 0.35};stroke:${th.wash}"/>`).join("")}</g>`);
  i = 14;
  const placed = [];
  const target = 46;
  for (let tries = 0; tries < 1400 && placed.length < target; tries++) {
    const x = 30 + rnd() * 940, y = 30 + rnd() * 540, s = 0.8 + rnd() * 0.7, kind = th.mix[Math.floor(rnd() * th.mix.length)];
    if (!free(x, y, 20 * s) || placed.some((p) => Math.hypot(p[0] - x, p[1] - y) < 52 * Math.max(s, p[2]))) continue;
    placed.push([x, y, s]);
    const pieces = M[kind](f(x), f(y), s, rnd);
    out.push(`<g class="m ${kind}" style="transform-origin:${f(x)}px ${f(y)}px">${pieces.map((p) => {
      const stroke = col[p.c ?? "ink"], fill = p.fill ? col[p.fill] : "none";
      return `<path class="${p.fill ? "fl" : "ln"} ${p.cls ?? ""}" d="${p.d}" pathLength="1" style="--i:${(i++ * 0.55).toFixed(2)};stroke:${stroke};fill:${fill};stroke-width:${p.w ?? 3}"/>`;
    }).join("")}</g>`);
  }
  return `<svg class="mapart-svg" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true">${out.join("")}</svg>`;
}

export const mapTint = (id) => (THEMES[id] ?? THEMES.meadow).wash;

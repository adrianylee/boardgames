// Turns a hand-read map (nodes, paths and medal markers in photo pixels) into a Terrain entry.
// Usage: node tools/trace.mjs tools/specs/<id>.json   (prints the terrain literal and a face report)
// Medal markers are assigned to the closed zone ("region") that contains them, so star placement follows the photo.
import { readFileSync } from "node:fs";

const spec = JSON.parse(readFileSync(process.argv[2], "utf8"));
const [l, t, r, b] = spec.bounds, w = r - l, h = b - t;
const toBoard = ([px, py]) => (spec.rot === "cw" ? [((b - py) / h) * 1000, ((px - l) / w) * 600] : [((py - t) / h) * 1000, ((r - px) / w) * 600]);
const round = (n) => Math.round(n);

const nodes = {};
for (const [id, n] of Object.entries(spec.nodes)) {
  const [x, y] = toBoard(n);
  nodes[id] = { x: round(x), y: round(y), kind: n[2], ...(n[3] ? { side: n[3] } : {}), ...(n[4] ? { allow: n[4] } : {}) };
}
const stars = spec.stars.map((s) => ({ at: toBoard(s), n: s[2] ?? 1 }));

const adj = Object.fromEntries(Object.keys(nodes).map((k) => [k, []]));
for (const [a, c] of spec.edges) { adj[a].push(c); adj[c].push(a); }
const ang = (a, c) => Math.atan2(nodes[c].y - nodes[a].y, nodes[c].x - nodes[a].x);
for (const k in adj) adj[k].sort((p, q) => ang(k, p) - ang(k, q));

const cross = (p, q, r2, s2) => { const d = (a, c, e) => (c.x - a.x) * (e.y - a.y) - (c.y - a.y) * (e.x - a.x); const [a, c, e, f] = [nodes[p], nodes[q], nodes[r2], nodes[s2]]; return d(a, c, e) * d(a, c, f) < 0 && d(e, f, a) * d(e, f, c) < 0; };
spec.edges.forEach(([a, c], i) => spec.edges.slice(i + 1).forEach(([e, f]) => { if (new Set([a, c, e, f]).size === 4 && cross(a, c, e, f)) console.error(`EDGES CROSS: ${a}-${c} x ${e}-${f}`); }));

const seen = new Set(), faces = [];
for (const [a, c] of spec.edges.flatMap(([p, q]) => [[p, q], [q, p]])) {
  if (seen.has(a + ">" + c)) continue;
  const ring = [];
  let u = a, v = c;
  while (!seen.has(u + ">" + v)) {
    seen.add(u + ">" + v); ring.push(u);
    const ns = adj[v], i = ns.indexOf(u);
    const w2 = ns[(i + ns.length - 1) % ns.length];
    u = v; v = w2;
  }
  faces.push(ring);
}
const area = (ring) => ring.reduce((s, k, i) => { const p = nodes[k], q = nodes[ring[(i + 1) % ring.length]]; return s + (p.x * q.y - q.x * p.y); }, 0) / 2;
const inside = (ring, [x, y]) => { let c = false; ring.forEach((k, i) => { const p = nodes[k], q = nodes[ring[(i + 1) % ring.length]]; if ((p.y > y) !== (q.y > y) && x < ((q.x - p.x) * (y - p.y)) / (q.y - p.y) + p.x) c = !c; }); return c; };
const sign = Math.sign(faces.map(area).sort((x, y) => Math.abs(y) - Math.abs(x))[0]) * -1;
const real = faces.filter((f) => Math.sign(area(f)) === sign && f.length >= 3);

const regions = real.map((ring) => ({ ring, medals: 0 }));
const lost = [];
for (const s of stars) {
  const hit = regions.filter((rg) => inside(rg.ring, s.at)).sort((p, q) => Math.abs(area(p.ring)) - Math.abs(area(q.ring)))[0];
  if (hit) hit.medals += s.n; else lost.push(s);
}
const kept = regions.filter((rg) => rg.medals > 0);
const total = kept.reduce((s, rg) => s + rg.medals, 0);
console.error(`faces ${real.length}, with medals ${kept.length}, total medals ${total}, markers outside any face ${lost.length}`);
for (const rg of regions) console.error(`${rg.medals}★ ${rg.ring.join(" ")}`);
for (const s of lost) console.error("unplaced", s.at.map(round));

const lit = (o) => JSON.stringify(o).replace(/"([a-zA-Z0-9_]+)":/g, "$1: ").replace(/,/g, ", ");
console.log(`nodes: {\n${Object.entries(nodes).map(([k, n]) => `  ${k}: ${lit(n)},`).join("\n")}\n},`);
console.log(`edges: ${JSON.stringify(spec.edges).replace(/","/g, '", "')},`);
console.log(`regions: [\n${kept.map((rg) => `  { ring: ${JSON.stringify(rg.ring).replace(/","/g, '", "')}, medals: ${rg.medals} },`).join("\n")}\n],`);

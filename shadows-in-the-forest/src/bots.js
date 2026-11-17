// Shadowling bots: fill the empty seats so there are always enough Shadowlings.
// A bot sneaks through the dark toward a goal (a frozen friend to thaw, else the gathering spot),
// and hugs whatever shades it when the light creeps close.
import { SH_R, EXTENT, lampSpeed, castLight, shaded, walkable, bodyLit, blocks, nearestOnSpine } from "../public/shared/map.js";
import { shove } from "./engine.js";

const CELL = 0.5;
const PATH_PAD = SH_R + 0.3;     // darkness margin a planned path keeps
const EDGE_PAD = SH_R + 0.15;    // closer to the light than this and the bot retreats
const TRUST = 2;                 // only shade cast from at least half way out is slow enough to walk in
const RING = Array.from({ length: 12 }, (_, k) => [Math.cos((k * Math.PI) / 6), Math.sin((k * Math.PI) / 6)]);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Per-room scratch memory. Never persisted: it is rebuilt from the room state when missing.
const brains = new WeakMap();
function brainFor(s) {
  let B = brains.get(s);
  if (!B || B.map !== s.map) {
    const x0 = -Math.ceil(EXTENT.x), z0 = -Math.ceil(EXTENT.z), w = Math.round((-2 * x0) / CELL) + 1, h = Math.round((-2 * z0) / CELL) + 1;
    const open = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) open[j * w + i] = walkable(s.map, x0 + i * CELL, z0 + j * CELL, SH_R + 0.08) ? 1 : 0;
    B = { map: s.map, x0, z0, w, h, open, dark: new Uint8Array(w * h), light: null, lightT: -1, mem: new Map(), rally: null };
    brains.set(s, B);
  }
  if (!B.light || s.t - B.lightT >= 0.2 || s.t < B.lightT) { B.light = castLight(s.map, s.lamp, 360, true); B.lightT = s.t; B.dark.fill(0); }
  return B;
}
const safeSpot = (B, x, z, pad) => shaded(B.light, x, z, TRUST) && RING.every(([dx, dz]) => shaded(B.light, x + dx * pad, z + dz * pad, TRUST));
function cellDark(B, k) {
  let v = B.dark[k];
  if (!v) { const i = k % B.w, j = (k - i) / B.w; v = B.dark[k] = B.open[k] && safeSpot(B, B.x0 + i * CELL, B.z0 + j * CELL, PATH_PAD) ? 1 : 2; }
  return v === 1;
}

// A* over dark cells. Returns waypoints to the goal, or to the dark cell nearest it when the
// way is lit, so the bot creeps as close as it safely can and waits there.
function plan(B, from, to) {
  const { w, h, x0, z0 } = B, cell = (v, o, n) => Math.max(0, Math.min(n - 1, Math.round((v - o) / CELL)));
  const si = cell(from.x, x0, w), sj = cell(from.z, z0, h), ti = cell(to.x, x0, w), tj = cell(to.z, z0, h), start = sj * w + si;
  const g = new Map([[start, 0]]), came = new Map(), heap = [[0, start]], hOf = (k) => Math.hypot((k % w) - ti, Math.floor(k / w) - tj);
  let best = start, bestH = hOf(start), guard = 0;
  const push = (item) => { heap.push(item); for (let c = heap.length - 1; c > 0;) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) { heap[0] = last; for (let p = 0; ;) { let c = 2 * p + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; p = c; } }
    return top;
  };
  while (heap.length && guard++ < 6000) {
    const [f, k] = pop(), gk = g.get(k);
    if (f > gk + hOf(k) + 1e-9) continue;
    const hk = hOf(k);
    if (hk < bestH) { bestH = hk; best = k; }
    if (hk === 0) break;
    const i = k % w, j = (k - i) / w;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue;
      const nk = nj * w + ni;
      if (!cellDark(B, nk) || (di && dj && (!cellDark(B, j * w + ni) || !cellDark(B, nj * w + i)))) continue;
      const ng = gk + (di && dj ? 1.4142 : 1);
      if (ng < (g.get(nk) ?? Infinity)) { g.set(nk, ng); came.set(nk, k); push([ng + hOf(nk), nk]); }
    }
  }
  const path = [];
  for (let k = best; k !== start; k = came.get(k)) path.unshift({ x: x0 + (k % w) * CELL, z: z0 + Math.floor(k / w) * CELL });
  if (best === tj * w + ti) path.push({ x: to.x, z: to.z });
  return path;
}

// The deep-shadow spot right behind an obstacle, as seen from the lantern.
function behind(o, L, from) {
  const [cx, cz] = from ? nearestOnSpine(o, from.x, from.z) : [o.x, o.z], d = Math.hypot(cx - L.x, cz - L.z) || 1, k = o.r + SH_R + 0.12;
  return { x: cx + ((cx - L.x) / d) * k, z: cz + ((cz - L.z) / d) * k };
}
function shadeOf(s, b) {
  let best = null, bd = Infinity;
  for (const o of s.map.obstacles) if (blocks(o, s.lamp.x, s.lamp.z, b.x, b.z)) { const [cx, cz] = nearestOnSpine(o, b.x, b.z), d = Math.hypot(cx - b.x, cz - b.z); if (d < bd) { bd = d; best = o; } }
  return best;
}

// With no human Shadowling to follow, the bots agree on one big tree away from the lantern.
function rallyTree(s, B) {
  const L = s.lamp, r = B.rally;
  if (r && s.t < r.until && s.t >= r.at && Math.hypot(r.o.x - L.x, r.o.z - L.z) > 7) return r.o;
  let best = null, bs = Infinity;
  for (const o of s.map.obstacles) {
    if (o.type !== "L" && o.type !== "M") continue;
    const dl = Math.hypot(o.x - L.x, o.z - L.z);
    const score = s.sh.reduce((sum, x) => sum + gap(x, o), 0) + (dl < 12 ? (12 - dl) * 8 : 0);
    if (score < bs) { bs = score; best = o; }
  }
  B.rally = { o: best, at: s.t, until: s.t + 8 };
  return best;
}

function goalFor(s, B, b, bots) {
  const L = s.lamp, map = s.map, R = s.rules, frozen = s.sh.filter((x) => x.frozen);
  // Each frozen friend is claimed by the nearest bot.
  const mine = frozen.filter((f) => bots.reduce((a, c) => (gap(c, f) < gap(a, f) ? c : a), b) === b).sort((p, q) => gap(p, b) - gap(q, b))[0];
  if (mine) {
    const lit = bodyLit(map, L, mine.x, mine.z, SH_R + 0.2);
    let spot = null, sd = Infinity;
    for (const [dx, dz] of RING) {
      const p = { x: mine.x + dx * 0.85, z: mine.z + dz * 0.85 };
      if (!walkable(map, p.x, p.z) || !safeSpot(B, p.x, p.z, EDGE_PAD)) continue;
      // A lit friend cannot be thawed where it stands: pick a spot to shove it into the dark from.
      if (lit && bodyLit(map, L, mine.x - dx * R.shove, mine.z - dz * R.shove, SH_R + 0.2)) continue;
      const d = gap(p, b);
      if (d < sd) { sd = d; spot = p; }
    }
    if (spot) return { ...spot, arrive: 0.25, leave: 0.6, shove: lit ? mine : null };
    let wait = null, wd = Infinity;
    for (const o of map.obstacles) { const p = behind(o, L), d = gap(p, mine); if (d < wd && walkable(map, p.x, p.z) && safeSpot(B, p.x, p.z, EDGE_PAD)) { wd = d; wait = p; } }
    if (wait) return { ...wait, arrive: 0.3, leave: 0.9 };
  }
  const leader = s.sh.find((x) => !x.frozen && x !== b && !bots.includes(x));
  if (leader) return { x: leader.x, z: leader.z, arrive: 0.7, leave: 1.5 };
  const p = behind(rallyTree(s, B), L);
  return { ...p, arrive: 0.3, leave: 0.8 };
}

function think(s, B, b, bots) {
  const L = s.lamp, map = s.map;
  let m = B.mem.get(b.id);
  if (!m) B.mem.set(b.id, (m = { path: [], k: 0, planAt: 0, holding: false }));
  const stop = () => { b.ix = 0; b.iz = 0; };
  const head = (p) => { const d = gap(p, b); if (d < 0.05) return stop(); b.ix = (p.x - b.x) / d; b.iz = (p.z - b.z) / d; };

  // Where the lantern will be in a moment, judged from how it is walking now.
  const soon = { reach: L.reach, x: L.x + L.ix * lampSpeed(s.rules) * 0.45, z: L.z + L.iz * lampSpeed(s.rules) * 0.45 };
  const exposed = (p, pad) => bodyLit(map, L, p.x, p.z, pad) || bodyLit(map, soon, p.x, p.z, pad);
  if (exposed(b, EDGE_PAD)) {
    let nook = null, nd = Infinity;
    for (const o of map.obstacles) {
      const p = behind(o, soon, b), d = gap(p, b);
      if (d < nd && d < 5 && !exposed(p, SH_R + 0.05)) { nd = d; nook = p; }
    }
    const o = nook ? null : shadeOf(s, b);
    m.planAt = 0; m.holding = false;
    return nook ? head(nook) : o ? head(behind(o, soon, b)) : stop();
  }
  const goal = goalFor(s, B, b, bots), d = gap(goal, b);
  if (goal.shove && gap(goal.shove, b) <= s.rules.touch * 0.95 && s.t >= b.cd && d < 0.4) { try { shove(s, b); } catch {} }
  if (d < goal.arrive || (m.holding && d < goal.leave)) { m.holding = true; return stop(); }
  m.holding = false;
  if (s.t >= m.planAt || s.t < m.planAt - 1) { m.path = plan(B, b, goal); m.k = 0; m.planAt = s.t + 0.3 + (b.id % 3) * 0.05; }
  while (m.k < m.path.length - 1 && gap(m.path[m.k], b) < 0.4) m.k++;
  const wp = d < 1.2 ? goal : m.path[m.k];
  if (!wp || gap(wp, b) < 0.1) return stop();
  const wd = gap(wp, b), probe = { x: b.x + ((wp.x - b.x) / wd) * 0.35, z: b.z + ((wp.z - b.z) / wd) * 0.35 };
  if (exposed(probe, SH_R + 0.1)) return stop();
  head(wp);
}

export function thinkBots(s, bots) {
  if (!bots.length) return;
  const B = brainFor(s);
  for (const b of bots) think(s, B, b, bots);
}

// Bots: fill the empty seats, and play for anyone who is offline.
// A Shadowling bot sneaks through the dark toward a goal and hugs whatever shades it when the light
// creeps close. In team mode the goal is a frozen friend to thaw, else the gathering spot; in solo
// mode it is the shade farthest from the light, and it shoves rivals into the light when it can.
// The lantern bot (./lampbot.js) sweeps the forest on a patrol.
import { SH_R, EXTENT, castLight, shaded, walkable, bodyLit, blocks, nearestOnSpine } from "../public/shared/map.js";
import { shove, punch, boost, boostReady } from "./engine.js";
import { makeLampBot } from "./lampbot.js";

const CELL = 0.5;
const PATH_PAD = SH_R + 0.3;     // darkness margin a planned path keeps
const EDGE_PAD = SH_R + 0.15;    // closer to the light than this and the bot retreats
const TRUST = 2;                 // only shade cast from at least half way out is slow enough to walk in
// How sharply a Shadowling bot plays. Hard is the full bot. Normal looks less far ahead at where
// the light is going, keeps a thinner margin from it, replans less often, shoves half as often and
// never lures the lantern away. In team bot games normal Shadowlings win 39%, hard ones 55%.
const SKILL = {
  hard: { every: 0, look: 0.45, pad: EDGE_PAD, replan: 0.3, shove: 1, lure: true },
  normal: { every: 0, look: 0.25, pad: SH_R + 0.08, replan: 0.6, shove: 0.5, lure: false },
};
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
    let seed = s.map.seed >>> 0;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    B = { map: s.map, x0, z0, w, h, open, dark: new Uint8Array(w * h), light: null, lightT: -1, mem: new Map(), rally: null, hide: new Map(), lampSteer: makeLampBot(rnd) };
    brains.set(s, B);
  }
  if (!B.light || s.t - B.lightT >= 0.2 || s.t < B.lightT) { B.light = castLight(s.map, s.lamp, 180, true); B.lightT = s.t; B.dark.fill(0); }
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

// Solo: the safe shade farthest from the light, away from rivals who could shove, kept for a while.
function hideGoal(s, B, b) {
  const L = s.lamp, held = B.hide.get(b.id);
  if (held && s.t < held.until && safeSpot(B, held.x, held.z, EDGE_PAD)) return held;
  let best = null, score = -Infinity;
  for (const o of s.map.obstacles) {
    const p = behind(o, L);
    if (!walkable(s.map, p.x, p.z) || !safeSpot(B, p.x, p.z, EDGE_PAD)) continue;
    const rivals = s.sh.filter((x) => x !== b && x.id !== s.lampBy && gap(x, p) < 3).length;
    const v = gap(p, L) - 0.6 * gap(p, b) - 6 * rivals;
    if (v > score) { score = v; best = p; }
  }
  const goal = { ...(best ?? b), arrive: 0.3, leave: 0.9, until: s.t + 5 };
  B.hide.set(b.id, goal);
  return goal;
}

function goalFor(s, B, b, bots) {
  if (s.mode === "solo") return hideGoal(s, B, b);
  const L = s.lamp, map = s.map, frozen = s.sh.filter((x) => x.frozen);
  // Each frozen friend is claimed by the nearest bot.
  const mine = frozen.filter((f) => bots.reduce((a, c) => (gap(c, f) < gap(a, f) ? c : a), b) === b).sort((p, q) => gap(p, b) - gap(q, b))[0];
  if (mine) {
    const lit = bodyLit(map, L, mine.x, mine.z, SH_R + 0.2);
    let spot = null, sd = Infinity;
    for (const [dx, dz] of RING) {
      const p = { x: mine.x + dx * 0.85, z: mine.z + dz * 0.85 };
      if (lit || !walkable(map, p.x, p.z) || !safeSpot(B, p.x, p.z, EDGE_PAD)) continue;
      const d = gap(p, b);
      if (d < sd) { sd = d; spot = p; }
    }
    if (spot) return { ...spot, arrive: 0.25, leave: 0.6 };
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
  if (!m) B.mem.set(b.id, (m = { path: [], k: 0, planAt: 0, holding: false, pace: null, paceUntil: 0, next: 0, lureAt: 0, seed: (s.map.seed ^ (b.id * 2654435761)) >>> 0 }));
  const skill = SKILL[b.bot?.level] ?? SKILL.normal;
  if (skill.every) { if (s.t < m.next && s.t >= m.next - 1) return; m.next = s.t + skill.every; }
  const stop = () => { b.ix = 0; b.iz = 0; };
  const head = (p) => { const d = gap(p, b); if (d < 0.05) return stop(); b.ix = (p.x - b.x) / d; b.iz = (p.z - b.z) / d; };
  // In team mode a bot holds still whenever it waits: at a frozen friend (a thaw needs unbroken
  // touch), at the meeting spot, or in shade while the way ahead is lit. Solo bots pace instead,
  // between safe dark spots around where they wait.
  const rnd = () => ((m.seed = (Math.imul(m.seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const pace = (anchor = b) => {
    if (arrived || s.mode !== "solo") return stop();
    if (!m.pace || gap(m.pace, b) < 0.15 || s.t > m.paceUntil || !safeSpot(B, m.pace.x, m.pace.z, EDGE_PAD)) {
      m.pace = null;
      for (let k = 0; k < 10 && !m.pace; k++) {
        const a = rnd() * Math.PI * 2, r = 0.5 + rnd() * 1.1, p = { x: anchor.x + Math.cos(a) * r, z: anchor.z + Math.sin(a) * r };
        if (walkable(map, p.x, p.z) && safeSpot(B, p.x, p.z, EDGE_PAD) && safeSpot(B, (p.x + b.x) / 2, (p.z + b.z) / 2, EDGE_PAD) && !exposed(p, SH_R + 0.1)) m.pace = p;
      }
      m.paceUntil = s.t + 1.6;
    }
    return m.pace ? head(m.pace) : stop();
  };

  // Where the lantern will be in a moment, judged from how it is walking now.
  const ahead = (L.speed ?? 0) * skill.look, soon = { reach: L.reach, x: L.x + L.ix * ahead, z: L.z + L.iz * ahead };
  const exposed = (p, pad) => bodyLit(map, L, p.x, p.z, pad) || bodyLit(map, soon, p.x, p.z, pad);
  const arrived = B.arrived;
  if (exposed(b, skill.pad)) {
    let nook = null, nd = Infinity;
    for (const o of map.obstacles) {
      const p = behind(o, soon, b), d = gap(p, b);
      if (d < nd && d < 5 && !exposed(p, SH_R + 0.05)) { nd = d; nook = p; }
    }
    const o = nook ? null : shadeOf(s, b);
    m.planAt = 0; m.holding = false;
    nook ? head(nook) : o ? head(behind(o, soon, b)) : pace();
    if ((b.ix || b.iz) && boostReady(s, b)) boost(s, b);
    return;
  }
  if (s.mode !== "solo" && skill.lure && s.t >= b.cd && s.t >= m.lureAt) {
    // Lure: thump an obstacle far from the lantern while it closes in on a teammate.
    m.lureAt = s.t + 4;
    if (gap(b, L) > 14 && s.sh.some((x) => x !== b && !x.frozen && gap(x, L) < 10)) { try { punch(s, b); } catch {} }
  }
  if (s.mode === "solo" && s.t >= b.cd && rnd() < skill.shove) {
    for (const o of s.sh) {
      if (o === b || o.id === s.lampBy || o.frozen || s.t < o.safe) continue;
      const od = gap(o, b);
      if (od > s.rules.touch || od < 1e-6) continue;
      const land = { x: o.x + ((o.x - b.x) / od) * s.rules.shove, z: o.z + ((o.z - b.z) / od) * s.rules.shove };
      if (walkable(map, land.x, land.z) && bodyLit(map, L, land.x, land.z)) { try { shove(s, b); } catch {} break; }
    }
  }
  const goal = goalFor(s, B, b, bots), d = gap(goal, b);
  if (d < goal.arrive || (m.holding && d < goal.leave)) { m.holding = true; return pace(goal); }
  m.holding = false;
  // One path plan per tick at most, so the room's tick never stalls on all the bots at once.
  if (!B.planned && (s.t >= m.planAt || s.t < m.planAt - 1)) { B.planned = true; m.path = plan(B, b, goal); m.k = 0; m.planAt = s.t + skill.replan; }
  while (m.k < m.path.length - 1 && gap(m.path[m.k], b) < 0.4) m.k++;
  const wp = d < 1.2 ? goal : m.path[m.k];
  if (!wp || gap(wp, b) < 0.1) return pace();
  const wd = gap(wp, b), probe = { x: b.x + ((wp.x - b.x) / wd) * 0.35, z: b.z + ((wp.z - b.z) / wd) * 0.35 };
  if (exposed(probe, SH_R + 0.1)) return pace();
  head(wp);
}

export const prepareBots = (s) => void brainFor(s);
export function steerLamp(s, dt, level = "normal") {
  const B = brainFor(s), pings = (s.pings ?? []).map((p) => s.map.obstacles[p.id]).filter(Boolean);
  const dir = B.lampSteer(s.map, s.lamp, s.mode === "solo" ? [] : s.sh.filter((x) => x.frozen), s.t, dt, { level, pings });
  s.lamp.ix = dir.x; s.lamp.iz = dir.z;
  if (boostReady(s, "lamp")) boost(s, "lamp");
}
export function thinkBots(s, bots) {
  if (!bots.length) return;
  const B = brainFor(s);
  B.planned = false;
  let spread = 0;
  for (const a of s.sh) for (const c of s.sh) spread = Math.max(spread, gap(a, c));
  B.arrived = s.mode !== "solo" && s.sh.every((x) => !x.frozen) && spread <= s.rules.gather + 3.5;
  for (const b of bots) think(s, B, b, bots);
}

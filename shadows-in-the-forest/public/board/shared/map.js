// Shadows in the Forest: the board, its stone paths, the hiding places and the light geometry.
// Shared by the rules engine (server) and the 3D client so both agree on what the lantern lights.
// Every hiding place is taller than a Shadowling, and the lantern sits lower than both, so a
// top-down test is exact: a point is dark when the line to the lantern crosses a hiding place.

export const SH_R = 0.34;        // Shadowling body radius
export const SH_H = 1.1;         // Shadowling height
export const LIGHT_Y = 0.65;     // lantern bulb height
export const TOUCH = 1.3;        // reach for a punch or an unfreezing touch
export const ZONE = 1.4;         // how far outside a hiding place still counts as "under" it
export const PUNCH = 2.3;        // knockback distance

// ---------- board outline ----------
export const BOARD = (() => {
  const pts = [], n = 120;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, R = 13.4 * (1 + 0.06 * Math.sin(3 * a + 0.5) + 0.04 * Math.cos(5 * a + 1.2));
    pts.push([Math.cos(a) * R * 1.42, Math.sin(a) * R]);
  }
  return pts;
})();
function edgeDist(x, z) {
  let best = Infinity;
  for (let i = 0; i < BOARD.length; i++) {
    const [ax, az] = BOARD[i], [bx, bz] = BOARD[(i + 1) % BOARD.length];
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(ax + t * dx - x, az + t * dz - z));
  }
  return best;
}
export function inBoard(x, z, margin = 0) {
  let inside = false;
  for (let i = 0, j = BOARD.length - 1; i < BOARD.length; j = i++) {
    const [xi, zi] = BOARD[i], [xj, zj] = BOARD[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside && (margin <= 0 || edgeDist(x, z) >= margin);
}

// ---------- stone paths: outer loop, inner loop, four spokes (8 junctions) ----------
const outerP = (a) => [13.6 * Math.cos(a) + 1.1 * Math.sin(2 * a), 8.7 * Math.sin(a) + 0.7 * Math.cos(3 * a)];
const innerP = (a) => [6.6 * Math.cos(a) + 0.6 * Math.sin(2 * a), 3.8 * Math.sin(a) + 0.4 * Math.cos(3 * a)];
function loopStones(f, spacing) {
  const dense = [], N = 3000;
  for (let i = 0; i <= N; i++) dense.push(f((i / N) * Math.PI * 2));
  const acc = [0];
  for (let i = 1; i < dense.length; i++) acc.push(acc[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const L = acc.at(-1), count = Math.round(L / spacing), out = [];
  let j = 0;
  for (let k = 0; k < count; k++) { const target = (k * L) / count; while (acc[j + 1] < target) j++; out.push(dense[j]); }
  return out;
}
export const STONES = [];
export const NEXT = [];
const addStone = (x, z, kind = "stone") => { STONES.push({ id: STONES.length, x: +x.toFixed(3), z: +z.toFixed(3), kind }); NEXT.push([]); return STONES.length - 1; };
const link = (a, b) => { if (!NEXT[a].includes(b)) NEXT[a].push(b); if (!NEXT[b].includes(a)) NEXT[b].push(a); };
const outer = loopStones(outerP, 1.15).map(([x, z]) => addStone(x, z));
const inner = loopStones(innerP, 1.15).map(([x, z]) => addStone(x, z));
outer.forEach((s, i) => link(s, outer[(i + 1) % outer.length]));
inner.forEach((s, i) => link(s, inner[(i + 1) % inner.length]));
const nearest = (ids, x, z) => ids.reduce((b, id) => (Math.hypot(STONES[id].x - x, STONES[id].z - z) < Math.hypot(STONES[b].x - x, STONES[b].z - z) ? id : b), ids[0]);
export const SPOKES = [];
for (const a of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
  const i0 = nearest(inner, ...innerP(a)), o0 = nearest(outer, ...outerP(a)), A = STONES[i0], B = STONES[o0];
  const d = Math.hypot(B.x - A.x, B.z - A.z), k = Math.max(1, Math.round(d / 1.15) - 1), chain = [i0];
  for (let s = 1; s <= k; s++) chain.push(addStone(A.x + ((B.x - A.x) * s) / (k + 1), A.z + ((B.z - A.z) * s) / (k + 1)));
  chain.push(o0);
  for (let s = 0; s + 1 < chain.length; s++) link(chain[s], chain[s + 1]);
  SPOKES.push(chain);
}
export const JUNCTIONS = STONES.filter((s) => NEXT[s.id].length > 2).map((s) => s.id);
// 16 moss stones (the only places the lantern may turn back): 8 outer, 4 inner, one mid-spoke each.
{
  const pick = (ring, count, offset) => { for (let k = 0; k < count; k++) { let i = Math.round(((k + offset) * ring.length) / count) % ring.length; while (JUNCTIONS.includes(ring[i])) i = (i + 1) % ring.length; STONES[ring[i]].kind = "moss"; } };
  pick(outer, 8, 0.25); pick(inner, 4, 0.5);
  for (const ch of SPOKES) STONES[ch[Math.floor(ch.length / 2)]].kind = "moss";
  for (const a of [(3 * Math.PI) / 4, (7 * Math.PI) / 4]) { let id = nearest(outer, ...outerP(a)); while (STONES[id].kind !== "stone" || JUNCTIONS.includes(id)) id = outer[(outer.indexOf(id) + 1) % outer.length]; STONES[id].kind = "red"; }
}
export const RED = STONES.filter((s) => s.kind === "red").map((s) => s.id);
export const MOSS = STONES.filter((s) => s.kind === "moss").map((s) => s.id);

// ---------- hiding places: spread out, never touching the path ----------
const TYPES = [["L", 1.45, 4.4], ["L", 1.45, 4.4], ["L", 1.45, 4.4], ["L", 1.45, 4.4], ["L", 1.45, 4.4],
  ["M", 1.15, 3.3], ["M", 1.15, 3.3], ["M", 1.15, 3.3], ["M", 1.15, 3.3], ["M", 1.15, 3.3],
  ["R", 1.1, 1.9], ["R", 1.1, 1.9], ["R", 1.1, 1.9], ["S", 0.9, 2.3], ["S", 0.9, 2.3], ["T", 0.75, 1.45]];
export const HIDE_NAMES = { L: "large tree", M: "medium tree", S: "small tree", R: "rock formation", T: "tree stump" };
export const HIDERS = (() => {
  const out = [], stoneGap = (x, z) => Math.min(...STONES.map((s) => Math.hypot(s.x - x, s.z - z)));
  const cand = [];
  for (let x = -19.5; x <= 19.5; x += 0.5) for (let z = -13.5; z <= 13.5; z += 0.5) if (inBoard(x, z, 0)) cand.push([x, z, stoneGap(x, z), edgeDist(x, z)]);
  for (const [type, r, h] of TYPES) {
    let best = null, bestScore = -Infinity;
    for (const [x, z, sg, eg] of cand) {
      if (sg < r + 0.9 || eg < r + 1.3) continue;
      const near = out.length ? Math.min(...out.map((o) => Math.hypot(o.x - x, o.z - z) - o.r - r)) : sg;
      if (out.length && near < 2.2) continue;
      if (near > bestScore + 1e-9) { bestScore = near; best = [x, z]; }
    }
    if (!best) throw Error("map: no room for hiding place " + out.length);
    out.push({ id: out.length, type, x: best[0], z: best[1], r, h });
  }
  return out;
})();

// ---------- light ----------
export function segHitsCircle(ax, az, bx, bz, cx, cz, r) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
  const t = L2 ? Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / L2)) : 0;
  const px = ax + t * dx - cx, pz = az + t * dz - cz;
  return px * px + pz * pz < r * r;
}
export const lanternAt = (stoneId) => STONES[stoneId];
export function pointLit(L, x, z) { for (const h of HIDERS) if (segHitsCircle(L.x, L.z, x, z, h.x, h.z, h.r)) return false; return true; }
const SAMPLES = [[0, 0], ...Array.from({ length: 6 }, (_, k) => [Math.cos((k * Math.PI) / 3) * SH_R, Math.sin((k * Math.PI) / 3) * SH_R])];
// "If any part of the Shadowling is touched by the light, it is frozen."
export const bodyLit = (L, x, z) => SAMPLES.some(([dx, dz]) => pointLit(L, x + dx, z + dz));

// ---------- movement ----------
export function walkable(x, z) {
  if (!inBoard(x, z, SH_R + 0.2)) return false;
  for (const h of HIDERS) if (Math.hypot(h.x - x, h.z - z) < h.r + SH_R) return false;
  return true;
}
export const darkOk = (L, x, z) => walkable(x, z) && !bodyLit(L, x, z);
export function segDark(L, a, b) {
  const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / 0.12));
  for (let i = 1; i <= n; i++) { const t = i / n; if (!darkOk(L, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false; }
  return true;
}
// Shadowlings move only through the shadows: A* over dark cells, then string-pulled.
export function darkPath(L, from, to) {
  if (!darkOk(L, to.x, to.z)) return null;
  if (segDark(L, from, to)) return [from, to];
  const C = 0.4, key = (i, j) => (i + 200) * 1000 + (j + 200), gi = (v) => Math.round(v / C);
  const si = gi(from.x), sj = gi(from.z), ti = gi(to.x), tj = gi(to.z);
  const okCache = new Map(), ok = (i, j) => { const k = key(i, j); if (!okCache.has(k)) okCache.set(k, (i === si && j === sj) || darkOk(L, i * C, j * C)); return okCache.get(k); };
  if (!ok(ti, tj)) return null;
  const open = [[0, si, sj]], g = new Map([[key(si, sj), 0]]), came = new Map(), h = (i, j) => Math.hypot(i - ti, j - tj);
  let found = false, guard = 0;
  while (open.length && guard++ < 40000) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k;
    const [, i, j] = open.splice(bi, 1)[0];
    if (i === ti && j === tj) { found = true; break; }
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue; const ni = i + di, nj = j + dj;
      if (!ok(ni, nj) || (di && dj && (!ok(i + di, j) || !ok(i, j + dj)))) continue;
      const ng = g.get(key(i, j)) + (di && dj ? 1.4142 : 1), nk = key(ni, nj);
      if (ng < (g.get(nk) ?? Infinity)) { g.set(nk, ng); came.set(nk, [i, j]); open.push([ng + h(ni, nj), ni, nj]); }
    }
  }
  if (!found) return null;
  const cells = [[ti, tj]];
  while (true) { const c = came.get(key(...cells[0])); if (!c) break; cells.unshift(c); }
  const pts = [from, ...cells.slice(1, -1).map(([i, j]) => ({ x: i * C, z: j * C })), to];
  const out = [pts[0]];
  let k = 0;
  while (k < pts.length - 1) { let far = pts.length - 1; while (far > k + 1 && !segDark(L, pts[k], pts[far])) far--; out.push(pts[far]); k = far; }
  return out.map((p) => ({ x: +p.x.toFixed(3), z: +p.z.toFixed(3) }));
}
// A punch shoves the target; it slides until something stops it, and freezes if it slides into the light.
export function knockback(L, from, dx, dz, dist = PUNCH) {
  let x = from.x, z = from.z;
  for (let d = 0; d < dist; d += 0.08) {
    const nx = x + dx * 0.08, nz = z + dz * 0.08;
    if (!walkable(nx, nz)) return { x, z, frozen: false, bonk: true };
    x = nx; z = nz;
    if (bodyLit(L, x, z)) return { x: +x.toFixed(3), z: +z.toFixed(3), frozen: true };
  }
  return { x: +x.toFixed(3), z: +z.toFixed(3), frozen: false };
}
export function hiderUnder(x, z) {
  let best = null, bd = Infinity;
  for (const h of HIDERS) { const d = Math.hypot(h.x - x, h.z - z) - h.r; if (d <= ZONE && d < bd) { bd = d; best = h.id; } }
  return best;
}

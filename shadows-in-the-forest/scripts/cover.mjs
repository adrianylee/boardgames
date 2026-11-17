// Fairness check for a forest density: with the lantern parked at its start, can the Shadowlings
// still reach each other through the dark? Prints, per obstacle count, how often every start spot
// shares one dark region and how much of the board is dark.
//   node scripts/cover.mjs [maps] [counts]       e.g. node scripts/cover.mjs 20 48,60,72
import { makeMap, walkable, bodyLit, EXTENT } from "../public/shared/map.js";

export function darkReach(map, L = { x: 0, z: 0, reach: 1e9 }, C = 0.4) {
  const w = Math.ceil((2 * EXTENT.x) / C) + 1, h = Math.ceil((2 * EXTENT.z) / C) + 1, at = (i, j) => [-EXTENT.x + i * C, -EXTENT.z + j * C];
  const dark = new Uint8Array(w * h);
  let open = 0, shade = 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const [x, z] = at(i, j); if (!walkable(map, x, z)) continue; open++; if (!bodyLit(map, L, x, z)) { dark[j * w + i] = 1; shade++; } }
  const cellOf = (p) => Math.round((p.z + EXTENT.z) / C) * w + Math.round((p.x + EXTENT.x) / C);
  const seen = new Uint8Array(w * h), start = cellOf(map.spawns[0]), stack = [start];
  seen[start] = 1;
  while (stack.length) { const k = stack.pop(), i = k % w, j = (k - i) / w; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (j + dj) * w + i + di; if (i + di >= 0 && i + di < w && j + dj >= 0 && j + dj < h && dark[n] && !seen[n]) { seen[n] = 1; stack.push(n); } } }
  return { joined: map.spawns.every((p) => seen[cellOf(p)]), darkShare: shade / open };
}

if (process.argv[1]?.endsWith("cover.mjs")) {
  const maps = Number(process.argv[2]) || 20, counts = (process.argv[3] ?? "48,60,72,84").split(",").map(Number);
  for (const n of counts) {
    let joined = 0, share = 0, made = 0;
    for (let k = 0; k < maps; k++) { const m = makeMap(500 + k * 37, 4, n); made += m.obstacles.length; const r = darkReach(m, { x: 0, z: 0, reach: Number(process.env.REACH) || 1e9 }); joined += r.joined; share += r.darkShare; }
    console.log(`obstacles ${String(n).padStart(3)} (placed ${(made / maps).toFixed(0)})  all starts joined in the dark ${String(Math.round((100 * joined) / maps)).padStart(3)}%  dark share of the board ${Math.round((100 * share) / maps)}%`);
  }
}

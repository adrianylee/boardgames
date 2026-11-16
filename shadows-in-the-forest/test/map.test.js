import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../public/shared/map.js";

test("the path is one connected graph with branching junctions, 16 moss stones and 2 red start stones", () => {
  const seen = new Set([0]), stack = [0];
  while (stack.length) for (const n of M.NEXT[stack.pop()]) if (!seen.has(n)) { seen.add(n); stack.push(n); }
  assert.equal(seen.size, M.STONES.length, "every stone is reachable");
  assert.ok(M.STONES.length >= 90, `a bigger map (${M.STONES.length} stones)`);
  assert.equal(M.JUNCTIONS.length, 8);
  assert.equal(M.MOSS.length, 16);
  assert.equal(M.RED.length, 2);
  for (const s of M.STONES) for (const n of M.NEXT[s.id]) { const d = Math.hypot(M.STONES[n].x - s.x, M.STONES[n].z - s.z); assert.ok(d > 0.8 && d < 1.7, `stone spacing ${d.toFixed(2)}`); }
  for (const s of M.STONES) assert.ok(M.inBoard(s.x, s.z, 0.8), "stones sit on the board");
});

test("16 hiding places, none touching the path, all on the board, all taller than a Shadowling", () => {
  assert.equal(M.HIDERS.length, 16);
  for (const h of M.HIDERS) {
    const gap = Math.min(...M.STONES.map((s) => Math.hypot(s.x - h.x, s.z - h.z))) - h.r;
    assert.ok(gap >= 0.85, `hiding place ${h.id} clears the path (${gap.toFixed(2)})`);
    assert.ok(M.inBoard(h.x, h.z, h.r + 1.2));
    assert.ok(h.h > M.SH_H && h.h > M.LIGHT_Y);
  }
});

test("light: behind a hiding place is dark, open ground is lit; dark paths exist and avoid light", () => {
  const L = M.STONES[M.RED[0]];
  let hidden = 0;
  for (const h of M.HIDERS) {
    const dx = h.x - L.x, dz = h.z - L.z, d = Math.hypot(dx, dz), p = { x: h.x + (dx / d) * (h.r + M.SH_R + 0.15), z: h.z + (dz / d) * (h.r + M.SH_R + 0.15) };
    if (M.walkable(p.x, p.z) && !M.bodyLit(L, p.x, p.z)) hidden++;
  }
  assert.ok(hidden >= 12, `most hiding places shelter a Shadowling (${hidden})`);
  assert.ok(M.bodyLit(L, L.x + 1, L.z), "right next to the lantern is lit");
  const spots = M.HIDERS.map((h) => { const dx = h.x - L.x, dz = h.z - L.z, d = Math.hypot(dx, dz); return { x: h.x + (dx / d) * (h.r + 0.55), z: h.z + (dz / d) * (h.r + 0.55) }; }).filter((p) => M.darkOk(L, p.x, p.z));
  let paths = 0;
  for (let i = 1; i < spots.length; i++) { const p = M.darkPath(L, spots[0], spots[i]); if (p) { paths++; for (let k = 1; k < p.length; k++) assert.ok(M.segDark(L, p[k - 1], p[k]), "every leg stays in the dark"); } }
  assert.ok(paths >= 1, "at least one dark route between hiding places");
  assert.equal(M.darkPath(L, spots[0], { x: L.x + 1, z: L.z }), null, "cannot walk into the light");
});

test("a punch slides the target and freezes it if it slides into the light", () => {
  const L = M.STONES[M.RED[0]], h = M.HIDERS[0];
  const dx = h.x - L.x, dz = h.z - L.z, d = Math.hypot(dx, dz), p = { x: h.x + (dx / d) * (h.r + 0.5), z: h.z + (dz / d) * (h.r + 0.5) };
  const side = M.knockback(L, p, -dz / d, dx / d, 4);
  assert.ok(side.frozen || side.bonk || Math.hypot(side.x - p.x, side.z - p.z) > 0.5);
});

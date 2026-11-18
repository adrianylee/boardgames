import test from "node:test";
import assert from "node:assert/strict";
import * as M from "../public/shared/map.js";

const area = (pts) => Math.abs(pts.reduce((a, [x, z], i) => { const [x2, z2] = pts[(i + 1) % pts.length]; return a + x * z2 - x2 * z; }, 0)) / 2;
const oldBoard = Array.from({ length: 120 }, (_, i) => { const a = (i / 120) * Math.PI * 2, R = 13.4 * (1 + 0.06 * Math.sin(3 * a + 0.5) + 0.04 * Math.cos(5 * a + 1.2)); return [Math.cos(a) * R * 1.42, Math.sin(a) * R]; });

test("the board is twice the old board's area", () => {
  assert.ok(Math.abs(area(M.BOARD) / area(oldBoard) - 2) < 0.01, `ratio ${(area(M.BOARD) / area(oldBoard)).toFixed(3)}`);
});

test("every game gets a different forest with three times the old 16 hiding places, in all eight kinds", () => {
  const a = M.makeMap(1), b = M.makeMap(2);
  assert.notDeepEqual(a.obstacles.map((o) => [o.x, o.z]), b.obstacles.map((o) => [o.x, o.z]));
  for (let seed = 1; seed <= 12; seed++) {
    const m = M.makeMap(seed * 101);
    assert.ok(m.obstacles.length >= 48, `seed ${seed}: ${m.obstacles.length} obstacles`);
    assert.deepEqual(new Set(m.obstacles.map((o) => o.type)), new Set(Object.keys(M.KINDS)));
    for (const o of m.obstacles) {
      assert.ok(M.inBoard(o.x, o.z), "obstacles sit on the board");
      assert.ok(Math.hypot(o.x, o.z) > M.CLEARING, "the lantern's stone circle stays clear");
    }
  }
});

test("Shadowlings start at fixed spots, spread far apart, in the dark and free to move", () => {
  for (const n of [4, 5]) {
    assert.deepEqual(M.spawnPoints(n), M.spawnPoints(n));
    const p = M.spawnPoints(n);
    let closest = Infinity;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) closest = Math.min(closest, Math.hypot(p[i].x - p[j].x, p[i].z - p[j].z));
    assert.ok(closest > 20, `${n} spawns at least ${closest.toFixed(1)} apart`);
    for (let seed = 1; seed <= 10; seed++) {
      const m = M.makeMap(seed, n);
      for (const s of m.spawns) { assert.ok(M.walkable(m, s.x, s.z)); assert.ok(!M.bodyLit(m, { x: 0, z: 0 }, s.x, s.z), "hidden from the lantern's start"); }
    }
  }
});

test("light never passes through an obstacle, round or log-shaped", () => {
  const L = { x: 0, z: 0, reach: 20 };
  const tree = { obstacles: [{ id: 0, type: "M", x: 5, z: 0, r: 1.15, h: 3.3, ux: 0, uz: 0 }] };
  assert.equal(M.pointLit(tree, L, 9, 0), false);
  assert.equal(M.pointLit(tree, L, 9, 0.5), false);
  assert.equal(M.pointLit(tree, L, 9, 4), true);
  const log = { obstacles: [{ id: 0, type: "G", x: 5, z: 0, r: 0.62, h: 1.24, ux: 0, uz: 1.5 }] };
  assert.equal(M.pointLit(log, L, 9, 2.2), false, "the shadow of a log's length");
  assert.equal(M.bodyLit(log, L, 9, 0), false);
  assert.equal(M.bodyLit(log, L, 9, 6), true);
});

test("the drawn light fan agrees with the freezing test", () => {
  const m = M.makeMap(7), L = { x: 0.4, z: -0.3, reach: 60 }, fan = M.castLight(m, L, 540);
  let checked = 0, wrong = 0;
  for (let i = 0; i < 4000; i++) {
    const x = ((i * 7919) % 1000) / 1000 * 2 * M.EXTENT.x - M.EXTENT.x, z = ((i * 104729) % 997) / 997 * 2 * M.EXTENT.z - M.EXTENT.z;
    if (!M.walkable(m, x, z, 0.05)) continue;
    checked++;
    if (M.shaded(fan, x, z) && M.pointLit(m, L, x, z)) wrong++;
  }
  assert.ok(checked > 1500);
  assert.equal(wrong, 0, "nothing drawn as shade is actually lit");
});

test("the light reaches only so far", () => {
  const open = { obstacles: [] }, L = { x: 0, z: 0, reach: 10 };
  assert.equal(M.bodyLit(open, L, 10.2, 0), true, "the edge of a body inside the reach");
  assert.equal(M.bodyLit(open, L, 10.5, 0), false);
});

test("bodies slide around obstacles and never enter them", () => {
  const m = M.makeMap(3);
  for (const o of m.obstacles.slice(0, 20)) {
    const start = { x: o.x + o.r + 2, z: o.z }, end = M.moveBody(m, start, -6, 0.2);
    for (const q of m.obstacles) assert.ok(M.spineDist(q, end.x, end.z) >= q.r + M.SH_R - 1e-3);
  }
});

test("the board edge test is exact everywhere, margins included", () => {
  const B = M.BOARD, seg = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(ax + t * dx - px, az + t * dz - pz); };
  const exact = (x, z, m) => {
    let inside = false;
    for (let i = 0, j = B.length - 1; i < B.length; j = i++) { const [xi, zi] = B[i], [xj, zj] = B[j]; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside; }
    return inside && (m <= 0 || Math.min(...B.map(([ax, az], i) => seg(x, z, ax, az, ...B[(i + 1) % B.length]))) >= m);
  };
  for (let i = 0; i < 20000; i++) {
    const x = (((i * 7919) % 1009) / 1009 - 0.5) * 2.1 * M.EXTENT.x, z = (((i * 104729) % 1013) / 1013 - 0.5) * 2.1 * M.EXTENT.z, m = (i % 7) * 0.5;
    assert.equal(M.inBoard(x, z, m), exact(x, z, m), `(${x.toFixed(2)}, ${z.toFixed(2)}) margin ${m}`);
  }
});

test("obstacles are 10% bigger than the original sizes", () => {
  assert.ok(Math.abs(M.KINDS.L.r - 1.45 * 1.1) < 1e-9 && Math.abs(M.KINDS.G.half - 1.5 * 1.1) < 1e-9 && Math.abs(M.KINDS.B.h - 1.25 * 1.1) < 1e-9);
});

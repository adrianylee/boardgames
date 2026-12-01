import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dot, greatCircle, len, lonLatToVec, slerpUnit, surfaceAt, tangentFrame } from '../../src/client/globe/math.ts';
import type { Vec3 } from '../../src/client/globe/math.ts';

const RAD = Math.PI / 180;
const near = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) < eps;
const toLonLat = (v: Vec3) => ({ lon: Math.atan2(v[0], v[2]) / RAD, lat: Math.asin(v[1]) / RAD });

test('tangent frame: up, east and north are orthonormal and point the right way', () => {
  for (const [lon, lat] of [[0, 0], [139.7, 35.7], [-74, 40.7], [151, -33.9]] as const) {
    const f = tangentFrame(lonLatToVec(lon, lat));
    for (const v of [f.up, f.east, f.north]) assert.ok(near(len(v), 1));
    assert.ok(near(dot(f.up, f.east), 0) && near(dot(f.up, f.north), 0) && near(dot(f.east, f.north), 0));
    const e = toLonLat(surfaceAt(f, 0.01, 0));
    const n = toLonLat(surfaceAt(f, 0, 0.01));
    assert.ok(e.lon > lon && near(e.lat, lat, 0.01), 'x is east');
    assert.ok(n.lat > lat && near(n.lon, lon, 0.01), 'y is north');
  }
});

test('surfaceAt wraps a tangent offset back onto the sphere at the same arc length', () => {
  const f = tangentFrame(lonLatToVec(30, 20));
  const b = surfaceAt(f, 0.03, -0.04);
  assert.ok(near(len(b), 1));
  assert.ok(near(Math.acos(dot(b, f.up)), Math.atan(0.05), 1e-12));
});

test('slerp stays on the unit sphere and matches the great circle the routes use', () => {
  const a = lonLatToVec(-84, 34);
  const b = lonLatToVec(2, 49);
  for (const t of [0, 0.25, 0.5, 1]) assert.ok(near(len(slerpUnit(a, b, t)), 1));
  assert.ok(near(dot(slerpUnit(a, b, 0), a), 1) && near(dot(slerpUnit(a, b, 1), b), 1));
  const mid = greatCircle({ lon: -84, lat: 34 }, { lon: 2, lat: 49 }, 2)[1]!;
  assert.ok(near(dot(mid, slerpUnit(a, b, 0.5)), 1));
});

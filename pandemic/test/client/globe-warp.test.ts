import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CITIES, CITY_BY_ID } from '../../src/data/map.ts';
import { latDensity, lonDensity, warp, warpLat, warpLon } from '../../src/client/globe/warp.ts';
import { angularDistance } from '../../src/client/globe/math.ts';

test('longitude warp is strictly increasing and keeps its 360-degree winding', () => {
  let prev = warpLon(-540);
  for (let x = -539.9; x <= 540; x += 0.1) {
    const w = warpLon(x);
    assert.ok(w > prev, `not increasing at ${x.toFixed(1)}`);
    prev = w;
  }
  for (const x of [-170, -33, 0, 22, 118, 179.9]) assert.ok(Math.abs(warpLon(x + 360) - warpLon(x) - 360) < 1e-9, `periodic at ${x}`);
});

test('latitude warp is strictly increasing and keeps both poles', () => {
  let prev = warpLat(-90);
  for (let y = -89.9; y <= 90; y += 0.1) {
    const w = warpLat(y);
    assert.ok(w > prev, `not increasing at ${y.toFixed(1)}`);
    prev = w;
  }
  assert.ok(Math.abs(warpLat(-90) + 90) < 1e-9);
  assert.ok(Math.abs(warpLat(90) - 90) < 1e-9);
});

test('density stays well above zero, so no band ever collapses', () => {
  for (let x = -180; x < 180; x += 0.5) assert.ok(lonDensity(x) > 0.5, `lon ${x}`);
  for (let y = -90; y <= 90; y += 0.5) assert.ok(latDensity(y) > 0.5, `lat ${y}`);
});

test('every city stays distinct and keeps its east-west and north-south order', () => {
  const ws = CITIES.map((c) => ({ c, w: warp(c.lon, c.lat) }));
  for (const a of ws) for (const b of ws) {
    if (a === b) continue;
    if (a.c.lon < b.c.lon) assert.ok(a.w.lon < b.w.lon, `${a.c.id} west of ${b.c.id}`);
    if (a.c.lat < b.c.lat) assert.ok(a.w.lat < b.w.lat, `${a.c.id} south of ${b.c.id}`);
    assert.ok(angularDistance(a.w, b.w) > 0.01, `${a.c.id} and ${b.c.id} stay apart`);
  }
});

test('the warp is a small tweak: no city moves more than 14 degrees on either axis', () => {
  for (const c of CITIES) {
    assert.ok(Math.abs(warpLon(c.lon) - c.lon) < 14, `${c.id} lon`);
    assert.ok(Math.abs(warpLat(c.lat) - c.lat) < 8, `${c.id} lat`);
  }
});

const span = (a: string, b: string) => {
  const A = CITY_BY_ID[a as keyof typeof CITY_BY_ID];
  const B = CITY_BY_ID[b as keyof typeof CITY_BY_ID];
  return angularDistance(warp(A.lon, A.lat), warp(B.lon, B.lat)) / angularDistance(A, B);
};

test('dense regions get more room and empty oceans less', () => {
  for (const [a, b] of [['paris', 'essen'], ['london', 'milan'], ['istanbul', 'baghdad'], ['delhi', 'kolkata'], ['shanghai', 'seoul'], ['newYork', 'washington'], ['hongKong', 'taipei']]) {
    assert.ok(span(a!, b!) > 1.03, `${a}-${b} should stretch, got ${span(a!, b!).toFixed(3)}`);
  }
  for (const [a, b] of [['sanFrancisco', 'tokyo'], ['losAngeles', 'sydney'], ['saoPaulo', 'lagos']]) {
    assert.ok(span(a!, b!) < 0.97, `${a}-${b} should shrink, got ${span(a!, b!).toFixed(3)}`);
  }
});

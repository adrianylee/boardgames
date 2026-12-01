// Pure sphere maths. No three.js, no DOM: runs under node --test.
// Convention: Earth radius 1 at the origin, +y is the north pole, lon 0 lat 0 faces +z, lon 90 faces +x.
import { CITIES } from '../../data/map.ts';
import type { CityId } from '../../data/map.ts';
import { warp } from './warp.ts';

export type Vec3 = readonly [number, number, number];
export interface LonLat { lon: number; lat: number }

const RAD = Math.PI / 180;

export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const normalize = (a: Vec3): Vec3 => scale(a, 1 / (len(a) || 1));

export function lonLatToVec(lon: number, lat: number, r = 1): Vec3 {
  const cl = Math.cos(lat * RAD);
  return [r * cl * Math.sin(lon * RAD), r * Math.sin(lat * RAD), r * cl * Math.cos(lon * RAD)];
}

export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Unit surface normal with its east and north tangents. */
export interface Frame { up: Vec3; east: Vec3; north: Vec3 }

/** Tangent frame at a unit normal. Undefined at the poles, where no city sits. */
export function tangentFrame(up: Vec3): Frame {
  const east = normalize(cross([0, 1, 0], up));
  return { up, east, north: cross(up, east) };
}

/** Unit normal under the point x east, y north of the frame's origin, wrapped back onto the sphere. */
export function surfaceAt(f: Frame, x: number, y: number): Vec3 {
  return normalize([f.up[0] + f.east[0] * x + f.north[0] * y, f.up[1] + f.east[1] * x + f.north[1] * y, f.up[2] + f.east[2] * x + f.north[2] * y]);
}

/** Spherical interpolation between unit vectors. */
export function slerpUnit(a: Vec3, b: Vec3, t: number): Vec3 {
  const omega = Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
  const s = Math.sin(omega);
  if (s < 1e-6) return normalize([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
  const ka = Math.sin((1 - t) * omega) / s;
  const kb = Math.sin(t * omega) / s;
  return normalize([a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb]);
}

/** Where each city sits on the warped globe. */
export const CITY_POS: Readonly<Record<CityId, LonLat>> = Object.fromEntries(CITIES.map((c) => [c.id, warp(c.lon, c.lat)])) as Record<CityId, LonLat>;

/** Central angle in radians between two surface points. */
export function angularDistance(a: LonLat, b: LonLat): number {
  return Math.acos(Math.max(-1, Math.min(1, dot(lonLatToVec(a.lon, a.lat), lonLatToVec(b.lon, b.lat)))));
}

/** Peak height of a route arc: long hops fly higher so they stay legible over the limb. */
export const arcLift = (a: LonLat, b: LonLat): number => 0.012 + 0.11 * (angularDistance(a, b) / Math.PI);

/** Points along the shorter great circle from a to b, raised by lift * sin(pi t) above radius r. */
export function greatCircle(a: LonLat, b: LonLat, segments: number, r = 1, lift = 0): Vec3[] {
  const va = lonLatToVec(a.lon, a.lat);
  const vb = lonLatToVec(b.lon, b.lat);
  return Array.from({ length: segments + 1 }, (_, i) => scale(slerpUnit(va, vb, i / segments), r + lift * Math.sin((Math.PI * i) / segments)));
}

/** How far a surface normal faces a camera at `cam`, past the horizon: positive on the near side. */
export const facing = (n: Vec3, cam: Vec3, r = 1): number => dot(n, normalize(cam)) - r / len(cam);

/** On-screen radius in px of a sphere of radius r seen from distance dist through a vertical field of view. */
export function discRadiusPx(dist: number, r: number, fovDeg: number, viewportH: number): number {
  const half = Math.asin(Math.min(1, r / dist));
  return (Math.tan(half) / Math.tan((fovDeg * RAD) / 2)) * (viewportH / 2);
}

/** Camera distance that makes the disc radius `fraction` of the viewport's smaller side. */
export function fitDistance(r: number, fovDeg: number, w: number, h: number, fraction: number): number {
  const want = Math.min(w, h) * fraction;
  const t = (want / (h / 2)) * Math.tan((fovDeg * RAD) / 2);
  return r / Math.sin(Math.atan(t));
}

/** Shortest signed longitude change from `from` to `to`, in (-180, 180]. */
export function shortestLonDelta(from: number, to: number): number {
  const d = ((((to - from) % 360) + 540) % 360) - 180;
  return d === -180 ? 180 : d;
}

/**
 * Push apart angles (radians) so neighbours sit at least minSep apart, keeping input order in the output.
 * When they cannot all fit they are spread evenly.
 */
export function spreadAngles(angles: readonly number[], minSep: number): number[] {
  const n = angles.length;
  if (n < 2) return [...angles];
  const order = angles.map((a, i) => ({ a: Math.atan2(Math.sin(a), Math.cos(a)), i })).sort((x, y) => x.a - y.a);
  const out = new Array<number>(n);
  if (n * minSep >= Math.PI * 2) {
    order.forEach((o, k) => { out[o.i] = order[0]!.a + (k * Math.PI * 2) / n; });
    return out;
  }
  const pos = order.map((o) => o.a);
  for (let iter = 0; iter < 60; iter++) {
    let moved = false;
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      const gap = j === 0 ? pos[j]! + Math.PI * 2 - pos[k]! : pos[j]! - pos[k]!;
      if (gap < minSep - 1e-9) {
        const push = (minSep - gap) / 2;
        pos[k] = pos[k]! - push;
        pos[j] = pos[j]! + push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  order.forEach((o, k) => { out[o.i] = pos[k]!; });
  return out;
}

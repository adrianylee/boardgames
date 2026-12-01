// One smooth, monotonic lon/lat remap shared by land, cities and arcs.
//
// Each axis is warped on its own by integrating a density: density above 1 stretches a band, below 1 squeezes it.
// The density is 1 plus a few Gaussian bumps, renormalised so the axis keeps its full span (360 degrees of
// longitude, 180 of latitude). Because the density stays positive, the map is strictly increasing on each axis:
// no two points swap order and no two distinct points merge. Longitude is periodic (warpLon(x + 360) =
// warpLon(x) + 360) so the seam needs no special case. Latitude keeps both poles.
//
// Stretched: Europe and the Middle East, South Asia, East Asia, the eastern United States, the northern mid-latitudes.
// Squeezed: the mid-Pacific, the mid-Atlantic, the southern ocean and the high Arctic.

interface Bump { centre: number; width: number; amp: number }

const LON_BUMPS: readonly Bump[] = [
  { centre: 22, width: 20, amp: 0.3 },
  { centre: 78, width: 11, amp: 0.16 },
  { centre: 118, width: 13, amp: 0.24 },
  { centre: -80, width: 10, amp: 0.22 },
  { centre: -158, width: 24, amp: -0.4 },
  { centre: -33, width: 9, amp: -0.28 },
];

const LAT_BUMPS: readonly Bump[] = [
  { centre: 40, width: 13, amp: 0.2 },
  { centre: -30, width: 10, amp: 0.08 },
  { centre: -64, width: 11, amp: -0.36 },
  { centre: 80, width: 7, amp: -0.32 },
];

const STEP = 0.1;
const wrap180 = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

export function lonDensity(lon: number): number {
  let d = 1;
  for (const b of LON_BUMPS) d += b.amp * Math.exp(-0.5 * (wrap180(lon - b.centre) / b.width) ** 2);
  return d;
}

export function latDensity(lat: number): number {
  let d = 1;
  for (const b of LAT_BUMPS) d += b.amp * Math.exp(-0.5 * ((lat - b.centre) / b.width) ** 2);
  return d;
}

/** Cumulative integral of `density` from `from` over `span` degrees, scaled so it ends at exactly `span`. */
function table(density: (x: number) => number, from: number, span: number): Float64Array {
  const n = Math.round(span / STEP);
  const out = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) {
    const a = from + (i - 1) * STEP;
    out[i] = out[i - 1]! + ((density(a) + density(a + STEP)) / 2) * STEP;
  }
  const k = span / out[n]!;
  for (let i = 0; i <= n; i++) out[i] = out[i]! * k;
  return out;
}

const LON_TABLE = table(lonDensity, -180, 360);
const LAT_TABLE = table(latDensity, -90, 180);

function lookup(t: Float64Array, x: number): number {
  const f = Math.max(0, Math.min(t.length - 1, x / STEP));
  const i = Math.min(t.length - 2, Math.floor(f));
  return t[i]! + (t[i + 1]! - t[i]!) * (f - i);
}

const rawLon = (lon: number): number => {
  const turns = Math.floor((lon + 180) / 360);
  return lookup(LON_TABLE, lon + 180 - turns * 360) - 180 + turns * 360;
};
/** lon 45 (Baghdad), near the middle of the stretched bands, stays put so the shift splits east and west. */
const ANCHOR = 45;
const LON_ANCHOR = rawLon(ANCHOR) - ANCHOR;

/** Warped longitude. Any real input is accepted; the result keeps the input's 360-degree winding. */
export const warpLon = (lon: number): number => rawLon(lon) - LON_ANCHOR;

/** Warped latitude, input clamped to [-90, 90]. */
export const warpLat = (lat: number): number => lookup(LAT_TABLE, Math.max(-90, Math.min(90, lat)) + 90) - 90;

export const warp = (lon: number, lat: number): { lon: number; lat: number } => ({ lon: warpLon(lon), lat: warpLat(lat) });

// Pure layout for everything at a city. Screen space (CSS px at scale 1, the renderer multiplies by its zoom scale):
// marker size, infection pulses, labels. Globe units in the city's tangent frame: cube piles, station, pawn row.
// No DOM, runs under node --test.
import { DISEASES } from '../../data/map.ts';
import type { Disease } from '../../data/map.ts';

export type CubeCounts = Readonly<Record<Disease, number>>;
export type CubeHold = Partial<Record<Disease, number>>;

export interface Box { x: number; y: number; w: number; h: number }
export const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Cubes on screen: the board count minus what the animation director still holds back. */
export function shownCubes(cubes: CubeCounts, hold: CubeHold | undefined): Record<Disease, number> {
  const out = { blue: 0, yellow: 0, black: 0, red: 0 };
  for (const d of DISEASES) out[d] = Math.max(0, cubes[d] - (hold?.[d] ?? 0));
  return out;
}

const maxOf = (c: CubeCounts) => Math.max(...DISEASES.map((d) => c[d]));
const totalOf = (c: CubeCounts) => DISEASES.reduce((n, d) => n + c[d], 0);

/** Marker radius grows with the worst colour and, less, with the total, so a 3-cube city clearly outsizes a 1-cube one. */
export function markerRadius(c: CubeCounts): number {
  return Math.min(30, 7 + 3.4 * maxOf(c) + 1.3 * totalOf(c));
}

export const isCritical = (c: CubeCounts): boolean => maxOf(c) >= 3;

export interface PulseRing {
  disease: Disease;
  /** ms per pulse: fewer ms (faster) with more cubes */
  period: number;
  /** ring starts at the marker edge and grows to this radius */
  from: number;
  reach: number;
  width: number;
  /** ms offset so several colours on one city do not pulse in lockstep */
  phase: number;
}

const PERIOD = [0, 2400, 1500, 900] as const;
const REACH = [0, 20, 32, 50] as const;

/** One ring per colour present. More cubes of that colour: faster, wider, thicker. */
export function pulseRings(c: CubeCounts): PulseRing[] {
  const r = markerRadius(c);
  const present = DISEASES.filter((d) => c[d] > 0);
  return present.map((d, i) => {
    const n = Math.min(3, c[d]) as 1 | 2 | 3;
    return { disease: d, period: PERIOD[n], from: r, reach: r + REACH[n], width: 1.5 + n, phase: (i * PERIOD[n]) / present.length };
  });
}

/** Ring radius and opacity at time t (ms). Opacity fades as the ring grows. */
export function pulseAt(ring: PulseRing, t: number): { radius: number; alpha: number } {
  const k = (((t + ring.phase) % ring.period) + ring.period) % ring.period / ring.period;
  const e = 1 - (1 - k) ** 2;
  return { radius: ring.from + (ring.reach - ring.from) * e, alpha: (1 - k) ** 1.4 };
}

// ---------- 3D pieces ----------

/** A point in a city's tangent frame in globe units (Earth radius 1): x east, y north, z up along the surface normal. */
export interface Local { x: number; y: number; z: number }

/**
 * Piece sizes in globe units. At the default zoom one unit near the view centre is about 600 px on a 900 px tall
 * view, so a cube is about 17 px and a pawn about 49 px tall; both grow and shrink with the globe.
 */
export const PIECE = {
  cube: 0.028,
  pileGap: 0.006,
  pawnR: 0.0176,
  pawnH: 0.0816,
  pawnGap: 0.0064,
  /** station footprint edge; the base slab is a little wider */
  station: 0.054,
  /** gap between the marker edge and the nearest piece */
  clear: 0.006,
} as const;

/** A board allows three cubes of one colour per city; a fourth means an outbreak, never a taller pile. */
export const PILE_MAX = 3;
const stationHalf = PIECE.station * 0.6;

export interface CubeSpot { disease: Disease; level: number; at: Local }

/** One pile per colour present, in a row east of the marker; cube centres climb the surface normal one edge per level. */
export function cubePiles(c: CubeCounts, ring: number): CubeSpot[] {
  const out: CubeSpot[] = [];
  DISEASES.filter((d) => c[d] > 0).forEach((d, i) => {
    const x = ring + PIECE.clear + PIECE.cube / 2 + i * (PIECE.cube + PIECE.pileGap);
    for (let level = 0; level < Math.min(PILE_MAX, c[d]); level++) out.push({ disease: d, level, at: { x, y: 0, z: PIECE.cube * (level + 0.5) } });
  });
  return out;
}

/** The research station stands west of the marker, opposite the cubes. A marker smaller than the station pushes it north so it never reaches the label south of the marker. */
export const stationSpot = (ring: number): Local => ({ x: -(ring + PIECE.clear + stationHalf), y: Math.max(0, stationHalf - ring), z: 0 });

/**
 * Pawn bases: one row north of the marker, cube piles and station, fanned east to west and bowed slightly away from
 * the city. The label sits south of the marker, so nothing here can cover it. `scale` enlarges pawns (the renderer
 * boosts them when zoomed out) and the row spreads to match.
 */
export function pawnRow(n: number, ring: number, scale = 1): Local[] {
  const r = PIECE.pawnR * scale;
  const y = Math.max(ring, PIECE.cube / 2, stationSpot(ring).y + stationHalf) + PIECE.clear + r;
  const step = 2 * r + PIECE.pawnGap * scale;
  return Array.from({ length: n }, (_, i) => {
    const off = i - (n - 1) / 2;
    return { x: off * step, y: y + Math.abs(off) * r * 0.4, z: 0 };
  });
}

/** Footprint rectangle and height of a city's cube piles and station in its tangent frame (pawns are boxed one by one); null when bare. */
export function footprint(c: CubeCounts, station: boolean, ring: number): { x0: number; x1: number; y0: number; y1: number; h: number } | null {
  const rects: Array<[number, number, number, number, number]> = [];
  for (const s of cubePiles(c, ring)) rects.push([s.at.x - PIECE.cube / 2, s.at.x + PIECE.cube / 2, -PIECE.cube / 2, PIECE.cube / 2, s.at.z + PIECE.cube / 2]);
  if (station) {
    const s = stationSpot(ring);
    rects.push([s.x - stationHalf, s.x + stationHalf, s.y - stationHalf, s.y + stationHalf, PIECE.station * 1.1]);
  }
  if (!rects.length) return null;
  return {
    x0: Math.min(...rects.map((r) => r[0])), x1: Math.max(...rects.map((r) => r[1])),
    y0: Math.min(...rects.map((r) => r[2])), y1: Math.max(...rects.map((r) => r[3])),
    h: Math.max(...rects.map((r) => r[4])),
  };
}

// ---------- labels ----------

export interface LabelItem {
  id: string;
  /** city centre on screen */
  x: number;
  y: number;
  /** marker radius, and how far cubes reach to the right and pawns rise above */
  r: number;
  right: number;
  top: number;
  w: number;
  h: number;
  /** 0: optional, hidden on collision. Above 0: must stay visible, placed before lower priorities. */
  priority: number;
}

export interface LabelPlacement {
  id: string;
  x: number;
  y: number;
  scale: number;
  /** drawn with a leader line back to the city */
  leader: boolean;
  /** placed despite a collision because it must stay visible */
  forced: boolean;
}

const SHRINK = [1, 0.82, 0.68] as const;

function candidates(it: LabelItem, s: number): Box[] {
  const w = it.w * s;
  const h = it.h * s;
  const below = it.y + it.r + 3;
  return [
    { x: it.x - w / 2, y: below, w, h },
    { x: it.x - w * 0.2, y: below, w, h },
    { x: it.x - w * 0.8, y: below, w, h },
    { x: it.x + it.right + 5, y: it.y - h / 2, w, h },
    { x: it.x - it.r - 5 - w, y: it.y - h / 2, w, h },
    { x: it.x - w / 2, y: it.y - it.top - 3 - h, w, h },
  ];
}

function leaders(it: LabelItem, s: number): Box[] {
  const w = it.w * s;
  const h = it.h * s;
  const out: Box[] = [];
  for (const d of [36, 64, 96]) {
    for (let k = 0; k < 8; k++) {
      const a = Math.PI / 2 + (k * Math.PI) / 4;
      const cx = it.x + Math.cos(a) * (d + w / 2);
      const cy = it.y + Math.sin(a) * (d + h);
      out.push({ x: cx - w / 2, y: cy - h / 2, w, h });
    }
  }
  return out;
}

/**
 * Greedy placement, highest priority first. Optional labels take the first free candidate or hide.
 * Priority labels never hide: they try every candidate, then shrink, then leader-line positions, and finally take
 * the default spot even if it overlaps.
 */
export function placeLabels(items: readonly LabelItem[], obstacles: readonly Box[], bounds: Box): LabelPlacement[] {
  const placed: Box[] = [];
  const out: LabelPlacement[] = [];
  const inside = (b: Box) => b.x >= bounds.x && b.y >= bounds.y && b.x + b.w <= bounds.x + bounds.w && b.y + b.h <= bounds.y + bounds.h;
  const free = (b: Box) => inside(b) && !placed.some((p) => overlaps(b, p)) && !obstacles.some((o) => overlaps(b, o));
  const order = items.map((it, i) => ({ it, i })).sort((a, b) => b.it.priority - a.it.priority || a.i - b.i);
  for (const { it } of order) {
    let pick: { box: Box; scale: number; leader: boolean; forced: boolean } | null = null;
    const tiers = it.priority > 0 ? SHRINK : [1];
    for (const s of tiers) {
      const b = candidates(it, s).find(free);
      if (b) { pick = { box: b, scale: s, leader: false, forced: false }; break; }
    }
    if (!pick && it.priority > 0) {
      for (const s of SHRINK) {
        const b = leaders(it, s).find(free);
        if (b) { pick = { box: b, scale: s, leader: true, forced: false }; break; }
      }
    }
    if (!pick && it.priority > 0) {
      const s = SHRINK[SHRINK.length - 1]!;
      pick = { box: candidates(it, s)[0]!, scale: s, leader: false, forced: true };
    }
    if (!pick) continue;
    placed.push(pick.box);
    out.push({ id: it.id, x: pick.box.x, y: pick.box.y, scale: pick.scale, leader: pick.leader, forced: pick.forced });
  }
  return out;
}

/** Label priority from what is happening at the city. Anything above 0 is never hidden. */
export function labelPriority(f: { picked: boolean; hovered: boolean; target: boolean; card: boolean; pawn: boolean; cubes: number; critical: boolean }): number {
  if (f.picked) return 7;
  if (f.hovered) return 6;
  if (f.target) return 5;
  if (f.card) return 5;
  if (f.critical) return 4;
  if (f.pawn) return 3;
  if (f.cubes > 0) return 2;
  return 0;
}

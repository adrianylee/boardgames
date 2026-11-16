import { CARDS } from '../../game/catalog.ts';
import type { TableCity } from '../../game/view.ts';

export interface Lot {
  cardId: string;
  copy: number;
  x: number;
  z: number;
  rot: number;
  landmark: boolean;
  /** Index of the plot of land this lot stands on; a landmark also holds the six plots around it. */
  cell: number;
}

export interface CityLayout {
  cityId: string;
  island: { x: number; z: number; r: number };
  lots: Lot[];
}

interface Cell { q: number; r: number; x: number; z: number; ring: number; reach: number }

/** Distance between neighbouring plots. */
export const LOT_STEP = 1.5;
/** Radius of the ground a building may cover: one plot, or a landmark's plot and the ring around it. */
export const FOOTPRINT = { establishment: .75, landmark: 1.7 };
const RINGS = 7;
const SHORE = 1.3;
const MIN_ISLAND = 3.6;
export const MAX_ISLAND = RINGS * LOT_STEP + SHORE;
/**
 * Islands are spaced for two neighbours of this radius. One box of cards cannot grow two islands past it
 * at once, and spacing for the largest possible island instead would leave every real table far apart.
 */
const USUAL_ISLAND = 9;
const STRAIT = 3;
const AROUND = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

// A honeycomb of plots, nearest the middle first and, at equal distance, nearest the viewer (+z) first,
// so a young city grows in front of its town square. The middle plot and its ring are that square.
const cells: Cell[] = [];
for (let q = -RINGS; q <= RINGS; q++) {
  for (let r = Math.max(-RINGS, -q - RINGS); r <= Math.min(RINGS, -q + RINGS); r++) {
    const x = LOT_STEP * (q + r / 2), z = LOT_STEP * Math.sqrt(3) / 2 * r;
    // Rounded so that plots at the same distance compare equal despite floating point.
    cells.push({ q, r, x, z, ring: Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)), reach: Math.round(Math.hypot(x, z) * 1e6) / 1e6 });
  }
}
cells.sort((a, b) => a.reach - b.reach || b.z - a.z || a.x - b.x);
const cellAt = new Map(cells.map((cell, index) => [`${cell.q},${cell.r}`, index]));

function block(index: number) {
  const { q, r } = cells[index];
  return [index, ...AROUND.map(([dq, dr]) => cellAt.get(`${q + dq},${r + dr}`) ?? -1)];
}

const catalogOrder = new Map(Object.keys(CARDS).map((id, index) => [id, index]));
const keyOf = (lot: { cardId: string; copy: number }) => `${lot.cardId}#${lot.copy}`;

/** Small stable angle so neighbouring lots do not look stamped from one mould. */
function jitter(seed: number) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return (value - Math.floor(value) - .5) * .5;
}

/**
 * The free spot nearest the middle with room for a centrepiece: first the town square, then further out,
 * towards the back of the island where a tall landmark hides nothing.
 */
function square(taken: Set<number>) {
  let best = 0, bestScore = Infinity;
  cells.forEach((cell, index) => {
    if (cell.ring >= RINGS || block(index).some(part => taken.has(part))) return;
    const score = cell.reach + cell.z * .25;
    if (score < bestScore - 1e-9) [best, bestScore] = [index, score];
  });
  return best;
}

/** The free plot nearest the middle, strongly preferring one beside another copy of the same building. */
function plot(taken: Set<number>, copies: Lot[]) {
  let best = cells.length - 1, bestScore = Infinity;
  cells.forEach((cell, index) => {
    if (cell.ring < 2 || taken.has(index)) return;
    const apart = copies.length ? Math.min(...copies.map(lot => Math.hypot(lot.x - cell.x, lot.z - cell.z))) : 0;
    const score = cell.reach + apart * 3;
    if (score < bestScore - 1e-9) [best, bestScore] = [index, score];
  });
  return best;
}

/** Distance from the middle of the ocean to every island. */
export function oceanRing(total: number) {
  return total < 2 ? 0 : (2 * USUAL_ISLAND + STRAIT) / (2 * Math.sin(Math.PI / total));
}

/** Where island `index` of `total` stands when the cities line up for the finale: one row of up to three, else two rows. */
export function paradeSpot(index: number, total: number, cell: number) {
  const perRow = total <= 3 ? total : Math.ceil(total / 2);
  const rows = Math.ceil(total / perRow);
  const row = Math.floor(index / perRow);
  const inRow = Math.min(perRow, total - row * perRow);
  return { x: (index % perRow - (inRow - 1) / 2) * cell, z: (row - (rows - 1) / 2) * cell };
}

/**
 * Gives every owned copy a lot on the city's island. Pass the layout this city had a moment ago as
 * `previous` and every building still owned keeps its lot: only new buildings are placed, on free land.
 * Without it the city is laid out from scratch, compactly and the same way every time.
 */
export function layoutCity(city: TableCity, index: number, total: number, previous?: CityLayout): CityLayout {
  const wanted = new Map<string, { cardId: string; copy: number; landmark: boolean }>();
  for (const stack of city.landmarks) wanted.set(keyOf({ cardId: stack.id, copy: 0 }), { cardId: stack.id, copy: 0, landmark: true });
  const stacks = [...city.establishments].sort((a, b) => (catalogOrder.get(a.id) ?? 0) - (catalogOrder.get(b.id) ?? 0));
  for (const stack of stacks) {
    for (let copy = 0; copy < stack.count; copy++) wanted.set(keyOf({ cardId: stack.id, copy }), { cardId: stack.id, copy, landmark: false });
  }

  const taken = new Set<number>();
  const lots: Lot[] = [];
  const claim = (lot: Lot) => {
    for (const part of lot.landmark ? block(lot.cell) : [lot.cell]) taken.add(part);
    lots.push(lot);
  };
  for (const lot of previous?.lots ?? []) {
    if (wanted.delete(keyOf(lot))) claim(lot);
  }
  for (const want of wanted.values()) {
    const cell = want.landmark ? square(taken) : plot(taken, lots.filter(lot => lot.cardId === want.cardId));
    claim({ ...want, cell, x: cells[cell].x, z: cells[cell].z, rot: want.landmark ? 0 : jitter(cell * 9 + want.copy) });
  }

  const reach = Math.max(0, ...lots.map(lot => cells[lot.cell].reach + (lot.landmark ? LOT_STEP : 0)));
  const angle = index / Math.max(1, total) * Math.PI * 2;
  const ring = oceanRing(total);
  return {
    cityId: city.id,
    island: { x: Math.sin(angle) * ring, z: Math.cos(angle) * ring, r: Math.max(MIN_ISLAND, reach + SHORE) },
    lots,
  };
}

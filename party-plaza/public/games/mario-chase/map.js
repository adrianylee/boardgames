// @ts-check
// The plaza: a 1600 x 900 square split into six labelled zones around a central fountain.
// Three kinds of obstacle, each with one explicit rule:
//   walls   block movement and sight (fountain, kiosks, stalls, crates, pillars)
//   hedges  block sight only; anyone can push through them at hedge speed, hidden while inside
//   patches change speed only (mud slows, strips speed up)
// Hop pads are one-way: step on one and you fly to its landing spot.
import { pointInRect } from "../../shared/geom.js";

/** @typedef {{x: number, y: number, w: number, h: number}} Rect */
/** @typedef {"blue" | "gold" | "pink" | "green" | "violet" | "orange"} ZoneId */
/** @typedef {"checker" | "stripes" | "dots" | "leaves" | "diamonds" | "planks"} ZonePattern */
/** @typedef {Rect & {id: ZoneId, label: string, color: string, floor: string, pattern: ZonePattern}} Zone */
/** @typedef {Rect & {kind: "mud" | "strip", label: string}} Patch */
/** @typedef {{id: string, x: number, y: number, r: number, to: {x: number, y: number}}} Pad */
/** @typedef {"hedge" | "mud" | "strip"} TerrainKind */

/** Digit1..Digit6 call out these zones in this order. */
/** @type {readonly Zone[]} */
const ZONES = [
  { id: "blue", label: "Blue Court", color: "#2f7df6", floor: "#cfe2ff", pattern: "checker", x: 0, y: 0, w: 540, h: 450 },
  { id: "gold", label: "Gold Market", color: "#e9a400", floor: "#fff0c2", pattern: "stripes", x: 540, y: 0, w: 520, h: 450 },
  { id: "pink", label: "Pink Garden", color: "#f0458a", floor: "#ffd9e8", pattern: "dots", x: 1060, y: 0, w: 540, h: 450 },
  { id: "green", label: "Green Maze", color: "#1fa45c", floor: "#cdf1d9", pattern: "leaves", x: 0, y: 450, w: 540, h: 450 },
  { id: "violet", label: "Violet Stage", color: "#7c4dff", floor: "#e4dcff", pattern: "diamonds", x: 540, y: 450, w: 520, h: 450 },
  { id: "orange", label: "Orange Pier", color: "#f26a1b", floor: "#ffe1cc", pattern: "planks", x: 1060, y: 450, w: 540, h: 450 },
];

/** @type {readonly Rect[]} */
const WALLS = [
  { x: 715, y: 400, w: 170, h: 100 },
  { x: 750, y: 365, w: 100, h: 170 },
  { x: 210, y: 150, w: 130, h: 120 },
  { x: 400, y: 330, w: 40, h: 40 },
  { x: 420, y: 110, w: 40, h: 40 },
  { x: 600, y: 150, w: 150, h: 56 },
  { x: 850, y: 150, w: 150, h: 56 },
  { x: 1300, y: 160, w: 120, h: 120 },
  { x: 650, y: 690, w: 300, h: 70 },
  { x: 610, y: 600, w: 36, h: 36 },
  { x: 782, y: 600, w: 36, h: 36 },
  { x: 954, y: 600, w: 36, h: 36 },
  { x: 1180, y: 520, w: 90, h: 90 },
  { x: 1400, y: 640, w: 110, h: 70 },
];

/** @type {readonly Rect[]} */
const HEDGES = [
  { x: 520, y: 230, w: 36, h: 150 },
  { x: 1130, y: 110, w: 36, h: 200 },
  { x: 1190, y: 350, w: 220, h: 36 },
  { x: 1490, y: 300, w: 36, h: 150 },
  { x: 60, y: 600, w: 280, h: 36 },
  { x: 200, y: 700, w: 36, h: 150 },
  { x: 330, y: 690, w: 180, h: 36 },
  { x: 400, y: 540, w: 36, h: 110 },
  { x: 1044, y: 520, w: 36, h: 150 },
];

/** @type {readonly Patch[]} */
const PATCHES = [
  { kind: "strip", label: "Sky Lane", x: 420, y: 28, w: 760, h: 48 },
  { kind: "strip", label: "Boardwalk", x: 560, y: 820, w: 480, h: 44 },
  { kind: "strip", label: "Pier Run", x: 1530, y: 470, w: 44, h: 360 },
  { kind: "mud", label: "Puddle", x: 40, y: 170, w: 120, h: 90 },
  { kind: "mud", label: "Wet sand", x: 1260, y: 720, w: 130, h: 140 },
  { kind: "mud", label: "Mud", x: 270, y: 770, w: 150, h: 100 },
];

/** @type {readonly Pad[]} */
const PADS = [
  { id: "pier", x: 1460, y: 848, r: 32, to: { x: 300, y: 62 } },
  { id: "maze", x: 70, y: 848, r: 32, to: { x: 1540, y: 62 } },
  { id: "market", x: 800, y: 290, r: 32, to: { x: 800, y: 842 } },
];

export const MAP = Object.freeze({
  width: 1600,
  height: 900,
  zones: ZONES,
  walls: WALLS,
  hedges: HEDGES,
  patches: PATCHES,
  pads: PADS,
  /** Everything a chaser cannot see through. */
  sightBlockers: [...WALLS, ...HEDGES],
});

/** The zone a point stands in. The zones tile the world, so only an off-map point falls back to the nearest. @param {{x: number, y: number}} p @returns {Zone} */
export function zoneAt(p) {
  const x = Math.min(Math.max(p.x, 0), MAP.width - 1e-6), y = Math.min(Math.max(p.y, 0), MAP.height - 1e-6);
  return ZONES.find((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h) ?? ZONES[0];
}

/** @param {string} id @returns {Zone | undefined} */
export const zoneById = (id) => ZONES.find((z) => z.id === id);

/** The terrain under an avatar's centre. Hedges win over patches. @param {{x: number, y: number}} p @returns {TerrainKind | null} */
export function terrainAt(p) {
  if (HEDGES.some((r) => pointInRect(p, r))) return "hedge";
  return PATCHES.find((r) => pointInRect(p, r))?.kind ?? null;
}

/** @param {{x: number, y: number}} p @returns {Pad | undefined} */
export const padAt = (p) => PADS.find((pad) => Math.hypot(p.x - pad.x, p.y - pad.y) <= pad.r);

// @ts-check
// Lantern Mansion: seven rooms on a 1600 x 900 floor plan. Hunters enter at the west foyer stairs,
// the ghost rises in the east wing. Walls and furniture both block movement and light.

/** @typedef {{x: number, y: number, w: number, h: number}} Box */
/** @typedef {"marble" | "books" | "carpet" | "parquet" | "tile" | "garden" | "stone"} Floor */
/** @typedef {{id: string, label: string, color: string, floor: Floor} & Box} Room */
/** @typedef {"cabinet" | "table" | "statue" | "shelf" | "desk" | "piano" | "pillar" | "hearth" | "sofa" | "counter" | "stove" | "planter" | "fountain" | "bench" | "coffin" | "altar"} Piece */

/** @type {Box[]} */
const walls = [
  { x: 0, y: 0, w: 1600, h: 20 },
  { x: 0, y: 880, w: 1600, h: 20 },
  { x: 0, y: 20, w: 20, h: 860 },
  { x: 1580, y: 20, w: 20, h: 860 },
  { x: 20, y: 440, w: 120, h: 20 },
  { x: 300, y: 440, w: 120, h: 20 },
  { x: 420, y: 20, w: 20, h: 160 },
  { x: 420, y: 290, w: 20, h: 320 },
  { x: 420, y: 720, w: 20, h: 160 },
  { x: 440, y: 440, w: 120, h: 20 },
  { x: 670, y: 440, w: 230, h: 20 },
  { x: 1010, y: 440, w: 170, h: 20 },
  { x: 800, y: 460, w: 20, h: 140 },
  { x: 800, y: 710, w: 20, h: 170 },
  { x: 1180, y: 20, w: 20, h: 160 },
  { x: 1180, y: 290, w: 20, h: 320 },
  { x: 1180, y: 720, w: 20, h: 160 },
  { x: 1200, y: 440, w: 130, h: 20 },
  { x: 1450, y: 440, w: 130, h: 20 },
];

/** @type {({kind: Piece} & Box)[]} */
const furniture = [
  { kind: "cabinet", x: 40, y: 40, w: 100, h: 36 },
  { kind: "table", x: 300, y: 40, w: 100, h: 36 },
  { kind: "statue", x: 200, y: 190, w: 40, h: 40 },
  { kind: "shelf", x: 60, y: 560, w: 180, h: 24 },
  { kind: "shelf", x: 60, y: 660, w: 180, h: 24 },
  { kind: "shelf", x: 60, y: 760, w: 180, h: 24 },
  { kind: "desk", x: 320, y: 790, w: 70, h: 50 },
  { kind: "piano", x: 500, y: 60, w: 120, h: 70 },
  { kind: "pillar", x: 700, y: 190, w: 44, h: 44 },
  { kind: "pillar", x: 920, y: 190, w: 44, h: 44 },
  { kind: "hearth", x: 980, y: 20, w: 150, h: 28 },
  { kind: "sofa", x: 720, y: 330, w: 200, h: 30 },
  { kind: "table", x: 510, y: 600, w: 220, h: 80 },
  { kind: "cabinet", x: 460, y: 840, w: 140, h: 24 },
  { kind: "stove", x: 1100, y: 480, w: 60, h: 50 },
  { kind: "counter", x: 940, y: 640, w: 120, h: 60 },
  { kind: "counter", x: 860, y: 820, w: 160, h: 36 },
  { kind: "planter", x: 1240, y: 60, w: 60, h: 60 },
  { kind: "planter", x: 1480, y: 60, w: 60, h: 60 },
  { kind: "fountain", x: 1350, y: 190, w: 80, h: 80 },
  { kind: "bench", x: 1240, y: 330, w: 100, h: 26 },
  { kind: "coffin", x: 1250, y: 540, w: 40, h: 110 },
  { kind: "coffin", x: 1490, y: 540, w: 40, h: 110 },
  { kind: "altar", x: 1330, y: 780, w: 140, h: 40 },
];

/** Openings in the walls, for door frames and rugs. They are not solid. @type {Box[]} */
const doors = [
  { x: 140, y: 440, w: 160, h: 20 },
  { x: 420, y: 180, w: 20, h: 110 },
  { x: 420, y: 610, w: 20, h: 110 },
  { x: 560, y: 440, w: 110, h: 20 },
  { x: 900, y: 440, w: 110, h: 20 },
  { x: 800, y: 600, w: 20, h: 110 },
  { x: 1180, y: 180, w: 20, h: 110 },
  { x: 1180, y: 610, w: 20, h: 110 },
  { x: 1330, y: 440, w: 120, h: 20 },
];

/** Callout order matters: Digit1..Digit6 name rooms[1..6]. The foyer is home and has no key. @type {Room[]} */
const rooms = [
  { id: "foyer", label: "Foyer", color: "#c9a86a", floor: "marble", x: 20, y: 20, w: 400, h: 420 },
  { id: "library", label: "Library", color: "#7fb069", floor: "books", x: 20, y: 460, w: 400, h: 420 },
  { id: "hall", label: "Grand Hall", color: "#d1495b", floor: "carpet", x: 440, y: 20, w: 740, h: 420 },
  { id: "dining", label: "Dining Room", color: "#edae49", floor: "parquet", x: 440, y: 460, w: 360, h: 420 },
  { id: "kitchen", label: "Kitchen", color: "#66c7f4", floor: "tile", x: 820, y: 460, w: 360, h: 420 },
  { id: "conservatory", label: "Conservatory", color: "#5bd19a", floor: "garden", x: 1200, y: 20, w: 380, h: 420 },
  { id: "crypt", label: "Crypt", color: "#a78bfa", floor: "stone", x: 1200, y: 460, w: 380, h: 420 },
];

export const MAP = Object.freeze({
  width: 1600,
  height: 900,
  walls,
  furniture,
  /** What blocks movement and flashlight beams. */
  solids: [...walls, ...furniture.map(({ x, y, w, h }) => ({ x, y, w, h }))],
  doors,
  rooms,
  stations: [
    { id: "library", x: 340, y: 540 },
    { id: "hall", x: 832, y: 110 },
    { id: "kitchen", x: 870, y: 545 },
    { id: "conservatory", x: 1530, y: 270 },
  ],
  spawns: {
    special: [{ x: 1390, y: 110 }, { x: 1390, y: 640 }],
    crew: [{ x: 180, y: 400 }, { x: 260, y: 400 }, { x: 180, y: 500 }, { x: 260, y: 500 }],
  },
});

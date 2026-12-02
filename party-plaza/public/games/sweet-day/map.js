// @ts-check
// Candy Orchard: a walled orchard, 1600 by 900 units. Collectors start on the left, the guards on the
// right. Three baskets, a pavilion in the middle, hedges that make loops, and trees and patches that
// grow candy. Trunks are solid; canopies are only drawn.

/** @typedef {{x: number, y: number, w: number, h: number}} Rect */

const TRUNK = 36;
/** @type {readonly Rect[]} */
const HEDGES = [
  { x: 330, y: 110, w: 28, h: 240 },
  { x: 330, y: 550, w: 28, h: 240 },
  { x: 520, y: 190, w: 220, h: 28 },
  { x: 520, y: 682, w: 220, h: 28 },
  { x: 690, y: 340, w: 220, h: 24 },
  { x: 690, y: 536, w: 220, h: 24 },
  { x: 1010, y: 140, w: 28, h: 210 },
  { x: 1010, y: 550, w: 28, h: 210 },
  { x: 1190, y: 270, w: 200, h: 28 },
  { x: 1190, y: 602, w: 200, h: 28 },
  { x: 440, y: 424, w: 52, h: 52 },
  { x: 1090, y: 424, w: 52, h: 52 },
];
/** @type {readonly {x: number, y: number, r: number}[]} */
const TREES = [
  [240, 140], [240, 760], [470, 330], [470, 570], [650, 110], [650, 790], [800, 230], [800, 670],
  [950, 110], [950, 790], [1120, 170], [1120, 730], [1300, 450], [1480, 140], [1480, 760],
].map(([x, y]) => ({ x, y, r: 44 }));

export const MAP = Object.freeze({
  width: 1600,
  height: 900,
  hedges: HEDGES,
  trees: TREES,
  trunk: TRUNK,
  patches: /** @type {readonly {x: number, y: number, r: number}[]} */ ([{ x: 590, y: 450, r: 48 }, { x: 1210, y: 450, r: 48 }]),
  baskets: /** @type {readonly {id: string, x: number, y: number, r: number}[]} */ ([
    { id: "north", x: 110, y: 300, r: 46 },
    { id: "south", x: 110, y: 600, r: 46 },
    { id: "pavilion", x: 800, y: 450, r: 46 },
  ]),
  /** Solid rectangles: hedges plus one trunk per tree. */
  walls: /** @type {readonly Rect[]} */ ([
    ...HEDGES,
    ...TREES.map((t) => ({ x: t.x - TRUNK / 2, y: t.y - TRUNK / 2, w: TRUNK, h: TRUNK })),
  ]),
  spawns: {
    guards: [{ x: 1470, y: 330 }, { x: 1470, y: 570 }],
    collectors: [{ x: 210, y: 450 }, { x: 210, y: 370 }, { x: 210, y: 530 }, { x: 290, y: 450 }],
    respawn: [{ x: 210, y: 450 }, { x: 210, y: 370 }, { x: 210, y: 530 }, { x: 290, y: 450 }, { x: 800, y: 60 }, { x: 800, y: 840 }],
  },
});

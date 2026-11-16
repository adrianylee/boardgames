import type * as THREE from 'three';
import { CARDS } from '../../game/catalog.ts';
import { GLOW, Kit } from './kit.ts';

export const C = {
  cream: 0xf6e7cf, white: 0xfaf6ee, beige: 0xe8d5b0, stone: 0xdcd5c8, rock: 0xa9a59c, slate: 0x5f6883, dark: 0x474b55,
  wood: 0xc9925f, timber: 0x8c5c3e, soil: 0xbd9166, sand: 0xf1dfa6, grass: 0xa8db72, leaf: 0x74c267, pine: 0x4fa46a,
  sage: 0x8fb893, wheat: 0xf4d264, terracotta: 0xe8826a, red: 0xe55a50, burgundy: 0xa63a4c, pink: 0xf7a8ba,
  orange: 0xf59b4c, yellow: 0xf9d458, gold: 0xf7bb2f, brass: 0xc99a3f, teal: 0x5fbcae, copper: 0x62a58a, blue: 0x6ea4dd,
  navy: 0x4d5d86, sky: 0xa9d8f5, purple: 0xa98ad2, plum: 0x7a4f9a, metal: 0xc4cfd6, steel: 0x8e9aa6, brick: 0xcc6f55,
  bun: 0xe3a653, water: 0x8fd3f2,
};

const TINT = { red: 0xeb9690, blue: 0x93bdea, green: 0xa3d49d, purple: 0xc5a8e0, landmark: 0xeabf6c };

/** Models are drawn in a unit lot and enlarged to fill the land the layout gives them. */
export const MODEL_SCALE = { establishment: 1.18, landmark: 1.5 };

/** Height of the paved pad under an establishment, and under a landmark. */
const G = .08;
const L = .1;
const QUARTER = Math.PI / 2;

type Roof = 'front' | 'side' | 'hip' | 'flat';

function house(k: Kit, w: number, h: number, d: number, wall: number, roof: number, kind: Roof = 'side', x = 0, z = 0, y = G, rise = .32) {
  k.box(w, h, d, wall, x, y, z);
  const top = y + h;
  if (kind === 'flat') k.box(w + .08, .06, d + .08, roof, x, top, z);
  else if (kind === 'hip') k.taper(w + .16, rise, d + .16, roof, x, top, z);
  else if (kind === 'side') k.gable(w + .12, rise, d + .16, roof, x, top, z);
  else k.gable(d + .12, rise, w + .16, roof, x, top, z, QUARTER);
  return top;
}

function door(k: Kit, x: number, z: number, y = G, color = C.timber, w = .16, h = .26) {
  k.box(w, h, .04, color, x, y, z);
}

function pane(k: Kit, x: number, y: number, z: number, w = .15, h = .15) {
  k.box(w, h, .04, GLOW, x, y, z);
}

function awning(k: Kit, w: number, x: number, y: number, z: number, a: number, b: number = C.white, depth = .2) {
  const stripes = Math.max(2, Math.round(w / .12));
  const stripe = w / stripes;
  for (let i = 0; i < stripes; i++) k.slab(stripe, .03, depth, i % 2 ? b : a, x - w / 2 + stripe * (i + .5), y, z + depth * .45, .5);
}

export function tree(k: Kit, x: number, z: number, size = 1, kind: 'round' | 'pine' = 'round', y = G) {
  if (kind === 'pine') {
    k.cyl(.04 * size, .14 * size, C.timber, x, y, z, 5);
    k.cone(.21 * size, .3 * size, C.pine, x, y + .1 * size, z);
    k.cone(.16 * size, .26 * size, C.pine, x, y + .28 * size, z);
    k.cone(.1 * size, .22 * size, 0x5cb377, x, y + .44 * size, z);
    return;
  }
  k.cyl(.045 * size, .22 * size, C.timber, x, y, z, 5);
  k.ball(.21 * size, C.leaf, x, y + .38 * size, z);
  k.ball(.14 * size, 0x86cf74, x + .11 * size, y + .3 * size, z + .06 * size);
}

export function rock(k: Kit, x: number, z: number, size = 1, y = 0) {
  k.ball(.2 * size, C.rock, x, y + .08 * size, z, .7);
  k.ball(.12 * size, 0xbdb9b0, x + .17 * size, y + .04 * size, z + .08 * size, .7);
}

function cypress(k: Kit, x: number, z: number, y: number, h = .46) {
  k.cone(h * .22, h, C.pine, x, y, z);
}

function crate(k: Kit, x: number, z: number, y: number, size = .15, color = C.wood, load?: number) {
  k.box(size, size * .85, size, color, x, y, z, .2);
  if (load !== undefined) k.box(size * .8, size * .25, size * .8, load, x, y + size * .75, z, .2);
}

function lamp(k: Kit, x: number, z: number, y: number, h = .4) {
  k.cyl(.014, h, C.dark, x, y, z, 4);
  k.box(.07, .07, .07, GLOW, x, y + h, z);
}

function columns(k: Kit, count: number, span: number, h: number, y: number, z: number, x = 0) {
  for (let i = 0; i < count; i++) k.cyl(.045, h, C.white, x - span / 2 + span * i / (count - 1), y, z, 6);
}

function parasol(k: Kit, x: number, z: number, y: number, color: number) {
  k.cyl(.012, .34, C.steel, x, y, z, 4).cone(.19, .09, color, x, y + .32, z).cyl(.08, .02, C.white, x, y + .12, z, 6);
}

function dish(k: Kit, x: number, y: number, z: number, size: number, tilt = .6) {
  k.cyl(.015, size * .5, C.steel, x, y, z, 4);
  k.add(k.drum(size * .1, size * .35, 8, size), C.white, x, y + size * .7, z + size * .1, [tilt, 0, 0]);
}

/** Each model follows the card's own illustration: the same building, colours and props, in a few dozen facets. */
const BUILDERS: Record<string, (k: Kit) => void> = {
  'sushi-bar'(k) {
    k.box(.84, .3, .56, C.timber, 0, G, -.08).taper(1.02, .14, .76, C.slate, 0, G + .3, -.08, .7);
    k.box(.56, .2, .4, C.timber, 0, G + .44, -.08).taper(.8, .2, .62, C.slate, 0, G + .64, -.08, .25);
    k.box(.5, .1, .1, C.wood, 0, G + .1, .25);
    for (let i = 0; i < 4; i++) k.box(.115, .11, .03, C.navy, -.18 + i * .12, G + .19, .22);
    for (const x of [-.18, 0, .18]) k.cyl(.035, .1, C.wood, x, G, .38, 5);
    k.cyl(.05, .13, GLOW, -.4, G + .14, .26, 6);
    k.cyl(.02, .5, C.leaf, -.52, G, .08, 5).cyl(.02, .38, C.leaf, -.47, G, .18, 5);
    k.cyl(.025, .26, C.timber, .5, G, .1, 5).ball(.15, C.red, .5, G + .36, .1);
  },
  'wheat-field'(k) {
    k.cyl(.58, .03, 0xd9a94a, 0, G);
    for (let row = -1; row <= 2; row++) {
      const z = row * .2;
      k.box(Math.sqrt(.34 - z * z) * 1.5 - (row < 1 ? .34 : 0), .16, .08, row % 2 ? 0xe9bf52 : C.wheat, row < 1 ? -.16 : 0, G + .03, z);
    }
    house(k, .3, .22, .26, C.brick, C.terracotta, 'front', .28, -.3, G + .03, .16);
    door(k, .28, -.17, G + .03, C.slate, .12, .14);
    tree(k, -.12, -.42, .8, 'round', G + .03);
    k.box(.16, .07, .1, C.timber, .36, G + .08, .3).cyl(.05, .03, C.dark, .36, G + .03, .37, 6);
  },
  vineyard(k) {
    k.cyl(.58, .03, C.soil, 0, G);
    for (const z of [-.2, .08, .36]) {
      const half = z > .2 ? .36 : .46;
      k.box(.04, .26, .04, C.timber, -half, G + .03, z).box(.04, .26, .04, C.timber, half, G + .03, z);
      k.box(half * 2, .16, .11, C.leaf, 0, G + .13, z);
      for (let i = 0; i < 4; i++) k.ball(.05, C.plum, -half * .7 + i * half * .46, G + .15, z + .08);
    }
    cypress(k, -.2, -.46, G + .03, .5);
    cypress(k, .02, -.5, G + .03, .42);
    k.cyl(.07, .08, C.wood, .34, G + .03, -.42, 6).ball(.06, C.plum, .34, G + .13, -.42);
  },
  bakery(k) {
    const top = house(k, .74, .56, .56, C.beige, C.slate, 'front', 0, -.08, G, .3);
    door(k, .2, .2, G, C.timber, .16, .28);
    pane(k, -.14, G + .06, .2, .34, .2);
    for (const x of [-.22, -.1]) k.ball(.045, C.bun, x, G + .13, .23, .6);
    awning(k, .74, 0, G + .36, .2, C.orange, 0xe9743f, .22);
    pane(k, 0, top - .12, .2, .16, .14);
    k.cyl(.05, .08, C.terracotta, .42, G, .3, 6).ball(.08, C.leaf, .42, G + .14, .3);
  },
  cafe(k) {
    const top = house(k, .74, .44, .54, C.sage, C.stone, 'flat', -.08, -.12);
    pane(k, -.2, G + .1, .15, .34, .22);
    door(k, .14, .15, G, C.timber, .13, .26);
    awning(k, .74, -.08, G + .37, .15, 0x5f9468, C.cream, .2);
    for (const x of [-.3, -.1, .14]) k.ball(.07, C.leaf, x, top + .1, -.12, .7);
    k.box(.16, .12, .14, C.stone, .14, top + .06, -.26);
    for (const [x, z] of [[-.22, .44], [.2, .46]]) k.cyl(.012, .12, C.dark, x, G, z, 4).cyl(.09, .02, C.wood, x, G + .12, z, 6);
    k.cyl(.05, .08, C.terracotta, -.5, G, .2, 6).ball(.1, C.leaf, -.5, G + .2, .2);
  },
  'flower-garden'(k) {
    k.cyl(.58, .03, C.grass, 0, G);
    k.box(.12, .012, 1.04, C.sand, 0, G + .03, 0).box(1.04, .012, .12, C.sand, 0, G + .03, .06);
    const beds = [[-.26, -.2, C.pink], [.26, -.2, C.white], [-.28, .3, C.orange], [.28, .3, C.yellow], [-.4, .05, C.blue], [.42, .04, C.purple]] as const;
    for (const [x, z, color] of beds) {
      k.ball(.13, C.leaf, x, G + .06, z, .5);
      for (let i = 0; i < 4; i++) k.ball(.05, color, x + Math.sin(i * 1.7) * .08, G + .13, z + Math.cos(i * 1.7) * .08);
    }
    for (const x of [-.13, .13]) k.box(.03, .34, .03, C.timber, x, G + .03, -.42);
    k.box(.34, .03, .1, C.timber, 0, G + .36, -.42);
    for (let i = 0; i < 4; i++) k.ball(.055, C.pink, -.15 + i * .1, G + .42, -.42);
    k.box(.18, .04, .07, C.timber, 0, G + .1, -.3);
  },
  'convenience-store'(k) {
    const top = house(k, .88, .42, .58, C.white, C.stone, 'flat', 0, -.08);
    k.box(.9, .08, .6, 0x62ad4f, 0, G + .32, -.08).box(.91, .03, .61, 0x9fd27f, 0, G + .285, -.08);
    pane(k, 0, G + .03, .205, .7, .23);
    k.box(.03, .23, .045, C.white, 0, G + .03, .21);
    k.box(.2, .1, .16, C.steel, .16, top + .06, -.14);
    k.box(.07, .13, .07, C.metal, -.38, G, .32).box(.07, .13, .07, C.metal, -.29, G, .32);
  },
  forest(k) {
    k.cyl(.58, .03, C.grass, 0, G);
    k.add(k.bar(.16, .012, 1.1), C.water, .04, G + .04, .02, [0, .5, 0]);
    k.add(k.bar(.3, .05, .12), C.wood, .08, G + .09, .12, [0, -1.07, 0]);
    const pines = [[-.32, -.24, 1.25], [.3, -.3, 1.4], [-.02, -.38, 1], [-.36, .22, .95], [.36, .14, 1.05], [.24, .4, .7]];
    for (const [x, z, size] of pines) tree(k, x, z, size, 'pine', G + .03);
    rock(k, -.12, .4, .5, G + .03);
  },
  'flower-shop'(k) {
    const top = house(k, .66, .46, .5, 0xa5cfae, C.cream, 'flat', -.06, -.14);
    door(k, .1, .11, G, 0x7fae8c, .14, .28);
    pane(k, -.2, G + .12, .11, .26, .2);
    awning(k, .66, -.06, G + .38, .11, C.cream, 0xe6cf9f, .2);
    for (const x of [-.26, -.04, .16]) k.ball(.08, C.leaf, x, top + .1, -.14, .7);
    const stock = [[-.36, C.blue], [-.2, C.pink], [-.04, C.yellow], [.3, C.white], [.44, C.purple]] as const;
    for (const [x, color] of stock) k.cyl(.05, .09, C.metal, x, G, .34, 6).ball(.075, color, x, G + .15, .34);
    k.box(.3, .05, .1, C.timber, -.2, G, .46).ball(.06, C.orange, -.28, G + .09, .46).ball(.06, C.pink, -.12, G + .09, .46);
  },
  'business-center'(k) {
    k.box(.5, 1.2, .44, 0x6f8fc0, .12, G, -.12);
    for (let i = 0; i < 5; i++) k.box(.52, .1, .46, GLOW, .12, G + .12 + i * .22, -.12);
    k.box(.54, .04, .48, C.stone, .12, G + 1.2, -.12);
    k.box(.36, .44, .4, C.cream, -.3, G, -.14);
    pane(k, -.3, G + .14, .07, .26, .18);
    k.ball(.08, C.leaf, -.36, G + .5, -.14, .7).ball(.07, C.leaf, -.22, G + .49, -.2, .7);
    k.add(k.drum(.2, .3, 8), C.white, -.12, G + .2, .3, [0, 0, QUARTER], [.5, 1, 1]);
    k.cyl(.13, .04, C.stone, .3, G, .38).cyl(.1, .015, C.water, .3, G + .04, .38);
    tree(k, -.48, .3, .7);
  },
  'corn-field'(k) {
    k.cyl(.58, .03, C.soil, 0, G);
    for (const z of [-.36, -.14, .08]) {
      for (let x = -.42; x < .2; x += .2) {
        k.cyl(.026, .46, C.leaf, x, G + .03, z, 5).cone(.09, .2, C.leaf, x, G + .24, z, 4);
        k.box(.05, .13, .05, C.yellow, x + .04, G + .28, z + .03).cone(.04, .1, C.yellow, x, G + .46, z, 4);
      }
    }
    house(k, .3, .24, .28, 0xc2473f, C.slate, 'front', .3, .26, G + .03, .16);
    door(k, .3, .405, G + .03, C.white, .16, .16);
    k.cyl(.05, .1, C.timber, .1, G + .03, .44, 6);
    k.box(.5, .02, .02, C.wood, -.26, G + .12, .44);
  },
  stadium(k) {
    k.cyl(.46, .03, 0xc9604d, 0, G, 0, 12).cyl(.36, .035, C.grass, 0, G, 0, 12);
    k.box(.02, .04, .44, C.white, 0, G, 0);
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * Math.PI * 2, x = Math.sin(angle), z = Math.cos(angle);
      const low = i < 2 || i > 10;
      k.box(.3, low ? .16 : .3, .12, C.cream, x * .55, G, z * .55, angle);
      k.add(k.bar(.28, .04, .16), C.navy, x * .47, G + (low ? .1 : .19), z * .5, [low ? .5 : .75, angle, 0]);
    }
    for (const [x, z] of [[-.44, -.44], [.44, -.44], [-.47, .4], [.47, .4]]) {
      k.cyl(.015, .6, C.steel, x, G, z, 4).box(.1, .06, .04, GLOW, x, G + .6, z, x > 0 ? -.6 : .6);
    }
  },
  'furniture-factory'(k) {
    const top = house(k, .86, .4, .58, C.brick, C.stone, 'flat', .04, -.12);
    for (let i = 0; i < 3; i++) k.gable(.6, .16, .29, C.navy, -.25 + i * .29, top, -.12, QUARTER);
    k.cyl(.07, .62, C.brick, -.44, G, -.3, 6, .055).cyl(.065, .04, C.dark, -.44, G + .62, -.3, 6);
    k.box(.36, .3, .04, 0x5a3f33, .1, G, .17);
    pane(k, -.26, G + .16, .17, .14, .16);
    for (let i = 0; i < 2; i++) k.box(.3, .05, .16, 0xe6bf86, -.3, G + i * .05, .42, .1 * i);
    k.box(.12, .12, .12, 0xe6bf86, .12, G, .44).box(.02, .14, .12, 0xe6bf86, .17, G + .12, .44);
    k.box(.2, .1, .14, 0xe6bf86, .38, G, .4);
  },
  'hamburger-stand'(k) {
    const top = house(k, .62, .34, .46, C.metal, C.steel, 'flat', 0, -.1) + .06;
    k.box(.64, .05, .48, C.red, 0, G + .06, -.1);
    pane(k, 0, G + .15, .11, .44, .14);
    awning(k, .62, 0, G + .32, .11, C.red, C.white, .2);
    k.box(.5, .26, .06, C.red, 0, top, -.12).cyl(.16, .05, C.bun, 0, top + .03, -.07).cyl(.18, .02, C.leaf, 0, top + .08, -.07);
    k.cyl(.17, .05, 0x7a4a35, 0, top + .1, -.07).box(.26, .02, .26, C.yellow, 0, top + .15, -.07, .78).dome(.16, C.bun, 0, top + .17, -.07, 8, .75);
    for (const x of [-.2, 0, .2]) k.cyl(.012, .1, C.steel, x, G, .36, 4).cyl(.045, .03, C.red, x, G + .1, .36, 6);
    lamp(k, -.48, .12, G, .44);
  },
  'shopping-district'(k) {
    house(k, .29, .5, .48, C.cream, C.stone, 'flat', -.3, -.1);
    house(k, .29, .56, .48, C.brick, C.brick, 'front', 0, -.1, G, .16);
    house(k, .29, .48, .48, 0x55679a, 0x414f7a, 'front', .3, -.1, G, .2);
    const fronts = [[-.3, C.navy, C.navy], [0, C.red, C.white], [.3, C.navy, C.cream]] as const;
    for (const [x, a, b] of fronts) {
      door(k, x - .05, .14, G, C.timber, .09, .2);
      pane(k, x + .07, G + .08, .14, .09, .12);
      pane(k, x, G + .34, .14, .16, .1);
      awning(k, .28, x, G + .27, .14, a, b, .14);
    }
    k.ball(.07, C.leaf, -.3, G + .59, -.1, .7);
    lamp(k, -.5, .42, G, .3);
    tree(k, .46, .38, .55);
  },
  winery(k) {
    house(k, .62, .42, .52, 0xd9cdb6, C.terracotta, 'side', -.1, -.16);
    for (const x of [-.26, .06]) k.box(.24, .26, .04, C.dark, x, G, .1).lie(.1, .06, C.timber, x, G + .11, .12, QUARTER);
    k.box(.28, .28, .28, 0xd9cdb6, .34, G + .42, -.22).taper(.38, .2, .38, C.terracotta, .34, G + .7, -.22);
    k.lie(.11, .2, C.timber, -.44, G + .11, .36, QUARTER);
    k.cyl(.1, .14, C.burgundy, .3, G, .36, 8).cyl(.015, .26, C.timber, .3, G + .14, .36, 4).box(.2, .03, .03, C.timber, .3, G + .36, .36);
    cypress(k, -.5, -.36, G, .6);
    cypress(k, .52, .02, G, .44);
    k.ball(.06, C.purple, .04, G + .05, .46).ball(.06, C.purple, .5, G + .05, .34);
  },
  'family-restaurant'(k) {
    house(k, .7, .34, .5, C.brick, C.red, 'hip', -.1, -.16, G, .34);
    for (const x of [-.32, -.1, .12]) pane(k, x, G + .1, .09, .15, .16);
    k.box(.1, .26, .1, C.brick, -.36, G + .46, -.3);
    k.box(.96, .08, .03, C.brick, 0, G, .5).box(.03, .08, .4, C.brick, .47, G, .32);
    parasol(k, -.22, .32, G, C.yellow);
    parasol(k, .2, .32, G, C.yellow);
    k.box(.2, .09, .08, C.red, -.22, G, .18).box(.2, .09, .08, C.red, .2, G, .18);
    tree(k, .36, -.24, .85);
  },
  'apple-orchard'(k) {
    k.cyl(.58, .03, C.grass, 0, G);
    for (const [x, z] of [[-.28, -.22], [.26, -.26], [-.3, .22], [.22, .2]]) {
      k.cyl(.04, .22, C.timber, x, G + .03, z, 5).ball(.2, C.leaf, x, G + .4, z);
      for (let i = 0; i < 5; i++) {
        const angle = i * 1.4 + x * 3;
        k.ball(.04, C.red, x + Math.sin(angle) * .16, G + .36 + (i % 3) * .06, z + Math.abs(Math.cos(angle)) * .15 + .03);
      }
    }
    k.cyl(.07, .08, C.wood, 0, G + .03, .44, 6).ball(.045, C.red, -.02, G + .13, .44).ball(.045, C.red, .03, G + .13, .46);
    k.box(.9, .02, .02, C.wood, 0, G + .12, -.5);
  },
  'food-warehouse'(k) {
    house(k, .86, .4, .54, C.beige, C.navy, 'side', -.04, -.14, G, .22);
    k.box(.5, .08, .2, C.beige, -.04, G + .6, -.14).box(.56, .03, .26, C.navy, -.04, G + .68, -.14);
    for (const x of [-.32, -.06, .2]) {
      k.box(.2, .24, .04, C.dark, x, G, .13);
      k.slab(.22, .03, .12, C.navy, x, G + .3, .19, .5);
    }
    crate(k, -.36, .36, G, .15, C.wood, C.red);
    crate(k, -.18, .36, G, .15, C.wood, C.leaf);
    crate(k, 0, .36, G, .15, C.wood, C.orange);
    k.box(.3, .26, .22, C.white, .3, G + .05, .42).box(.12, .18, .2, C.white, .5, G + .05, .42).box(.03, .08, .18, GLOW, .565, G + .14, .42);
    for (const x of [.22, .48]) k.lie(.05, .24, C.dark, x, G + .05, .42, QUARTER);
  },
  mine(k) {
    k.cone(.5, .74, C.rock, -.08, G, -.1, 7).cone(.3, .44, 0x8f8b83, .3, G, -.2, 6);
    k.ball(.12, 0x86b866, -.2, G + .5, -.08, .5).ball(.1, 0x86b866, .28, G + .38, -.2, .5);
    k.box(.24, .26, .2, 0x2f2a2a, -.06, G, .22);
    k.box(.05, .32, .08, C.wood, -.2, G, .32).box(.05, .32, .08, C.wood, .08, G, .32).box(.38, .05, .09, C.wood, -.06, G + .32, .32);
    k.box(.03, .02, .24, C.steel, -.12, G, .48).box(.03, .02, .24, C.steel, 0, G, .48);
    k.box(.2, .1, .16, C.timber, -.06, G + .04, .5);
    k.ball(.06, 0x7f8aa3, -.09, G + .17, .5).ball(.05, 0x9aa5bd, -.01, G + .16, .52).ball(.045, C.gold, -.05, G + .2, .47);
    k.box(.05, .07, .04, GLOW, .16, G + .26, .36);
  },

  airport(k) {
    k.box(1.7, .02, .36, C.slate, 0, L, .56);
    for (let x = -.7; x < .8; x += .28) k.box(.14, .025, .04, C.white, x, L, .56);
    k.box(1, .26, .46, C.beige, -.28, L, -.32);
    k.add(k.drum(.25, 1, 10), C.navy, -.28, L + .26, -.32, [0, 0, QUARTER], [.7, 1, 1]);
    pane(k, -.28, L + .06, -.08, .86, .16);
    k.box(.3, .1, .1, C.stone, .26, L + .12, -.04);
    k.cyl(.09, .86, C.beige, .64, L, -.36).cyl(.14, .15, GLOW, .64, L + .86, -.36, 8, .2).cyl(.22, .05, C.stone, .64, L + 1.01, -.36);
    k.cyl(.012, .22, C.steel, .64, L + 1.06, -.36, 4);
    k.lie(.075, .54, C.white, -.16, L + .14, .56).ball(.075, C.white, .12, L + .14, .56);
    k.box(.16, .02, .62, C.white, -.14, L + .13, .56).box(.03, .16, .1, C.red, -.4, L + .17, .56).box(.1, .02, .26, C.red, -.4, L + .19, .56);
    tree(k, -.86, -.3, .7, 'round', L);
  },
  'amusement-park'(k) {
    const hub = L + .86;
    k.hoop(.6, .03, C.red, 0, hub, -.3).hoop(.44, .015, C.cream, 0, hub, -.3);
    for (let i = 0; i < 4; i++) k.add(k.bar(.02, 1.2, .02), C.cream, 0, hub, -.3, [0, 0, i * Math.PI / 4]);
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      k.box(.1, .09, .1, i % 2 ? C.navy : C.red, Math.sin(angle) * .6, hub - .1 + Math.cos(angle) * .6, -.3);
    }
    k.add(k.bar(.045, .98, .045), C.red, -.2, L + .45, -.36, [0, 0, -.24]).add(k.bar(.045, .98, .045), C.red, .2, L + .45, -.36, [0, 0, .24]);
    k.ball(.07, C.yellow, 0, hub, -.26);
    k.cyl(.26, .05, C.cream, -.52, L, .36).cyl(.02, .3, C.gold, -.52, L + .05, .36, 5).cone(.3, .16, C.red, -.52, L + .35, .36, 8);
    for (let i = 0; i < 4; i++) k.box(.05, .1, .08, i % 2 ? C.white : C.brass, -.52 + Math.sin(i * QUARTER) * .17, L + .1, .36 + Math.cos(i * QUARTER) * .17);
    k.cyl(.22, .2, C.white, .56, L, .36).cone(.28, .24, C.red, .56, L + .2, .36, 8).box(.1, .06, .01, C.navy, .61, L + .5, .36);
    for (const x of [-.14, .14]) k.box(.08, .34, .08, C.navy, x, L, .74).cone(.07, .1, C.red, x, L + .34, .74, 4);
    k.box(.36, .06, .06, C.cream, 0, L + .26, .74);
  },
  charterhouse(k) {
    k.box(1.5, .06, .9, C.stone, 0, L, -.1).box(.5, .05, .3, C.stone, 0, L, .46).box(.4, .05, .2, C.stone, 0, L + .05, .44);
    k.box(1.4, .44, .56, C.cream, 0, L + .06, -.22).box(1.44, .05, .6, C.stone, 0, L + .5, -.22);
    for (const x of [-.52, -.34, .34, .52]) pane(k, x, L + .2, .06, .08, .2);
    k.box(.5, .5, .3, C.cream, 0, L + .06, .12);
    columns(k, 4, .4, .4, L + .1, .3);
    k.box(.54, .05, .36, C.stone, 0, L + .5, .14).gable(.36, .16, .54, C.cream, 0, L + .55, .14, QUARTER);
    k.cyl(.24, .18, C.cream, 0, L + .55, -.22, 8).dome(.24, C.navy, 0, L + .73, -.22, 8).cyl(.05, .12, C.cream, 0, L + .95, -.22, 6).cone(.06, .1, C.navy, 0, L + 1.07, -.22);
    for (const x of [-.6, .6]) k.cyl(.01, .4, C.steel, x, L + .55, -.22, 4).box(.14, .09, .012, C.navy, x + .08, L + .84, -.22);
    for (const x of [-.14, .14]) k.box(.07, .22, .02, C.navy, x, L + .2, .28);
    cypress(k, -.84, .3, L, .5);
    cypress(k, .84, .3, L, .5);
    k.ball(.1, C.blue, -.5, L + .06, .36, .7).ball(.1, C.blue, .5, L + .06, .36, .7);
  },
  'exhibit-hall'(k) {
    k.box(1.36, .5, .7, GLOW, 0, L, -.14);
    k.add(k.drum(.5, 1.6, 12), C.cream, 0, L + .5, -.14, [0, 0, QUARTER], [.42, 1, 1.04]);
    for (const x of [-.6, -.2, .2, .6]) {
      k.add(k.bar(.05, .56, .05), C.wood, x - .07, L + .27, .24, [0, 0, .22]);
      k.add(k.bar(.05, .56, .05), C.wood, x + .07, L + .27, .24, [0, 0, -.22]);
    }
    k.box(.3, .26, .04, C.cream, 0, L, .23);
    for (const [x, color] of [[-.86, C.navy], [-.7, C.red], [.7, C.red], [.86, C.navy]] as const) {
      k.cyl(.012, .56, C.steel, x, L, .5, 4).box(.1, .34, .012, color, x, L + .2, .5);
    }
    k.box(1.1, .03, .3, C.stone, 0, L, .5);
    k.ball(.09, C.leaf, -.5, L + .06, .62, .7).ball(.09, C.leaf, .5, L + .06, .62, .7);
  },
  'farmers-market'(k) {
    for (const x of [-.56, 0, .56]) for (const z of [-.5, .1]) k.box(.07, .56, .07, C.wood, x, L, z);
    k.gable(1.4, .44, .96, C.terracotta, 0, L + .56, -.2);
    k.box(1.3, .06, .06, C.wood, 0, L + .5, .1);
    for (const [x, a] of [[-.84, C.cream], [.84, C.sage]] as const) {
      k.add(k.bar(.4, .03, .62), a, x, L + .46, -.2, [0, 0, x < 0 ? .45 : -.45]);
      k.box(.04, .34, .04, C.wood, x * 1.18, L, -.44).box(.04, .34, .04, C.wood, x * 1.18, L, .04);
    }
    const produce = [C.red, C.leaf, C.orange, C.yellow, C.red, C.leaf];
    produce.forEach((color, i) => crate(k, -.62 + i * .25, .34, L, .2, C.wood, color));
    for (const [x, color] of [[-.3, C.orange], [.1, C.leaf], [.4, C.red]] as const) crate(k, x, -.2, L, .22, C.wood, color);
    k.cyl(.1, .14, C.terracotta, 0, L, .66, 6, .08).ball(.14, C.sage, 0, L + .26, .66);
    crate(k, -.76, .62, L, .17, C.wood, C.yellow);
  },
  forge(k) {
    for (const x of [-.66, .1]) for (const z of [-.5, .2]) k.box(.08, .5, .08, C.timber, x, L, z);
    k.box(.8, .4, .06, C.timber, -.28, L, -.5);
    k.gable(1, .36, .92, C.slate, -.28, L + .5, -.15);
    k.box(.5, .3, .4, C.rock, -.28, L, -.28).box(.26, .18, .05, 0xff8f3f, -.28, L + .06, -.07).box(.16, .1, .06, C.yellow, -.28, L + .06, -.065);
    k.box(.3, 1.3, .3, C.brick, -.28, L + .3, -.36).box(.36, .07, .36, C.dark, -.28, L + 1.6, -.36);
    k.ball(.12, C.white, -.22, L + 1.78, -.36).ball(.09, C.white, -.1, L + 1.94, -.36);
    house(k, .44, .3, .5, C.timber, C.slate, 'side', .46, -.2, L, .2);
    k.cyl(.09, .13, C.timber, -.3, L, .5).box(.24, .07, .1, C.dark, -.3, L + .13, .5).box(.12, .04, .06, C.dark, -.3, L + .2, .5);
    k.cyl(.1, .2, C.timber, .6, L, .46, 8).cyl(.1, .2, C.timber, .38, L, .54, 8);
    k.ball(.09, C.dark, .14, L + .05, .56).ball(.07, 0x5a5e68, .04, L + .04, .64);
  },
  'french-restaurant'(k) {
    k.box(1.1, .68, .7, C.cream, 0, L, -.14).taper(1.2, .32, .8, C.slate, 0, L + .68, -.14, .7);
    for (const x of [-.3, 0, .3]) k.box(.16, .2, .1, C.cream, x, L + .7, .2).gable(.2, .08, .14, C.slate, x, L + .9, .2, QUARTER);
    for (const x of [-.3, 0, .3]) pane(k, x, L + .74, .24, .09, .12);
    k.box(.1, .26, .1, C.brick, .36, L + .92, -.3);
    door(k, 0, .22, L, C.timber, .18, .3);
    for (const x of [-.36, .36]) {
      pane(k, x, L + .08, .22, .22, .2);
      awning(k, .34, x, L + .34, .22, C.burgundy, C.burgundy, .18);
      pane(k, x, L + .44, .22, .16, .16);
    }
    for (const x of [-.52, .52]) k.cyl(.02, .1, C.dark, x, L, .58, 4).cyl(.1, .03, C.white, x, L + .1, .58).cyl(.04, .1, C.wood, x + .16, L, .6, 5);
    for (const x of [-.16, .16]) k.cyl(.05, .07, C.terracotta, x, L, .3, 6).cone(.06, .18, C.pine, x, L + .07, .3);
    lamp(k, -.8, .2, L);
  },
  'launch-pad'(k) {
    k.box(1.3, .08, 1.2, C.rock, 0, L, 0).taper(.7, .16, .7, C.stone, 0, L + .08, 0, .6);
    k.cyl(.12, .1, C.dark, 0, L + .24, 0, 8, .09).cyl(.15, .96, C.white, 0, L + .34, 0).cone(.15, .34, C.white, 0, L + 1.3, 0, 8);
    k.cyl(.155, .06, C.red, 0, L + 1.16, 0).cyl(.155, .05, C.dark, 0, L + .8, 0);
    for (const x of [-.2, .2]) k.cyl(.06, .46, C.white, x, L + .3, 0, 6).cone(.06, .12, C.red, x, L + .76, 0, 6);
    k.box(.2, 1.5, .2, 0xd9523f, .46, L + .08, -.1);
    for (let i = 0; i < 5; i++) k.box(.24, .03, .24, C.yellow, .46, L + .3 + i * .28, -.1);
    for (const y of [.7, 1.2]) k.box(.24, .04, .06, C.steel, .28, L + y, -.1);
    k.box(.3, .2, .3, C.stone, -.5, L + .08, -.4).lie(.03, .3, 0xd9523f, -.5, L + .2, -.2, QUARTER);
    for (const [x, z] of [[-.56, .44], [.56, .46]]) k.cyl(.014, .5, C.steel, x, L + .08, z, 4).box(.1, .07, .04, GLOW, x, L + .58, z);
  },
  'loan-office'(k) {
    k.box(1.34, .08, 1.02, C.stone, 0, L, 0).box(.5, .07, .2, C.stone, 0, L + .08, .46);
    k.box(1.06, .6, .7, C.cream, 0, L + .08, -.1);
    columns(k, 4, .9, .6, L + .08, .34);
    k.box(1.18, .07, .96, C.cream, 0, L + .68, -.02).gable(.96, .28, 1.18, C.copper, 0, L + .75, -.02, QUARTER);
    k.gable(.02, .22, .9, C.cream, 0, L + .75, .465, QUARTER).lie(.08, .04, C.gold, 0, L + .84, .48, QUARTER, 10);
    door(k, 0, .26, L + .08, C.timber, .2, .36);
    for (const x of [-.34, .34]) pane(k, x, L + .26, .26, .1, .26);
    for (const x of [-.56, .56]) k.cone(.08, .24, C.pine, x, L + .08, .42);
  },
  'moving-company'(k) {
    house(k, .86, .44, .6, C.beige, C.navy, 'side', .24, -.4, L, .24);
    k.box(.34, .32, .04, C.dark, .06, L, -.09);
    pane(k, .48, L + .14, -.09, .22, .16);
    k.box(.56, .4, .36, 0xd9793f, -.4, L + .1, .1).box(.22, .28, .34, 0xe9a23b, -.82, L + .1, .1).box(.04, .1, .28, GLOW, -.935, L + .24, .1);
    for (const x of [-.78, -.3]) k.lie(.08, .4, C.dark, x, L + .08, .1, QUARTER);
    k.add(k.bar(.34, .03, .3), C.steel, .02, L + .08, .1, [0, 0, -.3]);
    crate(k, .3, .34, L, .2, 0xd9aa70);
    crate(k, .52, .4, L, .17, 0xd9aa70);
    crate(k, .32, .35, L + .17, .15, 0xe6bf86);
    crate(k, 0, .58, L, .16, 0xd9aa70);
    k.box(.22, .12, .2, C.cream, .66, L, .62).box(.22, .16, .05, C.cream, .66, L + .12, .54);
    tree(k, -.3, -.66, .9, 'round', L);
  },
  museum(k) {
    k.box(1.7, .06, 1.2, C.stone, 0, L, 0).box(.9, .05, .4, C.stone, .2, L + .06, .5);
    k.box(.9, .9, .7, 0xc9653f, -.28, L + .06, -.24).box(.6, .66, .62, 0xd97a4f, .46, L + .06, -.2);
    k.box(.5, .56, .04, GLOW, .46, L + .08, .12);
    for (const x of [.3, .62]) k.box(.02, .56, .05, C.dark, x, L + .08, .12);
    k.box(.96, .06, .76, 0xa9512f, -.28, L + .96, -.24);
    k.cyl(.01, .6, C.steel, -.62, L + .06, .16, 4).box(.12, .4, .012, C.cream, -.54, L + .22, .16);
    k.box(.3, .12, .26, C.stone, -.16, L + .06, .46).hoop(.17, .06, C.cream, -.16, L + .38, .46, .5);
    tree(k, -.8, .5, .8, 'round', L);
    tree(k, .9, .46, .8, 'round', L);
  },
  observatory(k) {
    k.dome(.96, 0x9dcf6c, 0, L, 0, 10, .22);
    k.cyl(.46, .44, C.stone, 0, L + .14, -.12, 10).cyl(.5, .05, C.cream, 0, L + .58, -.12, 10).dome(.46, C.metal, 0, L + .63, -.12, 10);
    k.box(.16, .08, .5, C.dark, .04, L + .98, .04);
    k.add(k.drum(.05, .5, 8, .07), C.brass, .08, L + 1.04, .18, [1.05, 0, -.2]);
    door(k, 0, .34, L + .16, C.timber, .14, .24);
    k.add(k.bar(.2, .03, .46), C.cream, 0, L + .14, .58, [.3, 0, 0]);
    tree(k, -.74, .1, 1, 'pine', L);
    tree(k, .76, .2, .7, 'pine', L);
    rock(k, -.4, .62, .7, L + .06);
    k.ball(.12, C.leaf, .5, L + .12, .56, .6);
  },
  park(k) {
    k.cyl(1.04, .02, C.grass, 0, L, 0, 12);
    k.add(k.bar(.2, .014, 1.2), C.sand, -.28, L + .02, .34, [0, .5, 0]);
    k.cyl(.44, .02, C.water, .32, L + .012, .24, 9).cyl(.07, .014, C.leaf, .44, L + .03, .36, 6);
    k.add(k.drum(.2, .16, 8), C.stone, .3, L + .04, -.14, [0, 0, QUARTER], [.5, 1, 1]);
    for (const [x, z, size] of [[-.5, -.46, 1.5], [.5, -.56, 1.4], [.06, -.7, 1.1]]) {
      k.cyl(.07 * size, .3 * size, C.timber, x, L, z, 5).ball(.26 * size, C.leaf, x, L + .46 * size, z).ball(.18 * size, 0x86cf74, x + .16 * size, L + .36 * size, z + .08);
    }
    k.box(.24, .04, .09, C.timber, -.1, L + .1, .56, .5).box(.24, .1, .02, C.timber, -.13, L + .12, .52, .5);
    lamp(k, -.5, .2, L, .44);
    for (const [x, z] of [[-.74, .2], [-.6, .34], [.76, .5]]) k.ball(.05, C.white, x, L + .05, z);
    rock(k, -.2, .14, .5, L);
  },
  publisher(k) {
    const top = house(k, 1, .96, .66, C.cream, C.stone, 'flat', -.1, -.24, L);
    for (const y of [.42, .7]) for (const x of [-.44, -.21, .02, .25]) {
      k.box(.15, .18, .03, C.navy, x, L + y - .01, .085);
      pane(k, x, L + y, .09, .11, .14);
    }
    k.box(1.04, .04, .7, C.stone, -.1, L + .34, -.24);
    door(k, -.38, .09, L, C.navy, .16, .28);
    k.box(.5, .26, .04, C.dark, .1, L, .09);
    awning(k, .56, .1, L + .3, .09, C.navy, C.navy, .22);
    k.box(.1, .2, .1, C.brick, -.44, top + .06, -.4);
    crate(k, -.1, .34, L, .18, C.wood);
    crate(k, .42, .36, L, .2, C.wood);
    for (let i = 0; i < 3; i++) k.box(.18, .06, .14, i % 2 ? C.cream : C.white, .14, L + i * .06, .4, i * .2);
    k.cyl(.06, .1, C.terracotta, -.66, L, .16, 6).ball(.12, C.leaf, -.66, L + .24, .16);
  },
  'radio-tower'(k) {
    const widths = [.52, .34, .2, .26, .12, .06];
    k.cyl(.56, .05, C.stone, 0, L, 0, 8);
    for (let i = 0; i < 2; i++) k.taper(widths[i], .5, widths[i], i % 2 ? C.white : C.red, 0, L + .05 + i * .5, 0, widths[i + 1] / widths[i]);
    k.cyl(.26, .06, C.white, 0, L + 1.05, 0, 10).cyl(.22, .12, GLOW, 0, L + 1.11, 0, 10).cyl(.27, .05, C.red, 0, L + 1.23, 0, 10);
    for (let i = 0; i < 3; i++) k.taper(widths[3] - i * .07, .3, widths[3] - i * .07, i % 2 ? C.white : C.red, 0, L + 1.28 + i * .3, 0, .7);
    k.cyl(.012, .34, C.steel, 0, L + 2.18, 0, 4).box(.06, .06, .06, GLOW, 0, L + 2.5, 0);
    k.add(k.drum(.02, .05, 8, .1), C.white, .24, L + .9, .1, [.9, 0, -.6]);
    house(k, .3, .2, .26, C.cream, C.red, 'flat', 0, .4, L);
    tree(k, -.74, .1, .9, 'round', L);
    tree(k, .76, -.1, .8, 'round', L);
    k.ball(.1, C.leaf, .6, L + .06, .5, .6).ball(.1, C.leaf, -.56, L + .06, .54, .6);
    lamp(k, -.36, .66, L, .3);
  },
  'shopping-mall'(k) {
    k.cyl(1.06, .03, C.stone, 0, L, 0, 12);
    k.box(1.7, .44, .6, C.cream, 0, L, -.34).box(1.74, .05, .64, C.stone, 0, L + .44, -.34);
    k.cyl(.56, .5, C.cream, 0, L, -.2, 12).cyl(.6, .05, C.stone, 0, L + .5, -.2, 12).dome(.54, GLOW, 0, L + .55, -.2, 10, .7);
    k.box(.4, .4, .5, C.cream, 0, L, .22).add(k.drum(.2, .5, 10), GLOW, 0, L + .4, .22, [QUARTER, 0, 0]);
    k.box(.24, .34, .04, GLOW, 0, L, .47);
    for (const x of [-.62, .62]) {
      pane(k, x, L + .08, -.03, .34, .22);
      k.box(.05, .44, .05, C.navy, x - .22, L, -.03).box(.05, .44, .05, C.navy, x + .22, L, -.03);
    }
    k.cyl(.2, .06, C.stone, 0, L + .03, .74, 10).cyl(.16, .02, C.water, 0, L + .09, .74, 10).cyl(.03, .16, C.stone, 0, L + .09, .74, 5).cyl(.08, .02, C.stone, 0, L + .25, .74, 6);
    for (const x of [-.44, .44]) k.box(.2, .04, .08, C.timber, x, L + .1, .6, x < 0 ? .4 : -.4);
    for (const x of [-.8, .8]) k.ball(.1, C.pink, x, L + .08, .3, .7).cone(.08, .2, C.pine, x * 1.08, L + .03, .1);
  },
  'soda-bottling-plant'(k) {
    const top = house(k, 1, .5, .66, C.cream, C.navy, 'front', .1, -.14, L, .34);
    k.lie(.15, .04, C.navy, .1, top + .12, .2, QUARTER, 10).box(.05, .14, .03, C.white, .1, top + .04, .225).box(.025, .07, .03, C.white, .1, top + .17, .225);
    k.box(.5, .04, .04, C.navy, .1, L + .3, .2);
    pane(k, -.2, L + .08, .19, .26, .18);
    k.box(.36, .24, .04, C.dark, .3, L, .19);
    for (let i = 0; i < 4; i++) k.cyl(.022, .09, C.orange, .18 + i * .08, L + .06, .22, 5);
    for (let i = 0; i < 5; i++) k.cyl(.09 - i * .005, .22, i % 2 ? C.white : C.red, -.62, L + i * .22, -.3, 8);
    for (const [x, h] of [[.72, .8], [.9, .66]]) k.cyl(.11, h, C.metal, x, L, -.4).cone(.11, .1, C.metal, x, L + h, -.4, 8);
    k.lie(.025, .24, C.steel, .72, L + .5, -.26, QUARTER);
    for (const [x, z] of [[.56, .44], [.76, .5]]) {
      k.box(.2, .12, .16, C.wood, x, L, z);
      for (const dx of [-.05, .05]) k.cyl(.025, .08, C.orange, x + dx, L + .12, z, 5);
    }
    k.box(.2, .12, .16, C.wood, .6, L + .12, .45);
  },
  'tech-startup'(k) {
    k.box(.96, .04, .7, C.stone, 0, L + .34, -.1).box(1, .04, .74, C.wood, 0, L + .72, -.1);
    k.box(.88, .34, .62, GLOW, 0, L, -.1).box(.88, .34, .62, GLOW, 0, L + .38, -.1);
    for (const x of [-.46, -.15, .15, .46]) k.box(.05, .72, .05, C.wood, x, L, .21);
    for (const x of [-.46, .46]) k.box(.05, .72, .05, C.wood, x, L, -.41);
    door(k, -.3, .215, L, C.dark, .14, .28);
    k.box(.36, .03, .24, C.dark, -.3, L + .32, .34);
    for (const x of [-.36, -.14, .08]) k.ball(.1, C.leaf, x, L + .82, -.2, .7);
    k.ball(.09, 0x86cf74, -.44, L + .7, .22, 1.3);
    dish(k, .3, L + .76, -.2, .13, .9);
    k.cyl(.01, .2, C.steel, .42, L + .76, -.3, 3);
    k.hoop(.07, .012, C.dark, .5, L + .08, .46).hoop(.07, .012, C.dark, .7, L + .08, .46).box(.2, .012, .012, C.red, .6, L + .13, .46);
    k.cyl(.08, .1, C.stone, -.66, L, .3, 6).ball(.14, C.leaf, -.66, L + .24, .3);
  },
  temple(k) {
    k.box(1.3, .16, 1, C.rock, 0, L, -.2).box(.44, .05, .3, C.stone, 0, L, .44).box(.44, .05, .2, C.stone, 0, L + .05, .4).box(.44, .06, .12, C.stone, 0, L + .1, .36);
    k.box(.96, .3, .6, 0xa8543f, 0, L + .16, -.22).taper(1.36, .2, 1, 0x4d5568, 0, L + .46, -.22, .56);
    k.box(.62, .16, .4, 0xa8543f, 0, L + .66, -.22).taper(1.04, .26, .78, 0x4d5568, 0, L + .82, -.22, .3);
    k.box(.5, .04, .06, 0x4d5568, 0, L + 1.08, -.22);
    for (const x of [-.4, -.14, .14, .4]) k.cyl(.035, .3, 0x7a3b2c, x, L + .16, .1, 6);
    k.box(.24, .22, .04, C.navy, 0, L + .16, .09).box(.06, .06, .05, C.white, 0, L + .28, .095);
    for (const x of [-.44, .44]) k.cyl(.05, .16, C.stone, x, L, .56, 5).box(.1, .1, .1, GLOW, x, L + .16, .56).taper(.18, .08, .18, C.stone, x, L + .26, .56);
    k.cyl(.04, .3, C.timber, .8, L, .3, 5).ball(.2, C.pink, .8, L + .44, .3).ball(.14, 0xfbc4d0, .7, L + .36, .4);
    tree(k, -.82, -.1, 1.1, 'pine', L);
  },
  'tv-station'(k) {
    const top = house(k, 1, .5, .7, 0xcf6d4c, C.stone, 'flat', -.14, -.24, L) + .06;
    k.box(.5, .3, .5, 0xcf6d4c, -.3, top, -.3);
    k.box(.36, .4, .24, 0x4f6fa3, -.14, L, .2).box(.3, .3, .04, GLOW, -.14, L + .04, .31).box(.42, .04, .3, 0x4f6fa3, -.14, L + .4, .22);
    for (const x of [-.52, .2]) pane(k, x, L + .2, .115, .2, .14);
    dish(k, -.34, top + .3, -.3, .2, 1);
    dish(k, .06, top, -.3, .13, .9);
    for (let i = 0; i < 5; i++) k.taper(.2 - i * .034, .22, .2 - i * .034, i % 2 ? C.white : C.red, .26, top + i * .22, -.44, .8);
    k.cyl(.01, .2, C.steel, .26, top + 1.1, -.44, 3).box(.05, .05, .05, GLOW, .26, top + 1.3, -.44);
    k.box(.42, .2, .24, C.white, .5, L + .06, .56).box(.14, .15, .22, 0x4f6fa3, .76, L + .06, .56).box(.44, .05, .25, 0x4f6fa3, .5, L + .1, .56);
    for (const x of [.38, .74]) k.lie(.06, .28, C.dark, x, L + .06, .56, QUARTER);
    tree(k, -.9, .1, .9, 'round', L);
    k.ball(.1, C.leaf, -.6, L + .06, .5, .6);
  },
};

/** One model per card: `MODELS[id](seed)` returns a group standing on the ground at the origin, facing +z. */
export const MODELS: Readonly<Record<string, (seed: number) => THREE.Group>> = Object.fromEntries(
  Object.entries(BUILDERS).map(([id, build]) => {
    const card = CARDS[id];
    const landmark = card.row === 'landmarks';
    const tint = TINT[card.row === 'landmarks' ? 'landmark' : card.color];
    return [id, (seed: number) => {
      const k = new Kit(seed);
      if (landmark) k.cyl(1.12, .06, tint, 0, 0, 0, 12).cyl(1.06, L, C.stone, 0, 0, 0, 12);
      else k.cyl(.635, .05, tint).cyl(.59, G, C.stone);
      build(k);
      return k.build();
    }];
  }),
);

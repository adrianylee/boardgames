import * as THREE from 'three';
import { GLOW, Kit } from './kit.ts';
import type { CityLayout, Lot } from './layout.ts';
import { C, MODEL_SCALE, MODELS, rock, tree } from './models.ts';

/** Height of the grass the buildings stand on; the sea is at zero. */
export const GROUND = .32;
const BEACH = .2;
const STEPS = 44;

export interface Building {
  key: string;
  lot: Lot;
  /** Placed on the lot; hover lifts it. */
  holder: THREE.Group;
  /** The model itself; payout, construction and collapse animate it. */
  model: THREE.Group;
  wreck: { squash: number; lean: number; pitch: number };
}

export interface Palette {
  glass: number;
  lamp: number;
  lit: number;
}

type Edge = (angle: number) => number;

export function seedOf(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return (hash >>> 0) % 100000;
}

function shoreline(r: number, seed: number): Edge {
  return angle => r + .22 * Math.sin(3 * angle + seed) + .15 * Math.sin(5 * angle + seed * 1.7) + .1 * Math.sin(8 * angle + seed * 2.3);
}

const at = (edge: Edge, angle: number, grow: number, y: number) => {
  const radius = edge(angle) + grow;
  return [Math.sin(angle) * radius, y, Math.cos(angle) * radius];
};

/** A flat-topped mound following the shoreline: a cap at `top` and a skirt flaring out down to `bottom`. */
function plateau(edge: Edge, grow: number, top: number, bottom: number, flare: number) {
  const points: number[] = [];
  for (let i = 0; i < STEPS; i++) {
    const a = i / STEPS * Math.PI * 2, b = (i + 1) / STEPS * Math.PI * 2;
    const a1 = at(edge, a, grow, top), b1 = at(edge, b, grow, top);
    const a2 = at(edge, a, grow + flare, bottom), b2 = at(edge, b, grow + flare, bottom);
    points.push(0, top, 0, ...a1, ...b1, ...a1, ...a2, ...b2, ...a1, ...b2, ...b1);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
}

function ribbon(edge: Edge, inner: number, outer: number, y: number) {
  const points: number[] = [];
  for (let i = 0; i < STEPS; i++) {
    const a = i / STEPS * Math.PI * 2, b = (i + 1) / STEPS * Math.PI * 2;
    const a1 = at(edge, a, inner, y), b1 = at(edge, b, inner, y), a2 = at(edge, a, outer, y), b2 = at(edge, b, outer, y);
    points.push(...a1, ...a2, ...b2, ...a1, ...b2, ...b1);
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function landscape(r: number, seed: number) {
  const edge = shoreline(r, seed);
  const k = new Kit(seed + 1);
  k.add(plateau(edge, .85, BEACH, -.7, 1.1), C.sand);
  k.add(plateau(edge, 0, GROUND, BEACH, .14), C.grass);
  // The town square: the first landmark is built in the middle of it.
  k.cyl(2.05, .025, C.sand, 0, GROUND, 0, 14).cyl(1.8, .04, C.stone, 0, GROUND, 0, 14);
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2 + Math.PI / 4;
    const x = Math.sin(angle) * 1.6, z = Math.cos(angle) * 1.6;
    k.cyl(.02, .42, C.dark, x, GROUND, z, 4).box(.09, .09, .09, GLOW, x, GROUND + .42, z);
  }
  const scenery = Math.round(r * 1.7);
  for (let i = 0; i < scenery; i++) {
    const angle = (i + k.random() * .7) / scenery * Math.PI * 2;
    const reach = edge(angle) - .42 - k.random() * .16;
    const x = Math.sin(angle) * reach, z = Math.cos(angle) * reach;
    const pick = k.random();
    if (pick < .42) tree(k, x, z, .8 + k.random() * .5, 'round', GROUND);
    else if (pick < .72) tree(k, x, z, .8 + k.random() * .6, 'pine', GROUND);
    else if (pick < .88) rock(k, x, z, .7 + k.random() * .5, GROUND);
    else k.ball(.2, 0x8fcf63, x, GROUND + .04, z, .5);
  }
  for (let i = 0; i < 4; i++) {
    const angle = k.random() * Math.PI * 2, reach = edge(angle) + .5 + k.random() * 1.1;
    rock(k, Math.sin(angle) * reach, Math.cos(angle) * reach, .8 + k.random() * .8, reach > edge(angle) + .9 ? -.02 : BEACH);
  }
  const berth = k.random() * Math.PI * 2, out = edge(berth) + 2.3;
  const bx = Math.sin(berth) * out, bz = Math.cos(berth) * out;
  k.box(.5, .12, .22, C.timber, bx, .02, bz).box(.02, .5, .02, C.timber, bx, .14, bz).gable(.3, .36, .02, C.white, bx + .02, .2, bz);
  return { scenery: k.build(), edge };
}

export class Island {
  readonly root = new THREE.Group();
  readonly buildings = new Map<string, Building>();
  readonly solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  readonly faded = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: .2, depthWrite: false });
  readonly glow = new THREE.MeshLambertMaterial();
  readonly ground = new THREE.MeshLambertMaterial({ vertexColors: true });
  /** Scorched land drops its vertex colours: darkening alone would leave burnt grass green. */
  readonly ash = new THREE.MeshLambertMaterial();
  readonly smoke = new THREE.Group();
  r = 0;
  charred = 0;
  private land = new THREE.Group();
  private terrain?: THREE.Mesh;
  private palette: Palette = { glass: 0xffffff, lamp: 0, lit: 0 };
  private seed: number;

  constructor(readonly cityId: string, private sea: { shallows: THREE.Material; foam: THREE.Material }) {
    this.seed = seedOf(cityId);
    this.root.add(this.land, this.smoke);
  }

  /** Moves the island to its place in the ocean and regrows the land when the city needs more room. */
  place({ island }: CityLayout) {
    this.root.position.set(island.x, 0, island.z);
    if (island.r === this.r) return false;
    this.r = island.r;
    this.clearLand();
    const { scenery, edge } = landscape(island.r, this.seed);
    for (const mesh of scenery.children as THREE.Mesh[]) {
      if (mesh.name === 'glow') mesh.material = this.glow;
      else this.terrain = mesh;
    }
    this.char(this.charred);
    const shallows = new THREE.Mesh(ribbon(edge, .7, 2.3, .1), this.sea.shallows);
    const foam = new THREE.Mesh(ribbon(edge, .98, 1.16, .115), this.sea.foam);
    shallows.receiveShadow = true;
    this.land.add(scenery, shallows, foam);
    return true;
  }

  /** Scales the land while it settles into a new size. */
  swell(scale: number) {
    this.land.scale.set(scale, 1, scale);
  }

  add(lot: Lot): Building {
    const key = `${lot.cardId}#${lot.copy}`;
    const seed = seedOf(`${this.cityId}:${key}`);
    const model = MODELS[lot.cardId](seed);
    for (const mesh of model.children as THREE.Mesh[]) {
      mesh.material = mesh.name === 'glow' ? this.glow : this.solid;
      mesh.userData.cardId = lot.cardId;
    }
    const holder = new THREE.Group();
    holder.position.set(lot.x, GROUND, lot.z);
    holder.rotation.y = lot.rot;
    holder.scale.setScalar(MODEL_SCALE[lot.landmark ? 'landmark' : 'establishment']);
    holder.add(model);
    this.root.add(holder);
    const building = {
      key, lot, holder, model,
      wreck: { squash: .5 + (seed % 7) * .05, lean: ((seed % 11) - 5) * .05, pitch: ((seed % 13) - 6) * .035 },
    };
    this.buildings.set(key, building);
    if (this.charred === 1) ruin(building, 1);
    return building;
  }

  remove(building: Building) {
    this.buildings.delete(building.key);
    this.root.remove(building.holder);
    for (const mesh of building.model.children as THREE.Mesh[]) mesh.geometry.dispose();
  }

  copies(cardId: string) {
    return [...this.buildings.values()].filter(building => building.lot.cardId === cardId);
  }

  /** The solid meshes the pointer can land on. */
  targets() {
    return [...this.buildings.values()].map(building => building.model.children[0]);
  }

  fade(building: Building, faded: boolean) {
    const body = building.model.children[0] as THREE.Mesh;
    body.material = faded ? this.faded : this.solid;
    body.castShadow = !faded;
    const lights = building.model.children[1];
    if (lights) lights.visible = !faded;
  }

  light(palette: Palette) {
    this.palette = palette;
    this.char(this.charred);
  }

  /** 0 is a living city, 1 is scorched black. Vertex colours are multiplied by the material colour. */
  char(amount: number) {
    this.charred = amount;
    const soot = new THREE.Color(0x2b2726);
    for (const material of [this.solid, this.faded]) material.color.set(0xffffff).lerp(soot, amount);
    if (this.terrain) this.terrain.material = amount > .5 ? this.ash : this.ground;
    this.ground.color.set(0xffffff).lerp(new THREE.Color(0x5a5348), Math.min(1, amount * 2));
    this.ash.color.set(0x4a4540).lerp(new THREE.Color(0x2c2928), Math.max(0, amount * 2 - 1));
    this.glow.color.set(this.palette.glass).lerp(new THREE.Color(0x141313), amount);
    this.glow.emissive.set(this.palette.lamp);
    this.glow.emissiveIntensity = this.palette.lit * (1 - amount);
  }

  private clearLand() {
    for (const child of [...this.land.children]) {
      this.land.remove(child);
      child.traverse(node => (node as THREE.Mesh).geometry?.dispose());
    }
  }

  dispose() {
    this.clearLand();
    for (const building of [...this.buildings.values()]) this.remove(building);
    for (const material of [this.solid, this.faded, this.glow, this.ground, this.ash]) material.dispose();
    this.root.removeFromParent();
  }
}

/** Poses a building somewhere between standing (0) and a flattened, leaning wreck (1). */
export function ruin(building: Building, amount: number) {
  const { model, wreck } = building;
  model.scale.set(1 + amount * .08, 1 - amount * wreck.squash, 1 + amount * .08);
  model.rotation.set(amount * wreck.pitch, 0, amount * wreck.lean);
  model.position.y = -amount * .03;
}

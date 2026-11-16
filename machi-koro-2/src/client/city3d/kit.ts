import * as THREE from 'three';

/** Colour slot for windows and lamps: plain glass by day, lit from inside at night. */
export const GLOW = -1;

interface Part {
  geometry: THREE.BufferGeometry;
  color: number;
  matrix: THREE.Matrix4;
}

type Turn = readonly [number, number, number];

const scratch = new THREE.Color();

function merge(parts: Part[]) {
  const positions: number[] = [];
  const colors: number[] = [];
  const point = new THREE.Vector3();
  for (const part of parts) {
    const flat = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
    const source = flat.getAttribute('position');
    scratch.set(part.color === GLOW ? 0xffffff : part.color);
    for (let index = 0; index < source.count; index++) {
      point.fromBufferAttribute(source, index).applyMatrix4(part.matrix);
      positions.push(point.x, point.y, point.z);
      colors.push(scratch.r, scratch.g, scratch.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  // Unindexed triangles get one normal per face, which is what gives the models their facets.
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Collects coloured primitives and bakes them into at most two meshes (`solid` and `glow`),
 * so a whole building costs one or two draw calls however many pieces it is made of.
 * Every `y` is the bottom of the piece unless noted.
 */
export class Kit {
  private parts: Part[] = [];
  private state: number;

  constructor(seed = 1) {
    this.state = (Math.floor(seed) * 2654435761 + 97) >>> 0 || 1;
  }

  random = () => {
    this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0;
    return this.state / 4294967296;
  };

  add(geometry: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, turn: Turn = [0, 0, 0], scale: Turn = [1, 1, 1]) {
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
      new THREE.Vector3(...scale),
    );
    this.parts.push({ geometry, color, matrix });
    return this;
  }

  /** Raw shapes for pieces that need a free rotation through `add`. */
  bar(w: number, h: number, d: number) {
    return new THREE.BoxGeometry(w, h, d);
  }

  drum(r: number, h: number, sides = 8, top = r) {
    return new THREE.CylinderGeometry(top, r, h, sides);
  }

  box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, ry = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, [0, ry, 0]);
  }

  /** A box tipped around its x axis, centred on `y`: awnings, ramps, solar panels. */
  slab(w: number, h: number, d: number, color: number, x: number, y: number, z: number, tilt: number, ry = 0) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, [tilt, ry, 0]);
  }

  cyl(r: number, h: number, color: number, x = 0, y = 0, z = 0, sides = 8, top = r) {
    return this.add(new THREE.CylinderGeometry(top, r, h, sides), color, x, y + h / 2, z);
  }

  /** A cylinder on its side along x (or z with `ry`), centred on `y`: barrels, logs, pipes. */
  lie(r: number, length: number, color: number, x: number, y: number, z: number, ry = 0, sides = 8) {
    return this.add(new THREE.CylinderGeometry(r, r, length, sides), color, x, y, z, [0, ry, Math.PI / 2]);
  }

  cone(r: number, h: number, color: number, x = 0, y = 0, z = 0, sides = 6) {
    return this.add(new THREE.ConeGeometry(r, h, sides), color, x, y + h / 2, z);
  }

  /** A four-sided roof block: `top` is the size of the upper face relative to the base (0 is a pyramid). */
  taper(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, top = 0) {
    // The quarter turn is baked in before scaling so that w and d stretch the sides, not the diagonals.
    const geometry = new THREE.CylinderGeometry(Math.SQRT1_2 * top, Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4);
    return this.add(geometry, color, x, y + h / 2, z, [0, 0, 0], [w, h, d]);
  }

  /** A faceted blob centred on `y`. */
  ball(r: number, color: number, x = 0, y = 0, z = 0, squash = 1) {
    return this.add(new THREE.IcosahedronGeometry(r, 0), color, x, y, z, [0, 0, 0], [1, squash, 1]);
  }

  dome(r: number, color: number, x = 0, y = 0, z = 0, sides = 8, squash = 1) {
    return this.add(new THREE.SphereGeometry(r, sides, 3, 0, Math.PI * 2, 0, Math.PI / 2), color, x, y, z, [0, 0, 0], [1, squash, 1]);
  }

  /** An upright ring facing the camera, centred on `y`. */
  hoop(r: number, tube: number, color: number, x: number, y: number, z: number, ry = 0) {
    return this.add(new THREE.TorusGeometry(r, tube, 5, 14), color, x, y, z, [0, ry, 0]);
  }

  /** A triangular prism with its ridge along x; pass `ry` of a quarter turn to face a gable forward. */
  gable(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0, ry = 0) {
    const a = w / 2, b = d / 2;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      -a, 0, b, a, 0, b, a, h, 0, -a, 0, b, a, h, 0, -a, h, 0,
      a, 0, -b, -a, 0, -b, -a, h, 0, a, 0, -b, -a, h, 0, a, h, 0,
      -a, 0, -b, -a, 0, b, -a, h, 0,
      a, 0, b, a, 0, -b, a, h, 0,
    ], 3));
    return this.add(geometry, color, x, y, z, [0, ry, 0]);
  }

  build() {
    const group = new THREE.Group();
    const solid = this.parts.filter(part => part.color !== GLOW);
    const glow = this.parts.filter(part => part.color === GLOW);
    for (const [name, parts] of [['solid', solid], ['glow', glow]] as const) {
      if (!parts.length) continue;
      const mesh = new THREE.Mesh(merge(parts));
      mesh.name = name;
      mesh.castShadow = name === 'solid';
      mesh.receiveShadow = name === 'solid';
      group.add(mesh);
    }
    return group;
  }
}

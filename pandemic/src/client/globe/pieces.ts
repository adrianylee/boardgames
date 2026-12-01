// Board pieces as real three.js meshes standing on the globe beside each city: glossy rounded cubes in tidy piles
// (one InstancedMesh per colour), white research stations with red roofs (one InstancedMesh), lathe pawns with a
// role-coloured rim, and soft contact shadows under all of them (one InstancedMesh). Where things stand comes from the
// pure layout in layout.ts; this module owns meshes, lights and the drop, pop, elastic and hop animations.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DISEASES } from '../../data/map.ts';
import type { CityId, Disease } from '../../data/map.ts';
import { DISEASE_GLOW } from './colors.ts';
import { PIECE, PILE_MAX, cubePiles, pawnRow, stationSpot } from './layout.ts';
import type { CubeCounts, Local } from './layout.ts';
import { slerpUnit, surfaceAt, tangentFrame } from './math.ts';
import type { Frame, Vec3 } from './math.ts';

export interface BoardCity { id: CityId; n: Vec3; cubes: CubeCounts; station: boolean }
/** `via` says how a pawn that changed city gets there: hop along the surface, drop in after a teleport arc, or snap. */
export interface BoardPawn { id: string; city: CityId; colour: string; current: boolean; via: 'hop' | 'drop' | 'snap' }

export interface Pieces {
  /** false when this browser could not start WebGL for the pieces layer; the caller then draws flat stand-ins */
  readonly live: boolean;
  /** New board: diff against what stands and animate the difference (instantly when `animate` is false). */
  sync(cities: readonly BoardCity[], pawns: readonly BoardPawn[], animate: boolean): void;
  /**
   * Zoom-dependent fit: marker radius per city in globe units (pieces snap clear of it) and the pawn scale (pawns are
   * boosted when zoomed out so they stay the most visible thing on the map).
   */
  fit(ring: (id: CityId) => number, pawnScale: number): void;
  /**
   * Pose everything for time `now` (ms). 'moving': a piece is animating; 'ambient': only the current pawn's bob and
   * floor ring need more frames; 'idle': nothing changed since the last render.
   */
  tick(now: number): 'idle' | 'ambient' | 'moving';
  /** Pawn base and head-top this frame, for picking and the turn arrow. */
  pawnSpots(): ReadonlyArray<{ id: string; city: CityId; colour: string; current: boolean; base: THREE.Vector3; top: THREE.Vector3 }>;
  setSize(w: number, h: number, dpr: number): void;
  /** Draw the pieces seen through the globe camera; a depth-only globe hides those past the limb. */
  render(camera: THREE.Camera): void;
  dispose(): void;
}

const DROP_MS = 560;
const DROP_STAGGER = 120;
const POP_MS = 720;
const RISE_MS = 1000;
const SINK_MS = 560;
const LAND_MS = 650;
const CUBE_CAP = 64;
const STATION_CAP = 12;
const BLOB_CAP = 320;
const BLOB_R = 1.0015;

const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
const easeOut = (k: number) => 1 - (1 - k) ** 3;
const easeIn = (k: number) => k * k * k;
function bounceOut(k: number): number {
  const n = 7.5625;
  const d = 2.75;
  if (k < 1 / d) return n * k * k;
  if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75;
  if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375;
  return n * (k -= 2.625 / d) * k + 0.984375;
}
const elasticOut = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : 2 ** (-10 * k) * Math.sin(((k * 10 - 0.75) * 2 * Math.PI) / 3) + 1);

/** Adds a view-facing rim glow to a lit material, so pieces separate from the dark globe from any angle. */
function withRim<M extends THREE.MeshPhysicalMaterial>(mat: M, colour: THREE.Color, power: number): M {
  const rim = { value: colour };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.rimColor = rim;
    sh.fragmentShader = `uniform vec3 rimColor;\n${sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n  totalEmissiveRadiance += rimColor * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), ${power.toFixed(1)});`,
    )}`;
  };
  mat.customProgramCacheKey = () => `rim${power}`;
  mat.userData.rim = rim;
  return mat;
}

/** Shade by height: darker toward the floor, a cheap ambient-occlusion fake baked into vertex colours. */
function heightShade(geo: THREE.BufferGeometry, floor: number, h: number, tint: THREE.Color = new THREE.Color(1, 1, 1)): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = floor + (1 - floor) * Math.min(1, Math.max(0, pos.getY(i) / h) ** 0.6);
    col[i * 3] = tint.r * k;
    col[i * 3 + 1] = tint.g * k;
    col[i * 3 + 2] = tint.b * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/** Classic board-game pawn: flared foot, tapered body, collar and a round head. Base at y 0, world units. */
function pawnGeometry(): THREE.BufferGeometry {
  const R = PIECE.pawnR;
  const H = PIECE.pawnH;
  const headR = R * 0.62;
  const headY = H - headR;
  const prof: Array<[number, number]> = [
    [0, 0], [R, 0], [R, H * 0.05], [R * 0.9, H * 0.1], [R * 0.66, H * 0.16], [R * 0.5, H * 0.3], [R * 0.4, H * 0.48],
    [R * 0.36, H * 0.58], [R * 0.6, H * 0.6], [R * 0.62, H * 0.63], [R * 0.36, H * 0.655],
  ];
  const a0 = Math.asin(Math.min(1, (R * 0.36) / headR));
  for (let i = 0; i <= 12; i++) {
    const a = a0 + ((Math.PI - a0) * i) / 12;
    prof.push([Math.sin(a) * headR, headY - Math.cos(a) * headR]);
  }
  const geo = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(Math.max(0, x), y)), 40);
  geo.computeVertexNormals();
  return heightShade(geo, 0.5, H * 0.5);
}

/** White house with a red hip roof and red crosses on two faces, on a pale slab. Base at y 0, world units, one geometry. */
function stationGeometry(): THREE.BufferGeometry {
  const S = PIECE.station;
  const white = new THREE.Color('#f4f8ff');
  const red = new THREE.Color('#e8313a');
  const slab = new THREE.Color('#9fb2c8');
  const part = (g: THREE.BufferGeometry, c: THREE.Color, y: number, floor = 1) => {
    g.translate(0, y, 0);
    const n = g.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const k = floor === 1 ? 1 : floor + (1 - floor) * Math.min(1, g.getAttribute('position').getY(i) / (S * 0.6));
      col.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g.index ? g.toNonIndexed() : g;
  };
  const body = S * 0.8;
  const wall = S * 0.55;
  const roof = new THREE.ConeGeometry(body * 0.78, S * 0.42, 4, 1);
  roof.rotateY(Math.PI / 4);
  const cross: THREE.BufferGeometry[] = [];
  for (const z of [1, -1]) {
    const v = new THREE.BoxGeometry(S * 0.09, S * 0.3, S * 0.02);
    v.translate(0, 0, (z * body) / 2);
    const h = new THREE.BoxGeometry(S * 0.3, S * 0.09, S * 0.02);
    h.translate(0, 0, (z * body) / 2);
    cross.push(part(v, red, S * 0.07 + wall * 0.52), part(h, red, S * 0.07 + wall * 0.52));
  }
  const geo = mergeGeometries([
    part(new THREE.BoxGeometry(S * 1.15, S * 0.07, S * 1.15), slab, S * 0.035),
    part(new THREE.BoxGeometry(body, wall, body), white, S * 0.07 + wall / 2, 0.62),
    part(roof, red, S * 0.07 + wall + S * 0.21),
    ...cross,
  ])!;
  geo.computeVertexNormals();
  return geo;
}

function blobTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.4, 'rgba(0,0,0,0.75)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** placed is false until the first layout puts the piece on its spot; until then it snaps rather than glides. */
interface CubeRec { disease: Disease; level: number; born: number; dying: number; at: Local; to: Local; yaw: number; placed: boolean }
interface StationRec { born: number; dying: number; at: Local; to: Local; placed: boolean }
interface CityRec { id: CityId; frame: Frame; ring: number; cubes: CubeCounts; piles: Record<Disease, CubeRec[]>; station: StationRec | null }
interface PawnRec {
  id: string;
  city: CityId;
  colour: string;
  current: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshPhysicalMaterial;
  /** coloured ring on the ground under the pawn, so it reads from straight above too */
  floor: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  at: Local;
  to: Local;
  placed: boolean;
  hop: { from: Vec3; start: number; dur: number; lift: number } | null;
  land: number | null;
  base: THREE.Vector3;
  top: THREE.Vector3;
}

/**
 * Pieces draw into their own transparent canvas, stacked above the 2D markers and pulses and below the labels, so a
 * neighbouring city's marker never covers a pawn. The globe itself is redrawn here as depth only, for the limb.
 */
export function createPieces(canvas: HTMLCanvasElement, reduced: boolean): Pieces {
  let gl: THREE.WebGLRenderer | null = null;
  try {
    gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    gl.setClearColor(0x000000, 0);
  } catch {
    gl = null;
  }
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  scene.add(root);
  const occluderGeo = new THREE.SphereGeometry(0.9995, 128, 96);
  const occluderMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  const occluder = new THREE.Mesh(occluderGeo, occluderMat);
  occluder.renderOrder = -1;
  scene.add(occluder);

  // Lights ride with the camera (copied in render), so pieces are lit the same way from every side of the globe.
  const lights = new THREE.Group();
  lights.matrixAutoUpdate = false;
  const hemi = new THREE.HemisphereLight(0xdff3ff, 0x0b1c33, 1.5);
  hemi.position.set(0, 1, 0.3);
  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(-1.2, 2, 1.4);
  const back = new THREE.DirectionalLight(0x9fe8ff, 2.2);
  back.position.set(0.4, 2.5, -4);
  back.target.position.set(0, 0, -1);
  for (const l of [key, back]) lights.add(l.target);
  key.target.position.set(0, 0, -3);
  lights.add(hemi, key, back);
  scene.add(lights);

  let env: THREE.Texture | null = null;
  if (gl) {
    const pm = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    env = pm.fromScene(room, 0.04).texture;
    room.dispose();
    pm.dispose();
  }

  const cubeGeo = new RoundedBoxGeometry(PIECE.cube, PIECE.cube, PIECE.cube, 3, PIECE.cube * 0.16);
  const cubeMats = new Map<Disease, THREE.MeshPhysicalMaterial>();
  const cubeMesh = new Map<Disease, THREE.InstancedMesh>();
  for (const d of DISEASES) {
    const c = DISEASE_GLOW[d];
    const mat = withRim(new THREE.MeshPhysicalMaterial({
      color: c.fill, roughness: d === 'black' ? 0.3 : 0.36, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.16,
      emissive: d === 'black' ? '#3b4256' : c.fill, emissiveIntensity: d === 'black' ? 0.5 : 0.2, envMap: env, envMapIntensity: 0.7,
    }), new THREE.Color(c.glow).multiplyScalar(0.55), 2.6);
    cubeMats.set(d, mat);
    const m = new THREE.InstancedMesh(cubeGeo, mat, CUBE_CAP);
    m.count = 0;
    m.frustumCulled = false;
    root.add(m);
    cubeMesh.set(d, m);
  }

  const stationGeo = stationGeometry();
  const stationMat = withRim(new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3, emissive: '#ffffff', emissiveIntensity: 0.06, envMap: env, envMapIntensity: 0.6,
  }), new THREE.Color('#bdf8ff').multiplyScalar(0.45), 2.4);
  const stationMesh = new THREE.InstancedMesh(stationGeo, stationMat, STATION_CAP);
  stationMesh.count = 0;
  stationMesh.frustumCulled = false;
  root.add(stationMesh);

  const blobTex = blobTexture();
  const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2 });
  const blobMesh = new THREE.InstancedMesh(blobGeo, blobMat, BLOB_CAP);
  blobMesh.count = 0;
  blobMesh.frustumCulled = false;
  blobMesh.renderOrder = 2;
  root.add(blobMesh);

  const pawnGeo = pawnGeometry();
  const ringGeo = new THREE.RingGeometry(0.72, 1, 48).rotateX(-Math.PI / 2);
  const ringMat = () => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.9 });
  const flatMesh = (mat: THREE.MeshBasicMaterial): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> => {
    const m = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(ringGeo, mat);
    m.renderOrder = 3;
    m.matrixAutoUpdate = false;
    root.add(m);
    return m;
  };
  const pulseMat = ringMat();
  pulseMat.blending = THREE.AdditiveBlending;
  const pulseRing = flatMesh(pulseMat);
  pulseRing.visible = false;

  const cities = new Map<CityId, CityRec>();
  const falling: Array<CubeRec & { city: CityId }> = [];
  const sinking: Array<StationRec & { city: CityId }> = [];
  const pawns = new Map<string, PawnRec>();
  let dirty = true;
  let lastTick = 0;
  let pawnScale = 1;

  const cityRec = (id: CityId, n: Vec3): CityRec => {
    let c = cities.get(id);
    if (!c) {
      c = { id, frame: tangentFrame(n), ring: 0.02, cubes: { blue: 0, yellow: 0, black: 0, red: 0 }, piles: { blue: [], yellow: [], black: [], red: [] }, station: null };
      cities.set(id, c);
    }
    return c;
  };

  /** Recompute every target spot. `snap` moves pieces there at once; otherwise they glide in tick(). */
  function layout(snap: boolean) {
    const byCity = new Map<CityId, PawnRec[]>();
    for (const p of pawns.values()) byCity.set(p.city, [...(byCity.get(p.city) ?? []), p]);
    for (const c of cities.values()) {
      for (const s of cubePiles(c.cubes, c.ring)) {
        const r = c.piles[s.disease][s.level];
        if (!r) continue;
        r.to = s.at;
        if (snap || !r.placed) r.at = { ...s.at };
        r.placed = true;
      }
      if (c.station) {
        c.station.to = stationSpot(c.ring);
        if (snap || !c.station.placed) c.station.at = { ...c.station.to };
        c.station.placed = true;
      }
      const row = pawnRow(byCity.get(c.id)?.length ?? 0, c.ring, pawnScale);
      byCity.get(c.id)?.forEach((p, i) => {
        p.to = row[i]!;
        if (snap || !p.placed) p.at = { ...p.to };
        p.placed = true;
      });
    }
    dirty = true;
  }

  function sync(list: readonly BoardCity[], board: readonly BoardPawn[], animate: boolean) {
    const now = performance.now();
    const anim = animate && !reduced;
    for (const b of list) {
      const c = cityRec(b.id, b.n);
      c.cubes = b.cubes;
      let delay = 0;
      for (const d of DISEASES) {
        const stack = c.piles[d];
        const want = Math.min(PILE_MAX, b.cubes[d]);
        while (stack.length > want) {
          const r = stack.pop()!;
          if (anim) falling.push({ ...r, city: c.id, dying: now });
        }
        while (stack.length < want) {
          const level = stack.length;
          const spot: Local = { x: 0, y: 0, z: PIECE.cube * (level + 0.5) };
          stack.push({ disease: d, level, born: anim ? now + delay : -Infinity, dying: Infinity, at: spot, to: spot, yaw: (((level * 7 + d.length * 3) % 5) - 2) * 0.045, placed: false });
          if (anim) delay += DROP_STAGGER;
        }
      }
      if (b.station && !c.station) {
        const s = stationSpot(c.ring);
        c.station = { born: anim ? now : -Infinity, dying: Infinity, at: s, to: s, placed: false };
      } else if (!b.station && c.station) {
        if (anim) sinking.push({ ...c.station, city: c.id, dying: now });
        c.station = null;
      }
    }
    const seen = new Set<string>();
    for (const b of board) {
      seen.add(b.id);
      let p = pawns.get(b.id);
      if (!p) {
        const mat = withRim(new THREE.MeshPhysicalMaterial({
          color: b.colour, vertexColors: true, roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.18, emissive: b.colour, emissiveIntensity: 0.22, envMap: env, envMapIntensity: 0.8,
        }), new THREE.Color(), 2.0);
        const mesh = new THREE.Mesh(pawnGeo, mat);
        mesh.matrixAutoUpdate = false;
        mesh.renderOrder = 1;
        root.add(mesh);
        const zero = { x: 0, y: 0, z: 0 };
        const floor = flatMesh(ringMat());
        p = { id: b.id, city: b.city, colour: b.colour, current: b.current, mesh, mat, floor, at: zero, to: zero, placed: false, hop: null, land: null, base: new THREE.Vector3(), top: new THREE.Vector3() };
        pawns.set(b.id, p);
      }
      p.colour = b.colour;
      p.mat.color.set(b.colour);
      p.mat.emissive.set(b.colour);
      p.floor.material.color.set(b.colour);
      (p.mat.userData.rim as { value: THREE.Color }).value.set(b.colour).lerp(new THREE.Color('#ffffff'), 0.45).multiplyScalar(1.3);
      p.current = b.current;
      if (p.city !== b.city) {
        const from = cities.get(p.city);
        const start = from ? surfaceAt(from.frame, p.at.x, p.at.y) : null;
        p.city = b.city;
        p.placed = false;
        p.hop = null;
        p.land = null;
        if (anim && b.via === 'hop' && start) {
          const to = cities.get(b.city);
          const ang = to ? Math.acos(Math.max(-1, Math.min(1, start[0] * to.frame.up[0] + start[1] * to.frame.up[1] + start[2] * to.frame.up[2]))) : 0;
          p.hop = { from: start, start: now, dur: 500 + 700 * Math.min(1, ang / Math.PI), lift: 0.03 + 1.6 * (0.012 + (0.11 * ang) / Math.PI) };
        } else if (anim && b.via === 'drop') {
          p.land = now;
        }
      }
    }
    for (const [id, p] of pawns) {
      if (seen.has(id)) continue;
      root.remove(p.mesh, p.floor);
      p.mat.dispose();
      p.floor.material.dispose();
      pawns.delete(id);
    }
    layout(false);
  }

  // ---------- per-frame posing ----------
  const m4 = new THREE.Matrix4();
  const e = new THREE.Vector3();
  const s = new THREE.Vector3();
  const nb = new THREE.Vector3();

  /** Matrix for a piece whose base sits at unit normal `b`, raised `z`, turned `yaw` about the normal, scaled. */
  function pose(b: Vec3, z: number, yaw: number, sx: number, sy: number, out: THREE.Matrix4): THREE.Matrix4 {
    const f = tangentFrame(b);
    const c = Math.cos(yaw);
    const si = Math.sin(yaw);
    e.set(f.east[0] * c - f.north[0] * si, f.east[1] * c - f.north[1] * si, f.east[2] * c - f.north[2] * si);
    s.set(-f.north[0] * c - f.east[0] * si, -f.north[1] * c - f.east[1] * si, -f.north[2] * c - f.east[2] * si);
    const r = 1 + z;
    return out.set(
      e.x * sx, b[0] * sy, s.x * sx, b[0] * r,
      e.y * sx, b[1] * sy, s.y * sx, b[1] * r,
      e.z * sx, b[2] * sy, s.z * sx, b[2] * r,
      0, 0, 0, 1,
    );
  }

  let blobs = 0;
  function blob(b: Vec3, size: number) {
    if (blobs >= BLOB_CAP || size <= 0) return;
    blobMesh.setMatrixAt(blobs++, pose(b, BLOB_R - 1, 0, size, 1, m4));
  }

  const glide = (r: { at: Local; to: Local }, k: number): boolean => {
    const dx = r.to.x - r.at.x;
    const dy = r.to.y - r.at.y;
    if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) {
      r.at = { ...r.to };
      return false;
    }
    r.at = { x: r.at.x + dx * k, y: r.at.y + dy * k, z: r.to.z };
    return true;
  };

  function tick(now: number): 'idle' | 'ambient' | 'moving' {
    const dt = lastTick ? Math.min(64, now - lastTick) : 16;
    lastTick = now;
    const k = 1 - Math.exp(-dt / 70);
    let busy = false;
    let ambient = false;
    blobs = 0;

    const counts = new Map<Disease, number>(DISEASES.map((d) => [d, 0]));
    const putCube = (c: CityRec, r: CubeRec, now_: number) => {
      const mesh = cubeMesh.get(r.disease)!;
      const i = counts.get(r.disease)!;
      if (i >= CUBE_CAP) return;
      let lift = 0;
      let sc = 1;
      let sq = 1;
      let yaw = r.yaw;
      if (now_ < r.born) sc = 0;
      else if (now_ - r.born < DROP_MS) {
        const t = (now_ - r.born) / DROP_MS;
        lift = (1 - bounceOut(t)) * 0.1;
        sq = t > 0.3 ? 1 - 0.14 * Math.sin(clamp01((t - 0.3) / 0.7) * Math.PI * 3) * (1 - t) : 1;
        busy = true;
      }
      if (r.dying !== Infinity) {
        const t = clamp01((now_ - r.dying) / POP_MS);
        sc = t < 0.18 ? 1 + 0.45 * (t / 0.18) : 1.45 * (1 - easeIn((t - 0.18) / 0.82));
        lift = easeOut(t) * 0.11;
        yaw += easeOut(t) * 2.6;
        busy = true;
      }
      if (now_ < r.born) busy = true;
      busy = glide(r, k) || busy;
      const b = surfaceAt(c.frame, r.at.x, r.at.y);
      mesh.setMatrixAt(i, pose(b, r.at.z + lift + (sq - 1) * PIECE.cube * 0.5, yaw, sc * (2 - sq), sc * sq, m4));
      counts.set(r.disease, i + 1);
      if (r.level === 0) blob(b, PIECE.cube * 2.1 * sc * Math.max(0.3, 1 - lift * 6));
    };

    for (const c of cities.values()) for (const d of DISEASES) for (const r of c.piles[d]) putCube(c, r, now);
    for (let i = falling.length - 1; i >= 0; i--) {
      const r = falling[i]!;
      if (now - r.dying > POP_MS) {
        falling.splice(i, 1);
        busy = true;
        continue;
      }
      putCube(cities.get(r.city)!, r, now);
    }
    for (const d of DISEASES) {
      const m = cubeMesh.get(d)!;
      m.count = counts.get(d)!;
      m.instanceMatrix.needsUpdate = true;
    }

    let st = 0;
    const putStation = (c: CityRec, r: StationRec) => {
      if (st >= STATION_CAP) return;
      let sc = 1;
      let sink = 0;
      if (now - r.born < RISE_MS) {
        sc = elasticOut(clamp01((now - r.born) / RISE_MS));
        busy = true;
      }
      if (r.dying !== Infinity) {
        const t = clamp01((now - r.dying) / SINK_MS);
        sc = 1 - easeIn(t) * 0.9;
        sink = -t * PIECE.station * 0.4;
        busy = true;
      }
      busy = glide(r, k) || busy;
      const b = surfaceAt(c.frame, r.at.x, r.at.y);
      stationMesh.setMatrixAt(st++, pose(b, sink, 0, Math.max(0.001, sc), Math.max(0.001, sc), m4));
      blob(b, PIECE.station * 2.1 * Math.min(1.2, sc));
    };
    for (const c of cities.values()) if (c.station) putStation(c, c.station);
    for (let i = sinking.length - 1; i >= 0; i--) {
      const r = sinking[i]!;
      if (now - r.dying > SINK_MS) {
        sinking.splice(i, 1);
        busy = true;
        continue;
      }
      putStation(cities.get(r.city)!, r);
    }
    stationMesh.count = st;
    stationMesh.instanceMatrix.needsUpdate = true;

    pulseRing.visible = false;
    for (const p of pawns.values()) {
      const c = cities.get(p.city);
      if (!c) continue;
      busy = glide(p, k) || busy;
      let b = surfaceAt(c.frame, p.at.x, p.at.y);
      let lift = 0;
      if (p.hop) {
        const t = (now - p.hop.start) / p.hop.dur;
        if (t >= 1) p.hop = null;
        else {
          const u = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
          b = slerpUnit(p.hop.from, b, u);
          lift = p.hop.lift * Math.sin(Math.PI * u) + 0.02 * Math.sin(Math.PI * clamp01(t * 1.1));
        }
        busy = true;
      }
      if (p.land !== null) {
        const t = (now - p.land) / LAND_MS;
        if (t >= 1) p.land = null;
        else lift += t < 0.6 ? (1 - easeOut(t / 0.6)) * 0.22 : Math.sin(((t - 0.6) / 0.4) * Math.PI) * 0.018;
        busy = true;
      }
      const bob = p.current && !reduced ? (0.5 + 0.5 * Math.sin(now / 260)) * PIECE.pawnH * pawnScale * 0.08 : 0;
      const grow = pawnScale * (p.current ? 1.1 : 1);
      pose(b, lift + bob, 0, grow, grow, p.mesh.matrix);
      p.mesh.matrixWorldNeedsUpdate = true;
      nb.set(b[0], b[1], b[2]);
      p.base.copy(nb).multiplyScalar(1 + lift);
      p.top.copy(nb).multiplyScalar(1 + lift + bob + PIECE.pawnH * grow);
      blob(b, PIECE.pawnR * pawnScale * 3.6 * Math.max(0.25, 1 - lift * 5));
      const ground = surfaceAt(c.frame, p.at.x, p.at.y);
      pose(p.hop ? b : ground, BLOB_R - 1 + 0.0004, 0, PIECE.pawnR * pawnScale * (p.current ? 1.9 : 1.6), 1, p.floor.matrix);
      p.floor.matrixWorldNeedsUpdate = true;
      if (p.current) {
        pulseMat.color.copy(p.floor.material.color);
        const t = reduced ? 0.4 : (now % 1300) / 1300;
        pose(b, BLOB_R - 1 + 0.0004, 0, PIECE.pawnR * pawnScale * (1.9 + 2.6 * easeOut(t)), 1, pulseRing.matrix);
        pulseMat.opacity = 0.9 * (1 - t);
        pulseRing.visible = true;
        pulseRing.matrixWorldNeedsUpdate = true;
        ambient = !reduced;
      }
    }
    blobMesh.count = blobs;
    blobMesh.instanceMatrix.needsUpdate = true;
    const was = dirty;
    dirty = false;
    return busy || was ? 'moving' : ambient ? 'ambient' : 'idle';
  }

  return {
    live: gl !== null,
    sync,
    fit(ring, scale) {
      let changed = Math.abs(scale - pawnScale) > 1e-4;
      pawnScale = scale;
      for (const c of cities.values()) {
        const r = ring(c.id);
        if (Math.abs(r - c.ring) > 1e-5) {
          c.ring = r;
          changed = true;
        }
      }
      if (changed) layout(true);
    },
    tick,
    pawnSpots: () => [...pawns.values()].map((p) => ({ id: p.id, city: p.city, colour: p.colour, current: p.current, base: p.base, top: p.top })),
    setSize(w, h, dpr) {
      gl?.setPixelRatio(dpr);
      gl?.setSize(w, h, false);
    },
    render(camera) {
      if (!gl) return;
      lights.matrix.copy(camera.matrixWorld);
      lights.matrixWorldNeedsUpdate = true;
      gl.render(scene, camera);
    },
    dispose() {
      scene.remove(root, lights, occluder);
      occluderGeo.dispose();
      occluderMat.dispose();
      for (const m of cubeMesh.values()) m.dispose();
      stationMesh.dispose();
      blobMesh.dispose();
      for (const g of [cubeGeo, stationGeo, blobGeo, pawnGeo, ringGeo]) g.dispose();
      for (const m of [...cubeMats.values(), stationMat, blobMat, pulseMat, ...[...pawns.values()].flatMap((p) => [p.mat, p.floor.material])]) m.dispose();
      blobTex.dispose();
      env?.dispose();
      key.dispose();
      back.dispose();
      hemi.dispose();
      gl?.dispose();
      pawns.clear();
      cities.clear();
    },
  };
}



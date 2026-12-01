// The globe table. three.js draws the warped Earth, routes, travelling arcs and the board pieces (cubes, stations,
// pawns: pieces.ts) standing on the surface beside each city. A 2D canvas on top draws the screen-space layer
// (markers, infection pulses, card beacons, labels, flashes, the turn arrow), so it stays upright and legible from any
// angle. Zooming in pitches the camera toward the horizon so the pieces read as 3D. Rendering runs on demand.
import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { CITIES, CITY_BY_ID, DISEASES, EDGES } from '../../data/map.ts';
import type { CityId, Disease } from '../../data/map.ts';
import type { GameView } from '../../engine/types.ts';
import type { FlashKind, GlobeApi, GlobeCtx, GlobeHandle, mountGlobe as Declared } from './api.ts';
import { DISEASE_GLOW, ROUTE, colourOf } from './colors.ts';
import { seatColourOf } from '../cards/palette.ts';
import { FONT_DISPLAY } from '../fonts.ts';
import { paintEarth } from './land.ts';
import type { Box, LabelItem, Local, PulseRing } from './layout.ts';
import { PIECE, cubePiles, footprint, isCritical, labelPriority, markerRadius, pawnRow, placeLabels, pulseAt, pulseRings, shownCubes, stationSpot } from './layout.ts';
import { CITY_POS, angularDistance, arcLift, discRadiusPx, facing, fitDistance, greatCircle, lonLatToVec, shortestLonDelta, spreadAngles, surfaceAt, tangentFrame } from './math.ts';
import type { Frame, Vec3 } from './math.ts';
import { FLASH, drawBeacon, drawBeam, glowDisc, ring, withAlpha } from './paint.ts';
import { createPieces } from './pieces.ts';
import type { BoardPawn } from './pieces.ts';
import { GLOBE_CSS } from './style.ts';

type ArcKind = Parameters<GlobeHandle['arc']>[2];

const FOV = 35;
/** Closest camera distance from the globe centre. Pieces have real size, so full zoom stops while a city and its neighbours still fit. */
const MIN_DIST = 1.62;
const ZOOM_MIN = 0.8;
const RAD = Math.PI / 180;
/**
 * Camera pitch toward the horizon: modest at the whole-globe view, steep at full zoom. The camera swings about a point
 * PIVOT_MIN of the way from the globe centre to the focus city at the whole-globe view, and about the city itself at
 * full zoom. It aims at the globe centre at the whole-globe view (the globe stays centred, the focus city sits a little
 * north of centre, seen at an angle) and at the city at full zoom (so pieces show their sides).
 */
const TILT_MIN = 22 * RAD;
const TILT = 38 * RAD;
const PIVOT_MIN = 0.3;
const PAWN_BOOST = 1.45;
const PAWN_REAL_ZOOM = 1.8;
/** Below this facing a city is too foreshortened to read; it fades out and an edge marker can take over. */
const LIMB = 0.04;
const LABEL_PX = 20;
const CYAN = '#38d6ff';

const v3 = (v: Vec3) => new THREE.Vector3(v[0], v[1], v[2]);
const ease = (k: number) => 1 - Math.pow(1 - k, 3);
const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const along = (pts: readonly THREE.Vector3[], f: number, out: THREE.Vector3) => {
  const x = clamp(f, 0, 1) * (pts.length - 1);
  const i = Math.min(pts.length - 2, Math.floor(x));
  return out.copy(pts[i]!).lerp(pts[i + 1]!, x - i);
};
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent?: HTMLElement): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls;
  parent?.append(e);
  return e;
};

/** How each travel kind looks: lift multiplies the route arc height, comet is the number of trailing glows. */
const ARC_STYLE: Readonly<Record<Exclude<ArcKind, 'airlift'>, { dur: number; lift: number; colour: string; width: number; comet: number; head: number; dashed: boolean }>> = {
  drive: { dur: 750, lift: 0.5, colour: '#bdf8ff', width: 4, comet: 3, head: 0.05, dashed: false },
  direct: { dur: 1150, lift: 1.3, colour: '#7df9ff', width: 3.5, comet: 9, head: 0.07, dashed: false },
  charter: { dur: 1400, lift: 2.6, colour: '#ffd36b', width: 4.5, comet: 14, head: 0.08, dashed: false },
  shuttle: { dur: 520, lift: 0.9, colour: '#e6fdff', width: 3.5, comet: 2, head: 0.05, dashed: true },
  outbreak: { dur: 800, lift: 0.8, colour: '#ff4a4a', width: 5, comet: 5, head: 0.08, dashed: false },
};
const AIRLIFT_MS = 1500;

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const ATMOS_VERT = `varying vec3 vN; varying vec3 vP;
void main() { vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * p; }`;
const RIM_FRAG = `uniform vec3 color; varying vec3 vN; varying vec3 vP;
void main() { float f = 1.0 - max(dot(normalize(vN), normalize(-vP)), 0.0); gl_FragColor = vec4(color, 1.0) * pow(f, 3.2) * 0.9; }`;
const HALO_FRAG = `uniform vec3 color; varying vec3 vN; varying vec3 vP;
void main() { float f = dot(normalize(vN), normalize(-vP)); float i = pow(clamp(0.62 + f, 0.0, 1.0), 5.0); gl_FragColor = vec4(color, 1.0) * i * 1.1; }`;

interface CityRec {
  id: CityId;
  name: string;
  home: Disease;
  n: Vec3;
  frame: Frame;
  anchor: THREE.Vector3;
  cubes: Record<Disease, number>;
  total: number;
  r: number;
  rings: PulseRing[];
  critical: boolean;
  station: boolean;
  pawns: number;
  /** marker radius in globe units, which the pieces keep clear of */
  ring: number;
  /** refreshed every overlay frame; box bounds the standing pieces on screen */
  sx: number;
  sy: number;
  face: number;
  alpha: number;
  box: Box | null;
}

interface Fx { city: CityId; start: number; dur: number; draw(g: CanvasRenderingContext2D, x: number, y: number, k: number, s: number): void }
interface Anim { start: number; dur: number; tick(k: number): void; end?(): void }

export function mountGlobe(host: HTMLElement, api: GlobeApi): GlobeHandle {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const ac = new AbortController();
  const on = <T extends Event>(t: EventTarget, type: string, fn: (e: T) => void, opts: AddEventListenerOptions = {}) =>
    t.addEventListener(type, fn as EventListener, { ...opts, signal: ac.signal });

  host.classList.add('glb-host');
  const style = document.createElement('style');
  style.textContent = GLOBE_CSS;
  host.append(style);
  // Stacking, bottom to top: globe (WebGL), halos, pulses and markers (2D), pieces (WebGL), labels, arrows, flashes (2D).
  const glCanvas = el('canvas', 'glb-gl', host);
  const under = el('canvas', 'glb-under', host);
  const piecesCanvas = el('canvas', 'glb-pieces', host);
  const top = el('canvas', 'glb-top', host);
  top.tabIndex = 0;
  top.setAttribute('role', 'application');
  top.setAttribute('aria-label', 'Globe. Drag to rotate, wheel or pinch to zoom, arrow keys rotate, plus and minus zoom.');
  const gu = under.getContext('2d')!;
  const g = top.getContext('2d')!;
  const inds = el('div', 'glb-layer', host);
  const ui = el('div', 'glb-layer', host);
  const fallback = el('div', 'glb-fallback', ui);

  // ---------- state ----------
  let view: GameView | null = null;
  let ctx: GlobeCtx = { targets: new Set(), picked: null, cardPulses: new Map(), holdCubes: new Map() };
  let hovered: CityId | null = null;
  const cam = { lon: -40, lat: 24, zoom: 1, vLon: 0, vLat: 0 };
  const shake = { lon: 0, lat: 0 };
  let fitDist = 3.4;
  let pad = { top: 0, right: 0, bottom: 0, left: 0 };
  let cx = 0;
  let cy = 0;
  let W = 1;
  let H = 1;
  let dpr = 1;
  let raf = 0;
  let lastT = 0;
  let lastOverlay = 0;
  let lastCamKey = '';
  let glDirty = true;
  let ringsDirty = true;
  /** screen px per globe unit at the view centre, and how much north-south distances foreshorten there */
  let unitPx = 600;
  let foreshorten = 1;
  let pawnScale = 1;
  let lost = false;
  let focusAnim: Anim | null = null;
  const anims = new Set<Anim>();
  const timers = new Set<number>();
  const fx: Fx[] = [];
  /** when an arc last landed at a city, so the pawn that follows lands instead of gliding the same path again */
  const arrivals = new Map<CityId, number>();

  // ---------- three ----------
  let gl: THREE.WebGLRenderer | null = null;
  try {
    gl = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    gl.setClearColor(0x000000, 0);
  } catch {
    gl = null;
  }
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 200);
  scene.add(camera);

  const earthCanvas = document.createElement('canvas');
  const big = Math.min(window.screen?.width ?? 1920, window.screen?.height ?? 1080) >= 700;
  earthCanvas.width = big ? 4096 : 2048;
  earthCanvas.height = earthCanvas.width / 2;
  if (gl) paintEarth(earthCanvas);
  const earthTex = new THREE.CanvasTexture(earthCanvas);
  earthTex.colorSpace = THREE.SRGBColorSpace;
  if (gl) earthTex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const glow = glowTexture();

  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.MeshBasicMaterial({ map: earthTex }));
  earth.rotation.y = -Math.PI / 2; // three's UV seam at lon -180, where the equirectangular canvas starts
  scene.add(earth);
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.001, 64, 48), new THREE.ShaderMaterial({
    vertexShader: ATMOS_VERT, fragmentShader: RIM_FRAG, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms: { color: { value: new THREE.Color(CYAN) } },
  })));
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.14, 64, 48), new THREE.ShaderMaterial({
    vertexShader: ATMOS_VERT, fragmentShader: HALO_FRAG, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms: { color: { value: new THREE.Color('#1aa6ff') } },
  })));
  {
    let s = 0x2f6e2b1;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const pts: number[] = [];
    for (let i = 0; i < 1400; i++) pts.push(...lonLatToVec(rnd() * 360 - 180, Math.asin(rnd() * 2 - 1) / RAD, 40 + rnd() * 30));
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xa9dcff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.75 })));
  }

  // ---------- routes: one segment batch, a crisp core over a wide glow ----------
  const edgeRanges: Array<{ a: CityId; b: CityId; from: number; to: number }> = [];
  const routePos: number[] = [];
  for (const [a, b] of EDGES) {
    const A = CITY_POS[a];
    const B = CITY_POS[b];
    const pts = greatCircle(A, B, Math.max(12, Math.round(70 * angularDistance(A, B))), 1.003, arcLift(A, B));
    const from = routePos.length / 6;
    for (let i = 0; i < pts.length - 1; i++) routePos.push(...pts[i]!, ...pts[i + 1]!);
    edgeRanges.push({ a, b, from, to: routePos.length / 6 });
  }
  const routeGeo = new LineSegmentsGeometry().setPositions(routePos);
  const routeColours = new Float32Array(routePos.length);
  // Opaque on purpose: additive or translucent wide lines double up where segment caps overlap and read as beads.
  const routeCore = new LineMaterial({ linewidth: 2.4, vertexColors: true });
  const hotMat = new LineMaterial({ linewidth: 5, color: ROUTE.hot });
  scene.add(new LineSegments2(routeGeo, routeCore));
  let hotLine: LineSegments2 | null = null;
  let routeKey = '';

  function syncRoutes() {
    const hot = new Set<CityId>([hovered, ctx.picked].filter((c): c is CityId => c !== null));
    const key = [...hot].join();
    if (key === routeKey) return;
    routeKey = key;
    const base = new THREE.Color(ROUTE.base);
    const k = hot.size ? 0.55 : 0.9;
    for (let i = 0; i < routeColours.length; i += 3) {
      routeColours[i] = base.r * k;
      routeColours[i + 1] = base.g * k;
      routeColours[i + 2] = base.b * k;
    }
    routeGeo.setColors(routeColours);
    if (hotLine) {
      scene.remove(hotLine);
      hotLine.geometry.dispose();
      hotLine = null;
    }
    const hotPos = edgeRanges.filter((e) => hot.has(e.a) || hot.has(e.b)).flatMap((e) => routePos.slice(e.from * 6, e.to * 6));
    if (hotPos.length) {
      hotLine = new LineSegments2(new LineSegmentsGeometry().setPositions(hotPos), hotMat);
      hotLine.renderOrder = 1;
      scene.add(hotLine);
    }
    glDirty = true;
  }
  syncRoutes();
  routeKey = 'init';

  // ---------- cities ----------
  const cities = new Map<CityId, CityRec>();
  for (const c of CITIES) {
    const p = CITY_POS[c.id];
    const n = lonLatToVec(p.lon, p.lat);
    const zero = { blue: 0, yellow: 0, black: 0, red: 0 };
    cities.set(c.id, {
      id: c.id, name: c.name, home: c.color, n, frame: tangentFrame(n), anchor: v3(lonLatToVec(p.lon, p.lat, 1.004)),
      cubes: zero, total: 0, r: markerRadius(zero), rings: [], critical: false, station: false, pawns: 0, ring: 0.02,
      sx: 0, sy: 0, face: 0, alpha: 0, box: null,
    });
  }

  // ---------- pieces ----------
  const pieces = createPieces(piecesCanvas, reduced);

  /** Board into the city records and the 3D pieces. A pawn that changed city hops there, or drops in when a travel arc just landed. */
  function syncBoard(v: GameView, prev: GameView | null) {
    for (const rec of cities.values()) {
      const st = v.cities[rec.id];
      const cubes = shownCubes(st.cubes, ctx.holdCubes.get(rec.id));
      rec.cubes = cubes;
      rec.total = DISEASES.reduce((s, d) => s + cubes[d], 0);
      rec.r = markerRadius(cubes);
      rec.rings = pulseRings(cubes);
      rec.critical = isCritical(cubes);
      rec.station = st.structures.researchStation.present;
      rec.pawns = 0;
    }
    const now = performance.now();
    const board: BoardPawn[] = [];
    for (const p of v.players) {
      if (p.lost) continue;
      cities.get(p.city)!.pawns++;
      const before = prev?.players.find((q) => q.id === p.id)?.city;
      const arrived = arrivals.get(p.city);
      const via = !before || before === p.city ? 'snap' : arrived !== undefined && now - arrived < 1800 ? 'drop' : 'hop';
      board.push({ id: p.id, city: p.city, colour: seatColourOf(v.players.indexOf(p)), current: v.status === 'playing' && p.id === v.turn.player, via });
    }
    pieces.sync([...cities.values()].map((c) => ({ id: c.id, n: c.n, cubes: c.cubes, station: c.station })), board, prev !== null);
    ringsDirty = true;
  }

  // ---------- loop ----------
  function animate(dur: number, tick: (k: number) => void, opt: { delay?: number; end?: () => void } = {}): Anim | null {
    if (reduced) {
      tick(1);
      opt.end?.();
      return null;
    }
    tick(0);
    const a: Anim = { start: performance.now() + (opt.delay ?? 0), dur, tick, end: opt.end };
    anims.add(a);
    // Background tabs throttle or stop animation frames; the timer keeps arc() promises resolving on schedule.
    const id = window.setTimeout(() => { timers.delete(id); finish(a); }, (opt.delay ?? 0) + dur + 150);
    timers.add(id);
    kick();
    return a;
  }

  function finish(a: Anim) {
    if (!anims.delete(a)) return;
    a.tick(1);
    a.end?.();
    kick();
  }

  function kick() {
    if (!raf && !lost) raf = requestAnimationFrame(frame);
  }

  const dist = () => Math.max(MIN_DIST, fitDist / cam.zoom);
  const zoomMax = () => Math.max(1.5, fitDist / MIN_DIST);

  /**
   * Orbit camera that pitches toward the horizon as it zooms in. At the whole-globe view it looks at the centre; at
   * full zoom it pivots on the surface point under the focus and sits south of it, so pieces show their sides.
   */
  function placeCamera(): boolean {
    const lat = clamp(cam.lat + shake.lat, -80, 80);
    const lon = cam.lon + shake.lon;
    const key = `${lon.toFixed(4)}|${lat.toFixed(4)}|${dist().toFixed(5)}|${W}x${H}|${pad.top},${pad.right},${pad.bottom},${pad.left}`;
    if (key === lastCamKey) return false;
    lastCamKey = key;
    const z = clamp((cam.zoom - 1) / Math.max(0.3, zoomMax() - 1), 0, 1);
    const k = z * z * (3 - 2 * z);
    const depth = PIVOT_MIN + (1 - PIVOT_MIN) * k;
    const t = TILT_MIN + (TILT - TILT_MIN) * k;
    const f = v3(lonLatToVec(lon, lat));
    const north = new THREE.Vector3(-Math.sin(lat * RAD) * Math.sin(lon * RAD), Math.cos(lat * RAD), -Math.sin(lat * RAD) * Math.cos(lon * RAD));
    const dir = f.clone().multiplyScalar(Math.cos(t)).addScaledVector(north, -Math.sin(t));
    camera.position.copy(f).multiplyScalar(depth).addScaledVector(dir, dist() - depth);
    camera.lookAt(f.clone().multiplyScalar(k));
    camera.updateMatrixWorld();
    const toSurface = camera.position.distanceTo(f);
    unitPx = H / 2 / Math.tan((FOV * RAD) / 2) / toSurface;
    foreshorten = Math.max(0.5, f.dot(camera.position.clone().sub(f).normalize()));
    ringsDirty = true;
    return true;
  }

  /**
   * Marker radius in globe units, so pieces stand just clear of the 2D marker at any zoom, and the pawn boost: pawns
   * keep their real size from PAWN_REAL_ZOOM in, and grow up to PAWN_BOOST times as the view pulls out to the whole globe.
   */
  function syncRings() {
    if (!ringsDirty) return;
    ringsDirty = false;
    const s = screenScale();
    for (const c of cities.values()) c.ring = (c.r * s + 3) / (unitPx * foreshorten);
    pawnScale = 1 + (PAWN_BOOST - 1) * clamp((PAWN_REAL_ZOOM - cam.zoom) / (PAWN_REAL_ZOOM - 1), 0, 1);
    pieces.fit((id) => cities.get(id)!.ring, pawnScale);
  }

  function ambient(): boolean {
    if (reduced || !view) return false;
    if (ctx.cardPulses.size || ctx.targets.size) return true;
    if (view.status === 'playing' && view.players.some((p) => p.id === view!.turn.player && !p.lost)) return true;
    for (const c of cities.values()) if (c.total) return true;
    return false;
  }

  function frame(t: number) {
    raf = 0;
    if (lost) return;
    const dt = Math.min(64, lastT ? t - lastT : 16);
    lastT = t;
    let busy = false;
    if (!drag && (Math.abs(cam.vLon) > 2e-4 || Math.abs(cam.vLat) > 2e-4)) {
      cam.lon += cam.vLon * dt;
      cam.lat += cam.vLat * dt;
      const decay = Math.pow(0.9, dt / 16);
      cam.vLon *= decay;
      cam.vLat *= decay;
      busy = true;
    } else if (!drag) {
      cam.vLon = cam.vLat = 0;
    }
    const now = performance.now();
    for (const a of anims) {
      const k = (now - a.start) / a.dur;
      if (k < 0) continue;
      if (k >= 1) finish(a);
      else a.tick(k);
    }
    for (let i = fx.length - 1; i >= 0; i--) if (now - fx[i]!.start > fx[i]!.dur) fx.splice(i, 1);
    cam.lat = clamp(cam.lat, -75, 75);
    cam.lon = ((cam.lon + 540) % 360) - 180;
    const moved = placeCamera();
    syncRings();
    const stir = pieces.tick(now);
    busy ||= anims.size > 0 || fx.length > 0 || stir === 'moving' || !!drag;
    if (gl && (moved || glDirty || anims.size)) {
      gl.render(scene, camera);
      glDirty = false;
    }
    if (moved || stir !== 'idle') pieces.render(camera);
    if (busy || moved || now - lastOverlay >= 33) {
      drawOverlay(now);
      lastOverlay = now;
    }
    if (busy || moved || stir !== 'idle' || ambient()) raf = requestAnimationFrame(frame);
    else lastT = 0;
  }

  function focusCity(id: CityId, zoomTo = Math.max(cam.zoom, 1.3)) {
    zoomTo = Math.min(zoomTo, zoomMax());
    const c = CITY_POS[id];
    const from = { lon: cam.lon, lat: cam.lat, zoom: cam.zoom };
    const dLon = shortestLonDelta(cam.lon, c.lon);
    const toLat = clamp(c.lat, -70, 70);
    cam.vLon = cam.vLat = 0;
    if (focusAnim) anims.delete(focusAnim);
    const apply = (k: number) => {
      const e = easeInOut(k);
      cam.lon = from.lon + dLon * e;
      cam.lat = from.lat + (toLat - from.lat) * e;
      cam.zoom = from.zoom + (zoomTo - from.zoom) * e;
    };
    focusAnim = animate(800, apply, { end: () => { focusAnim = null; } });
    kick();
  }

  // ---------- overlay ----------
  const tmp = new THREE.Vector3();
  const toScreen = (p: THREE.Vector3): [number, number] => {
    tmp.copy(p).project(camera);
    return [((tmp.x + 1) / 2) * W, ((1 - tmp.y) / 2) * H];
  };
  /** Screen scale: things grow a little as you zoom in and with larger viewports. */
  const screenScale = () => clamp(Math.pow(cam.zoom, 0.33) * clamp(Math.min(W, H) / 820, 0.8, 1.15), 0.8, 1.7);
  const labelWidth = new Map<string, number>();
  const labelFont = (px: number, bold: boolean) => `${bold ? 700 : 600} ${px.toFixed(1)}px ${FONT_DISPLAY}`;
  /** screen boxes of standing pieces: whole city clusters first, then single pawns, so a reverse scan finds pawns first */
  const pieceHits: Array<{ box: Box; city: CityId; player: string | null }> = [];

  function drawOverlay(now: number) {
    for (const x of [gu, g]) {
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.clearRect(0, 0, W, H);
    }
    pieceHits.length = 0;
    const camPos: Vec3 = [camera.position.x, camera.position.y, camera.position.z];
    if (!gl) {
      const [ox, oy] = toScreen(new THREE.Vector3(0, 0, 0));
      const rr = discRadiusPx(dist(), 1, FOV, H);
      const rg = gu.createRadialGradient(ox, oy, rr * 0.2, ox, oy, rr);
      rg.addColorStop(0, '#0d3552');
      rg.addColorStop(1, '#06182c');
      gu.fillStyle = rg;
      gu.beginPath(); gu.arc(ox, oy, rr, 0, Math.PI * 2); gu.fill();
    }
    if (!view) return;
    const s = screenScale();
    const still = reduced;
    for (const c of cities.values()) {
      [c.sx, c.sy] = toScreen(c.anchor);
      c.face = facing(c.n, camPos);
      c.alpha = clamp((c.face - LIMB) / 0.12, 0, 1);
    }
    const visible = [...cities.values()].filter((c) => c.alpha > 0).sort((a, b) => a.face - b.face);
    const targeting = ctx.targets.size > 0;

    // pass 1: under-layer (target halos, card beacons, infection pulses)
    for (const c of visible) {
      gu.globalAlpha = c.alpha;
      const r = c.r * s;
      if (ctx.targets.has(c.id)) {
        glowDisc(gu, c.sx, c.sy, r + 26 * s, '#7df9ff', 0.35);
        ring(gu, c.sx, c.sy, r + 10 * s, '#7df9ff', 3 * s, 0.95, [7 * s, 5 * s], still ? 0 : -now / 30);
      }
      const card = ctx.cardPulses.get(c.id);
      if (card) drawBeacon(gu, c.sx, c.sy, s, card, now, still);
      for (const rg of c.rings) {
        const glowC = DISEASE_GLOW[rg.disease].glow;
        const p = still ? { radius: (rg.from + rg.reach) / 2, alpha: 0.6 } : pulseAt(rg, now);
        ring(gu, c.sx, c.sy, p.radius * s, glowC, rg.width * s, p.alpha * c.alpha);
      }
      if (c.critical) glowDisc(gu, c.sx, c.sy, r * 2.6, '#ff3030', still ? 0.45 : 0.35 + 0.2 * Math.sin(now / 140));
    }

    // pass 2: markers
    for (const c of visible) {
      const r = c.r * s;
      const dim = targeting && !ctx.targets.has(c.id) && ctx.picked !== c.id ? 0.5 : 1;
      gu.globalAlpha = c.alpha * dim;
      const col = DISEASE_GLOW[c.home];
      if (c.total) glowDisc(gu, c.sx, c.sy, r * 1.9, col.glow, 0.4);
      gu.beginPath();
      gu.arc(c.sx, c.sy, r, 0, Math.PI * 2);
      gu.fillStyle = col.fill;
      gu.fill();
      gu.lineWidth = Math.max(2, 2.5 * s);
      gu.strokeStyle = 'rgba(2, 8, 20, 0.95)';
      gu.stroke();
      gu.beginPath();
      gu.arc(c.sx, c.sy, r + 1.5 * s, 0, Math.PI * 2);
      gu.lineWidth = (c.critical ? 3.5 : 1.8) * s;
      gu.strokeStyle = c.critical ? '#ffffff' : col.glow;
      gu.stroke();
      if (ctx.picked === c.id) {
        ring(gu, c.sx, c.sy, r + 7 * s, '#ffffff', 4 * s, 1);
        gu.strokeStyle = '#ffffff';
        gu.lineWidth = 3 * s;
        const q = r + 14 * s;
        for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
          gu.beginPath();
          gu.moveTo(c.sx + dx * q, c.sy + dy * (q - 8 * s));
          gu.lineTo(c.sx + dx * q, c.sy + dy * q);
          gu.lineTo(c.sx + dx * (q - 8 * s), c.sy + dy * q);
          gu.stroke();
        }
      } else if (hovered === c.id) {
        ring(gu, c.sx, c.sy, r + 6 * s, '#ffffff', 2 * s, 0.9);
      }
    }
    gu.globalAlpha = 1;
    gu.globalAlpha = 1;
    if (!pieces.live) drawFlatPieces(visible);

    // pass 3: where the 3D pieces stand on screen (label obstacles, hit boxes) and the arrow over the current pawn
    const corner = new THREE.Vector3();
    for (const c of visible) {
      const fp = footprint(c.cubes, c.station, c.ring);
      c.box = null;
      if (!fp) continue;
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const x of [fp.x0, fp.x1]) for (const y of [fp.y0, fp.y1]) for (const z of [0, fp.h]) {
        const b = surfaceAt(c.frame, x, y);
        const [px, py] = toScreen(corner.set(b[0], b[1], b[2]).multiplyScalar(1 + z));
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      c.box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      pieceHits.push({ box: c.box, city: c.id, player: null });
    }
    for (const p of pieces.pawnSpots()) {
      const c = cities.get(p.city)!;
      if (facing([p.base.x, p.base.y, p.base.z], camPos) < LIMB) continue;
      const [bx, by] = toScreen(p.base);
      const [tx, ty] = toScreen(p.top);
      const h = Math.max(12, Math.hypot(tx - bx, ty - by));
      const w = Math.max(14, h * 0.55);
      const box = { x: Math.min(bx, tx) - w / 2, y: Math.min(by, ty) - (p.current ? 22 * s : 4), w: Math.abs(tx - bx) + w, h: Math.abs(ty - by) + (p.current ? 24 * s : 8) };
      pieceHits.push({ box, city: p.city, player: p.id });
      if (!p.current) continue;
      g.globalAlpha = c.alpha;
      const ay = ty - 8 * s;
      g.beginPath();
      g.moveTo(tx - 7 * s, ay - 9 * s); g.lineTo(tx + 7 * s, ay - 9 * s); g.lineTo(tx, ay); g.closePath();
      g.fillStyle = '#ffffff';
      g.fill();
      g.strokeStyle = p.colour;
      g.lineWidth = 2;
      g.stroke();
    }
    g.globalAlpha = 1;

    // pass 4: labels with priority placement, clear of markers and pieces
    const items: LabelItem[] = [];
    const obstacles: Box[] = pieceHits.map((h) => h.box);
    const labelPx = LABEL_PX * clamp(s, 1, 1.35);
    g.font = labelFont(labelPx, false);
    for (const c of visible) {
      if (c.alpha < 0.25) continue;
      const r = c.r * s;
      obstacles.push({ x: c.sx - r, y: c.sy - r, w: 2 * r, h: 2 * r });
      const key = `${c.name}|${labelPx.toFixed(1)}`;
      let w = labelWidth.get(key);
      if (w === undefined) {
        w = g.measureText(c.name).width + 12;
        labelWidth.set(key, w);
      }
      const priority = labelPriority({
        picked: ctx.picked === c.id, hovered: hovered === c.id, target: ctx.targets.has(c.id), card: ctx.cardPulses.has(c.id),
        pawn: c.pawns > 0, cubes: c.total, critical: c.critical,
      });
      const bx = c.box;
      const reach = bx ? { r: Math.max(r, bx.y + bx.h - c.sy), right: Math.max(r, bx.x + bx.w - c.sx), top: Math.max(r, c.sy - bx.y) } : { r, right: r, top: r };
      items.push({ id: c.id, x: c.sx, y: c.sy, ...reach, w, h: labelPx * 1.3, priority });
    }    const bounds = { x: pad.left + 2, y: pad.top + 2, w: Math.max(10, W - pad.left - pad.right - 4), h: Math.max(10, H - pad.top - pad.bottom - 4) };
    const placements = placeLabels(items, obstacles, bounds);
    g.textBaseline = 'middle';
    for (const pl of placements) {
      const c = cities.get(pl.id as CityId)!;
      const it = items.find((i) => i.id === pl.id)!;
      const px = labelPx * pl.scale;
      const w = it.w * pl.scale;
      const h = it.h * pl.scale;
      const dim = targeting && !ctx.targets.has(c.id) && ctx.picked !== c.id && it.priority < 5 ? 0.55 : 1;
      g.globalAlpha = c.alpha * dim * (it.priority ? 1 : 0.88);
      if (pl.leader) {
        g.beginPath();
        g.moveTo(c.sx, c.sy);
        g.lineTo(clamp(c.sx, pl.x, pl.x + w), clamp(c.sy, pl.y, pl.y + h));
        g.strokeStyle = 'rgba(214, 243, 255, 0.75)';
        g.lineWidth = 1.5;
        g.stroke();
      }
      const picked = ctx.picked === c.id;
      const target = ctx.targets.has(c.id);
      const card = ctx.cardPulses.get(c.id);
      if (picked || target || card || it.priority >= 2) {
        g.beginPath();
        g.roundRect(pl.x, pl.y, w, h, 5);
        g.fillStyle = picked ? '#f2fcff' : 'rgba(3, 12, 28, 0.82)';
        g.fill();
        if (!picked) {
          g.lineWidth = 1.5;
          g.strokeStyle = target ? '#7df9ff' : card ?? (c.critical ? '#ff6b6b' : withAlpha(DISEASE_GLOW[c.home].glow, 0.6));
          g.stroke();
        }
      }
      g.font = labelFont(px, it.priority >= 2);
      const tx = pl.x + 6 * pl.scale;
      const ty = pl.y + h / 2 + 1;
      if (!picked && it.priority < 2) {
        g.lineWidth = 4;
        g.strokeStyle = 'rgba(2, 8, 20, 0.9)';
        g.lineJoin = 'round';
        g.strokeText(c.name, tx, ty);
      }
      g.fillStyle = picked ? '#031018' : target ? '#bffcff' : '#e8f7ff';
      g.fillText(c.name, tx, ty);
    }
    g.globalAlpha = 1;

    // pass 5: one-shot effects
    for (const f of fx) {
      const c = cities.get(f.city)!;
      const k = clamp((now - f.start) / f.dur, 0, 1);
      if (c.alpha <= 0) continue;
      g.globalAlpha = c.alpha;
      f.draw(g, c.sx, c.sy, k, s);
    }
    g.globalAlpha = 1;
    indicators(camPos);
  }

  /** Without WebGL the pieces cannot stand on the globe, so flat stand-ins mark where they would. */
  function drawFlatPieces(visible: readonly CityRec[]) {
    const at = (c: CityRec, l: Local) => {
      const b = surfaceAt(c.frame, l.x, l.y);
      return toScreen(tmp.set(b[0], b[1], b[2]));
    };
    const px = unitPx * PIECE.cube;
    for (const c of visible) {
      g.globalAlpha = c.alpha;
      g.strokeStyle = 'rgba(2, 8, 20, 0.95)';
      g.lineWidth = 1.5;
      for (const sp of cubePiles(c.cubes, c.ring)) {
        const [x, y] = at(c, sp.at);
        g.fillStyle = DISEASE_GLOW[sp.disease].fill;
        g.fillRect(x - px / 2, y - px / 2 - sp.level * px * 0.8, px, px);
        g.strokeRect(x - px / 2, y - px / 2 - sp.level * px * 0.8, px, px);
      }
      if (c.station) {
        const [x, y] = at(c, stationSpot(c.ring));
        g.fillStyle = '#f4f8ff';
        g.fillRect(x - px * 0.6, y - px * 0.6, px * 1.2, px * 1.2);
        g.strokeRect(x - px * 0.6, y - px * 0.6, px * 1.2, px * 1.2);
      }
      const here = view?.players.filter((p) => !p.lost && p.city === c.id) ?? [];
      pawnRow(here.length, c.ring, pawnScale).forEach((l, i) => {
        const [x, y] = at(c, l);
        g.fillStyle = seatColourOf(view!.players.indexOf(here[i]!));
        g.beginPath();
        g.arc(x, y - px * 0.8, px * 0.75, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      });
    }
    g.globalAlpha = 1;
  }

  // ---------- far-side markers ----------
  const indEls = new Map<CityId, { el: HTMLButtonElement; key: string; w: number }>();
  function indicators(camPos: Vec3) {
    if (!view) return;
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const turnCity = view.players.find((p) => p.id === view!.turn.player)?.city;
    const list: Array<{ id: CityId; why: string; dots: string[]; angle: number }> = [];
    for (const c of cities.values()) {
      if (c.face > LIMB) continue;
      const reasons: string[] = [];
      if (ctx.picked === c.id) reasons.push('picked');
      if (ctx.targets.has(c.id)) reasons.push('target');
      if (ctx.cardPulses.has(c.id)) reasons.push('card');
      if (c.critical) reasons.push('critical');
      if (turnCity === c.id) reasons.push('turn');
      if (!reasons.length) continue;
      const dots = c.critical ? DISEASES.filter((d) => c.cubes[d] >= 3).map((d) => DISEASE_GLOW[d].fill) : [];
      const card = ctx.cardPulses.get(c.id);
      if (card) dots.push(card);
      list.push({ id: c.id, why: reasons[0]!, dots, angle: Math.atan2(c.n[0] * up.x + c.n[1] * up.y + c.n[2] * up.z, c.n[0] * right.x + c.n[1] * right.y + c.n[2] * right.z) });
    }
    list.splice(10);
    const ringR = discRadiusPx(dist(), 1.02, FOV, H) + 24;
    const angles = spreadAngles(list.map((i) => i.angle), Math.min(0.9, 32 / ringR));
    const seen = new Set<CityId>();
    list.forEach((ind, i) => {
      seen.add(ind.id);
      const key = `${ind.why}|${ind.dots.join()}`;
      let rec = indEls.get(ind.id);
      if (!rec) {
        const b = el('button', 'glb-ind', inds);
        b.type = 'button';
        on(b, 'click', () => focusCity(ind.id));
        rec = { el: b, key: '', w: 0 };
        indEls.set(ind.id, rec);
      }
      if (rec.key !== key) {
        rec.key = key;
        rec.w = 0;
        rec.el.className = `glb-ind ${ind.why}`;
        rec.el.replaceChildren();
        el('span', 'arr', rec.el);
        el('span', 'nm', rec.el).textContent = CITY_BY_ID[ind.id].name;
        for (const d of ind.dots) el('span', 'dot', rec.el).style.setProperty('--c', d);
        rec.el.title = `${CITY_BY_ID[ind.id].name} is on the far side. Click to rotate there.`;
      }
      if (!rec.w) rec.w = rec.el.offsetWidth || 60 + CITY_BY_ID[ind.id].name.length * 7;
      const a = angles[i]!;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const w = rec.w;
      const left = pad.left + 6;
      const rightEdge = W - pad.right - 6;
      const tSide = ((ca >= 0 ? rightEdge - cx : cx - left) - w / 2) / Math.max(1e-3, Math.abs(ca));
      const tCap = (sa > 0 ? cy - pad.top - 18 : H - pad.bottom - 18 - cy) / Math.max(1e-3, Math.abs(sa));
      const t = Math.max(0, Math.min(ringR, tSide, tCap));
      rec.el.style.transform = `translate(${(cx + ca * t - w / 2).toFixed(1)}px, ${(cy - sa * t - 13).toFixed(1)}px)`;
      (rec.el.firstChild as HTMLElement).style.transform = `rotate(${(-a).toFixed(3)}rad)`;
    });
    for (const [id, rec] of indEls) if (!seen.has(id)) { rec.el.remove(); indEls.delete(id); }
  }

  // ---------- controls ----------
  const ctl = el('div', 'glb-ctl', ui);
  const btn = (text: string, title: string, fn: () => void) => {
    const b = el('button', 'glb-btn', ctl);
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.textContent = text;
    on(b, 'click', fn);
  };
  btn('+', 'Zoom in', () => zoomBy(1.35));
  btn('−', 'Zoom out', () => zoomBy(1 / 1.35));
  btn('◎', 'Centre on the current player', () => {
    const p = view?.players.find((q) => q.id === view!.turn.player);
    if (p) focusCity(p.city);
  });

  // ---------- input ----------
  const pointers = new Map<number, { x: number; y: number }>();
  let drag: { x: number; y: number; t: number; moved: number; startT: number } | null = null;
  let pinch: { d: number; zoom: number } | null = null;

  /** Pawns first (they are the biggest things on the map), then other pieces, then the nearest visible marker within a generous radius. */
  function pickAt(x: number, y: number, slop: number): { city: CityId; player: string | null } | null {
    for (let i = pieceHits.length - 1; i >= 0; i--) {
      const h = pieceHits[i]!;
      if (x >= h.box.x - 4 && x <= h.box.x + h.box.w + 4 && y >= h.box.y - 4 && y <= h.box.y + h.box.h + 4) return { city: h.city, player: h.player };
    }
    const s = screenScale();
    let best: CityId | null = null;
    let bd = Infinity;
    for (const c of cities.values()) {
      if (c.alpha < 0.3) continue;
      const reach = Math.max(slop, c.r * s + 12);
      const d = Math.hypot(c.sx - x, c.sy - y);
      if (d < reach && d < bd) { bd = d; best = c.id; }
    }
    return best ? { city: best, player: null } : null;
  }
  const local = (e: MouseEvent) => { const r = top.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const degPerPx = () => (0.9 / Math.max(60, discRadiusPx(dist(), 1, FOV, H))) / RAD;
  function zoomBy(f: number) {
    cam.zoom = clamp(cam.zoom * f, ZOOM_MIN, zoomMax());
    kick();
  }
  function setHover(hit: { city: CityId; player: string | null } | null, x = 0, y = 0) {
    const id = hit?.city ?? null;
    top.classList.toggle('over-city', id !== null);
    host.dispatchEvent(new CustomEvent('globe:hover', { detail: hit ? { city: hit.city, player: hit.player, x, y } : null }));
    if (id === hovered) return;
    hovered = id;
    api.onHover(id);
    syncRoutes();
    kick();
  }

  on<PointerEvent>(top, 'pointerdown', (e) => {
    top.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, local(e));
    if (focusAnim) { anims.delete(focusAnim); focusAnim = null; }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), zoom: cam.zoom };
      drag = null;
    } else {
      const p = local(e);
      drag = { x: p.x, y: p.y, t: performance.now(), moved: 0, startT: performance.now() };
      cam.vLon = cam.vLat = 0;
    }
  });
  on<PointerEvent>(top, 'pointermove', (e) => {
    const p = local(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      cam.zoom = clamp((pinch.zoom * Math.hypot(a!.x - b!.x, a!.y - b!.y)) / Math.max(1, pinch.d), ZOOM_MIN, zoomMax());
      kick();
      return;
    }
    if (drag) {
      const dx = p.x - drag.x;
      const dy = p.y - drag.y;
      const now = performance.now();
      const dt = Math.max(1, now - drag.t);
      const k = degPerPx();
      drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved > 4) top.classList.add('dragging');
      cam.lon -= dx * k;
      cam.lat += dy * k;
      cam.vLon = cam.vLon * 0.5 + ((-dx * k) / dt) * 0.5;
      cam.vLat = cam.vLat * 0.5 + ((dy * k) / dt) * 0.5;
      drag.x = p.x;
      drag.y = p.y;
      drag.t = now;
      kick();
      return;
    }
    if (e.pointerType === 'mouse') setHover(pickAt(p.x, p.y, 22), p.x, p.y);
  });
  const release = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    top.classList.remove('dragging');
    if (pinch) {
      if (pointers.size < 2) pinch = null;
      drag = null;
      return;
    }
    if (!drag) return;
    const p = local(e);
    const click = drag.moved < 8 && performance.now() - drag.startT < 700;
    if (performance.now() - drag.t > 80) cam.vLon = cam.vLat = 0;
    drag = null;
    if (click && e.type === 'pointerup') {
      cam.vLon = cam.vLat = 0;
      const hit = pickAt(p.x, p.y, e.pointerType === 'mouse' ? 22 : 34);
      if (e.pointerType !== 'mouse') setHover(hit, p.x, p.y);
      if (hit) api.onCity(hit.city);
    }
    kick();
  };
  on(top, 'pointerup', release);
  on(top, 'pointercancel', release);
  on<PointerEvent>(top, 'pointerleave', (e) => { if (e.pointerType === 'mouse' && !drag) setHover(null); });
  on<MouseEvent>(top, 'dblclick', (e) => {
    const p = local(e);
    const hit = pickAt(p.x, p.y, 34);
    if (hit) focusCity(hit.city, Math.max(cam.zoom, 2.2));
    else zoomBy(1.4);
  });
  on<WheelEvent>(top, 'wheel', (e) => {
    e.preventDefault();
    zoomBy(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0016)));
  }, { passive: false });
  on<KeyboardEvent>(top, 'keydown', (e) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] };
    const st = step[e.key];
    if (st) {
      e.preventDefault();
      cam.lon += st[0];
      cam.lat += st[1];
      kick();
    } else if (e.key === '+' || e.key === '=') zoomBy(1.25);
    else if (e.key === '-') zoomBy(0.8);
  });

  for (const c of [glCanvas, piecesCanvas]) on<Event>(c, 'webglcontextlost', (e) => {
    e.preventDefault();
    lost = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    fallback.textContent = 'The 3D view lost its graphics context. Trying to restore it.';
    fallback.classList.add('show');
  });
  for (const c of [glCanvas, piecesCanvas]) on(c, 'webglcontextrestored', () => {
    lost = false;
    earthTex.needsUpdate = true;
    glow.needsUpdate = true;
    glDirty = true;
    fallback.classList.remove('show');
    kick();
  });
  if (!gl) {
    fallback.textContent = 'This browser could not start WebGL, so the 3D globe cannot be drawn. Cities, cubes and pawns are still shown.';
    fallback.classList.add('show');
  }

  function resize() {
    W = Math.max(1, host.clientWidth);
    H = Math.max(1, host.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    let p = { ...pad };
    if (p.left + p.right > W * 0.5) p = { ...p, left: 0, right: 0 };
    if (p.top + p.bottom > H * 0.6) p = { ...p, top: Math.min(p.top, H * 0.3), bottom: Math.min(p.bottom, H * 0.25) };
    const fw = Math.max(1, W - p.left - p.right);
    const fh = Math.max(1, H - p.top - p.bottom);
    cx = p.left + fw / 2;
    cy = p.top + fh / 2;
    camera.aspect = W / H;
    camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
    camera.updateProjectionMatrix();
    fitDist = fitDistance(1.06, FOV, W, H, ((W < 560 ? 0.47 : 0.45) * Math.min(fw, fh)) / Math.min(W, H));
    for (const c of [top, under]) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    }
    pieces.setSize(W, H, dpr);
    ctl.style.right = `${pad.right + 10}px`;
    ctl.style.bottom = `${pad.bottom + 10}px`;
    gl?.setPixelRatio(dpr);
    gl?.setSize(W, H, false);
    routeCore.resolution.set(W, H);
    hotMat.resolution.set(W, H);
    for (const m of liveLineMats) m.resolution.set(W, H);
    lastCamKey = '';
    glDirty = true;
    kick();
  }
  const liveLineMats = new Set<LineMaterial>();
  const ro = new ResizeObserver(() => resize());
  ro.observe(host);
  resize();

  // ---------- effects ----------
  function pushFx(city: CityId, dur: number, draw: Fx['draw'], delay = 0) {
    fx.push({ city, start: performance.now() + delay, dur, draw });
    kick();
  }

  function flash(city: CityId, kind: FlashKind, colour?: string) {
    if (!cities.has(city)) return;
    const home = CITY_BY_ID[city].color;

    const fallbackColour = kind === 'outbreak' ? '#ff4d4d' : kind === 'epidemic' ? '#7dff5a' : kind === 'station' ? '#e6fdff' : kind === 'cure' ? '#7df9ff' : DISEASE_GLOW[home].glow;
    const c = colourOf(colour, fallbackColour);
    const spec = FLASH[kind];
    pushFx(city, spec.dur, (gg, x, y, k, s) => spec.draw(gg, x, y, k, s, c));
    if (kind === 'outbreak' && !reduced) {
      animate(450, (k) => {
        const amp = (1 - k) * 1.1;
        shake.lon = Math.sin(k * 40) * amp;
        shake.lat = Math.cos(k * 33) * amp * 0.6;
      }, { end: () => { shake.lon = shake.lat = 0; } });
    }
  }

  function arc(from: CityId, to: CityId, kind: ArcKind): Promise<void> {
    if (!cities.has(from) || !cities.has(to)) return Promise.resolve();
    const land = () => arrivals.set(to, performance.now());
    if (reduced) { land(); return Promise.resolve(); }
    const A = CITY_POS[from];
    const B = CITY_POS[to];
    if (kind === 'airlift') {
      const pts = greatCircle(A, B, 64, 1.004, 0.4 * arcLift(A, B)).map(v3);
      const mat = new LineMaterial({ color: '#d9b8ff', linewidth: 2, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, dashed: true, dashSize: 0.02, gapSize: 0.02 });
      mat.resolution.set(W, H);
      liveLineMats.add(mat);
      const geo = new LineGeometry().setPositions(pts.flatMap((p) => [p.x, p.y, p.z]));
      const line = new Line2(geo, mat);
      line.computeLineDistances();
      scene.add(line);
      pushFx(from, AIRLIFT_MS / 2, (gg, x, y, k, s) => drawBeam(gg, x, y, k, s, '#d9b8ff', true));
      pushFx(to, AIRLIFT_MS / 2, (gg, x, y, k, s) => drawBeam(gg, x, y, k, s, '#d9b8ff', false), AIRLIFT_MS / 2);
      return new Promise((res) => {
        animate(AIRLIFT_MS, (k) => { mat.opacity = 0.7 * Math.sin(k * Math.PI); mat.dashOffset = -k * 0.4; }, {
          end: () => { scene.remove(line); geo.dispose(); mat.dispose(); liveLineMats.delete(mat); land(); glDirty = true; res(); },
        });
      });
    }
    const st = ARC_STYLE[kind];
    const pts = greatCircle(A, B, 72, 1.004, st.lift * arcLift(A, B)).map(v3);
    const geo = new LineGeometry().setPositions(pts.flatMap((p) => [p.x, p.y, p.z]));
    const mat = new LineMaterial({
      color: st.colour, linewidth: st.width, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending,
      dashed: st.dashed, dashSize: 0.025, gapSize: 0.018,
    });
    mat.resolution.set(W, H);
    liveLineMats.add(mat);
    const line = new Line2(geo, mat);
    line.computeLineDistances();
    scene.add(line);
    const heads = Array.from({ length: st.comet + 1 }, (_, i) => {
      const sm = new THREE.SpriteMaterial({ map: glow, color: i ? st.colour : '#ffffff', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
      const sp = new THREE.Sprite(sm);
      sp.scale.setScalar(st.head * (1 - i / (st.comet + 2)));
      sm.opacity = 1 - i / (st.comet + 1);
      scene.add(sp);
      return sp;
    });
    return new Promise((res) => {
      animate(st.dur, (k) => {
        const e = kind === 'drive' || kind === 'shuttle' ? easeInOut(k) : ease(k);
        geo.instanceCount = Math.max(1, Math.ceil(e * (pts.length - 1)));
        heads.forEach((h, i) => along(pts, e - i * (kind === 'charter' ? 0.035 : 0.025), h.position));
        mat.opacity = k > 0.75 ? (1 - k) / 0.25 : 1;
        if (st.dashed) mat.dashOffset = -k * 0.3;
      }, {
        end: () => {
          scene.remove(line, ...heads);
          geo.dispose();
          mat.dispose();
          liveLineMats.delete(mat);
          for (const h of heads) h.material.dispose();
          glDirty = true;
          land();
          if (kind === 'outbreak') pushFx(to, 700, (gg, x, y, k, s) => {
            ring(gg, x, y, (10 + 50 * ease(k)) * s, '#ff5a5a', 5 * s, 1 - k);
            glowDisc(gg, x, y, 40 * s, '#ff3030', 0.7 * (1 - k));
          });
          res();
        },
      });
    });
  }

  return {
    update(v, c) {
      const prev = view;
      if (!prev) {
        const me = v.players.find((p) => p.id === v.turn.player);
        if (me) {
          cam.lon = CITY_POS[me.city].lon + 25;
          cam.lat = clamp(CITY_POS[me.city].lat, -30, 40);
        }
      }
      view = v;
      ctx = c;
      if (hovered && !cities.has(hovered)) hovered = null;
      syncBoard(v, prev);
      syncRoutes();
      kick();
    },
    resize,
    destroy() {
      ac.abort();
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      for (const a of [...anims]) finish(a);
      for (const t of timers) clearTimeout(t);
      fx.length = 0;
      pieces.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        for (const x of mats) x.dispose();
      });
      routeGeo.dispose();
      routeCore.dispose();
      hotMat.dispose();
      earthTex.dispose();
      glow.dispose();
      gl?.dispose();
      for (const x of [style, glCanvas, under, piecesCanvas, top, inds, ui]) x.remove();
      host.classList.remove('glb-host');
    },
    focus: (city) => focusCity(city),
    flash,
    arc,
    setInsets(insets) {
      pad = { ...insets };
      resize();
    },
  };
}

// Compile-time check that the implementation matches the frozen declaration.
const _contract: typeof Declared = mountGlobe;
void _contract;

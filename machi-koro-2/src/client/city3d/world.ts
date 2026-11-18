import * as THREE from 'three';
import { PURCHASE_FLIGHT_MS } from '../../game/match.ts';
import type { GameView } from '../../game/view.ts';
import { Assets, celebrate, construct, demolish, detonate, drift, ease, payout, smolder, strike, wave } from './effects.ts';
import { FINALE, finaleTimeline } from './finale.ts';
import type { Fx } from './effects.ts';
import { GROUND, Island, ruin } from './island.ts';
import { FOOTPRINT, layoutCity, paradeSpot } from './layout.ts';
import type { CityLayout } from './layout.ts';

export interface CityInput {
  game: GameView;
  cityId: string;
  /** False for buildings the active city filter leaves out; they stay in the scene, faded. */
  matches: (cardId: string) => boolean;
  /** Name plates to keep pinned under their islands, by city id. */
  labels?: Record<string, HTMLElement>;
}

/**
 * `city` shows one island at a time and flies between them.
 * `finale` lines every island up, and with `replay` the winner's city fires a missile at each loser before the camera pulls back over the ruins.
 */
export type Staging = { kind: 'city' } | { kind: 'finale'; replay: boolean };

/** The patch of sea the camera frames: a centre and half-extents across and into the screen. */
interface View { x: number; z: number; reach: number; depth: number }
interface Tween { start: number; ms: number; step: (t: number) => void; done?: () => void }

/** What the previous update showed, kept to find what changed: new copies, payouts and triggers. */
interface Snapshot {
  cityId: string;
  landmarkTriggers: Record<string, number>;
  cities: Map<string, { coins: Record<string, number>; activations: Record<string, number> }>;
}

const FLIGHT_MS = 1100;
const PITCH = .74;
const SIGHT = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH));
const SUN = new THREE.Vector3(-.5, 1, .42).normalize();
const SEA = 150;

const LOOKS = {
  light: {
    water: 0x9cd6f5, shallows: 0xc3ecf8, foam: 0xffffff, sun: 0xfff1d6, sunPower: 2.5, sky: 0xe4f3ff, bounce: 0xf5e3b5, skyPower: 1.7,
    palette: { glass: 0x86c6ea, lamp: 0x000000, lit: 0 },
  },
  dark: {
    water: 0x1b2f49, shallows: 0x2a4d70, foam: 0x8fb0d4, sun: 0xa9bfff, sunPower: 1.5, sky: 0x7088bd, bounce: 0x1d2536, skyPower: 2,
    palette: { glass: 0xffe3a3, lamp: 0xffbf52, lit: 1.25 },
  },
};

export class CityWorld {
  private renderer: THREE.WebGLRenderer;
  private canvas: HTMLCanvasElement;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 2, .5, 600);
  private sun = new THREE.DirectionalLight();
  private ambient = new THREE.HemisphereLight();
  /** Always in the scene, usually dark: adding a light mid-game would recompile every shader on the spot. */
  private blast = new THREE.PointLight(0xffb45e, 0, 90, 1.4);
  private fog = new THREE.Fog(0xffffff, 10, 100);
  private water: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>;
  private swell: Float32Array;
  private shallows = new THREE.MeshLambertMaterial();
  private foam = new THREE.MeshBasicMaterial({ transparent: true, opacity: .8 });
  private assets = new Assets();
  private islands = new Map<string, Island>();
  private layouts = new Map<string, CityLayout>();
  private labels: Record<string, HTMLElement> = {};
  private tweens: Tween[] = [];
  private previous?: Snapshot;
  private look = LOOKS.light;
  private view: View = { x: 0, z: 0, reach: 6, depth: 6 };
  private flight?: { from: View; to: View; start: number; ms: number };
  private tremor = 0;
  private distance = 20;
  private pointer?: THREE.Vector2;
  private hovered: string | null = null;
  private raycaster = new THREE.Raycaster();
  private frameId = 0;
  private watching = true;
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private fx: Fx;

  /** The world brings its own canvas, because a canvas whose context was released cannot be drawn on again. */
  constructor(host: HTMLElement, private staging: Staging, private flash: () => void, private onHover: (cardId: string | null) => void) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.canvas = this.renderer.domElement;
    host.prepend(this.canvas);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.fog = this.fog;

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -.0004;
    this.sun.shadow.normalBias = .03;
    this.scene.add(this.sun, this.sun.target, this.ambient, this.blast);

    const plane = new THREE.PlaneGeometry(SEA, SEA, 72, 72).rotateX(-Math.PI / 2);
    const position = plane.getAttribute('position');
    const cell = SEA / 72;
    for (let i = 0; i < position.count; i++) {
      const edge = Math.max(Math.abs(position.getX(i)), Math.abs(position.getZ(i))) > SEA / 2 - 1;
      if (edge) continue;
      // Nudging the grid off its lattice turns rows of identical squares into irregular facets.
      position.setX(i, position.getX(i) + (Math.sin(i * 12.9898) * 43758.5453 % 1) * cell * .3);
      position.setZ(i, position.getZ(i) + (Math.sin(i * 78.233) * 12543.123 % 1) * cell * .3);
    }
    this.swell = Float32Array.from({ length: position.count }, (_, i) => {
      const reach = Math.max(Math.abs(position.getX(i)), Math.abs(position.getZ(i)));
      return Math.min(1, (SEA / 2 - reach) / 12);
    });
    this.water = new THREE.Mesh(plane, new THREE.MeshLambertMaterial({ flatShading: true }));
    this.water.receiveShadow = true;
    // Past the animated patch the sea is a single still sheet that fades into the fog.
    const horizon = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), this.water.material);
    horizon.position.y = -.02;
    this.scene.add(this.water, horizon);

    this.fx = {
      assets: this.assets,
      tween: (ms, step, delay = 0, done) => { this.tweens.push({ start: performance.now() + delay, ms, step, done }); },
      distance: () => this.distance,
      shake: amount => { this.tremor = Math.max(this.tremor, amount); },
      blaze: (island, power) => {
        this.blast.position.copy(island.root.position).setY(3);
        this.blast.intensity = 900 * power;
      },
    };
    document.addEventListener('visibilitychange', this.wake);
    this.wake();
  }

  /** Rendering stops with the tab hidden or the canvas scrolled away, and resumes on return. */
  watch(visible: boolean) {
    this.watching = visible;
    this.wake();
  }

  private wake = () => {
    cancelAnimationFrame(this.frameId);
    if (this.watching && !document.hidden) this.frameId = requestAnimationFrame(this.frame);
  };

  theme(dark: boolean) {
    this.look = dark ? LOOKS.dark : LOOKS.light;
    const page = new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#e6f5ff');
    this.scene.background = page;
    this.fog.color.copy(page);
    this.water.material.color.set(this.look.water);
    this.shallows.color.set(this.look.shallows);
    this.foam.color.set(this.look.foam);
    this.sun.color.set(this.look.sun);
    this.sun.intensity = this.look.sunPower;
    this.ambient.color.set(this.look.sky);
    this.ambient.groundColor.set(this.look.bounce);
    this.ambient.intensity = this.look.skyPower;
    for (const island of this.islands.values()) island.light(this.look.palette);
  }

  resize(width: number, height: number) {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  point(x: number | null, y = 0) {
    if (x === null) {
      this.pointer = undefined;
      this.hover(null);
      return;
    }
    const box = this.canvas.getBoundingClientRect();
    this.pointer = new THREE.Vector2((x - box.left) / box.width * 2 - 1, -(y - box.top) / box.height * 2 + 1);
  }

  /** A nudge sweeps across one city: the island dips and every building bobs in turn. */
  nudge(cityId: string) {
    const island = this.islands.get(cityId);
    if (island && !this.calm) wave(this.fx, island);
  }

  sync({ game, cityId, matches, labels = {} }: CityInput) {
    const before = this.previous;
    const finale = this.staging.kind === 'finale';
    const animate = !!before && !this.calm && !finale;
    const now: Snapshot = { cityId, landmarkTriggers: { ...game.landmarkTriggers }, cities: new Map() };
    this.labels = labels;

    game.cities.forEach((city, index) => {
      const layout = layoutCity(city, index, game.cities.length, this.layouts.get(city.id));
      this.layouts.set(city.id, layout);
      let island = this.islands.get(city.id);
      const founded = !island;
      if (!island) {
        island = new Island(city.id, { shallows: this.shallows, foam: this.foam });
        island.light(this.look.palette);
        this.islands.set(city.id, island);
        this.scene.add(island.root);
      }
      const grown = island.r;
      if (island.place(layout) && animate && !founded) {
        this.fx.tween(520, t => island.swell(grown / island.r + (1 - grown / island.r) * ease.out(t)));
      }

      const wanted = new Set(layout.lots.map(lot => `${lot.cardId}#${lot.copy}`));
      for (const building of [...island.buildings.values()]) {
        if (wanted.has(building.key)) continue;
        if (animate) demolish(this.fx, island, building);
        else island.remove(building);
      }
      for (const lot of layout.lots) {
        if (island.buildings.has(`${lot.cardId}#${lot.copy}`)) continue;
        const building = island.add(lot);
        // The pop-in waits for the purchased card to finish its flight from the market.
        if (animate && !founded) construct(this.fx, island, building, PURCHASE_FLIGHT_MS - 500);
      }
      for (const building of island.buildings.values()) island.fade(building, !matches(building.lot.cardId));

      const coins = { ...city.propertyCoins };
      const activations = { ...game.propertyActivations?.[city.id] };
      now.cities.set(city.id, { coins, activations });
      const old = before?.cities.get(city.id);
      if (!old || !animate) return;
      for (const cardId of new Set(layout.lots.map(lot => lot.cardId))) {
        const earned = (coins[cardId] ?? 0) - (old.coins[cardId] ?? 0);
        if (earned > 0) payout(this.fx, island, cardId, earned);
        else if (activations[cardId] !== undefined && activations[cardId] !== old.activations[cardId]) celebrate(this.fx, island, cardId);
      }
    });
    for (const [id, island] of this.islands) {
      if (game.cities.some(city => city.id === id)) continue;
      island.dispose();
      this.islands.delete(id);
      this.layouts.delete(id);
    }
    if (animate) {
      for (const [cardId, at] of Object.entries(now.landmarkTriggers)) {
        if (before!.landmarkTriggers[cardId] === at) continue;
        for (const island of this.islands.values()) celebrate(this.fx, island, cardId);
      }
    }

    this.previous = now;
    if (!before) {
      const rehearsal = this.assets.rehearsal();
      this.scene.add(rehearsal);
      this.renderer.compile(this.scene, this.camera);
      this.scene.remove(rehearsal);
    }
    if (this.staging.kind === 'finale') {
      // Every update re-places the islands in the ocean, so the line-up is restored each time, not only once.
      this.lineUp();
      if (!before) this.parade(this.staging.replay && !this.calm, game.winner, game.cities.find(city => city.id === game.winner)?.landmarks.map(stack => stack.id) ?? []);
      return;
    }
    const target = this.frameOf(cityId);
    if (!before || this.calm) {
      this.view = target;
      this.flight = undefined;
    } else if (before.cityId !== cityId || !this.flight && (target.reach !== this.view.reach || target.depth !== this.view.depth || target.x !== this.view.x || target.z !== this.view.z)) {
      this.flight = { from: { ...this.view }, to: target, start: performance.now(), ms: before.cityId !== cityId ? FLIGHT_MS : 600 };
    }
    if (before?.cityId !== cityId) this.hover(null);
  }

  /** Where each island stands in the finale: in rows, spaced for the widest. */
  private lineUp() {
    const islands = [...this.islands.values()];
    const widest = Math.max(...islands.map(island => island.r));
    islands.forEach((island, index) => {
      const spot = paradeSpot(index, islands.length, widest * 2 + 5.4);
      island.root.position.set(spot.x, 0, spot.z);
    });
  }

  /**
   * When the finale is watched live, the winner's city launches one missile at each loser in turn while the camera
   * frames the launch and its target, then pulls back over the ruins. The winner's city stands.
   */
  private parade(live: boolean, winner: string | null | undefined, winnerLandmarks: string[]) {
    const islands = [...this.islands.values()];
    const champion = islands.find(island => island.cityId === winner);
    const losers = islands.filter(island => island !== champion);
    const everything = this.frameIslands(islands, 2.8);
    if (!live) {
      for (const island of losers) {
        island.char(1);
        island.buildings.forEach(building => ruin(building, 1));
        smolder(island, this.assets);
      }
      this.view = everything;
      return;
    }
    if (!champion) {
      // A drawn game has no launch site: every city goes up where it stands.
      losers.forEach((island, index) => detonate(this.fx, island, 1500 + index * 650, this.flash));
      this.view = everything;
      return;
    }
    winnerLandmarks.forEach(cardId => celebrate(this.fx, champion, cardId));
    this.view = this.frameIslands([champion], 1.4);
    const { strikes, zoomAt } = finaleTimeline(losers.length);
    losers.forEach((target, index) => {
      const timing = strikes[index];
      strike(this.fx, this.scene, champion, target, timing, this.flash);
      this.fx.tween(0, () => {}, timing.launchAt, () => this.fly(this.frameIslands([champion, target], 3.5), FINALE.flight));
    });
    this.fx.tween(0, () => {}, zoomAt, () => this.fly(everything, FINALE.zoom));
  }

  private fly(to: View, ms: number) {
    this.flight = { from: { ...this.view }, to, start: performance.now(), ms };
  }

  /** Frames whole islands with `margin` of sea around them. */
  private frameIslands(islands: Island[], margin: number): View {
    const west = Math.min(...islands.map(island => island.root.position.x - island.r));
    const east = Math.max(...islands.map(island => island.root.position.x + island.r));
    const north = Math.min(...islands.map(island => island.root.position.z - island.r));
    const south = Math.max(...islands.map(island => island.root.position.z + island.r));
    return {
      x: (west + east) / 2, z: (north + south) / 2, reach: (east - west) / 2 + margin,
      // The near row looms larger than the far one, so the frame needs slack beyond the plain footprint.
      depth: (south - north) / 2 * 1.22 + margin,
    };
  }

  /** Frames what a city has built, with a margin of shore, instead of the whole island: buildings stay large on screen. */
  private frameOf(cityId: string): View {
    const island = this.islands.get(cityId);
    if (!island) return this.view;
    let west = -2.4, east = 2.4, north = -2.4, south = 2.4;
    for (const { lot } of island.buildings.values()) {
      const half = FOOTPRINT[lot.landmark ? 'landmark' : 'establishment'];
      west = Math.min(west, lot.x - half), east = Math.max(east, lot.x + half);
      north = Math.min(north, lot.z - half), south = Math.max(south, lot.z + half);
    }
    return {
      x: island.root.position.x + (west + east) / 2, z: island.root.position.z + (north + south) / 2,
      reach: (east - west) / 2 + 1.3, depth: (south - north) / 2 + 1.3,
    };
  }

  private hover(cardId: string | null) {
    if (cardId === this.hovered) return;
    this.hovered = cardId;
    this.canvas.style.cursor = cardId ? 'help' : '';
    this.onHover(cardId);
  }

  private pick() {
    const island = this.previous && this.islands.get(this.previous.cityId);
    if (!this.pointer || !island || this.flight || this.staging.kind === 'finale') return this.hover(null);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(island.targets(), false)[0];
    this.hover(hit ? hit.object.userData.cardId as string : null);
  }

  private frame = (time: number) => {
    this.frameId = requestAnimationFrame(this.frame);
    const running = this.tweens;
    this.tweens = [];
    for (const tween of running) {
      const t = tween.ms ? (time - tween.start) / tween.ms : time >= tween.start ? 1 : -1;
      if (t >= 0) tween.step(Math.min(1, t));
      if (t >= 1) tween.done?.();
      else this.tweens.push(tween);
    }

    if (this.flight) {
      const { from, to, start, ms } = this.flight;
      const t = Math.min(1, (time - start) / ms), k = ease.inOut(t);
      // The camera rises a little mid-flight so the crossing reads as a glide over open water.
      const arc = Math.sin(Math.PI * t) * Math.hypot(to.x - from.x, to.z - from.z) * .12;
      const blend = (a: number, b: number) => a + (b - a) * k;
      this.view = { x: blend(from.x, to.x), z: blend(from.z, to.z), reach: blend(from.reach, to.reach) + arc, depth: blend(from.depth, to.depth) + arc };
      if (t === 1) this.flight = undefined;
    }
    const upright = Math.tan(this.camera.fov * Math.PI / 360);
    this.distance = Math.max(this.view.reach / (upright * this.camera.aspect), (this.view.depth * Math.sin(PITCH) + 1.7) / upright) * 1.02;
    const shake = this.tremor * .5;
    this.tremor *= .92;
    const focus = new THREE.Vector3(this.view.x + Math.sin(time * .09) * shake, 1 + Math.cos(time * .11) * shake, this.view.z);
    this.camera.position.copy(focus).addScaledVector(SIGHT, this.distance);
    this.camera.lookAt(focus);
    this.fog.near = this.distance * 1.15;
    this.fog.far = this.distance * 3.4;

    const span = Math.max(16, this.view.reach * 1.25);
    const shadow = this.sun.shadow.camera;
    shadow.left = shadow.bottom = -span;
    shadow.right = shadow.top = span;
    shadow.far = span * 6;
    shadow.updateProjectionMatrix();
    this.sun.target.position.set(this.view.x, 0, this.view.z);
    this.sun.position.copy(this.sun.target.position).addScaledVector(SUN, span * 3);

    const surface = this.water.geometry.getAttribute('position');
    for (let i = 0; i < surface.count; i++) {
      surface.setY(i, (Math.sin(surface.getX(i) * .55 + time * .0011) + Math.cos(surface.getZ(i) * .6 + time * .0009)) * .04 * this.swell[i]);
    }
    surface.needsUpdate = true;
    this.foam.opacity = .62 + Math.sin(time * .0016) * .2;

    this.pick();
    const viewed = this.staging.kind === 'city' && this.previous ? this.islands.get(this.previous.cityId) : undefined;
    for (const island of this.islands.values()) {
      if (island.smoke.children.length) drift(island, time);
      if (island !== viewed) continue;
      for (const building of island.buildings.values()) {
        const lift = building.lot.cardId === this.hovered ? .16 : 0;
        building.holder.position.y += (GROUND + lift - building.holder.position.y) * .22;
      }
    }
    this.renderer.render(this.scene, this.camera);

    const { clientWidth, clientHeight } = this.canvas;
    for (const [cityId, plate] of Object.entries(this.labels)) {
      const island = this.islands.get(cityId);
      if (!island) continue;
      const foot = new THREE.Vector3(island.root.position.x, 0, island.root.position.z + island.r + 1.5).project(this.camera);
      plate.style.transform = `translate(-50%, 0) translate(${(foot.x + 1) / 2 * clientWidth}px, ${(1 - foot.y) / 2 * clientHeight}px)`;
    }
  };

  dispose() {
    cancelAnimationFrame(this.frameId);
    document.removeEventListener('visibilitychange', this.wake);
    for (const island of this.islands.values()) island.dispose();
    this.scene.traverse(node => {
      const mesh = node as THREE.Mesh;
      mesh.geometry?.dispose();
      for (const material of [mesh.material].flat()) (material as THREE.Material | undefined)?.dispose();
    });
    for (const item of [this.assets, this.shallows, this.foam, this.sun.shadow.map, this.renderer]) item?.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }
}

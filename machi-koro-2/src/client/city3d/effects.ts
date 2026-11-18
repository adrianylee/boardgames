import * as THREE from 'three';
import { GROUND, ruin } from './island.ts';
import type { Building, Island } from './island.ts';
import { FINALE } from './finale.ts';
import type { Strike } from './finale.ts';

export interface Fx {
  /** Runs `step` with 0..1 over `ms`, starting after `delay`. */
  tween(ms: number, step: (t: number) => void, delay?: number, done?: () => void): void;
  /** Distance from the camera to what it looks at, so labels keep a readable size. */
  distance(): number;
  shake(amount: number): void;
  /** Lights the one blast lamp the scene owns from this island; `power` fades from 1 to 0. */
  blaze(island: Island, power: number): void;
  assets: Assets;
}

export const ease = {
  out: (t: number) => 1 - (1 - t) ** 3,
  inOut: (t: number) => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2,
  back: (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
};

/** Geometry and materials every effect shares, created once per scene. */
export class Assets {
  coin = new THREE.CylinderGeometry(.11, .11, .035, 10);
  star = new THREE.OctahedronGeometry(.09);
  blob = new THREE.IcosahedronGeometry(1, 1);
  puff = new THREE.IcosahedronGeometry(1, 0);
  wave = new THREE.RingGeometry(.86, 1, 56).rotateX(-Math.PI / 2);
  shaft = new THREE.CylinderGeometry(.2, .22, 1.4, 14).translate(0, .7, 0);
  band = new THREE.CylinderGeometry(.215, .215, .14, 14).translate(0, 1.12, 0);
  nose = new THREE.ConeGeometry(.2, .55, 14).translate(0, 1.675, 0);
  fin = new THREE.BoxGeometry(.05, .46, .3).translate(0, .23, .3);
  flame = new THREE.ConeGeometry(.17, .9, 12).rotateX(Math.PI).translate(0, -.45, 0);
  gold = new THREE.MeshLambertMaterial({ color: 0xffc933, emissive: 0x9a5b00, emissiveIntensity: .55 });
  dust = new THREE.MeshLambertMaterial({ color: 0xefe2c0 });
  soot = new THREE.MeshLambertMaterial({ color: 0x4b4744, flatShading: true });
  ember = new THREE.MeshBasicMaterial({ color: 0xff7a2e });
  cloud = new THREE.MeshLambertMaterial({ color: 0xfff0b0, emissive: 0xff8a1e, flatShading: true });
  glare = new THREE.MeshBasicMaterial({ color: 0xfff4d6, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  ripple = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
  hull = new THREE.MeshLambertMaterial({ color: 0xf1f0ea });
  paint = new THREE.MeshLambertMaterial({ color: 0xd8402f });
  blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  tag = new THREE.SpriteMaterial({ map: this.blank, transparent: true, depthTest: false, opacity: 0 });

  /**
   * One throwaway mesh per effect material. Compiling these with the scene up front keeps the first
   * payout or explosion from stalling on shader compilation in the middle of its animation.
   */
  rehearsal() {
    const group = new THREE.Group();
    for (const material of [this.gold, this.dust, this.soot, this.ember, this.cloud, this.glare, this.ripple, this.hull, this.paint]) {
      group.add(new THREE.Mesh(this.puff, material));
    }
    group.add(new THREE.Sprite(this.tag));
    return group;
  }

  dispose() {
    for (const item of Object.values(this)) (item as { dispose?: () => void }).dispose?.();
  }
}

const top = (building: Building) => building.lot.landmark ? 2.6 : 1.15;

function centre(buildings: Building[]) {
  const middle = new THREE.Vector3();
  for (const building of buildings) middle.add(building.holder.position);
  return middle.divideScalar(buildings.length);
}

function hop(fx: Fx, building: Building, delay: number) {
  fx.tween(680, t => {
    const fade = 1 - t;
    const wobble = Math.sin(t * Math.PI * 4) * fade;
    building.model.position.y = Math.abs(Math.sin(t * Math.PI * 2)) * fade * (building.lot.landmark ? .5 : .42);
    building.model.scale.set(1 - wobble * .07, 1 + wobble * .14, 1 - wobble * .07);
  }, delay);
}

function burst(fx: Fx, island: Island, building: Building, count: number, geometry: THREE.BufferGeometry, delay: number) {
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(geometry, fx.assets.gold);
    const angle = Math.random() * Math.PI * 2, spread = .5 + Math.random() * .7, lift = 2.6 + Math.random() * 1.4;
    const from = building.holder.position.clone().setY(GROUND + top(building) * .7);
    const spin = new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9);
    mesh.visible = false;
    island.root.add(mesh);
    fx.tween(900, t => {
      mesh.visible = true;
      mesh.position.set(from.x + Math.sin(angle) * spread * t, from.y + lift * t - 2.9 * t * t, from.z + Math.cos(angle) * spread * t);
      mesh.rotation.set(spin.x * t, spin.y * t, spin.z * t + Math.PI / 2);
      mesh.scale.setScalar(Math.min(1, t * 6) * Math.min(1, (1 - t) * 4));
    }, delay + i * 45, () => island.root.remove(mesh));
  }
}

function label(fx: Fx, island: Island, text: string, position: THREE.Vector3, delay: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.font = '700 84px "DM Sans Variable", system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.lineWidth = 14;
  context.strokeStyle = '#3a2a00';
  context.strokeText(text, 128, 68);
  context.fillStyle = '#ffd230';
  context.fillText(text, 128, 68);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = fx.assets.tag.clone();
  material.map = texture;
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = 10;
  island.root.add(sprite);
  fx.tween(1500, t => {
    const size = fx.distance() * .075 * ease.back(Math.min(1, t * 5));
    sprite.scale.set(size * 2, size, 1);
    sprite.position.copy(position).setY(position.y + ease.out(t) * 1.1);
    material.opacity = Math.min(1, t * 8) * Math.min(1, (1 - t) * 3.2);
  }, delay, () => {
    island.root.remove(sprite);
    material.dispose();
    texture.dispose();
  });
}

/** Every copy of a building hops, throws coins, and one shared "+N" floats above the group. */
export function payout(fx: Fx, island: Island, cardId: string, amount: number) {
  const copies = island.copies(cardId);
  if (!copies.length) return;
  const coins = Math.min(9, Math.max(copies.length, amount));
  copies.forEach((building, index) => {
    hop(fx, building, index * 70);
    burst(fx, island, building, Math.round(coins / copies.length) || 1, fx.assets.coin, 120 + index * 70);
  });
  const middle = centre(copies);
  label(fx, island, `+${amount}`, middle.setY(GROUND + top(copies[0]) + .7), 160);
}

/** A building that activated without earning (a landmark's rule, a swap) hops and throws sparks. */
export function celebrate(fx: Fx, island: Island, cardId: string) {
  island.copies(cardId).forEach((building, index) => {
    hop(fx, building, index * 70);
    if (building.lot.landmark) burst(fx, island, building, 7, fx.assets.star, 80);
  });
}

export function construct(fx: Fx, island: Island, building: Building, delay: number) {
  const { model, holder } = building;
  model.scale.setScalar(.001);
  fx.tween(620, t => {
    const grow = ease.back(t);
    model.scale.set(grow, grow * (1 + Math.sin(t * Math.PI) * .18), grow);
    model.position.y = (1 - ease.out(t)) * .7;
  }, delay, () => { model.scale.setScalar(1); model.position.y = 0; });
  const reach = building.lot.landmark ? 1.7 : .8;
  for (let i = 0; i < 8; i++) {
    const mesh = new THREE.Mesh(fx.assets.puff, fx.assets.dust);
    const angle = i / 8 * Math.PI * 2 + Math.random();
    mesh.visible = false;
    island.root.add(mesh);
    fx.tween(700, t => {
      mesh.visible = true;
      const out = reach * (.5 + ease.out(t) * .8);
      mesh.position.set(holder.position.x + Math.sin(angle) * out, GROUND + .12 + t * .3, holder.position.z + Math.cos(angle) * out);
      mesh.scale.setScalar(Math.sin(Math.PI * Math.min(1, t * 1.1)) * .2 * reach);
    }, delay + 260, () => island.root.remove(mesh));
  }
}

export function demolish(fx: Fx, island: Island, building: Building) {
  island.buildings.delete(building.key);
  fx.tween(320, t => building.model.scale.setScalar(Math.max(.001, 1 - ease.out(t))), 0, () => island.remove(building));
}

/** A nudge: the island dips, a ripple runs out over the water, and the buildings bob one after another from west to east. */
export function wave(fx: Fx, island: Island) {
  const sweep = 460;
  for (const building of island.buildings.values()) {
    const { model } = building;
    fx.tween(420, t => {
      const swing = Math.sin(t * Math.PI * 3) * (1 - t);
      model.position.y = Math.sin(Math.PI * t) * .3;
      model.scale.set(1 - swing * .1, 1 + swing * .2, 1 - swing * .1);
      model.rotation.z = -swing * .12;
    }, (building.lot.x + island.r) / (island.r * 2) * sweep, () => { model.rotation.z = 0; });
  }
  fx.tween(sweep + 420, t => { island.root.position.y = -Math.sin(Math.PI * Math.min(1, t * 1.4)) * .14 * (1 - t); }, 0, () => { island.root.position.y = 0; });
  const ripple = fx.assets.ripple.clone();
  const ring = new THREE.Mesh(fx.assets.wave, ripple);
  ring.position.y = .2;
  island.root.add(ring);
  fx.tween(900, t => {
    ring.scale.setScalar(island.r * .9 + (island.r * .5 + 3) * ease.out(t));
    ripple.opacity = .7 * (1 - t);
  }, 0, () => {
    island.root.remove(ring);
    ripple.dispose();
  });
  fx.shake(.12);
}

/** Smoke and embers that stay on a scorched island for as long as it is on screen. */
export function smolder(island: Island, assets: Assets) {
  if (island.smoke.children.length) return;
  for (let i = 0; i < 7; i++) island.smoke.add(new THREE.Mesh(assets.puff, assets.soot));
  for (let i = 0; i < 6; i++) {
    const ember = new THREE.Mesh(assets.star, assets.ember);
    const angle = i * 2.4 + island.r, reach = island.r * (.2 + (i % 4) * .17);
    ember.position.set(Math.sin(angle) * reach, GROUND + .05, Math.cos(angle) * reach);
    island.smoke.add(ember);
  }
}

export function drift(island: Island, time: number) {
  island.smoke.children.forEach((mesh, index) => {
    if (index >= 7) {
      mesh.scale.setScalar(.5 + .5 * Math.sin(time * .004 + index * 2.1) ** 2);
      return;
    }
    const phase = (time * .00009 + index / 7) % 1;
    const angle = index * 2.4, reach = island.r * (.15 + (index % 3) * .2);
    mesh.position.set(
      Math.sin(angle) * reach + phase * 1.6 + Math.sin(phase * 5 + index) * .25,
      GROUND + .4 + phase * (3.4 + island.r * .3),
      Math.cos(angle) * reach,
    );
    mesh.scale.setScalar(Math.sin(Math.PI * phase) ** .7 * (.34 + (index % 3) * .12) * (.5 + island.r / 9));
  });
}

/**
 * One island's end: flash, fireball rising into a mushroom cloud, a shockwave across the water,
 * buildings folding outward from the centre, and the land burning down to soot.
 */
export function detonate(fx: Fx, island: Island, delay: number, flash: () => void) {
  const R = island.r;
  const group = new THREE.Group();
  group.visible = false;
  island.root.add(group);
  const cloud = fx.assets.cloud.clone(), glare = fx.assets.glare.clone(), ripple = fx.assets.ripple.clone();
  const fireball = new THREE.Mesh(fx.assets.blob, glare);
  const wave = new THREE.Mesh(fx.assets.wave, ripple);
  wave.position.y = .2;
  const blobs = (count: number) => Array.from({ length: count }, () => {
    const mesh = new THREE.Mesh(fx.assets.blob, cloud);
    mesh.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    group.add(mesh);
    return mesh;
  });
  const cap = blobs(8), stem = blobs(5), skirt = blobs(9);
  group.add(fireball, wave);

  const hot = new THREE.Color(0xfff0b0), ash = new THREE.Color(0x5b5552);
  const fire = new THREE.Color(0xff8a1e), cinder = new THREE.Color(0x3a0d00);
  fx.tween(0, () => {}, delay, () => {
    group.visible = true;
    flash();
    fx.shake(.5);
  });
  fx.tween(700, t => {
    fireball.scale.setScalar(R * (.25 + 1.3 * ease.out(t)));
    glare.opacity = 1 - t * t;
  }, delay, () => { fireball.visible = false; });
  fx.tween(1700, t => fx.blaze(island, (1 - t) ** 2), delay);
  fx.tween(1500, t => {
    wave.scale.setScalar(R * .5 + (R + 10) * ease.out(t));
    ripple.opacity = .85 * (1 - t);
  }, delay, () => { wave.visible = false; });
  fx.tween(3600, t => {
    const rise = ease.out(Math.min(1, t * 1.3));
    const fade = t < .7 ? 1 : 1 - (t - .7) / .3;
    const heat = 1 - Math.min(1, Math.max(0, (t - .06) / .5));
    cloud.color.copy(ash).lerp(hot, heat);
    cloud.emissive.copy(cinder).lerp(fire, heat);
    cloud.emissiveIntensity = 1.5 * heat;
    const height = .6 + rise * (R * .8 + 2.4) + (1 - fade) * 1.5, girth = R * (.14 + .3 * rise);
    cap.forEach((mesh, index) => {
      if (!index) {
        mesh.position.set(0, height, 0);
        mesh.scale.setScalar(girth * fade);
        return;
      }
      const angle = index / 7 * Math.PI * 2 + t * .6;
      mesh.position.set(Math.sin(angle) * girth * .8, height - girth * .32, Math.cos(angle) * girth * .8);
      mesh.scale.setScalar(girth * .62 * fade);
      mesh.rotation.x += .01;
    });
    stem.forEach((mesh, index) => {
      mesh.position.set(Math.sin(index * 2 + t * 3) * .12 * R * .2, height * (index + .5) / 5.6, 0);
      mesh.scale.setScalar(R * (.09 + .06 * rise) * (1 + (index % 2) * .2) * fade);
    });
    skirt.forEach((mesh, index) => {
      const angle = index / 9 * Math.PI * 2, out = R * (.15 + .85 * ease.out(Math.min(1, t * 2)));
      mesh.position.set(Math.sin(angle) * out, GROUND + .25, Math.cos(angle) * out);
      mesh.scale.set(1, .7, 1).multiplyScalar(R * .15 * Math.sin(Math.PI * Math.min(1, t * 1.6)) ** .5);
    });
  }, delay, () => {
    island.root.remove(group);
    for (const material of [cloud, glare, ripple]) material.dispose();
  });
  fx.tween(1100, t => island.char(ease.out(t)), delay + 120, () => island.char(1));
  for (const building of island.buildings.values()) {
    // The blast throws every building outward in a tumbling arc; it lands as a flattened wreck.
    const { holder, model, lot, wreck } = building;
    const distance = Math.hypot(lot.x, lot.z);
    const away = distance > .1 ? Math.atan2(lot.x, lot.z) : wreck.lean * 12;
    const far = (lot.landmark ? .5 : .9) + wreck.squash * 1.4;
    const home = holder.position.clone();
    fx.tween(950, t => {
      const out = ease.out(t) * far, air = Math.sin(Math.PI * t);
      ruin(building, ease.out(t));
      holder.position.set(home.x + Math.sin(away) * out, GROUND + air * (1 + far), home.z + Math.cos(away) * out);
      model.rotation.x += air * 2.6 * Math.sign(wreck.pitch || 1);
      model.rotation.z += air * 1.8 * Math.sign(wreck.lean || 1);
    }, delay + 90 + distance / R * 420);
  }
  fx.tween(0, () => {}, delay + 900, () => smolder(island, fx.assets));
}

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const UP = new THREE.Vector3(0, 1, 0);

/**
 * One missile from the winner's town square to a losing city: it rises out of the square, assembling as it climbs,
 * hangs with its engine lit, then fires in an arc over the water and sets off `detonate` where it lands.
 */
export function strike(fx: Fx, stage: THREE.Object3D, from: Island, target: Island, { spawnAt, launchAt, impactAt }: Strike, flash: () => void) {
  const { assets } = fx;
  const rocket = new THREE.Group();
  // The body hangs below the group's origin so the missile turns about its middle in flight.
  const body = new THREE.Group();
  body.position.y = -.9;
  const shaft = new THREE.Mesh(assets.shaft, assets.hull);
  const band = new THREE.Mesh(assets.band, assets.paint);
  const nose = new THREE.Mesh(assets.nose, assets.paint);
  const fins = Array.from({ length: 4 }, (_, index) => {
    const fin = new THREE.Mesh(assets.fin, assets.paint);
    fin.rotation.y = index * Math.PI / 2;
    return fin;
  });
  const heat = assets.glare.clone();
  heat.color.set(0xffb347);
  const flame = new THREE.Mesh(assets.flame, heat);
  for (const mesh of [shaft, band, nose, ...fins]) mesh.castShadow = true;
  body.add(shaft, band, nose, ...fins, flame);
  rocket.add(body);
  rocket.scale.setScalar(1.5);
  rocket.visible = false;
  stage.add(rocket);

  const pad = from.root.position.clone().setY(GROUND + .03);
  const hover = pad.clone().setY(GROUND + 4.6);
  const glow = assets.ripple.clone();
  glow.color.set(0xffb45e);
  const ring = new THREE.Mesh(assets.wave, glow);
  ring.position.copy(pad);
  ring.visible = false;
  stage.add(ring);

  const rising = launchAt - spawnAt;
  fx.tween(rising, t => {
    ring.visible = true;
    ring.scale.setScalar(1.2 + .5 * ease.out(t) + Math.sin(t * Math.PI * 6) * .06);
    glow.opacity = .9 * Math.min(1, t * 5);
  }, spawnAt, () => {
    stage.remove(ring);
    glow.dispose();
  });
  fx.tween(FINALE.spawn, t => {
    const rise = ease.out(t);
    rocket.visible = true;
    rocket.position.lerpVectors(pad.clone().setY(GROUND - 1.2), hover, rise);
    rocket.rotation.set(0, (1 - rise) * Math.PI * 3, 0);
    body.scale.setScalar(.35 + .65 * ease.out(clamp(t * 1.4)));
    band.scale.setScalar(Math.max(.001, ease.back(clamp((t - .3) / .3))));
    nose.scale.setScalar(Math.max(.001, ease.back(clamp((t - .45) / .3))));
    for (const fin of fins) fin.scale.set(1, Math.max(.001, ease.back(clamp((t - .65) / .35))), Math.max(.001, ease.back(clamp((t - .65) / .35))));
    flame.scale.setScalar(.001);
  }, spawnAt);
  fx.tween(rising - FINALE.spawn, t => {
    rocket.position.y = hover.y + Math.sin(t * Math.PI * 2) * .06;
    flame.scale.set(.5, .35 + Math.random() * .15, .5);
  }, spawnAt + FINALE.spawn);

  const end = target.root.position.clone().setY(GROUND + .5);
  const reach = hover.distanceTo(end);
  const climb = 2.2 + reach * .28;
  const path = new THREE.CubicBezierCurve3(hover, hover.clone().setY(hover.y + climb * 1.25),
    end.clone().setY(end.y + climb * 1.25), end);
  const tangent = new THREE.Vector3();
  let trail = hover.clone();
  fx.tween(0, () => {}, launchAt, () => {
    fx.shake(.14);
    for (let i = 0; i < 8; i++) {
      const puff = new THREE.Mesh(assets.puff, assets.dust);
      const angle = i / 8 * Math.PI * 2 + Math.random();
      puff.scale.setScalar(.001);
      stage.add(puff);
      fx.tween(800, t => {
        const out = .5 + ease.out(t) * 1.3;
        puff.position.set(pad.x + Math.sin(angle) * out, GROUND + .15 + t * .5, pad.z + Math.cos(angle) * out);
        puff.scale.setScalar(Math.sin(Math.PI * Math.min(1, t * 1.1)) * .38);
      }, 0, () => stage.remove(puff));
    }
  });
  fx.tween(impactAt - launchAt, t => {
    // The missile picks up speed off the pad and comes down fastest.
    const s = t ** 1.6;
    path.getPoint(s, rocket.position);
    path.getTangent(s, tangent);
    rocket.quaternion.setFromUnitVectors(UP, tangent);
    flame.scale.set(.8, 1 + Math.random() * .5, .8);
    if (rocket.position.distanceTo(trail) < .3) return;
    trail = rocket.position.clone();
    const puff = new THREE.Mesh(assets.puff, assets.dust);
    puff.position.copy(trail).addScaledVector(tangent, -1.4);
    const size = (k: number) => (.24 + k * .5) * (1 - k) ** .6;
    puff.scale.setScalar(size(0));
    stage.add(puff);
    fx.tween(1200, k => puff.scale.setScalar(size(k)), 0, () => stage.remove(puff));
  }, launchAt, () => {
    stage.remove(rocket);
    heat.dispose();
  });
  detonate(fx, target, impactAt, flash);
}

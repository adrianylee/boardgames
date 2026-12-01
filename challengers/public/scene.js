// The 3D beach: sand, sea, two towels (the beach halves), six beach chairs per side (the benches), totes (decks),
// coolers (exhaust piles) and a waving pennant. It renders one match view at a time and tweens cards between states.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cardCanvas } from './art.js';

const FONT = "'Baloo 2', system-ui, sans-serif";
const CW = 1.75, CH = 2.45, CT = 0.05;
const SEATX = [-6.6, -4.4, -2.2, 0, 2.2, 4.4];
const BENCH_Z = { near: 5.6, far: -5.9 };
const STACK_Z = { near: 1.9, far: -2.6 };
const DECK = { near: new THREE.Vector3(7.4, 0, 2.6), far: new THREE.Vector3(7.4, 0, -3.1) };
const COOLER = { near: new THREE.Vector3(-9.2, 0, 3.4), far: new THREE.Vector3(-9.2, 0, -3.9) };

export function createScene(canvas, { info, onHover }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#bfe9f0');
  scene.fog = new THREE.Fog('#bfe9f0', 30, 56);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
  let narrow = false;
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; narrow = w / h < 0.95;
    // pull the camera back until the whole beach (coolers to sandcastle, chairs to chairs) fits the frame
    const dir = narrow ? new THREE.Vector3(0, 34, 12.5).normalize() : new THREE.Vector3(0, 20, 15.5).normalize();
    const vh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), hh = vh * camera.aspect;
    const dist = Math.max(25, 11.8 / hh, (narrow ? 8.2 : 7.4) / vh);
    const target = new THREE.Vector3(-0.8, 0, narrow ? 0.2 : 0.5);
    camera.position.copy(target).addScaledVector(dir, dist); camera.lookAt(target);
    scene.fog.near = dist + 6; scene.fog.far = dist + 32;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);

  scene.add(new THREE.HemisphereLight('#fff7e0', '#e6b77a', 1.1));
  const sun = new THREE.DirectionalLight('#fff1d0', 2.1); sun.position.set(-8, 16, 7); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 13, bottom: -13 }); sun.shadow.bias = -0.0005;
  scene.add(sun);

  const sandGeo = new THREE.PlaneGeometry(48, 34, 120, 90), pos = sandGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); pos.setZ(i, Math.sin(x * 0.9 + y * 0.3) * 0.015 + Math.sin(y * 1.7) * 0.01 - 0.03); }
  sandGeo.computeVertexNormals();
  const sand = new THREE.Mesh(sandGeo, new THREE.MeshStandardMaterial({ color: '#f1d9a6', roughness: 1 }));
  sand.rotation.x = -Math.PI / 2; sand.receiveShadow = true; scene.add(sand);
  const seaMat = new THREE.MeshStandardMaterial({ color: '#2fa7b8', roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.92 });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(70, 16), seaMat); sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.06, -17.5); scene.add(sea);
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(70, 0.5), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.8 }));
  foam.rotation.x = -Math.PI / 2; foam.position.set(0, 0.08, -9.6); scene.add(foam);

  function stripes(a, b, n = 8) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
    for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(i * (256 / n), 0, 256 / n, 128); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  const towels = {};
  for (const k of ['near', 'far']) {
    const mat = new THREE.MeshStandardMaterial({ map: stripes('#ff6f59', '#fff3e0'), roughness: 0.9 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 4.3), mat);
    m.rotation.x = -Math.PI / 2; m.position.set(-0.8, 0.02, k === 'near' ? 2.05 : -2.55); m.receiveShadow = true; scene.add(m); towels[k] = mat;
  }
  const chairMats = { near: new THREE.MeshStandardMaterial({ color: '#ffb4a2', roughness: 0.7 }), far: new THREE.MeshStandardMaterial({ color: '#a9c4ff', roughness: 0.7 }) };
  const wood = new THREE.MeshStandardMaterial({ color: '#c98d53', roughness: 0.8 });
  for (const k of ['near', 'far']) SEATX.forEach((x) => {
    const g = new THREE.Group(), mat = chairMats[k];
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 1.5), mat); seat.position.y = 0.32; seat.castShadow = true; g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.0, 0.06), mat); back.position.set(0, 0.75, -0.75); back.rotation.x = -0.35; back.castShadow = true; g.add(back);
    for (const sx of [-0.9, 0.9]) for (const sz of [-0.7, 0.7]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34), wood); leg.position.set(sx, 0.16, sz); g.add(leg); }
    g.position.set(x, 0, BENCH_Z[k]); if (k === 'far') g.rotation.y = Math.PI; scene.add(g);
  });
  // coolers (exhaust)
  const coolers = {};
  for (const k of ['near', 'far']) {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new RoundedBoxGeometry(2, 1.1, 1.4, 3, 0.12), new THREE.MeshStandardMaterial({ color: k === 'near' ? '#ff6f59' : '#3a6fd8', roughness: 0.5 }));
    box.position.y = 0.55; box.castShadow = true; g.add(box);
    const lid = new THREE.Mesh(new RoundedBoxGeometry(2.1, 0.25, 1.5, 3, 0.1), new THREE.MeshStandardMaterial({ color: '#fffaf0' })); lid.position.y = 1.2; lid.castShadow = true; g.add(lid);
    g.position.copy(COOLER[k]); scene.add(g); coolers[k] = g;
  }
  // a sandcastle and an umbrella for scenery
  {
    const m = new THREE.MeshStandardMaterial({ color: '#e7c88c', roughness: 1 }), g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(2, 0.7, 1.6), m); base.position.y = 0.35; g.add(base);
    [[-0.8, -0.6], [0.8, -0.6], [-0.8, 0.6], [0.8, 0.6]].forEach(([a, b]) => { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.3, 14), m); t.position.set(a, 0.65, b); g.add(t); const c = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.5, 14), m); c.position.set(a, 1.55, b); g.add(c); });
    const keep = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 1.8, 16), m); keep.position.y = 0.9; g.add(keep);
    g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; }); g.position.set(10.6, 0, -0.4); scene.add(g);
    const u = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.6), new THREE.MeshStandardMaterial({ color: '#fff' })); pole.position.y = 1.8; u.add(pole);
    const top = new THREE.Mesh(new THREE.ConeGeometry(1.9, 0.8, 16, 1, true), new THREE.MeshStandardMaterial({ map: stripes('#ff6f59', '#fffaf0'), side: THREE.DoubleSide })); top.position.y = 3.6; u.add(top);
    u.traverse((o) => (o.castShadow = true)); u.position.set(-12, 0, -5.5); u.rotation.z = 0.12; scene.add(u);
  }

  // cards
  const texCache = new Map();
  function faceTex(id) {
    if (!texCache.has(id)) texCache.set(id, cardCanvas(info(id), { font: FONT, w: 360 }).then((c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }));
    return texCache.get(id);
  }
  const backTex = (() => {
    const c = document.createElement('canvas'); c.width = 180; c.height = 252; const x = c.getContext('2d');
    x.fillStyle = '#2fa7b8'; x.fillRect(0, 0, 180, 252);
    x.fillStyle = '#f4b63b'; x.beginPath(); x.arc(90, 126, 46, 0, 7); x.fill();
    x.strokeStyle = '#fff'; x.lineWidth = 6;
    for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(0, 190 + i * 14); for (let k = 0; k <= 180; k += 10) x.lineTo(k, 190 + i * 14 + Math.sin(k / 14) * 4); x.stroke(); }
    x.fillStyle = '#fff'; x.font = `800 22px ${FONT}`; x.textAlign = 'center'; x.fillText('SANDCASTLE', 90, 40); x.fillText('OPEN', 90, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const cardGeo = new RoundedBoxGeometry(CW, CT, CH, 2, 0.04);
  const edgeMat = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.6 });
  const backMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.6 });
  const plane = new THREE.PlaneGeometry(CW * 0.98, CH * 0.98);
  function makeCard(u, id) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(cardGeo, edgeMat); body.castShadow = true; body.receiveShadow = true; g.add(body);
    const faceMat = new THREE.MeshStandardMaterial({ color: '#fff', roughness: 0.55 });
    const face = new THREE.Mesh(plane, faceMat); face.rotation.x = -Math.PI / 2; face.position.y = CT / 2 + 0.002; g.add(face);
    const back = new THREE.Mesh(plane, backMat); back.rotation.x = Math.PI / 2; back.position.y = -CT / 2 - 0.002; g.add(back);
    faceTex(id).then((t) => { faceMat.map = t; faceMat.needsUpdate = true; });
    for (const o of [g, body, face]) o.userData = { u, id };
    scene.add(g); return g;
  }
  function deckBlock(k) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(CW, 1, CH), [edgeMat, edgeMat, backMat, edgeMat, edgeMat, edgeMat]);
    m.castShadow = true; m.position.copy(DECK[k]); scene.add(m); return m;
  }
  const decks = { near: deckBlock('near'), far: deckBlock('far') };
  // pennant
  const flag = new THREE.Group();
  const clothGeo = new THREE.PlaneGeometry(1.2, 0.75, 16, 6); clothGeo.translate(0.6, 0, 0);
  const clothMat = new THREE.MeshStandardMaterial({ color: '#ff6f59', side: THREE.DoubleSide, roughness: 0.8 });
  const cloth = new THREE.Mesh(clothGeo, clothMat); cloth.position.y = 2.15; flag.add(cloth);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.5), new THREE.MeshStandardMaterial({ color: '#8a5a2b' })); pole.position.y = 1.25; flag.add(pole);
  flag.traverse((o) => (o.castShadow = true)); scene.add(flag);
  const clothBase = clothGeo.attributes.position.array.slice();
  const flagTarget = new THREE.Vector3(0, 0, 0);

  const meshes = new Map(), tween = new Map();
  let current = null, highlight = new Set();
  const stackPos = (k, i, n, holding) => {
    const z = STACK_Z[k], dir = k === 'near' ? 1 : -1;
    if (holding) { const d = n - 1 - i; return new THREE.Vector3(-1.6 - d * 0.24, 0.05 + i * 0.06, z + d * 0.12 * dir); }
    return new THREE.Vector3(-5.2 + i * 1.95, 0.05 + i * 0.06, z);
  };
  function show(m, nearSide, colors) {
    current = { m, nearSide };
    const keys = nearSide === 0 ? ['near', 'far'] : ['far', 'near'];
    towels.near.map = stripes(colors[m.sides[nearSide].pi] || '#ff6f59', '#fff3e0'); towels.near.needsUpdate = true;
    towels.far.map = stripes(colors[m.sides[1 - nearSide].pi] || '#3a6fd8', '#eaf2ff'); towels.far.needsUpdate = true;
    const live = new Set();
    m.sides.forEach((S, si) => {
      const k = keys[si], holding = m.holder === si, rot = k === 'far' ? Math.PI : 0;
      S.stack.forEach((c, i) => {
        live.add(c.u);
        let g = meshes.get(c.u);
        if (!g) { g = makeCard(c.u, c.id); g.position.copy(DECK[k]).setY(1.2); g.rotation.x = Math.PI; meshes.set(c.u, g); }
        tween.set(g, { p: stackPos(k, i, S.stack.length, holding), ry: rot + (i % 2 ? 0.04 : -0.03), s: 1 });
      });
      let x = 0;
      // a seventh chair (a trainer rule) squeezes the row into the same six-chair width
      const seats = S.seats || SEATX.length, seatX = (i) => (seats <= SEATX.length ? SEATX[i] : SEATX[0] + ((SEATX.at(-1) - SEATX[0]) * i) / (seats - 1));
      S.bench.forEach((seat) => {
        const cx = seat.span === 2 ? (seatX(x) + seatX(x + 1)) / 2 : seatX(x);
        seat.cards.forEach((c, j) => {
          live.add(c.u);
          let g = meshes.get(c.u); if (!g) { g = makeCard(c.u, c.id); g.position.set(cx, 2, BENCH_Z[k]); meshes.set(c.u, g); }
          tween.set(g, { p: new THREE.Vector3(cx, 0.4 + j * 0.05, BENCH_Z[k] + j * 0.16 * (k === 'near' ? -1 : 1)), ry: rot + (j - seat.cards.length / 2) * 0.06, s: 0.7 });
        });
        x += seat.span;
      });
      S.exhaust.slice(-3).forEach((c, j) => {
        live.add(c.u);
        let g = meshes.get(c.u); if (!g) { g = makeCard(c.u, c.id); g.position.copy(COOLER[k]).setY(3); meshes.set(c.u, g); }
        tween.set(g, { p: COOLER[k].clone().setY(1.36 + j * 0.05), ry: rot + j * 0.3, s: 0.62 });
      });
      decks[k].scale.y = Math.max(0.02, S.deck * 0.06); decks[k].position.y = decks[k].scale.y / 2; decks[k].visible = S.deck > 0;
    });
    for (const [u, g] of meshes) if (!live.has(u)) { scene.remove(g); meshes.delete(u); tween.delete(g); }
    flag.visible = m.holder != null;
    if (m.holder != null) {
      const k = keys[m.holder], S = m.sides[m.holder], p = stackPos(k, S.stack.length - 1, S.stack.length, true);
      flagTarget.set(p.x + 0.7, p.y, p.z - (k === 'near' ? 0.9 : -0.9));
      clothMat.color.set(colors[S.pi] || '#ff6f59');
    }
  }
  function clear() { for (const g of meshes.values()) scene.remove(g); meshes.clear(); tween.clear(); current = null; }
  // screen position of a world point, for HTML labels
  function project(v) { const p = v.clone().project(camera); return { x: (p.x + 1) / 2 * canvas.clientWidth, y: (1 - p.y) / 2 * canvas.clientHeight, on: p.z < 1 }; }
  function anchors() {
    if (!current) return [];
    const { m, nearSide } = current, keys = nearSide === 0 ? ['near', 'far'] : ['far', 'near'];
    return m.sides.map((S, si) => {
      const k = keys[si], p = stackPos(k, 0, S.stack.length, m.holder === si).clone(); p.x -= 1.7; p.y += 0.4;
      return { si, k, at: project(p), cooler: project(COOLER[k].clone().setY(1.6)), deck: project(DECK[k].clone().setY(1)) };
    });
  }

  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects([...meshes.values()], true).find((h) => h.object.userData.id);
    onHover(hit ? hit.object.userData.id : null, e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerleave', () => onHover(null));

  const clock = new THREE.Clock();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let onFrame = () => {};
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime, k = reduce ? 1 : 1 - Math.pow(0.0009, dt * 1.6);
    for (const [g, tw] of tween) {
      const lift = g.position.distanceTo(tw.p) > 0.2 ? 0.6 : 0;
      g.position.lerp(new THREE.Vector3(tw.p.x, tw.p.y + lift, tw.p.z), k);
      g.rotation.x += (0 - g.rotation.x) * k; g.rotation.y += (tw.ry - g.rotation.y) * k;
      g.scale.setScalar(g.scale.x + (tw.s - g.scale.x) * k);
    }
    flag.position.lerp(flagTarget, reduce ? 1 : 0.08);
    const arr = clothGeo.attributes.position.array;
    for (let i = 0; i < arr.length; i += 3) arr[i + 2] = Math.sin(clothBase[i] * 5 - t * 6) * 0.08 * clothBase[i];
    clothGeo.attributes.position.needsUpdate = true;
    seaMat.opacity = 0.88 + Math.sin(t) * 0.04; foam.position.z = -9.6 + Math.sin(t * 0.8) * 0.25;
    renderer.render(scene, camera);
    onFrame();
    requestAnimationFrame(frame);
  }
  resize(); frame();
  return { show, clear, anchors, resize, set onFrame(f) { onFrame = f; }, get narrow() { return narrow; } };
}

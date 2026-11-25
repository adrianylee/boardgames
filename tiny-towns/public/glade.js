// The Glade Lanterns table: a three.js clearing with one stump per player. Draws the engine's boards and animates what happens.
export function createGlade({ host, canvas, CARDS }) {
  const THREE = window.THREE;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lite = false, liteN = 30; try { lite = localStorage.getItem('tiny-towns-lite') > '0'; liteN = lite && localStorage.getItem('tiny-towns-lite') === '2' ? 150 : 30; } catch {}
  const TAU = Math.PI * 2;
  const clamp01 = x => Math.max(0, Math.min(1, x));
  const smooth = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
  const lerp = (a, b, t) => a + (b - a) * t;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(lite ? 0.3 : Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = !lite;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14232b);
  scene.fog = new THREE.Fog(0x14232b, 10, 60);
  const camera = new THREE.PerspectiveCamera(30, 1.5, 0.1, 220);

  const RES = { wood: 0x8a5530, wheat: 0xf2c230, brick: 0xd9472b, glass: 0x2fb6c4, stone: 0xcfc9bb };
  const matCache = new Map();
  const mat = (color, extra = {}) => {
    const key = color + JSON.stringify(extra);
    if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.82, metalness: 0.02, ...extra }));
    return matCache.get(key);
  };
  const add = (g, geo, color, x = 0, y = 0, z = 0, extra) => {
    const m = new THREE.Mesh(geo, extra?.material ?? mat(color, extra));
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };
  const box = (g, w, h, d, c, x, y, z, e) => add(g, new THREE.BoxGeometry(w, h, d), c, x, y, z, e);
  const cyl = (g, rt, rb, h, c, x, y, z, seg = 10, e) => add(g, new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z, e);
  const cone = (g, r, h, c, x, y, z, seg = 4, e) => { const m = add(g, new THREE.ConeGeometry(r, h, seg), c, x, y, z, e); if (seg === 4) m.rotation.y = Math.PI / 4; return m; };
  const ball = (g, r, c, x, y, z, e) => add(g, new THREE.SphereGeometry(r, 10, 8), c, x, y, z, e);


  // ---------- Glade: one stump per player on a ring, trees and mushrooms beyond ----------
  scene.add(new THREE.HemisphereLight(0x9ec6ff, 0x2a3a22, 0.75));
  const moon = new THREE.DirectionalLight(0xdfe8ff, 0.85);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 });
  scene.add(moon, moon.target);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 48), mat(0x2d4a2c));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -1.12; ground.receiveShadow = true; scene.add(ground);
  let seed = 5;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  for (let i = 0; i < 90; i++) {
    const a = rnd() * TAU, r = 27 + rnd() * 26, h = 4 + rnd() * 6, g = new THREE.Group();
    cyl(g, 0.25, 0.35, 1.4, 0x4a3320, 0, 0.3, 0, 6);
    for (let k = 0; k < 3; k++) cone(g, 1.7 - k * 0.4, h * 0.42, k % 2 ? 0x2b5a3a : 0x1f4a30, 0, 1.3 + k * h * 0.26, 0, 7);
    g.position.set(Math.cos(a) * r, -1.1, Math.sin(a) * r); scene.add(g);
  }
  const shroom = (parent, x, z, s, cap, glow) => {
    const g = new THREE.Group();
    cyl(g, 0.07, 0.09, 0.3, 0xf4ecd8, 0, 0.15, 0, 6);
    cone(g, 0.28, 0.2, cap, 0, 0.38, 0, 8, glow ? { emissive: cap, emissiveIntensity: 0.5 } : undefined);
    g.scale.setScalar(s); g.position.set(x, -1.1, z); parent.add(g);
  };
  for (let i = 0; i < 12; i++) shroom(scene, Math.cos(i / 12 * TAU) * 1.5, Math.sin(i / 12 * TAU) * 1.5, 1.1, 0xffc866, true);
  cyl(scene, 0.06, 0.08, 3.2, 0x4a3320, 0, 0.5, 0, 6);
  ball(scene, 0.22, 0xffc866, 0, 2.2, 0, { emissive: 0xffa630, emissiveIntensity: 1.8 }).castShadow = false;
  const centerLamp = new THREE.PointLight(0xffb060, 0.5, 9); centerLamp.position.set(0, 2.4, 0); scene.add(centerLamp);

  const FLY = 160, flyPos = new Float32Array(FLY * 3), flyPhase = Array.from({ length: FLY }, () => rnd() * 6.28);
  for (let i = 0; i < FLY; i++) { const a = rnd() * TAU, r = rnd() * 20; flyPos[i * 3] = Math.cos(a) * r; flyPos[i * 3 + 1] = rnd() * 5.5; flyPos[i * 3 + 2] = Math.sin(a) * r; }
  const flyGeo = new THREE.BufferGeometry(); flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
  scene.add(new THREE.Points(flyGeo, new THREE.PointsMaterial({ color: 0xffe28a, size: 0.2, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })));

  const TILE = 1.02, TOP = 0.16, CY = 0.2, SCALE = 1.1;
  const cellLocal = (r, c) => new THREE.Vector3((c - 1.5) * TILE, TOP, (r - 1.5) * TILE);
  let SPOTS = {}, boards = {}, tiles = [], table = null, youId = null;
  const YAWS = { 1: [0], 2: [0, 180], 3: [0, -100, 100] };
  const ringFor = n => ({ 1: 6.4, 2: 6.4, 3: 6.4, 4: 6.6, 5: 7.4, 6: 8.6 }[n] ?? 8.6);
  const stumpGroups = [];

  // Builds the stumps for a table of players in seat order. `you` is the viewer's seat index, who sits nearest the camera.
  function setTable(players, you) {
    for (const g of stumpGroups.splice(0)) scene.remove(g);
    for (const id in boards) boards[id].crits.forEach((c, i) => c && dropCritter(boards[id], i));
    boards = {}; tiles = []; SPOTS = {}; anims.length = 0; sigSeen = false; legal = new Set(); table = players; youId = players[you].id;
    const n = players.length, RING = ringFor(n), s0 = seed; seed = 11;
    players.forEach((p, i) => {
      const k = (i - you + n) % n, deg = (YAWS[n] ?? Array.from({ length: n }, (_, j) => -j * 360 / n))[k], yaw = deg * Math.PI / 180;
      SPOTS[p.id] = { x: Math.sin(yaw) * RING, z: Math.cos(yaw) * RING, yaw, s: SCALE };
    });
    const decor = new THREE.Group(); stumpGroups.push(decor); scene.add(decor);
    for (let i = 0; i < 46; i++) {
      const a = rnd() * TAU, r = 3 + rnd() * 20, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (players.some(p => Math.hypot(x - SPOTS[p.id].x, z - SPOTS[p.id].z) < 5.4)) continue;
      shroom(decor, x, z, 0.8 + rnd() * 0.9, i % 2 ? 0xd9472b : 0xd89a3a, false);
    }
    seed = s0;
    for (const p of players) {
      const id = p.id, sp = SPOTS[id], g = new THREE.Group(), tint = new THREE.Color(p.color);
      g.position.set(sp.x, 0, sp.z); g.rotation.y = sp.yaw; g.scale.setScalar(sp.s);
      cyl(g, 3.15, 3.35, 1.25, 0x7a5232, 0, -0.62, 0, 20);
      cyl(g, 3.2, 3.2, 0.06, 0xb58a58, 0, 0.02, 0, 20);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.11, 8, 48), mat(tint.getHex(), { emissive: tint.getHex(), emissiveIntensity: 0.4 }));
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.05; g.add(ring);
      box(g, 4.5, 0.12, 4.5, 0x3d6a35, 0, 0.1, 0);
      const mesh = [];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.1, 0.97), new THREE.MeshStandardMaterial({ color: (r + c) % 2 ? 0x6fa24f : 0x82b85a, flatShading: true, roughness: 0.9, emissive: 0x000000 }));
        t.position.set((c - 1.5) * TILE, 0.17, (r - 1.5) * TILE); t.receiveShadow = true;
        t.userData = { seat: id, r, c };
        g.add(t); mesh.push(t); if (id === youId) tiles.push(t);
      }
      for (const [lx, lz, ph] of [[-2.85, 2.85, 0.55], [2.85, 2.85, 0.55], [-2.85, -2.85, 1.3], [2.85, -2.85, 1.3]]) {
        cyl(g, 0.05, 0.06, ph, 0x4a3320, lx, ph / 2, lz, 6);
        ball(g, ph < 1 ? 0.1 : 0.14, 0xffc866, lx, ph + 0.05, lz, { emissive: 0xffa630, emissiveIntensity: 1.6 }).castShadow = false;
      }
      const lamp = new THREE.PointLight(0xffb060, 0.8, 11);
      lamp.position.set(0, 3.2 / sp.s, 1.6 / sp.s); g.add(lamp);
      scene.add(g); stumpGroups.push(g);
      boards[id] = { group: g, tiles: mesh, objs: Array(16).fill(null), sigs: Array(16).fill('null'), crits: Array(16).fill(null), lamp, coins: new Map() };
    }
    viewing = youId; view = frameOf(youId); flight = null; yawOff = 0; pitchOff = 0;
  }
  // ---------- Pieces ----------
  const cubeMesh = res => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.66, 0.66), res === 'glass' ? mat(RES.glass, { transparent: true, opacity: 0.88, emissive: 0x0a5a64, emissiveIntensity: 0.6 }) : mat(RES[res]));
    m.castShadow = true; m.receiveShadow = true; return m;
  };
  const cubeHolder = res => { const g = new THREE.Group(); const m = cubeMesh(res); m.position.y = 0.33; m.rotation.y = (rnd() - 0.5) * 0.5; g.add(m); return g; };
  const COLORS = { cottage: [0xc9573b, 0xefe0bd], feeder: [0xd89a3a, 0xe9c98c], civic: [0x8d95a8, 0xcfcabd], chapel: [0x8a74c8, 0xe9dfd0], tavern: [0x4f9a64, 0xe6d1a8], shop: [0xe0a62c, 0xf2dcc0], bank: [0x4a78a8, 0xd3cdbd], monument: [0xb8465a, 0xe9dfd0] };
  const house = (g, roof, wall, w = 0.72, d = 0.6, h = 0.46) => {
    box(g, w, h, d, wall, 0, h / 2, 0); cone(g, Math.max(w, d) * 0.78, 0.44, roof, 0, h + 0.22, 0);
    box(g, 0.14, 0.24, 0.02, 0x4a3320, 0, 0.12, d / 2 + 0.01);
  };
  const smoke = (g, x, y, z) => { ball(g, 0.1, 0xdddddd, x, y, z, { transparent: true, opacity: 0.7 }); ball(g, 0.07, 0xdddddd, x + 0.05, y + 0.16, z, { transparent: true, opacity: 0.5 }); };
  const BUILD = {
    cottage: (g, [r, w]) => { house(g, r, w); box(g, 0.1, 0.22, 0.1, 0x6b4a2f, 0.2, 0.88, -0.1); },
    farm: (g, [r, w]) => { house(g, r, w, 0.9, 0.7, 0.5); box(g, 0.3, 0.3, 0.02, 0x7a3a22, 0, 0.18, 0.36); },
    granary: (g, [r, w]) => { cyl(g, 0.34, 0.36, 0.7, w, 0, 0.35, 0, 12); cone(g, 0.42, 0.4, r, 0, 0.9, 0, 12); },
    greenhouse: (g) => { box(g, 0.9, 0.18, 0.7, 0x8a5a35, 0, 0.09, 0); const d = ball(g, 0.46, 0x86d6dc, 0, 0.2, 0, { transparent: true, opacity: 0.55 }); d.scale.set(1, 0.9, 0.8); ball(g, 0.1, 0xd9472b, -0.1, 0.18, 0.1); ball(g, 0.1, 0xf2c230, 0.14, 0.18, -0.05); },
    orchard: (g) => { cyl(g, 0.06, 0.09, 0.45, 0x6b4a2f, 0, 0.22, 0, 6); ball(g, 0.38, 0x4f9a54, 0, 0.7, 0); ball(g, 0.08, 0xd9472b, 0.25, 0.7, 0.2); ball(g, 0.08, 0xd9472b, -0.15, 0.85, 0.2); ball(g, 0.08, 0xf2c230, 0.05, 0.6, -0.3); },
    fountain: (g) => { cyl(g, 0.42, 0.46, 0.2, 0xcfcabd, 0, 0.1, 0, 14); cyl(g, 0.36, 0.36, 0.04, 0x58b8d6, 0, 0.2, 0, 14, { transparent: true, opacity: 0.85 }); cyl(g, 0.07, 0.09, 0.5, 0xcfcabd, 0, 0.42, 0, 8); ball(g, 0.12, 0x9ee0f0, 0, 0.72, 0, { transparent: true, opacity: 0.8 }); },
    millstone: (g) => { cyl(g, 0.42, 0.42, 0.16, 0xb4afa0, 0, 0.12, 0, 14); cyl(g, 0.08, 0.08, 0.5, 0x6b4a2f, 0, 0.4, 0, 6); box(g, 0.8, 0.07, 0.07, 0x6b4a2f, 0, 0.6, 0); },
    shed: (g, [r, w]) => { box(g, 0.62, 0.4, 0.5, w, 0, 0.2, 0); const rf = box(g, 0.78, 0.06, 0.62, r, 0, 0.46, 0); rf.rotation.z = 0.2; },
    well: (g, [r]) => { cyl(g, 0.3, 0.32, 0.34, 0xcfcabd, 0, 0.17, 0, 12); box(g, 0.05, 0.5, 0.05, 0x6b4a2f, -0.28, 0.5, 0); box(g, 0.05, 0.5, 0.05, 0x6b4a2f, 0.28, 0.5, 0); cone(g, 0.5, 0.26, r, 0, 0.88, 0, 4); },
    abbey: (g, [r, w]) => { box(g, 0.5, 0.8, 0.5, w, 0, 0.4, 0); cone(g, 0.4, 0.5, r, 0, 1.05, 0); box(g, 0.28, 0.45, 0.28, w, -0.42, 0.22, 0.1); box(g, 0.28, 0.45, 0.28, w, 0.42, 0.22, 0.1); cone(g, 0.22, 0.26, r, -0.42, 0.58, 0.1); cone(g, 0.22, 0.26, r, 0.42, 0.58, 0.1); },
    chapel: (g, [r, w]) => { box(g, 0.8, 0.4, 0.5, w, -0.05, 0.2, 0.1); cone(g, 0.56, 0.34, r, -0.05, 0.57, 0.1); box(g, 0.24, 0.7, 0.24, w, 0.26, 0.35, -0.1); cone(g, 0.2, 0.34, r, 0.26, 0.87, -0.1); box(g, 0.03, 0.14, 0.03, 0xffd36b, 0.26, 1.12, -0.1); },
    cloister: (g, [r, w]) => { for (const x of [-0.3, 0, 0.3]) { box(g, 0.2, 0.42, 0.5, w, x, 0.21, 0); } box(g, 0.95, 0.1, 0.6, r, 0, 0.47, 0); },
    temple: (g, [r, w]) => { for (const x of [-0.32, -0.11, 0.11, 0.32]) cyl(g, 0.06, 0.06, 0.5, w, x, 0.3, 0.1, 8); box(g, 0.9, 0.08, 0.6, 0xcfcabd, 0, 0.04, 0); box(g, 0.9, 0.08, 0.5, w, 0, 0.58, 0.1); cone(g, 0.52, 0.3, r, 0, 0.78, 0.1, 3).rotation.y = 0; },
    almshouse: (g, [r, w]) => { box(g, 1.0, 0.4, 0.46, w, 0, 0.2, 0); cone(g, 0.62, 0.3, r, 0, 0.55, 0); box(g, 0.1, 0.2, 0.02, 0x4a3320, -0.3, 0.1, 0.24); box(g, 0.1, 0.2, 0.02, 0x4a3320, 0.3, 0.1, 0.24); },
    feast_hall: (g, [r, w]) => { box(g, 1.1, 0.36, 0.56, w, 0, 0.18, 0); const a = cone(g, 0.78, 0.4, r, 0, 0.56, 0); a.scale.x = 1.35; for (const x of [-0.4, 0, 0.4]) ball(g, 0.07, 0xffc866, x, 0.28, 0.3, { emissive: 0xffa630 }); },
    inn: (g, [r, w]) => { house(g, r, w); box(g, 0.02, 0.2, 0.3, 0x6b4a2f, 0.5, 0.5, 0.2); box(g, 0.2, 0.14, 0.03, 0xffc866, 0.52, 0.56, 0.36); },
    tavern: (g, [r, w]) => { house(g, r, w, 0.86, 0.6); box(g, 0.12, 0.3, 0.12, 0x6b4a2f, 0.28, 0.95, -0.1); ball(g, 0.07, 0xffc866, -0.28, 0.28, 0.32, { emissive: 0xffa630 }); ball(g, 0.07, 0xffc866, 0.28, 0.28, 0.32, { emissive: 0xffa630 }); },
    bakery: (g, [r, w]) => { house(g, r, w); box(g, 0.12, 0.3, 0.12, 0x6b4a2f, 0.22, 0.95, -0.12); smoke(g, 0.22, 1.2, -0.12); ball(g, 0.1, 0xd9a05a, -0.22, 0.14, 0.34); },
    market: (g) => { for (const x of [-0.4, 0.4]) for (const z of [-0.25, 0.25]) box(g, 0.04, 0.5, 0.04, 0x6b4a2f, x, 0.25, z); for (let i = 0; i < 5; i++) box(g, 0.19, 0.04, 0.62, i % 2 ? 0xffffff : 0xd9472b, -0.38 + i * 0.19, 0.56, 0); box(g, 0.5, 0.18, 0.3, 0xa86a43, 0, 0.09, 0); ball(g, 0.09, 0xf2c230, -0.1, 0.24, 0); ball(g, 0.09, 0xd9472b, 0.12, 0.24, 0); },
    tailor: (g, [r, w]) => { house(g, r, w); box(g, 0.2, 0.2, 0.03, 0x4f93e0, 0.28, 0.5, 0.31); },
    theater: (g, [r, w]) => { cyl(g, 0.42, 0.44, 0.42, w, 0, 0.21, 0, 14); const d = ball(g, 0.44, r, 0, 0.42, 0); d.scale.y = 0.7; box(g, 0.24, 0.3, 0.04, 0x7a1f2a, 0, 0.18, 0.43); },
    bank: (g, [r, w]) => { box(g, 0.9, 0.5, 0.6, w, 0, 0.25, 0); cone(g, 0.62, 0.3, r, 0, 0.64, 0, 3).scale.x = 1.5; for (const x of [-0.3, 0, 0.3]) cyl(g, 0.05, 0.05, 0.5, 0xffffff, x, 0.25, 0.34, 8); },
    factory: (g, [r, w]) => { box(g, 0.9, 0.42, 0.6, w, 0, 0.21, 0); cyl(g, 0.08, 0.1, 0.8, 0x6b4a2f, 0.3, 0.6, -0.1, 8); smoke(g, 0.3, 1.1, -0.1); box(g, 0.9, 0.08, 0.64, r, 0, 0.46, 0); },
    trading_post: (g) => { cyl(g, 0.06, 0.08, 1.0, 0x6b4a2f, 0, 0.5, 0, 6); box(g, 0.5, 0.18, 0.04, 0xe0a62c, 0.2, 0.85, 0.05); box(g, 0.44, 0.18, 0.04, 0x4f93e0, -0.16, 0.6, 0.05); box(g, 0.5, 0.34, 0.4, 0xa86a43, 0, 0.17, 0.35); },
    warehouse: (g, [r, w]) => { box(g, 0.96, 0.4, 0.66, w, 0, 0.2, 0); cone(g, 0.76, 0.34, r, 0, 0.57, 0).scale.x = 1.25; box(g, 0.3, 0.26, 0.02, 0x4a3320, 0, 0.13, 0.34); },
    root_cellar: (g) => { const m = ball(g, 0.5, 0x5f9a45, 0, 0.05, 0); m.scale.y = 0.7; box(g, 0.24, 0.24, 0.05, 0x4a3320, 0, 0.13, 0.4); },
    tithe_barn: (g, [r, w]) => { house(g, r, w, 0.95, 0.72, 0.5); },
    architects_guild: (g, [r, w]) => { box(g, 0.5, 1.0, 0.5, w, 0, 0.5, 0); cone(g, 0.46, 0.5, r, 0, 1.25, 0); },
    cathedral_of_caterina: (g, [r, w]) => { box(g, 0.7, 0.8, 0.5, w, 0, 0.4, 0); cone(g, 0.5, 0.5, r, 0, 1.05, 0); },
  };
  const buildingGroup = id => {
    const g = new THREE.Group(), type = CARDS[id].type, pal = COLORS[type] ?? COLORS.cottage;
    (BUILD[id] ?? (type === 'monument' ? SPIRE : BUILD.cottage))(g, pal);
    g.scale.setScalar(0.96);
    return g;
  };
  const ghostify = obj => {
    obj.traverse(o => {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      Object.assign(o.material, { transparent: true, opacity: Math.min(o.material.opacity, 1) * 0.5, depthWrite: false });
      o.castShadow = false;
    });
    return obj;
  };

  // ---------- Forest creatures: one species per building type, cheap idle loops on shared geometry ----------
  const SPH = new THREE.SphereGeometry(1, 10, 8), CNE = new THREE.ConeGeometry(1, 1, 6), CYL = new THREE.CylinderGeometry(1, 1, 1, 8);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a120a, emissive: 0xffc866, emissiveIntensity: 0.4, flatShading: true });
  const part = (g, geo, color, sx, sy, sz, x, y, z, material) => {
    const m = new THREE.Mesh(geo, material ?? mat(color));
    m.scale.set(sx, sy, sz); m.position.set(x, y, z); g.add(m); return m;
  };
  const eyes = (g, x, y, z, r = 0.022) => { part(g, SPH, 0, r, r, r, -x, y, z, eyeMat); part(g, SPH, 0, r, r, r, x, y, z, eyeMat); };
  const wave = (t, ph, speed) => Math.sin(t * speed + ph);
  const twitch = (t, ph, speed) => Math.max(0, Math.sin(t * speed + ph) - 0.82) * 5.5;
  const CREATURES = {
    mouse() {
      const g = new THREE.Group();
      part(g, SPH, 0xb9b2a5, 0.12, 0.11, 0.15, 0, 0.11, 0);
      const head = new THREE.Group(); head.position.set(0, 0.2, 0.1); g.add(head);
      part(head, SPH, 0xc9c2b5, 0.085, 0.08, 0.09, 0, 0, 0);
      part(head, SPH, 0xe8a9a0, 0.03, 0.025, 0.03, 0, -0.012, 0.085);
      const eL = part(head, SPH, 0xe8a9a0, 0.055, 0.06, 0.015, -0.075, 0.075, -0.01), eR = part(head, SPH, 0xe8a9a0, 0.055, 0.06, 0.015, 0.075, 0.075, -0.01);
      eyes(head, 0.036, 0.02, 0.072, 0.018);
      const tail = part(g, CYL, 0xe8a9a0, 0.011, 0.1, 0.011, 0, 0.07, -0.19); tail.rotation.x = 1.1;
      return { g, idle(t, p) { head.position.y = 0.2 + Math.abs(wave(t, p, 0.0021)) * 0.02; head.rotation.z = wave(t, p, 0.0017) * 0.2; const w = twitch(t, p * 3, 0.0029); eL.rotation.z = -w * 0.5; eR.rotation.z = w * 0.5; tail.rotation.z = wave(t, p, 0.004) * 0.3; } };
    },
    hedgehog() {
      const g = new THREE.Group();
      const body = new THREE.Group(); g.add(body);
      part(body, SPH, 0x6e4f33, 0.15, 0.12, 0.17, 0, 0.12, -0.02);
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, ring = i % 2 ? 0.7 : 1; const s = part(body, CNE, 0x3e2a18, 0.035, 0.1, 0.035, Math.sin(a) * 0.13 * ring, 0.19 - 0.04 * ring, Math.cos(a) * 0.13 * ring - 0.05); s.rotation.set(Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9); }
      for (let i = 0; i < 4; i++) part(body, CNE, 0x3e2a18, 0.04, 0.1, 0.04, (i - 1.5) * 0.06, 0.25, -0.05);
      const face = new THREE.Group(); face.position.set(0, 0.09, 0.15); g.add(face);
      part(face, SPH, 0xe3c79a, 0.07, 0.06, 0.08, 0, 0, 0);
      const nose = part(face, SPH, 0x1a120a, 0.02, 0.02, 0.02, 0, 0, 0.08);
      eyes(face, 0.032, 0.025, 0.055, 0.016);
      return { g, idle(t, p) { body.scale.y = 1 + wave(t, p, 0.0022) * 0.05; face.rotation.x = wave(t, p, 0.0013) * 0.08; nose.scale.setScalar(0.02 * (1 + twitch(t, p * 2, 0.0031) * 0.6)); } };
    },
    frog() {
      const g = new THREE.Group();
      part(g, SPH, 0x5fb04a, 0.14, 0.1, 0.14, 0, 0.1, 0);
      const throat = part(g, SPH, 0xd6eea0, 0.07, 0.05, 0.05, 0, 0.07, 0.1);
      const head = new THREE.Group(); head.position.set(0, 0.17, 0.07); g.add(head);
      part(head, SPH, 0x6cc055, 0.1, 0.06, 0.09, 0, 0, 0);
      const lids = [];
      for (const s of [-1, 1]) { part(head, SPH, 0xeaf3d6, 0.045, 0.045, 0.045, s * 0.065, 0.06, 0); lids.push(part(head, SPH, 0, 0.022, 0.026, 0.022, s * 0.065, 0.075, 0.03, eyeMat)); }
      part(g, SPH, 0x4f9a3d, 0.04, 0.06, 0.08, -0.13, 0.05, -0.02); part(g, SPH, 0x4f9a3d, 0.04, 0.06, 0.08, 0.13, 0.05, -0.02);
      return { g, idle(t, p) { const k = 0.5 + 0.5 * wave(t, p, 0.0042); throat.scale.set(0.07, 0.05 * (1 + k * 0.9), 0.05 * (1 + k * 0.7)); const blink = twitch(t, p * 5, 0.0023); for (const l of lids) l.scale.y = 0.026 * (1 - Math.min(0.85, blink)); head.rotation.z = wave(t, p, 0.0011) * 0.05; } };
    },
    rabbit() {
      const g = new THREE.Group();
      part(g, SPH, 0xf1ece0, 0.12, 0.12, 0.15, 0, 0.12, 0);
      part(g, SPH, 0xffffff, 0.05, 0.05, 0.05, 0, 0.1, -0.16);
      const head = new THREE.Group(); head.position.set(0, 0.24, 0.08); g.add(head);
      part(head, SPH, 0xf6f1e6, 0.085, 0.08, 0.09, 0, 0, 0);
      part(head, SPH, 0xe8a9a0, 0.022, 0.018, 0.02, 0, -0.012, 0.085);
      const earL = new THREE.Group(), earR = new THREE.Group();
      for (const [e, s] of [[earL, -1], [earR, 1]]) { e.position.set(s * 0.04, 0.06, -0.01); head.add(e); part(e, SPH, 0xf1ece0, 0.03, 0.12, 0.014, 0, 0.1, 0); part(e, SPH, 0xe8a9a0, 0.016, 0.09, 0.01, 0, 0.1, 0.01); }
      eyes(head, 0.04, 0.02, 0.07, 0.018);
      return { g, idle(t, p) { head.position.y = 0.24 + Math.abs(wave(t, p, 0.0019)) * 0.018; const w = twitch(t, p * 4, 0.0026); earL.rotation.z = 0.12 - w * 0.5 + wave(t, p, 0.0023) * 0.05; earR.rotation.z = -0.12 + w * 0.5 - wave(t, p, 0.0023) * 0.05; } };
    },
    owl() {
      const g = new THREE.Group();
      part(g, SPH, 0x8a6a45, 0.12, 0.17, 0.11, 0, 0.17, 0);
      part(g, SPH, 0xe6d1a8, 0.08, 0.11, 0.05, 0, 0.14, 0.07);
      const head = new THREE.Group(); head.position.set(0, 0.3, 0.02); g.add(head);
      part(head, SPH, 0x9a7a52, 0.1, 0.075, 0.085, 0, 0, 0);
      for (const s of [-1, 1]) { part(head, SPH, 0xf3e6c4, 0.045, 0.045, 0.02, s * 0.05, 0.005, 0.075); part(head, SPH, 0, 0.03, 0.03, 0.02, s * 0.05, 0.005, 0.088, eyeMat); const tuft = part(head, CNE, 0x6e5230, 0.03, 0.07, 0.03, s * 0.07, 0.08, 0); tuft.rotation.z = -s * 0.3; }
      part(head, CNE, 0xe0922a, 0.02, 0.04, 0.02, 0, -0.015, 0.1).rotation.x = Math.PI / 2;
      part(g, SPH, 0x6e5230, 0.035, 0.12, 0.07, -0.115, 0.17, 0); part(g, SPH, 0x6e5230, 0.035, 0.12, 0.07, 0.115, 0.17, 0);
      return { g, idle(t, p) { head.rotation.y = Math.max(-1, Math.min(1, wave(t, p, 0.0011) * 2.2)) * 0.55; head.position.y = 0.3 + wave(t, p, 0.002) * 0.006; } };
    },
    fox() {
      const g = new THREE.Group();
      part(g, SPH, 0xe0702a, 0.1, 0.1, 0.16, 0, 0.11, 0);
      part(g, SPH, 0xf6ead4, 0.06, 0.07, 0.04, 0, 0.1, 0.12);
      const tail = new THREE.Group(); tail.position.set(0, 0.1, -0.14); g.add(tail);
      part(tail, SPH, 0xe0702a, 0.06, 0.06, 0.15, 0, 0.03, -0.1); part(tail, SPH, 0xf6ead4, 0.045, 0.045, 0.06, 0, 0.03, -0.22);
      const head = new THREE.Group(); head.position.set(0, 0.22, 0.09); g.add(head);
      part(head, SPH, 0xe8782e, 0.08, 0.07, 0.075, 0, 0, 0);
      part(head, CNE, 0xf6ead4, 0.04, 0.08, 0.04, 0, -0.015, 0.09).rotation.x = Math.PI / 2;
      part(head, SPH, 0x1a120a, 0.014, 0.014, 0.014, 0, -0.01, 0.135);
      for (const s of [-1, 1]) { part(head, CNE, 0xe8782e, 0.035, 0.08, 0.02, s * 0.05, 0.08, -0.01); part(head, CNE, 0x2a1a10, 0.02, 0.04, 0.012, s * 0.05, 0.075, 0.005); }
      eyes(head, 0.04, 0.018, 0.065, 0.017);
      return { g, idle(t, p) { tail.rotation.y = wave(t, p, 0.0048) * 0.45; head.rotation.z = wave(t, p, 0.0014) * 0.1; head.position.y = 0.22 + Math.abs(wave(t, p, 0.0024)) * 0.008; } };
    },
    squirrel() {
      const g = new THREE.Group();
      part(g, SPH, 0xb4703a, 0.09, 0.12, 0.09, 0, 0.13, 0);
      part(g, SPH, 0xf0d9b4, 0.055, 0.08, 0.03, 0, 0.12, 0.07);
      const tail = new THREE.Group(); tail.position.set(0, 0.1, -0.08); g.add(tail);
      part(tail, SPH, 0xc47c40, 0.06, 0.17, 0.07, 0, 0.12, -0.04); part(tail, SPH, 0xd9944f, 0.05, 0.08, 0.05, 0, 0.27, -0.02);
      const head = new THREE.Group(); head.position.set(0, 0.26, 0.03); g.add(head);
      part(head, SPH, 0xbf7a42, 0.07, 0.065, 0.065, 0, 0, 0);
      part(head, SPH, 0x1a120a, 0.014, 0.012, 0.012, 0, -0.01, 0.065);
      for (const s of [-1, 1]) part(head, CNE, 0xbf7a42, 0.025, 0.05, 0.02, s * 0.04, 0.07, 0);
      eyes(head, 0.032, 0.015, 0.055, 0.015);
      const arm = new THREE.Group(); arm.position.set(0.085, 0.19, 0.02); g.add(arm);
      part(arm, SPH, 0xb4703a, 0.03, 0.075, 0.03, 0, 0.06, 0);
      return { g, idle(t, p) { arm.rotation.z = -2.1 + wave(t, p, 0.0075) * 0.4; tail.rotation.x = wave(t, p, 0.0022) * 0.12; head.rotation.z = wave(t, p, 0.0015) * 0.08; } };
    },
    snail() {
      const g = new THREE.Group();
      const body = part(g, SPH, 0xd9c9a3, 0.075, 0.06, 0.2, 0, 0.06, 0);
      const shell = new THREE.Group(); shell.position.set(0, 0.17, -0.05); g.add(shell);
      part(shell, SPH, 0xc9573b, 0.1, 0.1, 0.1, 0, 0, 0); part(shell, SPH, 0xa8402a, 0.06, 0.06, 0.11, 0, 0.01, 0); part(shell, SPH, 0xe0805f, 0.03, 0.03, 0.115, 0, 0.015, 0);
      const stalks = [];
      for (const s of [-1, 1]) { const st = new THREE.Group(); st.position.set(s * 0.035, 0.1, 0.15); g.add(st); part(st, CYL, 0xd9c9a3, 0.008, 0.07, 0.008, 0, 0.035, 0); part(st, SPH, 0, 0.018, 0.018, 0.018, 0, 0.075, 0, eyeMat); stalks.push(st); }
      return { g, idle(t, p) { stalks[0].rotation.z = 0.2 + wave(t, p, 0.0031) * 0.18; stalks[1].rotation.z = -0.2 + wave(t, p + 1.3, 0.0031) * 0.18; body.scale.z = 0.2 * (1 + wave(t, p, 0.0016) * 0.06); shell.rotation.z = wave(t, p, 0.0013) * 0.05; } };
    },
  };
  const KIND = { cottage: 'mouse', feeder: 'rabbit', civic: 'frog', chapel: 'owl', tavern: 'fox', shop: 'squirrel', bank: 'hedgehog', monument: 'snail' };
  const REST_YAW = { snail: 0.85, fox: -0.3, squirrel: -0.3, hedgehog: 0.25 };
  const GAIT = { mouse: { speed: 1.7, hop: 0.05, step: 0.3 }, hedgehog: { speed: 1.3, hop: 0.03, step: 0.25 }, frog: { speed: 1.5, hop: 0.17, step: 0.6 }, rabbit: { speed: 1.9, hop: 0.17, step: 0.65 }, owl: { speed: 1.6, hop: 0.09, step: 0.45 }, fox: { speed: 2.2, hop: 0.05, step: 0.4 }, squirrel: { speed: 2.0, hop: 0.11, step: 0.5 }, snail: { speed: 0.7, hop: 0, step: 1 } };

  // Where a building's door is, in its own frame: the front face of its ground-level mass.
  function doorOf(obj) {
    let front = -9, x0 = 9, x1 = -9;
    for (const m of obj.children) {
      if (!m.isMesh) continue;
      m.updateMatrix(); m.geometry.boundingBox ?? m.geometry.computeBoundingBox();
      const bb = m.geometry.boundingBox.clone().applyMatrix4(m.matrix);
      if (bb.min.y < 0.1 && bb.max.y > 0.12 && bb.max.x - bb.min.x > 0.4) { front = Math.max(front, bb.max.z); x0 = Math.min(x0, bb.min.x); x1 = Math.max(x1, bb.max.x); }
    }
    return front > -9 ? { x: (x0 + x1) / 2 * 0.96, z: Math.min(front, 0.6) * 0.96 } : { x: 0, z: 0.34 };
  }

  const anims = [];
  const easeOutBack = t => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
  const inOut = t => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
  const bounce = t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; };
  const tween = (dur, fn, done, delay = 0) => anims.push({ t0: performance.now() + delay, dur: still ? 1 : dur, fn, done });

  const sparkle = (parent, pos, n = 9, spread = 0.6) => {
    if (still) return;
    for (let i = 0; i < n; i++) {
      const s = ball(parent, 0.05, 0xffe28a, pos.x, pos.y + 0.3, pos.z, { emissive: 0xffc030, emissiveIntensity: 1.5 });
      s.castShadow = false;
      const a = (i / n) * 6.283, dx = Math.cos(a) * spread, dz = Math.sin(a) * spread;
      tween(650, t => { s.position.set(pos.x + dx * t, pos.y + 0.3 + Math.sin(t * 3.1) * 0.5, pos.z + dz * t); s.scale.setScalar(1 - t); }, () => parent.remove(s));
    }
  };

  // A monument has gone up on a town: two gold rings spread over the stump and sparkles rise from the tiles.
  function celebrate(id) {
    const b = boards[id];
    if (!b || still) return;
    for (let k = 0; k < 2; k++) {
      const m = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.09, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.9 }));
      m.rotation.x = Math.PI / 2; m.position.y = 0.12; b.group.add(m);
      tween(1500, t => { m.scale.setScalar(0.8 + 0.8 * t); m.position.y = 0.12 + 1.4 * t; m.material.opacity = 0.9 * (1 - t); }, () => { b.group.remove(m); m.geometry.dispose(); m.material.dispose(); }, k * 450);
    }
    for (let i = 0; i < 10; i++) {
      const tile = b.tiles[Math.floor(Math.random() * 16)];
      tween(1, () => {}, () => sparkle(b.group, tile.position.clone().setY(0.4), 10, 0.7), i * 160);
    }
  }

  const GROUND_RIM = 0.07, ENTRY_Z = 3.0;
  function spawnCritter(b, idx, r, c, obj, type, animated) {
    const kind = KIND[type] ?? 'mouse', made = CREATURES[kind](), g = made.g;
    const pos = cellLocal(r, c), door = doorOf(obj), dx = pos.x + door.x, dz = pos.z + door.z;
    const cr = { g, kind, idle: made.idle, phase: rnd() * TAU, mode: 'busy', dead: false };
    g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    g.position.set(dx, CY, dz); g.visible = false;
    b.group.add(g); b.crits[idx] = cr;
    const restYaw = REST_YAW[kind] ?? 0;
    const rest = () => { g.visible = true; g.scale.setScalar(1); g.rotation.set(0, restYaw, 0); g.position.set(dx, CY, dz); cr.mode = 'idle'; };
    if (!animated || still) { rest(); return; }
    const gait = GAIT[kind], stopZ = dz + 0.3, walk = (ENTRY_Z - stopZ) / gait.speed * 1000;
    const T1 = walk, T2 = T1 + 250, T3 = T2 + 350, T4 = T3 + 350, T5 = T4 + 450;
    const lane = [];
    for (let rr = r + 1; rr < 4; rr++) lane.push({ z: cellLocal(rr, c).z, k: rr * 4 + c });
    const lift = z => { let h = 0; for (const l of lane) if (b.sigs[l.k] !== 'null') h = Math.max(h, 0.55 * (1 - smooth((Math.abs(z - l.z) - 0.3) / 0.55))); return h; };
    const floor = z => lerp(CY, GROUND_RIM, smooth((z - 2.1) / 0.35));
    let popped = false;
    tween(T5, p => {
      if (cr.dead) return;
      const ms = p * T5;
      g.visible = true;
      if (ms < T1) {
        const d = ms / 1000 * gait.speed, z = ENTRY_Z - d;
        const hop = gait.hop ? gait.hop * Math.abs(Math.sin(Math.PI * d / gait.step)) : 0;
        g.position.set(dx + Math.sin(d * 9) * 0.01, floor(z) + hop + lift(z), z);
        g.rotation.set(0, Math.PI, gait.hop ? 0 : Math.sin(d * 8) * 0.06);
      } else if (ms < T2) {
        g.position.set(dx, CY + lift(stopZ), stopZ); g.rotation.set(0, Math.PI, 0);
      } else if (ms < T3) {
        const q = inOut((ms - T2) / (T3 - T2));
        g.position.set(dx, CY, lerp(stopZ, dz, q)); g.scale.setScalar(Math.max(0.02, 1 - q));
      } else if (ms < T4) {
        g.visible = false;
      } else {
        const q = (ms - T4) / (T5 - T4);
        g.rotation.set(0, restYaw, 0); g.position.set(dx, CY, dz); g.scale.setScalar(Math.max(0.02, easeOutBack(q)));
        if (!popped) { popped = true; sparkle(b.group, new THREE.Vector3(dx, TOP, dz), 6, 0.35); }
      }
    }, () => { if (!cr.dead) rest(); }, 1000);
  }
  function dropCritter(b, idx) { const cr = b.crits[idx]; if (!cr) return; cr.dead = true; b.group.remove(cr.g); b.crits[idx] = null; }

  // ---------- Monuments: the same toy language, one model each, with a plinth-and-spire fallback ----------
  Object.assign(BUILD, {
    archive_second_age: (g, [r, w]) => { box(g, 0.86, 0.5, 0.6, w, 0, 0.25, 0); for (const [x, c] of [[-0.3, 0xc9573b], [-0.1, 0x4f93e0], [0.1, 0x4f9a64], [0.3, 0xe0a62c]]) box(g, 0.14, 0.36, 0.5, c, x, 0.68, 0); cone(g, 0.5, 0.3, r, 0, 1.0, 0, 4).scale.x = 1.4; },
    barrett_castle: (g, [r, w]) => { box(g, 0.52, 0.7, 0.52, w, 0, 0.35, 0); cone(g, 0.42, 0.34, r, 0, 0.87, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) { cyl(g, 0.13, 0.14, 0.5, w, sx * 0.36, 0.25, sz * 0.26, 8); cone(g, 0.17, 0.2, r, sx * 0.36, 0.6, sz * 0.26, 8); } },
    fort_ironweed: (g, [r]) => { box(g, 0.95, 0.34, 0.7, 0x8d95a8, 0, 0.17, 0); for (const x of [-0.4, -0.13, 0.13, 0.4]) box(g, 0.14, 0.12, 0.74, 0x8d95a8, x, 0.4, 0); box(g, 0.24, 0.3, 0.04, 0x3a2a1a, 0, 0.15, 0.36); cyl(g, 0.02, 0.02, 0.6, 0x6b4a2f, 0.3, 0.7, 0, 6); box(g, 0.2, 0.12, 0.02, r, 0.4, 0.92, 0); },
    grove_university: (g, [r, w]) => { box(g, 0.7, 0.4, 0.5, w, -0.1, 0.2, 0.05); cone(g, 0.5, 0.3, r, -0.1, 0.55, 0.05); box(g, 0.2, 0.7, 0.2, w, 0.3, 0.35, -0.15); cone(g, 0.16, 0.26, r, 0.3, 0.83, -0.15); for (const x of [-0.42, 0.45]) { cyl(g, 0.04, 0.05, 0.3, 0x6b4a2f, x, 0.15, 0.3, 6); ball(g, 0.2, 0x4f9a54, x, 0.42, 0.3); } },
    mandras_palace: (g, [r, w]) => { box(g, 0.9, 0.36, 0.6, w, 0, 0.18, 0); const d = ball(g, 0.3, r, 0, 0.5, 0); d.scale.y = 0.9; cyl(g, 0.02, 0.02, 0.2, 0xffd36b, 0, 0.95, 0, 6); for (const x of [-0.4, 0.4]) { cyl(g, 0.11, 0.12, 0.6, w, x, 0.3, 0.1, 8); cone(g, 0.15, 0.22, r, x, 0.7, 0.1, 8); } },
    shrine_elder_tree: (g) => { cyl(g, 0.12, 0.2, 0.7, 0x6b4a2f, 0, 0.35, -0.1, 7); ball(g, 0.5, 0x4f9a54, 0, 0.95, -0.1); ball(g, 0.3, 0x5fb064, 0.3, 0.8, 0.05); box(g, 0.3, 0.2, 0.26, 0xcfcabd, 0, 0.1, 0.3); cone(g, 0.26, 0.14, 0xb8465a, 0, 0.27, 0.3, 4); },
    silva_forum: (g, [r, w]) => { cyl(g, 0.46, 0.48, 0.08, 0xcfcabd, 0, 0.04, 0, 12); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; cyl(g, 0.05, 0.05, 0.5, w, Math.sin(a) * 0.36, 0.33, Math.cos(a) * 0.36, 8); } cyl(g, 0.48, 0.48, 0.07, w, 0, 0.62, 0, 12); cone(g, 0.5, 0.26, r, 0, 0.8, 0, 12); },
    the_starloom: (g, [r, w]) => { for (const x of [-0.4, 0.4]) box(g, 0.08, 0.9, 0.08, 0x6b4a2f, x, 0.45, 0); box(g, 0.9, 0.08, 0.1, 0x6b4a2f, 0, 0.9, 0); box(g, 0.7, 0.4, 0.04, w, 0, 0.5, 0); ball(g, 0.14, 0xffe28a, 0, 1.08, 0, { emissive: 0xffc030, emissiveIntensity: 1.6 }).castShadow = false; },
  });
  // ---------- Fortune buildings and the monuments from the card photos ----------
  const GOLD = 0xf2c230, glow = (c, k = 0.9) => ({ emissive: c, emissiveIntensity: k });
  const ring = (g, R, tube, c, x, y, z, arc = TAU, e) => add(g, new THREE.TorusGeometry(R, tube, 6, 18, arc), c, x, y, z, e);
  const gem = (g, rad, c, x, y, z) => add(g, new THREE.OctahedronGeometry(rad), c, x, y, z, { transparent: true, opacity: 0.9, ...glow(c, 0.7) });
  const coinStack = (g, x, z, n) => { for (let i = 0; i < n; i++) cyl(g, 0.09, 0.09, 0.03, GOLD, x, 0.02 + i * 0.035, z, 12, glow(0xa8801a, 0.4)); };
  Object.assign(BUILD, {
    statue: (g, [, w]) => { box(g, 0.44, 0.22, 0.44, 0xcfcabd, 0, 0.11, 0); cyl(g, 0.1, 0.13, 0.4, w, 0, 0.42, 0, 8); ball(g, 0.11, w, 0, 0.7, 0); box(g, 0.34, 0.06, 0.06, w, 0, 0.52, 0); },
    mine: (g) => { const hill = ball(g, 0.5, 0x6e7a52, 0, 0, -0.08); hill.scale.set(1, 0.85, 0.9); box(g, 0.32, 0.3, 0.06, 0x2a1a10, 0, 0.15, 0.36); for (const x of [-0.18, 0.18]) box(g, 0.05, 0.36, 0.05, 0x8a5530, x, 0.18, 0.4); box(g, 0.42, 0.05, 0.06, 0x8a5530, 0, 0.36, 0.4); box(g, 0.24, 0.12, 0.16, 0x5a5e66, 0.08, 0.1, 0.62); ball(g, 0.05, 0xcfc9bb, 0.04, 0.2, 0.62); },
    parsonage: (g, [r, w]) => { house(g, r, w, 0.7, 0.56, 0.42); box(g, 0.16, 0.22, 0.16, w, 0.2, 0.86, -0.08); cone(g, 0.15, 0.2, r, 0.2, 1.07, -0.08); ball(g, 0.04, 0xffd36b, 0.2, 0.82, 0.01, glow(0xffa630, 0.6)); },
    cathedral: (g, [r, w]) => { box(g, 0.56, 0.5, 0.8, w, 0, 0.25, -0.05); const nave = cone(g, 0.5, 0.36, r, 0, 0.68, -0.05); nave.scale.z = 1.5; for (const x of [-0.3, 0.3]) { box(g, 0.22, 0.86, 0.22, w, x, 0.43, 0.34); cone(g, 0.18, 0.4, r, x, 1.06, 0.34); } ball(g, 0.08, 0x8ad6ff, 0, 0.42, 0.36, glow(0x4aa6ff, 0.8)); },
    schoolhouse: (g, [r, w]) => { house(g, r, w, 0.86, 0.6, 0.44); box(g, 0.16, 0.2, 0.16, 0xe9dfd0, 0, 0.86, 0); cone(g, 0.15, 0.18, r, 0, 1.05, 0); ball(g, 0.045, 0xffd36b, 0, 0.84, 0.06); box(g, 0.3, 0.12, 0.02, 0x2a3a2a, 0.2, 0.3, 0.31); },
    gamblers_den: (g, [r, w]) => { house(g, r, w, 0.8, 0.6, 0.44); const d1 = box(g, 0.16, 0.16, 0.16, 0xf6f1e6, -0.18, 0.98, 0.05); d1.rotation.set(0.4, 0.5, 0.2); const d2 = box(g, 0.14, 0.14, 0.14, 0xd9472b, 0.12, 0.95, -0.05); d2.rotation.set(0.2, 1.1, 0.5); ball(g, 0.06, 0xffc866, 0.3, 0.3, 0.32, glow(0xffa630, 1)); },
    teahouse: (g, [r, w]) => { box(g, 0.62, 0.36, 0.5, w, 0, 0.18, 0); const t1 = cone(g, 0.62, 0.22, r, 0, 0.47, 0); t1.scale.z = 0.85; box(g, 0.34, 0.2, 0.3, w, 0, 0.66, 0); cone(g, 0.36, 0.2, r, 0, 0.86, 0); ball(g, 0.06, 0xd9472b, 0.32, 0.3, 0.3, glow(0xd9472b, 0.6)); },
    jeweler: (g, [r, w]) => { house(g, r, w, 0.74, 0.56, 0.42); gem(g, 0.13, 0x4ae0d0, 0, 1.0, 0); box(g, 0.32, 0.14, 0.03, 0x4f93e0, 0, 0.26, 0.3); },
    museum: (g, [r, w]) => { box(g, 0.92, 0.08, 0.66, 0xcfcabd, 0, 0.04, 0); box(g, 0.82, 0.38, 0.5, w, 0, 0.27, -0.04); for (const x of [-0.32, -0.11, 0.11, 0.32]) cyl(g, 0.045, 0.045, 0.38, 0xffffff, x, 0.27, 0.27, 8); const ped = cone(g, 0.56, 0.24, r, 0, 0.58, 0.02, 3); ped.scale.x = 1.6; ped.rotation.y = 0; },
    oddity_shop: (g, [r, w]) => { const body = box(g, 0.62, 0.5, 0.5, w, 0, 0.25, 0); body.rotation.z = 0.06; const roof = cone(g, 0.5, 0.44, r, 0.04, 0.72, 0); roof.rotation.z = -0.18; ring(g, 0.09, 0.025, 0x8a5530, 0, 0.32, 0.26); ball(g, 0.07, 0x8ad6ff, 0, 0.32, 0.25, glow(0x6a5acd, 0.8)); },
    opaleyes_watch: (g, [r, w]) => { cyl(g, 0.24, 0.3, 0.84, w, 0, 0.42, 0, 10); cone(g, 0.32, 0.34, r, 0, 1.0, 0, 10); ball(g, 0.15, 0xffffff, 0, 0.66, 0.2); ball(g, 0.08, 0x2fb6c4, 0, 0.66, 0.31, glow(0x2fb6c4, 1.4)); },
    statue_bondmaker: (g, [, w]) => { box(g, 0.5, 0.26, 0.5, 0xcfcabd, 0, 0.13, 0); cyl(g, 0.12, 0.14, 0.46, w, 0, 0.49, 0, 8); ball(g, 0.12, w, 0, 0.82, 0); ring(g, 0.1, 0.025, GOLD, 0.2, 0.55, 0.08); ring(g, 0.1, 0.025, GOLD, 0.3, 0.45, 0.08).rotation.y = 1.2; },
    sky_baths: (g, [, w]) => { const water = { transparent: true, opacity: 0.85, ...glow(0x2a8aa6, 0.3) }; cyl(g, 0.46, 0.5, 0.18, w, 0, 0.09, 0, 14); cyl(g, 0.4, 0.4, 0.03, 0x58b8d6, 0, 0.19, 0, 14, water); cyl(g, 0.26, 0.3, 0.3, w, 0, 0.35, 0, 12); cyl(g, 0.22, 0.22, 0.03, 0x58b8d6, 0, 0.51, 0, 12, water); ball(g, 0.12, 0xffffff, 0.08, 0.62, 0, { transparent: true, opacity: 0.6 }); ball(g, 0.08, 0xffffff, -0.06, 0.74, 0.04, { transparent: true, opacity: 0.45 }); },
    obelisk_crescent: (g, [, w]) => { box(g, 0.44, 0.12, 0.44, 0xcfcabd, 0, 0.06, 0); cone(g, 0.18, 1.1, w, 0, 0.67, 0, 4); ring(g, 0.14, 0.035, 0xffe28a, 0, 1.36, 0, Math.PI * 1.3, glow(0xffc030, 1.2)).rotation.z = 0.6; },
    masons_guild: (g, [r, w]) => { box(g, 0.86, 0.46, 0.56, w, 0, 0.23, 0); const roof = cone(g, 0.64, 0.32, r, 0, 0.62, 0); roof.scale.x = 1.35; box(g, 0.06, 0.4, 0.06, 0x6b4a2f, 0.3, 0.98, 0); box(g, 0.2, 0.1, 0.1, 0x8d95a8, 0.3, 1.18, 0); for (const x of [-0.3, -0.1]) box(g, 0.16, 0.1, 0.1, 0xb4afa0, x, 0.05, 0.36); },
    hollow_hill: (g) => { const hill = ball(g, 0.52, 0x5f9a45, 0, 0.02, 0); hill.scale.set(1, 0.75, 1); cyl(g, 0.15, 0.15, 0.04, 0x8a5530, 0, 0.17, 0.48, 14).rotation.x = Math.PI / 2; ball(g, 0.025, GOLD, 0.07, 0.17, 0.51); box(g, 0.06, 0.18, 0.06, 0x6b4a2f, 0.24, 0.48, -0.08); ball(g, 0.05, 0xdddddd, 0.24, 0.62, -0.08, { transparent: true, opacity: 0.6 }); },
    southern_semaphore: (g, [r, w]) => { box(g, 0.4, 0.2, 0.4, 0xcfcabd, 0, 0.1, 0); cyl(g, 0.04, 0.05, 1.1, 0x6b4a2f, 0, 0.75, 0, 6); box(g, 0.44, 0.05, 0.04, 0x6b4a2f, 0, 1.12, 0).rotation.z = 0.5; box(g, 0.18, 0.12, 0.02, r, 0.2, 1.24, 0.02); box(g, 0.18, 0.12, 0.02, w, -0.2, 1.0, 0.02); ball(g, 0.05, 0xffc866, 0, 1.32, 0, glow(0xffa630, 1.4)); },
    caterinas_grotto: (g) => { for (const [x, z, s] of [[-0.3, -0.1, 0.32], [0.28, -0.12, 0.3], [0, -0.3, 0.34]]) ball(g, s, 0x8d95a8, x, 0.18, z).scale.y = 1.1; ring(g, 0.3, 0.1, 0x7a8294, 0, 0.18, 0.04, Math.PI); cyl(g, 0.24, 0.26, 0.04, 0x58b8d6, 0, 0.03, 0.2, 14, { transparent: true, opacity: 0.85, ...glow(0x2a8aa6, 0.4) }); ball(g, 0.05, 0x8ad6ff, 0, 0.3, 0.02, glow(0x4aa6ff, 1.2)); },
    treasury_okaver: (g, [, w]) => { box(g, 0.8, 0.48, 0.6, w, 0, 0.24, 0); ball(g, 0.3, GOLD, 0, 0.52, 0, glow(0xa8801a, 0.3)).scale.y = 0.6; box(g, 0.22, 0.28, 0.03, 0x3a2a1a, 0, 0.14, 0.31); coinStack(g, 0.3, 0.42, 4); coinStack(g, -0.3, 0.42, 3); },
    prism_forge: (g, [r, w]) => { box(g, 0.8, 0.42, 0.56, w, 0, 0.21, 0); box(g, 0.8, 0.07, 0.6, r, 0, 0.45, 0); cyl(g, 0.08, 0.1, 0.5, 0x6b4a2f, -0.26, 0.7, -0.1, 8); ball(g, 0.12, 0xff7a30, 0, 0.18, 0.3, glow(0xff5a10, 1.6)); add(g, new THREE.ConeGeometry(0.16, 0.34, 3), 0xbfefff, 0.16, 0.66, 0.05, { transparent: true, opacity: 0.8, ...glow(0x8a6aff, 0.9) }).rotation.y = 0.5; },
    eraflage_vineyard: (g, [r, w]) => { house(g, r, w, 0.5, 0.42, 0.34); for (const z of [-0.36, 0.36]) for (const x of [-0.36, -0.12, 0.12, 0.36]) { box(g, 0.03, 0.26, 0.03, 0x6b4a2f, x, 0.13, z); ball(g, 0.07, 0x5b2a6e, x, 0.24, z + 0.04); ball(g, 0.06, 0x4f9a54, x, 0.3, z - 0.02); } },
    estival_festival: (g, [r, w]) => { cyl(g, 0.04, 0.04, 0.8, 0x6b4a2f, 0, 0.4, 0, 6); cone(g, 0.5, 0.42, r, 0, 0.72, 0, 8).scale.y = 0.9; cyl(g, 0.48, 0.5, 0.06, w, 0, 0.5, 0, 8); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, c = i % 2 ? 0xffc866 : 0xd9472b; ball(g, 0.04, c, Math.sin(a) * 0.48, 0.45, Math.cos(a) * 0.48, glow(c, 0.8)); } },
    petal_promenade: (g, [r]) => { box(g, 0.24, 0.03, 0.96, 0xcfcabd, 0, 0.015, 0); for (const x of [-0.3, 0.3]) box(g, 0.06, 0.6, 0.06, 0x6b4a2f, x, 0.3, 0); ring(g, 0.3, 0.05, 0x4f9a54, 0, 0.6, 0, Math.PI); for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI; ball(g, 0.06, i % 2 ? 0xff9ec4 : r, Math.cos(a) * 0.3, 0.6 + Math.sin(a) * 0.3, 0.04); } for (const z of [-0.36, 0.36]) for (const x of [-0.2, 0.2]) ball(g, 0.06, 0xff9ec4, x, 0.06, z); },
    shrine_windseed: (g, [r, w]) => { box(g, 0.4, 0.3, 0.4, w, 0, 0.15, 0); cone(g, 0.34, 0.26, r, 0, 0.43, 0); const hub = new THREE.Group(); hub.position.set(0, 0.48, 0.26); g.add(hub); for (let i = 0; i < 4; i++) { const blade = box(hub, 0.08, 0.36, 0.02, i % 2 ? 0xe9dfd0 : 0x8ad6ff, 0, 0, 0); blade.geometry.translate(0, 0.18, 0); blade.rotation.z = i * Math.PI / 2 + 0.3; } ball(hub, 0.04, GOLD, 0, 0, 0.02); },
  });
  // Resources stored on a building (Warehouse, Oddity Shop, Museum) or held by a Cottage (Statue of the Bondmaker), as small cubes on top.
  function addHeld(obj, list) {
    if (!list.length) return;
    obj.updateMatrixWorld(true);
    const top = new THREE.Box3().setFromObject(obj).max.y / obj.scale.y;
    list.forEach((res, i) => {
      const m = cubeMesh(res); m.scale.setScalar(0.32);
      m.position.set((i - (list.length - 1) / 2) * 0.25, top + 0.11, 0.05); m.rotation.y = 0.4 * i;
      obj.add(m);
    });
  }
  // A coin waiting on a square (The Petal Promenade, Caterina's Grotto): a gold disc in the corner, so a cube can share the square.
  const coinMesh = () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 16), mat(GOLD, { emissive: 0xffb830, emissiveIntensity: 0.7, metalness: 0.4, roughness: 0.4 })); m.castShadow = true; return m; };
  const SPIRE = (g, [r, w]) => { cyl(g, 0.4, 0.46, 0.2, 0xcfcabd, 0, 0.1, 0, 10); box(g, 0.3, 0.6, 0.3, w, 0, 0.5, 0); cone(g, 0.3, 0.4, r, 0, 1.0, 0); ball(g, 0.07, 0xffe28a, 0, 1.28, 0, { emissive: 0xffc030, emissiveIntensity: 1.4 }).castShadow = false; };

  // ---------- Camera: the Machi Koro 2 city switch, on stumps ----------
  const PITCH = 0.74, SLACK = 0.95, MARGIN = 0.4, FLIGHT_MS = 1100;
  const frameOf = id => { const sp = SPOTS[id]; return { x: sp.x + Math.sin(sp.yaw) * 0.3, z: sp.z + Math.cos(sp.yaw) * 0.3, yaw: sp.yaw, reach: 2.05 * sp.s + MARGIN, depth: 2.05 * sp.s + MARGIN * 0.6 }; };
  let viewing = null, view = { x: 0, z: 6, yaw: 0, reach: 3, depth: 3 }, flight = null, yawOff = 0, pitchOff = 0, dist = 12, hover = null;
  const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
  const api = { onView: null, onTile: null, onHover: null };
  function setView(id) {
    if (!SPOTS[id] || id === viewing) return;
    viewing = id; yawOff = 0; pitchOff = 0; hover = null;
    const to = frameOf(id);
    if (still) { view = to; flight = null; } else {
      to.yaw = view.yaw + wrapPi(to.yaw - view.yaw);
      flight = { from: { ...view }, to, start: performance.now(), ms: FLIGHT_MS };
    }
    api.onView?.(id);
  }

  // ---------- Ghost of the move waiting for confirmation, and the squares that can be clicked ----------
  let legal = new Set(), sigSeen = false, ghost = null, ghostSig = '', pendCells = new Set(), pendAt = '';
  function setLegal(cells) { legal = cells; }
  function setGhost(spec) {
    const sig = spec ? JSON.stringify(spec) : '';
    if (sig === ghostSig) return;
    ghostSig = sig;
    if (ghost) { ghost.parent?.remove(ghost); ghost = null; }
    pendCells = new Set(); pendAt = '';
    if (!spec || !boards[youId]) return;
    if (spec.kind === 'cube') {
      const m = cubeMesh(spec.res);
      m.material = m.material.clone(); Object.assign(m.material, { transparent: true, opacity: 0.55, depthWrite: false });
      m.castShadow = false; m.position.y = 0.38;
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })));
      ghost = new THREE.Group(); ghost.add(m); ghost.userData.base = cellLocal(spec.at[0], spec.at[1]);
      pendCells.add(spec.at.join(','));
    } else if (spec.kind === 'building') {
      ghost = ghostify(buildingGroup(spec.id)); ghost.userData.base = cellLocal(spec.at[0], spec.at[1]);
      (spec.cells ?? [spec.at]).forEach(c => pendCells.add(c.join(',')));
    } else {
      pendCells = new Set([spec.at.join(',')]);
      ghost = new THREE.Group(); ghost.userData.base = cellLocal(spec.at[0], spec.at[1]);
    }
    pendAt = spec.at.join(',');
    ghost.position.copy(ghost.userData.base);
    boards[youId].group.add(ghost);
  }

  // ---------- Sync with the engine ----------
  function sync(game, events = []) {
    for (const id in boards) {
      const b = boards[id], p = game.players[id];
      if (!p) continue;
      p.grid.forEach((row, r) => row.forEach((cell, c) => {
        const idx = r * 4 + c, sig = JSON.stringify(cell);
        if (b.sigs[idx] === sig) return;
        b.sigs[idx] = sig;
        if (b.objs[idx]) { b.group.remove(b.objs[idx]); b.objs[idx] = null; }
        dropCritter(b, idx);
        if (!cell) return;
        const pos = cellLocal(r, c);
        const placeEv = sigSeen && events.find(e => e.type === 'place' && e.player === id && e.cell && e.cell[0] === r && e.cell[1] === c);
        const buildEv = sigSeen && events.find(e => e.type === 'build' && e.player === id && e.cell[0] === r && e.cell[1] === c);
        const obj = cell.cube ? cubeHolder(cell.cube) : buildingGroup(cell.building);
        if (cell.building) addHeld(obj, cell.stored ?? (cell.held ? [cell.held] : []));
        obj.position.copy(pos); obj.userData = { seat: id, r, c, building: cell.building ?? null }; b.group.add(obj); b.objs[idx] = obj;
        if (cell.building) spawnCritter(b, idx, r, c, obj, CARDS[cell.building]?.type ?? 'cottage', !!buildEv);
        if (placeEv) {
          obj.position.y = pos.y + 7; obj.rotation.y = 2.4;
          tween(720, t => { obj.position.y = pos.y + 7 * (1 - bounce(t)); obj.rotation.y = 2.4 * (1 - t); }, () => { obj.position.y = pos.y; obj.rotation.y = 0; sparkle(b.group, pos); });
        } else if (buildEv) {
          obj.scale.setScalar(0.001);
          (buildEv.consumed ?? []).forEach(([cr, cc], i) => {
            if (cr === r && cc === c) return;
            const from = cellLocal(cr, cc), flyCube = cubeHolder(buildEv.consumedRes[i]);
            flyCube.position.copy(from); b.group.add(flyCube);
            tween(460, t => { flyCube.position.lerpVectors(from, pos, t); flyCube.position.y += Math.sin(t * Math.PI) * 0.9; flyCube.scale.setScalar(1 - 0.7 * t); }, () => b.group.remove(flyCube), i * 40);
          });
          tween(800, t => obj.scale.setScalar(Math.max(0.001, 0.96 * easeOutBack(t))), () => { obj.scale.setScalar(0.96); sparkle(b.group, pos); }, 420);
        }
      }));
    }
    for (const id in boards) {
      const b = boards[id], want = new Set((game.players[id]?.boardCoins ?? []).map(c => `${c.cell[0]},${c.cell[1]},${c.from}`));
      for (const [key, m] of b.coins) if (!want.has(key)) {
        b.coins.delete(key);
        if (still || !sigSeen) { b.group.remove(m); continue; }
        const y0 = m.position.y;
        tween(520, t => { m.position.y = y0 + 1.2 * t; m.rotation.y = t * 9; m.scale.setScalar(1 - 0.6 * t); }, () => b.group.remove(m));
      }
      for (const key of want) if (!b.coins.has(key)) {
        const [r, c] = key.split(',').map(Number), m = coinMesh(), pos = cellLocal(r, c);
        m.position.set(pos.x + 0.3, pos.y + 0.04, pos.z + 0.3);
        b.group.add(m); b.coins.set(key, m);
      }
    }
    sigSeen = true;
  }

  // ---------- Resize, pointer, frame loop ----------
  function fit() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(fit).observe(host);
  const focus = new THREE.Vector3();
  function aim(t) {
    if (flight) {
      const { from, to, start, ms } = flight, p = clamp01((t - start) / ms), k = inOut(p);
      const arc = Math.sin(Math.PI * p) * Math.hypot(to.x - from.x, to.z - from.z) * 0.12;
      const blend = (a, b) => a + (b - a) * k;
      view = { x: blend(from.x, to.x), z: blend(from.z, to.z), yaw: blend(from.yaw, to.yaw), reach: blend(from.reach, to.reach) + arc, depth: blend(from.depth, to.depth) + arc };
      if (p === 1) flight = null;
    }
    const up = Math.tan(camera.fov * Math.PI / 360), pitch = PITCH + pitchOff;
    dist = Math.max(view.reach / (up * camera.aspect), (view.depth * Math.sin(PITCH) + SLACK) / up) * 1.02;
    const yaw = view.yaw + yawOff + (still ? 0 : Math.sin(t * 0.00018) * 0.025);
    focus.set(view.x, 0.35, view.z);
    camera.position.set(focus.x + Math.sin(yaw) * Math.cos(pitch) * dist, focus.y + Math.sin(pitch) * dist, focus.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(focus); camera.updateMatrixWorld();
    scene.fog.near = dist * 1.1; scene.fog.far = dist * 4;
    moon.position.set(focus.x - 9, 16, focus.z + 10); moon.target.position.copy(focus);
  }
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const pick = ev => {
    if (viewing !== youId || flight) return null;
    const r = canvas.getBoundingClientRect();
    mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    return ray.intersectObjects(tiles, false)[0]?.object ?? null;
  };
  // The building under the pointer on any town, not only the one in view: { seat, r, c, id }.
  const pickBuilding = ev => {
    const r = canvas.getBoundingClientRect();
    mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const objs = Object.values(boards).flatMap(b => b.objs.filter(o => o?.userData.building));
    let o = ray.intersectObjects(objs, true)[0]?.object;
    while (o && !o.userData.building) o = o.parent;
    return o ? { seat: o.userData.seat, r: o.userData.r, c: o.userData.c, id: o.userData.building } : null;
  };
  let drag = null;
  canvas.addEventListener('pointerdown', ev => {
    drag = { x: ev.clientX, y: ev.clientY, yaw: yawOff, pitch: pitchOff, moved: false }; canvas.setPointerCapture(ev.pointerId);
    if (ev.pointerType === 'touch') api.onHover?.(pickBuilding(ev), ev);
  });
  canvas.addEventListener('pointermove', ev => {
    if (drag) {
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
      if (drag.moved) { yawOff = Math.max(-0.4, Math.min(0.4, drag.yaw - dx * 0.003)); pitchOff = Math.max(-0.2, Math.min(0.25, drag.pitch + dy * 0.002)); }
    }
    if (ev.pointerType !== 'touch' || drag) api.onHover?.(drag?.moved ? null : pickBuilding(ev), ev);
    hover = pick(ev);
    canvas.style.cursor = hover && legal.has(`${hover.userData.r},${hover.userData.c}`) ? 'pointer' : drag ? 'grabbing' : 'grab';
  });
  canvas.addEventListener('pointerup', ev => {
    const d = drag; drag = null;
    if (ev.pointerType === 'touch') api.onHover?.(null, ev);
    if (d && !d.moved) { const t = pick(ev); if (t) api.onTile?.(t.userData.r, t.userData.c, { x: ev.clientX, y: ev.clientY }); }
  });
  canvas.addEventListener('pointerleave', () => { hover = null; api.onHover?.(null); });
  canvas.addEventListener('pointercancel', () => { drag = null; api.onHover?.(null); });

  let frameNo = 0;
  function frame(t) {
    frameNo++;
    if (youId) {
      aim(t);
      api.override?.(camera, scene);
      for (let i = anims.length - 1; i >= 0; i--) {
        const a = anims[i], p = (t - a.t0) / a.dur;
        if (p < 0) continue;
        if (p >= 1) { a.fn(1); a.done?.(); anims.splice(i, 1); } else a.fn(p);
      }
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.006);
      for (const tile of tiles) {
        const key = `${tile.userData.r},${tile.userData.c}`;
        const inPend = pendCells.has(key), on = legal.has(key), pend = ghostSig !== '';
        let y = 0.17;
        if (inPend) {
          tile.material.emissive.setHex(0x4fe39a);
          tile.material.emissiveIntensity = (key === pendAt ? 0.55 : 0.3) + 0.25 * pulse;
          y += 0.06;
        } else if (on) {
          tile.material.emissive.setHex(0xffa826);
          tile.material.emissiveIntensity = (pend ? 0.08 : 0.1 + 0.16 * pulse) + (hover === tile ? 0.35 : 0);
          y += 0.05 + (hover === tile ? 0.08 : 0);
        } else tile.material.emissiveIntensity = 0;
        tile.position.y = y;
      }
      if (ghost) { ghost.position.y = ghost.userData.base.y + (still ? 0 : 0.04 + Math.sin(t * 0.004) * 0.04); if (!still) ghost.rotation.y = Math.sin(t * 0.0015) * 0.25; }
      if (!still) {
        const arr = flyGeo.attributes.position.array;
        for (let i = 0; i < FLY; i++) { arr[i * 3 + 1] += Math.sin(t * 0.001 + flyPhase[i]) * 0.003; arr[i * 3] += Math.cos(t * 0.0006 + flyPhase[i]) * 0.003; }
        flyGeo.attributes.position.needsUpdate = true;
        eyeMat.emissiveIntensity = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.0013));
        for (const id in boards) {
          if (id !== viewing && !flight && frameNo % 6) continue;
          for (const cr of boards[id].crits) if (cr && cr.mode === 'idle') { cr.idle(t, cr.phase); cr.g.position.y = CY + Math.sin(t * 0.0019 + cr.phase) * 0.006; }
        }
      }
      Object.values(boards).forEach((b, i) => { b.lamp.intensity = 0.8 + (still ? 0 : Math.sin(t * 0.004 + i) * 0.08); });
      if (!lite || frameNo % liteN === 0) renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);
  }
  fit();
  requestAnimationFrame(frame);

  // ---------- Model thumbnails for the charter: each building drawn once from its real model ----------
  let thumb = null;
  const thumbs = new Map();
  function modelImage(id, px = 168) {
    if (thumbs.has(id)) return thumbs.get(id);
    if (!thumb) {
      const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      r.setPixelRatio(1); r.setSize(px, px, false); r.setClearColor(0x000000, 0);
      const sc = new THREE.Scene();
      sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x4a5a38, 1.05));
      const sun = new THREE.DirectionalLight(0xfff0d0, 1.0); sun.position.set(3, 6, 4); sc.add(sun);
      thumb = { r, sc, cam: new THREE.PerspectiveCamera(26, 1, 0.1, 50) };
    }
    const g = buildingGroup(id);
    thumb.sc.add(g);
    const box3 = new THREE.Box3().setFromObject(g), sphere = box3.getBoundingSphere(new THREE.Sphere());
    const dir = new THREE.Vector3(0.55, 0.62, 1).normalize(), d = sphere.radius / Math.sin(thumb.cam.fov * Math.PI / 360) * 1.04;
    thumb.cam.position.copy(sphere.center).addScaledVector(dir, d); thumb.cam.lookAt(sphere.center);
    thumb.r.render(thumb.sc, thumb.cam);
    const url = thumb.r.domElement.toDataURL('image/png');
    thumb.sc.remove(g);
    thumbs.set(id, url);
    return url;
  }

  function tileXY(r, c, seat = youId) {
    const p = cellLocal(r, c).clone(); boards[seat].group.localToWorld(p); p.y += 0.1; p.project(camera);
    const rc = canvas.getBoundingClientRect();
    return { x: rc.left + (p.x * 0.5 + 0.5) * rc.width, y: rc.top + (-p.y * 0.5 + 0.5) * rc.height };
  }
  function visibleCritters() {
    const ray2 = new THREE.Raycaster(); let n = 0;
    for (const cr of boards[youId].crits) {
      if (!cr || cr.mode !== 'idle') continue;
      const target = new THREE.Vector3(); cr.g.getWorldPosition(target); target.y += 0.14;
      ray2.set(camera.position, target.clone().sub(camera.position).normalize());
      const hit = ray2.intersectObjects(scene.children, true).find(h => h.object.visible && !h.object.isPoints);
      let o = hit?.object; while (o && o !== cr.g) o = o.parent;
      if (o === cr.g) n++;
    }
    return n;
  }
  Object.assign(api, { setTable, sync, celebrate, setView, setLegal, setGhost, modelImage, tileXY, visibleCritters });
  Object.defineProperties(api, { viewing: { get: () => viewing }, flying: { get: () => !!flight } });
  return api;
}

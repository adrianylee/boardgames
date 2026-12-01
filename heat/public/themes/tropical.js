// Costa Lagoa: turquoise lagoons with wading flamingos in the infield pockets, palms that sway, a surf beach along the
// most open board edge, a samba grandstand with waving flags and confetti, a favela hill of bright cube houses,
// mangrove clumps, a toucan on its perch and a macaw looping overhead.
const GREENS = ['#2f9e4a', '#3fb257', '#27883f', '#55c25e', '#1f7a3a'];
const BRIGHT = ['#ee6fab', '#f5c518', '#1fb0bb', '#43a84a', '#f0862a', '#8b58cf', '#e2453c', '#3a7be0'];
const HOUSES = ['#ee6fab', '#f5c518', '#1fb0bb', '#7ccf5a', '#f0862a', '#b58be0', '#ef5a3c', '#5aa8f0', '#fffaf1', '#f7a8c4'];
const SKIN = ['#8d5a3b', '#c68b5e', '#e7b58c', '#5a3825', '#a86f45'];
const TAU = Math.PI * 2;

export default {
  id: 'tropical',
  palette: {
    sky: ['#6ccbe8', '#b9ece3', '#fbe6b4'],
    fog: '#f5e3b9',
    grass: '#e2c27c', soil: '#c98a50', base: '#86553a',
    verge: '#f4e0a8',
    asphalt: '#57524e', line: '#fffaf0',
    kerb: ['#13a8b4', '#fffaf1'],
    accent: '#ef5a3c',
  },

  build(kit) {
    const {THREE, rng, mat, ground: G, track, CLEAR, pick, between, mesh, box, cyl, matrix, isFree, reserve, noCast} = kit;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const double = c => mat(c, {double: true});
    const tmp = new THREE.Matrix4(), crown = new THREE.Matrix4(), tint = new THREE.Color();

    // ---------- the sea: a rippling band along the most open board edge ----------
    const CR = 1.62;
    const sea = [];
    const edge = [kit.edges.left, kit.edges.right, kit.edges.bottom].map(e => ({e, open: kit.openDepth(e)})).sort((a, b) => b.open - a.open)[0];
    if (edge.open > 1.8) {
      const a = rng() * 9, b = rng() * 9;
      sea.push({edge: edge.e, depth: clamp(edge.open * 0.42, 0.9, 1.9), beach: clamp(edge.open * 0.24, 0.5, 0.95),
        wobble: t => 0.16 * Math.sin(t * 0.9 + a) + 0.08 * Math.sin(t * 2.3 + b)});
    }
    const coast = sea.length ? kit.coast({
      seas: sea,
      water: {shallow: '#62dccf', deep: '#1093b5', fade: 1.3},
      bands: [{extra: 0.2, h: 0.022, color: '#d9b877'}, {extra: s => s.beach, h: 0.012, color: '#f6e2ae'}],
    }) : null;

    // Surf: crests roll in toward the shore and foam laps along the waterline.
    const crests = [], foam = [];
    for (const c of sea) {
      for (let t = CR + 0.6; t < c.edge.len - CR - 0.6; t += 1.4) crests.push({c, t: t + between(-0.3, 0.3), ph: rng(), len: between(0.6, 1.1)});
      for (let t = CR; t < c.edge.len - CR; t += 0.22) foam.push({c, t, ph: rng() * TAU});
    }
    const crestMesh = noCast(kit.instanced(new THREE.BoxGeometry(1, 0.025, 0.07), mat('#fbfffd'), crests.map(() => ({})), {live: true}));
    const foamMesh = noCast(kit.instanced(new THREE.IcosahedronGeometry(0.07, 0), mat('#ffffff'), foam.map(() => ({})), {live: true}));

    // ---------- the beach: a kiosk, striped umbrellas, towels and surfboards ----------
    const beach = sea[0];
    if (beach) {
      const len = beach.edge.len, kioskT = len * between(0.42, 0.58);
      const k = coast.shore(beach, kioskT, beach.beach * 0.55);
      const kiosk = new THREE.Group();
      for (const [x, z] of [[-0.3, -0.25], [0.3, -0.25], [-0.3, 0.25], [0.3, 0.25]]) kiosk.add(cyl(0.025, 0.03, 0.55, '#8a5a36', x, 0.27, z, 5));
      kiosk.add(box(0.74, 0.05, 0.62, '#b98a52', 0, 0.3, 0), box(0.5, 0.3, 0.4, '#fffaf1', 0, 0.48, 0), box(0.52, 0.05, 0.42, '#1fb0bb', 0, 0.42, 0.01));
      const thatch = mesh(new THREE.ConeGeometry(0.62, 0.36, 6), mat('#d9b25c'), 0, 0.82, 0);
      kiosk.add(thatch, cyl(0.012, 0.012, 0.5, '#fffaf1', 0.28, 1.1, 0.2, 4));
      const sign = kit.label('ÁGUA DE COCO', {size: 0.13, color: '#fffaf1', bg: '#ef5a3c'});
      sign.position.set(0, 0.68, 0.22);
      kiosk.add(sign);
      kit.place(kiosk, k.x, k.y, {rot: k.along});
      const umbrellas = [];
      for (let t = CR + 0.7; t < len - CR - 0.5; t += between(0.85, 1.3)) {
        if (Math.abs(t - kioskT) < 1.0) continue;
        const p = coast.shore(beach, t, beach.beach * between(0.3, 0.7));
        umbrellas.push({...p, color: pick(BRIGHT), turn: rng() * TAU, towel: pick(BRIGHT), board: rng() < 0.35, boardColor: pick(BRIGHT)});
      }
      const canopy = new THREE.ConeGeometry(0.3, 0.13, 8, 1, true);
      const stripe = new THREE.ConeGeometry(0.303, 0.131, 1, 1, true, 0, TAU / 8);
      kit.instanced(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 4), mat('#fffaf1'), umbrellas.map(u => ({x: u.x, y: u.y, h: 0.3})));
      kit.instanced(canopy, double('#ffffff'), umbrellas.map(u => ({x: u.x, y: u.y, h: 0.62, rot: u.turn, color: u.color})));
      kit.instanced(stripe, double('#fffaf1'), umbrellas.flatMap(u => [0, 1, 2, 3].map(i => ({x: u.x, y: u.y, h: 0.62, rot: u.turn + i * TAU / 4}))));
      noCast(kit.instanced(new THREE.BoxGeometry(0.34, 0.012, 0.17), mat('#ffffff'), umbrellas.map(u => {
        const d = 0.28;
        return {x: u.x + Math.cos(u.seaward) * d, y: u.y + Math.sin(u.seaward) * d, h: 0.02, rot: u.seaward + 0.2, color: u.towel};
      })));
      kit.instanced(new THREE.CapsuleGeometry(0.05, 0.3, 2, 6), mat('#ffffff'), umbrellas.filter(u => u.board).map(u => {
        const d = 0.24, a = u.seaward + Math.PI / 2;
        return {x: u.x + Math.cos(a) * d, y: u.y + Math.sin(a) * d, h: 0.17, rot: u.along, rx: 0.15, scale: [1, 1, 0.3], color: u.boardColor};
      }));
    }

    // ---------- samba grandstand on the straight by the line ----------
    const L = track.length;
    function fitsRect(cx, cy, ang, w, d) {
      const ux = Math.cos(ang), uy = Math.sin(ang);
      for (let a = -0.5; a <= 0.5; a += 0.125) for (let b = -0.5; b <= 0.5; b += 0.25) {
        if (!isFree(cx + ux * a * w - uy * b * d, cy + uy * a * w + ux * b * d, 0.12)) return false;
      }
      return true;
    }
    const SW = 5.2, SD = 1.5;
    let standAt = null;
    const ds = [];
    for (let d = 0; d < L; d += 0.5) ds.push(d);
    ds.sort((a, b) => Math.min(Math.abs(a - 5), L - a + 2) - Math.min(Math.abs(b - 5), L - b + 2));
    // First pass wants the stand north of the road, so its crowd faces the home camera that looks from the south.
    for (const pass of [0, 1]) for (const d of pass ? ds : ds.slice(0, Math.ceil(ds.length * 0.4))) {
      if (standAt) break;
      if (Math.abs(kit.angleDiff(track.at(d - SW / 2).angle, track.at(d + SW / 2).angle)) > 0.06) continue;
      for (const side of [-1, 1]) {
        const p = kit.alongTrack(d, side * (CLEAR + 0.3 + SD / 2));
        if (!pass && p.y < track.at(d).y + 0.5) continue;
        if (fitsRect(p.x, p.y, p.angle, SW, SD)) { standAt = {...p, side}; break; }
      }
    }
    const crowd = [], confetti = [], flags = [];
    let crowdBody = null, crowdHead = null, confettiMesh = null;
    if (standAt) {
      const ux = Math.cos(standAt.angle), uy = Math.sin(standAt.angle);
      for (let a = -0.5; a <= 0.5; a += 0.25) reserve(standAt.x + ux * a * SW, standAt.y + uy * a * SW, SD / 2 + 0.25);
      const stand = new THREE.Group();
      const tiers = 4, tierD = 0.3;
      for (let k = 0; k < tiers; k++) {
        const top = 0.18 * (k + 1);
        stand.add(box(SW, top, tierD, k % 2 ? '#fffaf1' : '#f3e4c4', 0, top / 2, -SD / 2 + (k + 0.5) * tierD));
        stand.add(box(SW, 0.03, 0.05, BRIGHT[k * 2 % BRIGHT.length], 0, top + 0.015, -SD / 2 + k * tierD + 0.03));
      }
      stand.add(box(SW, 1.3, 0.08, '#1fb0bb', 0, 0.65, SD / 2 - 0.04));
      for (const s of [-1, 1]) stand.add(box(0.08, 1.3, SD * 0.55, '#1fb0bb', s * SW / 2, 0.65, SD * 0.225));
      // The awning covers only the back rows, so the dancing crowd shows from the overview camera.
      const roofZ = SD * 0.2, roofD = SD * 0.6, roofY = 1.36;
      const panels = [];
      for (let i = 0; i < 12; i++) {
        panels.push({x: -SW / 2 - 0.1 + (i + 0.5) * (SW + 0.2) / 12, h: roofY, y: -roofZ, rx: -0.18, scale: [(SW + 0.2) / 12, 0.05, roofD], color: i % 2 ? '#fffaf1' : BRIGHT[(i / 2) % BRIGHT.length]});
      }
      for (let i = 0; i < 26; i++) {
        panels.push({x: -SW / 2 - 0.1 + (i + 0.5) * (SW + 0.2) / 26, h: roofY - 0.13, y: -(roofZ - roofD / 2), scale: [(SW + 0.2) / 26, 0.12, 0.02], color: BRIGHT[i % BRIGHT.length]});
      }
      for (let i = 0; i < 16; i++) {
        panels.push({x: -SW / 2 + (i + 0.5) * SW / 16, h: 0.62, y: -(SD / 2 + 0.005), rz: 0.35, scale: [SW / 16 * 0.6, 1.0, 0.02], color: BRIGHT[(i * 5) % BRIGHT.length]});
      }
      kit.instanced(new THREE.BoxGeometry(1, 1, 1), mat('#ffffff'), panels, stand);
      stand.add(box(0.06, 0.4, 0.06, '#fffaf1', 0, roofY + 0.1, SD / 2 - 0.05));
      for (const s of [1, -1]) {
        const samba = kit.label('SAMBA!', {size: 0.42, color: '#fffaf1', bg: '#ef5a3c'});
        samba.position.set(0, roofY + 0.4, SD / 2 - 0.05 + s * 0.035);
        if (s < 0) samba.rotation.y = Math.PI;
        stand.add(samba);
      }
      for (let i = 0; i < 6; i++) {
        const x = -SW / 2 + 0.3 + i * (SW - 0.6) / 5, fz = roofZ - roofD / 2;
        stand.add(cyl(0.015, 0.015, 0.75, '#fffaf1', x, roofY + 0.3, fz, 4));
        const geo = new THREE.PlaneGeometry(0.42, 0.26, 6, 1);
        geo.translate(0.21, 0, 0);
        stand.add(mesh(geo, double(BRIGHT[(i * 3) % BRIGHT.length]), x + 0.015, roofY + 0.53, fz));
        flags.push({geo, base: geo.attributes.position.array.slice(), ph: i * 0.9});
      }
      for (let k = 0; k < tiers; k++) for (let x = -SW / 2 + 0.25; x < SW / 2 - 0.2; x += 0.19) {
        if (rng() < 0.1) continue;
        crowd.push({x: x + between(-0.03, 0.03), z: -SD / 2 + (k + 0.55) * tierD, base: 0.18 * (k + 1), ph: rng() * TAU, color: pick(BRIGHT), skin: pick(SKIN)});
      }
      crowdBody = kit.instanced(new THREE.CylinderGeometry(0.045, 0.056, 0.16, 6), mat('#ffffff'), crowd.map(p => ({color: p.color})), {parent: stand, live: true});
      crowdHead = kit.instanced(new THREE.IcosahedronGeometry(0.046, 0), mat('#ffffff'), crowd.map(p => ({color: p.skin})), {parent: stand, live: true});
      for (let i = 0; i < 260; i++) confetti.push({life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, spin: 0});
      confettiMesh = noCast(kit.instanced(new THREE.PlaneGeometry(0.06, 0.09), double('#ffffff'), confetti.map((_, i) => ({scale: 0, color: BRIGHT[i % BRIGHT.length]})), {parent: stand, live: true}));
      kit.place(stand, standAt.x, standAt.y, {rot: standAt.side < 0 ? standAt.angle : standAt.angle + Math.PI});
    }

    // ---------- lagoons in the infield pockets ----------
    const lagoons = [], waters = [];
    for (let n = 0; n < 3; n++) {
      const spot = kit.freeSpot(2.6, {where: 'inside'});
      if (spot.r < (n < 2 ? 0.9 : 1.4)) break;
      const reach = a => { let s = 0; while (s < 6 && isFree(spot.x + Math.cos(a) * (s + 0.2), spot.y + Math.sin(a) * (s + 0.2), 0.1)) s += 0.2; return s; };
      let axis = 0, longest = 0;
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI, e = Math.min(reach(a), reach(a + Math.PI)); if (e > longest) { longest = e; axis = a; } }
      const ry = spot.r - 0.1, rx = clamp(longest, ry, Math.min(ry * 2.3, 4.4));
      const SEG = 22, RINGS = 4, rad = [];
      for (let i = 0; i < SEG; i++) {
        const a = i / SEG * TAU - axis;
        rad.push(1 / Math.hypot(Math.cos(a) / rx, Math.sin(a) / ry) * between(0.84, 1));
      }
      const smooth = rad.map((r, i) => (rad[(i + SEG - 1) % SEG] + 2 * r + rad[(i + 1) % SEG]) / 4);
      for (let i = 0; i < SEG; i++) {
        const a = i / SEG * TAU;
        while (smooth[i] > 0.4 && !isFree(spot.x + Math.cos(a) * smooth[i], spot.y + Math.sin(a) * smooth[i], 0.12)) smooth[i] *= 0.92;
      }
      const pos = [0, 0, 0], col = [], w = [1], idx = [];
      const shallowL = new THREE.Color('#82e6d7'), deepL = new THREE.Color('#12a7b4');
      tint.copy(deepL); col.push(tint.r, tint.g, tint.b);
      for (let k = 1; k <= RINGS; k++) for (let i = 0; i < SEG; i++) {
        const a = (i + (k % 2) * 0.5 * (k < RINGS ? 1 : 0)) / SEG * TAU, r = smooth[i] * k / RINGS;
        pos.push(Math.cos(a) * r, 0, -Math.sin(a) * r);
        w.push(1 - k / RINGS);
        tint.copy(shallowL).lerp(deepL, 1 - (k / RINGS) ** 2);
        col.push(tint.r, tint.g, tint.b);
      }
      for (let i = 0; i < SEG; i++) idx.push(0, 1 + i, 1 + (i + 1) % SEG);
      for (let k = 1; k < RINGS; k++) for (let i = 0; i < SEG; i++) {
        const a = 1 + (k - 1) * SEG + i, b = 1 + (k - 1) * SEG + (i + 1) % SEG, c = a + SEG, d = b + SEG;
        idx.push(a, c, b, b, c, d);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      kit.place(noCast(mesh(geo, mat('#ffffff', {vertexColors: true}))), spot.x, spot.y, {h: 0.03});
      const rim = new THREE.Shape();
      smooth.forEach((r, i) => { const a = i / SEG * TAU, x = Math.cos(a) * (r + 0.22), y = Math.sin(a) * (r + 0.22); if (i) rim.lineTo(x, y); else rim.moveTo(x, y); });
      const rimGeo = new THREE.ShapeGeometry(rim);
      rimGeo.rotateX(-Math.PI / 2);
      kit.place(noCast(mesh(rimGeo, mat('#d6bb80'))), spot.x, spot.y, {h: 0.014});
      reserve(spot.x, spot.y, Math.min(...smooth) + 0.1);
      smooth.forEach((r, i) => { if (i % 2) return; const a = i / SEG * TAU; reserve(spot.x + Math.cos(a) * r * 0.6, spot.y + Math.sin(a) * r * 0.6, r * 0.4 + 0.25); });
      waters.push({geo, base: geo.attributes.position.array.slice(), w});
      lagoons.push({x: spot.x, y: spot.y, rad: smooth, SEG});
    }
    const ptIn = (lg, a, f) => { const i = Math.round(((a % TAU + TAU) % TAU) / TAU * lg.SEG) % lg.SEG; return {x: lg.x + Math.cos(a) * lg.rad[i] * f, y: lg.y + Math.sin(a) * lg.rad[i] * f}; };

    // Lily pads, reeds and flamingos.
    const pads = [], reeds = [];
    for (const lg of lagoons) {
      for (let i = 0; i < 7; i++) { const p = ptIn(lg, rng() * TAU, between(0.35, 0.8)); pads.push({x: p.x, y: p.y, h: 0.056, rot: rng() * TAU, scale: between(0.7, 1.3)}); }
      for (let i = 0; i < 26; i++) { const p = ptIn(lg, rng() * TAU, between(0.88, 1.02)); reeds.push({x: p.x, y: p.y, h: 0.1, rot: rng() * TAU, rx: between(-0.2, 0.2), scale: [1, between(0.7, 1.4), 1]}); }
    }
    noCast(kit.instanced(new THREE.CylinderGeometry(0.08, 0.08, 0.01, 7), mat('#4f9a3f'), pads));
    noCast(kit.instanced(new THREE.ConeGeometry(0.025, 0.28, 4), mat('#6c9b3a'), reeds));

    const flamingos = [];
    for (const lg of lagoons) {
      const area = lg.rad.reduce((s, r) => s + r * r, 0) / lg.SEG * Math.PI;
      const n = clamp(Math.round(area / 2.2), 2, 6);
      for (let i = 0; i < n; i++) {
        const p = ptIn(lg, i / n * TAU + between(-0.3, 0.3), between(0.25, 0.6));
        flamingos.push({lg, hx: p.x, hy: p.y, ph: rng() * TAU, oneLeg: rng() < 0.4, fly: null});
      }
    }
    const PINK = '#f47fa6', DPINK = '#e45c8a';
    const flRig = kit.rig([
      {key: 'body', geo: new THREE.IcosahedronGeometry(0.1, 0), color: PINK, at: {h: 0.44, scale: [1.5, 0.85, 0.95]}},
      {key: 'n1', geo: new THREE.CylinderGeometry(0.018, 0.024, 0.2, 5), color: PINK, at: {x: 0.12, h: 0.55, rz: -0.45}},
      {key: 'n2', geo: new THREE.CylinderGeometry(0.016, 0.018, 0.2, 5), color: PINK, at: {x: 0.15, h: 0.72, rz: 0.35}},
      {key: 'head', geo: new THREE.IcosahedronGeometry(0.036, 0), color: PINK, at: {x: 0.11, h: 0.82}},
      {key: 'beak', geo: new THREE.ConeGeometry(0.018, 0.08, 4), color: '#2e2a24', at: {x: 0.148, h: 0.79, rz: -Math.PI / 2 - 0.7}},
      {key: 'l1', geo: new THREE.CylinderGeometry(0.009, 0.009, 0.42, 4), color: '#ea8aa6', at: {h: 0.21, y: -0.03}},
      {key: 'l2', geo: new THREE.CylinderGeometry(0.009, 0.009, 0.42, 4), color: '#ea8aa6', at: {h: 0.21, y: 0.03}},
      {key: 'w1', geo: new THREE.BoxGeometry(0.2, 0.02, 0.15), color: DPINK},
      {key: 'w2', geo: new THREE.BoxGeometry(0.2, 0.02, 0.15), color: DPINK},
    ], flamingos.length);
    const FLY = {
      n1: matrix({x: 0.2, h: 0.47, rz: -Math.PI / 2}), n2: matrix({x: 0.38, h: 0.47, rz: -Math.PI / 2}), head: matrix({x: 0.5, h: 0.48}),
      beak: matrix({x: 0.56, h: 0.46, rz: -Math.PI / 2 - 0.4}), l1: matrix({x: -0.22, h: 0.42, y: -0.03, rz: Math.PI / 2}), l2: matrix({x: -0.22, h: 0.42, y: 0.03, rz: Math.PI / 2}),
    };
    const ONE_LEG = matrix({h: 0.34, y: 0.03, rz: 0.5, scale: [1, 0.4, 1]});
    const wingOff = [matrix({y: -0.075}), matrix({y: 0.075})];
    const wingAt = (a, side) => matrix({x: -0.01, h: 0.47, y: -side * 0.04, rx: -side * a}).multiply(wingOff[side > 0 ? 0 : 1]);
    const FOLD = [wingAt(-1.3, 1), wingAt(-1.3, -1)];

    // ---------- mangroves along the lagoon rims ----------
    const mangroves = [];
    for (const lg of lagoons) for (let i = 0; i < lg.SEG; i += 1) {
      if (rng() < 0.5) continue;
      const a = i / lg.SEG * TAU, r = lg.rad[i] + between(0.3, 0.5);
      const x = lg.x + Math.cos(a) * r, y = lg.y + Math.sin(a) * r;
      if (!isFree(x, y, 0.3)) continue;
      reserve(x, y, 0.32);
      mangroves.push({x, y, s: between(0.7, 1.1), turn: rng() * TAU});
    }
    const canopies = [], roots = [];
    for (const m of mangroves) {
      for (let k = 0; k < 3; k++) {
        const a = m.turn + k * TAU / 3;
        canopies.push({x: m.x + Math.cos(a) * 0.1 * m.s, y: m.y + Math.sin(a) * 0.1 * m.s, h: (0.5 + k * 0.06) * m.s, rot: rng() * TAU, scale: [m.s, m.s * 0.7, m.s], color: pick(['#2f6b3a', '#3b7d40', '#285f33'])});
      }
      for (let k = 0; k < 5; k++) {
        const a = m.turn + k * TAU / 5, s = m.s;
        roots.push({x: m.x + Math.cos(a) * 0.12 * s, y: m.y + Math.sin(a) * 0.12 * s, h: 0.19 * s, rot: a, rz: Math.atan2(0.22, 0.36), scale: [s, Math.hypot(0.22, 0.36) * s, s]});
      }
    }
    kit.instanced(new THREE.IcosahedronGeometry(0.22, 0), mat('#ffffff'), canopies);
    kit.instanced(new THREE.CylinderGeometry(0.012, 0.018, 1, 4), mat('#6b4a32'), roots);

    // ---------- favela on a terraced hill ----------
    const kites = [];
    const fav = kit.freeSpot(3.2, {where: 'outside'});
    if (fav.r > 1.3) {
      const R = Math.min(3.0, fav.r - 0.1), STEP = 0.3;
      reserve(fav.x, fav.y, R);
      const radii = (R > 2.1 ? [1, 0.7, 0.4] : [1, 0.6]).map(f => R * f);
      radii.forEach((r, k) => kit.place(cyl(r * 0.95, r, STEP, k ? '#86ad52' : '#9bb860', 0, 0, 0, 12), fav.x, fav.y, {h: STEP * k + STEP / 2, rot: k * 0.7}));
      const houses = [], roofs = [], doors = [], windows = [], tanks = [];
      const addHouse = (x, y, base, th, dx, dz, hh, second) => {
        const c = Math.cos(th), s = Math.sin(th), tx = -s, ty = c;
        houses.push({x, y, h: base + hh / 2, rot: th, scale: [dx, hh, dz], color: pick(HOUSES)});
        roofs.push({x, y, h: base + hh + 0.02, rot: th, scale: [dx + 0.04, 0.04, dz + 0.04], color: pick(['#d9d2c4', '#c9b8a0', '#e2453c', '#bfb3a0'])});
        if (!second) doors.push({x: x + c * (dx / 2 + 0.006), y: y + s * (dx / 2 + 0.006), h: base + 0.065, rot: th, scale: [0.012, 0.13, 0.075]});
        windows.push({x: x + c * (dx / 2 + 0.006) + tx * 0.09, y: y + s * (dx / 2 + 0.006) + ty * 0.09, h: base + hh * 0.62, rot: th, scale: [0.012, 0.07, 0.07]});
      };
      radii.forEach((outer, k) => {
        const inner = radii[k + 1] ?? 0, top = STEP * (k + 1);
        const rows = inner ? [inner + 0.2] : [outer * 0.45, 0].filter(r => r < outer - 0.2);
        if (inner && outer - inner > 0.85) rows.push(outer - 0.22);
        for (const ringR of rows) {
          const count = ringR ? Math.max(1, Math.floor(TAU * ringR / 0.42)) : 1;
          for (let i = 0; i < count; i++) {
            if (count > 3 && rng() < 0.12) continue;
            const th = i / count * TAU + between(-0.06, 0.06) + k;
            const x = fav.x + Math.cos(th) * ringR, y = fav.y + Math.sin(th) * ringR;
            const dx = between(0.26, 0.34), dz = between(0.28, 0.38), hh = between(0.24, 0.38);
            addHouse(x, y, top, th, dx, dz, hh, false);
            if (rng() < 0.4) tanks.push({x: x + between(-0.06, 0.06), y: y + between(-0.06, 0.06), h: top + hh + 0.075});
            if (rng() < 0.3) addHouse(x, y, top + hh + 0.04, th, dx * 0.75, dz * 0.8, between(0.18, 0.24), true);
          }
        }
      });
      const unit = new THREE.BoxGeometry(1, 1, 1);
      kit.instanced(unit, mat('#ffffff'), houses);
      kit.instanced(unit, mat('#ffffff'), roofs);
      noCast(kit.instanced(unit, mat('#5a3d2b'), doors));
      noCast(kit.instanced(unit, mat('#2e4a6b'), windows));
      kit.instanced(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 7), mat('#2f6fd1'), tanks);
      const kiteGeo = new THREE.BufferGeometry();
      kiteGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.18, 0, 0.12, 0, 0, 0, -0.26, 0, -0.12, 0, 0], 3));
      kiteGeo.setIndex([0, 3, 1, 1, 3, 2]);
      kiteGeo.computeVertexNormals();
      const topH = STEP * radii.length + 0.3;
      for (let i = 0; i < 2; i++) {
        const k = mesh(kiteGeo, double(['#e2453c', '#f5c518'][i]));
        k.userData.noShadow = true;
        kit.group.add(k);
        const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
        const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({color: '#fffaf1', transparent: true, opacity: 0.7}));
        kit.group.add(line);
        kites.push({k, line, x: fav.x + (i ? 0.4 : -0.4), y: fav.y, h: topH, ph: i * 2.1, dir: rng() * TAU});
      }
    }

    // ---------- toucan on a perch by its corner ----------
    function beside(name, r) {
      const corner = track.corners.find(c => c.name === name);
      if (corner) {
        const side = corner.turn > 0 ? -1 : 1;
        for (const along of [1.6, -1.6, 2.6, -2.6, 0.8, -0.8, 3.6, -3.6]) for (const out of [r + 1.2, r + 1.8, r + 2.5]) {
          const p = kit.alongTrack(corner.line + along, side * out);
          if (isFree(p.x, p.y, r)) { reserve(p.x, p.y, r); return p; }
        }
      }
      const p = kit.freeSpot(r);
      reserve(p.x, p.y, Math.min(r, p.r));
      return p;
    }
    const perchAt = beside('Tucano', 0.45);
    const perch = new THREE.Group();
    perch.add(cyl(0.04, 0.055, 1.0, '#8a5a36', 0, 0.5, 0, 6));
    const bar = cyl(0.025, 0.025, 0.55, '#7a4e2e', 0, 1.0, 0, 5);
    bar.rotation.x = Math.PI / 2;
    perch.add(bar, cyl(0.1, 0.06, 0.06, '#c98a50', 0, 1.03, 0.22, 7));
    for (const [x, c] of [[-0.03, '#f5c518'], [0.03, '#f0862a'], [0, '#e2453c']]) perch.add(mesh(new THREE.IcosahedronGeometry(0.035, 0), mat(c), x, 1.08, 0.22 + x));
    const perchSign = kit.label('TUCANO', {size: 0.14, color: '#fffaf1', bg: '#2f9e4a'});
    perchSign.position.set(0, 0.55, 0.06);
    perch.add(perchSign);
    const toucan = new THREE.Group();
    toucan.position.set(0, 1.02, -0.08);
    toucan.scale.setScalar(1.6);
    const tBody = mesh(new THREE.IcosahedronGeometry(0.1, 0), mat('#232020'), 0, 0.12, 0);
    tBody.scale.set(1.1, 1.3, 0.95);
    tBody.rotation.z = 0.35;
    const tChest = mesh(new THREE.IcosahedronGeometry(0.065, 0), mat('#fff1b0'), 0.06, 0.17, 0);
    tChest.scale.set(0.6, 1, 0.9);
    const tTail = box(0.04, 0.18, 0.08, '#232020', -0.08, 0.0, 0);
    tTail.rotation.z = -0.3;
    const tHead = new THREE.Group();
    tHead.position.set(0.04, 0.26, 0);
    tHead.add(mesh(new THREE.IcosahedronGeometry(0.07, 0), mat('#232020')));
    const beak = mesh(new THREE.ConeGeometry(0.05, 0.22, 5), mat('#f08a1c'), 0.15, -0.01, 0);
    beak.rotation.z = -Math.PI / 2 - 0.15;
    beak.scale.set(1, 1, 0.7);
    const tip = mesh(new THREE.ConeGeometry(0.018, 0.05, 5), mat('#232020'), 0.265, -0.03, 0);
    tip.rotation.z = -Math.PI / 2 - 0.15;
    tHead.add(beak, tip);
    for (const z of [-1, 1]) tHead.add(mesh(new THREE.IcosahedronGeometry(0.022, 0), mat('#3a9be0'), 0.03, 0.02, z * 0.055));
    toucan.add(tBody, tChest, tTail, tHead, box(0.05, 0.03, 0.06, '#e2453c', -0.05, 0.04, 0));
    perch.add(toucan);
    kit.place(perch, perchAt.x, perchAt.y, {rot: rng() * TAU});

    // ---------- a macaw looping over the board ----------
    const macaw = new THREE.Group();
    macaw.userData.noShadow = true;
    const mBody = mesh(new THREE.IcosahedronGeometry(0.09, 0), mat('#e2453c'));
    mBody.scale.set(1.8, 0.8, 0.8);
    const mTail = box(0.34, 0.02, 0.06, '#3a7be0', -0.3, 0, 0);
    macaw.add(mBody, mTail, mesh(new THREE.IcosahedronGeometry(0.06, 0), mat('#e2453c'), 0.17, 0.03, 0), mesh(new THREE.ConeGeometry(0.025, 0.06, 4), mat('#fffaf1'), 0.23, 0.02, 0));
    macaw.children.at(-1).rotation.z = -Math.PI / 2 - 0.4;
    const mWings = [1, -1].map(s => {
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.02, s * 0.05);
      const feathers = [['#e2453c', 0.07], ['#f5c518', 0.15], ['#3a7be0', 0.24]].map(([c, z]) => box(0.12, 0.012, 0.09, c, -0.01, 0, s * z));
      pivot.add(...feathers);
      macaw.add(pivot);
      return {pivot, s};
    });
    kit.group.add(macaw);

    // ---------- palms: a row behind the beach leaning to the sea, more over the board ----------
    const palms = [];
    const addPalm = (x, y, lean, phi, H) => palms.push({x, y, lean, phi, H, ph: rng() * TAU, fronds: 7});
    for (const c of sea) for (let t = CR + 0.5; t < c.edge.len - CR - 0.3; t += between(1.0, 1.7)) {
      const p = coast.shore(c, t, c.beach + between(0.3, 0.55));
      if (!isFree(p.x, p.y, 0.25)) continue;
      reserve(p.x, p.y, 0.3);
      addPalm(p.x, p.y, between(0.35, 0.75), p.seaward + between(-0.4, 0.4), between(1.5, 2.1));
    }
    for (const p of kit.scatter(42, {min: 1.3, spacing: 1.15})) addPalm(p.x, p.y, between(0.08, 0.4), rng() * TAU, between(1.2, 1.9));
    const trunks = [], nuts = [];
    for (const p of palms) {
      const pt = u => ({x: p.x + Math.cos(p.phi) * p.lean * u * u, y: p.y + Math.sin(p.phi) * p.lean * u * u, h: p.H * u});
      for (let i = 0; i < 5; i++) {
        const a = pt(i / 5), b = pt((i + 1) / 5), horiz = Math.hypot(b.x - a.x, b.y - a.y), len = Math.hypot(horiz, b.h - a.h), k = 1 - i * 0.07;
        trunks.push({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, h: (a.h + b.h) / 2, rot: p.phi, rz: -Math.atan2(horiz, b.h - a.h), scale: [k, len, k], color: i % 2 ? '#9b7048' : '#86603e'});
      }
      p.top = pt(1);
      p.base = [...Array(p.fronds)].map((_, k) => matrix({rot: p.phi + k * TAU / p.fronds + between(-0.2, 0.2), rz: -between(0.15, 0.6), scale: [between(0.7, 0.95), 1, between(0.75, 0.95)]}));
      p.colors = p.base.map(() => pick(GREENS));
      for (let k = 0; k < 3; k++) nuts.push({x: p.top.x + Math.cos(k * 2.1) * 0.06, y: p.top.y + Math.sin(k * 2.1) * 0.06, h: p.top.h - 0.06});
    }
    kit.instanced(new THREE.CylinderGeometry(0.055, 0.07, 1, 6), mat('#ffffff'), trunks);
    kit.instanced(new THREE.IcosahedronGeometry(0.045, 0), mat('#6b4a2a'), nuts);
    const leaf = new THREE.BufferGeometry();
    leaf.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.45, 0.04, 0.13, 0.45, 0.07, 0, 0.45, 0.04, -0.13, 1, -0.14, 0], 3));
    leaf.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]);
    leaf.computeVertexNormals();
    const fronds = kit.instanced(leaf, double('#ffffff'), palms.flatMap(p => p.colors.map(color => ({color}))), {live: true});

    // ---------- undergrowth ----------
    const bushes = kit.scatter(80, {min: 1.1, spacing: 0.55});
    const bushItems = bushes.map(p => ({x: p.x, y: p.y, h: 0.1, rot: rng() * TAU, scale: [between(0.7, 1.4), between(0.6, 1), between(0.7, 1.3)]}));
    for (const it of bushItems) it.color = pick(GREENS);
    kit.instanced(new THREE.IcosahedronGeometry(0.2, 0), mat('#ffffff'), bushItems);
    const flowers = [...bushes.filter(() => rng() < 0.5).map(p => ({x: p.x + between(-0.08, 0.08), y: p.y + between(-0.08, 0.08), h: 0.24})), ...kit.scatter(110, {spacing: 0.3}).map(p => ({...p, h: 0.05}))];
    noCast(kit.instanced(new THREE.IcosahedronGeometry(0.035, 0), mat('#ffffff'), flowers.map(p => ({x: p.x, y: p.y, h: p.h, color: pick(['#ee3f7a', '#e2453c', '#f5c518', '#ff8fc0', '#f0862a'])}))));
    const tufts = kit.scatter(420, {spacing: 0.25});
    const tuftItems = tufts.map(p => ({x: p.x, y: p.y, h: 0.06, rot: rng() * TAU, scale: between(0.7, 1.4)}));
    for (const it of tuftItems) it.color = pick(GREENS);
    noCast(kit.instanced(new THREE.ConeGeometry(0.045, 0.14, 4), mat('#ffffff'), tuftItems));

    // ---------- animation ----------
    let now = 0, cheer = 0;
    function burst() {
      confetti.forEach((p, i) => {
        p.life = between(3.5, 5);
        p.x = between(-SW / 2, SW / 2); p.y = 1.5; p.z = -0.4;
        p.vx = between(-1.2, 1.2); p.vy = between(2, 4.2); p.vz = between(-2.4, -0.4);
        p.rx = rng() * TAU; p.ry = rng() * TAU; p.spin = between(4, 9) * (i % 2 ? 1 : -1);
      });
    }
    return {
      update(dt, t) {
        now = t;
        coast?.ripple(t);
        for (const wtr of waters) {
          const a = wtr.geo.attributes.position, arr = a.array;
          for (let i = 0; i < a.count; i++) { const x = wtr.base[i * 3], z = wtr.base[i * 3 + 2]; arr[i * 3 + 1] = 0.014 * wtr.w[i] * Math.sin(t * 1.7 + x * 3.1 + z * 2.3); }
          a.needsUpdate = true;
        }
        crests.forEach((cr, i) => {
          const u = (t * 0.12 + cr.ph) % 1, inset = 0.2 + u * (cr.c.depth - 0.25), e = cr.c.edge, p = e.at(cr.t);
          const grow = Math.sin(u * Math.PI);
          crestMesh.setMatrixAt(i, matrix({x: p.x + e.nx * inset, y: p.y + e.ny * inset, h: 0.05, rot: Math.atan2(-e.nx, e.ny), scale: [cr.len * (1 - u * 0.5), 1 + grow, grow + 0.05]}, tmp));
        });
        crestMesh.instanceMatrix.needsUpdate = true;
        foam.forEach((f, i) => {
          const p = coast.shore(f.c, f.t, -0.05 + 0.08 * Math.sin(t * 1.3 + f.t * 0.6));
          foamMesh.setMatrixAt(i, matrix({x: p.x, y: p.y, h: 0.04, rot: f.ph, scale: [1 + 0.4 * Math.sin(t * 2 + f.ph), 0.3, 1]}, tmp));
        });
        foamMesh.instanceMatrix.needsUpdate = true;

        let fi = 0;
        for (const p of palms) {
          matrix({x: p.top.x, y: p.top.y, h: p.top.h, rx: 0.03 * Math.sin(t * 0.9 + p.ph), rz: -0.05 - 0.05 * Math.sin(t * 1.3 + p.ph)}, crown);
          for (const b of p.base) fronds.setMatrixAt(fi++, tmp.multiplyMatrices(crown, b));
        }
        fronds.instanceMatrix.needsUpdate = true;

        flamingos.forEach((f, i) => {
          let x, y, h = 0, yaw, over = f.oneLeg ? {l2: ONE_LEG, w1: FOLD[0], w2: FOLD[1]} : {w1: FOLD[0], w2: FOLD[1]};
          const u = f.fly ? (t - f.fly.start) / f.fly.dur : -1;
          if (u >= 0 && u < 1) {
            const pathAt = v => {
              const ang = v * TAU, grow = 1 + 1.6 * Math.sin(Math.PI * v), rx = f.hx - f.lg.x, ry = f.hy - f.lg.y;
              return {x: f.lg.x + (rx * Math.cos(ang) - ry * Math.sin(ang)) * grow, y: f.lg.y + (rx * Math.sin(ang) + ry * Math.cos(ang)) * grow, h: 2.6 * Math.sin(Math.PI * v) ** 0.7};
            };
            const a = pathAt(u), b = pathAt(Math.min(1, u + 0.01));
            ({x, y, h} = a);
            yaw = Math.atan2(b.y - a.y, b.x - a.x);
            const flap = 0.3 + 0.7 * Math.sin(t * 15 + i);
            over = {...FLY, w1: wingAt(flap, 1), w2: wingAt(flap, -1)};
          } else {
            if (u >= 1) f.fly = null;
            x = f.hx + 0.15 * Math.sin(t * 0.13 + f.ph);
            y = f.hy + 0.15 * Math.cos(t * 0.11 + f.ph);
            yaw = Math.atan2(-0.15 * 0.11 * Math.sin(t * 0.11 + f.ph), 0.15 * 0.13 * Math.cos(t * 0.13 + f.ph));
            h = 0.01 * Math.sin(t * 2 + f.ph);
          }
          flRig.pose(i, matrix({x, y, h, rot: yaw, scale: 0.75}, crown), over);
        });
        flRig.done();

        if (crowdBody) {
          const jump = cheer > t;
          crowd.forEach((p, i) => {
            const bounce = jump ? 0.08 * Math.abs(Math.sin(t * 9 + p.ph)) : 0.018 * (0.5 + 0.5 * Math.sin(t * 5.5 + p.ph));
            const sway = 0.14 * Math.sin(t * 3.2 + p.ph);
            crowdBody.setMatrixAt(i, matrix({x: p.x, y: -p.z, h: p.base + 0.08 + bounce, rz: sway}, tmp));
            crowdHead.setMatrixAt(i, matrix({x: p.x - Math.sin(sway) * 0.12, y: -p.z, h: p.base + 0.08 + bounce + Math.cos(sway) * 0.12}, tmp));
          });
          crowdBody.instanceMatrix.needsUpdate = true;
          crowdHead.instanceMatrix.needsUpdate = true;
          let live = false;
          confetti.forEach((p, i) => {
            if (p.life <= 0) return;
            live = true;
            p.life -= dt;
            if (p.y > 0.02) {
              p.vy = Math.max(p.vy - 4.5 * dt, -0.6);
              p.vx *= 1 - dt * 0.9; p.vz *= 1 - dt * 0.9;
              p.x += (p.vx + Math.sin(t * 3 + i) * 0.3) * dt; p.y += p.vy * dt; p.z += p.vz * dt;
              p.rx += p.spin * dt; p.ry += p.spin * 0.6 * dt;
            } else { p.y = 0.02; p.rx = -Math.PI / 2; }
            confettiMesh.setMatrixAt(i, matrix({x: p.x, y: -p.z, h: p.y, rx: p.rx, rot: p.ry, scale: p.life > 0 ? 1 : 0}, tmp));
          });
          if (live) confettiMesh.instanceMatrix.needsUpdate = true;
        }
        for (const f of flags) {
          const a = f.geo.attributes.position;
          for (let i = 0; i < a.count; i++) { const x = f.base[i * 3]; a.setZ(i, Math.sin(t * 7 + x * 12 + f.ph) * 0.05 * x / 0.42); }
          a.needsUpdate = true;
        }
        for (const k of kites) {
          const a = k.dir + 0.4 * Math.sin(t * 0.3 + k.ph), r = 1.6 + 0.2 * Math.sin(t * 0.7 + k.ph);
          const x = k.x + Math.cos(a) * r, y = k.y + Math.sin(a) * r, h = k.h + 2.0 + 0.3 * Math.sin(t * 1.1 + k.ph);
          k.k.position.set(x, h, -y);
          k.k.rotation.set(0.3 * Math.sin(t * 2 + k.ph), a + Math.PI / 2, 0.2 * Math.sin(t * 1.7 + k.ph));
          const pos = k.line.geometry.attributes.position;
          pos.setXYZ(0, k.x, k.h, -k.y); pos.setXYZ(1, x, h - 0.2, -y);
          pos.needsUpdate = true;
        }
        const cyc = t % 5, hop = cyc < 0.35 ? Math.sin(cyc / 0.35 * Math.PI) : 0;
        toucan.position.y = 1.02 + hop * 0.12;
        toucan.rotation.y = Math.floor(t / 5) % 2 ? Math.PI * 0.85 : 0;
        tHead.rotation.y = 0.6 * Math.sin(t * 0.7) + (Math.sin(t * 2.9) > 0.92 ? 0.5 : 0);
        tHead.rotation.z = 0.12 * Math.sin(t * 1.3);
        const ma = t * 0.22, cx = kit.center.x, cy = kit.center.y, ax = (G.maxX - G.minX) * 0.3, ay = (G.maxY - G.minY) * 0.25;
        const mxp = cx + ax * Math.sin(ma), myp = cy + ay * Math.sin(2 * ma);
        macaw.position.set(mxp, 3.4 + 0.25 * Math.sin(t * 1.3), -myp);
        macaw.rotation.y = Math.atan2(2 * ay * Math.cos(2 * ma), ax * Math.cos(ma));
        macaw.rotation.x = -0.25 * Math.sin(ma);
        for (const w of mWings) w.pivot.rotation.x = -w.s * 0.7 * Math.sin(t * 9);
      },
      onEvent(e) {
        if (e.type === 'spinout') flamingos.forEach((f, i) => { if (!f.fly) f.fly = {start: now + (i * 0.37) % 1.2, dur: 7 + (i % 3)}; });
        if (e.type === 'cross') cheer = Math.max(cheer, now + 3);
        if (e.type === 'finish' || e.type === 'over') { cheer = now + 6; if (confettiMesh) burst(); }
      },
    };
  },
};

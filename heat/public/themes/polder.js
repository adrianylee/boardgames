// Polder Park: striped tulip fields on a grid, a canal with boats under two road bridges, a row of gabled canal
// houses, three windmills whose sails turn, a dyke with sheep and cyclists, a beach with dunes, huts and a
// lighthouse along the sea edge, and a cheese stall with a giant clog at the Klomp corner.
const TULIPS = ['#e2453c', '#f2c230', '#ee6fab', '#fbf7ee'];
const GABLES = ['#9c3f2c', '#5b3a2e', '#2f4a5a', '#e9e1cf', '#7a2e2a', '#3f5b46', '#b8673e'];
const GREENS = ['#6fb84f', '#5ea84a', '#82c65e', '#7cbf5a'];
const SAND = '#efdcaa';

export default {
  id: 'polder',
  palette: {
    sky: ['#a6d6f2', '#d9eef3', '#f4f0dc'],
    fog: '#e3eee9',
    grass: '#7cc35a', soil: '#9a6b45', base: '#6e5644',
    verge: '#e6dcae',
    asphalt: '#5d5b59', line: '#ffffff',
    kerb: ['#f07a1e', '#fffaf1'],
    accent: '#f07a1e',
  },

  build(kit) {
    const {THREE, rng, mat, ground, track, between, pick, mesh, box, cyl, ico, prism, toward} = kit;
    const L = track.length;
    function sheep() {
      const g = new THREE.Group();
      const body = ico(0.11, mat('#f6f1e4'), 0, 0.14, 0);
      body.scale.set(1, 0.8, 1.3);
      const head = box(0.06, 0.07, 0.08, mat('#2e2a24'), 0, 0.17, 0.15);
      g.add(body, head, box(0.1, 0.08, 0.025, mat('#2e2a24'), 0, 0.04, 0.07), box(0.1, 0.08, 0.025, mat('#2e2a24'), 0, 0.04, -0.07));
      return {g, head};
    }
    const flock = [];
    function addSheep(x, y, h = 0) {
      const s = sheep(), rot = rng() * 6.28;
      kit.place(s.g, x, y, {h, rot});
      flock.push({...s, x, y, h, rot, phase: rng() * 6});
    }

    // ---------- the coast along the east edge: sea, beach, dunes, huts, lighthouse, and the dyke ----------
    const X0 = ground.maxX, yLo = ground.minY + 1.8, yHi = ground.maxY - 1.8, coastLen = yHi - yLo, yMid = (yLo + yHi) / 2;
    const dykeX = X0 - 2.6;
    const east = kit.edges.right;
    let coast = coastLen > 6;
    for (let y = yLo; coast && y <= yHi; y += 0.5) if (kit.openDepth(east, y - ground.minY, 3.4) < 3.4) coast = false;
    const waves = [], huts = [];
    let beam = null, path = null;
    if (coast) {
      for (let y = yLo; y <= yHi; y += 0.8) kit.reserve(X0 - 1.7, y, 1.75);
      kit.coast({
        seas: [{edge: east, depth: 1.02, beach: 1.09, from: yLo - ground.minY, to: yHi - ground.minY}],
        water: {shallow: '#4aa3d4', h: 0.014},
        bands: [{extra: s => s.beach, h: 0.012, color: SAND}],
      });
      for (let i = 0; i < 3; i++) {
        const m = new THREE.MeshStandardMaterial({color: '#ffffff', roughness: 0.8, metalness: 0, transparent: true, opacity: 0.8});
        waves.push(kit.place(kit.noCast(box(0.05, 0.012, coastLen * 0.96, m)), X0 - 0.5, yMid, {h: 0.016}));
      }
      const dunes = [], marram = [];
      for (let i = 0; i < 12; i++) {
        const y = yLo + 0.4 + rng() * (coastLen - 2.2), x = X0 - 1.7 + between(-0.2, 0.2);
        dunes.push({x, y, h: 0.02, rot: rng() * 6, scale: [between(0.8, 1.3), between(0.25, 0.4), between(1.2, 2)]});
        for (let k = 0; k < 6; k++) marram.push({x: x + between(-0.25, 0.25), y: y + between(-0.4, 0.4), h: 0.1, rot: rng() * 6, scale: between(0.7, 1.3), color: pick(['#a9b86a', '#9aae5e', '#c2c47e'])});
      }
      kit.instanced(new THREE.IcosahedronGeometry(0.35, 0), mat('#ead6a0'), dunes);
      kit.noCast(kit.instanced(new THREE.ConeGeometry(0.03, 0.16, 4), mat('#ffffff'), marram));
      ['#e2453c', '#3a7be0', '#f2c230', '#43a84a', '#fbf7ee'].forEach((color, i) => {
        const y = yLo + 0.6 + (i + 0.5) * (coastLen - 2.8) / 5, hut = new THREE.Group();
        hut.add(box(0.26, 0.24, 0.24, mat(color), 0, 0.12, 0), prism(0.3, 0.12, 0.28, mat('#fbf7ee'), 0, 0.24, 0), box(0.08, 0.15, 0.01, mat('#2e2a24'), 0, 0.08, 0.125));
        hut.children[1].rotation.y = Math.PI / 2;
        huts.push(kit.place(hut, X0 - 1.15, y, {rot: Math.PI / 2}));
      });

      const lh = new THREE.Group();
      lh.add(cyl(0.5, 0.55, 0.2, mat('#8d8a82'), 0, 0.1, 0, 10));
      for (let i = 0; i < 6; i++) lh.add(cyl(0.36 - (i + 1) * 0.025, 0.36 - i * 0.025, 0.4, mat(i % 2 ? '#fbf7ee' : '#d8463a'), 0, 0.4 + i * 0.4, 0, 10));
      lh.add(cyl(0.34, 0.34, 0.05, mat('#2e2a24'), 0, 2.62, 0, 10), cyl(0.15, 0.15, 0.3, mat('#ffe08a', {emissive: '#ffcc55'}), 0, 2.8, 0, 10));
      lh.add(mesh(new THREE.ConeGeometry(0.22, 0.26, 10), mat('#d8463a'), 0, 3.08, 0));
      beam = new THREE.Group();
      beam.position.y = 2.8;
      beam.userData.noShadow = true;
      const beamMat = new THREE.MeshBasicMaterial({color: '#fff2b0', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide});
      for (const s of [-1, 1]) {
        const cone = mesh(new THREE.ConeGeometry(0.32, 2.6, 10, 1, true), beamMat, s * 1.4, 0, 0);
        cone.rotation.z = s * Math.PI / 2;
        beam.add(cone);
      }
      lh.add(beam);
      kit.place(lh, X0 - 1.3, yHi - 0.2);

      const sec = new THREE.Shape();
      sec.moveTo(-0.62, 0); sec.lineTo(0.62, 0); sec.lineTo(0.22, 0.32); sec.lineTo(-0.22, 0.32); sec.lineTo(-0.62, 0);
      const dykeGeo = new THREE.ExtrudeGeometry(sec, {depth: coastLen, bevelEnabled: false});
      const dyke = mesh(dykeGeo, mat('#6cb04c'));
      dyke.receiveShadow = true;
      kit.place(dyke, dykeX, yHi);
      kit.place(kit.noCast(box(0.3, 0.012, coastLen, mat('#ddd2b6'))), dykeX, yMid, {h: 0.322});
      path = {ax: dykeX, ay: yLo + 0.3, bx: dykeX, by: yHi - 0.3, h: 0.33};
      for (let i = 0; i < 10; i++) {
        const y = yLo + 0.4 + rng() * (coastLen - 0.8), slope = pick([-1, 1, -2]);
        if (slope === -2) addSheep(dykeX - between(0.75, 1.1), y);
        else addSheep(dykeX + slope * 0.42, y, 0.15);
      }
    }

    // ---------- the canal, crossing the circuit near the Gracht corner ----------
    const a0 = track.at(0).angle, U = {x: Math.cos(a0), y: Math.sin(a0)}, V = {x: -Math.sin(a0), y: Math.cos(a0)};
    const gracht = track.corners.find(c => c.name === 'Gracht');
    let best = {d: L * 0.6, score: -1};
    for (let d = (gracht?.line ?? L * 0.6) - 4; d <= (gracht?.line ?? L * 0.6) + 4; d += 0.5) {
      if (track.corners.some(c => Math.abs(c.line - d) < 1.4)) continue;
      const score = Math.abs(Math.sin(track.at(d).angle - a0));
      if (score > best.score) best = {d, score};
    }
    const P0 = track.at(best.d);
    const at = (t, s) => ({x: P0.x + U.x * t + V.x * s, y: P0.y + U.y * t + V.y * s});
    const inBoard = (p, m) => p.x > ground.minX + m && p.x < (coast ? X0 - 3.3 : ground.maxX - m) && p.y > ground.minY + m && p.y < ground.maxY - m;
    let c0 = 0, c1 = 0;
    while (inBoard(at(c0 - 0.1, 0), 0.15)) c0 -= 0.1;
    while (inBoard(at(c1 + 0.1, 0), 0.15)) c1 += 0.1;
    const HALF_C = 0.3;
    const runs = [];
    for (let t = c0, run = null; t <= c1 + 1e-6; t += 0.1) {
      const p = at(t, 0);
      const free = kit.distToTrack(p.x, p.y) > kit.CLEAR + HALF_C && !kit.reserved(p.x, p.y, HALF_C);
      if (free && !run) runs.push(run = {t0: t, t1: t});
      if (free) run.t1 = t; else run = null;
    }
    const canalMid = at((c0 + c1) / 2, 0);
    kit.place(kit.noCast(box(c1 - c0, 0.01, HALF_C * 2, mat('#4f9fd0'))), canalMid.x, canalMid.y, {h: 0.003, rot: a0});
    const quays = [];
    for (const r of runs) {
      const m = at((r.t0 + r.t1) / 2, 0);
      for (const s of [-1, 1]) quays.push({x: m.x + V.x * s * (HALF_C + 0.03), y: m.y + V.y * s * (HALF_C + 0.03), h: 0.025, rot: a0, scale: [r.t1 - r.t0, 1, 1]});
      for (let t = r.t0; t <= r.t1; t += 0.5) { const p = at(t, 0); kit.reserve(p.x, p.y, 0.4); }
    }
    kit.instanced(new THREE.BoxGeometry(1, 0.05, 0.06), mat('#a5543d'), quays);
    for (let i = 0; i <= runs.length; i++) {
      const ta = i ? runs[i - 1].t1 : c0, tb = i < runs.length ? runs[i].t0 : c1;
      if (tb - ta < 0.5) continue;
      const p = at((ta + tb) / 2, 0);
      if (kit.distToTrack(p.x, p.y) > 0.6) continue;
      const d = kit.closestD(p.x, p.y);
      for (const lat of [-1.0, 1.0]) {
        const q = kit.alongTrack(d, lat);
        for (const h of [0.08, 0.17]) kit.place(box(0.95, 0.035, 0.04, mat('#fbf7ee')), q.x, q.y, {h, rot: q.angle});
        for (const along of [-0.45, 0, 0.45]) { const e = kit.alongTrack(d + along, lat); kit.place(box(0.05, 0.2, 0.05, mat('#fbf7ee')), e.x, e.y, {h: 0.1, rot: e.angle}); }
      }
    }
    const main = runs.reduce((a, r) => (!a || r.t1 - r.t0 > a.t1 - a.t0 ? r : a), null);

    // ---------- gabled canal houses along the main run, facing the water ----------
    const gableShape = (w, h, kind) => {
      const s = new THREE.Shape();
      s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h);
      if (kind === 0) for (let k = 0; k < 3; k++) { s.lineTo(w / 2 - k * w / 6, h + (k + 1) * 0.1); s.lineTo(w / 2 - (k + 1) * w / 6, h + (k + 1) * 0.1); }
      if (kind === 0) for (let k = 2; k >= 0; k--) { s.lineTo(-w / 2 + (k + 1) * w / 6, h + (k + 1) * 0.1); s.lineTo(-w / 2 + k * w / 6, h + (k + 1) * 0.1); }
      if (kind === 1) { s.lineTo(w * 0.25, h + 0.1); s.lineTo(w * 0.25, h + 0.3); s.lineTo(0, h + 0.4); s.lineTo(-w * 0.25, h + 0.3); s.lineTo(-w * 0.25, h + 0.1); }
      if (kind === 2) s.lineTo(0, h + w * 0.6);
      s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0);
      return s;
    };
    const paneGeo = new THREE.BoxGeometry(0.07, 0.1, 0.02), frameGeo = new THREE.BoxGeometry(0.1, 0.14, 0.01);
    if (main) {
      for (const side of [1, -1]) {
        let placed = 0;
        for (let t = main.t0 + 0.4; t < main.t1 - 0.3;) {
          const w = between(0.42, 0.56), d = 0.55, h = between(0.75, 1.25), s = side * (HALF_C + 0.18 + d / 2), p = at(t + w / 2, s);
          if (!kit.isFree(p.x, p.y, 0.24) || !kit.isFree(at(t + w, s).x, at(t + w, s).y, 0.05)) { t += 0.2; continue; }
          kit.reserve(p.x, p.y, 0.3);
          const geo = new THREE.ExtrudeGeometry(gableShape(w, h, placed % 3), {depth: d, bevelEnabled: false});
          geo.translate(0, 0, -d / 2);
          const g = new THREE.Group();
          g.add(mesh(geo, mat(GABLES[(placed * 3 + (side > 0 ? 0 : 2)) % GABLES.length])));
          const panes = [], frames = [];
          for (let fy = 0.25; fy < h - 0.1; fy += 0.3) for (const fx of [-w * 0.22, w * 0.22]) {
            frames.push({x: fx, y: -(d / 2 + 0.006), h: fy});
            panes.push({x: fx, y: -(d / 2 + 0.01), h: fy});
          }
          frames.push({x: 0, y: -(d / 2 + 0.006), h: h + 0.05});
          panes.push({x: 0, y: -(d / 2 + 0.01), h: h + 0.05});
          kit.instanced(frameGeo, mat('#fbf7ee'), frames, g);
          kit.instanced(paneGeo, mat('#3d5566'), panes, g);
          g.add(box(0.12, 0.2, 0.02, mat('#2e2a24'), 0, 0.1, d / 2 + 0.01));
          kit.place(g, p.x, p.y, {rot: toward(p.x, p.y, p.x - V.x * side, p.y - V.y * side)});
          placed++;
          t += w + 0.02;
        }
        if (placed >= 4) break;
      }
    }

    // ---------- boats on the main run (one of them is a clog) ----------
    const clogShape = new THREE.Shape();
    clogShape.moveTo(-0.5, 0); clogShape.lineTo(0.3, 0); clogShape.quadraticCurveTo(0.55, 0, 0.55, 0.12); clogShape.quadraticCurveTo(0.5, 0.26, 0.2, 0.28);
    clogShape.lineTo(-0.05, 0.32); clogShape.lineTo(-0.5, 0.32); clogShape.lineTo(-0.5, 0);
    const clogGeo = new THREE.ExtrudeGeometry(clogShape, {depth: 0.34, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1, curveSegments: 4});
    clogGeo.translate(0, 0, -0.17);
    function clog(scale) {
      const g = new THREE.Group();
      const hole = cyl(0.13, 0.13, 0.02, mat('#5a3d2b'), -0.24, 0.365, 0, 10);
      hole.scale.set(1.5, 1, 1);
      g.add(mesh(clogGeo, mat('#f2c230')), hole);
      g.add(ico(0.05, mat('#e2453c'), 0.12, 0.2, 0.22), box(0.015, 0.1, 0.015, mat('#43a84a'), 0.12, 0.12, 0.22));
      g.scale.setScalar(scale);
      return g;
    }
    const boats = [];
    if (main && main.t1 - main.t0 > 2) {
      const sloep = new THREE.Group();
      sloep.add(box(0.48, 0.09, 0.18, mat('#2f6fb0'), 0, 0.045, 0), box(0.16, 0.09, 0.12, mat('#fbf7ee'), -0.06, 0.13, 0), box(0.12, 0.02, 0.19, mat('#fbf7ee'), 0.2, 0.09, 0));
      sloep.add(box(0.005, 0.1, 0.005, mat('#2e2a24'), -0.22, 0.17, 0), box(0.06, 0.04, 0.005, mat('#f07a1e'), -0.19, 0.2, 0));
      const house = new THREE.Group();
      house.add(box(0.86, 0.08, 0.24, mat('#3f6b3a'), 0, 0.04, 0), box(0.64, 0.18, 0.2, mat('#e9e1cf'), 0, 0.17, 0), box(0.7, 0.03, 0.24, mat('#8e2f25'), 0, 0.275, 0));
      for (let k = 0; k < 4; k++) house.add(kit.noCast(box(0.08, 0.06, 0.21, mat('#3d5566'), -0.24 + k * 0.16, 0.19, 0)));
      const clogBoat = clog(0.42);
      const rider = sheep();
      rider.g.scale.setScalar(0.9);
      rider.g.position.set(-0.08, 0.06, 0);
      rider.g.rotation.y = Math.PI / 2;
      clogBoat.add(rider.g);
      const fleet = [sloep, house, clogBoat];
      const len = main.t1 - main.t0 - 1;
      fleet.forEach((b, i) => {
        if (i && len < 4) return;
        kit.place(b, 0, 0);
        boats.push({b, lane: (i % 2 ? 1 : -1) * 0.13, v: between(0.18, 0.32), off: rng() * 2 * len, len, t0: main.t0 + 0.5, rot: a0});
      });
    }

    // ---------- windmills ----------
    const mills = [];
    function windmill(body) {
      const g = new THREE.Group();
      g.add(cyl(0.62, 0.68, 0.32, mat('#a5543d'), 0, 0.16, 0, 8));
      g.add(cyl(0.36, 0.56, 1.75, mat(body), 0, 1.195, 0, 8));
      g.add(cyl(0.86, 0.86, 0.04, mat('#7a5a3c'), 0, 0.62, 0, 8));
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; g.add(box(0.03, 0.18, 0.03, mat('#7a5a3c'), Math.cos(a) * 0.82, 0.72, Math.sin(a) * 0.82)); }
      g.add(cyl(0.26, 0.4, 0.34, mat('#3b3430'), 0, 2.24, 0, 8));
      g.add(box(0.16, 0.24, 0.04, mat('#fbf7ee'), 0, 0.44, 0.66), box(0.12, 0.12, 0.04, mat('#fbf7ee'), 0, 1.4, 0.48));
      const rotor = new THREE.Group();
      rotor.position.set(0, 2.25, 0.5);
      const hub = cyl(0.07, 0.07, 0.18, mat('#3b3430'), 0, 0, -0.05, 8);
      hub.rotation.x = Math.PI / 2;
      rotor.add(hub);
      for (let k = 0; k < 4; k++) {
        const arm = new THREE.Group();
        arm.rotation.z = k * Math.PI / 2;
        arm.add(box(0.05, 1.5, 0.04, mat('#8e2f25'), 0, 0.78, 0), box(0.24, 1.12, 0.015, mat('#f4ede0'), 0.14, 0.9, -0.012));
        for (let j = 0; j < 4; j++) arm.add(box(0.26, 0.02, 0.02, mat('#8e2f25'), 0.14, 0.42 + j * 0.3, 0));
        rotor.add(arm);
      }
      g.add(rotor);
      return {g, rotor, phase: rng() * 6, v: between(0.7, 1.0)};
    }
    const wind = between(-0.35, 0.35);
    const millSpots = [kit.byCorner('Molen', 0.95)];
    for (const where of ['inside', 'outside']) {
      const s = kit.freeSpot(1.2, {where});
      if (s.r < 0.9) continue;
      kit.reserve(s.x, s.y, 0.95);
      millSpots.push(s);
    }
    millSpots.forEach((s, i) => {
      const m = windmill(['#4d5b4f', '#5b4a3e', '#6f7f6c'][i % 3]);
      kit.place(m.g, s.x, s.y, {rot: wind + between(-0.15, 0.15)});
      mills.push(m);
    });

    // ---------- the cheese stall and the giant clog ----------
    const stallAt = kit.byCorner('Klomp', 0.95);
    const stall = new THREE.Group();
    stall.add(box(0.8, 0.3, 0.32, mat('#8a5a36'), -0.25, 0.15, 0));
    for (const x of [-0.62, 0.12]) stall.add(box(0.04, 0.75, 0.04, mat('#8a5a36'), x, 0.375, -0.14));
    for (let k = 0; k < 4; k++) {
      const strip = box(0.2, 0.02, 0.5, mat(k % 2 ? '#fffaf1' : '#f07a1e'), -0.55 + k * 0.2, 0.72, 0.02);
      strip.rotation.x = 0.3;
      stall.add(strip);
    }
    for (let k = 0; k < 7; k++) {
      const x = -0.55 + (k % 4) * 0.18, y = 0.33 + Math.floor(k / 4) * 0.065;
      stall.add(cyl(0.08, 0.08, 0.06, mat('#f2c230'), x + (k > 3 ? 0.09 : 0), y, 0, 10));
    }
    stall.add(ico(0.07, mat('#d8463a'), 0.02, 0.37, 0.05));
    const kaas = kit.label('KAAS', {size: 0.16, color: '#2e2a24', bg: '#f2c230'});
    kaas.position.set(-0.25, 0.22, 0.17);
    stall.add(kaas);
    stall.add(box(0.02, 0.9, 0.02, mat('#9a9aa2'), 0.25, 0.45, -0.1));
    ['#ae1c28', '#fbf7ee', '#21468b'].forEach((c, k) => stall.add(box(0.24, 0.05, 0.01, mat(c), 0.38, 0.86 - k * 0.05, -0.1)));
    const bigClog = clog(1.2);
    bigClog.position.set(0.85, 0, 0.35);
    bigClog.rotation.y = 0.6;
    stall.add(bigClog);
    kit.place(stall, stallAt.x, stallAt.y, {rot: toward(stallAt.x, stallAt.y, track.at(kit.closestD(stallAt.x, stallAt.y)).x, track.at(kit.closestD(stallAt.x, stallAt.y)).y)});

    // ---------- tulip fields on the polder grid (rows run along the canal) ----------
    const corners = [[ground.minX, ground.minY], [ground.maxX, ground.minY], [ground.minX, ground.maxY], [ground.maxX, ground.maxY]]
      .map(([x, y]) => ({t: (x - P0.x) * U.x + (y - P0.y) * U.y, s: (x - P0.x) * V.x + (y - P0.y) * V.y}));
    const tMin = Math.min(...corners.map(c => c.t)), tMax = Math.max(...corners.map(c => c.t));
    const sMin = Math.min(...corners.map(c => c.s)), sMax = Math.max(...corners.map(c => c.s));
    const W = 3.4, D = 2.4, GAP = 0.18, START = 0.62;
    const bands = [];
    for (let s = START; s < sMax; s += D) bands.push([s, s + D - GAP]);
    for (let s = -START; s > sMin; s -= D) bands.push([s - D + GAP, s]);
    function fits(t0, t1, s0, s1) {
      for (let i = 0; i <= 6; i++) for (let j = 0; j <= 3; j++) {
        const p = at(t0 + (t1 - t0) * i / 6, s0 + (s1 - s0) * j / 3);
        if (!kit.isFree(p.x, p.y, 0.08)) return false;
      }
      return true;
    }
    const fields = [];
    for (const [s0, s1] of bands) for (let t = c0 + 0.2; t < tMax; t += W) {
      const t1 = t + W - GAP, m = (t + t1) / 2;
      if (fits(t, t1, s0, s1)) fields.push({t0: t, t1, s0, s1});
      else for (const [a, b] of [[t, m - GAP / 2], [m + GAP / 2, t1]]) if (fits(a, b, s0, s1)) fields.push({t0: a, t1: b, s0, s1});
    }
    for (const [s0, s1] of bands) for (let t = c0 + 0.2 - W; t > tMin - W; t -= W) {
      const t1 = t + W - GAP, m = (t + t1) / 2;
      if (fits(t, t1, s0, s1)) fields.push({t0: t, t1, s0, s1});
      else for (const [a, b] of [[t, m - GAP / 2], [m + GAP / 2, t1]]) if (fits(a, b, s0, s1)) fields.push({t0: a, t1: b, s0, s1});
    }
    const soil = [], meadow = [], stems = [], blooms = [];
    let pastures = 0;
    for (const f of fields) {
      const mid = at((f.t0 + f.t1) / 2, (f.s0 + f.s1) / 2), tl = f.t1 - f.t0, sl = f.s1 - f.s0;
      kit.reserve(mid.x, mid.y, Math.min(tl, sl) / 2);
      if (rng() < 0.16) {
        meadow.push({x: mid.x, y: mid.y, h: 0.006, rot: a0, scale: [tl, 1, sl]});
        if (pastures++ < 3) for (let k = 0; k < 3; k++) { const p = at(between(f.t0 + 0.3, f.t1 - 0.3), between(f.s0 + 0.3, f.s1 - 0.3)); addSheep(p.x, p.y); }
        continue;
      }
      soil.push({x: mid.x, y: mid.y, h: 0.006, rot: a0, scale: [tl, 1, sl]});
      const colors = [...TULIPS].sort(() => rng() - 0.5), band = 2 + Math.floor(rng() * 3);
      const n = Math.floor((sl - 0.08) / 0.2);
      for (let k = 0; k < n; k++) {
        const p = at((f.t0 + f.t1) / 2, f.s0 + 0.14 + k * 0.2);
        stems.push({x: p.x, y: p.y, h: 0.035, rot: a0, scale: [tl - 0.12, 1, 1]});
        blooms.push({x: p.x, y: p.y, h: 0.082, rot: a0, scale: [tl - 0.16, 1, 1], color: colors[Math.floor(k / band) % colors.length]});
      }
    }
    kit.noCast(kit.instanced(new THREE.BoxGeometry(1, 0.012, 1), mat('#8a6142'), soil));
    kit.noCast(kit.instanced(new THREE.BoxGeometry(1, 0.012, 1), mat('#93d06a'), meadow));
    kit.instanced(new THREE.BoxGeometry(1, 0.06, 0.12), mat('#4f9a3f'), stems);
    kit.instanced(new THREE.BoxGeometry(1, 0.045, 0.11), mat('#ffffff'), blooms);

    // ---------- poplars along the canal and the dyke, tufts everywhere ----------
    const poplars = [];
    for (let t = c0 + 0.3; t < c1; t += 0.85) {
      const p = at(t, -(HALF_C + 0.32));
      if (kit.isFree(p.x, p.y, 0.05)) poplars.push({...p, s: between(0.85, 1.15)});
    }
    if (coast) for (let y = yLo + 0.4; y < yHi - 0.4; y += 1.1) if (kit.isFree(dykeX - 0.85, y, 0.05)) poplars.push({x: dykeX - 0.85, y, s: between(0.85, 1.15)});
    for (const p of poplars) kit.reserve(p.x, p.y, 0.2);
    kit.instanced(new THREE.CylinderGeometry(0.025, 0.035, 0.3, 5), mat('#6b4a36'), poplars.map(p => ({x: p.x, y: p.y, h: 0.15 * p.s, scale: p.s})));
    kit.instanced(new THREE.ConeGeometry(0.15, 1.1, 6), mat('#ffffff'), poplars.map(p => ({x: p.x, y: p.y, h: 0.8 * p.s, rot: rng() * 6, scale: p.s, color: pick(['#4f8f3e', '#5e9e45', '#468a3c'])})));
    const shrubs = kit.scatter(40, {min: 1.3, spacing: 0.8});
    kit.instanced(new THREE.IcosahedronGeometry(0.28, 0), mat('#ffffff'), shrubs.map(p => ({...p, h: 0.28, rot: rng() * 6, scale: between(0.7, 1.2), color: pick(GREENS)})));
    const tufts = kit.scatter(420, {spacing: 0.26});
    kit.noCast(kit.instanced(new THREE.ConeGeometry(0.04, 0.12, 4), mat('#ffffff'), tufts.map(p => ({...p, h: 0.05, rot: rng() * 6, scale: between(0.6, 1.3), color: pick(GREENS)}))));

    // ---------- cyclists on the dyke path (or the canal towpath when there is no coast) ----------
    if (!path && main) { const a = at(main.t0 + 0.3, -(HALF_C + 0.14)), b = at(main.t1 - 0.3, -(HALF_C + 0.14)); path = {ax: a.x, ay: a.y, bx: b.x, by: b.y, h: 0.03}; }
    const riders = [];
    if (path) {
      const pathLen = Math.hypot(path.bx - path.ax, path.by - path.ay);
      ['#e2453c', '#3a7be0', '#f07a1e', '#43a84a'].forEach((color, i) => {
        const g = new THREE.Group();
        const wheelGeo = new THREE.TorusGeometry(0.06, 0.012, 4, 10);
        for (const z of [-0.09, 0.09]) { const w = mesh(wheelGeo, mat('#2e2a24'), 0, 0.06, z); w.rotation.y = Math.PI / 2; g.add(w); }
        g.add(box(0.015, 0.015, 0.18, mat('#9a9aa2'), 0, 0.1, 0), box(0.015, 0.08, 0.015, mat('#9a9aa2'), 0, 0.14, -0.04));
        const torso = box(0.07, 0.11, 0.05, mat(color), 0, 0.22, -0.01);
        torso.rotation.x = 0.25;
        g.add(torso, ico(0.035, mat('#f2c9a0'), 0, 0.3, 0.02));
        const legs = [1, -1].map(s => {
          const leg = new THREE.Group();
          leg.position.set(s * 0.025, 0.17, -0.03);
          leg.add(box(0.025, 0.11, 0.025, mat('#2f4a5a'), 0, -0.05, 0));
          g.add(leg);
          return leg;
        });
        kit.place(g, path.ax, path.ay, {h: path.h});
        riders.push({g, legs, off: i / 4 * 2 * pathLen + rng(), v: between(0.22, 0.32), len: pathLen, lane: i % 2 ? 0.07 : -0.07});
      });
    }

    let now = 0, startle = -99, boostUntil = -99;
    const pingpong = (p, len) => { const q = ((p % (2 * len)) + 2 * len) % (2 * len); return q < len ? {k: q, dir: 1} : {k: 2 * len - q, dir: -1}; };
    return {
      update(dt, time) {
        now = time;
        const boost = boostUntil > time ? 3 : 1;
        for (const m of mills) m.rotor.rotation.z -= dt * m.v * boost;
        if (beam) beam.rotation.y = time * 0.9;
        waves.forEach((w, i) => {
          const k = (time * 0.18 + i / 3) % 1;
          w.position.x = X0 - 0.12 - k * 0.82;
          w.material.opacity = Math.sin(k * Math.PI) * 0.85;
        });
        for (const b of boats) {
          const {k, dir} = pingpong(time * b.v + b.off, b.len);
          const p = at(b.t0 + k, b.lane * dir);
          b.rot += ((dir > 0 ? a0 : a0 + Math.PI) - b.rot) * Math.min(1, dt * 3);
          b.b.position.set(p.x, 0.012 + Math.sin(time * 2 + b.off) * 0.008, -p.y);
          b.b.rotation.y = b.rot;
        }
        for (const r of riders) {
          const {k, dir} = pingpong(time * r.v + r.off, r.len), f = k / r.len;
          const dx = (path.bx - path.ax) * dir, dy = (path.by - path.ay) * dir, n = Math.hypot(dx, dy);
          const x = path.ax + (path.bx - path.ax) * f - dy / n * r.lane, y = path.ay + (path.by - path.ay) * f + dx / n * r.lane;
          r.g.position.set(x, path.h, -y);
          r.g.rotation.y = toward(0, 0, dx, dy);
          const crank = time * 9 * r.v * boost;
          r.legs[0].rotation.x = Math.sin(crank) * 0.6;
          r.legs[1].rotation.x = -Math.sin(crank) * 0.6;
        }
        const k = time - startle;
        for (const s of flock) {
          if (k < 2.2) {
            const out = Math.sin(Math.min(1, k / 2.2) * Math.PI) * 0.35;
            s.g.position.set(s.x + Math.sin(s.rot) * out, s.h + Math.abs(Math.sin(k * 10 + s.phase)) * 0.12 * (1 - k / 2.2), -(s.y - Math.cos(s.rot) * out));
            s.g.rotation.y = s.rot + Math.sin(k * 6 + s.phase) * 0.5;
            s.head.position.y = 0.19;
          } else {
            s.g.position.set(s.x, s.h, -s.y);
            s.g.rotation.y = s.rot;
            s.head.position.y = Math.sin(time * 0.5 + s.phase) > 0 ? 0.08 : 0.17;
          }
        }
      },
      onEvent(e) {
        if (e.type === 'spinout') startle = now;
        if (e.type === 'finish' || e.type === 'over') boostUntil = now + 6;
        if (e.type === 'cross') boostUntil = Math.max(boostUntil, now + 2);
      },
    };
  },
};

// Mesa Mile: red-rock mesas, a water tower, an oil derrick with a nodding pump, a dry lake and a freight train
// that shuttles between two tunnels on the east edge. The reference theme for public/themes/CONTRACT.md.
const ROCK = ['#c4623a', '#b5532f', '#d17a48', '#a94a2c'];
const SAGE = ['#8fa56a', '#7d9660', '#a3b27a', '#6f8a5c'];

export default {
  id: 'desert',
  palette: {
    sky: ['#8ecbe8', '#f3ddb8', '#f6c98f'],
    fog: '#f4d3a4',
    grass: '#e0b06e', soil: '#b9673c', base: '#7d4a35',
    verge: '#cf9a5c',
    asphalt: '#5d5650', line: '#fff6e0',
    kerb: ['#e2453c', '#fffaf1'],
    accent: '#d8562a',
  },

  build(kit) {
    const {THREE, rng, mat, ground, track, pick, between, mesh, box, cyl} = kit;

    function mesa(r, h, tiers = 3) {
      const g = new THREE.Group();
      let y = 0, rb = r;
      for (let i = 0; i < tiers; i++) {
        const th = h / tiers * between(0.8, 1.2), rt = rb * between(0.74, 0.9);
        const m = cyl(rt, rb, th, mat(ROCK[(i + Math.floor(r * 7)) % ROCK.length]), 0, y + th / 2, 0, 7);
        m.rotation.y = rng() * 6;
        m.scale.set(1, 1, between(0.8, 1.05));
        g.add(m);
        y += th;
        rb = rt * between(0.86, 0.98);
      }
      g.add(cyl(rb * 0.96, rb, 0.05, mat('#e2a36a'), 0, y + 0.02, 0, 7));
      return g;
    }

    // A landmark goes beside its named corner when there is room, otherwise on the largest open ground.
    function beside(name, radius) {
      const corner = track.corners.find(c => c.name === name);
      if (corner) {
        const side = corner.turn > 0 ? -1 : 1;
        for (const along of [1.8, -1.8, 2.8, -2.8]) for (const out of [radius + 1.3, radius + 2]) {
          const p = kit.alongTrack(corner.line + along, side * out);
          if (kit.isFree(p.x, p.y, radius)) { kit.reserve(p.x, p.y, radius); return p; }
        }
      }
      const p = kit.freeSpot(radius);
      kit.reserve(p.x, p.y, radius);
      return p;
    }

    // ---------- freight line ----------
    const railX = ground.maxX - 1.5, y0 = ground.minY + 2.4, y1 = ground.maxY - 2.4, railLen = y1 - y0;
    for (let y = y0; y <= y1; y += 0.8) kit.reserve(railX, y, 0.55);
    for (const y of [y0, y1]) {
      kit.reserve(railX, y, 1.5);
      const portal = mesa(1.35, 1.5, 2);
      portal.add(box(0.62, 0.62, 2.9, mat('#3a2a22'), 0, 0.31, 0));
      kit.place(portal, railX, y);
    }
    const sleepers = [];
    for (let y = y0 + 1.2; y < y1 - 1.2; y += 0.22) sleepers.push({x: railX, y, h: 0.02, scale: [0.42, 1, 0.07]});
    kit.instanced(new THREE.BoxGeometry(1, 0.03, 1), mat('#6b4a36'), sleepers).userData.noCast = true;
    for (const dx of [-0.13, 0.13]) kit.place(box(0.03, 0.03, railLen - 2, mat('#9a9aa2')), railX + dx, (y0 + y1) / 2, {h: 0.05});
    const poles = [];
    for (let y = y0 + 2; y < y1 - 2; y += 2.4) poles.push({x: railX + 0.62, y});
    kit.instanced(new THREE.CylinderGeometry(0.025, 0.03, 1.1, 5), mat('#7a5a40'), poles.map(p => ({...p, h: 0.55})));
    kit.instanced(new THREE.BoxGeometry(0.3, 0.03, 0.03), mat('#7a5a40'), poles.map(p => ({...p, h: 1.0})));

    const WAGONS = ['#3a7be0', '#e9b213', '#43a84a', '#8b58cf'];
    const train = [];
    const engine = new THREE.Group();
    engine.add(box(0.4, 0.26, 0.95, mat('#2e2a24'), 0, 0.27, 0));
    engine.add(box(0.42, 0.34, 0.36, mat('#d8463a'), 0, 0.42, 0.3));
    engine.add(cyl(0.06, 0.08, 0.24, mat('#2e2a24'), 0, 0.52, -0.3));
    engine.add(cyl(0.15, 0.15, 0.5, mat('#3b3430'), 0, 0.31, -0.12));
    engine.children.at(-1).rotation.x = Math.PI / 2;
    engine.add(box(0.44, 0.05, 0.12, mat('#e9b213'), 0, 0.13, -0.5));
    train.push(kit.place(engine, railX, y0));
    WAGONS.forEach(color => {
      const w = new THREE.Group();
      w.add(box(0.4, 0.3, 0.86, mat(color), 0, 0.3, 0));
      w.add(box(0.42, 0.04, 0.9, mat('#fffaf1'), 0, 0.47, 0));
      w.add(box(0.36, 0.08, 0.8, mat('#2e2a24'), 0, 0.12, 0));
      train.push(kit.place(w, railX, y0));
    });
    const puffs = [...Array(5)].map(() => {
      const p = mesh(new THREE.IcosahedronGeometry(0.12, 0), mat('#fffaf1', {opacity: 0.7}));
      p.userData.noCast = true;
      return kit.place(p, railX, y0);
    });

    // ---------- landmarks ----------
    const towerAt = beside('Water Tower', 0.8);
    const tower = new THREE.Group();
    for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
      const leg = cyl(0.03, 0.035, 1.5, mat('#8a5a36'), x, 0.75, z, 5);
      leg.rotation.z = -x * 0.25; leg.rotation.x = z * 0.25;
      tower.add(leg);
    }
    tower.add(box(0.72, 0.03, 0.03, mat('#8a5a36'), 0, 0.7, 0.33), box(0.72, 0.03, 0.03, mat('#8a5a36'), 0, 0.7, -0.33), box(0.03, 0.03, 0.72, mat('#8a5a36'), 0.33, 0.7, 0), box(0.03, 0.03, 0.72, mat('#8a5a36'), -0.33, 0.7, 0));
    tower.add(cyl(0.5, 0.46, 0.75, mat('#d9d2c0'), 0, 1.85, 0, 10), cyl(0.52, 0.52, 0.06, mat('#b5532f'), 0, 1.6, 0, 10), cyl(0.52, 0.52, 0.06, mat('#b5532f'), 0, 2.08, 0, 10));
    tower.add(mesh(new THREE.ConeGeometry(0.56, 0.34, 10), mat('#b5532f'), 0, 2.4, 0));
    const towerName = kit.label('MESA', {size: 0.26, color: '#b5532f', bg: '#d9d2c0'});
    towerName.position.set(0, 1.85, 0.5);
    tower.add(towerName);
    kit.place(tower, towerAt.x, towerAt.y, {rot: between(-0.3, 0.3)});

    const derrickAt = beside('Derrick', 1.1);
    const derrick = new THREE.Group();
    const steel = mat('#4a4541');
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = cyl(0.025, 0.035, 2.5, steel, x * 0.24, 1.2, z * 0.24, 4);
      leg.rotation.z = x * 0.15; leg.rotation.x = -z * 0.15;
      derrick.add(leg);
    }
    for (let i = 0; i < 5; i++) {
      const y = 0.3 + i * 0.45, w = 0.82 - i * 0.14;
      derrick.add(box(w, 0.025, 0.025, steel, 0, y, w / 2), box(w, 0.025, 0.025, steel, 0, y, -w / 2), box(0.025, 0.025, w, steel, w / 2, y, 0), box(0.025, 0.025, w, steel, -w / 2, y, 0));
    }
    derrick.add(box(0.26, 0.1, 0.26, mat('#d8463a'), 0, 2.45, 0));
    const pump = new THREE.Group();
    pump.position.set(0.95, 0, 0);
    pump.add(box(0.5, 0.06, 0.2, mat('#6b4a36'), 0, 0.03, 0));
    pump.add(box(0.06, 0.5, 0.06, steel, 0, 0.3, 0));
    const beam = new THREE.Group();
    beam.position.set(0, 0.56, 0);
    beam.add(box(0.7, 0.06, 0.06, mat('#e9b213'), 0, 0, 0), box(0.1, 0.2, 0.08, mat('#e9b213'), 0.36, -0.05, 0), box(0.14, 0.14, 0.1, steel, -0.34, -0.04, 0));
    pump.add(beam);
    derrick.add(pump);
    kit.place(derrick, derrickAt.x, derrickAt.y, {rot: between(0, 6)});

    const lakeSpot = kit.freeSpot(2.6, {where: 'inside'});
    const lakeR = Math.min(2.6, lakeSpot.r);
    if (lakeR > 0.9) {
      kit.reserve(lakeSpot.x, lakeSpot.y, lakeR);
      const shape = new THREE.Shape();
      for (let i = 0; i < 11; i++) {
        const a = i / 11 * Math.PI * 2, r = lakeR * between(0.78, 1);
        if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r); else shape.moveTo(r, 0);
      }
      const bed = mesh(new THREE.ShapeGeometry(shape), mat('#f2dcae'));
      bed.rotation.x = -Math.PI / 2;
      bed.userData.noCast = true;
      kit.place(bed, lakeSpot.x, lakeSpot.y, {h: 0.012});
      const cracks = [];
      for (let i = 0; i < 26; i++) {
        const a = rng() * 6.28, r = Math.sqrt(rng()) * lakeR * 0.62;
        cracks.push({x: lakeSpot.x + Math.cos(a) * r, y: lakeSpot.y + Math.sin(a) * r, h: 0.016, rot: rng() * 3.14, scale: [between(0.25, 0.6), 1, 1]});
      }
      kit.instanced(new THREE.BoxGeometry(1, 0.004, 0.022), mat('#c9a56f'), cracks).userData.noCast = true;
      const skull = new THREE.Group();
      skull.add(box(0.14, 0.09, 0.1, mat('#fffaf1'), 0, 0.05, 0), box(0.06, 0.06, 0.08, mat('#fffaf1'), 0.1, 0.035, 0));
      for (const z of [-1, 1]) { const horn = cyl(0.008, 0.02, 0.16, mat('#fffaf1'), -0.02, 0.1, z * 0.1, 4); horn.rotation.x = z * 1.1; skull.add(horn); }
      kit.place(skull, lakeSpot.x + lakeR * 0.3, lakeSpot.y - lakeR * 0.2, {rot: 0.6});
    }

    const dinerAt = beside('Freight Yard', 1.2);
    const diner = new THREE.Group();
    diner.add(box(1.5, 0.5, 0.8, mat('#fffaf1'), 0, 0.25, 0), box(1.6, 0.08, 0.9, mat('#1fb0bb'), 0, 0.54, 0), box(1.5, 0.16, 0.02, mat('#9fd8e6'), 0, 0.32, 0.41), box(0.2, 0.36, 0.02, mat('#d8463a'), -0.5, 0.18, 0.415));
    const dinerSign = kit.label('MESA DINER', {size: 0.24, color: '#fffaf1', bg: '#d8463a'});
    dinerSign.position.set(0, 0.78, 0.2);
    diner.add(dinerSign, cyl(0.02, 0.02, 0.2, steel, 0, 0.62, 0.2, 4));
    kit.place(diner, dinerAt.x, dinerAt.y);

    // ---------- mesas, rocks, cacti, scrub ----------
    for (let i = 0; i < 7; i++) {
      const spot = kit.freeSpot(3, {where: i < 5 ? 'outside' : 'any'});
      if (spot.r < 0.9) break;
      const r = Math.min(spot.r, between(1.3, 2.7));
      kit.reserve(spot.x, spot.y, r + 0.2);
      kit.place(mesa(r, Math.min(4.6, r * between(1.0, 1.6)), r > 1.8 ? 3 : 2), spot.x, spot.y, {rot: rng() * 6});
    }
    const rocks = kit.scatter(90, {min: 1.15, spacing: 0.7});
    kit.instanced(new THREE.IcosahedronGeometry(0.2, 0), mat('#ffffff'), rocks.map(p => ({...p, h: 0.07, rot: rng() * 6, scale: [between(0.5, 1.5), between(0.4, 1.1), between(0.5, 1.4)], color: pick(ROCK)})));

    const cacti = kit.scatter(60, {min: 1.2, spacing: 1.0}).map(p => ({...p, s: between(0.7, 1.3), rot: rng() * 6, arms: Math.floor(rng() * 3)}));
    const green = '#5f9a56';
    const trunks = [], stubs = [], arms = [];
    for (const c of cacti) {
      trunks.push({x: c.x, y: c.y, h: 0.3 * c.s, scale: c.s});
      for (let k = 0; k < c.arms; k++) {
        const dir = c.rot + k * Math.PI, ah = (0.24 + k * 0.1) * c.s, out = 0.17 * c.s;
        stubs.push({x: c.x + Math.cos(dir) * out / 2, y: c.y + Math.sin(dir) * out / 2, h: ah, rot: dir, scale: c.s});
        arms.push({x: c.x + Math.cos(dir) * out, y: c.y + Math.sin(dir) * out, h: ah + 0.11 * c.s, scale: c.s});
      }
    }
    kit.instanced(new THREE.CylinderGeometry(0.065, 0.075, 0.6, 7), mat(green), trunks);
    kit.instanced(new THREE.BoxGeometry(0.17, 0.07, 0.07), mat(green), stubs);
    kit.instanced(new THREE.CylinderGeometry(0.045, 0.05, 0.26, 6), mat(green), arms);
    kit.instanced(new THREE.IcosahedronGeometry(0.03, 0), mat('#ee6fab'), cacti.filter((c, i) => i % 3 === 0).map(c => ({x: c.x, y: c.y, h: 0.62 * c.s}))).userData.noCast = true;

    const scrub = kit.scatter(520, {spacing: 0.28});
    kit.instanced(new THREE.ConeGeometry(0.05, 0.1, 5), mat('#ffffff'), scrub.map(p => ({...p, h: 0.045, rot: rng() * 6, scale: between(0.6, 1.5), color: pick(SAGE)}))).userData.noCast = true;

    const weeds = [...Array(4)].map(() => {
      const w = mesh(new THREE.IcosahedronGeometry(0.11, 0), mat('#b89863'));
      kit.place(w, ground.minX, between(ground.minY + 1, ground.maxY - 1), {h: 0.11});
      return {w, x: between(ground.minX, ground.maxX), y: between(ground.minY + 1.5, ground.maxY - 1.5), v: between(0.5, 1.1)};
    });
    const vulture = new THREE.Group();
    vulture.add(box(0.5, 0.02, 0.12, mat('#3b3430'), 0, 0, 0), box(0.1, 0.04, 0.22, mat('#3b3430'), 0, 0, 0));
    vulture.userData.noShadow = true;
    kit.place(vulture, 0, 0);

    let rush = 0, now = 0, head = 0;
    return {
      update(dt, time) {
        now = time;
        head = (head + dt * (rush > time ? 3.4 : 1.5)) % (railLen + 9);
        train.forEach((car, i) => {
          const d = head - i * 0.98;
          car.visible = d > 0.9 && d < railLen - 0.9;
          car.position.set(railX, 0, -(y0 + Math.max(0, Math.min(railLen, d))));
        });
        puffs.forEach((p, i) => {
          const k = (time * 0.9 + i / puffs.length) % 1;
          p.visible = train[0].visible;
          p.position.set(railX, 0.7 + k * 0.9, train[0].position.z + 0.3 + k * 0.9);
          p.scale.setScalar(0.5 + k * 1.3);
        });
        beam.rotation.z = Math.sin(time * 1.7) * 0.32;
        for (const t of weeds) {
          t.x += t.v * dt;
          if (t.x > ground.maxX - 0.6) { t.x = ground.minX + 0.6; t.y = ground.minY + 1.5 + ((t.y * 7.3) % (ground.maxY - ground.minY - 3)); }
          const clear = kit.distToTrack(t.x, t.y) > kit.CLEAR;
          t.w.visible = clear;
          t.w.position.set(t.x, 0.11 + Math.abs(Math.sin(time * 5 + t.v * 9)) * 0.08, -t.y);
          t.w.rotation.z = -time * 4 * t.v;
        }
        const a = time * 0.35;
        vulture.position.set((ground.minX + ground.maxX) / 2 + Math.cos(a) * 6, 5.2 + Math.sin(time) * 0.2, -(ground.minY + ground.maxY) / 2 + Math.sin(a) * 4);
        vulture.rotation.y = -a;
      },
      onEvent(e) {
        if (e.type === 'over' || e.type === 'finish') rush = now + 6;
      },
    };
  },
};

// Borgo Marino: a terracotta hill town packed into the infield under a campanile, the sea along the board edges
// nearest the hairpin with a lido beach, a cliff of rocks below the hairpin, a lighthouse, a harbour jetty with
// bobbing sailboats, cypresses, lemon groves, parked Vespas and a striped balloon in Italian colours.
const WALLS = ['#f2dcaa', '#e9c27f', '#f0cf96', '#e7b07a', '#f6e7c4', '#dba06a', '#efd3a6', '#f4c99a'];
const ROOFS = ['#c8553a', '#d0643f', '#b84a33', '#d9744a', '#c25a3c'];
const LIDO = ['#1f6fb5', '#e2453c', '#2f9e55', '#f0862a', '#f5c518'];
const SCRUB = ['#8f9e55', '#a3ad62', '#7f9150', '#b3b36a'];
const ROCK = ['#a89a86', '#8f8272', '#b8aa94', '#9c8e7a', '#b39c78'];
const TAU = Math.PI * 2;

export default {
  id: 'riviera',
  palette: {
    sky: ['#74bfee', '#cde6ef', '#f8e2bd'],
    fog: '#f3e1c2',
    grass: '#d6b56f', soil: '#c46a3e', base: '#7a4630',
    verge: '#eed6a2',
    asphalt: '#5f5853', line: '#fffaf0',
    kerb: ['#d8463a', '#fffaf1'],
    accent: '#1f5fa8',
  },

  build(kit) {
    const {THREE, rng, mat, ground: G, track, CLEAR, pick, between, mesh, box, cyl, matrix, isFree, reserve, noCast} = kit;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const double = c => mat(c, {double: true});
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const base = new THREE.Matrix4();

    // ---------- the sea along the edges nearest the hairpin ----------
    const CR = 1.62;
    const hairpin = (() => {
      const c = track.corners.find(k => k.name === 'Tornante') ?? [...track.corners].sort((a, b) => Math.abs(b.turn) - Math.abs(a.turn))[0];
      const p = track.at(c.line);
      return {x: p.x, y: p.y, corner: c};
    })();
    const {left, right, bottom} = kit.edges;
    const ranked = [left, right, bottom].sort((a, b) => a.dist(hairpin.x, hairpin.y) - b.dist(hairpin.x, hairpin.y));
    const first = ranked[0], second = ranked.find(s => s.nx * first.nx + s.ny * first.ny === 0);
    const sea = [];
    for (const edge of [first, second]) {
      if (!edge) continue;
      const open = kit.openDepth(edge);
      if (open < (sea.length ? 2.0 : 1.6)) continue;
      const a = rng() * 9, b = rng() * 9;
      sea.push({edge, depth: clamp(open * 0.5, 0.9, 2.1), beach: clamp(open * 0.22, 0.45, 0.85), claims: [],
        wobble: t => 0.14 * Math.sin(t * 0.8 + a) + 0.07 * Math.sin(t * 2.1 + b)});
    }
    const coast = sea.length ? kit.coast({
      seas: sea,
      water: {shallow: '#3fb6d4', deep: '#1c4f9c', fade: 1.2},
      bands: [
        {extra: 0.18, h: 0.022, color: '#d6bd8a'},
        {extra: s => s.beach, h: 0.014, color: '#f3dfb2'},
        {extra: s => s.beach + 0.3, h: 0.008, color: '#e6dccb'},
      ],
    }) : null;
    const {shore} = coast ?? {};
    const claimed = (c, t) => c.claims.some(([a, b]) => t > a && t < b);
    const nearestOnShore = (x, y, avoid = 0) => {
      let best = null;
      for (const c of sea) for (let t = CR + 0.8; t < c.edge.len - CR - 0.8; t += 0.2) {
        if (claimed(c, t)) continue;
        const p = shore(c, t), d = Math.hypot(p.x - x, p.y - y);
        if (Math.hypot(p.x - hairpin.x, p.y - hairpin.y) < avoid) continue;
        if (!best || d < best.d) best = {c, t, d, p};
      }
      return best;
    };

    // ---------- the cliff below the hairpin, and a stone wall round its outside ----------
    const rocks = [];
    for (const c of sea) {
      let lo = Infinity, hi = -Infinity;
      for (let t = 0; t < c.edge.len; t += 0.2) {
        const p = shore(c, t);
        if (Math.hypot(p.x - hairpin.x, p.y - hairpin.y) > 3.6) continue;
        lo = Math.min(lo, t); hi = Math.max(hi, t);
        for (const e of [-0.4, -0.15, 0.1, 0.35, 0.6, 0.85]) {
          if (e > c.beach + 0.35 || rng() < 0.15) continue;
          const q = shore(c, t + between(-0.08, 0.08), e), k = clamp((e + 0.45) / (c.beach + 0.8), 0.15, 1);
          rocks.push({x: q.x, y: q.y, h: 0.1 + k * 0.5, s: [between(1.2, 1.9), 0.8 + k * 3.4, between(1.2, 1.9)], color: pick(ROCK)});
        }
      }
      if (lo < hi) c.claims.push([lo - 0.3, hi + 0.3]);
    }
    const curv = d => kit.angleDiff(track.at(d - 0.1).angle, track.at(d + 0.1).angle) / 0.2;
    const out = hairpin.corner.turn > 0 ? -1 : 1, signAt = kit.alongTrack(hairpin.corner.line, out * 0.85);
    const wall = [];
    for (let d = hairpin.corner.line - 5; d < hairpin.corner.line + 5; d += 0.16) {
      if (Math.abs(curv(d)) < 0.2) continue;
      const p = kit.alongTrack(d, out * 1.1);
      if (Math.hypot(p.x - signAt.x, p.y - signAt.y) < 0.55 || kit.distToTrack(p.x, p.y) < 1.0) continue;
      wall.push({x: p.x, y: p.y, h: 0.07, rot: p.angle, scale: [0.19, 0.14, 0.09]});
    }
    kit.instanced(unit, mat('#ddd0b4'), wall);

    // ---------- lighthouse by the Faro corner ----------
    const fx = track.corners.find(c => c.name === 'Faro') ?? track.corners[0];
    const faroAt = track.at(fx.line);
    const lh = nearestOnShore(faroAt.x, faroAt.y, 4.5);
    const beam = new THREE.Group();
    let lightAt = null;
    if (lh) {
      lh.c.claims.push([lh.t - 1.1, lh.t + 1.1]);
      lightAt = shore(lh.c, lh.t, 0.05);
      reserve(lightAt.x, lightAt.y, 0.6);
      for (let i = 0; i < 9; i++) {
        const a = lightAt.seaward + between(-1.4, 1.4), r = between(0.15, 0.55);
        rocks.push({x: lightAt.x + Math.cos(a) * r, y: lightAt.y + Math.sin(a) * r, h: 0.08, s: [between(1.3, 2), between(0.8, 1.6), between(1.3, 2)], color: pick(ROCK)});
      }
      const house = new THREE.Group();
      house.add(cyl(0.36, 0.42, 0.22, '#e8dcc0', 0, 0.11, 0, 9));
      for (let i = 0; i < 5; i++) house.add(cyl(0.25 - (i + 1) * 0.012, 0.25 - i * 0.012, 0.42, i % 2 ? '#d8463a' : '#fffaf1', 0, 0.22 + 0.21 + i * 0.42, 0, 10));
      const top = 0.22 + 5 * 0.42;
      house.add(cyl(0.27, 0.27, 0.05, '#2e2a24', 0, top + 0.02, 0, 10));
      house.add(cyl(0.16, 0.16, 0.26, mat('#fff3c4', {emissive: '#ffcf5a', emissiveIntensity: 0.9}), 0, top + 0.18, 0));
      house.add(mesh(new THREE.ConeGeometry(0.21, 0.24, 8), mat('#d8463a'), 0, top + 0.43, 0), cyl(0.01, 0.01, 0.14, '#2e2a24', 0, top + 0.6, 0, 4));
      const glow = new THREE.MeshBasicMaterial({color: '#fff1b8', transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide});
      for (const s of [1, -1]) {
        const ray = mesh(new THREE.ConeGeometry(0.32, 2.6, 10, 1, true), glow, s * 1.35, 0, 0);
        ray.rotation.z = s * Math.PI / 2;
        ray.userData.noCast = true;
        beam.add(ray);
      }
      beam.position.y = top + 0.18;
      house.add(beam);
      kit.place(house, lightAt.x, lightAt.y);
    }

    const flagTex = kit.canvasTex(96, 64, g => ['#2f9e55', '#fffaf1', '#d8463a'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 32, 0, 32, 64); }));
    const flags = [];
    function tricolour(x, y, h, rot) {
      const geo = new THREE.PlaneGeometry(0.36, 0.24, 6, 1);
      geo.translate(0.18, 0, 0);
      kit.place(mesh(geo, new THREE.MeshStandardMaterial({map: flagTex, roughness: 0.85, side: THREE.DoubleSide})), x, y, {h: h - 0.14, rot});
      kit.place(cyl(0.012, 0.012, h, '#fffaf1', 0, 0, 0, 4), x, y, {h: h / 2});
      flags.push({geo, base: geo.attributes.position.array.slice(), ph: rng() * TAU});
    }

    // ---------- harbour: a jetty near the Porto corner with moored sailboats ----------
    const px = track.corners.find(c => c.name === 'Porto') ?? track.corners[Math.floor(track.corners.length / 2)];
    const portoAt = track.at(px.line);
    const hb = nearestOnShore(portoAt.x, portoAt.y, 4.5);
    const moored = [];
    if (hb) {
      hb.c.claims.push([hb.t - 1.3, hb.t + 1.3]);
      const c = hb.c, planks = [], posts = [];
      const tan = shore(c, hb.t).along, n = c.edge;
      for (let e = 0.3; e > -(c.depth - 0.2); e -= 0.085) {
        const p = shore(c, hb.t, e);
        planks.push({x: p.x, y: p.y, h: 0.075, rot: tan, scale: [0.32, 0.022, 0.07]});
      }
      for (let e = 0.2; e > -(c.depth - 0.2); e -= 0.32) for (const side of [-1, 1]) {
        const p = shore(c, hb.t, e), ox = Math.cos(tan) * 0.16 * side, oy = Math.sin(tan) * 0.16 * side;
        posts.push({x: p.x + ox, y: p.y + oy, h: 0.05});
      }
      kit.instanced(unit, mat('#a8794e'), planks);
      kit.instanced(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 5), mat('#6b4a32'), posts);
      for (let e = -0.45; e > -(c.depth - 0.25); e -= 0.42) for (const side of [-1, 1]) {
        const p = shore(c, hb.t, e);
        moored.push({x: p.x + Math.cos(tan) * 0.38 * side, y: p.y + Math.sin(tan) * 0.38 * side, yaw: Math.atan2(-n.ny, -n.nx) + between(-0.15, 0.15), ph: rng() * TAU});
      }
      const end = shore(c, hb.t, -(c.depth - 0.25));
      tricolour(end.x, end.y, 0.8, tan);
    }

    // ---------- the lido: rows of umbrellas by colour block, sun loungers, beach cabins and flags ----------
    const umbrellas = [], loungers = [], cabins = [];
    for (const c of sea) {
      const rows = c.beach > 0.6 ? [0.32, 0.72] : [0.5];
      for (let t = CR + 0.6; t < c.edge.len - CR - 0.6; t += 0.62) {
        if (claimed(c, t)) continue;
        const color = LIDO[Math.floor(t / 3.1 + (c === sea[0] ? 0 : 2)) % LIDO.length];
        for (const f of rows) {
          const p = shore(c, t, c.beach * f);
          umbrellas.push({...p, color});
          const s = 0.2;
          loungers.push({x: p.x + Math.cos(p.seaward) * s, y: p.y + Math.sin(p.seaward) * s, h: 0.035, rot: p.seaward, scale: [0.24, 0.035, 0.1]});
        }
        const k = Math.round(t / 0.62);
        if (k % 4 === 0) {
          const q = shore(c, t, c.beach + 0.42);
          if (isFree(q.x, q.y, 0.16)) { reserve(q.x, q.y, 0.18); cabins.push({...q, color}); }
        } else if (k % 9 === 1 && flags.length < 4) {
          const q = shore(c, t, c.beach + 0.15);
          tricolour(q.x, q.y, 0.95, q.along);
        }
      }
    }
    const canopy = new THREE.ConeGeometry(0.27, 0.12, 8, 1, true);
    const stripe = new THREE.ConeGeometry(0.273, 0.121, 1, 1, true, 0, TAU / 8);
    kit.instanced(new THREE.CylinderGeometry(0.011, 0.011, 0.56, 4), mat('#fffaf1'), umbrellas.map(u => ({x: u.x, y: u.y, h: 0.28})));
    kit.instanced(canopy, double('#ffffff'), umbrellas.map(u => ({x: u.x, y: u.y, h: 0.58, rot: u.along, color: u.color})));
    kit.instanced(stripe, double('#fffaf1'), umbrellas.flatMap(u => [0, 1, 2, 3].map(i => ({x: u.x, y: u.y, h: 0.58, rot: u.along + i * TAU / 4}))));
    noCast(kit.instanced(unit, mat('#fffaf1'), loungers));
    kit.instanced(unit, mat('#ffffff'), cabins.map(c => ({x: c.x, y: c.y, h: 0.15, rot: c.along, scale: [0.22, 0.3, 0.2], color: c.color})));
    kit.instanced(unit, mat('#fffaf1'), cabins.flatMap(c => [-1, 0, 1].map(k => ({x: c.x + Math.cos(c.along) * k * 0.065, y: c.y + Math.sin(c.along) * k * 0.065, h: 0.15, rot: c.along, scale: [0.025, 0.302, 0.202]}))));
    kit.instanced(unit, mat('#fffaf1'), cabins.map(c => ({x: c.x, y: c.y, h: 0.31, rot: c.along, scale: [0.26, 0.03, 0.24]})));

    kit.instanced(new THREE.IcosahedronGeometry(0.16, 0), mat('#ffffff'), rocks.map(r => ({x: r.x, y: r.y, h: r.h * 0.5, rot: rng() * TAU, scale: r.s, color: r.color})));

    // ---------- the hill town ----------
    const spot = kit.freeSpot(3.6, {where: 'inside'});
    const R = Math.max(1.2, spot.r - 0.05), rTop = Math.min(1.15, R * 0.34), H = Math.min(1.5, R * 0.42);
    const ground = (x, y) => {
      const d = Math.hypot(x - spot.x, y - spot.y);
      return d <= rTop ? H : d >= R ? 0 : H * (R - d) / (R - rTop);
    };
    kit.place(cyl(rTop, R, H, '#c9aa66', 0, 0, 0, 16), spot.x, spot.y, {h: H / 2});
    kit.place(noCast(cyl(rTop * 0.98, rTop * 0.98, 0.02, '#ece0c4', 0, 0, 0, 16)), spot.x, spot.y, {h: H + 0.01});
    reserve(spot.x, spot.y, rTop + 0.05);
    const townYaw = track.at(0).angle;
    const ux = Math.cos(townYaw), uy = Math.sin(townYaw);

    // The church and campanile on the piazza.
    const church = new THREE.Group();
    church.add(box(0.9, 0.48, 0.48, '#f3e2c0', 0, 0.24, 0));
    church.add(kit.prism(0.96, 0.24, 0.56, '#c8553a', 0, 0.48, 0));
    church.add(box(0.03, 0.6, 0.5, '#f8ecd2', 0.46, 0.3, 0), kit.prism(0.03, 0.26, 0.52, '#f8ecd2', 0.46, 0.6, 0));
    church.add(box(0.02, 0.2, 0.11, '#6b4a32', 0.48, 0.1, 0), mesh(new THREE.CircleGeometry(0.06, 10), mat('#3a7be0'), 0.482, 0.42, 0));
    church.children.at(-1).rotation.y = Math.PI / 2;
    const dome = mesh(new THREE.SphereGeometry(0.2, 10, 5, 0, TAU, 0, Math.PI / 2), mat('#d0643f'), -0.18, 0.56, 0);
    church.add(cyl(0.2, 0.2, 0.12, '#f3e2c0', -0.18, 0.5, 0, 10), dome);
    const tower = new THREE.Group();
    tower.position.set(-0.3, 0, 0.42);
    tower.add(box(0.3, 1.7, 0.3, '#ecd3a4', 0, 0.85, 0), box(0.34, 0.05, 0.34, '#d9c08e', 0, 1.7, 0));
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tower.add(box(0.06, 0.36, 0.06, '#ecd3a4', x * 0.12, 1.9, z * 0.12));
    tower.add(box(0.34, 0.05, 0.34, '#d9c08e', 0, 2.1, 0), mesh(new THREE.ConeGeometry(0.25, 0.4, 4), mat('#c8553a'), 0, 2.32, 0));
    tower.children.at(-1).rotation.y = Math.PI / 4;
    tower.add(cyl(0.008, 0.008, 0.18, '#2e2a24', 0, 2.6, 0, 4), box(0.1, 0.012, 0.012, '#2e2a24', 0, 2.62, 0));
    const clock = mesh(new THREE.CircleGeometry(0.08, 12), mat('#fffaf1'), 0.152, 1.45, 0);
    clock.rotation.y = Math.PI / 2;
    tower.add(clock);
    const bell = new THREE.Group();
    bell.position.set(0, 2.05, 0);
    bell.add(cyl(0.045, 0.085, 0.13, '#c99a3a', 0, -0.1, 0), mesh(new THREE.IcosahedronGeometry(0.02, 0), mat('#7a5a2a'), 0, -0.17, 0));
    tower.add(bell);
    church.add(tower);
    kit.place(church, spot.x, spot.y, {h: H, rot: townYaw, scale: 1.35});
    const fountainAt = {x: spot.x + ux * 0.75, y: spot.y + uy * 0.75};
    const fountain = new THREE.Group();
    fountain.add(cyl(0.16, 0.17, 0.08, '#e8dcc0', 0, 0.04, 0, 10), cyl(0.13, 0.13, 0.02, '#4fb0d8', 0, 0.075, 0, 10), cyl(0.025, 0.03, 0.18, '#e8dcc0', 0, 0.16, 0, 6));
    const spray = noCast(mesh(new THREE.IcosahedronGeometry(0.04, 0), mat('#bfe8f6', {opacity: 0.8}), 0, 0.27, 0));
    fountain.add(spray);
    if (rTop > 0.85) kit.place(fountain, fountainAt.x, fountainAt.y, {h: H});

    // Vespas parked round the piazza and on the promenade.
    function vespa(color) {
      const g = new THREE.Group();
      const body = mesh(new THREE.IcosahedronGeometry(0.07, 0), mat(color), -0.07, 0.11, 0);
      body.scale.set(1.5, 0.9, 0.85);
      const shield = box(0.025, 0.17, 0.1, color, 0.12, 0.13, 0);
      shield.rotation.z = 0.25;
      const fender = mesh(new THREE.IcosahedronGeometry(0.045, 0), mat(color), 0.15, 0.065, 0);
      fender.scale.set(1.2, 0.8, 0.7);
      const stem = cyl(0.008, 0.008, 0.16, '#3b3734', 0.14, 0.24, 0, 4);
      stem.rotation.z = 0.25;
      g.add(body, shield, fender, stem, box(0.16, 0.025, 0.09, '#3b3734', 0.04, 0.06, 0), box(0.13, 0.03, 0.07, '#5a3d2b', -0.07, 0.18, 0));
      g.add(box(0.02, 0.02, 0.17, color, 0.16, 0.31, 0), mesh(new THREE.IcosahedronGeometry(0.022, 0), mat('#fff6d0', {emissive: '#fff0b0', emissiveIntensity: 0.4}), 0.185, 0.3, 0));
      for (const x of [-0.1, 0.15]) { const w = cyl(0.04, 0.04, 0.03, '#2e2a24', x, 0.04, 0, 8); w.rotation.x = Math.PI / 2; g.add(w); }
      g.rotation.x = 0.08;
      g.scale.setScalar(1.3);
      return g;
    }
    const VESPA = ['#9fd8c6', '#d8463a', '#f2d36b', '#7fb2e0'];
    if (rTop > 0.7) for (let i = 0; i < 2; i++) {
      const a = townYaw + Math.PI * (0.7 + i * 0.55), r = rTop * 0.78;
      const v = new THREE.Group();
      v.add(vespa(VESPA[i]));
      kit.place(v, spot.x + Math.cos(a) * r, spot.y + Math.sin(a) * r, {h: H + 0.02, rot: a + Math.PI / 2});
    }
    for (const c of sea.slice(0, 1)) {
      for (let tries = 0; tries < 30; tries++) {
        const t = between(CR + 1, c.edge.len - CR - 1), q = shore(c, t, c.beach + 0.15);
        if (claimed(c, t)) continue;
        kit.place(vespa(VESPA[2 + (tries % 2)]), q.x, q.y, {h: 0.01, rot: q.along + between(-0.3, 0.3)});
        break;
      }
    }

    // Cypresses ring the piazza, then houses pack every free patch of the infield.
    const cypress = [];
    for (let i = 0; i < 7; i++) {
      const a = townYaw + Math.PI * 0.15 + i * TAU / 9, r = rTop + 0.18, x = spot.x + Math.cos(a) * r, y = spot.y + Math.sin(a) * r;
      if (!isFree(x, y, 0.1)) continue;
      reserve(x, y, 0.14);
      cypress.push({x, y, h: ground(x, y), s: between(1.0, 1.4)});
    }
    const houses = kit.scatter(420, {where: 'inside', min: CLEAR + 0.12, spacing: 0.4}).map(p => {
      const d = Math.hypot(p.x - spot.x, p.y - spot.y), hill = clamp(1 - d / (R + 2), 0, 1);
      return {...p, g: ground(p.x, p.y), w: between(0.3, 0.44), d: between(0.28, 0.4), hh: between(0.26, 0.42) + hill * 0.25 + (rng() < 0.06 ? 0.3 : 0),
        yaw: townYaw + (rng() < 0.5 ? 0 : Math.PI / 2) + between(-0.12, 0.12), wall: pick(WALLS), roof: pick(ROOFS)};
    });
    const hip = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
    hip.rotateY(Math.PI / 4);
    kit.instanced(unit, mat('#ffffff'), houses.map(h => ({x: h.x, y: h.y, h: h.g + h.hh / 2 - 0.04, rot: h.yaw, scale: [h.w, h.hh + 0.08, h.d], color: h.wall})));
    kit.instanced(hip, mat('#ffffff'), houses.map(h => ({x: h.x, y: h.y, h: h.g + h.hh + 0.07, rot: h.yaw, scale: [h.w + 0.07, 0.16, h.d + 0.07], color: h.roof})));
    noCast(kit.instanced(unit, mat('#4f8a5b'), houses.map(h => {
      const side = h.yaw > townYaw + 0.5 ? -1 : 1, c = Math.cos(h.yaw) * side, s = Math.sin(h.yaw) * side;
      return {x: h.x + c * (h.w / 2 + 0.006), y: h.y + s * (h.w / 2 + 0.006), h: h.g + h.hh * 0.62, rot: h.yaw, scale: [0.012, 0.1, 0.09]};
    })));
    const blooms = houses.filter(() => rng() < 0.16);
    kit.instanced(new THREE.IcosahedronGeometry(0.07, 0), mat('#c93a8e'), blooms.map(h => {
      const c = Math.cos(h.yaw), s = Math.sin(h.yaw), ox = h.w / 2, oy = h.d / 2;
      return {x: h.x + c * ox - s * oy, y: h.y + s * ox + c * oy, h: h.g + 0.14, rot: rng() * TAU, scale: [1, 1.6, 1]};
    }));

    // ---------- groves, trees and scrub outside the loop ----------
    // Where a list's poses and colours both draw from rng, the colours are drawn in a second pass, after every pose,
    // so the seeded scenery stays the same.
    const tinted = (items, colors) => { for (const it of items) it.color = pick(colors); return items; };
    const lemons = [], lemonTrees = [], groveWalls = [];
    for (let n = 0; n < 2; n++) {
      const g = kit.freeSpot(2.4, {where: 'outside'});
      if (g.r < 1.1) break;
      const r = Math.min(2.4, g.r - 0.1);
      reserve(g.x, g.y, r);
      for (let a = 0; a < TAU; a += 0.24 / r) groveWalls.push({x: g.x + Math.cos(a) * r, y: g.y + Math.sin(a) * r, h: 0.05, rot: a + Math.PI / 2, scale: [0.26, 0.1, 0.08]});
      for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
        const x = g.x + (i * ux - j * uy) * 0.5 + (j % 2) * 0.25 * ux, y = g.y + (i * uy + j * ux) * 0.5 + (j % 2) * 0.25 * uy;
        if (Math.hypot(x - g.x, y - g.y) > r - 0.3) continue;
        const s = between(0.85, 1.15);
        lemonTrees.push({x, y, s});
        for (let k = 0; k < 2; k++) {
          const a = rng() * TAU, e = between(-0.3, 0.6);
          lemons.push({x: x + Math.cos(a) * 0.15 * s * Math.cos(e), y: y + Math.sin(a) * 0.15 * s * Math.cos(e), h: (0.32 + Math.sin(e) * 0.14) * s});
        }
      }
    }
    kit.instanced(new THREE.CylinderGeometry(0.025, 0.035, 0.22, 5), mat('#7a5a40'), lemonTrees.map(t => ({x: t.x, y: t.y, h: 0.11 * t.s, scale: t.s})));
    kit.instanced(new THREE.IcosahedronGeometry(0.17, 0), mat('#ffffff'), tinted(lemonTrees.map(t => ({x: t.x, y: t.y, h: 0.32 * t.s, rot: rng() * TAU, scale: t.s})), ['#4f8f3a', '#5c9c40', '#467f35']));
    kit.instanced(new THREE.IcosahedronGeometry(0.032, 0), mat('#f4d23c'), lemons);
    kit.instanced(unit, mat('#d8cdb5'), groveWalls);

    for (const p of kit.scatter(34, {min: 1.2, spacing: 0.75})) cypress.push({x: p.x, y: p.y, h: 0, s: between(0.8, 1.4)});
    kit.instanced(new THREE.ConeGeometry(0.11, 1, 6), mat('#ffffff'), tinted(cypress.map(c => ({x: c.x, y: c.y, h: c.h + 0.5 * c.s, rot: rng() * TAU, scale: [1, c.s, 1]})), ['#2f5a35', '#3a6b3f', '#2a5030']));
    const pines = kit.scatter(7, {where: 'outside', min: 1.6, spacing: 1.6});
    kit.instanced(new THREE.CylinderGeometry(0.035, 0.05, 1.2, 5), mat('#7a5a40'), pines.map(p => ({x: p.x, y: p.y, h: 0.6, rz: between(-0.12, 0.12)})));
    kit.instanced(new THREE.CylinderGeometry(0.48, 0.36, 0.22, 9), mat('#ffffff'), tinted(pines.map(p => ({x: p.x, y: p.y, h: 1.24, rot: rng() * TAU, scale: [1, 1, between(0.8, 1)]})), ['#3f6e3a', '#4a7a40']));
    const olives = kit.scatter(30, {min: 1.2, spacing: 0.8});
    kit.instanced(new THREE.CylinderGeometry(0.03, 0.045, 0.3, 5), mat('#6f5a46'), olives.map(p => ({x: p.x, y: p.y, h: 0.15, rz: between(-0.25, 0.25), rot: rng() * TAU})));
    kit.instanced(new THREE.IcosahedronGeometry(0.22, 0), mat('#ffffff'), tinted(olives.map(p => ({x: p.x, y: p.y, h: 0.38, rot: rng() * TAU, scale: [1.3, 0.7, 1.2]})), ['#8ea870', '#9db384', '#a3b88f']));
    const stones = kit.scatter(40, {min: 1.1, spacing: 0.5});
    kit.instanced(new THREE.IcosahedronGeometry(0.1, 0), mat('#ffffff'), tinted(stones.map(p => ({x: p.x, y: p.y, h: 0.03, rot: rng() * TAU, scale: [between(0.6, 1.4), between(0.4, 0.9), between(0.6, 1.3)]})), ROCK));
    const tufts = kit.scatter(300, {spacing: 0.26});
    noCast(kit.instanced(new THREE.ConeGeometry(0.045, 0.12, 4), mat('#ffffff'), tinted(tufts.map(p => ({x: p.x, y: p.y, h: 0.05, rot: rng() * TAU, scale: between(0.7, 1.4)})), SCRUB)));
    const blossoms = kit.scatter(90, {spacing: 0.3});
    noCast(kit.instanced(new THREE.IcosahedronGeometry(0.03, 0), mat('#ffffff'), tinted(blossoms.map(p => ({x: p.x, y: p.y, h: 0.05})), ['#e2453c', '#9b7fd1', '#f5c518', '#fffaf1'])));

    // ---------- sailboats: moored at the jetty, and two out sailing ----------
    const hull = (() => {
      const s = new THREE.Shape();
      s.moveTo(-0.26, -0.1); s.lineTo(0.12, -0.1); s.lineTo(0.28, 0); s.lineTo(0.12, 0.1); s.lineTo(-0.26, 0.1); s.lineTo(-0.26, -0.1);
      const g = new THREE.ExtrudeGeometry(s, {depth: 0.1, bevelEnabled: false});
      g.rotateX(-Math.PI / 2);
      return g;
    })();
    const tri = pts => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); return g; };
    const sailers = [];
    const lane = sea[0];
    if (lane) for (let i = 0; i < 2; i++) sailers.push({c: lane, t0: CR + 1, t1: lane.edge.len - CR - 1, ph: i * 3.1 + rng(), w: between(0.05, 0.08), inset: lane.depth * (i ? 0.32 : 0.55)});
    const boatCount = moored.length + sailers.length;
    const HULLS = ['#fffaf1', '#1f5fa8', '#d8463a', '#fffaf1', '#2f9e55', '#f5c518'];
    const boats = kit.rig([
      {geo: hull, colors: [...Array(boatCount)].map((_, i) => HULLS[i % HULLS.length]), at: {h: -0.04}},
      {geo: new THREE.BoxGeometry(0.3, 0.04, 0.16), color: '#c9a271', at: {x: -0.04, h: 0.07}},
      {geo: new THREE.CylinderGeometry(0.008, 0.008, 0.62, 4), color: '#fffaf1', at: {h: 0.38}},
      {geo: tri([0.01, 0.12, 0, 0.01, 0.66, 0, -0.22, 0.12, 0]), mat: double('#ffffff'), colors: [...Array(boatCount)].map((_, i) => ['#fffaf1', '#fffaf1', '#f2d6a2', '#fffaf1', '#e2453c'][i % 5])},
      {geo: tri([0.03, 0.6, 0, 0.03, 0.14, 0, 0.24, 0.1, 0]), mat: double('#fff6e0')},
    ], boatCount);

    // ---------- seagulls over the water, and the balloon ----------
    const gullHomes = [lightAt, hb && shore(hb.c, hb.t, -0.5), lane && shore(lane, lane.edge.len / 2, -lane.depth * 0.5)].filter(Boolean);
    const gulls = gullHomes.length ? [...Array(6)].map((_, i) => ({home: gullHomes[i % gullHomes.length], r: between(0.7, 1.4), h: between(1.8, 2.6), w: between(0.5, 0.8) * (i % 2 ? 1 : -1), ph: rng() * TAU})) : [];
    const gullRig = kit.rig([
      {geo: new THREE.IcosahedronGeometry(0.05, 0), color: '#fffaf1', at: {scale: [1.8, 0.8, 0.8]}, cast: false},
      {geo: new THREE.BoxGeometry(0.1, 0.01, 0.2), color: '#e8e4dc', cast: false},
      {geo: new THREE.BoxGeometry(0.1, 0.01, 0.2), color: '#e8e4dc', cast: false},
    ], gulls.length);

    const balloon = new THREE.Group();
    const prof = [[0.02, -0.75], [0.22, -0.68], [0.45, -0.4], [0.62, 0], [0.66, 0.3], [0.58, 0.6], [0.38, 0.85], [0.12, 0.98], [0, 1.0]].map(([r, y]) => new THREE.Vector2(r, y));
    const env = kit.stripes(new THREE.LatheGeometry(prof, 12), ['#2f9e55', '#fffaf1', '#d8463a'], 12);
    env.computeVertexNormals();
    balloon.add(mesh(env, mat('#ffffff', {vertexColors: true, double: true})));
    balloon.add(box(0.22, 0.16, 0.22, '#9a6b3e', 0, -1.08, 0), box(0.24, 0.03, 0.24, '#7a5230', 0, -1.0, 0));
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const rope = cyl(0.005, 0.005, 0.3, '#5a3d2b', x * 0.13, -0.86, z * 0.13, 3);
      rope.rotation.set(z * 0.25, 0, -x * 0.25);
      balloon.add(rope);
    }
    const flame = noCast(mesh(new THREE.ConeGeometry(0.05, 0.14, 5), mat('#ffb347', {emissive: '#ff8a1c'}), 0, -0.8, 0));
    balloon.add(flame);
    balloon.scale.setScalar(1.25);
    kit.group.add(balloon);

    // ---------- animation ----------
    let now = 0, ring = -99, scare = -99;
    return {
      update(dt, t) {
        now = t;
        coast?.ripple(t);
        let bi = 0;
        for (const m of moored) {
          boats.pose(bi++, matrix({x: m.x, y: m.y, h: 0.035 + 0.012 * Math.sin(t * 1.6 + m.ph), rot: m.yaw, rx: 0.06 * Math.sin(t * 1.3 + m.ph), rz: 0.04 * Math.sin(t * 1.1 + m.ph)}, base));
        }
        for (const s of sailers) {
          const u = 0.5 - 0.5 * Math.cos(t * s.w + s.ph), dir = Math.sin(t * s.w + s.ph) >= 0 ? 0 : Math.PI;
          const n = s.c.edge, p = n.at(s.t0 + (s.t1 - s.t0) * u);
          boats.pose(bi++, matrix({x: p.x + n.nx * s.inset, y: p.y + n.ny * s.inset, h: 0.04 + 0.015 * Math.sin(t * 1.4 + s.ph), rot: Math.atan2(-n.nx, n.ny) + dir, rx: 0.12 + 0.05 * Math.sin(t * 1.2 + s.ph)}, base));
        }
        boats.done();
        const flee = t - scare < 6 ? Math.sin(Math.PI * (t - scare) / 6) : 0;
        gulls.forEach((g, i) => {
          const a = t * g.w + g.ph, r = g.r * (1 + flee * 1.5);
          const x = g.home.x + Math.cos(a) * r, y = g.home.y + Math.sin(a) * r;
          gullRig.pose(i, matrix({x, y, h: g.h + flee * 1.6 + 0.15 * Math.sin(t * 0.8 + g.ph), rot: a + Math.sign(g.w) * Math.PI / 2, rx: -Math.sign(g.w) * 0.3}, base));
        });
        gullRig.done();
        beam.rotation.y = t * 1.1;
        const ba = t * 0.045, bx = kit.center.x + (G.maxX - G.minX) * 0.3 * Math.cos(ba), by = kit.center.y + (G.maxY - G.minY) * 0.26 * Math.sin(ba);
        balloon.position.set(bx, 6.6 + 0.35 * Math.sin(t * 0.4), -by);
        balloon.rotation.y = t * 0.08;
        flame.scale.setScalar(0.8 + 0.4 * Math.abs(Math.sin(t * 13)));
        spray.position.y = 0.27 + 0.03 * Math.sin(t * 6);
        const swing = t - ring < 7 ? 0.75 * (1 - (t - ring) / 7) * Math.sin((t - ring) * 5) : 0;
        bell.rotation.x = swing;
        for (const f of flags) {
          const a = f.geo.attributes.position;
          for (let i = 0; i < a.count; i++) { const x = f.base[i * 3]; a.setZ(i, Math.sin(t * 6 + x * 12 + f.ph) * 0.045 * x / 0.36); }
          a.needsUpdate = true;
        }
      },
      onEvent(e) {
        if (e.type === 'finish' || e.type === 'over') ring = now;
        if (e.type === 'spinout') scare = now;
      },
    };
  },
};

// Fjordflyg: a Nordic airfield. The long straight doubles as a runway with a hangar row, a control tower and a
// windsock behind it, and a little prop plane that taxis out, takes off over the board and buzzes the runway when a
// car crosses the line. Round the snaking return: red Falu cabins, birch woods, snowy granite hills, a fjord with a
// ferry and a fishing boat, a sauna on a jetty and an elk.
const GRANITE = ['#8d9095', '#7b7f85', '#a3a6a9', '#6c7076'];
const BIRCH = ['#9cc463', '#b2d06f', '#86b558', '#c3d97c', '#78aa52'];
const SPRUCE = ['#3f6b4a', '#4b7a52', '#345e42'];
const GRASS = ['#7fb35c', '#8fbf66', '#6ea552', '#9cc870', '#79ad5a'];
const LUPINE = ['#8b6cc9', '#c77fc0', '#ece6f4', '#6f62b8', '#d98cb3'];
const ROOFS = ['#3f4248', '#4a4d52', '#6b3a30', '#33403a'];
const FALU = '#a8322a', TRIM = '#f7f4ec', INK = '#2e2a24';

export default {
  id: 'airfield',
  palette: {
    sky: ['#9ccbea', '#d4e8f1', '#eef2ec'],
    fog: '#e3edf0',
    grass: '#86b562', soil: '#7d6b5a', base: '#5f6166',
    verge: '#cfcdbf',
    asphalt: '#53565b', line: '#fbfbf6',
    kerb: ['#cf3b34', '#f7f7f2'],
    accent: '#2f6fb3',
    sun: {color: '#f6f1e6', intensity: 2.4},
    hemi: {sky: '#e2ecf3', intensity: 1.4},
  },

  build(kit) {
    const {THREE, rng, mat, ground, track, CLEAR, pick, between, mesh, box, cyl, angleDiff, edgeDist, isFree} = kit;
    // rot that turns an object's local +z (its front) toward track direction (fx, fy).
    const faceRot = (fx, fy) => kit.toward(0, 0, fx, fy);
    const smooth = k => k * k * (3 - 2 * k);

    // ---------- the runway frame, from the longest straight ----------
    const L = track.length, STEP = 0.25, NS = Math.round(L / STEP);
    const flat = [...Array(NS)].map((_, i) => Math.abs(angleDiff(track.at(i * STEP).angle, track.at((i + 1) * STEP).angle)) < 0.004);
    let run = {start: 0, len: 0};
    for (let i = 0; i < NS; i++) {
      if (!flat[i] || flat[(i - 1 + NS) % NS]) continue;
      let k = 0;
      while (k < NS && flat[(i + k) % NS]) k++;
      if (k > run.len) run = {start: i, len: k};
    }
    const sLen = run.len * STEP, mid = track.at(run.start * STEP + sLen / 2), A = mid.angle;
    const u = {x: Math.cos(A), y: Math.sin(A)}, left = {x: -Math.sin(A), y: Math.cos(A)};
    const side = kit.inside(mid.x + left.x * 2, mid.y + left.y * 2) ? -1 : 1;
    const n = {x: left.x * side, y: left.y * side};
    const pt = (s, l) => ({x: mid.x + u.x * s + n.x * l, y: mid.y + u.y * s + n.y * l});
    const W3 = (s, l, h) => { const p = pt(s, l); return new THREE.Vector3(p.x, h, -p.y); };
    const rotU = A, rotTowardTrack = faceRot(-n.x, -n.y);
    const corners = [[ground.minX, ground.minY], [ground.maxX, ground.minY], [ground.minX, ground.maxY], [ground.maxX, ground.maxY]];
    const proj = ([x, y]) => (x - mid.x) * n.x + (y - mid.y) * n.y;
    const OUT = Math.max(...corners.map(proj)), DEPTH = -Math.min(...corners.map(proj));

    const lat0 = CLEAR + 0.35;
    const RW = Math.max(0.9, Math.min(1.5, OUT - lat0 - 0.6));
    const rc = lat0 + RW / 2;
    const fitsRunway = s => [rc - RW / 2, rc + RW / 2].every(l => { const p = pt(s, l); return kit.distToTrack(p.x, p.y) > CLEAR + 0.05 && edgeDist(p.x, p.y) > 0.6; });
    let sA = -sLen / 2 + 0.5, sB = sLen / 2 - 0.5;
    while (sA > -60 && fitsRunway(sA - 0.25)) sA -= 0.25;
    while (sB < 60 && fitsRunway(sB + 0.25)) sB += 0.25;
    const sMid = (sA + sB) / 2, rLen = sB - sA;
    for (let s = sA; s <= sB; s += 0.8) { const p = pt(s, rc); kit.reserve(p.x, p.y, RW / 2 + 0.1); }

    // ---------- runway paint ----------
    const tarmac = kit.place(kit.noCast(box(rLen, 0.02, RW, mat('#62666c'))), pt(sMid, rc).x, pt(sMid, rc).y, {h: 0.012, rot: rotU});
    tarmac.receiveShadow = true;
    const paint = [];
    const stripe = (s, l, len, wid) => { const p = pt(s, l); paint.push({x: p.x, y: p.y, h: 0.025, rot: rotU, scale: [len, 1, wid]}); };
    for (const l of [rc - RW / 2 + 0.07, rc + RW / 2 - 0.07]) stripe(sMid, l, rLen - 0.2, 0.035);
    for (let s = sA + 2.6; s < sB - 2.6; s += 0.95) stripe(s, rc, 0.48, 0.045);
    for (const [end, dir] of [[sA, 1], [sB, -1]]) {
      for (let k = 0; k < 8; k++) stripe(end + dir * 0.5, rc - RW / 2 + 0.16 + k * (RW - 0.32) / 7, 0.7, RW * 0.055);
      stripe(end + dir * 0.95, rc, 0.04, RW - 0.14);
      for (const l of [rc - RW * 0.24, rc + RW * 0.24]) for (const k of [0, 1]) stripe(end + dir * (2.4 + k * 1.1), l, 0.5, RW * 0.12);
    }
    kit.noCast(kit.instanced(new THREE.BoxGeometry(1, 0.006, 1), mat('#f4f4ee'), paint));
    const bearing = Math.round(((Math.atan2(u.x, u.y) * 180 / Math.PI) + 360) % 360 / 10) || 36;
    const designator = b => String(b).padStart(2, '0');
    for (const [end, dir, num] of [[sA, 1, bearing], [sB, -1, (bearing + 18 - 1) % 36 + 1]]) {
      const g = new THREE.Group();
      const text = kit.noCast(kit.label(designator(num), {size: RW * 0.42, color: '#f4f4ee', bg: null}));
      text.rotation.set(-Math.PI / 2, 0, dir * Math.PI / 2);
      g.add(text);
      const p = pt(end + dir * 1.55, rc);
      kit.place(g, p.x, p.y, {h: 0.03, rot: rotU});
    }
    const lights = [];
    for (let s = sA + 0.2; s <= sB - 0.1; s += 1.15) for (const l of [rc - RW / 2 - 0.08, rc + RW / 2 + 0.08]) { const p = pt(s, l); lights.push({x: p.x, y: p.y, h: 0.04, color: '#fff3c4'}); }
    for (const [end, color] of [[sA - 0.08, '#5fe38a'], [sB + 0.08, '#ff6a5c']]) for (let k = 0; k < 6; k++) {
      const p = pt(end, rc - RW / 2 + k * RW / 5);
      lights.push({x: p.x, y: p.y, h: 0.04, color});
    }
    kit.instanced(new THREE.CylinderGeometry(0.03, 0.035, 0.08, 6), mat('#ffffff', {emissive: '#5a5030'}), lights);

    // ---------- the apron row behind the runway ----------
    const rowNear = rc + RW / 2 + 0.5, rowDepth = Math.min(1.5, OUT - rowNear - 0.35);
    const rowL = rowNear + rowDepth / 2;
    const sPark = sA + 1.5, lPark = rc + RW / 2 + 0.75;
    const apronEnd = Math.min(sB, sA + 15);
    const apronL = (rc + RW / 2 + rowNear) / 2;
    kit.place(kit.noCast(box(apronEnd - sA, 0.018, rowNear - rc - RW / 2 + 0.05, mat('#9a9da2'))), pt((sA + apronEnd) / 2, apronL).x, pt((sA + apronEnd) / 2, apronL).y, {h: 0.01, rot: rotU});
    const parkP = pt(sPark, lPark);
    kit.reserve(parkP.x, parkP.y, 0.85);

    function hangar(w, d, roofColor, number) {
      const g = new THREE.Group();
      const wall = mat('#ece6d8');
      g.add(box(w, 0.28, d, wall, 0, 0.14, 0));
      const roofGeo = new THREE.CylinderGeometry(w / 2, w / 2, d, 12, 1, false, Math.PI / 2, Math.PI);
      roofGeo.rotateX(Math.PI / 2);
      g.add(mesh(roofGeo, mat(roofColor), 0, 0.28, 0));
      for (const z of [-d * 0.32, 0, d * 0.32]) {
        const rib = mesh(new THREE.TorusGeometry(w / 2 + 0.012, 0.016, 4, 12, Math.PI), mat('#8c939a'), 0, 0.28, z);
        g.add(rib);
      }
      const gable = mesh(new THREE.CircleGeometry(w / 2 - 0.01, 12, 0, Math.PI), wall, 0, 0.28, d / 2 + 0.006);
      g.add(gable);
      g.add(box(w * 0.64, 0.66, 0.03, mat('#41464d'), 0, 0.33, d / 2 + 0.012));
      for (let k = 1; k < 5; k++) g.add(box(0.012, 0.64, 0.035, mat('#5b6168'), -w * 0.32 + k * w * 0.128, 0.33, d / 2 + 0.014));
      const tag = kit.label(String(number), {size: 0.2, color: '#fffaf1', bg: kit.palette.accent});
      tag.position.set(0, 0.86, d / 2 + 0.02);
      g.add(tag);
      return g;
    }

    function tower() {
      const g = new THREE.Group();
      const white = mat('#f1ede4');
      g.add(box(0.62, 1.5, 0.62, white, 0, 0.75, 0));
      g.add(box(0.66, 0.1, 0.66, mat('#d8463a'), 0, 1.2, 0));
      for (const y of [0.45, 0.85]) g.add(box(0.2, 0.14, 0.02, mat('#3b5266'), 0.12, y, 0.315));
      g.add(box(0.16, 0.32, 0.02, mat('#2e5a46'), -0.15, 0.16, 0.315));
      g.add(box(0.98, 0.06, 0.98, white, 0, 1.53, 0));
      g.add(box(0.9, 0.38, 0.9, mat('#6f9fb8'), 0, 1.75, 0));
      for (const [x, z] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) g.add(box(0.05, 0.38, 0.05, white, x, 1.75, z));
      g.add(box(1.02, 0.07, 1.02, white, 0, 1.97, 0));
      g.add(box(0.7, 0.1, 0.7, mat('#4a4d52'), 0, 2.05, 0));
      g.add(cyl(0.012, 0.012, 0.5, mat('#8c939a'), 0.25, 2.35, -0.2, 4));
      const beacon = new THREE.Group();
      beacon.position.set(0, 2.16, 0);
      beacon.add(cyl(0.06, 0.06, 0.08, mat('#e8e8e0'), 0, 0, 0, 8));
      beacon.add(box(0.05, 0.05, 0.14, mat('#5fe38a', {emissive: '#2f9a55'}), 0, 0.02, 0.08));
      beacon.add(box(0.05, 0.05, 0.14, mat('#ffffff', {emissive: '#a0a0a0'}), 0, 0.02, -0.08));
      g.add(beacon);
      const name = kit.label('FJORDFLYG', {size: 0.13, color: '#fffaf1', bg: '#2f6fb3'});
      name.position.set(0, 1.35, 0.33);
      g.add(name);
      return {g, beacon};
    }

    const cabins = [];
    let beacon = null, windsock = null;
    const rowFits = (s, half) => [s - half, s + half].every(ss => [rowNear, rowNear + rowDepth].every(l => { const p = pt(ss, l); return edgeDist(p.x, p.y) > 0.3; }));
    if (rowDepth >= 1.0) {
      let cursor = sA + 3.0;
      const slot = (w, make) => {
        if (cursor + w > sB - 0.4 || !rowFits(cursor + w / 2, w / 2)) { cursor += w; return; }
        const p = pt(cursor + w / 2, rowL);
        make(p, w);
        kit.reserve(p.x, p.y, Math.max(w, rowDepth) / 2 + 0.05);
        cursor += w + 0.35;
      };
      const roofColors = ['#aeb4ba', '#b5473a', '#94a7b0'];
      for (let k = 0; k < 3; k++) slot(1.75, (p, w) => kit.place(hangar(w, rowDepth, roofColors[k], k + 1), p.x, p.y, {rot: rotTowardTrack}));
      cursor += 0.3;
      slot(1.0, p => { const t = tower(); beacon = t.beacon; kit.place(t.g, p.x, p.y, {rot: rotTowardTrack}); });
      slot(1.3, p => cabins.push({x: p.x, y: p.y, rot: rotTowardTrack, w: 1.25, d: Math.min(0.8, rowDepth * 0.7), h: 0.46, rh: 0.32, roof: '#3f4248', club: true}));
      slot(0.5, p => { windsock = p; });
    }
    if (!beacon) {
      const p = kit.freeSpot(0.8);
      kit.reserve(p.x, p.y, 0.7);
      const t = tower(); beacon = t.beacon;
      kit.place(t.g, p.x, p.y, {rot: rotTowardTrack});
    }
    if (!windsock) { const p = pt(sB - 1, rowL); windsock = p; kit.reserve(p.x, p.y, 0.3); }

    // ---------- windsock ----------
    const sockPole = new THREE.Group();
    sockPole.add(cyl(0.022, 0.03, 1.2, mat('#f1ede4'), 0, 0.6, 0, 6));
    const sock = new THREE.Group();
    sock.position.set(0, 1.18, 0);
    sock.add(mesh(new THREE.TorusGeometry(0.075, 0.01, 4, 10), mat('#8c939a'), 0, 0, 0));
    sock.children[0].rotation.y = Math.PI / 2;
    const sockBody = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const r0 = 0.075 - k * 0.012, r1 = r0 - 0.012;
      const seg = cyl(r1, r0, 0.14, mat(k % 2 ? '#fbf7ee' : '#f0862a'), 0.07 + k * 0.14, 0, 0, 8);
      seg.rotation.z = Math.PI / 2;
      sockBody.add(seg);
    }
    sock.add(sockBody);
    sockPole.add(sock);
    kit.place(sockPole, windsock.x, windsock.y);

    // ---------- the plane ----------
    const plane = new THREE.Group();
    const body = new THREE.Group();
    plane.add(body);
    {
      const cream = mat('#f4efe3'), blue = mat('#2f6fb3'), red = mat('#d8463a'), dark = mat('#3a3d42');
      body.add(box(0.2, 0.2, 0.62, cream, 0, 0.27, 0.05));
      body.add(box(0.205, 0.05, 0.62, blue, 0, 0.24, 0.05));
      const tail = cyl(0.05, 0.1, 0.42, cream, 0, 0.29, -0.45, 6);
      tail.rotation.x = Math.PI / 2;
      body.add(tail);
      const cowl = cyl(0.11, 0.1, 0.14, mat('#e9e4d8'), 0, 0.27, 0.42, 8);
      cowl.rotation.x = Math.PI / 2;
      body.add(cowl);
      body.add(box(0.19, 0.1, 0.18, mat('#6f9fb8'), 0, 0.39, 0.14));
      body.add(box(1.5, 0.035, 0.27, cream, 0, 0.44, 0.1));
      for (const x of [-0.7, 0.7]) body.add(box(0.12, 0.04, 0.275, red, x, 0.44, 0.1));
      for (const x of [-0.3, 0.3]) { const strut = box(0.02, 0.24, 0.02, dark, x * 0.75, 0.31, 0.12); strut.rotation.z = x > 0 ? -0.9 : 0.9; body.add(strut); }
      body.add(box(0.55, 0.025, 0.16, cream, 0, 0.32, -0.62));
      body.add(box(0.025, 0.22, 0.17, red, 0, 0.42, -0.62));
      for (const x of [-0.14, 0.14]) {
        const leg = box(0.02, 0.18, 0.02, dark, x, 0.12, 0.18);
        leg.rotation.z = x > 0 ? 0.35 : -0.35;
        body.add(leg);
        const wheel = cyl(0.055, 0.055, 0.04, dark, x * 1.25, 0.055, 0.18, 8);
        wheel.rotation.z = Math.PI / 2;
        body.add(wheel);
      }
      body.add(box(0.02, 0.06, 0.04, dark, 0, 0.17, -0.62));
    }
    const prop = new THREE.Group();
    prop.position.set(0, 0.27, 0.5);
    prop.add(mesh(new THREE.ConeGeometry(0.045, 0.1, 6), mat('#d8463a'), 0, 0, 0.04));
    prop.children[0].rotation.x = Math.PI / 2;
    prop.add(box(0.045, 0.46, 0.015, mat(INK), 0, 0, 0));
    body.add(prop);
    kit.place(plane, parkP.x, parkP.y);

    // Each leg is a curve through runway-frame points [s, l, h] with a speed ramp from v0 to v1.
    const far = OUT + 2.5, E = [sB + 3, rc, 1.5], climb = [sB + 4.5, rc - 2, 3.6];
    const leg = (pts, v0, v1, air) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([s, l, h]) => W3(s, l, h)), false, 'centripetal');
      return {curve, len: curve.getLength(), v0, v1, air};
    };
    const turnHome = [[sB + 6.5, rc - 2.2, 3.8], [sB + 8, rc + 1, 3.4], [sB + 5.5, rc + 0.5, 2.4], E];
    const LEGS = {
      taxiOut: leg([[sPark, lPark, 0], [sPark, rc + 0.55, 0], [sPark + 0.5, rc + 0.06, 0], [sPark + 1.3, rc, 0]], 0.45, 0.6, false),
      takeoff: leg([[sPark + 1.3, rc, 0], [sMid, rc, 0], [sMid + (sB - sMid) * 0.55, rc, 0.06], [sB - 1, rc, 0.9], [sB + 2.5, rc - 0.5, 2.3], climb], 0.9, 4.2, true),
      circuit: leg([climb, [sB + 6, -DEPTH * 0.4, 4.6], [sMid + rLen * 0.2, -DEPTH * 0.8, 5.2], [sMid - rLen * 0.2, -DEPTH * 0.8, 5.2], [sA - 6, -DEPTH * 0.4, 4.8], [sA - 7, rc + 1, 4.5], [sA - 3, far, 4.4], [sMid, far + 0.5, 4.2], [sB + 3, far, 3.8], [sB + 6.5, (far + rc) / 2, 3.2], [sB + 5, rc, 2.3], E], 4.4, 4.4, true),
      turnB: leg([climb, ...turnHome], 4, 3.6, true),
      flypast: leg([E, [sB - 0.5, rc, 1.25], [sA + 0.5, rc, 1.25], [sA - 3, rc + 0.4, 2.2], [sA - 6, rc, 3.4]], 4.2, 4.4, true),
      loopA: leg([[sA - 6, rc, 3.4], [sA - 8, -DEPTH * 0.3, 4.4], [sMid, -DEPTH * 0.75, 5.2], [sB + 6, -DEPTH * 0.35, 4.6], ...turnHome], 4.4, 4.2, true),
      landing: leg([E, [sB - 1, rc, 0.5], [sB - 3.5, rc, 0.03], [sMid, rc, 0], [sPark + 2.2, rc, 0]], 3.2, 0.5, true),
      taxiIn: leg([[sPark + 2.2, rc, 0], [sPark + 1.0, rc + 0.12, 0], [sPark + 0.35, rc + 0.6, 0], [sPark, lPark, 0]], 0.55, 0.4, false),
    };
    const flight = {name: null, at: 0, wait: between(5, 9), want: false, bank: 0, heading: null, blend: 1, from: new THREE.Quaternion()};
    const NEXT = {
      taxiOut: () => 'takeoff',
      takeoff: () => flight.want ? 'turnB' : 'circuit',
      turnB: () => 'flypast',
      circuit: () => flight.want ? 'flypast' : 'landing',
      flypast: () => 'loopA',
      loopA: () => flight.want ? 'flypast' : 'landing',
      landing: () => 'taxiIn',
      taxiIn: () => null,
    };
    plane.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-n.x, n.y));
    const look = new THREE.Matrix4(), qAim = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), aim = new THREE.Vector3();
    function startLeg(name) {
      flight.name = name;
      flight.at = 0;
      flight.from.copy(plane.quaternion);
      flight.blend = 0;
      if (name === 'flypast') flight.want = false;
    }
    function flyPlane(dt) {
      if (!flight.name) {
        flight.wait -= dt;
        if (flight.want) flight.wait = Math.min(flight.wait, 0.6);
        prop.rotation.z += dt * (flight.wait < 1.5 ? 10 : 0);
        if (flight.wait <= 0) startLeg('taxiOut');
        return;
      }
      const lg = LEGS[flight.name];
      const k0 = Math.min(1, flight.at / lg.len);
      const v = lg.v0 + (lg.v1 - lg.v0) * (lg.v1 > lg.v0 ? Math.sqrt(k0) : k0 * k0);
      flight.at += v * dt;
      if (flight.at >= lg.len) {
        const next = NEXT[flight.name]();
        if (next) startLeg(next);
        else { flight.name = null; flight.wait = between(10, 18); }
        return;
      }
      const k = flight.at / lg.len, p = lg.curve.getPointAt(k), tan = lg.curve.getTangentAt(k);
      p.y = Math.max(0, p.y);
      plane.position.copy(p);
      if (p.y < 0.02) tan.y = 0;
      aim.copy(p).add(tan);
      look.lookAt(aim, p, UP);
      qAim.setFromRotationMatrix(look);
      if (flight.blend < 1) {
        flight.blend = Math.min(1, flight.blend + dt / (lg.air ? 0.6 : 1.4));
        plane.quaternion.slerpQuaternions(flight.from, qAim, smooth(flight.blend));
      } else plane.quaternion.copy(qAim);
      const heading = Math.atan2(tan.x, tan.z);
      const rate = flight.heading === null ? 0 : angleDiff(flight.heading, heading) / Math.max(dt, 1e-3);
      flight.heading = heading;
      const target = p.y > 0.4 ? Math.max(-0.75, Math.min(0.75, -rate * 0.55)) : 0;
      flight.bank += (target - flight.bank) * Math.min(1, dt * 2.5);
      body.rotation.z = flight.bank;
      prop.rotation.z += dt * (lg.air ? 45 : 16);
    }

    // ---------- the fjord along the most open board edge ----------
    const MAXD = 3.8, ES = 0.4;
    let fjord = null;
    for (const e of Object.values(kit.edges)) {
      if (e.nx * n.x + e.ny * n.y < -0.7) continue;
      const samples = [];
      for (let t = 0.3; t < e.len - 0.3; t += ES) {
        const {x: ox, y: oy} = e.at(t);
        const depth = edgeDist(ox + e.nx * 0.12, oy + e.ny * 0.12) > 0.08 ? kit.openDepth(e, t, MAXD) : 0;
        samples.push({t, ox, oy, depth});
      }
      let i = 0;
      while (i < samples.length) {
        if (samples[i].depth < 1.4) { i++; continue; }
        let j = i;
        while (j < samples.length && samples[j].depth >= 1.4) j++;
        const part = samples.slice(i, j), score = part.reduce((a, q) => a + q.depth, 0);
        if (part.length * ES >= 6 && (!fjord || score > fjord.score)) fjord = {e, part, score};
        i = j;
      }
    }
    const water = {ferry: null, boat: null, waves: null, wavesList: [], gullsAt: null};
    let saunaSmoke = null;
    if (fjord) {
      const {e, part} = fjord, m = part.length;
      const raw = part.map(q => q.depth);
      const eroded = raw.map((_, k) => Math.min(...raw.slice(Math.max(0, k - 2), k + 3)));
      const depth = eroded.map((_, k) => { const w = eroded.slice(Math.max(0, k - 1), k + 2); return w.reduce((a, b) => a + b, 0) / w.length; });
      const runLen = (m - 1) * ES;
      const taper = k => { const a = k * ES, b = runLen - a; return smooth(Math.min(1, Math.min(a, b) / 1.6)) * 0.85 + 0.15; };
      const inner = depth.map((d, k) => d * taper(k) * between(0.9, 1));
      const P = (k, d) => ({x: part[k].ox + e.nx * d, y: part[k].oy + e.ny * d});
      const shape = scale => {
        const s = new THREE.Shape(), outer = [];
        for (let k = 0; k < m; k++) outer.push(P(k, 0.12));
        const pts = [...outer, ...inner.map((d, k) => P(k, Math.max(0.2, 0.12 + (d - 0.12) * scale))).reverse()];
        pts.forEach((q, k) => k ? s.lineTo(q.x, q.y) : s.moveTo(q.x, q.y));
        return s;
      };
      for (const [scale, color, h] of [[1, '#6d9fc6', 0.016], [0.72, '#2f5f92', 0.022], [0.38, '#22497a', 0.026]]) {
        const w = kit.noCast(mesh(new THREE.ShapeGeometry(shape(scale)), mat(color)));
        w.rotation.x = -Math.PI / 2;
        w.receiveShadow = true;
        kit.place(w, 0, 0, {h});
      }
      for (let k = 0; k < m; k += 2) { const c = P(k, inner[k] / 2); kit.reserve(c.x, c.y, inner[k] / 2 + 0.2); }
      const shore = [];
      for (let k = 0; k < m; k++) if (rng() < 0.55) {
        const q = P(k, inner[k] + between(-0.05, 0.15));
        shore.push({x: q.x, y: q.y, h: 0.03, rot: rng() * 6, scale: [between(0.6, 1.4), between(0.4, 0.9), between(0.6, 1.3)], color: pick(GRANITE)});
      }
      kit.instanced(new THREE.IcosahedronGeometry(0.14, 0), mat('#ffffff'), shore);
      for (let k = 0; k < 26; k++) {
        const i = Math.floor(between(0.08, 0.92) * m), q = P(i, between(0.35, 0.85) * inner[i]);
        water.wavesList.push({x: q.x, y: q.y, rot: Math.atan2(Math.abs(e.nx), Math.abs(e.ny)), ph: rng() * 6});
      }
      water.waves = kit.noCast(kit.instanced(new THREE.BoxGeometry(0.22, 0.008, 0.03), mat('#eaf4fb'), water.wavesList.map(w => ({...w, h: 0.03}))));

      const route = [];
      for (let k = Math.floor(m * 0.2); k <= Math.floor(m * 0.76); k++) route.push(P(k, Math.max(0.45, inner[k] * 0.42)));
      const cum = [0];
      for (let k = 1; k < route.length; k++) cum.push(cum[k - 1] + Math.hypot(route[k].x - route[k - 1].x, route[k].y - route[k - 1].y));
      const ferry = new THREE.Group();
      ferry.add(box(1.2, 0.14, 0.44, mat('#24406b'), 0, 0.07, 0));
      ferry.add(box(1.22, 0.05, 0.46, mat('#fbf7ee'), 0, 0.165, 0));
      ferry.add(box(0.5, 0.2, 0.36, mat('#fbf7ee'), -0.05, 0.29, 0));
      ferry.add(box(0.51, 0.05, 0.37, mat('#3b5266'), -0.05, 0.31, 0));
      ferry.add(box(0.22, 0.12, 0.3, mat('#fbf7ee'), 0.12, 0.45, 0));
      ferry.add(cyl(0.05, 0.06, 0.2, mat('#f0b52e'), -0.18, 0.48, 0, 8));
      ferry.add(cyl(0.052, 0.052, 0.04, mat(INK), -0.18, 0.6, 0, 8));
      for (const [x, z, c] of [[0.43, 0.1, '#e2453c'], [0.43, -0.1, '#3a7be0'], [-0.43, 0.1, '#e9b213']]) ferry.add(box(0.16, 0.08, 0.1, mat(c), x, 0.23, z));
      kit.place(ferry, route[0].x, route[0].y, {h: 0.01});
      water.ferry = {g: ferry, route, cum, at: 0, dir: 1, pause: 2, yaw: 0, total: cum.at(-1)};

      const bi = Math.min(m - 3, Math.floor(m * 0.9)), bp = P(bi, Math.max(0.4, inner[bi] * 0.5));
      const boat = new THREE.Group();
      boat.add(box(0.6, 0.12, 0.24, mat('#b8392f'), 0, 0.06, 0));
      boat.add(box(0.62, 0.03, 0.26, mat('#fbf7ee'), 0, 0.13, 0));
      boat.add(box(0.18, 0.16, 0.18, mat('#fbf7ee'), -0.12, 0.22, 0));
      boat.add(box(0.2, 0.03, 0.2, mat('#2f6fb3'), -0.12, 0.31, 0));
      boat.add(cyl(0.012, 0.012, 0.42, mat('#8a5a36'), 0.12, 0.35, 0, 4));
      boat.add(box(0.22, 0.012, 0.012, mat('#8a5a36'), 0.2, 0.4, 0));
      kit.place(boat, bp.x, bp.y, {h: 0.01, rot: Math.atan2(Math.abs(e.nx), Math.abs(e.ny)) + 0.6});
      water.boat = boat;
      water.gullsAt = bp;

      // The sauna stands on the shore a third of the way along, with a jetty out into the water.
      for (const f of [0.38, 0.62, 0.3, 0.7, 0.5]) {
        const k = Math.floor(m * f), sp = P(k, inner[k] + 0.6);
        if (!isFree(sp.x, sp.y, 0.15) || kit.distToTrack(sp.x, sp.y) < CLEAR + 0.6) continue;
        kit.reserve(sp.x, sp.y, 0.55);
        const sauna = new THREE.Group();
        const log = mat('#6b4a36');
        sauna.add(box(0.58, 0.36, 0.46, log, 0, 0.18, 0));
        for (let r = 0; r < 4; r++) sauna.add(box(0.6, 0.015, 0.48, mat('#57392a'), 0, 0.06 + r * 0.09, 0));
        const roof = mesh(kit.gable, mat('#3f4248'), 0, 0.36, 0);
        roof.scale.set(0.7, 0.26, 0.6);
        sauna.add(roof);
        sauna.add(box(0.12, 0.24, 0.02, mat('#3b2a1f'), 0.12, 0.12, 0.235));
        sauna.add(box(0.1, 0.08, 0.02, mat('#f0c36a', {emissive: '#6a4a10'}), -0.14, 0.22, 0.235));
        sauna.add(box(0.07, 0.24, 0.07, mat('#5b5e63'), -0.18, 0.58, -0.08));
        sauna.add(box(0.42, 0.03, 0.62, mat('#9a7350'), 0.12, 0.05, 0.52));
        for (const x of [-0.04, 0.28]) for (const z of [0.4, 0.78]) sauna.add(cyl(0.02, 0.02, 0.12, mat('#6b4a36'), x, 0.01, z, 4));
        kit.place(sauna, sp.x, sp.y, {rot: faceRot(-e.nx, -e.ny)});
        const chimney = new THREE.Vector3(-0.18, 0.72, -0.08).applyQuaternion(new THREE.Quaternion().setFromAxisAngle(UP, faceRot(-e.nx, -e.ny)));
        saunaSmoke = {x: sp.x + chimney.x, y: sp.y - chimney.z, h: chimney.y, puffs: [...Array(4)].map(() => kit.place(kit.noCast(mesh(new THREE.IcosahedronGeometry(0.07, 0), mat('#f4f1ea', {opacity: 0.75}))), sp.x, sp.y))};
        break;
      }
    }
    const gulls = water.gullsAt ? [...Array(3)].map((_, i) => {
      const g = new THREE.Group();
      const wings = [-1, 1].map(s => { const w = box(0.13, 0.008, 0.04, mat('#fbf9f4'), s * 0.065, 0, 0); g.add(w); return w; });
      g.add(box(0.03, 0.03, 0.09, mat('#fbf9f4'), 0, 0, 0));
      g.userData.noShadow = true;
      kit.place(g, water.gullsAt.x, water.gullsAt.y, {h: 1.8});
      return {g, wings, r: 0.6 + i * 0.25, v: 0.8 + i * 0.2, ph: i * 2.1, h: 1.5 + i * 0.3};
    }) : [];

    // ---------- the elk, by its corner when there is room ----------
    let elkAt = null;
    const elkCorner = track.corners.find(c => c.name === 'Älg');
    if (elkCorner) {
      const sd = elkCorner.turn > 0 ? -1 : 1;
      for (const along of [1.5, -1.5, 2.5, -2.5, 0]) for (const out of [1.6, 2.2, 2.8]) {
        const p = kit.alongTrack(elkCorner.line + along, sd * out);
        if (!elkAt && isFree(p.x, p.y, 0.5)) elkAt = p;
      }
    }
    if (!elkAt) elkAt = kit.freeSpot(0.6);
    kit.reserve(elkAt.x, elkAt.y, 0.5);
    const elk = new THREE.Group();
    const neck = new THREE.Group();
    {
      const coat = mat('#4e3526'), legs = mat('#9a8672'), antler = mat('#e2d3ad');
      elk.add(box(0.24, 0.24, 0.56, coat, 0, 0.5, 0));
      elk.add(box(0.22, 0.12, 0.22, coat, 0, 0.64, 0.12));
      for (const x of [-0.08, 0.08]) for (const z of [-0.2, 0.2]) elk.add(box(0.06, 0.4, 0.06, legs, x, 0.2, z));
      elk.add(box(0.04, 0.06, 0.04, coat, 0, 0.56, -0.29));
      neck.position.set(0, 0.6, 0.26);
      neck.add(box(0.12, 0.14, 0.24, coat, 0, 0, 0.08));
      neck.children[0].rotation.x = -0.4;
      const head = new THREE.Group();
      head.position.set(0, 0.06, 0.22);
      head.add(box(0.12, 0.13, 0.24, coat, 0, 0, 0.06));
      head.add(box(0.11, 0.11, 0.1, mat('#3f2b1f'), 0, -0.03, 0.2));
      head.add(box(0.03, 0.08, 0.04, coat, 0, -0.1, 0.02));
      for (const s of [-1, 1]) {
        const palm = box(0.24, 0.025, 0.13, antler, s * 0.16, 0.12, -0.02);
        palm.rotation.z = s * 0.35;
        head.add(palm);
        for (const z of [-0.05, 0.03]) { const tine = box(0.025, 0.07, 0.025, antler, s * 0.25, 0.18, z); tine.rotation.z = s * 0.3; head.add(tine); }
        head.add(box(0.05, 0.06, 0.02, coat, s * 0.07, 0.08, -0.04));
      }
      neck.add(head);
      elk.add(neck);
    }
    const elkTrack = kit.distToTrack(elkAt.x, elkAt.y);
    kit.place(elk, elkAt.x, elkAt.y, {rot: rng() * 6, scale: elkTrack > 1.4 ? 1 : 0.85});

    // ---------- snowy granite hills at the far edges ----------
    const grid = [];
    for (let x = ground.minX + 0.5; x < ground.maxX; x += 0.5) for (let y = ground.minY + 0.5; y < ground.maxY; y += 0.5) {
      if (edgeDist(x, y) <= 4.5) grid.push({x, y});
    }
    for (let i = 0; i < 6; i++) {
      let best = null;
      for (const g of grid) {
        const r = kit.room(g.x, g.y, 1.0);
        if (r < 1.0 || edgeDist(g.x, g.y) > Math.min(r, 2.2) + 1.2) continue;
        if (!best || r > best.r) best = {...g, r};
      }
      if (!best) break;
      const r = Math.min(best.r, 2.2) - 0.1;
      kit.reserve(best.x, best.y, r + 0.1);
      const hill = new THREE.Group();
      const peaks = [[0, 0, r, Math.min(3.6, r * between(1.25, 1.6))]];
      for (let k = 0; k < 2; k++) {
        const a = rng() * 6.28, d = r * 0.45, rr = r * between(0.45, 0.6);
        peaks.push([Math.cos(a) * d, Math.sin(a) * d, rr, Math.min(3.2, rr * between(1.3, 1.8))]);
      }
      for (const [px, pz, pr, ph] of peaks) {
        const tone = pick(GRANITE);
        const cone = mesh(new THREE.ConeGeometry(pr, ph, 7), mat(tone), px, ph / 2, pz);
        cone.rotation.y = rng() * 6;
        hill.add(cone);
        const f = 0.34;
        const cap = mesh(new THREE.ConeGeometry(pr * f * 1.05, ph * f * 1.02, 7), mat('#f7f9fb'), px, ph - ph * f / 2 + 0.005, pz);
        cap.rotation.y = cone.rotation.y;
        hill.add(cap);
      }
      kit.place(hill, best.x, best.y, {rot: rng() * 6});
    }

    // ---------- Falu cabins ----------
    for (const p of kit.scatter(16, {min: 1.35, max: 4.5, spacing: 1.5})) {
      const e = 0.05, gx = kit.distToTrack(p.x + e, p.y) - kit.distToTrack(p.x - e, p.y), gy = kit.distToTrack(p.x, p.y + e) - kit.distToTrack(p.x, p.y - e);
      const w = between(0.7, 1.0);
      cabins.push({x: p.x, y: p.y, rot: faceRot(-gx, -gy) + between(-0.25, 0.25), w, d: between(0.5, 0.6), h: between(0.38, 0.44), rh: between(0.24, 0.32), roof: pick(ROOFS)});
      kit.reserve(p.x, p.y, 0.55);
    }
    const unit = new THREE.BoxGeometry(1, 1, 1);
    function parts(geo, material, fn, cast = true) {
      const list = [];
      for (const it of cabins) for (const q of fn(it)) {
        const c = Math.cos(it.rot), s = Math.sin(it.rot);
        list.push({x: it.x + q.x * c + q.z * s, y: it.y + q.x * s - q.z * c, h: q.y, rot: it.rot, scale: q.scale, color: q.color});
      }
      const im = kit.instanced(geo, material, list);
      if (!cast) im.userData.noCast = true;
      return im;
    }
    const front = it => it.d / 2 + 0.012;
    parts(unit, mat(FALU), it => [{x: 0, y: it.h / 2, z: 0, scale: [it.w, it.h, it.d]}]);
    parts(kit.gable, mat('#ffffff'), it => [{x: 0, y: it.h, z: 0, scale: [it.w + 0.14, it.rh, it.d + 0.16], color: it.roof}]);
    parts(unit, mat(TRIM), it => [
      ...[-1, 1].flatMap(sx => [-1, 1].map(sz => ({x: sx * it.w / 2, y: it.h / 2, z: sz * it.d / 2, scale: [0.05, it.h, 0.05]}))),
      ...[-1, 1].map(sz => ({x: 0, y: it.h + 0.01, z: sz * (it.d / 2 + 0.08), scale: [it.w + 0.16, 0.035, 0.03]})),
      ...[-1, 1].map(sx => ({x: sx * it.w * 0.29, y: it.h * 0.56, z: front(it), scale: [0.17, 0.17, 0.03]})),
      {x: 0, y: it.h * 0.56, z: -front(it), scale: [0.17, 0.17, 0.03]},
      {x: 0, y: 0.15, z: front(it), scale: [0.16, 0.3, 0.03]},
    ]);
    parts(unit, mat('#3b5266'), it => [
      ...[-1, 1].map(sx => ({x: sx * it.w * 0.29, y: it.h * 0.56, z: front(it), scale: [0.1, 0.1, 0.035]})),
      {x: 0, y: it.h * 0.56, z: -front(it), scale: [0.1, 0.1, 0.035]},
    ], false);
    parts(unit, mat('#2e5a46'), it => [{x: 0, y: 0.135, z: front(it), scale: [0.105, 0.26, 0.035]}], false);
    parts(unit, mat('#8a4a3a'), it => [{x: it.w * 0.22, y: it.h + it.rh * 0.6, z: -it.d * 0.12, scale: [0.08, it.rh * 0.8, 0.08]}]);
    const club = cabins.find(c => c.club);
    if (club) {
      const sign = kit.label('FLYGKLUBB', {size: 0.12, color: '#fffaf1', bg: FALU});
      const c = Math.cos(club.rot), s = Math.sin(club.rot), z = club.d / 2 + 0.03;
      kit.place(sign, club.x + z * s, club.y - z * c, {h: club.h - 0.05, rot: club.rot});
    }

    // Flag poles with long pennants beside a few cabins.
    const pennants = [];
    for (const it of cabins.filter(c => !c.club).slice(0, 4)) {
      const c = Math.cos(it.rot), s = Math.sin(it.rot), lx = it.w / 2 + 0.3, lz = it.d / 2 + 0.15;
      const x = it.x + lx * c + lz * s, y = it.y + lx * s - lz * c;
      if (kit.distToTrack(x, y) < CLEAR) continue;
      const pole = new THREE.Group();
      pole.add(cyl(0.012, 0.016, 1.0, mat('#fbf7ee'), 0, 0.5, 0, 5));
      const flag = new THREE.Group();
      flag.position.y = 0.95;
      const pen = mesh(new THREE.ConeGeometry(0.035, 0.42, 4), mat('#2f6fb3'), 0.21, 0, 0);
      pen.rotation.z = -Math.PI / 2;
      flag.add(pen);
      const stripe2 = mesh(new THREE.ConeGeometry(0.018, 0.3, 4), mat('#f0c33a'), 0.17, 0, 0);
      stripe2.rotation.z = -Math.PI / 2;
      stripe2.scale.set(1, 1, 1.2);
      flag.add(stripe2);
      pole.add(flag);
      kit.place(pole, x, y);
      pennants.push({flag, ph: rng() * 6});
    }

    // ---------- birch woods with a few dark spruces ----------
    const woods = [];
    for (let tries = 0; tries < 400 && woods.length < 10; tries++) {
      const x = between(ground.minX + 1, ground.maxX - 1), y = between(ground.minY + 1, ground.maxY - 1);
      if (!isFree(x, y, 0.6) || woods.some(w => Math.hypot(w.x - x, w.y - y) < 4.5)) continue;
      woods.push({x, y, spruce: woods.length % 4 === 3 ? 0.7 : 0.12});
    }
    const birches = [], spruces = [];
    for (const p of kit.scatter(460, {min: 1.2, spacing: 0.5})) {
      let w = 0, near = null;
      for (const c of woods) { const q = Math.exp(-((c.x - p.x) ** 2 + (c.y - p.y) ** 2) / (2 * 2.3 * 2.3)); if (q > w) { w = q; near = c; } }
      if (rng() > w * 1.15 - 0.04) continue;
      const t = {...p, s: between(0.75, 1.25), rot: rng() * 6};
      (near && rng() < near.spruce ? spruces : birches).push(t);
    }
    kit.instanced(new THREE.CylinderGeometry(0.032, 0.042, 0.72, 5), mat('#f3f1ea'), birches.map(t => ({x: t.x, y: t.y, h: 0.36 * t.s, scale: t.s})));
    kit.instanced(new THREE.BoxGeometry(0.095, 0.022, 0.095), mat('#2f2c2a'), birches.flatMap(t => [0.18, 0.34, 0.5].filter(() => rng() < 0.75).map(f => ({x: t.x, y: t.y, h: f * t.s, rot: rng() * 6, scale: [t.s, 1, t.s]})))).userData.noCast = true;
    kit.instanced(new THREE.IcosahedronGeometry(0.24, 0), mat('#ffffff'), birches.map(t => ({x: t.x, y: t.y, h: 0.82 * t.s, rot: t.rot, scale: [t.s, t.s * 1.4, t.s], color: pick(BIRCH)})));
    kit.instanced(new THREE.IcosahedronGeometry(0.16, 0), mat('#ffffff'), birches.filter(() => rng() < 0.6).map(t => ({x: t.x + 0.12 * t.s, y: t.y + 0.05, h: 0.62 * t.s, rot: t.rot, scale: [t.s, t.s * 1.3, t.s], color: pick(BIRCH)})));
    kit.instanced(new THREE.CylinderGeometry(0.035, 0.045, 0.2, 5), mat('#6b4a36'), spruces.map(t => ({x: t.x, y: t.y, h: 0.1 * t.s, scale: t.s})));
    for (const [r, hh, at] of [[0.3, 0.5, 0.42], [0.23, 0.42, 0.68], [0.15, 0.32, 0.92]]) {
      kit.instanced(new THREE.ConeGeometry(r, hh, 7), mat('#ffffff'), spruces.map(t => ({x: t.x, y: t.y, h: at * t.s, rot: t.rot, scale: t.s, color: SPRUCE[Math.floor(t.rot) % SPRUCE.length]})));
    }

    // ---------- granite boulders, lupines, grass ----------
    const rocks = kit.scatter(55, {min: 1.15, spacing: 0.8});
    kit.instanced(new THREE.IcosahedronGeometry(0.18, 0), mat('#ffffff'), rocks.map(p => ({...p, h: 0.06, rot: rng() * 6, scale: [between(0.6, 1.6), between(0.45, 1.0), between(0.6, 1.4)], color: pick(GRANITE)})));
    const lupines = kit.scatter(170, {min: 1.0, max: 2.4, spacing: 0.3});
    kit.instanced(new THREE.ConeGeometry(0.035, 0.24, 5), mat('#ffffff'), lupines.map(p => ({...p, h: 0.14, rot: rng() * 6, scale: between(0.7, 1.3), color: pick(LUPINE)}))).userData.noCast = true;
    const tufts = kit.scatter(460, {spacing: 0.25});
    kit.instanced(new THREE.ConeGeometry(0.045, 0.12, 4), mat('#ffffff'), tufts.map(p => ({...p, h: 0.055, rot: rng() * 6, scale: between(0.6, 1.4), color: pick(GRASS)}))).userData.noCast = true;

    // ---------- animation ----------
    const dummy = new THREE.Object3D();
    const windBase = rng() * 6.28;
    const windYaw = t => windBase + Math.sin(t * 0.11) * 0.5 + Math.sin(t * 0.53) * 0.15;
    let elkPhase = rng() * 10;
    return {
      update(dt, time) {
        dt = Math.min(dt, 0.1);
        const wy = windYaw(time), wx = Math.cos(wy), wz = -Math.sin(wy);
        flyPlane(dt);
        if (beacon) beacon.rotation.y = time * 2.4;
        sock.rotation.y = wy;
        sock.rotation.z = -0.12 + Math.sin(time * 1.7) * 0.05;
        sockBody.rotation.x = Math.sin(time * 6.3) * 0.12;
        for (const p of pennants) {
          p.flag.rotation.y = wy + Math.sin(time * 3 + p.ph) * 0.18;
          p.flag.rotation.x = Math.sin(time * 5 + p.ph) * 0.25;
        }
        const f = water.ferry;
        if (f) {
          if (f.pause > 0) {
            f.pause -= dt;
            if (f.pause <= 0) f.dir = f.at <= 0 ? 1 : -1;
          } else {
            f.at += f.dir * 0.35 * dt;
            if (f.at <= 0 || f.at >= f.total) { f.at = Math.max(0, Math.min(f.total, f.at)); f.pause = 4; }
          }
          let k = 1;
          while (k < f.cum.length - 1 && f.cum[k] < f.at) k++;
          const a = f.route[k - 1], b = f.route[k], q = Math.min(1, Math.max(0, (f.at - f.cum[k - 1]) / Math.max(1e-6, f.cum[k] - f.cum[k - 1])));
          const heading = (f.dir > 0 ? 0 : Math.PI) + Math.atan2(b.y - a.y, b.x - a.x);
          f.yaw += angleDiff(f.yaw, heading) * Math.min(1, dt * 0.8);
          f.g.position.set(a.x + (b.x - a.x) * q, 0.01 + Math.sin(time * 1.3) * 0.012, -(a.y + (b.y - a.y) * q));
          f.g.rotation.set(Math.sin(time * 1.1) * 0.025, f.yaw, 0);
        }
        if (water.boat) {
          water.boat.position.y = 0.01 + Math.sin(time * 1.6 + 1) * 0.015;
          water.boat.rotation.x = Math.sin(time * 1.2) * 0.05;
        }
        if (water.waves) {
          water.wavesList.forEach((w, i) => {
            const k = 0.5 + 0.5 * Math.sin(time * 1.4 + w.ph);
            dummy.position.set(w.x, 0.03, -w.y);
            dummy.rotation.set(0, w.rot, 0);
            dummy.scale.set(0.4 + k * 0.9, 1, 1);
            dummy.updateMatrix();
            water.waves.setMatrixAt(i, dummy.matrix);
          });
          water.waves.instanceMatrix.needsUpdate = true;
        }
        for (const g of gulls) {
          const a = time * g.v + g.ph;
          g.g.position.set(water.gullsAt.x + Math.cos(a) * g.r, g.h + Math.sin(time * 0.7 + g.ph) * 0.1, -(water.gullsAt.y + Math.sin(a) * g.r));
          g.g.rotation.y = -a;
          const flap = Math.sin(time * 7 + g.ph) * 0.45;
          g.wings[0].rotation.z = -flap;
          g.wings[1].rotation.z = flap;
        }
        if (saunaSmoke) saunaSmoke.puffs.forEach((p, i) => {
          const k = (time * 0.35 + i / saunaSmoke.puffs.length) % 1;
          p.position.set(saunaSmoke.x + wx * k * 0.5, saunaSmoke.h + k * 0.8, -saunaSmoke.y + wz * k * 0.5);
          p.scale.setScalar(0.6 + k * 1.6);
        });
        elkPhase += dt;
        const cycle = (elkPhase % 9) / 9, down = cycle < 0.55 ? smooth(Math.min(1, cycle / 0.12)) : 1 - smooth(Math.min(1, (cycle - 0.55) / 0.1));
        neck.rotation.x = -0.15 + down * 0.95 + (down > 0.9 ? Math.sin(time * 4) * 0.04 : 0);
        neck.rotation.y = down < 0.2 ? Math.sin(time * 0.6) * 0.35 : 0;
      },
      onEvent(e) {
        if (e.type === 'cross' || e.type === 'finish' || e.type === 'over') flight.want = true;
      },
    };
  },
};

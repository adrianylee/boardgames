// Schwarzwald Ring: clumps of dark pines, a ruined castle on a rocky knoll, a striped hot-air balloon, low fog
// wisps, a timber-framed village round a spinning carousel, a stream under a stone bridge with a watermill and a
// waterfall off the plinth, a cuckoo-clock chalet, and deer in the clearings.
const PINES = ['#2f5d3a', '#26503a', '#3a6b43', '#1f4630', '#355f3b', '#44713f'];
const MOSS = ['#5d8a45', '#6f9a4c', '#4d7a3d', '#7fa356'];
const ROCK = ['#87877f', '#76766f', '#94938a', '#6b6b66'];
const ROOFS = ['#7a3b2a', '#5a4a44', '#8e4a32', '#6b3a2e'];
const CANDY = ['#e2453c', '#e9b213', '#3a7be0', '#ee6fab', '#43a84a', '#1fb0bb'];
const WOOD = '#4a3326';

export default {
  id: 'forest',
  palette: {
    sky: ['#8dbad6', '#c6dcdc', '#e8e4cf'],
    fog: '#d3ddd3',
    grass: '#4b7d42', soil: '#7a5a3c', base: '#5a4434',
    verge: '#93ad66',
    asphalt: '#4f4b48', line: '#fffaf0',
    kerb: ['#c8402f', '#fffaf1'],
    accent: '#2e6a4a',
  },

  build(kit) {
    const {THREE, rng, mat, ground, track, between, pick, mesh, box, cyl, ico, prism, toward, stripes, canvasTex} = kit;
    const L = track.length;
    const paint = mat('#ffffff', {vertexColors: true});
    function faceTrack(x, y) {
      const c = track.at(kit.closestD(x, y));
      return toward(x, y, c.x, c.y);
    }
    const frameMat = new THREE.MeshStandardMaterial({roughness: 0.85, metalness: 0, flatShading: true, map: canvasTex(128, 128, (g, w) => {
      g.fillStyle = '#f4ead6'; g.fillRect(0, 0, w, w);
      g.fillStyle = '#6d8fa6';
      for (const [x, y] of [[20, 76], [86, 76], [86, 16]]) g.fillRect(x, y, 22, 26);
      g.fillStyle = '#d8463a';
      for (const x of [18, 84]) g.fillRect(x, 102, 26, 6);
      g.fillStyle = WOOD;
      for (const y of [0, 60, 121]) g.fillRect(0, y, w, 7);
      for (const x of [0, 60, 121]) g.fillRect(x, 0, 7, w);
      g.strokeStyle = WOOD; g.lineWidth = 6;
      g.beginPath(); g.moveTo(6, 60); g.lineTo(60, 6); g.moveTo(6, 6); g.lineTo(60, 60); g.stroke();
    })});
    function house(w, d, h, roof) {
      const g = new THREE.Group();
      g.add(box(w, h, d, frameMat, 0, h / 2, 0));
      g.add(prism(w + 0.12, h * 0.7, d + 0.16, mat(roof), 0, h, 0));
      g.add(box(0.1, 0.25, 0.1, mat('#8d8a82'), w * 0.25, h + h * 0.45, d * 0.12));
      return g;
    }

    // ---------- the ruined castle on its knoll, in the biggest open spot ----------
    const keepSpot = kit.freeSpot(3.4);
    const R = Math.max(1.2, Math.min(3, keepSpot.r - 0.2));
    kit.reserve(keepSpot.x, keepSpot.y, R + 0.1);
    const castle = new THREE.Group();
    let top = 0, rb = R;
    [0.35, 0.3, 0.24].forEach((th, i) => {
      const rt = rb * between(0.76, 0.86);
      const m = cyl(rt, rb, th, mat(ROCK[i]), 0, top + th / 2, 0, 7);
      m.rotation.y = rng() * 6;
      castle.add(m);
      top += th;
      for (let k = 0; k < 5; k++) {
        const a = rng() * 6.28, q = (rt + rb) / 2;
        castle.add(ico(between(0.1, 0.18), mat(pick(MOSS)), Math.cos(a) * q, top, Math.sin(a) * q));
      }
      rb = rt;
    });
    castle.add(cyl(rb * 0.98, rb, 0.04, mat('#5f8a45'), 0, top + 0.02, 0, 7));
    top += 0.04;
    const stone = mat('#a59f92'), darkStone = mat('#8a857a'), slit = mat('#2e2a24');
    const cw = rb * 0.74, N = 6, merlons = [], broken = Math.floor(rng() * N);
    const corners = [...Array(N)].map((_, i) => ({x: Math.cos(i / N * Math.PI * 2) * cw, z: Math.sin(i / N * Math.PI * 2) * cw}));
    for (let i = 0; i < N; i++) {
      if (i === broken) continue;
      const a = corners[i], b = corners[(i + 1) % N], len = Math.hypot(b.x - a.x, b.z - a.z), rot = -Math.atan2(b.z - a.z, b.x - a.x);
      const ruined = rng() < 0.35, hw = ruined ? between(0.15, 0.3) : between(0.4, 0.6);
      const wall = box(len, hw, 0.14, i % 2 ? stone : darkStone, (a.x + b.x) / 2, top + hw / 2, (a.z + b.z) / 2);
      wall.rotation.y = rot;
      castle.add(wall);
      if (ruined) continue;
      for (let k = 0; k < Math.floor(len / 0.16); k += 2) {
        const f = (k + 0.5) / Math.floor(len / 0.16);
        merlons.push({x: a.x + (b.x - a.x) * f, y: -(a.z + (b.z - a.z) * f), h: top + hw + 0.04, rot});
      }
    }
    corners.forEach((c, i) => {
      if (i % 3 === 1) return;
      const th = i === broken ? 0.45 : between(0.8, 1.25);
      castle.add(cyl(0.22, 0.27, th, stone, c.x, top + th / 2, c.z));
      castle.add(box(0.03, 0.14, 0.03, slit, c.x + 0.25 * Math.cos(Math.atan2(c.z, c.x)), top + th * 0.6, c.z + 0.25 * Math.sin(Math.atan2(c.z, c.x))));
      if (i === broken) return;
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * Math.PI * 2;
        if (rng() < 0.25) continue;
        merlons.push({x: c.x + Math.cos(a) * 0.21, y: -(c.z + Math.sin(a) * 0.21), h: top + th + 0.04, rot: -a});
      }
    });
    const keepH = Math.min(1.5, 0.8 + R * 0.25);
    castle.add(box(0.72, keepH, 0.72, darkStone, cw * 0.15, top + keepH / 2, -cw * 0.1));
    castle.add(box(0.3, 0.28, 0.3, darkStone, cw * 0.15 - 0.2, top + keepH + 0.14, -cw * 0.1 - 0.2));
    castle.add(box(0.2, 0.14, 0.2, darkStone, cw * 0.15 + 0.24, top + keepH + 0.07, -cw * 0.1 + 0.22));
    for (const [dx, dz] of [[0, 0.37], [0.37, 0], [0, -0.37], [-0.37, 0]]) castle.add(box(dz ? 0.06 : 0.02, 0.18, dz ? 0.02 : 0.06, slit, cw * 0.15 + dx, top + keepH * 0.65, -cw * 0.1 + dz));
    kit.instanced(new THREE.BoxGeometry(0.08, 0.08, 0.1), stone, merlons, castle);
    for (let i = 0; i < 9; i++) {
      const a = rng() * 6.28, r = cw * between(0.85, 1.1);
      castle.add(ico(between(0.08, 0.14), mat(pick(MOSS)), Math.cos(a) * r, top + between(0.05, 0.35), Math.sin(a) * r));
    }
    kit.place(castle, keepSpot.x, keepSpot.y, {rot: rng() * 6});
    const boulders = [];
    for (let i = 0; i < 14; i++) {
      const a = rng() * 6.28, r = R * between(0.95, 1.15);
      boulders.push({x: keepSpot.x + Math.cos(a) * r, y: keepSpot.y + Math.sin(a) * r, h: 0.08, rot: rng() * 6, scale: between(0.6, 1.4), color: pick(ROCK)});
    }
    kit.instanced(new THREE.IcosahedronGeometry(0.2, 0), mat('#ffffff'), boulders);
    const crows = [...Array(4)].map((_, i) => {
      const g = new THREE.Group();
      g.add(box(0.05, 0.04, 0.14, mat('#2e2a24')));
      const wings = box(0.3, 0.01, 0.07, mat('#3b3430'));
      g.add(wings);
      g.userData.noShadow = true;
      kit.place(g, keepSpot.x, keepSpot.y, {h: 3});
      return {g, wings, phase: i * 1.57, r: between(0.9, 1.5)};
    });

    // ---------- the village and carousel at the Karussell hairpin ----------
    const sq = kit.byCorner('Karussell', 0.85);
    kit.place(kit.noCast(cyl(0.95, 0.95, 0.01, mat('#bcb09a'), 0, 0.005, 0, 14)), sq.x, sq.y);
    const carousel = new THREE.Group();
    carousel.add(cyl(0.7, 0.74, 0.1, mat('#f3e6c8'), 0, 0.05, 0, 12));
    const spinner = new THREE.Group();
    carousel.add(spinner);
    spinner.add(cyl(0.66, 0.66, 0.04, mat('#c8402f'), 0, 0.12, 0, 12));
    spinner.add(cyl(0.08, 0.08, 0.8, mat('#e9b213'), 0, 0.5, 0, 8));
    spinner.add(cyl(0.8, 0.8, 0.08, mat('#e9b213'), 0, 0.8, 0, 12));
    spinner.add(mesh(stripes(new THREE.ConeGeometry(0.82, 0.44, 12), ['#e2453c', '#fffaf1'], 12), paint, 0, 1.06, 0));
    spinner.add(ico(0.07, mat('#e9b213'), 0, 1.32, 0));
    const horses = CANDY.map((color, i) => {
      const a = i / CANDY.length * Math.PI * 2;
      spinner.add(cyl(0.012, 0.012, 0.66, mat('#e9b213'), Math.cos(a) * 0.5, 0.46, Math.sin(a) * 0.5, 4));
      const h = new THREE.Group();
      h.position.set(Math.cos(a) * 0.5, 0.36, Math.sin(a) * 0.5);
      h.rotation.y = -a;
      h.add(box(0.07, 0.08, 0.2, mat(color), 0, 0, 0), box(0.05, 0.1, 0.06, mat(color), 0, 0.07, 0.1), box(0.08, 0.03, 0.1, mat('#fffaf1'), 0, 0.05, -0.02));
      spinner.add(h);
      return h;
    });
    kit.place(carousel, sq.x, sq.y);
    let houses = 0;
    for (let i = 0; i < 24 && houses < 6; i++) {
      const a = i * 2.4 + rng() * 0.4, dist = between(1.55, 2.5), x = sq.x + Math.cos(a) * dist, y = sq.y + Math.sin(a) * dist;
      if (!kit.isFree(x, y, 0.5)) continue;
      kit.reserve(x, y, 0.5);
      kit.place(house(between(0.6, 0.8), between(0.5, 0.6), between(0.45, 0.65), pick(ROOFS)), x, y, {rot: toward(x, y, sq.x, sq.y)});
      houses++;
    }
    let maypole = null;
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2, x = sq.x + Math.cos(a) * 1.15, y = sq.y + Math.sin(a) * 1.15;
      if (kit.isFree(x, y, 0.15) && (!maypole || kit.distToTrack(x, y) > maypole.d)) maypole = {x, y, d: kit.distToTrack(x, y)};
    }
    if (maypole) {
      kit.reserve(maypole.x, maypole.y, 0.15);
      const mp = new THREE.Group();
      mp.add(mesh(stripes(new THREE.CylinderGeometry(0.035, 0.05, 2.2, 8), ['#3a7be0', '#fffaf1'], 8), paint, 0, 1.1, 0));
      const wreath = mesh(new THREE.TorusGeometry(0.2, 0.04, 4, 10), mat('#3f6b3a'), 0, 1.75, 0);
      wreath.rotation.x = Math.PI / 2;
      mp.add(wreath, mesh(new THREE.ConeGeometry(0.12, 0.35, 6), mat('#3a6b43'), 0, 2.35, 0));
      kit.place(mp, maypole.x, maypole.y);
    }

    // ---------- the stream, its stone bridge, a watermill and a waterfall off the plinth edge ----------
    const mill = track.corners.find(c => c.name === 'Mühle'), bridge = track.corners.find(c => c.name === 'Brücke');
    const crossD = mill && bridge ? (mill.line + bridge.line) / 2 : L * 0.25;
    function arm(sign) {
      const c = kit.alongTrack(crossD, 0), pts = [{x: c.x, y: c.y}], phase = rng() * 6;
      let x = c.x, y = c.y, h = c.angle + sign * Math.PI / 2, edge = false;
      const probe = a => kit.distToTrack(x + Math.cos(a) * 0.7, y + Math.sin(a) * 0.7);
      for (let s = 0; s < 16; s += 0.25) {
        if (s > 1.5) {
          const l = probe(h + 0.4), r = probe(h - 0.4);
          h += Math.min(l, r) < 2.4 ? (l > r ? 0.14 : -0.14) : Math.sin(s * 0.8 + phase) * 0.1;
        }
        const nx = x + Math.cos(h) * 0.25, ny = y + Math.sin(h) * 0.25;
        if (nx < ground.minX + 0.12 || nx > ground.maxX - 0.12 || ny < ground.minY + 0.12 || ny > ground.maxY - 0.12) { edge = true; break; }
        if (s > 1.5 && (kit.distToTrack(nx, ny) < 1.3 || kit.reserved(nx, ny, 0.3))) break;
        x = nx; y = ny;
        pts.push({x, y});
      }
      return {pts, edge, sign};
    }
    const arms = [arm(1), arm(-1)];
    const stream = [...arms[0].pts.slice(1).reverse(), ...arms[1].pts];
    {
      const pos = [], idx = [];
      stream.forEach((p, i) => {
        const a = stream[Math.min(i + 1, stream.length - 1)], b = stream[Math.max(i - 1, 0)];
        const tx = a.x - b.x, ty = a.y - b.y, n = Math.hypot(tx, ty) || 1, w = 0.2 + Math.sin(i * 0.7) * 0.03;
        pos.push(p.x - ty / n * w, 0.008, -(p.y + tx / n * w), p.x + ty / n * w, 0.008, -(p.y - tx / n * w));
        if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      kit.group.add(kit.noCast(new THREE.Mesh(g, new THREE.MeshStandardMaterial({color: '#4f8fb8', roughness: 0.5, metalness: 0, side: THREE.DoubleSide}))));
      const pebbles = [];
      stream.forEach((p, i) => {
        if (i % 2 || kit.distToTrack(p.x, p.y) < 1.2) return;
        const q = stream[Math.min(i + 1, stream.length - 1)], a = Math.atan2(q.y - p.y, q.x - p.x), side = i % 4 ? 1 : -1;
        pebbles.push({x: p.x - Math.sin(a) * 0.26 * side, y: p.y + Math.cos(a) * 0.26 * side, h: 0.03, rot: rng() * 6, scale: between(0.4, 0.9), color: pick(ROCK)});
      });
      kit.instanced(new THREE.IcosahedronGeometry(0.1, 0), mat('#ffffff'), pebbles);
      for (let i = 0; i < stream.length; i += 2) {
        const p = stream[i];
        if (kit.distToTrack(p.x, p.y) > 1.2) kit.reserve(p.x, p.y, 0.32);
      }
    }
    const streamCum = [0];
    for (let i = 1; i < stream.length; i++) streamCum.push(streamCum[i - 1] + Math.hypot(stream[i].x - stream[i - 1].x, stream[i].y - stream[i - 1].y));
    const streamLen = streamCum.at(-1);
    function onStream(s) {
      let i = 1;
      while (i < stream.length - 1 && streamCum[i] < s) i++;
      const a = stream[i - 1], b = stream[i], f = (s - streamCum[i - 1]) / Math.max(1e-6, streamCum[i] - streamCum[i - 1]);
      return {x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f};
    }
    const flecks = [...Array(10)].map((_, i) => ({m: kit.place(kit.noCast(box(0.08, 0.006, 0.03, mat('#e6f2f6'))), 0, 0, {h: 0.014}), s: i / 10 * streamLen}));
    for (const lat of [-1.03, 1.03]) {
      const p = kit.alongTrack(crossD, lat);
      kit.place(box(0.95, 0.16, 0.1, mat('#9c978c')), p.x, p.y, {h: 0.08, rot: p.angle});
      kit.place(box(1.02, 0.04, 0.14, mat('#b8b2a5')), p.x, p.y, {h: 0.18, rot: p.angle});
      for (const along of [-0.5, 0.5]) {
        const q = kit.alongTrack(crossD + along, lat);
        kit.place(box(0.16, 0.26, 0.16, mat('#8d8a82')), q.x, q.y, {h: 0.13, rot: q.angle});
      }
    }
    let wheel = null;
    {
      const long = arms[0].pts.length > arms[1].pts.length ? arms[0].pts : arms[1].pts;
      outer: for (let i = Math.floor(long.length * 0.35); i < long.length - 2; i += 2) {
        const p = long[i], q = long[i + 1], a = Math.atan2(q.y - p.y, q.x - p.x);
        for (const side of [1, -1]) {
          const nx = -Math.sin(a) * side, ny = Math.cos(a) * side, hx = p.x + nx * 0.85, hy = p.y + ny * 0.85;
          if (!kit.isFree(hx, hy, 0.45)) continue;
          kit.reserve(hx, hy, 0.45);
          kit.place(house(0.75, 0.6, 0.6, '#5a4a44'), hx, hy, {rot: toward(hx, hy, p.x, p.y)});
          const w = new THREE.Group();
          w.add(cyl(0.05, 0.05, 0.12, mat(WOOD), 0, 0, 0, 6));
          w.children[0].rotation.x = Math.PI / 2;
          for (let k = 0; k < 8; k++) {
            const paddle = box(0.06, 0.16, 0.1, mat('#7a5a3c'), Math.cos(k / 8 * 6.283) * 0.24, Math.sin(k / 8 * 6.283) * 0.24, 0);
            paddle.rotation.z = k / 8 * 6.283 + Math.PI / 2;
            w.add(paddle);
          }
          const rimL = mesh(new THREE.TorusGeometry(0.27, 0.02, 4, 12), mat(WOOD), 0, 0, 0.05), rimR = rimL.clone();
          rimR.position.z = -0.05;
          w.add(rimL, rimR);
          const holder = new THREE.Group();
          holder.add(w);
          w.position.y = 0.26;
          kit.place(holder, p.x + nx * 0.35, p.y + ny * 0.35, {rot: a});
          wheel = w;
          break outer;
        }
      }
    }
    const foam = [];
    for (const {pts, edge} of arms) {
      if (!edge) continue;
      const e = pts.at(-1);
      const gaps = [[e.x - ground.minX, -1, 0], [ground.maxX - e.x, 1, 0], [e.y - ground.minY, 0, -1], [ground.maxY - e.y, 0, 1]].sort((a, b) => a[0] - b[0]);
      const [gap, nx, ny] = gaps[0];
      const x = e.x + nx * (gap + 0.02), y = e.y + ny * (gap + 0.02), rot = nx ? Math.PI / 2 : 0;
      kit.place(kit.noCast(box(0.4, 1.5, 0.05, mat('#7fb6d2'))), x, y, {h: -0.75, rot});
      for (let k = 0; k < 4; k++) foam.push({m: kit.place(kit.noCast(ico(0.12, mat('#f4fafc'))), x + nx * 0.1 + (ny ? (k - 1.5) * 0.12 : 0), y + ny * 0.1 + (nx ? (k - 1.5) * 0.12 : 0), {h: -1.45}), k});
    }

    // ---------- the cuckoo-clock chalet ----------
    const ch = kit.byCorner('Hexenkessel', 0.95);
    const chalet = new THREE.Group();
    const darkWood = mat('#6b4630');
    chalet.add(box(1.3, 0.5, 1.0, mat('#8d8a82'), 0, 0.25, 0));
    chalet.add(box(1.15, 0.85, 0.9, darkWood, 0, 0.925, 0));
    const roof = prism(1.25, 0.75, 1.75, mat('#3b2a20'), 0, 1.35, 0);
    roof.rotation.y = Math.PI / 2;
    const gable = prism(0.9, 0.62, 1.15, darkWood, 0, 1.35, 0);
    gable.rotation.y = Math.PI / 2;
    chalet.add(roof, gable);
    chalet.add(box(1.4, 0.05, 0.28, mat('#8a5a36'), 0, 0.66, 0.59), box(1.4, 0.12, 0.03, mat('#c98a4f'), 0, 0.75, 0.72));
    for (let k = 0; k < 6; k++) chalet.add(ico(0.05, mat(k % 2 ? '#e2453c' : '#ee6fab'), -0.55 + k * 0.22, 0.84, 0.69));
    for (let k = 0; k < 3; k++) chalet.add(ico(0.09, mat('#3f6b3a'), (k - 1) * 0.2, 2.1 - Math.abs(k - 1) * 0.08, 0.6));
    const face = mesh(new THREE.CircleGeometry(0.26, 16), new THREE.MeshStandardMaterial({roughness: 0.85, map: canvasTex(128, 128, (g, w) => {
      g.fillStyle = '#c98a4f'; g.beginPath(); g.arc(64, 64, 64, 0, 7); g.fill();
      g.fillStyle = '#fbf3e0'; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.fill();
      g.fillStyle = WOOD;
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; g.beginPath(); g.arc(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44, k % 3 ? 3 : 6, 0, 7); g.fill(); }
    })}), 0, 1.28, 0.585);
    chalet.add(kit.noCast(face));
    const hands = [0.18, 0.13].map((len, i) => {
      const h = new THREE.Group();
      h.position.set(0, 1.28, 0.6 + i * 0.01);
      h.add(box(0.025, len, 0.01, mat(WOOD), 0, len / 2, 0));
      chalet.add(h);
      return h;
    });
    chalet.add(box(0.14, 0.14, 0.04, mat('#2e2a24'), 0, 1.66, 0.55));
    const cuckoo = new THREE.Group();
    cuckoo.add(ico(0.06, mat('#e9b213'), 0, 0, 0), mesh(new THREE.ConeGeometry(0.02, 0.06, 4), mat('#f0862a'), 0, 0, 0.07));
    cuckoo.children[1].rotation.x = Math.PI / 2;
    cuckoo.position.set(0, 1.66, 0.45);
    chalet.add(cuckoo);
    const pendulum = new THREE.Group();
    pendulum.position.set(0, 0.5, 0.53);
    pendulum.add(box(0.02, 0.36, 0.01, mat('#c98a4f'), 0, -0.18, 0), cyl(0.07, 0.07, 0.02, mat('#e9b213'), 0, -0.38, 0, 10));
    pendulum.children[1].rotation.x = Math.PI / 2;
    chalet.add(pendulum);
    const weights = [-0.32, 0.32].map(x => {
      chalet.add(cyl(0.006, 0.006, 0.5, mat('#9a9aa2'), x, 0.25, 0.53, 4));
      const cone = mesh(new THREE.ConeGeometry(0.07, 0.2, 6), mat('#5a3d2b'), x, 0.2, 0.55);
      cone.rotation.x = Math.PI;
      chalet.add(cone);
      return cone;
    });
    kit.place(chalet, ch.x, ch.y, {rot: faceTrack(ch.x, ch.y)});

    // ---------- clearings with deer ----------
    const deer = [];
    for (let m = 0; m < 2; m++) {
      const spot = kit.freeSpot(1.7);
      if (spot.r < 0.8) break;
      const r = Math.min(1.7, spot.r);
      kit.reserve(spot.x, spot.y, r);
      const shape = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2, q = r * between(0.85, 1.05);
        if (i) shape.lineTo(Math.cos(a) * q, Math.sin(a) * q); else shape.moveTo(q, 0);
      }
      const glade = kit.noCast(mesh(new THREE.ShapeGeometry(shape), mat('#7fae5a')));
      glade.rotation.x = -Math.PI / 2;
      kit.place(glade, spot.x, spot.y, {h: 0.004});
      const flowers = [];
      for (let i = 0; i < 26; i++) {
        const a = rng() * 6.28, q = Math.sqrt(rng()) * r * 0.85;
        flowers.push({x: spot.x + Math.cos(a) * q, y: spot.y + Math.sin(a) * q, h: 0.03, color: pick(['#fffaf1', '#e9b213', '#b58fd8', '#ee6fab'])});
      }
      kit.noCast(kit.instanced(new THREE.IcosahedronGeometry(0.035, 0), mat('#ffffff'), flowers));
      for (let k = 0; k < 3; k++) {
        const a = rng() * 6.28, q = r * between(0.1, 0.55), x = spot.x + Math.cos(a) * q, y = spot.y + Math.sin(a) * q;
        const g = new THREE.Group(), coat = mat('#a8683c');
        g.add(box(0.12, 0.12, 0.28, coat, 0, 0.24, 0), box(0.1, 0.04, 0.2, mat('#d9b58a'), 0, 0.18, 0), box(0.04, 0.06, 0.03, mat('#fffaf1'), 0, 0.28, -0.15));
        for (const [lx, lz] of [[-0.04, -0.1], [0.04, -0.1], [-0.04, 0.1], [0.04, 0.1]]) g.add(box(0.03, 0.2, 0.03, coat, lx, 0.1, lz));
        const neck = new THREE.Group();
        neck.position.set(0, 0.28, 0.12);
        neck.add(box(0.06, 0.18, 0.06, coat, 0, 0.08, 0.02), box(0.07, 0.07, 0.13, coat, 0, 0.17, 0.06), box(0.02, 0.05, 0.03, coat, -0.04, 0.22, 0.01), box(0.02, 0.05, 0.03, coat, 0.04, 0.22, 0.01));
        if (k === 0) for (const s of [-1, 1]) { const ant = box(0.015, 0.16, 0.015, mat('#e8d9bc'), s * 0.05, 0.28, 0.02); ant.rotation.z = -s * 0.4; neck.add(ant); }
        g.add(neck);
        const rot = rng() * 6.28;
        kit.place(g, x, y, {rot});
        deer.push({g, neck, x, y, rot, phase: rng() * 6});
      }
    }

    // ---------- the forest: clumps of pines of different ages ----------
    const clumps = [...Array(20)].map(() => ({x: between(ground.minX, ground.maxX), y: between(ground.minY, ground.maxY), r: between(2.4, 5.2), tall: between(0.85, 1.5)}));
    const floorMat = mat('#3c6a37');
    for (const c of clumps) {
      const room = Math.min(c.x - ground.minX, ground.maxX - c.x, c.y - ground.minY, ground.maxY - c.y) - 0.3;
      const r = Math.min(c.r * 0.8, room);
      if (r < 0.8) continue;
      const shape = new THREE.Shape();
      for (let i = 0; i < 11; i++) {
        const a = i / 11 * Math.PI * 2, q = r * between(0.75, 1);
        if (i) shape.lineTo(Math.cos(a) * q, Math.sin(a) * q); else shape.moveTo(q, 0);
      }
      const floor = kit.noCast(mesh(new THREE.ShapeGeometry(shape), floorMat));
      floor.rotation.x = -Math.PI / 2;
      kit.place(floor, c.x, c.y, {h: 0.003});
    }
    const pines = [];
    for (const p of kit.scatter(2600, {min: 1.1, spacing: 0.34})) {
      let best = 0, c0 = null;
      for (const c of clumps) { const w = Math.exp(-((p.x - c.x) ** 2 + (p.y - c.y) ** 2) / (c.r * c.r)); if (w > best) { best = w; c0 = c; } }
      if (best < 0.3 && rng() > 0.05) continue;
      const edge = Math.min(1, Math.max(0.45, (kit.distToTrack(p.x, p.y) - 0.9) / 2.4));
      pines.push({x: p.x, y: p.y, s: c0.tall * between(0.75, 1.3) * edge, rot: rng() * 6});
    }
    // Two cones and no trunk: the lower skirt reaches the ground, so the pines read as dense spruce.
    kit.instanced(new THREE.ConeGeometry(0.3, 0.66, 7), mat('#ffffff'), pines.map(t => ({x: t.x, y: t.y, h: 0.36 * t.s, rot: t.rot, scale: t.s, color: pick(PINES)})));
    kit.instanced(new THREE.ConeGeometry(0.21, 0.52, 7), mat('#ffffff'), pines.map(t => ({x: t.x, y: t.y, h: 0.82 * t.s, rot: t.rot, scale: t.s, color: pick(PINES)})));
    const shrooms = kit.scatter(36, {min: 1.2, spacing: 0.5}).map(p => ({...p, s: between(0.7, 1.3)}));
    kit.instanced(new THREE.CylinderGeometry(0.018, 0.022, 0.08, 5), mat('#fbf3e0'), shrooms.map(p => ({x: p.x, y: p.y, h: 0.04 * p.s, scale: p.s})));
    kit.instanced(new THREE.ConeGeometry(0.05, 0.04, 7), mat('#d8463a'), shrooms.map(p => ({x: p.x, y: p.y, h: 0.09 * p.s, scale: p.s})));
    const tufts = kit.scatter(260, {spacing: 0.28});
    kit.noCast(kit.instanced(new THREE.ConeGeometry(0.05, 0.12, 5), mat('#ffffff'), tufts.map(p => ({...p, h: 0.05, rot: rng() * 6, scale: between(0.6, 1.4), color: pick(MOSS)}))));

    // ---------- the balloon and the fog ----------
    const balloon = new THREE.Group();
    const env = stripes(new THREE.SphereGeometry(0.9, 12, 8), ['#d8463a', '#f6ecd6', '#2f6fb0', '#f6ecd6'], 12);
    {
      const p = env.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y < 0 ? 1 + y * 0.5 : 1; p.setXYZ(i, p.getX(i) * k, y * 1.15, p.getZ(i) * k); }
      env.computeVertexNormals();
    }
    balloon.add(mesh(env, paint));
    balloon.add(cyl(0.22, 0.16, 0.16, mat('#c8402f'), 0, -1.0, 0, 10));
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const rope = cyl(0.006, 0.006, 0.5, mat('#5a4434'), x * 0.13, -1.3, z * 0.13, 3);
      rope.rotation.z = x * 0.08; rope.rotation.x = -z * 0.08;
      balloon.add(rope);
    }
    balloon.add(box(0.3, 0.2, 0.3, mat('#a0703f'), 0, -1.62, 0), box(0.32, 0.03, 0.32, mat('#7a5230'), 0, -1.52, 0));
    const flame = kit.noCast(mesh(new THREE.ConeGeometry(0.06, 0.2, 6), mat('#ffb347', {emissive: '#ff8a1e'}), 0, -1.22, 0));
    balloon.add(flame);
    kit.place(balloon, kit.center.x, kit.center.y, {h: 5});
    const fogMat = new THREE.MeshStandardMaterial({color: '#ffffff', roughness: 1, metalness: 0, flatShading: true, transparent: true, opacity: 0.42, depthWrite: false});
    const nebel = track.corners.find(c => c.name === 'Nebel');
    const wisps = [...Array(10)].map((_, i) => {
      const g = new THREE.Group();
      for (let k = 0; k < 3; k++) {
        const m = mesh(new THREE.IcosahedronGeometry(between(0.4, 0.7), 0), fogMat, k * 0.55 - 0.55, 0, between(-0.2, 0.2));
        m.scale.set(1.4, 0.35, 0.9);
        g.add(m);
      }
      g.userData.noShadow = true;
      const home = i < 3 && nebel ? kit.alongTrack(nebel.line + (i - 1) * 2, 0) : {x: between(ground.minX, ground.maxX), y: between(ground.minY, ground.maxY)};
      kit.place(g, home.x, home.y, {h: 0.4});
      return {g, x: home.x, y: home.y, h: between(0.3, 0.8), v: between(0.08, 0.2), phase: rng() * 6};
    });

    let now = 0, startle = -99, crowsUp = -99, dip = 0, dipUntil = -99, burnUntil = -99, boostUntil = -99, cuckooAt = -99, spin = 0;
    const bx = kit.size.w * 0.3, by = kit.size.h * 0.26;
    return {
      update(dt, time) {
        now = time;
        spin += dt * (boostUntil > time ? 3.2 : 0.9);
        spinner.rotation.y = spin;
        horses.forEach((h, i) => { h.position.y = 0.36 + Math.sin(spin * 3 + i * 1.7) * 0.07; });

        dip += ((dipUntil > time ? 1 : 0) - dip) * Math.min(1, dt * 1.6);
        const a = time * 0.035;
        balloon.position.set(kit.center.x + Math.cos(a) * bx, 5 + Math.sin(time * 0.6) * 0.22 - dip * 1.8, -(kit.center.y + Math.sin(a * 1.3) * by));
        balloon.rotation.y = time * 0.08;
        balloon.rotation.z = Math.sin(time * 0.4) * 0.04;
        const burning = burnUntil > time || (time % 7) < 0.8;
        flame.visible = burning;
        flame.scale.set(1, 1 + Math.sin(time * 40) * 0.25, 1);

        for (const w of wisps) {
          w.x += w.v * dt;
          if (w.x > ground.maxX + 1) w.x = ground.minX - 1;
          const fade = Math.min(1, (w.x - ground.minX + 1) / 2, (ground.maxX + 1 - w.x) / 2);
          w.g.position.set(w.x, w.h + Math.sin(time * 0.5 + w.phase) * 0.08, -w.y);
          w.g.scale.setScalar(Math.max(0.05, fade) * (1 + Math.sin(time * 0.3 + w.phase) * 0.12));
        }

        const scared = Math.max(0, 1 - (time - crowsUp) / 4);
        crows.forEach((c, i) => {
          const ang = time * (0.5 + scared) + c.phase, r = c.r + scared * 2;
          c.g.position.set(keepSpot.x + Math.cos(ang) * r, 2.9 + scared * 1.4 + Math.sin(time * 1.3 + i) * 0.15, -(keepSpot.y + Math.sin(ang) * r));
          c.g.rotation.y = -ang;
          c.wings.rotation.z = Math.sin(time * (8 + scared * 10) + i) * 0.5;
        });

        const k = time - startle;
        for (const d of deer) {
          if (k < 2.5) {
            const out = Math.sin(Math.min(1, k / 2.5) * Math.PI) * 0.6;
            d.g.position.set(d.x + Math.sin(d.rot) * out, Math.abs(Math.sin(k * 8)) * 0.12 * (1 - k / 2.5), -(d.y - Math.cos(d.rot) * out));
            d.neck.rotation.x = -0.2;
          } else {
            d.g.position.set(d.x, 0, -d.y);
            const graze = Math.sin(time * 0.4 + d.phase) > -0.3;
            d.neck.rotation.x += ((graze ? 1.3 : -0.1) - d.neck.rotation.x) * Math.min(1, dt * 2);
          }
        }

        if (wheel) wheel.rotation.z = -time * 1.2;
        for (const f of flecks) {
          f.s = (f.s + dt * 0.5) % streamLen;
          const p = onStream(f.s), q = onStream(Math.min(streamLen, f.s + 0.1));
          f.m.position.set(p.x, 0.014, -p.y);
          f.m.rotation.y = Math.atan2(q.y - p.y, q.x - p.x);
        }
        for (const f of foam) { const s = 0.7 + Math.abs(Math.sin(time * 3 + f.k * 1.3)) * 0.6; f.m.scale.set(s, s * 0.6, s); }

        hands[0].rotation.z = -time * (Math.PI * 2 / 60);
        hands[1].rotation.z = -time * (Math.PI * 2 / 720);
        pendulum.rotation.z = Math.sin(time * 2.6) * 0.35;
        weights.forEach((w, i) => { w.position.y = 0.2 + ((time * 0.01 + i * 0.5) % 1) * 0.1; });
        const c = time - cuckooAt < 1.6 ? time - cuckooAt : (time % 12) - 10.4;
        cuckoo.position.z = 0.45 + (c >= 0 && c < 1.6 ? Math.sin(c / 1.6 * Math.PI) * 0.2 : 0);
      },
      onEvent(e) {
        if (e.type === 'spinout') { startle = now; crowsUp = now; }
        if (e.type === 'finish') { dipUntil = now + 2.4; burnUntil = now + 4; }
        if (e.type === 'cross') { cuckooAt = now; boostUntil = now + 3; }
        if (e.type === 'over') { boostUntil = now + 8; burnUntil = now + 3; }
      },
    };
  },
};

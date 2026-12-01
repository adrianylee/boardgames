// Voidwake 3D pieces: fleets, cities, starports, flights between systems and battle effects.
// Owned by board3d.js, which passes in the scene graph and the laid-out map.
import * as THREE from 'three';

function shipGeometry() {
  const N = [0, 0, 1], L = [-0.75, -0.04, -0.55], Rr = [0.75, -0.04, -0.55], T = [0, 0.3, -0.38], B = [0, -0.18, -0.38], E = [0, 0.03, -0.62];
  const tris = [[N, L, T], [N, T, Rr], [N, B, L], [N, Rr, B], [L, E, T], [T, E, Rr], [L, B, E], [Rr, E, B]];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3)); g.computeVertexNormals(); return g;
}
const SHIP_G = shipGeometry(), SHIP_S = 0.66;
const GLOW_G = new THREE.SphereGeometry(0.16, 8, 6);
const MAXI = 80;
const CL_ANG = [-135, -45, 45, 135];
const FORM = [[0, 0], [-0.62, -0.5], [0.62, -0.5], [0, -1.0]];
const UPV = new THREE.Vector3(0, 1, 0), FWD = new THREE.Vector3(0, 0, 1);
const easeOutBack = (k) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
const easeIO = (k) => k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
const easeOutCubic = (k) => 1 - Math.pow(1 - k, 3);
const towerG = new THREE.BoxGeometry(1, 1, 1); towerG.translate(0, 0.5, 0);
const hexG = new THREE.CylinderGeometry(0.21, 0.24, 0.05, 6);
// Where a building sits on its world: the two printed slots first, then extras granted by Legacies.
const SLOT_DIRS = [[-0.42, 0.9, 0.12], [0.42, 0.9, -0.12], [0, 0.9, 0.45], [0, 0.9, -0.45]].map((v) => new THREE.Vector3(...v).normalize());
function makeCity(color, damaged) {
  const g = new THREE.Group(); const c = new THREE.Color(color);
  const metal = new THREE.MeshStandardMaterial({ color: damaged ? 0x2a2a30 : c.clone().lerp(new THREE.Color(0x2a3048), 0.45), emissive: c, emissiveIntensity: damaged ? 0.08 : 0.45, metalness: 0.6, roughness: 0.4 });
  const glass = new THREE.MeshBasicMaterial({ color: damaged ? 0xff6a2a : c.clone().lerp(new THREE.Color(1, 1, 1), 0.35) });
  g.add(new THREE.Mesh(hexG, new THREE.MeshStandardMaterial({ color: 0x1b2036, metalness: 0.7, roughness: 0.4, emissive: c, emissiveIntensity: damaged ? 0.05 : 0.25 })));
  const T = [[0, 0, 0.09, 0.5], [-0.1, 0.06, 0.07, 0.32], [0.11, -0.03, 0.07, 0.38], [0.02, -0.12, 0.06, 0.24], [-0.06, 0.13, 0.05, 0.2]];
  T.forEach(([x, z, w, h], i) => {
    const m = new THREE.Mesh(towerG, metal); m.position.set(x, 0.02, z); m.scale.set(w, h * (damaged ? 0.7 : 1), w);
    if (damaged) { m.rotation.z = (i % 2 ? 1 : -1) * 0.35; m.rotation.x = 0.15 * i; }
    g.add(m);
    const tip = new THREE.Mesh(towerG, glass); tip.position.set(x, 0.02 + h * (damaged ? 0.7 : 1), z); tip.scale.set(w * 0.5, 0.04, w * 0.5); if (damaged) tip.rotation.copy(m.rotation); g.add(tip);
  });
  g.scale.setScalar(2.7);
  return g;
}
function makeStation(color, damaged) {
  const g = new THREE.Group(); const c = new THREE.Color(color);
  const mat = new THREE.MeshStandardMaterial({ color: damaged ? 0x34343c : c, emissive: damaged ? new THREE.Color(0xff3a10) : c, emissiveIntensity: damaged ? 0.25 : 0.5, metalness: 0.6, roughness: 0.35 });
  const tor = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 24), mat); g.add(tor);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.34, 8), mat); hub.rotation.x = Math.PI / 2; g.add(hub);
  for (const k of [-1, 1]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 0.02), mat); sp.rotation.z = k > 0 ? 0 : Math.PI / 2; g.add(sp); }
  const pm = new THREE.MeshStandardMaterial({ color: 0x1a2a5a, emissive: 0x2a5aff, emissiveIntensity: damaged ? 0.05 : 0.5, metalness: 0.2, roughness: 0.3 });
  for (const k of [-1, 1]) { const pnl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.01, 0.1), pm); pnl.position.set(k * 0.36, 0, 0); g.add(pnl); }
  const bl = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: damaged ? 0xff3a1a : c.clone().lerp(new THREE.Color(1, 1, 1), 0.5) })); bl.position.y = 0.17; hub.add(bl);
  g.userData.blink = bl; g.userData.damaged = damaged;
  if (damaged) g.rotation.x = Math.PI * 0.85;
  g.scale.setScalar(2.5);
  return g;
}

const ZERO = { f: 0, d: 0 };
const total = (list) => list.reduce((n, x) => n + x.n, 0);

// ctx: { world, U, glow, map(), sys(id), prOf(system), colors(), relabel(), laneHi(key, on) }
export function createPieces(ctx) {
  const { world, U, glow } = ctx;
  const fleets = [];      // per seat: instanced fresh hulls, damaged hulls and engine glows
  const holds = {};       // `${sys}|${seat}` -> ships still in flight toward that system, not yet drawn there
  const tipAnim = {}, appearAnim = {}, prevBuild = {};
  const fxList = [], flights = [];
  let board = {};         // the latest pieces from the server
  let shown = {};         // `${sys}|${seat}` -> { f, d } as drawn right now
  let first = true, shake = 0;
  const radius = (s) => (s.kind === 'gate' ? 0.75 : ctx.prOf(s));

  const SMK = 600;
  const smokeG = new THREE.BufferGeometry();
  smokeG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SMK * 3), 3));
  smokeG.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(SMK).map(() => Math.random()), 1));
  smokeG.setDrawRange(0, 0);
  const smoke = new THREE.Points(smokeG, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `attribute float seed; uniform float uTime; varying float vA; varying float vS;
      void main(){ float t=fract(uTime*0.32+seed); vec3 p=position+vec3(sin(seed*61.)*0.25*t,t*1.1,cos(seed*37.)*0.25*t); vec4 mv=modelViewMatrix*vec4(p,1.);
        gl_PointSize=(8.+t*30.)*(28./-mv.z); vA=(1.-t)*smoothstep(0.,0.12,t)*0.55; vS=seed; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying float vA; varying float vS; void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,0.,d)*vA; vec3 c=mix(vec3(0.35,0.34,0.38),vec3(1.,0.45,0.15),step(0.86,vS)*0.8); gl_FragColor=vec4(c,a); }`,
  }));
  smoke.frustumCulled = false;
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3();

  // Called after the world group is rebuilt (new map or new seats): everything here lives in that group.
  function reset() {
    world.add(smoke);
    fleets.length = 0; flights.length = 0; fxList.length = 0;
    for (const k in holds) delete holds[k];
    for (const k in prevBuild) delete prevBuild[k];
    board = {}; shown = {}; first = true;
    ctx.colors().forEach((hex, pid) => {
      const c = new THREE.Color(hex);
      const matF = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.35, metalness: 0.55, roughness: 0.35, flatShading: true, side: THREE.DoubleSide });
      const matD = new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.45), emissive: new THREE.Color(0xff4a1a), emissiveIntensity: 0.4, metalness: 0.3, roughness: 0.8, flatShading: true, side: THREE.DoubleSide });
      const fresh = new THREE.InstancedMesh(SHIP_G, matF, MAXI), dmg = new THREE.InstancedMesh(SHIP_G, matD, MAXI);
      const eng = new THREE.InstancedMesh(GLOW_G, new THREE.MeshBasicMaterial({ color: c.clone().lerp(new THREE.Color(1, 1, 1), 0.5), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), MAXI);
      for (const m of [fresh, dmg, eng]) { m.count = 0; m.frustumCulled = false; world.add(m); }
      fleets.push({ pid, fresh, dmg, glow: eng, matF, matD, list: [] });
    });
  }

  // Each seat parks its fleet in its own quadrant around a system.
  function clusterPos(sysId, pid) {
    const o = ctx.sys(sysId), s = o.s, a = (s.angle + CL_ANG[pid % 4]) * Math.PI / 180, r = s.kind === 'gate' ? 2.05 : ctx.prOf(s) + 1.6;
    return new THREE.Vector3(o.pos.x + Math.cos(a) * r, 0.32, o.pos.z + Math.sin(a) * r);
  }

  function layoutShips() {
    const now = performance.now();
    for (const f of fleets) f.list = [];
    const smokeSrc = [];
    shown = {};
    for (const s of ctx.map().systems) {
      const b = board[s.id];
      if (s.out || !b) continue;
      for (const [pidS, [f0, d0]] of Object.entries(b.ships)) {
        const pid = +pidS, key = `${s.id}|${pid}`;
        if (!fleets[pid]) continue;
        const h = holds[key] || 0, hf = Math.min(h, f0), fr = f0 - hf, dm = Math.max(0, d0 - (h - hf));
        shown[key] = { f: fr, d: dm };
        if (fr + dm <= 0) continue;
        const showD = Math.min(dm, 2), showF = Math.min(fr, 4 - showD);
        const base = clusterPos(s.id, pid);
        const radial = new THREE.Vector3(base.x - ctx.sys(s.id).pos.x, 0, base.z - ctx.sys(s.id).pos.z).normalize();
        const tang = new THREE.Vector3(-radial.z, 0, radial.x);
        const q = new THREE.Quaternion().setFromUnitVectors(FWD, tang);
        for (let i = 0; i < showF + showD; i++) {
          const [fx, fy] = FORM[i];
          const p = base.clone().addScaledVector(radial, fx).addScaledVector(tang, fy + 0.5);
          const damaged = i >= showF, di = i - showF;
          const item = { p, q, damaged, ph: (s.angle + i * 37 + pid * 11) % 10 };
          if (damaged && tipAnim[key] && di >= tipAnim[key].from) item.tip = tipAnim[key].t0;
          if (!damaged && i === showF - 1 && now - (appearAnim[key] ?? -1e9) < 700) item.appear = appearAnim[key];
          fleets[pid].list.push(item);
          if (damaged) smokeSrc.push(p);
        }
      }
      b.buildings.forEach((x, i) => { if (!x.fresh && x.kind === 'city') smokeSrc.push(ctx.sys(s.id).pos.clone().addScaledVector(SLOT_DIRS[i] || SLOT_DIRS[0], radius(s) + 0.3)); });
    }
    const arr = smokeG.attributes.position.array;
    let n = 0;
    for (const p of smokeSrc) for (let k = 0; k < 10 && n < SMK; k++, n++) { arr[n * 3] = p.x; arr[n * 3 + 1] = p.y + 0.05; arr[n * 3 + 2] = p.z; }
    smokeG.attributes.position.needsUpdate = true; smokeG.setDrawRange(0, n);
    ctx.relabel();
  }

  function updateShips(t, now) {
    for (const f of fleets) {
      let nf = 0, nd = 0;
      for (const it of f.list) {
        tmpV.copy(it.p); tmpV.y += Math.sin(t * 1.4 + it.ph) * 0.05;
        let sc = SHIP_S;
        if (it.appear) { const k = Math.min(1, (now - it.appear) / 700); tmpV.y += (1 - easeOutBack(k)) * 1.6; sc *= Math.max(0.01, k); }
        if (it.damaged) {
          let roll = 1.15;
          if (it.tip) roll *= easeOutBack(Math.min(1, (now - it.tip) / 600));
          tmpQ2.setFromAxisAngle(FWD, roll + Math.sin(t * 0.8 + it.ph) * 0.08); tmpQ.copy(it.q).multiply(tmpQ2); tmpV.y -= 0.07 * Math.min(1, roll);
          tmpM.compose(tmpV, tmpQ, tmpS.set(sc, sc, sc)); f.dmg.setMatrixAt(nd++, tmpM);
        } else {
          tmpQ2.setFromAxisAngle(FWD, Math.sin(t * 1.1 + it.ph) * 0.12); tmpQ.copy(it.q).multiply(tmpQ2);
          tmpM.compose(tmpV, tmpQ, tmpS.set(sc, sc, sc)); f.fresh.setMatrixAt(nf, tmpM);
          const back = new THREE.Vector3(0, 0, -0.62 * sc).applyQuaternion(tmpQ).add(tmpV), gs = sc * (0.9 + 0.25 * Math.sin(t * 12 + it.ph * 3));
          tmpM.compose(back, tmpQ, tmpS.set(gs, gs, gs)); f.glow.setMatrixAt(nf, tmpM); nf++;
        }
      }
      f.fresh.count = nf; f.glow.count = nf; f.dmg.count = nd;
      f.fresh.instanceMatrix.needsUpdate = f.glow.instanceMatrix.needsUpdate = f.dmg.instanceMatrix.needsUpdate = true;
      f.matD.emissiveIntensity = 0.25 + (Math.sin(t * 17) > 0.6 ? 0.9 : 0) * (0.5 + 0.5 * Math.sin(t * 3.3)) + 0.15 * Math.sin(t * 5);
    }
  }

  function syncBuildings(explodeAt) {
    const now = performance.now(), colors = ctx.colors();
    for (const s of ctx.map().systems) {
      const o = ctx.sys(s.id), list = s.out ? [] : board[s.id]?.buildings ?? [];
      const sig = list.map((b) => `${b.id}${b.kind[0]}${b.fresh ? '' : 'd'}`).join(',');
      if (sig === o.buildSig) continue;
      const before = prevBuild[s.id] ?? [];
      o.buildSig = sig; prevBuild[s.id] = list.map((b) => b.id);
      if (!first && s.id === explodeAt && before.some((id) => !list.some((b) => b.id === id))) explode(o.pos.clone().setY(radius(s) + 0.2), 0xff5a20);
      o.buildG.clear(); o.stations = [];
      const used = list.filter((b) => !b.extra).length;
      o.slotG.children.forEach((m, i) => (m.visible = i >= used));
      list.forEach((b, i) => {
        const dir = SLOT_DIRS[i] || SLOT_DIRS[0], color = colors[b.p] || '#fff', damaged = !b.fresh, isNew = !first && !before.includes(b.id);
        if (b.kind === 'city') {
          const c = makeCity(color, damaged); c.position.copy(dir).multiplyScalar(radius(s) * 0.97); c.quaternion.setFromUnitVectors(UPV, dir);
          c.userData.base = c.position.clone(); if (isNew) c.userData.appear = now; o.buildG.add(c);
        } else {
          const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.1, 6), new THREE.MeshStandardMaterial({ color: 0x1b2036, emissive: new THREE.Color(color), emissiveIntensity: damaged ? 0.1 : 0.7 }));
          pad.position.copy(dir).multiplyScalar(radius(s) * 0.99); pad.quaternion.setFromUnitVectors(UPV, dir); o.buildG.add(pad);
          const stn = makeStation(color, damaged); stn.userData.ph = i * Math.PI + s.sector; if (isNew) stn.userData.appear = now; o.buildG.add(stn); o.stations.push(stn);
        }
        if (isNew) pulseRing(o.pos, color, 2.4, 900);
      });
    }
  }
  function updateBuildings(t, now) {
    for (const s of ctx.map().systems) {
      const o = ctx.sys(s.id);
      for (const c of o.buildG.children) {
        if (c.userData.appear == null || !c.userData.base) continue;
        const k = Math.min(1, (now - c.userData.appear) / 750);
        c.scale.setScalar(2.7 * Math.max(0.01, easeOutBack(k))); c.position.copy(c.userData.base).multiplyScalar(1 + (1 - k) * 1.2);
        if (k >= 1) c.userData.appear = null;
      }
      for (const stn of o.stations) {
        const a = t * 0.45 + stn.userData.ph, r = radius(s) + 0.95, inc = 0.38;
        stn.position.set(Math.cos(a) * r, Math.sin(a) * r * Math.sin(inc) + 0.15, Math.sin(a) * r * Math.cos(inc));
        stn.rotation.y = -a; if (!stn.userData.damaged) stn.rotation.z = t * 0.8;
        let sc = 2.5;
        if (stn.userData.appear != null) { const k = Math.min(1, (now - stn.userData.appear) / 800); sc *= Math.max(0.01, easeOutBack(k)); if (k >= 1) stn.userData.appear = null; }
        stn.scale.setScalar(sc);
        stn.userData.blink.visible = stn.userData.damaged ? Math.sin(t * 9) > 0 : Math.sin(t * 3 + a) > -0.3;
      }
    }
  }

  function addFx(obj, life, update) { world.add(obj); fxList.push({ obj, t0: performance.now(), life, update }); }
  function pulseRing(pos, color, size = 3, life = 900) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.copy(pos); m.position.y = 0.05;
    addFx(m, life, (k) => { const s = 0.6 + k * size; m.scale.set(s, s, s); m.material.opacity = (1 - k) * 0.9; });
  }
  function flash(pos, color, size = 2, life = 700) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    sp.position.copy(pos); addFx(sp, life, (k) => { const s = size * (0.3 + easeOutBack(Math.min(1, k * 1.6)) * 0.9); sp.scale.set(s, s, 1); sp.material.opacity = 1 - k; });
  }
  function explode(pos, color = 0xffa040) {
    flash(pos, 0xffffff, 1.6, 420); flash(pos, color, 3.2, 900);
    const n = 40, g = new THREE.BufferGeometry(), arr = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) { arr.set([pos.x, pos.y, pos.z], i * 3); vel.push(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(1.5 + Math.random() * 2.5)); }
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.16, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    addFx(pts, 1000, (k) => { for (let i = 0; i < n; i++) { const d = easeOutCubic(k) * 0.9; arr[i * 3] = pos.x + vel[i].x * d; arr[i * 3 + 1] = pos.y + vel[i].y * d - k * k * 0.5; arr[i * 3 + 2] = pos.z + vel[i].z * d; } g.attributes.position.needsUpdate = true; pts.material.opacity = 1 - k; });
    shake = 0.35;
  }
  function laser(a, b, color, delay = 0) {
    setTimeout(() => {
      const len = a.distanceTo(b), m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 6, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UPV, b.clone().sub(a).normalize());
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 4, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.add(core);
      addFx(m, 260, (k) => { m.material.opacity = 1 - k; core.material.opacity = 1 - k; m.scale.x = m.scale.z = 1 + k * 2; });
      flash(b, color, 0.9, 300);
    }, delay);
  }
  // The attacker's volley, and the defender's reply when an intercept was rolled.
  function battleFx({ sys, att, def, intercept }) {
    const colors = ctx.colors(), A = clusterPos(sys, att), jitter = (k) => new THREE.Vector3((Math.random() - 0.5) * k, 0.08, (Math.random() - 0.5) * k);
    for (let i = 0; i < 7; i++) laser(A.clone().add(jitter(0.3)), clusterPos(sys, def).add(jitter(0.5)), colors[att], i * 90);
    if (intercept) for (let i = 0; i < 3; i++) laser(clusterPos(sys, def), A.clone(), colors[def], 200 + i * 120);
  }

  // The route a fleet takes: straight if adjacent, otherwise the shortest chain of gates (a Slipstream).
  function routePath(from, to) {
    const byId = ctx.map().byId;
    if (byId[from].adj.includes(to)) return [from, to];
    const prev = { [from]: null }, q = [from];
    while (q.length) {
      const c = q.shift();
      if (c === to) break;
      for (const n of byId[c].adj) { if (n in prev || (n !== to && byId[n].kind !== 'gate')) continue; prev[n] = c; q.push(n); }
    }
    if (!(to in prev)) return [from, to];
    const p = [];
    for (let c = to; c != null; c = prev[c]) p.unshift(c);
    return p;
  }
  function fly(from, to, pid, n) {
    const key = `${to}|${pid}`, A = clusterPos(from, pid), B = clusterPos(to, pid), path = routePath(from, to), pts = [A];
    holds[key] = (holds[key] || 0) + n;
    for (let i = 1; i < path.length - 1; i++) pts.push(ctx.sys(path[i]).pos.clone().setY(1.0));
    if (pts.length === 1) { const mid = A.clone().add(B).multiplyScalar(0.5); mid.y = 2.2 + A.distanceTo(B) * 0.08; pts.push(mid); }
    pts.push(B);
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    for (let i = 0; i < path.length - 1; i++) { const lane = [path[i], path[i + 1]].sort().join('|'); ctx.laneHi(lane, true); setTimeout(() => ctx.laneHi(lane, false), 1400); }
    const color = new THREE.Color(ctx.colors()[pid]), k = Math.min(n, 4);
    const land = () => { holds[key] = Math.max(0, (holds[key] || 0) - n); if (!holds[key]) delete holds[key]; pulseRing(ctx.sys(to).pos, color, 1.8, 600); layoutShips(); };
    for (let i = 0; i < k; i++) {
      const ship = new THREE.Mesh(SHIP_G, fleets[pid].matF); ship.scale.setScalar(SHIP_S * 1.1);
      const trailGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); trailGlow.scale.set(0.7, 0.7, 1); trailGlow.position.z = -0.9; ship.add(trailGlow);
      const TN = 26, tg = new THREE.BufferGeometry(), ta = new Float32Array(TN * 3), tc = new Float32Array(TN * 3);
      tg.setAttribute('position', new THREE.BufferAttribute(ta, 3)); tg.setAttribute('color', new THREE.BufferAttribute(tc, 3));
      const trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      trail.frustumCulled = false; world.add(ship); world.add(trail);
      flights.push({ ship, trail, ta, tc, TN, hist: [], curve, t0: performance.now() + i * 140, dur: 1100 + path.length * 160, off: new THREE.Vector3((i % 2 ? 1 : -1) * 0.18 * i, 0, 0), color, onLand: i === k - 1 ? land : null });
    }
  }
  function updateFlights(now) {
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i], k = (now - f.t0) / f.dur;
      if (k < 0) { f.ship.visible = false; continue; }
      const e = easeIO(Math.min(1, k));
      const p = f.curve.getPointAt(e).add(f.off), ahead = f.curve.getPointAt(Math.min(1, e + 0.01)).add(f.off);
      f.ship.visible = k < 1; f.ship.position.copy(p); if (ahead.distanceToSquared(p) > 1e-6) f.ship.lookAt(ahead);
      f.hist.unshift(p.clone()); if (f.hist.length > f.TN) f.hist.pop();
      for (let j = 0; j < f.TN; j++) { const h = f.hist[Math.min(j, f.hist.length - 1)]; f.ta.set([h.x, h.y, h.z], j * 3); const a = Math.pow(1 - j / f.TN, 1.5) * (k >= 1 ? Math.max(0, 1 - (k - 1) * 4) : 1); f.tc.set([f.color.r * a + a * 0.3, f.color.g * a + a * 0.3, f.color.b * a + a * 0.3], j * 3); }
      f.trail.geometry.attributes.position.needsUpdate = f.trail.geometry.attributes.color.needsUpdate = true;
      if (k >= 1 && !f.landed) { f.landed = true; f.onLand?.(); }
      if (k >= 1.3) { world.remove(f.ship, f.trail); flights.splice(i, 1); }
    }
  }

  const tally = (b) => { const out = {}; for (const [sys, v] of Object.entries(b)) for (const [p, [f, d]] of Object.entries(v.ships)) if (f + d > 0) out[`${sys}|${p}`] = { f, d }; return out; };
  // Draw the pieces the server reports. Comparing with the last report tells a move (ships leave one system and the
  // same number arrive in another) from a build, and marks ships that were just damaged. `explodeAt` names a system
  // where a battle was just resolved: ships and buildings that vanished there blow up.
  function sync(next, { explodeAt = null } = {}) {
    const prev = tally(board), cur = tally(next), now = performance.now();
    board = next;
    if (!first) {
      fleets.forEach((_, pid) => {
        const src = [], dst = [];
        for (const s of ctx.map().systems) {
          const key = `${s.id}|${pid}`, a = prev[key] ?? ZERO, b = cur[key] ?? ZERO, delta = b.f + b.d - a.f - a.d;
          if (b.d > a.d) tipAnim[key] = { t0: now, from: a.d };
          if (delta < 0) src.push({ id: s.id, n: -delta }); else if (delta > 0) dst.push({ id: s.id, n: delta });
        }
        const moved = src.length > 0 && total(src) === total(dst);
        for (const d of dst) { if (moved) fly(src[0].id, d.id, pid, d.n); else appearAnim[`${d.id}|${pid}`] = now; }
        if (!moved) for (const x of src) if (x.id === explodeAt) for (let i = 0; i < x.n; i++) setTimeout(() => explode(clusterPos(x.id, pid).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6)), 0xffa040), i * 180);
      });
    }
    syncBuildings(explodeAt);
    layoutShips();
    first = false;
  }

  function tick(t, now) {
    updateShips(t, now); updateBuildings(t, now); updateFlights(now);
    for (let i = fxList.length - 1; i >= 0; i--) { const f = fxList[i], k = (now - f.t0) / f.life; if (k >= 1) { world.remove(f.obj); fxList.splice(i, 1); } else if (k >= 0) f.update(k); }
    if (shake > 0.001) { world.position.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.5, (Math.random() - 0.5) * shake); shake *= 0.88; } else world.position.set(0, 0, 0);
  }

  return { reset, sync, tick, battleFx, pulseRing, flash, counts: () => shown };
}

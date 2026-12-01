// Voidwake Deep Space map: a three.js scene of six sectors around a dead star. Sectors are spread apart, every legal
// adjacency is a dotted pathway, and everything that is not a world, a gate or a pathway fills with asteroids.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PLANET_COL, RES_INFO, SUIT_AMB, ROMAN, layoutSystems } from './art.js';
import { createPieces } from './pieces3d.js';

const W = 1440, H = 900;
const U = { uTime: { value: 0 } };
const NOISE = `
float hash(vec3 p){p=fract(p*0.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x);vec3 f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return v;}`;

function addSky(scene) {
  scene.background = new THREE.Color(0x000000);
  const N = 2400, pos = new Float32Array(N * 3), sz = new Float32Array(N), sd = new Float32Array(N), shp = new Float32Array(N), rate = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, r = 700;
    const s = Math.sqrt(1 - u * u); pos.set([Math.cos(t) * s * r, u * r, Math.sin(t) * s * r], i * 3);
    const star = Math.random() < 0.1; shp[i] = star ? 1 : 0;
    sz[i] = star ? 7 + Math.random() * 7 : Math.pow(Math.random(), 4) * 3.2 + 1.2; sd[i] = Math.random() * 100;
    rate[i] = 0.025 + Math.random() * 0.05; // one twinkle every ~2-4 minutes per star
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1)); g.setAttribute('seed', new THREE.BufferAttribute(sd, 1));
  g.setAttribute('shape', new THREE.BufferAttribute(shp, 1)); g.setAttribute('rate', new THREE.BufferAttribute(rate, 1));
  scene.add(new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float size; attribute float seed; attribute float shape; attribute float rate; varying float vA; varying float vS; uniform float uTime;
      void main(){ float tw=pow(max(0.,sin(uTime*rate+seed)),1800.); vA=0.7+tw*1.6; vS=shape; gl_PointSize=size*(1.+tw*1.4); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying float vA; varying float vS; void main(){ vec2 p=gl_PointCoord-.5; float d=length(p);
      float a = vS<0.5 ? smoothstep(.5,.2,d) : max(smoothstep(.06,0.,abs(p.x))*smoothstep(.5,0.,abs(p.y)), smoothstep(.06,0.,abs(p.y))*smoothstep(.5,0.,abs(p.x)))+smoothstep(.14,0.,d);
      a*=vA; gl_FragColor=vec4(vec3(1.)*a,a); }`,
  })));
}

function radialTex(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); stops.forEach(([o, col]) => g.addColorStop(o, col));
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const TEX_GLOW = radialTex([[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,255,255,.55)'], [0.5, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]);
const TEX_HALO = radialTex([[0, 'rgba(0,0,0,0)'], [0.34, 'rgba(0,0,0,0)'], [0.4, 'rgba(160,140,255,.7)'], [0.5, 'rgba(110,90,220,.25)'], [1, 'rgba(0,0,0,0)']]);

function addStar(scene) {
  const star = new THREE.Mesh(new THREE.SphereGeometry(2.1, 64, 48), new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${NOISE} varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uTime;
      void main(){ vec3 p=normalize(vP)*2.2; float n=fbm(p*1.8+vec3(uTime*0.02,0.,uTime*0.01)); float c=abs(fbm(p*3.5-uTime*0.01)-0.5);
        vec3 col=vec3(0.015,0.012,0.02)+vec3(0.22,0.04,0.02)*pow(n,3.)*1.4; col+=vec3(0.55,0.12,0.03)*smoothstep(0.035,0.,c)*0.6*n;
        float f=pow(1.-max(dot(normalize(vN),vV),0.),3.);
        col+=vec3(0.45,0.38,1.)*f*1.3;
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  scene.add(star);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX_HALO, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.95 }));
  halo.scale.set(11.5, 11.5, 1); scene.add(halo);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX_GLOW, color: 0x4a3aa0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.35 }));
  glow.scale.set(16, 16, 1); scene.add(glow);
  // dust disc
  const disc = new THREE.Mesh(new THREE.RingGeometry(2.7, 4.4, 128, 1), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `${NOISE} varying vec2 vP; uniform float uTime; void main(){ float r=length(vP); float a=atan(vP.y,vP.x);
      float n=fbm(vec3(cos(a-uTime*0.05)*3.,sin(a-uTime*0.05)*3.,r*4.)); float e=smoothstep(2.7,3.2,r)*smoothstep(4.4,3.5,r);
      vec3 col=mix(vec3(0.35,0.25,0.8),vec3(0.9,0.45,0.3),n)*e*pow(n,2.)*0.6; gl_FragColor=vec4(col,1.); }` }));
  disc.rotation.x = -Math.PI / 2 + 0.12; scene.add(disc);
  star.userData.tick = (t) => { star.rotation.y = t * 0.02; };
  scene.userData.star = star;
}

const R_GATE = 8.2, R_PLAN = 16.2, SPREAD = 5.2, PLANET_FAN = 1.15;
const prOf = (s) => (s.slots === 2 ? 1.5 : 0.92); // two building slots = visibly bigger world
const planetVS = `varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`;
const planetFS = `${NOISE} varying vec3 vP; varying vec3 vN; varying vec3 vV;
uniform float uTime; uniform vec3 uColor; uniform vec3 uLight; uniform float uDim; uniform vec3 uHi; uniform float uHiAmt;
void main(){ vec3 col=uColor;
 vec3 N=normalize(vN); float dif=smoothstep(-0.25,0.6,dot(N,normalize(uLight))); float f=pow(1.-max(dot(N,vV),0.),2.6);
 vec3 lit=col*(0.42+dif*0.7)+mix(col,vec3(1.),0.4)*f*0.55;
 float g=dot(lit,vec3(0.3,0.59,0.11)); lit=mix(lit,vec3(g)*0.22,uDim);
 lit+=uHi*uHiAmt*(0.25+f*1.6);
 gl_FragColor=vec4(lit,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
const atmoMat = (c) => new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(c) }, uDim: { value: 0 } }, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: planetVS,
  fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform vec3 uColor; uniform float uDim; void main(){ float f=pow(1.-abs(dot(normalize(vN),vV)),1.2); float a=smoothstep(0.,1.,1.-f)*0.0+pow(max(dot(-normalize(vN),vV),0.),3.)*0.9; gl_FragColor=vec4(uColor*a*(1.-uDim*0.9),1.); }`,
});
const ringMat = (c) => new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(c) }, uDim: { value: 0 } }, side: THREE.DoubleSide, transparent: true, depthWrite: false,
  vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `varying vec2 vP; uniform vec3 uColor; uniform float uDim; void main(){ float r=length(vP); float b=0.5+0.5*sin(r*48.)*sin(r*13.); float e=smoothstep(1.05,1.15,r/1.0)*smoothstep(1.6,1.45,r); gl_FragColor=vec4(mix(uColor,vec3(1.),0.3)*(1.-uDim*0.85),e*b*0.55); }`,
});
const flatRing = (ri, ro, color, op) => { const m = new THREE.Mesh(new THREE.RingGeometry(ri, ro, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); m.rotation.x = -Math.PI / 2; return m; };
const beaconMat = (c) => new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(c) }, uOp: { value: 0 }, uTime: U.uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `varying vec2 vUv; uniform vec3 uColor; uniform float uOp; uniform float uTime; void main(){ float a=pow(1.-vUv.y,1.6)*uOp*(0.7+0.3*sin(uTime*5.)); a*=0.6+0.4*smoothstep(0.,0.15,fract(vUv.y*6.-uTime*0.8)); gl_FragColor=vec4(uColor*a,a); }`,
});

const ROCK_G = new THREE.IcosahedronGeometry(1, 0);
const TEX_RAD = radialTex([[0, 'rgba(255,120,70,.55)'], [0.35, 'rgba(200,60,50,.22)'], [0.7, 'rgba(120,30,60,.07)'], [1, 'rgba(0,0,0,0)']]);
const rockE = new THREE.Euler(), rockQ = new THREE.Quaternion(), rockV = new THREE.Vector3(), rockS = new THREE.Vector3(), rockM = new THREE.Matrix4();
const veilMat = new THREE.ShaderMaterial({
  uniforms: { uTime: U.uTime, uA: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vP; varying vec2 vUv; void main(){ vP=position.xy; vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `${NOISE} varying vec2 vP; uniform float uTime; uniform float uA; void main(){ float n=fbm(vec3(vP*0.35,uTime*0.03));
    vec2 dA=vec2(cos(uA),sin(uA)); vec2 dB=vec2(cos(uA+1.0472),sin(uA+1.0472)); float eA=dA.x*vP.y-dA.y*vP.x; float eB=-(dB.x*vP.y-dB.y*vP.x); float edge=smoothstep(0.,1.6,min(eA,eB)+0.3*n); float hatch=smoothstep(0.85,1.,fract((vP.x+vP.y)*1.2)); float r=length(vP);
    vec3 c=mix(vec3(0.01,0.012,0.03),vec3(0.12,0.05,0.09),n); c+=vec3(0.5,0.25,0.18)*hatch*0.08; float a=0.9*smoothstep(4.8,5.8,r)*smoothstep(25.5,23.5,r+n*1.5)*edge;
    gl_FragColor=vec4(c,a); }`,
});

export function createBoard(canvas, labelsEl, hooks = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, W / H, 0.1, 3000);
  // The free map area sits between the side columns and above the board; offset the view so the map centres there.
  camera.setViewOffset(W, H, 30, -36, W, H);
  const CAM0 = { r: 122, phi: 0.42, theta: 0.0, target: new THREE.Vector3(0, 0, 1.0) };
  camera.position.setFromSphericalCoords(CAM0.r, CAM0.phi, CAM0.theta).add(CAM0.target);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(CAM0.target); controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enablePan = true; controls.screenSpacePanning = false;
  controls.minDistance = 18; controls.maxDistance = 110; controls.minPolarAngle = 0.0; controls.maxPolarAngle = 1.3;
  controls.rotateSpeed = 0.6; controls.zoomSpeed = 0.9;
  // Smooth camera moves for the view buttons: tween spherical coords + target.
  let camTween = null;
  function viewTo({ r, phi, theta, target }, dur = 650) {
    const off = camera.position.clone().sub(controls.target), sp = new THREE.Spherical().setFromVector3(off);
    let dTheta = (theta ?? sp.theta) - sp.theta; if (Math.abs(dTheta) > Math.PI) dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));
    camTween = { t0: performance.now(), dur, from: { r: sp.radius, phi: sp.phi, theta: sp.theta, target: controls.target.clone() }, to: { r: r ?? sp.radius, phi: phi ?? sp.phi, theta: sp.theta + dTheta, target: (target || controls.target).clone() } };
  }
  function stepCam(now) {
    if (!camTween) return;
    const { t0, dur, from, to } = camTween, k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    controls.target.lerpVectors(from.target, to.target, e);
    camera.position.setFromSphericalCoords(from.r + (to.r - from.r) * e, from.phi + (to.phi - from.phi) * e, from.theta + (to.theta - from.theta) * e).add(controls.target);
    if (k >= 1) camTween = null;
  }
  function viewCmd(k) {
    const sp = camTween ? { radius: camTween.to.r, phi: camTween.to.phi, theta: camTween.to.theta } : new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    if (k === 'in') viewTo({ r: Math.max(controls.minDistance, sp.radius * 0.78) });
    if (k === 'out') viewTo({ r: Math.min(controls.maxDistance, sp.radius * 1.28) });
    if (k === 'left') viewTo({ theta: sp.theta - Math.PI / 6 });
    if (k === 'right') viewTo({ theta: sp.theta + Math.PI / 6 });
    if (k === 'tilt') viewTo({ phi: sp.phi > 0.45 ? 0.08 : 0.95 });
    if (k === 'reset') viewTo({ r: CAM0.r, phi: CAM0.phi, theta: CAM0.theta, target: CAM0.target }, 800);
  }
  controls.addEventListener('start', () => { camTween = null; });

  scene.add(new THREE.AmbientLight(0x5a6aa0, 0.75));
  const keyL = new THREE.DirectionalLight(0xe4ecff, 2.6); keyL.position.set(-22, 26, 16); scene.add(keyL);
  const rimL = new THREE.DirectionalLight(0xff8a5a, 0.9); rimL.position.set(18, -4, -24); scene.add(rimL);
  const LIGHT_DIR = keyL.position.clone().normalize();
  addSky(scene);
  addStar(scene);

  // Everything that depends on the map lives in `world`, which is rebuilt when the sectors in play or the seats change.
  const world = new THREE.Group(); scene.add(world);
  let map = layoutSystems(), mapKey = null, colors = [], latest = null, held = null, drawn = null;
  let sysObj = {}, pickables = [], lanes = {}, belt = null, haze = null, sectorLabels = [];
  let targets = {}, hoverSys = null;
  const slotDirs = [new THREE.Vector3(-0.42, 0.9, 0.12).normalize(), new THREE.Vector3(0.42, 0.9, -0.12).normalize()];
  const pieces = createPieces({ world, U, glow: TEX_GLOW, map: () => map, sys: (id) => sysObj[id], prOf, colors: () => colors, relabel: () => updateLabels(), laneHi });

  // Sectors are pushed apart along their own axis (SPREAD) so the asteroid belts between them read as real gaps.
  function posOf(s) {
    const mid = map.sectors[s.sector - 1].angle, m = mid * Math.PI / 180;
    const a = s.kind === 'gate' ? m : m + (s.angle - mid) * PLANET_FAN * Math.PI / 180, R = s.kind === 'gate' ? R_GATE : R_PLAN;
    return new THREE.Vector3(Math.cos(a) * R + Math.cos(m) * SPREAD, 0, Math.sin(a) * R + Math.sin(m) * SPREAD);
  }

  function buildSystems() {
    for (const s of map.systems) {
      const pos = posOf(s); const g = new THREE.Group(); g.position.copy(pos); world.add(g);
      const o = { id: s.id, s, pos, g, stations: [], buildSig: '' };
      if (s.kind === 'planet') {
        const col = new THREE.Color(PLANET_COL[s.type]);
        const mat = new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uColor: { value: col }, uLight: { value: LIGHT_DIR }, uDim: { value: 0 }, uHi: { value: new THREE.Color(0x8fdcff) }, uHiAmt: { value: 0 } }, vertexShader: planetVS, fragmentShader: planetFS });
        const PR = prOf(s);
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(PR, 48, 32), mat); mesh.userData.sys = s.id; g.add(mesh); pickables.push(mesh);
        mesh.rotation.y = s.sector + s.id.charCodeAt(1);
        const atmo = new THREE.Mesh(new THREE.SphereGeometry(PR * 1.16, 32, 24), atmoMat(col)); g.add(atmo);
        o.mesh = mesh; o.mat = mat; o.atmo = atmo;
        const L = s.id[1];
        if (s.type === 'fuel' || (s.type === 'alloy' && L === 'c')) {
          const rg = new THREE.Mesh(new THREE.RingGeometry(1.07, 1.6, 96, 1), ringMat(s.type === 'fuel' ? '#e8c46a' : '#c99a70')); rg.scale.setScalar(PR / 0.82);
          rg.rotation.x = -Math.PI / 2 + 0.42; rg.rotation.y = 0.25; g.add(rg); o.ring = rg;
        }
        if (s.type === 'artifact' || (s.type === 'psi' && L === 'b') || (s.type === 'arms' && L === 'a')) {
          const moon = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), new THREE.MeshStandardMaterial({ color: 0xa8aec0, roughness: 0.9 }));
          g.add(moon); o.moon = moon; o.moonPh = s.sector * 1.3;
        }
        // empty slot markers + building group
        o.slotG = new THREE.Group(); g.add(o.slotG); o.buildG = new THREE.Group(); g.add(o.buildG);
        // Open building slots: a bright dashed hex pad per slot, so the limit (1 or 2) is visible on the planet itself.
        for (let i = 0; i < s.slots; i++) {
          const pad = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
          pad.position.copy(slotDirs[i]).multiplyScalar(PR * 1.01); pad.lookAt(slotDirs[i].clone().multiplyScalar(5).add(pad.position)); o.slotG.add(pad);
        }
      } else {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.065, 12, 64), new THREE.MeshBasicMaterial({ color: 0x9fe4ff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
        const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.02, 6, 64), new THREE.MeshBasicMaterial({ color: 0x8a7bff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
        const disc = new THREE.Mesh(new THREE.CircleGeometry(0.6, 48), new THREE.ShaderMaterial({
          uniforms: { uTime: U.uTime, uDim: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
          vertexShader: `varying vec2 vP; void main(){ vP=position.xy/0.6; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
          fragmentShader: `varying vec2 vP; uniform float uTime; uniform float uDim; void main(){ float r=length(vP); float a=atan(vP.y,vP.x); float sw=0.5+0.5*sin(a*3.+r*9.-uTime*2.5); float v=sw*smoothstep(1.,0.3,r)*0.55+smoothstep(0.35,0.,r)*0.7; vec3 c=mix(vec3(0.25,0.5,1.),vec3(0.75,0.5,1.),sw)*v*(1.-uDim*0.9); gl_FragColor=vec4(c,1.); }` }));
        const gg = new THREE.Group(); gg.add(ring, ring2, disc); gg.rotation.x = -Math.PI / 2 + 0.55; g.add(gg);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX_GLOW, color: 0x4d8cff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.45 }));
        halo.scale.set(3.2, 3.2, 1); g.add(halo);
        const pick = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 8), new THREE.MeshBasicMaterial({ visible: false })); pick.userData.sys = s.id; g.add(pick); pickables.push(pick);
        o.gate = gg; o.ringM = ring; o.ring2 = ring2; o.disc = disc; o.gHalo = halo; o.mesh = pick;
        o.slotG = new THREE.Group(); g.add(o.slotG); o.buildG = new THREE.Group(); g.add(o.buildG);
      }
      const hr = s.kind === 'gate' ? [0.95, 1.06] : [prOf(s) * 1.3, prOf(s) * 1.42];
      o.halo = flatRing(hr[0], hr[1], 0xffffff, 0); g.add(o.halo);
      o.target = flatRing(hr[0] + 0.22, hr[1] + 0.3, 0x8fdcff, 0); g.add(o.target);
      const bm = beaconMat('#8fdcff'); o.beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 4.5, 24, 1, true), bm); o.beacon.position.y = 2.25; o.beacon.material = bm; g.add(o.beacon);
      sysObj[s.id] = o;
    }
  }

  // Pathways: a dotted line of beads between every adjacent pair of systems. No dots = no route.
  const DOT_G = new THREE.SphereGeometry(0.12, 8, 6);
  const LANE_COL = { inner: 0xf2f4ff, cross: 0x9fc8ff, bypass: 0xb89cff, hi: 0xffd36e };
  const polar = (r, a) => new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
  // The path joining the gates either side of covered sectors swings in past the star, inside the void veil's edge.
  function bypassCurve(a, b) {
    const A = map.byId[a], B = map.byId[b], rad = (sector) => map.sectors[sector - 1].angle * Math.PI / 180;
    const between = (dir) => { const list = []; for (let s = A.sector; (s = ((s - 1 + dir + 6) % 6) + 1) !== B.sector;) list.push(s); return list; };
    const clockwise = between(1), dir = clockwise.every((s) => map.sectors[s - 1].out) ? 1 : -1, covered = dir === 1 ? clockwise : between(-1);
    return new THREE.CatmullRomCurve3([sysObj[a].pos.clone(), polar(6, rad(A.sector) + dir * 0.35), ...covered.map((s) => polar(4.5, rad(s))), polar(6, rad(B.sector) - dir * 0.35), sysObj[b].pos.clone()], false, 'centripetal');
  }
  function buildLanes() {
    const group = new THREE.Group(), curves = [], M4 = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1);
    const gap = (s) => (s.kind === 'gate' ? 1.25 : prOf(s) + 0.5);
    for (const s of map.systems) for (const n of s.adj) {
      if (s.id > n) continue;
      const t = map.byId[n], step = Math.abs(s.sector - t.sector);
      const kind = s.sector === t.sector ? 'inner' : step === 1 || step === 5 ? 'cross' : 'bypass';
      const curve = kind === 'bypass' ? bypassCurve(s.id, n) : new THREE.LineCurve3(sysObj[s.id].pos.clone(), sysObj[n].pos.clone());
      const len = curve.getLength(), ra = gap(s), rb = gap(t), count = Math.max(2, Math.round((len - ra - rb) / 0.55));
      const beads = new THREE.InstancedMesh(DOT_G, new THREE.MeshBasicMaterial({ color: LANE_COL[kind], transparent: true, opacity: 0.9, depthWrite: false }), count);
      for (let i = 0; i < count; i++) beads.setMatrixAt(i, M4.compose(curve.getPointAt((ra + (i + 0.5) * (len - ra - rb) / count) / len), Q0, S1));
      group.add(beads);
      lanes[[s.id, n].sort().join('|')] = { mesh: beads, kind };
      curves.push(curve);
    }
    world.add(group);
    buildBelts(curves);
  }
  function laneHi(key, on) { const L = lanes[key]; if (L) L.mesh.material.color.setHex(on ? LANE_COL.hi : LANE_COL[L.kind]); }

  // Impassable space: every patch of the map that is not a world, a gate or a pathway fills with drifting rocks
  // and a red radiation haze, so the only way across a sector border is gate to gate.
  function buildBelts(lanesAll) {
    const lanePts = lanesAll.flatMap((c) => c.getSpacedPoints(40)), sys = map.systems.map((x) => ({ p: sysObj[x.id].pos, r: x.kind === 'gate' ? 2.6 : prOf(x) + 2.4 }));
    const clear = (p, pad) => !sys.some((q) => q.p.distanceTo(p) < q.r + pad) && !lanePts.some((q) => q.distanceToSquared(p) < (1.25 + pad) ** 2);
    const items = [], glow = [];
    for (let k = 0; k < 1700; k++) {
      const a = Math.random() * Math.PI * 2, r = 5 + Math.sqrt(Math.random()) * 22, p = new THREE.Vector3(Math.cos(a) * r, (Math.random() - 0.5) * 0.7, Math.sin(a) * r);
      if (!clear(p, 0)) continue;
      const big = Math.random() < 0.1;
      items.push({ p, s: big ? 0.34 + Math.random() * 0.26 : 0.08 + Math.random() * 0.18, rx: Math.random() * 6, ry: Math.random() * 6, w: (Math.random() - 0.5) * 0.6, ph: Math.random() * 6 });
      if (glow.length < 90 && Math.random() < 0.12 && clear(p, 1.2)) glow.push(p);
    }
    const mesh = new THREE.InstancedMesh(ROCK_G, new THREE.MeshStandardMaterial({ color: 0x8a8174, roughness: 0.95, metalness: 0.05, flatShading: true }), items.length);
    mesh.frustumCulled = false; world.add(mesh); belt = { mesh, items };
    haze = new THREE.Group();
    for (const p of glow) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX_RAD, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 })); sp.position.copy(p).setY(-0.4); const k = 4 + Math.random() * 3; sp.scale.set(k, k, 1); sp.userData.ph = Math.random() * 6; haze.add(sp); }
    world.add(haze);
  }
  function updateBelts(t) {
    if (!belt) return;
    belt.items.forEach((it, i) => {
      rockE.set(it.rx + t * it.w, it.ry + t * it.w * 0.7, 0); rockQ.setFromEuler(rockE);
      rockV.copy(it.p); rockV.y += Math.sin(t * 0.5 + it.ph) * 0.12;
      belt.mesh.setMatrixAt(i, rockM.compose(rockV, rockQ, rockS.set(it.s, it.s * 0.8, it.s)));
    });
    belt.mesh.instanceMatrix.needsUpdate = true;
    if (haze) for (const sp of haze.children) sp.material.opacity = 0.4 + 0.2 * Math.sin(t * 0.7 + sp.userData.ph);
  }

  // Covered sectors sit under a dark veil.
  function buildVeils() {
    for (const sec of map.sectors) {
      if (!sec.out) continue;
      const a0 = (sec.angle - 30) * Math.PI / 180, vm = veilMat.clone();
      vm.uniforms = { uTime: U.uTime, uA: { value: -a0 - Math.PI / 3 } };
      const m = new THREE.Mesh(new THREE.RingGeometry(4.8, 25.5, 48, 6, -a0 - Math.PI / 3, Math.PI / 3), vm);
      m.rotation.x = -Math.PI / 2; m.position.y = 1.7; world.add(m);
    }
  }
  function buildLabels() {
    labelsEl.innerHTML = ''; sectorLabels = [];
    for (const s of map.systems) { const el = document.createElement('div'); el.className = 'lbl ' + s.kind; sysObj[s.id].label = el; labelsEl.appendChild(el); }
    for (const sec of map.sectors) {
      const el = document.createElement('div'); el.className = 'secl' + (sec.out ? ' out' : '');
      el.innerHTML = `SECTOR ${ROMAN[sec.id - 1]}${sec.out ? '<br>VOID · OUT OF PLAY' : ''}`;
      const a = sec.angle * Math.PI / 180, r = sec.out ? 15 : 26.5;
      sectorLabels.push({ el, p: new THREE.Vector3(Math.cos(a) * r, sec.out ? 1.8 : 0, Math.sin(a) * r) }); labelsEl.appendChild(el);
    }
  }
  function rebuild() {
    world.clear();
    sysObj = {}; pickables = []; lanes = {}; belt = haze = null;
    buildSystems(); buildLanes(); buildVeils(); buildLabels();
    pieces.reset();
  }

  // Each system's label: its name and the ambition it feeds, building slots used out of the limit, and ship counts.
  function updateLabels() {
    if (!drawn) return;
    const shown = pieces.counts();
    for (const s of map.systems) {
      const el = sysObj[s.id].label, b = drawn.board[s.id];
      el.className = 'lbl ' + s.kind + (s.out ? ' out' : '') + (targets[s.id] === 'slip' ? ' tgt slip' : targets[s.id] ? ' tgt' : '');
      if (s.out || !b) { el.innerHTML = ''; continue; }
      const ctl = b.control, ring = ctl != null ? ' ctl' : '', cc = ctl != null ? colors[ctl] : 'transparent';
      const pills = colors.map((c, p) => { const v = shown[`${s.id}|${p}`]; return v && v.f + v.d > 0 ? `<span class="sh" style="--c:${c}">${v.f}${v.d ? `<s>+${v.d}</s>` : ''}</span>` : ''; }).join('');
      if (s.kind === 'gate') { el.innerHTML = `<span class="g${ring}" style="--cc:${cc}">⟡ GATE ${ROMAN[s.sector - 1]}</span>` + pills; continue; }
      const amb = SUIT_AMB[s.type], used = b.buildings.filter((x) => !x.extra);
      const name = `<span class="g${ring}" style="--r:${PLANET_COL[s.type]};--cc:${cc}"><em>${RES_INFO[s.type].glyph}</em>${s.id.toUpperCase()}${amb ? ` <u>${amb.toUpperCase()}</u>` : ''}</span>`;
      const slots = `<span class="bsl ${used.length >= s.slots ? 'full' : ''}">${Array.from({ length: s.slots }, (_, i) => { const x = used[i]; return x ? `<i class="f ${x.fresh ? '' : 'dm'}" style="--c:${colors[x.p]}">${x.kind === 'city' ? '▲' : '●'}</i>` : '<i></i>'; }).join('')}<small>${used.length}/${s.slots}</small></span>`;
      el.innerHTML = name + slots + pills;
    }
  }
  const pv = new THREE.Vector3();
  function toScreen(v) { pv.copy(v).project(camera); return { x: (pv.x + 1) / 2 * W, y: (1 - pv.y) / 2 * H, z: pv.z }; }
  function placeLabels() {
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    for (const id in sysObj) {
      const o = sysObj[id], c = toScreen(o.pos), top = toScreen(o.pos.clone().addScaledVector(up, o.s.kind === 'gate' ? 0.8 : prOf(o.s) * 1.1));
      o.label.style.transform = `translate(${c.x}px,${c.y + Math.abs(c.y - top.y) + 3}px) translate(-50%,0)`;
      o.label.style.zIndex = Math.round((1 - c.z) * 10000);
    }
    for (const l of sectorLabels) { const p = toScreen(l.p); l.el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-50%)`; }
  }

  // A ring in the controller's colour under each system; covered sectors go dark.
  function syncSystems() {
    for (const s of map.systems) {
      const o = sysObj[s.id], out = s.out, ctl = out ? null : drawn.board[s.id]?.control ?? null, dim = out ? 1 : 0;
      o.halo.material.color.set(ctl != null ? colors[ctl] : '#9fb4ff'); o.halo.material.opacity = ctl != null ? 0.7 : 0.08;
      o.slotG.visible = !out;
      if (o.mat) { o.mat.uniforms.uDim.value = dim; o.atmo.material.uniforms.uDim.value = dim; if (o.ring) o.ring.material.uniforms.uDim.value = dim; }
      if (o.gate) { o.disc.material.uniforms.uDim.value = dim; o.ringM.material.opacity = out ? 0.12 : 0.95; o.ring2.material.opacity = out ? 0.05 : 0.6; o.gHalo.material.opacity = out ? 0.05 : 0.45; }
    }
  }
  // While a battle is on screen the map keeps showing the view from the moment of the roll (`held`).
  function draw(opt) { drawn = held ?? latest; syncSystems(); pieces.sync(drawn.board, opt); }

  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  let down = null;
  function pick(e) {
    const r = canvas.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const id = ray.intersectObjects(pickables, false)[0]?.object.userData.sys;
    return id && !map.byId[id].out ? id : null;
  }
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) { const id = pick(e); if (id) hooks.onPick?.(id); } down = null; });
  canvas.addEventListener('pointermove', (e) => { const id = pick(e); hoverSys = id; canvas.style.cursor = id && targets[id] ? 'pointer' : id ? 'help' : 'grab'; hooks.onHover?.(id, e); });
  canvas.addEventListener('pointerleave', () => { hoverSys = null; hooks.onHover?.(null); });

  const clock = new THREE.Clock();
  function frame() {
    requestAnimationFrame(frame);
    if (!canvas.offsetParent || !latest) return;
    const t = clock.getElapsedTime(), now = performance.now();
    U.uTime.value = t;
    stepCam(now); if (!camTween) controls.update();
    scene.userData.star.userData.tick(t);
    pieces.tick(t, now); updateBelts(t);
    for (const id in sysObj) {
      const o = sysObj[id], k = targets[id] ? 1 : 0, pul = 0.55 + 0.45 * Math.sin(t * 4);
      if (o.moon) { const a = t * 0.5 + o.moonPh, r = prOf(o.s) + 0.6; o.moon.position.set(Math.cos(a) * r, Math.sin(a) * 0.35, Math.sin(a) * r); }
      if (o.gate) { o.ringM.rotation.z = t * 0.3; o.ring2.rotation.z = -t * 0.5; }
      o.target.material.opacity = k * (0.35 + 0.6 * pul); o.target.scale.setScalar(1 + 0.08 * pul * k);
      o.beacon.material.uniforms.uOp.value += ((k ? 0.55 : 0) - o.beacon.material.uniforms.uOp.value) * 0.15;
      o.beacon.visible = o.beacon.material.uniforms.uOp.value > 0.01;
      if (o.mat) o.mat.uniforms.uHiAmt.value += (((hoverSys === id ? 0.5 : 0) + k * 0.25 * pul) - o.mat.uniforms.uHiAmt.value) * 0.2;
    }
    placeLabels();
    renderer.render(scene, camera);
  }
  frame();

  return {
    // v: { out, map, board, colors } from the server's view of the game.
    update(v) {
      const key = [v.out.join(), Object.entries(v.map).map(([id, m]) => id + m.type + m.adj.length).join(), v.colors.join()].join('|');
      latest = v;
      if (key !== mapKey) { mapKey = key; colors = v.colors; map = layoutSystems(v.out, v.map); held = null; rebuild(); }
      if (!held) draw();
    },
    // ids: { [systemId]: 'tgt' | 'src' | 'slip' }
    highlight(ids) {
      targets = ids;
      for (const id in sysObj) { const col = ids[id] === 'slip' ? 0xb89cff : ids[id] === 'src' ? 0xffc56e : 0x8fdcff; sysObj[id].target.material.color.setHex(col); sysObj[id].beacon.material.uniforms.uColor.value.setHex(col); }
      updateLabels();
    },
    view: viewCmd,
    // While a battle's dice are on screen the map holds still; battleFx fires the volley, then shows the damage.
    freeze() { held = latest; },
    battleFx(info) { const mine = held; pieces.battleFx(info); setTimeout(() => { if (held === mine) held = null; draw({ explodeAt: info.sys }); }, 650); },
    pulse(id, color, size = 2.6, life = 900) { pieces.pulseRing(id ? sysObj[id].pos : new THREE.Vector3(), color, size, life); },
    sysScreen(id) { const p = toScreen(sysObj[id].pos); return { x: p.x, y: p.y }; },
    setScale(k) { renderer.setPixelRatio(Math.max(1, Math.min(2, (window.devicePixelRatio || 1) * k))); renderer.setSize(W, H, false); },
  };
}

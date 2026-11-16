// Cryptid · Lantern Expedition: the 3D table (three.js r128).
// Draws S.map as a twilight clearing, keeps one mesh per entry of S.pieces, and plays each batch of
// server events as a beat table (BEATS). The server state stays the only source of truth.
(() => {
  const T = window.THREE;
  const COLS = 12, N = 108, SQ3 = Math.sqrt(3), R = 0.94;

  // ---------- palette: five hues that stay apart under moonlight ----------
  const TERRAIN = {
    water: { top: "#2a7cc8", h: 0.22 },
    swamp: { top: "#7a52ae", h: 0.36 },
    desert: { top: "#dcaa45", h: 0.5 },
    forest: { top: "#2d8c48", h: 0.62 },
    mountain: { top: "#9a9eae", h: 0.9 },
  };
  const STRUCT = { white: "#f6f3ea", green: "#25b06e", blue: "#3d86ff", black: "#25252c" };
  const STRUCT_RING = { white: "#fffbe8", green: "#4dffa6", blue: "#66a8ff", black: "#d8cff0" };
  const TERR_LINE = { bear: "#fff1c9", cougar: "#ff4a3d" };
  const ACCENT = "#ffc66b";

  const hexXZ = (i) => { const c = i % COLS, r = Math.floor(i / COLS); return [c * 1.5 - 8.25, (r + (c & 1) * 0.5) * SQ3 - 7.36]; };
  const byPos = new Map();
  for (let i = 0; i < N; i++) { const [x, z] = hexXZ(i); byPos.set(`${Math.round(x * 10)},${Math.round(z * 10)}`, i); }
  const neighbourAcross = (i, k) => { const [x, z] = hexXZ(i), a = (k + 0.5) * Math.PI / 3; return byPos.get(`${Math.round((x + Math.cos(a) * SQ3) * 10)},${Math.round((z + Math.sin(a) * SQ3) * 10)}`); };
  const actorOf = (S) => (S.phase === "setup" ? S.turn : S.phase === "play" ? (S.penalty ?? S.search?.redo ?? S.turn) : -1);

  const mulberry = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const E = {
    outCubic: (p) => 1 - (1 - p) ** 3, inOut: (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2), inQuad: (p) => p * p,
    outBack: (p) => 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2,
    outBounce: (p) => { const n = 7.5625, d = 2.75; if (p < 1 / d) return n * p * p; if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75; if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375; return n * (p -= 2.625 / d) * p + 0.984375; },
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix = (a, b, t) => new T.Color(a).lerp(new T.Color(b), t);
  const shade = (hex, f) => new T.Color(hex).multiplyScalar(f);
  const M4 = (x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
  const sfx = (name, delay) => window.sfx?.(name, delay);

  function canvasTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); return new T.CanvasTexture(c); }

  // Merges primitives into one vertex-coloured, flat-shaded geometry (one draw call per hex).
  class Builder {
    constructor(seed = 1) { this.p = []; this.n = []; this.c = []; this.s = []; this.w = []; this.g = []; this.r = mulberry(seed); }
    get empty() { return !this.p.length; }
    add(geo, m, color, o = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(); geo.dispose();
      if (m) g.applyMatrix4(m);
      const P = g.attributes.position, Nn = g.attributes.normal, col = new T.Color();
      g.computeBoundingBox(); const y0 = o.swayBase ?? g.boundingBox.min.y, yh = o.swayH ?? (g.boundingBox.max.y - y0 || 1), yTop = g.boundingBox.max.y;
      const va = new T.Vector3(), vb = new T.Vector3(), vc = new T.Vector3(), sum = new T.Vector3();
      for (let t = 0; t < P.count; t += 3) {
        va.fromBufferAttribute(P, t); vb.fromBufferAttribute(P, t + 1); vc.fromBufferAttribute(P, t + 2);
        const fn = vc.clone().sub(vb).cross(va.clone().sub(vb)).normalize();
        sum.set(Nn.getX(t) + Nn.getX(t + 1) + Nn.getX(t + 2), Nn.getY(t) + Nn.getY(t + 1) + Nn.getY(t + 2), Nn.getZ(t) + Nn.getZ(t + 1) + Nn.getZ(t + 2));
        if (fn.dot(sum) < 0) fn.negate();
        col.set(typeof color === "function" ? color((va.y + vb.y + vc.y) / 3, fn.y) : color);
        const j = 1 + (this.r() - 0.5) * (o.jit ?? 0.07); col.r *= j; col.g *= j; col.b *= j;
        for (let v = t; v < t + 3; v++) {
          this.p.push(P.getX(v), P.getY(v), P.getZ(v)); this.n.push(fn.x, fn.y, fn.z); this.c.push(col.r, col.g, col.b);
          this.s.push(o.sway ? o.sway * Math.max(0, (P.getY(v) - y0) / yh) : 0);
          this.w.push(o.wave && P.getY(v) > yTop - 0.001 ? 1 : 0);
          this.g.push(o.glow ?? 0);
        }
      }
      g.dispose(); return this;
    }
    build() {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute("color", new T.Float32BufferAttribute(this.c, 3)); g.setAttribute("aSway", new T.Float32BufferAttribute(this.s, 1));
      g.setAttribute("aWave", new T.Float32BufferAttribute(this.w, 1)); g.setAttribute("aGlow", new T.Float32BufferAttribute(this.g, 1));
      g.computeBoundingSphere(); return g;
    }
  }

  window.LanternTable = { actorOf, create };

  function create(canvas, hooks = {}) {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = matchMedia("(pointer: coarse)").matches;
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(devicePixelRatio, coarse ? 2 : 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = !coarse;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const camera = new T.PerspectiveCamera(36, 1, 0.5, 300);
    const scene = new T.Scene();
    const U = { time: { value: 0 }, sway: { value: reduced ? 0 : 0.07 } };
    const owned = new Set();
    const own = (x) => { owned.add(x); return x; };

    const GLOW = own(canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.22, "rgba(255,255,255,.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }));
    const FOGTEX = own(canvasTex(256, 128, (g) => { for (let k = 0; k < 9; k++) { const x = 40 + k * 22, y = 64 + Math.sin(k * 1.7) * 14, r = 34 + (k % 3) * 10; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(255,255,255,.5)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 256, 128); } }));
    const VGRAD = own(canvasTex(4, 128, (g) => { const gr = g.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.5, "rgba(255,255,255,.35)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 4, 128); }));

    // Faceted world material: GPU sway for foliage, water shimmer, flickering glow, and a base
    // self-light so terrain hues survive the night (readability beats mood).
    function worldMat(extra = {}, base = 0.15) {
      const m = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x000000, shininess: 0, ...extra });
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = U.time; sh.uniforms.uSway = U.sway; sh.uniforms.uBase = { value: base };
        sh.vertexShader = "attribute float aSway;\nattribute float aWave;\nattribute float aGlow;\nuniform float uTime;\nuniform float uSway;\nvarying float vWave;\nvarying float vGlow;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
          vec4 wq = modelMatrix * vec4(transformed, 1.0);
          float sw = aSway * uSway * (sin(uTime * 1.7 + wq.x * 0.8 + wq.z * 0.6) + 0.45 * sin(uTime * 3.3 + wq.z * 1.4));
          transformed.x += sw; transformed.z += sw * 0.55;
          transformed.y += aWave * 0.03 * sin(uTime * 1.9 + wq.x * 1.7 + wq.z * 1.2);
          vWave = aWave * step(0.5, normal.y) * pow(0.5 + 0.5 * sin(uTime * 2.1 + wq.x * 2.3 - wq.z * 1.9), 4.0);
          vGlow = aGlow * (0.8 + 0.2 * sin(uTime * 11.0 + wq.x * 3.0) * sin(uTime * 6.7 + wq.z * 2.0));`);
        sh.fragmentShader = "uniform float uBase;\nvarying float vWave;\nvarying float vGlow;\n" + sh.fragmentShader
          .replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb += vWave * 0.26;")
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * (uBase + vGlow * 1.6);");
      };
      return own(m);
    }
    const MAT = {
      base: worldMat(),
      hover: worldMat({ emissive: new T.Color("#5a3d12") }, 0.26),
      dim: worldMat({ color: new T.Color("#4a4a58") }, 0.08),
      dimHover: worldMat({ color: new T.Color("#6a6a78"), emissive: new T.Color("#3a2810") }, 0.1),
      props: worldMat({}, 0.06),
      lines: own(new T.MeshBasicMaterial({ vertexColors: true })),
    };

    // Pieces: own colour, self-lit, a Fresnel rim and a dark hull so they read on every terrain.
    const PGEO = { disc: own(new T.CylinderGeometry(0.34, 0.34, 0.15, 20)), cube: own(new T.BoxGeometry(0.4, 0.4, 0.4)) };
    const HULL = own(new T.MeshBasicMaterial({ color: "#05060a", side: T.BackSide }));
    const pmats = new Map();
    function pieceMat(color) {
      if (pmats.has(color)) return pmats.get(color);
      const c = new T.Color(color), rim = mix(color, "#ffffff", 0.65);
      const m = new T.MeshStandardMaterial({ color: c, roughness: 0.38, metalness: 0.05, flatShading: true, emissive: c.clone().multiplyScalar(0.42) });
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uRim = { value: rim };
        sh.fragmentShader = "uniform vec3 uRim;\n" + sh.fragmentShader.replace("#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\n  totalEmissiveRadiance += uRim * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.2) * 1.4;");
      };
      pmats.set(color, own(m)); return m;
    }
    function pieceMesh(kind, color) {
      const m = new T.Mesh(PGEO[kind], pieceMat(color)), hull = new T.Mesh(PGEO[kind], HULL);
      hull.scale.set(kind === "cube" ? 1.13 : 1.09, kind === "cube" ? 1.13 : 1.4, kind === "cube" ? 1.13 : 1.09);
      m.add(hull); m.castShadow = true; return m;
    }

    // ---------- clocks: sim time drives game beats (can run fast or skip); ambient time drives the world ----------
    let simT = 0, ambT = 0, rate = 1, skip = false;
    const tweens = new Set();
    const tween = (dur, fn, delay = 0) => {
      if (skip) { fn(1); return Promise.resolve(); }
      return new Promise((res) => tweens.add({ t0: simT + delay, dur: Math.max(dur, 1e-4), fn, res }));
    };
    const wait = (s) => tween(s, () => {});
    const flush = () => { for (const tw of [...tweens]) { tweens.delete(tw); tw.fn(1); tw.res(); } };
    const motion = (s) => (reduced ? 0 : s);

    // ---------- lights and the clearing ----------
    const lights = [];
    const keepLight = (l, base) => { l.userData.base = base; l.intensity = base; lights.push(l); scene.add(l); return l; };
    keepLight(new T.HemisphereLight("#b9c8ef", "#2a2a24"), 0.78);
    const moon = keepLight(new T.DirectionalLight("#dfe6ff"), 0.7); moon.position.set(-12, 20, -10);
    if (renderer.shadowMap.enabled) { moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024); const c = moon.shadow.camera; c.left = c.bottom = -12; c.right = c.top = 12; c.near = 1; c.far = 60; moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.02; }
    keepLight(new T.DirectionalLight("#ffe2b8"), 0.35).position.set(6, 14, 18);
    const camp = keepLight(new T.PointLight("#ffae5a", 1, 18, 1.6), 1.0); camp.position.set(0.4, 2.2, 12);
    scene.fog = new T.FogExp2("#121c2c", 0.012);
    const hoverLight = new T.PointLight("#ffcf8a", 0, 5, 1.5); scene.add(hoverLight);
    const selLight = new T.PointLight("#ffd28a", 0, 5.5, 1.4); scene.add(selLight);
    const beamLight = new T.PointLight("#ffd28a", 0, 6, 1.4); scene.add(beamLight);
    const watchLight = new T.PointLight("#ffcf80", 0, 7, 1.6); scene.add(watchLight);
    const revealSpot = new T.SpotLight(ACCENT, 0, 0, 0.16, 0.5, 1); scene.add(revealSpot, revealSpot.target);
    let dimF = 1;

    const ambient = [];
    function buildClearing() {
      const gb = new Builder(11);
      gb.add(new T.CylinderGeometry(70, 70, 0.2, 40).translate(0, -0.1, 0), null, "#16241f", { jit: 0.12 });
      const rr = gb.r;
      for (let k = 0; k < 120; k++) {
        const a = rr() * Math.PI * 2, rad = 15 + rr() * 16, x = Math.cos(a) * rad, z = Math.sin(a) * rad * 0.9;
        if (z > 13 && Math.abs(x) < 16) continue;
        pine(gb, x, 0, z, 2.2 + rr() * 2.2);
      }
      for (let k = 0; k < 30; k++) { const a = rr() * Math.PI * 2, rad = 12.5 + rr() * 5; rock(gb, Math.cos(a) * rad, 0, Math.sin(a) * rad, 1.5 + rr() * 2); }
      // The treeline never casts shadows: that was the prototype's frame-rate limit.
      const m = new T.Mesh(gb.build(), MAT.props); m.receiveShadow = true; scene.add(m);
      const moonS = new T.Sprite(new T.SpriteMaterial({ map: GLOW, color: "#dfe8ff", transparent: true, depthWrite: false, fog: false }));
      moonS.scale.set(16, 16, 1); moonS.position.set(-26, 22, -55); scene.add(moonS);
      const disc = new T.Mesh(new T.CircleGeometry(2.6, 18), new T.MeshBasicMaterial({ color: "#f4f1e6", fog: false })); disc.position.copy(moonS.position); disc.lookAt(0, 0, 0); scene.add(disc);
      // Fog banks: thick at the rim, a thin veil over the board.
      for (let k = 0; k < 14; k++) {
        const overBoard = k % 2 === 0;
        const sp = new T.Sprite(new T.SpriteMaterial({ map: FOGTEX, color: "#a9bcd6", transparent: true, depthWrite: false, opacity: overBoard ? 0.06 : 0.16 + (k % 3) * 0.04 }));
        const w = 12 + (k % 4) * 3; sp.scale.set(w, w * 0.32, 1);
        const z = overBoard ? -9 + k * 1.3 : (k % 4 < 2 ? -13 : 12) + (k % 3), y = overBoard ? 0.3 + (k % 3) * 0.2 : 0.8 + (k % 3) * 0.5, x0 = (k * 7.3) % 30 - 15, v = 0.3 + (k % 4) * 0.1;
        sp.userData.fog = { y, z }; scene.add(sp);
        ambient.push((t) => { sp.position.set(((x0 + t * v + 22) % 44) - 22, y + Math.sin(t * 0.3 + k) * 0.2, z); });
      }
      // Watching eyes in the treeline (no bodies, only eyes).
      for (const [ex, ez, ph] of [[-9, -15, 0], [13, -12, 3.1], [-15.5, 2, 5.3], [16, 4, 1.7], [3, -17, 8.2]]) {
        const eg = new T.Group(), em = new T.MeshBasicMaterial({ color: "#ffd75a", fog: false });
        for (const dx of [-0.16, 0.16]) { const e = new T.Mesh(new T.SphereGeometry(0.07, 6, 4), em); e.position.x = dx; eg.add(e); }
        eg.position.set(ex, 1.1 + (ph % 1) * 0.6, ez); eg.lookAt(0, 1.3, 0); scene.add(eg);
        ambient.push((t) => { const c = (t + ph) % 9; eg.visible = c > 2.5; eg.scale.y = c % 3.1 < 0.12 ? 0.1 : 1; });
      }
    }

    // Fireflies. Additive vertex colours, so a dark colour is an unlit firefly. swarm.k pulls them to the habitat.
    const swarm = { k: 0, at: null };
    function buildFireflies() {
      const n = 140, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
      const seed = [...Array(n)].map((_, k) => [Math.sin(k * 91.7) * 14, 0.4 + Math.abs(Math.sin(k * 3.1)) * 2.6, Math.cos(k * 47.3) * 12, k * 0.37]);
      const fg = new T.BufferGeometry(); fg.setAttribute("position", new T.BufferAttribute(pos, 3)); fg.setAttribute("color", new T.BufferAttribute(col, 3));
      const pts = new T.Points(fg, new T.PointsMaterial({ size: 0.42, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
      pts.frustumCulled = false; scene.add(pts);
      ambient.push((t) => {
        const tt = reduced ? 0 : t, s = swarm.k, h = swarm.at;
        // Swarming fireflies grow and turn mint so they read against the gold pillar.
        pts.material.size = 0.42 + 0.34 * s;
        for (let k = 0; k < n; k++) {
          const [x, y, z, ph] = seed[k];
          let px = x + Math.sin(tt * 0.3 + ph * 3) * 1.4, py = y + Math.sin(tt * 0.7 + ph * 5) * 0.4, pz = z + Math.cos(tt * 0.25 + ph * 2) * 1.4;
          let f = reduced ? 0.55 : Math.max(0, Math.sin(t * 1.6 + ph * 9)) ** 3;
          if (s > 0 && h) {
            const a = tt * (1.2 + (k % 5) * 0.15) + ph * 7, rr = 0.8 + (k % 7) * 0.17 + Math.sin(tt * 2 + k) * 0.1;
            const sx = h.x + Math.cos(a) * rr, sy = h.y + 0.3 + (k % 9) * 0.2 + Math.sin(tt * 1.7 + ph * 4) * 0.15, sz = h.z + Math.sin(a) * rr;
            px = lerp(px, sx, s); py = lerp(py, sy, s); pz = lerp(pz, sz, s); f = lerp(f, 0.75 + 0.25 * Math.sin(t * 6 + k), s);
          }
          pos[k * 3] = px; pos[k * 3 + 1] = py; pos[k * 3 + 2] = pz;
          col[k * 3] = f * lerp(1, 0.5, s); col[k * 3 + 1] = f * lerp(0.9, 1, s); col[k * 3 + 2] = f * lerp(0.45, 0.8, s);
        }
        fg.attributes.position.needsUpdate = fg.attributes.color.needsUpdate = true;
      });
    }

    // ---------- decoration kit ----------
    function pine(b, x, y, z, s) {
      s *= 1.25; const r = b.r;
      b.add(new T.CylinderGeometry(0.04 * s, 0.06 * s, 0.2 * s, 5), M4(x, y + 0.1 * s, z), "#3a2a20");
      const greens = ["#1f5a35", "#26693e", "#1b4f2f"];
      for (let k = 0; k < 3; k++) b.add(new T.ConeGeometry((0.3 - k * 0.075) * s, 0.36 * s, 6), M4(x, y + (0.32 + k * 0.2) * s, z, r() * 3), greens[k], { sway: 1, swayBase: y, swayH: 1 * s });
    }
    function peak(b, x, y, z, s) {
      const H = 0.85 * s, rad = 0.42 * s, ry = b.r() * 3;
      b.add(new T.ConeGeometry(rad, H, 5), M4(x, y + H / 2, z, ry), "#767b8e");
      const hc = H * 0.24; b.add(new T.ConeGeometry(rad * (hc / H) * 1.07, hc, 5), M4(x, y + H - hc / 2 + 0.005, z, ry), "#e8ecf8");
    }
    function reeds(b, x, y, z) {
      for (let k = 0; k < 5; k++) {
        const dx = x + (b.r() - 0.5) * 0.34, dz = z + (b.r() - 0.5) * 0.3, h = 0.3 + b.r() * 0.22;
        b.add(new T.CylinderGeometry(0.012, 0.018, h, 3), M4(dx, y + h / 2, dz), "#9cbf62", { sway: 1.6, swayBase: y, swayH: h });
        b.add(new T.CylinderGeometry(0.03, 0.03, 0.09, 5), M4(dx, y + h, dz), "#6b4a2a", { sway: 1.6, swayBase: y, swayH: h });
      }
    }
    function rock(b, x, y, z, s) { b.add(new T.DodecahedronGeometry(0.15 * s, 0), M4(x, y + 0.06 * s, z, b.r() * 3, 1, 0.7), "#6c6252"); }
    function structure(b, st, y) {
      const c = STRUCT[st.colour], z = -0.32, k = 1.15;
      if (st.type === "stone") {
        b.add(new T.CylinderGeometry(0.27 * k, 0.31 * k, 0.06, 8), M4(0, y + 0.03, z), "#8c877d");
        b.add(new T.CylinderGeometry(0.15 * k, 0.21 * k, 0.82 * k, 8), M4(0, y + 0.47 * k, z, 0.2, 1, 1, 1, 0.05, 0.04), c, { jit: 0.03 });
        b.add(new T.CylinderGeometry(0.105 * k, 0.15 * k, 0.08, 8), M4(0.02, y + 0.92 * k, z, 0.2), shade(c, 1.08), { jit: 0.02 });
        b.add(new T.CylinderGeometry(0.205 * k, 0.205 * k, 0.06, 8), M4(0, y + 0.36 * k, z, 0.2, 1, 1, 1, 0.05, 0.04), STRUCT_RING[st.colour], { glow: 0.7, jit: 0 });
      } else {
        const roof = st.colour === "white" ? "#b9ab98" : st.colour === "black" ? "#3a3a44" : shade(c, 0.62);
        b.add(new T.BoxGeometry(0.52 * k, 0.34 * k, 0.42 * k), M4(0, y + 0.17 * k, z), c, { jit: 0.03 });
        const tri = new T.Shape([new T.Vector2(-0.34 * k, 0), new T.Vector2(0.34 * k, 0), new T.Vector2(0, 0.28 * k)]);
        b.add(new T.ExtrudeGeometry(tri, { depth: 0.52 * k, bevelEnabled: false }), M4(0, y + 0.34 * k, z - 0.26 * k), roof);
        b.add(new T.BoxGeometry(0.07, 0.16, 0.07), M4(0.16, y + 0.58, z - 0.06), "#6b5a4a");
        b.add(new T.BoxGeometry(0.12, 0.22, 0.02), M4(-0.12, y + 0.11, z + 0.25), "#3a281c");
        b.add(new T.BoxGeometry(0.12, 0.1, 0.02), M4(0.14, y + 0.22, z + 0.25), "#ffcf6b", { glow: 1.4 });
      }
    }
    // Unlit overlay lines: territory borders (dark under-stroke + bright stroke) and a ring at each structure.
    function territoryEdges(lb, map, i, y) {
      const a = map.animal[i]; if (!a) return;
      const rIn = 0.78;
      for (let k = 0; k < 6; k++) {
        const j = neighbourAcross(i, k);
        if (j != null && map.animal[j] === a) continue;
        const a0 = (k * Math.PI) / 3, a1 = ((k + 1) * Math.PI) / 3;
        const p0 = [Math.cos(a0) * rIn, Math.sin(a0) * rIn], p1 = [Math.cos(a1) * rIn, Math.sin(a1) * rIn];
        const spans = a === "bear" ? [[0.02, 0.28], [0.37, 0.63], [0.72, 0.98]] : [[-0.05, 1.05]];
        const seg = (s0, s1, w, h, col) => {
          const x0 = lerp(p0[0], p1[0], s0), z0 = lerp(p0[1], p1[1], s0), x1 = lerp(p0[0], p1[0], s1), z1 = lerp(p0[1], p1[1], s1);
          lb.add(new T.BoxGeometry(Math.hypot(x1 - x0, z1 - z0), h, w), M4((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0)), col, { jit: 0 });
        };
        seg(-0.06, 1.06, 0.17, 0.035, "#07080c");
        for (const [s0, s1] of spans) seg(s0, s1, 0.09, 0.06, TERR_LINE[a]);
      }
    }

    // ---------- the board ----------
    let hexes = [], seats = [], map = null, players = [], you = 0, built = false;
    const pickGeo = own(new T.CylinderGeometry(R, R, 1, 6, 1, false, Math.PI / 6).translate(0, 0.5, 0));
    const pickMat = own(new T.MeshBasicMaterial({ visible: false }));
    const heightOf = (i) => TERRAIN[map.terrain[i]].h + (mulberry(i * 7919 + 3)() - 0.5) * 0.06;

    function buildHex(i) {
      const t = map.terrain[i], h = heightOf(i), b = new Builder(i * 31 + 7), lb = new Builder(i + 5000), top = TERRAIN[t].top;
      const prism = new T.CylinderGeometry(R * 0.955, R, h, 6, 1, false, Math.PI / 6).translate(0, h / 2, 0);
      b.add(prism, null, (cy, ny) => (ny > 0.5 ? top : cy > h - 0.1 ? shade(top, 0.62) : "#2b313c"), { wave: t === "water", jit: 0.05 });
      const st = map.structures.find((s) => s.at === i);
      if (st) {
        structure(b, st, h);
        lb.add(new T.RingGeometry(0.34, 0.44, 16).rotateX(-Math.PI / 2), M4(0, h + 0.012, -0.32), STRUCT_RING[st.colour], { jit: 0 });
      }
      territoryEdges(lb, map, i, h);
      const r = b.r, spots = st ? [205, 335] : [195, 245, 300, 345].filter(() => r() < 0.8);
      const at = (deg, rad = 0.52 + r() * 0.16) => [Math.cos((deg * Math.PI) / 180) * rad, Math.sin((deg * Math.PI) / 180) * rad];
      if (t === "forest") for (const d of spots.length ? spots : [270]) { const [x, z] = at(d + (r() - 0.5) * 20); pine(b, x, h, z, 0.75 + r() * 0.3); }
      if (t === "mountain") { const [x, z] = at(st ? 205 : 262, st ? 0.6 : 0.45); peak(b, x, h, z, st ? 0.7 : 0.92); if (!st) { const [x2, z2] = at(330, 0.6); peak(b, x2, h, z2, 0.6); } }
      if (t === "swamp") {
        b.add(new T.CylinderGeometry(0.3, 0.3, 0.015, 7), M4(0.28, h + 0.008, -0.2), "#3e2b5e", { wave: true });
        const [x, z] = at(st ? 210 : 230); reeds(b, x, h, z);
        for (let k = 0; k < 3; k++) { const [wx, wz] = at(300 + k * 20, 0.62); b.add(new T.IcosahedronGeometry(0.045, 0), M4(wx, h + 0.05, wz), "#86f2d4", { glow: 1.2, jit: 0 }); }
      }
      if (t === "desert") {
        if (!st) b.add(new T.SphereGeometry(0.34, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), M4(-0.22, h, -0.38, r() * 3, 1, 0.34, 0.8), "#f6d27e");
        const [x, z] = at(st ? 335 : 300); rock(b, x, h, z, 1.1);
        const [x2, z2] = at(st ? 200 : 215, 0.66); rock(b, x2, h, z2, 0.7);
      }
      const mesh = new T.Mesh(b.build(), MAT.base); mesh.castShadow = mesh.receiveShadow = renderer.shadowMap.enabled;
      const grp = new T.Group(); const [x, z] = hexXZ(i); grp.position.set(x, 0, z); grp.add(mesh);
      if (!lb.empty) grp.add(new T.Mesh(lb.build(), MAT.lines));
      // The pick prism stays at rest height: a hovered hex lifts visually but never steals the
      // pointer from the hex behind it.
      const pick = new T.Mesh(pickGeo, pickMat); pick.scale.y = h + 0.02; pick.userData.i = i; pick.position.set(x, 0, z); scene.add(pick);
      const pcs = new T.Group(); grp.add(pcs);
      scene.add(grp);
      return { i, h, x, z, grp, mesh, pick, pcs, meshes: [], lift: 0, bump: 0, introY: 0, state: "base" };
    }
    const topOf = (i) => { const hx = hexes[i]; return new T.Vector3(hx.x, hx.grp.position.y + hx.h + 0.25, hx.z); };

    function slot(list, k) {
      const p = list[k];
      if (p.k === "disc") { const d = list.slice(0, k).filter((x) => x.k === "disc").length; return new T.Vector3(-0.1, 0.075 + d * 0.16, 0.2); }
      const n = list.filter((x) => x.k === "cube").length, ci = list.slice(0, k).filter((x) => x.k === "cube").length;
      return new T.Vector3(0.36 + (ci - (n - 1) / 2) * 0.45, 0.2, 0.42);
    }
    function addPiece(hx, list, k, pending) {
      const pc = list[k], m = pieceMesh(pc.k, players[pc.p]?.color ?? "#999");
      const s = slot(list, k); m.position.set(s.x, hx.h + s.y, s.z); m.rotation.y = pc.k === "cube" ? ((hx.i * 0.37 + k) % 0.5) - 0.25 : 0;
      Object.assign(m.userData, { p: pc.p, k: pc.k, pending });
      m.visible = !pending; hx.pcs.add(m); hx.meshes.push(m); return m;
    }
    function relayout(hx, list) { hx.meshes.forEach((m, k) => { if (m.userData.dropping || !list[k]) return; const s = slot(list, k); m.userData.to = new T.Vector3(s.x, hx.h + s.y, s.z); }); }

    // ---------- seats: one lantern per player around the clearing, you at the front ----------
    function nameTag(name, color) {
      const tex = canvasTex(256, 64, (g, w, h) => {
        g.font = "28px 'Special Elite', monospace"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillStyle = "rgba(10,14,22,.78)"; const tw = Math.min(w - 8, g.measureText(name).width + 28); g.fillRect((w - tw) / 2, 10, tw, 44);
        g.fillStyle = color; g.fillRect((w - tw) / 2, 50, tw, 4);
        g.fillStyle = "#f3e6c6"; g.fillText(name.length > 14 ? name.slice(0, 13) + "…" : name, w / 2, 33);
      });
      own(tex);
      const s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
      s.scale.set(2.4, 0.6, 1); return s;
    }
    function seatMarker(p) {
      const n = players.length, slotN = (p - you + n) % n, ang = Math.PI / 2 + slotN * (2 * Math.PI / n);
      const x = Math.cos(ang) * 11.8, z = Math.sin(ang) * (slotN === 0 ? 11.2 : 10.4), col = players[p].color, b = new Builder(p + 900), g = new T.Group();
      b.add(new T.BoxGeometry(0.14, 2.0, 0.14), M4(0, 1.0, 0), "#3b2c22");
      b.add(new T.BoxGeometry(0.6, 0.08, 0.1), M4(0.22, 1.96, 0), "#3b2c22");
      b.add(new T.BoxGeometry(0.3, 0.06, 0.3), M4(0.42, 1.63, 0), "#1c1714");
      b.add(new T.BoxGeometry(0.24, 0.32, 0.24), M4(0.42, 1.44, 0), mix(col, "#fff2c0", 0.35), { glow: 1.6, jit: 0 });
      b.add(new T.ConeGeometry(0.2, 0.14, 4), M4(0.42, 1.73, 0, Math.PI / 4), "#1c1714");
      const mesh = new T.Mesh(b.build(), MAT.props); g.add(mesh);
      const halo = new T.Sprite(new T.SpriteMaterial({ map: GLOW, color: mix(col, "#ffcf80", 0.4), blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.9, fog: false }));
      halo.scale.set(2.2, 2.2, 1); halo.position.set(0.42, 1.44, 0); g.add(halo);
      const tag = nameTag(players[p].name, col); tag.position.set(0.2, 2.55, 0); g.add(tag);
      g.position.set(x, 0, z); g.rotation.y = -ang + Math.PI / 2; scene.add(g);
      const ry = g.rotation.y, anchor = new T.Vector3(x + Math.cos(ry) * 0.42, 1.44, z - Math.sin(ry) * 0.42);
      return { g, halo, anchor, col: halo.material.color.clone(), flare: 0, active: 0, red: 0, pop: 1 };
    }

    // ---------- interaction visuals ----------
    const selRing = new T.Mesh(own(new T.RingGeometry(0.78, 0.97, 6, 1)), own(new T.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })));
    selRing.rotation.x = -Math.PI / 2; selRing.visible = false; scene.add(selRing);
    const glowDecal = (color) => { const m = new T.Mesh(own(new T.PlaneGeometry(2.6, 2.6)), own(new T.MeshBasicMaterial({ map: GLOW, color, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }))); m.rotation.x = -Math.PI / 2; scene.add(m); return m; };
    const hoverGlow = glowDecal("#ffb85a"), selGlow = glowDecal("#ffd48a");
    const mineGeo = own(new T.RingGeometry(0.62, 0.74, 6, 1)), mineMat = own(new T.MeshBasicMaterial({ color: "#7df7ff", transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false }));
    let view = { sel: null, dim: null, mine: null, interactive: true }, hovered = -1, mineMarks = [];

    function applyView() {
      for (const hx of hexes) {
        const dim = view.dim ? !view.dim.has(hx.i) : false, hov = hx.i === hovered;
        const mat = dim ? (hov ? MAT.dimHover : MAT.dim) : hov ? MAT.hover : MAT.base;
        if (hx.mesh.material !== mat) hx.mesh.material = mat;
      }
      for (const m of mineMarks) m.parent?.remove(m);
      mineMarks = [];
      if (view.mine) for (const i of view.mine) { const hx = hexes[i]; if (!hx) continue; const m = new T.Mesh(mineGeo, mineMat); m.rotation.x = -Math.PI / 2; m.position.y = hx.h + 0.02; hx.grp.add(m); mineMarks.push(m); }
      const s = view.sel;
      if (s == null || !hexes[s]) { selRing.visible = false; return; }
      selRing.visible = true; selRing.removeFromParent?.(); hexes[s].grp.add(selRing); selRing.position.set(0, hexes[s].h + 0.04, 0);
    }

    // ---------- event beats ----------
    function ripple(i, color) {
      const hx = hexes[i], m = new T.Mesh(new T.RingGeometry(0.5, 0.64, 6), new T.MeshBasicMaterial({ color, transparent: true, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }));
      m.rotation.x = -Math.PI / 2; m.position.set(0, hx.h + 0.03, 0); hx.grp.add(m);
      tween(0.8, (p) => { m.scale.setScalar(1 + E.outCubic(p) * 1.1); m.material.opacity = 1 - p; if (p === 1) { hx.grp.remove(m); m.geometry.dispose(); m.material.dispose(); } });
    }
    const dustGeo = own(new T.IcosahedronGeometry(0.13, 0)), dustMat = own(new T.MeshStandardMaterial({ color: "#9aa7b8", flatShading: true, emissive: new T.Color("#3a4250") }));
    function dust(i, n = 22) {
      const hx = hexes[i];
      for (let k = 0; k < n; k++) {
        const m = new T.Mesh(dustGeo, dustMat), a = (k / n) * Math.PI * 2 + Math.random() * 0.4, sp = 0.8 + Math.random() * 0.9;
        m.position.set(0.36, hx.h + 0.08, 0.42); hx.grp.add(m);
        tween(0.75 + Math.random() * 0.3, (p) => { const e = E.outCubic(p); m.position.set(0.36 + Math.cos(a) * sp * e, hx.h + 0.08 + Math.sin(p * Math.PI) * 0.35 * sp, 0.42 + Math.sin(a) * sp * e); m.scale.setScalar(Math.sin(p * Math.PI) * (1.2 + sp)); if (p === 1) hx.grp.remove(m); });
      }
    }
    let shakeA = 0;
    function drop(hx, m) {
      m.userData.pending = false; m.visible = true; m.userData.dropping = true;
      const list = hx.meshes, k = list.indexOf(m), to = m.position.clone(), color = players[m.userData.p]?.color ?? "#fff";
      if (m.userData.k === "disc") {
        sfx("disc", motion(330));
        if (reduced) { m.scale.setScalar(0.01); return tween(0.25, (q) => { m.scale.setScalar(Math.max(0.01, q)); if (q === 1) m.userData.dropping = false; }); }
        m.position.y = to.y + 5;
        tween(0.01, () => ripple(hx.i, color), 0.33);
        return tween(0.9, (q) => {
          m.position.y = to.y + 5 * (1 - E.outBounce(q));
          const hit = q > 0.36 && q < 0.5 ? Math.sin(((q - 0.36) / 0.14) * Math.PI) : q > 0.72 && q < 0.8 ? 0.4 * Math.sin(((q - 0.72) / 0.08) * Math.PI) : 0;
          m.scale.set(1 + hit * 0.28, 1 - hit * 0.45, 1 + hit * 0.28);
          if (q === 1) m.userData.dropping = false;
        });
      }
      sfx("cube", motion(380));
      if (reduced) { m.scale.setScalar(0.01); return tween(0.25, (q) => { m.scale.setScalar(Math.max(0.01, q)); if (q === 1) m.userData.dropping = false; }); }
      m.position.y = to.y + 7; const r0 = m.rotation.y; m.rotation.set(0.6, r0 + 1.2, 0.4);
      const fall = tween(0.38, (q) => { const e = E.inQuad(q); m.position.y = to.y + 7 * (1 - e); m.rotation.set(0.6 * (1 - e), r0 + 1.2 * (1 - e), 0.4 * (1 - e)); if (q === 1) m.userData.dropping = false; });
      tween(0.01, () => {
        dust(hx.i); shakeA = 0.16; ripple(hx.i, "#cfd8e6");
        tween(0.5, (q) => { hx.bump = -0.12 * Math.sin(q * Math.PI) * (1 - q); });
        list.forEach((o, j) => { if (j !== k && !o.userData.pending) { const y0 = o.position.y; tween(0.4, (q) => { o.position.y = y0 + Math.sin(q * Math.PI) * 0.22; }); } });
        for (let d = 0; d < 6; d++) { const j = neighbourAcross(hx.i, d); if (j == null) continue; const nb = hexes[j]; tween(0.45, (q) => { nb.bump = -0.05 * Math.sin(q * Math.PI) * (1 - q); }, 0.03); }
      }, 0.38);
      return fall.then(() => wait(0.25));
    }
    function pop(m) { m.userData.pending = false; m.visible = true; m.scale.setScalar(0.01); return tween(0.3, (q) => m.scale.setScalar(Math.max(0.01, E.outBack(q)))); }

    // The question beam: a glowing lantern arc that carries its own light.
    function arc(from, to, color, dur, { tube = true, headScale = 1.8 } = {}) {
      if (reduced || skip) return Promise.resolve(() => {});
      const mid = from.clone().lerp(to, 0.5); mid.y += 1.2 + from.distanceTo(to) * 0.28;
      const curve = new T.QuadraticBezierCurve3(from.clone(), mid, to.clone()), segs = 64;
      const geo = tube ? new T.TubeGeometry(curve, segs, 0.075, 6, false) : null, per = geo ? geo.index.count / segs : 0;
      const mat = tube ? new T.MeshBasicMaterial({ color: mix(color, "#ffffff", 0.35), transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false }) : null;
      const mesh = tube ? new T.Mesh(geo, mat) : null; if (mesh) { geo.setDrawRange(0, 0); scene.add(mesh); }
      const head = new T.Sprite(new T.SpriteMaterial({ map: GLOW, color: mix(color, "#ffffff", 0.5), blending: T.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
      head.scale.setScalar(headScale); scene.add(head);
      sfx("whoosh");
      const done = tween(dur, (p) => {
        const e = E.inOut(p); if (geo) geo.setDrawRange(0, Math.floor(e * segs) * per); head.position.copy(curve.getPoint(e));
        beamLight.position.copy(head.position); beamLight.color.set(color); beamLight.intensity = 1.8 * Math.sin(p * Math.PI) + 0.2;
      });
      const fade = () => tween(0.6, (q) => {
        if (mat) mat.opacity = 0.95 * (1 - q); head.material.opacity = 1 - q;
        if (q === 1) { scene.remove(head); head.material.dispose(); if (mesh) { scene.remove(mesh); geo.dispose(); mat.dispose(); } }
      });
      return done.then(() => { beamLight.intensity = 0; return fade; });
    }

    let stake = null;
    function placeStake(i, p) {
      removeStake();
      const hx = hexes[i], col = players[p]?.color ?? ACCENT, g = new T.Group();
      const post = new T.Mesh(own(new T.BoxGeometry(0.06, 0.7, 0.06)), own(new T.MeshLambertMaterial({ color: "#3b2c22" }))); post.position.y = 0.35;
      const lamp = new T.Mesh(own(new T.BoxGeometry(0.16, 0.18, 0.16)), own(new T.MeshBasicMaterial({ color: mix(col, "#fff2c0", 0.45) }))); lamp.position.y = 0.78;
      const halo = new T.Sprite(own(new T.SpriteMaterial({ map: GLOW, color: mix(col, "#ffcf80", 0.3), blending: T.AdditiveBlending, transparent: true, depthWrite: false })));
      halo.scale.setScalar(1.3); halo.position.y = 0.78;
      g.add(post, lamp, halo); g.position.set(-0.52, hx.h, 0.32); hx.grp.add(g); stake = { g, i };
      if (reduced || skip) return;
      g.position.y = hx.h + 3; tween(0.6, (q) => { g.position.y = hx.h + 3 * (1 - E.outBounce(q)); });
    }
    function removeStake() { if (!stake) return; const { g } = stake; stake = null; tween(0.3, (q) => { g.scale.setScalar(Math.max(0.001, 1 - q)); if (q === 1) g.parent?.remove(g); }); }

    function pending(e) { const hx = hexes[e.at]; return hx?.meshes.find((m) => m.userData.pending && m.userData.p === e.by && m.userData.k === e.k); }
    const beat = (e) => hooks.onBeat?.(e);
    const BEATS = {
      async start(e) { beat(e); },
      async question(e) {
        const at = topOf(e.at), asker = seats[e.by], target = seats[e.to];
        placeStake(e.at, e.by); beat(e);
        const f1 = await arc(asker.anchor, at, players[e.by].color, 0.9);
        const f2 = await arc(at, target.anchor, players[e.to].color, 0.7);
        target.flare = 1; f1(); f2();
        await wait(0.3);
      },
      async piece(e) {
        const hx = hexes[e.at], m = pending(e), seat = seats[e.by];
        if (!hx || !m) return beat(e);
        if (seat) { const f = await arc(seat.anchor, topOf(e.at), players[e.by].color, e.why === "answer" ? 0.55 : 0.6, { headScale: 2.2 }); f(); }
        beat(e);
        const landed = drop(hx, m);
        // A search answers in quick succession: the next lantern speaks while this disc still bounces.
        await (e.why === "search" ? wait(0.55) : landed.then(() => wait(0.15)));
      },
      async search(e) {
        placeStake(e.at, e.by); ripple(e.at, ACCENT); sfx("search"); beat(e);
        await wait(0.5);
      },
      async redo(e) { beat(e); },
      async owe(e) { const s = seats[e.by]; if (s) s.red = 1; sfx("owe"); beat(e); await wait(0.5); },
      async turn() {},
      async found(e) { beat(e); await reveal(e.at, false); },
    };

    // ---------- reveal: the fireflies swarm the habitat ----------
    let revealed = null;
    function trailTo(target) {
      let cur = [...Array(N).keys()].find((j) => { const [a, b] = hexXZ(j), [c, d] = hexXZ(target); const dd = Math.hypot(a - c, b - d); return dd > 4.5 && dd < 5.5; }) ?? target;
      const path = [cur];
      while (cur !== target && path.length < 6) {
        let best = cur, bd = Infinity; const [tx, tz] = hexXZ(target);
        for (let d = 0; d < 6; d++) { const j = neighbourAcross(cur, d); if (j == null) continue; const [x, z] = hexXZ(j), dd = Math.hypot(x - tx, z - tz); if (dd < bd) { bd = dd; best = j; } }
        cur = best; path.push(cur);
      }
      return path;
    }
    async function reveal(i, instant) {
      if (revealed != null || !hexes[i]) return;
      revealed = i; removeStake(); view.sel = null; applyView();
      const hx = hexes[i];
      swarm.at = new T.Vector3(hx.x, hx.h, hx.z);
      const pillar = new T.Mesh(own(new T.CylinderGeometry(0.9, 0.9, 16, 6, 1, true).translate(0, 8, 0)), own(new T.MeshBasicMaterial({ map: VGRAD, color: ACCENT, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, opacity: 0.55 })));
      pillar.position.set(hx.x, hx.h, hx.z); scene.add(pillar);
      revealSpot.position.set(hx.x, 16, hx.z + 3); revealSpot.target.position.set(hx.x, hx.h, hx.z);
      if (instant || reduced || skip) { swarm.k = 1; revealSpot.intensity = 0.8; hx.bump = 0.25; return; }
      const g = gen;
      const pm = own(new T.MeshStandardMaterial({ transparent: true, color: "#8ff3d6", emissive: new T.Color("#8ff3d6"), emissiveIntensity: 0.8 })), pg = own(new T.CylinderGeometry(0.08, 0.1, 0.02, 6));
      const path = trailTo(i);
      path.forEach((j, n) => {
        const h = hexes[j]; if (j === i) return;
        const [x, z] = hexXZ(j), [nx, nz] = hexXZ(path[n + 1] ?? i), a = Math.atan2(nz - z, nx - x);
        for (const side of [-1, 1]) {
          const f = new T.Mesh(pg, pm); f.scale.set(1, 1, 1.5); f.rotation.y = -a + Math.PI / 2;
          f.position.set(Math.cos(a + (Math.PI / 2) * side) * 0.14 + Math.cos(a) * (side > 0 ? 0.2 : -0.1), h.h + 0.02, Math.sin(a + (Math.PI / 2) * side) * 0.14 + Math.sin(a) * (side > 0 ? 0.2 : -0.1));
          f.visible = false; h.grp.add(f);
          tween(0.25, (q) => { f.visible = true; f.scale.set(q, 1, 1.5 * q); }, n * 0.22 + (side > 0 ? 0.1 : 0));
          tween(1.2, (q) => { pm.opacity = 1 - q; if (q === 1) f.parent?.remove(f); }, path.length * 0.22 + 4.5);
        }
      });
      pillar.scale.set(0.2, 0, 0.2);
      const c0 = { ...camS, target: camS.target.clone() }, aim = new T.Vector3(hx.x, hx.h, hx.z);
      tween(1.4, (p) => { dimF = 1 - 0.55 * E.inOut(p); });
      tween(2.0, (p) => { const e = E.inOut(p); camS.target.lerpVectors(c0.target, aim, e); camS.r = lerp(c0.r, c0.r * 0.8, e); camS.phi = lerp(c0.phi, c0.phi - 0.06, e); camS.theta = lerp(c0.theta, c0.theta + 0.35, e); });
      await wait(path.length * 0.22 + 0.2); if (g !== gen) return;
      sfx("found"); sfx("swarm", 500);
      tween(2.2, (p) => { swarm.k = E.inOut(p); });
      tween(0.8, (p) => { revealSpot.intensity = 1.2 * p; });
      tween(1.1, (p) => { hx.bump = 0.55 * E.outBack(p); });
      tween(0.9, (p) => { pillar.scale.set(0.2 + 0.8 * E.outBack(p), E.outCubic(p), 0.2 + 0.8 * E.outBack(p)); pillar.material.opacity = 0.5; });
      const ring = new T.Mesh(own(new T.RingGeometry(0.9, 1.15, 6)), own(new T.MeshBasicMaterial({ color: ACCENT, transparent: true, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false })));
      ring.rotation.x = -Math.PI / 2; ring.position.set(hx.x, hx.h + 0.6, hx.z); scene.add(ring);
      tween(1.4, (p) => { ring.scale.setScalar(1 + E.outCubic(p) * 3.5); ring.material.opacity = 1 - p; if (p === 1) scene.remove(ring); }, 0.3);
      for (let d = 0; d < 6; d++) { const j = neighbourAcross(i, d); if (j != null) tween(0.6, (q) => { hexes[j].bump = 0.18 * Math.sin(q * Math.PI); }, 0.35); }
      await wait(3.6); if (g !== gen) return;
      tween(1.2, (p) => { dimF = 0.45 + 0.4 * p; revealSpot.intensity = 1.2 - 0.4 * p; pillar.material.opacity = 0.5 - 0.2 * p; hx.bump = 0.55 - 0.3 * E.inOut(p); });
      tween(1.6, (p) => { const e = E.inOut(p); camS.target.lerpVectors(aim, c0.target, e); camS.r = lerp(c0.r * 0.8, c0.r, e); camS.phi = lerp(c0.phi - 0.06, c0.phi, e); camS.theta = lerp(c0.theta + 0.35, c0.theta, e); });
      await wait(1.6);
    }

    // ---------- camera: rest pose fitted into the free part of the screen ----------
    const REST = { r: 30, phi: 1.0, theta: 0.1, target: new T.Vector3(0, 0.3, 0.4) };
    const camS = { r: REST.r, phi: REST.phi, theta: REST.theta, target: REST.target.clone() };
    let fitK = 1, frame = null, W = 1, H = 1, par = { x: 0, y: 0 };
    const CORNERS = []; for (const x of [-9.2, 9.2]) for (const z of [-8.2, 8.2]) for (const y of [0, 1]) CORNERS.push(new T.Vector3(x, y, z));
    function place(cam, s, r) {
      cam.position.set(s.target.x + r * Math.sin(s.phi) * Math.sin(s.theta), s.target.y + r * Math.cos(s.phi), s.target.z + r * Math.sin(s.phi) * Math.cos(s.theta));
      cam.lookAt(s.target);
    }
    function fit() {
      W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight;
      renderer.setSize(W, H, false);
      // A frame measured for another layout (mid-resize) can be tiny or off-canvas; fall back to the whole canvas.
      let f = frame && { left: Math.max(0, frame.left), top: Math.max(0, frame.top), right: Math.min(W, frame.right), bottom: Math.min(H, frame.bottom) };
      if (!f || f.right - f.left < W * 0.3 || f.bottom - f.top < H * 0.25) f = { left: 0, top: 0, right: W, bottom: H };
      const fw = f.right - f.left, fh = f.bottom - f.top;
      REST.phi = lerp(0.62, 1.0, Math.min(1, Math.max(0, (fw / fh - 0.6) / 0.9)));
      const cam = camera; cam.aspect = W / H; cam.clearViewOffset(); cam.updateProjectionMatrix();
      const bounds = (r) => { place(cam, REST, r); cam.updateMatrixWorld(); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (const c of CORNERS) { const v = c.clone().project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } return { w: ((x1 - x0) / 2) * W, h: ((y1 - y0) / 2) * H, cx: ((x0 + x1) / 4 + 0.5) * W, cy: (0.5 - (y0 + y1) / 4) * H }; };
      let r = REST.r;
      for (let k = 0; k < 3; k++) { const b = bounds(r); r *= Math.max(b.w / (fw * 0.97), b.h / (fh * 0.95)); }
      r = Math.min(70, Math.max(16, r));
      const b = bounds(r); fitK = r / REST.r;
      cam.setViewOffset(W, H, b.cx - (f.left + fw / 2), b.cy - (f.top + fh / 2), W, H);
      if (!introRunning && revealed == null) { camS.phi = REST.phi; camS.r = REST.r; camS.theta = REST.theta; }
    }

    // ---------- intro: tiles rise out of the fog while the camera sweeps in ----------
    let introRunning = false;
    function intro(kind) {
      if (kind === "none" || reduced || skip) { camS.phi = REST.phi; return; }
      introRunning = true;
      const full = kind === "full", from = { r: 15, phi: 1.42, theta: 1.5 };
      for (const hx of hexes) {
        const delay = (hx.z + 8) * (full ? 0.09 : 0.04) + Math.random() * 0.15;
        hx.introY = -3.5; tween(full ? 1.4 : 0.8, (p) => { hx.introY = -3.5 * (1 - E.outCubic(p)); }, delay);
      }
      seats.forEach((st, p) => { st.pop = 0.001; tween(0.6, (q) => { st.pop = Math.max(0.001, E.outBack(q)); }, (full ? 1.8 : 0.6) + p * 0.12); });
      if (full) {
        sfx("rise");
        tween(3.4, (p) => { const e = E.inOut(p); camS.r = lerp(from.r, REST.r, e); camS.phi = lerp(from.phi, REST.phi, e); camS.theta = lerp(from.theta, REST.theta, e); if (p === 1) introRunning = false; });
      } else {
        tween(1.4, (p) => { const e = E.outCubic(p); camS.r = lerp(REST.r * 1.25, REST.r, e); if (p === 1) introRunning = false; });
      }
    }

    // ---------- state sync ----------
    let gen = 0, chain = Promise.resolve(), backlog = 0, actor = -1;
    function ensurePieces(S, pendingNew) {
      for (const hx of hexes) {
        const list = S.pieces[hx.i];
        while (hx.meshes.length > list.length) { const m = hx.meshes.pop(); hx.pcs.remove(m); }
        while (hx.meshes.length < list.length) addPiece(hx, list, hx.meshes.length, pendingNew);
        relayout(hx, list);
      }
    }
    function setActor(next, animate) {
      const prev = actor; actor = next;
      seats.forEach((s, p) => { s.activeTo = p === next ? 1 : 0; });
      if (!animate || prev < 0 || next < 0 || prev === next || !seats[prev] || !seats[next]) return;
      sfx("flame");
      arc(seats[prev].anchor, seats[next].anchor, players[next].color, 0.75, { tube: false, headScale: 1.4 }).then((f) => { f(); seats[next].flare = 1; });
    }
    function settle(S, animate) {
      for (const hx of hexes) for (const m of hx.meshes) if (m.userData.pending) { if (animate) pop(m); else { m.userData.pending = false; m.visible = true; } }
      if (S.pawn != null && S.phase === "play") { if (stake?.i !== S.pawn) placeStake(S.pawn, S.turn); } else removeStake();
      setActor(actorOf(S), animate);
      if (S.phase === "over" && S.habitat != null && revealed == null) reveal(S.habitat, !animate);
    }

    function load(S, introKind) {
      map = S.map; players = S.players; you = Math.max(0, S.you);
      hexes = []; for (let i = 0; i < N; i++) hexes.push(buildHex(i));
      seats = players.map((_, p) => seatMarker(p));
      ensurePieces(S, false);
      built = true; fit(); applyView();
      intro(introKind);
      settle(S, false);
    }
    function update(S, evs) {
      const g = gen;
      players = S.players;
      ensurePieces(S, evs.length > 0);
      // Only batches with events queue up; a quiet resync must not hurry the beat that is playing.
      const queued = evs.length > 0;
      if (queued) backlog++;
      const run = async () => {
        if (g !== gen) return;
        rate = 1 + Math.max(0, backlog - 1) * 1.5;
        try { for (const e of evs) { if (g !== gen) return; await BEATS[e.t]?.(e, S); } }
        catch (err) { console.warn("beat failed", err); }
        finally { if (queued) backlog--; rate = 1 + Math.max(0, backlog - 1) * 1.5; }
        if (g === gen) settle(S, true);
      };
      return (chain = chain.then(run));
    }

    // ---------- input ----------
    const ray = new T.Raycaster(), ndc = new T.Vector2();
    let pointer = null, pinHover = -1, downAt = null;
    function pickAt(cx, cy) {
      const rect = canvas.getBoundingClientRect();
      ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(hexes.map((h) => h.pick), false)[0];
      return hit ? hit.object.userData.i : -1;
    }
    const onMove = (e) => { pointer = e.pointerType === "touch" ? null : { x: e.clientX, y: e.clientY }; par.x = e.clientX / innerWidth - 0.5; par.y = e.clientY / innerHeight - 0.5; };
    const onLeave = () => { pointer = null; };
    const onDown = (e) => { downAt = { x: e.clientX, y: e.clientY }; };
    const onClick = (e) => {
      if (!view.interactive || !built) return;
      if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8) return;
      const i = pickAt(e.clientX, e.clientY);
      hooks.onPick?.(i < 0 ? null : i);
    };
    canvas.addEventListener("pointermove", onMove); canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("pointerdown", onDown); canvas.addEventListener("click", onClick);
    const onResize = () => { if (built) fit(); };
    addEventListener("resize", onResize);

    // ---------- frame loop (paused while the tab is hidden) ----------
    let raf = 0, last = performance.now(), tipT = 0, alive = true;
    function tick(now) {
      raf = requestAnimationFrame(tick);
      const real = Math.min(0.05, (now - last) / 1000); last = now;
      const dt = real * rate; simT += dt; ambT += real; U.time.value = reduced ? 0 : ambT;
      for (const tw of [...tweens]) { const p = (simT - tw.t0) / tw.dur; if (p < 0) continue; if (p >= 1) { tweens.delete(tw); tw.fn(1); tw.res(); } else tw.fn(p); }
      for (const f of ambient) f(ambT);
      if ((tipT += real) > 0.05 && built) {
        tipT = 0;
        const h = pinHover >= 0 ? pinHover : pointer && view.interactive ? pickAt(pointer.x, pointer.y) : -1;
        if (h !== hovered) { hovered = h; applyView(); canvas.style.cursor = h >= 0 ? "pointer" : ""; }
        hooks.onHover?.(h, pointer?.x ?? 0, pointer?.y ?? 0);
      }
      for (const hx of hexes) {
        const target = hx.i === hovered ? 0.32 : hx.i === view.sel ? 0.18 : 0;
        hx.lift += (target - hx.lift) * Math.min(1, real * 14);
        hx.grp.position.y = hx.introY + hx.lift + hx.bump; hx.pick.position.y = hx.introY;
        for (const m of hx.meshes) if (m.userData.to && !m.userData.dropping) { m.position.lerp(m.userData.to, Math.min(1, real * 10)); if (m.position.distanceTo(m.userData.to) < 0.001) m.userData.to = null; }
      }
      const pulse = 0.55 + 0.4 * Math.sin(ambT * 5);
      if (selRing.visible) selRing.material.opacity = reduced ? 0.9 : pulse;
      const glowAt = (decal, light, i, amt, lightAmt) => {
        const on = i != null && i >= 0 && hexes[i];
        if (on) { const hx = hexes[i]; decal.position.set(hx.x, hx.grp.position.y + hx.h + 0.025, hx.z); light.position.set(hx.x, hx.grp.position.y + hx.h + 1.3, hx.z + 0.3); }
        decal.material.opacity += ((on ? amt : 0) - decal.material.opacity) * Math.min(1, real * 10);
        light.intensity += ((on ? lightAmt : 0) - light.intensity) * Math.min(1, real * 8);
      };
      glowAt(hoverGlow, hoverLight, hovered, 0.32, 1.3);
      glowAt(selGlow, selLight, view.sel, 0.5 + (reduced ? 0 : 0.1 * Math.sin(ambT * 5)), 1.6);
      const flick = reduced ? 1 : 0.88 + 0.12 * Math.sin(ambT * 10) * Math.sin(ambT * 6.3);
      for (const l of lights) l.intensity = l.userData.base * dimF * (l.isPointLight ? flick : 1);
      seats.forEach((s, p) => {
        s.active += ((s.activeTo ?? 0) - s.active) * Math.min(1, real * 4);
        s.flare = Math.max(0, s.flare - real * 1.4); s.red = Math.max(0, s.red - real * 0.6);
        const fl = reduced ? 1 : 0.8 + 0.2 * Math.sin(ambT * 9 + p * 2) * Math.sin(ambT * 5.3 + p);
        s.halo.material.opacity = Math.min(1, (0.62 + 0.38 * s.active + s.flare * 0.4) * fl);
        s.halo.scale.setScalar(2.0 + s.active * 1.4 + s.flare * 1.6);
        s.halo.material.color.copy(s.col).lerp(new T.Color("#ff3b2f"), Math.min(1, s.red * 1.4));
        s.g.scale.setScalar(s.pop);
        if (s.activeTo) { watchLight.position.copy(s.anchor); watchLight.color.copy(s.col); }
      });
      watchLight.intensity = seats.some((s) => s.activeTo) ? 1.6 * flick : 0;
      const fitR = camS.r * fitK, ph = camS.phi + (reduced ? 0 : par.y * 0.04), tt = camS.theta + (reduced ? 0 : par.x * 0.08);
      place(camera, { phi: ph, theta: tt, target: camS.target }, fitR);
      if (shakeA > 0.001) { camera.position.x += (Math.random() - 0.5) * shakeA; camera.position.y += (Math.random() - 0.5) * shakeA; shakeA *= Math.pow(0.0005, real); }
      renderer.render(scene, camera);
    }
    function onVisibility() {
      cancelAnimationFrame(raf);
      skip = document.hidden;
      if (document.hidden) { flush(); return; }
      if (alive) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }
    document.addEventListener("visibilitychange", onVisibility);
    skip = document.hidden;

    buildClearing(); buildFireflies();
    if (!document.hidden) raf = requestAnimationFrame(tick);

    return {
      load, update,
      setView(next) { view = { ...view, ...next }; if (built) applyView(); },
      setFrame(rect) {
        const key = rect && [rect.left, rect.top, rect.right, rect.bottom].map(Math.round).join();
        if (key === frame?.key && canvas.clientWidth === W && canvas.clientHeight === H) return;
        frame = rect && { ...rect, key }; if (built) fit();
      },
      shake() { if (!reduced) shakeA = 0.35; },
      hover(i) { pinHover = i ?? -1; },
      project(i, dz = 0) { const p = topOf(i); p.y -= 0.25; p.z += dz; const v = p.project(camera), r = canvas.getBoundingClientRect(); return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }; },
      idle: () => chain,
      debug: () => ({ simT, tweens: tweens.size, backlog, actor, revealed, hovered, sel: view.sel, fitK, intro: introRunning }),
      destroy() {
        alive = false; gen++; cancelAnimationFrame(raf); flush();
        document.removeEventListener("visibilitychange", onVisibility); removeEventListener("resize", onResize);
        canvas.removeEventListener("pointermove", onMove); canvas.removeEventListener("pointerleave", onLeave);
        canvas.removeEventListener("pointerdown", onDown); canvas.removeEventListener("click", onClick);
        scene.traverse((o) => { o.geometry?.dispose?.(); for (const m of [].concat(o.material ?? [])) { m.map?.dispose?.(); m.dispose?.(); } });
        for (const x of owned) x.dispose?.();
        renderer.renderLists.dispose(); renderer.dispose(); renderer.forceContextLoss();
      },
    };
  }
})();

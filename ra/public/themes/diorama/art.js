// Diorama tiles: every tile is a small low-poly scene on an earth slab, built with ISO
// (iso.js) and animated by the classes in theme.css. The registry below is the whole
// design: one entry per tile key, naming its slab colour, its entry effect, and a builder
// that returns the scene parts. Looping animations are dzl-* keyframes; they are phase-
// locked to the page clock so re-rendering a tile never restarts its motion.
(() => {
  const { box, frustum, prism, pyramid, sphere, extrude, wallX, wallY, draw, ring, proj, r1 } = ISO;
  const Z = 1.3; // slab top
  const C = {
    earth: "#7a4f2a", sand: "#e3c088", stone: "#d9a35f", lime: "#efe3c6", gold: "#f2b632", lapis: "#2f5fb3",
    skin: "#a8693c", linen: "#f4ecd8", wood: "#9a6a3c", reed: "#6aa84f", water: "#4aa3dc", red: "#c9382c", ink: "#2a1608",
  };
  const SLAB = { ra: "#d24a32", pharaoh: "#7fbf5e", nile: "#5fb4e6", flood: "#3a86d4", gold: "#f7dd8a", god: "#f2a24a",
    civ: "#efdcb0", mon: "#4b3b8f", dis: "#c9382c", trader: "#59bfae" };

  // ---- small builders ----
  const P = (x, y, z) => proj([x, y, z]).map(r1);
  const at = (p) => `${p[0]} ${p[1]}`;
  const shadow = (x, y, r, d = -150) => { const e = ring(x, y, Z + 0.01, r); return { svg: `<ellipse cx="${e.cx}" cy="${e.cy}" rx="${e.rx}" ry="${e.ry}" fill="url(#dzShadow)"/>`, d }; };
  const star = (x, y, s, cls = "", fill = "#fff8d8") => `<path class="${cls}" d="M${r1(x)} ${r1(y - s)}L${r1(x + s * 0.28)} ${r1(y - s * 0.28)} ${r1(x + s)} ${r1(y)} ${r1(x + s * 0.28)} ${r1(y + s * 0.28)} ${r1(x)} ${r1(y + s)} ${r1(x - s * 0.28)} ${r1(y + s * 0.28)} ${r1(x - s)} ${r1(y)} ${r1(x - s * 0.28)} ${r1(y - s * 0.28)}Z" fill="${fill}"/>`;
  const glint = (x, y, z, s, k) => ({ svg: star(...P(x, y, z), s, `dz-glint k${k}`), d: 500 });
  const sky = (pts) => ({ svg: pts.map(([x, y, s], k) => star(x, y, s, `dz-twinkle k${k}`, "#e9a628")).join(""), d: -400, sky: true });
  const flame = (x, y, z, k = 0, s = 1) => ({ g: [{ m: frustum(x, y, z, 0.28 * s, 0, 0.9 * s, 5, 0), c: "#ffb12e" }, { m: frustum(x, y, z, 0.14 * s, 0, 0.5 * s, 4, 0.4), c: "#fff1a8", d: 999 }], cls: `dz-flicker k${k}` });
  const smoke = (x, y, z, k = 0) => { const [sx, sy] = P(x, y, z); return { svg: [0, 1, 2].map((i) => `<circle class="dz-smoke k${(k + i) % 4}" cx="${sx}" cy="${sy}" r="${0.45 + i * 0.1}" fill="#f6efe2"/>`).join(""), d: 600 }; };
  // A tiny low-poly person. `cls` animates the whole figure.
  const person = (x, y, z, robe = C.linen, cls = "", style = "", extra = []) => ({
    g: [
      { m: frustum(x, y, z, 0.46, 0.26, 1.2, 5, 0.3), c: robe },
      { m: sphere(x, y, z + 1.5, 0.32, 6, 3), c: C.skin },
      { m: frustum(x, y, z + 1.55, 0.36, 0.22, 0.38, 4, 0), c: "#2b2140" },
      ...extra,
    ], cls, style,
  });
  // Walk back and forth along a world direction; the offset becomes screen units.
  const walk = (dx, dy, k = 0) => { const a = proj([dx, dy, 0]); return [`dz-walk k${k}`, `--wx:${r1(a[0])}px;--wy:${r1(a[1])}px`]; };
  // Upright slab facing the viewer: u runs left to right on screen, w is up, depth goes back.
  const facing = (pts, x, y, z, depth = 0.3) => extrude(pts, ([u, w], t) => [x + u * Math.SQRT1_2 - t * depth * Math.SQRT1_2, y - u * Math.SQRT1_2 - t * depth * Math.SQRT1_2, z + w]);
  const poly = (n, r, sx = 1, sy = 1, rot = 0) => Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * Math.PI * 2; return [Math.cos(a) * r * sx, Math.sin(a) * r * sy]; });
  const lathe = (x, y, z, rings, color, n = 8) => { const out = []; let zz = z; for (const [ra, rb, h, c] of rings) { out.push({ m: frustum(x, y, zz, ra, rb, h, n, Math.PI / n), c: c ?? color, d: 10 + zz }); zz += h; } return out; };
  const reed = (x, y, h, k) => ({ g: [{ m: prism(x, y, Z, 0.14, h, 4, 0), c: C.reed }, { m: frustum(x, y, Z + h, 0.16, 0.62, 0.8, 5, 0), c: "#9fcf5a" }], cls: `dz-sway k${k}` });
  const crate = (x, y, z, s = 1) => [{ m: box(x, y, z, 1.3 * s, 1.3 * s, 1.1 * s), c: "#b07a3e" }];

  // ---- the registry ----
  // slab: category colour of the turf layer. enter: one-shot effect when the tile arrives
  // (rise, blaze, crumble, splash, shine, bustle). build(): the scene parts.
  const R = {
    ra: { slab: "ra", enter: "blaze", build: () => {
      const c = P(-0.2, -0.2, Z + 5.4), rays = Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2, b = 0.16, r0 = 3.0, r1_ = i % 2 ? 4.0 : 4.7;
        return `<polygon points="${r1(c[0] + Math.cos(a - b) * r0)},${r1(c[1] + Math.sin(a - b) * r0)} ${r1(c[0] + Math.cos(a) * r1_)},${r1(c[1] + Math.sin(a) * r1_)} ${r1(c[0] + Math.cos(a + b) * r0)},${r1(c[1] + Math.sin(a + b) * r0)}" fill="${i % 2 ? "#ffd36a" : "#ffb12e"}"/>`;
      }).join("");
      return [
        shadow(0, 0, 3.4),
        { m: box(-2.2, -2.2, Z, 4.4, 4.4, 0.8), c: C.stone }, { m: box(-1.5, -1.5, Z + 0.8, 3, 3, 0.6), c: C.lime },
        { svg: `<circle class="dz-glow" cx="${c[0]}" cy="${c[1]}" r="5.4" fill="url(#dzGlow)"/>`, d: 100 },
        { svg: `<g class="dz-spin">${rays}</g>`, d: 101 },
        { g: [{ m: sphere(-0.2, -0.2, Z + 5.4, 2.3, 9, 5), c: "#f7941d" }], cls: "dz-hover", d: 102 },
        glint(-0.9, -0.2, Z + 6.6, 0.9, 0),
      ];
    } },
    pharaoh: { slab: "pharaoh", enter: "shine", zoom: 1.5, build: () => [
      shadow(0, 0, 2.8),
      { m: box(-1.8, -1.8, Z, 3.6, 3.6, 1.1), c: C.lime, d: 1 },
      { m: frustum(0, 0, Z + 1.1, 1.9, 1.4, 1.3, 4, 0), c: C.skin, d: 2 },
      { m: frustum(0, 0, Z + 2.25, 1.9, 0.95, 0.6, 8, Math.PI / 8), c: C.lapis, top: C.gold, d: 3 },
      { m: frustum(0, 0, Z + 2.6, 1.5, 0.95, 2.7, 4, 0), c: C.gold, d: 4 },
      { m: frustum(0, 0, Z + 3.25, 1.36, 1.3, 0.38, 4, 0), c: C.lapis, d: 5 },
      { m: frustum(0, 0, Z + 4.05, 1.18, 1.12, 0.36, 4, 0), c: C.lapis, d: 5 },
      { m: frustum(0.62, 0.62, Z + 2.85, 0.72, 0.58, 1.55, 4, 0), c: C.skin, d: 6 },
      { m: frustum(1.0, 1.0, Z + 2.2, 0.2, 0.16, 0.75, 4, 0), c: C.lapis, d: 7 },
      { m: frustum(0, 0, Z + 5.3, 0.95, 0.4, 0.45, 4, 0), c: C.gold, d: 8 },
      { m: frustum(0.88, 0.88, Z + 4.55, 0.2, 0.08, 0.9, 4, 0), c: "#ffd36a", d: 9 },
      glint(0.9, 0.9, Z + 5.5, 1.0, 0), glint(-1.1, 0.4, Z + 2.9, 0.75, 2),
    ] },
    nile: { slab: "nile", enter: "splash", zoom: 1, build: () => {
      const a = ring(0.9, 1.2, Z + 0.01, 2.6), b = ring(-0.6, 1.9, Z + 0.01, 2.2);
      return [
        { m: box(-5, -5, Z, 10, 1.7, 0.3), c: "#b9c46a", d: -90 }, { m: box(-5, -3.3, Z, 1.7, 8.3, 0.3), c: "#b9c46a", d: -90 },
        { svg: `<ellipse class="dz-ripple k0" cx="${a.cx}" cy="${a.cy}" rx="${a.rx}" ry="${a.ry}" fill="none" stroke="#e8f6ff" stroke-width=".3"/><ellipse class="dz-ripple k2" cx="${b.cx}" cy="${b.cy}" rx="${b.rx}" ry="${b.ry}" fill="none" stroke="#e8f6ff" stroke-width=".3"/>`, d: -80 },
        { m: prism(3.2, 3.4, Z, 0.7, 0.06, 6, 0), c: "#4f9a3a", d: -70 }, { m: prism(2.1, 3.9, Z, 0.5, 0.06, 6, 0.4), c: "#4f9a3a", d: -70 },
        reed(-4.2, -3.6, 3.0, 0), reed(-3.1, -4.3, 2.4, 1), reed(-4.3, -1.6, 2.2, 2), reed(-1.2, -4.2, 2.6, 3), reed(-4.1, 1.4, 1.8, 1), reed(2.2, -4.2, 2.0, 2),
        { g: [
          { m: frustum(0.8, 0.9, Z - 0.1, 1.5, 1.9, 0.55, 6, 0, 1.6, 0.55), c: "#b86b3a" },
          { m: prism(0.8, 0.9, Z + 0.45, 0.08, 3.0, 4, 0), c: C.wood, d: 20 },
          { m: wallY([[0, 0], [1.9, 0], [0, 2.6]], 0.85, 0.85, Z + 0.7, 0.06), c: C.linen, d: 21 },
        ], cls: "dz-rock", d: 30 },
      ];
    } },
    flood: { slab: "flood", enter: "splash", zoom: 1, build: () => {
      const crest = (y, k) => ({ g: [{ m: wallX([[-0.45, 0], [0.45, 0], [0.12, 0.55]], -4.2, y, Z + 0.5, 8.4), c: "#a9dcfb" }], cls: `dz-wave k${k}`, d: 20 + y });
      return [
        { g: [{ m: box(-4.7, -4.7, Z, 9.4, 9.4, 0.5), c: "#62b0ec" }], cls: "dz-swell", d: -50 },
        crest(-3.4, 0), crest(-1.2, 1), crest(1.0, 2), crest(3.2, 3),
        { svg: [[-2, 1], [1.5, -2.5], [2.6, 2.4]].map(([x, y], k) => `<circle class="dz-hop k${k}" cx="${P(x, y, Z + 1.5)[0]}" cy="${P(x, y, Z + 1.5)[1]}" r=".32" fill="#effaff"/>`).join(""), d: 200 },
      ];
    } },
    gold: { slab: "gold", enter: "shine", build: () => {
      const ingot = (x, y, z) => ({ m: frustum(x, y, z, 1.9, 1.4, 1.0, 4, Math.PI / 4, 1.7, 0.8), c: "#eba21c" });
      return [
        shadow(0, 0, 3.8),
        ingot(-1.2, 0.5, Z), ingot(1.6, -0.7, Z), ingot(0.2, -0.1, Z + 1.0),
        { m: prism(2.6, 2.9, Z, 1, 0.32, 9, 0), c: "#f7c548" }, { m: prism(2.6, 2.9, Z + 0.32, 1, 0.32, 9, 0.3), c: "#f7c548" },
        { m: sphere(-2.6, 2.6, Z + 0.45, 0.55, 5, 2, 0.8), c: "#d8304a" }, { m: sphere(-3.3, -1.6, Z + 0.4, 0.5, 5, 2, 0.8), c: "#3a6fe0" },
        { g: [{ m: facing(poly(9, 1.0), 2.4, 1.6, Z + 1.65, 0.22), c: "#ffd36a" }], cls: "dz-coin", d: 40 },
        glint(0.2, -0.1, Z + 2.4, 1.3, 0), glint(2.6, 2.6, Z + 1.0, 1.0, 1), glint(-1.6, 1.4, Z + 1.3, 0.9, 2),
      ];
    } },
    god: { slab: "god", enter: "shine", build: () => {
      const c = P(-0.3, -0.3, Z + 4.3), [x, y] = c;
      const eye = `<g transform="translate(${x} ${y})"><path d="M-1.7 0Q0 -1.25 1.7 0Q0 1.05 -1.7 0Z" fill="#fffbe8" stroke="${C.lapis}" stroke-width=".32"/><circle r=".55" fill="${C.lapis}"/><path d="M-1.6 -1.25Q0 -2.1 1.7 -1.15" fill="none" stroke="${C.lapis}" stroke-width=".38"/><path d="M-.3 .85L-.6 2.1M.5 .75Q1.1 1.9 2 1.4" fill="none" stroke="${C.lapis}" stroke-width=".32" stroke-linecap="round"/></g>`;
      return [
        shadow(0, 0, 3.4),
        { m: box(-2.4, -2.4, Z, 4.8, 4.8, 1.0), c: C.stone }, { m: box(-1.9, -1.9, Z + 1.0, 3.8, 3.8, 0.45), c: C.lime },
        { m: frustum(-2.0, 2.0, Z + 1.0, 0.25, 0.5, 0.5, 6, 0), c: C.gold, d: 50 }, { m: frustum(2.0, -2.0, Z + 1.0, 0.25, 0.5, 0.5, 6, 0), c: C.gold, d: 50 },
        { ...flame(-2.0, 2.0, Z + 1.5, 0), d: 51 }, { ...flame(2.0, -2.0, Z + 1.5, 2), d: 51 },
        { svg: `<circle class="dz-glow" cx="${x}" cy="${y}" r="4.6" fill="url(#dzGlow)"/>`, d: 60 },
        { g: [{ m: facing(poly(8, 2.3, 1, 1, Math.PI / 8), -0.3, -0.3, Z + 4.3, 0.35), c: C.gold }, { svg: eye, d: 999 }], cls: "dz-hover", d: 70 },
        glint(-1.6, -1.6, Z + 6.6, 0.8, 1),
      ];
    } },

    art: { slab: "civ", enter: "bustle", build: () => {
      const [cls, style] = walk(0, -3.2, 1);
      return [
        shadow(-1.2, -1.2, 2.2),
        { m: box(-2.4, -2.4, Z, 2.6, 2.6, 0.6), c: C.lime, d: 1 },
        ...lathe(-1.1, -1.1, Z + 0.6, [[0.5, 0.42, 0.3], [0.42, 1.15, 1.0], [1.15, 0.5, 0.9, C.lapis], [0.36, 0.36, 0.55], [0.36, 0.56, 0.2]], "#c8643b"),
        { m: prism(2.9, -1.6, Z, 0.32, 0.45, 6, 0), c: "#d8304a" }, { m: prism(3.2, -0.6, Z, 0.32, 0.45, 6, 0), c: C.lapis }, { m: prism(2.4, -2.5, Z, 0.32, 0.45, 6, 0), c: C.gold },
        person(1.4, 0.6, Z, C.linen, "dz-paint", "", [{ m: prism(0.85, 0.2, Z + 1.1, 0.07, 1.1, 3, 0), c: C.wood, d: 99 }]),
        person(-2.6, 3.2, Z, "#e6b8a0", cls, style),
      ];
    } },
    religion: { slab: "civ", enter: "bustle", build: () => {
      const loop = poly(8, 0.85, 0.8, 1.05).map(([u, w], i, a) => { const [u2, w2] = a[(i + 1) % 8]; return { m: facing([[u, w + 3.3], [u2, w2 + 3.3], [u2 * 0.62, w2 * 0.62 + 3.3], [u * 0.62, w * 0.62 + 3.3]], -1.3, -1.3, Z + 1.2, 0.3), c: C.gold, d: 30 }; });
      return [
        shadow(-1.3, -1.3, 2.6),
        { m: box(-3.0, -3.0, Z, 3.4, 3.4, 1.2), c: C.lime, d: 1 },
        { m: facing([[-0.22, 0], [0.22, 0], [0.22, 2.45], [-0.22, 2.45]], -1.3, -1.3, Z + 1.2, 0.3), c: C.gold, d: 29 },
        { m: facing([[-1.1, 2.2], [1.1, 2.2], [1.1, 2.6], [-1.1, 2.6]], -1.3, -1.3, Z + 1.2, 0.3), c: C.gold, d: 31 },
        ...loop,
        glint(-1.3, -1.3, Z + 5.4, 0.8, 1),
        { m: frustum(2.4, -1.4, Z, 0.4, 0.6, 0.7, 6, 0), c: "#8a5a2b", d: 40 }, smoke(2.4, -1.4, Z + 0.9, 0),
        person(1.6, 1.8, Z, C.linen, "dz-bow k0"),
        person(-2.8, 3.4, Z, "#cfe0f0", ...walk(2.6, 0, 2)),
      ];
    } },
    writing: { slab: "civ", enter: "bustle", build: () => {
      const st = P(-2.2, -2.2, Z), glyphs = [0, 1, 2, 3].map((i) => `<path class="dz-hiero k${i}" d="M${r1(st[0] - 1.1)} ${r1(st[1] - 3.6 + i * 0.75)}h.5m.35 0h.4m.4 -.15v.35m.35 -.2h.55" stroke="${C.lapis}" stroke-width=".28" fill="none"/>`).join("");
      const scroll = wallX(poly(7, 0.32), 0.4, 1.2, Z + 1.18, 2.0);
      return [
        shadow(-2.2, -2.2, 1.8), shadow(1.2, 1.2, 2.2),
        { m: facing([[-1.5, 0], [1.5, 0], [1.4, 4.4], [-1.4, 4.4]], -2.2, -2.2, Z, 0.5), c: C.lime, d: 1 },
        { svg: glyphs, d: 2 },
        { m: box(0.2, 0.5, Z, 2.4, 1.5, 0.85), c: C.wood, d: 10 },
        { m: scroll, c: C.linen, d: 11 },
        { m: prism(2.2, 0.8, Z + 0.85, 0.2, 0.3, 6, 0), c: C.ink, d: 12 },
        person(1.5, 2.9, Z - 0.35, C.linen, "dz-write"),
        person(3.4, -2.4, Z, "#e6b8a0", ...walk(-3.4, 0, 0)),
      ];
    } },
    agriculture: { slab: "civ", enter: "bustle", zoom: 1, build: () => {
      const rows = [-3.4, -2.0, -0.6, 0.8].map((x, k) => ({ g: [-3.6, -2.4, -1.2, 0, 1.2].flatMap((y, j) => [
        { m: prism(x + (j % 2) * 0.3, y, Z + 0.2, 0.08, 2.2, 3, 0), c: "#9a8a3a" },
        { m: frustum(x + (j % 2) * 0.3, y, Z + 2.3, 0.24, 0.07, 0.9, 4, 0), c: C.gold },
      ]), cls: `dz-sway k${k}`, d: 10 + x }));
      return [
        { m: box(-4.4, -4.4, Z, 6.0, 7.2, 0.2), c: "#8a5a2b", d: -90 },
        ...rows,
        { m: frustum(3.4, -2.6, Z, 0.55, 0.8, 0.8, 7, 0), c: "#c79a52" }, { m: sphere(3.4, -2.6, Z + 0.8, 0.6, 6, 2, 0.5), c: C.gold, d: 60 },
        person(3.0, 0.6, Z, C.linen, ...walk(0, 3.4, 1)),
      ];
    } },
    astronomy: { slab: "civ", enter: "bustle", build: () => {
      const m = P(1.2, -3.6, Z + 8.2);
      return [
        sky([[-6.2, -14.4, 0.8], [5.6, -16.2, 0.7], [-2.6, -17.6, 0.6], [7.2, -11.6, 0.55]]),
        { svg: `<path class="dz-shoot" d="M-7 -17l3 1.4" stroke="#fff3c4" stroke-width=".35" stroke-linecap="round"/><path class="dz-glow" d="M${m[0]} ${m[1] - 1.3}a1.3 1.3 0 1 0 1.2 1.9a1 1 0 1 1 -1.2 -1.9z" fill="#fff3c4"/>`, d: -300 },
        shadow(-1.6, -1.6, 2.8),
        { m: box(-3.6, -3.6, Z, 4.4, 4.4, 0.8), c: C.stone }, { m: box(-3.0, -3.0, Z + 0.8, 3.2, 3.2, 0.7), c: C.lime },
        { m: prism(-1.4, -1.4, Z + 1.5, 0.12, 3.6, 4, 0), c: C.wood, d: 20 }, { m: frustum(-1.4, -1.4, Z + 5.1, 0.6, 0.6, 0.12, 8, 0), c: C.gold, d: 21 },
        person(-2.4, -0.4, Z + 1.5, C.lapis, "", "", [{ m: frustum(-2.1, -0.6, Z + 2.5, 0.08, 0.06, 1.0, 3, 0), c: C.skin, d: 99 }]),
        person(2.4, 2.8, Z, C.linen, ...walk(-2.4, 0, 3)),
      ];
    } },
    sphinx: { slab: "mon", enter: "rise", build: () => [
      shadow(0, 0, 4.2),
      { m: box(-3.1, -1.1, Z, 4.4, 2.2, 1.5), c: C.stone, d: 1 },
      { m: box(-3.1, -1.1, Z + 1.5, 1.8, 2.2, 0.5), c: C.stone, d: 2 },
      { m: box(1.3, -1.0, Z, 2.0, 0.7, 0.55), c: C.stone, d: 3 }, { m: box(1.3, 0.3, Z, 2.0, 0.7, 0.55), c: C.stone, d: 3 },
      { m: box(0.4, -0.95, Z + 1.5, 1.4, 1.9, 1.2), c: C.stone, d: 4 },
      { m: frustum(1.1, 0, Z + 2.2, 1.6, 0.95, 1.7, 4, Math.PI / 4, 0.8, 1), c: C.gold, d: 5 },
      { m: frustum(1.1, 0, Z + 2.75, 1.66, 1.5, 0.32, 4, Math.PI / 4, 0.8, 1), c: C.lapis, d: 6 },
      { m: box(1.7, -0.45, Z + 2.3, 0.6, 0.9, 1.15), c: "#e2b06c", d: 7 },
      glint(1.4, 0, Z + 4.1, 0.9, 0),
    ] },
    pyramids: { slab: "mon", enter: "rise", zoom: 1.1, build: () => [
      shadow(-0.6, -0.6, 4.6),
      { m: frustum(-1, -1, Z, 3.3 * Math.SQRT2, 0.75 * Math.SQRT2, 5.6, 4, Math.PI / 4), c: C.stone, d: 1 },
      { m: pyramid(-1, -1, Z + 5.6, 0.75, 1.3), c: C.gold, d: 2 },
      { m: pyramid(2.8, 2.0, Z, 1.5, 2.6), c: C.stone, d: 6 },
      { m: pyramid(-3.2, 2.9, Z, 1.0, 1.7), c: C.stone, d: 6 },
      glint(-1, -1, Z + 6.9, 1.3, 0),
    ] },
    obelisks: { slab: "mon", enter: "rise", build: () => {
      const ob = (x, y, h, k) => [
        { m: box(x - 0.85, y - 0.85, Z, 1.7, 1.7, 0.45), c: C.lime, d: 10 + x + y },
        { m: pyramid(x, y, Z + 0.45, 0.6, h, 0.4), c: C.stone, d: 10.1 + x + y },
        { m: pyramid(x, y, Z + 0.45 + h, 0.4, 0.8), c: C.gold, d: 10.2 + x + y },
        glint(x, y, Z + 1.3 + h, 0.9, k),
      ];
      return [shadow(-0.6, -0.6, 3.6), ...ob(-1.2, 1.6, 7.0, 0), ...ob(1.8, -1.0, 5.6, 2)];
    } },
    statues: { slab: "mon", enter: "rise", build: () => {
      // Standing colossi facing the viewer: kilted body, bare torso, striped headdress.
      const st = (x, y) => [
        { m: box(x - 1, y - 1, Z, 2, 2, 0.7), c: C.lime, d: 10 + x + y },
        { m: frustum(x, y, Z + 0.7, 0.8, 0.62, 2.4, 4, 0), c: "#f0e6cc", d: 10.1 + x + y },
        { m: frustum(x, y, Z + 3.1, 0.62, 0.85, 0.9, 4, 0), c: "#e2b06c", d: 10.2 + x + y },
        { m: frustum(x, y, Z + 3.95, 0.85, 0.42, 1.2, 4, 0), c: C.gold, d: 10.3 + x + y },
        { m: frustum(x, y, Z + 4.3, 0.76, 0.68, 0.26, 4, 0), c: C.lapis, d: 10.4 + x + y },
        { m: frustum(x + 0.38, y + 0.38, Z + 4.05, 0.34, 0.28, 0.75, 4, 0), c: "#e2b06c", d: 10.5 + x + y },
      ];
      return [
        shadow(0, 0, 4),
        ...st(-1.4, 1.8), ...st(1.8, -1.4),
        { m: prism(1.6, 1.6, Z, 0.12, 1.8, 4, 0), c: C.wood, d: 40 }, { m: frustum(1.6, 1.6, Z + 1.8, 0.2, 0.36, 0.3, 6, 0), c: C.gold, d: 41 }, { ...flame(1.6, 1.6, Z + 2.1, 1), d: 42 },
        glint(-1.4, 1.8, Z + 5.4, 0.7, 2), glint(1.8, -1.4, Z + 5.4, 0.7, 0),
      ];
    } },
    mortuary: { slab: "mon", enter: "rise", zoom: 1, build: () => {
      const cols = [-3.0, -1.6, -0.2, 1.2, 2.6].map((u) => ({ m: prism(u, 3.1, Z + 0.7, 0.24, 1.3, 6, 0), c: C.lime, d: 30 + u }));
      return [
        shadow(0, 0, 4.6),
        { m: box(-4.0, -4.0, Z, 8, 7.5, 0.7), c: C.stone, d: 1 },
        { m: box(-3.6, -3.6, Z + 0.7, 7.2, 6.4, 1.3), c: "#e8c995", d: 2 },
        ...cols,
        { m: box(-3.7, 2.7, Z + 2.0, 7.4, 0.8, 0.35), c: C.lime, d: 36 },
        { m: box(-3.0, -3.0, Z + 2.0, 5.6, 5.0, 1.0), c: C.stone, d: 20 },
        { m: box(-2.4, -2.4, Z + 3.0, 4.2, 3.6, 0.8), c: "#e8c995", d: 21 },
        { m: extrude([[0, 0], [1.6, 0], [1.6, 0.05], [0, 0.7]], ([u, w], t) => [4.0 + u, -0.7 + t * 1.4, Z + w]), c: C.lime, d: 50 },
        { ...flame(-3.6, 3.6, Z + 0.7, 0, 0.8), d: 60 }, { ...flame(3.6, -3.6, Z + 0.7, 2, 0.8), d: 60 },
      ];
    } },
    shrine: { slab: "mon", enter: "rise", build: () => [
      shadow(-0.6, -0.6, 3.4),
      { m: box(-2.8, -2.8, Z, 4.4, 4.4, 0.45), c: C.lime, d: 1 },
      { m: frustum(-0.6, -0.6, Z + 0.45, 2.6, 2.3, 3.1, 4, Math.PI / 4), c: C.stone, d: 2 },
      { m: box(-2.65, -2.65, Z + 3.5, 4.1, 4.1, 0.5), c: C.lime, d: 3 },
      { m: box(-2.3, -2.3, Z + 4.0, 3.4, 3.4, 0.25), c: C.gold, d: 4 },
      { m: box(-1.3, 1.1, Z + 0.45, 1.4, 0.35, 2.0), c: "#3a2412", d: 5 },
      { m: prism(3.0, -2.6, Z, 0.18, 3.6, 5, 0), c: "#8a5a2b", d: 30 },
      { g: [0, 1, 2, 3, 4].map((i) => ({ m: frustum(3.0, -2.6, Z + 3.4, 0.2, 0.05, 0.6, 3, i * 1.26, 4.4, 1), c: "#5f9a3a" })), cls: "dz-sway k2", d: 31 },
      { m: frustum(2.6, 1.6, Z, 0.35, 0.5, 0.5, 6, 0), c: "#8a5a2b", d: 40 }, smoke(2.6, 1.6, Z + 0.6, 1),
    ] },
    temple: { slab: "mon", enter: "rise", build: () => {
      const tower = (x) => ({ m: frustum(x, -1.0, Z, 2.0, 1.45, 4.8, 4, Math.PI / 4, 1, 0.6), c: C.stone, d: 10 + x });
      const flag = (x, k) => { const p = P(x, -0.4, Z + 6.3); return [{ m: prism(x, -0.4, Z, 0.08, 6.6, 4, 0), c: C.wood, d: 20 + x }, { svg: `<path class="dz-flag k${k}" d="M${p[0]} ${p[1]}h2.2l-.4 .6.4 .6h-2.2z" fill="${C.red}"/>`, d: 21 + x }]; };
      return [
        shadow(0, -0.6, 4.6),
        { m: box(-4.4, -2.6, Z, 8.8, 3.2, 0.3), c: C.lime, d: 1 },
        tower(-2.4), tower(2.4),
        { m: box(-1.0, -1.6, Z + 3.0, 2.0, 1.2, 0.7), c: "#e8c995", d: 11 },
        { m: box(-0.75, -1.0, Z + 0.3, 1.5, 0.6, 2.7), c: "#3a2412", d: 9 },
        ...flag(-3.3, 0), ...flag(1.5, 2),
        { m: box(-0.8, 1.6, Z, 1.6, 2.6, 0.12), c: C.lime, d: 40 },
      ];
    } },
    steppyramid: { slab: "mon", enter: "rise", zoom: 1, build: () => [
      shadow(-0.6, -0.6, 4.6),
      ...[4, 3.2, 2.45, 1.7, 1.0].map((h, i) => ({ m: box(-0.8 - h, -0.8 - h, Z + i * 1.05, h * 2, h * 2, 1.05), c: i % 2 ? "#e8c995" : C.stone, d: i })),
      glint(-0.8, -0.8, Z + 5.4, 1.0, 1),
      person(3.6, -3.2, Z, C.linen, ...walk(0, 5.2, 2)),
    ] },
    funeral: { slab: "dis", enter: "crumble", build: () => [
      shadow(-0.2, -0.2, 3.8),
      { m: box(-3.0, -1.2, Z, 5.2, 2.4, 1.15), c: C.gold, d: 1 },
      { m: box(-3.1, -1.3, Z + 1.15, 5.4, 2.6, 0.4), c: C.lapis, d: 2 },
      { m: frustum(1.6, 0, Z + 1.55, 1.0, 0.75, 0.6, 6, 0, 0.8, 1), c: C.gold, d: 3 },
      { m: sphere(1.9, 0, Z + 2.25, 0.5, 6, 3), c: "#e8b03a", d: 4 },
      { m: prism(-3.4, 2.2, Z, 0.24, 1.3, 6, 0), c: C.linen, d: 20 }, { ...flame(-3.4, 2.2, Z + 1.3, 0, 0.7), d: 21 },
      { m: prism(2.6, -3.4, Z, 0.24, 1.0, 6, 0), c: C.linen, d: 20 }, { ...flame(2.6, -3.4, Z + 1.0, 2, 0.7), d: 21 },
      person(0.4, 3.0, Z, "#3b2a4a", "dz-bow k1"),
    ] },
    drought: { slab: "dis", enter: "crumble", zoom: 1, build: () => {
      const s = P(1.2, -2.2, Z + 8.0), cr = [[-4, -1, -1.4, 0.2, 0.2, 2.6], [-1.4, 0.2, 1.6, -0.6, 3.6, 0.6], [0.2, 0.2, -0.4, 3.8], [1.6, -0.6, 2.4, -4]];
      const crack = cr.map((pts) => { let d = ""; for (let i = 0; i < pts.length; i += 2) d += (i ? "L" : "M") + at(P(pts[i], pts[i + 1], Z + 0.17)); return d; }).join("");
      const heat = [-2, 0, 2].map((x, k) => `<path class="dz-heat k${k}" d="M${r1(x)} -2.6q.5 -.7 0 -1.4t0 -1.4" fill="none" stroke="#fff1c4" stroke-width=".25" stroke-linecap="round"/>`).join("");
      return [
        { m: box(-4.6, -4.6, Z, 9.2, 9.2, 0.16), c: "#d39b58", d: -90 },
        { svg: `<path class="dz-crack" d="${crack}" fill="none" stroke="#5a2a10" stroke-width=".32" stroke-linejoin="round"/>`, d: -80 },
        { svg: `<circle class="dz-glow" cx="${s[0]}" cy="${s[1]}" r="4.2" fill="url(#dzHot)"/>`, d: -70 },
        { g: [{ m: sphere(1.2, -2.2, Z + 8.0, 1.6, 8, 4), c: "#ff8a1e" }], cls: "dz-hover", d: -60 },
        { m: prism(-1.6, 1.0, Z, 0.2, 2.6, 5, 0), c: "#5a3a22", d: 20 },
        { m: extrude([[0, 0], [0.18, 0], [1.4, 1.2], [1.25, 1.3]], ([u, w], t) => [-1.6 + u * 0.7, 1.0 - u * 0.7 + t * 0.15, Z + 2.0 + w]), c: "#5a3a22", d: 21 },
        { m: extrude([[0, 0], [0.18, 0], [-0.9, 1.0], [-1.05, 0.95]], ([u, w], t) => [-1.6 + u * 0.7, 1.0 - u * 0.7 + t * 0.15, Z + 1.5 + w]), c: "#5a3a22", d: 21 },
        { m: sphere(2.6, 2.4, Z + 0.3, 0.55, 6, 3, 0.6), c: "#efe3c6", d: 30 },
        { svg: heat, d: 200 },
      ];
    } },
    war: { slab: "dis", enter: "crumble", zoom: 1, build: () => {
      const spear = (sgn, k) => ({ g: [
        { m: facing([[-2.4 * sgn, 0], [-2.2 * sgn, 0], [2.3 * sgn, 6.1], [2.1 * sgn, 6.1]], 0, 0, Z, 0.16), c: C.wood },
        { m: facing([[2.0 * sgn, 5.9], [2.55 * sgn, 6.0], [2.75 * sgn, 7.2]], 0, 0, Z, 0.18), c: "#cfd6dc", d: 99 },
      ], cls: `dz-clash k${k}`, d: 20 + k });
      const shield = (x, y, col, k) => [
        { m: facing(poly(8, 1.35, 0.85, 1.05, Math.PI / 8), x, y, Z + 1.35, 0.3), c: col, d: 40 + x + y },
        { m: facing(poly(6, 0.38), x + 0.3, y + 0.3, Z + 1.35, 0.2), c: C.gold, d: 41 + x + y },
      ];
      return [
        { svg: `<path class="dz-flash" d="M0 -6.3L8.66 -1.3 0 3.7 -8.66 -1.3Z" fill="#ff5a3a"/>`, d: -95 },
        shadow(0, 0, 3.6),
        spear(1, 0), spear(-1, 2),
        ...shield(-1.6, 2.2, C.red, 0), ...shield(2.2, -1.6, C.lapis, 1),
      ];
    } },
    earthquake: { slab: "dis", enter: "crumble", zoom: 1, split: true, build: () => {
      const debris = [[-0.6, -1.0], [0.4, 1.6], [-1.2, 2.6]].map(([x, y], k) => { const p = P(x, y, Z + 5.2); return `<rect class="dz-fall k${k}" x="${p[0]}" y="${p[1]}" width=".55" height=".55" fill="#c9a26a"/>`; }).join("");
      return [
        { svg: `<path class="dz-glow" d="${["M", ...[[-0.5, -5], [0.3, -2], [-0.6, 1], [0.2, 5]].map(([x, y]) => at(P(x, y, Z - 0.1)) + " ")].join("")}" fill="none" stroke="#ff7a2a" stroke-width=".6" stroke-linejoin="round"/>`, d: -95 },
        { g: [
          { m: box(-3.6, -3.6, Z, 1.6, 1.6, 0.4), c: C.lime },
          { m: prism(-2.8, -2.8, Z + 0.4, 0.55, 4.2, 7, 0), c: C.stone, d: 5 },
          { m: frustum(-2.8, -2.8, Z + 4.6, 0.55, 0.9, 0.5, 7, 0), c: C.lime, d: 6 },
          { m: wallX(poly(7, 0.5), 1.0, 2.6, Z + 0.5, 3.2), c: C.stone, d: 30 },
          { m: box(2.4, -3.4, Z, 1.3, 1.2, 0.9), c: C.stone, d: 31 },
          { m: box(-1.6, 3.0, Z, 0.9, 0.8, 0.6), c: C.lime, d: 32 },
        ], cls: "dz-quake", d: 10 },
        { svg: debris, d: 300 },
      ];
    } },
    trader: { slab: "trader", enter: "bustle", zoom: 1, build: () => [
      { m: box(-5, 0.4, Z - 0.3, 10, 4.6, 0.3), c: C.water, d: -95 },
      { m: box(-5, -5, Z, 10, 5.4, 0.3), c: C.wood, d: -90 },
      ...crate(-3.6, -3.8, Z + 0.3), ...crate(-2.2, -3.8, Z + 0.3), ...crate(-3.0, -3.2, Z + 1.4, 0.8),
      { g: [
        { m: frustum(0.6, 2.6, Z - 0.5, 1.7, 2.2, 0.75, 6, 0, 1.8, 0.62), c: "#b86b3a" },
        { m: box(-0.4, 2.1, Z + 0.25, 1.0, 1.0, 0.9), c: "#b07a3e", d: 10 },
        { m: prism(1.6, 2.6, Z + 0.25, 0.08, 4.0, 4, 0), c: C.wood, d: 11 },
        { g: [{ m: wallY([[0, 0], [2.3, 0.4], [0.1, 3.4]], 1.7, 2.6, Z + 0.7, 0.06), c: C.linen }], cls: "dz-billow", d: 12 },
      ], cls: "dz-rock k1", d: 40 },
      person(-0.6, -2.6, Z + 0.3, "#e6b8a0", ...walk(-1.4, 0, 0), [{ m: box(-0.95, -2.95, Z + 1.95, 0.7, 0.7, 0.6), c: "#b07a3e", d: 99 }]),
    ] },
  };

  // ---- assembly ----
  // Cropped to the tallest scenes (a few stars spill above, drawn as overflow).
  const VB = "-10 -15 20 20.6";
  function slab(cat, split) {
    const top = SLAB[cat];
    if (split) return [
      { m: box(-5, -5, 0, 4.7, 10, 0.55), c: C.earth, d: -300 }, { m: box(-5, -5, 0.55, 4.7, 10, 0.75), c: top, d: -299 },
      { m: box(0.1, -5, -0.35, 4.9, 10, 0.55), c: C.earth, d: -298 }, { m: box(0.1, -5, 0.2, 4.9, 10, 0.75), c: top, d: -297 },
    ];
    return [{ m: box(-5, -5, 0, 10, 10, 0.55), c: C.earth, d: -300 }, { m: box(-5, -5, 0.55, 10, 10, 0.75), c: top, d: -299 }];
  }
  // Effects that only play when a tile arrives: a flash over the slab top and a ring burst.
  const ENTRY = `<path class="dz-eflash" d="M0 -6.3L8.66 -1.3 0 3.7 -8.66 -1.3Z"/><ellipse class="dz-eburst" cx="0" cy="-1.3" rx="8.6" ry="5" fill="none" stroke-width=".5"/>`;
  const cache = new Map();
  function svg(id) {
    if (!cache.has(id)) {
      const t = R[id];
      const parts = t.build(), sky = parts.filter((p) => p.sky), scene = parts.filter((p) => !p.sky), k = t.zoom ?? 1.25;
      // The scene is scaled about the slab's top centre so small objects still read on a 48px tile.
      const zoom = k === 1 ? "" : ` transform="translate(0 ${-Z}) scale(${k}) translate(0 ${Z})"`;
      cache.set(id, `<svg class="dio e-${t.enter}" viewBox="${VB}" stroke-width=".07" stroke-linejoin="round" aria-hidden="true" focusable="false"><g class="dz-slab">${draw(slab(t.slab, t.split))}</g>${draw(sky)}<g class="dz-obj"><g${zoom}>${draw(scene)}</g></g>${ENTRY}</svg>`);
    }
    return cache.get(id);
  }
  const CRATE = `<svg class="dio" viewBox="-6.5 -8.5 13 13" stroke-width=".07" stroke-linejoin="round" aria-hidden="true" focusable="false">${draw([
    { m: box(-1.8, -1.8, 0, 3.6, 3.6, 3.0), c: "#b07a3e" },
    { m: box(-1.95, -1.95, 2.55, 3.9, 3.9, 0.45), c: "#8a5a2b", d: 9 },
    { m: box(-1.95, -1.95, 0, 3.9, 3.9, 0.45), c: "#8a5a2b", d: 8 },
  ])}${`<path d="M${at(P(1.8, -1.8, 0.5))}L${at(P(1.8, 1.8, 2.55))}M${at(P(1.8, 1.8, 0.5))}L${at(P(-1.8, 1.8, 2.55))}" stroke="#7a4a20" stroke-width=".35"/>`}</svg>`;

  // The Sun Boat: a solar barque with upturned prows, a shrine amidships and the sun above
  // it. Parts are built in the screen plane (`facing`), set `back` units into the hull.
  let BARQUE = null;
  function barque() {
    if (BARQUE) return BARQUE;
    const H = Math.SQRT1_2, part = (pts, back, depth, c, d) => ({ m: facing(pts, -back * H, -back * H, 0, depth), c, d });
    const sun = P(-0.74, -0.74, 5.0), rays = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2, w = 0.17, r0 = 1.9, rr = i % 2 ? 2.6 : 3.1;
      return `<polygon points="${r1(sun[0] + Math.cos(a - w) * r0)},${r1(sun[1] + Math.sin(a - w) * r0)} ${r1(sun[0] + Math.cos(a) * rr)},${r1(sun[1] + Math.sin(a) * rr)} ${r1(sun[0] + Math.cos(a + w) * r0)},${r1(sun[1] + Math.sin(a + w) * r0)}" fill="${i % 2 ? "#ffd36a" : "#ffb12e"}"/>`;
    }).join("");
    const w0 = ring(-0.74, -0.74, 0.2, 5.4), w1 = ring(-0.74, -0.74, 0.2, 3.8);
    const wave = (e, k) => `<ellipse class="dz-ripple k${k}" cx="${e.cx}" cy="${e.cy}" rx="${e.rx}" ry="${r1(e.ry * 0.6)}" fill="none" stroke="#e8f6ff" stroke-width=".3"/>`;
    BARQUE = `<svg class="dio barque" viewBox="-9 -10.5 18 13" stroke-width=".07" stroke-linejoin="round" aria-hidden="true" focusable="false">${wave(w0, 0)}${wave(w1, 2)}<g class="dz-rock">${draw([
      part([[-4.9, -0.95], [-4.6, -0.95], [-3.4, 1.0], [-3.7, 1.0]], 0, 0.14, C.wood, 1),
      part([[-3.4, 0], [3.4, 0], [4.5, 1.0], [-4.5, 1.0]], 0.1, 1.9, "#d99a2b", 10),
      part([[-4.35, 0.72], [4.35, 0.72], [4.5, 1.0], [-4.5, 1.0]], 0.09, 1.92, C.lapis, 11),
      part([[3.9, 0.55], [4.7, 1.0], [5.9, 3.3], [5.35, 3.5]], 0.6, 0.8, "#d99a2b", 12),
      part([[-3.9, 0.55], [-5.35, 3.5], [-5.9, 3.3], [-4.7, 1.0]], 0.6, 0.8, "#d99a2b", 12),
      { m: sphere(3.25, -4.67, 3.5, 0.42, 6, 3), c: C.lapis, d: 13 },
      { m: sphere(-4.67, 3.25, 3.5, 0.42, 6, 3), c: C.lapis, d: 13 },
      part([[-1.5, 1.0], [1.5, 1.0], [1.5, 2.6], [-1.5, 2.6]], 0.45, 1.1, C.linen, 20),
      part([[-1.85, 2.6], [1.85, 2.6], [1.6, 3.05], [-1.6, 3.05]], 0.35, 1.3, C.lapis, 21),
      { ...person(1.13, -2.55, 1.0, C.linen, "dz-bow k1"), d: 22 },
      { svg: `<circle class="dz-glow" cx="${sun[0]}" cy="${sun[1]}" r="3.4" fill="url(#dzGlow)"/>`, d: 30 },
      { svg: `<g class="dz-spin">${rays}</g>`, d: 31 },
      { g: [{ m: sphere(-0.74, -0.74, 5.0, 1.45, 9, 5), c: "#f7941d" }], cls: "dz-hover", d: 32 },
    ])}</g></svg>`;
    return BARQUE;
  }

  const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
    <radialGradient id="dzShadow"><stop offset="0" stop-color="#2a1608" stop-opacity=".42"/><stop offset="1" stop-color="#2a1608" stop-opacity="0"/></radialGradient>
    <radialGradient id="dzGlow"><stop offset="0" stop-color="#fff2b0" stop-opacity=".95"/><stop offset=".45" stop-color="#ffc24a" stop-opacity=".45"/><stop offset="1" stop-color="#ff9a1e" stop-opacity="0"/></radialGradient>
    <radialGradient id="dzHot"><stop offset="0" stop-color="#fff2b0" stop-opacity=".9"/><stop offset=".5" stop-color="#ff7a1e" stop-opacity=".4"/><stop offset="1" stop-color="#ff5a1e" stop-opacity="0"/></radialGradient>
  </defs></svg>`;
  document.body.insertAdjacentHTML("afterbegin", DEFS);

  // Phase-lock looping animations to the document clock: a tile rebuilt by a re-render
  // continues its motion from the same point instead of jumping back to the start.
  const locked = new WeakSet();
  function sync() {
    for (const a of document.getAnimations()) {
      if (locked.has(a) || !a.animationName?.startsWith("dzl-")) continue;
      locked.add(a);
      a.startTime = 0;
    }
  }
  new MutationObserver(sync).observe(document.body, { childList: true, subtree: true });
  for (const ev of ["pointerover", "focusin", "toggle", "animationstart"]) document.addEventListener(ev, sync, true);

  window.DIORAMA = { svg, crate: () => CRATE, barque, has: (id) => id in R, ids: Object.keys(R), sync };
})();

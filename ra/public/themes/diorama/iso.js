// A tiny low-poly renderer: convex meshes in world space, projected isometrically and
// flat-shaded into SVG polygons. x runs to the front-right, y to the front-left, z up.
// The viewer looks along (1,1,1), so a face is visible when its normal points that way,
// and the faces of one convex mesh never overlap, so only whole meshes need sorting.
(() => {
  const C30 = Math.cos(Math.PI / 6);
  const LIGHT = norm([0.3, 0.62, 1]);
  const VIEW = [1, 1, 1];
  const r1 = (n) => Math.round(n * 100) / 100;

  function norm(v) { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const mean = (pts) => pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length, s[2] + p[2] / pts.length], [0, 0, 0]);
  const proj = ([x, y, z]) => [(x - y) * C30, (x + y) * 0.5 - z];

  const hex = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  // Warm flat shading: lit faces lean to cream, faces turned away lean to umber.
  function shade(c, t) {
    const [r, g, b] = hex(c), k = 0.56 + 0.52 * t;
    const warm = t > 0.85 ? (t - 0.85) * 60 : 0;
    const f = (v, w) => Math.max(0, Math.min(255, Math.round(v * k + w)));
    return `rgb(${f(r, warm + 4)},${f(g, warm * 0.8)},${f(b, warm * 0.3 - 6)})`;
  }

  // ---- primitives (all convex) ----
  const mesh = (v, f) => ({ v, f });
  function box(x, y, z, w, d, h) {
    const v = [];
    for (const dz of [0, h]) for (const [dx, dy] of [[0, 0], [w, 0], [w, d], [0, d]]) v.push([x + dx, y + dy, z + dz]);
    return mesh(v, [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]);
  }
  // A ring of n sides, radius r1 at the bottom and r2 at the top (0 makes a cone or pyramid).
  // sx/sy squash the ring into an ellipse.
  function frustum(cx, cy, z, ra, rb, h, n = 8, rot = 0, sx = 1, sy = 1) {
    const v = [], ring = (r, zz) => { for (let i = 0; i < n; i++) { const a = rot + (i / n) * Math.PI * 2; v.push([cx + Math.cos(a) * r * sx, cy + Math.sin(a) * r * sy, zz]); } };
    ring(ra, z);
    const f = [Array.from({ length: n }, (_, i) => i)];
    if (rb > 0) {
      ring(rb, z + h);
      f.push(Array.from({ length: n }, (_, i) => n + i));
      for (let i = 0; i < n; i++) f.push([i, (i + 1) % n, n + ((i + 1) % n), n + i]);
    } else {
      v.push([cx, cy, z + h]);
      for (let i = 0; i < n; i++) f.push([i, (i + 1) % n, n]);
    }
    return mesh(v, f);
  }
  const prism = (cx, cy, z, r, h, n, rot) => frustum(cx, cy, z, r, r, h, n, rot);
  const pyramid = (cx, cy, z, half, h, top = 0) => frustum(cx, cy, z, half * Math.SQRT2, top * Math.SQRT2, h, 4, Math.PI / 4);
  function sphere(cx, cy, cz, r, seg = 7, rings = 4, sz = 1) {
    const v = [[cx, cy, cz - r * sz]], f = [];
    for (let j = 1; j < rings; j++) {
      const p = (j / rings) * Math.PI, rr = Math.sin(p) * r, z = cz - Math.cos(p) * r * sz;
      for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2 + (j % 2) * (Math.PI / seg); v.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, z]); }
    }
    v.push([cx, cy, cz + r * sz]);
    const top = v.length - 1, at = (j, i) => 1 + (j - 1) * seg + (((i % seg) + seg) % seg);
    for (let i = 0; i < seg; i++) f.push([0, at(1, i + 1), at(1, i)]);
    for (let j = 1; j < rings - 1; j++) for (let i = 0; i < seg; i++) {
      const o = j % 2;
      f.push([at(j, i), at(j, i + 1), at(j + 1, i + o)]);
      f.push([at(j, i + 1), at(j + 1, i + 1 + o), at(j + 1, i + o)]);
    }
    for (let i = 0; i < seg; i++) f.push([at(rings - 1, i), at(rings - 1, i + 1), top]);
    return mesh(v, f);
  }
  // Extrude a convex 2D outline. `to3` maps an outline point [u,v] and depth t (0 or 1) to world space.
  function extrude(pts, to3) {
    const n = pts.length, v = [...pts.map((p) => to3(p, 0)), ...pts.map((p) => to3(p, 1))];
    const f = [Array.from({ length: n }, (_, i) => i), Array.from({ length: n }, (_, i) => n + i)];
    for (let i = 0; i < n; i++) f.push([i, (i + 1) % n, n + ((i + 1) % n), n + i]);
    return mesh(v, f);
  }
  // Upright slab in the plane facing +y (front-left) or +x (front-right).
  const wallY = (pts, x0, y0, z0, depth) => extrude(pts, ([u, w], t) => [x0 + u, y0 + t * depth, z0 + w]);
  const wallX = (pts, x0, y0, z0, depth) => extrude(pts, ([u, w], t) => [x0 + t * depth, y0 - u, z0 + w]);

  // ---- rendering ----
  function faces(m, color, opts = {}) {
    const c = mean(m.v);
    let out = "";
    for (const f of m.f) {
      const p = f.map((i) => m.v[i]);
      let n = norm(cross(sub(p[1], p[0]), sub(p[2], p[0])));
      if (dot(n, sub(mean(p), c)) < 0) n = n.map((k) => -k);
      if (dot(n, VIEW) <= 1e-6) continue;
      const t = Math.max(0, dot(n, LIGHT)), fill = shade(opts.top && n[2] > 0.9 ? opts.top : color, t);
      const pts = p.map((q) => proj(q).map(r1).join(",")).join(" ");
      out += `<polygon points="${pts}" fill="${fill}" stroke="${fill}"/>`;
    }
    return out;
  }
  const depthOf = (m) => { const c = mean(m.v); return c[0] + c[1] + c[2] * 0.6; };

  // A scene is a list of parts: { m: mesh, c: colour, top?: top-face colour } or { svg: markup, d: depth },
  // or { g: [parts], cls: "animation classes", d? } to group parts under one animated element.
  function draw(parts) {
    const keyed = parts.map((p) => ({ p, d: p.d ?? (p.m ? depthOf(p.m) : p.g ? Math.max(...p.g.filter((q) => q.m).map((q) => depthOf(q.m)), -99) : 0) }));
    keyed.sort((a, b) => a.d - b.d);
    return keyed.map(({ p }) => {
      if (p.svg) return p.svg;
      if (p.g) return `<g class="${p.cls ?? ""}"${p.style ? ` style="${p.style}"` : ""}>${draw(p.g)}</g>`;
      return faces(p.m, p.c, p);
    }).join("");
  }
  // Screen-space ellipse of a horizontal circle of radius r at (x, y, z).
  function ring(x, y, z, r) { const [cx, cy] = proj([x, y, z]); return { cx: r1(cx), cy: r1(cy), rx: r1(r * C30 * Math.SQRT2), ry: r1(r * Math.SQRT1_2) }; }

  window.ISO = { proj, shade, box, frustum, prism, pyramid, sphere, extrude, wallX, wallY, draw, ring, r1 };
})();

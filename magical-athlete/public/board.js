// The four boards, drawn as bright rubber-stamp SVG. Ported from the approved design source
// (prototypes/boards/boards.html): same geometry, palette and stamp kit. Special squares arrive from the
// server each race, and the moving parts (portals, the twist card, racers) are drawn by app.js on top.
(function (root) {
const W = 1600, H = 1000, FIN = 30, CELLS = FIN + 1, MARKS = [5, 10, 15, 20, 25];
const INK = { ink:'#1d1838', red:'#ec3b2f', blue:'#2f5fe0', yellow:'#ffc72c', green:'#1faa59', pink:'#ff4fa0', orange:'#ff7b1c',
  teal:'#13b3a8', purple:'#7a3fe0', cream:'#fff4dc', white:'#fffaf0', mint:'#6fe3c1', lilac:'#b4a6ff', lime:'#b6f03c', cyan:'#3fd6ff' };
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const f1 = (v) => Math.round(v * 10) / 10;
const upright = (a) => (a > 90 || a < -90 ? a + 180 : a);

// ---------- geometry ----------
function catmull(pts, per = 24) {
  const p = [pts[0], ...pts, pts.at(-1)], out = [];
  for (let k = 1; k < p.length - 2; k++) for (let j = 0; j < per; j++) {
    const t = j / per, t2 = t * t, t3 = t2 * t, [a, b, c, d] = [p[k - 1], p[k], p[k + 1], p[k + 2]];
    out.push([0, 1].map((m) => 0.5 * (2 * b[m] + (-a[m] + c[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t2 + (-a[m] + 3 * b[m] - 3 * c[m] + d[m]) * t3)));
  }
  out.push(pts.at(-1));
  return out;
}
function walker(poly, closed) {
  const pts = closed ? [...poly, poly[0]] : poly, cum = [0];
  for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const L = cum.at(-1);
  function at(s) {
    s = closed ? ((s % L) + L) % L : Math.max(0, Math.min(L, s));
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const [x0, y0] = pts[lo], [x1, y1] = pts[hi], t = (s - cum[lo]) / ((cum[hi] - cum[lo]) || 1), dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 1;
    return { x: x0 + dx * t, y: y0 + dy * t, nx: -dy / d, ny: dx / d, a: Math.atan2(dy, dx) * 180 / Math.PI };
  }
  return { L, at };
}
const cellS = (wk, closed, s0 = 0) => Array.from({ length: CELLS }, (_, k) => closed ? s0 + (k + 0.5) * wk.L / CELLS : k * wk.L / FIN);
function cells(poly, closed, s0) { const wk = walker(poly, closed); return cellS(wk, closed, s0).map((s) => { const p = wk.at(s); return [f1(p.x), f1(p.y), f1(p.a)]; }); }
const pathD = (poly, closed) => 'M' + poly.map((p) => `${f1(p[0])} ${f1(p[1])}`).join('L') + (closed ? 'Z' : '');

const MILD = { cx: 800, cy: 600, hl: 360, r: 250, bw: 150, s0: 380 };
function ovalPoly({ cx, cy, hl, r }) {
  const p = [];
  for (let x = cx - hl; x < cx + hl; x += 10) p.push([x, cy + r]);
  for (let t = 0; t < 180; t += 2) { const f = (90 - t) * Math.PI / 180; p.push([cx + hl + r * Math.cos(f), cy + r * Math.sin(f)]); }
  for (let x = cx + hl; x > cx - hl; x -= 10) p.push([x, cy - r]);
  for (let t = 0; t < 180; t += 2) { const f = (-90 - t) * Math.PI / 180; p.push([cx - hl + r * Math.cos(f), cy + r * Math.sin(f)]); }
  return p;
}
const WILD_ROUTE = [[110,880],[360,915],[620,870],[760,760],[650,640],[420,620],[230,540],[230,400],[420,315],[680,320],[900,400],[1030,540],[1030,700],[1150,850],[1380,870],[1500,740],[1440,580],[1290,470],[1250,330],[1390,250]];
const SPIRAL = { cx: 800, cy: 598, r0: 352, r1: 78, sx: 1.9, turns: 1.75, th0: Math.PI };
function spiralPoly({ cx, cy, r0, r1, sx, turns, th0 }) {
  const T = turns * 2 * Math.PI, n = 900;
  return Array.from({ length: n + 1 }, (_, k) => { const th = T * k / n, r = r0 - (r0 - r1) * k / n; return [cx + sx * r * Math.cos(th + th0), cy + r * Math.sin(th + th0)]; });
}
const TROCH = { x0: 170, y0: 600, k: 66.8, rx: 220, ry: 280, ua: Math.PI, ub: Math.PI * 7 };
function trochPoly({ x0, y0, k, rx, ry, ua, ub }) {
  const n = 1200;
  return Array.from({ length: n + 1 }, (_, j) => { const u = ua + (ub - ua) * j / n; return [x0 + k * (u - ua) - rx * Math.sin(u), y0 - ry * Math.cos(u)]; });
}

// ---------- board data ----------
const BOARDS = {
  mildMile: { name: 'Mild Mile', theme: { bg: '#2fae55', bg2: '#3cc163', ink: INK.ink, title: INK.cream, titleUnder: INK.red, track: '#e0572f', sub: 'THE STANDARD BOARD · ONE LAP OF THE TRACK · NO OBSTACLES' },
    path: cells(ovalPoly(MILD), true, MILD.s0), specials: [] },
  wildWilds: { name: 'Wild Wilds', theme: { bg: '#1e1b52', bg2: '#16133e', ink: '#0e0b26', title: '#e9ff6a', titleUnder: INK.purple, track: '#3c2f78', sub: 'ROOTS TRIP · SUNBEAMS +1 +2 · LIVING TREES -2 -3 · RESHUFFLED EVERY RACE' },
    path: cells(catmull(WILD_ROUTE), false), specials: [] },
  whirlyWorld: { name: 'Whirly World', theme: { bg: '#2b1670', bg2: '#3a1f8f', ink: '#120a33', title: INK.cyan, titleUnder: INK.pink, track: '#ff9a1f', sub: '3 PORTAL PAIRS · LAND ON ONE, POP OUT THE OTHER · RESHUFFLED EVERY RACE' },
    path: cells(spiralPoly(SPIRAL), false), specials: [] },
  twistyTwirl: { name: 'Twisty Twirl', theme: { bg: '#fff3df', bg2: '#f6e6c8', ink: INK.ink, title: INK.blue, titleUnder: INK.yellow, track: INK.pink, sub: 'TWISTER DOTS · THE TWIST CARD WAITS AT 15 · FIRST RACER THROUGH FLIPS IT' },
    path: cells(trochPoly(TROCH), false), specials: [{ i: 15, kind: 'twist' }] },
};
const POLY = { mildMile: ovalPoly(MILD), wildWilds: catmull(WILD_ROUTE), whirlyWorld: spiralPoly(SPIRAL), twistyTwirl: trochPoly(TROCH) };
const special = (b, i) => b.specials.find((s) => s.i === i);

// ---------- stamp kit ----------
function defs(u) {
  const box = 'filterUnits="userSpaceOnUse" x="-300" y="-300" width="2200" height="1600" color-interpolation-filters="sRGB"';
  return `<filter id="${u}stamp" ${box}>
    <feTurbulence type="fractalNoise" baseFrequency=".032" numOctaves="2" seed="4" result="w"/>
    <feDisplacementMap in="SourceGraphic" in2="w" scale="6" xChannelSelector="R" yChannelSelector="G" result="r"/>
    <feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="9" result="n"/>
    <feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -12 0 0 0 8.9" result="g"/>
    <feTurbulence type="fractalNoise" baseFrequency=".011" numOctaves="2" seed="2" result="m0"/>
    <feColorMatrix in="m0" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .8 0 0 0 .55" result="m"/>
    <feComposite in="r" in2="g" operator="in" result="rg"/><feComposite in="rg" in2="m" operator="in"/></filter>
  <filter id="${u}rough" ${box}><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="6" result="w"/>
    <feDisplacementMap in="SourceGraphic" in2="w" scale="3" xChannelSelector="R" yChannelSelector="G"/></filter>
  <filter id="${u}paper" ${box}><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="1" result="n"/>
    <feColorMatrix in="n" type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 9 0 0 0 -5.1"/></filter>
  <filter id="${u}glow" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="5"/></filter>
  <pattern id="${u}chk" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="${INK.white}"/><rect width="11" height="11" fill="${INK.ink}"/><rect x="11" y="11" width="11" height="11" fill="${INK.ink}"/></pattern>`;
}
// One misregistered print: an offset under-ink, the fill, then a keyline that misses the fill by a few px.
function prn(shape, fill, o = {}) {
  const { under = null, ux = 5, uy = 4, key = INK.ink, kx = -2.5, ky = 2, kw = 5 } = o;
  return (under ? `<g transform="translate(${ux} ${uy})" fill="${under}">${shape}</g>` : '') + `<g fill="${fill}">${shape}</g>`
    + (key ? `<g transform="translate(${kx} ${ky})" fill="none" stroke="${key}" stroke-width="${kw}" stroke-linejoin="round" stroke-linecap="round">${shape}</g>` : '');
}
function stext(t, x, y, size, fill, o = {}) {
  const { under = INK.ink, ux = size * 0.06, uy = size * 0.05, rot = 0, anchor = 'middle', font = 'Rubik Mono One', weight = 400, ls = 0, key = null, kw = 0 } = o;
  const base = `x="${f1(x)}" y="${f1(y)}" font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" letter-spacing="${ls}"`;
  return `<g${rot ? ` transform="rotate(${f1(rot)} ${f1(x)} ${f1(y)})"` : ''}>${under ? `<text ${base} fill="${under}" transform="translate(${f1(ux)} ${f1(uy)})">${esc(t)}</text>` : ''}<text ${base} fill="${fill}"${key ? ` stroke="${key}" stroke-width="${kw}" paint-order="stroke"` : ''}>${esc(t)}</text></g>`;
}
const at = (p, body, rot = 0) => `<g transform="translate(${p[0]} ${p[1]})${rot ? ` rotate(${f1(rot)})` : ''}">${body}</g>`;
const star = (r1, r2, n) => Array.from({ length: n * 2 }, (_, k) => { const r = k % 2 ? r2 : r1, t = Math.PI * k / n - Math.PI / 2; return `${f1(r * Math.cos(t))},${f1(r * Math.sin(t))}`; }).join(' ');
function burst(x, y, r, rot, fill, text, fs, under = INK.ink) {
  return `<g transform="translate(${x} ${y}) rotate(${rot})">${prn(`<polygon points="${star(r, r * 0.7, 12)}"/>`, fill, { under, ux: 7, uy: 6 })}${stext(text, 0, fs * 0.36, fs, INK.white, { under })}</g>`;
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// ---------- shared scenery ----------
function chrome(b, u, sub = b.theme.sub) {
  const T = b.theme;
  return `<g filter="url(#${u}stamp)">${stext(b.name.toUpperCase(), 54, 132, 96, T.title, { anchor: 'start', under: T.titleUnder, ux: 8, uy: 7, rot: -1.5 })}
    ${stext(sub, 60, 184, 22, T.title, { anchor: 'start', font: 'Nunito', weight: 900, under: null, ls: 1.5 })}</g>`;
}
function paperGrain(u, color, op) { return `<rect width="${W}" height="${H}" fill="${color}" filter="url(#${u}paper)" opacity="${op}"/>`; }
function finishFlag(x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})">${prn('<rect x="-4" y="-92" width="8" height="92" rx="3"/>', INK.white, { kw: 4 })}${prn('<path d="M4 -90h58l-10 20l10 20h-58z"/>', `url(#chkFlag)`, { kw: 4 })}</g>`;
}
function numberTile(n, p, fill, numFill, shape, size = 30) {
  return at(p, prn(shape, fill, { under: INK.ink }) + stext(n, 0, size * 0.36, size, numFill, { under: INK.ink, rot: 0 }), 0);
}

// ---------- Mild Mile ----------
function mildLayers(b, u, o = {}) {
  const T = b.theme, poly = POLY.mildMile, wk = walker(poly, true), step = wk.L / CELLS, half = MILD.bw / 2;
  const off = (d) => pathD(poly.map((_, k) => { const p = wk.at(k * wk.L / poly.length); return [p.x + p.nx * d, p.y + p.ny * d]; }), true);
  const cellPoly = (k, inset = 4) => { const sa = MILD.s0 + k * step + inset, sb = MILD.s0 + (k + 1) * step - inset, pts = [];
    for (let j = 0; j <= 6; j++) { const p = wk.at(sa + (sb - sa) * j / 6); pts.push([p.x - p.nx * (half - 8), p.y - p.ny * (half - 8)]); }
    for (let j = 6; j >= 0; j--) { const p = wk.at(sa + (sb - sa) * j / 6); pts.push([p.x + p.nx * (half - 8), p.y + p.ny * (half - 8)]); }
    return `<path d="${pathD(pts, true)}"/>`; };
  let bg = `<rect width="${W}" height="${H}" fill="${T.bg}"/>`;
  for (let x = -40; x < W; x += 160) bg += `<rect x="${x}" y="0" width="80" height="${H}" fill="${T.bg2}"/>`;
  const R = rng(3);
  let deco = '';
  for (let k = 0; k < 26; k++) { const x = 40 + R() * 1520, y = 220 + R() * 760, dx = Math.max(Math.abs(x - 800) - 360, 0), dy = y - 600, d = Math.hypot(dx, dy);
    if (d > 250 - 90 && d < 250 + 110) continue; if (d < 120 && Math.abs(x - 800) < 250) continue;
    const c = [INK.yellow, INK.white, INK.pink][k % 3];
    deco += at([f1(x), f1(y)], prn(`<polygon points="${star(13, 6, 5)}"/>`, c, { kw: 3, kx: -1.5, ky: 1.5 }) + `<circle r="4" fill="${INK.orange}"/>`, R() * 70); }
  const infield = `<g transform="translate(470 470)">${prn('<rect width="250" height="72" rx="10"/>', '#f5d27a', { under: '#c9a24f' })}<path d="M30 20h190M30 36h190M30 52h190" stroke="#c9a24f" stroke-width="4" stroke-dasharray="14 10"/>
      ${stext('LONG JUMP', 125, 104, 18, INK.cream, { under: INK.ink })}</g>
    ${[0, 1, 2].map((k) => `<g transform="translate(${960 + k * 80} ${520 + k * 10})">${prn('<path d="M-30 0v-46M30 0v-46"/>', 'none', { kw: 7 })}${prn('<rect x="-36" y="-56" width="72" height="16" rx="4"/>', k % 2 ? INK.white : INK.red, { kw: 4 })}</g>`).join('')}
    ${stext('HURDLES', 1040, 590, 18, INK.cream, { under: INK.ink })}
    <g transform="translate(800 640)">${prn('<rect x="-120" y="-60" width="80" height="60"/><rect x="-40" y="-100" width="80" height="100"/><rect x="40" y="-40" width="80" height="40"/>', INK.cream, { under: INK.ink })}
      ${stext('2', -80, -16, 36, INK.blue)}${stext('1', 0, -40, 48, INK.red)}${stext('3', 80, -6, 28, INK.orange)}</g>`;
  const track = `<path d="${pathD(poly, true)}" fill="none" stroke="${INK.ink}" stroke-width="${MILD.bw + 14}" transform="translate(6 5)"/>
    <path d="${pathD(poly, true)}" fill="none" stroke="${T.track}" stroke-width="${MILD.bw}"/>
    <path d="${off(-half)}" fill="none" stroke="${INK.white}" stroke-width="7"/><path d="${off(half)}" fill="none" stroke="${INK.white}" stroke-width="7"/>
    ${[-half / 3, half / 3].map((d) => `<path d="${off(d)}" fill="none" stroke="${INK.white}" stroke-width="3" opacity=".75"/>`).join('')}`;
  let tiles = '';
  for (let k = 0; k < CELLS; k++) {
    const a = wk.at(MILD.s0 + k * step), p = b.path[k];
    tiles += `<path d="M${f1(a.x - a.nx * half)} ${f1(a.y - a.ny * half)}L${f1(a.x + a.nx * half)} ${f1(a.y + a.ny * half)}" stroke="${INK.white}" stroke-width="7"/>`;
    if (MARKS.includes(k)) tiles += prn(cellPoly(k), INK.blue, { kw: 4 }) + stext(k, p[0], p[1] + 15, 40, INK.white, { rot: upright(p[2]) });
    if (k === 0) tiles += prn(cellPoly(0), INK.yellow, { kw: 4 }) + stext('START', p[0], p[1] + 8, 19, INK.ink, { under: null, rot: upright(p[2] - 90) });
    if (k === FIN) tiles += prn(cellPoly(FIN), `url(#${u}chk)`, { kw: 4 });
  }
  const fin = b.path[FIN];
  const banner = `<g transform="translate(${fin[0] + 10} ${fin[1] - 132})">${prn('<rect x="-100" y="-24" width="200" height="50" rx="8"/>', INK.red, { under: INK.ink })}${stext('FINISH', 0, 13, 30, INK.white)}</g>`;
  return `${bg}${paperGrain(u, '#000', 0.08)}<g filter="url(#${u}stamp)">${o.bare ? '' : deco + infield}${track}${tiles}${o.bare ? '' : banner}</g>`;
}

// ---------- Wild Wilds ----------
function pine(x, y, s, fill, under) {
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(s)})">${prn('<rect x="-7" y="-16" width="14" height="22"/><polygon points="0,-120 -36,-60 36,-60"/><polygon points="0,-92 -46,-28 46,-28"/><polygon points="0,-62 -56,-8 56,-8"/>', fill, { under, kw: 4 / s, ux: 6, uy: 4 })}</g>`;
}
function oak(x, y, s, fill, o = {}) {
  const { lean = 0, face = false, arm = 0, eyes = false } = o;
  const armD = arm ? `M${arm * 22} -58Q${arm * 70} -70 ${arm * 96} -40` : '';
  return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${lean}) scale(${s})">
    ${prn('<path d="M-16 0Q-10 -40 -14 -80L14 -80Q10 -40 16 0Q24 6 30 4L-30 4Q-24 6 -16 0Z"/>', '#6b3d2a', { under: INK.ink, kw: 4 })}
    ${arm ? `<path d="${armD}" fill="none" stroke="${INK.ink}" stroke-width="20" stroke-linecap="round" transform="translate(-2 2)"/><path d="${armD}" fill="none" stroke="#7d4a33" stroke-width="12" stroke-linecap="round"/>${prn(`<circle cx="${arm * 100}" cy="-38" r="13"/>`, '#7d4a33', { kw: 4 })}` : ''}
    ${prn('<circle cx="-30" cy="-100" r="34"/><circle cx="26" cy="-104" r="36"/><circle cx="0" cy="-138" r="38"/><circle cx="-6" cy="-92" r="28"/>', fill, { under: INK.ink, kw: 5, ux: 7, uy: 5 })}
    ${face ? `<path d="M-30 -122l20 8M30 -122l-20 8" stroke="${INK.ink}" stroke-width="7" stroke-linecap="round"/><circle cx="-18" cy="-106" r="7" fill="#ffe14a"/><circle cx="18" cy="-106" r="7" fill="#ffe14a"/><path d="M-22 -80q22 -18 44 0l-8 -4l-6 6l-8 -6l-8 6l-6 -6z" fill="${INK.ink}"/>` : ''}
    ${eyes ? `<ellipse cx="-10" cy="-112" rx="5" ry="7" fill="#ffe14a"/><ellipse cx="12" cy="-112" rx="5" ry="7" fill="#ffe14a"/>` : ''}</g>`;
}
function sideFor(poly, p, sIdx, wk) {
  let best = 1, bestD = -1;
  for (const side of [1, -1]) {
    const q = [p.x + p.nx * side * 110, p.y + p.ny * side * 110];
    let d = 1e9; for (const r of poly) d = Math.min(d, Math.hypot(r[0] - q[0], r[1] - q[1]));
    const edge = Math.min(q[0] - 30, W - 30 - q[0], q[1] - 210, H - 20 - q[1]);
    d = Math.min(d, edge * 1.4);
    if (d > bestD) { bestD = d; best = side; }
  }
  return best;
}
function wildLayers(b, u, o = {}) {
  const T = b.theme, poly = POLY.wildWilds, wk = walker(poly, false), S = cellS(wk, false);
  const P = S.map((s) => wk.at(s)), R = rng(21);
  let bg = `<rect width="${W}" height="${H}" fill="${T.bg}"/>`;
  bg += `<g filter="url(#${u}stamp)"><circle cx="1490" cy="96" r="58" fill="${INK.cream}"/><circle cx="1468" cy="80" r="11" fill="#e8d9b5"/><circle cx="1505" cy="118" r="8" fill="#e8d9b5"/><circle cx="1513" cy="76" r="6" fill="#e8d9b5"/></g>`;
  const tiles = [];
  const near = (x, y, r) => { for (const q of poly) if (Math.hypot(q[0] - x, q[1] - y) < r) return true; return false; };
  // special-square scenery, placed beside each special
  let spArt = '', beams = '';
  const reserved = [];
  for (const s of b.specials) {
    const p = P[s.i], side = sideFor(poly, p, s.i, wk), a = p.a;
    if (s.kind === 'trip') {
      const tx = p.x + p.nx * side * 96, ty = p.y + p.ny * side * 96 + 40; reserved.push([tx, ty]);
      spArt += oak(tx, ty, 0.62, '#2f7f6b', { eyes: true });
      const rx = p.x - tx, ry = p.y - ty + 16;
      const root = `M${f1(tx)} ${f1(ty)}Q${f1(tx + rx * 0.5 + p.nx * side * -10)} ${f1(ty + ry * 0.2 + 30)} ${f1(p.x + p.nx * side * -8)} ${f1(p.y + 12)}q${f1(-p.nx * side * 22)} ${-8} ${f1(-p.nx * side * 10)} -26`;
      tiles.push(() => `<path d="${root}" fill="none" stroke="${INK.ink}" stroke-width="20" stroke-linecap="round" transform="translate(3 3)"/><path d="${root}" fill="none" stroke="#a5653d" stroke-width="12" stroke-linecap="round"/><path d="${root}" fill="none" stroke="#d48a52" stroke-width="3" stroke-dasharray="10 14" stroke-linecap="round"/>`);
    } else if (s.n > 0) {
      for (const sd of [1, -1]) { const tx = p.x + p.nx * sd * 112, ty = p.y + p.ny * sd * 112 + 50; reserved.push([tx, ty]); spArt += oak(tx, ty, 0.55, '#3f9a5c', { lean: (p.nx * sd > 0 ? 1 : -1) * (o.lean ?? 22) }); }
      const top = Math.max(p.y - 175, 238);
      beams += `<polygon points="${f1(p.x - 16)},${f1(top)} ${f1(p.x + 16)},${f1(top)} ${f1(p.x + 58)},${f1(p.y + 34)} ${f1(p.x - 58)},${f1(p.y + 34)}" fill="#ffe66b" opacity=".4"/>
        <g transform="translate(${f1(p.x)} ${f1(top)})"><polygon points="${star(44, 26, 10)}" fill="#ffd23f"/><circle r="24" fill="#fff3a0"/></g>`;
    } else {
      const tx = p.x + p.nx * side * 112, ty = p.y + p.ny * side * 112 + 46; reserved.push([tx, ty]);
      spArt += oak(tx, ty, 0.8, '#9a4fd0', { face: true, arm: Math.sign(p.x - tx) || 1 });
    }
  }
  let forest = '';
  const greens = [['#2f7f6b', '#0b3b3a'], ['#3f9a5c', '#0f3f2b'], ['#5b4bb0', '#211a5a'], ['#24796f', '#0b3b3a']];
  for (let k = 0; k < 260 && forest.length < 60000; k++) {
    const x = 30 + R() * 1540, y = 250 + R() * 760, s = 0.42 + R() * 0.3;
    if (near(x, y - 20, 92) || (x < 1100 && y < 290) || (x > 1380 && y < 200) || reserved.some((q) => Math.hypot(q[0] - x, q[1] - y) < 120)) continue;
    const [c, uc] = greens[k % 4];
    forest += pine(x, y, s, c, uc);
    reserved.push([x, y]);
  }
  let flies = '';
  for (let k = 0; k < 120; k++) { const p = wk.at(R() * wk.L), side = R() < 0.5 ? 1 : -1, d = 52 + R() * 26, x = p.x + p.nx * side * d, y = p.y + p.ny * side * d;
    flies += `<circle cx="${f1(x)}" cy="${f1(y)}" r="10" fill="#f6ff7a" opacity=".22"/><circle cx="${f1(x)}" cy="${f1(y)}" r="3.4" fill="#f6ff7a"/>`; }
  for (let k = 0; k < 40; k++) { const x = R() * W, y = 220 + R() * 780; flies += `<circle cx="${f1(x)}" cy="${f1(y)}" r="2.6" fill="#f6ff7a" opacity=".8"/>`; }
  const track = `<path d="${pathD(poly)}" fill="none" stroke="${T.ink}" stroke-width="112" stroke-linecap="round" transform="translate(6 5)"/>
    <path d="${pathD(poly)}" fill="none" stroke="${T.track}" stroke-width="100" stroke-linecap="round"/>
    <path d="${pathD(poly)}" fill="none" stroke="#54449a" stroke-width="4" stroke-dasharray="3 22" stroke-linecap="round"/>`;
  let tl = '';
  for (let i = 0; i < CELLS; i++) {
    const p = P[i], s = special(b, i), sq = '<rect x="-34" y="-34" width="68" height="68" rx="16"/>';
    let fill = i % 2 ? INK.mint : INK.lilac, label = '';
    if (MARKS.includes(i)) { fill = INK.cream; label = stext(i, 0, 12, 32, INK.ink, { under: null, rot: -upright(p.a) + upright(p.a) }); }
    if (s?.kind === 'trip') fill = INK.orange;
    if (s?.kind === 'move') { fill = s.n > 0 ? '#ffd23f' : INK.red; label = stext((s.n > 0 ? '+' : '') + s.n, 0, 11, 28, s.n > 0 ? INK.ink : INK.white, { under: s.n > 0 ? null : INK.ink }); }
    if (i === 0) { fill = INK.yellow; label = stext('START', 0, 6, 13, INK.ink, { under: null }); }
    if (i === FIN) fill = `url(#${u}chk)`;
    const chev = s?.kind === 'move' ? `<g transform="rotate(${f1(p.a)})">${[1, 2].slice(0, Math.abs(s.n)).map((k) => `<path d="M${s.n > 0 ? 40 + k * 14 : -40 - k * 14} -14l${s.n > 0 ? 12 : -12} 14l${s.n > 0 ? -12 : 12} 14" fill="none" stroke="${s.n > 0 ? '#ffd23f' : INK.red}" stroke-width="7" stroke-linecap="round"/>`).join('')}</g>` : '';
    tl += at([f1(p.x), f1(p.y)], `<g transform="rotate(${f1(p.a)})">${prn(sq, fill, { under: T.ink, kw: 4 })}</g>${label}${chev}`);
  }
  const fin = P[FIN], flag = `<g transform="translate(${f1(fin.x + 34)} ${f1(fin.y - 20)})">${prn('<rect x="-4" y="-80" width="8" height="84" rx="3"/>', INK.cream, { kw: 4 })}${prn('<path d="M4 -78h54l-9 18l9 18h-54z"/>', `url(#${u}chk)`, { kw: 4 })}</g>`;
  return `${bg}<g filter="url(#${u}stamp)">${forest}${track}</g>${flies.replace(/<circle([^>]*)r="10"/g, '<circle$1r="10" filter="url(#' + u + 'glow)"')}
    <g filter="url(#${u}stamp)">${beams}${spArt}${tl}${tiles.map((f) => f()).join('')}${flag}</g>`;
}

// ---------- Whirly World ----------
const PAIR = [{ c: INK.pink, glyph: '<polygon points="' + star(11, 5, 5) + '"/>' }, { c: INK.cyan, glyph: '<circle r="8"/>' }, { c: INK.lime, glyph: '<polygon points="0,-10 10,8 -10,8"/>' }];
function portal(x, y, pair, spin = 0, big = 1) {
  const c = PAIR[pair].c, arms = [0, 120, 240].map((r) => `<path d="M0 0C14 -6 26 -2 30 12" transform="rotate(${r + spin})" fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`).join('');
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${big})">
    <circle r="50" fill="${INK.ink}" transform="translate(5 4)"/><circle r="47" fill="#120a33"/>
    ${[44, 32, 20].map((r, k) => `<circle r="${r}" fill="none" stroke="${k % 2 ? INK.white : c}" stroke-width="${k ? 6 : 8}" transform="translate(${k * 1.5} ${-k})"/>`).join('')}
    ${arms}<circle r="6" fill="${INK.white}"/>
    <g transform="translate(34 -36)"><circle r="16" fill="${INK.white}" stroke="${INK.ink}" stroke-width="4"/><g fill="${c}" stroke="${INK.ink}" stroke-width="2.5">${PAIR[pair].glyph}</g></g></g>`;
}
function whirlyLayers(b, u, o = {}) {
  const T = b.theme, poly = POLY.whirlyWorld, R = rng(8);
  let bg = `<rect width="${W}" height="${H}" fill="${T.bg}"/>`;
  for (let k = 0; k < 9; k++) { const x = 80 + R() * 1440, y = 120 + R() * 860;
    bg += `<path d="${pathD(Array.from({ length: 60 }, (_, j) => { const t = j / 59 * 4 * Math.PI, r = 4 + j * 1.1; return [x + r * Math.cos(t), y + r * Math.sin(t)]; }))}" fill="none" stroke="${T.bg2}" stroke-width="10" stroke-linecap="round"/>`; }
  let sky = '';
  for (let k = 0; k < 46; k++) { const x = R() * W, y = 200 + R() * 800, s = 6 + R() * 10, c = [INK.yellow, INK.pink, INK.cyan, INK.white][k % 4];
    sky += `<polygon transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(R() * 45)})" points="${star(s, s * 0.32, 4)}" fill="${c}"/>`; }
  sky += `<g transform="translate(1460 140)">${prn('<circle r="46"/>', INK.pink, { under: INK.ink })}<ellipse rx="84" ry="18" fill="none" stroke="${INK.yellow}" stroke-width="9" transform="rotate(-18)"/></g>`;
  sky += `<g transform="translate(150 930)">${prn('<circle r="34"/>', INK.cyan, { under: INK.ink })}<circle cx="-10" cy="-8" r="7" fill="${INK.white}" opacity=".6"/></g>`;
  const track = `<path d="${pathD(poly)}" fill="none" stroke="${T.ink}" stroke-width="112" stroke-linecap="round" transform="translate(6 5)"/>
    <path d="${pathD(poly)}" fill="none" stroke="${T.track}" stroke-width="100" stroke-linecap="round"/>
    <path d="${pathD(poly)}" fill="none" stroke="#ffc35a" stroke-width="10" stroke-dasharray="26 18" stroke-linecap="round"/>`;
  let links = '';
  for (const s of b.specials) if (s.i < s.to) {
    const a = b.path[s.i], c = b.path[s.to], mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2, dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy) || 1, bend = 0.28 * L;
    links += `<path d="M${a[0]} ${a[1]}Q${f1(mx - dy / L * bend)} ${f1(my + dx / L * bend)} ${c[0]} ${c[1]}" fill="none" stroke="${PAIR[s.pair].c}" stroke-width="6" stroke-dasharray="4 16" stroke-linecap="round" opacity=".9"/>`;
  }
  let tl = '';
  for (let i = 0; i < CELLS; i++) {
    const p = b.path[i], s = special(b, i), sq = '<rect x="-35" y="-35" width="70" height="70" rx="12"/>';
    if (s) { tl += at(p, `<circle r="50" fill="${INK.ink}" transform="translate(5 4)"/><circle r="47" fill="#120a33"/>`); continue; }
    let fill = i % 2 ? INK.cream : '#d9c8ff', label = '';
    if (MARKS.includes(i)) { fill = INK.yellow; label = stext(i, 0, 12, 32, INK.ink, { under: null }); }
    if (i === 0) { fill = INK.lime; label = stext('START', 0, 6, 13, INK.ink, { under: null }); }
    if (i === FIN) { tl += at(p, prn('<circle r="62"/>', `url(#${u}chk)`, { under: T.ink, kw: 6 }) + `<g transform="translate(-6 -40)">${prn('<rect x="-4" y="-70" width="8" height="74" rx="3"/>', INK.cream, { kw: 4 })}${prn('<path d="M4 -68h50l-9 17l9 17h-50z"/>', INK.red, { kw: 4 })}</g>`); continue; }
    tl += at(p, `<g transform="rotate(${p[2]})">${prn(sq, fill, { under: T.ink, kw: 4 })}</g>${label}`);
  }
  return `${bg}<g filter="url(#${u}stamp)">${sky}${track}${links}${tl}</g>${o.extra ?? ''}`;
}

// ---------- Twisty Twirl ----------
const DOT = [INK.red, INK.blue, INK.yellow, INK.green];
// A +1 bonus star, inked in its board's own title colours (Twisty Twirl's goes white so it reads on every dot colour).
const STAR_INK = { wildWilds: ['#e9ff6a', INK.purple], whirlyWorld: [INK.cyan, INK.pink], twistyTwirl: [INK.white, INK.blue] };
function bonusStar(id, x, y) {
  const [fill, under] = STAR_INK[id] ?? [INK.yellow, INK.ink];
  return `<g transform="translate(${f1(x)} ${f1(y)})"><g class="twinkle">${prn(`<polygon points="${star(40, 18, 5)}"/>`, fill, { under, kw: 5 })}</g>${stext('+1', 0, 9, 20, INK.ink, { under: null })}</g>`;
}
function twistCard(x, y, rot = -8, s = 1) {
  return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot}) scale(${s})">${prn('<rect x="-38" y="-52" width="76" height="104" rx="10"/>', INK.purple, { under: INK.ink, kw: 5 })}
    <path d="M0 -4m-26 0a26 26 0 1 1 52 0a20 20 0 1 1 -40 0a14 14 0 1 1 28 0a8 8 0 1 1 -16 0" fill="none" stroke="${INK.yellow}" stroke-width="5" stroke-linecap="round"/>
    ${stext('TWIST', 0, 40, 15, INK.white, { under: INK.ink })}</g>`;
}
function twistyLayers(b, u, o = {}) {
  const T = b.theme, poly = POLY.twistyTwirl;
  let bg = `<rect width="${W}" height="${H}" fill="${T.bg}"/>`;
  for (let c = 0; c < 9; c++) for (let r = 0; r < 5; r++) bg += `<circle cx="${110 + c * 172}" cy="${130 + r * 200}" r="62" fill="${DOT[c % 4]}" opacity=".12"/>`;
  const chunks = [], per = Math.ceil(poly.length / 6);
  for (let k = 0; k < poly.length - 1; k += per) chunks.push(poly.slice(k, Math.min(poly.length, k + per + 1)));
  const ribbon = chunks.map((c) => `<path d="${pathD(c)}" fill="none" stroke="${INK.ink}" stroke-width="40" stroke-linecap="round" transform="translate(4 4)"/><path d="${pathD(c)}" fill="none" stroke="${T.track}" stroke-width="30" stroke-linecap="round"/><path d="${pathD(c)}" fill="none" stroke="${INK.white}" stroke-width="4" stroke-dasharray="2 14" stroke-linecap="round"/>`).join('');
  let dots = '';
  for (let i = 0; i < CELLS; i++) {
    const p = b.path[i];
    if (i === 15) { dots += at(p, `<g transform="rotate(10)">${prn('<rect x="-56" y="-56" width="112" height="112" rx="10"/>', INK.cream, { under: INK.ink, kw: 5 })}</g>` + (o.noCard ? '' : twistCard(4, -4)) + `<g transform="translate(-44 42)">${prn('<circle r="22"/>', INK.white, { kw: 4 })}${stext('15', 0, 8, 20, INK.ink, { under: null })}</g>`); continue; }
    if (i === 0) {
      dots += at(p, [0, 1, 2, 3].map((q) => `<path d="M0 0L${f1(60 * Math.cos(q * Math.PI / 2))} ${f1(60 * Math.sin(q * Math.PI / 2))}A60 60 0 0 1 ${f1(60 * Math.cos((q + 1) * Math.PI / 2))} ${f1(60 * Math.sin((q + 1) * Math.PI / 2))}Z" fill="${DOT[q]}"/>`).join('')
        + `<circle r="62" fill="none" stroke="${INK.ink}" stroke-width="6" transform="translate(-2 2)"/><g transform="rotate(-35)">${prn('<path d="M0 -50l9 40h-18z"/><circle r="10"/>', INK.white, { kw: 4 })}</g>` + stext('START', 0, 90, 22, INK.ink, { under: INK.yellow }));
      continue;
    }
    if (i === FIN) { dots += at(p, prn('<circle r="52"/>', `url(#${u}chk)`, { under: INK.ink, kw: 6 }) + `<g transform="translate(30 -30)">${prn('<rect x="-4" y="-70" width="8" height="74" rx="3"/>', INK.cream, { kw: 4 })}${prn('<path d="M4 -68h50l-9 17l9 17h-50z"/>', INK.red, { kw: 4 })}</g>`); continue; }
    const c = DOT[i % 4];
    dots += at(p, prn('<circle r="40"/>', c, { under: INK.ink, kw: 5, kx: -3, ky: 3 }) + (MARKS.includes(i) ? `<circle r="28" fill="none" stroke="${INK.white}" stroke-width="5"/>` + stext(i, 0, 12, 30, INK.white, { under: INK.ink }) : `<circle cx="-12" cy="-14" r="8" fill="${INK.white}" opacity=".45"/>`));
  }
  return `${bg}<g filter="url(#${u}stamp)">${ribbon}${dots}</g>${o.extra ?? ''}`;
}

const LAYERS = { mildMile: mildLayers, wildWilds: wildLayers, whirlyWorld: whirlyLayers, twistyTwirl: twistyLayers };

// Static layers for one board. `specials` is the race's layout from the server.
function svg(id, specials) {
  const b = { ...BOARDS[id], specials: specials || [] }, u = id;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs>${defs(u)}</defs>${LAYERS[id](b, u, { noCard: true })}${chrome(b, u)}</svg>`;
}
root.MABoard = { W, H, FIN, MARKS, INK, BOARDS, PAIR, DOT, svg, portal, twistCard, bonusStar, burst, star, prn, stext, path: (id) => BOARDS[id].path };
})(typeof window !== 'undefined' ? window : globalThis);

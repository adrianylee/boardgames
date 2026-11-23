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

// The six themed maps. Serpentine street, wobbly loop round a mud pond, canyon switchbacks, a dune snake,
// a castle square-spiral, and a horseshoe magnet run down the outside and back up the inside.
function serpPoly({ x0, x1, ys }) {
  const p = [];
  ys.forEach((y, k) => {
    const dir = k % 2 ? -1 : 1, a = dir > 0 ? x0 : x1, b = dir > 0 ? x1 : x0;
    for (let t = 0; t <= 1; t += 0.01) p.push([a + (b - a) * t, y]);
    if (k < ys.length - 1) { const cy = (y + ys[k + 1]) / 2, rr = (ys[k + 1] - y) / 2; for (let j = 1; j < 60; j++) { const f = -Math.PI / 2 + Math.PI * j / 60; p.push([b + dir * rr * Math.cos(f), cy + rr * Math.sin(f)]); } }
  });
  return p;
}
function blobPoly({ cx, cy, rx, ry }) {
  return Array.from({ length: 720 }, (_, k) => { const th = Math.PI / 2 + 2 * Math.PI * k / 720, w = 1 + 0.06 * Math.sin(3 * th) + 0.04 * Math.cos(5 * th + 1); return [cx + rx * w * Math.cos(th), cy + ry * w * Math.sin(th)]; });
}
function snakePoly({ x0, x1, cy, a, n }) {
  return Array.from({ length: 601 }, (_, k) => { const t = k / 600; return [x0 + (x1 - x0) * t, cy + a * Math.sin(Math.PI * 2 * n * t + Math.PI)]; });
}
function shoePoly() {
  const p = [], arm = (x, y0, y1) => { const s = y1 > y0 ? 4 : -4; for (let y = y0; s > 0 ? y < y1 : y > y1; y += s) p.push([x, y]); };
  const bend = (rx, ry, flip) => { for (let k = 0; k <= 300; k++) { const th = flip ? Math.PI * k / 300 : Math.PI - Math.PI * k / 300; p.push([800 + rx * Math.cos(th), 520 + ry * Math.sin(th)]); } };
  arm(200, 300, 520); bend(600, 420, false); arm(1400, 520, 300);
  for (let k = 1; k < 60; k++) { const f = Math.PI * k / 60; p.push([1320 + 80 * Math.cos(f), 300 - 80 * Math.sin(f)]); }
  arm(1240, 300, 520); bend(440, 260, true); arm(360, 520, 300);
  return p;
}
const MUD = { cx: 800, cy: 600, rx: 610, ry: 315 };
const CANYON_ROUTE = [[150,300],[650,285],[1200,300],[1390,410],[1230,540],[800,580],[360,620],[220,750],[380,870],[900,890],[1420,870]];
const GAUNT_ROUTE = [[220,880],[800,890],[1370,870],[1390,600],[1360,350],[800,340],[400,360],[390,630],[1000,640]];
const SNAKE = { x0: 130, x1: 1470, cy: 600, a: 250, n: 2.5 };
const STREET = { x0: 360, x1: 1240, ys: [340, 600, 860] };

// ---------- board data ----------
// `palette` is the board's five square colours; a race's `tint` (from the server) picks one per square.
const BOARDS = {
  mildMile: { name: 'Mild Mile', theme: { bg: '#2fae55', bg2: '#3cc163', ink: INK.ink, title: INK.cream, titleUnder: INK.red, track: '#e0572f', sub: 'THE STANDARD BOARD · ONE LAP OF THE TRACK · NO OBSTACLES' },
    palette: [INK.blue, INK.cyan, INK.white, INK.lime, INK.pink], start: INK.yellow, path: cells(ovalPoly(MILD), true, MILD.s0), specials: [] },
  wildWilds: { name: 'Wild Wilds', theme: { bg: '#1e1b52', bg2: '#16133e', ink: '#0e0b26', title: '#e9ff6a', titleUnder: INK.purple, track: '#3c2f78', sub: 'ROOTS TRIP · SUNBEAMS +1 +2 · LIVING TREES -2 -3 · RESHUFFLED EVERY RACE' },
    palette: [INK.mint, INK.lilac, INK.cream, '#ff9ad0', INK.cyan], start: INK.yellow, path: cells(catmull(WILD_ROUTE), false), specials: [] },
  whirlyWorld: { name: 'Whirly World', theme: { bg: '#2b1670', bg2: '#3a1f8f', ink: '#120a33', title: INK.cyan, titleUnder: INK.pink, track: '#ff9a1f', sub: '3 PORTAL PAIRS · LAND ON ONE, POP OUT THE OTHER · RESHUFFLED EVERY RACE' },
    palette: [INK.cream, '#d9c8ff', INK.yellow, INK.cyan, '#ff9ad0'], start: INK.lime, path: cells(spiralPoly(SPIRAL), false), specials: [] },
  twistyTwirl: { name: 'Twisty Twirl', theme: { bg: '#fff3df', bg2: '#f6e6c8', ink: INK.ink, title: INK.blue, titleUnder: INK.yellow, track: INK.pink, sub: 'TWISTER DOTS · THE TWIST CARD WAITS AT 15 · FIRST RACER THROUGH FLIPS IT' },
    palette: [INK.red, INK.blue, INK.yellow, INK.green], path: cells(trochPoly(TROCH), false), specials: [{ i: 15, kind: 'twist' }] },
  bouncyBoulevard: { name: 'Bouncy Boulevard', theme: { bg: '#4ab8f0', bg2: '#5cc4f6', ink: INK.ink, title: '#ffe14a', titleUnder: INK.pink, track: '#3b3355', sub: 'END A TURN, LEAVE A TRAMPOLINE · LAND ON ONE TO BOUNCE · MYSTERY TRAMPOLINE AT 15' },
    palette: [INK.pink, INK.yellow, INK.cyan, INK.lime, INK.orange], path: cells(serpPoly(STREET), false), specials: [] },
  muddyMadness: { name: 'Muddy Madness', theme: { bg: '#6cc04a', bg2: '#79cc55', ink: INK.ink, title: INK.cream, titleUnder: '#7a4a22', track: '#c98a4b', sub: '2 MUD HOLES STOP YOU DEAD · ROLL TO SQUELCH OUT · 2 STARS' },
    palette: [INK.yellow, INK.orange, INK.pink, INK.cyan, INK.white], path: cells(blobPoly(MUD), true, 0), specials: [] },
  crumblingCanyon: { name: 'Crumbling Canyon', theme: { bg: '#e8743b', bg2: '#d4612e', ink: '#2a120a', title: INK.cream, titleUnder: '#8b2f1c', track: '#9a6a48', sub: '5 CRACKED LEDGES CRUMBLE ONCE CROSSED · END ON A HOLE, BACK TO START · 2 STARS' },
    palette: [INK.yellow, INK.cyan, INK.lime, INK.pink, INK.white], path: cells(catmull(CANYON_ROUTE), false), specials: [] },
  diceyDunes: { name: 'Dicey Dunes', theme: { bg: '#ffd27a', bg2: '#f6c160', ink: INK.ink, title: INK.red, titleUnder: INK.purple, track: '#b97a35', sub: 'START ON AN OASIS: ROLL DOUBLE, KEEP THE BEST · ON A DUNE: KEEP THE WORST · 2 STARS' },
    palette: [INK.blue, INK.green, INK.pink, INK.purple, INK.white], path: cells(snakePoly(SNAKE), false), specials: [] },
  griefingGauntlet: { name: 'Griefing Gauntlet', theme: { bg: '#2a1f3d', bg2: '#33264a', ink: '#0d0816', title: INK.lime, titleUnder: INK.pink, track: '#6b5a8f', sub: '10 GULCHES · START ON ONE, ROLL, AND SHOVE ANY RACER BACK · 1 STAR' },
    palette: [INK.pink, INK.yellow, INK.cyan, INK.lime, INK.orange], path: cells(catmull(GAUNT_ROUTE), false), specials: [] },
  magneticMeadows: { name: 'Magnetic Meadows', theme: { bg: '#c9efb0', bg2: '#b5e39a', ink: INK.ink, title: INK.purple, titleUnder: INK.pink, track: '#ec3b2f', sub: 'END OF EVERY ROUND: EVERY RACER IS PULLED 1 SPACE TOWARD ITS NEAREST RIVAL' },
    palette: ['#ff9ec8', '#ffe07a', '#8fe3ff', '#c7b8ff', INK.white], path: cells(shoePoly(), false), specials: [] },
};
const POLY = { mildMile: ovalPoly(MILD), wildWilds: catmull(WILD_ROUTE), whirlyWorld: spiralPoly(SPIRAL), twistyTwirl: trochPoly(TROCH),
  bouncyBoulevard: serpPoly(STREET), muddyMadness: blobPoly(MUD), crumblingCanyon: catmull(CANYON_ROUTE), diceyDunes: snakePoly(SNAKE), griefingGauntlet: catmull(GAUNT_ROUTE), magneticMeadows: shoePoly() };
const special = (b, i) => b.specials.find((s) => s.i === i);
// ---------- square colours, numbers and the two ends ----------
// A square shows its number only on every 5th square, and only when nothing else (special, star) sits on it.
const busy = (b, i) => b.specials.some((s) => s.i === i || s.to === i) || b.stars.includes(i);
const showNum = (b, i) => MARKS.includes(i) && !busy(b, i);
// Start and Finish carry no colour (tint -1), so Start keeps the board's own start colour.
const tileFill = (b, i) => (b.tint[i] >= 0 ? b.palette[b.tint[i] % b.palette.length] : b.start ?? INK.white);
// Ink for a number printed on a square: dark on light colours, white with an ink shadow on dark ones.
function numInk(hex) {
  const n = parseInt(hex.slice(1), 16), l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l > 0.55 ? { fill: INK.ink, under: null } : { fill: INK.white, under: INK.ink };
}
// After Scammer's shout the goal is square 0, so the START and FINISH art trade places.
const ends = (b) => (b.goal === 0 ? { s: FIN, f: 0 } : { s: 0, f: FIN });
// Twisty Twirl's squares are its dots (red, blue, yellow, green in turn); the twist square has none.
function fallbackTint(id) {
  if (id === 'twistyTwirl') return Array.from({ length: CELLS }, (_, i) => (i === 0 || i === FIN || i === 15 ? -1 : i % 4));
  const R = rng([...id].reduce((h, c) => h * 31 + c.charCodeAt(0), 7));
  return Array.from({ length: CELLS }, (_, i) => (i === 0 || i === FIN ? -1 : Math.floor(R() * 5)));
}
// The title and blurb print top-left and nothing may sit under them. The title leans -1.5 degrees, so its
// box is cut into 200px slices that each drop as the line climbs. Widths are measured Rubik Mono One / Nunito 900.
function titleRects(b) {
  const tw = b.name.length * 81.6, sw = b.theme.sub.length * 15.2, out = [[40, 150, 74 + sw, 206]];
  for (let x = 30; x < 54 + tw + 24; x += 200) out.push([x, 0, Math.min(x + 200, 54 + tw + 24), 184 - (x - 54) * 0.026]);
  return out;
}
const hitsTitle = (b, x, y, r) => titleRects(b).some(([x0, y0, x1, y1]) => x + r > x0 && x - r < x1 && y + r > y0 && y - r < y1);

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
  return `<g class="chrome" filter="url(#${u}stamp)">${stext(b.name.toUpperCase(), 54, 132, 96, T.title, { anchor: 'start', under: T.titleUnder, ux: 8, uy: 7, rot: -1.5 })}
    ${stext(sub, 60, 184, 22, T.title, { anchor: 'start', font: 'Nunito', weight: 900, under: null, ls: 1.5 })}</g>`;
}
function paperGrain(u, color, op) { return `<rect width="${W}" height="${H}" class="bgl" fill="${color}" filter="url(#${u}paper)" opacity="${op}"/>`; }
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
  bg = `<g class="bgl">${bg}</g>`;
  // Each square's colour pennant stands just outside the track; the infield stars keep clear of them.
  const flagXY = Array.from({ length: CELLS }, (_, k) => { const c = wk.at(MILD.s0 + (k + 0.5) * step); return [c.x + c.nx * (half + 26), c.y + c.ny * (half + 26) + 14]; });
  const R = rng(3);
  let deco = '';
  for (let k = 0; k < 26; k++) { const x = 40 + R() * 1520, y = 220 + R() * 760, dx = Math.max(Math.abs(x - 800) - 360, 0), dy = y - 600, d = Math.hypot(dx, dy);
    if (d > 250 - 90 && d < 250 + 110) continue; if (d < 120 && Math.abs(x - 800) < 250) continue;
    // The spin is drawn before the new skips so every star the original board had keeps its place and turn.
    const c = [INK.yellow, INK.white, INK.pink][k % 3], spin = R() * 70;
    if (hitsTitle(b, x, y, 16) || flagXY.some(([fx, fy]) => Math.abs(x - fx - 10) < 34 && Math.abs(y - fy + 17) < 34)) continue;
    deco += at([f1(x), f1(y)], prn(`<polygon points="${star(13, 6, 5)}"/>`, c, { kw: 3, kx: -1.5, ky: 1.5 }) + `<circle r="4" fill="${INK.orange}"/>`, spin); }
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
  // The track prints exactly as the original board: bare lanes, blue 5s, a yellow Start, a checkered Finish.
  // A square's colour is a small pennant planted outside the track beside it.
  let tiles = '', pennants = '';
  const E = ends(b);
  for (let k = 0; k < CELLS; k++) {
    const a = wk.at(MILD.s0 + k * step), p = b.path[k];
    tiles += `<path d="M${f1(a.x - a.nx * half)} ${f1(a.y - a.ny * half)}L${f1(a.x + a.nx * half)} ${f1(a.y + a.ny * half)}" stroke="${INK.white}" stroke-width="7"/>`;
    if (k === E.f) tiles += prn(cellPoly(k), `url(#${u}chk)`, { kw: 4 });
    else if (k === E.s) tiles += prn(cellPoly(k), INK.yellow, { kw: 4 }) + stext('START', p[0], p[1] + 8, 19, INK.ink, { under: null, rot: upright(p[2] - 90) });
    else if (MARKS.includes(k)) tiles += prn(cellPoly(k), INK.blue, { kw: 4 }) + stext(k, p[0], p[1] + 15, 40, INK.white, { rot: upright(p[2]) });
    if (b.tint[k] >= 0) {
      const [x, y] = flagXY[k];
      pennants += `<g class="pennant" data-i="${k}" transform="translate(${f1(x)} ${f1(y)})">${prn('<rect x="-2.5" y="-34" width="5" height="34" rx="2"/>', INK.white, { kw: 3, kx: -1, ky: 1 })}${prn('<path d="M2 -33h22l-6 8l6 8h-22z"/>', tileFill(b, k), { kw: 3, kx: -1, ky: 1 })}</g>`;
    }
  }
  tiles += pennants;
  const fin = b.path[E.f];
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
// The side of the track with the most room for art beside a special square, never the side under the title.
function sideFor(poly, p, b) {
  let best = 1, bestD = -1;
  for (const side of [1, -1]) {
    const q = [p.x + p.nx * side * 110, p.y + p.ny * side * 110];
    let d = 1e9; for (const r of poly) d = Math.min(d, Math.hypot(r[0] - q[0], r[1] - q[1]));
    const edge = Math.min(q[0] - 30, W - 30 - q[0], q[1] - 210, H - 20 - q[1]);
    d = Math.min(d, edge * 1.4);
    if (hitsTitle(b, q[0], q[1] - 40, 80)) d = -1;
    if (d > bestD) { bestD = d; best = side; }
  }
  return best;
}
function wildLayers(b, u, o = {}) {
  const T = b.theme, poly = POLY.wildWilds, wk = walker(poly, false), S = cellS(wk, false);
  const P = S.map((s) => wk.at(s)), R = rng(21);
  let bg = `<g class="bgl"><rect width="${W}" height="${H}" fill="${T.bg}"/></g>`;
  bg += `<g filter="url(#${u}stamp)"><circle cx="1490" cy="96" r="58" fill="${INK.cream}"/><circle cx="1468" cy="80" r="11" fill="#e8d9b5"/><circle cx="1505" cy="118" r="8" fill="#e8d9b5"/><circle cx="1513" cy="76" r="6" fill="#e8d9b5"/></g>`;
  const tiles = [];
  const near = (x, y, r) => { for (const q of poly) if (Math.hypot(q[0] - x, q[1] - y) < r) return true; return false; };
  // special-square scenery, placed beside each special
  let spArt = '', beams = '';
  const reserved = [];
  for (const s of b.specials) {
    const p = P[s.i], side = sideFor(poly, p, b), a = p.a;
    if (s.kind === 'trip') {
      const tx = p.x + p.nx * side * 96, ty = p.y + p.ny * side * 96 + 40; reserved.push([tx, ty]);
      spArt += oak(tx, ty, 0.62, '#2f7f6b', { eyes: true });
      const rx = p.x - tx, ry = p.y - ty + 16;
      const root = `M${f1(tx)} ${f1(ty)}Q${f1(tx + rx * 0.5 + p.nx * side * -10)} ${f1(ty + ry * 0.2 + 30)} ${f1(p.x + p.nx * side * -8)} ${f1(p.y + 12)}q${f1(-p.nx * side * 22)} ${-8} ${f1(-p.nx * side * 10)} -26`;
      tiles.push(() => `<path d="${root}" fill="none" stroke="${INK.ink}" stroke-width="20" stroke-linecap="round" transform="translate(3 3)"/><path d="${root}" fill="none" stroke="#a5653d" stroke-width="12" stroke-linecap="round"/><path d="${root}" fill="none" stroke="#d48a52" stroke-width="3" stroke-dasharray="10 14" stroke-linecap="round"/>`);
    } else if (s.n > 0) {
      for (const sd of [1, -1]) { const tx = p.x + p.nx * sd * 112, ty = p.y + p.ny * sd * 112 + 50; if (hitsTitle(b, tx, ty - 60, 60)) continue; reserved.push([tx, ty]); spArt += oak(tx, ty, 0.55, '#3f9a5c', { lean: (p.nx * sd > 0 ? 1 : -1) * (o.lean ?? 22) }); }
      const top = Math.max(p.y - 175, 256);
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
    if (near(x, y - 20, 92) || hitsTitle(b, x, y - 45, 52) || (x > 1380 && y < 200) || reserved.some((q) => Math.hypot(q[0] - x, q[1] - y) < 120)) continue;
    const [c, uc] = greens[k % 4];
    forest += pine(x, y, s, c, uc);
    reserved.push([x, y]);
  }
  let flies = '';
  for (let k = 0; k < 120; k++) { const p = wk.at(R() * wk.L), side = R() < 0.5 ? 1 : -1, d = 52 + R() * 26, x = p.x + p.nx * side * d, y = p.y + p.ny * side * d;
    flies += `<circle cx="${f1(x)}" cy="${f1(y)}" r="10" fill="#f6ff7a" opacity=".22"/><circle cx="${f1(x)}" cy="${f1(y)}" r="3.4" fill="#f6ff7a"/>`; }
  for (let k = 0; k < 40; k++) { const x = R() * W, y = 220 + R() * 780; if (hitsTitle(b, x, y, 12)) continue; flies += `<circle cx="${f1(x)}" cy="${f1(y)}" r="2.6" fill="#f6ff7a" opacity=".8"/>`; }
  const track = `<path d="${pathD(poly)}" fill="none" stroke="${T.ink}" stroke-width="112" stroke-linecap="round" transform="translate(6 5)"/>
    <path d="${pathD(poly)}" fill="none" stroke="${T.track}" stroke-width="100" stroke-linecap="round"/>
    <path d="${pathD(poly)}" fill="none" stroke="#54449a" stroke-width="4" stroke-dasharray="3 22" stroke-linecap="round"/>`;
  let tl = '';
  const E = ends(b);
  for (let i = 0; i < CELLS; i++) {
    const p = P[i], s = special(b, i), sq = '<rect x="-34" y="-34" width="68" height="68" rx="16"/>', fill = i === E.f ? `url(#${u}chk)` : tileFill(b, i), ink = numInk(tileFill(b, i));
    let label = '';
    if (i === E.s) label = stext('START', 0, 6, 13, ink.fill, { under: ink.under });
    else if (s?.kind === 'trip') label = prn('<rect x="-17" y="-17" width="34" height="34" rx="9"/>', INK.orange, { kw: 3, kx: -1.5, ky: 1.5 });
    else if (s?.kind === 'move') label = prn('<circle r="24"/>', s.n > 0 ? '#ffd23f' : INK.red, { kw: 3, kx: -1.5, ky: 1.5 }) + stext((s.n > 0 ? '+' : '') + s.n, 0, 9, 22, s.n > 0 ? INK.ink : INK.white, { under: s.n > 0 ? null : INK.ink });
    else if (showNum(b, i)) label = stext(i, 0, 12, 32, ink.fill, { under: ink.under });
    // Chevrons point the way the square sends you, which reverses once the goal is square 0.
    const way = s?.kind === 'move' ? (b.goal === 0 ? -s.n : s.n) : 0;
    const chev = way ? `<g transform="rotate(${f1(p.a)})">${[1, 2].slice(0, Math.abs(s.n)).map((k) => `<path d="M${way > 0 ? 40 + k * 14 : -40 - k * 14} -14l${way > 0 ? 12 : -12} 14l${way > 0 ? -12 : 12} 14" fill="none" stroke="${s.n > 0 ? '#ffd23f' : INK.red}" stroke-width="7" stroke-linecap="round"/>`).join('')}</g>` : '';
    tl += at([f1(p.x), f1(p.y)], `<g transform="rotate(${f1(p.a)})">${prn(sq, fill, { under: T.ink, kw: 4 })}</g>${label}${chev}`);
  }
  const fin = P[E.f], flag = `<g transform="translate(${f1(fin.x + 34)} ${f1(fin.y - 20)})">${prn('<rect x="-4" y="-80" width="8" height="84" rx="3"/>', INK.cream, { kw: 4 })}${prn('<path d="M4 -78h54l-9 18l9 18h-54z"/>', `url(#${u}chk)`, { kw: 4 })}</g>`;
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
  let bg = `<g class="bgl"><rect width="${W}" height="${H}" fill="${T.bg}"/></g>`;
  for (let k = 0; k < 9; k++) { const x = 80 + R() * 1440, y = 120 + R() * 860;
    if (hitsTitle(b, x, y, 76)) continue;
    bg += `<path d="${pathD(Array.from({ length: 60 }, (_, j) => { const t = j / 59 * 4 * Math.PI, r = 4 + j * 1.1; return [x + r * Math.cos(t), y + r * Math.sin(t)]; }))}" fill="none" stroke="${T.bg2}" stroke-width="10" stroke-linecap="round"/>`; }
  let sky = '';
  for (let k = 0; k < 46; k++) { const x = R() * W, y = 200 + R() * 800, s = 6 + R() * 10, c = [INK.yellow, INK.pink, INK.cyan, INK.white][k % 4], spin = R() * 45;
    if (hitsTitle(b, x, y, s + 4)) continue;
    sky += `<polygon transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(spin)})" points="${star(s, s * 0.32, 4)}" fill="${c}"/>`; }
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
  const E = ends(b);
  for (let i = 0; i < CELLS; i++) {
    const p = b.path[i], s = special(b, i), sq = '<rect x="-35" y="-35" width="70" height="70" rx="12"/>';
    if (s) { tl += at(p, `<circle r="50" fill="${INK.ink}" transform="translate(5 4)"/><circle r="47" fill="#120a33"/>`); continue; }
    const fill = tileFill(b, i), ink = numInk(fill);
    let label = '';
    if (i === E.s) label = stext('START', 0, 6, 13, ink.fill, { under: ink.under });
    else if (showNum(b, i)) label = stext(i, 0, 12, 32, ink.fill, { under: ink.under });
    if (i === E.f) { tl += at(p, prn('<circle r="62"/>', `url(#${u}chk)`, { under: T.ink, kw: 6 }) + `<g transform="translate(-6 -40)">${prn('<rect x="-4" y="-70" width="8" height="74" rx="3"/>', INK.cream, { kw: 4 })}${prn('<path d="M4 -68h50l-9 17l9 17h-50z"/>', INK.red, { kw: 4 })}</g>`); continue; }
    tl += at(p, `<g transform="rotate(${p[2]})">${prn(sq, fill, { under: T.ink, kw: 4 })}</g>${label}`);
  }
  return `${bg}<g filter="url(#${u}stamp)">${sky}${track}${links}${tl}</g>${o.extra ?? ''}`;
}

// ---------- Twisty Twirl ----------
const DOT = [INK.red, INK.blue, INK.yellow, INK.green];
// A +1 bonus star, inked in its board's own title colours (Twisty Twirl's goes white so it reads on every dot colour).
const STAR_INK = { wildWilds: ['#e9ff6a', INK.purple], whirlyWorld: [INK.cyan, INK.pink], twistyTwirl: [INK.white, INK.blue], bouncyBoulevard: [INK.yellow, INK.pink],
  muddyMadness: [INK.yellow, '#7a4a22'], crumblingCanyon: [INK.yellow, '#8b2f1c'], diceyDunes: [INK.white, INK.red], griefingGauntlet: [INK.lime, INK.pink], magneticMeadows: [INK.yellow, INK.purple] };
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
  let bg = `<g class="bgl"><rect width="${W}" height="${H}" fill="${T.bg}"/></g>`;
  for (let c = 0; c < 9; c++) for (let r = 0; r < 5; r++) if (!hitsTitle(b, 110 + c * 172, 130 + r * 200, 62)) bg += `<circle cx="${110 + c * 172}" cy="${130 + r * 200}" r="62" fill="${DOT[c % 4]}" opacity=".12"/>`;
  const chunks = [], per = Math.ceil(poly.length / 6);
  for (let k = 0; k < poly.length - 1; k += per) chunks.push(poly.slice(k, Math.min(poly.length, k + per + 1)));
  const ribbon = chunks.map((c) => `<path d="${pathD(c)}" fill="none" stroke="${INK.ink}" stroke-width="40" stroke-linecap="round" transform="translate(4 4)"/><path d="${pathD(c)}" fill="none" stroke="${T.track}" stroke-width="30" stroke-linecap="round"/><path d="${pathD(c)}" fill="none" stroke="${INK.white}" stroke-width="4" stroke-dasharray="2 14" stroke-linecap="round"/>`).join('');
  let dots = '';
  const E = ends(b);
  for (let i = 0; i < CELLS; i++) {
    const p = b.path[i];
    if (i === 15) { dots += at(p, `<g transform="rotate(10)">${prn('<rect x="-56" y="-56" width="112" height="112" rx="10"/>', INK.cream, { under: INK.ink, kw: 5 })}</g>` + (o.noCard ? '' : twistCard(4, -4))); continue; }
    if (i === E.s) {
      dots += at(p, [0, 1, 2, 3].map((q) => `<path d="M0 0L${f1(60 * Math.cos(q * Math.PI / 2))} ${f1(60 * Math.sin(q * Math.PI / 2))}A60 60 0 0 1 ${f1(60 * Math.cos((q + 1) * Math.PI / 2))} ${f1(60 * Math.sin((q + 1) * Math.PI / 2))}Z" fill="${DOT[q]}"/>`).join('')
        + `<circle r="62" fill="none" stroke="${INK.ink}" stroke-width="6" transform="translate(-2 2)"/><g transform="rotate(-35)">${prn('<path d="M0 -50l9 40h-18z"/><circle r="10"/>', INK.white, { kw: 4 })}</g>` + stext('START', 0, 90, 22, INK.ink, { under: INK.yellow }));
      continue;
    }
    if (i === E.f) { dots += at(p, prn('<circle r="52"/>', `url(#${u}chk)`, { under: INK.ink, kw: 6 }) + `<g transform="translate(30 -30)">${prn('<rect x="-4" y="-70" width="8" height="74" rx="3"/>', INK.cream, { kw: 4 })}${prn('<path d="M4 -68h50l-9 17l9 17h-50z"/>', INK.red, { kw: 4 })}</g>`); continue; }
    // The dot is the square: its colour is the square's colour (tint indexes DOT).
    dots += at(p, prn('<circle r="40"/>', tileFill(b, i), { under: INK.ink, kw: 5, kx: -3, ky: 3 }) + (showNum(b, i) ? `<circle r="28" fill="none" stroke="${INK.white}" stroke-width="5"/>` + stext(i, 0, 12, 30, INK.white, { under: INK.ink }) : `<circle cx="-12" cy="-14" r="8" fill="${INK.white}" opacity=".45"/>`));
  }
  return `${bg}<g filter="url(#${u}stamp)">${ribbon}${dots}</g>${o.extra ?? ''}`;
}

// ---------- the six themed maps ----------
// One renderer. Each map's LOOK gives its tile shape, track, background, scenery and special-square art;
// `special` draws on the square (local coordinates), `side` draws beside specials, off the track.
const hexPts = (r) => Array.from({ length: 6 }, (_, k) => `${f1(r * Math.cos(Math.PI / 3 * k))},${f1(r * Math.sin(Math.PI / 3 * k))}`).join(' ');
const plainTrack = (d, T, w = 100) => `<path d="${d}" fill="none" stroke="${T.ink}" stroke-width="${w + 12}" stroke-linecap="round" stroke-linejoin="round" transform="translate(6 5)"/><path d="${d}" fill="none" stroke="${T.track}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
function flagAt(p, u) { return `<g transform="translate(${f1(p.x + 34)} ${f1(p.y - 20)})">${prn('<rect x="-4" y="-80" width="8" height="84" rx="3"/>', INK.cream, { kw: 4 })}${prn('<path d="M4 -78h54l-9 18l9 18h-54z"/>', `url(#${u}chk)`, { kw: 4 })}</g>`; }
// Scenery is placed by rejection: a spot is kept if it is clear of the track, the title and earlier pieces.
function scatter(cx, n, tries, r, draw, gap = 110) {
  let out = '';
  const kept = [];
  for (let k = 0; k < tries && kept.length < n; k++) {
    const x = 40 + cx.R() * 1520, y = 230 + cx.R() * 750;
    if (!cx.free(x, y, r) || kept.some((q) => Math.hypot(q[0] - x, q[1] - y) < gap) || cx.taken.some((q) => Math.hypot(q[0] - x, q[1] - y) < q[2])) continue;
    kept.push([x, y]); out += draw(x, y, k);
  }
  for (const [x, y] of kept) cx.taken.push([x, y, gap * 0.8]);
  return out;
}
// Drawn at 90% with a see-through mat and a ring shadow (no solid disc), so the square's colour shows through.
function trampoline(x, y, s = 0.9) {
  const ticks = Array.from({ length: 12 }, (_, k) => { const a = Math.PI / 6 * k; return `M${f1(30 * Math.cos(a))} ${f1(30 * Math.sin(a))}L${f1(38 * Math.cos(a))} ${f1(38 * Math.sin(a))}`; }).join('');
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s})"><circle r="29" fill="none" stroke="${INK.ink}" stroke-width="12" transform="translate(4 3)"/><path d="${ticks}" stroke="${INK.ink}" stroke-width="5" stroke-linecap="round"/>
    <circle r="29" fill="${INK.ink}" opacity=".12"/><circle r="29" fill="none" stroke="${INK.ink}" stroke-width="12"/><circle r="29" fill="none" stroke="${INK.cyan}" stroke-width="6"/>
    <path d="M-14 -12q14 -8 28 0" fill="none" stroke="${INK.white}" stroke-width="4" stroke-linecap="round" opacity=".8"/></g>`;
}
function mysteryTramp(s) {
  const ticks = Array.from({ length: 20 }, (_, k) => { const a = Math.PI / 10 * k; return `M${f1(66 * Math.cos(a))} ${f1(66 * Math.sin(a))}L${f1(80 * Math.cos(a))} ${f1(80 * Math.sin(a))}`; }).join('');
  return `<circle r="82" fill="${INK.ink}" transform="translate(6 5)"/><path d="${ticks}" stroke="${INK.ink}" stroke-width="7" stroke-linecap="round"/>
    ${prn('<circle r="66"/>', '#2a1f5a', { under: null, kw: 6 })}<circle r="66" fill="none" stroke="${INK.purple}" stroke-width="11"/><circle r="66" fill="none" stroke="${INK.yellow}" stroke-width="4" stroke-dasharray="10 12"/>
    ${[0, 72, 144, 216, 288].map((a) => `<polygon transform="rotate(${a}) translate(0 -46)" points="${star(7, 3, 4)}" fill="${INK.white}"/>`).join('')}
    ${stext('?', 0, 26, 74, INK.yellow, { under: INK.pink, ux: 5, uy: 4 })}${stext('MYSTERY', 0, 104, 15, INK.white, { under: INK.ink })}`;
}
function hole(x, y) {
  const R = rng(Math.round(x * 7 + y * 13)), pts = Array.from({ length: 11 }, (_, k) => { const a = Math.PI * 2 * k / 11, r = 31 + R() * 9; return `${f1(r * Math.cos(a))},${f1(r * Math.sin(a) * 0.82)}`; }).join(' ');
  const rocks = Array.from({ length: 6 }, (_, k) => { const a = Math.PI * 2 * k / 6 + R(), r = 40 + R() * 6; return `<circle cx="${f1(r * Math.cos(a))}" cy="${f1(r * Math.sin(a) * 0.82)}" r="${f1(4 + R() * 4)}" fill="#9a6a48" stroke="${INK.ink}" stroke-width="2.5"/>`; }).join('');
  return `<g transform="translate(${f1(x)} ${f1(y)})"><polygon points="${pts}" fill="#2a120a" stroke="${INK.ink}" stroke-width="5" stroke-linejoin="round"/><polygon points="${pts}" fill="#000" transform="scale(.62) translate(0 6)"/>
    <path d="M-20 -14q20 -10 40 0" fill="none" stroke="#5a3020" stroke-width="5" stroke-linecap="round"/>${rocks}</g>`;
}
function trap(x, y) {
  const teeth = (dir) => Array.from({ length: 6 }, (_, k) => `M${-25 + k * 10} 0l5 ${dir * 10}l5 ${-dir * 10}`).join('');
  return `<g transform="translate(${f1(x)} ${f1(y + 4)})"><ellipse rx="34" ry="14" fill="${INK.ink}" opacity=".35" transform="translate(3 6)"/>
    <path d="M-30 0a30 18 0 0 1 60 0z" fill="#8d8f9c" stroke="${INK.ink}" stroke-width="4"/><path d="M-30 0a30 18 0 0 0 60 0z" fill="#b9bcc7" stroke="${INK.ink}" stroke-width="4"/>
    <path d="${teeth(-1)}" fill="${INK.white}" stroke="${INK.ink}" stroke-width="2"/><circle r="6" fill="${INK.red}" stroke="${INK.ink}" stroke-width="3"/></g>`;
}
function palm(x, y, s = 1) {
  const leaf = (r) => `<path transform="rotate(${r})" d="M0 0q26 -22 56 -6q-26 -4 -56 6z"/>`;
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s})">${prn('<path d="M-6 0q-4 -50 8 -96l10 2q-10 46 -6 94z"/>', '#a5653d', { kw: 4 })}
    <g transform="translate(6 -96)">${prn([-160, -120, -60, -20, 20].map(leaf).join(''), INK.green, { under: '#0f5a2f', kw: 4, ux: 3, uy: 3 })}<circle r="7" fill="#6b3d2a" stroke="${INK.ink}" stroke-width="3"/></g></g>`;
}
function pig(x, y, s = 1) {
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s})">${prn('<path d="M-22 -18l-6 -20l18 10z"/><path d="M22 -18l6 -20l-18 10z"/><circle r="26"/>', '#ff9ec0', { under: INK.ink, kw: 4 })}
    ${prn('<ellipse cy="8" rx="13" ry="9"/>', '#ff7fae', { kw: 3, kx: -1, ky: 1 })}<circle cx="-4" cy="8" r="2.6" fill="${INK.ink}"/><circle cx="4" cy="8" r="2.6" fill="${INK.ink}"/>
    <circle cx="-9" cy="-8" r="3.4" fill="${INK.ink}"/><circle cx="9" cy="-8" r="3.4" fill="${INK.ink}"/><path d="M-26 14q26 14 52 0v14h-52z" fill="#7a4a22"/></g>`;
}
function sheep(x, y, s = 1) {
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s})"><path d="M-14 4v16M12 4v16" stroke="${INK.ink}" stroke-width="6" stroke-linecap="round"/>
    ${prn('<circle cx="-14" cy="-8" r="15"/><circle cx="4" cy="-14" r="17"/><circle cx="18" cy="-4" r="14"/><circle cx="0" cy="2" r="16"/>', INK.white, { under: '#c7b8ff', kw: 4 })}
    ${prn('<ellipse cx="-30" cy="-6" rx="10" ry="12"/>', INK.ink, { key: null })}<circle cx="-33" cy="-8" r="2.4" fill="${INK.white}"/></g>`;
}
function daisy(x, y, c, s = 1) {
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s})"><path d="M0 0v26" stroke="${INK.green}" stroke-width="4"/>${prn([0, 60, 120, 180, 240, 300].map((r) => `<ellipse transform="rotate(${r}) translate(0 -9)" rx="5" ry="9"/>`).join(''), c, { kw: 2.5, kx: -1, ky: 1 })}<circle r="5" fill="${INK.yellow}" stroke="${INK.ink}" stroke-width="2"/></g>`;
}
function magnetIcon(x, y, s = 1, rot = 0) {
  return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${rot}) scale(${s})">${prn('<path d="M-26 -20v18a26 26 0 0 0 52 0v-18h-14v18a12 12 0 0 1 -24 0v-18z"/>', INK.red, { under: INK.ink, kw: 4 })}
    ${prn('<rect x="-26" y="-30" width="14" height="12"/><rect x="12" y="-30" width="14" height="12"/>', '#d9dde6', { kw: 3, kx: -1, ky: 1 })}</g>`;
}
const LOOK = {
  bouncyBoulevard: { seed: 31, tile: '<rect x="-33" y="-33" width="66" height="66" rx="14"/>',
    bg: ({ T, b }) => `<rect width="${W}" height="${H}" fill="${T.bg}"/>` + Array.from({ length: 70 }, (_, k) => [(k * 233) % W, 200 + ((k * 397) % 800), 14 + (k % 4) * 6]).filter(([x, y, r]) => !hitsTitle(b, x, y, r)).map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${T.bg2}"/>`).join(''),
    track: (d, T) => `<path d="${d}" fill="none" stroke="#d8d0ea" stroke-width="152" stroke-linecap="round" stroke-linejoin="round"/>${plainTrack(d, { ...T, track: INK.white }, 106)}
      <path d="${d}" fill="none" stroke="${T.track}" stroke-width="92" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#ffd23f" stroke-width="6" stroke-dasharray="22 18"/>`,
    scenery(cx) {
      const cols = [INK.orange, INK.pink, INK.purple, INK.cream, INK.teal, INK.yellow];
      const house = (x, y, k) => { const w = 70 + (k % 3) * 18, h = 90 + ((k * 37) % 90), c = cols[k % cols.length], win = c === INK.cream || c === INK.yellow ? INK.blue : '#fff4a8';
        let g = '';
        for (let r = 0; r < Math.floor((h - 26) / 28); r++) for (let q = 0; q < Math.floor((w - 16) / 22); q++) g += `<rect x="${-w / 2 + 12 + q * 22}" y="${-h + 14 + r * 28}" width="12" height="16" rx="2" fill="${win}"/>`;
        return `<g transform="translate(${f1(x)} ${f1(y + h / 2)})">${prn(`<rect x="${-w / 2}" y="${-h}" width="${w}" height="${h}" rx="4"/>`, c, { under: INK.ink })}${g}<rect x="${-w / 2 - 4}" y="${-h - 8}" width="${w + 8}" height="10" fill="${INK.ink}"/></g>`; };
      const ball = (x, y, k) => `<g transform="translate(${f1(x)} ${f1(y)})">${prn('<circle r="18"/>', [INK.red, INK.yellow, INK.lime][k % 3], { kw: 3, kx: -1.5, ky: 1.5 })}<path d="M-18 0q18 10 36 0" fill="none" stroke="${INK.white}" stroke-width="4"/><path d="M-16 34q16 -8 32 0" fill="none" stroke="${INK.ink}" stroke-width="3" stroke-dasharray="4 6" opacity=".5"/></g>`;
      const lamp = (x, y) => `<g transform="translate(${f1(x)} ${f1(y + 28)})">${prn('<rect x="-3" y="-56" width="6" height="56"/>', INK.ink, { key: null })}${prn('<circle cy="-60" r="10"/>', '#fff4a8', { kw: 3 })}</g>`;
      return scatter(cx, 14, 500, 120, house, 130) + scatter(cx, 10, 400, 62, lamp, 120) + scatter(cx, 10, 400, 58, ball, 90)
        + `<g transform="translate(1440 140)">${prn('<circle cx="-30" r="26"/><circle cx="4" cy="-12" r="32"/><circle cx="38" r="24"/><rect x="-54" y="0" width="114" height="22" rx="11"/>', INK.white, { under: '#9fd8f6' })}</g>`;
    },
    special: (s) => (s.kind === 'mystery' ? mysteryTramp(s) : '') },
  muddyMadness: { seed: 44, closed: true, tile: '<rect x="-31" y="-31" width="62" height="62" rx="13"/>',
    bg: ({ T }) => `<rect width="${W}" height="${H}" fill="${T.bg}"/>` + Array.from({ length: 7 }, (_, k) => `<rect y="${200 + k * 120}" width="${W}" height="60" fill="${T.bg2}"/>`).join(''),
    track: (d, T) => plainTrack(d, T, 100) + `<path d="${d}" fill="none" stroke="#a56b34" stroke-width="5" stroke-dasharray="18 14" transform="translate(0 -26)"/><path d="${d}" fill="none" stroke="#a56b34" stroke-width="5" stroke-dasharray="14 18" transform="translate(0 26)"/>`,
    scenery(cx) {
      const pond = blobPoly({ cx: 800, cy: 600, rx: 395, ry: 165 });
      let s = prn(`<path d="${pathD(pond, true)}"/>`, '#7a4a22', { under: '#4e2c12', ux: 7, uy: 6 })
        + [[640, 600, 90, 40], [930, 560, 70, 30], [820, 680, 60, 22]].map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#9a6232"/>`).join('')
        + [[560, 560], [700, 660], [990, 640], [1080, 560], [880, 520]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="#c48a52" stroke-width="4"/>`).join('')
        + pig(720, 585, 1.1) + pig(900, 610, 0.9) + pig(1060, 600, 0.75);
      cx.taken.push([800, 600, 430]);
      const bale = (x, y) => `<g transform="translate(${f1(x)} ${f1(y)})">${prn('<rect x="-34" y="-22" width="68" height="44" rx="10"/>', '#ffd23f', { under: '#a5653d' })}<path d="M-26 -8h52M-26 8h52" stroke="#c99a1f" stroke-width="4"/><path d="M-12 -22v44M12 -22v44" stroke="#a5653d" stroke-width="4"/></g>`;
      const tuft = (x, y) => `<path transform="translate(${f1(x)} ${f1(y)})" d="M-12 0l4 -18l4 14l4 -20l4 18l4 -12l2 18z" fill="#3f9a2f" stroke="${INK.ink}" stroke-width="2.5" stroke-linejoin="round"/>`;
      s += scatter(cx, 6, 400, 85, bale, 160) + scatter(cx, 40, 900, 60, tuft, 60);
      s += `<g transform="translate(1440 205)">${prn('<path d="M-80 0v-70l80 -50l80 50v70z"/>', INK.red, { under: INK.ink })}<path d="M-28 0v-52h56v52M-28 -52l56 52M28 -52l-56 52" fill="none" stroke="${INK.white}" stroke-width="6"/></g>`;
      s += Array.from({ length: 17 }, (_, k) => `<rect x="${20 + k * 96}" y="950" width="12" height="44" fill="${INK.cream}" stroke="${INK.ink}" stroke-width="3"/>`).join('') + `<path d="M0 962H1600M0 980H1600" stroke="${INK.cream}" stroke-width="6"/>`;
      return s;
    },
    special: (s) => (s.kind === 'mud' ? `${prn('<path d="M-24 -6c-4 -16 14 -20 20 -14c6 -12 26 -6 22 8c12 2 10 22 -4 22c-2 10 -20 10 -24 2c-14 4 -24 -8 -14 -18z"/>', '#6b3d1a', { under: null, kw: 3.5, kx: -1.5, ky: 1.5 })}<circle cx="-6" cy="-2" r="5" fill="none" stroke="#c48a52" stroke-width="3"/><circle cx="9" cy="8" r="3.5" fill="none" stroke="#c48a52" stroke-width="2.5"/>` : '') },
  crumblingCanyon: { seed: 57, tile: '<rect x="-33" y="-33" width="66" height="66" rx="7"/>',
    bg: ({ T }) => `<rect width="${W}" height="${H}" fill="${T.bg}"/>` + ['#f08a4b', T.bg2, '#e8743b', '#c4532a', '#d4612e', '#b8462a'].map((c, k) => `<path d="M0 ${300 + k * 120}${Array.from({ length: 9 }, (_, j) => ` Q${j * 200 + 100} ${300 + k * 120 + (j % 2 ? 30 : -30)} ${(j + 1) * 200} ${300 + k * 120}`).join('')} V1000 H0Z" fill="${c}"/>`).join(''),
    track: (d, T) => plainTrack(d, T, 102) + `<path d="${d}" fill="none" stroke="#c08a62" stroke-width="10" stroke-dasharray="40 26 8 26" transform="translate(-2 -30)"/>`,
    scenery(cx) {
      const mesa = (x, y, k) => { const w = 120 + (k % 3) * 40, h = 70 + (k % 2) * 40; return `<g transform="translate(${f1(x)} ${f1(y + h / 2)})">${prn(`<path d="M${-w / 2} 0l${w * 0.15} ${-h}h${w * 0.7}l${w * 0.15} ${h}z"/>`, '#b8462a', { under: '#6e2414' })}<path d="M${-w * 0.3} ${-h * 0.55}h${w * 0.6}" stroke="#8b2f1c" stroke-width="6"/></g>`; };
      const cactus = (x, y) => `<g transform="translate(${f1(x)} ${f1(y + 30)})">${prn('<rect x="-10" y="-74" width="20" height="74" rx="10"/><path d="M-10 -36h-14a8 8 0 0 1 -8 -8v-18a7 7 0 0 1 14 0v12h8z"/><path d="M10 -46h14a8 8 0 0 0 8 -8v-14a7 7 0 0 0 -14 0v8h-8z"/>', INK.green, { under: '#0f5a2f' })}</g>`;
      const rock = (x, y, k) => `<g transform="translate(${f1(x)} ${f1(y)})">${prn(`<path d="M-26 10l6 -22l18 -8l20 10l8 20z"/>`, k % 2 ? '#a0522d' : '#8b5a3c', { under: INK.ink, kw: 4 })}</g>`;
      const crack = (x, y, k) => `<path transform="translate(${f1(x)} ${f1(y)}) rotate(${k * 37})" d="M-40 0l14 -6l10 8l14 -10l16 6l12 -4" fill="none" stroke="#6e2414" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
      return scatter(cx, 5, 500, 130, mesa, 230) + scatter(cx, 8, 500, 80, cactus, 120) + scatter(cx, 10, 500, 60, rock, 90) + scatter(cx, 12, 500, 60, crack, 80)
        + `<g transform="translate(1460 120)"><circle r="54" fill="#fff4a8"/><circle r="54" fill="none" stroke="#ffe066" stroke-width="12" stroke-dasharray="6 14"/></g>`;
    },
    special: (s) => (s.kind === 'crumble' ? `<path d="M-30 -8l12 4l6 -12l10 10l10 -6l8 8l12 -4M-8 -4l-4 16l8 6l-6 12M12 6l8 12" fill="none" stroke="#2a120a" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M-22 22l4 -4l4 4z M18 -24l4 4l-6 2z" fill="#2a120a"/>` : '') },
  diceyDunes: { seed: 68, tile: `<polygon points="${hexPts(37)}"/>`,
    bg: ({ T }) => `<rect width="${W}" height="${H}" fill="${T.bg}"/>` + [0, 1, 2, 3, 4, 5].map((k) => `<path d="M0 ${260 + k * 130}${Array.from({ length: 5 }, (_, j) => ` Q${j * 320 + 160} ${260 + k * 130 + (j % 2 ? 50 : -60)} ${(j + 1) * 320} ${260 + k * 130}`).join('')} V${300 + k * 130} H0Z" fill="${T.bg2}"/>`).join(''),
    track: (d, T) => plainTrack(d, T, 100) + `<path d="${d}" fill="none" stroke="#8f5a22" stroke-width="9" stroke-dasharray="6 22" stroke-linecap="round" transform="translate(0 -18)"/><path d="${d}" fill="none" stroke="#8f5a22" stroke-width="9" stroke-dasharray="6 22" stroke-linecap="round" stroke-dashoffset="14" transform="translate(0 18)"/>`,
    scenery(cx) {
      const pyramid = (x, y, k) => { const w = 110 + (k % 3) * 40; return `<g transform="translate(${f1(x)} ${f1(y + w * 0.3)})">${prn(`<path d="M${-w / 2} 0L0 ${-w * 0.62}L${w / 2} 0z"/>`, '#f0b34a', { under: INK.ink })}<path d="M0 ${-w * 0.62}L${w / 2} 0H${w * 0.08}z" fill="#c98a2e"/></g>`; };
      const die = (x, y, k) => { const v = (k % 6) + 1, pip = { 1: [[0, 0]], 2: [[-9, -9], [9, 9]], 3: [[-9, -9], [0, 0], [9, 9]], 4: [[-9, -9], [9, -9], [-9, 9], [9, 9]], 5: [[-9, -9], [9, -9], [0, 0], [-9, 9], [9, 9]], 6: [[-9, -10], [9, -10], [-9, 0], [9, 0], [-9, 10], [9, 10]] }[v];
        return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${(k * 23) % 40 - 20})">${prn('<rect x="-22" y="-22" width="44" height="44" rx="9"/>', INK.white, { under: INK.ink })}${pip.map(([a, b]) => `<circle cx="${a}" cy="${b}" r="4.5" fill="${INK.ink}"/>`).join('')}<path d="M-34 22q34 -14 68 0z" fill="${INK.yellow}" stroke="${INK.ink}" stroke-width="3"/></g>`; };
      return scatter(cx, 5, 500, 120, pyramid, 220) + scatter(cx, 8, 500, 70, die, 120)
        + `<g transform="translate(1450 130)"><polygon points="${star(92, 66, 14)}" fill="${INK.orange}" stroke="${INK.ink}" stroke-width="5"/>${prn('<circle r="56"/>', INK.yellow, { under: INK.red })}</g>`;
    },
    side(cx) { return cx.b.specials.filter((s) => s.kind === 'oasis').map((s) => { const p = cx.P[s.i], side = sideFor(cx.poly, p, cx.b); return palm(p.x + p.nx * side * 92, p.y + p.ny * side * 92 + 44, 0.62); }).join(''); },
    special: (s) => (s.kind === 'oasis' ? `${prn('<ellipse cy="4" rx="24" ry="14"/>', INK.cyan, { kw: 3.5, kx: -1.5, ky: 1.5 })}<path d="M-12 4q6 -4 12 0t12 0" fill="none" stroke="${INK.white}" stroke-width="3" stroke-linecap="round"/>${prn('<path d="M0 -30l10 12h-20z"/>', INK.green, { kw: 3 })}`
      : s.kind === 'dune' ? `${prn('<path d="M-26 14q12 -32 26 -30q14 -2 26 30z"/>', '#e0a24a', { under: null, kw: 3.5, kx: -1.5, ky: 1.5 })}<path d="M-8 -8q6 -6 14 2" fill="none" stroke="#fff4dc" stroke-width="3" stroke-linecap="round"/>${prn('<path d="M0 30l10 -12h-20z"/>', INK.red, { kw: 3 })}` : '') },
  griefingGauntlet: { seed: 79, tile: '<rect x="-33" y="-33" width="66" height="66" rx="5"/>',
    bg: ({ T, u }) => `<pattern id="${u}brick" width="80" height="40" patternUnits="userSpaceOnUse"><rect width="80" height="40" fill="${T.bg}"/><path d="M0 1H80M0 21H80M20 1V21M60 21V41" stroke="${T.bg2}" stroke-width="5"/></pattern><rect width="${W}" height="${H}" fill="url(#${u}brick)"/>`,
    track: (d, T) => plainTrack(d, T, 102) + `<path d="${d}" fill="none" stroke="#54456f" stroke-width="5" stroke-dasharray="2 16" stroke-linecap="round"/>`,
    scenery(cx) {
      const torch = (x, y, k) => `<g transform="translate(${f1(x)} ${f1(y + 30)})"><g class="flick">${prn('<path d="M0 -84c-14 -12 -8 -30 0 -38c2 12 14 14 12 28c-2 8 -6 10 -12 10z"/>', INK.orange, { under: INK.red, kw: 3 })}${prn('<path d="M0 -88c-5 -6 -3 -14 1 -18c1 6 6 8 5 13c-1 4 -3 5 -6 5z"/>', INK.yellow, { key: null })}</g>${prn('<path d="M-10 -78h20l-6 34h-8z"/><rect x="-14" y="-44" width="28" height="10" rx="3"/>', '#8d8f9c', { kw: 3.5 })}</g>`;
      const spikes = (x, y) => `<g transform="translate(${f1(x)} ${f1(y)})">${prn([-36, -12, 12, 36].map((d) => `<path d="M${d - 12} 14L${d} -22L${d + 12} 14z"/>`).join(''), '#b9bcc7', { under: INK.ink, kw: 3.5 })}</g>`;
      const splat = (x, y, k) => `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${k * 47})">${prn('<path d="M-18 -4c-10 -14 8 -22 14 -12c6 -14 24 -6 18 6c12 4 8 20 -6 16c-2 12 -20 10 -20 0c-12 0 -14 -6 -6 -10z"/><circle cx="30" cy="-16" r="5"/><circle cx="-28" cy="14" r="4"/>', INK.red, { under: null, kw: 3 })}</g>`;
      const pennant = (x, y, k) => { const c = [INK.lime, INK.pink, INK.purple][k % 3]; return `<g transform="translate(${f1(x)} ${f1(y)})">${prn('<path d="M-40 -40h80l-40 76z"/>', c, { under: INK.ink })}<circle cx="-10" cy="-18" r="5" fill="${INK.ink}"/><circle cx="10" cy="-18" r="5" fill="${INK.ink}"/><path d="M-16 -4q16 14 32 0z" fill="${INK.ink}"/><path d="M-4 -4v6M4 -4v6" stroke="${INK.white}" stroke-width="3"/></g>`; };
      let s = `<g transform="translate(860 490)">${prn('<rect x="-250" y="-62" width="500" height="124" rx="18"/>', INK.purple, { under: INK.ink, ux: 8, uy: 7 })}${stext('NO MERCY', 0, 22, 56, INK.lime, { under: INK.ink })}${prn('<circle cx="-208" r="28"/><circle cx="208" r="28"/>', INK.yellow, { kw: 4 })}<path d="M-218 -6l8 6l8 -6M198 -6l8 6l8 -6" fill="none" stroke="${INK.ink}" stroke-width="4"/><path d="M-222 8q14 12 28 0M194 8q14 12 28 0" fill="${INK.ink}"/></g>`;
      cx.taken.push([860, 490, 280]);
      s += scatter(cx, 8, 500, 70, torch, 140) + scatter(cx, 6, 500, 70, spikes, 140) + scatter(cx, 8, 500, 64, pennant, 130) + scatter(cx, 10, 500, 56, splat, 90);
      return s;
    },
    special: (s, p, cx) => (s.kind === 'gulch' ? `<g transform="rotate(${f1(p.a + (cx.b.goal === 0 ? 180 : 0))})">${prn('<path d="M-6 -33l8 10l-6 8l9 9l-7 7l8 10l-4 22h-12l3 -18l-8 -10l7 -8l-9 -9l5 -8l-6 -13z"/>', INK.ink, { under: null, key: INK.lime, kw: 3, kx: 0, ky: 0 })}<path d="M-14 0l-12 -10v20z" fill="${INK.red}" stroke="${INK.ink}" stroke-width="3" stroke-linejoin="round"/></g>` : '') },
  magneticMeadows: { seed: 92, tile: '<circle r="33"/>',
    bg: ({ T }) => `<rect width="${W}" height="${H}" fill="${T.bg}"/><path d="M0 860Q400 760 800 860T1600 840V1000H0Z" fill="${T.bg2}"/><path d="M0 930Q500 860 900 940T1600 920V1000H0Z" fill="#a3d98a"/>`
      + [440, 380, 320].map((r, k) => `<ellipse cx="800" cy="520" rx="${r}" ry="${r * 0.55}" fill="none" stroke="#ffffff" stroke-width="4" stroke-dasharray="3 16" stroke-linecap="round" opacity="${0.5 + k * 0.15}"/>`).join(''),
    track(d, T, cx) {
      const runs = [];
      let cur = null;
      for (const q of cx.poly) { if (q[1] < 372) { (cur ??= []).push(q); } else if (cur) { runs.push(cur); cur = null; } }
      if (cur) runs.push(cur);
      return plainTrack(d, T, 100) + `<path d="${d}" fill="none" stroke="#ff7b6e" stroke-width="10" stroke-linecap="round" transform="translate(-6 -6)" opacity=".8"/>`
        + runs.map((r) => `<path d="${pathD(r)}" fill="none" stroke="#d9dde6" stroke-width="100" stroke-linecap="butt"/>`).join('')
        + stext('N', 280, 330, 40, INK.white, { under: INK.ink }) + stext('S', 1320, 372, 40, INK.white, { under: INK.ink });
    },
    scenery(cx) {
      const fl = (x, y, k) => daisy(x, y, [INK.white, '#ff9ec8', '#c7b8ff', '#ffe07a'][k % 4], 0.9 + (k % 3) * 0.15);
      const sh = (x, y, k) => sheep(x, y, 0.9 + (k % 2) * 0.2);
      const fluff = (x, y) => `<g transform="translate(${f1(x)} ${f1(y)})" stroke="${INK.white}" stroke-width="2.5" stroke-linecap="round">${[0, 45, 90, 135].map((r) => `<path transform="rotate(${r})" d="M-9 0H9"/>`).join('')}<circle r="3" fill="${INK.white}"/></g>`;
      const cloud = (x, y) => `<g transform="translate(${f1(x)} ${f1(y)})">${prn('<circle cx="-26" r="22"/><circle cx="4" cy="-10" r="28"/><circle cx="32" r="20"/><rect x="-48" y="0" width="100" height="20" rx="10"/>', INK.white, { under: '#c7b8ff' })}</g>`;
      return `${cloud(1450, 140)}${cloud(1250, 200)}` + magnetIcon(800, 480, 1.5) + scatter(cx, 6, 500, 70, sh, 150) + scatter(cx, 24, 800, 52, fl, 70) + scatter(cx, 24, 600, 40, fluff, 50) + scatter(cx, 3, 400, 50, (x, y, k) => magnetIcon(x, y, 0.7, k * 30 - 30), 200);
    },
    special: () => '' },
};
function routeLayers(id) {
  return (b, u, o = {}) => {
    const L = LOOK[id], T = b.theme, poly = POLY[id], closed = !!L.closed, wk = walker(poly, closed), P = cellS(wk, closed, 0).map((s) => wk.at(s)), E = ends(b);
    const pts = poly.filter((_, k) => k % 3 === 0), near = (x, y, r) => pts.some((q) => Math.hypot(q[0] - x, q[1] - y) < r);
    const free = (x, y, r) => !near(x, y, r) && !hitsTitle(b, x, y, r) && x > 24 && x < W - 24 && y < H - 20;
    const cx = { b, u, T, P, R: rng(L.seed), near, free, poly, wk, taken: P.map((p) => [p.x, p.y, 70]) };
    let tl = '', over = '';
    for (let i = 0; i < CELLS; i++) {
      const p = P[i], s = special(b, i), fill = i === E.f ? `url(#${u}chk)` : tileFill(b, i), ink = numInk(tileFill(b, i));
      if (s?.kind === 'mystery') { over += at([f1(p.x), f1(p.y)], L.special(s, p, cx)); continue; }
      let body = `<g transform="rotate(${f1(p.a)})">${prn(L.tile, fill, { under: T.ink, kw: 4 })}</g>`;
      if (i === E.s) body += stext('START', 0, 6, 13, ink.fill, { under: ink.under });
      else if (s) body += L.special(s, p, cx);
      else if (showNum(b, i)) body += stext(i, 0, 11, 30, ink.fill, { under: ink.under });
      tl += at([f1(p.x), f1(p.y)], body);
    }
    const d = pathD(poly, closed), track = L.track ? L.track(d, T, cx) : plainTrack(d, T);
    return `<g class="bgl">${L.bg(cx)}</g>${paperGrain(u, '#000', 0.06)}<g filter="url(#${u}stamp)">${o.bare ? '' : L.scenery(cx)}${track}${L.side ? L.side(cx) : ''}${tl}${over}${flagAt(P[E.f], u)}</g>`;
  };
}

const LAYERS = { mildMile: mildLayers, wildWilds: wildLayers, whirlyWorld: whirlyLayers, twistyTwirl: twistyLayers, ...Object.fromEntries(Object.keys(LOOK).map((id) => [id, routeLayers(id)])) };

// Static layers for one board. `lay` is the race's layout from the server: specials, stars (square numbers or
// {i}), tint (a palette index per square) and goal (30, or 0 once Scammer has swapped the ends).
function svg(id, lay = {}) {
  const base = BOARDS[id], stars = (lay.stars ?? []).map((s) => (typeof s === 'number' ? s : s.i));
  const b = { ...base, specials: lay.specials ?? [], stars, tint: lay.tint ?? fallbackTint(id), palette: lay.palette ?? base.palette, goal: lay.goal ?? FIN }, u = id;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs>${defs(u)}</defs>${LAYERS[id](b, u, { noCard: true })}${chrome(b, u)}</svg>`;
}
// The parts of a map that change mid-race (race.map plus Trapper's traps), drawn over the static layers.
// P is the board's path; m is { crumbled, tramps, traps: [{ i, by }] }.
function mapProps(P, m = {}) {
  return (m.crumbled ?? []).map((i) => `<g class="hole" data-i="${i}">${hole(P[i][0], P[i][1])}</g>`).join('')
    + (m.tramps ?? []).map((i) => `<g class="tramp" data-i="${i}">${trampoline(P[i][0], P[i][1])}</g>`).join('')
    + (m.traps ?? []).map((t) => `<g class="trap" data-i="${t.i}">${trap(P[t.i][0], P[t.i][1] + 22)}</g>`).join('');
}
root.MABoard = { W, H, FIN, MARKS, INK, BOARDS, PAIR, DOT, svg, mapProps, portal, twistCard, bonusStar, burst, star, prn, stext, trampoline, underTitle: (id, x, y, r) => hitsTitle(BOARDS[id], x, y, r), hole, trap, magnetIcon, path: (id) => BOARDS[id].path };
})(typeof window !== 'undefined' ? window : globalThis);

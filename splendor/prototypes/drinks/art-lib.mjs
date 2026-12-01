import { SPIRITS } from './theme.src.mjs';

export const INK = '#2b1c15';
const st = (w = 2) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
export const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = seed => { let n = seed >>> 0; return () => { n = (Math.imul(n, 1664525) + 1013904223) >>> 0; return n / 4294967296; }; };

const C = {
  clear: '#e3f3f6', tea: '#b9742c', pinkrum: '#f08c9a', limepale: '#e3ecA0', orange: '#f39a2e', pinkorange: '#f4a08a', ojc: '#f7ae3e',
  peach: '#f6c493', amber: '#c9852c', cran: '#b7223a', cream: '#f5ead2', cola: '#4b2a1e', darkrum: '#4a2417', gingerbeer: '#d8b256',
  sherry: '#8a4a22', red: '#c3262f', tan: '#c8a37c', coffee: '#2b1810', wine: '#7b1f33', lemon: '#f1e07a', lime: '#b9d856',
  grenadine: '#c4222e', tomato: '#cf3a22', cassis: '#5b1a3a', coconut: '#f7f1e4', tequilagold: '#e7c46a', purple: '#7a4a8c', pink: '#ee8ea8',
  palecream: '#f1ecd2', orangepale: '#f6b568', yellowgreen: '#e8f0b0', jade: '#7fe05a', milk: '#f4ecd8', brownmilk: '#d8b690', whisky: '#c27a2a',
  palewhisky: '#e7c27a', gold: '#e6b43c', yellow: '#f7d479', colada: '#f8ecb0', pinksling: '#ee7f8a', pineapple: '#f6df8a', cosmo: '#e0506c',
  pimms: '#b5532a', grapefruit: '#f3a56b', orangered: '#f0803c', blue: '#2aa6e0',
};
const GLASSTINT = '#e6f4f7';
const foot = (cx = 60, y = 90, rx = 16) => `<ellipse cx="${cx}" cy="${y}" rx="${rx}" ry="3.5" fill="${GLASSTINT}" ${st()}/>`;
const stemR = (x1, x2, y1, y2) => `<rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" fill="${GLASSTINT}" ${st()}/>`;

const GL = {
  highball: { clip: 'M45 22 L75 22 L72.5 91 Q72.5 93 70.5 93 L49.5 93 Q47.5 93 47.5 91 Z', top: 22, bot: 93, rim: [45, 75, 22], fill: 7 },
  collins: { clip: 'M47 12 L73 12 L71.5 91 Q71.5 93 69.5 93 L50.5 93 Q48.5 93 48.5 91 Z', top: 12, bot: 93, rim: [47, 73, 12], fill: 7 },
  rocks: { clip: 'M39 50 L81 50 L78 90 Q78 93 75 93 L45 93 Q42 93 42 90 Z', top: 50, bot: 93, rim: [39, 81, 50], fill: 5, extra: `<path d="M43 84 H77" stroke="#fff" stroke-opacity=".5" stroke-width="1.5"/>` },
  coupe: { clip: 'M32 42 Q32 68 60 68 Q88 68 88 42 Z', top: 42, bot: 68, rim: [32, 88, 42], fill: 3, pre: stemR(58, 62, 66, 88) + foot() },
  martini: { clip: 'M30 38 L90 38 L62 70 L58 70 Z', top: 38, bot: 70, rim: [30, 90, 38], fill: 4, pre: stemR(58, 62, 68, 88) + foot() },
  flute: { clip: 'M51 20 L69 20 L68 58 Q64 68 60 68 Q56 68 52 58 Z', top: 20, bot: 68, rim: [51, 69, 20], fill: 6, pre: stemR(58, 62, 66, 88) + foot() },
  hurricane: { clip: 'M46 16 Q40 36 50 52 Q58 62 54 76 L66 76 Q62 62 70 52 Q80 36 74 16 Z', top: 16, bot: 76, rim: [46, 74, 16], fill: 6, pre: stemR(55, 65, 74, 88) + foot() },
  margarita: { clip: 'M28 36 L92 36 Q90 54 64 58 Q60 59 56 58 Q30 54 28 36 Z', top: 36, bot: 59, rim: [28, 92, 36], fill: 3, pre: stemR(58, 62, 57, 88) + foot() },
  snifter: { clip: 'M46 46 Q32 60 42 74 Q50 82 60 82 Q70 82 78 74 Q88 60 74 46 Z', top: 46, bot: 82, rim: [46, 74, 46], fill: 14, pre: stemR(56, 64, 80, 88) + foot() },
  nick: { clip: 'M40 40 Q38 66 60 68 Q82 66 80 40 Z', top: 40, bot: 68, rim: [40, 80, 40], fill: 3, pre: stemR(58, 62, 66, 88) + foot() },
  shot: { clip: 'M50 62 L70 62 L68 92 Q68 94 66 94 L54 94 Q52 94 52 92 Z', top: 62, bot: 94, rim: [50, 70, 62], fill: 4 },
  mug: { clip: 'M42 36 L78 36 L76 84 Q76 90 70 90 L50 90 Q44 90 44 84 Z', top: 36, bot: 90, rim: [42, 78, 36], fill: 5, pre: `<path d="M77 44 Q96 44 94 62 Q92 78 76 78" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M77 44 Q96 44 94 62 Q92 78 76 78" fill="none" stroke="${GLASSTINT}" stroke-width="2.6" stroke-linecap="round"/>` },
  bowl: { clip: 'M16 50 Q18 88 60 90 Q102 88 104 50 Z', top: 50, bot: 90, rim: [16, 104, 50], fill: 8, pre: stemR(48, 72, 88, 94) + `<ellipse cx="60" cy="95" rx="26" ry="3.5" fill="${GLASSTINT}" ${st()}/>` },
  tiki: { solid: true, body: 'M38 40 Q35 66 40 90 Q60 97 80 90 Q85 66 82 40 Z', top: 40, bot: 92, rim: [38, 82, 40] },
  copper: { solid: true, body: 'M41 38 L79 38 L76 90 Q76 93 73 93 L47 93 Q44 93 44 90 Z', top: 38, bot: 93, rim: [41, 79, 38], copper: true },
  julep: { solid: true, body: 'M40 44 L80 44 L74 90 Q74 93 71 93 L49 93 Q46 93 46 90 Z', top: 44, bot: 93, rim: [40, 80, 44], silver: true },
  coconut: { solid: true, body: 'M32 54 Q28 92 60 94 Q92 92 88 54 Q60 46 32 54 Z', top: 50, bot: 94, rim: [32, 88, 52], coco: true },
};

const WEIGHT = { cream: .3, grenadine: .28, darkrum: .22, sherry: .22, cassis: .22, wine: .22, gold: .4 };

function drawLiquid(G, spec, id) {
  const layers = spec.l.split(',').filter(Boolean);
  const surf = G.top + (spec.foam ? Math.max(G.fill, 7) + 3 : G.fill);
  const tot = layers.reduce((s, n) => s + (WEIGHT[n] ?? 1), 0), H = G.bot - surf;
  let y = surf, out = '';
  for (const n of layers) { const h = H * (WEIGHT[n] ?? 1) / tot; out += `<rect x="0" y="${y.toFixed(1)}" width="120" height="${(h + 1).toFixed(1)}" fill="${C[n] ?? n}"/>`; y += h; }
  out += `<rect x="0" y="${surf}" width="120" height="2.2" fill="#fff" fill-opacity=".35"/>`;
  if (spec.foam) out += `<path d="M0 ${surf - 7} H120 V${surf + 1} H0 Z" fill="#fbf4e2"/><path d="M0 ${surf + 1} q5 4 10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 V${surf - 1} H0Z" fill="#fbf4e2"/>`;
  let ice = '';
  const r = rng(hash(id));
  const [l, rr] = G.rim, w = rr - l;
  if (spec.ice === 'c') for (let i = 0; i < 4; i++) { const x = l + 6 + r() * (w - 20), yy = surf - 6 + r() * (G.bot - surf - 22), a = (r() - .5) * 40; ice += `<rect x="${x.toFixed(1)}" y="${yy.toFixed(1)}" width="13" height="13" rx="2.5" fill="#fff" fill-opacity=".38" stroke="#fff" stroke-opacity=".8" stroke-width="1.2" transform="rotate(${a.toFixed(0)} ${(x + 6).toFixed(1)} ${(yy + 6).toFixed(1)})"/>`; }
  if (spec.ice === 'x') for (let i = 0; i < 22; i++) { const x = l + 3 + r() * (w - 8), yy = surf - 8 + r() * (G.bot - surf + 4), s = 4 + r() * 5; ice += `<path d="M${x.toFixed(1)} ${yy.toFixed(1)} l${s.toFixed(1)} ${(-s * .3).toFixed(1)} l${(s * .4).toFixed(1)} ${s.toFixed(1)} l${(-s * .8).toFixed(1)} ${(s * .5).toFixed(1)} z" fill="#fff" fill-opacity=".5" stroke="#fff" stroke-opacity=".8" stroke-width=".8"/>`; }
  if (spec.ice === 'b') { const s = Math.min(24, w - 12); ice += `<rect x="${60 - s / 2}" y="${surf - 4}" width="${s}" height="${s}" rx="3" fill="#fff" fill-opacity=".4" stroke="#fff" stroke-opacity=".85" stroke-width="1.4"/><path d="M${60 - s / 2 + 3} ${surf} l5 -0" stroke="#fff" stroke-width="2" stroke-opacity=".8"/>`; }
  let bub = '';
  const nb = spec.bub ? 7 : 3;
  for (let i = 0; i < nb; i++) { const x = l + 6 + r() * (w - 12), y0 = G.bot - 6 - r() * 20; bub += `<circle class="bb" style="animation-delay:${(r() * 3).toFixed(1)}s" cx="${x.toFixed(1)}" cy="${y0.toFixed(1)}" r="${(1 + r() * 1.3).toFixed(1)}" fill="#fff" fill-opacity=".7"/>`; }
  return `<g clip-path="url(#gc)">${out}${ice}${bub}<rect class="sheen" x="${l - 30}" y="${G.top}" width="7" height="${G.bot - G.top}" fill="#fff" fill-opacity=".28" transform="skewX(-12)"/></g>`;
}

// ---- garnishes ----
const wheel = (x, y, rind, flesh, r = 9, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot})"><circle r="${r}" fill="${rind}" ${st(1.6)}/><circle r="${r - 2}" fill="${flesh}"/>${[0, 60, 120].map(a => `<path d="M0 0 L${((r - 2) * Math.cos(a * Math.PI / 180)).toFixed(1)} ${((r - 2) * Math.sin(a * Math.PI / 180)).toFixed(1)}" stroke="${rind}" stroke-width=".9"/><path d="M0 0 L${(-(r - 2) * Math.cos(a * Math.PI / 180)).toFixed(1)} ${(-(r - 2) * Math.sin(a * Math.PI / 180)).toFixed(1)}" stroke="${rind}" stroke-width=".9"/>`).join('')}</g>`;
const wedge = (x, y, rind, flesh, rot = -25) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-10 0 A10 10 0 0 0 10 0 Z" fill="${flesh}" ${st(1.6)}/><path d="M-10 0 A10 10 0 0 0 10 0" fill="none" stroke="${rind}" stroke-width="3"/><path d="M-10 0 A10 10 0 0 0 10 0" fill="none" ${st(1.2)}/></g>`;
const twist = (x, y, col) => `<path d="M${x} ${y} q9 -8 3 -15 q-8 -6 -9 4 q1 7 7 4" fill="none" stroke="${INK}" stroke-width="4.6" stroke-linecap="round"/><path d="M${x} ${y} q9 -8 3 -15 q-8 -6 -9 4 q1 7 7 4" fill="none" stroke="${col}" stroke-width="2.6" stroke-linecap="round"/>`;
const cherry = (x, y) => `<path d="M${x} ${y} q3 -10 9 -14" fill="none" ${st(1.4)}/><circle cx="${x}" cy="${y}" r="5" fill="#c4172c" ${st(1.6)}/><circle cx="${x - 1.6}" cy="${y - 1.8}" r="1.3" fill="#fff" fill-opacity=".8"/>`;
const leaf = (x, y, a, col = '#4aa356') => `<ellipse cx="${x}" cy="${y}" rx="4.6" ry="8" transform="rotate(${a} ${x} ${y})" fill="${col}" ${st(1.4)}/>`;
const berry = (x, y, col = '#c2183a') => `<circle cx="${x}" cy="${y}" r="3.6" fill="${col}" ${st(1.3)}/><circle cx="${x - 1}" cy="${y - 1}" r="1" fill="#fff" fill-opacity=".7"/>`;
const flame = (x, y) => `<path class="fl" d="M${x} ${y} q-9 -9 -3 -20 q2 7 6 5 q-1 -8 5 -14 q3 12 3 18 q0 8 -11 11z" fill="#f7a21b" ${st(1.6)}/><path d="M${x - 1} ${y} q-4 -5 0 -11 q4 4 3 11z" fill="#ffe26a"/>`;
const dots = (G, col) => { const [l, r, y] = G.rim; let s = ''; for (let x = l + 1; x <= r - 1; x += 3.2) s += `<circle cx="${x.toFixed(1)}" cy="${y - 1}" r="1.2" fill="${col}"/>`; return s; };

function garnishes(G, spec, id) {
  const [l, r, y] = G.rim, h = hash(id), back = [], front = [];
  const anchors = [[r - 3, y + 1], [l + 3, y + 1], [r - 14, y - 4], [l + 14, y - 4], [60, y - 2]];
  let ai = 0;
  const next = () => anchors[(ai++) % anchors.length];
  const list = spec.gar ? spec.gar.split(',') : [];
  list.forEach((g, i) => {
    const o = ((h >> (i * 3)) & 7) - 3;
    switch (g) {
      case 'lime-wheel': { const [x, yy] = next(); front.push(wheel(x, yy, '#6fae3a', '#d6eb94', 9, o * 6)); break; }
      case 'lemon-wheel': { const [x, yy] = next(); front.push(wheel(x, yy, '#e0c424', '#fbf0a0', 9, o * 6)); break; }
      case 'orange-wheel': { const [x, yy] = next(); front.push(wheel(x, yy, '#ee8a1a', '#fcc46a', 9.5, o * 6)); break; }
      case 'grapefruit': { const [x, yy] = next(); front.push(wheel(x, yy, '#e86f5a', '#f9b3a0', 9, o * 6)); break; }
      case 'lime-wedge': { const [x, yy] = next(); front.push(wedge(x, yy, '#6fae3a', '#d6eb94')); break; }
      case 'lemon-twist': { const [x, yy] = next(); front.push(twist(x, yy - 2, '#f3d422')); break; }
      case 'orange-twist': { const [x, yy] = next(); front.push(twist(x, yy - 2, '#f08a1c')); break; }
      case 'spiral': front.push(`<path d="M58 ${y + 30} q-14 -20 4 -26 q14 -4 10 -14 q-4 -10 -16 -4 q-14 8 -8 22 q8 14 10 40" fill="none" stroke="${INK}" stroke-width="4.6" stroke-linecap="round"/><path d="M58 ${y + 30} q-14 -20 4 -26 q14 -4 10 -14 q-4 -10 -16 -4 q-14 8 -8 22 q8 14 10 40" fill="none" stroke="#f3d422" stroke-width="2.6" stroke-linecap="round"/>`); break;
      case 'cherry': { const k = list.slice(0, i).filter(z => z === 'cherry').length; front.push(cherry(62 + k * 11 + o, y - 3 + (k ? 3 : 0))); break; }
      case 'mint': front.push(`<g transform="translate(${r - 12 + o} ${y - 2})"><path d="M0 0 v-4" ${st(1.4)}/>${leaf(-6, -9, -40)}${leaf(6, -10, 40)}${leaf(0, -14, 0, '#5bb868')}${leaf(-3, -4, -70, '#3f9a4d')}</g>`); break;
      case 'umbrella': { const c = ['#e23a5a', '#2a9bd6', '#f2b21c', '#7a4ac9'][h % 4], x0 = 66 + o; back.push(`<g><path d="M${x0} ${y + 18} L${x0 + 8} ${y - 24}" ${st(2)}/><path d="M${x0 - 8} ${y - 18} Q${x0 + 8} ${y - 36} ${x0 + 24} ${y - 22} Z" fill="${c}" ${st(1.6)}/><path d="M${x0 + 8} ${y - 30} L${x0 + 8} ${y - 21}" stroke="#fff" stroke-width="2.4"/></g>`); break; }
      case 'pineapple': { const [x, yy] = next(); front.push(`<g transform="translate(${x} ${yy})"><path d="M-2 -18 l5 -8 l3 8 l6 -6 l-2 9 l7 -2 l-8 6z" fill="#3f9a4d" ${st(1.3)}/><path d="M-8 -2 Q0 -18 10 -2 L7 8 L-5 8 Z" fill="#f5d23a" ${st(1.6)}/><path d="M-3 0 v6 M2 -2 v8" stroke="#d9a915" stroke-width="1"/></g>`); break; }
      case 'straw': { const k = list.slice(0, i).filter(z => z === 'straw').length, cc = ['#e23a5a', '#2a9bd6'][(h + k) % 2], x0 = 58 + k * 6; back.push(`<g><path d="M${x0} ${G.bot - 16} L${x0 + 16 + k * 3} ${y - 18}" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M${x0} ${G.bot - 16} L${x0 + 16 + k * 3} ${y - 18}" stroke="${cc}" stroke-width="3" stroke-linecap="round" stroke-dasharray="4 3"/></g>`); break; }
      case 'salt': front.push(dots(G, '#fff')); break;
      case 'coconut-rim': front.push(dots(G, '#fff8e6')); break;
      case 'olive': front.push(`<path d="M${r - 20} ${y + 6} L${r - 4} ${y - 14}" ${st(1.6)}/><circle cx="${r - 6}" cy="${y - 11}" r="4.6" fill="#8aa83a" ${st(1.5)}/><circle cx="${r - 6}" cy="${y - 11}" r="1.5" fill="#d23a2a"/>`); break;
      case 'cinnamon': front.push(`<path d="M56 ${y + 6} L74 ${y - 22}" stroke="${INK}" stroke-width="5.4" stroke-linecap="round"/><path d="M56 ${y + 6} L74 ${y - 22}" stroke="#a8683a" stroke-width="3.2" stroke-linecap="round"/><path d="M62 ${y + 4} L82 ${y - 14}" stroke="${INK}" stroke-width="5.4" stroke-linecap="round"/><path d="M62 ${y + 4} L82 ${y - 14}" stroke="#bb7a47" stroke-width="3.2" stroke-linecap="round"/>`); break;
      case 'nutmeg': { let s = ''; for (let k = 0; k < 9; k++) s += `<circle cx="${(l + 8 + ((h >> k) & 7) * ((r - l - 16) / 7)).toFixed(1)}" cy="${y + G.fill - 1 + (k % 3)}" r="1" fill="#6b3f1d"/>`; front.push(s); break; }
      case 'beans': front.push([-6, 0, 6].map((dx, k) => `<ellipse cx="${60 + dx}" cy="${y + G.fill + 1 + (k === 1 ? -2 : 0)}" rx="3" ry="2" fill="#2a1710" ${st(1)} transform="rotate(${k * 30 - 30} ${60 + dx} ${y + G.fill})"/>`).join('')); break;
      case 'flame': front.push(flame(60 + o * 3, y - 2)); break;
      case 'cucumber': front.push(`<g transform="translate(${l + 4} ${y + 1})"><circle r="7.5" fill="#6fae5a" ${st(1.5)}/><circle r="5" fill="#d6ecb0"/><circle cx="1" r="1" fill="#6fae5a"/></g>`); break;
      case 'celery': back.push(`<path d="M62 ${G.bot - 10} L70 ${y - 22}" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M62 ${G.bot - 10} L70 ${y - 22}" stroke="#9ed06a" stroke-width="3.6" stroke-linecap="round"/>${leaf(70, y - 28, 20, '#5bb85a')}${leaf(76, y - 26, 60, '#6cc462')}`); break;
      case 'berries': { const [x, yy] = next(); front.push(berry(x - 3, yy - 3) + berry(x + 3, yy - 5, '#9c1236') + berry(x, yy + 1)); break; }
      case 'orchid': { const [x, yy] = next(); front.push(`<g transform="translate(${x} ${yy - 4})">${[0, 72, 144, 216, 288].map(a => `<ellipse cy="-5" rx="3.6" ry="5.6" transform="rotate(${a})" fill="#b36ad6" ${st(1.2)}/>`).join('')}<circle r="2.2" fill="#ffe27a"/></g>`); break; }
      case 'ginger': { const [x, yy] = next(); front.push(`<path d="M${x - 8} ${yy} q2 -8 9 -6 q7 1 6 8 q-3 7 -10 5 q-5 -2 -5 -7z" fill="#e8c56a" ${st(1.5)}/>`); break; }
      case 'lime-shell': front.push(`<g transform="translate(${l + 4} ${y + 2})"><path d="M-10 0 A10 10 0 0 0 10 0 Z" fill="#9fd04a" ${st(1.6)}/><path d="M-7 0 A7 7 0 0 0 7 0 Z" fill="#e1f0a0"/></g>`); break;
      case 'whip': front.push(`<path d="M${l + 6} ${y + 4} q4 -12 14 -10 q4 -12 16 -6 q14 -4 14 8 q6 2 4 8 z" fill="#fffaf0" ${st(1.6)}/>`); break;
      case 'drizzle': front.push(`<path d="M${l + 5} ${y + 12} l14 8 l-14 8 l16 8 l-14 8" fill="none" stroke="#4a2a1a" stroke-width="2.2"/>`); break;
      case 'paper-plane': { const [x, yy] = next(); front.push(`<g transform="translate(${x - 4} ${yy - 6}) rotate(-20)"><path d="M0 0 L22 -5 L9 6 Z" fill="#fff" ${st(1.4)}/><path d="M9 6 L10 -1 L22 -5" fill="#dfe8f0" ${st(1.2)}/></g>`); break; }
    }
  });
  return { back: back.join(''), front: front.join('') };
}

function tikiFace(id) {
  const h = hash(id), e = 14 + (h % 3), col = ['#f2d6a2', '#fff', '#ffe27a'][h % 3];
  return `<path d="M39 52 Q60 57 81 52" fill="none" stroke="#5a381d" stroke-width="1.4"/><path d="M40 82 Q60 88 80 82" fill="none" stroke="#5a381d" stroke-width="1.4"/><path d="M45 50 l8 6 M75 50 l-8 6" stroke="${INK}" stroke-width="2.4"/><circle cx="51" cy="${e + 46}" r="4.6" fill="${col}" ${st(1.5)}/><circle cx="69" cy="${e + 46}" r="4.6" fill="${col}" ${st(1.5)}/><circle cx="51" cy="${e + 46}" r="1.8" fill="${INK}"/><circle cx="69" cy="${e + 46}" r="1.8" fill="${INK}"/><path d="M60 ${e + 48} l-4 10 h8z" fill="#6b4524" ${st(1.4)}/><path d="M50 74 Q60 82 70 74 Q60 70 50 74z" fill="#7a1f1f" ${st(1.6)}/><path d="M54 74 v3 M60 73 v4 M66 74 v3" stroke="#fff" stroke-width="1.6"/>`;
}

export function drinkSvg(id, spec) {
  const G = GL[spec.g];
  const base = id.split('-')[1], S = SPIRITS[base], h = hash(id), rot = (h % 30);
  const layers = spec.l.split(',').filter(Boolean);
  const top = C[layers[0]] ?? layers[0];
  let body = '';
  const gar = garnishes(G, spec, id);
  if (G.solid) {
    const fill = G.copper ? '#cd7b47' : G.silver ? '#cfd8dc' : G.coco ? '#8a5a32' : '#8f5c33';
    let extra = '';
    if (G.copper) extra = `<path d="M43 54 h33 M44 76 h31" stroke="#8a4a22" stroke-width="2"/><path d="M47 42 v44" stroke="#fff" stroke-opacity=".45" stroke-width="3"/><path d="M79 48 Q98 48 96 66 Q94 80 77 80" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/><path d="M79 48 Q98 48 96 66 Q94 80 77 80" fill="none" stroke="#cd7b47" stroke-width="3" stroke-linecap="round"/>`;
    if (G.silver) extra = `<path d="M44 60 h32 M45 74 h30" stroke="#8fa0a8" stroke-width="1.6"/><path d="M48 48 l-1 40" stroke="#fff" stroke-opacity=".7" stroke-width="3"/><ellipse cx="60" cy="94" rx="15" ry="3" fill="#cfd8dc" ${st()}/>`;
    if (G.coco) extra = `<path d="M36 62 q4 4 2 10 M84 62 q-4 4 -2 10 M46 80 q2 6 8 8 M76 80 q-2 6 -8 8" stroke="#5a381d" stroke-width="1.4" fill="none"/>`;
    if (!G.copper && !G.silver && !G.coco) extra = tikiFace(id);
    body = `${gar.back}<path d="${G.body}" fill="${fill}" ${st()}/>${extra}<ellipse cx="60" cy="${G.top + 1}" rx="${(G.rim[1] - G.rim[0]) / 2 - (G.coco ? 0 : 0)}" ry="4.5" fill="${G.silver ? '#e9f6ff' : top}" ${st(1.8)}/>`;
    if (G.silver) body += spec.ice === 'x' || true ? `<path d="M40 44 q4 -14 20 -14 q16 0 20 14 z" fill="#e9f6ff" ${st(1.8)}/>${[0, 1, 2, 3, 4, 5].map(k => `<circle cx="${46 + k * 6}" cy="${40 - (k % 2) * 4}" r="1.6" fill="#fff" stroke="#9ec9e0" stroke-width=".6"/>`).join('')}` : '';
    body += gar.front;
  } else {
    body = `${gar.back}${G.pre ?? ''}<clipPath id="gc"><path d="${G.clip}"/></clipPath><path d="${G.clip}" fill="${GLASSTINT}" fill-opacity=".35"/>${drawLiquid(G, spec, id)}<path d="${G.clip}" fill="none" ${st()}/>${G.extra ?? ''}<path d="${G.rim[0] + 3} ${G.top + 3}" fill="none"/><path d="M${G.rim[0] + 3} ${G.top + 4} L${G.rim[0] + 4} ${G.top + 16}" stroke="#fff" stroke-opacity=".6" stroke-width="2"/>${gar.front}`;
  }
  const rays = Array.from({ length: 12 }, (_, i) => { const a = (i * 30 + rot) * Math.PI / 180, a2 = a + .13; return `<path d="M60 56 L${(60 + 120 * Math.cos(a)).toFixed(1)} ${(56 + 120 * Math.sin(a)).toFixed(1)} L${(60 + 120 * Math.cos(a2)).toFixed(1)} ${(56 + 120 * Math.sin(a2)).toFixed(1)} Z" fill="#fff" fill-opacity=".1"/>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 104" width="120" height="104"><style>.bb{animation:rise 3.2s linear infinite}.sheen{animation:sw 4.5s ease-in-out infinite}.fl{transform-box:fill-box;transform-origin:50% 100%;animation:fk .7s ease-in-out infinite alternate}@keyframes rise{from{transform:translateY(0);opacity:.9}to{transform:translateY(-16px);opacity:0}}@keyframes sw{0%,60%{transform:skewX(-12deg) translateX(0)}100%{transform:skewX(-12deg) translateX(70px)}}@keyframes fk{to{transform:scale(1.12,.92)}}@media (prefers-reduced-motion:reduce){.bb,.sheen,.fl{animation:none}}</style><defs><radialGradient id="bgg" cx=".5" cy=".5" r=".75"><stop offset="0" stop-color="${S.color === '#2a1f27' ? '#6a4c5f' : S.bg}" stop-opacity=".75"/><stop offset="1" stop-color="${S.bg}"/></radialGradient></defs><rect width="120" height="104" fill="url(#bgg)"/>${rays}<circle cx="60" cy="58" r="40" fill="#fff" fill-opacity=".1"/><rect x="2.5" y="2.5" width="115" height="99" fill="none" stroke="#e9c97a" stroke-width="1.2" stroke-opacity=".7"/><ellipse cx="60" cy="96" rx="30" ry="3.2" fill="#000" fill-opacity=".22"/>${body}</svg>`;
}

// ---- spirit bottle icons (64x64) ----
export function spiritSvg(key) {
  const S = SPIRITS[key], f = S.ink, d = key === 'white' ? '#e9f2f8' : key === 'black' ? '#2a1f27' : key === 'gold' ? '#fff0c0' : S.color;
  const o = key === 'white' ? '#2a4560' : key === 'gold' ? '#4a2f08' : INK;
  const sh = {
    black: `<rect x="27" y="4" width="10" height="8" rx="2" fill="${f}" stroke="${o}" stroke-width="2"/><path d="M28 12 h8 v8 Q52 28 52 44 Q52 59 32 59 Q12 59 12 44 Q12 28 28 20 Z" fill="${f}" stroke="${o}" stroke-width="2.4" stroke-linejoin="round"/><rect x="19" y="34" width="26" height="14" rx="2" fill="${d}"/><path d="M27 37 l10 8 M37 37 l-10 8" stroke="${f}" stroke-width="2.4"/>`,
    white: `<rect x="27" y="3" width="10" height="7" rx="2" fill="${f}" stroke="${o}" stroke-width="2"/><path d="M28 10 h8 v6 q5 3 5 8 v32 q0 4 -4 4 h-14 q-4 0 -4 -4 v-32 q0 -5 5 -8 z" fill="${f}" stroke="${o}" stroke-width="2.4" stroke-linejoin="round"/><rect x="22" y="30" width="20" height="18" rx="2" fill="${d}"/><path d="M32 33 v12 M26.5 36 l11 6 M37.5 36 l-11 6" stroke="${f}" stroke-width="1.8" stroke-linecap="round"/>`,
    red: `<path d="M25 3 h14 l2 9 h-18 z" fill="${f}" stroke="${o}" stroke-width="2.2" stroke-linejoin="round"/><rect x="27" y="12" width="10" height="8" fill="${f}" stroke="${o}" stroke-width="2.2"/><path d="M14 22 h36 l3 4 v28 q0 5 -5 5 h-32 q-5 0 -5 -5 v-28 z" fill="${f}" stroke="${o}" stroke-width="2.4" stroke-linejoin="round"/><path d="M32 30 l9 9 l-9 9 l-9 -9 z" fill="${d}"/>`,
    blue: `<circle cx="32" cy="7" r="4.5" fill="${f}" stroke="${o}" stroke-width="2"/><path d="M28 11 h8 v10 Q54 28 54 44 Q54 59 32 59 Q10 59 10 44 Q10 28 28 21 Z" fill="${f}" stroke="${o}" stroke-width="2.4" stroke-linejoin="round"/><path d="M32 52 L24 36 M32 52 L40 36 M32 52 V32 M32 52 L18 44 M32 52 L46 44" stroke="${d}" stroke-width="2.6" stroke-linecap="round"/>`,
    green: `<rect x="26" y="3" width="12" height="7" rx="1.5" fill="${f}" stroke="${o}" stroke-width="2"/><path d="M27 10 h10 v8 L49 26 v30 q0 4 -4 4 h-26 q-4 0 -4 -4 v-30 l12 -8 z" fill="${f}" stroke="${o}" stroke-width="2.4" stroke-linejoin="round"/><circle cx="26" cy="42" r="3.6" fill="${d}"/><circle cx="38" cy="42" r="3.6" fill="${d}"/><circle cx="32" cy="34" r="3.6" fill="${d}"/>`,
    gold: `<path d="M30 3 h4 l3 15 h-10 z" fill="${f}" stroke="${o}" stroke-width="2.2" stroke-linejoin="round"/><path d="M26 18 h12 l7 8 v28 q0 6 -6 6 h-14 q-6 0 -6 -6 v-28 z" fill="${f}" stroke="${o}" stroke-width="2.4" stroke-linejoin="round"/><path d="M32 30 q-7 9 0 14 q7 -5 0 -14z" fill="#e3a91f" stroke="${o}" stroke-width="1.4"/>`,
  }[key];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">${sh}</svg>`;
}

// ---- patron portraits (100x120) ----
export function portraitSvg(p) {
  const { skin, hair, hs, hat, fh, gl, coat, acc, bg } = p;
  const skinD = skin, shade = '#00000022';
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120" width="100" height="120"><defs><linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="#2b1c15" stop-opacity=".55"/></linearGradient></defs><rect width="100" height="120" fill="url(#pg)"/><path d="M0 120 V60 Q50 -10 100 60 V120Z" fill="#fff" fill-opacity=".14"/>`;
  s += `<path d="M6 120 Q8 86 34 80 L66 80 Q92 86 94 120Z" fill="${coat}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`;
  s += `<path d="M38 80 L50 100 L62 80 Z" fill="#f6efe0" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/><rect x="43" y="68" width="14" height="14" fill="${skinD}" stroke="${INK}" stroke-width="2"/>`;
  if (hs === 'long') s += `<path d="M26 50 Q22 90 30 96 L38 90 L36 50Z M74 50 Q78 90 70 96 L62 90 L64 50Z" fill="${hair}" stroke="${INK}" stroke-width="2"/>`;
  if (hs === 'bun') s += `<circle cx="50" cy="17" r="9" fill="${hair}" stroke="${INK}" stroke-width="2"/>`;
  s += `<ellipse cx="30" cy="52" rx="4" ry="6" fill="${skin}" stroke="${INK}" stroke-width="2"/><ellipse cx="70" cy="52" rx="4" ry="6" fill="${skin}" stroke="${INK}" stroke-width="2"/>`;
  s += `<ellipse cx="50" cy="50" rx="20" ry="24" fill="${skin}" stroke="${INK}" stroke-width="2.4"/>`;
  if (hs === 'short' || hs === 'long' || hs === 'bun') s += `<path d="M29 46 Q28 24 50 24 Q72 24 71 46 Q64 34 50 34 Q36 34 29 46Z" fill="${hair}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
  if (hs === 'curly') s += [30, 38, 46, 54, 62, 70].map((x, i) => `<circle cx="${x}" cy="${i % 2 ? 30 : 34}" r="7" fill="${hair}" stroke="${INK}" stroke-width="1.8"/>`).join('');
  if (hs === 'bald') s += `<path d="M30 46 Q29 36 33 32 M70 46 Q71 36 67 32" fill="none" stroke="${hair}" stroke-width="5" stroke-linecap="round"/>`;
  s += `<path d="M38 46 q4 -3 8 0 M54 46 q4 -3 8 0" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/><circle cx="42" cy="51" r="2.2" fill="${INK}"/><circle cx="58" cy="51" r="2.2" fill="${INK}"/><path d="M50 52 q-3 7 1 8" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/><circle cx="36" cy="60" r="3.4" fill="#e0655a" fill-opacity=".35"/><circle cx="64" cy="60" r="3.4" fill="#e0655a" fill-opacity=".35"/>`;
  if (fh === 'beard') s += `<path d="M31 56 Q34 82 50 82 Q66 82 69 56 Q62 70 50 70 Q38 70 31 56Z" fill="${hair}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
  if (fh === 'goatee') s += `<path d="M44 70 Q50 84 56 70 Q50 73 44 70Z" fill="${hair}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
  s += fh === 'mustache' ? `<path d="M50 65 Q42 60 34 66 Q40 70 50 67 Q60 70 66 66 Q58 60 50 65Z" fill="${hair}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>` : `<path d="M43 67 Q50 72 57 67" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`;
  if (gl === 'round') s += `<circle cx="42" cy="51" r="6.5" fill="#fff" fill-opacity=".25" stroke="${INK}" stroke-width="1.8"/><circle cx="58" cy="51" r="6.5" fill="#fff" fill-opacity=".25" stroke="${INK}" stroke-width="1.8"/><path d="M48.5 50 h3" stroke="${INK}" stroke-width="1.8"/>`;
  if (gl === 'monocle') s += `<circle cx="58" cy="51" r="7" fill="#fff" fill-opacity=".25" stroke="#d4a62a" stroke-width="2"/><path d="M63 57 Q70 70 66 88" fill="none" stroke="#d4a62a" stroke-width="1.2"/>`;
  const hatc = coat;
  if (hat === 'tophat') s += `<rect x="34" y="2" width="32" height="26" rx="2" fill="#22201f" stroke="${INK}" stroke-width="2"/><rect x="34" y="18" width="32" height="5" fill="#a02a3a"/><rect x="24" y="26" width="52" height="7" rx="3" fill="#22201f" stroke="${INK}" stroke-width="2"/>`;
  if (hat === 'bowler') s += `<path d="M32 32 Q32 10 50 10 Q68 10 68 32 Z" fill="#3a2f2a" stroke="${INK}" stroke-width="2"/><rect x="24" y="30" width="52" height="6" rx="3" fill="#3a2f2a" stroke="${INK}" stroke-width="2"/>`;
  if (hat === 'beret') s += `<path d="M28 32 Q26 12 52 12 Q76 12 72 32 Q50 24 28 32Z" fill="#b02a45" stroke="${INK}" stroke-width="2"/><path d="M52 12 v-5" stroke="${INK}" stroke-width="3"/>`;
  if (hat === 'captain') s += `<path d="M28 32 Q28 8 50 8 Q72 8 72 32 Z" fill="#f4f0e4" stroke="${INK}" stroke-width="2"/><path d="M28 30 Q50 40 72 30 L72 34 Q50 44 28 34Z" fill="#1d2f55" stroke="${INK}" stroke-width="2"/><circle cx="50" cy="22" r="4" fill="#d4a62a" stroke="${INK}" stroke-width="1.4"/>`;
  if (hat === 'flat') s += `<path d="M28 32 Q30 14 56 16 Q74 18 72 32 Z" fill="#6b6a55" stroke="${INK}" stroke-width="2"/><path d="M28 32 H80 Q82 36 72 36 H28Z" fill="#5a5946" stroke="${INK}" stroke-width="2"/>`;
  if (hat === 'sombrero') s += `<path d="M36 32 Q36 8 50 8 Q64 8 64 32Z" fill="#d9b25a" stroke="${INK}" stroke-width="2"/><ellipse cx="50" cy="32" rx="40" ry="7" fill="#d9b25a" stroke="${INK}" stroke-width="2"/><path d="M36 28 H64" stroke="#a02a2a" stroke-width="3"/>`;
  if (acc === 'bowtie') s += `<path d="M50 82 l-10 -5 v10z M50 82 l10 -5 v10z" fill="#c8382a" stroke="${INK}" stroke-width="1.8"/>`;
  if (acc === 'cravat') s += `<path d="M42 80 L50 96 L58 80 Q50 86 42 80Z" fill="#e8c46a" stroke="${INK}" stroke-width="1.8"/>`;
  if (acc === 'apron') s += `<path d="M30 120 L34 94 L66 94 L70 120Z" fill="#e8dcc0" stroke="${INK}" stroke-width="2"/><path d="M34 94 L42 82 M66 94 L58 82" stroke="${INK}" stroke-width="2"/>`;
  if (acc === 'sash') s += `<path d="M14 100 L70 84 L76 94 L20 112Z" fill="#c8a23a" stroke="${INK}" stroke-width="2"/>`;
  if (acc === 'grapes') s += `<g>${[[72, 98], [80, 98], [76, 105], [68, 105], [84, 105], [76, 112]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.4" fill="#6a2e8a" stroke="${INK}" stroke-width="1.5"/>`).join('')}<path d="M76 92 q4 -6 8 -4" stroke="#3f9a4d" stroke-width="2.4" fill="none"/></g>`;
  if (acc === 'sprig') s += `<g transform="translate(74 100)"><path d="M0 12 q0 -14 6 -22" stroke="#3f9a4d" stroke-width="2.4" fill="none"/>${[[2, 2, -40], [6, -6, 40], [4, 6, 30]].map(([x, y, a]) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="6" transform="rotate(${a} ${x} ${y})" fill="#5bb868" stroke="${INK}" stroke-width="1.3"/>`).join('')}<circle cx="-4" cy="6" r="2.8" fill="#6a8ac9" stroke="${INK}" stroke-width="1.2"/></g>`;
  if (acc === 'magnifier') s += `<g transform="translate(68 94)"><circle r="9" fill="#fff" fill-opacity=".35" stroke="#d4a62a" stroke-width="3"/><path d="M6 8 L16 20" stroke="#6b4a2a" stroke-width="4" stroke-linecap="round"/></g>`;
  return s + `<rect x="1.5" y="1.5" width="97" height="117" fill="none" stroke="#e9c97a" stroke-width="2"/></svg>`;
}

export const tokenFrameSvg = () => '';

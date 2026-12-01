// Procedural card art for Council, Leader and Legacy cards: seeded ink-and-watercolour figures drawn as inline SVG
// and cached as data URLs. Action cards carry no art.
import { RES_INFO } from './art.js';

const hashStr = (s) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const seeded = (s) => { let x = hashStr(s) || 1; return () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296); };
const INK = '#17120e', PAPER = '#f2ecdf';
const ROBES = { governance: ['#5b7fb0', '#d8cdb0', '#7f6aa8'], warfare: ['#b4523a', '#d9893a', '#8c3a2e'], industry: ['#c9a24a', '#d9893a', '#8a6a3e'], transit: ['#4f9ea0', '#8ea06a', '#3f7f7a'], council: ['#8a5a8c', '#c9a24a', '#4f9ea0', '#b4523a'], leader: ['#d9893a', '#4f9ea0', '#8a5a8c', '#b4523a', '#5b7fb0'] };
const SKINS = ['#a8c98a', '#e2b6a0', '#9fc2d6', '#c7a6d8', '#e3d28a', '#b9b2a6'];
const artCache = {};
function art(key, o = {}) {
  if (artCache[key]) return artCache[key];
  const R = seeded(key), pick = (a) => a[Math.floor(R() * a.length)], n1 = (v) => v.toFixed(1);
  const robe = o.robe || pick(ROBES[o.pal || 'council']), skin = pick(SKINS), head = o.head ?? Math.floor(R() * 8), cx = 50 + (R() - 0.5) * 6;
  const st = `stroke="${INK}" stroke-linejoin="round" stroke-linecap="round"`;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 90" preserveAspectRatio="xMidYMid slice"><defs>
<filter id="w" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".06" numOctaves="2" seed="${Math.floor(R() * 99)}"/><feDisplacementMap in="SourceGraphic" scale="2.4"/></filter>
<filter id="wc"><feTurbulence type="fractalNoise" baseFrequency=".08" numOctaves="3" seed="${Math.floor(R() * 99)}"/><feColorMatrix type="matrix" values="0 0 0 0 .45 0 0 0 0 .38 0 0 0 0 .32 0 0 0 1.1 -.35"/><feComposite in2="SourceAlpha" operator="in" result="t"/><feBlend in="SourceGraphic" in2="t" mode="multiply"/></filter>
<linearGradient id="g" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="${robe}" stop-opacity=".75"/><stop offset=".55" stop-color="${robe}"/><stop offset="1" stop-color="${pick(['#3a5a8a', '#6a3a2a', '#2f5a52', '#5a3a5a'])}" stop-opacity=".9"/></linearGradient></defs>
<rect width="100" height="90" fill="#221c17"/>`;
  for (let i = 0; i < 17; i++) s += `<circle cx="50" cy="58" r="${6 + i * 4.6}" fill="none" stroke="#3d342b" stroke-width="${n1(0.5 + R() * 0.5)}" stroke-dasharray="${n1(4 + R() * 14)} ${n1(1.5 + R() * 5)}" transform="rotate(${Math.floor(R() * 360)} 50 58)"/>`;
  for (let i = 0; i < 16; i++) { const x = R() * 100, y = 12 + R() * 76, k = 0.8 + R() * 1.1; s += R() < 0.6 ? `<path d="M${n1(x)} ${n1(y - k)}v${n1(2 * k)}M${n1(x - k)} ${n1(y)}h${n1(2 * k)}" stroke="${PAPER}" stroke-width=".55"/>` : `<circle cx="${n1(x)}" cy="${n1(y)}" r=".45" fill="${PAPER}"/>`; }
  s += `<g filter="url(#w)">`;
  // robe, folds, hatching
  const robeD = `M${n1(cx - 11)} 46Q${n1(cx - 15)} 70 ${n1(cx - 22)} 92L${n1(cx + 22)} 92Q${n1(cx + 15)} 70 ${n1(cx + 11)} 46Z`;
  s += `<path d="${robeD}" fill="url(#g)" filter="url(#wc)"/>`;
  for (let i = 0; i < 9; i++) { const x = cx - 10 + R() * 20; s += `<path d="M${n1(x)} ${n1(50 + R() * 6)}q${n1((R() - 0.5) * 5)} 16 ${n1((x - cx) * 0.5 + (R() - 0.5) * 4)} 34" fill="none" ${st} stroke-width="${n1(0.35 + R() * 0.4)}" opacity=".75"/>`; }
  for (let i = 0; i < 8; i++) { const y = 60 + i * 3.6, x = cx + 9 + i * 1.1; s += `<path d="M${n1(x)} ${n1(y)}l3 -2.2" ${st} stroke-width=".45"/>`; }
  s += `<path d="${robeD}" fill="none" ${st} stroke-width="1.3"/><ellipse cx="${n1(cx)}" cy="46" rx="11.5" ry="3.2" fill="${robe}" ${st} stroke-width="1.1"/>`;
  // arm + hand + prop
  const hx = cx + 22, hy = 61;
  s += `<path d="M${n1(cx + 10)} 53q8 3 ${n1(hx - cx - 10)} ${hy - 53}" fill="none" ${st} stroke-width="7.6"/><path d="M${n1(cx + 10)} 53q8 3 ${n1(hx - cx - 10)} ${hy - 53}" fill="none" stroke="${robe}" stroke-width="5.2" stroke-linecap="round"/>`;
  const P = {
    stamp: `<rect x="${n1(hx - 2)}" y="${hy - 13}" width="4" height="9" rx="1.6" fill="#7a4a2a" ${st}/><rect x="${n1(hx - 5.5)}" y="${hy - 5}" width="11" height="4.5" rx="1" fill="#c0432f" ${st}/>`,
    blaster: `<path d="M${n1(hx - 4)} ${hy - 4}h15v5h-9l-2 6h-4z" fill="#9aa3ad" ${st}/><circle cx="${n1(hx + 12)}" cy="${hy - 1.5}" r="2.4" fill="#d2412f" ${st}/><path d="M${n1(hx + 16)} ${hy - 4}l4 -2M${n1(hx + 16)} ${hy}l4 1.5" ${st} stroke-width=".7"/>`,
    wrench: `<path d="M${n1(hx - 2)} ${hy + 2}l9 -14" ${st} stroke-width="3.6"/><path d="M${n1(hx - 2)} ${hy + 2}l9 -14" stroke="#9aa3ad" stroke-width="2"/><circle cx="${n1(hx + 7.5)}" cy="${hy - 13}" r="3.6" fill="#9aa3ad" ${st}/><circle cx="${n1(hx + 8.5)}" cy="${hy - 14.5}" r="1.6" fill="#221c17"/>`,
    rocket: `<g transform="rotate(-35 ${n1(hx + 3)} ${hy - 6})"><path d="M${n1(hx + 3)} ${hy - 18}q5 6 3 14h-6q-2 -8 3 -14z" fill="${PAPER}" ${st}/><circle cx="${n1(hx + 3)}" cy="${hy - 10}" r="1.6" fill="#4f9ea0" ${st} stroke-width=".7"/><path d="M${n1(hx)} ${hy - 4}l-2.5 3h3M${n1(hx + 6)} ${hy - 4}l2.5 3h-3" fill="#c0432f" ${st} stroke-width=".7"/><path d="M${n1(hx + 1.5)} ${hy - 3.5}q1.5 5 3 0" fill="#f0a030" ${st} stroke-width=".6"/></g>`,
    dish: `<path d="M${n1(hx)} ${hy}l3 -8" ${st} stroke-width="1.4"/><path d="M${n1(hx - 5)} ${hy - 14}a8 8 0 0 0 14 6z" fill="#d8cdb0" ${st}/><path d="M${n1(hx + 2)} ${hy - 11}l5 -5M${n1(hx + 9)} ${hy - 18}q3 3 0 6M${n1(hx + 11)} ${hy - 21}q5 5 0 11" fill="none" ${st} stroke-width=".7"/>`,
    crate: `<rect x="${n1(hx - 6)}" y="${hy - 12}" width="12" height="11" fill="${o.pc || '#c9a24a'}" ${st}/><path d="M${n1(hx - 6)} ${hy - 12}l12 11M${n1(hx + 6)} ${hy - 12}l-12 11" ${st} stroke-width=".7" opacity=".7"/>`,
    staff: `<path d="M${n1(hx)} ${hy + 22}l2 -40" ${st} stroke-width="2.6"/><path d="M${n1(hx)} ${hy + 22}l2 -40" stroke="#8a6a3e" stroke-width="1.3"/><circle cx="${n1(hx + 2.2)}" cy="${hy - 20}" r="4" fill="${o.pc || '#9fe4ff'}" ${st}/><circle cx="${n1(hx + 1)}" cy="${hy - 21.5}" r="1.2" fill="#fff"/>`,
  };
  s += P[o.prop] || '';
  s += `<circle cx="${n1(hx)}" cy="${hy}" r="2.8" fill="${skin}" ${st} stroke-width=".9"/>`;
  // heads
  const eye = (x, y, r = 2.2) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" fill="#fff" ${st} stroke-width=".8"/><circle cx="${n1(x + (R() - 0.5) * r)}" cy="${n1(y + R() * r * 0.5)}" r="${n1(r * 0.45)}" fill="${INK}"/>`;
  const H = [
    () => { const n = 2 + Math.floor(R() * 3); let e = ''; for (let i = 0; i < n; i++) e += `<circle cx="${n1(cx + (i - (n - 1) / 2) * 7)}" cy="36.5" r="2.1" fill="#d2412f" stroke="${PAPER}" stroke-width=".9"/>`; return `<rect x="${n1(cx - 3)}" y="38" width="6" height="8" fill="#2a221c"/><path d="M${n1(cx)} 30v-10" ${st} stroke-width="1"/><circle cx="${n1(cx)}" cy="19.5" r="1.6" fill="${PAPER}" ${st} stroke-width=".7"/><ellipse cx="${n1(cx)}" cy="36" rx="20" ry="6.5" fill="#e8e2d4" ${st} stroke-width="1.2"/><rect x="${n1(cx - 16)}" y="34" width="32" height="5" fill="#2a221c"/>${e}`; },
    () => `<circle cx="${n1(cx)}" cy="31" r="13.5" fill="#bfe3e6" fill-opacity=".3" ${st} stroke-width="1.2"/><ellipse cx="${n1(cx)}" cy="37" rx="6" ry="4.5" fill="${skin}" ${st} stroke-width=".8"/><path d="M${n1(cx - 2)} 33l-2 -6M${n1(cx + 2)} 33l2 -6" ${st} stroke-width=".8"/>${eye(cx - 4, 26.5, 1.6)}${eye(cx + 4, 26.5, 1.6)}<path d="M${n1(cx - 2)} 38.5q2 1.5 4 0" fill="none" ${st} stroke-width=".7"/><path d="M${n1(cx - 9)} 25q3 -6 9 -7" fill="none" stroke="#fff" stroke-width="1.3" opacity=".8"/>`,
    () => `<circle cx="${n1(cx)}" cy="33" r="12.5" fill="${skin}" ${st} stroke-width="1.2"/>${eye(cx, 30.5, 5.5)}<path d="M${n1(cx - 5)} 39q5 4 10 0" fill="none" ${st} stroke-width="1"/><path d="M${n1(cx + 2)} 40.5q1 4.5 3.5 3" fill="#d2412f" ${st} stroke-width=".6"/>`,
    () => { let t = ''; for (let i = 0; i < 4; i++) { const x = cx - 9 + i * 6; t += `<path d="M${n1(x)} 36q${i < 2 ? -4 : 4} 7 0 12q-3 4 1.5 7" fill="none" ${st} stroke-width="4"/><path d="M${n1(x)} 36q${i < 2 ? -4 : 4} 7 0 12q-3 4 1.5 7" fill="none" stroke="${skin}" stroke-width="2.4" stroke-linecap="round"/>`; } return `${t}<path d="M${n1(cx - 12)} 39Q${n1(cx - 13)} 16 ${n1(cx)} 16Q${n1(cx + 13)} 16 ${n1(cx + 12)} 39Z" fill="${skin}" ${st} stroke-width="1.2"/>${eye(cx - 4.5, 30)}${eye(cx + 4.5, 30)}`; },
    () => `<circle cx="${n1(cx)}" cy="37" r="9" fill="${skin}" ${st} stroke-width="1.1"/><path d="M${n1(cx - 11)} 31L${n1(cx + (R() - 0.5) * 12)} 5L${n1(cx + 11)} 31Z" fill="${pick(['#c0432f', '#5b7fb0', '#c9a24a', '#8a5a8c'])}" ${st} stroke-width="1.1"/><path d="M${n1(cx - 10)} 30h20" ${st} stroke-width="2"/><circle cx="${n1(cx - 4.2)}" cy="36" r="3.4" fill="#9fd0e0" ${st} stroke-width="1.2"/><circle cx="${n1(cx + 4.2)}" cy="36" r="3.4" fill="#9fd0e0" ${st} stroke-width="1.2"/><path d="M${n1(cx - 4)} 42q4 2.5 8 0" fill="none" ${st} stroke-width=".9"/>`,
    () => `<path d="M${n1(cx + 4)} 22l3 -6l-4 -3" fill="none" ${st} stroke-width="1"/><circle cx="${n1(cx + 3)}" cy="13" r="1.4" fill="#d2412f" ${st} stroke-width=".6"/><rect x="${n1(cx - 10)}" y="22" width="20" height="19" rx="2.5" fill="#a9b0b6" ${st} stroke-width="1.2"/><rect x="${n1(cx - 7)}" y="27" width="5" height="3.4" fill="#f0d040" ${st} stroke-width=".7"/><rect x="${n1(cx + 2)}" y="27" width="5" height="3.4" fill="#f0d040" ${st} stroke-width=".7"/><path d="M${n1(cx - 7)} 36q3.5 -3 7 0q3.5 -3 7 0" fill="none" ${st} stroke-width="1.8"/><path d="M${n1(cx - 10)} 31h-3M${n1(cx + 10)} 31h3" ${st} stroke-width="1.4"/>`,
    () => `<path d="M${n1(cx)} 46q-5 -10 2 -18" fill="none" ${st} stroke-width="6.4"/><path d="M${n1(cx)} 46q-5 -10 2 -18" fill="none" stroke="${skin}" stroke-width="4.4" stroke-linecap="round"/><circle cx="${n1(cx + 2)}" cy="25" r="7" fill="${skin}" ${st} stroke-width="1.1"/><path d="M${n1(cx + 8)} 23l15 3.5l-15 3z" fill="#e0a030" ${st} stroke-width="1"/>${eye(cx + 2.5, 23, 2.4)}<path d="M${n1(cx)} 18l-2 -5M${n1(cx + 2)} 18l0 -6M${n1(cx + 4)} 18l2 -5" ${st} stroke-width=".8"/>`,
    () => `<ellipse cx="${n1(cx)}" cy="38" rx="8.5" ry="8.5" fill="#efe6d0" ${st} stroke-width="1.1"/><path d="M${n1(cx - 18)} 33Q${n1(cx)} 6 ${n1(cx + 18)} 33Z" fill="#c0432f" ${st} stroke-width="1.2"/><circle cx="${n1(cx - 7)}" cy="25" r="2.4" fill="${PAPER}"/><circle cx="${n1(cx + 4)}" cy="20" r="2" fill="${PAPER}"/><circle cx="${n1(cx + 10)}" cy="28" r="1.7" fill="${PAPER}"/><circle cx="${n1(cx - 3)}" cy="37" r="1.1" fill="${INK}"/><circle cx="${n1(cx + 3)}" cy="37" r="1.1" fill="${INK}"/><path d="M${n1(cx - 3.5)} 41q3.5 3 7 0" fill="none" ${st} stroke-width=".9"/>`,
  ];
  s += H[head % H.length]();
  if (o.crown) s += `<path d="M${n1(cx - 7)} 16l2 -7l3 4l2 -6l2 6l3 -4l2 7z" fill="#e3b23c" ${st} stroke-width=".9"/>`;
  s += `</g><rect width="100" height="2.6" fill="${PAPER}"/>`;
  for (let x = -2; x < 104; x += 5 + R() * 4) s += `<circle cx="${n1(x)}" cy="${n1(1 + R() * 3)}" r="${n1(2.6 + R() * 3.6)}" fill="${PAPER}"/>`;
  for (let i = 0; i < 5; i++) s += `<circle cx="${n1(R() * 100)}" cy="${n1(8 + R() * 8)}" r="${n1(0.7 + R() * 1.6)}" fill="${PAPER}"/>`;
  s += `</svg>`;
  return (artCache[key] = 'data:image/svg+xml;utf8,' + encodeURIComponent(s));
}
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const councilArt = (c) => art('council-' + c.id, { pal: 'council', prop: c.kind === 'signal' ? 'dish' : 'crate', pc: c.suit ? RES_INFO[c.suit].color : null });
const leaderArt = (l) => art('leader-' + l.id + l.name, { pal: 'leader', head: hashStr(l.name) % 8, prop: 'staff', crown: true, pc: RES_INFO[l.res[0]].color });
const legacyArt = (x) => art('legacy-' + x.id + x.name, { pal: 'council', head: (hashStr(x.name) + 3) % 8, prop: 'wrench' });
const richText = (t) => esc(t).replace(/^([A-Z][a-z]+(?: \([A-Za-z]+\))?[.:])/, '<i>$1</i>').replace(/\b(battle|battles|influence|tax|build|move|moves|secure|secured|repair|prelude)\b/gi, '<b>$1</b>');

export const councilKind = (c) => (c.kind === 'signal' ? 'SIGNAL' : `SYNDICATE · ${RES_INFO[c.suit].name.toUpperCase()}`);
export const councilThumb = councilArt;

// A full card face. kind: 'council' | 'leader' | 'legacy'. size: '' (full), 'md' (draft) or 'sm' (your board).
export function cardHTML(kind, c, size = '', attrs = '') {
  const img = kind === 'leader' ? leaderArt(c) : kind === 'legacy' ? legacyArt(c) : councilArt(c);
  const label = kind === 'leader' ? 'LEADER' : kind === 'legacy' ? 'LEGACY' : size === 'sm' ? councilKind(c).split(' ')[0] : councilKind(c);
  const body = kind === 'leader' ? c.abilities.map((a) => `<p><i>${esc(a.name)}.</i> ${richText(a.text)}</p>`).join('') : `<p>${richText(c.text)}</p>`;
  const res = kind === 'leader' ? `<div class="rs">${c.res.map((r) => `<span style="--r:${RES_INFO[r].color}" data-res="${r}">${RES_INFO[r].glyph}</span>`).join('')}</div>` : '';
  return `<div class="lcard ${size}" ${attrs}><div class="art"><img src="${img}" alt=""></div><span class="kind">${label}</span><h3>${esc(c.name)}</h3>${body}${res}</div>`;
}

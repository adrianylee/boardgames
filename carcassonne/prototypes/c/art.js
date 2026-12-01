import { TILES } from '../../core/tiles.js';
import { tileShapes } from '../../core/shapes.js';

const f1 = n => Math.round(n * 10) / 10;
const pts = a => a.map(p => `${f1(p[0] * 100)},${f1(p[1] * 100)}`).join(' ');
const pathOf = l => 'M' + l.map(p => `${f1(p[0] * 100)} ${f1(p[1] * 100)}`).join('L');
const onEdge = (a, b) => (a[0] < .001 && b[0] < .001) || (a[0] > .999 && b[0] > .999) || (a[1] < .001 && b[1] < .001) || (a[1] > .999 && b[1] > .999);
function edgePath(poly) {
  let d = '';
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if (!onEdge(a, b)) d += `M${f1(a[0] * 100)} ${f1(a[1] * 100)}L${f1(b[0] * 100)} ${f1(b[1] * 100)}`;
  }
  return d;
}

let star = '';
{
  const v = i => { const r = i % 2 ? 5 : 12, a = -Math.PI / 2 + i * Math.PI / 5; return [Math.cos(a) * r, Math.sin(a) * r]; };
  for (let i = 0; i < 10; i++) {
    const a = v(i), b = v((i + 1) % 10);
    star += `<path d="M0 0L${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}Z" fill="${i % 2 ? '#f2b035' : '#ffe27a'}"/>`;
  }
}

export const DEFS = `
<pattern id="roof" width="16" height="12" patternUnits="userSpaceOnUse">
 <path d="M0 12 L4 3 L8 12Z M8 12 L12 3 L16 12Z" fill="#e5a283"/>
 <path d="M4 3 L8 12 L4 12Z M12 3 L16 12 L12 12Z" fill="#b8694b" opacity=".55"/>
</pattern>
<clipPath id="rhalf"><rect x="0" y="-60" width="40" height="80"/></clipPath>
<g id="gd-chicken"><ellipse cx="0" cy="1" rx="6" ry="5" fill="#fff" stroke="#c9bda0"/><circle cx="5" cy="-4" r="3" fill="#fff" stroke="#c9bda0"/><path d="M4 -7 l1.5 -2.5 l1.5 2.5z" fill="#e04a3a"/><path d="M8 -4 l3 1 l-3 1z" fill="#f3a63a"/></g>
<g id="gd-grain"><circle r="7.5" fill="#f4d27a" stroke="#c99a2e"/><path d="M0 5V-5M0 -2l-3 -3M0 -2l3 -3M0 1l-3 -3M0 1l3 -3" stroke="#8a6418" stroke-width="1.2" fill="none"/></g>
<g id="gd-cloth"><circle r="7.5" fill="#b58ad8" stroke="#7d52a6"/><path d="M-4 -3Q0 -6 4 -3M-4 0Q0 -3 4 0M-4 3Q0 0 4 3" stroke="#f0e4ff" fill="none" stroke-width="1.2"/></g>
<g id="shield"><path d="M-5.5 -6.5H5.5V1Q5.5 6 0 8.5Q-5.5 6 -5.5 1Z" fill="#3e6fb4" stroke="#fffdf4" stroke-width="1.2"/><path d="M0 -4V5M-3.5 0H3.5" stroke="#fffdf4" stroke-width="1.4"/></g>
<g id="cath"><rect x="-6" y="-2" width="12" height="9" fill="#fffdf4" stroke="#b9a57a"/><path d="M-7 -2L0 -9L7 -2Z" fill="#b4573a"/><path d="M0 -17V-9M-2.5 -14.5H2.5" stroke="#b4573a" stroke-width="1.6"/></g>
<g id="inn"><rect x="-6" y="-3" width="12" height="8" fill="#fffdf4" stroke="#b9a57a"/><path d="M-7.5 -3L0 -9L7.5 -3Z" fill="#d28a2f"/><rect x="-1.5" y="0" width="3" height="5" fill="#8a5a2c"/></g>
<g id="monast"><ellipse cx="0" cy="9" rx="14" ry="3.5" fill="#000" opacity=".2"/><rect x="-13" y="-4" width="26" height="13" fill="#f6ead0" stroke="#cdb98a"/><path d="M-15 -4L0 -17L15 -4Z" fill="#c4553c"/><path d="M0 -17L15 -4L0 -4Z" fill="#000" opacity=".15"/><rect x="-3" y="2" width="6" height="7" fill="#7a4b2a"/><path d="M0 -26V-17M-3 -23H3" stroke="#c4553c" stroke-width="1.8"/></g>
<g id="garden"><circle r="17" fill="#6fa84f" stroke="#fffdf4" stroke-width="1.5"/><circle r="11" fill="#a6d77c"/><circle cx="-4" cy="-3" r="2.5" fill="#f08fb0"/><circle cx="4" cy="2" r="2.5" fill="#f6d35a"/><circle cx="-1" cy="5" r="2" fill="#fff"/></g>
<g id="mp-shape"><path d="M-8 0C-9 -6 -6 -9 -4.5 -11.5L-12.5 -12.5C-15 -13 -15.5 -17 -12.5 -17.5L-4 -17C-2 -17 -1.5 -18.5 -1.5 -19L1.5 -19C1.5 -18.5 2 -17 4 -17L12.5 -17.5C15.5 -17 15 -13 12.5 -12.5L4.5 -11.5C6 -9 9 -6 8 0Z"/><circle cx="0" cy="-23" r="6"/></g>
<g id="fgm-meeple"><ellipse cx="0" cy="1" rx="10" ry="3.2" fill="#000" opacity=".22"/>
 <use href="#mp-shape" fill="#fffdf4" stroke="#fffdf4" stroke-width="4" stroke-linejoin="round"/>
 <use href="#mp-shape" fill="var(--c)"/><use href="#mp-shape" fill="#000" opacity=".18" clip-path="url(#rhalf)"/></g>
<g id="fgm-large"><use href="#fgm-meeple" transform="scale(1.3)"/><ellipse cx="0" cy="1" rx="14" ry="4" fill="none" stroke="#e8b93c" stroke-width="2.2"/></g>
<g id="fgm-abbot"><use href="#fgm-meeple"/><path d="M-6 -28L0 -43L6 -28Z" fill="#f4d35e" stroke="#fffdf4" stroke-width="1.5" stroke-linejoin="round"/><path d="M0 -40V-32M-2.5 -37H2.5" stroke="#b4573a" stroke-width="1.3"/></g>
<g id="bd-shape"><path d="M-7 0L-5 -13H5L7 0Z"/><circle cx="0" cy="-17" r="4.6"/><path d="M-6.5 -18A6.5 6.5 0 0 1 6.5 -18Z"/></g>
<g id="fgm-builder"><ellipse cx="0" cy="1" rx="8" ry="2.6" fill="#000" opacity=".22"/><use href="#bd-shape" fill="#fffdf4" stroke="#fffdf4" stroke-width="4" stroke-linejoin="round"/><use href="#bd-shape" fill="var(--c)"/><path d="M-6.5 -18A6.5 6.5 0 0 1 6.5 -18Z" fill="#f4c542"/><use href="#bd-shape" fill="#000" opacity=".18" clip-path="url(#rhalf)"/></g>
<g id="pg-shape"><ellipse cx="0" cy="-6" rx="9" ry="6"/><circle cx="9" cy="-8" r="4.6"/><path d="M7 -12L9 -16L12 -12Z"/><rect x="-6" y="-2" width="3" height="3"/><rect x="3" y="-2" width="3" height="3"/></g>
<g id="fgm-pig"><ellipse cx="0" cy="1" rx="9" ry="2.6" fill="#000" opacity=".22"/><use href="#pg-shape" fill="#fffdf4" stroke="#fffdf4" stroke-width="3.6" stroke-linejoin="round"/><use href="#pg-shape" fill="#f5a9bd"/><ellipse cx="12.5" cy="-7.5" rx="2" ry="1.6" fill="#e0788f"/><circle cx="9" cy="-9.5" r=".9" fill="#3d3426"/><circle cx="-9" cy="-8" r="2" fill="var(--c)"/></g>
<g id="dragon-art" stroke="#fffdf4" stroke-width="1.6" stroke-linejoin="round" paint-order="stroke">
 <ellipse cx="0" cy="25" rx="22" ry="4" fill="#000" opacity=".22" stroke="none"/>
 <rect x="-1.5" y="8" width="3" height="16" fill="#c89a5c" stroke="none"/>
 <path d="M-14 4C-26 8 -30 -2 -38 2L-34 8C-26 14 -16 14 -10 10Z" fill="#b84a30"/>
 <path d="M-4 -10L-20 -30L-2 -24L6 -34L10 -12Z" fill="#9c3a2a"/>
 <path d="M-16 6C-18 -8 -4 -16 8 -12C16 -10 18 2 12 8C6 12 -8 14 -16 6Z" fill="#d9593a"/>
 <path d="M-12 8C-4 12 6 10 11 6" fill="none" stroke="#f3b27e" stroke-width="3"/>
 <path d="M10 -10C16 -22 22 -22 26 -20L36 -17L29 -12L24 -9C20 -8 16 -4 12 0Z" fill="#e0603f"/>
 <path d="M24 -22L27 -29L29 -21Z" fill="#fff0c0"/>
 <path d="M2 -10L-8 -36L10 -26L22 -32L16 -8Z" fill="#e8845a"/>
 <path d="M-8 -36L6 -14M10 -26L8 -12M22 -32L12 -10" stroke="#b9553a" stroke-width="1" fill="none"/>
 <circle cx="27" cy="-17" r="1.8" fill="#222" stroke="none"/><circle cx="-4" cy="-6" r="2" fill="#e6b23c"/><circle cx="12" cy="-12" r="2" fill="#e6b23c"/>
</g>
<g id="fairy-star"><ellipse cx="0" cy="18" rx="8" ry="2" fill="#000" opacity=".2"/><g stroke="#fffdf4" stroke-width="1.6" stroke-linejoin="round" paint-order="stroke">${star}</g></g>
`;

const hashOf = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const EXP_BADGE = { inns: ['I', '#b4573a'], traders: ['T', '#3f7fb5'], dragon: ['D', '#8a3fb5'] };

export function tileSymbol(id, rot) {
  const def = TILES[id], s = tileShapes(id, rot);
  let h = `<rect width="100" height="100" fill="#d3e5b4"/>`;
  let r = hashOf(id);
  const rnd = () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296; };
  for (let i = 0; i < 5; i++) h += `<ellipse cx="${f1(8 + rnd() * 84)}" cy="${f1(8 + rnd() * 84)}" rx="${f1(2 + rnd() * 3)}" ry="${f1(1 + rnd() * 1.5)}" fill="${i % 2 ? '#e4f0cb' : '#bcd49a'}" opacity=".7"/>`;
  h += `<rect x=".5" y=".5" width="99" height="99" fill="none" stroke="#98b274" opacity=".7"/>`;
  for (const rv of s.rivers) {
    for (const l of rv.lines) {
      const d = pathOf(l);
      h += `<path d="${d}" fill="none" stroke="#2f78b8" stroke-width="17" stroke-linecap="round" stroke-linejoin="round" opacity=".5"/><path d="${d}" fill="none" stroke="#6cc4f0" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" opacity=".92"/><path d="${d}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".55" transform="translate(-2 -2)"/>`;
    }
    if (rv.end) h += `<circle cx="50" cy="50" r="15" fill="#6cc4f0" stroke="#2f78b8" stroke-opacity=".5" stroke-width="2" opacity=".95"/><circle cx="45" cy="45" r="4" fill="#fff" opacity=".5"/>`;
  }
  for (const c of s.cities) {
    const p = pts(c.poly);
    h += `<polygon points="${p}" transform="translate(0 6)" fill="#000" opacity=".1"/><polygon points="${p}" transform="translate(0 3)" fill="#000" opacity=".2"/><polygon points="${p}" fill="#f4e8c6"/><polygon points="${p}" fill="url(#roof)" opacity=".7"/><path d="${edgePath(c.poly)}" fill="none" stroke="#c9b283" stroke-width="2" stroke-linecap="round"/>`;
    const [ax, ay] = [c.anchor[0] * 100, c.anchor[1] * 100];
    if (c.cathedral) h += `<use href="#cath" transform="translate(${f1(ax)} ${f1(ay)})"/>`;
    if (c.shield) h += `<use href="#shield" transform="translate(${f1(ax - (c.goods.length ? 7 : 0))} ${f1(ay)})"/>`;
    if (c.goods.length) h += `<use href="#gd-${c.goods[0]}" transform="translate(${f1(ax + (c.shield ? 8 : 0))} ${f1(ay + (c.shield ? 4 : 0))})"/>`;
  }
  for (const rd of s.roads) {
    for (const l of rd.lines) {
      const d = pathOf(l);
      h += `<path d="${d}" fill="none" stroke="#000" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" opacity=".18" transform="translate(0 2.5)"/><path d="${d}" fill="none" stroke="#d6cbb0" stroke-width="12" stroke-dasharray="4 1.5 2 1.5" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#fbf8ee" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="#cfc3a0" stroke-width=".9" stroke-dasharray="3 4"/>`;
    }
    if (rd.inn) h += `<use href="#inn" transform="translate(${f1(rd.anchor[0] * 100 + 11)} ${f1(rd.anchor[1] * 100 - 9)})"/>`;
  }
  if (s.center) h += `<use href="#${s.center.type === 'monastery' ? 'monast' : 'garden'}" transform="translate(50 52)"/>`;
  const fl = def.flags;
  const badge = (g, x, y) => `<circle cx="${x}" cy="${y}" r="7.5" fill="#fbf6e6" stroke="#8a7a58" opacity=".92"/>${g}`;
  if (fl.hoard) h += badge(`<circle cx="87" cy="13" r="4.2" fill="#f2c14e" stroke="#b9892b"/><path d="M85 13h4M87 11v4" stroke="#b9892b"/>`, 87, 13);
  else if (fl.dragon) h += badge(`<path d="M83 17L87 8L91 17Q87 14 83 17Z" fill="#d9593a"/>`, 87, 13);
  else if (fl.portal) h += badge(`<circle cx="87" cy="13" r="4.4" fill="none" stroke="#8a3fb5" stroke-width="2"/><circle cx="87" cy="13" r="1.3" fill="#8a3fb5"/>`, 87, 13);
  else if (fl.tunnel) h += badge(`<path d="M83 17V13A4 4 0 0 1 91 13V17Z" fill="#5a4a38"/>`, 87, 13);
  const eb = EXP_BADGE[def.exp];
  if (eb) h += `<circle cx="11" cy="89" r="6.5" fill="#fbf6e6" stroke="${eb[1]}" stroke-width="1.5" opacity=".92"/><text x="11" y="92.2" text-anchor="middle" font-size="8.5" font-weight="800" font-family="Baloo 2,sans-serif" fill="${eb[1]}">${eb[0]}</text>`;
  return `<symbol id="tl-${id}-${rot}" viewBox="0 0 100 100">${h}</symbol>`;
}

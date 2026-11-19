// Bui (jellyfish), U-Haul and Tumbla (tumbleweed) on the kit in art.js. Origin (0,0) is the ground; forward is +x.
// ids: jellyfish uhaul tumbleweed
(function (root) { const P = (root.MA_ART_PARTS = root.MA_ART_PARTS || {});
const f = (n) => n.toFixed(1);
const txt = (x, y, t, s, c = '#111', extra = '') => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${s}" font-weight="900" font-family="Arial,sans-serif" fill="${c}" stroke="none"${extra}>${t}</text>`;
const shadow = (rx = 24, cx = 0) => `<ellipse cx="${cx}" cy="-3" rx="${rx}" ry="4.5" fill="#111" opacity=".2" stroke="none"/>`;
const cheeks = (x, y, c = '#ff7fb6') => `<circle cx="${-x}" cy="${y}" r="4.5" fill="${c}" stroke="none"/><circle cx="${x}" cy="${y}" r="4.5" fill="${c}" stroke="none"/>`;
const lumpy = (cx, cy, r, n, d) => { const pt = (a, k) => `${f(cx + r * k * Math.cos(a))} ${f(cy + r * k * Math.sin(a))}`;
  return `M${pt(0, 1)}` + Array.from({ length: n }, (_, i) => `Q${pt(Math.PI * (2 * i + 1) / n, 1 + d)} ${pt(Math.PI * 2 * (i + 1) / n, 1)}`).join('') + 'Z'; };
// A scalloped jellyfish bell rim from x0 to x1 at height y.
const rim = (x0, x1, y, n, dip = 7) => { const w = (x1 - x0) / n; let d = ''; for (let i = n - 1; i >= 0; i--) d += `Q${f(x0 + w * (i + .5))} ${y + dip} ${f(x0 + w * i)} ${y}`; return d; };
const tile = (K, x, y, w = 30, h = 11) => `<g transform="translate(${x} ${y})"><path d="M${-w / 2} ${h / 2}V${h / 2 + 4}H${w / 2}V${h / 2}Z" fill="#14328f"/><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="3" fill="${K.PC.bl}"/><polygon points="${K.starPts(4.6, 2)}" fill="${K.PC.ye}" stroke-width="1.4"/></g>`;
const wheel = (K, x, y, r = 12) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#2b2f3a"/><circle cx="${x}" cy="${y}" r="${f(r * .42)}" fill="${K.PC.gy}" stroke-width="2"/>`;
// Tumbleweed ball: a lumpy tan disc packed with seeded scribble twigs, a few twigs poking out.
const facePatch = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#f4d9a4" stroke="none" opacity=".92"/>`;
const weed = (cx, cy, r, seed, spikes = 9) => { let s = seed; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const pt = (k = .9) => { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r * k; return `${f(cx + d * Math.cos(a))} ${f(cy + d * Math.sin(a))}`; };
  let dk = '', lt = '', tw = '';
  for (let i = 0; i < Math.round(r * .45); i++) dk += `M${pt()}Q${pt()} ${pt()}`;
  for (let i = 0; i < Math.round(r * .22); i++) lt += `M${pt(.8)}Q${pt(.8)} ${pt(.8)}`;
  for (let i = 0; i < spikes; i++) { const a = Math.PI * 2 * (i + rnd() * .6) / spikes, x = cx + r * .92 * Math.cos(a), y = cy + r * .92 * Math.sin(a), l = r * (.14 + rnd() * .12);
    tw += `M${f(x)} ${f(y)}l${f(l * Math.cos(a + .5))} ${f(l * Math.sin(a + .5))}`; }
  return `<path d="${tw}" fill="none" stroke="#111" stroke-width="5"/><path d="${tw}" fill="none" stroke="#a8743a" stroke-width="2"/>
<path d="${lumpy(cx, cy, r, 11, .08)}" fill="#e6b977"/><path d="${dk}" fill="none" stroke="#8a5a2b" stroke-width="2.1"/><path d="${lt}" fill="none" stroke="#fbe3b0" stroke-width="1.6"/>
<path d="${lumpy(cx, cy, r, 11, .08)}" fill="none"/>`; };


P.jellyfish = (K) => { const { E, hose, glove } = K, B = '#ff8fc8', L = '#ffc8e6', T = '#ff5fae'; return `
${shadow(26)}
${hose('M-24 -84C-32 -64 -16 -52 -24 -28', L, 4)}${hose('M-9 -84C-15 -62 1 -48 -6 -18', L, 4)}${hose('M9 -84C15 -62 -1 -48 6 -20', L, 4)}${hose('M24 -84C32 -64 16 -50 24 -30', L, 4)}
<path d="M-11 -86C-17 -68 -3 -58 -8 -42Q2 -44 3 -54Q9 -68 11 -86Z" fill="${T}"/><path d="M-4 -78q4 6 0 12" fill="none" stroke="#ffc8e6" stroke-width="2"/>
${hose('M-30 -94Q-50 -88 -52 -68', B, 6)}${glove(-52, -64, 180)}${hose('M30 -100Q50 -106 52 -124', B, 6)}${glove(52, -129, 0)}
<path d="M-38 -86C-40 -116 -22 -136 0 -136C22 -136 40 -116 38 -86${rim(-38, 38, -86, 6)}Z" fill="${B}"/>
<path d="M-26 -110Q-22 -126 -7 -129" fill="none" stroke="#fff" stroke-width="4"/>
${E(-10, -108)}${E(10, -108)}<path d="M-8 -96Q0 -87 8 -96Z" fill="#111"/>${cheeks(21, -98, '#ff4fa0')}`; };
P.uhaul = (K) => { const { PC, E, hose, glove } = K, O = PC.or, C = '#d9a35b';
  const box = (x, y, r, s = 14) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" rx="1.5" fill="${C}"/><path d="M${-s / 2} -1h${s}" fill="none" stroke="#a8743a" stroke-width="2"/></g>`;
  return `
${shadow(34, -20)}<path d="${lumpy(-58, -10, 9, 7, .14)}" fill="#efe2c8"/><path d="${lumpy(-74, -8, 6, 6, .14)}" fill="#efe2c8"/>
<g transform="rotate(-20 -28 -15)">
<rect x="-56" y="-92" width="62" height="66" rx="4" fill="#fff"/><path d="M-56 -50Q-24 -70 6 -62V-44H-56Z" fill="${O}"/>${txt(-24, -70, 'MOVE IT!', 9.5, O)}
${hose('M14 -76Q16 -100 4 -116', O, 6)}${tile(K, 2, -126, 30, 11)}${glove(4, -120, -10)}
<path d="M6 -26V-76H26Q40 -76 44 -56L50 -42V-26Z" fill="${O}"/>
<path d="M12 -70H26Q35 -70 39 -52H12Z" fill="#bfe9ff"/>${E(19, -59)}${E(30, -59)}<path d="M14 -68l9 3M35 -68l-9 3" fill="none" stroke-width="3"/>
<path d="M30 -46Q38 -26 50 -44Z" fill="#111"/><path d="M36 -38q5 -4 8 2" fill="${PC.pk}" stroke-width="1.6"/>
<ellipse cx="49" cy="-52" rx="3" ry="4" fill="${PC.ye}" stroke-width="2"/>
${wheel(K, -28, -15, 15)}${wheel(K, 30, -15, 15)}</g>${box(-70, -66, -24)}${box(-80, -96, 18, 11)}
<path d="M60 -104l8 -6M62 -90l10 -2M58 -118l4 -9" fill="none" stroke-width="2.5"/>`; };
P.tumbleweed = (K) => { const { PC, E } = K; return `
${shadow(34)}<path d="M-64 -76h-18M-70 -54h-16M-64 -32h-18" fill="none" stroke-width="3"/>
<path d="${lumpy(-52, -10, 9, 7, .14)}" fill="#efe2c8"/><path d="${lumpy(-68, -7, 6, 6, .14)}" fill="#efe2c8"/>
${weed(0, -48, 46, 7, 11)}${facePatch(14, -56, 24, 20)}
<path d="M-4 -72q7 -5 13 0M16 -72q7 -5 13 0" fill="none" stroke-width="3.2"/>${E(5, -60)}${E(22, -60)}
<path d="M-1 -46Q12 -30 28 -46Z" fill="#111"/><path d="M8 -38q5 -4 10 0" fill="${PC.pk}" stroke-width="1.6"/>`; };
})(typeof window !== 'undefined' ? window : globalThis);

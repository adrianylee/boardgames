// Custom racers, round 3, on the kit in art.js. Origin (0,0) is the ground between the feet.
// ids: jason michael trini
// Trini's stash props (same ground origin, drawn small): trini_bear, trini_mini (a tiny Scammer), trini_bouquet.
// trini_with_<a>[_<b>[_<c>]] is Trini with those objects: the first in her right flipper (the viewer's left), the second
// in her left, the third on her head. MA_ART_PARTS.trini_ids(objs) names the drawing for her current list of objects.
(function (root) { const P = (root.MA_ART_PARTS = root.MA_ART_PARTS || {});
const dieFace = (x, y, s) => { const q = s * .27; return `<rect x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}" rx="${s / 5}" fill="#fff" stroke-width="1.8"/>`
  + [[-q, -q * 1.1], [q, -q * 1.1], [-q, 0], [q, 0], [-q, q * 1.1], [q, q * 1.1]].map(([u, v]) => `<circle cx="${x + u}" cy="${y + v}" r="${s / 11}" fill="#111" stroke="none"/>`).join(''); };
const bill = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-8" y="-17" width="16" height="30" rx="1.5" fill="#7ed957" stroke-width="2.2"/><rect x="-5" y="-13" width="10" height="22" rx="1" fill="none" stroke="#2f8a2f" stroke-width="1.3"/><text y="2" text-anchor="middle" font-size="10" font-weight="900" font-family="Arial,sans-serif" fill="#2f8a2f" stroke="none">$</text></g>`;

P.jason = (K) => { const { PC, E, hose, glove } = K, Hr = '#15121c', Sh = '#14151d', Bz = '#2b2f3a'; return `
${hose('M-8 -64L-11 -9', Sh, 8)}${hose('M8 -64L11 -9', Sh, 8)}<ellipse cx="-15" cy="-5" rx="12" ry="6" fill="#111"/><ellipse cx="15" cy="-5" rx="12" ry="6" fill="#111"/><path d="M-22 -8q3 -4 7 -3M22 -8q-3 -4 -7 -3" fill="none" stroke="#fff" stroke-width="2"/>
<g transform="translate(0 -16)"><path d="M-21 -112Q-26 -80 -22 -46H22Q26 -80 21 -112Z" fill="${Bz}"/><path d="M-9 -112L0 -92L9 -112Z" fill="#fff"/><path d="M-9 -112L-3 -84L-14 -98ZM9 -112L3 -84L14 -98Z" fill="${Bz}" stroke-width="2.2"/>
<path d="M-1.5 -104h3l2 10l-3.5 6l-3.5 -6z" fill="${PC.rd}" stroke-width="1.8"/><polygon points="-6,-53 6,-53 21,-68 9,-68" fill="#000" stroke="none"/><rect x="-22" y="-52" width="44" height="7" rx="2" fill="#111"/><rect x="-5" y="-53" width="10" height="9" rx="1.5" fill="${PC.ye}" stroke-width="1.8"/>
${dieFace(-11, -72, 8)}${dieFace(0, -72, 8)}${dieFace(11, -72, 8)}
${hose('M-19 -106Q-36 -96 -40 -78', Bz, 6)}<g transform="rotate(-8 -44 -74)">${bill(-52, -88, -24)}${bill(-46, -92, -8)}${bill(-39, -92, 10)}</g>${glove(-42, -74, 200)}
${hose('M19 -106Q38 -100 42 -82', Bz, 6)}<path d="M38 -78q-4 14 8 16q12 -2 8 -16q-1 -5 -8 -6q-7 1 -8 6z" fill="#d9b35b"/><path d="M41 -84l5 -6l5 6" fill="none" stroke-width="2.4"/><text x="46" y="-66" text-anchor="middle" font-size="10" font-weight="900" font-family="Arial,sans-serif" fill="#5a3a12" stroke="none">$</text>${glove(42, -80, 160)}
<rect x="-6" y="-122" width="12" height="12" fill="${PC.sk}" stroke-width="2.5"/>
<ellipse cx="0" cy="-140" rx="17" ry="20" fill="${PC.sk}"/><ellipse cx="-17" cy="-138" rx="3.5" ry="5" fill="${PC.sk}"/><ellipse cx="17" cy="-138" rx="3.5" ry="5" fill="${PC.sk}"/>
<path d="M0 -162Q-14 -164 -19 -150Q-21 -140 -18 -134Q-15 -146 -4 -150Q-1 -154 0 -160Q1 -154 4 -150Q15 -146 18 -134Q21 -140 19 -150Q14 -164 0 -162Z" fill="${Hr}"/>
<path d="M0 -160V-152" fill="none" stroke="#3a3346" stroke-width="1.6"/>
${E(-6, -138)}${E(6, -138)}<path d="M-11 -147q4 -2 8 0M3 -147q4 -2 8 0" fill="none" stroke-width="2.4"/>
<path d="M-7 -127Q0 -122 8 -128" fill="none" stroke-width="2.6"/><path d="M8 -128l2 -2" fill="none" stroke-width="2"/></g>`; };

P.michael = (K) => { const { PC, E, hose, glove } = K, B = '#b9783f', T = '#f1d3a8', D = '#6b3a18', L = PC.rd; return `
${hose('M-8 -28L-10 -9', B, 8)}${hose('M8 -28L10 -9', B, 8)}<ellipse cx="-14" cy="-6" rx="11" ry="6.5" fill="${B}"/><ellipse cx="14" cy="-6" rx="11" ry="6.5" fill="${B}"/><path d="M-19 -6v3M-14 -5v3M14 -5v3M19 -6v3" fill="none" stroke-width="1.6"/>
<path d="M18 -30Q36 -30 40 -46" fill="none" stroke-width="9"/><path d="M18 -30Q36 -30 40 -46" fill="none" stroke="${B}" stroke-width="5"/><path d="M40 -46q2 -5 -2 -8" fill="none" stroke-width="3"/>
<ellipse cx="0" cy="-50" rx="21" ry="25" fill="${B}"/><ellipse cx="0" cy="-46" rx="13" ry="17" fill="${T}" stroke="none"/>
${hose('M-17 -60Q-34 -54 -38 -40', B, 6)}<g transform="translate(-39 -36) rotate(180)"><circle r="7.5" fill="#fff"/><rect x="-2.6" y="-18" width="5.2" height="13" rx="2.6" fill="#fff"/><path d="M-3 1v3M2.5 1v3" fill="none" stroke-width="1.6"/></g>
${hose('M17 -62Q30 -70 32 -84', B, 6)}${glove(33, -88, 0)}
<path d="M-62 -2C-62 -30 -40 -56 32 -92" fill="none" stroke="#111" stroke-width="6"/><path d="M-62 -2C-62 -30 -40 -56 32 -92" fill="none" stroke="${L}" stroke-width="3"/><path d="M27 -94C10 -84 2 -80 0 -76" fill="none" stroke="#111" stroke-width="6"/><path d="M27 -94C10 -84 2 -80 0 -76" fill="none" stroke="${L}" stroke-width="3"/>
<path d="M-68 -2h12" fill="none" stroke-width="3"/>
<rect x="-16" y="-80" width="32" height="8" rx="4" fill="${L}"/><circle cx="0" cy="-72" r="4.5" fill="${PC.ye}" stroke-width="2"/>
<ellipse cx="0" cy="-104" rx="24" ry="22" fill="${B}"/>
<path d="M-20 -118Q-38 -116 -36 -86Q-30 -80 -24 -92Q-22 -104 -16 -110Z" fill="${D}"/><path d="M20 -118Q38 -116 36 -86Q30 -80 24 -92Q22 -104 16 -110Z" fill="${D}"/>
<path d="M-12 -97Q-14 -80 0 -80Q14 -80 12 -97Q0 -92 -12 -97Z" fill="${T}"/><ellipse cx="0" cy="-95" rx="6" ry="4.2" fill="#111"/><path d="M-2 -96.5q2 -1.2 3.5 0" fill="none" stroke="#fff" stroke-width="1.4"/>
<path d="M-6 -85q6 -3 12 1" fill="none" stroke-width="2.4"/>
<path d="M-15 -108a6 6 0 0 1 12 0z" fill="#fff"/><path d="M3 -108a6 6 0 0 1 12 0z" fill="#fff"/><circle cx="-6" cy="-109.5" r="2.4" fill="#111" stroke="none"/><circle cx="12" cy="-109.5" r="2.4" fill="#111" stroke="none"/>
<path d="M-17 -112l13 -3M3 -116l14 1" fill="none" stroke-width="3.2"/>
<path d="M30 -128l6 -2M33 -134l2 -6M38 -126l6 1" fill="none" stroke="${PC.rd}" stroke-width="2.5"/>`; };

// Trini is a small, cross penguin. A flipper holding an object lifts it out to the side.
const PENGUIN = { body: '#1f2433', belly: '#fff8ef', bk: '#ff9a1f', cheek: '#ff7fb6' };
function penguin(K, n) { const { PC, E } = K, { body: Bd, belly: W, bk: O, cheek: C } = PENGUIN;
  const grip = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-6 0q6 7 12 0" fill="none" stroke="#111" stroke-width="5.5"/><path d="M-6 0q6 7 12 0" fill="none" stroke="${Bd}" stroke-width="2.5"/></g>`;
  const hold = n > 0, hold2 = n > 1;
  return `
<ellipse cx="-11" cy="-5" rx="11" ry="5.5" fill="${O}"/><ellipse cx="11" cy="-5" rx="11" ry="5.5" fill="${O}"/><path d="M-17 -5v3M-11 -4v3M11 -4v3M17 -5v3" fill="none" stroke-width="1.6"/>
${hold ? `<path d="M-24 -64Q-42 -60 -42 -40Q-32 -44 -26 -48Z" fill="${Bd}"/>` : `<path d="M-25 -66Q-46 -54 -42 -32Q-32 -42 -26 -48Z" fill="${Bd}"/>`}
${hold2 ? `<path d="M24 -64Q42 -60 42 -40Q32 -44 26 -48Z" fill="${Bd}"/>` : `<path d="M25 -66Q46 -54 42 -32Q32 -42 26 -48Z" fill="${Bd}"/>`}
<ellipse cx="0" cy="-46" rx="28" ry="38" fill="${Bd}"/><ellipse cx="0" cy="-40" rx="19" ry="29" fill="${W}"/>
<path d="M-11 -34q11 4 22 0" fill="none" stroke="#e8dccb" stroke-width="2"/>
<circle cx="0" cy="-90" r="27" fill="${Bd}"/>
<path d="M0 -76C-6 -66 -24 -70 -23 -86C-22 -98 -12 -101 -6 -96Q0 -92 6 -96C12 -101 22 -98 23 -86C24 -70 6 -66 0 -76Z" fill="${W}"/>
<path d="M-3 -116q3 -10 9 -8q-4 3 -3 8" fill="${Bd}"/>
${E(-10, -87)}${E(10, -87)}<path d="M-19 -100l12 5M19 -100l-12 5" fill="none" stroke-width="3.6"/>
<circle cx="-16" cy="-76" r="4.5" fill="${C}" stroke="none"/><circle cx="16" cy="-76" r="4.5" fill="${C}" stroke="none"/>
<path d="M-7 -79Q0 -83 7 -79Q4 -71 0 -70Q-4 -71 -7 -79Z" fill="${O}"/><path d="M-6 -78q6 2 12 0" fill="none" stroke-width="1.8"/>
${n < 3 ? `<path d="M22 -114h7M25.5 -117.5v7M18 -120l3 3M33 -120l-3 3" fill="none" stroke="${PC.rd}" stroke-width="2.6"/>` : ''}
${hold ? grip(-40, -42, 20) : ''}${hold2 ? grip(40, -42, -20) : ''}`; }

P.trini = (K) => penguin(K, 0);

P.trini_bear = (K) => { const Br = '#5a3a22', M = '#c9a47a'; return `
<ellipse cx="-5" cy="-3" rx="5" ry="3.5" fill="${Br}"/><ellipse cx="5" cy="-3" rx="5" ry="3.5" fill="${Br}"/>
<ellipse cx="0" cy="-13" rx="9" ry="10" fill="${Br}"/><ellipse cx="0" cy="-12" rx="5" ry="6" fill="${M}" stroke="none"/>
<path d="M-7 -19Q-15 -16 -13 -6" fill="none" stroke="#111" stroke-width="6.5"/><path d="M-7 -19Q-15 -16 -13 -6" fill="none" stroke="${Br}" stroke-width="3.5"/>
<path d="M7 -19Q15 -16 13 -6" fill="none" stroke="#111" stroke-width="6.5"/><path d="M7 -19Q15 -16 13 -6" fill="none" stroke="${Br}" stroke-width="3.5"/>
<circle cx="-7" cy="-36" r="4" fill="${Br}"/><circle cx="7" cy="-36" r="4" fill="${Br}"/><circle cx="-7" cy="-36" r="1.8" fill="${M}" stroke="none"/><circle cx="7" cy="-36" r="1.8" fill="${M}" stroke="none"/>
<circle cx="0" cy="-29" r="9" fill="${Br}"/><ellipse cx="0" cy="-26" rx="4.5" ry="3.5" fill="${M}" stroke-width="1.8"/>
<circle cx="-3.5" cy="-31" r="1.4" fill="#111" stroke="none"/><circle cx="3.5" cy="-31" r="1.4" fill="#111" stroke="none"/><path d="M-1.4 -27.5h2.8l-1.4 1.6z" fill="#111" stroke-width="1"/>`; };

P.trini_mini = (K) => `<g transform="scale(.27)" stroke-width="7">${P.scammer(K)}</g>`;

P.trini_bouquet = (K) => { const { PC } = K, G = '#2f8f4e', Wr = '#ffc2dd';
  const peony = (x, y) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((a) => `<circle cx="0" cy="-3" r="3.4" fill="#f7a8c4" stroke-width="1.4" transform="rotate(${a})"/>`).join('')}<circle r="3.4" fill="#ee7aa3" stroke-width="1.3"/><path d="M-1.6 .4q1.6 -2.4 3.2 0M-1 1.6q1 -1 2 0" fill="none" stroke="#c94a7a" stroke-width=".9"/></g>`;
  const lily = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})">${[0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="0" cy="-4.2" rx="2.3" ry="4.6" fill="#fff" stroke-width="1.4" transform="rotate(${a})"/>`).join('')}<circle r="1.6" fill="${PC.ye}" stroke="none"/><path d="M0 -1v-2.6M-1 0l-2 -1.5M1 0l2 -1.5" fill="none" stroke="#e66a00" stroke-width=".9"/></g>`;
  return `
<path d="M-3 -14L-6 -26M0 -14V-30M3 -14L7 -26M-1 -14L-11 -24M1 -14L11 -23" fill="none" stroke="${G}" stroke-width="2"/>
<path d="M-11 -24q-4 -2 -6 1q4 1 6 -1zM11 -23q4 -2 6 1q-4 1 -6 -1z" fill="${G}" stroke-width="1.2"/>
${lily(-11, -27, -20)}${lily(11, -27, 20)}${peony(-5, -30)}${peony(5, -31)}${lily(0, -37, 0)}${peony(0, -26)}
<path d="M-14 -20L0 0L14 -20Q0 -14 -14 -20Z" fill="${Wr}" stroke-width="2.2"/><path d="M-4 -9q4 3 8 0" fill="none" stroke="${PC.pk}" stroke-width="2.4"/><path d="M0 -8l-4 5M0 -8l4 5" fill="none" stroke="${PC.pk}" stroke-width="2"/>`; };

const prop = (K, id, x, y, s, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${P[id](K)}</g>`;
const TRINKETS = ['bear', 'mini', 'bouquet'], SIZE = { bear: .95, mini: 1, bouquet: .9 };
const SLOTS = [[-42, -38, -8], [42, -36, 8], [2, -112, 6]];
P.trini_ids = (list) => (list && list.length ? `trini_with_${list.join('_')}` : 'trini');
const lists = [[]];
for (let n = 0; n < SLOTS.length; n++) for (const l of lists.filter((x) => x.length === n)) for (const k of TRINKETS) lists.push([...l, k]);
for (const list of lists.slice(1)) P[P.trini_ids(list)] = (K) => penguin(K, list.length) + list.map((k, i) => prop(K, `trini_${k}`, SLOTS[i][0], SLOTS[i][1], i === 2 ? 1.05 : SIZE[k], SLOTS[i][2])).join('');
})(typeof window !== 'undefined' ? window : globalThis);

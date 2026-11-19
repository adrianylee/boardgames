// Custom racers, original rubber-hose drawings on the kit in art.js. Origin (0,0) is the ground between the feet.
// ids: scammer procrastinator ghost paramedic shadow closer auctioneer rubberbandit conductor professor trapper snowball
//      mirrorball anchor bingocaller engineer gambler grandfatherclock jackpot chauffeur crashtestdummy tolltroll taxcollector swapmeet
//      pharmacist traveler taunter prosecutor
// Melara (engineer) build-stage props, drawn with MAArt.racer(id, { bob: false }) or MAArt.draw(id).s, same (0,0) ground origin; sizes below are before their built-in .9 scale:
//   engineer_rocket1  scaffold with half-built rocket, x -24..24, y -60..0 (place beside his token after build 1)
//   engineer_rocket2  finished rocket on a pad, x -24..24, y -72..0; nozzle bottom at (0,-7) (beside his token after build 2)
//   engineer_flame    launch flame pointing down, x -21..21, y -48..0; attach point (0,-48) is the top, tip at (0,0)
// taunter carries its own <style>: legs (.ma-tnt-leg) swing only inside the board's idle .bob group, never on cards.
// grandfatherclock does the same for its pendulum (.ma-gfc-pend): it hangs tilted on cards and swings only inside .bob.
(function (root) { const P = (root.MA_ART_PARTS = root.MA_ART_PARTS || {});
const legs = (K, c, s, w = 5, x = 7, y = -32) => K.hose(`M${-x} ${y}Q${-x - 2} -16 -12 -8`, c, w) + K.hose(`M${x} ${y}Q${x + 2} -16 12 -8`, c, w) + K.shoe(-14, -5, s) + K.shoe(14, -5, s);
const torso = (c, top = -84) => `<path d="M-18 ${top}Q-22 -58 -18 -32H18Q22 -58 18 ${top}Z" fill="${c}"/>`;
const lid = (x, y, c) => `<path d="M${x - 5.5} ${y}a5.5 5.5 0 0 1 11 0z" fill="${c}" stroke-width="2"/>`;
const pointer = (x, y, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-3.2" y="-22" width="6.4" height="18" rx="3.2" fill="#fff"/><path d="M-6 5Q0 12 6 5Z" fill="#fff"/><circle r="7.5" fill="#fff"/><path d="M-3 -1v-3M2.5 -1v-3" fill="none" stroke-width="1.6"/></g>`;
const txt = (x, y, t, s, c = '#111', extra = '') => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${s}" font-weight="900" font-family="Arial,sans-serif" fill="${c}" stroke="none"${extra}>${t}</text>`;
const PIPS = { 1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.25, .25], [.5, .5], [.75, .75]], 4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]],
  5: [[.25, .25], [.75, .25], [.5, .5], [.25, .75], [.75, .75]], 6: [[.27, .22], [.73, .22], [.27, .5], [.73, .5], [.27, .78], [.73, .78]] };
const die = (x, y, n, s = 12, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="${-s / 2}" y="${-s / 2}" width="${s}" height="${s}" rx="${s / 5}" fill="#fff" stroke-width="2.2"/>`
  + PIPS[n].map(([u, v]) => `<circle cx="${((u - .5) * s).toFixed(1)}" cy="${((v - .5) * s).toFixed(1)}" r="${(s / 10).toFixed(1)}" fill="#111" stroke="none"/>`).join('') + '</g>';
const lumpy = (cx, cy, r, n, d) => { const pt = (a, k) => `${(cx + r * k * Math.cos(a)).toFixed(1)} ${(cy + r * k * Math.sin(a)).toFixed(1)}`;
  return `M${pt(0, 1)}` + Array.from({ length: n }, (_, i) => `Q${pt(Math.PI * (2 * i + 1) / n, 1 + d)} ${pt(Math.PI * 2 * (i + 1) / n, 1)}`).join('') + 'Z'; };
const link = (x, y, r, c = '#9aa3b2') => `<g transform="translate(${x} ${y}) rotate(${r})"><ellipse rx="6" ry="3.6" fill="none" stroke-width="5"/><ellipse rx="6" ry="3.6" fill="none" stroke="${c}" stroke-width="2"/></g>`;
const spark = (x, y, r, c = '#ffe600') => `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="${c}" stroke-width="2"/>`;

P.scammer = (K) => { const { PC, E, hose, glove } = K, Y = '#ffd21f'; return `
${legs(K, PC.nv, PC.br, 6, 8, -30)}
${torso('#fff', -68)}<path d="M-7 -68L0 -58L7 -68" fill="none" stroke-width="2"/><path d="M-7 -70l7 3l7 -3v7l-7 -3l-7 3z" fill="${PC.rd}" stroke-width="2"/>
<rect x="5" y="-56" width="10" height="11" rx="1.5" fill="${PC.cy}" stroke-width="2"/><path d="M8 -56v-5M12 -56v-4" fill="none" stroke="${PC.rd}" stroke-width="2.5"/>
<g transform="rotate(-10 -46 -34)"><rect x="-62" y="-50" width="28" height="32" rx="2" fill="${PC.rd}"/><path d="M-58 -50v32" fill="none" stroke-width="2"/>${txt(-46, -37, 'RULES', 7, '#fff', ' transform="rotate(180 -46 -34)"')}</g>
${hose('M-15 -62Q-32 -52 -34 -38', '#fff', 6)}${glove(-34, -34, 160)}
${hose('M15 -64Q36 -72 38 -110', '#fff', 6)}${pointer(38, -114, 0)}<path d="M28 -150l-4 -5M38 -154v-7M48 -150l4 -5" fill="none" stroke-width="2.5"/>
<circle cx="0" cy="-98" r="30" fill="${Y}"/><path d="M-20 -78q-6 -14 -4 -28" fill="none" stroke="#f0b400" stroke-width="4" stroke-linecap="round"/>
<path d="M-23 -122q8 -7 15 -2M8 -124q8 -5 15 2" fill="none" stroke-width="3"/>
<path d="M-24 -106l-6 2M24 -106l6 2M-3 -106q3 -3 6 0" fill="none" stroke-width="4"/>
<circle cx="-13" cy="-105" r="11" fill="#fff" stroke-width="4.5"/><circle cx="13" cy="-105" r="11" fill="#fff" stroke-width="4.5"/>${E(-12, -105)}${E(14, -105)}
<path d="M-18 -89Q0 -64 18 -89Q0 -83 -18 -89Z" fill="#111"/><path d="M-7 -86.6h14v7q-3.5 2.2 -7 0q-3.5 2.2 -7 0z" fill="#fff" stroke-width="2"/><path d="M0 -86v7" fill="none" stroke-width="1.6"/>`; };

P.procrastinator = (K) => { const { PC, E, hose, glove, shoe } = K, B = '#8a6a4a', F = '#ecd7b4', D = '#5a3a22'; return `
${hose('M-8 -26L-10 -9', B, 7)}${hose('M8 -26L10 -9', B, 7)}${shoe(-15, -5, PC.pk, 13, 6.5)}${shoe(15, -5, PC.pk, 13, 6.5)}<path d="M-24 -8q-3 -6 2 -8M24 -8q3 -6 -2 -8" fill="none" stroke="#fff" stroke-width="2.5"/>
<path d="M-22 -86Q-30 -54 -26 -24H26Q30 -54 22 -86Z" fill="${PC.pk}"/><path d="M-7 -85Q-11 -56 -5 -26H7Q11 -56 6 -85Z" fill="${B}"/><path d="M-3 -74q2 4 0 8M3 -60q2 4 0 8" fill="none" stroke="${D}" stroke-width="2"/>
${hose('M-26 -48Q0 -42 26 -48', '#ffb3d4', 4)}<path d="M-6 -45l-6 12M-4 -45l2 12" fill="none" stroke-width="6"/><path d="M-6 -45l-6 12M-4 -45l2 12" fill="none" stroke="#ffb3d4" stroke-width="3"/>
${hose('M-20 -80Q-38 -62 -36 -44', B, 7)}<rect x="-52" y="-50" width="17" height="19" rx="3" fill="#fff"/><path d="M-52 -46q-7 2 0 10" fill="none" stroke-width="3"/><path d="M-48 -42h9" fill="none" stroke="${PC.br}" stroke-width="3"/>
<path d="M-47 -56q-3 -5 0 -9q3 -4 0 -9M-40 -56q-3 -5 0 -9q3 -4 0 -9" fill="none" stroke-width="2"/>${glove(-36, -42, 200)}
${hose('M20 -80Q36 -96 32 -120', B, 7)}${glove(32, -125, 15)}
<circle cx="0" cy="-104" r="21" fill="${B}"/><ellipse cx="0" cy="-101" rx="16" ry="13" fill="${F}" stroke="none"/>
<path d="M-15 -103q4 -9 12 -3q-2 7 -12 3zM15 -103q-4 -9 -12 -3q2 7 12 3z" fill="${D}" stroke="none"/>
${E(-8, -103)}${E(8, -103)}${lid(-8, -103.5, D)}${lid(8, -103.5, D)}<path d="M-14 -103.5h12M2 -103.5h12" fill="none" stroke-width="2"/>
<ellipse cx="0" cy="-96" rx="4" ry="2.6" fill="#111"/><ellipse cx="0" cy="-88.5" rx="4" ry="4.5" fill="#111"/>
<path d="M-21 -112Q-14 -136 8 -133Q28 -130 40 -112Q30 -118 22 -116Q6 -123 -21 -112Z" fill="${PC.cy}"/><circle cx="41" cy="-109" r="5" fill="#fff"/>${hose('M-21 -112Q0 -121 22 -116', '#fff', 4)}
<g transform="rotate(-12 -14 -128)"><rect x="-27" y="-138" width="26" height="18" fill="${PC.ye}"/>${txt(-14, -126, 'LATER', 7)}</g>
${txt(-52, -118, 'z', 12)}${txt(-60, -132, 'z', 15)}${txt(-50, -148, 'Z', 18)}`; };

P.ghost = (K) => { const { PC, E, hose, glove } = K, W = '#eef3ff'; return `
<ellipse cx="0" cy="-3" rx="24" ry="4.5" fill="#111" opacity=".2" stroke="none"/>
<path d="M-74 -64H74" fill="none" stroke-width="3" stroke-dasharray="7 6"/><path d="M66 -71l8 7l-8 7" fill="none" stroke-width="3"/>
<g opacity=".72"><path d="M-26 -82Q-46 -84 -52 -100Q-40 -98 -28 -94Z" fill="${W}"/><path d="M26 -80Q44 -78 54 -64Q40 -66 28 -70Z" fill="${W}"/>
<path d="M-30 -18C-34 -60 -34 -96 -22 -116C-12 -132 12 -132 22 -116C34 -96 34 -60 30 -18Q24 -8 18 -18Q12 -28 6 -18Q0 -8 -6 -18Q-12 -28 -18 -18Q-24 -8 -30 -18Z" fill="${W}"/></g>
${glove(-54, -104, -30)}${glove(57, -61, 110)}
${hose('M-25 -112Q0 -122 25 -112', PC.lg, 4)}<path d="M-14 -40q4 -6 8 0M8 -46q4 -6 8 0" fill="none" stroke="#a9b6d8" stroke-width="2"/>
${E(-9, -96)}${E(9, -96)}<ellipse cx="0" cy="-80" rx="6" ry="7.5" fill="#111"/><circle cx="-17" cy="-86" r="4" fill="#ff9ac8" stroke="none" opacity=".8"/><circle cx="17" cy="-86" r="4" fill="#ff9ac8" stroke="none" opacity=".8"/>`; };

P.paramedic = (K) => { const { PC, E, hose, glove } = K; return `
${legs(K, PC.tl, PC.dk, 6)}
${torso('#fff')}<path d="M-3.5 -72h7v6h6v7h-6v6h-7v-6h-6v-7h6z" fill="${PC.rd}" stroke-width="2"/>${hose('M-20 -42H20', PC.ye, 3)}<path d="M0 -84v6" fill="none" stroke-width="2"/>
${hose('M-16 -80Q-30 -68 -34 -56', '#fff', 6)}<rect x="-54" y="-54" width="32" height="24" rx="3" fill="${PC.rd}"/><path d="M-41 -48h6v4h4v6h-4v4h-6v-4h-4v-6h4z" fill="#fff" stroke-width="1.8"/>
<path d="M-44 -54v-5q0 -3 3 -3h6q3 0 3 3v5" fill="none" stroke-width="3"/>${glove(-37, -60, 180)}
${hose('M16 -80Q32 -88 36 -104', '#fff', 6)}<g transform="translate(40 -124) rotate(-30)"><rect x="-13" y="-4.5" width="26" height="9" rx="4.5" fill="${PC.tn}"/><rect x="-4" y="-4.5" width="8" height="9" fill="#fff" stroke-width="2"/></g>${glove(37, -109, 10)}
<circle cx="0" cy="-102" r="17" fill="${PC.sk}"/><path d="M-17 -104Q-18 -114 -10 -116L14 -116Q18 -112 17 -104Q10 -110 -4 -108Q-12 -110 -17 -104Z" fill="${PC.br}"/>
<path d="M-18 -108Q-18 -127 0 -127Q18 -127 18 -108Z" fill="#fff"/><path d="M2 -108Q22 -110 30 -104Q18 -101 2 -104Z" fill="#fff"/><path d="M-2.5 -123h5v4h4v5h-4v4h-5v-4h-4v-5h4z" fill="${PC.rd}" stroke="none"/>
${E(-6, -100)}${E(6, -100)}<path d="M-7 -91Q0 -83 7 -91Z" fill="#111"/>`; };

P.shadow = (K) => { const { PC, E, hose, glove, shoe } = K, S = '#2c2450'; return `
<path d="M12 -3Q-30 -16 -76 -9Q-64 2 12 3Z" fill="#111" opacity=".3" stroke="none"/>
${hose('M-6 -34Q-14 -22 -18 -10', S, 6)}${hose('M6 -34Q16 -24 14 -10', S, 6)}<path d="M-30 -5Q-26 -13 -14 -10Q-10 -5 -14 -3H-28Z" fill="${S}"/><path d="M8 -5Q12 -13 24 -10Q28 -5 24 -3H10Z" fill="${S}"/>
<path d="M-18 -82Q-26 -56 -18 -30H18Q24 -56 18 -82Z" fill="${S}"/><path d="M-12 -74Q-14 -54 -10 -36" fill="none" stroke="#4d4380" stroke-width="3"/>
${hose('M-16 -76Q-36 -74 -40 -92', S, 6)}${glove(-41, -97, -10)}${hose('M16 -76Q34 -66 46 -72', S, 6)}${glove(50, -73, 80)}
<path d="M-18 -104Q-20 -126 2 -128Q12 -140 18 -134Q14 -128 20 -120Q24 -112 22 -104Q22 -84 2 -84Q-18 -84 -18 -104Z" fill="${S}"/>
${E(-5, -106)}${E(9, -106)}${lid(-5, -106, S)}${lid(9, -106, S)}<path d="M-11 -112l9 3M15 -112l-8 3" fill="none" stroke="#8c80c8" stroke-width="2.5"/>
<path d="M-8 -95Q3 -86 15 -97Q3 -92 -8 -95Z" fill="#fff" stroke-width="2"/>
<path d="M-60 -116q4 -6 8 0M-66 -100q4 -6 8 0" fill="none" stroke-width="2.5" stroke-dasharray="2 4"/>`; };

P.closer = (K) => { const { PC, E, hose, glove } = K; let chk = '';
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) if ((r + c) % 2) chk += `<rect x="${41 + c * 8}" y="${-176 + r * 8}" width="8" height="8" fill="#111" stroke="none"/>`;
  return `${legs(K, PC.dk, PC.dk, 6)}<path d="M-18 -7q4 -3 8 -2M10 -7q4 -3 8 -2" fill="none" stroke="#fff" stroke-width="2"/>
<path d="M-16 -36L-26 -12L-10 -30ZM16 -36L26 -12L10 -30Z" fill="${PC.dk}"/>
${torso(PC.dk, -86)}<path d="M-7 -86L0 -58L7 -86Z" fill="#fff"/><path d="M-7 -88l7 3l7 -3v7l-7 -3l-7 3z" fill="${PC.rd}" stroke-width="2"/><circle cx="-11" cy="-74" r="3.5" fill="${PC.rd}" stroke-width="2"/>
${hose('M-16 -80Q-34 -70 -38 -58', PC.dk, 6)}<path d="M-42 -66v-5M-46 -71h8" fill="none" stroke-width="3"/><circle cx="-42" cy="-56" r="11" fill="#fff"/><path d="M-42 -56v-8M-42 -56l5 -3" fill="none" stroke-width="2.2"/><path d="M-42 -66v2M-32 -56h-2M-52 -56h2" fill="none" stroke-width="1.6"/>${glove(-31, -50, 140)}
<path d="M36 -112L40 -176" fill="none" stroke-width="4"/><rect x="40" y="-176" width="32" height="24" fill="#fff"/>${chk}<rect x="40" y="-176" width="32" height="24" fill="none"/>
${hose('M14 -82Q30 -94 34 -112', PC.dk, 6)}${glove(36, -116, 0)}
<circle cx="0" cy="-104" r="16" fill="${PC.sk}"/><path d="M-16 -106Q-18 -124 0 -123Q18 -124 16 -106Q8 -118 -6 -114Q-12 -114 -16 -106Z" fill="${PC.dk}"/><path d="M-6 -119q6 -2 10 1" fill="none" stroke="#fff" stroke-width="2"/>
<path d="M-11 -111l7 1M3 -113l8 -2" fill="none" stroke-width="2.5"/>${E(-6, -104)}${E(6, -104)}<path d="M-6 -94q7 3 12 -3" fill="none" stroke-width="2.5"/>`; };

P.auctioneer = (K) => { const { PC, E, hose, glove } = K; return `
${legs(K, '#6b4a2e', PC.br, 6)}
${torso('#fff')}<path d="M-12 -84Q-15 -58 -12 -32M-4 -84V-32M4 -84V-32M12 -84Q15 -58 12 -32" fill="none" stroke="${PC.rd}" stroke-width="4"/>${torso('none')}
<path d="M-7 -86l7 3l7 -3v7l-7 -3l-7 3z" fill="${PC.dk}" stroke-width="2"/>
${hose('M-16 -80Q-34 -80 -40 -90', PC.rd, 6)}<path d="M-42 -94L-46 -108" fill="none" stroke-width="5"/><path d="M-42 -94L-46 -108" fill="none" stroke="${PC.tn}" stroke-width="2"/>
<circle cx="-48" cy="-121" r="13" fill="${PC.ye}"/>${txt(-48, -118, 'SOLD', 7.5)}${glove(-41, -92, 10)}
<path d="M31 -118L44 -142" fill="none" stroke-width="6"/><path d="M31 -118L44 -142" fill="none" stroke="${PC.br}" stroke-width="3"/>
<g transform="rotate(-30 47 -148)"><rect x="33" y="-155" width="28" height="13" rx="3" fill="${PC.br}"/><path d="M39 -155v13M55 -155v13" fill="none" stroke="${PC.ye}" stroke-width="2.5"/></g>
<path d="M62 -124q6 6 4 14M68 -132q10 10 6 24" fill="none" stroke-width="2.5"/>
${hose('M16 -80Q32 -94 30 -112', PC.rd, 6)}${glove(31, -117, -20)}
<circle cx="0" cy="-104" r="17" fill="${PC.sk}"/>${E(-6, -107)}${E(6, -107)}<ellipse cx="0" cy="-89" rx="6" ry="4.5" fill="#111"/>
<path d="M0 -97q-8 -4 -14 2q-4 4 -10 0q4 9 13 4q6 -2 11 -5q5 3 11 5q9 5 13 -4q-6 4 -10 0q-6 -6 -14 -2z" fill="${PC.br}" stroke-width="2"/>
<path d="M-15 -118V-131Q0 -135 15 -131V-118Z" fill="${PC.tn}"/><path d="M-15 -123H15" fill="none" stroke="${PC.rd}" stroke-width="4"/><ellipse cx="0" cy="-118" rx="26" ry="5" fill="${PC.tn}"/>`; };

P.rubberbandit = (K) => { const { PC, E, hose, glove } = K; return `
${legs(K, PC.dk, PC.rd, 6)}
${torso('#fff')}<path d="M-17 -74H17M-18 -62H18M-18 -50H18M-17 -38H17" fill="none" stroke="#111" stroke-width="5"/>
<path d="M-18 -46Q-38 -40 -44 -22Q-36 -10 -22 -14Q-12 -30 -16 -44Z" fill="${PC.gy}"/><path d="M-30 -38l-4 -6l8 2" fill="none" stroke-width="2.5"/>${txt(-31, -21, '$', 13, PC.gn)}
${hose('M44 -40V-60', PC.br, 5)}${hose('M44 -60L36 -76M44 -60L54 -74', PC.br, 4)}
<path d="M36 -77L-20 -72L54 -75" fill="none" stroke="${PC.pk}" stroke-width="3"/><ellipse cx="-22" cy="-72" rx="5" ry="7" fill="${PC.br}"/>
${hose('M-16 -80Q-34 -84 -28 -72', '#fff', 6)}${glove(-27, -70, 120)}${hose('M16 -76Q34 -60 40 -48', '#fff', 6)}${glove(44, -46, 180)}
<circle cx="0" cy="-104" r="17" fill="${PC.sk}"/><path d="M-18 -108Q0 -114 18 -108L19 -99Q0 -103 -19 -99Z" fill="#111"/><path d="M18 -106q10 -2 14 4q-8 0 -13 0z" fill="#111"/>
${E(-6, -104)}${E(6, -104)}<path d="M-7 -92q7 6 14 0" fill="none" stroke-width="2.5"/>
<path d="M-17 -110Q-17 -128 0 -128Q17 -128 17 -110Z" fill="${PC.pk}"/><path d="M-8 -126v14M0 -128v16M8 -126v14" fill="none" stroke="#c41f6a" stroke-width="2"/>${hose('M-18 -110H18', PC.pk, 5)}`; };

P.conductor = (K) => { const { PC, E, hose, glove } = K, N = PC.nv; return `
${legs(K, N, PC.dk, 6)}
${torso(N)}<g fill="${PC.ye}" stroke-width="1.6"><circle cx="-6" cy="-72" r="2.4"/><circle cx="-6" cy="-60" r="2.4"/><circle cx="-6" cy="-48" r="2.4"/><circle cx="6" cy="-72" r="2.4"/><circle cx="6" cy="-60" r="2.4"/><circle cx="6" cy="-48" r="2.4"/></g>
<path d="M-12 -40Q-2 -34 -2 -44" fill="none" stroke="${PC.ye}" stroke-width="2"/>
${hose('M-16 -80Q-34 -66 -36 -52', N, 6)}<path d="M-36 -48a6 6 0 0 1 12 0" fill="none" stroke-width="2.5"/><rect x="-42" y="-48" width="18" height="24" rx="3" fill="${PC.dk}"/><rect x="-38" y="-44" width="10" height="15" rx="2" fill="${PC.ye}"/><path d="M-33 -40v6" fill="none" stroke="${PC.or}" stroke-width="2.5"/>${glove(-31, -50, 180)}
<path d="M38 -118L42 -170" fill="none" stroke-width="4"/><path d="M42 -170L72 -162L42 -150Z" fill="${PC.lg}"/>
${hose('M16 -80Q34 -92 36 -114', N, 6)}${glove(38, -118, 0)}
<circle cx="0" cy="-102" r="17" fill="${PC.sk}"/>${E(-6, -104)}${E(6, -104)}
<path d="M0 -94q-7 -3 -13 2q6 3 13 -1q7 4 13 1q-6 -5 -13 -2z" fill="#e8e8ee" stroke-width="2"/>
<rect x="-3" y="-92" width="13" height="7" rx="2.5" fill="${PC.gy}" stroke-width="2"/><circle cx="12" cy="-88" r="4.5" fill="${PC.gy}" stroke-width="2"/>
<path d="M22 -96l8 -3M22 -88h9M22 -80l8 3" fill="none" stroke-width="2.2"/>
<path d="M-17 -112L-19 -130H19L17 -112Z" fill="${N}"/><path d="M-19 -113Q0 -105 24 -111L18 -115Q0 -112 -17 -116Z" fill="#111"/><rect x="-5" y="-127" width="10" height="7" rx="1.5" fill="${PC.ye}" stroke-width="2"/>`; };

P.professor = (K) => { const { PC, E, hose, glove } = K, T = '#a0784e'; return `
${legs(K, '#6b5a48', PC.br, 6)}
${torso(T)}<path d="M-8 -84L0 -66L8 -84Z" fill="#fff"/><path d="M-6 -86l6 3l6 -3v6l-6 -3l-6 3z" fill="${PC.rd}" stroke-width="2"/><path d="M-14 -70l-4 30M14 -70l4 30" fill="none" stroke="#7c5a36" stroke-width="2" stroke-dasharray="3 3"/>
${hose('M-16 -80Q-34 -70 -38 -58', T, 6)}${die(-52, -70, 3, 13, -14)}${die(-34, -72, 3, 13, 10)}${glove(-42, -58, 180)}<ellipse cx="-54" cy="-75" rx="3" ry="2" fill="#fff" stroke="none"/>
<path d="M36 -112L62 -166" fill="none" stroke-width="5"/><path d="M36 -112L62 -166" fill="none" stroke="${PC.tn}" stroke-width="2"/><circle cx="62" cy="-166" r="3" fill="${PC.rd}" stroke-width="2"/>
${hose('M16 -80Q32 -92 34 -110', T, 6)}${glove(36, -114, 20)}<circle cx="-14" cy="-50" r="5" fill="#7c5a36" stroke="none"/>
<circle cx="0" cy="-104" r="17" fill="${PC.sk}"/><path d="M-17 -106q-6 -6 -2 -12q4 2 4 8M17 -106q6 -6 2 -12q-4 2 -4 8" fill="#fff" stroke-width="2"/>
<path d="M-16 -100Q-18 -76 0 -72Q18 -76 16 -100Q8 -92 0 -94Q-8 -92 -16 -100Z" fill="#fff"/><path d="M-4 -88q4 3 8 0" fill="none" stroke-width="2"/>
${E(-6, -106)}${E(6, -106)}${lid(-6, -107, PC.sk)}${lid(6, -107, PC.sk)}<path d="M-12 -103h12M0 -103h12" fill="none" stroke-width="2"/><path d="M-1 -103q1 -2 2 0" fill="none" stroke-width="2"/>
<path d="M-14 -117V-112Q0 -108 14 -112V-117Z" fill="#111"/><path d="M-28 -120L0 -131L28 -120L0 -110Z" fill="#111"/>
<path d="M0 -121L22 -116V-100" fill="none" stroke="${PC.ye}" stroke-width="2.5"/><path d="M19 -102h6l-1 8h-4z" fill="${PC.ye}" stroke-width="1.8"/>`; };

const jaw = (rx, ry, up, n, c) => { let teeth = '';
  for (let i = 0; i < n; i++) { const t0 = Math.PI * (i + .12) / n, t1 = Math.PI * (i + .88) / n, tm = (t0 + t1) / 2, sy = up ? -1 : 1;
    const p = (t, k) => `${(-rx * Math.cos(t)).toFixed(1)} ${(sy * ry * k * Math.sin(t)).toFixed(1)}`;
    teeth += `M${p(t0, 1)}L${p(tm, .25)}L${p(t1, 1)}Z`; }
  const arc = `M${-rx} 0A${rx} ${ry} 0 0 ${up ? 1 : 0} ${rx} 0`;
  return `<path d="${teeth}" fill="#fff" stroke-width="2"/><path d="${arc}" fill="none" stroke-width="8"/><path d="${arc}" fill="none" stroke="${c}" stroke-width="3.5"/>`; };
P.trapper = (K) => { const { PC, E, hose, glove } = K, R = PC.rd, F = '#8a5a2b', M = '#9aa3b2'; return `
${legs(K, PC.br, '#5a3214', 7)}
${torso(R)}<path d="M-19 -70H19M-20 -54H20M-19 -40H19M-8 -84V-32M8 -84V-32" fill="none" stroke="#7a1020" stroke-width="2.5"/>
<path d="M-22 -36H22" fill="none" stroke-width="5"/><rect x="-5" y="-40" width="10" height="8" rx="1" fill="${PC.ye}" stroke-width="2"/>
${hose('M-16 -80Q-34 -66 -26 -54', R, 7)}${glove(-23, -52, 120)}
${link(43, -52, 80)}${link(44, -43, 0)}${link(44, -34, 80)}
<g transform="translate(44 -16)"><path d="M-33 0H-24M24 0H33" fill="none" stroke-width="8"/><path d="M-33 0H-24M24 0H33" fill="none" stroke="${M}" stroke-width="3.5"/>
<circle cx="-33" cy="0" r="4" fill="${M}" stroke-width="2"/><circle cx="33" cy="0" r="4" fill="${M}" stroke-width="2"/>
${jaw(24, 12, false, 5, M)}${jaw(24, 22, true, 5, M)}
<circle cx="-24" cy="0" r="4.5" fill="#6d7894" stroke-width="2"/><circle cx="24" cy="0" r="4.5" fill="#6d7894" stroke-width="2"/></g>
${hose('M16 -80Q34 -78 42 -64', R, 7)}${glove(43, -60, 170)}
<circle cx="0" cy="-102" r="17" fill="${PC.sk}"/><path d="M-17 -100Q-20 -78 0 -76Q20 -78 17 -100Q10 -92 0 -94Q-10 -92 -17 -100Z" fill="${F}"/><path d="M-5 -88q5 3 10 0" fill="none" stroke-width="2.2"/>
${E(-6, -104)}${E(6, -104)}<path d="M-12 -112l8 2M12 -112l-8 2" fill="none" stroke-width="3"/>
<path d="M-18 -110Q-19 -132 0 -132Q19 -132 18 -110Z" fill="${F}"/><path d="M-10 -128l2 4M0 -131v5M10 -128l-2 4" fill="none" stroke="#5a3214" stroke-width="2"/>
<path d="M-16 -116Q-34 -112 -38 -92Q-42 -76 -32 -72Q-34 -90 -18 -106Z" fill="${F}"/><path d="M-36 -98l7 4M-38 -86l7 3" fill="none" stroke="#3a2010" stroke-width="3.5"/>`; };

P.snowball = (K) => { const { PC, E, hose, glove, shoe } = K, W = '#f6fbff', B = '#cfe2ff'; return `
<path d="M-70 -48h-8M-66 -62h-10M-68 -34h-8" fill="none" stroke-width="2.5"/>
<path d="${lumpy(-68, -12, 6, 7, .12)}" fill="${W}"/><path d="${lumpy(-52, -16, 10, 8, .12)}" fill="${W}"/>
${hose('M-12 -22L-14 -9', PC.bl, 6)}${hose('M12 -22L14 -9', PC.bl, 6)}${shoe(-16, -5, PC.bl, 12, 6)}${shoe(16, -5, PC.bl, 12, 6)}
${hose('M-36 -60Q-52 -56 -52 -42', PC.rd, 5)}${glove(-52, -38, 180)}${hose('M36 -62Q52 -70 52 -86', PC.rd, 5)}${glove(52, -91, 0)}
<path d="${lumpy(0, -58, 38, 12, .07)}" fill="${W}"/><path d="M-32 -40Q-4 -14 32 -38Q8 -26 -32 -40Z" fill="${B}" stroke="none"/>
<g fill="${B}" stroke="none"><circle cx="-20" cy="-42" r="3"/><circle cx="18" cy="-30" r="2.5"/><circle cx="24" cy="-78" r="2.5"/></g><ellipse cx="-18" cy="-80" rx="6" ry="9" fill="#fff" stroke="none" transform="rotate(30 -18 -80)"/>
${E(-10, -64)}${E(10, -64)}<path d="M-10 -50Q0 -38 10 -50Z" fill="#111"/><circle cx="-21" cy="-52" r="4.5" fill="#ff9ac8" stroke="none"/><circle cx="21" cy="-52" r="4.5" fill="#ff9ac8" stroke="none"/>
<path d="M-22 -88Q-22 -112 0 -112Q22 -112 22 -88Z" fill="${PC.cy}"/><path d="M-10 -108v18M0 -112v22M10 -108v18" fill="none" stroke="#0098c2" stroke-width="2"/>${hose('M-23 -88Q0 -94 23 -88', '#fff', 5)}<circle cx="0" cy="-116" r="7" fill="${PC.pk}"/>`; };

P.mirrorball = (K) => { const { PC, E, hose, glove, shoe, starPts } = K, cx = 0, cy = -110, r = 27; let g = '', t = '';
  for (const f of [-.66, -.33, 0, .33, .66]) { const y = cy + r * f, w = r * Math.sqrt(1 - f * f); g += `M${(cx - w).toFixed(1)} ${y.toFixed(1)}Q${cx} ${(y + 3).toFixed(1)} ${(cx + w).toFixed(1)} ${y.toFixed(1)}`; }
  for (const f of [.38, .72]) { const rx = (r * f).toFixed(1); g += `M${cx} ${cy - r}A${rx} ${r} 0 0 0 ${cx} ${cy + r}M${cx} ${cy - r}A${rx} ${r} 0 0 1 ${cx} ${cy + r}`; }
  [[-16, -130, PC.cy], [10, -128, '#fff'], [18, -100, PC.pk], [-20, -96, '#fff'], [2, -88, PC.ye], [-6, -132, '#fff']].forEach(([x, y, c]) => { t += `<rect x="${x}" y="${y}" width="6" height="6" fill="${c}" stroke="none"/>`; });
  return `${hose('M-9 -40Q-12 -24 -18 -14', PC.pu, 8)}${hose('M9 -40Q12 -24 18 -14', PC.pu, 8)}<path d="M-30 -18L-8 -18L-6 -10L-32 -10Z" fill="${PC.pu}"/><path d="M8 -18L30 -18L32 -10L6 -10Z" fill="${PC.pu}"/>
<rect x="-34" y="-12" width="22" height="10" rx="2" fill="${PC.ye}"/><rect x="12" y="-12" width="22" height="10" rx="2" fill="${PC.ye}"/>
<path d="M-16 -82Q-20 -60 -16 -38H16Q20 -60 16 -82Z" fill="${PC.pk}"/><path d="M-12 -82L-22 -70L-4 -76ZM12 -82L22 -70L4 -76Z" fill="#fff"/><path d="M-16 -40H16" fill="none" stroke-width="5"/><rect x="-5" y="-44" width="10" height="8" fill="${PC.ye}" stroke-width="2"/>
${hose('M-14 -76Q-30 -62 -20 -52', PC.pk, 6)}${glove(-18, -52, 120)}${hose('M14 -78Q34 -90 44 -110', PC.pk, 6)}${glove(46, -115, 20)}
<path d="M0 -84v-2" fill="none" stroke-width="4"/>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="#c3cde0"/>${t}<path d="${g}" fill="none" stroke="#6d7894" stroke-width="1.6"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="none"/>
<rect x="-4" y="-142" width="8" height="5" fill="${PC.gy}" stroke-width="2"/><path d="M0 -142v-10" fill="none" stroke-width="2"/>
${E(-9, -112)}${E(9, -112)}<path d="M-9 -100Q0 -90 9 -100Z" fill="#111"/>
${spark(-46, -146, 8)}${spark(42, -150, 6, '#fff')}${spark(-54, -110, 5, PC.cy)}<polygon points="${starPts(7, 3)}" transform="translate(60 -134)" fill="${PC.pk}" stroke-width="2"/>`; };

P.anchor = (K) => { const { PC, E, hose, glove, shoe } = K, I = '#8b94a5'; let ch = '';
  [[46, -64, 70], [52, -54, 20], [58, -44, 70], [62, -33, 20], [66, -22, 70], [69, -11, 20]].forEach(([x, y, r]) => { ch += link(x, y, r); });
  return `${hose('M-9 -26L-11 -9', PC.nv, 6)}${hose('M9 -26L11 -9', PC.nv, 6)}${shoe(-14, -5, PC.dk)}${shoe(14, -5, PC.dk)}
<rect x="-7" y="-92" width="14" height="66" rx="3" fill="${I}"/>
<path d="M-34 -52Q-30 -20 0 -18Q30 -20 34 -52L26 -48Q22 -30 0 -28Q-22 -30 -26 -48Z" fill="${I}"/><path d="M-40 -60L-32 -42L-22 -52ZM40 -60L32 -42L22 -52Z" fill="${I}"/>
<rect x="-30" y="-88" width="60" height="11" rx="5.5" fill="${I}"/><path d="M-24 -84h10" fill="none" stroke="#c9cfdb" stroke-width="2.5"/>
${hose('M-28 -82Q-44 -76 -46 -60', I, 6)}${glove(-46, -56, 180)}${ch}${hose('M28 -82Q44 -80 44 -68', I, 6)}${glove(44, -64, 180)}
<circle cx="0" cy="-108" r="17" fill="${I}"/><path d="M-12 -116q-2 -6 4 -8" fill="none" stroke="#c9cfdb" stroke-width="2.5"/>
<circle cx="0" cy="-131" r="7" fill="none" stroke-width="7"/><circle cx="0" cy="-131" r="7" fill="none" stroke="${I}" stroke-width="3"/>
<path d="M-12 -116l8 3M12 -116l-8 3" fill="none" stroke-width="3.5"/>${E(-6, -108)}${E(6, -108)}<path d="M-8 -98Q0 -91 8 -98Z" fill="#111"/><path d="M-5 -97h10" fill="none" stroke="#fff" stroke-width="2"/>`; };

P.bingocaller = (K) => { const { PC, E, hose, glove } = K, V = PC.pu; let mesh = '';
  for (const f of [-.5, 0, .5]) { const w = 10 * Math.sqrt(1 - f * f); mesh += `M${(-w).toFixed(1)} ${(f * 10).toFixed(1)}H${w.toFixed(1)}M${(f * 10).toFixed(1)} ${(-w).toFixed(1)}V${w.toFixed(1)}`; }
  return `
<path d="M28 -8L44 -48L60 -8" fill="none" stroke-width="7"/><path d="M28 -8L44 -48L60 -8" fill="none" stroke="${PC.ye}" stroke-width="3"/><ellipse cx="44" cy="-6" rx="20" ry="4" fill="${PC.ye}"/>
<circle cx="44" cy="-68" r="22" fill="#fff"/><g stroke-width="2"><circle cx="36" cy="-60" r="5.5" fill="${PC.rd}"/><circle cx="48" cy="-56" r="5.5" fill="${PC.bl}"/><circle cx="54" cy="-66" r="5" fill="${PC.lg}"/><circle cx="40" cy="-74" r="5" fill="${PC.or}"/><circle cx="50" cy="-80" r="4.5" fill="${PC.pk}"/></g>
<path d="M44 -90V-46M22 -68H66" fill="none" stroke-width="2.5"/><ellipse cx="44" cy="-68" rx="10" ry="22" fill="none" stroke-width="2.5"/><circle cx="44" cy="-68" r="22" fill="none" stroke-width="4"/>
<path d="M66 -68h8v12" fill="none" stroke-width="3"/><circle cx="74" cy="-54" r="3.5" fill="${PC.rd}" stroke-width="2"/>
<g transform="translate(-14 0)">${legs(K, PC.dk, PC.dk, 6)}
${torso('#fff')}<path d="M-18 -84Q-22 -58 -18 -32H-6L-4 -84ZM18 -84Q22 -58 18 -32H6L4 -84Z" fill="${V}"/><g fill="#fff" stroke="none"><circle cx="-12" cy="-70" r="1.6"/><circle cx="-14" cy="-52" r="1.6"/><circle cx="-10" cy="-42" r="1.6"/><circle cx="12" cy="-64" r="1.6"/><circle cx="14" cy="-46" r="1.6"/><circle cx="10" cy="-76" r="1.6"/></g>
<path d="M-7 -86l7 3l7 -3v7l-7 -3l-7 3z" fill="${PC.ye}" stroke-width="2"/>
${hose('M16 -80Q30 -96 32 -116', V, 6)}<circle cx="34" cy="-134" r="10" fill="#fff"/><path d="M25 -136h18" fill="none" stroke="${PC.bl}" stroke-width="5"/>${txt(34, -126, '7', 8)}${glove(33, -121, 0)}
<circle cx="0" cy="-104" r="17" fill="${PC.sk}"/><path d="M-16 -110Q-24 -138 6 -136Q26 -134 18 -112Q14 -126 -2 -122Q-12 -122 -16 -110Z" fill="${PC.dk}"/><path d="M-4 -132q8 -3 14 2" fill="none" stroke="#fff" stroke-width="2"/>
${E(-5, -106)}${E(7, -106)}<path d="M-4 -97Q2 -88 8 -97Z" fill="#111"/>
<path d="M-34 -96Q-50 -80 -40 -64Q-34 -54 -44 -44" fill="none" stroke-width="2.5"/>
${hose('M-16 -80Q-36 -72 -36 -84', V, 6)}<path d="M-31 -94L-40 -74" fill="none" stroke-width="10"/><path d="M-31 -94L-40 -74" fill="none" stroke="${PC.dk}" stroke-width="5.5"/>
<circle cx="-26" cy="-104" r="10.5" fill="#c3cde0" stroke-width="3"/><path d="${mesh}" transform="translate(-26 -104)" fill="none" stroke="#6d7894" stroke-width="1.6"/><circle cx="-26" cy="-104" r="10.5" fill="none" stroke-width="3"/>
<path d="M-34 -98Q-26 -91 -18 -98" fill="none" stroke-width="5"/><path d="M-34 -98Q-26 -91 -18 -98" fill="none" stroke="${PC.dk}" stroke-width="2"/><ellipse cx="-29" cy="-109" rx="3" ry="2" fill="#fff" stroke="none"/>
${glove(-36, -82, 30)}<path d="M-12 -122q-4 -5 0 -9M-17 -118q-6 -6 -1 -13" fill="none" stroke-width="2" transform="translate(-14 4)"/></g>`; };

P.engineer = (K) => { const { PC, E, hose, glove } = K, V = '#d7ff1f', B = '#3d7bd9', H = '#ffd21f', S = '#dfe3ea', P2 = '#2a62c9'; return `
${legs(K, '#2f4a7a', '#7a4a1e', 7)}<path d="M-25 -6h22M3 -6h22" fill="none" stroke="#3a2010" stroke-width="2"/>
${torso(B)}<path d="M-18 -84Q-22 -58 -18 -32H-5L-7 -84ZM18 -84Q22 -58 18 -32H5L7 -84Z" fill="${V}"/>
<path d="M-20 -62H-6M6 -62H20M-19 -46H-6M6 -46H19" fill="none" stroke-width="7"/><path d="M-20 -62H-6M6 -62H20M-19 -46H-6M6 -46H19" fill="none" stroke="${S}" stroke-width="3.5"/>
<path d="M-22 -34H22" fill="none" stroke-width="5"/>
${hose('M-16 -80Q-30 -70 -34 -66', B, 6)}
<rect x="-72" y="-90" width="38" height="32" fill="${P2}"/><path d="M-68 -84h30M-68 -78h30M-68 -72h30M-68 -66h30M-62 -88v28M-56 -88v28M-44 -88v28M-38 -88v28" fill="none" stroke="#5d8ee8" stroke-width="1"/>
<path d="M-53 -87Q-47 -80 -47 -70V-66H-59V-70Q-59 -80 -53 -87ZM-59 -71L-64 -63H-59M-47 -71L-42 -63H-47" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="-53" cy="-76" r="2.4" fill="none" stroke="#fff" stroke-width="1.5"/>
<rect x="-75" y="-95" width="44" height="8" rx="4" fill="#5d8ee8"/><rect x="-75" y="-62" width="44" height="8" rx="4" fill="#5d8ee8"/>${glove(-34, -66, 90)}
${hose('M16 -80Q32 -90 36 -108', B, 6)}
<g transform="translate(44 -128) rotate(18)"><rect x="-3.5" y="-14" width="7" height="30" rx="3" fill="${S}"/><path d="M-4 -31A9 9 0 1 0 4 -31L4 -24L-4 -24Z" fill="${S}"/><path d="M-1 -6v14" fill="none" stroke="#9aa3b2" stroke-width="2"/></g>${glove(38, -112, 10)}
<circle cx="0" cy="-102" r="17" fill="${PC.sk}"/>${E(-6, -98)}${E(6, -98)}
<path d="M-9 -89Q-4 -93 0 -90Q4 -93 9 -89Q4 -86 0 -88Q-4 -86 -9 -89Z" fill="#7a4a1e" stroke-width="2"/><path d="M-5 -85Q0 -80 5 -85" fill="none" stroke-width="2.2"/>
<path d="M-19 -108Q-19 -132 0 -132Q19 -132 19 -108Z" fill="${H}"/><path d="M0 -132V-110M-9 -129l2 19M9 -129l-2 19" fill="none" stroke="#d9a800" stroke-width="2.5"/>
<rect x="-25" y="-112" width="50" height="6" rx="3" fill="${H}"/>`; };
// Build-stage props for Melara; same ground origin as a racer, drawn smaller.
const rocketBody = (PC, full) => (full ? `<path d="M-9 -12V-50Q-9 -62 0 -72Q9 -62 9 -50V-12Z" fill="#fff"/><path d="M-8.6 -55Q-7 -64 0 -72Q7 -64 8.6 -55Z" fill="${PC.rd}"/><circle cx="0" cy="-40" r="4.5" fill="${PC.cy}" stroke-width="2.5"/>`
  : `<path d="M-9 -12V-40H9V-12Z" fill="#fff"/><ellipse cx="0" cy="-40" rx="9" ry="2.6" fill="#9aa3b2" stroke-width="2"/>`)
  + `<path d="M-9 -24H9" fill="none" stroke="${PC.rd}" stroke-width="3"/><path d="M-9 -32L-18 -16V-9L-9 -14ZM9 -32L18 -16V-9L9 -14Z" fill="${PC.rd}"/><rect x="-6" y="-12" width="12" height="5" fill="#8b94a5" stroke-width="2"/>`;
P.engineer_rocket1 = (K) => { const O = K.PC.or; return { sc: .9, s: `
<path d="M-16 -2V-58M16 -2V-58M-16 -20L16 -38M16 -20L-16 -38M-16 -38L16 -56" fill="none" stroke-width="6"/><path d="M-16 -2V-58M16 -2V-58M-16 -20L16 -38M16 -20L-16 -38M-16 -38L16 -56" fill="none" stroke="${O}" stroke-width="2.5"/>
<path d="M-20 -20H20M-20 -38H20M-20 -56H20" fill="none" stroke-width="6"/><path d="M-20 -20H20M-20 -38H20M-20 -56H20" fill="none" stroke="${O}" stroke-width="2.5"/>
<rect x="-24" y="-7" width="48" height="7" rx="1.5" fill="#c08a3e"/>${rocketBody(K.PC, false)}
<path d="M3 -46l3 -5l3 5M-7 -44l4 -3" fill="none" stroke="${K.PC.ye}" stroke-width="2"/>` }; };
P.engineer_rocket2 = (K) => ({ sc: .9, s: `<path d="M-14 -8L-10 -2H10L14 -8Z" fill="#6d7894"/><rect x="-24" y="-8" width="48" height="6" rx="2" fill="#8b94a5"/>${rocketBody(K.PC, true)}` });
P.engineer_flame = (K) => ({ sc: .9, s: `<path d="M-11 -48Q-15 -28 -7 -16Q-3 -8 0 0Q3 -8 7 -16Q15 -28 11 -48Z" fill="${K.PC.or}"/>
<path d="M-6 -48Q-8 -32 -3 -22Q-1 -16 0 -12Q1 -16 3 -22Q8 -32 6 -48Z" fill="${K.PC.ye}" stroke-width="2"/><path d="M-2 -48Q-3 -38 0 -32Q3 -38 2 -48Z" fill="#fff" stroke="none"/>
<path d="M-16 -30l-5 4M16 -30l5 4M-12 -14l-4 5M12 -14l4 5" fill="none" stroke="${K.PC.or}" stroke-width="3"/>` });

P.gambler = (K) => { const { PC, E, hose, glove } = K, V = '#2fbf71'; return `
${legs(K, PC.dk, PC.br, 6)}
${torso('#fff')}<path d="M-18 -84Q-22 -58 -18 -32H-3L-6 -84ZM18 -84Q22 -58 18 -32H3L6 -84Z" fill="${PC.rd}"/><g fill="${PC.ye}" stroke-width="1.5"><circle cx="-6" cy="-64" r="2"/><circle cx="-6" cy="-50" r="2"/></g>
<path d="M-6 -86l6 3l6 -3v6l-6 -3l-6 3z" fill="${PC.dk}" stroke-width="2"/>
${hose('M-16 -80Q-30 -66 -36 -60', '#fff', 6)}<path d="M-30 -72l6 -4" fill="none" stroke="${PC.rd}" stroke-width="4"/>
<g transform="translate(-44 -64)"><rect x="-8" y="-24" width="16" height="22" rx="2" fill="#fff" transform="rotate(-24)"/><rect x="-8" y="-24" width="16" height="22" rx="2" fill="#fff"/><rect x="-8" y="-24" width="16" height="22" rx="2" fill="#fff" transform="rotate(24)"/>
<path d="M0 -10c-5 -4 -6 -8 -3 -10c1.5 -1 3 0 3 1c0 -1 1.5 -2 3 -1c3 2 2 6 -3 10z" fill="${PC.rd}" stroke-width="1.5"/><path d="M8 -18q2 -3 4 0q-2 3 -4 0z" fill="#111" stroke="none" transform="rotate(24)"/></g>${glove(-40, -60, 200)}
${hose('M16 -80Q32 -96 36 -112', '#fff', 6)}<path d="M28 -96l6 -3" fill="none" stroke="${PC.rd}" stroke-width="4"/>${die(32, -134, 5, 14, -16)}${die(50, -128, 2, 14, 20)}${glove(38, -117, 0)}
<path d="M24 -146l-4 -6M60 -144l5 -5M66 -128h7" fill="none" stroke-width="2.5"/>
<circle cx="0" cy="-104" r="17" fill="${PC.sk}"/><path d="M-17 -110Q-16 -124 0 -124Q16 -124 17 -110Z" fill="${PC.dk}"/>
<path d="M-20 -112Q0 -120 20 -112L32 -104Q0 -110 -32 -104Z" fill="${V}"/>
${E(-6, -102)}<path d="M2 -102q4 -4 8 0" fill="none" stroke-width="3"/><path d="M-6 -93q4 -3 7 0q3 -3 7 0" fill="none" stroke-width="2.5"/><path d="M-5 -89q6 4 12 -2" fill="none" stroke-width="2"/>`; };

P.grandfatherclock = (K) => { const { PC, E, hose, glove } = K, W = PC.br, D = '#6b3a18', G = '#c9f1ff';
  let ticks = ''; for (const a of [90, 180, 270]) ticks += `<path d="M0 -15.5v3.5" fill="none" stroke-width="2.2" transform="rotate(${a})"/>`;
  return `<style>@keyframes ma-gfc-swing{from{transform:rotate(11deg)}to{transform:rotate(-11deg)}}
@media (prefers-reduced-motion:no-preference){.bob .ma-gfc-pend{transform-box:fill-box;transform-origin:50% 0;animation:ma-gfc-swing .9s ease-in-out infinite alternate}}</style>
${legs(K, D, PC.dk, 6, 9, -34)}
<rect x="-23" y="-42" width="46" height="10" rx="3" fill="${D}"/>
<rect x="-17" y="-94" width="34" height="54" rx="3" fill="${W}"/><rect x="-12" y="-89" width="24" height="43" rx="10" fill="${G}"/>
<path d="M6 -84q2 5 0 10" fill="none" stroke="#fff" stroke-width="2.5"/>
<g class="ma-gfc-pend" transform="rotate(11 0 -88)"><path d="M0 -88V-63" fill="none" stroke-width="3"/><circle cx="0" cy="-58" r="6.5" fill="${PC.ye}"/><circle cx="-2" cy="-60" r="2" fill="#fff" stroke="none"/></g>
${hose('M-16 -84Q-34 -92 -38 -114', W, 6)}${glove(-38, -119, -10)}${hose('M16 -84Q32 -76 34 -58', W, 6)}${glove(34, -54, 180)}
<rect x="-24" y="-136" width="48" height="44" rx="5" fill="${W}"/>
<path d="M-28 -134Q-20 -150 -6 -146L0 -154L6 -146Q20 -150 28 -134Z" fill="${D}"/><circle cx="0" cy="-157" r="4.5" fill="${PC.ye}"/>
<circle cx="0" cy="-114" r="20" fill="${PC.ye}"/><circle cx="0" cy="-114" r="15" fill="${PC.cr}" stroke-width="2"/>
<g transform="translate(0 -114)">${ticks}</g>
${E(-6, -120)}${E(6, -120)}
<path d="M0 -106Q-5 -103 -9 -105Q-12 -107 -11 -111L-7 -108Q-3 -107.5 0 -106Z" fill="${PC.dk}" stroke-width="1.5"/>
<path d="M0 -106Q6 -102.5 11 -104.5Q14.5 -106.5 13.5 -111L9 -107.5Q4 -107 0 -106Z" fill="${PC.dk}" stroke-width="1.5"/>
<circle cx="0" cy="-106" r="2.4" fill="${PC.ye}" stroke-width="1.5"/>
<path d="M44 -132q6 -4 10 0M46 -122q6 -3 10 1" fill="none" stroke-width="2.2"/><path d="M-50 -66l-6 -2M-48 -56h-7" fill="none" stroke-width="2.2"/>`; };

P.jackpot = (K) => { const { PC, E, hose, glove } = K, C = PC.rd; return `
${legs(K, PC.dk, PC.ye, 6, 12, -32)}
<path d="M30 -60H40V-112" fill="none" stroke-width="8"/><path d="M30 -60H40V-112" fill="none" stroke="${PC.gy}" stroke-width="4"/><circle cx="40" cy="-118" r="8" fill="${C}"/><ellipse cx="38" cy="-121" rx="2.5" ry="2" fill="#fff" stroke="none"/>
${hose('M-30 -74Q-46 -84 -48 -102', C, 6)}${glove(-48, -107, 0)}<circle cx="-50" cy="-124" r="8" fill="${PC.ye}"/>${txt(-50, -120.5, '$', 10, '#b07a00')}
<rect x="-30" y="-108" width="60" height="76" rx="8" fill="${C}"/><path d="M-30 -104Q-30 -138 0 -138Q30 -138 30 -104Z" fill="${PC.ye}"/>
<rect x="-25" y="-100" width="50" height="26" rx="3" fill="#fff"/><path d="M-8 -100v26M8 -100v26" fill="none" stroke-width="2.5"/>
${txt(-16.5, -80, '7', 21, C)}${txt(0, -80, '7', 21, C)}${txt(16.5, -80, '7', 21, C)}
<rect x="-18" y="-58" width="36" height="12" rx="3" fill="#111"/><g fill="${PC.ye}" stroke-width="2"><ellipse cx="-8" cy="-48" rx="5" ry="3"/><ellipse cx="4" cy="-46" rx="5" ry="3"/><ellipse cx="-2" cy="-42" rx="5" ry="3"/></g>
<path d="M-28 -66H28" fill="none" stroke="#b81424" stroke-width="2"/>
${E(-9, -121)}${E(9, -121)}<path d="M-6 -110q6 4 12 0" fill="none" stroke-width="2.5"/>
<path d="M0 -138v-8" fill="none" stroke-width="3"/><circle cx="0" cy="-150" r="6" fill="${PC.pk}"/><path d="M-12 -160l-4 -5M0 -164v-6M12 -160l4 -5M-16 -148h-6M16 -148h6" fill="none" stroke-width="2.5"/>`; };

P.chauffeur = (K) => { const { PC, E, hose, glove } = K, G = '#555c6b', W = '#c08a3e'; return `
${legs(K, '#3b404c', PC.dk, 6)}
${torso(G)}<path d="M-8 -84L0 -72L8 -84Z" fill="#fff"/><path d="M-4 -78h8l-2 10h-4z" fill="${PC.dk}" stroke-width="1.5"/>
<g fill="${PC.ye}" stroke-width="1.5"><circle cx="-8" cy="-42" r="2.2"/><circle cx="8" cy="-42" r="2.2"/></g>
<circle cx="0" cy="-60" r="19" fill="none" stroke-width="10"/><circle cx="0" cy="-60" r="19" fill="none" stroke="${W}" stroke-width="5"/>
<path d="M-19 -60H19M0 -60V-41" fill="none" stroke-width="6"/><path d="M-19 -60H19M0 -60V-41" fill="none" stroke="${W}" stroke-width="2"/><circle cx="0" cy="-60" r="5.5" fill="${PC.gy}" stroke-width="2.5"/>
${hose('M-16 -80Q-30 -76 -22 -70', G, 6)}${glove(-18, -73, 60)}${hose('M16 -80Q30 -76 22 -70', G, 6)}${glove(18, -73, -60)}
<circle cx="0" cy="-104" r="17" fill="${PC.sk}"/>${E(-6, -104)}${E(6, -104)}<path d="M0 -95q-6 -3 -11 2q6 2 11 -1q5 3 11 1q-5 -5 -11 -2z" fill="${PC.br}" stroke-width="2"/><path d="M-4 -88q4 2 8 0" fill="none" stroke-width="2"/>
<path d="M-16 -114Q-22 -128 0 -130Q22 -128 16 -114Z" fill="${G}"/><path d="M-17 -112Q0 -104 20 -110L16 -116Q0 -112 -15 -116Z" fill="#111"/>
<path d="M-16 -116H16" fill="none" stroke="${PC.dk}" stroke-width="3"/><path d="M-4 -126h8l-4 6z" fill="${PC.ye}" stroke-width="2"/>`; };

P.crashtestdummy = (K) => { const { PC, E, hose, glove, starPts } = K, D = '#f5d76e';
  const tgt = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke-width="2"/><path d="M${x} ${y}V${y - r}A${r} ${r} 0 0 1 ${x + r} ${y}ZM${x} ${y}V${y + r}A${r} ${r} 0 0 1 ${x - r} ${y}Z" fill="#111" stroke="none"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke-width="2"/>`;
  return `${legs(K, D, PC.dk, 7)}<g fill="${PC.gy}" stroke-width="2"><circle cx="-10" cy="-20" r="4"/><circle cx="10" cy="-20" r="4"/></g>
${torso(D)}<path d="M-18 -40H18" fill="none" stroke-width="2"/>${tgt(0, -64, 9)}${txt(0, -45, '04', 8, '#111')}
${hose('M-16 -80Q-36 -84 -42 -98', D, 6)}<circle cx="-30" cy="-86" r="3.5" fill="${PC.gy}" stroke-width="2"/>${glove(-44, -103, -25)}
${hose('M16 -80Q36 -84 42 -98', D, 6)}<circle cx="30" cy="-86" r="3.5" fill="${PC.gy}" stroke-width="2"/>${glove(44, -103, 25)}
<rect x="-5" y="-92" width="10" height="9" fill="${PC.gy}" stroke-width="2"/>
<ellipse cx="0" cy="-108" rx="17" ry="19" fill="${D}"/>${tgt(-12, -115, 5)}<path d="M0 -127V-118" fill="none" stroke-width="2"/>
${E(-2, -106)}${E(9, -106)}<path d="M-6 -95Q3 -86 11 -96Q3 -92 -6 -95Z" fill="#111"/><path d="M12 -122q4 2 4 6" fill="none" stroke-width="2"/>
<ellipse cx="0" cy="-134" rx="26" ry="7" fill="none" stroke-width="2" stroke-dasharray="4 4"/>
<polygon points="${starPts(6, 2.6)}" transform="translate(-24 -136)" fill="${PC.ye}" stroke-width="2"/><polygon points="${starPts(6, 2.6)}" transform="translate(22 -131)" fill="${PC.ye}" stroke-width="2"/><polygon points="${starPts(5, 2.2)}" transform="translate(6 -142)" fill="${PC.ye}" stroke-width="2"/>`; };

P.tolltroll = (K) => { const { PC, E, hose, glove } = K, T = '#7fb069', L = '#b5d99c'; return `
<rect x="-74" y="-56" width="126" height="9" rx="2" fill="#fff"/><path d="M-64 -51.5h10M-44 -51.5h10M-24 -51.5h10M-4 -51.5h10M16 -51.5h10M36 -51.5h10" fill="none" stroke="${PC.rd}" stroke-width="9" stroke-linecap="butt"/><rect x="-74" y="-56" width="126" height="9" rx="2" fill="none"/>
<rect x="49" y="-112" width="8" height="108" fill="${PC.br}"/><rect x="40" y="-8" width="26" height="8" rx="2" fill="#5a3214"/>
<rect x="32" y="-146" width="44" height="32" rx="4" fill="${PC.ye}"/>${txt(54, -127, 'TOLL', 12)}${txt(54, -118, 'PAY 2', 6.5)}
${hose('M-12 -28Q-14 -18 -16 -10', T, 9)}${hose('M12 -28Q14 -18 16 -10', T, 9)}<ellipse cx="-20" cy="-6" rx="13" ry="6" fill="${T}"/><ellipse cx="20" cy="-6" rx="13" ry="6" fill="${T}"/><path d="M-28 -8v3M-23 -9v3M28 -8v3M23 -9v3" fill="none" stroke-width="1.6"/>
<path d="M-30 -30C-36 -60 -26 -86 0 -88C26 -86 36 -60 30 -30Q0 -20 -30 -30Z" fill="${T}"/><ellipse cx="0" cy="-54" rx="16" ry="18" fill="${L}" stroke="none"/>
<path d="M-31 -40Q0 -30 31 -40L31 -28Q0 -18 -31 -28Z" fill="${PC.br}"/><path d="M-14 -34l-3 8M10 -33l3 8" fill="none" stroke="#5a3214" stroke-width="2"/>
${hose('M-26 -72Q-44 -64 -46 -52', T, 8)}${glove(-46, -48, 200)}<ellipse cx="-50" cy="-60" rx="8" ry="4" fill="${PC.ye}"/><ellipse cx="-50" cy="-64" rx="8" ry="4" fill="${PC.ye}"/>
${hose('M26 -74Q40 -80 48 -76', T, 8)}${glove(51, -76, 90)}
<path d="M-18 -108L-34 -118L-22 -98ZM18 -108L34 -118L22 -98Z" fill="${T}"/><circle cx="0" cy="-100" r="21" fill="${T}"/>
<path d="M-12 -120l-2 -12l8 6l4 -10l5 9l7 -8l1 12" fill="${PC.or}"/>
<path d="M-12 -110l9 3M12 -110l-9 3" fill="none" stroke-width="4"/>${E(-6, -104)}${E(6, -104)}
<ellipse cx="0" cy="-94" rx="7" ry="6" fill="#5e9a4a"/><path d="M-11 -84Q0 -78 11 -84" fill="none" stroke-width="3"/><path d="M-8 -84l1 -7l3 6M8 -84l-1 -7l-3 6" fill="#fff" stroke-width="2"/>`; };

P.taxcollector = (K) => { const { PC, E, hose, glove } = K, S = '#3d4a66'; return `
${legs(K, S, PC.dk, 6)}
${torso(S)}<path d="M-12 -82Q-15 -58 -12 -34M-6 -84V-32M6 -84V-32M12 -82Q15 -58 12 -34" fill="none" stroke="#6b7a9c" stroke-width="1.5"/><path d="M-8 -84L0 -70L8 -84Z" fill="#fff"/><path d="M-3 -80h6l-1 14l-2 3l-2 -3z" fill="${PC.gn}" stroke-width="1.5"/>
${hose('M-16 -80Q-34 -70 -36 -56', S, 6)}<g transform="rotate(-8 -44 -50)"><path d="M-60 -64Q-52 -68 -44 -64V-40Q-52 -44 -60 -40Z" fill="#fff"/><path d="M-44 -64Q-36 -68 -28 -64V-40Q-36 -44 -44 -40Z" fill="#fff"/>
<path d="M-57 -58h9M-57 -53h9M-57 -48h6M-41 -58h9M-41 -53h9M-41 -48h6" fill="none" stroke-width="1.4"/>${txt(-36, -42, '%', 7, PC.rd)}</g>${glove(-44, -40, 180)}
<g transform="rotate(-18 40 -126)"><rect x="34" y="-150" width="12" height="18" rx="2" fill="${PC.br}"/><circle cx="40" cy="-153" r="6" fill="${PC.br}"/><rect x="26" y="-132" width="28" height="12" rx="2" fill="${PC.rd}"/>${txt(40, -122, 'TAX', 8, '#fff')}</g>
${hose('M16 -80Q32 -92 34 -110', S, 6)}${glove(36, -114, -10)}
<circle cx="0" cy="-104" r="16" fill="${PC.sk}"/><path d="M0 -104l6 8h-6" fill="${PC.sk}" stroke-width="2"/>
${E(-6, -106)}${E(6, -106)}<path d="M-12 -108h11M1 -108h11" fill="none" stroke-width="2"/><path d="M-1 -108q1 -2 2 0" fill="none" stroke-width="2"/>
<path d="M-12 -112l8 2M12 -112l-8 2" fill="none" stroke-width="2.5"/><path d="M-6 -92q6 3 12 -2" fill="none" stroke-width="2.5"/><path d="M4 -91l2 3" fill="none" stroke-width="2"/>
<path d="M-15 -116Q-16 -134 0 -134Q16 -134 15 -116Z" fill="#111"/><ellipse cx="0" cy="-116" rx="22" ry="4.5" fill="#111"/><path d="M-14 -120H14" fill="none" stroke="${PC.rd}" stroke-width="3"/>`; };

P.swapmeet = (K) => { const { PC, E, hose, glove } = K, C = PC.tn, L = PC.pu;
  const watch = (x, y) => `<path d="M${x} ${y - 8}v16" fill="none" stroke="#5a3214" stroke-width="5"/><circle cx="${x}" cy="${y}" r="5" fill="${PC.ye}" stroke-width="2"/><path d="M${x} ${y}v-3M${x} ${y}h2" fill="none" stroke-width="1.2"/>`;
  return `${legs(K, '#4a3a2a', PC.dk, 6)}
<path d="M-24 -86Q-32 -50 -30 -20H30Q32 -50 24 -86Z" fill="${L}"/>${watch(-17, -66)}${watch(-15, -44)}${watch(16, -64)}${watch(14, -42)}
<path d="M-4 -80h8v6h-8z" fill="${PC.gy}" stroke-width="2"/><path d="M-6 -56q6 -4 12 0l-2 10h-8z" fill="${PC.ye}" stroke-width="2"/>
<path d="M-24 -86Q-40 -50 -38 -18L-26 -20Q-26 -50 -16 -84Z" fill="${C}"/><path d="M24 -86Q40 -50 38 -18L26 -20Q26 -50 16 -84Z" fill="${C}"/>
${hose('M-22 -82Q-40 -76 -38 -62', C, 6)}${glove(-34, -60, 120)}${hose('M22 -82Q40 -76 38 -62', C, 6)}${glove(34, -60, -120)}
<circle cx="0" cy="-104" r="17" fill="${PC.sk}"/><g fill="#8a6a4a" stroke="none"><circle cx="-8" cy="-92" r="1"/><circle cx="-4" cy="-90" r="1"/><circle cx="4" cy="-90" r="1"/><circle cx="8" cy="-92" r="1"/></g>
<ellipse cx="-5" cy="-104" rx="4.8" ry="7.2" fill="#fff"/><ellipse cx="7" cy="-104" rx="4.8" ry="7.2" fill="#fff"/><ellipse cx="-2.5" cy="-102" rx="2.7" ry="4.7" fill="#111" stroke="none"/><ellipse cx="9.5" cy="-102" rx="2.7" ry="4.7" fill="#111" stroke="none"/>
<path d="M-6 -96Q2 -88 10 -97Q2 -93 -6 -96Z" fill="#fff" stroke-width="2"/>
<path d="M-15 -112Q-16 -128 0 -128Q16 -128 15 -112Z" fill="#6b4a2e"/><path d="M-4 -128q4 4 8 0" fill="none" stroke-width="2"/><ellipse cx="0" cy="-112" rx="25" ry="5" fill="#6b4a2e"/><path d="M-15 -116H15" fill="none" stroke="${PC.dk}" stroke-width="3.5"/>
<g transform="translate(46 -140)"><path d="M-12 -2A12 12 0 0 1 10 -7" fill="none" stroke-width="8"/><path d="M-12 -2A12 12 0 0 1 10 -7" fill="none" stroke="${PC.cy}" stroke-width="4"/><path d="M6 -14L15 -5L4 -2Z" fill="${PC.cy}" stroke-width="2"/>
<path d="M12 2A12 12 0 0 1 -10 7" fill="none" stroke-width="8"/><path d="M12 2A12 12 0 0 1 -10 7" fill="none" stroke="${PC.pk}" stroke-width="4"/><path d="M-6 14L-15 5L-4 2Z" fill="${PC.pk}" stroke-width="2"/></g>`; };

P.pharmacist = (K) => { const { PC, E, hose, glove } = K, T = '#21b3a0', Hr = '#6b3a1e'; return `
${legs(K, T, '#fff', 6)}
<path d="M-20 -84Q-26 -52 -24 -20H24Q26 -52 20 -84Z" fill="#fff"/><path d="M-8 -84L0 -68L8 -84Z" fill="${T}"/><path d="M-8 -84L-3 -60L-12 -72ZM8 -84L3 -60L12 -72Z" fill="#fff" stroke-width="2.2"/><path d="M0 -62V-20" fill="none" stroke-width="2.2"/>
<rect x="7" y="-58" width="11" height="9" rx="1" fill="#fff" stroke-width="2"/><path d="M10 -58v-5M14 -58v-4" fill="none" stroke="${PC.bl}" stroke-width="2.2"/><rect x="-18" y="-62" width="11" height="7" rx="1.5" fill="${PC.ye}" stroke-width="1.8"/>
${hose('M-18 -80Q-34 -70 -38 -60', '#fff', 6)}<rect x="-58" y="-80" width="18" height="24" rx="3" fill="#ff9a1f"/><rect x="-55" y="-74" width="12" height="11" fill="#fff" stroke-width="1.6"/>${txt(-49, -66, 'Rx', 7, PC.rd)}
<rect x="-60" y="-87" width="22" height="8" rx="2" fill="#fff"/><path d="M-56 -87v8M-52 -87v8M-48 -87v8M-44 -87v8" fill="none" stroke-width="1.4"/>${glove(-40, -60, 200)}
<path d="M40 -138V-112" fill="none" stroke-width="5"/><path d="M40 -138V-112" fill="none" stroke="#c08a3e" stroke-width="2"/>
<rect x="18" y="-170" width="58" height="34" rx="3" fill="${PC.rd}"/><rect x="21" y="-167" width="52" height="28" rx="2" fill="none" stroke="#fff" stroke-width="1.5"/>${txt(47, -151, 'CLOSED', 10.5, '#fff')}${txt(47, -142, 'SHORT-STAFFED', 5.5, PC.ye)}
${hose('M18 -80Q34 -90 38 -110', '#fff', 6)}${glove(40, -114, 0)}
<circle cx="0" cy="-128" r="8" fill="${Hr}"/><path d="M-4 -134l9 -6" fill="none" stroke-width="3.5"/><path d="M-4 -134l9 -6" fill="none" stroke="${PC.pk}" stroke-width="1.5"/>
<circle cx="0" cy="-102" r="17" fill="${PC.sk}"/><path d="M-18 -102Q-20 -124 0 -124Q20 -124 18 -102Q14 -112 4 -112Q-2 -108 -6 -113Q-12 -110 -18 -102Z" fill="${Hr}"/><path d="M14 -120q8 -6 10 2M-16 -118q-8 -2 -8 6" fill="none" stroke-width="2"/>
${E(-6, -100)}${E(6, -100)}<circle cx="-6" cy="-100" r="7.5" fill="none" stroke-width="2"/><circle cx="6" cy="-100" r="7.5" fill="none" stroke-width="2"/><path d="M-1.5 -101h3" fill="none" stroke-width="2"/>
<path d="M-6 -89q2 -2 4 0t4 0t4 0" fill="none" stroke-width="2.2"/><path d="M22 -110q-4 6 0 8q4 -2 0 -8Z" fill="${PC.cy}" stroke-width="1.8"/>`; };

P.traveler = (K) => { const { PC, E, hose, glove } = K, G = '#2f8f4e', Kh = '#c9a66b', O = '#ff7a00', Bt = '#7a4a1e';
  const boot = (m) => `<g transform="scale(${m} 1)"><path d="M-27 -2Q-28 -11 -19 -12V-20H-7V-2Z" fill="${Bt}"/><rect x="-29" y="-4" width="24" height="5" rx="2" fill="#111"/><path d="M-18 -17h8M-18 -13h8" fill="none" stroke="${PC.cr}" stroke-width="1.6"/><rect x="-20" y="-24" width="14" height="5" rx="2" fill="#fff" stroke-width="2"/></g>`;
  return `
<rect x="-26" y="-104" width="52" height="64" rx="10" fill="${G}"/>
${hose('M-7 -32V-22', PC.sk, 6)}${hose('M7 -32V-22', PC.sk, 6)}${boot(1)}${boot(-1)}
<rect x="-33" y="-50" width="66" height="13" rx="6.5" fill="${PC.rd}"/><path d="M-26 -50v13M26 -50v13" fill="none" stroke="#8a1020" stroke-width="2.5"/>
${torso(O)}<path d="M-18 -46L-20 -28H-3L0 -38L3 -28H20L18 -46Z" fill="${Kh}"/>
<path d="M-12 -84Q-15 -66 -13 -48M12 -84Q15 -66 13 -48" fill="none" stroke-width="7"/><path d="M-12 -84Q-15 -66 -13 -48M12 -84Q15 -66 13 -48" fill="none" stroke="${G}" stroke-width="3.5"/>
<path d="M-9 -84L0 -68L9 -84" fill="none" stroke-width="2"/><rect x="-9" y="-72" width="18" height="12" rx="2" fill="#333a45"/><rect x="-7" y="-75" width="5" height="3" fill="${PC.gy}" stroke-width="1.5"/><circle cx="1" cy="-66" r="4.5" fill="#6d7894" stroke-width="2"/><circle cx="2" cy="-67" r="1.4" fill="#fff" stroke="none"/>
${hose('M-16 -80Q-30 -76 -34 -72', O, 6)}
<path d="M-74 -88L-62 -92L-50 -88L-38 -92V-62L-50 -58L-62 -62L-74 -58Z" fill="${PC.cr}"/><path d="M-62 -92V-62M-50 -88V-58" fill="none" stroke="#c9a66b" stroke-width="1.5"/>
<path d="M-70 -66Q-64 -84 -56 -72T-44 -82" fill="none" stroke="${PC.rd}" stroke-width="2" stroke-dasharray="3 2.5"/><path d="M-46 -86l5 5M-41 -86l-5 5" fill="none" stroke="${PC.rd}" stroke-width="2.2"/><path d="M-72 -82q4 -3 8 0" fill="none" stroke="#3be04a" stroke-width="2.5"/>${glove(-36, -74, 90)}
<path d="M48 -128L56 -2" fill="none" stroke-width="6"/><path d="M48 -128L56 -2" fill="none" stroke="#c08a3e" stroke-width="2.5"/>
${hose('M16 -80Q34 -82 44 -94', O, 6)}${glove(47, -98, 0)}
<circle cx="0" cy="-102" r="17" fill="${PC.sk}"/>${E(-6, -99)}${E(6, -99)}<path d="M-7 -90Q0 -81 7 -90Z" fill="#111"/><path d="M-3.5 -85q3.5 2.5 7 0" fill="${PC.pk}" stroke="none"/>
<circle cx="-13" cy="-90" r="3.5" fill="#ff9ac8" stroke="none"/><circle cx="13" cy="-90" r="3.5" fill="#ff9ac8" stroke="none"/>
<path d="M-15 -112Q-16 -130 0 -130Q16 -130 15 -112Z" fill="${Kh}"/><path d="M-15 -114H15" fill="none" stroke-width="6"/><path d="M-15 -114H15" fill="none" stroke="${PC.rd}" stroke-width="2.5"/>
<ellipse cx="0" cy="-111" rx="26" ry="5" fill="${Kh}"/>`; };

P.taunter = (K) => { const { PC, E, hose, glove, shoe } = K, H = '#15121c', T = '#ff2e88', R = '#7b2fd6';
  const leg = (m) => `<g class="ma-tnt-leg">${hose(`M${7 * m} -32Q${9 * m} -16 ${12 * m} -8`, T, 6)}${shoe(14 * m, -5, H)}</g>`;
  const Lhand = '<rect x="-15.5" y="-156" width="11" height="48" rx="5.5"/><rect x="-12" y="-115.5" width="39" height="10" rx="5"/><circle cx="-11" cy="-109" r="8.5"/>';
  return `<style>@keyframes ma-tnt-swing{from{transform:rotate(22deg)}to{transform:rotate(-22deg)}}
@media (prefers-reduced-motion:no-preference){.bob .ma-tnt-leg{transform-box:fill-box;transform-origin:50% 0;animation:ma-tnt-swing .42s ease-in-out infinite alternate}}</style>
<path d="M-20 -100Q-26 -74 -22 -68H22Q26 -74 20 -100Z" fill="${H}"/>
${leg(-1)}${leg(1)}
${torso(R)}<path d="M-18 -46L-25 -28H25L18 -46Z" fill="${H}"/><path d="M-9 -84Q0 -76 9 -84" fill="none" stroke-width="2.5"/>
${hose('M16 -80Q34 -70 22 -56', R, 6)}${glove(20, -54, -70)}
<circle cx="0" cy="-98" r="17" fill="${PC.sk}"/><path d="M-18 -98Q-24 -132 0 -132Q24 -132 18 -98Q13 -108 7 -106Q2 -111 -3 -106Q-9 -110 -18 -98Z" fill="${H}"/>
<circle cx="-17" cy="-90" r="2.5" fill="none" stroke="${PC.ye}" stroke-width="1.6"/><circle cx="17" cy="-90" r="2.5" fill="none" stroke="${PC.ye}" stroke-width="1.6"/>
${E(-6, -95)}${E(7, -95)}${lid(-6, -95.5, PC.sk)}${lid(7, -95.5, PC.sk)}<path d="M-12 -104l6 -1M13 -105l-6 0" fill="none" stroke-width="2"/>
<path d="M-7 -87Q0 -80 9 -88Q1 -83 -7 -87Z" fill="#111" stroke-width="2"/><path d="M2 -84q3 5 6 0" fill="${PC.pk}" stroke-width="1.8"/><circle cx="-12" cy="-87" r="3.5" fill="#ff9ac8" stroke="none"/><circle cx="13" cy="-87" r="3.5" fill="#ff9ac8" stroke="none"/>
${hose('M-16 -80Q-42 -92 -16 -106', R, 6)}
<g fill="#fff"><g stroke-width="6.5">${Lhand}</g><g stroke="none">${Lhand}</g></g>
<path d="M-10 -150V-110.5H22" fill="none" stroke="${T}" stroke-width="2.4" opacity=".55"/><path d="M-17 -106q4 2.5 8 0M-17 -102.5q4 2.5 8 0" fill="none" stroke-width="1.6"/>
<path d="M-24 -154l-7 -5M-26 -142h-8M32 -124l7 -4M33 -114h8" fill="none" stroke-width="2.5"/>`; };

P.prosecutor = (K) => { const { PC, E, hose, glove } = K, S = '#2b2f3a', Bc = '#8a5a2b', Hr = '#3a2618'; return `
${legs(K, S, PC.dk, 6)}
${torso(S)}<path d="M-8 -84L0 -60L8 -84Z" fill="#fff"/><path d="M-2.5 -82h5l1.5 4l-1.5 15l-2.5 4l-2.5 -4l-1.5 -15Z" fill="${PC.rd}" stroke-width="1.8"/>
<path d="M-8 -84L-14 -62L-4 -68ZM8 -84L14 -62L4 -68Z" fill="#454b5a" stroke-width="2"/><path d="M9 -60l8 -3v5Z" fill="#fff" stroke-width="1.5"/><circle cx="0" cy="-48" r="1.8" fill="#888" stroke="none"/><circle cx="0" cy="-40" r="1.8" fill="#888" stroke="none"/>
${hose('M-16 -80Q-30 -66 -32 -52', S, 6)}<rect x="-52" y="-46" width="34" height="26" rx="3" fill="${Bc}"/><path d="M-52 -38H-18" fill="none" stroke="#5a3214" stroke-width="2"/><rect x="-38" y="-41" width="6" height="6" rx="1" fill="${PC.ye}" stroke-width="1.6"/>
<path d="M-41 -46v-4q0 -3 3 -3h6q3 0 3 3v4" fill="none" stroke-width="3"/>${glove(-35, -51, 180)}
${hose('M16 -80Q36 -88 52 -98', S, 6)}<rect x="48" y="-104" width="6" height="11" rx="1.5" fill="#fff" stroke-width="2" transform="rotate(-30 51 -98)"/>${pointer(58, -102, 60)}
<path d="M70 -128l4 -8M78 -120l7 -4M62 -132l-1 -8" fill="none" stroke-width="2.5"/>
<circle cx="0" cy="-102" r="17" fill="${PC.sk}"/><path d="M-18 -104Q-20 -126 2 -124Q18 -124 18 -106Q12 -116 -4 -116Q-12 -114 -18 -104Z" fill="${Hr}"/><path d="M-6 -122q8 -4 18 4" fill="none" stroke="#7a5a42" stroke-width="2"/>
<path d="M-12 -111l8 3.5M13 -111l-8 3.5" fill="none" stroke-width="3.5"/>${E(-6, -102)}${E(7, -102)}
<path d="M-7 -93Q0 -78 8 -93Z" fill="#111"/><path d="M-3 -86q3 -3 7 0q-3 4 -7 0Z" fill="${PC.pk}" stroke="none"/>`; };
})(typeof window !== 'undefined' ? window : globalThis);

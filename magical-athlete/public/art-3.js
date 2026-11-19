// Part 3 racers (lesaboteur .. understudy), drawn in the rubber-hose kit from art.js.
(function (root) { const P = (root.MA_ART_PARTS = root.MA_ART_PARTS || {});
const spark = (x, y, r, c = '#ffe600') => `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z" fill="${c}" stroke-width="2"/>`;
const point = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="2" y="-3.5" width="16" height="7" rx="3.5" fill="#fff"/><circle r="7.5" fill="#fff"/><path d="M-3 -2q5 -1 6 3" fill="none" stroke-width="1.6"/></g>`;
const lid = (x, y, c) => `<path d="M${x - 4.8} ${y}A4.8 7.2 0 0 1 ${x + 4.8} ${y}Z" fill="${c}"/>`;

P.lesaboteur = (K) => { const { PC, hose, glove, shoe, starPts } = K; return `
${hose('M-7 -40Q-10 -20 -16 -8', PC.dk, 7)}${hose('M7 -40Q12 -22 18 -8', PC.dk, 7)}${shoe(-19, -6, PC.br)}${shoe(21, -6, PC.br)}
${hose('M-16 -76Q-34 -66 -34 -50', PC.dk, 6)}${glove(-34, -45, 180)}
<path d="M-18 -84H18L16 -38H-16Z" fill="#fff"/><path d="M-17 -73H17M-16.5 -62H16.5M-16 -51H16" stroke-width="5"/>
<path d="M-10 -86H10L0 -70Z" fill="${PC.rd}"/>
${hose('M16 -76Q34 -70 36 -58', PC.dk, 6)}<circle cx="46" cy="-46" r="16" fill="#111"/><path d="M38 -54a9 9 0 0 1 9 -3" fill="none" stroke="#fff" stroke-width="2.5"/>
<rect x="40" y="-66" width="12" height="7" rx="1.5" fill="${PC.gy}"/>${hose('M46 -66Q48 -80 60 -78', PC.tn, 3)}
<polygon transform="translate(62 -80)" points="${starPts(10, 4, 7)}" fill="${PC.or}" stroke-width="2"/><circle cx="62" cy="-80" r="3" fill="${PC.ye}" stroke="none"/>${glove(36, -52, 200)}
<circle cx="0" cy="-104" r="22" fill="${PC.sk}"/>
<path d="M-25 -110Q-24 -134 2 -134Q28 -132 23 -113Q0 -120 -25 -110Z" fill="#111"/><path d="M2 -134l3 -7" stroke-width="4"/>
<ellipse cx="-8" cy="-105" rx="5" ry="6" fill="#fff"/><ellipse cx="8" cy="-105" rx="5" ry="6" fill="#fff"/><circle cx="-10.5" cy="-104" r="3" fill="#111" stroke="none"/><circle cx="5.5" cy="-104" r="3" fill="#111" stroke="none"/>
<path d="M-15 -112L-3 -109M3 -109L15 -112" stroke-width="3.5"/>
<path d="M0 -96Q-10 -101 -18 -94Q-22 -88 -27 -93Q-23 -85 -16 -88Q-8 -91 0 -91Q8 -91 16 -88Q23 -85 27 -93Q22 -88 18 -94Q10 -101 0 -96Z" fill="#111"/>
<path d="M-3 -85q6 3 10 -2" fill="none" stroke-width="2.5"/>`; };

P.magicalathlete = (K) => { const { PC, E, hose, glove, shoe, starPts } = K; return `
${hose('M-6 -42Q-20 -26 -24 -10', PC.cy, 8)}${hose('M6 -42Q22 -30 16 -12', PC.cy, 8)}${shoe(-27, -7, '#fff')}${shoe(20, -7, '#fff')}
${hose('M-16 -80Q-34 -70 -36 -54', PC.cy, 6)}${glove(-37, -49, 180)}
<path d="M-17 -84Q0 -88 17 -84L15 -40H-15Z" fill="${PC.cy}"/><path d="M-12 -80V-44M12 -80V-44" stroke="#fff" stroke-width="3"/><path d="M0 -84V-40" stroke-width="2"/>
<path d="M-8 -87L0 -68L8 -87" fill="none" stroke-width="7"/><path d="M-8 -87L0 -68L8 -87" fill="none" stroke="${PC.rd}" stroke-width="3"/>
<circle cx="0" cy="-63" r="8" fill="${PC.ye}"/><polygon transform="translate(0 -63)" points="${starPts(4.5, 2)}" fill="${PC.or}" stroke="none"/>
${hose('M42 -116L53 -142', PC.br, 3)}${hose('M16 -80Q34 -88 38 -106', PC.cy, 6)}${glove(40, -111, 10)}
<polygon transform="translate(55 -150)" points="${starPts(14, 6)}" fill="${PC.ye}"/>${spark(70, -138, 5, '#fff')}${spark(42, -162, 4, '#fff')}
<circle cx="0" cy="-104" r="20" fill="${PC.sk}"/>${E(-7, -104)}${E(7, -104)}<path d="M-8 -94Q0 -86 8 -94Z" fill="#111"/>
<path d="M-18 -122L2 -168Q12 -174 24 -164Q12 -165 10 -160L18 -122Z" fill="${PC.pu}"/><ellipse cx="0" cy="-121" rx="27" ry="6" fill="${PC.pu}"/>
<polygon transform="translate(-1 -136)" points="${starPts(5.5, 2.4)}" fill="${PC.ye}" stroke="none"/><polygon transform="translate(8 -150)" points="${starPts(4, 1.8)}" fill="${PC.ye}" stroke="none"/>`; };

P.mole = (K) => { const { PC, hose } = K; const G = '#6c6478', N = '#ff8fb3';
  const paw = (x, s) => `<g transform="translate(${x} -46) scale(${s} 1)"><path d="${[-12, -4, 4, 12].map(c => `M${c - 3.5} 4Q${c - 2} 22 ${c + 3} 22Q${c + 2} 12 ${c + 3.5} 4Z`).join('')}" fill="${PC.cr}" stroke-width="2.5"/><ellipse cx="0" cy="0" rx="18" ry="11" fill="${N}"/><path d="M-8 -2v6M0 -3v6M8 -2v6" stroke-width="1.8"/></g>`;
  return `
<path d="M6 -120L62 -158L68 -124Z" fill="${PC.ye}" opacity=".4" stroke="none"/>
<path d="M-32 -30Q-36 -104 0 -108Q36 -104 32 -30Z" fill="${G}"/>
<path d="M-30 -94Q-30 -128 0 -128Q30 -128 30 -94Z" fill="${PC.ye}"/><rect x="-34" y="-98" width="68" height="7" rx="3.5" fill="${PC.ye}"/>
<circle cx="0" cy="-114" r="8" fill="#fff"/><circle cx="0" cy="-114" r="4" fill="${PC.ye}" stroke="none"/>
<path d="M-17 -80q5 -5 10 0M7 -80q5 -5 10 0" fill="none" stroke-width="3"/>
<ellipse cx="0" cy="-62" rx="15" ry="11" fill="#9d95ab"/><path d="M-13 -64h-16M-13 -60l-15 5M13 -64h16M13 -60l15 5" stroke-width="1.8"/>
<path d="M-5 -53h10v7h-10z" fill="#fff" stroke-width="2"/><path d="M0 -53v7" stroke-width="1.5"/>
<path d="M-8 -72Q0 -78 8 -72Q8 -62 0 -55Q-8 -62 -8 -72Z" fill="${N}"/><path d="M-3 -72q2 -2 4 -1" fill="none" stroke="#fff" stroke-width="2"/>
<path d="M-66 0Q-60 -34 -32 -40Q0 -48 32 -40Q60 -34 66 0Z" fill="#7a4520"/>
<g fill="#5a3010" stroke="none"><ellipse cx="-30" cy="-22" rx="6" ry="4"/><ellipse cx="18" cy="-14" rx="7" ry="4"/><ellipse cx="44" cy="-14" rx="5" ry="3"/><ellipse cx="-4" cy="-24" rx="4" ry="3"/></g>
${hose('M-28 -64Q-40 -62 -38 -50', G, 10)}${hose('M28 -64Q40 -62 38 -50', G, 10)}${paw(-38, 1)}${paw(38, -1)}`; };

P.mrdiceguy = (K) => { const { PC, E, hose, glove, shoe } = K;
  const die = (x, y, r, pips) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-9" y="-9" width="18" height="18" rx="3.5" fill="${PC.rd}" stroke-width="2.5"/><g fill="#fff" stroke="none">${pips.map(([a, b]) => `<circle cx="${a}" cy="${b}" r="2.1"/>`).join('')}</g></g>`;
  return `
${hose('M-8 -40Q-10 -20 -15 -8', PC.nv, 7)}${hose('M8 -40Q10 -20 15 -8', PC.nv, 7)}${shoe(-18, -6, PC.dk)}${shoe(18, -6, PC.dk)}
${hose('M-17 -74Q-36 -82 -40 -102', PC.rd, 6)}${glove(-41, -107, -10)}${hose('M17 -74Q36 -82 40 -102', PC.rd, 6)}${glove(41, -107, 10)}
<path d="M-18 -80H18L16 -38H-16Z" fill="${PC.rd}"/><path d="M-6 -80L0 -72L6 -80" fill="none" stroke-width="2.5"/>
<path d="M-26 -134L-14 -146H36L24 -134Z" fill="#e4e5ee"/><path d="M24 -134L36 -146V-96L24 -82Z" fill="#c4c7d4"/>
<rect x="-26" y="-134" width="50" height="52" rx="3" fill="#fff"/>
<g fill="#111" stroke="none"><ellipse cx="5" cy="-140" rx="3.4" ry="1.8"/><ellipse cx="-8" cy="-140" rx="3.4" ry="1.8"/><ellipse cx="18" cy="-140" rx="3.4" ry="1.8"/><ellipse cx="30" cy="-124" rx="1.8" ry="3.2"/><ellipse cx="30" cy="-100" rx="1.8" ry="3.2"/></g>
${E(-9, -112)}${E(7, -112)}<path d="M-11 -98Q-1 -88 9 -98Z" fill="#111"/>
<path d="M-48 -128Q-34 -170 0 -172Q34 -170 48 -128" fill="none" stroke-dasharray="2 7" stroke-width="2.5"/>
${die(-50, -134, -20, [[-4, -4], [4, 4]])}${die(0, -170, 12, [[-4, -4], [0, 0], [4, 4]])}${die(52, -134, 25, [[-4, -4], [4, -4], [-4, 4], [4, 4]])}`; };

P.mush = (K) => { const { PC, E, hose, glove, shoe } = K; const C = PC.cr; return `
${shoe(-14, -6, C, 11, 6)}${shoe(16, -6, C, 11, 6)}
${hose('M-18 -48Q-32 -38 -32 -22', C, 6)}${glove(-32, -17, 180)}${hose('M18 -48Q32 -38 32 -22', C, 6)}${glove(32, -17, 180)}
<path d="M-16 -74Q-24 -36 -20 -12Q0 -6 20 -12Q24 -36 16 -74Z" fill="${C}"/>
<g transform="rotate(-14 0 -72)"><path d="M-54 -68Q-58 -124 0 -128Q58 -124 54 -68Q44 -58 34 -68Q22 -56 10 -66Q0 -56 -10 -66Q-22 -56 -34 -68Q-44 -58 -54 -68Z" fill="${PC.rd}"/>
<g fill="#fff"><ellipse cx="-26" cy="-102" rx="10" ry="8"/><ellipse cx="8" cy="-114" rx="9" ry="6"/><ellipse cx="30" cy="-92" rx="8" ry="7"/><ellipse cx="-4" cy="-88" rx="6" ry="5"/><ellipse cx="-44" cy="-80" rx="5" ry="5"/></g></g>
${E(-7, -46)}${E(7, -46)}${lid(-7, -46, C)}${lid(7, -46, C)}
<path d="M-7 -30q7 -6 14 0" fill="none" stroke-width="3"/><path d="M22 -36q6 2 8 6" fill="none" stroke-width="2" stroke="#8ad"/>`; };

P.nemesis = (K) => { const { PC, hose, glove, shoe } = K; return `
<path d="M-17 -84Q-42 -46 -54 -6Q-38 -14 -28 -4Q-16 -14 -4 -8L17 -84Z" fill="#111"/>
${hose('M-8 -40Q-12 -22 -20 -8', PC.pu, 7)}${hose('M8 -40Q12 -22 18 -8', PC.pu, 7)}${shoe(-23, -6, PC.dk)}${shoe(22, -6, PC.dk)}
<path d="M-18 -86H18L15 -38H-15Z" fill="${PC.pu}"/><rect x="-16" y="-48" width="32" height="7" fill="#111"/>
<path d="M4 -80L-7 -62H1L-4 -50L9 -68H1Z" fill="${PC.ye}" stroke-width="2"/>
${hose('M17 -80Q34 -84 44 -84', PC.pu, 6)}${point(48, -85, -4)}
${hose('M-17 -80Q-34 -88 -36 -106', PC.pu, 6)}<circle cx="-37" cy="-112" r="8" fill="#fff"/><path d="M-41 -113h7M-41 -109h6" stroke-width="1.6"/>
<path d="M-50 -122l-6 -4M-52 -112h-8M-28 -126l3 -6" fill="none" stroke-width="2.5"/>
<path d="M-20 -114L-17 -134L-8 -124L0 -140L8 -124L17 -134L20 -114Z" fill="#111"/>
<circle cx="0" cy="-106" r="21" fill="${PC.sk}"/>
<path d="M-23 -112Q-12 -120 0 -111Q12 -120 23 -112L22 -100Q12 -95 0 -103Q-12 -95 -22 -100Z" fill="#111"/><path d="M-22 -108Q-34 -106 -38 -96M-22 -104Q-32 -98 -32 -90" fill="none" stroke-width="4"/>
<path d="M-17 -110L-4 -106L-16 -102Z" fill="#fff" stroke="none"/><path d="M17 -110L4 -106L16 -102Z" fill="#fff" stroke="none"/>
<path d="M-20 -122L-4 -114M20 -122L4 -114" stroke-width="5"/>
<rect x="-9" y="-96" width="18" height="8" rx="2" fill="#fff" stroke-width="2.5"/><path d="M-4.5 -96v8M0 -96v8M4.5 -96v8M-9 -92h18" stroke-width="1.4"/>`; };

P.nepobaby = (K) => { const { PC, hose, glove, shoe } = K; const S = PC.sk; return `
${hose('M-8 -26Q-10 -16 -12 -9', S, 9)}${hose('M8 -26Q10 -16 12 -9', S, 9)}${shoe(-14, -6, PC.dk, 10, 6)}${shoe(14, -6, PC.dk, 10, 6)}
${hose('M-37 -84V-108', PC.ye, 4)}<ellipse cx="-37" cy="-116" rx="7" ry="10" fill="${PC.ye}"/><path d="M-39 -122q-1 4 0 8" fill="none" stroke="#fff" stroke-width="2"/>
${hose('M-19 -54Q-34 -58 -37 -74', PC.dk, 7)}${glove(-37, -80, 0)}
<path d="M-19 -36Q-22 -18 -12 -14Q0 -10 12 -14Q22 -18 19 -36Z" fill="#fff"/><path d="M-19 -32l7 2M19 -32l-7 2" stroke-width="2"/><circle cx="-14" cy="-30" r="2.5" fill="${PC.ye}" stroke-width="1.5"/><circle cx="14" cy="-30" r="2.5" fill="${PC.ye}" stroke-width="1.5"/>
<path d="M-20 -60Q-23 -40 -20 -32L-8 -38L0 -32L8 -38L20 -32Q23 -40 20 -60Q0 -66 -20 -60Z" fill="#111"/><path d="M-8 -62L0 -38L8 -62Z" fill="#fff"/>
<path d="M0 -58L-9 -64V-52ZM0 -58L9 -64V-52Z" fill="${PC.rd}" stroke-width="2"/><circle cx="0" cy="-44" r="1.8" fill="${PC.ye}" stroke="none"/>
${hose('M19 -54Q32 -50 36 -42', PC.dk, 7)}
<path d="M33 -42Q22 -30 26 -14Q42 -6 58 -14Q62 -30 51 -42Z" fill="${PC.tn}"/><path d="M33 -44l-5 -7M51 -44l5 -7" stroke-width="3"/>
<text x="42" y="-18" font-size="20" font-weight="900" fill="${PC.gn}" stroke="none" text-anchor="middle" font-family="Arial,sans-serif">$</text>${glove(42, -46, 0)}
<circle cx="-25" cy="-86" r="6" fill="${S}"/><circle cx="25" cy="-86" r="6" fill="${S}"/><circle cx="0" cy="-88" r="25" fill="${S}"/>
<ellipse cx="-8" cy="-90" rx="5" ry="6" fill="#fff"/><ellipse cx="9" cy="-90" rx="5" ry="6" fill="#fff"/><circle cx="-7" cy="-88" r="3" fill="#111" stroke="none"/><circle cx="10" cy="-88" r="3" fill="#111" stroke="none"/>
<path d="M-13 -92h10M4 -92h10" stroke-width="3"/>
<circle cx="9" cy="-90" r="9" fill="none" stroke-width="6"/><circle cx="9" cy="-90" r="9" fill="none" stroke="${PC.ye}" stroke-width="2.5"/><path d="M17 -86Q24 -74 20 -64" fill="none" stroke="${PC.ye}" stroke-width="2"/>
<circle cx="-16" cy="-78" r="4.5" fill="#ff7fb6" stroke="none"/><path d="M-6 -73q6 3 11 -3" fill="none" stroke-width="2.5"/>
<g transform="rotate(12 2 -112)"><rect x="-10" y="-138" width="24" height="26" rx="2" fill="#111"/><rect x="-10" y="-121" width="24" height="5" fill="${PC.ye}" stroke="none"/><rect x="-18" y="-115" width="40" height="5" rx="2.5" fill="#111"/></g>`; };

P.null = (K) => { const M = '#ff00dc'; let ck = '';
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) ck += `<rect x="${-16 + i * 8}" y="${-88 + j * 8}" width="8" height="8"/>`;
  return `
<rect x="-17" y="-42" width="13" height="40" fill="#111"/><rect x="4" y="-42" width="13" height="40" fill="#111"/>
<rect x="-38" y="-92" width="12" height="40" fill="#111"/><rect x="26" y="-92" width="12" height="40" fill="#111"/>
<rect x="-25" y="-96" width="50" height="58" fill="#111"/><rect x="-16" y="-88" width="32" height="32" fill="${M}" stroke="none"/><g fill="#111" stroke="none">${ck}</g>
<rect x="-21" y="-140" width="42" height="40" fill="#111"/>
<rect x="-14" y="-128" width="9" height="12" fill="#fff" stroke="none"/><rect x="5" y="-128" width="9" height="12" fill="#fff" stroke="none"/>
<g stroke="none"><rect x="8" y="-112" width="34" height="7" fill="#111"/><rect x="-46" y="-134" width="30" height="5" fill="#00e5ff"/><rect x="18" y="-70" width="40" height="6" fill="${M}"/>
<rect x="-56" y="-52" width="34" height="5" fill="#111"/><rect x="-30" y="-120" width="10" height="4" fill="${M}"/><rect x="20" y="-148" width="26" height="4" fill="#00e5ff"/><rect x="-62" y="-80" width="22" height="3" fill="${M}"/></g>`; };

P.overtaker = (K) => { const { PC, E, hose, glove, shoe } = K; const C = '#2b2335', T = '#5a5868'; return `
<path d="M-70 -116h20M-74 -98h26M-70 -80h18" stroke-width="3"/>
<g transform="translate(-36 -136) rotate(130)"><path d="M-10 0H10V12Q10 23 0 29Q-10 23 -10 12Z" fill="${PC.gy}"/></g>${hose('M30 -78L-32 -130', PC.br, 4)}
<path d="M-12 -62Q-40 -60 -66 -50Q-48 -46 -40 -40Q-50 -32 -62 -26Q-34 -30 -12 -46Z" fill="${C}"/>
${hose('M-6 -48Q-18 -30 -30 -16', T, 7)}${hose('M6 -48Q26 -44 26 -18', T, 7)}${shoe(-33, -12, PC.dk)}${shoe(30, -8, PC.dk)}
${hose('M-14 -90Q-30 -80 -34 -64', C, 6)}${glove(-35, -59, 190)}
<path d="M-16 -96H16L14 -46H-14Z" fill="${C}"/><path d="M-7 -96L0 -80L7 -96Z" fill="#fff"/><path d="M0 -92V-74" stroke-width="3.5"/>
${hose('M14 -92Q30 -88 30 -78', C, 6)}${glove(30, -76, 160)}
<ellipse cx="0" cy="-114" rx="16" ry="19" fill="#dfe6d8"/><ellipse cx="-6" cy="-115" rx="6" ry="8" fill="#a9b0a2" stroke="none"/><ellipse cx="7" cy="-115" rx="6" ry="8" fill="#a9b0a2" stroke="none"/>
${E(-6, -116)}${E(7, -116)}<path d="M-6 -126L-1 -123M7 -126L2 -123" stroke-width="2.5"/><path d="M-6 -102h12" stroke-width="2.5"/>
<g transform="rotate(-10 0 -132)"><rect x="-14" y="-162" width="28" height="30" fill="#111"/><rect x="-14" y="-140" width="28" height="5" fill="${PC.pu}" stroke="none"/><rect x="-21" y="-135" width="42" height="6" rx="3" fill="#111"/></g>`; };

P.partypooper = (K) => { const { PC, hose, glove, shoe } = K; const B = '#8792b0'; return `
<path d="M-32 -140a12 12 0 0 1 6 -20a16 16 0 0 1 28 -8a13 13 0 0 1 22 12a10 10 0 0 1 -4 16Z" fill="${PC.gy}"/>
<path d="M-20 -132l-3 9M-6 -134l-3 10M8 -132l-3 9M20 -134l-3 9" stroke="${PC.cy}" stroke-width="3"/>
${hose('M-10 -28V-10', B, 7)}${hose('M10 -28V-10', B, 7)}${shoe(-13, -6, PC.dk)}${shoe(13, -6, PC.dk)}
<path d="M-28 -30Q-32 -96 0 -100Q32 -96 28 -30Q0 -22 -28 -30Z" fill="${B}"/>
<path d="M-12 -97L-4 -114L2 -108L10 -118L16 -96Z" fill="${PC.pk}"/><path d="M-8 -104L12 -100M-4 -112l12 2" stroke="${PC.ye}" stroke-width="2.5"/><circle cx="12" cy="-121" r="4" fill="${PC.ye}"/>
<path d="M-18 -82L-5 -76M18 -82L5 -76" stroke-width="4"/>
<ellipse cx="-9" cy="-71" rx="4.5" ry="5" fill="#fff"/><ellipse cx="9" cy="-71" rx="4.5" ry="5" fill="#fff"/><circle cx="-8" cy="-70" r="2.6" fill="#111" stroke="none"/><circle cx="10" cy="-70" r="2.6" fill="#111" stroke="none"/>
<path d="M-12 -74h7M5 -74h7" stroke-width="3"/><path d="M-9 -58q9 -7 18 0" fill="none" stroke-width="3.5"/>
${hose('M26 -56Q10 -40 -18 -44', B, 8)}${glove(-20, -45, -100)}${hose('M-26 -56Q-8 -50 18 -50', B, 8)}${glove(20, -51, 100)}`; };

// Penguin is a regal emperor penguin: tall and upright, calm half-shut eyes, gold ear patches, a red sash with a gold medal.
P.penguin = (K) => { const { PC } = K, Bk = '#1c2230', W = '#fffaf2', G = '#ffb21f';
  const eye = (x) => `<ellipse cx="${x}" cy="-133" rx="4.6" ry="4.2" fill="#fff" stroke-width="1.8"/><circle cx="${x}" cy="-131.6" r="2.2" fill="#111" stroke="none"/><path d="M${x - 5.4} -133.4a5.4 4.6 0 0 1 10.8 0z" fill="${Bk}" stroke-width="1.8"/>`;
  return `
<ellipse cx="-12" cy="-5" rx="11" ry="5.5" fill="#2b2b33"/><ellipse cx="12" cy="-5" rx="11" ry="5.5" fill="#2b2b33"/><path d="M-18 -5v3M-12 -4v3M12 -4v3M18 -5v3" fill="none" stroke="#fff" stroke-width="1.4"/>
<path d="M-27 -102Q-42 -82 -39 -48Q-32 -56 -26 -74Z" fill="${Bk}"/><path d="M27 -102Q42 -82 39 -48Q32 -56 26 -74Z" fill="${Bk}"/>
<ellipse cx="0" cy="-66" rx="30" ry="60" fill="${Bk}"/>
<ellipse cx="0" cy="-58" rx="21" ry="47" fill="${W}"/><ellipse cx="0" cy="-96" rx="15" ry="10" fill="#ffd76a" stroke="none"/>
<path d="M-11 -34q11 4 22 0M-8 -22q8 3 16 0" fill="none" stroke="#eadfcd" stroke-width="2"/>
<polygon points="-22,-103 -12,-109 25,-50 17,-42" fill="${PC.rd}"/><path d="M-19 -103L21 -46" fill="none" stroke="${G}" stroke-width="1.8"/>
<circle cx="-4" cy="-82" r="5.5" fill="${G}" stroke-width="2"/><path d="M-4 -85.5l1 2.4l2.6 .2l-2 1.7l.7 2.5l-2.3 -1.4l-2.3 1.4l.7 -2.5l-2 -1.7l2.6 -.2z" fill="#fff4c2" stroke="none"/>
<circle cx="0" cy="-130" r="24" fill="${Bk}"/>
<path d="M-20 -139Q-27 -124 -15 -110Q-11 -120 -14 -131Z" fill="${G}"/><path d="M20 -139Q27 -124 15 -110Q11 -120 14 -131Z" fill="${G}"/>
${eye(-9)}${eye(9)}
<path d="M-4.5 -126Q0 -128.5 4.5 -126L1.4 -107Q0 -105 -1.4 -107Z" fill="${Bk}"/><path d="M-2.4 -123.5Q-1.2 -117 -0.3 -110" fill="none" stroke="#ff8a3d" stroke-width="2.2"/>`; };

P.rerunner = (K) => { const { PC, E, hose, glove, shoe } = K; return `
${hose('M-6 -44Q-20 -28 -28 -14', PC.sk, 7)}${hose('M6 -44Q26 -40 22 -16', PC.sk, 7)}${shoe(-31, -10, PC.rd)}${shoe(26, -7, PC.rd)}
${hose('M-14 -82Q-30 -72 -30 -58', PC.sk, 6)}${glove(-30, -54, 180)}
<path d="M-15 -88H15L14 -48H-14Z" fill="${PC.or}"/><rect x="-9" y="-78" width="18" height="15" rx="2" fill="#fff" stroke-width="2"/><path d="M-4 -70a4 4 0 1 0 4 -4h-2m2 0l-2 -2" fill="none" stroke-width="2"/>
<path d="M-16 -50H16L18 -36H3L0 -42L-3 -36H-18Z" fill="${PC.bl}"/>
${hose('M14 -82Q32 -88 36 -102', PC.sk, 6)}${glove(37, -106, 0)}
<path d="M-6 -130L-18 -152M6 -130L16 -154" stroke-width="3"/><circle cx="-18" cy="-153" r="3.5" fill="#111"/><circle cx="16" cy="-155" r="3.5" fill="#111"/>
<rect x="-30" y="-134" width="60" height="48" rx="9" fill="${PC.tn}"/><rect x="-24" y="-126" width="38" height="34" rx="7" fill="${PC.cy}"/>
<circle cx="22" cy="-118" r="3.5" fill="#111" stroke="none"/><circle cx="22" cy="-106" r="3.5" fill="#111" stroke="none"/>
${E(-12, -115)}${E(2, -115)}<path d="M-4 -107L-16 -100L-4 -93ZM8 -107L-4 -100L8 -93Z" fill="#fff" stroke-width="2"/>
<rect x="-32" y="-140" width="64" height="9" rx="4.5" fill="${PC.rd}"/><path d="M-26 -136h52" stroke="#fff" stroke-width="2"/>`; };

P.showoff = (K) => { const { PC, hose, glove, shoe } = K; const B = '#e2955a'; return `
${hose('M-8 -40Q-16 -22 -20 -9', B, 8)}${hose('M8 -40Q16 -22 20 -9', B, 8)}${shoe(-22, -6, '#fff')}${shoe(22, -6, '#fff')}
<path d="M-18 -50H18L20 -32H4L0 -38L-4 -32H-20Z" fill="${PC.bl}"/>
${hose('M-26 -88Q-46 -88 -50 -104Q-52 -116 -46 -122', B, 9)}<ellipse cx="-42" cy="-100" rx="10" ry="8" fill="${B}" transform="rotate(-40 -42 -100)"/>${glove(-46, -127, -10)}
${hose('M26 -88Q46 -88 50 -104Q52 -116 46 -122', B, 9)}<ellipse cx="42" cy="-100" rx="10" ry="8" fill="${B}" transform="rotate(40 42 -100)"/>
<path d="M38 -158H54Q54 -144 46 -142Q38 -144 38 -158Z" fill="${PC.ye}"/><path d="M38 -154q-6 1 -4 6l4 2M54 -154q6 1 4 6l-4 2" fill="none" stroke-width="2.5"/><rect x="43" y="-142" width="6" height="6" fill="${PC.ye}" stroke-width="2.5"/><rect x="39" y="-137" width="14" height="5" rx="1.5" fill="${PC.ye}" stroke-width="2.5"/>
${glove(46, -127, 10)}
<path d="M-30 -94Q0 -100 30 -94L18 -48H-18Z" fill="${B}"/><path d="M-16 -84q8 7 16 0q8 7 16 0M-7 -68h14M-7 -59h14" fill="none" stroke-width="2"/>
<circle cx="0" cy="-114" r="18" fill="${B}"/>
<path d="M-17 -129Q-14 -142 4 -140Q18 -144 22 -132Q14 -134 12 -130Q0 -135 -17 -129Z" fill="#111"/>
<path d="M-18 -120H18V-116Q18 -108 10 -108Q3 -108 2 -116H-2Q-3 -108 -10 -108Q-18 -108 -18 -116Z" fill="#111"/><path d="M-13 -117l4 -2M7 -117l4 -2" stroke="#fff" stroke-width="2"/>
<path d="M-10 -104Q0 -95 10 -104Z" fill="#fff" stroke-width="2.5"/>
${spark(-62, -140, 8)}${spark(-64, -76, 6)}${spark(62, -86, 7)}${spark(24, -160, 5, '#fff')}${spark(-24, -150, 5, '#fff')}`; };

P.soulmate = (K) => { const { PC, E, hose, glove, shoe } = K;
  const L = 'M0 -104C-8 -124 -48 -128 -48 -94C-48 -66 -16 -48 0 -26L-6 -40L4 -54L-6 -68L4 -82L-6 -94Z';
  const R = 'M0 -104C8 -124 48 -128 48 -94C48 -66 16 -48 0 -26L-6 -40L4 -54L-6 -68L4 -82L-6 -94Z';
  return `
<path d="${R}" transform="translate(16 0)" fill="none" stroke="${PC.rd}" stroke-width="3" stroke-dasharray="5 6"/>
<g transform="translate(-10 0)">${hose('M-16 -44Q-20 -24 -24 -9', PC.rd, 5)}${hose('M-6 -32Q-4 -20 -2 -9', PC.rd, 5)}${shoe(-27, -6, '#fff', 10, 5)}${shoe(1, -6, '#fff', 10, 5)}
<path d="${L}" fill="${PC.rd}"/>${hose('M-4 -72Q12 -80 24 -78', PC.rd, 5)}${glove(29, -78, 90)}
${hose('M-46 -80Q-60 -72 -58 -58', PC.rd, 5)}${glove(-58, -53, 180)}
${E(-30, -92)}${E(-16, -92)}<circle cx="-36" cy="-80" r="4" fill="#ffb3cf" stroke="none"/><path d="M-28 -80q5 4 10 0" fill="none" stroke-width="2.5"/>
<path d="M-28 -114q4 -4 8 -1" fill="none" stroke="#fff" stroke-width="3"/></g>`; };

P.speeddemon = (K) => { const { PC, hose, glove, shoe } = K; return `
<path d="M-14 -40Q-48 -48 -68 -84Q-54 -76 -50 -88Q-44 -66 -36 -70Q-52 -100 -40 -124Q-34 -100 -24 -96Q-30 -116 -16 -132Q-10 -104 -6 -80Z" fill="${PC.or}"/>
<path d="M-14 -50Q-40 -58 -54 -80Q-42 -74 -38 -82Q-34 -66 -28 -70Q-40 -94 -32 -110Q-26 -90 -18 -86Z" fill="${PC.ye}" stroke="none"/>
${hose('M-10 -46Q-36 -38 -40 -22Q-44 -8 -30 -6', PC.rd, 5)}<path d="M-30 -12L-18 -5L-31 3Z" fill="${PC.rd}"/>
${hose('M-6 -44Q-18 -30 -28 -16', PC.rd, 7)}${hose('M6 -44Q26 -40 24 -16', PC.rd, 7)}${shoe(-31, -12, PC.dk)}${shoe(28, -7, PC.dk)}
${hose('M-14 -82Q-28 -72 -30 -60', PC.rd, 6)}${glove(-31, -55, 190)}
<path d="M-16 -88H16L14 -46H-14Z" fill="${PC.rd}"/><rect x="-15" y="-52" width="30" height="6" fill="#111"/>
${hose('M14 -82Q32 -88 36 -100', PC.rd, 6)}${glove(37, -104, 10)}
<path d="M-14 -122Q-24 -140 -14 -150Q-12 -136 -4 -127Z" fill="${PC.ye}"/><path d="M14 -122Q24 -140 14 -150Q12 -136 4 -127Z" fill="${PC.ye}"/>
<circle cx="0" cy="-108" r="21" fill="${PC.rd}"/>
<path d="M-21 -113H21" stroke-width="5"/><circle cx="-9" cy="-113" r="9" fill="${PC.cy}"/><circle cx="9" cy="-113" r="9" fill="${PC.cy}"/>
<circle cx="-7" cy="-112" r="3" fill="#111" stroke="none"/><circle cx="11" cy="-112" r="3" fill="#111" stroke="none"/><path d="M-14 -117l3 -3M4 -117l3 -3" stroke="#fff" stroke-width="2"/>
<path d="M-12 -99Q0 -86 12 -99Z" fill="#111"/><path d="M-8 -98l2 5l2 -5M4 -98l2 5l2 -5" fill="#fff" stroke="none"/>
<path d="M-5 -88L0 -80L5 -88" fill="#111"/>`; };

P.spoilsport = (K) => { const { PC, hose, glove, shoe } = K; return `
${hose('M-8 -38V-10', PC.sk, 7)}${hose('M8 -38V-10', PC.sk, 7)}${hose('M-8 -22V-10', '#fff', 7)}${hose('M8 -22V-10', '#fff', 7)}${shoe(-11, -6, PC.dk)}${shoe(11, -6, PC.dk)}
<path d="M-17 -46H17L18 -34H3L0 -38L-3 -34H-18Z" fill="${PC.nv}"/>
<path d="M-18 -86H18L16 -44H-16Z" fill="${PC.ye}"/><path d="M-18 -86L-30 -76L-24 -68L-16 -74" fill="${PC.ye}"/>
${hose('M16 -82Q34 -94 36 -114', PC.sk, 6)}<rect x="28" y="-152" width="20" height="28" rx="2" fill="${PC.rd}" transform="rotate(12 38 -138)"/>${glove(37, -120, 10)}
<circle cx="-2" cy="-62" r="17" fill="#fff"/><path d="M-2 -69l6 4l-2 7h-8l-2 -7Z" fill="#111" stroke-width="1"/><path d="M-2 -69v-10M4 -65l9 -4M2 -58l6 8M-6 -58l-6 8M-8 -65l-9 -4" fill="none" stroke-width="2"/>
${hose('M-17 -80Q-34 -66 -16 -48Q-6 -44 4 -48', PC.sk, 6)}${glove(8, -49, 70)}
<circle cx="0" cy="-104" r="20" fill="${PC.sk}"/><path d="M-18 -112Q-14 -128 2 -126Q18 -128 20 -112Q10 -118 4 -116Q-6 -120 -18 -112Z" fill="${PC.br}"/>
<path d="M-14 -110l7 3l-7 3M14 -110l-7 3l7 3" fill="none" stroke-width="3"/><path d="M-15 -116l7 2M15 -116l-7 2" stroke-width="3"/>
<path d="M-8 -94h16" stroke-width="3"/><path d="M-4 -94Q-5 -82 2 -82Q7 -82 6 -94Z" fill="${PC.pk}" stroke-width="2.5"/><path d="M1 -92v6" stroke-width="1.5"/>`; };

P.stepdad = (K) => { const { PC, E, hose, glove } = K; const S = PC.sk;
  const foot = (x) => `${hose(`M${x} -40V-12`, S, 8)}${hose(`M${x} -26V-12`, '#fff', 8)}<path d="M${x - 4} -22h8" stroke="${PC.rd}" stroke-width="2"/><rect x="${x - 13}" y="-5" width="24" height="5" rx="2.5" fill="${PC.br}"/><ellipse cx="${x - 2}" cy="-8" rx="10" ry="5" fill="#fff"/><path d="M${x - 7} -12v6M${x + 1} -12v6" stroke="${PC.br}" stroke-width="4"/>`;
  return `
${foot(-11)}${foot(13)}
<path d="M-21 -50H21L23 -34H3L0 -40L-3 -34H-23Z" fill="${PC.tn}"/>
${hose('M-18 -84Q-34 -74 -28 -56', S, 7)}${glove(-24, -54, 140)}
<path d="M-18 -94Q-30 -70 -22 -48H22Q30 -70 18 -94Z" fill="#6fc2ff"/><path d="M-9 -94L0 -86L9 -94" fill="#fff" stroke-width="2.5"/>
<path d="M-12 -84H12L17 -46H-17Z" fill="${PC.rd}"/><path d="M-12 -84Q-10 -92 -6 -94M12 -84Q10 -92 6 -94" fill="none" stroke-width="2.5"/><rect x="-7" y="-70" width="14" height="10" rx="2" fill="#fff" stroke-width="2"/>
${hose('M40 -116L44 -136', PC.dk, 4)}<g transform="rotate(8 44 -150)"><rect x="35" y="-164" width="18" height="26" rx="2" fill="${PC.gy}"/><path d="M40 -158v14M44 -158v14M48 -158v14" stroke-width="2"/></g>
${hose('M18 -86Q36 -92 38 -108', S, 7)}${glove(39, -113, 10)}
<circle cx="0" cy="-112" r="20" fill="${S}"/><path d="M-19 -116Q-22 -126 -16 -128M19 -116Q22 -126 16 -128" fill="none" stroke="${PC.br}" stroke-width="5"/><path d="M-12 -129Q4 -136 14 -128" fill="none" stroke-width="2"/>
${E(-7, -116)}${E(7, -116)}<path d="M-13 -125l10 1M3 -124l10 -1" stroke-width="4"/>
<path d="M0 -104Q-13 -109 -18 -98Q-8 -101 0 -98Q8 -101 18 -98Q13 -109 0 -104Z" fill="${PC.br}"/><path d="M-5 -95q5 3 10 0" fill="none" stroke-width="2.5"/>`; };

P.streaker = (K) => { const { PC, E, hose } = K; const S = PC.sk; return `
<path d="M-70 -100h18M-74 -82h24M-70 -64h18" stroke-width="3"/>
${hose('M-6 -46Q-18 -30 -28 -16', S, 8)}${hose('M6 -46Q26 -42 24 -18', S, 8)}${hose('M-22 -22L-28 -16', '#fff', 8)}${hose('M24 -26V-18', '#fff', 8)}
<ellipse cx="-31" cy="-12" rx="11" ry="6" fill="${PC.lg}"/><ellipse cx="28" cy="-8" rx="11" ry="6" fill="${PC.lg}"/>
${hose('M-14 -84Q-32 -96 -34 -114', S, 6)}<circle cx="-35" cy="-119" r="7" fill="${S}"/>${hose('M14 -84Q32 -96 34 -114', S, 6)}<circle cx="35" cy="-119" r="7" fill="${S}"/>
<path d="M-15 -90Q-18 -62 -13 -42H13Q18 -62 15 -90Z" fill="${S}"/><path d="M-8 -76q4 3 8 0M0 -76q4 3 8 0" fill="none" stroke-width="2"/>
<g transform="rotate(-6 0 -44)"><rect x="-26" y="-51" width="52" height="14" fill="#111"/><text x="0" y="-41" font-size="8" font-weight="900" fill="#fff" stroke="none" text-anchor="middle" font-family="Arial,sans-serif">CENSORED</text></g>
<circle cx="0" cy="-108" r="20" fill="${S}"/><path d="M-18 -116Q-12 -132 4 -128Q16 -130 20 -116Z" fill="${PC.br}"/>
<rect x="-21" y="-119" width="42" height="8" rx="4" fill="${PC.pk}"/><path d="M-20 -116Q-36 -118 -44 -110M-20 -114Q-32 -108 -40 -100" fill="none" stroke="${PC.pk}" stroke-width="4"/>
${E(-7, -103)}${E(7, -103)}<path d="M-9 -94Q0 -82 9 -94Z" fill="#111"/><path d="M-4 -90q4 3 8 0" fill="${PC.pk}" stroke="none"/>`; };

P.stunner = (K) => { const { PC, E, hose, glove } = K; const S = PC.sk; return `
<path d="M-30 -98Q-48 -134 -20 -152Q0 -164 20 -152Q48 -134 30 -98Q38 -78 24 -74Q22 -98 16 -108Q0 -118 -16 -108Q-22 -98 -24 -74Q-38 -78 -30 -98Z" fill="${PC.ye}"/>
<path d="M-6 -6l-4 6M6 -6l4 6" stroke-width="4"/>
<path d="M-13 -84Q-18 -56 -32 -6Q0 2 32 -6Q18 -56 13 -84Z" fill="${PC.pk}"/>
<g fill="#fff" stroke="none"><circle cx="-14" cy="-30" r="1.8"/><circle cx="10" cy="-20" r="1.8"/><circle cx="18" cy="-40" r="1.8"/><circle cx="-6" cy="-52" r="1.8"/><circle cx="-20" cy="-14" r="1.8"/></g>
<path d="M-12 -84L16 -40L10 -36L-15 -72Z" fill="#fff"/><path d="M0 -64l1.5 3h3l-2.4 2l1 3l-3 -2l-3 2l1 -3l-2.4 -2h3Z" fill="${PC.ye}" stroke="none"/>
${hose('M-12 -80Q-30 -70 -24 -54', S, 5)}<circle cx="-20" cy="-52" r="5" fill="${S}"/>
${hose('M12 -80Q30 -88 32 -108', S, 5)}${glove(33, -113, 10)}
<circle cx="0" cy="-104" r="17" fill="${S}"/><path d="M-17 -112Q-8 -128 8 -122Q16 -122 18 -110Q6 -118 -17 -112Z" fill="${PC.ye}"/>
${E(-7, -104)}${E(7, -104)}<path d="M-12 -109l-5 -3M-11 -112l-3 -5M-8 -113l-1 -5M12 -109l5 -3M11 -112l3 -5M8 -113l1 -5" stroke-width="2"/>
<path d="M-6 -94Q0 -98 6 -94Q0 -88 -6 -94Z" fill="${PC.rd}" stroke-width="2"/><circle cx="-12" cy="-96" r="3.5" fill="#ff7fb6" stroke="none"/><circle cx="12" cy="-96" r="3.5" fill="#ff7fb6" stroke="none"/>
${spark(-50, -150, 8)}${spark(52, -144, 9)}${spark(-56, -90, 7, '#fff')}${spark(54, -66, 7)}${spark(-48, -40, 6)}${spark(46, -20, 5, '#fff')}${spark(-20, -170, 5, '#fff')}`; };

P.switcharoo = (K) => { const { PC, E, hose, glove } = K; const C = '#d9813a'; return `
<path d="M-12 -34Q-42 -26 -66 -2Q-40 -10 -10 -18Z" fill="${C}"/>
<ellipse cx="-12" cy="-6" rx="18" ry="6" fill="${C}"/><ellipse cx="16" cy="-6" rx="18" ry="6" fill="${C}"/>
<ellipse cx="-16" cy="-26" rx="13" ry="18" fill="${C}"/><ellipse cx="16" cy="-26" rx="13" ry="18" fill="${C}"/>
<path d="M0 -104Q-26 -100 -26 -60Q-28 -22 0 -18Q28 -22 26 -60Q26 -100 0 -104Z" fill="${C}"/>
<path d="M-17 -56Q-18 -26 0 -24Q18 -26 17 -56Q0 -50 -17 -56Z" fill="${PC.cr}"/>
<path d="M-10 -46H8M3 -51l5 5l-5 5" fill="none" stroke="${PC.bl}" stroke-width="3.5"/><path d="M10 -34H-8M-3 -39l-5 5l5 5" fill="none" stroke="${PC.rd}" stroke-width="3.5"/>
${hose('M-18 -82Q-30 -72 -22 -64', C, 6)}${glove(-18, -62, 120)}${hose('M18 -82Q30 -72 22 -64', C, 6)}${glove(18, -62, -120)}
<path d="M-12 -124Q-24 -152 -15 -160Q-3 -148 -3 -126Z" fill="${C}"/><path d="M12 -124Q24 -152 15 -160Q3 -148 3 -126Z" fill="${C}"/>
<path d="M-11 -130Q-17 -146 -14 -152Q-8 -144 -7 -130Z" fill="${PC.pk}" stroke="none"/><path d="M11 -130Q17 -146 14 -152Q8 -144 7 -130Z" fill="${PC.pk}" stroke="none"/>
<ellipse cx="0" cy="-114" rx="18" ry="16" fill="${C}"/><ellipse cx="0" cy="-103" rx="11" ry="8" fill="${PC.cr}"/>
${E(-7, -118)}${E(7, -118)}<ellipse cx="0" cy="-107" rx="4" ry="3" fill="#111"/><path d="M-5 -100q5 4 10 0" fill="none" stroke-width="2.5"/>`; };

P.tail = (K) => { const { PC, E, shoe } = K;
  const segs = [[[-14, -26], [-50, -24], [-62, -70], [-50, -104], 26], [[-50, -104], [-38, -138], [6, -146], [24, -126], 20], [[24, -126], [38, -110], [30, -88], [14, -90], 13]];
  const bz = ([a, b, c, d], t) => { const u = 1 - t; return [0, 1].map(k => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); };
  const f = n => n.toFixed(1);
  let body = '', spikes = '';
  segs.forEach(([a, b, c, d, w], si) => {
    const p = `M${a}C${b} ${c} ${d}`;
    body += `<path d="${p}" fill="none" stroke="#111" stroke-width="${w + 6}"/><path d="${p}" fill="none" stroke="${PC.ye}" stroke-width="${w}"/><path d="${p}" fill="none" stroke="${PC.tl}" stroke-width="${w}" stroke-dasharray="9 9" stroke-linecap="butt"/>`;
    for (let t = si ? 0.2 : 0.35; t < 0.95; t += si === 2 ? 0.5 : 0.22) {
      const [x, y] = bz([a, b, c, d], t), [x2, y2] = bz([a, b, c, d], t + 0.01), L = Math.hypot(x2 - x, y2 - y), tx = (x2 - x) / L, ty = (y2 - y) / L, nx = ty, ny = -tx, h = w / 2 + 1, s = 6;
      spikes += `<path d="M${f(x + nx * h - tx * s)} ${f(y + ny * h - ty * s)}L${f(x + nx * (h + 12))} ${f(y + ny * (h + 12))}L${f(x + nx * h + tx * s)} ${f(y + ny * h + ty * s)}Z" fill="${PC.or}" stroke-width="2.5"/>`;
    }
  });
  return `${spikes}${body}
${shoe(-8, -5, PC.tl, 9, 5)}${shoe(20, -5, PC.tl, 9, 5)}
<ellipse cx="6" cy="-28" rx="22" ry="20" fill="${PC.tl}"/>${E(0, -32)}${E(13, -32)}<path d="M0 -20q6 5 12 0" fill="none" stroke-width="2.5"/>`; };

P.thehose = (K) => { const { PC, E, hose } = K; const G = PC.lg, B = '#e0a526'; return `
${hose('M-36 -10a36 10 0 1 0 72 0a36 10 0 1 0 -72 0', G, 9)}${hose('M-34 -24a34 10 0 1 0 68 0a34 10 0 1 0 -68 0', G, 9)}${hose('M-32 -38a32 10 0 1 0 64 0a32 10 0 1 0 -64 0', G, 9)}
${hose('M30 -40Q44 -70 14 -90Q-10 -104 -6 -118', G, 9)}
<path d="M30 -136L68 -168L72 -112Z" fill="${PC.cy}" opacity=".45" stroke="none"/>
${hose('M32 -140Q50 -156 64 -162', PC.cy, 3)}${hose('M32 -134Q52 -138 70 -136', PC.cy, 3)}${hose('M32 -128Q50 -120 64 -110', PC.cy, 3)}
<g fill="${PC.cy}" stroke-width="2"><circle cx="54" cy="-168" r="3.5"/><circle cx="74" cy="-150" r="3"/><circle cx="72" cy="-122" r="3.5"/><circle cx="52" cy="-104" r="3"/></g>
<rect x="-18" y="-122" width="22" height="9" rx="2" fill="#c98a12"/>
<path d="M-26 -152H8L32 -142V-126L8 -116H-26Q-32 -134 -26 -152Z" fill="${B}"/><path d="M8 -152V-116M14 -150V-118" stroke-width="2.5"/>
${E(-17, -136)}${E(-4, -136)}<path d="M-18 -124Q-10 -118 -2 -124" fill="none" stroke-width="2.5"/>`; };

P.understudy = (K) => { const { PC, E, hose, glove, shoe } = K; const R = '#c4163c'; return `
${hose('M-14 -40Q-16 -22 -20 -9', PC.dk, 7)}${hose('M2 -40V-9', PC.dk, 7)}${shoe(-23, -6, PC.dk)}${shoe(2, -6, PC.dk)}
<path d="M-26 -94H16V-38H-24Z" fill="#111"/>
<circle cx="-4" cy="-114" r="20" fill="${PC.sk}"/><path d="M-24 -118Q-22 -138 -2 -136Q16 -134 18 -118Q0 -126 -24 -118Z" fill="${PC.br}"/>
<path d="M-24 -116Q-28 -132 -4 -138Q16 -136 18 -120" fill="none" stroke-width="3.5"/><ellipse cx="-24" cy="-112" rx="4" ry="7" fill="#111"/><path d="M-24 -106Q-22 -96 -12 -96" fill="none" stroke-width="2.5"/><circle cx="-11" cy="-96" r="2.5" fill="#111"/>
${E(-14, -116)}${E(-1, -116)}<path d="M-12 -103q4 -3 8 0" fill="none" stroke-width="2.5"/><path d="M-30 -124q-4 6 0 8q4 -2 0 -8Z" fill="${PC.cy}" stroke-width="2"/>
<path d="M4 -184H74V4H24Q6 -40 10 -92Q12 -140 4 -184Z" fill="${R}"/><path d="M28 -182Q34 -90 34 2M48 -182Q44 -90 52 2M64 -182Q68 -90 64 2" stroke="#7d0a26" stroke-width="3" fill="none"/>
${hose('M10 -96Q18 -100 26 -96', PC.ye, 4)}<path d="M26 -96l-3 14h8z" fill="${PC.ye}" stroke-width="2"/>
${hose('M-22 -84Q-38 -84 -40 -96', PC.dk, 6)}<rect x="-54" y="-126" width="26" height="32" rx="2" fill="#fff" transform="rotate(-10 -41 -110)"/><path d="M-49 -116h15M-50 -110h15M-51 -104h12" stroke-width="1.6" transform="rotate(-10 -41 -110)"/>${glove(-40, -98, -20)}
${hose('M-22 -62Q-30 -56 -34 -44', PC.dk, 6)}
<path d="M-28 -36Q-30 -30 -26 -24M-60 -40Q-66 -34 -64 -26" fill="none" stroke="${PC.pu}" stroke-width="3"/>
<path d="M-64 -62Q-62 -36 -46 -24Q-30 -36 -28 -62Q-46 -68 -64 -62Z" fill="${PC.ye}"/>
<path d="M-59 -52Q-54 -58 -49 -52Q-54 -50 -59 -52ZM-43 -52Q-38 -58 -33 -52Q-38 -50 -43 -52Z" fill="#111" stroke-width="2"/><path d="M-56 -42Q-46 -28 -36 -42Q-46 -38 -56 -42Z" fill="#111" stroke-width="2"/>
<path d="M-60 -58q4 -3 8 0M-40 -58q4 -3 8 0" fill="none" stroke-width="2"/>
${glove(-30, -40, 120)}`; };
})(typeof window !== 'undefined' ? window : globalThis);

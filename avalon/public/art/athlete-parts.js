// Part 1 racers (alchemist .. partyanimal), original rubber-hose drawings on the kit in art.js.
(function (root) { const P = (root.MA_ART_PARTS = root.MA_ART_PARTS || {});
const legs = (K, c, s, w = 5, x = 7, y = -32) => K.hose(`M${-x} ${y}Q${-x - 2} -16 -12 -8`, c, w) + K.hose(`M${x} ${y}Q${x + 2} -16 12 -8`, c, w) + K.shoe(-14, -5, s) + K.shoe(14, -5, s);
const lid = (x, y, c) => `<path d="M${x - 5.5} ${y}a5.5 5.5 0 0 1 11 0z" fill="${c}" stroke-width="2"/>`;
const spiral = (x, y) => `<circle cx="${x}" cy="${y}" r="7.5" fill="#fff"/><path d="M${x} ${y}a1.5 1.5 0 0 1 3 0a3 3 0 0 1 -6 0a4.5 4.5 0 0 1 9 0a6 6 0 0 1 -12 0" fill="none" stroke-width="1.8"/>`;
const die = (x, y, n) => `<rect x="${x}" y="${y}" width="11" height="11" rx="2" fill="#fff" stroke-width="2"/>` + [[5.5, 5.5], [3, 3, 8, 8], [3, 3, 5.5, 5.5, 8, 8]][n - 1].reduce((a, v, i, l) => i % 2 ? a : a + `<circle cx="${x + v}" cy="${y + l[i + 1]}" r="1.4" fill="#111" stroke="none"/>`, '');

P.alchemist = (K) => { const { PC, E, hose, glove, shoe } = K, R = PC.tl; return `${shoe(-12, -5, PC.br, 10, 6)}${shoe(12, -5, PC.br, 10, 6)}
<path d="M-13 -84H13L30 -12Q0 -6 -30 -12Z" fill="${R}"/>${hose('M-19 -52Q0 -48 19 -52', PC.ye, 4)}<path d="M0 -76l-6 10h12z" fill="none" stroke="${PC.ye}" stroke-width="2.5"/>
${hose('M-12 -78Q-34 -78 -38 -66', R, 6)}${glove(-40, -64, 0)}<circle cx="-41" cy="-77" r="8" fill="${PC.ye}"/><circle cx="-41" cy="-77" r="4" fill="none" stroke-width="2"/>
${hose('M12 -78Q28 -64 38 -70', R, 6)}<rect x="35" y="-112" width="10" height="16" fill="#e9fbff"/><circle cx="40" cy="-86" r="14" fill="#e9fbff"/><path d="M26.5 -86a13.5 13.5 0 0 0 27 0z" fill="${PC.lg}" stroke="none"/><path d="M27 -86h26" fill="none" stroke-width="2"/>
<g fill="${PC.lg}" stroke-width="2"><circle cx="38" cy="-121" r="3.5"/><circle cx="45" cy="-130" r="3"/><circle cx="37" cy="-139" r="2.5"/></g>${glove(40, -70, 0)}
<circle cx="0" cy="-98" r="18" fill="${PC.sk}"/>${E(-7, -100)}${E(7, -100)}<path d="M-6 -88q6 5 12 0" fill="none" stroke-width="2.5"/>
<path d="M-17 -115L2 -166Q12 -174 20 -164Q8 -160 17 -115Z" fill="${R}"/><ellipse cx="0" cy="-114" rx="27" ry="6" fill="${R}"/>
${hose('M-15 -124Q0 -128 15 -124', PC.dk, 2)}<circle cx="-6" cy="-126" r="5.5" fill="${PC.cy}"/><circle cx="6" cy="-126" r="5.5" fill="${PC.cy}"/>`; };

P.babayaga = (K) => { const { PC, E, hose } = K, Y = PC.or; return `
${hose('M-14 -56Q-28 -34 -16 -26L-18 -6', Y, 5)}${hose('M14 -56Q28 -34 16 -26L18 -6', Y, 5)}
${hose('M-18 -6L-31 -2M-18 -6L-20 3M-18 -6L-6 -1M18 -6L31 -2M18 -6L20 3M18 -6L6 -1', Y, 3)}
<ellipse cx="-15" cy="-58" rx="10" ry="13" fill="${PC.cr}"/><ellipse cx="15" cy="-58" rx="10" ry="13" fill="${PC.cr}"/>
<path d="M18 -126L21 -152L32 -150L31 -116Z" fill="#8a8f99"/><g fill="${PC.gy}" stroke-width="2"><circle cx="30" cy="-160" r="6"/><circle cx="40" cy="-168" r="5"/><circle cx="34" cy="-176" r="3.5"/></g>
<rect x="-36" y="-112" width="72" height="56" rx="3" fill="${PC.br}"/><path d="M-36 -98h72M-36 -84h72M-36 -70h72" fill="none" stroke="#5e3214" stroke-width="2"/>
<path d="M-48 -104L-4 -150L48 -108Z" fill="#e2b13c"/><path d="M-38 -106l-3 7M-26 -106l-2 7M-14 -106l-2 7M-2 -106l-1 7M10 -107l1 7M22 -107l2 7M34 -107l3 7" fill="none" stroke-width="2"/>
<rect x="-28" y="-102" width="19" height="18" fill="${PC.cr}"/><rect x="9" y="-102" width="19" height="18" fill="${PC.cr}"/>${E(-18, -93)}${E(18, -93)}
<path d="M-30 -110l20 5M30 -110l-20 5" fill="none" stroke-width="4"/>
<path d="M-11 -56V-68Q0 -80 11 -68V-56Z" fill="${PC.dk}"/><path d="M-8 -66l3 5l3 -5M2 -66l3 5l3 -5" fill="#fff" stroke-width="1.5"/>`; };

P.banana = (K) => { const { PC, E, hose, glove, shoe } = K, Y = PC.ye; return `
${hose('M-8 -18L-10 -8', PC.br, 5)}${hose('M8 -18L10 -8', PC.br, 5)}${shoe(-13, -5, PC.rd)}${shoe(13, -5, PC.rd)}
<path d="M-4 -84Q0 -116 14 -122Q14 -100 12 -84Z" fill="${Y}"/>
<path d="M-14 -84C-18 -112 -6 -138 10 -146C18 -132 14 -104 14 -84Z" fill="${PC.cr}"/><path d="M8 -142l4 -6" fill="none" stroke="#6b4a1e" stroke-width="5"/>
<path d="M-20 -84C-24 -52 -20 -30 -6 -18Q4 -12 10 -20C22 -38 24 -62 20 -84Z" fill="${Y}"/><path d="M-6 -18l-2 4" fill="none" stroke="#6b4a1e" stroke-width="6"/>
<path d="M2 -82Q8 -50 0 -24" fill="none" stroke="#d4b100" stroke-width="2"/>
<path d="M-18 -86C-38 -92 -48 -72 -44 -52C-38 -64 -30 -72 -14 -76Z" fill="${Y}"/>${glove(-44, -48, 180)}
<path d="M18 -86C38 -94 46 -110 42 -124C34 -110 26 -100 14 -78Z" fill="${Y}"/>${glove(42, -128, 10)}
${E(-7, -62)}${E(7, -62)}<path d="M-8 -48Q0 -40 8 -48Z" fill="#111"/>`; };

P.blimp = (K) => { const { PC, E } = K; return `
<path d="M-36 -134L-50 -154L-60 -152L-54 -126Z" fill="${PC.rd}"/><path d="M-36 -90L-50 -70L-60 -72L-54 -98Z" fill="${PC.rd}"/>
<path d="M-6 -84L-2 -78M18 -84L14 -78" fill="none" stroke-width="2"/><rect x="-10" y="-80" width="30" height="14" rx="5" fill="${PC.rd}"/><path d="M-4 -74h4M6 -74h4" fill="none" stroke="#fff" stroke-width="3"/>
<path d="M-10 -73h-6" fill="none" stroke-width="2"/><ellipse cx="-17" cy="-73" rx="2" ry="6" fill="${PC.ye}" stroke-width="2"/>
<ellipse cx="4" cy="-112" rx="52" ry="31" fill="${PC.gy}"/><path d="M-22 -140Q-30 -112 -22 -84M6 -143Q0 -112 6 -81M-44 -112H-20" fill="none" stroke="#7d808b" stroke-width="2"/>
<path d="M-34 -132Q-6 -142 24 -138" fill="none" stroke="#fff" stroke-width="4"/>
<path d="M-46 -112L-64 -118L-64 -106Z" fill="${PC.rd}"/>
${E(32, -118)}${E(45, -118)}<path d="M30 -104q9 7 18 0" fill="none" stroke-width="3"/><circle cx="25" cy="-107" r="4" fill="#ff7fb6" stroke="none"/>`; };

P.centaur = (K) => { const { PC, E, hose, glove } = K, H = '#c26a2e'; return `
${hose('M-42 -60Q-62 -58 -58 -30', '#5a3214', 7)}
${hose('M-32 -48L-38 -10', H, 7)}${hose('M-20 -46L-14 -10', H, 7)}${hose('M8 -46L2 -10', H, 7)}${hose('M20 -46Q36 -36 28 -22', H, 7)}
<g fill="${PC.dk}"><ellipse cx="-39" cy="-6" rx="7" ry="4"/><ellipse cx="-13" cy="-6" rx="7" ry="4"/><ellipse cx="1" cy="-6" rx="7" ry="4"/><ellipse cx="27" cy="-18" rx="6" ry="4"/></g>
<ellipse cx="-10" cy="-56" rx="36" ry="17" fill="${H}"/>
${hose('M16 -102Q0 -112 -4 -126', PC.sk, 6)}${glove(-4, -131, 0)}
<path d="M6 -64Q4 -100 14 -108H34Q42 -96 36 -62Z" fill="${PC.sk}"/><path d="M20 -92q-4 6 0 10M30 -92q4 6 0 10" fill="none" stroke-width="2"/>
${hose('M32 -104Q50 -110 52 -130', PC.sk, 6)}${glove(52, -136, 0)}
<circle cx="24" cy="-122" r="15" fill="${PC.sk}"/><path d="M9 -122Q9 -140 25 -138Q39 -138 39 -126Q25 -134 9 -122Z" fill="#5a3214"/>
${hose('M9 -126Q24 -133 39 -126', PC.gn, 4)}${hose('M9 -126l-11 5M9 -126l-10 -5', PC.gn, 3)}
${E(20, -120)}${E(31, -120)}<path d="M20 -111q6 5 12 0" fill="none" stroke-width="2.5"/>`; };

P.cheerleader = (K) => { const { PC, E, hose, shoe, starPts } = K, C = PC.rd; return `
${hose('M-7 -38L-9 -9', PC.sk, 5)}${hose('M7 -38L9 -9', PC.sk, 5)}${shoe(-12, -5, '#fff', 10, 6)}${shoe(12, -5, '#fff', 10, 6)}
<path d="M-14 -60H14L26 -36H-26Z" fill="${C}"/><path d="M-6 -60L-10 -36M6 -60L10 -36M0 -60V-36" fill="none" stroke-width="2"/>
${hose('M-12 -88Q-30 -104 -36 -126', PC.sk, 5)}${hose('M12 -88Q30 -104 36 -126', PC.sk, 5)}
<polygon points="${starPts(21, 14, 12)}" transform="translate(-38 -138)" fill="${PC.ye}"/><polygon points="${starPts(21, 14, 12)}" transform="translate(38 -138) rotate(15)" fill="${PC.ye}"/>
<path d="M-14 -94Q-16 -76 -14 -60H14Q16 -76 14 -94Z" fill="${C}"/><path d="M-10 -94L0 -80L10 -94" fill="none" stroke="#fff" stroke-width="3"/>
<path d="M4 -126Q26 -146 32 -116Q22 -128 6 -120Z" fill="${PC.br}"/><circle cx="6" cy="-126" r="4" fill="${PC.pk}"/>
<circle cx="0" cy="-110" r="16" fill="${PC.sk}"/><path d="M-16 -110Q-16 -127 0 -127Q16 -127 16 -110Q8 -120 -16 -110Z" fill="${PC.br}"/>
${E(-6, -109)}${E(6, -109)}<path d="M-7 -100Q0 -91 7 -100Z" fill="#111"/>`; };

P.coach = (K) => { const { PC, E, hose, glove, shoe } = K, C = PC.nv; return `
${hose('M-8 -34L-11 -9', C, 8)}${hose('M8 -34L11 -9', C, 8)}${shoe(-13, -5, '#fff')}${shoe(13, -5, '#fff')}
<path d="M-22 -88Q-26 -60 -20 -32H20Q26 -60 22 -88Z" fill="${C}"/><path d="M0 -86V-34M-19 -84Q-22 -60 -17 -36M19 -84Q22 -60 17 -36" fill="none" stroke="#fff" stroke-width="2.5"/>
${hose('M-20 -84Q-36 -88 -46 -100', C, 7)}${glove(-49, -104, -30)}
<rect x="14" y="-80" width="26" height="32" rx="2" fill="${PC.br}"/><rect x="18" y="-75" width="18" height="24" fill="#fff" stroke="none"/><path d="M21 -70h12M21 -64h12M21 -58h8" fill="none" stroke-width="1.6"/><rect x="22" y="-83" width="10" height="6" rx="1" fill="${PC.gy}" stroke-width="2"/>
${hose('M20 -84Q34 -76 30 -60', C, 7)}${glove(30, -56, 160)}
<circle cx="0" cy="-104" r="17" fill="${PC.sk}"/><circle cx="-12" cy="-94" r="5" fill="#ff9a7a" stroke="none"/><circle cx="12" cy="-94" r="5" fill="#ff9a7a" stroke="none"/>
<path d="M-18 -108Q-18 -127 0 -127Q18 -127 18 -108Z" fill="${PC.rd}"/><path d="M4 -108Q24 -110 32 -104Q20 -101 4 -104Z" fill="${PC.rd}"/>
${E(-6, -100)}${E(6, -100)}<rect x="-4" y="-95" width="18" height="9" rx="3" fill="${PC.ye}"/><circle cx="15" cy="-87" r="7" fill="${PC.ye}"/><circle cx="15" cy="-87" r="2" fill="#111" stroke="none"/>
<path d="M-2 -88Q-10 -80 0 -74Q6 -72 0 -70" fill="none" stroke-width="1.6"/><path d="M25 -99l7 -4M26 -88h8M25 -77l7 3" fill="none" stroke-width="2.5"/>`; };

P.copycat = (K) => { const { PC, E, hose, glove } = K;
  const cat = (f) => `<ellipse cx="-11" cy="-7" rx="10" ry="6" fill="${f}"/><ellipse cx="11" cy="-7" rx="10" ry="6" fill="${f}"/>
<path d="M-16 -72Q-24 -40 -20 -14Q0 -8 20 -14Q24 -40 16 -72Z" fill="${f}"/><path d="M-20 -106L-22 -130L-5 -117ZM20 -106L22 -130L5 -117Z" fill="${f}"/><ellipse cx="0" cy="-96" rx="25" ry="21" fill="${f}"/>`;
  return `<g transform="translate(15 -9)" opacity=".55" stroke="${PC.bl}" stroke-dasharray="5 4"><path d="M16 -24Q40 -28 36 -58" fill="none" stroke-width="7"/>${cat(PC.cy)}</g>
${hose('M16 -24Q40 -28 36 -58', PC.or, 6)}${cat(PC.or)}
<path d="M-17 -109l-1 -12l7 7ZM17 -109l1 -12l-7 7Z" fill="${PC.pk}" stroke="none"/><ellipse cx="0" cy="-48" rx="11" ry="16" fill="${PC.cr}" stroke="none"/>
<path d="M-6 -116l2 6M0 -117v7M6 -116l-2 6" fill="none" stroke="#c45500" stroke-width="2.5"/>
${E(-8, -98)}${E(8, -98)}<path d="M-3 -88h6l-3 3z" fill="${PC.pk}" stroke-width="1.5"/><path d="M-6 -82q3 3 6 0q3 3 6 0" fill="none" stroke-width="2"/>
<path d="M-14 -88h-15M-14 -84l-14 4M14 -88h15M14 -84l14 4" fill="none" stroke-width="1.5"/>
<path d="M-34 -78L-20 -46" fill="none" stroke-width="7"/><path d="M-34 -78L-20 -46" fill="none" stroke="${PC.ye}" stroke-width="4"/><path d="M-36 -82l2 4" fill="none" stroke="${PC.pk}" stroke-width="5"/>
${hose('M-14 -66Q-24 -56 -26 -58', PC.or, 6)}${glove(-27, -60, -20)}`; };

P.dicemonger = (K) => { const { PC, E, hose, glove, shoe } = K, T = PC.tn; let d = '';
  [[-40, -88, 1], [-28, -88, 3], [-40, -72, 2], [-28, -72, 1], [-40, -56, 3], [-28, -56, 2]].forEach(([x, y, n], i) => { d += die(x, y, n) + die(-x - 11, y, (n % 3) + 1); });
  return `${hose('M-8 -30L-10 -9', '#444', 6)}${hose('M8 -30L10 -9', '#444', 6)}${shoe(-13, -5, PC.br)}${shoe(13, -5, PC.br)}
<path d="M-12 -98L-46 -96L-42 -28L-12 -32ZM12 -98L46 -96L42 -28L12 -32Z" fill="${PC.rd}"/><path d="M-46 -96L-53 -92L-48 -26L-42 -28ZM46 -96L53 -92L48 -26L42 -28Z" fill="${T}"/>
<rect x="-12" y="-98" width="24" height="68" fill="#444"/><path d="M-12 -98L0 -84L12 -98" fill="${PC.wh}"/>${d}
${hose('M-12 -97Q-32 -106 -50 -96', T, 7)}${glove(-52, -94, -40)}${hose('M12 -97Q32 -106 50 -96', T, 7)}${glove(52, -94, 40)}
<g transform="rotate(-8 0 -124)"><rect x="-13" y="-152" width="26" height="28" fill="${PC.dk}"/><rect x="-13" y="-133" width="26" height="5" fill="${PC.pu}" stroke="none"/></g>
<circle cx="0" cy="-111" r="15" fill="${PC.sk}"/><ellipse cx="0" cy="-124" rx="22" ry="4.5" fill="${PC.dk}" transform="rotate(-8 0 -124)"/>
${E(-5, -112)}${E(7, -112)}${lid(-5, -112, PC.sk)}${lid(7, -112, PC.sk)}
<path d="M-8 -103q4 -3 8 0q4 -3 8 0" fill="none" stroke-width="2.5"/><path d="M-5 -100q6 3 11 -1" fill="none" stroke-width="2"/>`; };

P.duelist = (K) => { const { PC, E, hose, glove, shoe } = K, U = PC.pu; return `
${hose('M-4 -42Q-20 -26 -30 -9', '#fff', 7)}${hose('M6 -42Q24 -36 22 -10', '#fff', 7)}${shoe(-33, -5, PC.dk, 10, 5)}${shoe(25, -5, PC.dk, 10, 5)}
${hose('M-10 -82Q-28 -96 -24 -112', '#fff', 6)}${glove(-22, -116, 20)}
<path d="M-12 -88Q-16 -62 -10 -42H12Q16 -62 12 -88Z" fill="#fff"/><path d="M-11 -84L11 -50" fill="none" stroke="${U}" stroke-width="4"/>
<path d="M40 -81L70 -93" fill="none" stroke-width="3"/>${hose('M10 -82Q24 -78 32 -80', '#fff', 6)}${glove(34, -80, 90)}<path d="M40 -90a8 8 0 0 1 0 18z" fill="${PC.ye}"/>
<circle cx="2" cy="-102" r="15" fill="${PC.sk}"/>${E(0, -102)}${E(11, -102)}<path d="M2 -93q4 -3 7 0q3 -3 7 0" fill="none" stroke-width="2.5"/>
<path d="M-6 -126Q-32 -158 -56 -144Q-32 -142 -10 -120Z" fill="${PC.ye}"/><path d="M-10 -124Q-30 -146 -50 -144" fill="none" stroke-width="2"/>
<path d="M-12 -116Q-10 -136 4 -136Q16 -134 16 -116Z" fill="${U}"/><ellipse cx="2" cy="-115" rx="29" ry="6" fill="${U}" transform="rotate(-8 2 -115)"/>`; };

P.egg = (K) => { const { PC, E, hose, glove, shoe } = K; return `
${hose('M-10 -26L-12 -9', PC.or, 5)}${hose('M10 -26L12 -9', PC.or, 5)}${shoe(-14, -5, PC.or)}${shoe(14, -5, PC.or)}
${hose('M-32 -60Q-44 -54 -46 -42', '#fff', 5)}${glove(-46, -38, 180)}${hose('M32 -60Q44 -66 46 -78', '#fff', 5)}${glove(46, -82, 0)}
<path d="M-34 -96C-34 -116 -20 -134 0 -134C20 -134 34 -116 34 -96C34 -50 22 -22 0 -22C-22 -22 -34 -50 -34 -96Z" fill="${PC.cr}"/>
<path d="M-31 -106l8 7l6 -9l7 8l6 -9l7 8l6 -8l7 7l7 -6" fill="none" stroke-width="3"/><path d="M-6 -100l2 6" fill="none" stroke-width="2"/>
${E(-9, -72)}${E(9, -72)}<path d="M-8 -58q8 6 16 0" fill="none" stroke-width="3"/><circle cx="-18" cy="-60" r="4.5" fill="#ff7fb6" stroke="none"/><circle cx="18" cy="-60" r="4.5" fill="#ff7fb6" stroke="none"/>`; };

P.genius = (K) => { const { PC, E, hose, glove, shoe } = K; return `
${legs(K, '#444', PC.br)}
<path d="M-18 -76Q-24 -44 -20 -24H20Q24 -44 18 -76Z" fill="#fff"/><path d="M-8 -76L0 -60L8 -76M0 -60V-26" fill="none" stroke-width="2"/><rect x="7" y="-56" width="9" height="8" fill="#fff" stroke-width="2"/><path d="M10 -56v-6M13 -56v-5" fill="none" stroke="${PC.bl}" stroke-width="2.5"/>
${hose('M-18 -70Q-30 -58 -28 -44', '#fff', 6)}${glove(-28, -40, 180)}${hose('M18 -70Q34 -76 38 -96', '#fff', 6)}${glove(39, -102, 0)}
<path d="M38 -120h12v8h-12z" fill="${PC.gy}"/><circle cx="44" cy="-132" r="11" fill="${PC.ye}"/><path d="M41 -128l3 -4l3 4" fill="none" stroke-width="1.6"/>
<path d="M44 -150v-7M58 -142l5 -4M30 -142l-5 -4M61 -130h7M27 -130h-7" fill="none" stroke-width="2.5"/>
<ellipse cx="0" cy="-90" rx="21" ry="16" fill="${PC.sk}"/><ellipse cx="0" cy="-122" rx="36" ry="28" fill="#ff9ac8"/>
<path d="M0 -150V-102M-26 -128q6 -8 12 0q6 -8 12 0M2 -128q6 -8 12 0q6 -8 12 0M-30 -112q8 -6 14 0q6 -6 14 0M2 -112q8 -6 14 0q6 -6 14 0M-18 -142q6 4 10 -2M10 -144q6 4 12 0" fill="none" stroke-width="2.2"/>
<circle cx="-9" cy="-92" r="7.5" fill="#e6f7ff"/><circle cx="9" cy="-92" r="7.5" fill="#e6f7ff"/><path d="M-2 -93h4" fill="none"/>${E(-9, -92)}${E(9, -92)}<path d="M-5 -80q5 3 10 0" fill="none" stroke-width="2.5"/>`; };

P.gunk = (K) => { const { PC, E, hose } = K, G = '#62e02c'; return `
<ellipse cx="0" cy="-4" rx="46" ry="9" fill="${G}"/>
${hose('M-26 -50Q-46 -46 -46 -26', G, 9)}${hose('M26 -56Q46 -56 48 -36', G, 9)}<path d="M-46 -26v8a4 4 0 0 0 8 0" fill="${G}"/>
<path d="M-32 -6C-38 -30 -34 -60 -24 -76C-18 -90 -8 -96 2 -92C12 -100 28 -90 28 -74C36 -56 40 -26 32 -6Z" fill="${G}"/>
<path d="M-40 -8q-4 8 0 10q4 -2 0 -10z" fill="${G}" stroke-width="2"/>
<path d="M48 -26q-4 8 0 10q4 -2 0 -10z" fill="${G}" stroke-width="2"/><ellipse cx="-14" cy="-78" rx="5" ry="8" fill="#fff" stroke="none" transform="rotate(30 -14 -78)" opacity=".8"/>
${E(-8, -62)}${E(10, -62)}<path d="M-12 -48Q0 -36 14 -48Z" fill="#111"/>
<g fill="#fff" stroke-width="2"><circle cx="-30" cy="-4" r="3"/><circle cx="24" cy="-3" r="2.5"/><circle cx="36" cy="-6" r="2"/></g>`; };

P.hare = (K) => { const { PC, E, hose, glove, shoe } = K, H = '#c9a06e'; return `
<path d="M-48 -72h-16M-46 -60h-20M-48 -48h-14" fill="none" stroke-width="2.5"/>
${hose('M-6 -44Q-20 -30 -32 -26', H, 7)}${shoe(-36, -24, PC.rd, 11, 6)}${hose('M6 -44Q16 -24 10 -9', H, 7)}${shoe(14, -5, PC.rd, 11, 6)}
<path d="M-44 -24h8M6 -5h10" fill="none" stroke="#fff" stroke-width="2.5"/>
${hose('M-10 -72Q-22 -62 -30 -66', H, 6)}${glove(-34, -66, 270)}<circle cx="-16" cy="-48" r="7" fill="#fff"/>
<ellipse cx="0" cy="-60" rx="16" ry="22" fill="${H}"/><ellipse cx="3" cy="-56" rx="9" ry="14" fill="${PC.cr}" stroke="none"/>
${hose('M10 -72Q24 -66 26 -80', H, 6)}${glove(27, -85, 0)}
<path d="M-8 -110Q-18 -150 -12 -172Q-2 -150 2 -112Z" fill="${H}"/><path d="M-8 -118Q-13 -146 -11 -160Q-5 -146 -3 -118Z" fill="${PC.pk}" stroke="none"/>
<path d="M4 -112Q10 -148 26 -166Q22 -140 14 -110Z" fill="${H}"/><path d="M8 -118Q13 -144 22 -156Q19 -140 12 -118Z" fill="${PC.pk}" stroke="none"/>
<ellipse cx="2" cy="-98" rx="18" ry="16" fill="${H}"/>${hose('M-15 -106Q2 -113 19 -106', PC.rd, 5)}
${E(-4, -98)}${E(8, -98)}<rect x="0" y="-88" width="8" height="8" rx="1.5" fill="#fff" stroke-width="2"/><path d="M4 -88v8" fill="none" stroke-width="1.5"/>
<path d="M-3 -89q4 2 7 0q4 2 7 0" fill="none" stroke-width="2"/><circle cx="4" cy="-91" r="2.5" fill="${PC.pk}" stroke-width="1.5"/>`; };

P.heckler = (K) => { const { PC, E, hose, glove, shoe } = K, O = PC.or; return `
${legs(K, PC.bl, PC.dk, 6)}
<path d="M-18 -84Q-22 -58 -18 -32H18Q22 -58 18 -84Z" fill="${O}"/>
${hose('M-16 -82Q-36 -96 -38 -120', PC.sk, 6)}${glove(-38, -124, 0)}<circle cx="-40" cy="-138" r="10" fill="${PC.rd}"/><path d="M-44 -148l4 3l4 -3" fill="none" stroke="${PC.gn}" stroke-width="3"/>
<circle cx="-4" cy="-104" r="18" fill="${PC.sk}"/><path d="M-20 -110l-2 -12l6 4l2 -10l6 7l4 -10l4 9l6 -6l1 10" fill="${PC.br}"/>
<path d="M-14 -114l9 3M4 -114l-7 3" fill="none" stroke-width="3.5"/>${E(-9, -106)}${E(1, -106)}
<path d="M-12 -96Q-4 -98 4 -96Q4 -82 -4 -82Q-12 -82 -12 -96Z" fill="#111"/><ellipse cx="-4" cy="-86" rx="5" ry="3" fill="${PC.pk}" stroke="none"/>
<path d="M14 -102L46 -118Q54 -100 46 -82L14 -94Z" fill="${PC.ye}"/><ellipse cx="47" cy="-100" rx="6" ry="18" fill="${PC.rd}"/><path d="M26 -97v-6" fill="none" stroke="${PC.rd}" stroke-width="4"/>
${hose('M16 -78Q24 -84 28 -92', O, 6)}${glove(28, -90, 0)}
<path d="M58 -112q6 12 0 24M64 -120q9 20 0 40" fill="none" stroke-width="2.5"/>`; };

P.hypnotist = (K) => { const { PC, E, hose, glove, shoe } = K, U = PC.pu; return `
${legs(K, PC.dk, PC.dk, 6)}
<path d="M-18 -84Q-22 -58 -18 -32H18Q22 -58 18 -84Z" fill="${U}"/><path d="M0 -84V-32" fill="none" stroke-width="2"/><g fill="${PC.ye}" stroke-width="1.5"><circle cx="-5" cy="-66" r="2"/><circle cx="-5" cy="-52" r="2"/></g>
${hose('M-14 -80Q-28 -78 -34 -86', U, 6)}${glove(-36, -90, -30)}<path d="M-48 -96q-4 4 0 8M-52 -100q-7 8 0 16" fill="none" stroke-width="2"/>
${hose('M14 -80Q28 -84 34 -92', U, 6)}<path d="M36 -88Q40 -70 30 -56" fill="none" stroke-width="2"/>${glove(36, -94, 0)}
<circle cx="29" cy="-46" r="10" fill="${PC.ye}"/><circle cx="29" cy="-46" r="6" fill="#fff" stroke-width="2"/><path d="M29 -46v-4M29 -46h3" fill="none" stroke-width="1.5"/>
<path d="M10 -36q18 12 36 0" fill="none" stroke-width="2" stroke-dasharray="3 4"/>
<circle cx="0" cy="-100" r="17" fill="${PC.sk}"/>${spiral(-7, -101)}${spiral(7, -101)}
<path d="M-8 -90q-6 2 -9 -3M8 -90q6 2 9 -3M-8 -90h16" fill="none" stroke-width="2.5"/>
<path d="M-19 -106Q-24 -136 0 -138Q24 -136 19 -106Q0 -114 -19 -106Z" fill="${PC.pk}"/><path d="M-16 -116Q0 -124 18 -112M-14 -126Q2 -132 16 -124" fill="none" stroke-width="2"/>
<circle cx="0" cy="-118" r="5" fill="${PC.ye}"/><path d="M2 -122Q4 -140 14 -146Q10 -134 6 -122Z" fill="${PC.cy}"/>`; };

P.inchworm = (K) => { const { PC, E, hose } = K, G = '#a6dc22'; let s = '', b = '', t = '';
  const at = (u, o) => { const x = -54 + 90 * u, y = -12 - 80 * Math.sin(Math.PI * u), ty = -80 * Math.PI * Math.cos(Math.PI * u), l = Math.hypot(90, ty); return `${(x + ty / l * o).toFixed(1)} ${(y - 90 / l * o).toFixed(1)}`; };
  for (let i = 0; i <= 10; i++) s += `<circle cx="${(-54 + 9 * i).toFixed(1)}" cy="${(-12 - 80 * Math.sin(Math.PI * i / 10)).toFixed(1)}" r="12" fill="${G}"/>`;
  for (let i = 1; i <= 19; i++) { b += (i > 1 ? 'L' : 'M') + at(i / 20, 6); t += `M${at(i / 20, i % 2 ? 4 : 2)}L${at(i / 20, 8)}`; }
  return `<g fill="#3c6b00"><ellipse cx="-56" cy="-3" rx="6" ry="4"/><ellipse cx="34" cy="-3" rx="6" ry="4"/></g>${s}${hose(b, PC.ye, 6)}<path d="${t}" fill="none" stroke-width="1.6"/>
<path d="M44 -42q-4 -14 -12 -18M54 -42q4 -14 12 -16" fill="none" stroke-width="2.5"/><circle cx="32" cy="-60" r="3" fill="${PC.pk}"/><circle cx="66" cy="-58" r="3" fill="${PC.pk}"/>
<circle cx="48" cy="-26" r="17" fill="${G}"/>${E(42, -30)}${E(54, -30)}<path d="M42 -18q6 5 12 0" fill="none" stroke-width="2.5"/>`; };

P.lackey = (K) => { const { PC, E, hose, glove } = K; return `
${hose('M-4 -50L-6 -9', PC.dk, 7)}${hose('M6 -50L8 -9', PC.dk, 7)}<ellipse cx="-10" cy="-5" rx="11" ry="5" fill="${PC.dk}"/><ellipse cx="12" cy="-5" rx="11" ry="5" fill="${PC.dk}"/>
<path d="M-12 -56L-26 -24L-14 -30L-6 -44Z" fill="${PC.dk}"/>
${hose('M20 -86Q-4 -104 -28 -118', PC.dk, 6)}${glove(-28, -121, 0)}
<ellipse cx="-30" cy="-128" rx="24" ry="4" fill="${PC.gy}"/><path d="M-47 -130Q-47 -152 -30 -152Q-13 -152 -13 -130Z" fill="${PC.gy}"/><circle cx="-30" cy="-155" r="3.5" fill="${PC.gy}"/><path d="M-40 -136q0 -9 7 -11" fill="none" stroke="#fff" stroke-width="3"/>
<g transform="rotate(38 0 -50)"><path d="M-14 -50Q-16 -80 -12 -100H12Q16 -80 14 -50Z" fill="${PC.dk}"/><path d="M-6 -100L0 -64L6 -100Z" fill="#fff"/><path d="M-6 -102l6 3l6 -3v6l-6 -3l-6 3z" fill="${PC.rd}" stroke-width="2"/>
<circle cx="0" cy="-116" r="14" fill="${PC.sk}"/><path d="M-14 -118Q-14 -132 0 -131Q14 -132 14 -118Q4 -126 -2 -122Q-8 -126 -14 -118Z" fill="${PC.dk}"/>
<path d="M-9 -114q3 3 6 0M3 -114q3 3 6 0" fill="none" stroke-width="2.5"/><path d="M-5 -106q5 -3 10 0" fill="none" stroke-width="2.5"/></g>
${hose('M28 -84Q42 -70 38 -56', PC.dk, 6)}<path d="M30 -78h16v24l-4 -3l-4 3l-4 -3l-4 3z" fill="#fff"/><path d="M30 -70h16" fill="none" stroke="${PC.cy}" stroke-width="2.5"/>${glove(38, -50, 180)}`; };

P.leaptoad = (K) => { const { PC, E, hose, glove } = K, T = '#5fae3a';
  const spring = (ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy), px = -dy / l * 8, py = dx / l * 8; let d = `M${ax} ${ay}`; for (let i = 1; i <= 7; i++) { const f = i / 8, s = i % 2 ? 1 : -1; d += `L${(ax + dx * f + px * s).toFixed(1)} ${(ay + dy * f + py * s).toFixed(1)}`; } return d + `L${bx} ${by}`; };
  const foot = (x, y) => `<path d="M${x} ${y}l-14 6l4 3l4 -2l1 6l5 -5l5 3z" fill="${T}" stroke-width="2.5"/>`;
  return `<path d="M-66 -4Q-60 -40 -40 -62" fill="none" stroke-width="2.5" stroke-dasharray="4 5"/>
${hose(spring(-12, -58, -34, -20), PC.gy, 3)}${hose(spring(0, -52, -12, -14), PC.gy, 3)}${foot(-34, -20)}${foot(-12, -14)}
<ellipse cx="4" cy="-72" rx="32" ry="22" fill="${T}" transform="rotate(-25 4 -72)"/><ellipse cx="12" cy="-62" rx="20" ry="11" fill="#e9f5a0" stroke="none" transform="rotate(-25 12 -62)"/>
<g fill="#3f7d22" stroke="none"><circle cx="-14" cy="-76" r="3.5"/><circle cx="-4" cy="-88" r="3"/><circle cx="-18" cy="-64" r="2.5"/></g>
${hose('M26 -66Q42 -72 50 -92', T, 6)}${glove(52, -97, 20)}
<circle cx="10" cy="-96" r="10" fill="${T}"/><circle cx="30" cy="-100" r="10" fill="${T}"/>${E(10, -97)}${E(30, -101)}
<path d="M12 -72Q30 -70 42 -88" fill="none" stroke-width="3"/>`; };

P.loveableloser = (K) => { const { PC, E, hose, glove, shoe } = K, S = '#8fb3ff'; return `
${hose('M-6 -36Q-2 -22 -10 -9', '#6b5a48', 5)}${hose('M6 -36Q2 -22 10 -9', '#6b5a48', 5)}${shoe(-14, -5, PC.br)}${shoe(14, -5, PC.br)}<path d="M16 -8q8 2 6 8" fill="none" stroke-width="1.6"/>
<path d="M-14 -84Q-26 -60 -22 -34H22Q26 -60 14 -84Z" fill="${S}"/><path d="M-22 -40h44" fill="none" stroke-width="2"/>
<path d="M8 -52c-8 -6 -14 -12 -10 -18c3 -4 8 -3 10 1c2 -4 7 -5 10 -1c4 6 -2 12 -10 18z" fill="${PC.rd}" stroke-width="2.5"/>
${hose('M-16 -80Q-30 -60 -28 -42', S, 6)}${glove(-28, -38, 180)}${hose('M16 -80Q30 -60 28 -42', S, 6)}${glove(28, -38, 180)}
<path d="M-16 -74l-3 18l4 -2l3 3l2 -18" fill="${PC.gy}" stroke-width="2"/><circle cx="-12" cy="-74" r="6.5" fill="${PC.gy}" stroke-width="2.5"/><circle cx="-12" cy="-74" r="2.5" fill="#fff" stroke="none"/>
<g transform="rotate(-10 0 -100)"><circle cx="0" cy="-100" r="18" fill="${PC.sk}"/><path d="M-4 -117q-2 -8 4 -10M2 -118q4 -6 8 -4" fill="none" stroke-width="2.5"/>
${E(-7, -100)}${E(7, -100)}${lid(-7, -101, PC.sk)}${lid(7, -101, PC.sk)}<path d="M-5 -88q5 3 10 0" fill="none" stroke-width="2.5"/>
<rect x="5" y="-115" width="15" height="6" rx="3" fill="${PC.tn}" stroke-width="2" transform="rotate(25 12 -112)"/></g>`; };

P.magician = (K) => { const { PC, E, hose, glove, starPts } = K; return `
<path d="M-16 -90Q-46 -60 -42 -12H42Q46 -60 16 -90Z" fill="${PC.rd}"/><path d="M-16 -90Q-46 -60 -42 -12M16 -90Q46 -60 42 -12" fill="none" stroke="${PC.dk}" stroke-width="6"/>
${legs(K, PC.dk, PC.dk, 6)}
<path d="M-15 -86Q-18 -60 -14 -32H14Q18 -60 15 -86Z" fill="${PC.dk}"/><path d="M-6 -86L0 -56L6 -86Z" fill="#fff"/><path d="M-6 -88l6 3l6 -3v6l-6 -3l-6 3z" fill="${PC.dk}" stroke="#fff" stroke-width="1.5"/>
<path d="M-16 -92L-30 -118L-8 -100ZM16 -92L30 -118L8 -100Z" fill="${PC.rd}"/>
${hose('M12 -84Q30 -96 36 -112', PC.dk, 6)}<path d="M38 -116L56 -142" fill="none" stroke-width="6"/><path d="M52 -136L56 -142" fill="none" stroke="#fff" stroke-width="3.5"/>${glove(38, -116, 20)}
<polygon points="${starPts(8, 3.5)}" transform="translate(62 -154)" fill="${PC.ye}" stroke-width="2"/>
${hose('M-12 -84Q-30 -76 -40 -68', PC.dk, 6)}<rect x="-54" y="-60" width="28" height="30" fill="${PC.dk}"/>
<path d="M-43 -66l-5 -20l6 2l2 16M-34 -66l4 -20l-6 1l-2 17" fill="#fff" stroke-width="2.5"/><circle cx="-39" cy="-66" r="9" fill="#fff"/><circle cx="-42" cy="-67" r="1.6" fill="#111" stroke="none"/><circle cx="-36" cy="-67" r="1.6" fill="#111" stroke="none"/><circle cx="-39" cy="-63" r="1.5" fill="${PC.pk}" stroke="none"/>
<ellipse cx="-40" cy="-60" rx="19" ry="5" fill="${PC.dk}"/><path d="M-40 -60h0" fill="none"/>${glove(-58, -62, -90)}
<circle cx="0" cy="-104" r="15" fill="${PC.sk}"/><path d="M-15 -106Q-15 -122 0 -121Q15 -122 15 -106Q4 -114 -15 -106Z" fill="${PC.dk}"/>
${E(-6, -104)}${E(6, -104)}<path d="M-1 -95q-6 4 -10 -2M1 -95q6 4 10 -2" fill="none" stroke-width="2.5"/><path d="M-5 -91q5 3 10 0" fill="none" stroke-width="2"/>`; };

P.mastermind = (K) => { const { PC, E, hose, glove } = K, M = '#1f7a4a'; return `
${hose('M-8 -16L-10 -9', PC.dk, 7)}${hose('M8 -16L10 -9', PC.dk, 7)}<ellipse cx="-12" cy="-5" rx="11" ry="5" fill="${PC.dk}"/><ellipse cx="12" cy="-5" rx="11" ry="5" fill="${PC.dk}"/>
<path d="M-20 -80Q-28 -50 -22 -14H22Q28 -50 20 -80Z" fill="${M}"/><path d="M-22 -82L-42 -130L-12 -94ZM22 -82L42 -130L12 -94Z" fill="${PC.pu}"/>
${hose('M-18 -76Q-30 -60 -12 -64', M, 7)}${hose('M18 -76Q30 -60 12 -64', M, 7)}${glove(-7, -68, 40)}${glove(7, -68, -40)}
<ellipse cx="0" cy="-114" rx="30" ry="31" fill="${PC.sk}"/><ellipse cx="-12" cy="-134" rx="8" ry="5" fill="#fff" stroke="none" opacity=".7" transform="rotate(-25 -12 -134)"/>
${E(-10, -108)}${E(10, -108)}${lid(-10, -109, PC.sk)}${lid(10, -109, PC.sk)}
<path d="M-19 -120L-4 -113M19 -120L4 -113" fill="none" stroke-width="3.5"/><circle cx="10" cy="-107" r="9" fill="none" stroke-width="3"/><path d="M19 -104Q26 -90 20 -82" fill="none" stroke-width="1.5"/>
<path d="M-9 -93Q2 -89 10 -96" fill="none" stroke-width="2.5"/>`; };

P.mouth = (K) => { const { PC, E, hose, glove, shoe } = K; return `
${hose('M-14 -46L-16 -9', PC.dk, 5)}${hose('M14 -46L16 -9', PC.dk, 5)}${shoe(-18, -5, '#fff')}${shoe(18, -5, '#fff')}
${hose('M-48 -76Q-62 -86 -62 -100', PC.dk, 4)}${glove(-62, -105, 0)}${hose('M48 -76Q62 -70 62 -58', PC.dk, 4)}${glove(62, -54, 180)}
<path d="M-50 -76C-38 -104 -14 -108 0 -98C14 -108 38 -104 50 -76C42 -40 -42 -40 -50 -76Z" fill="${PC.rd}"/>
<path d="M-38 -76C-24 -88 24 -88 38 -76C28 -54 -28 -54 -38 -76Z" fill="${PC.dk}"/>
<path d="M-32 -79C-14 -88 14 -88 32 -79L30 -72H-30Z" fill="#fff" stroke-width="2"/><path d="M-20 -84v12M-8 -86v14M4 -86v14M16 -85v13" fill="none" stroke-width="1.6"/>
<ellipse cx="0" cy="-62" rx="16" ry="7" fill="${PC.pk}" stroke-width="2"/><path d="M0 -66v6" fill="none" stroke-width="1.6"/>
<path d="M-24 -50q10 4 18 4" fill="none" stroke="#fff" stroke-width="3"/>
${E(-16, -96)}${E(16, -96)}`; };

P.partyanimal = (K) => { const { PC, E, hose, glove, starPts } = K, F = PC.cy; return `
<g stroke="none"><rect x="-58" y="-140" width="6" height="4" fill="${PC.pk}" transform="rotate(30 -55 -138)"/><rect x="-48" y="-160" width="6" height="4" fill="${PC.ye}"/><rect x="40" y="-150" width="6" height="4" fill="${PC.lg}" transform="rotate(-25 43 -148)"/>
<rect x="56" y="-126" width="6" height="4" fill="${PC.pu}"/><rect x="-62" y="-104" width="6" height="4" fill="${PC.or}"/><rect x="24" y="-168" width="6" height="4" fill="${PC.rd}" transform="rotate(40 27 -166)"/><circle cx="-30" cy="-168" r="3" fill="${PC.bl}"/><circle cx="58" cy="-100" r="3" fill="${PC.pk}"/></g>
${legs(K, F, PC.pk, 6, 9, -26)}
${hose('M-20 -56Q-36 -70 -38 -88', F, 6)}${glove(-38, -93, 0)}${hose('M20 -52Q36 -46 40 -60', F, 6)}${glove(41, -65, 0)}
<polygon points="${starPts(30, 25, 16)}" transform="translate(0 -44)" fill="${F}"/><ellipse cx="0" cy="-40" rx="15" ry="17" fill="#c9f6ff" stroke="none"/>
<circle cx="-19" cy="-108" r="8" fill="${F}"/><circle cx="19" cy="-108" r="8" fill="${F}"/><polygon points="${starPts(25, 21, 14)}" transform="translate(0 -90)" fill="${F}"/>
<path d="M-8 -110L6 -152L18 -108Z" fill="${PC.pk}"/><path d="M-4 -120L13 -124M1 -134L11 -136" fill="none" stroke="${PC.ye}" stroke-width="3"/><circle cx="6" cy="-153" r="4.5" fill="${PC.ye}"/>
${E(-8, -94)}${E(8, -94)}<ellipse cx="0" cy="-82" rx="5" ry="3.5" fill="#111"/>
${hose('M4 -76H34Q46 -76 46 -86Q46 -94 38 -92', PC.ye, 5)}<path d="M4 -76H34Q46 -76 46 -86Q46 -94 38 -92" fill="none" stroke="${PC.rd}" stroke-width="5" stroke-dasharray="4 5"/>`; };
})(typeof window !== 'undefined' ? window : globalThis);

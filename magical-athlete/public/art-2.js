// Racer art, part 2: original rubber-hose drawings in the kit's hand. Origin (0,0) is the ground between the feet.
(function (root) {
  const P = (root.MA_ART_PARTS = root.MA_ART_PARTS || {});
  const heart = (x, y, s, c) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 5C-8 -1 -7 -8 -3.5 -8C-1.5 -8 0 -6.5 0 -5C0 -6.5 1.5 -8 3.5 -8C7 -8 8 -1 0 5Z" fill="${c}" stroke-width="${(2.5 / s).toFixed(2)}"/>`;
  const fur = (cx, cy, rx, ry, n, d) => 'M' + Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI * i / n, k = i % 2 ? 1 : 1 + d; return `${(cx + rx * k * Math.cos(a)).toFixed(1)} ${(cy + ry * k * Math.sin(a)).toFixed(1)}`; }).join('L') + 'Z';
  const word = (x, y, s, c, t) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${s}" font-weight="900" font-family="system-ui,sans-serif" fill="${c}" stroke="none">${t}</text>`;

  P.rocketscientist = ({ PC, E, hose, glove, shoe }) => `<g transform="rotate(25 -30 -100)"><path d="M-37 -62Q-42 -36 -30 -22Q-18 -36 -23 -62Z" fill="${PC.or}"/><path d="M-33 -60Q-34 -44 -30 -34Q-26 -44 -27 -60Z" fill="${PC.ye}" stroke="none"/>
  <path d="M-38 -86L-52 -60L-38 -66ZM-22 -86L-8 -60L-22 -66Z" fill="${PC.ye}"/><path d="M-40 -132Q-30 -164 -20 -132Z" fill="#fff"/>
  <rect x="-40" y="-134" width="20" height="72" rx="7" fill="${PC.rd}"/><circle cx="-30" cy="-112" r="5" fill="${PC.cy}" stroke-width="2.5"/></g>
  ${hose('M-8 -42Q-10 -24 -16 -10', PC.nv, 6)}${hose('M8 -42Q12 -26 18 -10', PC.nv, 6)}${shoe(-19, -6, PC.dk)}${shoe(21, -6, PC.dk)}
  <path d="M-19 -94Q-26 -64 -25 -38H25Q26 -64 19 -94Q0 -100 -19 -94Z" fill="#fff"/><path d="M-9 -95L0 -76L9 -95Z" fill="${PC.cy}"/>
  <path d="M-13 -95Q-15 -70 -13 -48M13 -95Q15 -70 13 -48" fill="none" stroke-width="5"/>
  ${hose('M-18 -86Q-34 -76 -36 -60', '#fff', 7)}${glove(-37, -55, 180)}${hose('M18 -86Q34 -88 40 -104', '#fff', 7)}${glove(42, -109, 15)}
  <path d="M-21 -114l-9 -5l9 -4l-4 -11l11 5l3 -12l8 8l7 -9l3 11l11 -5l-3 11l10 3l-9 6Z" fill="#fff"/>
  <circle cx="0" cy="-110" r="18" fill="${PC.sk}"/><path d="M-18 -114H18" stroke-width="5"/>
  <circle cx="-8" cy="-114" r="8.5" fill="${PC.cy}" stroke-width="3.5"/><circle cx="8" cy="-114" r="8.5" fill="${PC.cy}" stroke-width="3.5"/>${E(-8, -114)}${E(8, -114)}
  <path d="M-6 -99Q0 -94 6 -99" fill="none" stroke-width="2.5"/>`;

  P.romantic = ({ PC, hose, glove, shoe }) => `${hose('M-7 -50Q-12 -30 -16 -10', PC.rd, 6)}${hose('M7 -50Q12 -30 16 -10', PC.rd, 6)}${shoe(-19, -6, PC.rd)}${shoe(19, -6, PC.rd)}
  ${hose('M-34 -82Q-50 -78 -52 -96', PC.rd, 5)}${hose('M34 -82Q48 -80 50 -92', PC.rd, 5)}
  <path d="M0 -42C-14 -54 -40 -70 -40 -92C-40 -108 -28 -116 -18 -116C-8 -116 -2 -110 0 -102C2 -110 8 -116 18 -116C28 -116 40 -108 40 -92C40 -70 14 -54 0 -42Z" fill="${PC.pk}"/>
  <path d="M-29 -104Q-31 -96 -27 -90" fill="none" stroke="#fff" stroke-width="3.5"/>
  ${heart(-13, -86, 1.3, PC.rd)}${heart(13, -86, 1.3, PC.rd)}<circle cx="-16" cy="-91" r="1.8" fill="#fff" stroke="none"/><circle cx="10" cy="-91" r="1.8" fill="#fff" stroke="none"/>
  <circle cx="-25" cy="-74" r="4.5" fill="#ff9cc8" stroke="none"/><circle cx="25" cy="-74" r="4.5" fill="#ff9cc8" stroke="none"/><path d="M-9 -72Q0 -63 9 -72" fill="none" stroke-width="3"/>
  ${glove(-53, -101, -10)}${hose('M53 -98Q58 -110 56 -122', PC.gn, 3)}<path d="M57 -110q8 -6 10 2q-6 4 -10 -2Z" fill="${PC.lg}" stroke-width="2"/>
  <circle cx="56" cy="-127" r="9" fill="${PC.rd}"/><path d="M56 -127m-4 0a4 4 0 1 1 4 4M52 -133q4 -3 8 1" fill="none" stroke-width="2"/>${glove(52, -96, 20)}
  ${heart(-44, -132, .8, PC.rd)}${heart(-26, -150, .55, PC.pk)}`;

  P.scoocher = ({ PC, E, hose, glove, shoe }) => `<path d="M-70 -76h16M-76 -62h22M-68 -48h14" fill="none" stroke-width="3"/>
  <circle cx="-56" cy="-13" r="4" fill="#ddd" stroke-width="2"/><circle cx="-63" cy="-20" r="3" fill="#ddd" stroke-width="2"/>
  <path d="M0 -18L-22 -12M0 -18L22 -12M0 -18V-12" stroke-width="5"/><rect x="-3.5" y="-46" width="7" height="28" fill="${PC.gy}"/>
  <circle cx="-23" cy="-7" r="5.5" fill="${PC.dk}"/><circle cx="23" cy="-7" r="5.5" fill="${PC.dk}"/><circle cx="0" cy="-7" r="5.5" fill="${PC.dk}"/>
  <ellipse cx="0" cy="-46" rx="27" ry="7" fill="${PC.ye}"/>
  ${hose('M-10 -52Q-32 -44 -40 -12', PC.nv, 6)}${shoe(-44, -7, PC.rd)}${hose('M8 -52Q34 -52 40 -12', PC.nv, 6)}${shoe(44, -7, PC.rd)}
  <ellipse cx="-1" cy="-74" rx="22" ry="25" fill="${PC.or}"/>
  ${hose('M-18 -62Q-28 -56 -26 -50', PC.or, 5)}${glove(-26, -47, 180)}${hose('M18 -82Q30 -92 32 -104', PC.or, 5)}${glove(33, -109, 10)}
  ${E(-8, -82)}${E(7, -82)}<path d="M-9 -68Q0 -58 9 -68Z" fill="#111"/><path d="M-4 -98q4 -10 12 -8" fill="none" stroke-width="3"/>`;

  P.sisyphus = ({ PC, E, hose, glove, shoe }) => {
    const leaf = (x, y, a) => `<ellipse cx="${x}" cy="${y}" rx="5.5" ry="2.8" transform="rotate(${a} ${x} ${y})" fill="${PC.lg}" stroke-width="2"/>`;
    return `<circle cx="34" cy="-38" r="35" fill="${PC.gy}"/><path d="M18 -54l9 5l-2 9M50 -22l7 -7M42 -62q7 2 9 9" fill="none" stroke-width="2.5"/>
  <g fill="#8d909c" stroke="none"><circle cx="54" cy="-46" r="3.5"/><circle cx="28" cy="-18" r="4.5"/><circle cx="36" cy="-40" r="2.5"/></g>
  <path d="M-66 -10h-4M-66 -18l-4 -3" fill="none" stroke-width="2.5"/>
  ${hose('M-36 -48L-56 -12', PC.sk, 9)}${shoe(-58, -7, PC.br, 10, 5)}${hose('M-30 -48Q-6 -40 -10 -12', PC.sk, 9)}${shoe(-7, -7, PC.br, 10, 5)}
  ${hose('M-8 -70Q-2 -54 0 -50', PC.sk, 8)}${glove(2, -50, 95)}
  <g transform="rotate(25 -34 -46)"><path d="M-52 -90Q-54 -64 -47 -44H-21Q-14 -64 -16 -90Q-34 -97 -52 -90Z" fill="${PC.sk}"/>
  <path d="M-52 -90L-17 -58L-21 -44H-47Q-54 -64 -52 -90Z" fill="#fff"/><path d="M-50 -46H-18L-14 -30H-54Z" fill="#fff"/><path d="M-50 -82L-22 -58" fill="none" stroke="${PC.ye}" stroke-width="3"/>
  <path d="M-30 -82q4 4 9 2" fill="none" stroke-width="2"/>
  <circle cx="-34" cy="-109" r="17" fill="${PC.sk}"/>
  ${leaf(-50, -114, 290)}${leaf(-45, -121, 320)}${leaf(-37, -125, 350)}${leaf(-28, -124, 20)}${leaf(-21, -119, 50)}
  ${E(-36, -110)}${E(-25, -110)}<path d="M-42 -119l6 2M-30 -117l6 -2" fill="none" stroke-width="2.5"/>
  <rect x="-37" y="-101" width="13" height="5.5" rx="1.5" fill="#fff" stroke-width="2"/><path d="M-30.5 -101v5.5" stroke-width="1.5"/></g>
  ${hose('M-4 -78Q6 -80 12 -70', PC.sk, 8)}${glove(13, -66, 80)}
  <path d="M-26 -108q-3 5 0 7q3 -2 0 -7ZM-30 -94q-3 5 0 7q3 -2 0 -7Z" fill="${PC.cy}" stroke-width="2"/>`;
  };

  P.skipper = ({ PC, E, hose, glove, shoe }) => {
    const shirt = 'M-22 -90Q-26 -62 -22 -40H22Q26 -62 22 -90Q0 -96 -22 -90Z';
    const spokes = [0, 45, 90, 135].map((a) => { const c = 19 * Math.cos(a * Math.PI / 180), s = 19 * Math.sin(a * Math.PI / 180); return `M${(44 - c).toFixed(1)} ${(-58 - s).toFixed(1)}L${(44 + c).toFixed(1)} ${(-58 + s).toFixed(1)}`; }).join('');
    return `${hose('M-9 -42V-10', PC.nv, 7)}${hose('M9 -42V-10', PC.nv, 7)}${shoe(-12, -6, PC.dk)}${shoe(12, -6, PC.dk)}
  ${hose(spokes, PC.br, 3)}<circle cx="44" cy="-58" r="13" fill="none" stroke-width="8"/><circle cx="44" cy="-58" r="13" fill="none" stroke="${PC.br}" stroke-width="4"/><circle cx="44" cy="-58" r="4" fill="${PC.ye}" stroke-width="2"/>
  <path d="${shirt}" fill="#fff"/><path d="M-23 -80H23M-24 -68H24M-23 -56H23" stroke="${PC.nv}" stroke-width="5" stroke-linecap="butt"/><path d="${shirt}" fill="none"/>
  ${hose('M20 -84Q34 -80 36 -68', PC.nv, 6)}${glove(37, -64, 150)}${hose('M-20 -84Q-38 -96 -26 -118', PC.nv, 6)}${glove(-23, -122, 60)}
  <circle cx="0" cy="-106" r="18" fill="${PC.sk}"/><path d="M-18 -108Q-20 -86 0 -84Q20 -86 18 -108Q10 -98 0 -100Q-10 -98 -18 -108Z" fill="#fff"/><path d="M-4 -93q4 2 8 0" fill="none" stroke-width="2"/>
  <path d="M5 -94L18 -91" stroke-width="3.5"/><path d="M16 -98h9v7q-4.5 4 -9 0Z" fill="${PC.br}"/><circle cx="27" cy="-106" r="3" fill="#fff" stroke-width="2"/><circle cx="32" cy="-114" r="4" fill="#fff" stroke-width="2"/>
  ${E(-7, -110)}${E(7, -110)}
  <path d="M-20 -128Q-24 -146 -8 -150H8Q24 -146 20 -128Z" fill="#fff"/><path d="M-20 -128H20V-134H-20Z" fill="${PC.dk}"/>
  <path d="M-21 -128Q0 -122 21 -128L25 -122Q0 -116 -25 -122Z" fill="${PC.dk}"/><circle cx="0" cy="-138" r="5.5" fill="${PC.ye}" stroke-width="2.5"/>
  <path d="M0 -141v6M-2.5 -140h5M-3 -136q3 3 6 0" fill="none" stroke-width="1.4"/>`;
  };

  P.stickler = ({ PC, E, hose, glove, shoe }) => {
    const OL = '#7d8b2a';
    return `${hose('M-7 -42V-10', PC.dk, 5)}${hose('M7 -42V-10', PC.dk, 5)}${shoe(-11, -6, PC.dk, 10, 5)}${shoe(11, -6, PC.dk, 10, 5)}
  <path d="M-18 -92Q-22 -64 -20 -40H20Q22 -64 18 -92Q0 -98 -18 -92Z" fill="${OL}"/><path d="M-8 -95L0 -72L8 -95Z" fill="#fff"/><path d="M0 -90l-3 4l3 14l3 -14Z" fill="${PC.rd}" stroke-width="2"/>
  <g transform="rotate(-12 13 -76)"><rect x="9" y="-96" width="7" height="26" fill="${PC.ye}" stroke-width="2"/><path d="M9 -92h3M9 -88h2M9 -84h3M9 -80h2" stroke-width="1.4"/></g><path d="M5 -72h15" stroke-width="2.5"/>
  <g transform="rotate(-8 -36 -68)"><rect x="-48" y="-88" width="18" height="38" rx="2" fill="${PC.rd}"/><rect x="-30" y="-86" width="6" height="34" fill="#fff" stroke-width="2"/>${word(-39, -66, 7, '#fff', 'RULES').replace('<text', '<text transform="rotate(-90 -39 -69)"')}</g>
  ${hose('M-17 -88Q-32 -76 -28 -58', OL, 6)}${glove(-27, -54, 170)}${hose('M17 -88Q32 -96 32 -112', OL, 6)}
  <g transform="translate(33 -117) rotate(-12)"><rect x="-2.6" y="-17" width="5.2" height="14" rx="2.6" fill="#fff"/><circle r="7" fill="#fff"/><path d="M-4 0h7M-4 3h7" stroke-width="1.4"/></g>
  <path d="M22 -138q-3 5 -1 10M46 -138q3 5 1 10" fill="none" stroke-width="2.5"/>
  <circle cx="0" cy="-141" r="7" fill="${PC.gy}"/><ellipse cx="0" cy="-116" rx="16" ry="22" fill="${PC.sk}"/>
  <path d="M-16 -118Q-16 -139 0 -139Q16 -139 16 -118Q8 -130 0 -129Q-8 -130 -16 -118Z" fill="${PC.gy}"/>
  ${E(-6, -114)}${E(6, -114)}<path d="M-13 -124L-2 -120M13 -124L2 -120" stroke-width="3.5"/>
  <path d="M-11 -104h8a4 3.5 0 0 1 -8 0ZM3 -104h8a4 3.5 0 0 1 -8 0Z" fill="#dff4ff" stroke-width="2"/><path d="M-3 -104h6" stroke-width="2"/>
  <path d="M-6 -97q6 -3 12 0" fill="none" stroke-width="2.5"/>`;
  };

  P.suckerfish = ({ PC, E, hose, shoe }) => `${hose('M-8 -38L-12 -10', PC.tl, 5)}${hose('M12 -38L14 -10', PC.tl, 5)}${shoe(-15, -6, PC.or, 10, 5.5)}${shoe(17, -6, PC.or, 10, 5.5)}
  <path d="M-34 -60L-64 -84Q-54 -60 -64 -36Z" fill="${PC.cy}"/><path d="M-26 -78Q-22 -98 -6 -86Z" fill="${PC.tl}"/>
  <path d="M-38 -60Q-30 -86 4 -86Q38 -86 46 -60Q38 -34 4 -34Q-30 -34 -38 -60Z" fill="${PC.cy}"/>
  <path d="M-30 -50Q4 -32 40 -52Q30 -37 4 -37Q-20 -37 -30 -50Z" fill="#fff" stroke="none"/><path d="M6 -74q-5 12 0 24" fill="none" stroke-width="2.5"/>
  <path d="M-20 -82Q-10 -88 -4 -94Q-2 -112 8 -112Q18 -112 20 -94Q26 -88 36 -82Q8 -90 -20 -82Z" fill="#d1122e"/>
  <path d="M-18 -83Q8 -90 34 -83" fill="none" stroke="#ff6f86" stroke-width="2.5"/><path d="M2 -98q1 -8 7 -10" fill="none" stroke="#ff9aaa" stroke-width="3"/>
  <path d="M-26 -94l-6 -3M42 -94l6 -3M-25 -86h-7M41 -86h7" fill="none" stroke-width="2.5"/>
  <path d="M-6 -56q-16 2 -20 14q14 2 20 -8Z" fill="${PC.tl}"/>
  ${E(18, -68)}${E(30, -68)}
  <path d="M40 -66q9 -7 15 0q-3 9 0 18q-6 7 -15 0q3 -9 0 -18Z" fill="${PC.pk}"/><ellipse cx="48" cy="-57" rx="3" ry="4" fill="#5c0014" stroke-width="2"/>
  <circle cx="60" cy="-80" r="4" fill="#fff" stroke-width="2"/><circle cx="64" cy="-92" r="2.5" fill="#fff" stroke-width="2"/>`;

  P.thirdwheel = ({ PC, E, hose, glove, shoe }) => {
    const sp = Array.from({ length: 8 }, (_, i) => { const a = Math.PI * i / 4; return `M0 -64L${(27 * Math.cos(a)).toFixed(1)} ${(-64 + 27 * Math.sin(a)).toFixed(1)}`; }).join('');
    return `${hose('M-12 -30L-16 -10', PC.bl, 6)}${hose('M12 -30L16 -10', PC.bl, 6)}${shoe(-19, -6, PC.rd)}${shoe(19, -6, PC.rd)}
  ${hose('M-38 -70Q-56 -84 -34 -100', PC.bl, 5)}${glove(-30, -100, 50)}${hose('M38 -60Q52 -62 54 -76', PC.bl, 5)}${glove(55, -81, 10)}
  <circle cx="0" cy="-64" r="40" fill="${PC.dk}"/><circle cx="0" cy="-64" r="32" fill="${PC.ye}"/><circle cx="0" cy="-64" r="27" fill="${PC.cr}" stroke-width="2"/>
  <path d="${sp}" stroke="${PC.gy}" stroke-width="2"/><circle cx="0" cy="-64" r="10" fill="${PC.or}"/>${word(0, -59, 15, '#111', '3')}
  ${E(-11, -83)}${E(11, -83)}<path d="M-11 -46q2.75 -3 5.5 0q2.75 3 5.5 0q2.75 -3 5.5 0q2.75 3 5.5 0" fill="none" stroke-width="2.5"/>
  <path d="M30 -108q-4 6 0 9q4 -3 0 -9Z" fill="${PC.cy}" stroke-width="2"/>`;
  };

  P.twin = ({ PC, E, hose, glove, shoe }) => {
    const one = `${hose('M13 -40L11 -10', PC.tl, 5)}${hose('M23 -40L26 -10', PC.tl, 5)}${shoe(9, -6, PC.dk, 8, 5)}${shoe(29, -6, PC.dk, 8, 5)}
  ${hose('M28 -72Q42 -78 42 -94', PC.sk, 5)}${glove(43, -99, 10)}${hose('M8 -70Q2 -64 3 -58', PC.sk, 5)}${glove(0, -55, 180)}
  <path d="M6 -78Q4 -52 6 -38H30Q32 -52 30 -78Q18 -84 6 -78Z" fill="${PC.tl}"/><path d="M7 -66H29M6 -54H30" stroke="${PC.ye}" stroke-width="4" stroke-linecap="butt"/>
  <circle cx="18" cy="-96" r="15" fill="${PC.sk}"/><path d="M3 -98Q2 -114 18 -113Q34 -114 33 -98Q28 -106 16 -104Q8 -108 3 -98Z" fill="${PC.or}"/>
  ${E(13, -94)}${E(23, -94)}<path d="M13 -85q5 4 10 0" fill="none" stroke-width="2.5"/>`;
    return `<g transform="scale(-1 1)">${one}</g>${one}`;
  };

  P.bitemark = ({ PC, E, hose, glove, shoe }) => {
    const c = [126, 162, 198, 234, 270].map((a) => `A4.8 4.8 0 0 1 ${(22 + 14 * Math.cos(a * Math.PI / 180)).toFixed(1)} ${(-64 + 14 * Math.sin(a * Math.PI / 180)).toFixed(1)}`).join('');
    return `${hose('M-9 -42L-12 -10', PC.gn, 7)}${hose('M9 -42L12 -10', PC.gn, 7)}<path d="M-9 -40L-12 -12M9 -40L12 -12" stroke="#fff" stroke-width="2"/>${shoe(-15, -6, '#fff')}${shoe(15, -6, '#fff')}
  ${hose('M-19 -88Q-36 -78 -36 -60', PC.gn, 6)}${glove(-36, -55, 180)}${hose('M19 -88Q34 -98 36 -112', PC.gn, 6)}${glove(37, -117, 10)}
  <path d="M-20 -94Q-24 -66 -21 -40H21L22 -50${c}L20 -94Q0 -100 -20 -94Z" fill="${PC.gn}"/><path d="M0 -97V-42" stroke="#fff" stroke-width="2"/>
  <path d="M31 -72l6 -3M32 -64h7M31 -56l6 3" fill="none" stroke-width="2.5"/>
  <rect x="-17" y="-86" width="15" height="11" rx="2" fill="#fff" stroke-width="2"/><rect x="-16" y="-85" width="13" height="3.5" fill="${PC.rd}" stroke="none"/><path d="M-14 -78h9" stroke-width="1.5"/>
  <circle cx="0" cy="-114" r="18" fill="${PC.sk}"/><path d="M-18 -116Q-18 -133 0 -133Q18 -133 18 -116Q10 -124 0 -123Q-10 -124 -18 -116Z" fill="${PC.br}"/>
  ${E(-6, -114)}${E(7, -114)}<ellipse cx="2" cy="-102" rx="3.5" ry="4" fill="#111"/>
  <g transform="rotate(-30 -12 -104)"><rect x="-19" y="-107" width="14" height="6" rx="3" fill="${PC.tn}" stroke-width="2"/><path d="M-13.5 -104h3" stroke-width="1.5"/></g>`;
  };

  P.weremouth = ({ PC, hose }) => {
    const F = '#8a5226';
    const claw = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-6 4l-2 9l4 -5ZM0 6l0 10l3 -9ZM6 4l3 9l0 -8Z" fill="#fff" stroke-width="2"/><circle r="8" fill="${F}"/></g>`;
    return `${hose('M-14 -36L-18 -12', F, 9)}${hose('M14 -36L18 -12', F, 9)}<ellipse cx="-21" cy="-7" rx="12" ry="6" fill="${F}"/><ellipse cx="21" cy="-7" rx="12" ry="6" fill="${F}"/>
  <path d="M-33 -4l-3 4l5 -1M33 -4l3 4l-5 -1" fill="#fff" stroke-width="1.5"/>
  ${hose('M-40 -76Q-60 -70 -60 -50', F, 9)}${claw(-60, -46)}${hose('M40 -76Q60 -70 60 -50', F, 9)}${claw(60, -46)}
  <path d="M-34 -104L-38 -150L-12 -118Z" fill="${F}"/><path d="M-31 -112L-34 -138L-19 -119Z" fill="${PC.pk}" stroke="none"/>
  <path d="M34 -104L38 -150L12 -118Z" fill="${F}"/><path d="M31 -112L34 -138L19 -119Z" fill="${PC.pk}" stroke="none"/>
  <path d="${fur(0, -78, 44, 42, 18, 0.14)}" fill="${F}"/>
  <path d="M-30 -40Q0 -30 30 -40L28 -26l-6 5l-4 -5l-5 5l-4 -5l-5 5l-4 -5l-5 5l-4 -5l-5 5l-4 -5l-5 5Z" fill="${PC.gn}"/>
  <path d="M-34 -84Q0 -74 34 -84Q32 -40 0 -38Q-32 -40 -34 -84Z" fill="#5c0014"/><path d="M-16 -46Q0 -60 16 -46Q0 -38 -16 -46Z" fill="${PC.pk}" stroke-width="2"/>
  <path d="M-27 -82L-22 -62L-17 -81ZM-12 -80L-9 -71L-6 -79.5ZM6 -79.5L9 -71L12 -80ZM17 -81L22 -62L27 -82ZM-25 -46L-20 -60L-15 -43ZM15 -43L20 -60L25 -46Z" fill="#fff" stroke-width="2"/>
  <ellipse cx="-13" cy="-100" rx="7" ry="5.5" fill="${PC.ye}"/><ellipse cx="13" cy="-100" rx="7" ry="5.5" fill="${PC.ye}"/><path d="M-13 -104v8M13 -104v8" stroke-width="2.5"/>
  <path d="M-24 -112L-5 -104M24 -112L5 -104" stroke-width="4"/>`;
  };

  P.blunderdog = ({ PC, E, hose, glove, shoe, starPts }) => `<path d="M-22 -86Q-50 -80 -56 -54Q-44 -60 -38 -50Q-32 -68 -18 -76Z" fill="${PC.rd}"/>
  ${hose('M-8 -42Q-12 -24 -8 -10', PC.bl, 6)}${shoe(-6, -6, PC.rd)}<path d="M-3 -11q9 -3 12 6M-5 -11q-8 4 -4 10" fill="none" stroke-width="2"/>
  ${hose('M8 -42Q26 -40 34 -28', PC.bl, 6)}${shoe(38, -24, PC.rd)}<path d="M40 -29q9 -6 13 3M37 -29q2 -9 -5 -11" fill="none" stroke-width="2"/>
  ${hose('M-19 -84Q-36 -96 -40 -112', PC.bl, 5)}${glove(-41, -117, -10)}${hose('M19 -82Q38 -80 46 -92', PC.bl, 5)}${glove(48, -96, 40)}
  <path d="M-20 -88Q-24 -62 -20 -40H20Q24 -62 20 -88Q0 -94 -20 -88Z" fill="${PC.bl}"/>
  <circle cx="-4" cy="-62" r="9" fill="${PC.ye}"/><g fill="#fff" stroke-width="1.5"><circle cx="-9" cy="-64" r="2.4"/><circle cx="-9" cy="-60" r="2.4"/><circle cx="1" cy="-64" r="2.4"/><circle cx="1" cy="-60" r="2.4"/></g><rect x="-9" y="-63.5" width="10" height="3" fill="#fff" stroke="none"/>
  <path d="M-22 -86Q8 -80 22 -58L20 -48Q-2 -68 -23 -74Z" fill="${PC.rd}"/><circle cx="-17" cy="-86" r="5" fill="${PC.rd}"/>
  <ellipse cx="0" cy="-110" rx="20" ry="18" fill="${PC.tn}"/>${E(9, -122)}
  <g transform="rotate(16 0 -116)"><path d="M-21 -121H21V-111H-21Z" fill="${PC.dk}"/><ellipse cx="-8" cy="-116" rx="5.5" ry="4.5" fill="#fff" stroke="none"/></g><circle cx="-7" cy="-117" r="2.3" fill="#111" stroke="none"/>
  <ellipse cx="2" cy="-100" rx="11" ry="8" fill="${PC.cr}"/><ellipse cx="3" cy="-105" rx="5" ry="3.5" fill="#111"/><path d="M5 -96q2 10 7 8q3 -3 -1 -9Z" fill="${PC.pk}" stroke-width="2"/>
  <path d="M-14 -124Q-34 -124 -30 -96Q-20 -100 -15 -112Z" fill="${PC.br}"/><path d="M14 -124Q34 -124 30 -96Q20 -100 15 -112Z" fill="${PC.br}"/>
  <polygon points="${starPts(6, 2.6)}" transform="translate(-24 -138)" fill="${PC.ye}" stroke-width="2"/><polygon points="${starPts(5, 2.2)}" transform="translate(24 -140)" fill="${PC.ye}" stroke-width="2"/>`;

  P.cheatah = ({ PC, hose, glove, shoe }) => {
    const G = '#ffb52e';
    const dots = (pts) => `<g fill="#111" stroke="none">${pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2"/>`).join('')}</g>`;
    return `${hose('M-16 -48Q-50 -42 -52 -72Q-54 -92 -40 -98', G, 7)}<circle cx="-40" cy="-98" r="4.5" fill="#111"/>${dots([[-32, -46], [-46, -54], [-52, -68], [-50, -82]])}
  ${hose('M-8 -42Q-10 -24 -14 -10', G, 7)}${hose('M8 -42Q12 -24 16 -10', G, 7)}${dots([[-10, -30], [-12, -20], [11, -32], [14, -20]])}${shoe(-17, -6, '#fff')}${shoe(19, -6, '#fff')}
  <path d="M-20 -90Q-24 -62 -20 -40H20Q24 -62 20 -90Q0 -96 -20 -90Z" fill="${PC.pu}"/><path d="M-8 -92L0 -46L8 -92Z" fill="${PC.cr}"/>
  <g transform="rotate(-8 42 -78)"><rect x="36" y="-90" width="14" height="19" rx="2" fill="#fff" stroke-width="2.5"/>${word(43, -76, 11, PC.rd, 'A')}</g>
  ${hose('M19 -86Q28 -64 44 -68', PC.pu, 7)}${glove(51, -69, 90)}${hose('M-19 -86Q-34 -96 -28 -112', PC.pu, 7)}${glove(-25, -116, 40)}
  <circle cx="-15" cy="-126" r="6" fill="${G}"/><circle cx="15" cy="-126" r="6" fill="${G}"/><circle cx="-15" cy="-126" r="2.5" fill="#111" stroke="none"/><circle cx="15" cy="-126" r="2.5" fill="#111" stroke="none"/>
  <ellipse cx="0" cy="-110" rx="21" ry="18" fill="${G}"/>${dots([[-6, -124], [4, -125], [-15, -100], [16, -101], [-17, -112]])}
  <ellipse cx="0" cy="-99" rx="10" ry="7" fill="${PC.cr}"/><path d="M-3 -104h6l-3 3Z" fill="#111"/>
  <path d="M-13 -106Q-13 -98 -8 -95M13 -106Q13 -98 8 -95" fill="none" stroke-width="2.5"/>
  <path d="M-19 -117H19L17 -109Q10 -104 3 -110H-3Q-10 -104 -17 -109Z" fill="#111"/><path d="M-14 -114h4M5 -114h4" stroke="#fff" stroke-width="2"/>
  <path d="M8 -124q6 -3 10 0" fill="none" stroke-width="2.5"/><path d="M-7 -96Q2 -90 10 -98" fill="none" stroke-width="2.5"/><path d="M4 -94l1 3l2 -3.5" fill="#fff" stroke-width="1.5"/>`;
  };

  P.critic = ({ PC, hose, glove, shoe }) => {
    const D = '#33333d';
    return `${hose('M-7 -42V-10', D, 5)}${hose('M7 -42V-10', D, 5)}${shoe(-11, -6, PC.dk, 10, 5)}${shoe(11, -6, PC.dk, 10, 5)}
  <g transform="rotate(-10 -40 -72)"><rect x="-52" y="-88" width="22" height="28" rx="2" fill="#fff"/><path d="M-48 -80h14M-48 -74h14M-48 -68h9" stroke-width="1.5"/><path d="M-52 -88h22" stroke="${PC.rd}" stroke-width="4" stroke-linecap="butt"/></g>
  <path d="M-20 -90Q-24 -62 -20 -40H20Q24 -62 20 -90Q0 -96 -20 -90Z" fill="${D}"/><rect x="-11" y="-98" width="22" height="10" rx="4" fill="${D}"/>
  ${hose('M-19 -84Q-34 -80 -36 -70', D, 6)}${glove(-38, -68, 220)}${hose('M19 -84Q38 -82 42 -68', D, 6)}
  <g transform="translate(43 -62)"><rect x="-3.2" y="2" width="6.4" height="14" rx="3.2" fill="#fff"/><circle r="8" fill="#fff"/><path d="M-6 -3h9M-6 1h9" stroke-width="1.5" fill="none"/></g>
  <g transform="rotate(-30 -20 -112)"><path d="M-32 -115l-5 2.5l5 2.5Z" fill="${PC.tn}" stroke-width="2"/><rect x="-32" y="-115" width="22" height="5" fill="${PC.ye}" stroke-width="2"/></g>
  <circle cx="0" cy="-112" r="18" fill="${PC.sk}"/>
  <path d="M-13 -114h10a5 5 0 0 1 -10 0Z" fill="#fff" stroke-width="2.5"/><circle cx="-8" cy="-111.5" r="2.2" fill="#111" stroke="none"/>
  <path d="M3 -114h10a5 5 0 0 1 -10 0Z" fill="#fff" stroke-width="2.5"/><circle cx="8" cy="-111.5" r="2.2" fill="#111" stroke="none"/>
  <path d="M-14 -121q5 -3 10 0M3 -125q5 -4 10 0" fill="none" stroke-width="2.5"/>
  <circle cx="8" cy="-113" r="8" fill="none" stroke-width="6"/><circle cx="8" cy="-113" r="8" fill="none" stroke="${PC.ye}" stroke-width="2.5"/><path d="M15 -109Q22 -96 16 -86" fill="none" stroke-width="1.5"/>
  <path d="M-8 -101q4 -3 8 0q4 -3 8 0M-8 -101q-4 0 -5 -3M8 -101q4 0 5 -3" fill="none" stroke-width="2.5"/><path d="M-3 -96h6" stroke-width="2.5"/>
  <path d="M-22 -122Q-26 -136 -4 -138Q22 -138 20 -126Q0 -118 -22 -122Z" fill="${PC.rd}"/><path d="M-4 -138v-5" stroke-width="3.5"/>`;
  };

  P.diva = ({ PC, hose, glove, starPts }) => {
    const hair = [[-24, -106, 12], [24, -106, 12], [-28, -126, 13], [28, -126, 13], [-16, -144, 13], [16, -144, 13], [0, -150, 12], [0, -124, 24]];
    const boa = Array.from({ length: 15 }, (_, i) => { const t = -0.1 + 1.2 * i / 14, x = -26 + 52 * t, y = -60 - 34 * Math.sin(Math.PI * Math.min(Math.max(t, 0), 1)) + (t < 0 || t > 1 ? 6 : 0); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="${i % 2 ? PC.pk : '#ff7fb6'}" stroke-width="2"/>`; }).join('');
    return `<g fill="#111" stroke-width="6">${hair.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g><g fill="${PC.ye}" stroke="none">${hair.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
  <path d="M-14 -92Q-16 -60 -32 -5H32Q16 -60 14 -92Q0 -96 -14 -92Z" fill="${PC.pu}"/>
  <g fill="#fff" stroke="none"><polygon points="${starPts(4, 1.5, 4)}" transform="translate(-12 -30)"/><polygon points="${starPts(4, 1.5, 4)}" transform="translate(10 -50)"/><polygon points="${starPts(3, 1.2, 4)}" transform="translate(16 -20)"/></g>
  ${hose('M-15 -86Q-40 -86 -50 -100', PC.sk, 5)}${glove(-53, -104, -30)}
  ${hose('M15 -86Q36 -84 26 -76', PC.sk, 5)}<path d="M24 -78L12 -96" stroke-width="7"/><path d="M24 -78L12 -96" stroke="${PC.dk}" stroke-width="3"/><circle cx="11" cy="-98" r="5.5" fill="${PC.gy}"/>${glove(22, -80, -30)}
  <circle cx="0" cy="-112" r="16" fill="${PC.sk}"/>${boa}
  <polygon points="${starPts(8.5, 4)}" transform="translate(-8 -115)" fill="${PC.pk}" stroke-width="2.5"/><polygon points="${starPts(8.5, 4)}" transform="translate(9 -115)" fill="${PC.pk}" stroke-width="2.5"/>
  <ellipse cx="-1" cy="-101" rx="4.5" ry="5" fill="#5c0014" stroke="${PC.rd}" stroke-width="3"/>
  <path d="M46 -130V-148l7 4" fill="none" stroke-width="2.5"/><ellipse cx="43" cy="-130" rx="4" ry="3" fill="#111"/>`;
  };

  P.doppelgangster = ({ PC, E, hose, glove, shoe }) => {
    const S = PC.nv, suit = 'M-20 -90Q-24 -62 -20 -38H20Q24 -62 20 -90Q0 -96 -20 -90Z';
    const g = `${hose('M-8 -40V-10', S, 6)}${hose('M8 -40V-10', S, 6)}${shoe(-11, -6, PC.dk)}${shoe(11, -6, PC.dk)}<path d="M-17 -9h9M5 -9h9" stroke="#fff" stroke-width="3"/>
  <path d="${suit}" fill="${S}"/><path d="M-13 -90V-39M-6 -92V-39M6 -92V-39M13 -90V-39" stroke="#8a9bff" stroke-width="1.3"/><path d="${suit}" fill="none"/>
  <path d="M-8 -93L0 -72L8 -93Z" fill="#fff"/><path d="M0 -88l-3 3l3 12l3 -12Z" fill="${PC.rd}" stroke-width="2"/>
  <path d="M-24 -74Q0 -66 24 -74L24 -62Q0 -54 -24 -62Z" fill="${S}"/>${glove(-20, -66, 90)}${glove(20, -70, -90)}
  <circle cx="0" cy="-106" r="17" fill="${PC.sk}"/><path d="M-15 -98Q0 -84 15 -98Q14 -91 0 -90Q-14 -91 -15 -98Z" fill="#c9ad94" stroke="none"/>
  ${E(-6, -106)}${E(6, -106)}<path d="M-13 -114L-2 -111M13 -114L2 -111" stroke-width="3.5"/><path d="M-5 -96h7" stroke-width="2.5"/>
  <rect x="3" y="-98" width="12" height="4" rx="1.5" fill="${PC.br}" stroke-width="2"/><circle cx="15.5" cy="-96" r="1.6" fill="${PC.or}" stroke="none"/>
  <ellipse cx="0" cy="-120" rx="25" ry="5" fill="#3d3d4a"/><path d="M-15 -120Q-17 -142 -6 -140Q0 -136 6 -140Q17 -142 15 -120Z" fill="#3d3d4a"/><path d="M-15.5 -125H15.5" stroke="${PC.rd}" stroke-width="4" stroke-linecap="butt"/>`;
    return `<g transform="translate(-24 -6)">${g}</g><g transform="translate(10 0)">${g}</g>`;
  };

  P.gloth = ({ PC, hose, shoe }) => {
    const H = '#2d2b3a', F = '#8b6a45', M = '#ecd8ae', B = '#4a2e16';
    const claws = (x, y) => `<circle cx="${x}" cy="${y}" r="5" fill="${F}"/>${hose(`M${x - 4} ${y + 3}q-1 8 -5 11M${x} ${y + 4}q0 9 -3 12M${x + 4} ${y + 3}q1 8 -1 12`, M, 2.5)}`;
    return `${hose('M-9 -40L-10 -12', '#3d3d52', 7)}${hose('M9 -40L10 -12', '#3d3d52', 7)}${shoe(-13, -7, '#4b2a6b', 12, 7)}${shoe(13, -7, '#4b2a6b', 12, 7)}
  <path d="M-24 -84Q-30 -60 -22 -36H22Q30 -60 24 -84Q0 -94 -24 -84Z" fill="${H}"/><path d="M-12 -52h24" stroke="#555" stroke-width="2"/><path d="M-5 -82v14M5 -82v14" stroke="${PC.pu}" stroke-width="2.5"/>
  ${hose('M-22 -80Q-36 -60 -32 -34', H, 8)}${claws(-32, -32)}${hose('M22 -80Q36 -60 32 -34', H, 8)}${claws(32, -32)}
  <g transform="translate(3 4) rotate(10 0 -100)"><circle cx="0" cy="-104" r="30" fill="${H}"/>
  <ellipse cx="0" cy="-100" rx="23" ry="20" fill="${F}" stroke-width="2.5"/><ellipse cx="0" cy="-97" rx="20" ry="15" fill="${M}" stroke="none"/>
  <path d="M-19 -106Q-8 -110 -3 -102Q-6 -90 -17 -90Q-23 -96 -19 -106ZM19 -106Q8 -110 3 -102Q6 -90 17 -90Q23 -96 19 -106Z" fill="${B}" stroke="none"/>
  <circle cx="-10" cy="-100" r="4.5" fill="#fff" stroke-width="2.5"/><circle cx="10" cy="-100" r="4.5" fill="#fff" stroke-width="2.5"/><circle cx="-9.5" cy="-99" r="2" fill="#111" stroke="none"/><circle cx="10.5" cy="-99" r="2" fill="#111" stroke="none"/>
  <path d="M-14.5 -100a4.5 4.5 0 0 1 9 0ZM5.5 -100a4.5 4.5 0 0 1 9 0Z" fill="${PC.pu}" stroke-width="1.5"/><path d="M-14.5 -101l-6 -4M14.5 -101l6 -4" stroke-width="2.5"/>
  <ellipse cx="0" cy="-92" rx="4.5" ry="3" fill="#111"/><path d="M-7 -86q7 3 14 0" fill="none" stroke="#3a1a4a" stroke-width="3"/></g>
  <rect x="-14" y="-80" width="28" height="6" rx="3" fill="#111"/><path d="M-10 -74l2 5l2 -5M-2 -74l2 5l2 -5M6 -74l2 5l2 -5" fill="#ddd" stroke-width="1.5"/>`;
  };

  P.hogknight = ({ PC, glove }) => {
    const A = PC.gy;
    return `<path d="M-8 -14Q-24 -12 -26 0" fill="none" stroke-width="13"/><path d="M-8 -14Q-24 -12 -26 0" fill="none" stroke="${A}" stroke-width="8"/>
  <path d="M8 -14Q24 -12 26 0" fill="none" stroke-width="13"/><path d="M8 -14Q24 -12 26 0" fill="none" stroke="${A}" stroke-width="8"/>
  <ellipse cx="-29" cy="2" rx="9" ry="5" fill="${A}"/><ellipse cx="29" cy="2" rx="9" ry="5" fill="${A}"/>
  <path d="M-13.4 -30.1L64 -150L-6.6 -25.9Z" fill="${PC.ye}"/>
  <path d="M-18 -60Q-22 -32 -16 -10H16Q22 -32 18 -60Q0 -66 -18 -60Z" fill="${A}"/><path d="M-10 -54Q-12 -36 -8 -20" fill="none" stroke="#fff" stroke-width="3"/><path d="M-17 -24H17" stroke="${PC.br}" stroke-width="5" stroke-linecap="butt"/>
  <path d="M-38 -58H-14V-40Q-14 -28 -26 -22Q-38 -28 -38 -40Z" fill="${PC.bl}"/><path d="M-38 -50L-26 -38L-14 -50" fill="none" stroke="${PC.ye}" stroke-width="4"/>
  <path d="M0 -102Q-4 -128 -30 -132Q-20 -120 -24 -108Q-12 -114 0 -102Z" fill="${PC.rd}"/><path d="M2 -102Q4 -124 -12 -136Q-4 -120 -10 -108Z" fill="${PC.rd}"/>
  <path d="M-16 -62V-86Q-16 -102 0 -102Q16 -102 16 -86V-62Z" fill="${A}"/><rect x="-13" y="-89" width="26" height="10" rx="3" fill="#111"/>
  <circle cx="-5" cy="-84" r="2.6" fill="#fff" stroke="none"/><circle cx="5" cy="-84" r="2.6" fill="#fff" stroke="none"/><path d="M-6 -70h0M0 -70h0M6 -70h0" stroke-width="3.5"/>
  <ellipse cx="12" cy="-65" rx="11" ry="4.5" transform="rotate(31 12 -65)" fill="${PC.rd}"/>
  <path d="M16 -58Q26 -48 10 -48" fill="none" stroke-width="12"/><path d="M16 -58Q26 -48 10 -48" fill="none" stroke="${A}" stroke-width="7"/>${glove(5, -51, 0)}`;
  };

  P.hog = ({ PC, E }) => {
    const H = '#ff9ec6', H2 = '#f07aa9';
    const leg = (x, c) => `<rect x="${x}" y="-18" width="9" height="16" rx="3" fill="${c}"/><rect x="${x}" y="-7" width="9" height="5" rx="1" fill="#111"/>`;
    return `${leg(-26, H2)}${leg(10, H2)}<path d="M-34 -28q-9 -2 -9 -9q0 -6 5 -5q4 2 0 6" fill="none" stroke-width="2.5"/>
  <path d="M-22 -40H18Q30 -40 30 -26Q30 -12 18 -12H-20Q-34 -12 -34 -26Q-34 -40 -22 -40Z" fill="${H}"/>${leg(-18, H)}${leg(18, H)}
  <path d="M-16 -41H14V-24H-16Z" fill="${PC.rd}"/><path d="M-15 -27H13" stroke="${PC.ye}" stroke-width="3" stroke-linecap="butt"/>
  <path d="M-10 -42Q0 -38 10 -42V-32Q0 -28 -10 -32Z" fill="${PC.br}"/>
  <path d="M29 -42L32 -56L40 -42Z" fill="${H}"/><circle cx="37" cy="-30" r="13" fill="${H}"/>
  <ellipse cx="48" cy="-28" rx="5.5" ry="7.5" fill="${H2}"/><ellipse cx="47" cy="-31" rx="1.2" ry="2" fill="#111" stroke="none"/><ellipse cx="49.5" cy="-25" rx="1.2" ry="2" fill="#111" stroke="none"/>
  <path d="M38 -20q12 2 13 -16q-5 9 -12 10Z" fill="#fff" stroke-width="2"/>${E(35, -33)}<path d="M29 -43l10 4" stroke-width="3"/>`;
  };

  P.hopfrog = ({ PC, E, hose, glove, shoe }) => {
    const G = PC.lg;
    return `<path d="M-16 -2l-7 4M16 -2l7 4M0 0v5" fill="none" stroke-width="2.5"/><path d="M-30 -40v14M30 -40v14" fill="none" stroke-width="2.5"/>
  ${hose('M-14 -60Q-36 -60 -26 -50Q-20 -48 -14 -48', G, 7)}${hose('M14 -60Q36 -60 26 -50Q20 -48 14 -48', G, 7)}
  <ellipse cx="0" cy="-72" rx="22" ry="18" fill="${G}"/><ellipse cx="0" cy="-68" rx="14" ry="11" fill="${PC.cr}" stroke="none"/>
  <rect x="-3" y="-84" width="6" height="68" fill="${PC.rd}"/>${hose('M-7 -42L7 -38L-7 -34L7 -30L-7 -26L7 -22', PC.gy, 3)}<rect x="-5" y="-17" width="10" height="11" rx="3" fill="#111"/>
  <rect x="-20" y="-48" width="40" height="5" rx="2" fill="${PC.gy}"/>${shoe(-14, -51, G, 9, 4.5)}${shoe(14, -51, G, 9, 4.5)}
  <circle cx="-12" cy="-104" r="10" fill="${G}"/><circle cx="12" cy="-104" r="10" fill="${G}"/><ellipse cx="0" cy="-92" rx="25" ry="14" fill="${G}"/>
  ${E(-12, -105)}${E(12, -105)}<path d="M-18 -90Q0 -78 18 -90" fill="none" stroke-width="3"/>
  <rect x="-22" y="-84" width="44" height="6" rx="3" fill="${PC.gy}"/>${hose('M-18 -74Q-26 -76 -22 -82', G, 5)}${hose('M18 -74Q26 -76 22 -82', G, 5)}${glove(-21, -81, 0)}${glove(21, -81, 0)}`;
  };

  P.hotel = ({ PC, E, hose, glove, shoe }) => {
    const R = PC.rd, aw = 'M-22 -76H22L26 -66Q22 -61 17.3 -66Q13 -61 8.7 -66Q4.3 -61 0 -66Q-4.3 -61 -8.7 -66Q-13 -61 -17.3 -66Q-22 -61 -26 -66Z';
    return `${hose('M-14 -34L-16 -10', PC.nv, 6)}${hose('M14 -34L16 -10', PC.nv, 6)}${shoe(-19, -6, PC.bl)}${shoe(19, -6, PC.bl)}
  ${hose('M32 -96Q46 -100 48 -114', R, 5)}${glove(49, -119, 10)}
  <rect x="-32" y="-132" width="64" height="100" rx="3" fill="${R}"/><rect x="-36" y="-138" width="72" height="9" rx="2" fill="#b0102a"/>
  <path d="M-18 -138v-6M18 -138v-6" stroke-width="3"/><rect x="-28" y="-160" width="56" height="17" rx="3" fill="${PC.ye}"/>${word(0, -147, 12.5, R, 'HOTEL')}
  <rect x="-24" y="-122" width="20" height="24" rx="2" fill="${PC.cy}"/><rect x="4" y="-122" width="20" height="24" rx="2" fill="${PC.cy}"/>${E(-14, -110)}${E(14, -110)}
  <g fill="${PC.ye}" stroke-width="2.5"><rect x="-24" y="-90" width="10" height="9"/><rect x="-5" y="-90" width="10" height="9"/><rect x="14" y="-90" width="10" height="9"/></g>
  <path d="${aw}" fill="#fff"/><path d="M-13 -76l-2 10M0 -76v10M13 -76l2 10" stroke="${R}" stroke-width="5" stroke-linecap="butt"/><path d="${aw}" fill="none"/>
  <path d="M-14 -60H14V-44Q14 -33 0 -33Q-14 -33 -14 -44Z" fill="#3a0a14"/><path d="M-9 -38Q0 -46 9 -38Q6 -33 0 -33Q-6 -33 -9 -38Z" fill="${PC.pk}" stroke-width="2"/>`;
  };

  P.icarus = ({ PC, E, hose, glove, shoe, starPts }) => {
    const wing = (drips) => `<path d="M-10 -92Q-30 -128 -66 -146Q-62 -128 -67 -120Q-56 -116 -60 -106Q-48 -104 -51 -94Q-38 -94 -40 -84Q-24 -86 -12 -80Z" fill="${PC.cr}"/>
  <path d="M-58 -122L-32 -108M-50 -104L-28 -98" fill="none" stroke-width="2"/><path d="${drips}" fill="${PC.or}" stroke-width="2"/>`;
    const feather = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M0 -9Q6 0 0 9Q-6 0 0 -9Z" fill="${PC.cr}" stroke-width="2"/><path d="M0 -9V12" stroke-width="1.5"/></g>`;
    return `<polygon points="${starPts(22, 14, 10)}" transform="translate(46 -156)" fill="${PC.or}"/><circle cx="46" cy="-156" r="13" fill="${PC.ye}"/>
  ${wing('M-47 -94q3 9 0 13q-3 -4 0 -13Z')}<g transform="scale(-1 1)">${wing('M-47 -94q3 9 0 13q-3 -4 0 -13ZM-36 -86q3 11 0 15q-3 -4 0 -15ZM-60 -104q3 8 0 11q-3 -3 0 -11Z')}</g>
  ${feather(-56, -60, 30)}${feather(52, -44, -40)}${feather(36, -24, 70)}
  ${hose('M-7 -58Q-10 -40 -14 -26', PC.sk, 6)}${hose('M7 -58Q12 -42 8 -28', PC.sk, 6)}${shoe(-16, -22, PC.br, 9, 5)}${shoe(10, -24, PC.br, 9, 5)}
  <path d="M-14 -94Q-18 -72 -20 -54H20Q18 -72 14 -94Q0 -98 -14 -94Z" fill="${PC.cy}"/><path d="M-15 -70H15" stroke="${PC.ye}" stroke-width="4" stroke-linecap="butt"/>
  ${hose('M-10 -92Q-28 -118 -56 -134', PC.sk, 5)}${glove(-60, -137, -60)}${hose('M10 -92Q28 -118 56 -134', PC.sk, 5)}${glove(60, -137, 60)}
  <circle cx="0" cy="-110" r="15" fill="${PC.sk}"/><g fill="${PC.br}"><circle cx="-11" cy="-120" r="6"/><circle cx="-3" cy="-125" r="6"/><circle cx="6" cy="-124" r="6"/><circle cx="13" cy="-118" r="5.5"/></g>
  ${E(-5, -110)}${E(6, -110)}<ellipse cx="1" cy="-100" rx="3" ry="3.5" fill="#111"/><path d="M-20 -116q-3 5 0 7q3 -2 0 -7Z" fill="${PC.cy}" stroke-width="2"/>`;
  };

  P.kingtripper = ({ PC, hose, glove }) => {
    const R = '#d4142e';
    const dots = (pts) => `<g fill="#111" stroke="none">${pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4"/>`).join('')}</g>`;
    return `<path d="M-20 -4Q-20 -12 -10 -12H-2V-4Z" fill="${PC.ye}"/>${hose('M14 -18Q40 -14 52 -10', PC.pu, 6)}
  <path d="M50 -14Q60 -16 64 -12Q66 -18 63 -21Q69 -20 68 -11Q65 -4 50 -5Z" fill="${PC.ye}"/>
  ${hose('M-35 -36L-31 -110', PC.ye, 3)}<circle cx="-31" cy="-115" r="6" fill="${PC.ye}"/><path d="M-31 -121v-6M-34 -124h6" stroke-width="2.5"/>
  ${hose('M-14 -84Q-30 -80 -32 -66', R, 6)}${hose('M14 -84Q34 -80 24 -64', R, 6)}
  <path d="M-14 -92Q-26 -56 -30 -12H22Q18 -56 14 -92Q0 -96 -14 -92Z" fill="${R}"/>
  <path d="M-2 -88L-4 -20H4L2 -88Z" fill="#fff"/><path d="M-30.5 -21H22.5L23 -12H-31Z" fill="#fff"/>${dots([[-22, -16], [-10, -16], [10, -16], [18, -16], [0, -70], [0, -50], [0, -32]])}
  ${glove(-33, -61, 180)}${glove(20, -61, 160)}
  <ellipse cx="0" cy="-90" rx="20" ry="7" fill="#fff"/>${dots([[-12, -90], [-2, -88], [9, -90]])}
  <circle cx="0" cy="-108" r="17" fill="${PC.sk}"/>
  <path d="M-11 -110h9a4.5 5 0 0 1 -9 0Z" fill="#fff" stroke-width="2.5"/><circle cx="-4.5" cy="-107.5" r="2" fill="#111" stroke="none"/>
  <path d="M2 -110h9a4.5 5 0 0 1 -9 0Z" fill="#fff" stroke-width="2.5"/><circle cx="8.5" cy="-107.5" r="2" fill="#111" stroke="none"/>
  <path d="M-1 -99q-6 -4 -11 1q5 0 11 1ZM1 -99q6 -4 11 1q-5 0 -11 1Z" fill="${PC.br}" stroke-width="2"/><path d="M-4 -94q6 2 10 -3" fill="none" stroke-width="2.5"/>
  <path d="M-15 -120L-17 -142L-8 -132L0 -146L8 -132L17 -142L15 -120Z" fill="${PC.ye}"/><circle cx="0" cy="-126" r="2.6" fill="${PC.cy}" stroke-width="1.5"/>`;
  };

  P.kraken = ({ PC, E, hose }) => {
    const U = PC.pu;
    const T = ['M-22 -56Q-58 -64 -62 -92Q-64 -108 -50 -104Q-42 -98 -50 -92', 'M22 -56Q58 -64 62 -92Q64 -108 50 -104Q42 -98 50 -92',
      'M-24 -46Q-56 -36 -58 -16Q-58 -2 -44 -6Q-36 -10 -42 -16', 'M24 -46Q56 -36 58 -16Q58 -2 44 -6Q36 -10 42 -16',
      'M-12 -44Q-28 -20 -26 -8Q-24 2 -14 -2', 'M12 -44Q28 -20 26 -8Q24 2 14 -2'];
    return `${T.map((d) => hose(d, U, 10)).join('')}
  <g fill="#e8c9ff" stroke-width="1.5"><circle cx="-54" cy="-30" r="2.5"/><circle cx="-50" cy="-40" r="2.5"/><circle cx="54" cy="-30" r="2.5"/><circle cx="50" cy="-40" r="2.5"/><circle cx="-56" cy="-82" r="2.5"/><circle cx="56" cy="-82" r="2.5"/></g>
  <path d="M-32 -48Q-40 -116 0 -120Q40 -116 32 -48Q0 -38 -32 -48Z" fill="${U}"/>
  <g fill="#c77dff" stroke="none"><circle cx="-14" cy="-104" r="5"/><circle cx="12" cy="-108" r="3.5"/><circle cx="20" cy="-96" r="4"/></g>
  ${E(-11, -78)}${E(11, -78)}<path d="M-22 -92L-5 -86M22 -92L5 -86" stroke-width="4"/>
  <path d="M-14 -62Q0 -50 14 -62Z" fill="#111"/><path d="M-9 -60.5l2 4l2 -4M5 -60.5l2 4l2 -4" fill="#fff" stroke="none"/>`;
  };
})(typeof window !== 'undefined' ? window : globalThis);

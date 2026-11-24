/* Architects apprentices drawn as their trades in the Magical Athlete rubber-hose style.
   Defines window.ARCH_APPRENTICES = { ids, svg(id), name(id) }.
   The kit below (PC, eye, hose, glove, shoe) is copied from magical-athlete/public/art.js so this file stands alone.
   Every figure is a new composition on one shared body; ground is y=0 and the character faces right. */
(function (root) {
  'use strict';
  const PC = { pk: '#ff2e88', sk: '#ffc49a', lg: '#3be04a', rd: '#ff2e3e', or: '#ff7a00', bl: '#1e4bff', ye: '#ffe600', cy: '#00d2ff',
    pu: '#a43cff', br: '#9a5a2b', gy: '#b9bcc7', wh: '#fff', dk: '#111', tl: '#00b89c', gn: '#0a9a4a', nv: '#232a8c', tn: '#e8b06a', cr: '#fff1d0' };
  const eye = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="4.8" ry="7.2" fill="#fff"/><ellipse cx="${x + 1}" cy="${y + 1.6}" rx="2.7" ry="4.7" fill="#111" stroke="none"/><path d="M${x + 1} ${y + 1.6}l2.7-2.6v2.6z" fill="#fff" stroke="none"/>`;
  const hose = (d, c, w = 6) => `<path d="${d}" fill="none" stroke="#111" stroke-width="${w + 5}"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
  const glove = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-6 5Q0 12 6 5Z" fill="#fff"/><circle r="7.5" fill="#fff"/><path d="M-3 -1.5v-3.5M0 -2v-4M3 -1.5v-3.5" fill="none" stroke-width="1.6"/></g>`;
  const shoe = (x, y, c, rx = 11, ry = 6) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;

  /* materials */
  const W = '#c98a4b', WD = '#8a5a2b', WL = '#e8b06a', ST = '#b9bcc7', SD = '#8a8f99', SL = '#e4e7ee', CL = '#d0694a', BK = '#e2553a',
    SW = '#f2c94c', IR = '#6b6f7a', LE = '#b06a2c', GL = '#9be8ff', BR = '#e2b13c', PL = '#fffaf0';

  /* drawing shorthands */
  const p = (d, f, x = '') => `<path d="${d}" fill="${f}" ${x}/>`;
  const ln = (d, w = 2, col = '') => `<path d="${d}" fill="none" stroke-width="${w}"${col ? ` stroke="${col}"` : ''}/>`;
  const r = (x, y, w, h, f, rx = 0, x2 = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${x2}/>`;
  const c = (x, y, rad, f, x2 = '') => `<circle cx="${x}" cy="${y}" r="${rad}" fill="${f}" ${x2}/>`;
  const el = (x, y, rx, ry, f, x2 = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" ${x2}/>`;
  const at = (x, y, rot, s) => `<g transform="translate(${x} ${y}) rotate(${rot})">${s}</g>`;
  const flat = (f, s) => `<g fill="${f}" stroke="none">${s}</g>`;
  const thin = (s, w = 2) => `<g stroke-width="${w}">${s}</g>`;
  const chip = (x, y, rot, f, s = 4) => at(x, y, rot, `<path d="M${-s} ${s * .6}L0 ${-s}L${s} ${s * .7}Z" fill="${f}" stroke-width="1.8"/>`);

  /* shared body */
  const legs = (cx, col, sh, w = 5) => hose(`M${cx - 7} -36Q${cx - 9} -18 ${cx - 8} -8`, col, w) + hose(`M${cx + 7} -36Q${cx + 9} -18 ${cx + 10} -8`, col, w) + shoe(cx - 5, -5, sh) + shoe(cx + 13, -5, sh);
  const torso = (cx, col, w = 16) => p(`M${cx - w + 3} -80Q${cx} -86 ${cx + w - 3} -80L${cx + w + 3} -34Q${cx} -27 ${cx - w - 3} -34Z`, col);
  const apron = (cx, col) => ln(`M${cx - 8} -70L${cx - 5} -82M${cx + 8} -70L${cx + 5} -82`, 2.5) + p(`M${cx - 9} -70H${cx + 9}L${cx + 16} -31Q${cx} -25 ${cx - 16} -31Z`, col);
  const belt = (cx, col) => hose(`M${cx - 18} -52Q${cx} -47 ${cx + 18} -52`, col, 3) + r(cx - 4, -54, 8, 8, PC.ye, 1, 'stroke-width="2"');
  const MOUTH = {
    smile: (cx) => ln(`M${cx + 1} -89q6 5 12 0`, 2.5),
    grin: (cx) => p(`M${cx} -91Q${cx + 7} -80 ${cx + 14} -91Z`, '#111'),
    oh: (cx) => el(cx + 8, -87, 3, 4, '#111'),
    grit: (cx) => r(cx + 1, -91, 13, 6, '#fff', 2, 'stroke-width="2"') + ln(`M${cx + 5.5} -91v6M${cx + 10} -91v6`, 1.4),
    tongue: (cx) => ln(`M${cx + 1} -89q6 4 12 0`, 2.5) + p(`M${cx + 8} -88q4 7 6 0z`, PC.pk, 'stroke-width="1.8"'),
    flat: (cx) => ln(`M${cx + 2} -88h10`, 2.5),
  };
  const beard = (cx, col) => p(`M${cx - 15} -95Q${cx - 17} -73 ${cx + 3} -72Q${cx + 21} -73 ${cx + 19} -93Q${cx + 13} -85 ${cx + 8} -91Q${cx + 1} -86 ${cx - 5} -91Q${cx - 10} -88 ${cx - 15} -95Z`, col);
  const stache = (cx, col) => p(`M${cx + 7} -92Q${cx} -84 ${cx - 7} -90Q${cx} -96 ${cx + 7} -92Q${cx + 14} -96 ${cx + 21} -90Q${cx + 14} -84 ${cx + 7} -92Z`, col);
  const hairTop = (cx, col) => p(`M${cx - 17} -101Q${cx - 21} -119 ${cx + 1} -118Q${cx + 21} -119 ${cx + 19} -105Q${cx + 10} -113 ${cx + 1} -111Q${cx - 10} -111 ${cx - 17} -101Z`, col);
  const bun = (cx, col) => c(cx - 17, -113, 8, col);
  const cap = (cx, col) => p(`M${cx - 18} -105Q${cx - 16} -126 ${cx + 2} -126Q${cx + 19} -126 ${cx + 20} -107Q${cx + 2} -113 ${cx - 18} -105Z`, col) + p(`M${cx + 10} -110Q${cx + 26} -112 ${cx + 32} -104Q${cx + 20} -102 ${cx + 12} -106Z`, col);
  const strawHat = (cx) => p(`M${cx - 13} -113Q${cx - 12} -133 ${cx + 1} -133Q${cx + 14} -133 ${cx + 15} -113Z`, SW) + el(cx + 1, -112, 31, 6.5, SW) + ln(`M${cx - 12} -119Q${cx + 1} -115 ${cx + 14} -119`, 3, PC.rd) + ln(`M${cx - 26} -112l5 1M${cx + 22} -110l5 -1`, 1.5, '#b8860b');
  const beret = (cx, col) => `<ellipse cx="${cx - 1}" cy="-115" rx="22" ry="9" fill="${col}" transform="rotate(-10 ${cx} -115)"/>` + c(cx - 4, -125, 2.5, col, 'stroke-width="2"');
  const bandana = (cx, col) => p(`M${cx - 17} -106l-11 -5l2 9l-8 5l15 -2Z`, col) + p(`M${cx - 17} -102Q${cx - 19} -118 ${cx + 1} -118Q${cx + 21} -118 ${cx + 19} -103Q${cx + 1} -112 ${cx - 17} -102Z`, col);
  const knit = (cx, col, trim) => c(cx + 1, -131, 5, trim) + p(`M${cx - 18} -104Q${cx - 18} -129 ${cx + 1} -129Q${cx + 20} -129 ${cx + 20} -104Z`, col) + r(cx - 20, -111, 42, 8, trim, 4);
  const headband = (cx, col) => p(`M${cx - 17} -107Q${cx + 1} -115 ${cx + 19} -107L${cx + 19} -102Q${cx + 1} -110 ${cx - 17} -102Z`, col) + p(`M${cx - 17} -105l-9 -3l1 7Z`, col, 'stroke-width="2"');
  const paperCap = (cx) => p(`M${cx - 17} -106L${cx - 13} -124H${cx + 15}L${cx + 19} -106Q${cx + 1} -112 ${cx - 17} -106Z`, PL) + ln(`M${cx - 15} -114H${cx + 17}`, 2);
  const robinCap = (cx, col) => p(`M${cx - 8} -119Q${cx - 26} -138 ${cx - 34} -140Q${cx - 30} -124 ${cx - 16} -112Z`, PC.rd) + ln(`M${cx - 12} -116Q${cx - 22} -130 ${cx - 31} -137`, 1.5) + p(`M${cx - 18} -104Q${cx - 12} -129 ${cx + 6} -125L${cx + 34} -107Q${cx + 8} -111 ${cx - 18} -104Z`, col);
  const wideHat = (cx, col) => p(`M${cx - 12} -113Q${cx - 14} -134 ${cx + 1} -134Q${cx + 16} -134 ${cx + 14} -113Z`, col) + el(cx + 1, -112, 29, 6, col) + ln(`M${cx - 12} -119Q${cx + 1} -116 ${cx + 14} -119`, 3, BR);
  const specs = (cx) => thin(c(cx - 3, -100, 7.5, 'none') + c(cx + 11, -100, 7.5, 'none') + ln(`M${cx - 10.5} -100H${cx - 16}`, 2), 2);

  function fig(cx, o) {
    const sk = o.skin || PC.sk;
    const lo = legs(cx, o.legs || PC.br, o.shoes || PC.dk) + (o.knee || '') + torso(cx, o.tunic, o.tw) + (o.body || '') + (o.apron ? apron(cx, o.apron) : '') + (o.belt ? belt(cx, o.belt) : '') + (o.over || '');
    const hi = (o.pre || '') + c(cx - 16, -97, 4.5, sk) + c(cx + 1, -98, 18, sk) + (o.hair || '') + (o.beard ? beard(cx, o.beard) : '') + eye(cx - 3, -100) + eye(cx + 10, -100) + p(`M${cx + 18} -101q8 4 0 8`, sk) + MOUTH[o.mouth || 'smile'](cx) + (o.stache ? stache(cx, o.stache) : '') + (o.hat || '') + (o.face || '');
    return { lo, hi };
  }

  /* tools, drawn from the grip pointing up; rotate into place with at() */
  const hammer = () => hose('M0 8V-24', W, 3) + r(-10, -34, 20, 11, IR, 2);
  const sledge = () => hose('M0 10V-40', W, 4) + r(-14, -54, 28, 15, IR, 3);
  const mallet = () => hose('M0 8V-22', W, 3) + r(-13, -39, 26, 17, WL, 4) + ln('M-7 -39v17M7 -39v17', 1.5, WD);
  const chisel = () => r(-3.5, -12, 7, 18, PC.rd, 2.5, 'stroke-width="2"') + p('M-2.5 -12V-27L0 -32L2.5 -27V-12Z', SL, 'stroke-width="2"');
  const axe = () => hose('M0 10V-46', W, 4) + p('M-3 -49L-3 -33Q12 -31 21 -22Q25 -41 21 -60Q12 -51 -3 -49Z', SL);
  const pick = () => hose('M0 10V-44', W, 4) + p('M-27 -32Q0 -58 27 -32Q0 -45 -27 -32Z', IR);
  const trowel = () => r(-2.5, -4, 5, 14, W, 2, 'stroke-width="2"') + p('M0 -4L-8 -15L0 -34L8 -15Z', SL, 'stroke-width="2.2"');
  const zig = (x0, y0, x1, y1, n, amp) => Array.from({ length: n }, (_, i) => { const t0 = (i + .5) / n, t1 = (i + 1) / n; return `L${(x0 + (x1 - x0) * t0).toFixed(1)} ${(y0 + (y1 - y0) * t0 + amp).toFixed(1)}L${(x0 + (x1 - x0) * t1).toFixed(1)} ${(y0 + (y1 - y0) * t1).toFixed(1)}`; }).join('');
  const feather = (col) => p('M0 0Q-7 -10 -4 -22Q0 -28 4 -22Q7 -10 0 0Z', col, 'stroke-width="2"') + ln('M0 4V-22M-4 -10l4 3l4 -3M-4 -16l4 3l4 -3', 1.3);
  const bricks = (rows, w, h, col) => thin(rows.map(([y, xs]) => xs.map((x) => r(x, y, w, h, col, 1)).join('')).join(''), 2);
  const speck = (pts) => flat('#111', pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.1"/>`).join(''));

  const A = {};

  A.sawyer = () => { const f = fig(-46, { tunic: PC.gn, legs: PC.br, belt: PC.dk, stache: PC.br, hat: cap(-46, PC.br) });
    const blade = `M-12 -72L72 -58L72 -47${zig(72, -47, -12, -59, 11, 5)}Z`;
    return hose('M10 0L32 -32', W, 4) + hose('M32 0L10 -32', W, 4) + hose('M52 0L74 -32', W, 4) + hose('M74 0L52 -32', W, 4)
      + r(-2, -53, 80, 24, PC.br, 8) + ln('M8 -46h14M30 -36h18M56 -44h12M12 -35h8', 2, '#5e3214') + el(78, -41, 6.5, 12, WL) + thin(el(78, -41, 3, 6, 'none'), 1.5)
      + hose('M-60 -74Q-44 -54 -16 -62', PC.gn) + f.lo + f.hi
      + p(blade, SL, 'stroke-width="2.2"') + hose('M-12 -78V-54', W, 4) + hose('M72 -66V-44', W, 4) + ln('M33 -53v9', 2.5)
      + thin(c(27, -22, 2, WL) + c(36, -14, 2, WL) + c(29, -6, 2, WL) + c(40, -4, 2, WL), 1.5)
      + hose('M-32 -76Q-22 -58 -14 -70', PC.gn) + glove(-15, -61, 90) + glove(-12, -72, 90); };

  A.joiner = () => { const f = fig(-48, { tunic: PC.bl, legs: PC.nv, apron: PC.tn, hair: hairTop(-48, PC.br), mouth: 'tongue',
      face: at(-60, -108, -25, r(-2, -3, 18, 5, PC.ye, 1, 'stroke-width="2"') + p('M16 -3l5 2.5l-5 2.5Z', '#111', 'stroke-width="1.5"')) });
    return hose('M-62 -74Q-40 -48 -10 -58', PC.bl) + f.lo + f.hi
      + r(-8, -38, 7, 38, WD) + r(72, -38, 7, 38, WD) + r(-8, -18, 87, 6, WD) + r(-14, -47, 100, 10, W, 2) + r(-10, -56, 90, 9, WL, 1) + ln('M-2 -52h20M40 -51h30', 1.5, W)
      + p('M10 -56V-66H42L47 -56Z', '#c26a2e') + p('M12 -66Q8 -79 18 -79Q22 -72 19 -66Z', WD) + c(38, -70, 4.5, WD) + ln('M28 -66l5 -9', 3.5, SL)
      + hose('M34 -76Q36 -96 50 -92Q60 -86 52 -78Q46 -76 46 -84', WL, 2.5) + hose('M64 -60Q64 -72 73 -70Q80 -65 73 -61', WL, 2.5) + hose('M24 -4Q26 -14 34 -11Q39 -5 32 -3', WL, 2.5)
      + hose('M-34 -76Q-12 -60 12 -72', PC.bl) + glove(15, -73, 60) + glove(-8, -60, 100); };

  A.carver = () => { const f = fig(-48, { tunic: PC.pu, legs: PC.br, apron: LE, beard: PC.br, hat: headband(-48, PC.rd), mouth: 'flat' });
    return r(22, -42, 40, 42, PC.br, 4) + ln('M30 -36v14M42 -30v18M52 -38v12M36 -12v8', 2, '#5e3214')
      + r(27, -100, 34, 34, W, 2) + p('M20 -42Q20 -66 34 -68H50Q64 -66 64 -42Z', WL) + ln('M32 -44Q34 -58 42 -58Q50 -58 52 -44', 2, W) + c(40, -82, 15, WL)
      + flat('#111', c(34, -84, 2, '#111') + c(44, -84, 2, '#111')) + ln('M34 -76q5 4 10 0', 2) + ln('M28 -90q6 -9 14 -6', 2, W)
      + hose('M-62 -72Q-24 -52 -8 -74', PC.pu) + f.lo + f.hi
      + at(-6, -76, 84, chisel()) + glove(-7, -76, 80)
      + chip(14, -96, 20, WL) + chip(6, -58, -30, WL) + chip(18, -52, 60, WL, 3)
      + hose('M-34 -76Q-18 -94 -24 -104', PC.pu) + at(-24, -106, 52, mallet()) + glove(-24, -106, 30); };

  A.lumberjack = () => { const cx = -26, f = fig(cx, { tunic: PC.rd, legs: PC.nv, beard: PC.br, mouth: 'grin', hat: knit(cx, PC.bl, PC.cr),
      body: ln(`M${cx - 6} -83V-32M${cx + 7} -83V-32M${cx - 15} -68H${cx + 15}M${cx - 17} -54H${cx + 17}M${cx - 18} -42H${cx + 18}`, 2, '#8c0f1a') + ln(`M${cx - 10} -82L${cx - 13} -32M${cx + 10} -82L${cx + 13} -32`, 3.5, PC.nv) });
    return r(47, -66, 11, 66, PC.br) + p('M47 -30L55 -23L47 -15Z', WL, 'stroke-width="2"')
      + p('M52 -104L24 -60H80Z', PC.gn) + p('M52 -128L30 -88H74Z', PC.gn) + p('M52 -147L36 -114H68Z', PC.gn)
      + chip(38, -30, 20, WL) + chip(34, -14, -40, WL, 3) + chip(40, -4, 70, WL, 3)
      + hose(`M${cx - 14} -74Q${cx - 2} -50 ${cx + 26} -56`, PC.rd) + f.lo + f.hi + at(cx + 30, -62, 6, axe())
      + hose(`M${cx + 14} -76Q${cx + 24} -62 ${cx + 30} -70`, PC.rd) + glove(cx + 29, -56, 95) + glove(cx + 31, -72, 95); };

  A.wheelwright = () => { const f = fig(-52, { tunic: PC.ye, legs: PC.br, apron: LE, hat: cap(-52, PC.gy), hair: p('M-70 -100q-3 12 4 16l2 -14Z', PC.br, 'stroke-width="2"') });
    const cx = 40, cy = -44, sp = [0, 45, 90, 180, 225, 270, 315].map((a) => { const t = a * Math.PI / 180; return hose(`M${cx} ${cy}L${(cx + 35 * Math.cos(t)).toFixed(1)} ${(cy - 35 * Math.sin(t)).toFixed(1)}`, WL, 3); }).join('');
    return sp + `<circle cx="${cx}" cy="${cy}" r="38" fill="none" stroke="#111" stroke-width="13"/><circle cx="${cx}" cy="${cy}" r="38" fill="none" stroke="${W}" stroke-width="7.5"/>`
      + thin([22, 67, 112, 157, 202, 247, 292, 337].map((a) => { const t = a * Math.PI / 180, x = Math.cos(t), y = -Math.sin(t); return `<path d="M${(cx + 34.5 * x).toFixed(1)} ${(cy + 34.5 * y).toFixed(1)}L${(cx + 41.5 * x).toFixed(1)} ${(cy + 41.5 * y).toFixed(1)}" fill="none"/>`; }).join(''), 1.5)
      + c(cx, cy, 10, WD) + c(cx, cy, 4, SL, 'stroke-width="2"')
      + hose('M-66 -72Q-34 -54 -18 -64', PC.ye) + f.lo + f.hi
      + at(-16, -65, 62, r(-3, -34, 6, 38, WL, 2, 'stroke-width="2.2"')) + glove(-17, -64, 70)
      + hose('M-38 -76Q-22 -96 -28 -110', PC.ye) + at(-28, -112, 30, hammer()) + glove(-28, -112, 15); };

  A.cooper = () => { const f = fig(-50, { tunic: PC.rd, legs: PC.br, apron: LE, stache: PC.or, mouth: 'flat', hair: p('M-67 -100q-4 -8 2 -14q0 8 4 10Z', PC.or, 'stroke-width="2"') });
    return `<ellipse cx="76" cy="-14" rx="8.5" ry="14" fill="none" stroke="#111" stroke-width="7.5"/><ellipse cx="76" cy="-14" rx="8.5" ry="14" fill="none" stroke="${IR}" stroke-width="3"/>`
      + p('M14 -66Q5 -33 14 0H60Q69 -33 60 -66Z', W) + ln('M25 -64Q19 -33 25 -1M37 -62V0M49 -64Q55 -33 49 -1', 2, WD) + el(37, -66, 23, 6.5, WL) + ln('M22 -66h30', 1.5, W)
      + hose('M11 -50Q37 -43 63 -50', IR, 3.5) + hose('M10 -16Q37 -9 64 -16', IR, 3.5) + flat('#111', c(37, -46.5, 1.5, '') + c(37, -12.5, 1.5, ''))
      + hose('M-64 -72Q-30 -52 8 -66', PC.rd) + f.lo + f.hi + glove(11, -68, 60)
      + hose('M-36 -76Q-20 -96 -24 -110', PC.rd) + at(-24, -112, 40, hammer()) + glove(-24, -112, 25); };

  A.fletcher = () => { const cx = -12, f = fig(cx, { tunic: PC.gn, legs: PC.br, belt: PC.br, hat: robinCap(cx, PC.gn),
      face: flat('#c9703a', c(cx + 14, -93, 1, '') + c(cx + 17, -95, 1, '') + c(cx - 9, -92, 1, '')),
      over: p(`M${cx - 19} -34l5 7l5 -6l5 7l4 -6l5 6l5 -7l5 6l4 -7`, PC.gn) + hose(`M${cx - 12} -80L${cx + 14} -40`, LE, 3) });
    const arrow = (x, col) => ln(`M${x} -22V-42`, 2.2) + p(`M${x} -52l-4.5 5v9l4.5 -4l4.5 4v-9Z`, col, 'stroke-width="1.8"');
    return at(-36, -60, -24, arrow(-5, PC.wh) + arrow(1, PC.rd) + arrow(6, PC.ye) + r(-9, -24, 18, 46, LE, 5) + ln('M-9 -14h18', 2))
      + p('M-80 -16H-52L-56 0H-76Z', SW) + ln('M-78 -9h24M-72 -16l2 16M-62 -16l-1 16', 1.5, '#b8860b')
      + at(-73, -16, -20, feather(PC.wh)) + at(-66, -17, 4, feather(PC.rd)) + at(-58, -16, 26, feather(PC.wh))
      + f.lo + f.hi
      + hose('M46 -128Q74 -72 46 -14', W, 4) + ln('M46 -128V-14', 1.6) + r(51, -80, 9, 18, LE, 4, 'stroke-width="2"')
      + ln('M20 -60H74', 2.4) + p('M74 -64l9 4l-9 4Z', SL, 'stroke-width="2"') + p('M18 -60l-4 -5h9l4 5l-4 5h-9Z', PC.rd, 'stroke-width="1.8"')
      + hose(`M${cx + 14} -76Q34 -64 50 -70`, PC.gn) + glove(54, -70, 90) + hose(`M${cx - 4} -72Q4 -56 22 -60`, PC.gn, 5) + glove(26, -60, 90); };

  A.thatcher = () => { const cx = -2, f = fig(cx, { tunic: '#5aa9ff', legs: PC.br, hat: strawHat(cx), mouth: 'smile',
      face: ln(`M${cx + 11} -88L${cx + 32} -94`, 2, '#b8860b'),
      body: r(cx - 12, -52, 10, 10, PC.or, 1, 'stroke-width="2" stroke-dasharray="3 2"'), over: hose(`M${cx - 18} -56Q${cx} -51 ${cx + 18} -56`, SW, 2.5) });
    return p('M-70 0L-60 -42L-74 -88Q-52 -98 -30 -88L-44 -42L-34 0Z', SW)
      + ln('M-62 -84L-56 -50M-52 -90V-50M-42 -84L-48 -50M-58 -34L-63 -4M-52 -34V-4M-46 -34L-41 -4', 1.6, '#b8860b') + ln('M-68 -90l-3 -6M-58 -94l-1 -7M-46 -94l2 -7M-36 -90l4 -6', 2, '#b8860b')
      + r(-62, -48, 20, 8, PC.rd, 3)
      + hose(`M${cx - 14} -74Q-30 -70 -40 -58`, '#5aa9ff') + f.lo + f.hi + glove(-43, -56, -120)
      + hose('M46 0V-106', W, 3.5) + hose('M36 -134V-114Q36 -106 46 -106Q56 -106 56 -114V-134M46 -106V-136', IR, 2.5)
      + ln('M38 -126l8 4l9 -5M40 -118l12 1', 1.8, '#b8860b')
      + flat(SW, r(18, -3, 12, 2.5, '') + r(58, -4, 10, 2.5, '')) + ln('M16 -2h12M58 -3h10M-20 -1h8', 1.6, '#b8860b')
      + hose(`M${cx + 14} -76Q32 -66 44 -74`, '#5aa9ff') + glove(46, -74, 90); };

  A.glazier = () => { const f = fig(-48, { tunic: PC.tl, legs: PC.nv, apron: PC.nv, hair: hairTop(-48, PC.gy), face: specs(-48), mouth: 'oh' });
    return p('M6 -2V-84Q6 -118 40 -118Q74 -118 74 -84V-2Z', IR)
      + r(13, -46, 27, 38, PC.pk) + r(40, -46, 27, 38, PC.ye) + r(13, -84, 27, 38, PC.cy) + r(40, -84, 27, 38, PC.lg)
      + p('M13 -84Q13 -111 40 -111V-84Z', PC.or) + p('M40 -111Q67 -111 67 -84H40Z', PC.pu) + p('M40 -68l13 22l-13 22l-13 -22Z', PC.rd) + c(40, -96, 7, PC.ye)
      + ln('M18 -22l7 -9M46 -72l6 -8M19 -92l5 -6', 2.2, '#fff')
      + hose('M-62 -74Q-78 -80 -76 -96', PC.tl) + f.lo + f.hi
      + p('M-86 -104l16 -14l5 18Z', GL, 'stroke-width="2.2"') + ln('M-80 -105l8 -7', 1.6, '#fff') + glove(-76, -98, -10)
      + hose('M-34 -76Q-14 -60 4 -62', PC.tl) + glove(7, -62, 90); };

  A.potter = () => { const f = fig(-48, { tunic: PC.cr, legs: PC.br, apron: '#c98f6b', pre: bun(-48, PC.br), hat: bandana(-48, PC.tl), mouth: 'tongue',
      over: flat(CL, c(-52, -44, 2.5, '') + c(-42, -56, 2, '') + c(-46, -36, 1.8, '')), face: flat(CL, el(-38, -92, 2.5, 1.6, '')) });
    return p('M68 0Q62 -12 71 -20V-27H81V-20Q89 -12 83 0Z', PC.bl) + ln('M67 -10h17', 2, '#fff')
      + el(30, -7, 31, 7, SD) + r(26, -40, 8, 33, WD) + el(30, -42, 25, 6, ST)
      + hose('M-62 -70Q-24 -42 12 -52', PC.cr)
      + p('M18 -44Q6 -66 20 -82Q25 -89 22 -98H42Q39 -89 44 -82Q58 -66 46 -44Z', CL) + ln('M14 -62Q32 -56 50 -62M18 -75Q32 -70 46 -75', 1.8, '#8c3d28') + el(32, -98, 10, 3.2, '#8c3d28')
      + flat(CL, c(60, -52, 2, '') + c(4, -36, 2, '') + c(64, -40, 1.5, ''))
      + f.lo + f.hi + glove(14, -53, 80)
      + hose('M-34 -76Q-12 -62 12 -74', PC.cr) + glove(15, -75, 70); };

  A.tiler = () => { const f = fig(-48, { tunic: PC.wh, legs: PC.or, hat: cap(-48, PC.wh), mouth: 'smile',
      over: p('M-58 -66H-38L-31 -32Q-48 -27 -65 -32Z', PC.or) + ln('M-57 -66L-54 -82M-39 -66L-42 -82', 3, PC.or), knee: el(-55, -20, 5, 4, PC.gy, 'stroke-width="2"') + el(-39, -20, 5, 4, PC.gy, 'stroke-width="2"') });
    let tiles = '';
    for (let row = 0; row < 6; row++) for (let col = 0; col < 4; col++) if (!(row >= 3 && col <= row - 2)) tiles += r(12 + col * 18, -18 - row * 18, 18, 18, (row + col) % 2 ? PC.bl : PC.wh, 1.5);
    return r(8, -112, 80, 112, SD, 2) + ln('M14 -100h56M14 -92h56M14 -84h50M14 -76h14M14 -68h14M14 -60h14M14 -50h30M14 -42h30', 1.5, '#6b6f7a')
      + thin(tiles, 2.2) + ln('M34 -30l5 -6M70 -30l5 -6M52 -12l5 -6M70 -66l5 -6', 1.8, '#fff')
      + hose('M-62 -74Q-80 -80 -76 -96', PC.wh) + f.lo + f.hi
      + at(-76, -98, -8, r(-2.5, -6, 5, 14, W, 2, 'stroke-width="2"') + p(`M-10 -8H10V-28${zig(10, -28, -10, -28, 5, 4)}Z`, ST, 'stroke-width="2"')) + glove(-76, -96, -10)
      + at(24, -62, -8, r(-9, -9, 18, 18, PC.wh, 1.5, 'stroke-width="2.2"'))
      + hose('M-34 -76Q-14 -58 14 -64', PC.wh) + glove(18, -64, 80); };

  A.brickmaker = () => { const f = fig(-44, { tunic: '#c9a26b', legs: PC.br, apron: '#7a4a24', hat: bandana(-44, PC.ye), mouth: 'grin',
      face: flat(CL, el(-34, -92, 3, 1.8, '') + el(-50, -108, 2, 1.4, '')), over: flat('#b5673c', c(-48, -42, 2.5, '') + c(-38, -56, 2, '')) });
    const B = '#e0703a';
    return bricks([[-10, [14, 34, 54, 74]], [-21, [24, 44, 64]], [-32, [14, 34, 54, 74]], [-43, [24, 44, 64]], [-54, [34, 54]]], 14, 9, B)
      + ln('M40 -64q-3 -6 2 -10M58 -64q-3 -6 2 -10', 1.8, '#8a8f99')
      + p('M-88 0Q-86 -18 -76 -16Q-68 -22 -64 0Z', '#b5673c') + ln('M-80 -8q4 -3 8 0', 1.6, '#7a3f1e')
      + hose('M-58 -72Q-24 -48 4 -66', PC.sk) + f.lo + f.hi
      + at(-4, -66, 14, `<g transform="scale(1.25)">` + r(-17, -9, 34, 18, WL, 2) + r(-13, -5, 12, 10, B, 1, 'stroke-width="2"') + r(1, -5, 12, 10, '#5e3214', 1, 'stroke-width="2"') + r(-22, -3, 6, 6, WL, 1.5, 'stroke-width="2"') + r(16, -3, 6, 6, WL, 1.5, 'stroke-width="2"') + '</g>')
      + at(8, -36, 22, r(-7, -4.5, 14, 9, B, 1, 'stroke-width="2"')) + ln('M2 -48l1 4M12 -50l1 4', 1.8)
      + glove(20, -62, 100) + hose('M-30 -76Q-28 -66 -26 -70', PC.sk) + glove(-28, -72, 60); };

  A.mosaicist = () => { const f = fig(-48, { tunic: PC.pu, legs: PC.nv, apron: PC.cr, pre: bun(-48, PC.dk), hair: hairTop(-48, PC.dk), hat: headband(-48, PC.pk), mouth: 'tongue',
      over: flat(PC.cy, c(-52, -46, 2, '')) + flat(PC.or, c(-44, -56, 2, '')) + flat(PC.lg, c(-42, -40, 2, '')) });
    const pic = ['bbbbybbb', 'bbybybyb', 'bbbyyybb', 'byyyoyyy', 'bbbyyybb', 'bbybybyb', '..ggyggg', '...ggggg'], col = { b: PC.cy, y: PC.ye, o: PC.or, g: PC.lg };
    let chips = '';
    pic.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') chips += r(13 + i * 8, -107 + j * 8, 7.4, 7.4, col[ch], 1); }));
    const pile = [[-82, PC.cy], [-76, PC.ye], [-70, PC.pk], [-64, PC.lg], [-79, PC.or, -69], [-72, PC.cy, -69], [-66, PC.ye, -69]].map(([x, k, y = -64]) => r(x, y, 5.5, 5.5, k, 1)).join('');
    return hose('M18 -40L8 0', W, 3) + hose('M68 -40L78 0', W, 3) + hose('M43 -40V-6', WD, 3)
      + r(8, -112, 74, 74, PC.cr, 2) + thin(chips, 1.3) + r(4, -40, 82, 6, W, 2)
      + hose('M-62 -74Q-76 -68 -74 -56', PC.pu) + f.lo + f.hi
      + thin(pile, 1.4) + p('M-88 -60H-58Q-60 -46 -73 -46Q-86 -46 -88 -60Z', PC.wh) + glove(-73, -44, 180)
      + r(13, -57, 7.4, 7.4, PC.pk, 1, 'stroke-width="1.6"')
      + hose('M-34 -76Q-16 -56 4 -52', PC.pu) + glove(6, -51, 80); };

  A.slater = () => { const f = fig(-50, { tunic: PC.nv, legs: PC.gy, belt: LE, hat: cap(-50, SD), mouth: 'flat',
      face: speck([[-42, -84], [-36, -82], [-46, -81], [-39, -79], [-33, -85]]) + ln('M-37 -88h14', 2.4, SL),
      over: r(-46, -50, 11, 12, LE, 2, 'stroke-width="2"') });
    const S1 = '#5d6b8a', S2 = '#7f8db0'; let roof = '';
    for (let k = 0; k < 7; k++) { const y = -102 + k * 8, hw = 14 + k * 4.4, n = Math.round(hw / 5), w = 2 * hw / n;
      for (let i = 0; i < n; i++) { if (k === 6 && i < 2) continue; roof += r((46 - hw + i * w).toFixed(1), y, w.toFixed(1), 11, (i + k) % 2 ? S1 : S2, 1.5); } }
    return r(12, -44, 68, 44, PC.cr) + r(36, -26, 16, 26, WD, 2) + c(48, -12, 1.5, PC.ye, 'stroke-width="1.5"')
      + r(5, -55, 20, 12, W, 1) + ln('M7 -49h16', 1.6, WD) + thin(roof, 2) + r(30, -108, 32, 7, S1, 3)
      + hose('M62 0L70 -46', W, 3) + hose('M78 0L86 -46', W, 3) + ln('M64 -10h16M66 -22h16M68 -34h16', 3)
      + hose('M-64 -74Q-76 -82 -70 -96', PC.nv) + f.lo + f.hi
      + at(-70, -98, 4, hose('M0 8V-24', W, 3) + p('M-12 -34H7L16 -29L7 -24H-12Z', IR)) + glove(-70, -97, 0)
      + at(-2, -66, 14, r(-9, -12, 18, 24, S1, 1.5) + c(0, -7, 1.3, '#111', 'stroke="none"'))
      + hose('M-36 -76Q-22 -62 -10 -64', PC.nv) + glove(-8, -62, 80); };

  A.kilnhand = () => { const f = fig(-52, { tunic: '#a8323e', legs: PC.br, apron: LE, hat: bandana(-52, PC.rd), mouth: 'oh',
      face: flat(SD, el(-42, -91, 3, 2, '') + el(-56, -106, 2.2, 1.5, '')) + p('M-28 -112q-4 6 0 8q4 -2 0 -8Z', PC.cy, 'stroke-width="1.6"') });
    const D = '#8c3d28';
    return thin(c(52, -112, 6, ST) + c(60, -124, 5, ST) + c(53, -135, 4, ST), 2) + r(42, -100, 18, 20, D)
      + p('M14 0V-40Q14 -86 50 -86Q86 -86 86 -40V0Z', '#c2553a')
      + ln('M15 -30H33M67 -30H85M18 -54H82M30 -72H70M24 -30v-24M76 -30v-24M40 -54v-18M60 -54v-18M50 -72v-13M22 -14h10M68 -14h10', 1.8, D)
      + p('M32 0V-26Q32 -47 50 -47Q68 -47 68 -26V0Z', '#111') + p('M36 0Q33 -18 42 -26Q42 -14 50 -38Q56 -16 59 -26Q67 -14 64 0Z', PC.or, 'stroke-width="2"') + p('M43 0Q42 -10 50 -20Q57 -10 57 0Z', PC.ye, 'stroke="none"')
      + hose('M-66 -72Q-40 -52 -24 -60', '#a8323e') + f.lo + f.hi
      + c(6, -72, 17, PC.or, 'stroke="none" opacity=".4"') + hose('M-26 -58L4 -76', IR, 2) + hose('M-26 -68L4 -66', IR, 2)
      + at(8, -72, -10, r(-11, -7, 22, 14, PC.ye, 2) + r(-7, -3.5, 14, 7, PC.or, 1, 'stroke="none"'))
      + ln('M-6 -90l3 5M8 -94v6M22 -90l-3 5M-10 -56l4 -3M26 -56l-4 -3', 2.2, PC.or)
      + hose('M-38 -76Q-30 -62 -26 -64', '#a8323e') + glove(-28, -57, 90) + glove(-26, -67, 90); };

  A.plasterer = () => { const f = fig(-48, { tunic: PL, legs: PC.wh, shoes: PC.br, hat: paperCap(-48), mouth: 'smile',
      over: flat(PC.gy, c(-54, -60, 2, '') + c(-42, -44, 2.4, '') + c(-50, -38, 1.6, '')) + ln('M-56 -80L-53 -66M-40 -80L-43 -66', 3, PC.bl), face: flat(PC.wh, el(-37, -91, 3, 1.8, '')) });
    let b = '';
    for (let k = 0; k < 10; k++) for (let i = -1; i < 4; i++) { const x = Math.max(12, 12 + i * 20 + (k % 2 ? 10 : 0)), x1 = Math.min(86, 12 + (i + 1) * 20 + (k % 2 ? 10 : 0)); if (x1 - x > 2) b += r(x, -12 - k * 12, x1 - x, 12, BK); }
    return thin(b, 2) + p('M86 -120H40Q28 -106 38 -90Q26 -76 36 -60Q28 -44 46 -36Q60 -38 66 -22Q76 -24 86 -12Z', PL) + ln('M52 -104q10 -6 22 -2M50 -70q12 -6 26 0M62 -48q8 -3 16 0', 1.6, ST)
      + hose('M-62 -74Q-78 -70 -76 -58', PC.bl) + f.lo + f.hi
      + r(-74, -66, 5, 12, W, 1.5, 'stroke-width="2"') + p('M-84 -68Q-80 -84 -70 -79Q-62 -85 -58 -68Z', PL) + r(-88, -70, 34, 5, WL, 1.5) + glove(-72, -54, 0)
      + flat(PL, c(-14, -3, 2.5, '') + c(2, -6, 2, '') + c(-22, -8, 1.6, '')) + thin(c(-14, -3, 2.5, PL) + c(2, -6, 2, PL), 1.4)
      + at(30, -72, 12, r(-4, -17, 8, 34, SL, 1.5, 'stroke-width="2.2"') + r(-11, -6, 7, 12, W, 2, 'stroke-width="2"'))
      + hose('M-34 -76Q-8 -60 18 -72', PC.bl) + glove(21, -72, 80); };

  A.stonecutter = () => { const f = fig(-44, { tunic: '#6f86b8', legs: PC.br, belt: PC.dk, hat: headband(-44, PC.wh), mouth: 'grit',
      face: speck([[-36, -82], [-30, -81], [-40, -80], [-33, -78], [-27, -84], [-44, -83]]) + ln('M-52 -110l8 3M-28 -110l-8 3', 2.5) });
    const wedge = (x) => p(`M${x - 5} -62H${x + 5}L${x} -46Z`, IR, 'stroke-width="2.2"');
    return r(6, -52, 78, 52, ST, 3) + p('M6 -52L14 -60H84V-52Z', SL, 'stroke-width="2.4"') + ln('M46 -52L41 -36L49 -20L44 0', 2.6) + speck([[18, -38], [26, -18], [62, -34], [72, -14], [58, -10], [22, -8]])
      + ln('M12 -40h10M64 -24h12', 1.6, SD) + wedge(28) + wedge(46) + wedge(64) + chip(36, -70, 20, ST, 3) + chip(56, -72, -40, ST, 3)
      + hose('M-58 -76Q-56 -106 -30 -112', PC.sk, 8) + f.lo + f.hi
      + at(-24, -112, 74, sledge()) + ln('M36 -86l4 8M46 -92v9M22 -90l2 8', 2.4)
      + hose('M-30 -76Q-14 -96 -22 -110', PC.sk, 8) + glove(-28, -112, 60) + glove(-18, -112, 60); };

  A.mason = () => { const f = fig(-44, { tunic: PC.bl, legs: PC.nv, apron: PC.wh, beard: PC.gy, hat: p('M-62 -104L-60 -120Q-43 -128 -26 -120L-24 -104Q-43 -112 -62 -104Z', PC.cr), mouth: 'smile' });
    const drum = (y) => r(30, y, 36, 24, SL, 2) + ln(`M38 ${y + 3}v18M48 ${y + 3}v18M58 ${y + 3}v18`, 1.6, SD);
    return r(22, -10, 52, 10, ST, 1.5) + drum(-34) + drum(-58) + drum(-82) + r(25, -92, 46, 10, ST, 2) + p('M28 -92Q22 -102 30 -104H66Q74 -102 68 -92Z', SL)
      + hose('M-58 -74Q-76 -72 -76 -60', PC.bl) + f.lo + f.hi
      + p('M-86 -104H-79V-66H-58V-59H-86Z', ST, 'stroke-width="2.4"') + ln('M-82.5 -98v6M-82.5 -86v6M-76 -62.5h6', 1.4) + glove(-78, -60, 180)
      + hose('M2 -98L-8 -62', BR, 2.5) + hose('M2 -98L14 -62', BR, 2.5) + ln('M-3 -78Q4 -74 9 -78', 2)
      + hose('M-30 -76Q-12 -82 0 -96', PC.bl) + glove(2, -100, 20); };

  A.quarryman = () => { const cx = -24, f = fig(cx, { tunic: PC.br, legs: '#5e3214', mouth: 'grit',
      hat: p(`M${cx - 18} -103Q${cx - 18} -122 ${cx + 1} -122Q${cx + 20} -122 ${cx + 20} -103Q${cx + 1} -111 ${cx - 18} -103Z`, PC.tn) + ln(`M${cx + 1} -122v12`, 2) + ln(`M${cx - 15} -104Q${cx - 14} -84 ${cx - 4} -78`, 2.5, LE),
      over: p(`M${cx - 12} -82Q${cx} -74 ${cx + 12} -82L${cx + 4} -70Q${cx} -66 ${cx - 4} -70Z`, PC.rd) });
    return p('M38 0L42 -30L34 -54L48 -80L44 -106L62 -124L86 -128V0Z', ST) + p('M42 -30L60 -44L48 -80L34 -54Z', SL) + p('M62 -124L86 -128V-92L66 -84L44 -106Z', SL)
      + ln('M60 -44L86 -52M60 -44L64 0M66 -84L60 -44', 2.2) + speck([[72, -30], [50, -16], [78, -70], [56, -98], [74, -108]])
      + p('M20 0L23 -13L34 -17L43 -8L41 0Z', SD) + p('M8 0l3 -7l8 -1l3 8Z', ST, 'stroke-width="2.2"')
      + c(-70, -7, 7, WD) + c(-70, -7, 2.2, SL, 'stroke-width="1.6"') + p('M-88 -30H-52L-56 -10H-84Z', W) + ln('M-86 -20h32', 1.6, WD)
      + p('M-84 -30l4 -10l9 -3l5 6l7 -4l6 11Z', ST, 'stroke-width="2.2"') + ln('M-71 -43l2 13M-59 -41l-3 11', 1.6)
      + hose(`M${cx - 14} -76Q${cx - 6} -100 ${cx + 22} -94`, PC.br) + f.lo + f.hi
      + at(cx + 26, -92, 58, pick()) + chip(40, -92, 10, ST, 3.5) + chip(34, -74, -50, ST, 3) + ln('M50 -96l6 -3M48 -84l7 2', 2.4)
      + hose(`M${cx + 14} -76Q${cx + 26} -80 ${cx + 22} -90`, PC.br) + glove(cx + 20, -89, 60) + glove(cx + 29, -95, 60); };

  A.sculptor = () => { const f = fig(-50, { tunic: PC.cr, legs: PC.nv, hat: beret(-50, PC.rd), stache: PC.dk, mouth: 'flat',
      face: p('M-45 -82q3 9 6 0Z', PC.dk, 'stroke-width="1.6"'),
      over: p('M-58 -82Q-50 -74 -42 -82L-44 -72Q-50 -68 -56 -72Z', PC.rd) + flat(PC.gy, c(-56, -48, 2, '') + c(-44, -58, 1.6, '')) });
    return r(18, -9, 50, 9, ST, 1.5) + r(25, -44, 36, 35, SL) + r(20, -51, 46, 8, ST, 2) + ln('M30 -36l6 10M50 -30l-4 14', 1.5, SD)
      + p('M24 -51Q24 -70 36 -73H50Q62 -70 62 -51Z', PC.wh) + r(37, -80, 12, 10, PC.wh) + el(43, -92, 13, 15, PC.wh)
      + p('M31 -95l-7 8h8', PC.wh) + ln('M34 -97h5', 2.4) + ln('M33 -83q4 2 7 0', 2) + ln('M48 -92q3 4 0 8', 1.8)
      + ln('M32 -104Q44 -112 56 -100M54 -104q4 6 2 14', 1.6, SD)
      + thin(p('M33 -103q4 -7 10 -4q-4 5 -10 4Z', PC.gn) + p('M43 -107q6 -5 11 0q-5 4 -11 0Z', PC.gn) + p('M54 -105q6 0 6 8q-6 -1 -6 -8Z', PC.gn), 1.6)
      + ln('M36 -60l8 5l8 -5', 1.6, SD)
      + hose('M-64 -74Q-82 -82 -76 -100', PC.cr) + f.lo + f.hi
      + at(-76, -102, 36, hammer()) + glove(-76, -102, 20)
      + at(-8, -88, 84, chisel()) + chip(18, -100, 10, PC.wh, 3) + chip(12, -76, -50, PC.wh, 3) + chip(20, -66, 40, PC.wh, 2.6)
      + hose('M-36 -76Q-22 -72 -10 -86', PC.cr) + glove(-9, -88, 80); };

  A.bricklayer = () => { const f = fig(-46, { tunic: PC.ye, legs: PC.bl, hat: cap(-46, PC.rd), mouth: 'grin',
      over: p('M-56 -66H-36L-29 -32Q-46 -27 -63 -32Z', PC.bl) + ln('M-55 -66L-52 -82M-37 -66L-40 -82', 3, PC.bl) + r(-50, -58, 8, 7, PC.ye, 1, 'stroke-width="1.8"') });
    const rows = [];
    for (let k = 0; k < 8; k++) { const x0 = k < 3 ? 10 : k < 6 ? 28 : 46, xs = []; for (let x = x0 + (k % 2 ? 9 : 0); x < 84; x += 18) xs.push(x); rows.push([-11 - k * 11, xs]); }
    return r(8, -35, 80, 35, ST) + r(26, -68, 62, 35, ST) + r(44, -90, 44, 24, ST)
      + thin(rows.map(([y, xs], k) => xs.map((x) => { const x1 = Math.min(x + 16, 86); return r(x, y, x1 - x, 9, BK, 1); }).join('') + (k % 2 ? r(k < 3 ? 10 : k < 6 ? 28 : 46, y, 7, 9, BK, 1) : '')).join(''), 2)
      + p('M-88 0Q-86 -14 -76 -13Q-68 -17 -64 0Z', ST) + r(-90, -2, 30, 4, W, 1, 'stroke-width="2"')
      + hose('M-60 -74Q-78 -74 -76 -62', PC.ye) + f.lo + f.hi
      + at(-78, -66, -10, r(-9, -6, 18, 11, BK, 1.5, 'stroke-width="2.4"')) + glove(-76, -58, 180)
      + at(-2, -52, 78, trowel() + p('M-5 -16Q-8 -26 0 -28Q7 -26 5 -16Z', ST, 'stroke-width="2"'))
      + hose('M-32 -76Q-18 -62 -6 -54', PC.ye) + glove(-3, -52, 90); };

  A.surveyor = () => { const cx = -30, f = fig(cx, { tunic: PC.nv, legs: PC.cr, belt: BR, hat: wideHat(cx, PC.br), stache: PC.dk, mouth: 'flat',
      pre: p(`M${cx - 6} -128Q${cx - 22} -146 ${cx - 30} -146Q${cx - 26} -132 ${cx - 14} -122Z`, PC.wh, 'stroke-width="2"'),
      face: thin(c(cx + 10, -100, 7.5, 'none') + ln(`M${cx + 14} -94Q${cx + 16} -84 ${cx + 10} -78`, 1.4), 2),
      over: p(`M${cx - 19} -34L${cx - 21} -24Q${cx} -18 ${cx + 21} -24L${cx + 19} -34Z`, PC.nv) + flat(BR, c(cx + 3, -70, 2, '') + c(cx + 4, -60, 2, '')) + at(cx - 12, -44, 28, r(-4, -14, 8, 26, PC.wh, 3, 'stroke-width="2"') + ln('M-4 -4h8', 1.6, PC.rd)) });
    const rod = [0, 1, 2, 3, 4, 5, 6].map((i) => r(-70.5, -126 + i * 17, 6, 17, i % 2 ? PC.wh : PC.rd)).join('') + p('M-70.5 -7h6l-3 7Z', IR, 'stroke-width="2"');
    return thin(rod, 2.2) + hose('M78 0V-30', W, 2.5) + p('M78 -30V-46L62 -38Z', PC.rd, 'stroke-width="2.2"')
      + hose(`M${cx - 14} -74Q-58 -72 -66 -62`, PC.nv) + f.lo + f.hi + glove(-67, -60, -90)
      + hose('M42 -74L24 0', W, 3) + hose('M42 -74L62 0', W, 3) + hose('M42 -74L44 0', WD, 3)
      + r(36, -84, 12, 12, BR, 2) + r(22, -98, 40, 12, BR, 5) + r(60, -101, 7, 18, BR, 2) + r(13, -96, 10, 8, PC.dk, 2) + r(32, -104, 18, 5, PC.cy, 2.5, 'stroke-width="2"') + c(41, -101.5, 1.5, '#fff', 'stroke="none"')
      + c(42, -78, 5, PC.cr, 'stroke-width="2"') + ln('M42 -78l2 -3', 1.6, PC.rd)
      + hose(`M${cx + 14} -76Q8 -70 26 -84`, PC.nv) + glove(29, -85, 60); };

  A.chiseler = () => { const f = fig(-50, { tunic: PC.or, legs: PC.br, apron: LE, hair: p('M-68 -100q-6 -8 0 -16q2 8 6 10Z', PC.wh, 'stroke-width="2"') + p('M-36 -114q4 -8 10 -4q-4 2 -4 8Z', PC.wh, 'stroke-width="2"'), mouth: 'tongue',
      face: ln('M-66 -112Q-48 -122 -31 -112', 3, LE) + thin(c(-54, -114, 6, PC.cy) + c(-40, -114, 6, PC.cy), 2.2) + ln('M-56 -116l3 -2M-42 -116l3 -2', 1.4, '#fff') });
    return p('M18 0V-84Q18 -114 48 -114Q78 -114 78 -84V0Z', ST) + p('M24 -6V-84Q24 -108 48 -108Q72 -108 72 -84V-6Z', SL, 'stroke-width="1.6"')
      + ln('M29 -76v-13l5 7l5 -7v13M44 -89l8 13M52 -89l-8 13M57 -89l5 13l5 -13M30 -54v-13M36 -54v-13M42 -67l8 13M50 -67l-8 13M55 -67l5 13l5 -13M30 -32v-13l8 13v-13', 2.6)
      + ln('M44 -45H68M44 -32H68M30 -23H68M30 -10H68', 1.3, SD) + speck([[70, -60], [28, -96], [66, -20]])
      + hose('M-64 -74Q-80 -82 -74 -100', PC.or) + f.lo + f.hi
      + at(-74, -102, 40, hammer()) + glove(-74, -102, 25)
      + at(-4, -40, 80, chisel()) + chip(16, -56, 20, ST, 3.5) + chip(8, -22, -40, ST, 3) + chip(20, -18, 70, ST, 2.6) + ln('M24 -50l-5 -5M22 -30l-6 3', 2.2)
      + hose('M-36 -76Q-26 -52 -8 -42', PC.or) + glove(-5, -40, 90); };

  A['arch-builder'] = () => { const cx = -58, f = fig(cx, { tunic: PC.bl, legs: PC.gn, belt: LE, beard: PC.or, mouth: 'smile',
      hat: p(`M${cx - 4} -122Q${cx - 20} -142 ${cx - 28} -142Q${cx - 26} -128 ${cx - 12} -116Z`, PC.ye, 'stroke-width="2"') + p(`M${cx - 18} -104Q${cx - 22} -124 ${cx + 2} -124Q${cx + 22} -124 ${cx + 20} -106Q${cx + 2} -112 ${cx - 18} -104Z`, PC.rd) + p(`M${cx - 18} -106q-8 8 -6 20l8 -14Z`, PC.rd, 'stroke-width="2.4"'),
      over: at(cx - 13, -44, -24, hose('M0 4V-16', W, 2.5) + r(-6, -22, 12, 7, IR, 1.5, 'stroke-width="2"')) });
    const ax = 46, ay = -52, ro = 38, ri = 23, pt = (rad, a) => `${(ax + rad * Math.cos(a)).toFixed(1)} ${(ay - rad * Math.sin(a)).toFixed(1)}`;
    let arch = '';
    for (let i = 0; i < 7; i++) { if (i === 3) continue; const a0 = Math.PI - i * Math.PI / 7, a1 = Math.PI - (i + 1) * Math.PI / 7; arch += p(`M${pt(ro, a0)}L${pt(ro, a1)}L${pt(ri, a1)}L${pt(ri, a0)}Z`, i % 2 ? SL : ST); }
    const pier = (x) => r(x, -52, 15, 52, ST) + ln(`M${x} -35h15M${x} -17h15`, 2);
    return r(27, -52, 5, 52, W) + r(60, -52, 5, 52, W) + p(`M${ax - ri} ${ay}A${ri} ${ri} 0 0 1 ${ax + ri} ${ay}Z`, WL) + ln(`M${ax} ${ay}V${ay - ri}M${ax} ${ay}L${ax - 16} ${ay - 16}M${ax} ${ay}L${ax + 16} ${ay - 16}`, 2.4, WD) + r(21, -56, 50, 7, W, 1.5)
      + pier(8) + pier(69) + arch
      + ln('M46 -112v10M41 -106l5 6l5 -6', 2.6)
      + hose(`M${cx - 14} -74Q-52 -48 -24 -62`, PC.bl) + f.lo + f.hi
      + at(-24, -70, 8, p('M-12 -13H12L7 13H-7Z', BR)) + ln('M-29 -76l10 2', 1.6, '#a87a1c')
      + glove(-13, -66, 100) + hose(`M${cx + 14} -76Q-40 -60 -36 -62`, PC.bl) + glove(-34, -60, 60); };

  const ROSTER = ['Sawyer', 'Joiner', 'Carver', 'Lumberjack', 'Wheelwright', 'Cooper', 'Fletcher', 'Thatcher', 'Glazier', 'Potter', 'Tiler', 'Brickmaker',
    'Mosaicist', 'Slater', 'Kilnhand', 'Plasterer', 'Stonecutter', 'Mason', 'Quarryman', 'Sculptor', 'Bricklayer', 'Surveyor', 'Chiseler', 'Arch-Builder'];
  const BY_ID = {};
  ROSTER.forEach((name, i) => { const entry = { name, draw: A[name.toLowerCase()] }; BY_ID['app' + String(i + 1).padStart(2, '0')] = entry; });
  const ids = Object.keys(BY_ID);
  const find = (id) => BY_ID[id] || BY_ID[ids[ROSTER.findIndex((n) => n.toLowerCase() === String(id).toLowerCase())]];

  root.ARCH_APPRENTICES = {
    ids,
    name: (id) => (find(id) ? find(id).name : String(id)),
    svg: (id) => {
      const e = find(id);
      const inner = e ? e.draw() : el(0, -40, 26, 36, PC.gy) + eye(-8, -50) + eye(8, -50);
      return `<svg viewBox="-90 -150 180 160" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${e ? e.name : 'Apprentice'}"><g stroke="#111" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${inner}</g></svg>`;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);

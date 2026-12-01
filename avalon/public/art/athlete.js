// Rubber-hose racer art kit (the approved "style 7" look): thick black ink, bold flat colours, pie eyes,
// hose limbs, white gloves. Every drawing is an original design; origin (0,0) is the ground between the feet.
(function (root) {
  const PC = { pk: '#ff2e88', sk: '#ffc49a', lg: '#3be04a', rd: '#ff2e3e', or: '#ff7a00', bl: '#1e4bff', ye: '#ffe600', cy: '#00d2ff',
    pu: '#a43cff', br: '#9a5a2b', gy: '#b9bcc7', wh: '#fff', dk: '#111', tl: '#00b89c', gn: '#0a9a4a', nv: '#232a8c', tn: '#e8b06a', cr: '#fff1d0' };
  const SOLE = 'M0 -108C16 -108 25 -96 24 -80C23 -68 16 -62 16 -50C16 -38 21 -32 20 -24C19 -15 10 -12 0 -12C-10 -12 -19 -15 -20 -24C-21 -34 -11 -40 -11 -52C-11 -62 -23 -68 -24 -82C-25 -97 -15 -108 0 -108Z';
  const eye = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="4.8" ry="7.2" fill="#fff"/><ellipse cx="${x + 1}" cy="${y + 1.6}" rx="2.7" ry="4.7" fill="#111" stroke="none"/><path d="M${x + 1} ${y + 1.6}l2.7-2.6v2.6z" fill="#fff" stroke="none"/>`;
  const hose = (d, c, w = 6) => `<path d="${d}" fill="none" stroke="#111" stroke-width="${w + 5}"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
  const glove = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-6 5Q0 12 6 5Z" fill="#fff"/><circle r="7.5" fill="#fff"/><path d="M-3 -1.5v-3.5M0 -2v-4M3 -1.5v-3.5" fill="none" stroke-width="1.6"/></g>`;
  const shoe = (x, y, c, rx = 11, ry = 6) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
  const starPts = (r1, r2, n = 5) => Array.from({ length: n * 2 }, (_, i) => { const a = Math.PI * i / n - Math.PI / 2, r = i % 2 ? r2 : r1; return (r * Math.cos(a)).toFixed(1) + ',' + (r * Math.sin(a)).toFixed(1); }).join(' ');
  // The three racers the user approved in the style sketch, kept as drawn.
  function approved(id) { const E = eye; let s, sc=1;
  if (id==='baby'){ const K=PC.sk;
    s=`<ellipse cx="-14" cy="-15" rx="10" ry="12" fill="${K}"/><ellipse cx="14" cy="-15" rx="10" ry="12" fill="${K}"/>
    <ellipse cx="-18" cy="-6" rx="12" ry="6.5" fill="${K}"/><ellipse cx="18" cy="-6" rx="12" ry="6.5" fill="${K}"/><path d="M-27 -9v3M-23 -10v3M23 -10v3M27 -9v3" stroke-width="1.6"/>
    ${hose('M-22 -56Q-40 -52 -38 -38',K,11)}<circle cx="-37" cy="-34" r="8" fill="${K}"/><path d="M-37 -50q-3 3 0 6" fill="none" stroke-width="2"/>
    <circle cx="0" cy="-44" r="27" fill="${K}"/><path d="M-2 -52q2 2 4 0" fill="none" stroke-width="2"/>
    <path d="M-27 -40Q-26 -19 -12 -16Q0 -13 12 -16Q26 -19 27 -40Q0 -32 -27 -40Z" fill="#fff"/>
    <rect x="-28" y="-42" width="9" height="9" rx="2" fill="${PC.pk}" transform="rotate(-14 -23 -38)"/><rect x="19" y="-42" width="9" height="9" rx="2" fill="${PC.pk}" transform="rotate(14 23 -38)"/>
    <path d="M-6 -27h10l-2 -3" fill="none" stroke="${PC.pk}" stroke-width="2.5"/>
    ${hose('M45 -86L52 -102',PC.ye,3)}<circle cx="54" cy="-110" r="10" fill="${PC.pk}"/><g fill="#fff" stroke="none"><circle cx="50" cy="-113" r="2.6"/><circle cx="57" cy="-108" r="2.6"/><circle cx="52" cy="-105" r="2"/><circle cx="57" cy="-115" r="1.8"/></g>
    ${hose('M22 -58Q40 -64 42 -80',K,11)}<circle cx="44" cy="-85" r="8" fill="${K}"/><path d="M38 -66q4 -2 6 2" fill="none" stroke-width="2"/>
    <circle cx="-25" cy="-84" r="6" fill="${K}"/><circle cx="25" cy="-84" r="6" fill="${K}"/><circle cx="0" cy="-86" r="25" fill="${K}"/>
    <path d="M-1 -110q-9 -4 -5 -12q6 -6 11 0q3 6 -3 7" fill="none" stroke-width="3.5"/>
    ${E(-9,-91)}${E(9,-91)}<circle cx="-16" cy="-78" r="4.5" fill="#ff7fb6" stroke="none"/><circle cx="16" cy="-78" r="4.5" fill="#ff7fb6" stroke="none"/>
    <path d="M0 -68m-5 5a5 5 0 1 0 10 0a5 5 0 1 0 -10 0" fill="none" stroke-width="6"/><path d="M0 -68m-5 5a5 5 0 1 0 10 0a5 5 0 1 0 -10 0" fill="none" stroke="${PC.pk}" stroke-width="2.5"/>
    <ellipse cx="0" cy="-71" rx="11" ry="6" fill="${PC.pk}"/><circle cx="0" cy="-71" r="3" fill="#fff" stroke-width="2"/>`; }
  else if (id==='legs'){ sc=.86;
    s=`<ellipse cx="-22" cy="-7" rx="14" ry="7.5" fill="${PC.rd}"/><ellipse cx="22" cy="-7" rx="14" ry="7.5" fill="${PC.rd}"/>
    <path d="M-34 -9q3 -6 9 -4M34 -9q-3 -6 -9 -4" fill="none" stroke="#fff" stroke-width="3"/><path d="M-35 -2h26M9 -2h26" stroke-width="3"/>
    ${hose('M-5 -112C-34 -90 14 -58 -16 -13',PC.lg,7)}${hose('M5 -112C34 -86 -10 -56 16 -13',PC.lg,7)}
    <path d="M-13 -125H13L14 -110Q7 -107 2 -113H-2Q-7 -107 -14 -110Z" fill="${PC.rd}"/>
    ${hose('M-14 -138Q-30 -134 -32 -118',PC.lg,5)}${glove(-32,-113,180)}${hose('M14 -142Q28 -150 30 -164',PC.lg,5)}${glove(30,-168,0)}
    <ellipse cx="0" cy="-141" rx="17" ry="16" fill="${PC.lg}"/><rect x="-17" y="-158" width="34" height="7" rx="3.5" fill="${PC.rd}"/>
    ${E(-6,-142)}${E(7,-142)}<path d="M-6 -131q6 4 12 0" fill="none" stroke-width="2.5"/>`; }
  else { sc=1.08; const legsArms=`${hose('M-7 -15Q-9 -9 -14 -7',PC.bl,5)}${hose('M7 -15Q9 -9 14 -7',PC.bl,5)}<ellipse cx="-17" cy="-5" rx="11" ry="6" fill="${PC.bl}"/><ellipse cx="17" cy="-5" rx="11" ry="6" fill="${PC.bl}"/>
      ${hose('M-20 -74Q-36 -78 -40 -90',PC.bl,5)}${glove(-41,-95,0)}${hose('M20 -58Q34 -52 38 -40',PC.bl,5)}${glove(39,-35,180)}`;
    const sole=(c,rim)=>`<path d="${SOLE}" transform="translate(4 4)" fill="#111"/><path d="${SOLE}" fill="${rim}"/><path d="${SOLE}" transform="translate(0 -60) scale(.82 .9) translate(0 60)" fill="${c}" stroke="none"/>`;
    const zig=y=>`<path d="M-26 ${y}l5 -4l5 4l5 -4l5 4l5 -4l5 4l5 -4l5 4l5 -4l5 4" fill="none" stroke="${PC.or}" stroke-width="3"/>`;
    s=`${legsArms}
    <g class="sideA">${sole(PC.or,'#c94f00')}<path d="M2 -100C11 -100 16 -93 16 -83" fill="none" stroke="#ffb066" stroke-width="3"/>
      ${hose('M-4 -100V-89M-4 -89Q-18 -80 -16 -58M-4 -89Q16 -82 21 -60',PC.bl,8)}<circle cx="-4" cy="-89" r="5.5" fill="${PC.bl}"/>
      ${E(-7,-42)}${E(7,-42)}<path d="M-8 -31Q0 -21 8 -31Z" fill="#111"/></g>
    <g class="sideB" opacity="0"><g transform="scale(-1 1)">${sole(PC.ye,'#e0a800')}<g clip-path="url(#s7sole)">${zig(-96)}${zig(-84)}${zig(-72)}</g>
      <g fill="${PC.bl}"><circle cx="-4" cy="-89" r="4.5"/><circle cx="-13" cy="-58" r="4"/><circle cx="18" cy="-60" r="4"/></g></g>
      ${E(-7,-42)}<path d="M3 -42q4 -5 8 0" fill="none" stroke-width="3"/><path d="M-8 -31Q0 -23 8 -31Z" fill="#111"/><path d="M-3 -28q3 8 6 0" fill="${PC.pk}" stroke-width="2"/></g>`; }
    return { s, sc }; }
  const K = { PC, E: eye, eye, hose, glove, shoe, starPts };
  const APPROVED = { bigbaby: 'baby', longlegs: 'legs', flipflop: 'flip' };
  const PARTS = (root.MA_ART_PARTS = root.MA_ART_PARTS || {});
  function fallback(id) {
    return `<ellipse cx="0" cy="-40" rx="26" ry="36" fill="${PC.gy}"/>${eye(-8, -50)}${eye(8, -50)}<text y="-20" text-anchor="middle" font-size="9" stroke="none" fill="#111">${id}</text>`;
  }
  function draw(id) {
    let d = APPROVED[id] ? approved(APPROVED[id]) : PARTS[id] ? PARTS[id](K) : fallback(id);
    if (typeof d === 'string') d = { s: d, sc: 1 };
    return d;
  }
  // Inner markup for one racer. `bob` adds the idle squash; `delay` de-syncs neighbours.
  function racer(id, o = {}) {
    const d = draw(id);
    return `<g transform="scale(${d.sc || 1})" stroke="#111" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><g class="${o.bob === false ? '' : 'bob'}" style="animation-delay:-${o.delay || 0}s">${d.s}</g></g>`;
  }
  const defs = () => `<clipPath id="s7sole"><path d="${SOLE}"/></clipPath>`;
  root.MAArt = { racer, draw, defs, K, has: (id) => !!(APPROVED[id] || PARTS[id]) };
})(typeof window !== 'undefined' ? window : globalThis);

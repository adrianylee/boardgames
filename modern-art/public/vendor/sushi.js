// Card illustrations for Kaiten Party. Each value is the inner markup of an
// SVG with viewBox="0 0 100 80" and a transparent background.

const INK = '#1f2a2e';
const RICE = '#fffaf0';
const g = (s) => `<g stroke="${INK}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">${s}</g>`;
const shadow = (rx = 32, cy = 70, cx = 50) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="5" fill="${INK}" fill-opacity=".22" stroke="none"/>`;
const shine = (d) => `<path d="${d}" fill="#fff" fill-opacity=".65" stroke="none"/>`;
const lines = (d, color, w = 2.5) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"/>`;

const riceBlock =
  `<rect x="20" y="40" width="60" height="27" rx="13" fill="${RICE}"/>` +
  lines('M30 59h4M44 62h4M60 58h4M68 62h3', '#e3d7bd', 2);
const DRAPE = 'M15 46 Q15 25 50 24 Q85 25 85 46 Q83 53 74 50 Q50 45 26 50 Q17 53 15 46Z';
const nigiri = (topping) => g(shadow(32, 70) + riceBlock + topping);
const band = (x, w) =>
  `<rect x="${x}" y="22" width="${w}" height="46" rx="2" fill="${INK}"/>` +
  `<rect x="${x + 2}" y="26" width="2" height="38" fill="#4a5c63" stroke="none"/>`;

const roll = (outer, ring, inner, centre) =>
  g(
    shadow(30, 68) +
      `<path d="M21 34 V48 A29 20 0 0 0 79 48 V34Z" fill="${outer}"/>` +
      `<ellipse cx="50" cy="34" rx="29" ry="20" fill="${outer}"/>` +
      `<ellipse cx="50" cy="34" rx="${ring[0]}" ry="${ring[1]}" fill="${inner}"/>` +
      centre
  );

const gyoza = (tx, ty) =>
  `<g transform="translate(${tx} ${ty})">` +
  `<path d="M6 54 Q8 28 32 25 Q56 28 58 54 Q32 62 6 54Z" fill="#d38f3f"/>` +
  `<path d="M10 49 Q12 31 32 28 Q52 31 54 49 Q32 45 10 49Z" fill="#f8e6c2" stroke="none"/>` +
  lines('M20 33q3 4 1 9M32 29q3 5 1 10M44 33q3 4 1 9', '#c9a46a', 2.4) +
  shine('M14 44 Q16 34 24 31 Q19 38 18 45Z') +
  `</g>`;

const onigiri = (body, nori, extra = '') => g(shadow(30, 71) + body + nori + extra);
const sesame = (pts) => pts.map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="1.6" ry="1" fill="${INK}" stroke="none"/>`).join('');

const sparkle = (x, y, r, fill = '#fff59d') =>
  `<path d="M${x} ${y - r} Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r}Z" fill="${fill}" stroke-width="2"/>`;

export const ART = {
  'nigiri-egg': nigiri(
    `<path d="${DRAPE}" fill="#ffd54a"/>` +
      lines('M24 36q10-5 20-4M58 31q10 0 18 5', '#f0b429', 2.5) +
      band(44, 12) +
      shine('M21 40 Q22 31 32 28 Q26 34 25 41Z')
  ),
  'nigiri-salmon': nigiri(
    `<path d="${DRAPE}" fill="#ff8a65"/>` +
      lines('M29 30q6 8 3 19M43 27q6 10 3 20M57 27q6 10 3 20M70 30q5 8 3 18', '#ffd3c2', 3) +
      shine('M20 41 Q21 31 30 28 Q25 35 24 42Z')
  ),
  'nigiri-squid': nigiri(
    `<path d="${DRAPE}" fill="#f6f3ec"/>` +
      lines('M28 31l9 13M40 28l10 16M53 27l10 17M66 29l9 14M30 46l10-15M43 45l10-17M56 45l10-16', '#c9c1b2', 2) +
      shine('M20 41 Q21 31 30 28 Q25 35 24 42Z')
  ),
  eel: nigiri(
    `<path d="M15 47 Q14 27 50 25 Q86 27 85 47 Q83 53 74 50 Q62 46 50 50 Q38 46 26 50 Q17 53 15 47Z" fill="#7a3f22"/>` +
      lines('M26 34q4 6 2 12M38 30q4 7 2 14M62 30q4 7 2 14M74 34q4 6 2 12', '#4a2312', 2.2) +
      `<path d="M20 40 Q22 31 34 29 Q27 35 25 41Z" fill="#c9773d" stroke="none"/>` +
      band(46, 9) +
      `<ellipse cx="32" cy="38" rx="1.8" ry="1" fill="#fff" stroke="none"/><ellipse cx="68" cy="36" rx="1.8" ry="1" fill="#fff" stroke="none"/><ellipse cx="60" cy="42" rx="1.8" ry="1" fill="#fff" stroke="none"/>`
  ),
  maki: roll(
    INK,
    [23, 15.5],
    RICE,
    `<path d="M40 28 H54 V38 H40Z" fill="#ffd54a" stroke-width="2"/>` +
      `<path d="M52 26 Q62 24 62 33 Q62 41 52 41Z" fill="#8fc93a" stroke-width="2"/>` +
      `<path d="M38 34 Q38 26 47 27 Q56 28 55 36 Q54 42 46 42 Q38 41 38 34Z" fill="#ff8a65" stroke-width="2"/>` +
      `<path d="M26 50 Q36 60 50 60" fill="none" stroke="#4a5c63" stroke-width="2.5"/>`
  ),
  uramaki: roll(
    RICE,
    [14, 9.5],
    INK,
    `<ellipse cx="50" cy="34" rx="10.5" ry="7" fill="#ff8a65"/>` +
      `<path d="M50 34 L58 29 Q62 33 58 38Z" fill="#8fc93a" stroke-width="1.8"/>` +
      `<ellipse cx="50" cy="34" rx="3" ry="2" fill="#ffd3c2" stroke="none"/>` +
      sesame([[30, 26], [38, 20], [62, 20], [70, 27], [72, 40], [64, 47], [36, 47], [27, 40], [50, 18], [30, 54], [42, 60], [58, 60], [70, 54]]) +
      `<path d="M28 28 Q34 20 44 18" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="3"/>`
  ),
  temaki: g(
    shadow(18, 72, 52) +
      `<path d="M20 30 Q50 16 82 26 L55 73 Q51 76 48 71Z" fill="#141c1f"/>` +
      `<path d="M26 32 Q22 6 40 4 Q54 6 53 32Z" fill="#ff8a65"/>` +
      lines('M34 12q3 8 2 17M44 9q3 9 2 20', '#ffd3c2', 2.5) +
      `<rect x="57" y="3" width="11" height="30" rx="3" fill="#8fc93a" transform="rotate(14 60 19)"/>` +
      `<path d="M17 34 Q19 22 32 24 Q40 17 52 22 Q64 16 72 24 Q84 22 85 32Z" fill="${RICE}"/>` +
      `<path d="M18 35 Q50 26 84 30 L55 73 Q51 76 48 71Z" fill="${INK}"/>` +
      `<path d="M30 40 Q48 34 66 35" fill="none" stroke="#4a5c63" stroke-width="3"/>`
  ),
  dumpling: g(shadow(40, 70) + gyoza(6, 10) + gyoza(36, 12)),
  edamame: g(
    shadow(36, 68) +
      `<ellipse cx="80" cy="62" rx="6" ry="5" fill="#c3e57d" stroke-width="2"/>` +
      `<path d="M12 52 Q10 39 24 40 Q32 33 40 40 Q48 33 56 40 Q64 33 72 40 Q86 40 86 50 Q84 58 72 56 Q64 62 56 56 Q48 62 40 56 Q32 62 24 56 Q12 58 12 52Z" fill="#8fc93a"/>` +
      `<path d="M86 48 q6 -2 7 -7" fill="none"/>` +
      `<circle cx="32" cy="48" r="6" fill="#c3e57d" stroke-width="2"/><circle cx="48" cy="48" r="6" fill="#c3e57d" stroke-width="2"/><circle cx="64" cy="48" r="6" fill="#c3e57d" stroke-width="2"/>` +
      shine('M29 46 a3 3 0 0 1 4 -2 a4 4 0 0 0 -3 3Z') +
      shine('M45 46 a3 3 0 0 1 4 -2 a4 4 0 0 0 -3 3Z') +
      shine('M61 46 a3 3 0 0 1 4 -2 a4 4 0 0 0 -3 3Z')
  ),
  'onigiri-circle': onigiri(
    `<circle cx="50" cy="40" r="27" fill="${RICE}"/>`,
    `<path d="M38 47 H62 V64 Q50 69 38 64Z" fill="${INK}"/>`,
    shine('M30 34 Q32 22 44 18 Q36 26 35 35Z')
  ),
  'onigiri-triangle': onigiri(
    `<path d="M50 11 Q57 11 61 19 L82 57 Q86 68 74 68 L26 68 Q14 68 18 57 L39 19 Q43 11 50 11Z" fill="${RICE}"/>`,
    `<path d="M37 48 H63 V68 H37Z" fill="${INK}"/>`,
    shine('M36 32 L44 18 Q46 15 49 15 Q44 22 40 34Z')
  ),
  'onigiri-square': onigiri(
    `<rect x="25" y="16" width="50" height="51" rx="11" fill="${RICE}"/>`,
    `<path d="M41 16 H59 V67 H41Z" fill="${INK}"/>`,
    shine('M29 32 Q29 21 38 20 Q33 25 33 33Z')
  ),
  'onigiri-rectangle': onigiri(
    `<rect x="12" y="24" width="76" height="42" rx="11" fill="${RICE}"/>`,
    `<path d="M12 38 H88 V52 H12Z" fill="${INK}"/>`,
    shine('M17 34 Q18 28 26 28 Q21 31 21 35Z') + sesame([[30, 30], [56, 29], [72, 59], [40, 59]])
  ),
  miso: g(
    shadow(30, 71) +
      `<rect x="38" y="62" width="24" height="7" rx="2" fill="#5e2219"/>` +
      `<path d="M16 36 Q18 66 50 66 Q82 66 84 36Z" fill="#8e3324"/>` +
      `<ellipse cx="50" cy="36" rx="34" ry="10" fill="#c98a4b"/>` +
      `<ellipse cx="50" cy="38" rx="26" ry="6" fill="#d9a066" stroke="none"/>` +
      `<rect x="34" y="31" width="8" height="7" rx="1.5" fill="${RICE}" stroke-width="2"/>` +
      `<rect x="52" y="34" width="8" height="7" rx="1.5" fill="${RICE}" stroke-width="2"/>` +
      `<rect x="61" y="29" width="7" height="6" rx="1.5" fill="${RICE}" stroke-width="2"/>` +
      `<circle cx="46" cy="40" r="2.6" fill="#b5e06a" stroke="#4f8a1e" stroke-width="1.6"/><circle cx="26" cy="36" r="2.6" fill="#b5e06a" stroke="#4f8a1e" stroke-width="1.6"/><circle cx="72" cy="38" r="2.6" fill="#b5e06a" stroke="#4f8a1e" stroke-width="1.6"/>` +
      `<path d="M22 46 Q26 58 38 62" fill="none" stroke="#c8604c" stroke-width="3"/>`
  ),
  sashimi: g(
    shadow(40, 70) +
      `<ellipse cx="50" cy="56" rx="42" ry="12" fill="#e9f0f4"/>` +
      `<ellipse cx="50" cy="55" rx="32" ry="7" fill="#d6e1e8" stroke="none"/>` +
      `<path d="M18 52 Q20 30 40 22 Q34 40 26 56Z" fill="#5aa83a"/>` +
      `<rect x="26" y="24" width="18" height="32" rx="7" fill="#ff8a65" transform="rotate(18 35 40)"/>` +
      `<rect x="41" y="22" width="18" height="33" rx="7" fill="#e0435a" transform="rotate(18 50 38)"/>` +
      `<rect x="56" y="24" width="18" height="32" rx="7" fill="#ff8a65" transform="rotate(18 65 40)"/>` +
      lines('M34 30q-4 8-2 18M64 30q-4 8-2 18', '#ffd3c2', 2.6) +
      shine('M46 28 q4 -3 8 -2 q-4 2 -6 6Z') +
      `<ellipse cx="78" cy="56" rx="5" ry="3.5" fill="#8fc93a" stroke-width="2"/>`
  ),
  tempura: g(
    shadow(38, 70) +
      `<path d="M66 20 L82 6 Q90 14 80 26Z" fill="#ff6f4a"/>` +
      `<path d="M14 54 Q12 34 36 26 Q56 18 70 20 Q76 26 68 31 Q48 36 32 56 Q22 64 14 54Z" fill="#f2b84b"/>` +
      `<path d="M72 36 L90 28 Q94 38 82 44Z" fill="#ff6f4a"/>` +
      `<path d="M22 66 Q22 48 44 40 Q62 32 74 35 Q80 42 70 46 Q54 50 42 66 Q32 74 22 66Z" fill="#f6c45a"/>` +
      `<circle cx="28" cy="44" r="2.4" fill="#ffe29a" stroke="none"/><circle cx="40" cy="34" r="2.4" fill="#ffe29a" stroke="none"/><circle cx="54" cy="27" r="2" fill="#ffe29a" stroke="none"/><circle cx="34" cy="58" r="2.4" fill="#ffe29a" stroke="none"/><circle cx="48" cy="47" r="2.4" fill="#ffe29a" stroke="none"/><circle cx="62" cy="40" r="2" fill="#ffe29a" stroke="none"/>` +
      `<circle cx="22" cy="50" r="1.6" fill="#d9902a" stroke="none"/><circle cx="44" cy="31" r="1.6" fill="#d9902a" stroke="none"/><circle cx="30" cy="64" r="1.6" fill="#d9902a" stroke="none"/><circle cx="56" cy="44" r="1.6" fill="#d9902a" stroke="none"/>`
  ),
  tofu: g(
    shadow(36, 70) +
      `<ellipse cx="50" cy="60" rx="40" ry="11" fill="#e9f0f4"/>` +
      `<path d="M22 36 L36 26 L80 26 L66 36Z" fill="${RICE}"/>` +
      `<path d="M66 36 L80 26 L80 52 L66 62Z" fill="#e8dfc8"/>` +
      `<rect x="22" y="36" width="44" height="26" fill="#f6efde"/>` +
      `<circle cx="38" cy="31" r="2.6" fill="#b5e06a" stroke="#4f8a1e" stroke-width="1.6"/><circle cx="58" cy="29" r="2.6" fill="#b5e06a" stroke="#4f8a1e" stroke-width="1.6"/><circle cx="66" cy="32" r="2.4" fill="#b5e06a" stroke="#4f8a1e" stroke-width="1.6"/>` +
      `<path d="M44 26 q4 -6 8 -2 q2 4 -4 6Z" fill="#e0a070" stroke-width="1.6"/><path d="M28 34 q2 -6 8 -4 q0 4 -6 5Z" fill="#d48a5c" stroke-width="1.6"/><path d="M62 24 q5 -5 9 0 q-3 4 -8 2Z" fill="#e8b48a" stroke-width="1.6"/>` +
      shine('M26 40 h5 v16 h-5Z')
  ),
  chopsticks: g(
    shadow(34, 68) +
      `<path d="M36 52 Q36 42 43 42 Q50 46 57 42 Q64 42 64 52 Q64 58 50 58 Q36 58 36 52Z" fill="#dfe9f3"/>` +
      `<path d="M41 52 h18" fill="none" stroke="#4b5ea8" stroke-width="2.5"/>` +
      `<path d="M11.5 54.9 L84.7 17.3 L87.3 22.7 L12.5 57.1Z" fill="#d49a5a"/>` +
      `<path d="M70.1 24.9 L76 21.9 L78.2 26.7 L72.3 29.5Z" fill="#e8504a" stroke-width="1.8"/>` +
      `<path d="M14.5 63.2 L87.7 25.6 L90.3 31 L15.5 65.4Z" fill="#c4874a"/>` +
      `<path d="M73.1 33.2 L79 30.2 L81.2 35 L75.3 37.8Z" fill="#e8504a" stroke-width="1.8"/>`
  ),
  spoon: g(
    shadow(34, 70) +
      `<path d="M14 50 Q14 34 34 34 Q50 34 56 42 L84 24 Q92 21 92 28 L62 54 Q56 66 36 66 Q14 66 14 50Z" fill="#fdfdfb"/>` +
      `<ellipse cx="35" cy="50" rx="16" ry="10" fill="#dde6ee" stroke-width="2"/>` +
      `<path d="M64 42 L84 29" fill="none" stroke="#4b5ea8" stroke-width="3"/>` +
      shine('M24 46 Q28 42 34 42 Q28 45 26 50Z')
  ),
  menu: g(
    shadow(34, 71) +
      `<path d="M18 20 L50 13 L50 67 L18 70Z" fill="#f3e3c0"/>` +
      `<path d="M50 13 L82 20 L82 70 L50 67Z" fill="#fff6e0"/>` +
      `<path d="M18 20 L50 13 L50 20 L18 27Z" fill="#e8504a" stroke-width="2"/>` +
      `<path d="M50 13 L82 20 L82 27 L50 20Z" fill="#e8504a" stroke-width="2"/>` +
      `<rect x="24" y="36" width="16" height="7" rx="3" fill="${RICE}" stroke-width="2"/><path d="M23 37 Q24 31 32 31 Q40 31 41 37Z" fill="#ff8a65" stroke-width="2"/>` +
      `<circle cx="32" cy="55" r="7" fill="${INK}" stroke-width="2"/><circle cx="32" cy="55" r="4.5" fill="${RICE}" stroke="none"/><circle cx="32" cy="55" r="2" fill="#ff8a65" stroke="none"/>` +
      `<path d="M66 30 L74 44 L58 44Z" fill="${RICE}" stroke-width="2"/><rect x="63" y="38" width="6" height="6" fill="${INK}" stroke="none"/>` +
      lines('M57 51h18M57 57h14M57 63h16', '#c9b48a', 2.5)
  ),
  takeout: g(
    shadow(38, 71) +
      `<g transform="rotate(-12 44 16)"><rect x="12" y="10" width="64" height="12" rx="3" fill="#e8504a"/><path d="M17 16 H71" fill="none" stroke="#ffd54a" stroke-width="2.5"/></g>` +
      `<path d="M16 38 Q20 30 28 32 Q32 26 40 30 L40 40 L16 40Z" fill="${RICE}"/>` +
      `<path d="M42 40 L42 30 Q48 25 54 30 L54 40Z" fill="#8fc93a"/>` +
      `<rect x="56" y="28" width="12" height="12" rx="3" fill="#ffd54a"/><rect x="69" y="30" width="14" height="10" rx="3" fill="#ff8a65"/>` +
      `<rect x="12" y="38" width="76" height="28" rx="4" fill="#2e2e38"/>` +
      `<path d="M16 44 H84" fill="none" stroke="#e8504a" stroke-width="3"/>` +
      `<circle cx="50" cy="55" r="5" fill="none" stroke="#ffd54a" stroke-width="2.5"/>`
  ),
  tea: g(
    shadow(26, 71) +
      lines('M42 22 q-6 -6 0 -11 q6 -5 0 -10M56 22 q-6 -6 0 -11 q6 -5 0 -10', '#fff', 3) +
      `<path d="M28 28 L72 28 L67 66 Q50 71 33 66Z" fill="#7fae86"/>` +
      `<path d="M30 44 L70 44 L69 52 L31 52Z" fill="#4f8a68" stroke-width="2"/>` +
      `<circle cx="40" cy="48" r="1.8" fill="#fffaf0" stroke="none"/><circle cx="50" cy="48" r="1.8" fill="#fffaf0" stroke="none"/><circle cx="60" cy="48" r="1.8" fill="#fffaf0" stroke="none"/>` +
      `<ellipse cx="50" cy="28" rx="22" ry="5.5" fill="#c6d86a"/>` +
      shine('M33 33 L37 33 L36 62 L34 61Z')
  ),
  wasabi: g(
    shadow(34, 70) +
      `<path d="M10 58 Q20 30 52 28 Q80 28 92 52 Q70 66 40 66 Q20 66 10 58Z" fill="#4f9a3a"/>` +
      lines('M14 58 Q50 52 88 52M40 56l-8-10M58 54l6-12M74 53l8-8', '#7cc457', 2.2) +
      `<path d="M32 56 Q26 44 40 42 Q42 30 52 30 Q60 26 60 36 Q74 38 68 54 Q50 60 32 56Z" fill="#8fc93a"/>` +
      `<circle cx="44" cy="50" r="1.5" fill="#6d9f28" stroke="none"/><circle cx="58" cy="48" r="1.5" fill="#6d9f28" stroke="none"/><circle cx="50" cy="42" r="1.5" fill="#6d9f28" stroke="none"/>` +
      shine('M40 46 Q42 38 48 36 Q44 41 44 47Z')
  ),
  soy: g(
    shadow(24, 71) +
      `<path d="M41 26 L59 26 L60 34 Q72 44 71 56 Q70 68 50 68 Q30 68 29 56 Q28 44 40 34Z" fill="#5b3a29"/>` +
      shine('M35 48 Q36 40 42 37 Q39 44 39 52Z') +
      `<path d="M60 16 L74 10 L75 15 L62 21Z" fill="#e8504a"/>` +
      `<rect x="38" y="12" width="24" height="16" rx="4" fill="#e8504a"/>` +
      `<rect x="41" y="15" width="3" height="10" fill="#ff8a80" stroke="none"/>`
  ),
  special: g(
    shadow(40, 70) +
      `<rect x="10" y="58" width="80" height="8" rx="4" fill="#b0bec5"/>` +
      `<path d="M16 59 Q16 24 50 24 Q84 24 84 59Z" fill="#cfd8dc"/>` +
      `<path d="M24 52 Q24 34 40 29" fill="none" stroke="#fff" stroke-width="4"/>` +
      `<circle cx="50" cy="20" r="5" fill="#b0bec5"/>` +
      sparkle(80, 16, 9) +
      sparkle(22, 18, 5)
  ),
  pudding: g(
    shadow(36, 70) +
      `<ellipse cx="50" cy="63" rx="38" ry="8" fill="#e3f2fd"/>` +
      `<path d="M30 30 L70 30 Q73 30 74 34 L80 60 Q80 64 76 64 L24 64 Q20 64 20 60 L26 34 Q27 30 30 30Z" fill="#ffd54a"/>` +
      `<path d="M28 33 Q28 26 50 25 Q72 26 72 33 L73 39 Q70 44 66 40 Q62 48 58 40 Q50 44 44 40 Q38 47 34 40 Q30 44 27 40Z" fill="#8b4a1f"/>` +
      shine('M28 48 L30 40 Q33 46 31 58 L27 58Z') +
      `<ellipse cx="44" cy="28.5" rx="7" ry="1.8" fill="#c27a3e" stroke="none"/>` +
      `<path d="M50 25 Q52 16 60 14 Q60 22 50 25Z" fill="#8fc93a" stroke-width="2"/>`
  ),
  greentea: g(
    shadow(32, 71) +
      `<circle cx="36" cy="40" r="14" fill="#a8cf6a"/>` +
      `<circle cx="64" cy="40" r="14" fill="#9ec660"/>` +
      `<circle cx="50" cy="28" r="14" fill="#b4d877"/>` +
      shine('M42 24 Q44 18 50 17 Q46 21 46 26Z') +
      shine('M27 37 Q29 31 34 30 Q31 34 31 39Z') +
      `<path d="M18 44 Q20 68 50 68 Q80 68 82 44Z" fill="#f5f0e6"/>` +
      `<path d="M21 52 Q50 58 79 52" fill="none" stroke="#4b5ea8" stroke-width="3"/>`
  ),
  'fruit-watermelon': g(
    shadow(34, 70) +
      `<path d="M50 10 Q53 10 55 13 L86 54 Q50 76 14 54 L45 13 Q47 10 50 10Z" fill="#43a047"/>` +
      `<path d="M50 14 L81 54 Q50 70 19 54Z" fill="#eaf7c6" stroke="none"/>` +
      `<path d="M50 15 L78 51 Q50 65 22 51Z" fill="#ff4d6d" stroke="none"/>` +
      `<ellipse cx="44" cy="40" rx="1.6" ry="2.6" fill="${INK}" stroke="none"/><ellipse cx="56" cy="40" rx="1.6" ry="2.6" fill="${INK}" stroke="none"/><ellipse cx="50" cy="30" rx="1.6" ry="2.6" fill="${INK}" stroke="none"/><ellipse cx="38" cy="50" rx="1.6" ry="2.6" fill="${INK}" stroke="none"/><ellipse cx="62" cy="50" rx="1.6" ry="2.6" fill="${INK}" stroke="none"/><ellipse cx="50" cy="52" rx="1.6" ry="2.6" fill="${INK}" stroke="none"/>` +
      shine('M44 22 L48 18 L38 38 L36 36Z')
  ),
  'fruit-pineapple': g(
    shadow(34, 71) +
      `<path d="M44 22 Q38 6 30 4 Q34 14 40 24Z" fill="#4f9a3a"/>` +
      `<path d="M56 22 Q62 6 70 4 Q66 14 60 24Z" fill="#4f9a3a"/>` +
      `<path d="M50 22 Q50 6 50 2 Q56 12 54 24Z" fill="#6fb544"/>` +
      `<path d="M50 16 Q54 16 56 20 L80 56 L20 56 L44 20 Q46 16 50 16Z" fill="#fff0a8"/>` +
      `<path d="M50 20 L56 30 L44 30Z" fill="#fffbe0" stroke="none"/>` +
      lines('M50 32 V52M40 36 L34 52M60 36 L66 52', '#f0b429', 2.5) +
      `<path d="M18 56 H82 L79 67 H21Z" fill="#8a5a24"/>` +
      lines('M28 57l5 9M40 57l5 9M52 57l5 9M64 57l5 9M33 57l-5 9M45 57l-5 9M57 57l-5 9M69 57l-5 9', '#7a5220', 1.6)
  ),
  'fruit-orange': g(
    shadow(36, 70) +
      `<path d="M12 56 A38 38 0 0 1 88 56Z" fill="#ff9800"/>` +
      `<path d="M18 56 A32 32 0 0 1 82 56Z" fill="#fff3e0" stroke="none"/>` +
      `<path d="M21 56 A29 29 0 0 1 79 56Z" fill="#ffb74d" stroke="none"/>` +
      lines('M50 56 V28M50 56 L30 36M50 56 L70 36M50 56 L23 48M50 56 L77 48', '#fff3e0', 2.5) +
      `<path d="M12 56 H88" fill="none"/>` +
      shine('M18 50 Q20 36 30 28 Q24 38 23 50Z')
  ),
};

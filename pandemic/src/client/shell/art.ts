// Inline SVG for the shell: banner icons, brand mark, and the landing hero globe.
const svg = (body: string, size = 20, extra = ''): string =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${body}</svg>`;

const ICONS = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 13.2A8.5 8.5 0 1 1 10.8 3a6.8 6.8 0 0 0 10.2 10.2z"/>',
  sound: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  soundOff: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6M21 9l-5 6"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  musicOff: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/><path d="M3 3l18 18"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9.2 9.3a2.9 2.9 0 0 1 5.6 1c0 1.9-2.8 2.4-2.8 4.2M12 17.6h.01"/>',
  exit: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  crown: '<path d="m3 8 4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
} as const;
export type IconName = keyof typeof ICONS;
export const icon = (name: IconName, size = 20): string => svg(ICONS[name], size);

/** Small globe with two infection dots, for the banner brand mark. */
export const brandMark = (): string => `
<svg viewBox="0 0 34 34" width="34" height="34" aria-hidden="true">
  <rect width="34" height="34" rx="9" fill="var(--accent)"/>
  <circle cx="17" cy="17" r="10" fill="none" stroke="#fff" stroke-width="1.8"/>
  <ellipse cx="17" cy="17" rx="4.2" ry="10" fill="none" stroke="#fff" stroke-width="1.3" opacity=".75"/>
  <path d="M7 17h20M9 11.5h16M9 22.5h16" stroke="#fff" stroke-width="1.1" opacity=".6"/>
  <circle cx="21.5" cy="12.5" r="2.6" fill="#fff"/><circle cx="12.5" cy="21" r="2" fill="#fff" opacity=".85"/>
</svg>`;

// Disease colours, matching the board. Pulsing dots sit roughly where those diseases start on the real map.
const DOTS: ReadonlyArray<[number, number, string, number]> = [
  [118, 128, 'var(--blue)', 0], [168, 158, 'var(--blue)', 1.1], [286, 118, 'var(--blue)', 2.2],
  [184, 266, 'var(--yellow)', 0.6], [274, 214, 'var(--yellow)', 1.7], [262, 158, 'var(--black)', 0.3],
  [318, 152, 'var(--black)', 2.5], [332, 134, 'var(--red)', 1.4], [342, 176, 'var(--red)', 0.9],
];

export function heroGlobe(): string {
  const routes = [[0, 1], [1, 3], [1, 5], [5, 2], [2, 6], [6, 7], [7, 8], [5, 4], [4, 3]]
    .map(([a, b]) => {
      const p = DOTS[a!]!, q = DOTS[b!]!;
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2 - 22;
      return `<path d="M${p[0]} ${p[1]} Q${mx} ${my} ${q[0]} ${q[1]}" class="route"/>`;
    }).join('');
  const dots = DOTS.map(([x, y, c, d]) => `
    <g style="--c:${c};--d:${d}s" transform="translate(${x} ${y})">
      <circle class="ring r1" r="8"/><circle class="ring r2" r="8"/><circle class="core" r="5.5"/>
    </g>`).join('');
  return `
<svg class="globe" viewBox="0 0 420 420" role="img" aria-label="A globe with pulsing infection markers">
  <defs>
    <radialGradient id="ocean" cx="38%" cy="32%" r="80%"><stop offset="0" stop-color="#27506f"/><stop offset=".55" stop-color="#12304a"/><stop offset="1" stop-color="#07141f"/></radialGradient>
    <radialGradient id="shade" cx="32%" cy="28%" r="85%"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>
    <clipPath id="disc"><circle cx="210" cy="210" r="190"/></clipPath>
  </defs>
  <circle class="halo" cx="210" cy="210" r="205"/>
  <circle cx="210" cy="210" r="190" fill="url(#ocean)"/>
  <g clip-path="url(#disc)">
    <g class="grid" fill="none">
      <ellipse cx="210" cy="210" rx="190" ry="60"/><ellipse cx="210" cy="210" rx="190" ry="125"/>
      <ellipse cx="210" cy="210" rx="60" ry="190"/><ellipse cx="210" cy="210" rx="125" ry="190"/><path d="M20 210h380M210 20v380"/>
    </g>
    <g class="land">
      <path d="M62 128c14-42 84-52 126-32 22 10 14 42-4 62-12 20-20 36-44 32-26-8-62-18-78-62z"/>
      <path d="M148 226c28-12 62 4 62 38 0 36-22 66-38 76-18-18-24-62-24-114z"/>
      <path d="M238 104c28-18 62-8 74 14-12 22-44 16-64 10z"/>
      <path d="M244 158c36-10 72 6 70 44-4 46-30 92-50 96-22-26-34-76-20-140z"/>
      <path d="M298 118c34-12 72 8 68 46-8 24-40 22-56 4z"/>
      <path d="M326 262c14-6 34 2 36 18-14 10-32 8-36-18z"/>
    </g>
    <g fill="none">${routes}</g>
    ${dots}
  </g>
  <circle cx="210" cy="210" r="190" fill="url(#shade)"/>
  <circle cx="210" cy="210" r="190" fill="none" stroke="var(--outline)" stroke-width="2"/>
</svg>`;
}

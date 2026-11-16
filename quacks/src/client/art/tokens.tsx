import { memo } from 'react';
import type { CSSProperties } from 'react';
import type { Color } from '../../game/data.ts';
import { COLOR_NAMES } from '../../game/data.ts';
import { ARTWORK } from './manifest.ts';

const rg = (id: string, stops: [number, string][], cx = .38, cy = .32, r = .85) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</radialGradient>`;

export const CHIP: Record<Color, { a: string; b: string; o: string }> = {
  orange: { a: '#FFE2BF', b: '#FFA24A', o: '#C85A12' },
  white: { a: '#FFFFFF', b: '#E6E1F4', o: '#9389B8' },
  green: { a: '#DDFBD2', b: '#78D46E', o: '#2F8A3B' },
  blue: { a: '#D9EAFF', b: '#74A9F7', o: '#2E5BB8' },
  red: { a: '#FFE0DC', b: '#FF7466', o: '#B8282A' },
  yellow: { a: '#FFF7CF', b: '#FFD54F', o: '#C48C0A' },
  purple: { a: '#F1E4FF', b: '#B88CF2', o: '#6A3BB0' },
  black: { a: '#7A6F98', b: '#332B48', o: '#15111F' },
  loco: { a: '#E4FADC', b: '#8EDB88', o: '#3A9A4A' },
};

export function artDefs() {
  let defs = '';
  for (const k of Object.keys(CHIP) as Color[]) defs += rg(`cb-${k}`, [[0, CHIP[k].a], [.75, CHIP[k].b], [1, CHIP[k].b]], .35, .28, .9);
  defs += rg('pk', [[0, '#FFC27A'], [.65, '#FF8A2A'], [1, '#E0601A']]);
  defs += rg('berry', [[0, '#D8E7FF'], [.55, '#7FA3EE'], [1, '#4A68C4']]);
  defs += rg('spb', [[0, '#B8F59A'], [.7, '#54BE4C'], [1, '#2F8A3B']]);
  defs += rg('bone', [[0, '#FFFFFF'], [.7, '#E7E3FA'], [1, '#BDB5E6']]);
  defs += rg('cap', [[0, '#FF9B8C'], [.65, '#FF4A3C'], [1, '#D02A2A']]);
  defs += rg('mand', [[0, '#FFE29A'], [.7, '#FFAE3A'], [1, '#EE8420']]);
  defs += rg('ghost', [[0, '#FFFFFF'], [.6, '#E2CCFF'], [1, '#BE97F2']]);
  defs += rg('wing', [[0, '#C9B5FF'], [.6, '#8C68E8'], [1, '#5A3BB8']], .5, .5, .7);
  defs += rg('petal', [[0, '#FFF0F6'], [.55, '#FFA3C8'], [1, '#F2639A']], .5, .85, .95);
  defs += rg('fluff', [[0, '#FFFFFF'], [1, '#D9CCF2']]);
  defs += rg('gold', [[0, '#FFF6C2'], [.6, '#FFD34D'], [1, '#D69A12']]);
  defs += rg('bottle', [[0, '#FFD6F0'], [.5, '#FF6EC4'], [1, '#C21E8A']], .4, .4, .7);
  defs += '<linearGradient id="gem" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFB3C4"/><stop offset=".5" stop-color="#FF3D6E"/><stop offset="1" stop-color="#B80F3E"/></linearGradient>';
  return defs;
}

function face(x: number, y: number, s: number, { eyes = 'open', mouth = 'smile', blush = true }: { eyes?: 'open' | 'happy'; mouth?: 'smile' | 'w' | 'open' | 'o'; blush?: boolean } = {}) {
  let g = '';
  const ex = 7 * s;
  for (const sx of [-1, 1]) {
    const cx = x + sx * ex;
    g += eyes === 'open'
      ? `<g class="blink"><ellipse cx="${cx}" cy="${y}" rx="${3.3 * s}" ry="${4.3 * s}" fill="#2B1840"/><circle cx="${cx + 1.2 * s}" cy="${y - 1.7 * s}" r="${1.5 * s}" fill="#fff"/><circle cx="${cx - 1.1 * s}" cy="${y + 1.6 * s}" r="${.7 * s}" fill="#fff"/></g>`
      : `<path d="M${cx - 3.2 * s} ${y + s}q${3.2 * s} ${-4.4 * s} ${6.4 * s} 0" stroke="#2B1840" stroke-width="${1.9 * s}" fill="none" stroke-linecap="round"/>`;
  }
  if (blush) g += `<ellipse cx="${x - 12 * s}" cy="${y + 4.5 * s}" rx="${3.6 * s}" ry="${2.1 * s}" fill="#FF7FA8" opacity=".55"/><ellipse cx="${x + 12 * s}" cy="${y + 4.5 * s}" rx="${3.6 * s}" ry="${2.1 * s}" fill="#FF7FA8" opacity=".55"/>`;
  const my = y + 5 * s;
  if (mouth === 'smile') g += `<path d="M${x - 3 * s} ${my}q${3 * s} ${3.4 * s} ${6 * s} 0" stroke="#2B1840" stroke-width="${1.7 * s}" fill="none" stroke-linecap="round"/>`;
  if (mouth === 'w') g += `<path d="M${x - 4.4 * s} ${my}q${2.2 * s} ${2.8 * s} ${4.4 * s} 0q${2.2 * s} ${2.8 * s} ${4.4 * s} 0" stroke="#2B1840" stroke-width="${1.6 * s}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (mouth === 'open') g += `<path d="M${x - 3.6 * s} ${my - .6 * s}q${3.6 * s} ${7 * s} ${7.2 * s} 0z" fill="#B3304E" stroke="#2B1840" stroke-width="${1.4 * s}" stroke-linejoin="round"/>`;
  if (mouth === 'o') g += `<ellipse cx="${x}" cy="${my + s}" rx="${2.2 * s}" ry="${2.8 * s}" fill="#B3304E" stroke="#2B1840" stroke-width="${1.3 * s}"/>`;
  return g;
}

export const sparkle = (x: number, y: number, s: number, c = '#fff', cls = 'twinkle') =>
  `<path class="${cls}" d="M${x} ${y - s}Q${x + s * .18} ${y - s * .18} ${x + s} ${y}Q${x + s * .18} ${y + s * .18} ${x} ${y + s}Q${x - s * .18} ${y + s * .18} ${x - s} ${y}Q${x - s * .18} ${y - s * .18} ${x} ${y - s}z" fill="${c}"/>`;

export function scallop(R: number, n: number, bulge: number) {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2 - Math.PI / 2;
    const x = R * Math.cos(a), y = R * Math.sin(a);
    d += i ? `A${bulge} ${bulge} 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)}` : `M${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return `${d}z`;
}
const CHIP_PATH = scallop(42, 11, 13.5);
const INNER_PATH = scallop(35, 11, 11.2);
const S = 'stroke-linejoin="round" stroke-linecap="round"';

const ART: Record<Color, () => string> = {
  orange: () => `<path d="M2-20c0-7 3-12 8-14" stroke="#4F8A24" stroke-width="5.5" fill="none" ${S}/><path d="M7-28c7-7 18-5 21 2-8 4-16 3-21-2z" fill="#86D05A" stroke="#3E7A1C" stroke-width="2.2" ${S}/><g stroke="#B5480E" stroke-width="2.6" ${S}><ellipse cx="-15" cy="5" rx="16" ry="20" fill="url(#pk)"/><ellipse cx="15" cy="5" rx="16" ry="20" fill="url(#pk)"/><ellipse cx="0" cy="4" rx="15" ry="23" fill="url(#pk)"/></g><ellipse cx="-17" cy="-5" rx="3.5" ry="7" fill="#fff" opacity=".45" transform="rotate(22 -17 -5)"/>${face(0, 6, 1, { eyes: 'happy', mouth: 'w' })}`,
  white: () => `<path d="M18-22c4-6 8-8 12-8" stroke="#8C6A3A" stroke-width="2.4" fill="none" ${S}/>${sparkle(31, -31, 6, '#FFD34D')}<path d="M-4-22c-9-7-20-6-24 1 9 4 18 4 24-1z" fill="#8ED46A" stroke="#3E7A1C" stroke-width="2" ${S}/><g stroke="#3550A8" stroke-width="2.4"><circle cx="-14" cy="-6" r="14" fill="url(#berry)"/><circle cx="14" cy="-8" r="14" fill="url(#berry)"/><circle cx="0" cy="11" r="18" fill="url(#berry)"/></g><ellipse cx="-19" cy="-11" rx="3.4" ry="2.2" fill="#fff" opacity=".8"/><ellipse cx="9" cy="-13" rx="3.4" ry="2.2" fill="#fff" opacity=".8"/><ellipse cx="-8" cy="1" rx="4" ry="2.6" fill="#fff" opacity=".75"/>${face(0, 12, .85, { mouth: 'o' })}<path d="M15 4q2 4 0 6q-2-2 0-6z" fill="#9FD8FF" stroke="#3550A8" stroke-width="1"/>`,
  green: () => `<g stroke="#235F28" stroke-width="4.2" fill="none" ${S}><path d="M-20-2q-12-10-18-4"/><path d="M-22 8q-14-2-18 6"/><path d="M-18 18q-10 6-12 14"/><path d="M20-2q12-10 18-4"/><path d="M22 8q14-2 18 6"/><path d="M18 18q10 6 12 14"/></g><circle cx="0" cy="5" r="25" fill="url(#spb)" stroke="#2F8A3B" stroke-width="2.6"/><path d="M-9-19q-3-8 3-10M9-19q3-8-3-10" stroke="#235F28" stroke-width="2.4" fill="none" ${S}/><ellipse cx="-11" cy="-8" rx="5" ry="3" fill="#fff" opacity=".5" transform="rotate(-30 -11 -8)"/>${face(0, 4, 1.15, { mouth: 'w' })}`,
  blue: () => `${sparkle(-28, -26, 5, '#BFE3FF')}${sparkle(30, -14, 4, '#BFE3FF')}<path d="M-24 2c-3-20 10-32 24-32s27 12 24 32c-1 8-6 12-12 14v5c0 3-3 5-6 4h-12c-3 1-6-1-6-4v-5c-6-2-11-6-12-14z" fill="url(#bone)" stroke="#3B3F9A" stroke-width="2.6" ${S}/><path d="M-4 8l4 9 4-9z" fill="#FFC94D" stroke="#B8860B" stroke-width="1.6" ${S}/><g class="blink"><ellipse cx="-10" cy="-2" rx="7.5" ry="8.5" fill="#2A2A6E"/><ellipse cx="10" cy="-2" rx="7.5" ry="8.5" fill="#2A2A6E"/><circle cx="-8.5" cy="-4" r="3" fill="#8FD3FF"/><circle cx="11.5" cy="-4" r="3" fill="#8FD3FF"/><circle cx="-11" cy="1" r="1.3" fill="#fff"/><circle cx="9" cy="1" r="1.3" fill="#fff"/></g><ellipse cx="-17" cy="8" rx="3.6" ry="2" fill="#FF8FB8" opacity=".55"/><ellipse cx="17" cy="8" rx="3.6" ry="2" fill="#FF8FB8" opacity=".55"/><path d="M-6 22v-3M0 22v-3M6 22v-3" stroke="#3B3F9A" stroke-width="1.8" ${S}/><path d="M-14-22c4-5 9-7 14-7" stroke="#fff" stroke-width="3.2" fill="none" ${S} opacity=".9"/>`,
  red: () => `<path d="M-11 0c-2 12-1 24 1 32h20c2-8 3-20 1-32z" fill="#FFF6EA" stroke="#B07A54" stroke-width="2.4" ${S}/>${face(0, 15, .75, { mouth: 'open' })}<path d="M-34 4c-3-24 14-36 34-36s37 12 34 36c-20 6-48 6-68 0z" fill="url(#cap)" stroke="#A31C22" stroke-width="2.6" ${S}/><g fill="#FFF8F0"><ellipse cx="-15" cy="-14" rx="6.5" ry="5.4"/><ellipse cx="9" cy="-21" rx="5.4" ry="4.4"/><ellipse cx="20" cy="-5" rx="5.4" ry="4.6"/><ellipse cx="-25" cy="-1" rx="3.8" ry="3.2"/><ellipse cx="1" cy="-6" rx="3.8" ry="3.2"/></g><path d="M-22-20c6-8 14-11 22-11" stroke="#fff" stroke-width="3.4" fill="none" ${S} opacity=".55"/>`,
  yellow: () => `<path d="M0-18c-4-10-12-16-20-16 2 8 8 14 20 16z" fill="#8ED46A" stroke="#3E7A1C" stroke-width="2" ${S}/><path d="M0-18c4-10 12-16 20-16-2 8-8 14-20 16z" fill="#A2E07A" stroke="#3E7A1C" stroke-width="2" ${S}/><path d="M0-18c-2-8 0-16 4-21 3 6 2 15-4 21z" fill="#7CC456" stroke="#3E7A1C" stroke-width="2" ${S}/><path d="M-24 12c-6 0-10 4-11 8M24 12c6 0 10 4 11 8M-8 28l-3 8M8 28l3 8" stroke="#C0661A" stroke-width="3.4" fill="none" ${S}/><path d="M0-20c-17 0-27 12-27 25 0 14 11 23 27 23s27-9 27-23c0-13-10-25-27-25z" fill="url(#mand)" stroke="#C0661A" stroke-width="2.6"/><ellipse cx="-14" cy="-6" rx="4" ry="6.5" fill="#fff" opacity=".45" transform="rotate(30 -14 -6)"/>${face(0, 4, 1.05, { mouth: 'open' })}`,
  purple: () => `${sparkle(26, -26, 5, '#fff')}<path d="M-26 28v-24c0-20 12-32 26-32s26 12 26 32v24q-5-6-9 0t-8 0t-9 0t-8 0t-9 0q-4-6-9 0z" fill="url(#ghost)" stroke="#7A4CC4" stroke-width="2.6" ${S}/><path d="M-26 6q-9-2-12 6 6 2 12-1M26 6q9-2 12 6-6 2-12-1" fill="#EBDDFF" stroke="#7A4CC4" stroke-width="2.2" ${S}/><ellipse cx="-11" cy="-15" rx="5" ry="8" fill="#fff" opacity=".7" transform="rotate(25 -11 -15)"/>${face(0, 2, 1.15, { mouth: 'o' })}`,
  black: () => `<g stroke="#D9CCFF" stroke-width="2" fill="none" ${S}><path d="M-4-20q-6-12-14-14"/><path d="M4-20q6-12 14-14"/></g><circle cx="-18" cy="-34" r="3" fill="#FFD3EC"/><circle cx="18" cy="-34" r="3" fill="#FFD3EC"/><g stroke="#2A1F4A" stroke-width="2.2" ${S}><path d="M-6-8c-10-18-34-18-37-2-2 12 16 18 37 10z" fill="url(#wing)"/><path d="M6-8c10-18 34-18 37-2 2 12-16 18-37 10z" fill="url(#wing)"/><path d="M-5 6c-14 0-25 9-21 20 4 7 16 3 21-10z" fill="#B28CF7"/><path d="M5 6c14 0 25 9 21 20-4 7-16 3-21-10z" fill="#B28CF7"/></g><g fill="#FF8DC2"><circle cx="-25" cy="-9" r="5.5"/><circle cx="25" cy="-9" r="5.5"/><circle cx="-15" cy="17" r="3.6"/><circle cx="15" cy="17" r="3.6"/></g><ellipse cx="0" cy="14" rx="7" ry="13" fill="#E6DCFA" stroke="#2A1F4A" stroke-width="2"/><circle cx="0" cy="-6" r="13" fill="url(#fluff)" stroke="#2A1F4A" stroke-width="2.2"/>${face(0, -6, .72, { mouth: 'smile' })}`,
  loco: () => `<path d="M-30 20c10-14 22-16 30-10M30 24c-8-14-20-18-28-12" fill="#76C964" stroke="#2F7A2A" stroke-width="2.2" ${S}/><g stroke="#D2477E" stroke-width="2.2">${[0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-19" rx="12.5" ry="17" fill="url(#petal)" transform="rotate(${a})"/>`).join('')}</g><circle r="14" fill="url(#gold)" stroke="#C48C0A" stroke-width="2.2"/>${face(0, -1, .72, { eyes: 'happy', mouth: 'smile' })}${sparkle(28, -28, 5, '#FFF3A8')}`,
};

const cache = new Map<string, string>();
/** Inner SVG markup for a chip in a -50..50 viewBox. */
export function chipMarkup(color: Color, value: number | '' = '') {
  const k = `${color}:${value}`;
  let markup = cache.get(k);
  if (markup) return markup;
  const c = CHIP[color];
  const image = ARTWORK.tokens[color];
  const art = image ? `<image href="${image}" x="-46" y="-46" width="92" height="92"/>`
    : `<path d="${CHIP_PATH}" fill="${c.o}" transform="translate(0 3.5)"/><path d="${CHIP_PATH}" fill="url(#cb-${color})" stroke="${c.o}" stroke-width="3.2" stroke-linejoin="round"/><path d="${INNER_PATH}" fill="none" stroke="#fff" stroke-opacity="${color === 'black' ? .18 : .6}" stroke-width="2"/><g transform="scale(.86) translate(-2 -3)">${ART[color]()}</g><path d="M-30-22q10-17 30-20" stroke="#fff" stroke-opacity=".8" stroke-width="4.2" fill="none" stroke-linecap="round"/>`;
  markup = art + (value !== '' && color !== 'loco'
    ? `<text x="27" y="37" text-anchor="middle" font-family="Fredoka,sans-serif" font-weight="700" font-size="30" fill="#fff" stroke="${c.o}" stroke-width="6.5" paint-order="stroke" stroke-linejoin="round">${value}</text>` : '');
  cache.set(k, markup);
  return markup;
}

export const Token = memo(function Token({ color, value, size = 40, className, style, title, noTip }: {
  color: Color; value?: number; size?: number; className?: string; style?: CSSProperties; title?: string; noTip?: boolean;
}) {
  const label = title ?? `${COLOR_NAMES[color]}${value && color !== 'loco' ? ` ${value}` : ''}`;
  return <svg className={`token ${className ?? ''}`} style={style} width={size} height={size} viewBox="-50 -50 100 100" overflow="visible"
    role="img" aria-label={label} data-tip={noTip ? undefined : `${color}:${value ?? 1}`} dangerouslySetInnerHTML={{ __html: chipMarkup(color, value ?? '') }} />;
});

/** Global gradient definitions referenced by every chip and the cauldron. Mount once. */
export function ArtDefs() {
  return <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
    <defs dangerouslySetInnerHTML={{ __html: artDefs() }} />
  </svg>;
}

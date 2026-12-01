import type { RoleId } from '../../engine/types.ts';
import type { EventId } from '../../legacy/ids.ts';
import { microbeMarkup } from './microbes.ts';
import { EVENT_GOLD, ROLE_COLOUR, inkOn } from './palette.ts';

// Every glyph is markup for a 0 0 100 100 box. Faces and icons compose them.

const r1 = (n: number): string => String(Math.round(n * 10) / 10);

export const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function starPoints(cx: number, cy: number, ro: number, ri: number, n: number): string {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? ri : ro;
    const a = (i * Math.PI) / n;
    pts.push(`${r1(cx + r * Math.sin(a))},${r1(cy - r * Math.cos(a))}`);
  }
  return pts.join(' ');
}

export const diseaseGlyph = microbeMarkup;

export function skullGlyph(): string {
  const eye = (cx: number) => `M${cx - 9} 48a9 9 0 1 0 18 0a9 9 0 1 0-18 0Z`;
  return (
    `<path fill="currentColor" fill-rule="evenodd" d="M50 8C28 8 15 24 15 43c0 12 6 21 15 25v14c0 3 2 5 5 5h30c3 0 5-2 5-5V68c9-4 15-13 15-25C85 24 72 8 50 8Z` +
    `${eye(35)}${eye(65)}M50 54l-7 11h14ZM39 74h4v13h-4ZM48 74h4v13h-4ZM57 74h4v13h-4Z"/>`
  );
}

const lobe = (theta: number): string => {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const cx = 50 + 15 * Math.sin(rad(theta));
  const cy = 50 - 15 * Math.cos(rad(theta));
  const r = 19;
  const pt = (phi: number) => `${r1(cx + r * Math.sin(rad(phi)))} ${r1(cy - r * Math.cos(rad(phi)))}`;
  return `M${pt(theta - 128)}A${r} ${r} 0 1 1 ${pt(theta + 128)}`;
};

export function biohazardGlyph(colour: string, hole: string): string {
  return (
    `<g fill="none" stroke="${colour}" stroke-linecap="round" stroke-width="8">` +
    `<path d="${lobe(0)}"/><path d="${lobe(120)}"/><path d="${lobe(240)}"/></g>` +
    `<circle cx="50" cy="50" r="11" fill="${colour}"/><circle cx="50" cy="50" r="5" fill="${hole}"/>`
  );
}

export function medCross(colour: string): string {
  return `<path fill="${colour}" d="M41 14h18v27h27v18H59v27H41V59H14V41h27Z"/>`;
}

export function roleGlyph(role: RoleId): string {
  const c = ROLE_COLOUR[role];
  const k = inkOn(c);
  const line = `fill="none" stroke="${k}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`;
  let g: string;
  switch (role) {
    case 'contingencyPlanner':
      g = `<rect x="30" y="24" width="40" height="52" rx="5" ${line}/><polygon points="${starPoints(50, 50, 14, 6, 5)}" fill="${k}"/>`;
      break;
    case 'dispatcher':
      g = `<path d="M50 26V74M26 50H74M42 34l8-8 8 8M42 66l8 8 8-8M34 42l-8 8 8 8M66 42l8 8-8 8" ${line}/>`;
      break;
    case 'medic':
      g = `<path fill="${k}" d="M43 24h14v19h19v14H57v19H43V57H24V43h19Z"/>`;
      break;
    case 'operationsExpert':
      g = `<path d="M26 74V48l24-20 24 20v26Z" ${line}/><path d="M42 74V58h16v16" ${line}/>`;
      break;
    case 'quarantineSpecialist':
      g = `<path d="M50 24l22 8v18c0 14-10 22-22 28-12-6-22-14-22-28V32Z" ${line}/><circle cx="50" cy="50" r="9" ${line}/><path d="M44 56l12-12" ${line}/>`;
      break;
    case 'researcher':
      g = `<circle cx="44" cy="44" r="16" ${line}/><path d="M56 56l18 18" ${line} stroke-width="8"/>`;
      break;
    case 'scientist':
      g = `<path d="M42 24h16M44 24v18L30 68q-3 8 5 8h30q8 0 5-8L56 42V24" ${line}/><path d="M36 60h28" ${line}/>`;
      break;
    case 'generalist':
      g = `<polygon points="${starPoints(50, 52, 26, 11, 5)}" fill="${k}"/>`;
      break;
  }
  return `<circle cx="50" cy="50" r="46" fill="${c}" stroke="${role === 'scientist' ? '#5b6270' : 'rgba(0,0,0,.45)'}" stroke-width="4"/>${g}`;
}

const INK = EVENT_GOLD.ink;
const SHINE = '#fff6d0';

export function eventGlyph(e: EventId): string {
  switch (e) {
    case 'airlift':
      return (
        `<path d="M12 22h76M50 22v12" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>` +
        `<path d="M64 46l26-8v10l-26 8Z" fill="${INK}"/><circle cx="90" cy="38" r="6" fill="none" stroke="${INK}" stroke-width="3.5"/>` +
        `<ellipse cx="44" cy="50" rx="27" ry="16" fill="${INK}"/><path d="M22 47c2-8 10-12 18-12v14H22Z" fill="${SHINE}"/>` +
        `<path d="M18 76h56M32 64l-3 12M58 64l3 12" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`
      );
    case 'forecast':
      return (
        `<path d="M26 88c0-10 10-16 24-16s24 6 24 16Z" fill="${INK}"/>` +
        `<circle cx="50" cy="44" r="29" fill="${INK}"/>` +
        `<g fill="none" stroke="${SHINE}" stroke-width="2.6" opacity=".9"><circle cx="50" cy="44" r="20"/><circle cx="50" cy="44" r="11"/></g>` +
        `<path d="M50 44L68 30" stroke="#7dffa0" stroke-width="4" stroke-linecap="round"/>` +
        `<circle cx="62" cy="52" r="3.4" fill="#7dffa0"/><circle cx="38" cy="36" r="3" fill="#7dffa0"/>` +
        `<path d="M30 28a24 24 0 0 1 12-9" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".8"/>`
      );
    case 'governmentGrant':
      return (
        `<polygon points="42,12 8,32 76,32" fill="${INK}"/>` +
        `<g fill="${INK}"><rect x="12" y="36" width="9" height="30"/><rect x="28" y="36" width="9" height="30"/><rect x="44" y="36" width="9" height="30"/><rect x="60" y="36" width="9" height="30"/><rect x="6" y="68" width="70" height="9" rx="2"/></g>` +
        `<circle cx="74" cy="72" r="20" fill="${SHINE}" stroke="${INK}" stroke-width="4"/>` +
        `<path d="M62 78V70l12-9 12 9v8Z" fill="${INK}"/><path d="M74 66v8M70 70h8" stroke="${SHINE}" stroke-width="3" stroke-linecap="round"/>`
      );
    case 'oneQuietNight':
      return (
        `<path d="M62 12A38 38 0 1 0 88 66A30 30 0 0 1 62 12Z" fill="${INK}"/>` +
        `<polygon points="${starPoints(74, 28, 8, 3.4, 4)}" fill="${INK}"/><polygon points="${starPoints(86, 48, 5, 2.2, 4)}" fill="${INK}"/>` +
        `<path d="M50 74h14l-14 12h14" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`
      );
    case 'resilientPopulation':
      return (
        `<polygon points="50,6 66,24 56,24 56,34 44,34 44,24 34,24" fill="${INK}"/>` +
        `<g fill="${INK}"><circle cx="50" cy="48" r="9"/><path d="M34 88q0-30 16-30t16 30Z"/>` +
        `<circle cx="22" cy="58" r="6.5"/><path d="M9 88q0-22 13-22t13 22Z"/>` +
        `<circle cx="78" cy="58" r="6.5"/><path d="M65 88q0-22 13-22t13 22Z"/></g>`
      );
    default:
      return `<polygon points="${starPoints(50, 52, 40, 17, 5)}" fill="${INK}"/>`;
  }
}

/** wrap glyph markup into a standalone SVG string */
export function svgMarkup(inner: string, viewBox: string, w: number, h: number = w, extra = ''): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${w}" height="${h}" ${extra}>${inner}</svg>`;
}

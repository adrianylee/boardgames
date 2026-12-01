import { CITY_BY_ID } from '../../data/map.ts';
import type { CityId, Disease } from '../../data/map.ts';
import type { RoleId } from '../../engine/types.ts';
import type { EventId } from '../../legacy/ids.ts';
import { biohazardGlyph, eventGlyph, roleGlyph, skullGlyph, svgMarkup } from './glyphs.ts';
import { type CureStatus, cureMarkerInner, microbeMarkup, prohibition } from './microbes.ts';
import { EVENT_GOLD } from './palette.ts';
import { LAND_PATH, MAP_H, MAP_W, project } from './project.ts';

export function parseSvg(markup: string): SVGElement {
  const t = document.createElement('template');
  t.innerHTML = markup;
  return t.content.firstElementChild as SVGElement;
}

export interface MiniMapOpts {
  width?: number;
  /** dot and ring colour */
  colour?: string;
}

/** inner markup (no svg wrapper) of the mini map in a 360 x 140 box */
export function miniMapInner(city: CityId, colour = '#ffe14a'): string {
  const c = CITY_BY_ID[city];
  const { x, y } = project(c.lon, c.lat);
  const grid: string[] = [];
  for (let lon = -120; lon <= 120; lon += 60) grid.push(`M${project(lon, 0).x} 0V${MAP_H}`);
  for (const lat of [60, 30, 0, -30]) grid.push(`M0 ${project(0, lat).y}H${MAP_W}`);
  return (
    `<rect width="${MAP_W}" height="${MAP_H}" fill="#0b2740"/>` +
    `<path d="${grid.join('')}" stroke="#2a5a80" stroke-width=".8" fill="none" opacity=".7"/>` +
    `<path d="${LAND_PATH}" fill="#3f7a96" stroke="#7fc4dd" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="none" stroke="${colour}" stroke-width="2.6" opacity=".9">` +
    `<animate attributeName="r" values="7;17;7" dur="2.4s" repeatCount="indefinite"/>` +
    `<animate attributeName="opacity" values=".95;.15;.95" dur="2.4s" repeatCount="indefinite"/></circle>` +
    `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9.5" fill="${colour}" opacity=".28"/>` +
    `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="${colour}" stroke="#fff" stroke-width="2"/>`
  );
}

export function miniMap(city: CityId, opts: MiniMapOpts = {}): SVGElement {
  const w = opts.width ?? 180;
  const h = Math.round((w * MAP_H) / MAP_W);
  const svg = parseSvg(svgMarkup(miniMapInner(city, opts.colour), `0 0 ${MAP_W} ${MAP_H}`, w, h, 'role="img" style="display:block;border-radius:4px"'));
  svg.setAttribute('aria-label', `World map, ${CITY_BY_ID[city].name} highlighted`);
  return svg;
}

const icon = (inner: string, size: number, label: string, extra = ''): SVGElement => {
  const svg = parseSvg(svgMarkup(inner, '0 0 100 100', size, size, `role="img" aria-label="${label}" ${extra}`));
  return svg;
};

export const microbeIcon = (d: Disease, size = 32): SVGElement => icon(microbeMarkup(d), size, `${d} disease`);
export const diseaseIcon = microbeIcon;

/** the microbe with the do-not-enter sign over it, for an eradicated disease next to its cube supply */
export const eradicatedMicrobeIcon = (d: Disease, size = 32): SVGElement => icon(microbeMarkup(d) + prohibition(), size, `${d} disease eradicated`);

/** svg source of a top banner cure marker; scales crisply from 28 to 120 px */
export function cureMarkerMarkup(d: Disease, status: CureStatus, size = 40): string {
  return svgMarkup(cureMarkerInner(d, status), '0 0 100 100', size, size, `role="img" aria-label="${d} disease ${status}" data-status="${status}" data-disease="${d}"`);
}

export const cureMarker = (d: Disease, status: CureStatus, size = 40): SVGElement => parseSvg(cureMarkerMarkup(d, status, size));
export const roleIcon = (role: RoleId, size = 32): SVGElement => icon(roleGlyph(role), size, `${role} role`);

export function eventIcon(e: EventId, size = 32): SVGElement {
  const inner = `<circle cx="50" cy="50" r="47" fill="${EVENT_GOLD.base}" stroke="${EVENT_GOLD.dark}" stroke-width="4"/><g transform="translate(15 15) scale(.7)">${eventGlyph(e)}</g>`;
  return icon(inner, size, `${e} event`);
}

export const skullIcon = (size = 32): SVGElement => icon(skullGlyph(), size, 'death', 'style="color:#e8eaf0"');

export const biohazardIcon = (size = 32, colour = '#3ddc6a'): SVGElement => icon(biohazardGlyph(colour, '#0c1a10'), size, 'epidemic');

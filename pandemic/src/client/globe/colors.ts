// Globe palette. Disease hues follow the card palette, brightened for a dark sea; players use the shared role colours.
import type { Disease } from '../../data/map.ts';
import type { RoleId } from '../../engine/types.ts';
import { DISEASE_STYLE, ROLE_COLOUR } from '../cards/palette.ts';

export interface DiseaseGlow {
  /** marker and cube body */
  fill: string;
  /** outline, pulse rings and glows: always bright enough to read on the navy sea */
  glow: string;
  /** cube top face */
  top: string;
  /** cube shaded side */
  side: string;
}

export const DISEASE_GLOW: Readonly<Record<Disease, DiseaseGlow>> = {
  blue: { fill: '#3a86ff', glow: '#7fb6ff', top: '#9cc8ff', side: DISEASE_STYLE.blue.base },
  yellow: { fill: '#ffd21f', glow: '#ffe066', top: '#fff2a6', side: '#c79a00' },
  black: { fill: '#30323d', glow: '#e6ebf5', top: '#5d6070', side: '#15161c' },
  red: { fill: '#ff3b3b', glow: '#ff8080', top: '#ff9d96', side: DISEASE_STYLE.red.base },
};

export const roleColour = (role: RoleId): string => ROLE_COLOUR[role];

/** Accepts a disease name or any CSS colour. */
export function colourOf(c: string | undefined, fallback: string): string {
  if (!c) return fallback;
  return c in DISEASE_GLOW ? DISEASE_GLOW[c as Disease].glow : c;
}

export type ContinentId = 'northAmerica' | 'southAmerica' | 'europe' | 'africa' | 'asia' | 'oceania' | 'antarctica';

/** One family (deep teal-slate), each continent nudged in hue and lightness. */
export const CONTINENT_FILL: Readonly<Record<ContinentId, { fill: string; edge: string }>> = {
  northAmerica: { fill: '#1d5a78', edge: '#6fd6ff' },
  southAmerica: { fill: '#1b6a6a', edge: '#6ff0e0' },
  europe: { fill: '#2b4f86', edge: '#8cc2ff' },
  africa: { fill: '#2a6457', edge: '#7ff0c4' },
  asia: { fill: '#22577f', edge: '#7ad8ff' },
  oceania: { fill: '#2d5f73', edge: '#8ee6ff' },
  antarctica: { fill: '#557f99', edge: '#cdeeff' },
};

export const SEA = { deep: '#040f22', mid: '#071b38', grid: 'rgba(90, 200, 255, 0.10)' };
export const ROUTE = { base: '#6fe6ff', hot: '#e6fdff' };

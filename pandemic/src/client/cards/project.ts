import { LAND } from './land.ts';

/** mini map viewBox: equirectangular, latitudes 84 to -56 */
export const MAP_W = 360;
export const MAP_H = 140;
const LAT_TOP = 84;
const LAT_BOTTOM = -56;

export function project(lon: number, lat: number): { x: number; y: number } {
  return {
    x: ((lon + 180) / 360) * MAP_W,
    y: ((LAT_TOP - lat) / (LAT_TOP - LAT_BOTTOM)) * MAP_H,
  };
}

const r1 = (n: number): string => String(Math.round(n * 10) / 10);

/** one SVG path `d` for all continents */
export const LAND_PATH: string = LAND.map((poly) => {
  const pts = poly.map(([lon, lat]) => {
    const { x, y } = project(lon, lat);
    return `${r1(x)} ${r1(y)}`;
  });
  return `M${pts.join('L')}Z`;
}).join('');

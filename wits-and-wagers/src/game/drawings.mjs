export const DRAWING_GRID = 63;
export const MAX_DRAWING_POINTS = 460;
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function encodeDrawing(strokes) {
  return strokes.map((stroke) => stroke.map(([x, y]) => alphabet[x] + alphabet[y]).join('')).join('.');
}

export function decodeDrawing(encoded) {
  if (!validDrawing(encoded) || !encoded) return [];
  return encoded.split('.').map((stroke) => Array.from({ length: stroke.length / 2 },
    (_, i) => [alphabet.indexOf(stroke[2 * i]), alphabet.indexOf(stroke[2 * i + 1])]));
}

export function validDrawing(encoded) {
  if (encoded === '') return true;
  if (typeof encoded !== 'string' || encoded.length > MAX_DRAWING_POINTS * 2 + 80) return false;
  if (!/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(encoded)) return false;
  const strokes = encoded.split('.');
  return strokes.every((stroke) => stroke.length % 2 === 0) &&
    strokes.reduce((sum, stroke) => sum + stroke.length / 2, 0) <= MAX_DRAWING_POINTS;
}

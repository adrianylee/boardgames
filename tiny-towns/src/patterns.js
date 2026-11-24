import { SIZE } from './content.js';

const normalize = cells => {
  const minR = Math.min(...cells.map(c => c.r));
  const minC = Math.min(...cells.map(c => c.c));
  return cells.map(c => ({ r: c.r - minR, c: c.c - minC, res: c.res }))
    .sort((a, b) => a.r - b.r || a.c - b.c);
};

const orientationCache = new Map();

// All distinct rotations and mirror images of a pattern.
export function orientations(card) {
  if (orientationCache.has(card.id)) return orientationCache.get(card.id);
  const seen = new Map();
  for (const flip of [false, true]) {
    for (let turns = 0; turns < 4; turns++) {
      let cells = card.cells.map(c => ({ ...c }));
      if (flip) cells = cells.map(c => ({ r: c.r, c: -c.c, res: c.res }));
      for (let i = 0; i < turns; i++) cells = cells.map(c => ({ r: c.c, c: -c.r, res: c.res }));
      cells = normalize(cells);
      seen.set(JSON.stringify(cells), cells);
    }
  }
  const result = [...seen.values()];
  orientationCache.set(card.id, result);
  return result;
}

const keyOf = cells => cells.map(([r, c]) => r * SIZE + c).sort((a, b) => a - b).join(',');
export const cellKey = keyOf;

// Every placement of `card` on `grid`. A Trading Post stands in for any resource and is never consumed.
export function findMatches(grid, card) {
  const matches = new Map();
  for (const cells of orientations(card)) {
    const h = Math.max(...cells.map(c => c.r)) + 1;
    const w = Math.max(...cells.map(c => c.c)) + 1;
    for (let dr = 0; dr + h <= SIZE; dr++) {
      for (let dc = 0; dc + w <= SIZE; dc++) {
        const used = [], consumed = [];
        let ok = true;
        for (const need of cells) {
          const r = dr + need.r, c = dc + need.c, cell = grid[r][c];
          if (cell?.cube === need.res) { used.push([r, c]); consumed.push([r, c]); }
          else if (cell?.building === 'trading_post') used.push([r, c]);
          else { ok = false; break; }
        }
        if (ok && consumed.length > 0) matches.set(keyOf(used), { cells: used, consumed });
      }
    }
  }
  return [...matches.values()];
}

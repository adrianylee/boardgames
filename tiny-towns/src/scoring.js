import { CARDS, SIZE } from './content.js';

const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const AROUND = [-1, 0, 1].flatMap(dr => [-1, 0, 1].map(dc => [dr, dc])).filter(([dr, dc]) => dr || dc);
const inside = (r, c) => r >= 0 && c >= 0 && r < SIZE && c < SIZE;
const idAt = (grid, r, c) => (inside(r, c) ? grid[r][c]?.building ?? null : null);
const k = (r, c) => `${r},${c}`;

export function placed(grid) {
  const out = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (grid[r][c]?.building) out.push({ r, c, id: grid[r][c].building });
  return out;
}

const neighbours = (r, c, deltas = ORTHO) => deltas.map(([dr, dc]) => [r + dr, c + dc]).filter(([a, b]) => inside(a, b));
const typeOf = id => CARDS[id].type;
// Barrett Castle counts as 2 Cottages for all building scoring (base p7, p8). Other IDs are their own type.
const unitType = id => (id === 'barrett_castle' ? 'cottage' : id);
const cottageWeight = id => (id === 'cottage' ? 1 : id === 'barrett_castle' ? 2 : 0);
const eaters = items => items.filter(b => b.id === 'cottage' || b.id === 'barrett_castle');
const isCorner = (r, c) => (r === 0 || r === SIZE - 1) && (c === 0 || c === SIZE - 1);
const isCenter = (r, c) => r >= 1 && r <= 2 && c >= 1 && c <= 2;

// Decides which Cottages are fed. Barrett Castle is fed like one Cottage.
// Fixed-reach feeders first, then Greenhouses, Farms, and Fortune feeders with coins.
export function feeding(grid, coins = 0, fortune = false) {
  const items = placed(grid);
  const cottages = eaters(items);
  const fed = new Set();
  const feed = list => list.forEach(b => fed.add(k(b.r, b.c)));
  const count = id => items.filter(b => b.id === id).length;

  for (const g of items.filter(b => b.id === 'granary')) {
    feed(cottages.filter(c => Math.abs(c.r - g.r) <= 1 && Math.abs(c.c - g.c) <= 1));
  }
  for (const o of items.filter(b => b.id === 'orchard')) {
    feed(cottages.filter(c => c.r === o.r || c.c === o.c));
  }

  const seen = new Set(), groups = [];
  for (const start of cottages) {
    if (seen.has(k(start.r, start.c))) continue;
    const group = [], stack = [start];
    seen.add(k(start.r, start.c));
    while (stack.length) {
      const cur = stack.pop();
      group.push(cur);
      for (const [r, c] of neighbours(cur.r, cur.c)) {
        if (cottageWeight(idAt(grid, r, c)) && !seen.has(k(r, c))) { seen.add(k(r, c)); stack.push({ r, c }); }
      }
    }
    groups.push(group);
  }
  for (let i = 0; i < count('greenhouse'); i++) {
    const best = groups.map(g => ({ g, gain: g.filter(b => !fed.has(k(b.r, b.c))).length })).sort((a, b) => b.gain - a.gain)[0];
    if (best && best.gain > 0) feed(best.g);
  }

  let capacity = 4 * count('farm');
  for (const c of cottages) if (capacity > 0 && !fed.has(k(c.r, c.c))) { fed.add(k(c.r, c.c)); capacity--; }

  let coinsSpent = 0;
  if (fortune) {
    const barns = count('tithe_barn');
    const cellars = count('root_cellar');
    const usedLines = new Set();
    while (coins - coinsSpent > 0) {
      const unfed = cottages.filter(c => !fed.has(k(c.r, c.c)));
      if (!unfed.length) break;
      let bestLine = null, bestGain = 0;
      if (cellars) {
        for (let i = 0; i < SIZE; i++) for (const kind of ['r', 'c']) {
          const key = kind + i;
          if (usedLines.has(key)) continue;
          const gain = unfed.filter(c => c[kind] === i).length;
          if (gain > bestGain) { bestGain = gain; bestLine = key; }
        }
      }
      const barnGain = barns ? Math.min(2, unfed.length) : 0;
      if (bestGain === 0 && barnGain === 0) break;
      if (bestGain >= barnGain) {
        usedLines.add(bestLine);
        feed(unfed.filter(c => c[bestLine[0]] === Number(bestLine.slice(1))));
      } else feed(unfed.slice(0, barnGain));
      coinsSpent++;
    }
  }
  return { fed, coinsSpent };
}

const ALMSHOUSE = { 1: -1, 2: 5, 3: -3, 4: 15, 5: -5 };
const TAVERN = [0, 2, 5, 9, 14, 20];
const STARLOOM = [6, 3, 2];

// Shrine of the Elder Tree: VP from the buildings already in town when it is constructed.
export const shrineVp = buildingsBefore => (buildingsBefore >= 6 ? 8 : buildingsBefore);

// Silva Forum: weight of the largest orthogonally contiguous group of one building type.
function largestGroup(grid, items) {
  const seen = new Set();
  let best = 0;
  for (const start of items) {
    if (seen.has(k(start.r, start.c))) continue;
    const type = unitType(start.id);
    let size = 0;
    const stack = [start];
    seen.add(k(start.r, start.c));
    while (stack.length) {
      const cur = stack.pop();
      size += cottageWeight(cur.id) || 1;
      for (const [r, c] of neighbours(cur.r, cur.c)) {
        const id = idAt(grid, r, c);
        if (id && id !== 'silva_forum' && unitType(id) === type && !seen.has(k(r, c))) { seen.add(k(r, c)); stack.push({ r, c, id }); }
      }
    }
    best = Math.max(best, size);
  }
  return best;
}

export function scoreTown(grid, ctx = {}) {
  const { coins = 0, fortune = false, rightFeastHalls = null, hasCathedralOfCaterina = false, completionRank = null } = ctx;
  const items = placed(grid);
  const { fed, coinsSpent } = feeding(grid, coins, fortune);
  const cottageCount = items.filter(b => b.id === 'cottage').length;
  const fedCount = eaters(items).filter(b => fed.has(k(b.r, b.c))).reduce((sum, b) => sum + cottageWeight(b.id), 0);
  const count = id => items.filter(b => b.id === id).length;
  const adjacentIds = b => neighbours(b.r, b.c).map(([r, c]) => idAt(grid, r, c)).filter(Boolean);
  const adjacentTo = (b, pred) => adjacentIds(b).filter(pred).length;
  const adjacentCottages = b => adjacentIds(b).reduce((sum, id) => sum + cottageWeight(id), 0);
  const rows = [], firstOf = {};
  for (const b of items) {
    let vp = 0, note = '';
    switch (b.id) {
      case 'cottage': vp = fed.has(k(b.r, b.c)) ? 3 : 0; note = vp ? 'fed' : 'unfed'; break;
      case 'well': vp = adjacentCottages(b); break;
      case 'chapel': vp = fedCount; break;
      case 'fountain': vp = Math.min(2, adjacentTo(b, id => typeOf(id) === 'civic')); break;
      case 'millstone': vp = Math.min(2, adjacentTo(b, id => typeOf(id) === 'feeder' || id === 'bakery')); break;
      case 'shed': vp = 1; break;
      case 'abbey': vp = adjacentTo(b, id => ['tavern', 'shop', 'bank'].includes(typeOf(id))) ? 0 : 3; break;
      case 'cloister': {
        vp = Math.min(4, items.filter(o => o.id === 'cloister' && isCorner(o.r, o.c) && !(o.r === b.r && o.c === b.c)).length);
        break;
      }
      case 'temple': vp = adjacentCottages(b) >= 2 ? 4 : 0; break;
      case 'almshouse': {
        if (!firstOf.almshouse) { firstOf.almshouse = true; const n = count('almshouse'); vp = n >= 6 ? 26 : ALMSHOUSE[n]; note = `${n} owned`; }
        break;
      }
      case 'feast_hall': vp = rightFeastHalls !== null && count('feast_hall') > rightFeastHalls ? 3 : 2; break;
      case 'inn': vp = items.some(o => o.id === 'inn' && (o.r !== b.r || o.c !== b.c) && (o.r === b.r || o.c === b.c)) ? 0 : 3; break;
      case 'tavern': {
        if (!firstOf.tavern) { firstOf.tavern = true; vp = TAVERN[Math.min(5, count('tavern'))]; note = `${count('tavern')} owned`; }
        break;
      }
      case 'bakery': vp = adjacentTo(b, id => typeOf(id) === 'feeder') ? 3 : 0; break;
      case 'market': {
        const others = items.filter(o => o.id === 'market' && (o.r !== b.r || o.c !== b.c));
        const inRow = others.filter(o => o.r === b.r).length, inCol = others.filter(o => o.c === b.c).length;
        vp = Math.min(4, 1 + Math.max(inRow, inCol));
        break;
      }
      case 'tailor': {
        const others = items.filter(o => o.id === 'tailor' && isCenter(o.r, o.c) && (o.r !== b.r || o.c !== b.c)).length;
        vp = Math.min(5, 1 + others);
        break;
      }
      case 'theater': {
        const types = new Set(items.filter(o => (o.r === b.r || o.c === b.c) && !(o.r === b.r && o.c === b.c) && o.id !== 'theater').map(o => unitType(o.id)));
        vp = Math.min(6, types.size);
        break;
      }
      case 'bank': vp = 4; break;
      case 'warehouse': vp = 0 - (grid[b.r][b.c].stored?.length ?? 0); break;
      case 'architects_guild': vp = 1; break;
      case 'cathedral_of_caterina': vp = 2; break;
      case 'archive_second_age': vp = new Set(items.filter(o => o.id !== b.id).map(o => unitType(o.id))).size; break;
      case 'barrett_castle': vp = fed.has(k(b.r, b.c)) ? 5 : 0; note = vp ? 'fed' : 'unfed'; break;
      case 'fort_ironweed': vp = 7; break;
      case 'grove_university': vp = 3; break;
      case 'mandras_palace': vp = 2 * new Set(adjacentIds(b).map(unitType)).size; break;
      case 'shrine_elder_tree': vp = grid[b.r][b.c].vp ?? 0; break;
      case 'silva_forum': vp = 1 + largestGroup(grid, items.filter(o => o.id !== 'silva_forum')); break;
      case 'the_starloom': vp = completionRank ? STARLOOM[completionRank - 1] ?? 0 : 0; note = completionRank ? `completed #${completionRank}` : ''; break;
      default: vp = 0;
    }
    rows.push({ r: b.r, c: b.c, id: b.id, vp, note });
  }
  const empty = SIZE * SIZE - items.length;
  const emptyPenalty = hasCathedralOfCaterina ? 0 : -empty;
  const buildingVp = rows.reduce((sum, row) => sum + row.vp, 0);
  const coinVp = fortune ? coins - coinsSpent : 0;
  return {
    rows, fed: [...fed], cottageCount, fedCount, empty, emptyPenalty, coinVp, coinsSpent,
    total: buildingVp + emptyPenalty + coinVp,
  };
}

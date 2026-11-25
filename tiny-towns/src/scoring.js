import { CARDS, SIZE } from './content.js';

const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const inside = (r, c) => r >= 0 && c >= 0 && r < SIZE && c < SIZE;
const idAt = (grid, r, c) => (inside(r, c) ? grid[r][c]?.building ?? null : null);
const k = (r, c) => `${r},${c}`;

export function placed(grid) {
  const out = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (grid[r][c]?.building) out.push({ r, c, id: grid[r][c].building });
  return out;
}

const neighbours = (r, c) => ORTHO.map(([dr, dc]) => [r + dr, c + dc]).filter(([a, b]) => inside(a, b));
const typeOf = id => CARDS[id].type;
// Barrett Castle counts as 2 Cottages for all building scoring (base p7, p8). Other IDs are their own type.
export const unitType = id => (id === 'barrett_castle' ? 'cottage' : id);
export const cottageWeight = id => (id === 'cottage' ? 1 : id === 'barrett_castle' ? 2 : 0);
// Buildings with the needs-food icon. Each is fed as one building. Feeders serve the most valuable first.
const FOOD_VALUE = { eraflage_vineyard: 9, barrett_castle: 5, cottage: 3 };
const eaters = items => items.filter(b => FOOD_VALUE[b.id]).sort((a, b) => FOOD_VALUE[b.id] - FOOD_VALUE[a.id]);
const isCorner = (r, c) => (r === 0 || r === SIZE - 1) && (c === 0 || c === SIZE - 1);
const isCenter = (r, c) => r >= 1 && r <= 2 && c >= 1 && c <= 2;
const sameLine = (a, b) => (a.r === b.r || a.c === b.c) && !(a.r === b.r && a.c === b.c);

// How many of each building type a town holds, with Barrett Castle as 2 Cottages.
export function typeCounts(grid) {
  const counts = {};
  for (const b of placed(grid)) counts[unitType(b.id)] = (counts[unitType(b.id)] ?? 0) + (cottageWeight(b.id) || 1);
  return counts;
}
// Unique building types other than the one at `self`, in its row and in its column.
export function lineTypes(grid, self) {
  const items = placed(grid).filter(o => !(o.r === self.r && o.c === self.c));
  return {
    row: new Set(items.filter(o => o.r === self.r).map(o => unitType(o.id))).size,
    col: new Set(items.filter(o => o.c === self.c).map(o => unitType(o.id))).size,
  };
}

// Decides which needs-food buildings are fed, and what Fortune feeding costs.
// Fixed-reach feeders first, then Greenhouses, Farms, and with Fortune the coin feeders, which must be paid while they can feed.
export function feeding(grid, coins = 0, fortune = false) {
  const items = placed(grid);
  const hungry = eaters(items);
  const fed = new Set();
  const feed = list => list.forEach(b => fed.add(k(b.r, b.c)));
  const count = id => items.filter(b => b.id === id).length;
  const unfed = () => hungry.filter(c => !fed.has(k(c.r, c.c)));

  for (const g of items.filter(b => b.id === 'granary')) feed(hungry.filter(c => Math.abs(c.r - g.r) <= 1 && Math.abs(c.c - g.c) <= 1));
  for (const o of items.filter(b => b.id === 'orchard')) feed(hungry.filter(c => c.r === o.r || c.c === o.c));
  for (const t of items.filter(b => b.id === 'tithe_barn')) feed(hungry.filter(c => Math.abs(c.r - t.r) + Math.abs(c.c - t.c) === 1));

  const seen = new Set(), groups = [];
  for (const start of hungry) {
    if (seen.has(k(start.r, start.c))) continue;
    const group = [], stack = [start];
    seen.add(k(start.r, start.c));
    while (stack.length) {
      const cur = stack.pop();
      group.push(cur);
      for (const [r, c] of neighbours(cur.r, cur.c)) {
        const id = idAt(grid, r, c);
        if (id && FOOD_VALUE[id] && !seen.has(k(r, c))) { seen.add(k(r, c)); stack.push({ r, c, id }); }
      }
    }
    groups.push(group);
  }
  for (let i = 0; i < count('greenhouse'); i++) {
    const best = groups.map(g => ({ g, gain: g.filter(b => !fed.has(k(b.r, b.c))).length })).sort((a, b) => b.gain - a.gain)[0];
    if (best && best.gain > 0) feed(best.g);
  }

  let capacity = 4 * count('farm');
  for (const c of unfed()) if (capacity-- > 0) fed.add(k(c.r, c.c));

  let coinsSpent = 0;
  if (fortune) {
    const barns = count('tithe_barn') > 0, cellars = count('root_cellar') > 0;
    const usedLines = new Set();
    while (coins - coinsSpent > 0 && unfed().length) {
      const left = unfed();
      let bestLine = null, bestGain = 0;
      if (cellars) {
        for (let i = 0; i < SIZE; i++) for (const kind of ['r', 'c']) {
          if (usedLines.has(kind + i)) continue;
          const gain = left.filter(c => c[kind] === i).length;
          if (gain > bestGain) { bestGain = gain; bestLine = [kind, i]; }
        }
      }
      const barnGain = barns ? Math.min(2, left.length) : 0;
      if (bestGain === 0 && barnGain === 0) break;
      if (bestGain >= barnGain) { usedLines.add(bestLine.join('')); feed(left.filter(c => c[bestLine[0]] === bestLine[1])); }
      else feed(left.slice(0, barnGain));
      coinsSpent++;
    }
  }
  return { fed, coinsSpent, coinsLeft: Math.max(0, coins - coinsSpent) };
}

const ALMSHOUSE = { 1: -1, 2: 5, 3: -3, 4: 15, 5: -5 };
const TAVERN = [0, 2, 5, 9, 14, 20];
const STARLOOM = [6, 3, 2];
const TOWN_TYPES = ['cottage', 'feeder', 'civic', 'chapel', 'tavern', 'shop', 'bank'];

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

// Scores one town. `rightCoins` is what the player on the right keeps after feeding (Schoolhouse). `hollowSpent` counts the
// coins spent to change resources since Hollow Hill went up.
export function scoreTown(grid, ctx = {}) {
  const { coins = 0, fortune = false, rightFeastHalls = null, rightCoins = null, completionRank = null, hollowSpent = 0 } = ctx;
  const items = placed(grid);
  const has = id => items.some(b => b.id === id);
  const { fed, coinsSpent, coinsLeft } = feeding(grid, coins, fortune);
  const cottageCount = items.filter(b => b.id === 'cottage').length;
  const isFed = b => fed.has(k(b.r, b.c));
  const fedCount = items.filter(isFed).reduce((sum, b) => sum + cottageWeight(b.id), 0);
  const count = id => items.filter(b => b.id === id).length;
  const adjacentIds = b => neighbours(b.r, b.c).map(([r, c]) => idAt(grid, r, c)).filter(Boolean);
  const adjacentTo = (b, pred) => adjacentIds(b).filter(pred).length;
  const adjacentFedCottages = b => neighbours(b.r, b.c).reduce((sum, [r, c]) => sum + (fed.has(k(r, c)) ? cottageWeight(idAt(grid, r, c)) : 0), 0);
  const adjacentCottages = b => adjacentIds(b).reduce((sum, id) => sum + cottageWeight(id), 0);
  const rows = [], firstOf = {};
  for (const b of items) {
    let vp = 0, note = '';
    switch (b.id) {
      case 'cottage': vp = isFed(b) ? 3 : 0; note = vp ? 'fed' : 'unfed'; break;
      case 'well': vp = adjacentCottages(b); break;
      case 'chapel': vp = fedCount; break;
      case 'fountain': vp = adjacentTo(b, id => typeOf(id) === 'civic') ? 2 : 0; break;
      case 'millstone': vp = adjacentTo(b, id => ['feeder', 'shop'].includes(typeOf(id))) ? 2 : 0; break;
      case 'shed': vp = 1; break;
      case 'abbey': vp = adjacentTo(b, id => ['tavern', 'shop', 'bank'].includes(typeOf(id))) ? 0 : 3; break;
      case 'cloister': vp = items.filter(o => o.id === 'cloister' && isCorner(o.r, o.c)).length; break;
      case 'temple': vp = adjacentFedCottages(b) >= 2 ? 4 : 0; break;
      case 'almshouse': {
        if (!firstOf.almshouse) { firstOf.almshouse = true; const n = count('almshouse'); vp = n >= 6 ? 26 : ALMSHOUSE[n]; note = `${n} owned`; }
        break;
      }
      case 'feast_hall': vp = rightFeastHalls !== null && count('feast_hall') > rightFeastHalls ? 3 : 2; break;
      case 'inn': vp = items.some(o => o.id === 'inn' && sameLine(o, b)) ? 0 : 3; break;
      case 'tavern': {
        if (!firstOf.tavern) { firstOf.tavern = true; vp = TAVERN[Math.min(5, count('tavern'))]; note = `${count('tavern')} owned`; }
        break;
      }
      case 'bakery': vp = adjacentTo(b, id => ['feeder', 'bank'].includes(typeOf(id))) ? 3 : 0; break;
      case 'market': {
        const others = items.filter(o => o.id === 'market' && (o.r !== b.r || o.c !== b.c));
        vp = Math.min(4, 1 + Math.max(others.filter(o => o.r === b.r).length, others.filter(o => o.c === b.c).length));
        break;
      }
      case 'tailor': vp = 1 + items.filter(o => o.id === 'tailor' && isCenter(o.r, o.c)).length; break;
      case 'theater': vp = Math.min(6, new Set(items.filter(o => sameLine(o, b) && o.id !== 'theater').map(o => unitType(o.id))).size); break;
      case 'bank': vp = 4; break;
      case 'trading_post': vp = 1; break;
      case 'warehouse': vp = 0 - (grid[b.r][b.c].stored?.length ?? 0); break;
      case 'parsonage': vp = adjacentFedCottages(b) >= 1 ? 4 : 0; break;
      case 'cathedral': vp = adjacentTo(b, id => id === 'cathedral') ? 0 : 7; break;
      case 'schoolhouse': {
        const near = adjacentFedCottages(b) >= 1, rich = rightCoins !== null && coinsLeft >= rightCoins;
        vp = near ? 2 + (rich ? 2 : 0) : 0;
        note = near && rich ? 'coin bonus' : '';
        break;
      }
      case 'gamblers_den': vp = 2; break;
      case 'teahouse': vp = 1; break;
      case 'jeweler': vp = 4; break;
      case 'oddity_shop': vp = 2; break;
      case 'architects_guild': vp = 1; break;
      case 'cathedral_of_caterina': vp = 2; break;
      case 'archive_second_age': vp = new Set(items.filter(o => o.id !== b.id).map(o => unitType(o.id))).size; break;
      case 'barrett_castle': vp = isFed(b) ? 5 : 0; note = vp ? 'fed' : 'unfed'; break;
      case 'fort_ironweed': vp = 7; break;
      case 'grove_university': vp = 3; break;
      case 'mandras_palace': vp = 2 * new Set(adjacentIds(b).map(unitType)).size; break;
      case 'shrine_elder_tree': vp = grid[b.r][b.c].vp ?? 0; break;
      case 'silva_forum': vp = 1 + largestGroup(grid, items.filter(o => o.id !== 'silva_forum')); break;
      case 'the_starloom': vp = completionRank ? STARLOOM[completionRank - 1] ?? 0 : 0; note = completionRank ? `completed #${completionRank}` : ''; break;
      case 'sky_baths': {
        const present = new Set(items.map(o => (o.id === 'barrett_castle' ? 'cottage' : typeOf(o.id))));
        const missing = TOWN_TYPES.filter(t => !present.has(t)).length;
        vp = 2 * missing; note = `${missing} types missing`;
        break;
      }
      case 'masons_guild': vp = 3; break;
      case 'hollow_hill': vp = 7 - 2 * hollowSpent; note = hollowSpent ? `${hollowSpent} coins spent` : ''; break;
      case 'southern_semaphore': vp = 1; break;
      case 'caterinas_grotto': vp = 2; break;
      case 'treasury_okaver': vp = adjacentCottages(b); break;
      case 'prism_forge': vp = 1; break;
      case 'eraflage_vineyard': {
        const types = new Set(items.filter(o => sameLine(o, b)).map(o => unitType(o.id))).size;
        vp = (isFed(b) ? 9 : 0) - 2 * types; note = `${isFed(b) ? 'fed' : 'unfed'}, ${types} types in line`;
        break;
      }
      case 'estival_festival': vp = 4; break;
      case 'petal_promenade': vp = 3; break;
      default: vp = 0;
    }
    rows.push({ r: b.r, c: b.c, id: b.id, vp, note });
  }
  const empty = SIZE * SIZE - items.length;
  const emptyPenalty = has('cathedral_of_caterina') ? 0 : -empty;
  const buildingVp = rows.reduce((sum, row) => sum + row.vp, 0);
  const coinVp = fortune ? coinsLeft * (has('estival_festival') ? 2 : 1) : 0;
  return {
    rows, fed: [...fed], cottageCount, fedCount, empty, emptyPenalty, coinVp, coinsSpent, coinsLeft,
    total: buildingVp + emptyPenalty + coinVp,
  };
}

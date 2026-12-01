// Tile catalog. Each tile edge is split into 3 slots, numbered clockwise
// around the tile: N 0-2 (west to east), E 3-5, S 6-8, W 9-11.
// Spec tokens: C:<sides> city, R:<sides> road (R:- is a road inside the tile),
// V:<sides> river, M monastery, G garden. Modifiers: +s shield, +inn, +cat
// cathedral, +g:<good>. Flags: !hoard !dragon !portal !tunnel !onefield.

export const SIDE = { N: 0, E: 1, S: 2, W: 3 };
export const GOODS = ['chicken', 'grain', 'cloth'];

export function parseSpec(spec) {
  const flags = {};
  spec = spec.replace(/!(\w+)/g, (_, f) => { flags[f] = true; return ''; });
  const features = [];
  const slotFeat = Array(12).fill(-1);
  for (const tok of spec.split('|').filter(Boolean)) {
    if (tok === 'M' || tok === 'G') { features.push({ type: tok === 'M' ? 'monastery' : 'garden', sides: [], slots: [] }); continue; }
    const [head, ...mods] = tok.split('+');
    const [t, sidesStr] = head.split(':');
    const type = { C: 'city', R: 'road', V: 'river' }[t];
    const f = { type, sides: sidesStr === '-' ? [] : [...sidesStr].map(c => SIDE[c]), slots: [] };
    if (sidesStr === '-') f.internal = true;
    for (const m of mods) {
      if (m === 's') f.shield = (f.shield || 0) + 1;
      else if (m === 'inn') f.inn = true;
      else if (m === 'cat') f.cathedral = true;
      else if (m.startsWith('g:')) (f.goods ||= []).push(m.slice(2));
    }
    const fi = features.length;
    features.push(f);
    for (const d of f.sides) {
      const ks = type === 'city' ? [0, 1, 2] : [1];
      for (const k of ks) { slotFeat[d * 3 + k] = fi; f.slots.push(d * 3 + k); }
    }
  }
  // Fields are the perimeter arcs left over, split wherever a road or river
  // runs to the centre, or a city crosses the tile between opposite sides.
  const cuts = new Set();
  for (const f of features) {
    const crosses = f.type === 'city' && f.sides.some(d => f.sides.includes((d + 2) % 4));
    if ((f.type === 'road' && !flags.tunnel) || f.type === 'river' || crosses) f.sides.forEach(d => cuts.add(d * 3 + 1));
  }
  const groups = [];
  if (flags.onefield || cuts.size <= 1) {
    const g = [];
    for (let s = 0; s < 12; s++) if (slotFeat[s] === -1) g.push(s);
    if (g.length) groups.push(g);
  } else {
    const start = [...cuts][0];
    let cur = [];
    for (let i = 1; i <= 12; i++) {
      const s = (start + i) % 12;
      if (cuts.has(s)) { if (cur.length) groups.push(cur); cur = []; continue; }
      if (slotFeat[s] === -1) cur.push(s);
    }
  }
  for (const g of groups) {
    const fi = features.length;
    const cities = new Set();
    for (const s of g) {
      slotFeat[s] = fi;
      for (const n of [(s + 11) % 12, (s + 1) % 12]) {
        const nf = features[slotFeat[n]];
        if (nf && nf.type === 'city') cities.add(slotFeat[n]);
      }
    }
    features.push({ type: 'field', sides: [], slots: g, cities: [...cities] });
  }
  return { features, slotFeat, flags };
}

// [id, count, spec, extra]
const BASE = [
  ['A', 2, 'M|R:S'], ['B', 4, 'M'], ['C', 1, 'C:NESW+s'], ['D', 3, 'C:N|R:EW'],
  ['E', 4, 'C:N'], ['Eg', 1, 'C:N|G'], ['F', 2, 'C:EW+s'], ['G', 1, 'C:NS'],
  ['H', 2, 'C:E|C:W'], ['Hg', 1, 'C:E|C:W|G'], ['I', 2, 'C:N|C:E'],
  ['J', 3, 'C:N|R:ES'], ['K', 3, 'C:N|R:SW'], ['L', 3, 'C:N|R:E|R:S|R:W'],
  ['M', 2, 'C:NW+s'], ['N', 2, 'C:NW'], ['Ng', 1, 'C:NW|G'], ['O', 2, 'C:NW+s|R:ES'], ['P', 3, 'C:NW|R:ES'],
  ['Q', 1, 'C:NEW+s'], ['R', 3, 'C:NEW'], ['S', 2, 'C:NEW+s|R:S'], ['T', 1, 'C:NEW|R:S'],
  ['U', 8, 'R:NS'], ['V', 7, 'R:SW'], ['Vg', 2, 'R:SW|G'], ['W', 4, 'R:E|R:S|R:W'], ['X', 1, 'R:N|R:E|R:S|R:W'],
];
const START = ['start', 1, 'C:N|R:EW'];

const RIVER = [
  ['r2', 2, 'V:NS'], ['r3', 1, 'V:NS|R:EW'], ['r4', 1, 'V:EW|C:N|C:S'], ['r5', 2, 'V:SW'],
  ['r7', 1, 'V:ES|R:NW'], ['r8', 1, 'V:SW|C:NE'], ['r9', 1, 'V:NS|C:E'], ['r10', 1, 'V:NE|R:SW'],
];
const RIVER_SOURCE = ['rsource', 1, 'V:S'];
const RIVER_LAKE = ['rlake', 1, 'V:N'];

const INNS = [
  ['ic1', 2, 'C:NESW+cat'], ['ic3', 1, 'R:NS+inn'], ['ic4', 1, 'R:SW+inn'], ['ic5', 1, 'C:NE|R:SW+inn'],
  ['ic6', 1, 'R:E+inn|R:S|R:W+inn'], ['ic7', 1, 'C:N|R:EW+inn'], ['ic8', 1, 'C:E|R:NS+inn'], ['ic9', 1, 'C:S+s|R:EW+inn'],
  ['ic10', 1, 'M|R:E|R:W'], ['ic11', 1, 'R:NESW'], ['ic12', 1, 'C:N|C:E|R:S|R:W|R:-|R:-'], ['ic13', 1, 'C:NW|C:ES'],
  ['ic14', 1, 'C:N|C:E|C:S|C:W'], ['ic15', 1, 'C:NS+s|R:E|R:W'], ['ic16', 1, 'C:NE+s|C:SW'], ['ic17', 1, 'M|C:N'],
  ['ic18', 1, 'C:NEW|C:S'], ['ic19', 1, 'R:NE|R:SW'], ['ic20', 1, 'C:N|C:S|R:EW'], ['ic21', 1, 'C:NW+s|R:E|R:S'],
  ['ic22', 1, 'M|R:N|R:E|R:S|R:W'], ['ic23', 1, 'C:EW|R:N|R:S'],
];
const INNS_RIVER = [['icr', 1, 'V:NS|R:EW+inn']];

const TRADERS = [
  ['tb1', 2, 'C:N+g:chicken'], ['tb2', 1, 'C:NW+g:chicken'], ['tb3', 1, 'C:NW+s+g:grain'], ['tb4', 1, 'C:NEW+g:chicken'],
  ['tb5', 1, 'C:NEW+g:cloth|R:S'], ['tb6', 1, 'C:NS+g:grain'], ['tb7', 1, 'C:EW+s+g:cloth'], ['tb8', 1, 'C:N+g:grain|R:EW'],
  ['tb9', 1, 'C:N+g:chicken|R:SW'], ['tb10', 1, 'C:NW+g:cloth|R:ES'], ['tb11', 1, 'C:NESW+s+g:chicken'], ['tb12', 1, 'C:N+g:grain|C:S'],
  ['tb13', 1, 'C:N+g:chicken|C:E'], ['tb14', 1, 'C:NE+g:cloth|C:SW'], ['tb15', 1, 'C:NEW+g:grain'], ['tb16', 1, 'C:N+g:chicken|R:E|R:S|R:W'],
  ['tb17', 1, 'C:NW+s+g:chicken'], ['tb18', 1, 'C:N+g:grain|M'], ['tb19', 1, 'R:NS|R:EW'], ['tb20', 1, 'R:S'],
  ['tb21', 1, 'M|R:S|R:E!onefield'], ['tb22', 1, 'C:N+s|R:E|R:S|R:W'],
];
const TRADERS_RIVER = [['tbr', 1, 'V:NS|C:E+g:cloth']];

const DRAGON = [
  ['df1', 1, 'R:S!hoard'], ['df2', 1, 'C:N!hoard'], ['df3', 1, 'R:EW!hoard'], ['df4', 1, 'R:SW!hoard'], ['df5', 1, 'C:NW!hoard'], ['df6', 1, '!hoard'],
  ['df7', 1, 'C:N!dragon'], ['df8', 1, 'R:NS!dragon'], ['df9', 1, 'R:SW!dragon'], ['df10', 1, 'C:NW|R:ES!dragon'], ['df11', 1, 'M!dragon'],
  ['df12', 1, 'C:N|R:EW!dragon'], ['df13', 1, 'R:E|R:S|R:W!dragon'], ['df14', 1, 'C:EW!dragon'], ['df15', 1, 'C:NEW+s!dragon'], ['df16', 1, 'C:N|C:S!dragon'],
  ['df17', 1, 'R:NS!portal'], ['df18', 1, 'R:SW!portal'], ['df19', 1, 'C:N!portal'], ['df20', 1, 'C:NW|R:ES!portal'], ['df21', 1, 'M!portal'], ['df22', 1, 'R:E|R:S|R:W!portal'],
  ['df23', 1, 'C:N|R:EW!tunnel'], ['df24', 1, 'C:NW|R:E|R:S'], ['df25', 1, 'R:NS|C:E'], ['df26', 1, 'C:NE|R:SW'],
];
// Two-cell tiles: the second cell sits to the east of the first before rotation.
const DOUBLE = [
  ['dsrc', 1, 'C:N|V:ES', { pair: 'dsrc_b' }], ['dsrc_b', 1, 'V:SW'],
  ['dlake', 1, 'V:N', { pair: 'dlake_b' }], ['dlake_b', 1, 'C:E!hoard'],
];

export const EXPANSIONS = [
  { key: 'inns', name: 'Inns & Cathedrals', short: 'I&C', n: 1 },
  { key: 'traders', name: 'Traders & Builders', short: 'T&B', n: 2 },
  { key: 'dragon', name: 'Dragon & Fairy', short: 'D&F', n: 3 },
];
export const MINIS = [
  { key: 'river', name: 'The River' },
  { key: 'abbot', name: 'The Abbot' },
];

export const TILES = {};
function add(list, exp, river = false) {
  for (const [id, count, spec, extra = {}] of list) {
    TILES[id] = { id, count, spec, exp, river: river || spec.includes('V:'), ...parseSpec(spec), ...extra };
  }
}
add(BASE, 0); add([START], 0); add(RIVER, 'river'); add([RIVER_SOURCE, RIVER_LAKE], 'river');
add(INNS, 'inns'); add(INNS_RIVER, 'inns'); add(TRADERS, 'traders'); add(TRADERS_RIVER, 'traders');
add(DRAGON, 'dragon'); add(DOUBLE, 'dragon');
for (const t of Object.values(TILES)) if (t.pair) TILES[t.pair].pairOf = t.id;

const expand = list => list.flatMap(([id, n]) => Array(n).fill(id));

// Returns { start, river: [...draw order], land: [...unshuffled] }.
export function buildDeck(exp, shuffle) {
  let land = expand(BASE);
  if (exp.inns) land.push(...expand(INNS));
  if (exp.traders) land.push(...expand(TRADERS));
  if (exp.dragon) {
    land.push(...expand(DRAGON));
    land = shuffle(land).slice(5);
  }
  land = shuffle(land);
  if (!exp.river) return { start: 'start', river: [], land };
  let mid = expand(RIVER);
  if (exp.inns) mid.push('icr');
  if (exp.traders) mid.push('tbr');
  if (exp.dragon) return { start: 'dsrc', river: [...shuffle([...mid, 'rlake']), 'dlake'], land };
  return { start: 'rsource', river: [...shuffle(mid), 'rlake'], land };
}

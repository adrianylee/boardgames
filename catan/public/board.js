// CATAN board geometry and generation, shared by the rules engine and the client.
// Units: pointy-top hexes with circumradius 1, odd-r offset rows, y grows downward.
export const TERRAIN = { F: "forest", P: "pasture", W: "fields", H: "hills", M: "mountains", D: "desert", G: "gold", S: "sea" };
export const YIELD = { forest: "lumber", pasture: "wool", fields: "grain", hills: "brick", mountains: "ore" };

// The main island in the printed terrain mix, framed by sea.
const MAINS = {
  4: ["SSSSSSS", "SSFPWSS", "SSHMFPS", "SPWDFHS", "SSMWPFS", "SSMHWSS", "SSSSSSS"],
  6: ["SSSSSSSS", "SSFPWSSS", "SSHMFPSS", "SPWDFHSS", "SFPWHMWS", "SMWPFDSS", "SSHFWPSS", "SSMHMSSS", "SSSSSSSS"],
};
// Seafarers in the "Heading for New Shores" style: the main island at the west end of a wider sea, and small islands
// grown at random in the open water east of it. Each of the first two islands holds one of the two gold fields.
const NEW_SHORES = {
  4: { width: 11, islands: [3, 3], terrain: "MHWP" },
  6: { width: 13, islands: [4, 3, 3], terrain: "MWPHFPHW" },
};
// The printed beginner layout of the base game, used by the fixed 3-4 player board.
const BEGINNER = { rows: ["SSSSSSS", "SSMPFSS", "SSWHPHS", "SWFDFMS", "SSFMWPS", "SSHWPSS", "SSSSSSS"], numbers: [10, 2, 9, 12, 6, 4, 10, 9, 11, 3, 8, 8, 3, 4, 5, 5, 6, 11] };
const NUMBERS = {
  4: { main: [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12], islands: [3, 4, 5, 8, 9, 10] },
  6: { main: [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12], islands: [4, 10, 5, 9, 8, 3, 6, 11, 5, 9] },
};
const SPECIAL = ["brick", "lumber", "wool", "grain", "ore"];
const HARBORS = {
  4: ["any", "brick", "any", "lumber", "wool", "any", "grain", "ore", "any"],
  6: ["any", "brick", "wool", "any", "lumber", "any", "grain", "wool", "any", "ore", "any"],
  // Seafarers: one 2:1 harbor per resource, then the 3:1 harbors.
  sea4: [...SPECIAL, "any", "any", "any", "any"],
  sea6: [...SPECIAL, "any", "any", "any", "any", "any", "any"],
};

const cache = new Map();
/** Topology for a grid of terrain letters. Ids are array indexes and stable for a given `rows`. */
export function geometry(rows) {
  const key = rows.join("/");
  if (cache.has(key)) return cache.get(key);
  const S3 = Math.sqrt(3), W = rows[0].length;
  const hexes = [], vertices = [], edges = [], vkey = new Map(), ekey = new Map();
  rows.forEach((row, r) => [...row].forEach((ch, c) => hexes.push({
    id: hexes.length, row: r, col: c, x: S3 * (c + 0.5 * (r & 1)), y: 1.5 * r, terrain: TERRAIN[ch], land: ch !== "S", island: null, corners: [], edges: [], nbrs: [],
  })));
  const at = (r, c) => (r >= 0 && r < rows.length && c >= 0 && c < W ? hexes[r * W + c] : null);
  for (const h of hexes) {
    const d = h.row & 1 ? [[0, 1], [0, -1], [-1, 0], [-1, 1], [1, 0], [1, 1]] : [[0, 1], [0, -1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
    h.nbrs = d.map(([dr, dc]) => at(h.row + dr, h.col + dc)).filter(Boolean).map((n) => n.id);
  }
  let islands = 0;
  for (const h of hexes) {
    if (!h.land || h.island !== null) continue;
    const stack = [h];
    h.island = islands;
    while (stack.length) for (const id of stack.pop().nbrs) if (hexes[id].land && hexes[id].island === null) { hexes[id].island = islands; stack.push(hexes[id]); }
    islands++;
  }
  for (const h of hexes) {
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 180) * (60 * i - 30), x = h.x + Math.cos(a), y = h.y + Math.sin(a), k = Math.round(x * 100) + "," + Math.round(y * 100);
      if (!vkey.has(k)) { vkey.set(k, vertices.length); vertices.push({ id: vertices.length, x, y, hexes: [], edges: [], nbrs: [] }); }
      vertices[vkey.get(k)].hexes.push(h.id);
      h.corners.push(vkey.get(k));
    }
    for (let i = 0; i < 6; i++) {
      const a = h.corners[i], b = h.corners[(i + 1) % 6], k = Math.min(a, b) + "|" + Math.max(a, b);
      if (!ekey.has(k)) {
        const va = vertices[a], vb = vertices[b];
        ekey.set(k, edges.length);
        edges.push({ id: edges.length, a, b, x: (va.x + vb.x) / 2, y: (va.y + vb.y) / 2, angle: Math.atan2(vb.y - va.y, vb.x - va.x), hexes: [] });
        va.edges.push(edges.length - 1); vb.edges.push(edges.length - 1); va.nbrs.push(b); vb.nbrs.push(a);
      }
      edges[ekey.get(k)].hexes.push(h.id);
      h.edges.push(ekey.get(k));
    }
  }
  for (const v of vertices) {
    const land = v.hexes.filter((id) => hexes[id].land);
    v.land = land.length > 0;
    v.coast = v.land && land.length < 3;
    v.island = v.land ? hexes[land[0]].island : null;
  }
  for (const e of edges) {
    e.land = e.hexes.some((id) => hexes[id].land);
    e.sea = e.hexes.length === 2 && e.hexes.some((id) => !hexes[id].land);
  }
  const xs = vertices.map((v) => v.x), ys = vertices.map((v) => v.y), sizes = {};
  for (const h of hexes) if (h.land) sizes[h.island] = (sizes[h.island] ?? 0) + 1;
  const mainIsland = Number(Object.keys(sizes).sort((a, b) => sizes[b] - sizes[a])[0] ?? 0);
  const geo = { hexes, vertices, edges, islands, mainIsland, bounds: { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) } };
  cache.set(key, geo);
  return geo;
}

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
const pickOne = (list, rng) => list[Math.floor(rng() * list.length)];

/** Grows the Seafarers islands one hex at a time in open water: off the sea frame, never touching other land. */
function seafarersRows(size, rng) {
  const cfg = NEW_SHORES[size];
  for (let attempt = 0; attempt < 200; attempt++) {
    const grid = MAINS[size].map((r) => [...r.padEnd(cfg.width, "S")]), g = geometry(grid.map((r) => r.join("")));
    const owner = new Map(g.hexes.filter((h) => h.land).map((h) => [h.id, -1]));
    const free = (h, k) => h.row > 0 && h.col > 0 && h.row < grid.length - 1 && h.col < cfg.width - 1 && !owner.has(h.id) && h.nbrs.every((n) => !owner.has(n) || owner.get(n) === k);
    const isles = [];
    for (const [k, n] of cfg.islands.entries()) {
      const cells = [];
      while (cells.length < n) {
        const options = cells.length ? [...new Set(cells.flatMap((c) => c.nbrs))].map((id) => g.hexes[id]).filter((h) => free(h, k)) : g.hexes.filter((h) => free(h, k));
        if (!options.length) break;
        const h = pickOne(options, rng);
        owner.set(h.id, k);
        cells.push(h);
      }
      if (cells.length < n) break;
      isles.push(cells);
    }
    if (isles.length < cfg.islands.length) continue;
    const letters = shuffle([...cfg.terrain], rng);
    isles.forEach((cells, k) => {
      const gold = k < 2 ? Math.floor(rng() * cells.length) : -1;
      cells.forEach((h, i) => { grid[h.row][h.col] = i === gold ? "G" : letters.pop(); });
    });
    return grid.map((r) => r.join(""));
  }
  throw Error("No room for the Seafarers islands.");
}

/**
 * Builds a board for the options. `rng` returns floats in [0, 1).
 * Seafarers boards are always random. `fixedBoard` keeps the other boards as printed.
 * Result: rows (terrain letters), numbers (per hex id, null when none), harbors [{edge, type}], robber and pirate hex ids.
 */
export function generateBoard({ seafarers = false, players56 = false, fixedBoard = false } = {}, rng) {
  const size = players56 ? 6 : 4, random = seafarers || !fixedBoard, beginner = !random && size === 4;
  let rows = beginner ? BEGINNER.rows : seafarers ? seafarersRows(size, rng) : MAINS[size];
  if (random) {
    const grid = rows.map((r) => [...r]), base = geometry(rows), main = base.hexes.filter((h) => h.land && h.island === base.mainIsland);
    const letters = shuffle(main.map((h) => grid[h.row][h.col]), rng);
    main.forEach((h, i) => { grid[h.row][h.col] = letters[i]; });
    rows = grid.map((r) => r.join(""));
  }
  const geo = geometry(rows), numbered = (h) => h.land && h.terrain !== "desert";
  const groups = [geo.hexes.filter((h) => numbered(h) && h.island === geo.mainIsland), geo.hexes.filter((h) => numbered(h) && h.island !== geo.mainIsland)];
  const pools = beginner ? [BEGINNER.numbers, []] : [NUMBERS[size].main, NUMBERS[size].islands];
  const red = (n) => n === 6 || n === 8;
  let numbers;
  for (let attempt = 0; attempt < 5000; attempt++) {
    numbers = geo.hexes.map(() => null);
    groups.forEach((group, g) => { const pool = random ? shuffle([...pools[g]], rng) : [...pools[g]]; group.forEach((h, i) => { numbers[h.id] = pool[i]; }); });
    const clash = geo.hexes.some((h) => red(numbers[h.id]) && (h.terrain === "gold" || h.nbrs.some((n) => red(numbers[n]))));
    if (!random || !clash) break;
  }
  // Harbors are spread evenly around the main island's coast, starting from a random point on a random board.
  const mains = geo.hexes.filter((h) => h.island === geo.mainIsland);
  const cx = mains.reduce((s, h) => s + h.x, 0) / mains.length, cy = mains.reduce((s, h) => s + h.y, 0) / mains.length;
  const coast = geo.edges.filter((e) => e.sea && e.hexes.some((id) => geo.hexes[id].island === geo.mainIsland))
    .sort((p, q) => Math.atan2(p.y - cy, p.x - cx) - Math.atan2(q.y - cy, q.x - cx));
  const printed = HARBORS[seafarers ? "sea" + size : size], types = random ? shuffle([...printed], rng) : [...printed];
  const start = random ? Math.floor(rng() * coast.length) : 0, taken = new Set(), harbors = [];
  types.forEach((type, i) => {
    let k = start + Math.floor((i * coast.length) / types.length);
    while (taken.has(coast[k % coast.length].a) || taken.has(coast[k % coast.length].b)) k++;
    const e = coast[k % coast.length];
    taken.add(e.a); taken.add(e.b);
    harbors.push({ edge: e.id, type });
  });
  const inner = (h) => !h.land && h.row > 0 && h.col > 0 && h.row < rows.length - 1 && h.col < rows[0].length - 1;
  return { rows, numbers, harbors, robber: geo.hexes.find((h) => h.terrain === "desert").id, pirate: seafarers ? pickOne(geo.hexes.filter(inner), rng).id : null };
}

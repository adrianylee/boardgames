// The Estates: board rules shared by the server engine and the browser. Pure functions over a plain `board`.
//
// board = {
//   yard:  3 rows of 8 slots, each a floor cube { c: company index, v: 1..6 } or null once taken
//   roofsLeft: face-down rooftops still in the stack
//   spare: { permits: [1, 2, 3], mayor: true, cancel: true }   pieces beside the board, not yet auctioned away
//   rows:  3 x { lots: [{ cubes: [{ c, v }], roof: null | { n, v } }], permits: [{ v, sign }] }
//          lots fill from the street outward with no gaps; permits are listed in the order they were placed
//   mayor: null | row index
//   certs: seat index per company, or null while nobody has placed that colour
// }
// A piece is { k: "cube", y, x, c, v } | { k: "roof", n, v } | { k: "permit", v } | { k: "mayor" } | { k: "cancel" }.

export const COMPANIES = [
  { id: "sky", name: "Skyline", color: "#2f7fe0" },
  { id: "eme", name: "Emerald", color: "#2fae5a" },
  { id: "col", name: "Collar", color: "#8b939c" },
  { id: "gol", name: "Golden", color: "#f2c230" },
  { id: "sie", name: "Sienna", color: "#d9493a" },
  { id: "hea", name: "Heather", color: "#9b5cc9" },
];
export const ROWS = 3, SITE = 4, LOTS = 10, YARD = 8, MAX_FLOORS = 6, ROOFTOPS = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6];
// A permit stands on the first lot past the row's end, so a row can never need more than LOTS - 1 buildings.
export const MIN_REQ = 1, MAX_REQ = LOTS - 1;
// White-dirt lots per row, counted from the street: four site lots, then six meadow lots beyond the river.
export const WHITE = [[0, 6], [2, 4], [1]];
export const isWhite = (r, i) => WHITE[r].includes(i);

export const newBoard = () => ({
  yard: Array.from({ length: ROWS }, () => Array(YARD).fill(null)),
  roofsLeft: ROOFTOPS.length,
  spare: { permits: [1, 2, 3], mayor: true, cancel: true },
  rows: Array.from({ length: ROWS }, () => ({ lots: [], permits: [] })),
  mayor: null,
  certs: COMPANIES.map(() => null),
});

export const requirement = (row) => row.permits.reduce((n, p) => n + p.sign * p.v, SITE);
export const rowComplete = (row) => row.lots.length === requirement(row) && row.lots.every((l) => l.roof);
export const completeRows = (b) => b.rows.filter(rowComplete).length;
const openLots = (b) => b.rows.some((row) => row.lots.some((l) => !l.roof));
const yardEnds = (slots) => {
  const xs = slots.flatMap((c, x) => (c ? [x] : []));
  return xs.length ? [...new Set([xs[0], xs.at(-1)])] : [];
};

export const pieceKey = (p) =>
  p.k === "cube" ? `c${p.c}${p.v}` : p.k === "roof" ? "roof" : p.k === "permit" ? `p${p.v}` : p.k === "mayor" ? "mayor" : "cancel";
export const targetKey = (t) => (t ? [t.row, t.lot ?? "", t.sign ?? "", t.v ?? ""].join(":") : "");
export const canDiscard = (p) => p.k === "permit" || p.k === "mayor" || p.k === "cancel";

// What the auctioneer may put up: cubes at either end of a yard row, a rooftop while some building lacks one, and
// the permits, Mayor and Cancel cube while they are still beside the board.
export function offers(b) {
  const out = [];
  b.yard.forEach((slots, y) => { for (const x of yardEnds(slots)) out.push({ k: "cube", y, x, ...slots[x] }); });
  if (b.roofsLeft > 0 && openLots(b)) out.push({ k: "roof" });
  for (const v of b.spare.permits) out.push({ k: "permit", v });
  if (b.spare.mayor) out.push({ k: "mayor" });
  if (b.spare.cancel) out.push({ k: "cancel" });
  return out;
}

// Every legal placement of `p`. A permit or cancel target carries `req`, the row's requirement afterwards.
export function targets(b, p) {
  const out = [];
  b.rows.forEach((row, r) => {
    const req = requirement(row), built = row.lots.length;
    const fits = (n) => n >= MIN_REQ && n <= MAX_REQ && n >= built;
    if (p.k === "cube") {
      row.lots.forEach((l, i) => {
        if (!l.roof && !isWhite(r, i) && l.cubes.length < MAX_FLOORS && l.cubes.at(-1).v > p.v) out.push({ row: r, lot: i });
      });
      if (built < req) out.push({ row: r, lot: built });
    } else if (p.k === "roof") {
      row.lots.forEach((l, i) => { if (!l.roof) out.push({ row: r, lot: i }); });
    } else if (p.k === "permit") {
      for (const sign of [-1, 1]) if (fits(req + sign * p.v)) out.push({ row: r, sign, req: req + sign * p.v });
    } else if (p.k === "mayor") {
      out.push({ row: r });
    } else if (p.k === "cancel") {
      for (const pm of row.permits) if (fits(req - pm.sign * pm.v)) out.push({ row: r, v: pm.v, req: req - pm.sign * pm.v });
    }
  });
  return out;
}

function leaveSupply(b, p) {
  if (p.k === "cube") b.yard[p.y][p.x] = null;
  else if (p.k === "roof") b.roofsLeft--;
  else if (p.k === "permit") b.spare.permits = b.spare.permits.filter((v) => v !== p.v);
  else b.spare[p.k] = false;
}
export const discard = (b, p) => leaveSupply(b, p);

// Puts `p` on `t` for `seat`. Returns the certificate won (company index or null) and the rows whose completion changed.
export function place(b, p, t, seat) {
  const before = b.rows.map(rowComplete), row = b.rows[t.row];
  let cert = null;
  leaveSupply(b, p);
  if (p.k === "cube") {
    const cube = { c: p.c, v: p.v };
    if (t.lot === row.lots.length) row.lots.push({ cubes: [cube], roof: null }); else row.lots[t.lot].cubes.push(cube);
    if (b.certs[p.c] == null) { b.certs[p.c] = seat; cert = p.c; }
  } else if (p.k === "roof") row.lots[t.lot].roof = { n: p.n, v: p.v };
  else if (p.k === "permit") row.permits.push({ v: p.v, sign: t.sign });
  else if (p.k === "mayor") b.mayor = t.row;
  else row.permits = row.permits.filter((pm) => pm.v !== t.v);
  const after = b.rows.map(rowComplete);
  return {
    cert,
    completed: after.flatMap((done, r) => (done && !before[r] ? [r] : [])),
    reopened: after.flatMap((done, r) => (!done && before[r] ? [r] : [])),
  };
}

export const lotValue = (l) => l.cubes.reduce((t, c) => t + c.v, 0) + (l.roof?.v ?? 0);
export const lotOwner = (b, l) => b.certs[l.cubes.at(-1).c];
// Building points per seat for one row: plus in a completed row, minus otherwise, doubled beside the Mayor.
export function rowScores(b, r, seats) {
  const out = Array(seats).fill(0), row = b.rows[r], f = (rowComplete(row) ? 1 : -1) * (b.mayor === r ? 2 : 1);
  for (const l of row.lots) { const o = lotOwner(b, l); if (o != null && o < seats) out[o] += f * lotValue(l); }
  return out;
}
export function buildingScores(b, seats) {
  const out = Array(seats).fill(0);
  for (let r = 0; r < ROWS; r++) rowScores(b, r, seats).forEach((v, i) => { out[i] += v; });
  return out;
}

// Why the game is over, or null: two completed rows, or no building can be finished any more.
export function ended(b) {
  if (completeRows(b) >= 2) return "rows";
  if (b.roofsLeft === 0) return "roofs";
  if (!openLots(b) && b.yard.every((slots) => slots.every((c) => !c))) return "cubes";
  return offers(b).length ? null : "cubes";
}

export function pieceLabel(p) {
  if (p.k === "cube") return `${COMPANIES[p.c].name} ${p.v}`;
  if (p.k === "roof") return p.v ? `Rooftop ${p.v}` : "Rooftop";
  if (p.k === "permit") return `Permit ${p.v}`;
  return p.k === "mayor" ? "The Mayor" : "Cancel cube";
}
export function targetLabel(b, p, t) {
  const row = b.rows[t.row], R = `Row ${t.row + 1}`;
  if (p.k === "cube") return t.lot === row.lots.length ? `${R}, lot ${t.lot + 1}: break ground` : `${R}, lot ${t.lot + 1}: stack on the ${row.lots[t.lot].cubes.at(-1).v}`;
  if (p.k === "roof") return `${R}, lot ${t.lot + 1}: roof ${row.lots[t.lot].cubes.length} floor${row.lots[t.lot].cubes.length === 1 ? "" : "s"}`;
  if (p.k === "permit") return `${R}: ${t.sign < 0 ? "shorten" : "lengthen"} from ${requirement(row)} to ${t.req} lots`;
  if (p.k === "mayor") return `${R}: the Mayor doubles it`;
  return `${R}: cancel permit ${t.v}, row goes to ${t.req} lots`;
}

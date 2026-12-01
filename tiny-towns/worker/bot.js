// Bot play for Tiny Towns. A move is one engine action, exactly as getLegalActions lists it.
// A town is worth its projected points plus a credit for each building whose pattern is partly laid, less a charge
// for cubes that no building could use. Every move is rated by the town it leaves behind (one ply). A seat reads only
// its own board, the boards on the table and the charter, so it learns nothing a player at that seat could not see.
import { applyAction, getLegalActions, projectScores } from "../src/engine.js";
import { orientations } from "../src/patterns.js";
import { scoreTown } from "../src/scoring.js";
import { CARDS, SIZE } from "../src/content.js";
import { ranked, shuffled } from "../../shared/party/bots.js";

// Each level is a set of weights. POT prices a half-built pattern against points on the board, DEAD a cube no building
// could use, RIVAL how much a rival's gain from a named resource counts against it, NOISE how far a rating is blurred.
export const LEVELS = {
  normal: { POT: 0.5, DEAD: 0.6, RIVAL: 0, NOISE: 0.5, AUG: 0 },
  hard: { POT: 0.5, DEAD: 0.6, RIVAL: 0.4, NOISE: 0, AUG: 0.8 },
};
const SPEND = 2.5;       // what a Mason's Guild coin is worth to spend, over the point it costs
const CAP = 70;          // moves rated per call, so a call stays fast
const GHOSTS = 3;       // Cottages assumed standing when a card is judged for the long run
const MIN_VALUE = 1.5;   // a building is never worth less than this to a seat

// Points that building `card` would add to this town on its best free square.
function marginal(grid, card, ctx) {
  const base = scoreTown(grid, ctx).total;
  let best = -Infinity;
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) {
    if (grid[r][c]?.building) continue;
    const old = grid[r][c];
    grid[r][c] = { building: card, stored: [], vp: 0 };
    best = Math.max(best, scoreTown(grid, ctx).total - base);
    grid[r][c] = old;
  }
  return best;
}

// A card's worth to this town: its marginal points now, or a share of its marginal points once the town holds a few
// more Cottages, so a Farm is not worth a square before any Cottage stands.
function buildingValue(grid, card, ctx, w) {
  const now = marginal(grid, card, ctx);
  if (!w.AUG) return Math.max(MIN_VALUE, now);
  const grown = grid.map((row) => [...row]);
  let ghosts = 0;
  for (let i = SIZE * SIZE - 1; i >= 0 && ghosts < GHOSTS; i--) {
    const r = Math.floor(i / SIZE), c = i % SIZE;
    if (!grown[r][c]) { grown[r][c] = { building: "cottage", stored: [], vp: 0 }; ghosts++; }
  }
  return Math.max(MIN_VALUE, now, w.AUG * marginal(grown, card, ctx));
}

// The cards this seat could still build, each with its worth to this town as it stands.
function targets(g, id, w) {
  const p = g.players[id], ctx = { coins: p.coins, fortune: g.config.fortune };
  const grid = p.grid.map((row) => row.map((x) => (x?.building ? x : null)));
  const cards = [...g.supply];
  if (p.monument && !p.monumentBuilt) cards.push(p.monument);
  return cards.map((card) => ({ card, v: buildingValue(grid, card, ctx, w) }));
}

// A town as a flat list of 16 squares: null when free, the resource of a cube, "*" for a Trading Post, "#" for any other building.
const flatten = (grid) => grid.flat().map((x) => (!x ? null : x.cube ?? (x.building === "trading_post" ? "*" : "#")));

// Every way a card's pattern can lie on the board, as [square, resource] pairs.
const LAYOUTS = new Map();
function layoutsOf(card) {
  if (!LAYOUTS.has(card)) {
    const out = [];
    for (const shape of orientations(CARDS[card])) {
      const h = Math.max(...shape.map((n) => n.r)) + 1, wide = Math.max(...shape.map((n) => n.c)) + 1;
      for (let dr = 0; dr + h <= SIZE; dr++) for (let dc = 0; dc + wide <= SIZE; dc++) out.push(shape.map((n) => [(dr + n.r) * SIZE + dc + n.c, n.res]));
    }
    LAYOUTS.set(card, out);
  }
  return LAYOUTS.get(card);
}

// Value of the patterns laid so far (a pattern's share is the square of the part of it already in place), less the
// charge for each cube that fits no pattern anywhere it could still be finished.
export function potential(flat, cards, w) {
  const alive = new Uint8Array(SIZE * SIZE);
  let total = 0;
  for (const { card, v } of cards) {
    let best = 0;
    for (const need of layoutsOf(card)) {
      let k = 0, ok = true;
      for (const [i, res] of need) {
        const x = flat[i];
        if (x === res) k++; else if (x === "*") k++; else if (x !== null) { ok = false; break; }
      }
      if (!ok || !k) continue;
      for (const [i, res] of need) if (flat[i] === res) alive[i] = 1;
      best = Math.max(best, (k * k) / (need.length * need.length));
    }
    total += v * best;
  }
  let dead = 0;
  for (let i = 0; i < flat.length; i++) if (!alive[i] && flat[i] !== null && flat[i] !== "*" && flat[i] !== "#") dead++;
  return w.POT * total - w.DEAD * dead;
}

// Points the town would score if the game ended now. Cached for a state, since a plain placement leaves them as they are.
const POINTS = new WeakMap();
function points(g, id) {
  if (!POINTS.has(g)) POINTS.set(g, projectScores(g).scores);
  return POINTS.get(g)[id].total;
}

// A state's worth to a seat: points now, plus unfinished work. A completed or full town has no unfinished work.
function worth(g, id, cards, w, flat = flatten(g.players[id].grid)) {
  if (g.phase === "ended") return g.result.scores[id].total;
  const p = g.players[id];
  return points(g, id) + (p.status === "active" && flat.includes(null) ? potential(flat, cards, w) : 0);
}

// What one cube of `resource` would add to a board, on its best free square.
function gainFromCube(grid, resource, cards, w) {
  const flat = flatten(grid), base = potential(flat, cards, w);
  let best = -Infinity;
  for (let i = 0; i < flat.length; i++) {
    if (flat[i] !== null) continue;
    flat[i] = resource;
    best = Math.max(best, potential(flat, cards, w) - base);
    flat[i] = null;
  }
  return best === -Infinity ? 0 : best;
}

// Naming a resource: what it adds to this town, less a share of what it adds to the others (their boards are public).
function nameValue(g, id, resource, cards, w) {
  const mine = gainFromCube(g.players[id].grid, resource, cards, w);
  const rivals = g.order.filter((o) => o !== id && g.players[o].status === "active");
  if (!w.RIVAL || !rivals.length) return mine;
  const theirs = rivals.reduce((sum, o) => sum + gainFromCube(g.players[o].grid, resource, cards, w), 0);
  return mine - (w.RIVAL * theirs) / rivals.length;
}

// A plain placement changes no points, only the unfinished work, so it is rated without playing it out.
function rate(g, id, a, cards, w, now) {
  if (a.type === "name") return nameValue(g, id, a.resource, cards, w);
  if (a.type === "place" && !a.via && !a.card) {
    const flat = flatten(g.players[id].grid);
    flat[a.cell[0] * SIZE + a.cell[1]] = a.resource ?? g.named;
    return worth(g, id, cards, w, flat) - now;
  }
  let after;
  try { after = applyAction(g, id, a); } catch { return -Infinity; }
  let v = worth(after, id, cards, w) - now;
  if (a.type === "finishTown") v += 0.01;
  if (a.type === "masonsSpend") v += SPEND * a.coins;
  return v;
}

// Actions this seat could take now, best first.
export function playMoves(g, id, level, rng = Math.random) {
  const legal = getLegalActions(g, id);
  if (legal.length < 2) return legal;
  const w = LEVELS[level] ?? LEVELS.normal, cards = targets(g, id, w);
  const now = worth(g, id, cards, w);
  let pool = legal;
  if (pool.length > CAP) {
    const plain = (a) => a.type === "place" && !a.via && !a.card;
    const heavy = pool.filter((a) => !plain(a));
    pool = [...pool.filter(plain), ...shuffled(heavy, rng).slice(0, Math.max(10, CAP - pool.length + heavy.length))];
  }
  const rated = new Map(pool.map((a) => [a, rate(g, id, a, cards, w, now)]));
  return ranked(pool.filter((a) => rated.get(a) > -Infinity), (a) => rated.get(a), level, rng, w.NOISE);
}

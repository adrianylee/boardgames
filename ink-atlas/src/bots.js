// Bots for Ink Atlas. A bot reads only what its seat sees: the map, the tile in hand and how many tiles remain,
// never the order of the stack. Both levels weigh the same things (points scored now, what a claim is worth by the
// end, what a follower costs to commit); hard also refuses to build rivals' features, values contested and unfinished
// ground more carefully and aims the wyrm. Normal gets noise from `ranked`.
import { Game, DIRS } from "../public/core/engine.js";
import { TILES } from "../public/core/tiles.js";
import { ranked } from "../../shared/party/bots.js";

const key = (x, y) => `${x},${y}`;
const STANDS = new Set(["meeple", "large", "hermit"]);
// What it costs to commit a follower, by how many are left in supply: the last ones are dear.
const SCARCITY = [0, 5, 3, 2, 1.2, 0.7, 0.4, 0.2];

function strengths(g, an, root) {
  const by = new Map();
  for (const f of g.occupants(root, an)) by.set(f.owner, (by.get(f.owner) || 0) + (f.kind === "large" ? 2 : 1));
  return by;
}

// What standing a follower on option `o` is worth to seat `me`, net of tying the follower up.
function claimValue(g, an, o, me, hard) {
  const info = an.feats.get(an.rootOf(o.x, o.y, o.f)), p = g.players[me];
  const left = g.deck.length + g.riverDeck.length, late = left < g.players.length * 3;
  const cost = late ? 0 : o.kind === "hermit" ? 0.3 : o.kind === "large" ? 1.5 : SCARCITY[Math.min(7, p.supply.meeple)] * (hard ? 1 : 0.6);
  if (o.type === "field") {
    const cities = [...info.cityRoots].map((r) => an.feats.get(r)), done = cities.filter((c) => c.complete).length;
    // A farmer never comes home, so early on a field has to promise a lot.
    return 3 * done + (hard ? 1.2 : 0.5) * (cities.length - done) - (late ? 0 : 4 + cost * 2);
  }
  if (info.complete) return g.featureValue(info, false) + 1;
  const now = g.featureValue(info, true);
  let v = now;
  if (!late) {
    if (o.type === "monastery" || o.type === "garden") v += (9 - now) * 0.45;
    else if (o.type === "city") v += hard ? now * 0.6 + Math.max(0, 3 - info.open) : now * 0.4;
    else v += hard && info.tavern ? now * 0.5 : 0.3;
  }
  if (o.kind === "large" && !(hard && o.type === "city" && info.open > 1)) v -= 0.5;
  return v - cost;
}

const withExtras = (g, an, o) => {
  const info = an.feats.get(an.rootOf(o.x, o.y, o.f));
  return {
    type: "meeple", x: o.x, y: o.y, f: o.f, kind: o.kind,
    mason: !!o.mason && !info.complete,
    pig: !!o.pig && info.cityRoots.size > 1,
  };
};

function bestClaim(g, an, me, hard) {
  let best = null;
  for (const o of g.meepleOptions()) {
    if (o.kind === "hermitReturn") continue;
    const v = claimValue(g, an, o, me, hard);
    if (!best || v > best.v) best = { o, v };
  }
  return best;
}

// Lays the tile on a scratch board, values the result for `me`, and takes it up again.
function placementValue(g, pl, me, hard) {
  for (const c of pl.cells) g._put(c.id, c.x, c.y, pl.rot);
  g._an = null;
  g.lastPlaced = pl; g.phase = "meeple";
  const an = g.analyze(), roots = new Set();
  let v = 0;
  for (const c of pl.cells) {
    TILES[c.id].features.forEach((_, i) => roots.add(an.rootOf(c.x, c.y, i)));
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const t = g.tileAt(c.x + dx, c.y + dy);
      if (t) TILES[t.id].features.forEach((f, i) => { if (f.type === "monastery" || f.type === "garden") roots.add(an.rootOf(t.x, t.y, i)); });
    }
    v += g.neighborCount(c.x, c.y) * 0.12;
  }
  const mason = g.figures.find((f) => f.kind === "mason" && f.owner === me);
  for (const root of roots) {
    const info = an.feats.get(root);
    if (info.type === "field" || info.type === "river") continue;
    const by = strengths(g, an, root);
    if (!by.size) continue;
    const mine = by.get(me) || 0, rival = Math.max(0, ...[...by].filter(([o]) => o !== me).map(([, n]) => n));
    const gain = info.complete ? g.featureValue(info, false) + 1 : info.type === "city" ? 1.6 : 1;
    if (mine && mine >= rival) v += gain;
    if (hard && rival && rival >= mine) v -= gain * 0.7;
    if (mason && !info.complete && !g.extraTurn && an.rootOf(mason.x, mason.y, mason.f) === root) v += 2.5;
  }
  const claim = bestClaim(g, an, me, hard);
  if (claim && claim.v > 0) v += claim.v;
  for (const c of pl.cells) { g.tiles.delete(key(c.x, c.y)); g.order.pop(); }
  g._an = null;
  return v;
}

// Rival followers less the bot's own that the wyrm would eat flying from (x, y) in direction d. The sprite's tile
// stops it, and the follower the sprite guards is spared.
function wyrmHaul(g, x, y, d, me) {
  const guarded = g.figures.find((f) => f.id === g.sprite);
  let n = 0;
  for (;;) {
    x += DIRS[d][0]; y += DIRS[d][1];
    if (!g.tileAt(x, y)) return n;
    for (const f of g.figures) {
      if (f.x !== x || f.y !== y || !STANDS.has(f.kind) || f === guarded) continue;
      n += f.owner === me ? -1.5 : 1;
    }
    if (guarded && guarded.x === x && guarded.y === y) return n;
  }
}

export function botMoves(s, id, lv, rng = Math.random) {
  if (s.phase !== "play") return [];
  const me = s.players.findIndex((p) => p.id === id);
  if (me < 0 || s.game.current !== me) return [];
  const g = Game.fromJSON(s.game), hard = lv === "hard";
  switch (g.phase) {
    case "place": {
      const all = g.legalPlacements(), values = new Map(all.map((pl) => [pl, placementValue(g, pl, me, hard)]));
      return ranked(all, (pl) => values.get(pl), lv, rng, 0.25).slice(0, 3).map((pl) => ({ type: "place", x: pl.x, y: pl.y, rot: pl.rot }));
    }
    case "meeple": {
      const an = g.analyze(), claim = bestClaim(g, an, me, hard), moves = [];
      // Normal sometimes just leaves a fair spot empty.
      if (claim && claim.v > 0 && (hard || rng() > 0.12)) moves.push(withExtras(g, an, claim.o));
      // A hermit with a nearly full ring is worth as much now as at the end, and coming home lets it go out again.
      const hermit = hard && g.figures.find((f) => f.kind === "hermit" && f.owner === me);
      if (!moves.length && hermit && g.neighborCount(hermit.x, hermit.y) >= 6 && g.deck.length > g.players.length * 5) moves.push({ type: "recall" });
      return [...moves, { type: "skip" }];
    }
    case "sprite": {
      const an = g.analyze(), mine = g.spriteOptions();
      const worth = (f) => g.featureValue(an.feats.get(an.rootOf(f.x, f.y, f.f)), true);
      return [...ranked(mine, worth, lv, rng).map((f) => ({ type: "sprite", fig: f.id })), { type: "skip" }];
    }
    case "wyrmOrient":
      return ranked(g.wyrmOptions(), (d) => wyrmHaul(g, g.wyrm.x, g.wyrm.y, d, me), lv, rng).map((dir) => ({ type: "orient", dir }));
    case "wyrmReturn":
      return ranked(g.hoardTiles(), (t) => Math.max(...[0, 1, 2, 3].map((d) => wyrmHaul(g, t.x, t.y, d, me))), lv, rng).map((t) => ({ type: "roost", x: t.x, y: t.y }));
    default:
      return [];
  }
}

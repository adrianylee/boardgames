// Ra bots. A bot decides from the same view a human gets (the bag order stays hidden),
// and every candidate is checked against the real `act` before one is chosen.
import { act, view, waitingSeat, CIV, MON, DISASTERS } from "./engine.js";

export const ERR = { normal: 0.22, hard: 0.03 };
const CIV_PTS = [-5, -2, 1, 5, 10, 15];

export const botToMove = (s) => !!s.players[waitingSeat(s)]?.bot;

const n = (tiles, t) => tiles[t] ?? 0;
function monPoints(tiles) {
  const types = MON.filter((t) => n(tiles, t));
  let pts = types.length >= 8 ? 15 : types.length === 7 ? 10 : types.length;
  for (const t of types) if (n(tiles, t) >= 3) pts += (Math.min(n(tiles, t), 5) - 2) * 5;
  return pts;
}

// Rough points a holding is worth to seat i: this epoch's scoring, plus what carries over.
function worth(v, i, tiles, crates = v.players[i].crates) {
  const later = 3 - v.epoch, others = v.players.filter((_, j) => j !== i);
  const ph = n(tiles, "pharaoh"), oph = others.map((p) => n(p.tiles, "pharaoh"));
  const top = Math.max(...oph), low = Math.min(...oph);
  const pharaoh = (ph > top ? 5 : ph === top ? 2.5 : 0) + (ph < low ? -2 : ph === low ? -1 : 0);
  const flood = n(tiles, "flood"), nile = n(tiles, "nile");
  return 2 * n(tiles, "god") + 3 * n(tiles, "gold")
    + pharaoh * (1 + 0.6 * later)
    + flood + (flood ? nile : 0) + 0.5 * nile * later
    + CIV_PTS[Math.min(5, CIV.filter((t) => n(tiles, t)).length)]
    + monPoints(tiles)
    + (v.options.traders ? n(tiles, "trader") + crates : 0);
}

// Every distinct way to lose `need` tiles from the listed types.
function discards(tiles, list, need) {
  const out = [], pick = (from, left, acc, have) => {
    if (!left) return out.push([...acc]);
    for (let k = from; k < list.length; k++) {
      const t = list[k];
      if ((have[t] ?? 0) < n(tiles, t)) {
        have[t] = (have[t] ?? 0) + 1; acc.push(t);
        pick(k, left - 1, acc, have);
        acc.pop(); have[t]--;
      }
    }
  };
  pick(0, need, [], {});
  return out;
}
function without(tiles, picks) {
  const t = { ...tiles };
  for (const x of picks) if (!--t[x]) delete t[x];
  return t;
}
function strike(v, i, tiles, type) {
  const cat = DISASTERS[type];
  if (cat === "pharaoh") return without(tiles, Array(Math.min(2, n(tiles, "pharaoh"))).fill("pharaoh"));
  if (cat === "river") {
    const f = Math.min(2, n(tiles, "flood"));
    return without(tiles, [...Array(f).fill("flood"), ...Array(Math.min(2 - f, n(tiles, "nile"))).fill("nile")]);
  }
  const list = cat === "civ" ? CIV : MON, total = list.reduce((k, t) => k + n(tiles, t), 0);
  const options = discards(tiles, list, Math.min(2, total));
  return options.map((p) => without(tiles, p)).reduce((a, b) => (worth(v, i, b) > worth(v, i, a) ? b : a));
}

// What winning these tiles is worth to seat i, disasters included.
function lotValue(v, i, lot) {
  const p = v.players[i];
  let tiles = { ...p.tiles };
  for (const t of lot) if (!(t in DISASTERS)) tiles[t] = n(tiles, t) + 1;
  for (const t of lot) if (t in DISASTERS) tiles = strike(v, i, tiles, t);
  const crates = p.crates;
  return worth(v, i, tiles, crates) - worth(v, i, p.tiles, crates);
}

// Giving up a sun costs the auctions it could still win this epoch, plus the bidding power
// lost by swapping it for the (usually lower) sun on the board.
function sunCost(v, i, bid) {
  const left = v.players[i].suns.filter((x) => !x.used).length;
  const time = (v.raMax - v.raCount) / v.raMax;
  return 4 * time * (left <= 1 ? 1.3 : 1) + (bid - v.centerSun) * (v.epoch < 3 ? 0.4 : 0.6);
}

function candidates(v, i) {
  const p = v.players[i], free = p.suns.filter((x) => !x.used).map((x) => x.v).sort((a, b) => a - b);
  if (v.phase === "disaster") {
    const d = v.pending, list = d.cat === "civ" ? CIV : MON;
    return discards(p.tiles, list, d.need).map((picks) => ({ a: { type: "discard", picks }, score: worth(v, i, without(p.tiles, picks)) }));
  }
  if (v.phase === "auction") {
    const value = lotValue(v, i, v.track) + 0.3 * Math.max(0, ...v.players.map((_, j) => (j === i ? 0 : lotValue(v, j, v.track))));
    const bids = free.filter((x) => !v.auction.high || x > v.auction.high.v).map((x) => ({ a: { type: "bid", v: x }, score: value - sunCost(v, i, x) }));
    return [{ a: { type: "pass" }, score: 0 }, ...bids];
  }
  const out = [];
  for (const [slot, t] of v.track.entries()) {
    if (t !== "god") out.push({ a: { type: "god", slot }, score: lotValue(v, i, [t]) - 2.5 });
  }
  if (v.godChain) return [{ a: { type: "endTurn" }, score: 0 }, ...out];
  const rivals = v.players.some((q, j) => j !== i && q.suns.some((x) => !x.used));
  out.push({ a: { type: "draw" }, score: !rivals ? 6 : v.raCount === v.raMax - 1 ? 1 : 2 });
  out.push({ a: { type: "invoke" }, score: lotValue(v, i, v.track) - sunCost(v, i, free[0]) - 0.3 });
  return out;
}

// One decision for the bot in `seat`: the best legal action, or with probability ERR[level] a worse legal one.
export function botMove(s, seat, rng = Math.random) {
  const p = s.players[seat], v = view(s, p.id);
  const legal = candidates(v, seat).filter(({ a }) => {
    try { act(structuredClone(s), p.id, a); return true; } catch { return false; }
  });
  if (!legal.length) throw Error("Bot has no legal move.");
  legal.sort((x, y) => y.score - x.score);
  if (legal.length > 1 && rng() < (ERR[p.bot] ?? ERR.normal)) {
    const worse = legal.slice(1);
    return (p.bot === "hard" || rng() < 0.5 ? worse[0] : worse[Math.floor(rng() * worse.length)]).a;
  }
  return legal[0].a;
}

// The room's bot loop (shared/party/bots.js) asks each bot seat for its moves, best first.
export function botMoves(s, id, level, rng = Math.random) {
  const seat = waitingSeat(s);
  if (!s.players[seat]?.bot || s.players[seat].id !== id) return [];
  try { return [botMove(s, seat, rng)]; } catch { return []; }
}

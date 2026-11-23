// Shared vocabulary of the CATAN engine: constants, hands and the bank, the road network, scoring and the robber.
// Every function takes the one state object `s` and mutates it; `apply` in engine.js owns the clone.
import { geometry, YIELD } from "../public/board.js";

export const RES = ["brick", "lumber", "wool", "grain", "ore"];
export const COMM = ["paper", "cloth", "coin"];
export const CARDS = [...RES, ...COMM];
export const COST = {
  road: { brick: 1, lumber: 1 }, ship: { lumber: 1, wool: 1 }, settlement: { brick: 1, lumber: 1, wool: 1, grain: 1 }, city: { grain: 2, ore: 3 },
  dev: { ore: 1, wool: 1, grain: 1 }, knight: { wool: 1, ore: 1 }, promote: { wool: 1, ore: 1 }, activate: { grain: 1 }, wall: { brick: 2 },
};
export const LIMITS = { road: 15, ship: 15, settlement: 5, city: 4, wall: 3, knight: 2 };
export const TRACKS = { trade: "cloth", politics: "coin", science: "paper" };
export const CITY_COMM = { forest: "paper", pasture: "cloth", mountains: "coin" };
export const LONGEST_MIN = 5, ARMY_MIN = 3, BARBARIAN_STEPS = 7, PROGRESS_LIMIT = 4;

export const fail = (m) => { throw Error(m); };
export const geo = (s) => geometry(s.board.rows);
export const seats = (s) => s.players.map((_, i) => i);
export const others = (s, seat) => seats(s).filter((i) => i !== seat);
/** Seats in turn order starting with `from`. */
export const fromSeat = (s, from) => seats(s).map((i) => (from + i) % s.players.length);

// mulberry32 stepped on the state, so a game replays exactly from its seed.
export function rnd(s) {
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const die = (s) => 1 + Math.floor(rnd(s) * 6);
export function shuffle(s, list) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

/** Appends an event. `secret: { seats, ...fields }` is merged into the event only for those seats' views. */
export function emit(s, e) {
  s.events.push({ seq: ++s.seq, ...e });
  if (s.events.length > 150) s.events.splice(0, s.events.length - 150);
}

// ---------- prompts ----------
// A prompt names who must answer: one `player`, or a `need` map of seat -> amount for simultaneous answers.
export const ask = (s, ...prompts) => { s.queue.unshift(...prompts.filter(Boolean)); };
export const prompt = (s) => s.queue[0] ?? null;
export function answered(s, seat) {
  const p = s.queue[0];
  if (p.need) { delete p.need[seat]; if (Object.keys(p.need).length) return; }
  s.queue.shift();
}

// ---------- hands and the bank ----------
export const emptyHand = () => Object.fromEntries(CARDS.map((c) => [c, 0]));
export const handSize = (p) => CARDS.reduce((n, c) => n + p.hand[c], 0);
export const size = (bag) => Object.values(bag).reduce((a, b) => a + b, 0);
export const has = (p, bag) => Object.entries(bag).every(([k, n]) => p.hand[k] >= n);
export const kinds = (s) => (s.opts.ck ? CARDS : RES);

/** Parses client input (`{ brick: 2 }` or `["brick", "brick"]`) into a bag of positive counts over `allowed`. */
export function bag(input, allowed) {
  const out = {};
  const add = (k, n) => {
    if (!allowed.includes(k) || !Number.isInteger(n) || n < 0 || n > 99) fail("That is not a valid set of cards.");
    if (n) out[k] = (out[k] ?? 0) + n;
  };
  if (Array.isArray(input)) for (const k of input) add(k, 1);
  else if (input && typeof input === "object") for (const [k, n] of Object.entries(input)) add(k, n);
  else fail("That is not a valid set of cards.");
  return out;
}
export function pay(s, seat, cost) {
  const p = s.players[seat];
  if (!has(p, cost)) fail("You cannot afford that.");
  for (const [k, n] of Object.entries(cost)) { p.hand[k] -= n; s.bank[k] += n; }
}
/** Takes up to `n` cards from the bank; returns how many arrived. */
export function gain(s, seat, item, n = 1) {
  const got = Math.min(n, s.bank[item]);
  s.bank[item] -= got;
  s.players[seat].hand[item] += got;
  return got;
}
export function transfer(s, from, to, cards) {
  if (!has(s.players[from], cards)) fail("Those cards are not in hand.");
  for (const [k, n] of Object.entries(cards)) { s.players[from].hand[k] -= n; s.players[to].hand[k] += n; }
}
// ---------- pieces ----------
export const owned = (s, seat, type) => Object.values(s.buildings).filter((b) => b.owner === seat && (!type || b.type === type)).length;
export const lines = (s, seat, kind) => Object.values(s.roads).filter((r) => r.owner === seat && r.kind === kind).length;
export const walls = (s, seat) => Object.values(s.buildings).filter((b) => b.owner === seat && b.wall).length;
export const knightsOf = (s, seat, level) => Object.values(s.knights).filter((k) => k.owner === seat && (!level || k.level === level)).length;
export const ownsBuilding = (s, seat, v) => s.buildings[v]?.owner === seat;
/** An opponent's settlement, city or knight on a vertex interrupts a route there. */
export const blocked = (s, seat, v) => (s.buildings[v] && s.buildings[v].owner !== seat) || (s.knights[v] && s.knights[v].owner !== seat) || false;
export const ownEdges = (s, seat, v, kind, except) => geo(s).vertices[v].edges.filter((e) => e !== except && s.roads[e]?.owner === seat && (!kind || s.roads[e].kind === kind));
export const nearPirate = (s, e) => s.pirate != null && geo(s).edges[e].hexes.includes(s.pirate);
export const handLimit = (s, seat) => 7 + 2 * walls(s, seat);
export const robberActive = (s) => !s.opts.ck || s.barbarian.attacks > 0;

// A road or ship continues a line of its own kind, or starts from the player's own settlement or city.
const attaches = (s, seat, e, kind) => [geo(s).edges[e].a, geo(s).edges[e].b].some((v) => ownsBuilding(s, seat, v) || (!blocked(s, seat, v) && ownEdges(s, seat, v, kind).length > 0));
export const canRoad = (s, seat, e) => !!geo(s).edges[e]?.land && !s.roads[e] && attaches(s, seat, e, "road");
export const canShip = (s, seat, e) => s.opts.seafarers && !!geo(s).edges[e]?.sea && !s.roads[e] && !nearPirate(s, e) && attaches(s, seat, e, "ship");
export function canSettle(s, seat, v, setup = false) {
  const g = geo(s), vx = g.vertices[v];
  if (!vx?.land || s.buildings[v] || s.knights[v] || vx.nbrs.some((n) => s.buildings[n])) return false;
  return setup ? vx.island === g.mainIsland : ownEdges(s, seat, v).length > 0;
}
export const canKnight = (s, seat, v) => !!geo(s).vertices[v]?.land && !s.buildings[v] && !s.knights[v] && ownEdges(s, seat, v).length > 0;
/** A ship may sail on when it is open-ended, was not built this turn, and does not touch the pirate's hex. */
export function movableShip(s, seat, e) {
  const r = s.roads[e];
  return !!r && r.owner === seat && r.kind === "ship" && r.turn !== s.turnNo && !nearPirate(s, e) && openEdge(s, e);
}
export function shipMoves(s, seat, from) {
  if (!movableShip(s, seat, from)) return [];
  const saved = s.roads[from];
  delete s.roads[from];
  const to = geo(s).edges.filter((e) => e.id !== from && canShip(s, seat, e.id)).map((e) => e.id);
  s.roads[from] = saved;
  return to;
}
/** An open road or ship has an end with no piece of its owner attached (Diplomat). */
export function openEdge(s, e) {
  const r = s.roads[e], ed = geo(s).edges[e];
  return !!r && [ed.a, ed.b].some((v) => !ownsBuilding(s, r.owner, v) && s.knights[v]?.owner !== r.owner && ownEdges(s, r.owner, v, null, e).length === 0);
}
/** Where a knight standing on `from` can go along its owner's roads and ships. */
export function knightReach(s, seat, from, level = 0) {
  const g = geo(s), seen = new Set([from]), todo = [from], empty = [], displace = [];
  while (todo.length) {
    const u = todo.pop();
    for (const e of ownEdges(s, seat, u)) {
      const w = g.edges[e].a === u ? g.edges[e].b : g.edges[e].a;
      if (seen.has(w)) continue;
      seen.add(w);
      const k = s.knights[w];
      if (!s.buildings[w] && !k) empty.push(w);
      else if (k && k.owner !== seat && k.level < level) displace.push(w);
      if (!blocked(s, seat, w)) todo.push(w);
    }
  }
  return { empty, displace };
}

// ---------- longest trade route, largest army, victory points ----------
/** Longest trail of the player's roads and ships. Opponent pieces cut it; road and ship join only at an own building. */
export function routeLength(s, seat) {
  const g = geo(s), mine = Object.keys(s.roads).map(Number).filter((e) => s.roads[e].owner === seat), used = new Set();
  let best = 0;
  const walk = (e, v, len) => {
    if (len > best) best = len;
    if (blocked(s, seat, v)) return;
    for (const next of g.vertices[v].edges) {
      if (used.has(next) || s.roads[next]?.owner !== seat) continue;
      if (s.roads[next].kind !== s.roads[e].kind && !ownsBuilding(s, seat, v)) continue;
      used.add(next);
      walk(next, g.edges[next].a === v ? g.edges[next].b : g.edges[next].a, len + 1);
      used.delete(next);
    }
  };
  for (const e of mine) { used.add(e); walk(e, g.edges[e].a, 1); walk(e, g.edges[e].b, 1); used.delete(e); }
  return best;
}
export function updateLongestRoad(s) {
  const len = seats(s).map((i) => routeLength(s, i)), max = Math.max(...len), held = s.longestRoad.owner;
  let owner = null;
  if (max >= LONGEST_MIN) {
    const leaders = seats(s).filter((i) => len[i] === max);
    owner = leaders.includes(held) ? held : leaders.length === 1 ? leaders[0] : null;
  }
  if (owner !== held) emit(s, { type: "longestRoad", player: owner, from: held, length: max });
  s.longestRoad = { owner, length: owner == null ? 0 : max };
}
export function updateLargestArmy(s) {
  const held = s.largestArmy.owner, bar = held == null ? ARMY_MIN - 1 : s.players[held].army;
  const taker = seats(s).find((i) => s.players[i].army > bar);
  if (taker == null) return;
  s.largestArmy = { owner: taker, size: s.players[taker].army };
  if (taker !== held) emit(s, { type: "largestArmy", player: taker, from: held, size: s.players[taker].army });
}
/** `hidden` adds the victory point development cards only their owner knows about. */
export function vp(s, seat, hidden = true) {
  const p = s.players[seat];
  let n = p.vpCards.length + p.defender + 2 * p.islandBonus;
  for (const b of Object.values(s.buildings)) if (b.owner === seat) n += (b.type === "city" ? 2 : 1) + (b.metropolis ? 2 : 0);
  if (s.longestRoad.owner === seat) n += 2;
  if (s.largestArmy.owner === seat) n += 2;
  if (s.merchant?.owner === seat) n += 1;
  if (hidden) n += p.dev.filter((d) => d.type === "vp").length;
  return n;
}

// ---------- trade rates ----------
export function harborsOf(s, seat) {
  const g = geo(s);
  return s.board.harbors.filter((h) => ownsBuilding(s, seat, g.edges[h.edge].a) || ownsBuilding(s, seat, g.edges[h.edge].b)).map((h) => h.type);
}
/** How many cards of `item` the bank takes for one card. */
export function rate(s, seat, item) {
  const harbors = harborsOf(s, seat), g = geo(s);
  if (harbors.includes(item) || s.turn.fleet.includes(item) && s.current === seat) return 2;
  if (COMM.includes(item) && s.players[seat].improvements.trade >= 3) return 2;
  if (s.merchant?.owner === seat && YIELD[g.hexes[s.merchant.hex].terrain] === item) return 2;
  return harbors.includes("any") ? 3 : 4;
}

// ---------- robber and pirate ----------
export function robberVictims(s, seat, piece, hex) {
  const h = geo(s).hexes[hex];
  const owners = piece === "robber" ? h.corners.map((v) => s.buildings[v]?.owner) : h.edges.map((e) => (s.roads[e]?.kind === "ship" ? s.roads[e].owner : undefined));
  return [...new Set(owners)].filter((o) => o != null && o !== seat && handSize(s.players[o]) > 0);
}
export const robberHexes = (s, piece) => geo(s).hexes.filter((h) => (piece === "robber" ? h.land && h.id !== s.robber : !h.land && h.id !== s.pirate)).map((h) => h.id);
// The steal fan, as in Sea Salt & Paper: the victim's hand lies face down in a shuffled row, the victim may reshuffle it
// as often as they like, and the thief picks a slot. `order[slot]` indexes the victim's cards listed in CARDS order.
// cause: "robber" | "pirate" | "knight" (the Knight development card moving the robber) | "bishop".
function startSteal(s, thief, victims, cause) {
  const [victim, ...rest] = victims.filter((v) => handSize(s.players[v]) > 0);
  if (victim == null) return;
  const slots = handSize(s.players[victim]);
  s.steal = { thief, victim, order: shuffle(s, [...Array(slots).keys()]), shuffles: 0, cause, rest };
  emit(s, { type: "stealAim", by: thief, from: victim, cause, slots });
  ask(s, { type: "stealPick", player: thief, victim, cause });
}
export function stealAim(s, seat, a) {
  const p = prompt(s), victim = Number(a.victim);
  if (!p.victims.includes(victim)) fail("You cannot steal from that player.");
  answered(s, seat);
  startSteal(s, seat, [victim], p.cause);
}
export function shuffleHand(s, seat) {
  if (prompt(s)?.type !== "stealPick" || s.steal.victim !== seat) fail("Nobody is choosing from your hand.");
  shuffle(s, s.steal.order);
  s.steal.shuffles++;
  emit(s, { type: "stealShuffle", by: seat, shuffles: s.steal.shuffles });
}
export function stealPick(s, seat, a) {
  if (prompt(s).type === "stealAim") fail("Choose who to steal from first.");
  const st = s.steal, slot = Number(a.slot);
  if (!Number.isInteger(slot) || slot < 0 || slot >= st.order.length) fail("Choose one of their cards.");
  const card = CARDS.flatMap((c) => Array(s.players[st.victim].hand[c]).fill(c))[st.order[slot]];
  transfer(s, st.victim, seat, { [card]: 1 });
  s.steal = null;
  answered(s, seat);
  emit(s, { type: "steal", by: seat, from: st.victim, slot, cause: st.cause, secret: { seats: [seat, st.victim], card } });
  startSteal(s, seat, st.rest, st.cause);
}
export function moveRobber(s, seat, a) {
  const p = prompt(s), piece = a.piece ?? p.pieces[0], hex = Number(a.hex);
  if (!p.pieces.includes(piece)) fail("That piece cannot be moved now.");
  if (!robberHexes(s, piece).includes(hex)) fail(piece === "robber" ? "The robber must move to another land hex." : "The pirate must move to another sea hex.");
  const from = s[piece];
  s[piece] = hex;
  emit(s, { type: piece, player: seat, hex, from });
  const victims = robberVictims(s, seat, piece, hex), cause = p.bishop ? "bishop" : piece === "pirate" ? "pirate" : p.knight ? "knight" : "robber";
  answered(s, seat);
  if (p.bishop) startSteal(s, seat, fromSeat(s, seat).filter((i) => victims.includes(i)), cause);
  else if (victims.length === 1) startSteal(s, seat, victims, cause);
  else if (victims.length > 1) ask(s, { type: "stealAim", player: seat, victims, cause });
}

// Featherfield shared rules data: foods, habitats, nests, powers, bonus cards, round goals and
// scoring helpers. Imported by the Worker engine and by the browser client.
import { BIRDS, BIRD } from "./birds.js";
export { BIRDS, BIRD };

export const FOOD = {
  w: { name: "Insect", color: "#6f8a2e" },
  s: { name: "Seed", color: "#c9a23a" },
  f: { name: "Fish", color: "#4a7fb0" },
  b: { name: "Berry", color: "#b2344e" },
  m: { name: "Mouse", color: "#8a7462" },
  n: { name: "Nectar", color: "#c55aa8" },
  "*": { name: "Any food", color: "#8a8a8a" },
};
export const BASE_FOODS = ["w", "s", "f", "b", "m"];
export const HAB = {
  forest: { name: "Woodland", action: "Gain food", gains: [1, 1, 2, 2, 3, 3], trade: "Discard 1 card for 1 more food", color: "#5f8f5a" },
  grassland: { name: "Meadow", action: "Lay eggs", gains: [2, 2, 3, 3, 4, 4], trade: "Discard 1 food for 1 more egg", color: "#d8b24a" },
  wetland: { name: "Wetland", action: "Draw cards", gains: [1, 1, 2, 2, 3, 3], trade: "Discard 1 egg for 1 more card", color: "#5f93c4" },
};
export const HABS = ["forest", "grassland", "wetland"];
export const TRADE_AT = [false, true, false, true, false, true];
export const EGG_COST = [0, 1, 1, 2, 2];
export const NEST = { cup: "Cup", cavity: "Cavity", ground: "Ground", platform: "Platform", any: "Any nest" };
export const CUBES = [8, 7, 6, 5];
export const DICE = { base: ["w", "s", "f", "b", "m", "w/s"], oceania: ["w", "s/n", "f", "b/n", "m", "w/s"] };
export const SETS = { b: "Core", e: "Europe", o: "Oceania" };

export const COLORS = {
  brown: { label: "When activated", bg: "#8a6440" },
  white: { label: "When played", bg: "#b9b1a0" },
  pink: { label: "Once between turns", bg: "#d77ea4" },
  teal: { label: "Round end", bg: "#3c9a96" },
  yellow: { label: "Game end", bg: "#d9a92a" },
};
export const powerColor = (code) => !code ? null : code[0] === "W" ? "white" : code[0] === "P" ? "pink" : code[0] === "T" ? "teal" : code[0] === "Y" ? "yellow" : "brown";

const F = (k) => (FOOD[k] ? `[${FOOD[k].name.toLowerCase()}]` : "");
export const NEST_SHORT = { c: "cup", v: "cavity", g: "ground", p: "platform" };
const Nn = (k) => (NEST[NEST_SHORT[k] ?? k] ?? "").toLowerCase();
export const HAB_SHORT = { f: "forest", g: "grassland", w: "wetland" };
const H = (k) => HAB[HAB_SHORT[k] ?? k]?.name ?? "";
// Card text, written for this table.
export function powerText(code) {
  if (!code) return "";
  const [k, a, b] = code.split(":");
  const t = {
    td: "Tuck 1 card from your hand behind this bird. If you do, draw 1 card.",
    gs: `Gain 1 ${F(a)} from the supply.`,
    gfc: `Take 1 ${F(a)} from the birdfeeder, if there is one, and cache it on this bird.`,
    gf: `Take 1 ${F(a)} from the birdfeeder, if there is one.`,
    cs: `Cache 1 ${F(a)} from the supply on this bird.`,
    ag: `Every player gains 1 ${F(a)} from the supply.`,
    pd: `Hunt: roll every die outside the birdfeeder. If any shows ${F(a)}, cache 1 ${F(a)} on this bird.`,
    pl: `Hunt: turn over the top card of the deck. If its wingspan is under ${a} cm, tuck it behind this bird. If not, discard it.`,
    lt: "Lay 1 egg on this bird.",
    ln: `Lay 1 egg on each of your birds with a ${Nn(a)} nest, this one included.`,
    la: "Lay 1 egg on any one of your birds.",
    ad: "Every player draws 1 card from the deck.",
    ef: "You may discard 1 egg from another of your birds. If you do, gain 2 food of your choice from the supply.",
    tf: `Tuck 1 card from your hand behind this bird. If you do, gain 1 ${F(a)} from the supply.`,
    tk: "Tuck the top card of the deck behind this bird.",
    dr: `Draw ${a} card${a > 1 ? "s" : ""} from the deck.`,
    rp: "Use the brown power of one other bird in this habitat again.",
    Wd: `Draw ${a} card${a > 1 ? "s" : ""} from the deck.`,
    Wg: `Gain ${b} ${F(a)} from the supply.`,
    Wl: `Lay ${a} egg${a > 1 ? "s" : ""} on this bird.`,
    Wp: `Play another bird in your ${H(a)}. Pay its normal food and egg cost.`,
    Wb: "Draw 2 bonus cards and keep 1.",
    Wa: `Take every ${F(a)} in the birdfeeder.`,
    Pe: `When another player takes the lay eggs action, lay 1 egg on one of your birds with a ${Nn(a)} nest.`,
    Pg: `When another player takes the gain food action, take 1 ${F(a)} from the birdfeeder, if there is one.`,
    Pf: `When another player plays a bird in their ${H(a)}, gain 1 ${F(b)} from the supply.`,
    Pp: `When another player's hunt succeeds, gain 1 ${F(a)} from the supply.`,
    Tg: `Gain 1 ${F(a)} from the supply.`,
    Tc: a === "*" ? "Cache 1 food of any kind from the supply on this bird." : `Cache 1 ${F(a)} from the supply on this bird.`,
    Td: "Draw 1 card from the deck.",
    Tl: "Lay 1 egg on this bird.",
    Tk: "Tuck the top card of the deck behind this bird.",
    Yl: `Lay 1 egg on each of your birds with a ${Nn(a)} nest.`,
    Yk: `Tuck ${a} cards from the deck behind this bird.`,
    Yc: `Cache ${b} ${F(a)} from the supply on this bird.`,
  }[k];
  return t ?? code;
}
export const isHunter = (b) => !!b.power && /^(pd|pl)/.test(b.power);
export const fullHab = (b) => b.hab;

/* ---------------- Bonus cards ---------------- */
const birdsOf = (p) => HABS.flatMap((h) => p.board[h]).map((x) => ({ ...x, b: BIRD[x.id] }));
const tiers = (n, t) => t.reduce((v, [min, pts]) => (n >= min ? pts : v), 0);
const nestIs = (x, n) => x.b.nest === n || x.b.nest === "any";
const only = (h) => (x) => x.b.hab.length === 1 && x.b.hab[0] === h;
export const BONUS = [
  { id: "B1", set: "b", name: "Cup Weaver", text: "Birds with a cup nest (any-nest birds count).", tiers: [[4, 4], [6, 7]], f: (p) => birdsOf(p).filter((x) => nestIs(x, "cup")).length },
  { id: "B2", set: "b", name: "Hollow Keeper", text: "Birds with a cavity nest (any-nest birds count).", tiers: [[4, 4], [6, 7]], f: (p) => birdsOf(p).filter((x) => nestIs(x, "cavity")).length },
  { id: "B3", set: "b", name: "Ground Watcher", text: "Birds with a ground nest (any-nest birds count).", tiers: [[4, 4], [6, 7]], f: (p) => birdsOf(p).filter((x) => nestIs(x, "ground")).length },
  { id: "B4", set: "b", name: "Platform Spotter", text: "Birds with a platform nest (any-nest birds count).", tiers: [[4, 4], [6, 7]], f: (p) => birdsOf(p).filter((x) => nestIs(x, "platform")).length },
  { id: "B5", set: "b", name: "Woodland Specialist", text: "Birds that can live only in the Woodland.", tiers: [[3, 3], [5, 7]], f: (p) => birdsOf(p).filter(only("forest")).length },
  { id: "B6", set: "b", name: "Meadow Specialist", text: "Birds that can live only in the Meadow.", tiers: [[3, 3], [5, 7]], f: (p) => birdsOf(p).filter(only("grassland")).length },
  { id: "B7", set: "b", name: "Wetland Specialist", text: "Birds that can live only in the Wetland.", tiers: [[3, 3], [5, 7]], f: (p) => birdsOf(p).filter(only("wetland")).length },
  { id: "B8", set: "b", name: "Broad Wings", text: "Birds with a wingspan over 100 cm.", tiers: [[3, 3], [5, 6]], f: (p) => birdsOf(p).filter((x) => x.b.len > 100).length },
  { id: "B9", set: "b", name: "Small Wonders", text: "Birds with a wingspan of 30 cm or less.", tiers: [[4, 3], [6, 6]], f: (p) => birdsOf(p).filter((x) => x.b.len <= 30).length },
  { id: "B10", set: "b", name: "Angler's Notebook", text: "Birds that eat fish. 1 point each.", each: 1, f: (p) => birdsOf(p).filter((x) => x.b.cost.includes("f")).length },
  { id: "B11", set: "b", name: "Orchard Survey", text: "Birds that eat berries. 1 point each.", each: 1, f: (p) => birdsOf(p).filter((x) => x.b.cost.includes("b")).length },
  { id: "B12", set: "b", name: "Hunter Tally", text: "Birds with a hunt power. 1 point each.", each: 1, f: (p) => birdsOf(p).filter((x) => isHunter(x.b)).length },
  { id: "B13", set: "b", name: "Bargain Birds", text: "Birds worth 3 points or fewer. 1 point each.", each: 1, f: (p) => birdsOf(p).filter((x) => x.b.pts <= 3).length },
  { id: "B14", set: "b", name: "Full House", text: "Birds holding as many eggs as they can (limit 1 or more). 1 point each.", each: 1, f: (p) => birdsOf(p).filter((x) => x.b.eggs > 0 && x.eggs >= x.b.eggs).length },
  { id: "B15", set: "b", name: "Pantry Count", text: "Birds with food cached on them. 1 point each.", each: 1, f: (p) => birdsOf(p).filter((x) => x.cache > 0).length },
  { id: "B16", set: "b", name: "Flock Census", text: "Birds with cards tucked behind them. 1 point each.", each: 1, f: (p) => birdsOf(p).filter((x) => x.tuck > 0).length },
  { id: "B17", set: "b", name: "Busy Mornings", text: "Birds with a brown power.", tiers: [[5, 3], [7, 6]], f: (p) => birdsOf(p).filter((x) => powerColor(x.b.power) === "brown").length },
  { id: "B18", set: "b", name: "Mouse Patrol", text: "Birds that eat mice. 1 point each.", each: 1, f: (p) => birdsOf(p).filter((x) => x.b.cost.includes("m")).length },
  { id: "E1", set: "e", name: "Dusk Chorus", text: "Birds with a round-end power. 2 points each.", each: 2, f: (p) => birdsOf(p).filter((x) => powerColor(x.b.power) === "teal").length },
  { id: "E2", set: "e", name: "Empty Nests", text: "Birds with no eggs on them. 1 point each.", each: 1, f: (p) => birdsOf(p).filter((x) => !x.eggs).length },
  { id: "E3", set: "e", name: "Long Hedge", text: "Birds in your fullest habitat. 1 point each.", each: 1, f: (p) => Math.max(...HABS.map((h) => p.board[h].length)) },
  { id: "E4", set: "e", name: "Middle Wings", text: "Birds with a wingspan from 50 to 100 cm.", tiers: [[4, 3], [6, 6]], f: (p) => birdsOf(p).filter((x) => x.b.len >= 50 && x.b.len <= 100).length },
  { id: "E5", set: "e", name: "Night Shift", text: "Owls. 2 points each.", each: 2, f: (p) => birdsOf(p).filter((x) => x.b.art === "owl").length },
  { id: "E6", set: "e", name: "Light Eaters", text: "Birds that cost exactly 1 food. 1 point each.", each: 1, f: (p) => birdsOf(p).filter((x) => (x.b.alt ? 1 : x.b.cost.length) === 1).length },
  { id: "O1", set: "o", name: "Sweet Tooth", text: "Birds that eat nectar. 2 points each.", each: 2, f: (p) => birdsOf(p).filter((x) => x.b.cost.includes("n")).length },
  { id: "O2", set: "o", name: "Long Game", text: "Birds with a game-end power. 2 points each.", each: 2, f: (p) => birdsOf(p).filter((x) => powerColor(x.b.power) === "yellow").length },
  { id: "O3", set: "o", name: "Big Appetites", text: "Birds that cost 3 or more food.", tiers: [[3, 3], [5, 7]], f: (p) => birdsOf(p).filter((x) => !x.b.alt && x.b.cost.length >= 3).length },
  { id: "O4", set: "o", name: "Not Fussy", text: "Birds with an any-food cost. 1 point each.", each: 1, f: (p) => birdsOf(p).filter((x) => x.b.cost.includes("*")).length },
  { id: "O5", set: "o", name: "Clutch Count", text: "Eggs across all your birds.", tiers: [[10, 3], [15, 6]], f: (p) => birdsOf(p).reduce((a, x) => a + x.eggs, 0) },
  { id: "O6", set: "o", name: "Either Way", text: "Birds with a this-or-that food cost. 1 point each.", each: 1, f: (p) => birdsOf(p).filter((x) => x.b.alt).length },
];
export const BONUS_BY = Object.fromEntries(BONUS.map((b) => [b.id, b]));
export const bonusPoints = (card, p) => { const n = card.f(p); return card.each ? n * card.each : tiers(n, card.tiers); };

/* ---------------- Round goals ---------------- */
const eggsIn = (p, h) => p.board[h].reduce((a, x) => a + x.eggs, 0);
export const GOALS = [
  { id: "G1", set: "b", text: "Birds in the Woodland", f: (p) => p.board.forest.length },
  { id: "G2", set: "b", text: "Birds in the Meadow", f: (p) => p.board.grassland.length },
  { id: "G3", set: "b", text: "Birds in the Wetland", f: (p) => p.board.wetland.length },
  { id: "G4", set: "b", text: "Eggs in the Woodland", f: (p) => eggsIn(p, "forest") },
  { id: "G5", set: "b", text: "Eggs in the Meadow", f: (p) => eggsIn(p, "grassland") },
  { id: "G6", set: "b", text: "Eggs in the Wetland", f: (p) => eggsIn(p, "wetland") },
  { id: "G7", set: "b", text: "Eggs in cup nests", f: (p) => birdsOf(p).filter((x) => nestIs(x, "cup")).reduce((a, x) => a + x.eggs, 0) },
  { id: "G8", set: "b", text: "Eggs in cavity nests", f: (p) => birdsOf(p).filter((x) => nestIs(x, "cavity")).reduce((a, x) => a + x.eggs, 0) },
  { id: "G9", set: "b", text: "Eggs in ground nests", f: (p) => birdsOf(p).filter((x) => nestIs(x, "ground")).reduce((a, x) => a + x.eggs, 0) },
  { id: "G10", set: "b", text: "Eggs in platform nests", f: (p) => birdsOf(p).filter((x) => nestIs(x, "platform")).reduce((a, x) => a + x.eggs, 0) },
  { id: "G11", set: "b", text: "Sets of eggs, one in each habitat", f: (p) => Math.min(...HABS.map((h) => eggsIn(p, h))) },
  { id: "G12", set: "b", text: "Birds in play", f: (p) => birdsOf(p).length },
  { id: "G13", set: "e", text: "Birds with tucked cards", f: (p) => birdsOf(p).filter((x) => x.tuck).length },
  { id: "G14", set: "e", text: "Food in your supply", f: (p) => Object.values(p.food).reduce((a, n) => a + n, 0) },
  { id: "G15", set: "e", text: "Cards in hand", f: (p) => p.hand.length },
  { id: "G16", set: "e", text: "Birds with no eggs", f: (p) => birdsOf(p).filter((x) => !x.eggs).length },
  { id: "G17", set: "o", text: "Birds worth more than 4 points", f: (p) => birdsOf(p).filter((x) => x.b.pts > 4).length },
  { id: "G18", set: "o", text: "Food in the costs of your birds", f: (p) => birdsOf(p).reduce((a, x) => a + (x.b.alt ? 1 : x.b.cost.length), 0) },
  { id: "G19", set: "o", text: "Action cubes on play a bird", f: (p) => p.cubes.play },
  { id: "G20", set: "o", text: "Birds with cached food", f: (p) => birdsOf(p).filter((x) => x.cache).length },
];
export const GOAL_BY = Object.fromEntries(GOALS.map((g) => [g.id, g]));
export const GOAL_PTS = [[4, 1, 0], [5, 2, 1], [6, 3, 2], [7, 4, 3]];

// Place rewards among counts (competitive side). Ties share the places they span, rounded down. Zero scores nothing.
export function rankPoints(counts, table) {
  const order = [...new Set(counts.filter((c) => c > 0))].sort((a, b) => b - a);
  const out = counts.map(() => 0); let place = 0;
  for (const c of order) {
    const who = counts.map((v, i) => (v === c ? i : -1)).filter((i) => i >= 0);
    const pool = who.reduce((a, _, k) => a + (table[place + k] ?? 0), 0);
    for (const i of who) out[i] = Math.floor(pool / who.length);
    place += who.length; if (place >= table.length) break;
  }
  return out;
}

/* ---------------- Paying for birds ---------------- */
// Can `pay` (array of food letters) cover the bird's cost? Nectar is wild when `wild` is on.
// Any two food may stand in for one.
export function covers(bird, pay, wild = false) {
  const costs = bird.alt ? bird.cost.map((c) => [c]) : [bird.cost];
  return costs.some((cost) => fit([...cost], [...pay], wild));
}
function fit(cost, pay, wild) {
  if (!cost.length) return pay.length === 0;
  const [c, ...rest] = cost;
  const tried = new Set();
  for (let i = 0; i < pay.length; i++) {
    const t = pay[i]; if (tried.has(t)) continue; tried.add(t);
    if (t === c || c === "*" || (wild && t === "n")) { const left = pay.filter((_, k) => k !== i); if (fit(rest, left, wild)) return true; }
  }
  for (let i = 0; i < pay.length; i++) for (let j = i + 1; j < pay.length; j++) {
    const left = pay.filter((_, k) => k !== i && k !== j); if (fit(rest, left, wild)) return true;
  }
  return false;
}
// Cheapest payment from a food supply: exact matches first, then nectar, then any spare food, then two-for-one.
export function autoPay(bird, food, wild = false) {
  const options = bird.alt ? bird.cost.map((c) => [c]) : [bird.cost];
  let best = null;
  for (const cost of options) {
    const left = { ...food }, pay = [], need = [];
    for (const c of cost) if (c !== "*" && left[c] > 0) { left[c]--; pay.push(c); } else need.push(c);
    let ok = true;
    for (const c of need) {
      const order = c === "*" ? ["s", "w", "b", "m", "f", "n"].sort((a, b) => (left[b] ?? 0) - (left[a] ?? 0)) : wild ? ["n"] : [];
      const k = order.find((x) => left[x] > 0);
      if (k) { left[k]--; pay.push(k); continue; }
      const spare = Object.keys(left).filter((x) => left[x] > 0).sort((a, b) => left[b] - left[a]);
      const two = []; for (const x of spare) while (left[x] > 0 && two.length < 2) { left[x]--; two.push(x); }
      if (two.length < 2) { ok = false; break; }
      pay.push(...two);
    }
    if (ok && (!best || pay.length < best.length)) best = pay;
  }
  return best;
}

/* ---------------- Scoring ---------------- */
export function tally(p, s) {
  const birds = birdsOf(p);
  const row = {
    birds: birds.reduce((a, x) => a + x.b.pts, 0),
    bonus: p.bonus.reduce((a, id) => a + bonusPoints(BONUS_BY[id], p), 0),
    goals: p.goalPts.reduce((a, n) => a + n, 0),
    eggs: birds.reduce((a, x) => a + x.eggs, 0),
    cache: birds.reduce((a, x) => a + x.cache, 0),
    tuck: birds.reduce((a, x) => a + x.tuck, 0),
    nectar: p.nectarPts ?? 0,
  };
  row.total = Object.values(row).reduce((a, n) => a + n, 0);
  return row;
}

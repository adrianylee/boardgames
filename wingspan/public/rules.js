// Featherfield shared rules data: foods, habitats, nests, powers, bonus cards, round goals and
// scoring helpers. Imported by the Worker engine and by the browser client.
import { BIRDS, BIRD } from "./birds.js";
import { TEXT as B1 } from "./powers/b1.js";
import { TEXT as B2 } from "./powers/b2.js";
import { TEXT as X } from "./powers/x.js";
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
  forest: { name: "Woodland", action: "Gain food", gain: "food", color: "#5f8f5a" },
  grassland: { name: "Meadow", action: "Lay eggs", gain: "eggs", color: "#d8b24a" },
  wetland: { name: "Wetland", action: "Draw cards", gain: "cards", color: "#5f93c4" },
};
export const HABS = ["forest", "grassland", "wetland"];
// Player mats: each row has six spaces (the sixth is exposed once five birds sit there). A space gives
// `n`, then offers `trades` optional upgrades and, on the Oceania mat, an optional `reset`.
// `pay` lists what an upgrade may cost: card, food, egg or nectar.
const row = (n, trades, reset = [0, 0, 0, 0, 0, 0]) => n.map((v, i) => ({ n: v, trades: trades[i], reset: !!reset[i] }));
export const MATS = {
  base: {
    forest: { spaces: row([1, 1, 2, 2, 3, 3], [0, 1, 0, 1, 0, 1]), pay: ["card"], trade: "Discard 1 card for 1 more food" },
    grassland: { spaces: row([2, 2, 3, 3, 4, 4], [0, 1, 0, 1, 0, 1]), pay: ["food"], trade: "Discard 1 food for 1 more egg" },
    wetland: { spaces: row([1, 1, 2, 2, 3, 3], [0, 1, 0, 1, 0, 1]), pay: ["egg"], trade: "Discard 1 egg for 1 more card" },
  },
  oceania: {
    forest: { spaces: row([1, 2, 2, 2, 3, 4], [1, 0, 1, 1, 1, 0], [0, 1, 0, 1, 0, 0]), pay: ["card"], trade: "Discard 1 card for 1 more food", reset: "Discard 1 food to reset the birdfeeder" },
    grassland: { spaces: row([1, 2, 2, 2, 3, 4], [1, 0, 1, 2, 1, 0]), pay: ["card", "food"], trade: "Discard 1 card or 1 food for 1 more egg" },
    wetland: { spaces: row([1, 2, 2, 2, 3, 4], [1, 0, 1, 1, 1, 0], [0, 1, 0, 1, 0, 0]), pay: ["egg", "nectar"], trade: "Discard 1 egg or 1 nectar for 1 more card", reset: "Discard 1 food to reset the bird tray" },
  },
};
// Birds in play for these lobby options. Nectar-cost birds need the Oceania nectar dice and supply.
export const inDeck = (b, opts) => (b.set === "b" || (b.set === "e" && opts.europe) || (b.set === "o" && opts.oceania) || (b.set === "p" && opts.promos)) && (opts.oceania || !b.cost.includes("n"));
export const matOf = (opts) => MATS[opts?.oceania ? "oceania" : "base"];
// Wingspan conditions: a flightless bird (len null) satisfies any of them.
export const wingUnder = (b, cm) => b.len == null || b.len < cm;
export const wingOver = (b, cm) => b.len == null || b.len > cm;
export const wingText = (b) => (b.len == null ? "flightless" : `${b.len} cm`);
export const REGIONS = { N: "North America", C: "Central America", S: "South America", E: "Europe", A: "Asia", F: "Africa", O: "Oceania" };
export const EGG_COST = [0, 1, 1, 2, 2];
export const NEST = { cup: "Cup", cavity: "Cavity", ground: "Ground", platform: "Platform", any: "Any nest", none: "No nest" };
export const CUBES = [8, 7, 6, 5];
export const DICE = { base: ["w", "s", "f", "b", "m", "w/s"], oceania: ["w", "s/n", "f", "b/n", "m", "w/s"] };
export const SETS = { b: "Core", e: "Europe", o: "Oceania", p: "Promo" };

export const COLORS = {
  brown: { label: "When activated", bg: "#8a6440" },
  white: { label: "When played", bg: "#b9b1a0" },
  pink: { label: "Once between turns", bg: "#d77ea4" },
  teal: { label: "Round end", bg: "#3c9a96" },
  yellow: { label: "Game end", bg: "#d9a92a" },
};
export const NEST_SHORT = { c: "cup", v: "cavity", g: "ground", p: "platform", "*": "any", "-": "none" };
export const HAB_SHORT = { f: "forest", g: "grassland", w: "wetland" };
const F = (k) => (FOOD[k] ? `[${FOOD[k].name.toLowerCase()}]` : "");
const Fs = (ks = "") => { const l = [...ks].map(F); return l.length < 3 ? l.join(" or ") : `${l.slice(0, -1).join(", ")} or ${l.at(-1)}`; };
const Nn = (k) => (k === "*" ? "any" : (NEST[NEST_SHORT[k] ?? k] ?? "").toLowerCase());
const Ns = (ks = "") => [...ks].map(Nn).join(" or ");
const H = (k) => HAB[HAB_SHORT[k] ?? k]?.name ?? "";
const cards = (n) => `${n} card${+n === 1 ? "" : "s"}`;
const side = { L: "on your left", R: "on your right", LR: "on your left or right" };
// Card text, written for this table. Each code is the rules engine's name for one real card power.
const GROUP_TEXT = { ...B1, ...B2, ...X };
export function powerText(code) {
  if (!code) return "";
  const [k, a, b, c, d] = code.split(":");
  const t = {
    huntDie: `Hunt: roll every die outside the birdfeeder. If any shows ${F(a)}, cache 1 ${F(a)} from the supply on this bird.`,
    huntDieAll: `Hunt: roll every die outside the birdfeeder. Cache 1 ${F(a)} from the supply on this bird for each die showing ${F(a)}.`,
    huntCard: `Hunt: turn over the top card of the deck. If its wingspan is under ${a} cm, tuck it behind this bird. If not, discard it.`,
    huntBig: `Hunt: turn over the top card of the deck. If its wingspan is over ${a} cm, tuck it behind this bird and cache 1 ${F(b)} from the supply. If not, discard it.`,
    tuckDraw: "Tuck 1 card from your hand behind this bird. If you do, draw 1 card.",
    tuckEgg: "Tuck 1 card from your hand behind this bird. If you do, you may lay 1 egg on this bird.",
    tuckFood: `Tuck 1 card from your hand behind this bird. If you do, gain 1 ${F(a)} from the supply.`,
    tuckAllGain: `Tuck 1 card from your hand behind this bird. If you do, every player gains 1 ${F(a)} from the supply.`,
    tuckMiner: "Tuck 1 card from your hand behind this bird. If you do, lay up to 2 eggs on this bird, and every other player may lay 1 egg.",
    tuckUpTo: `Tuck up to ${cards(a)} from your hand behind this bird. If you tuck any, gain 1 ${F(b)} from the supply.`,
    tuckRow: `Pick 1 to ${a} birds in ${b ? `your ${H(b)}` : "this habitat"} and tuck 1 card from your hand behind each.${c ? " If you tuck any, draw 1 card." : ""}`,
    payTuck: `Discard 1 ${F(a)} to tuck ${cards(b)} from the deck behind this bird.`,
    drawDiscard: `Draw ${cards(a)}. If you do, discard ${cards(b)} from your hand at the end of your turn.`,
    feederCache: `Take 1 ${F(a)} from the birdfeeder, if there is one. You may cache it on this bird.`,
    feeder: `Take 1 ${Fs(a)} from the birdfeeder, if there is one.`,
    eggFood: `Discard 1 egg from another of your birds to gain ${a} food of your choice from the supply.`,
    move: "If this is the rightmost bird in its habitat, move it to the end of another habitat it can live in.",
    allDraw: "Every player draws 1 card from the deck.",
    allGain: `Every player gains 1 ${F(a)} from the supply.`,
    steal: `Take 1 ${a === "*" ? "food" : F(a)} from another player's supply and ${b === "cache" ? "cache it on this bird" : "add it to your supply"}. That player takes 1 die from the birdfeeder.`,
    allLay: `Every player lays 1 egg on a bird with a ${Nn(a)} nest. You may lay 1 more egg on a second ${Nn(a)} bird.`,
    layThis: "Lay 1 egg on this bird.",
    layAny: "Lay 1 egg on any one of your birds.",
    layAdjacent: "Lay 1 egg on a bird next to this one: left, right, above or below.",
    fewest: `The player or players with the fewest birds in their ${H(a)} draw 1 card.`,
    repeat: "Use the brown power of one other bird in this habitat again.",
    repeatHunt: "Use the hunt power of one other bird in this habitat again.",
    resetGain: `Reset the birdfeeder. Then take 1 ${a === "*" ? "die" : Fs(a)} from it, if there is one.`,
    resetCache: `Reset the birdfeeder. Then cache 1 ${Fs(a)} from it on this bird, if there is one.`,
    gain: `Gain ${b} ${F(a)} from the supply.`,
    cache: `Cache 1 ${F(a)} from the supply on this bird.`,
    eachFeeder: "Each player takes 1 die from the birdfeeder, starting with you.",
    eggDraw: `Discard 1 egg from any of your birds to draw ${cards(a)}.`,
    tradeFood: "Swap 1 food from your supply for 1 food of another kind from the supply.",
    draw: `Draw ${cards(a)} from the deck.`,
    sameFood: "Gain 1 food from the supply of a kind you already gained this turn.",
    refreshTray: "Discard the bird tray and refill it. Then take 1 of the new cards.",
    emptyDraw: "Draw 1 card for each empty space in this row. At the end of your turn, keep 1 and discard the rest.",
    discardPlay: `Discard 1 ${F(a)} from your supply. If you do, play another bird in your ${H(b)}, paying its normal food and egg cost.`,
    nectarFeeder: `Spend 1 [nectar] onto your ${H(a)} nectar space. If you do, take ${b} dice from the birdfeeder.`,
    galah: `Pick another player. They reset the birdfeeder and take 1 ${F(a)} from it, if there is one. Tuck ${cards(b)} from the deck behind this bird.`,
    smallestTray: "Tuck the bird with the smallest wingspan in the bird tray behind this bird.",
    copy: `Use the brown power of one bird in the ${H(b)} of the player ${side[a]}, as if it were on this bird.`,
    emu: `Take every ${F(a)} in the birdfeeder. Keep half, rounded up, and share the rest among the other players.`,
    brolga: `Pick another player. They lay 1 egg; you draw ${cards(a)}.`,
    penguin: `Turn over ${cards(a)} from the deck and discard them. For each ${F(b)} in their costs, cache 1 ${F(b)} from the supply on this bird.`,
    neighbor: `If the player ${side[a]} has ${F(b)} in their supply, ${c === "tuck" ? "tuck 1 card from the deck behind this bird" : `gain 1 ${F(b)} from the supply`}.`,
    bothGain: `Pick another player. You both gain 1 ${F(a)} from the supply.`,
    allChoose: "Name a food. Every player gains 1 of it from the supply.",
    trayNest: `Take 1 card from the bird tray with a ${Nn(a)} or any nest. If none is there, reset the tray first.`,
    pPlay: `When another player plays a bird in their ${H(a)}, gain 1 ${F(b)} from the supply.`,
    pPlayTuck: `When another player plays a bird in their ${H(a)}, tuck 1 card from your hand behind this bird.`,
    pHunt: "When another player's hunt succeeds, take 1 die from the birdfeeder.",
    pLay: `When another player lays eggs, lay 1 egg on ${b === "other" ? "another" : "one"} of your birds with a ${Ns(a)} nest.`,
    pFoodCache: `When another player takes ${F(a)} with the gain food action, cache 1 ${F(a)} from the supply on this bird.`,
    pFoodFeeder: `When another player gains food, take 1 ${Fs(a)} from the birdfeeder at the end of their turn, if there is one.`,
    pTuck: "When another player tucks a card, tuck 1 card from the deck behind this bird.",
    rDiscardTuck: `Discard up to ${b} ${a === "*" ? "food" : F(a)} from your supply. Tuck 1 card from the deck behind this bird for each.`,
    rAllActions: "If you used all four actions this round, play another bird, paying its normal cost.",
    rMagpie: `Pick another player. For each action cube in their ${H(a)}, cache 1 food of your choice from the supply on this bird.`,
    gCache: `Cache up to ${b} ${a === "*" ? "food" : F(a)} from your supply on this bird.`,
    gLayNest: `Lay 1 egg on each of your birds with a ${Nn(a)} nest, this one included.`,
    gBonus: `Draw ${a} bonus cards and keep ${b}.`,
    gMagpie: `Discard 1 egg from each other bird in this row and column that has one. Cache ${b} ${F(a)} from the supply on this bird for each egg.`,
    gLayBig: `Lay 1 egg on each of your birds with a wingspan over ${a} cm, this one included.`,
    wPlay: a === "here" ? "Play another bird in this bird's habitat, paying its normal cost." : `Play another bird in your ${H(a)}, paying its normal cost.`,
    wBonus: `Draw ${a} bonus cards and keep ${b}.`,
    wFeederAll: `Take every ${F(a)} in the birdfeeder.`,
    wLayNest: `Lay 1 egg on each of your birds with a ${Nn(a)} nest.`,
    wCardPay: `You may pay for each ${F(a)} in this bird's cost with 1 card from your hand. Tuck those cards behind this bird.`,
    wSideways: "This bird lies sideways across 2 spaces of its habitat. Pay the lower egg cost.",
    wOnTop: "Instead of paying its cost, you may play this bird on top of one of your birds. That bird's eggs and food are discarded and it becomes a tucked card.",
    wReplace: `You may discard a bird from your ${H(a)} and put this bird in its place, paying no eggs. If you do, lay ${b} eggs on this bird and gain ${c} ${F(d)} from the supply.`,
    wKea: "Draw 1 bonus card, plus 1 more for each food you discard. Keep 1.",
    wSwapBonus: `Discard a bonus card. If you do, draw ${a} bonus cards and keep ${b}.`,
    wSmallGain: `Gain 1 ${F(a)} from the supply for each bird in your ${H(c)} with a wingspan under ${b} cm.`,
    wLapwing: "Reset the birdfeeder. Then gain 1 of each kind of food showing on it.",
    wTuckRow: "Tuck 1 card from the deck behind each bird in this habitat, this one included.",
  }[k] ?? GROUP_TEXT[k]?.(a, b, c, d);
  return t ?? code;
}
export const isHunter = (b) => b.hunter;

/* ---------------- Bonus cards ---------------- */
const birdsOf = (p) => HABS.flatMap((h) => p.board[h].map((x) => ({ ...x, h, b: BIRD[x.id] })));
// Birds passing `ok`. A bird whose power says it counts double (for bonus cards, or for round goals) counts as two.
const count = (p, ok, k = "bonus") => birdsOf(p).reduce((a, x) => a + (ok(x) ? (x.b.power === `xDouble:${k}` ? 2 : 1) : 0), 0);
const tiers = (n, t) => t.reduce((v, [min, pts]) => (n >= min ? pts : v), 0);
const nestIs = (x, n) => x.b.nest === n || x.b.nest === "any";
const only = (h) => (x) => x.b.hab.length === 1 && x.b.hab[0] === h;
export const BONUS = [
  { id: "B1", set: "b", name: "Cup Weaver", text: "Birds with a cup nest (any-nest birds count).", tiers: [[4, 4], [6, 7]], f: (p) => count(p, (x) => nestIs(x, "cup")) },
  { id: "B2", set: "b", name: "Hollow Keeper", text: "Birds with a cavity nest (any-nest birds count).", tiers: [[4, 4], [6, 7]], f: (p) => count(p, (x) => nestIs(x, "cavity")) },
  { id: "B3", set: "b", name: "Ground Watcher", text: "Birds with a ground nest (any-nest birds count).", tiers: [[4, 4], [6, 7]], f: (p) => count(p, (x) => nestIs(x, "ground")) },
  { id: "B4", set: "b", name: "Platform Spotter", text: "Birds with a platform nest (any-nest birds count).", tiers: [[4, 4], [6, 7]], f: (p) => count(p, (x) => nestIs(x, "platform")) },
  { id: "B5", set: "b", name: "Woodland Specialist", text: "Birds that can live only in the Woodland.", tiers: [[3, 3], [5, 7]], f: (p) => count(p, only("forest")) },
  { id: "B6", set: "b", name: "Meadow Specialist", text: "Birds that can live only in the Meadow.", tiers: [[3, 3], [5, 7]], f: (p) => count(p, only("grassland")) },
  { id: "B7", set: "b", name: "Wetland Specialist", text: "Birds that can live only in the Wetland.", tiers: [[3, 3], [5, 7]], f: (p) => count(p, only("wetland")) },
  { id: "B8", set: "b", name: "Broad Wings", text: "Birds with a wingspan over 100 cm.", tiers: [[3, 3], [5, 6]], f: (p) => count(p, (x) => wingOver(x.b, 100)) },
  { id: "B9", set: "b", name: "Small Wonders", text: "Birds with a wingspan of 30 cm or less.", tiers: [[4, 3], [6, 6]], f: (p) => count(p, (x) => wingUnder(x.b, 31)) },
  { id: "B10", set: "b", name: "Angler's Notebook", text: "Birds that eat fish. 1 point each.", each: 1, f: (p) => count(p, (x) => x.b.cost.includes("f")) },
  { id: "B11", set: "b", name: "Orchard Survey", text: "Birds that eat berries. 1 point each.", each: 1, f: (p) => count(p, (x) => x.b.cost.includes("b")) },
  { id: "B12", set: "b", name: "Hunter Tally", text: "Birds with a hunt power. 1 point each.", each: 1, f: (p) => count(p, (x) => isHunter(x.b)) },
  { id: "B13", set: "b", name: "Bargain Birds", text: "Birds worth 3 points or fewer. 1 point each.", each: 1, f: (p) => count(p, (x) => x.b.pts <= 3) },
  { id: "B14", set: "b", name: "Full House", text: "Birds holding as many eggs as they can (limit 1 or more). 1 point each.", each: 1, f: (p) => count(p, (x) => x.b.eggs > 0 && x.eggs >= x.b.eggs) },
  { id: "B15", set: "b", name: "Pantry Count", text: "Birds with food cached on them. 1 point each.", each: 1, f: (p) => count(p, (x) => x.cache > 0) },
  { id: "B16", set: "b", name: "Flock Census", text: "Birds with cards tucked behind them. 1 point each.", each: 1, f: (p) => count(p, (x) => x.tuck > 0) },
  { id: "B17", set: "b", name: "Busy Mornings", text: "Birds with a brown power.", tiers: [[5, 3], [7, 6]], f: (p) => count(p, (x) => x.b.color === "brown") },
  { id: "B18", set: "b", name: "Mouse Patrol", text: "Birds that eat mice. 1 point each.", each: 1, f: (p) => count(p, (x) => x.b.cost.includes("m")) },
  { id: "E1", set: "e", name: "Dusk Chorus", text: "Birds with a round-end power. 2 points each.", each: 2, f: (p) => count(p, (x) => x.b.color === "teal") },
  { id: "E2", set: "e", name: "Empty Nests", text: "Birds with no eggs on them. 1 point each.", each: 1, f: (p) => count(p, (x) => !x.eggs) },
  { id: "E3", set: "e", name: "Long Hedge", text: "Birds in your fullest habitat. 1 point each.", each: 1, f: (p) => Math.max(...HABS.map((h) => count(p, (x) => x.h === h))) },
  { id: "E4", set: "e", name: "Middle Wings", text: "Birds with a wingspan from 50 to 100 cm.", tiers: [[4, 3], [6, 6]], f: (p) => count(p, (x) => (x.b.len == null || (x.b.len >= 50 && x.b.len <= 100))) },
  { id: "E5", set: "e", name: "Night Shift", text: "Owls. 2 points each.", each: 2, f: (p) => count(p, (x) => x.b.art === "owl") },
  { id: "E6", set: "e", name: "Light Eaters", text: "Birds that cost exactly 1 food. 1 point each.", each: 1, f: (p) => count(p, (x) => (x.b.alt ? 1 : x.b.cost.length) === 1) },
  { id: "O1", set: "o", name: "Sweet Tooth", text: "Birds that eat nectar. 2 points each.", each: 2, f: (p) => count(p, (x) => x.b.cost.includes("n")) },
  { id: "O2", set: "o", name: "Long Game", text: "Birds with a game-end power. 2 points each.", each: 2, f: (p) => count(p, (x) => x.b.color === "yellow") },
  { id: "O3", set: "o", name: "Big Appetites", text: "Birds that cost 3 or more food.", tiers: [[3, 3], [5, 7]], f: (p) => count(p, (x) => !x.b.alt && x.b.cost.length >= 3) },
  { id: "O4", set: "o", name: "Not Fussy", text: "Birds with an any-food cost. 1 point each.", each: 1, f: (p) => count(p, (x) => x.b.cost.includes("*")) },
  { id: "O5", set: "o", name: "Clutch Count", text: "Eggs across all your birds.", tiers: [[10, 3], [15, 6]], f: (p) => birdsOf(p).reduce((a, x) => a + x.eggs, 0) },
  { id: "O6", set: "o", name: "Either Way", text: "Birds with a this-or-that food cost. 1 point each.", each: 1, f: (p) => count(p, (x) => x.b.alt) },
];
export const BONUS_BY = Object.fromEntries(BONUS.map((b) => [b.id, b]));
export const bonusPoints = (card, p) => { const n = card.f(p); return card.each ? n * card.each : tiers(n, card.tiers); };

/* ---------------- Round goals ---------------- */
const eggsIn = (p, h) => p.board[h].reduce((a, x) => a + x.eggs, 0);
export const GOALS = [
  { id: "G1", set: "b", text: "Birds in the Woodland", f: (p) => count(p, (x) => x.h === "forest", "goal") },
  { id: "G2", set: "b", text: "Birds in the Meadow", f: (p) => count(p, (x) => x.h === "grassland", "goal") },
  { id: "G3", set: "b", text: "Birds in the Wetland", f: (p) => count(p, (x) => x.h === "wetland", "goal") },
  { id: "G4", set: "b", text: "Eggs in the Woodland", f: (p) => eggsIn(p, "forest") },
  { id: "G5", set: "b", text: "Eggs in the Meadow", f: (p) => eggsIn(p, "grassland") },
  { id: "G6", set: "b", text: "Eggs in the Wetland", f: (p) => eggsIn(p, "wetland") },
  { id: "G7", set: "b", text: "Eggs in cup nests", f: (p) => birdsOf(p).filter((x) => nestIs(x, "cup")).reduce((a, x) => a + x.eggs, 0) },
  { id: "G8", set: "b", text: "Eggs in cavity nests", f: (p) => birdsOf(p).filter((x) => nestIs(x, "cavity")).reduce((a, x) => a + x.eggs, 0) },
  { id: "G9", set: "b", text: "Eggs in ground nests", f: (p) => birdsOf(p).filter((x) => nestIs(x, "ground")).reduce((a, x) => a + x.eggs, 0) },
  { id: "G10", set: "b", text: "Eggs in platform nests", f: (p) => birdsOf(p).filter((x) => nestIs(x, "platform")).reduce((a, x) => a + x.eggs, 0) },
  { id: "G11", set: "b", text: "Sets of eggs, one in each habitat", f: (p) => Math.min(...HABS.map((h) => eggsIn(p, h))) },
  { id: "G12", set: "b", text: "Birds in play", f: (p) => count(p, () => true, "goal") },
  { id: "G13", set: "e", text: "Birds with tucked cards", f: (p) => count(p, (x) => x.tuck, "goal") },
  { id: "G14", set: "e", text: "Food in your supply", f: (p) => Object.values(p.food).reduce((a, n) => a + n, 0) },
  { id: "G15", set: "e", text: "Cards in hand", f: (p) => p.hand.length },
  { id: "G16", set: "e", text: "Birds with no eggs", f: (p) => count(p, (x) => !x.eggs, "goal") },
  { id: "G17", set: "o", text: "Birds worth more than 4 points", f: (p) => count(p, (x) => x.b.pts > 4, "goal") },
  { id: "G18", set: "o", text: "Food in the costs of your birds", f: (p) => birdsOf(p).reduce((a, x) => a + (x.b.alt ? 1 : x.b.cost.length), 0) },
  { id: "G19", set: "o", text: "Action cubes on play a bird", f: (p) => p.cubes.play },
  { id: "G20", set: "o", text: "Birds with cached food", f: (p) => count(p, (x) => x.cache, "goal") },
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
// Food cached on birds that their owner may spend, one entry { h, i, f } per food. `why` is "play" (paying
// for a bird), "power" (a cost in a bird power) or "mat" (an action upgrade). f "?" stands for any food but nectar.
export function cachedFood(p, why) {
  const out = [];
  for (const h of HABS) p.board[h].forEach((x, i) => {
    const [k, a] = (BIRD[x.id].power ?? "").split(":");
    if (k === "xGull") { if (why === "power") for (const f of x.held ?? "") out.push({ h, i, f }); return; }
    const f = k === "xStore" || k === "xStoreIf" ? a : k === "xStoreEgg" ? (x.eggs > 0 ? a : null) : k === "xPtarmigan" ? (why === "play" ? "?" : null) : null;
    if (f) for (let n = 0; n < x.cache; n++) out.push({ h, i, f });
  });
  return out;
}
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
    if (t === c || c === "*" || (wild && t === "n") || (t === "?" && c !== "n")) { const left = pay.filter((_, k) => k !== i); if (fit(rest, left, wild)) return true; }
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
      const order = c === "*" ? [...["s", "w", "b", "m", "f", "n"].sort((a, b) => (left[b] ?? 0) - (left[a] ?? 0)), "?"] : [...(wild ? ["n"] : []), ...(c === "n" ? [] : ["?"])];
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

// What playing a bird costs from this supply: food, plus cards from hand for a bird that may pay
// some of its food with cards (the Goshawk). `cards` is how many other cards are in hand.
// `tokens` is cached food the player may spend on a bird (see cachedFood). It is used only when the supply
// cannot pay, unless `cacheFirst` asks to spend it before the supply. Returns { pay, cards, cached }.
export function playCost(bird, food, cards, wild = false, tokens = [], cacheFirst = false) {
  const plan = (toks, first) => {
    const all = { ...food }; for (const t of toks) all[t.f] = (all[t.f] ?? 0) + 1;
    const cost = supplyCost(bird, all, cards, wild); if (!cost) return null;
    const left = { ...food }, spare = [...toks], pay = [], cached = [];
    for (const f of cost.pay) {
      const k = spare.findIndex((t) => t.f === f);
      if (k >= 0 && (first || !(left[f] > 0))) cached.push(spare.splice(k, 1)[0]); else { left[f]--; pay.push(f); }
    }
    return { pay, cards: cost.cards, cached };
  };
  return (cacheFirst && tokens.length ? plan(tokens, true) : null) ?? plan([], false) ?? (tokens.length ? plan(tokens, false) : null);
}
function supplyCost(bird, food, cards, wild) {
  const pay = autoPay(bird, food, wild); if (pay) return { pay, cards: 0 };
  const f = (bird.power ?? "").match(/^wCardPay:(\w)$/)?.[1]; if (!f) return null;
  const rest = [...bird.cost];
  for (let k = 1; k <= cards && rest.includes(f); k++) {
    rest.splice(rest.indexOf(f), 1);
    const pay = autoPay({ ...bird, cost: rest }, food, wild); if (pay) return { pay, cards: k };
  }
  return null;
}

/* ---------------- Scoring ---------------- */
export function tally(p, s) {
  const birds = birdsOf(p);
  const row = {
    birds: birds.reduce((a, x) => a + x.b.pts, 0),
    bonus: [...p.bonus, ...(s?.shared ?? [])].reduce((a, id) => a + bonusPoints(BONUS_BY[id], p), 0),
    goals: p.goalPts.reduce((a, n) => a + n, 0),
    eggs: birds.reduce((a, x) => a + x.eggs, 0),
    cache: birds.reduce((a, x) => a + x.cache, 0),
    tuck: birds.reduce((a, x) => a + x.tuck, 0),
    nectar: p.nectarPts ?? 0,
  };
  row.total = Object.values(row).reduce((a, n) => a + n, 0);
  return row;
}

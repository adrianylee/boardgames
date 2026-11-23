// Cities & Knights: city improvements, knights, the barbarians and the 54 progress cards.
import { YIELD } from "../public/board.js";
import {
  RES, COMM, CARDS, COST, LIMITS, TRACKS, BARBARIAN_STEPS, PROGRESS_LIMIT, fail, geo, seats, others, fromSeat, shuffle, emit, ask, prompt, answered,
  handSize, size, has, bag, pay, gain, transfer, owned, walls, knightsOf, ownsBuilding, ownEdges, canKnight, openEdge, knightReach, vp, robberActive,
} from "./core.js";

/** Every progress card: its deck, how many copies exist, and whether it is a victory point shown at once. */
export const PROGRESS = {
  alchemist: { track: "science", n: 2 }, crane: { track: "science", n: 2 }, engineer: { track: "science", n: 1 }, inventor: { track: "science", n: 2 },
  irrigation: { track: "science", n: 2 }, medicine: { track: "science", n: 2 }, mining: { track: "science", n: 2 }, printer: { track: "science", n: 1, vp: true },
  roadBuilding: { track: "science", n: 2 }, smith: { track: "science", n: 2 },
  bishop: { track: "politics", n: 2 }, constitution: { track: "politics", n: 1, vp: true }, deserter: { track: "politics", n: 2 }, diplomat: { track: "politics", n: 2 },
  intrigue: { track: "politics", n: 2 }, saboteur: { track: "politics", n: 2 }, spy: { track: "politics", n: 3 }, warlord: { track: "politics", n: 2 }, wedding: { track: "politics", n: 2 },
  commercialHarbor: { track: "trade", n: 2 }, masterMerchant: { track: "trade", n: 2 }, merchant: { track: "trade", n: 6 }, merchantFleet: { track: "trade", n: 2 },
  resourceMonopoly: { track: "trade", n: 4 }, tradeMonopoly: { track: "trade", n: 2 },
};
export const EVENT_FACES = ["ship", "ship", "ship", "trade", "politics", "science"];

export function progressDecks(s) {
  const decks = { trade: [], politics: [], science: [] };
  for (const [card, def] of Object.entries(PROGRESS)) for (let i = 0; i < def.n; i++) decks[def.track].push(card);
  for (const deck of Object.values(decks)) shuffle(s, deck);
  return decks;
}

const mine = (s, seat, type) => Object.keys(s.buildings).map(Number).filter((v) => s.buildings[v].owner === seat && (!type || s.buildings[v].type === type));
const knight = (s, seat, at) => { const k = s.knights[at]; if (!k || k.owner !== seat) fail("That is not your knight."); return k; };
const target = (s, seat, a) => { const t = Number(a.target); if (!Number.isInteger(t) || t === seat || !s.players[t]) fail("Choose an opponent."); return t; };
const ready = (s, k) => k.active && k.activatedTurn !== s.turnNo;

// ---------- progress cards in hand ----------
export function drawProgress(s, seat, track) {
  const card = s.progress[track]?.pop();
  if (!card) return;
  const p = s.players[seat];
  if (PROGRESS[card].vp) { p.vpCards.push(card); emit(s, { type: "progressDraw", player: seat, track, card }); return; }
  p.progress.push(card);
  emit(s, { type: "progressDraw", player: seat, track, secret: { seats: [seat], card } });
  if (p.progress.length > PROGRESS_LIMIT) s.queue.push({ type: "progressDiscard", player: seat });
}
const bury = (s, card) => s.progress[PROGRESS[card].track].unshift(card);

/** A city gate on the event die: everyone whose improvement level reaches the red die draws, starting with the roller. */
export function gateDraws(s, track, red) {
  for (const seat of fromSeat(s, s.current)) {
    const level = s.players[seat].improvements[track];
    if (level > 0 && red <= level + 1) drawProgress(s, seat, track);
  }
}

// ---------- city improvements and metropolises ----------
export const freeCities = (s, seat) => mine(s, seat, "city").filter((v) => !s.buildings[v].metropolis);
export function improve(s, seat, track, city, discount = 0) {
  if (!TRACKS[track]) fail("Unknown improvement track.");
  const p = s.players[seat], next = p.improvements[track] + 1, holder = s.metropolis[track];
  if (next > 5) fail("That track is complete.");
  if (!owned(s, seat, "city")) fail("You need a city to build improvements.");
  const takes = (next === 4 && holder == null) || (next === 5 && holder !== seat && (holder == null || s.players[holder].improvements[track] < 5));
  let site = null;
  if (takes) {
    const free = freeCities(s, seat);
    if (!free.length) fail("You need a city without a metropolis for this level.");
    site = free.length === 1 ? free[0] : free.includes(Number(city)) ? Number(city) : fail("Choose the city that becomes the metropolis.");
  }
  pay(s, seat, { [TRACKS[track]]: next - discount });
  p.improvements[track] = next;
  emit(s, { type: "improve", player: seat, track, level: next });
  if (!takes) return;
  if (holder != null) for (const b of Object.values(s.buildings)) if (b.metropolis === track) b.metropolis = null;
  s.buildings[site].metropolis = track;
  s.metropolis[track] = seat;
  emit(s, { type: "metropolis", player: seat, track, vertex: site, from: holder });
}

// ---------- barbarians ----------
export const knightStrength = (s, seat) => Object.values(s.knights).reduce((n, k) => n + (k.owner === seat && k.active ? k.level : 0), 0);
export const barbarianStrength = (s) => Object.values(s.buildings).filter((b) => b.type === "city").length;
function pillage(s, seat, v) {
  const b = s.buildings[v], removed = owned(s, seat, "settlement") >= LIMITS.settlement;
  if (removed) delete s.buildings[v];
  else { b.type = "settlement"; b.wall = false; }
  emit(s, { type: "pillage", player: seat, vertex: v, removed });
}
export function advanceBarbarians(s) {
  s.barbarian.pos++;
  emit(s, { type: "barbarian", pos: s.barbarian.pos });
  if (s.barbarian.pos < BARBARIAN_STEPS) return;
  const strength = barbarianStrength(s), contrib = seats(s).map((i) => knightStrength(s, i)), defense = contrib.reduce((a, b) => a + b, 0), win = defense >= strength;
  let defenders = [], losers = [];
  if (win) {
    const max = Math.max(...contrib);
    if (max > 0) defenders = seats(s).filter((i) => contrib[i] === max);
  } else {
    const exposed = seats(s).filter((i) => freeCities(s, i).length), min = Math.min(...exposed.map((i) => contrib[i]));
    losers = exposed.filter((i) => contrib[i] === min);
  }
  for (const k of Object.values(s.knights)) k.active = false;
  s.barbarian.pos = 0;
  s.barbarian.attacks++;
  emit(s, { type: "attack", strength, defense, contrib, win, defenders, losers });
  if (defenders.length === 1) { s.players[defenders[0]].defender++; emit(s, { type: "defender", player: defenders[0] }); }
  else if (defenders.length && Object.values(s.progress).some((d) => d.length)) ask(s, { type: "defender", need: Object.fromEntries(defenders.map((i) => [i, 1])) });
  const choosing = {};
  for (const i of losers) { const cities = freeCities(s, i); if (cities.length === 1) pillage(s, i, cities[0]); else choosing[i] = 1; }
  if (Object.keys(choosing).length) ask(s, { type: "pillage", need: choosing });
}

// ---------- knights ----------
// A displaced knight keeps its status and retreats along its owner's roads, or leaves the board when it cannot.
function evict(s, from, k) {
  const options = knightReach(s, k.owner, from).empty;
  emit(s, { type: "knight", action: "displaced", player: k.owner, at: from, removed: !options.length });
  if (options.length) ask(s, { type: "displaced", player: k.owner, knight: k, from, options });
}
function promote(s, seat, at, free) {
  const k = knight(s, seat, at);
  if (k.level >= 3) fail("That knight is already mighty.");
  if (k.promotedTurn === s.turnNo) fail("A knight can be promoted once per turn.");
  if (k.level === 2 && s.players[seat].improvements.politics < 3) fail("Mighty knights need the Fortress.");
  if (knightsOf(s, seat, k.level + 1) >= LIMITS.knight) fail("You have no knight of that rank left.");
  if (!free) pay(s, seat, COST.promote);
  k.level++;
  k.promotedTurn = s.turnNo;
  emit(s, { type: "knight", action: "promote", player: seat, at, level: k.level });
}

// ---------- progress card effects ----------
const terrainGain = (s, seat, terrain, item) => {
  const hexes = geo(s).hexes.filter((h) => h.terrain === terrain && h.corners.some((v) => ownsBuilding(s, seat, v)));
  const n = gain(s, seat, item, 2 * hexes.length);
  emit(s, { type: "gain", player: seat, cards: { [item]: n }, hexes: hexes.map((h) => h.id) });
};
const monopoly = (s, seat, item, cap) => {
  for (const o of others(s, seat)) {
    const n = Math.min(cap, s.players[o].hand[item]);
    if (n) { transfer(s, o, seat, { [item]: n }); emit(s, { type: "give", player: o, to: seat, cards: { [item]: n } }); }
  }
};
const PLAY = {
  alchemist(s, seat, a) {
    const dice = [Number(a.dice?.[0]), Number(a.dice?.[1])];
    if (dice.some((d) => !Number.isInteger(d) || d < 1 || d > 6)) fail("Choose both dice, 1 to 6.");
    s.turn.alchemist = dice;
  },
  crane: (s, seat, a) => improve(s, seat, a.track, a.city, 1),
  engineer(s, seat, a) {
    const b = s.buildings[a.at];
    if (b?.owner !== seat || b.type !== "city" || b.wall) fail("Choose one of your cities without a wall.");
    if (walls(s, seat) >= LIMITS.wall) fail("You have no city walls left.");
    b.wall = true;
    emit(s, { type: "build", player: seat, kind: "wall", at: Number(a.at) });
  },
  inventor(s, seat, a) {
    const [x, y] = [Number(a.hexes?.[0]), Number(a.hexes?.[1])], n = s.board.numbers, fixed = [2, 12, 6, 8];
    if (x === y || n[x] == null || n[y] == null || fixed.includes(n[x]) || fixed.includes(n[y])) fail("Swap two number tokens other than 2, 6, 8 and 12.");
    [n[x], n[y]] = [n[y], n[x]];
    emit(s, { type: "numbers", hexes: [x, y] });
  },
  irrigation: (s, seat) => terrainGain(s, seat, "fields", "grain"),
  mining: (s, seat) => terrainGain(s, seat, "mountains", "ore"),
  medicine(s, seat, a) {
    const b = s.buildings[a.at];
    if (b?.owner !== seat || b.type !== "settlement") fail("Choose one of your settlements.");
    if (owned(s, seat, "city") >= LIMITS.city) fail("You have no cities left.");
    pay(s, seat, { ore: 2, grain: 1 });
    b.type = "city";
    emit(s, { type: "build", player: seat, kind: "city", at: Number(a.at) });
  },
  roadBuilding(s) { s.turn.free.any += 2; },
  smith(s) { s.turn.freePromote += 2; },
  bishop(s, seat) {
    if (!robberActive(s)) fail("The robber stays put until the barbarians have attacked.");
    ask(s, { type: "robber", player: seat, pieces: ["robber"], bishop: true });
  },
  deserter(s, seat, a) {
    const t = target(s, seat, a), theirs = Object.keys(s.knights).map(Number).filter((v) => s.knights[v].owner === t);
    if (!theirs.length) fail("That player has no knights.");
    if (theirs.length === 1) desert(s, seat, theirs[0]);
    else ask(s, { type: "deserterRemove", player: t, by: seat });
  },
  diplomat(s, seat, a) {
    const e = Number(a.edge), r = s.roads[e];
    if (!r || !openEdge(s, e)) fail("Choose an open road or ship.");
    delete s.roads[e];
    emit(s, { type: "remove", player: r.owner, kind: r.kind, at: e });
    if (r.owner === seat) s.turn.free[r.kind]++;
  },
  intrigue(s, seat, a) {
    const at = Number(a.at), k = s.knights[at];
    if (!k || k.owner === seat || !ownEdges(s, seat, at).length) fail("Choose an opponent's knight on one of your roads.");
    delete s.knights[at];
    evict(s, at, k);
  },
  saboteur(s, seat) {
    const bar = vp(s, seat, false), need = {};
    for (const o of others(s, seat)) { const n = Math.floor(handSize(s.players[o]) / 2); if (vp(s, o, false) >= bar && n) need[o] = n; }
    if (Object.keys(need).length) ask(s, { type: "discard", need });
  },
  spy(s, seat, a) {
    const t = target(s, seat, a);
    if (!s.players[t].progress.length) fail("That player has no progress cards.");
    ask(s, { type: "spy", player: seat, target: t });
  },
  warlord(s, seat) {
    for (const k of Object.values(s.knights)) if (k.owner === seat && !k.active) { k.active = true; k.activatedTurn = s.turnNo; }
    emit(s, { type: "knight", action: "warlord", player: seat });
  },
  wedding(s, seat) {
    const bar = vp(s, seat, false), need = {};
    for (const o of others(s, seat)) { const n = Math.min(2, handSize(s.players[o])); if (vp(s, o, false) > bar && n) need[o] = n; }
    if (Object.keys(need).length) ask(s, { type: "give", need, to: seat });
  },
  commercialHarbor: (s, seat) => ask(s, { type: "harbor", player: seat, done: [] }),
  masterMerchant(s, seat, a) {
    const t = target(s, seat, a);
    if (vp(s, t, false) <= vp(s, seat, false)) fail("Choose a player with more victory points than you.");
    if (!handSize(s.players[t])) fail("That player has no cards.");
    ask(s, { type: "masterMerchant", player: seat, target: t });
  },
  merchant(s, seat, a) {
    const h = geo(s).hexes[a.hex];
    if (!h || !YIELD[h.terrain] || !h.corners.some((v) => ownsBuilding(s, seat, v))) fail("Place the merchant on a resource hex next to your settlement or city.");
    s.merchant = { hex: h.id, owner: seat };
    emit(s, { type: "merchant", player: seat, hex: h.id });
  },
  merchantFleet(s, seat, a) {
    if (!CARDS.includes(a.item)) fail("Choose a resource or commodity.");
    s.turn.fleet.push(a.item);
  },
  resourceMonopoly(s, seat, a) {
    if (!RES.includes(a.resource)) fail("Choose a resource.");
    monopoly(s, seat, a.resource, 2);
  },
  tradeMonopoly(s, seat, a) {
    if (!COMM.includes(a.commodity)) fail("Choose a commodity.");
    monopoly(s, seat, a.commodity, 1);
  },
};

function desert(s, by, at) {
  const k = s.knights[at];
  delete s.knights[at];
  emit(s, { type: "knight", action: "desert", player: k.owner, at, by });
  const level = [3, 2, 1].find((l) => l <= k.level && knightsOf(s, by, l) < LIMITS.knight);
  if (level && geo(s).vertices.some((v) => canKnight(s, by, v.id))) ask(s, { type: "deserterPlace", player: by, level, active: k.active });
}
const placeKnight = (s, seat, to, k) => {
  s.knights[to] = { owner: seat, level: k.level, active: k.active, activatedTurn: k.activatedTurn ?? 0, promotedTurn: k.promotedTurn ?? 0 };
  emit(s, { type: "knight", action: "place", player: seat, at: to, level: k.level, active: k.active });
};

const MAIN = ["main"], BUILD = ["main", "special"];
/** Cities & Knights actions, keyed by `action.type`. `phases` lists the effective phases each is legal in. */
export const CK_ACTIONS = {
  improve: { phases: BUILD, run: (s, seat, a) => improve(s, seat, a.track, a.city) },
  activate: { phases: BUILD, run(s, seat, a) {
    const k = knight(s, seat, a.at);
    if (k.active) fail("That knight is already active.");
    pay(s, seat, COST.activate);
    k.active = true;
    k.activatedTurn = s.turnNo;
    emit(s, { type: "knight", action: "activate", player: seat, at: Number(a.at) });
  } },
  promote: { phases: BUILD, run(s, seat, a) {
    const free = s.phase === "main" && s.turn.freePromote > 0;
    promote(s, seat, a.at, free);
    if (free) s.turn.freePromote--;
  } },
  moveKnight: { phases: MAIN, run(s, seat, a) {
    const from = Number(a.from), to = Number(a.to), k = knight(s, seat, from);
    if (!ready(s, k)) fail("Only a knight activated on an earlier turn can act.");
    const reach = knightReach(s, seat, from, k.level), displaced = reach.displace.includes(to) ? s.knights[to] : null;
    if (!displaced && !reach.empty.includes(to)) fail("That knight cannot reach there.");
    delete s.knights[from];
    s.knights[to] = { ...k, active: false };
    emit(s, { type: "knight", action: displaced ? "displace" : "move", player: seat, from, at: to });
    if (displaced) evict(s, to, displaced);
  } },
  chase: { phases: MAIN, run(s, seat, a) {
    const k = knight(s, seat, a.at), hexes = geo(s).vertices[a.at].hexes;
    if (!ready(s, k)) fail("Only a knight activated on an earlier turn can act.");
    if (!robberActive(s)) fail("The robber stays put until the barbarians have attacked.");
    const pieces = ["robber", "pirate"].filter((p) => hexes.includes(s[p]));
    if (!pieces.length) fail("That knight is not next to the robber or the pirate.");
    k.active = false;
    emit(s, { type: "knight", action: "chase", player: seat, at: Number(a.at) });
    ask(s, { type: "robber", player: seat, pieces });
  } },
  playProgress: { phases: ["roll", "main"], run(s, seat, a) {
    const p = s.players[seat], i = p.progress.indexOf(a.card);
    if (i < 0) fail("You do not hold that card.");
    if ((a.card === "alchemist") !== (s.phase === "roll")) fail(a.card === "alchemist" ? "The Alchemist is played before the roll." : "Roll the dice first.");
    p.progress.splice(i, 1);
    bury(s, a.card);
    emit(s, { type: "progressPlay", player: seat, card: a.card });
    PLAY[a.card](s, seat, a);
  } },

  pillage: { phases: ["pillage"], run(s, seat, a) {
    if (!freeCities(s, seat).includes(Number(a.at))) fail("Choose one of your cities without a metropolis.");
    pillage(s, seat, Number(a.at));
    answered(s, seat);
  } },
  drawProgress: { phases: ["defender"], run(s, seat, a) {
    if (!s.progress[a.track]?.length) fail("Choose a progress deck that still has cards.");
    answered(s, seat);
    drawProgress(s, seat, a.track);
  } },
  discardProgress: { phases: ["progressDiscard"], run(s, seat, a) {
    const p = s.players[seat], i = p.progress.indexOf(a.card);
    if (i < 0) fail("You do not hold that card.");
    p.progress.splice(i, 1);
    bury(s, a.card);
    emit(s, { type: "progressDiscard", player: seat, secret: { seats: [seat], card: a.card } });
    answered(s, seat);
  } },
  placeKnight: { phases: ["displaced", "deserterPlace"], run(s, seat, a) {
    const p = prompt(s), to = Number(a.to);
    if (p.type === "displaced" ? !p.options.includes(to) : !canKnight(s, seat, to)) fail("The knight cannot stand there.");
    placeKnight(s, seat, to, p.type === "displaced" ? p.knight : p);
    answered(s, seat);
  } },
  skip: { phases: ["deserterPlace"], run: (s, seat) => answered(s, seat) },
  removeKnight: { phases: ["deserterRemove"], run(s, seat, a) {
    knight(s, seat, a.at);
    const by = prompt(s).by;
    answered(s, seat);
    desert(s, by, Number(a.at));
  } },
  take: { phases: ["spy", "masterMerchant"], run(s, seat, a) {
    const p = prompt(s), victim = s.players[p.target];
    if (p.type === "spy") {
      const i = victim.progress.indexOf(a.card);
      if (i < 0) fail("That player does not hold that card.");
      s.players[seat].progress.push(victim.progress.splice(i, 1)[0]);
      emit(s, { type: "spy", player: seat, victim: p.target, secret: { seats: [seat, p.target], card: a.card } });
    } else {
      const cards = bag(a.cards, CARDS);
      if (size(cards) !== Math.min(2, handSize(victim)) || !has(victim, cards)) fail("Take 2 cards from that hand.");
      transfer(s, p.target, seat, cards);
      emit(s, { type: "give", player: p.target, to: seat, count: size(cards), secret: { seats: [seat, p.target], cards } });
    }
    answered(s, seat);
  } },
  give: { phases: ["give"], run(s, seat, a) {
    const p = prompt(s), cards = bag(a.cards, CARDS);
    if (size(cards) !== p.need[seat]) fail(`Give exactly ${p.need[seat]} cards.`);
    transfer(s, seat, p.to, cards);
    emit(s, { type: "give", player: seat, to: p.to, cards });
    answered(s, seat);
  } },
  harborGive: { phases: ["harbor"], run(s, seat, a) {
    const p = prompt(s), t = target(s, seat, a);
    if (p.done.includes(t)) fail("You already traded with that player.");
    if (!RES.includes(a.resource) || !s.players[seat].hand[a.resource]) fail("Offer a resource you hold.");
    p.done.push(t);
    if (COMM.some((c) => s.players[t].hand[c])) ask(s, { type: "harborReply", player: t, from: seat, resource: a.resource });
    else emit(s, { type: "harbor", player: seat, target: t, traded: false });
  } },
  harborReply: { phases: ["harborReply"], run(s, seat, a) {
    const p = prompt(s);
    if (!COMM.includes(a.commodity) || !s.players[seat].hand[a.commodity]) fail("Give back a commodity you hold.");
    transfer(s, p.from, seat, { [p.resource]: 1 });
    transfer(s, seat, p.from, { [a.commodity]: 1 });
    emit(s, { type: "harbor", player: p.from, target: seat, traded: true, resource: p.resource, secret: { seats: [seat, p.from], commodity: a.commodity } });
    answered(s, seat);
  } },
  harborDone: { phases: ["harbor"], run: (s, seat) => answered(s, seat) },
};

// CATAN rules engine: base game, Seafarers, Cities & Knights and the 5-6 player extension.
// Pure and deterministic. One state object (plain JSON), `apply(state, playerId, action)` and `view(state, playerId)`.
// The turn is a state machine: `state.phase` (setup, roll, main, special, over) with a queue of prompts on top
// (discard, robber, pick, pillage, ...). The effective phase is the first prompt's type, or `state.phase` when none waits.
import { generateBoard, YIELD } from "../public/board.js";
import {
  RES, COMM, CARDS, COST, LIMITS, TRACKS, CITY_COMM, BARBARIAN_STEPS, fail, geo, seats, others, fromSeat, rnd, die, shuffle, emit, ask, prompt, answered,
  emptyHand, handSize, size, has, bag, kinds, pay, gain, transfer, owned, lines, walls, knightsOf, handLimit, robberActive,
  canRoad, canShip, canSettle, canKnight, movableShip, shipMoves, knightReach, routeLength, updateLongestRoad, updateLargestArmy, vp, harborsOf, rate,
  robberVictims, robberHexes, moveRobber, stealAim, stealPick, shuffleHand,
} from "./core.js";
import { CK_ACTIONS, PROGRESS, EVENT_FACES, progressDecks, gateDraws, advanceBarbarians, knightStrength, barbarianStrength, freeCities } from "./ck.js";

export { PROGRESS, COST, LIMITS, RES, COMM };
/** Fixed tables a client needs to label buttons: costs, piece limits, the progress cards and which commodity feeds which track. */
export const RULES = { cost: COST, limits: LIMITS, progress: PROGRESS, tracks: TRACKS, cityCommodity: CITY_COMM };
export const DEFAULT_TARGET = (o) => (o.seafarers ? (o.ck ? 16 : 14) : o.ck ? 13 : 10);
export const seatRange = (o) => (o.players56 ? [5, 6] : [2, 4]);
// Party stats: the first to reach the target on their own turn wins; the others rank behind them by final points.
// Expansions rank on their own boards (a Cities & Knights game to 13 is not a base game to 10); 5-6 players is just a larger table.
export function result(s) {
  if (!s || s.phase !== "over") return null;
  const points = s.players.map((_, i) => vp(s, i)), rest = s.players.map((_, i) => i).filter((i) => i !== s.winner);
  const mode = [s.opts.seafarers && "seafarers", s.opts.ck && "cities-knights"].filter(Boolean).join("-") || null;
  return {
    kind: "versus", mode,
    sides: s.players.map((p, i) => ({ players: [p.id], place: i === s.winner ? 1 : 2 + rest.filter((j) => points[j] > points[i]).length })),
  };
}

export function normalizeOpts(o = {}) {
  const opts = { seafarers: !!o.seafarers, ck: !!o.ck, players56: !!o.players56, fixedBoard: !!o.fixedBoard };
  const t = Number(o.target);
  opts.target = Number.isInteger(t) && t >= 5 && t <= 25 ? t : DEFAULT_TARGET(opts);
  return opts;
}
const newTurn = () => ({ devPlayed: false, shipMoved: false, free: { road: 0, ship: 0, any: 0 }, freePromote: 0, fleet: [], alchemist: null });

/** players: [{ id, name, color }] in seat order. `seed` drives the board, the decks and every die. */
export function createGame({ players, opts, seed = 1 }) {
  const o = normalizeOpts(opts), [min, max] = seatRange(o), n = players.length;
  if (n < min || n > max) fail(`This table needs ${min} to ${max} players.`);
  const s = {
    opts: o, rng: seed >>> 0, seq: 0, events: [], queue: [], resolve: null,
    phase: "setup", current: 0, turnNo: 0, turn: newTurn(), rolls: 0, dice: null, offer: null, offers: 0, special: null, winner: null,
    players: players.map((p) => ({
      id: p.id, name: p.name, color: p.color, hand: emptyHand(), dev: [], army: 0, progress: [], vpCards: [],
      improvements: { trade: 0, politics: 0, science: 0 }, defender: 0, islands: [], islandBonus: 0,
    })),
    buildings: {}, roads: {}, knights: {}, merchant: null, steal: null,
    barbarian: { pos: 0, attacks: 0 }, metropolis: { trade: null, politics: null, science: null },
    longestRoad: { owner: null, length: 0 }, largestArmy: { owner: null, size: 0 },
    bank: Object.fromEntries(CARDS.map((c) => [c, RES.includes(c) ? (o.players56 ? 24 : 19) : o.ck ? (o.players56 ? 18 : 12) : 0])),
  };
  const board = generateBoard(o, () => rnd(s));
  s.board = { rows: board.rows, numbers: board.numbers, harbors: board.harbors };
  s.robber = board.robber;
  s.pirate = board.pirate;
  const big = o.players56 ? 1 : 0;
  s.devDeck = o.ck ? [] : shuffle(s, [...Array(14 + 6 * big).fill("knight"), ...Array(5).fill("vp"), ...["roadBuilding", "yearOfPlenty", "monopoly"].flatMap((c) => Array(2 + big).fill(c))]);
  s.progress = o.ck ? progressDecks(s) : { trade: [], politics: [], science: [] };
  const order = fromSeat(s, Math.floor(rnd(s) * n));
  s.setup = { order: [...order, ...[...order].reverse()], idx: 0, step: "settlement", last: null };
  s.current = order[0];
  return s;
}

// ---------- the state machine ----------
export const phaseOf = (s) => prompt(s)?.type ?? s.phase;
/** Seats that must act before the game can go on. */
export function actors(s) {
  const p = prompt(s);
  if (p) return p.player != null ? [p.player] : Object.keys(p.need).map(Number);
  if (s.phase === "over") return [];
  if (s.phase === "setup") return [s.setup.order[s.setup.idx]];
  if (s.phase === "special") return [s.special.order[s.special.idx]];
  return [s.current];
}
export const waitingOn = (s) => actors(s).map((i) => s.players[i].id);

function nextTurn(s) {
  s.current = (s.current + 1) % s.players.length;
  s.turnNo++;
  s.turn = newTurn();
  s.phase = "roll";
  s.special = null;
  s.offer = null;
  emit(s, { type: "turn", player: s.current, turnNo: s.turnNo });
}
// 5-6 players: after each turn everyone else may build once around the table. Empty hands are passed over.
function stepSpecial(s) {
  const sp = s.special;
  while (sp.idx < sp.order.length && !handSize(s.players[sp.order[sp.idx]])) sp.idx++;
  if (sp.idx >= sp.order.length) return nextTurn(s);
  emit(s, { type: "special", player: sp.order[sp.idx] });
}
// A roll resolves in stages; each may queue prompts that must clear before the next stage runs.
function runStage(s) {
  const r = s.resolve, d = s.dice;
  if (r.stage === "barbarian") {
    r.stage = "production";
    if (d.event === "ship") advanceBarbarians(s);
  } else if (r.stage === "production") {
    r.stage = "gate";
    if (d.total === 7) seven(s); else produce(s, d.total);
  } else {
    s.resolve = null;
    if (d.event && d.event !== "ship") gateDraws(s, d.event, d.b);
  }
}
function settle(s) {
  while (!s.queue.length && s.resolve) runStage(s);
  updateLongestRoad(s);
  if (!s.queue.length && !s.resolve && (s.phase === "roll" || s.phase === "main") && vp(s, s.current) >= s.opts.target) {
    s.phase = "over";
    s.winner = s.current;
    s.offer = null;
    emit(s, { type: "win", player: s.current, vp: vp(s, s.current) });
  }
}

// ---------- rolling ----------
function seven(s) {
  const need = {};
  for (const i of seats(s)) { const n = handSize(s.players[i]); if (n > handLimit(s, i)) need[i] = Math.floor(n / 2); }
  ask(s,
    Object.keys(need).length ? { type: "discard", need } : null,
    robberActive(s) ? { type: "robber", player: s.current, pieces: s.opts.seafarers ? ["robber", "pirate"] : ["robber"] } : null);
}
function produce(s, total) {
  const gains = [], gold = [], picks = {};
  for (const h of geo(s).hexes) {
    if (s.board.numbers[h.id] !== total || h.id === s.robber) continue;
    for (const v of h.corners) {
      const b = s.buildings[v];
      if (!b) continue;
      const city = b.type === "city", src = { hex: h.id, vertex: v, player: b.owner };
      if (h.terrain === "gold") { picks[b.owner] = (picks[b.owner] ?? 0) + (city ? 2 : 1); gold.push({ ...src, n: city ? 2 : 1 }); continue; }
      const commodity = s.opts.ck && city && CITY_COMM[h.terrain];
      if (commodity) gains.push({ ...src, item: YIELD[h.terrain], n: 1 }, { ...src, item: commodity, n: 1 });
      else gains.push({ ...src, item: YIELD[h.terrain], n: city ? 2 : 1 });
    }
  }
  // A bank that cannot pay everyone pays nobody, unless only one player is owed that card.
  for (const item of CARDS) {
    const want = gains.filter((x) => x.item === item);
    if (want.reduce((n, x) => n + x.n, 0) <= s.bank[item]) continue;
    let left = new Set(want.map((x) => x.player)).size === 1 ? s.bank[item] : 0;
    for (const x of want) { x.n = Math.min(x.n, left); left -= x.n; }
    emit(s, { type: "shortage", item });
  }
  const kept = gains.filter((x) => x.n > 0);
  for (const x of kept) gain(s, x.player, x.item, x.n);
  emit(s, { type: "produce", total, gains: kept, gold });
  const need = { ...picks }, why = {};
  for (const i of seats(s)) {
    if (picks[i]) why[i] = "gold";
    else if (s.opts.ck && s.players[i].improvements.science >= 3 && !kept.some((x) => x.player === i)) { need[i] = 1; why[i] = "aqueduct"; }
  }
  if (Object.keys(need).length) ask(s, { type: "pick", need, why });
}

// ---------- building ----------
function useFree(s, kind) {
  const f = s.turn.free;
  if (s.phase !== "main") return false;
  if (f[kind] > 0) { f[kind]--; return true; }
  if (f.any > 0) { f.any--; return true; }
  return false;
}
function placeLine(s, seat, kind, e) {
  s.roads[e] = { owner: seat, kind, turn: s.turnNo };
  emit(s, { type: "build", player: seat, kind, at: e });
}
function settle1(s, seat, v) {
  const p = s.players[seat], island = geo(s).vertices[v].island;
  if (p.islands.includes(island)) return;
  p.islands.push(island);
  if (s.phase === "setup") return;
  p.islandBonus++;
  emit(s, { type: "islandBonus", player: seat, vertex: v, island, vp: 2 });
}
const BUILDERS = {
  road(s, seat, e) {
    if (lines(s, seat, "road") >= LIMITS.road) fail("You have no roads left.");
    if (!canRoad(s, seat, e)) fail("A road must continue your roads or start at your settlement.");
    if (!useFree(s, "road")) pay(s, seat, COST.road);
    placeLine(s, seat, "road", e);
  },
  ship(s, seat, e) {
    if (!s.opts.seafarers) fail("Ships need Seafarers.");
    if (lines(s, seat, "ship") >= LIMITS.ship) fail("You have no ships left.");
    if (!canShip(s, seat, e)) fail("A ship must continue your ships or start at your coastal settlement, away from the pirate.");
    if (!useFree(s, "ship")) pay(s, seat, COST.ship);
    placeLine(s, seat, "ship", e);
  },
  settlement(s, seat, v) {
    if (owned(s, seat, "settlement") >= LIMITS.settlement) fail("You have no settlements left.");
    if (!canSettle(s, seat, v)) fail("A settlement needs your road and two free intersections around it.");
    pay(s, seat, COST.settlement);
    s.buildings[v] = { owner: seat, type: "settlement", wall: false, metropolis: null };
    emit(s, { type: "build", player: seat, kind: "settlement", at: v });
    settle1(s, seat, v);
  },
  city(s, seat, v) {
    const b = s.buildings[v];
    if (b?.owner !== seat || b.type !== "settlement") fail("Upgrade one of your settlements.");
    if (owned(s, seat, "city") >= LIMITS.city) fail("You have no cities left.");
    pay(s, seat, COST.city);
    b.type = "city";
    emit(s, { type: "build", player: seat, kind: "city", at: v });
  },
  wall(s, seat, v) {
    const b = s.buildings[v];
    if (!s.opts.ck) fail("City walls need Cities & Knights.");
    if (b?.owner !== seat || b.type !== "city" || b.wall) fail("Choose one of your cities without a wall.");
    if (walls(s, seat) >= LIMITS.wall) fail("You have no city walls left.");
    pay(s, seat, COST.wall);
    b.wall = true;
    emit(s, { type: "build", player: seat, kind: "wall", at: v });
  },
  knight(s, seat, v) {
    if (!s.opts.ck) fail("Knights need Cities & Knights.");
    if (knightsOf(s, seat, 1) >= LIMITS.knight) fail("You have no basic knights left.");
    if (!canKnight(s, seat, v)) fail("A knight stands on a free intersection of your roads.");
    pay(s, seat, COST.knight);
    s.knights[v] = { owner: seat, level: 1, active: false, activatedTurn: 0, promotedTurn: 0 };
    emit(s, { type: "build", player: seat, kind: "knight", at: v });
  },
};
const setupEdges = (s, kind) => {
  const g = geo(s), near = s.pirate == null ? [] : g.hexes[s.pirate].edges;
  return g.vertices[s.setup.last].edges.filter((e) => !s.roads[e] && (kind === "road" ? g.edges[e].land : s.opts.seafarers && g.edges[e].sea && !near.includes(e)));
};
function setupBuild(s, seat, kind, at) {
  const st = s.setup, second = st.idx >= s.players.length;
  if (st.step === "settlement") {
    if (kind !== "settlement" && kind !== "city") fail("Place a settlement first.");
    if (!canSettle(s, seat, at, true)) fail("Settlements start on the main island, two intersections apart.");
    const type = second && s.opts.ck ? "city" : "settlement";
    s.buildings[at] = { owner: seat, type, wall: false, metropolis: null };
    emit(s, { type: "build", player: seat, kind: type, at, setup: true });
    settle1(s, seat, at);
    if (second) {
      const cards = {};
      for (const h of geo(s).vertices[at].hexes) { const item = YIELD[geo(s).hexes[h].terrain]; if (item && gain(s, seat, item)) cards[item] = (cards[item] ?? 0) + 1; }
      emit(s, { type: "gain", player: seat, cards, vertex: at, why: "setup" });
    }
    st.last = at;
    st.step = "road";
    return;
  }
  if (kind !== "road" && kind !== "ship") fail("Place a road next to your new settlement.");
  if (!setupEdges(s, kind).includes(at)) fail(kind === "ship" ? "The ship must touch your new settlement on open sea." : "The road must touch your new settlement.");
  placeLine(s, seat, kind, at);
  st.idx++;
  st.step = "settlement";
  st.last = null;
  if (st.idx < st.order.length) return;
  s.current = st.order[0];
  s.setup = null;
  s.phase = "roll";
  s.turnNo = 1;
  emit(s, { type: "turn", player: s.current, turnNo: 1 });
}

// ---------- trading ----------
const cardsOf = (s, input) => { const b = bag(input, kinds(s)); if (!size(b)) fail("Choose at least one card."); return b; };
function offerTerms(s, a) {
  const give = cardsOf(s, a.give), want = cardsOf(s, a.want);
  if (Object.keys(give).some((k) => want[k])) fail("A trade cannot swap a card for the same card.");
  return { give, want };
}
function responder(s, seat) {
  if (!s.offer) fail("There is no offer on the table.");
  if (s.offer.from === seat) fail("That is your own offer.");
}

const MAIN = ["main"], BUILD = ["main", "special"];
/** Every action, keyed by `action.type`. `phases` lists the effective phases it is legal in; `anyone` skips the turn check. */
const ACTIONS = {
  build: { phases: ["setup", "main", "special"], run(s, seat, a) {
    const at = Number(a.at);
    if (s.phase === "setup") return setupBuild(s, seat, a.kind, at);
    if (!BUILDERS[a.kind]) fail("Unknown piece.");
    BUILDERS[a.kind](s, seat, at);
  } },
  roll: { phases: ["roll"], run(s, seat) {
    const [a, b] = s.turn.alchemist ?? [die(s), die(s)], event = s.opts.ck ? EVENT_FACES[Math.floor(rnd(s) * 6)] : null;
    s.dice = { a, b, event, total: a + b, n: ++s.rolls, player: seat };
    s.phase = "main";
    s.resolve = { stage: "barbarian" };
    emit(s, { type: "roll", player: seat, dice: [a, b], total: a + b, event });
  } },
  endTurn: { phases: MAIN, run(s) {
    s.offer = null;
    if (!s.opts.players56) return nextTurn(s);
    s.phase = "special";
    s.special = { order: fromSeat(s, s.current).slice(1), idx: 0 };
    stepSpecial(s);
  } },
  pass: { phases: ["special"], run(s) { s.special.idx++; stepSpecial(s); } },
  moveShip: { phases: MAIN, run(s, seat, a) {
    const from = Number(a.from), to = Number(a.to);
    if (s.turn.shipMoved) fail("You may move one ship per turn.");
    if (!movableShip(s, seat, from)) fail("Only an open-ended ship built on an earlier turn, away from the pirate, can move.");
    if (!shipMoves(s, seat, from).includes(to)) fail("The ship cannot sail there.");
    delete s.roads[from];
    s.roads[to] = { owner: seat, kind: "ship", turn: s.turnNo };
    s.turn.shipMoved = true;
    emit(s, { type: "moveShip", player: seat, from, at: to });
  } },
  buyDev: { phases: BUILD, run(s, seat) {
    if (s.opts.ck) fail("Cities & Knights has no development cards.");
    if (!s.devDeck.length) fail("The development deck is empty.");
    pay(s, seat, COST.dev);
    const card = s.devDeck.pop();
    s.players[seat].dev.push({ type: card, turn: s.turnNo });
    emit(s, { type: "dev", player: seat, secret: { seats: [seat], card } });
  } },
  playDev: { phases: ["roll", "main"], run(s, seat, a) {
    const p = s.players[seat], i = p.dev.findIndex((d) => d.type === a.card && d.turn < s.turnNo);
    if (a.card === "vp" || !DEV[a.card]) fail("That card cannot be played.");
    if (s.turn.devPlayed) fail("You may play one development card per turn.");
    if (i < 0) fail("You have no such card bought on an earlier turn.");
    p.dev.splice(i, 1);
    s.turn.devPlayed = true;
    emit(s, { type: "devPlay", player: seat, card: a.card });
    DEV[a.card](s, seat, a);
  } },
  bankTrade: { phases: MAIN, run(s, seat, a) {
    const n = a.n == null ? 1 : Number(a.n), all = kinds(s);
    if (!all.includes(a.give) || !all.includes(a.want) || a.give === a.want || !Number.isInteger(n) || n < 1 || n > 20) fail("That is not a valid bank trade.");
    if (s.bank[a.want] < n) fail("The bank has run out of that card.");
    const r = rate(s, seat, a.give);
    pay(s, seat, { [a.give]: r * n });
    gain(s, seat, a.want, n);
    emit(s, { type: "bankTrade", player: seat, give: { [a.give]: r * n }, get: { [a.want]: n } });
  } },
  offer: { phases: MAIN, run(s, seat, a) {
    const terms = offerTerms(s, a);
    if (!has(s.players[seat], terms.give)) fail("You do not hold the cards you are offering.");
    s.offer = { id: ++s.offers, from: seat, ...terms, responses: {} };
    emit(s, { type: "offer", player: seat, give: terms.give, want: terms.want });
  } },
  respond: { phases: MAIN, anyone: true, run(s, seat, a) {
    responder(s, seat);
    if (a.accept && !has(s.players[seat], s.offer.want)) fail("You do not hold the cards asked for.");
    s.offer.responses[seat] = a.accept ? "accept" : "decline";
  } },
  counter: { phases: MAIN, anyone: true, run(s, seat, a) {
    responder(s, seat);
    const terms = offerTerms(s, a);
    if (!has(s.players[seat], terms.give)) fail("You do not hold the cards you are offering.");
    s.offer.responses[seat] = terms;
    emit(s, { type: "counter", player: seat, give: terms.give, want: terms.want });
  } },
  confirm: { phases: MAIN, run(s, seat, a) {
    const o = s.offer, w = Number(a.with), r = o?.responses[w];
    if (!o || !r || r === "decline") fail("That player has not accepted.");
    const give = r === "accept" ? o.give : r.want, get = r === "accept" ? o.want : r.give;
    if (!has(s.players[seat], give) || !has(s.players[w], get)) fail("One side no longer holds those cards.");
    transfer(s, seat, w, give);
    transfer(s, w, seat, get);
    s.offer = null;
    emit(s, { type: "trade", player: seat, with: w, give, get });
  } },
  cancelOffer: { phases: MAIN, run(s) { s.offer = null; } },

  discard: { phases: ["discard"], run(s, seat, a) {
    const cards = bag(a.cards, CARDS), n = prompt(s).need[seat];
    if (size(cards) !== n) fail(`Discard exactly ${n} cards.`);
    pay(s, seat, cards);
    emit(s, { type: "discard", player: seat, cards });
    answered(s, seat);
  } },
  moveRobber: { phases: ["robber"], run: moveRobber },
  stealAim: { phases: ["stealAim"], run: stealAim },
  stealPick: { phases: ["stealAim", "stealPick"], run: stealPick },
  // The victim answers out of turn, so the handler checks the seat itself.
  shuffleHand: { phases: null, anyone: true, run: shuffleHand },
  pick: { phases: ["pick"], run(s, seat, a) {
    const p = prompt(s), cards = bag(a.cards, RES), stock = RES.reduce((n, r) => n + s.bank[r], 0);
    if (size(cards) !== Math.min(p.need[seat], stock)) fail(`Choose exactly ${p.need[seat]} resources.`);
    if (Object.entries(cards).some(([k, n]) => s.bank[k] < n)) fail("The bank has run out of that resource.");
    for (const [k, n] of Object.entries(cards)) gain(s, seat, k, n);
    emit(s, { type: "gain", player: seat, cards, why: p.why[seat] });
    answered(s, seat);
  } },
};
const DEV = {
  knight(s, seat) {
    s.players[seat].army++;
    updateLargestArmy(s);
    ask(s, { type: "robber", player: seat, pieces: s.opts.seafarers ? ["robber", "pirate"] : ["robber"], knight: true });
  },
  roadBuilding(s) { s.turn.free.any += 2; },
  yearOfPlenty(s, seat, a) {
    const cards = bag(a.resources, RES);
    if (size(cards) !== 2 || Object.entries(cards).some(([k, n]) => s.bank[k] < n)) fail("Choose 2 resources the bank still has.");
    for (const [k, n] of Object.entries(cards)) gain(s, seat, k, n);
    emit(s, { type: "gain", player: seat, cards, why: "yearOfPlenty" });
  },
  monopoly(s, seat, a) {
    if (!RES.includes(a.resource)) fail("Choose a resource.");
    for (const o of others(s, seat)) {
      const n = s.players[o].hand[a.resource];
      if (n) { transfer(s, o, seat, { [a.resource]: n }); emit(s, { type: "give", player: o, to: seat, cards: { [a.resource]: n } }); }
    }
  },
};

/**
 * Applies one action for a player. Returns the next state and the events it produced; the input state is untouched.
 * Throws an Error with a player-facing message when the action is not legal.
 */
export function apply(state, playerId, action) {
  const s = structuredClone(state), seat = s.players.findIndex((p) => p.id === playerId), type = action?.type;
  if (seat < 0) fail("You are not seated at this table.");
  if (s.phase === "over") fail("The game is over.");
  const h = ACTIONS[type] ?? (s.opts.ck ? CK_ACTIONS[type] : null);
  if (!h) fail(CK_ACTIONS[type] ? "That needs Cities & Knights." : "Unknown action.");
  if (h.phases && !h.phases.includes(phaseOf(s))) fail("You cannot do that right now.");
  if (!h.anyone && !actors(s).includes(seat)) fail("It is not your move.");
  const before = s.seq;
  h.run(s, seat, action);
  settle(s);
  return { state: s, events: s.events.filter((e) => e.seq > before) };
}

// ---------- views ----------
function legal(s, seat) {
  const g = geo(s), ph = phaseOf(s), out = {}, p = prompt(s);
  if (ph === "stealPick" && s.steal.victim === seat) out.shuffleHand = true;
  if (!actors(s).includes(seat)) return out;
  const V = g.vertices.map((v) => v.id), E = g.edges.map((e) => e.id);
  if (ph === "setup") {
    if (s.setup.step === "settlement") out.settlement = V.filter((v) => canSettle(s, seat, v, true));
    else { out.road = setupEdges(s, "road"); out.ship = setupEdges(s, "ship"); }
  } else if (ph === "robber") {
    out.robber = Object.fromEntries(p.pieces.map((piece) => [piece, robberHexes(s, piece).map((hex) => ({ hex, victims: robberVictims(s, seat, piece, hex) }))]));
  } else if (ph === "stealAim") out.stealAim = p.victims;
  else if (ph === "stealPick") out.stealPick = [...s.steal.order.keys()];
  else if (ph === "displaced") out.placeKnight = p.options;
  else if (ph === "deserterPlace") out.placeKnight = V.filter((v) => canKnight(s, seat, v));
  else if (ph === "deserterRemove") out.removeKnight = V.filter((v) => s.knights[v]?.owner === seat);
  else if (ph === "pillage") out.pillage = freeCities(s, seat);
  else if (ph === "main" || ph === "special") {
    const mineB = (type) => V.filter((v) => s.buildings[v]?.owner === seat && s.buildings[v].type === type);
    out.road = lines(s, seat, "road") < LIMITS.road ? E.filter((e) => canRoad(s, seat, e)) : [];
    out.ship = s.opts.seafarers && lines(s, seat, "ship") < LIMITS.ship ? E.filter((e) => canShip(s, seat, e)) : [];
    out.settlement = owned(s, seat, "settlement") < LIMITS.settlement ? V.filter((v) => canSettle(s, seat, v)) : [];
    out.city = owned(s, seat, "city") < LIMITS.city ? mineB("settlement") : [];
    if (s.opts.ck) {
      const ks = V.filter((v) => s.knights[v]?.owner === seat), lvl = s.players[seat].improvements;
      out.wall = walls(s, seat) < LIMITS.wall ? mineB("city").filter((v) => !s.buildings[v].wall) : [];
      out.knight = knightsOf(s, seat, 1) < LIMITS.knight ? V.filter((v) => canKnight(s, seat, v)) : [];
      out.activate = ks.filter((v) => !s.knights[v].active);
      out.promote = ks.filter((v) => { const k = s.knights[v]; return k.level < 3 && k.promotedTurn !== s.turnNo && (k.level < 2 || lvl.politics >= 3) && knightsOf(s, seat, k.level + 1) < LIMITS.knight; });
      out.metropolisCities = freeCities(s, seat);
    }
    if (ph === "main") {
      if (s.opts.seafarers && !s.turn.shipMoved) out.moveShip = Object.fromEntries(E.filter((e) => movableShip(s, seat, e)).map((e) => [e, shipMoves(s, seat, e)]).filter(([, to]) => to.length));
      if (s.opts.ck) {
        const ready = V.filter((v) => { const k = s.knights[v]; return k?.owner === seat && k.active && k.activatedTurn !== s.turnNo; });
        out.moveKnight = Object.fromEntries(ready.map((v) => { const r = knightReach(s, seat, v, s.knights[v].level); return [v, { move: r.empty, displace: r.displace }]; }));
        out.chase = robberActive(s) ? ready.filter((v) => g.vertices[v].hexes.includes(s.robber) || g.vertices[v].hexes.includes(s.pirate)) : [];
      }
    }
  }
  return out;
}
function promptView(s, you) {
  const p = prompt(s);
  if (!p) return null;
  const out = { ...p };
  if (p.type === "spy" && you === p.player) out.cards = s.players[p.target].progress;
  if (p.type === "masterMerchant" && you === p.player) out.hand = s.players[p.target].hand;
  return out;
}
const PIECES = (s, i) => ({
  road: LIMITS.road - lines(s, i, "road"), ship: LIMITS.ship - lines(s, i, "ship"), settlement: LIMITS.settlement - owned(s, i, "settlement"),
  city: LIMITS.city - owned(s, i, "city"), wall: LIMITS.wall - walls(s, i), knights: [1, 2, 3].map((l) => LIMITS.knight - knightsOf(s, i, l)),
});

/** What one player may see. `playerId` that is not seated gets a spectator view (`you: -1`) with no private data. */
export function view(s, playerId) {
  const you = s.players.findIndex((p) => p.id === playerId), over = s.phase === "over", sees = (i) => i === you || over;
  return {
    you, phase: phaseOf(s), turnPhase: s.phase, current: s.current, turnNo: s.turnNo, opts: s.opts, target: s.opts.target,
    waiting: actors(s), prompt: promptView(s, you), winner: s.winner,
    players: s.players.map((p, i) => ({
      seat: i, name: p.name, color: p.color, vp: vp(s, i, sees(i)), cards: handSize(p), hand: sees(i) ? p.hand : null, handLimit: handLimit(s, i),
      devCount: p.dev.length, dev: sees(i) ? p.dev.map((d) => ({ type: d.type, playable: d.type !== "vp" && d.turn < s.turnNo })) : null,
      progressCount: p.progress.length, progress: sees(i) ? p.progress : null, vpCards: p.vpCards,
      improvements: p.improvements, army: p.army, defender: p.defender, islandBonus: p.islandBonus,
      route: routeLength(s, i), knightStrength: knightStrength(s, i), pieces: PIECES(s, i), harbors: harborsOf(s, i),
      rates: i === you ? Object.fromEntries(kinds(s).map((k) => [k, rate(s, i, k)])) : null,
    })),
    board: { numbers: s.board.numbers, robber: s.robber, pirate: s.pirate, merchant: s.merchant, buildings: s.buildings, roads: s.roads, knights: s.knights },
    barbarian: s.opts.ck ? { pos: s.barbarian.pos, steps: BARBARIAN_STEPS, attacks: s.barbarian.attacks, strength: barbarianStrength(s), defense: seats(s).reduce((n, i) => n + knightStrength(s, i), 0) } : null,
    robberActive: robberActive(s), metropolis: s.metropolis, longestRoad: s.longestRoad, largestArmy: s.largestArmy,
    bank: s.bank, devDeck: s.devDeck.length, progressDecks: Object.fromEntries(Object.entries(s.progress).map(([k, d]) => [k, d.length])),
    dice: s.dice, turn: s.turn, offer: s.offer,
    steal: s.steal && { thief: s.steal.thief, victim: s.steal.victim, slots: s.steal.order.length, shuffles: s.steal.shuffles, cause: s.steal.cause },
    setup: s.setup && { step: s.setup.step, round: s.setup.idx < s.players.length ? 1 : 2, last: s.setup.last },
    special: s.special && { player: s.special.order[s.special.idx], order: s.special.order },
    legal: legal(s, you),
    afford: you < 0 ? {} : Object.fromEntries(Object.entries(COST).map(([k, c]) => [k, has(s.players[you], c)])),
    seq: s.seq,
    events: s.events.map(({ secret, ...e }) => { const { seats: to, ...hidden } = secret ?? {}; return to && (to.includes(you) || over) ? { ...e, ...hidden } : e; }),
  };
}

/** The static board for rendering: geometry, terrain and harbors. Number tokens live in `view.board.numbers`. */
export function boardView(s) {
  const g = geo(s);
  return {
    rows: s.board.rows, bounds: g.bounds, mainIsland: g.mainIsland, islands: g.islands, hexes: g.hexes, vertices: g.vertices, edges: g.edges,
    harbors: s.board.harbors.map((h) => {
      const e = g.edges[h.edge];
      return { edge: h.edge, type: h.type, x: e.x, y: e.y, vertices: [e.a, e.b], sea: e.hexes.find((id) => !g.hexes[id].land), land: e.hexes.find((id) => g.hexes[id].land) };
    }),
  };
}

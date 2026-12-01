// Voidwake rules: setup, chapters, rounds, turns, every action, battle, scoring and all card effects.
// The game state `g` lives at s.game. Seats are numbers 0..n-1 in turn order (clockwise).
import {
  RESOURCES, SUITS, PIPS, NUMBER_AMBITION, AMBITIONS, MARKERS, WIN_AT, MAX_CHAPTERS, DICE, LOYAL_AS, INTEREST_RES,
  CARTEL_RES, LEGACIES,
} from "./data.js";
import {
  fail, nm, log, rand, shuffle, COUNCIL, LEADER, LEGACY, SETUP, cardName, resName, cardSuit, cardNum, makeMap, sysOf,
  adjacent, planetType, shipsOf, freshShips, allShips, addShips, placeShips, shipsOnMap, buildingsOf, seatsIn, controller,
  controls, freeSlots, openSlots, cityBonus, takeCity, returnCity, countRes, hasCard, hasLegacy, hasAbility, supplyLeft,
  cartelHolder, gainRes, putRes, trimResources, loseRes, discardAllRes, raidCostOfSlot, icons, armsIcons, captureEnvoy,
  captiveCount, returnEnvoys, provokeInfamy, clearInfamy, refillCouncil, discardCouncil, buryCouncil, rivalEnvoysOn,
} from "./state.js";

const ACTIONS = ["tax", "build", "repair", "move", "battle", "secure", "influence"];
// New actions printed on cards: which standard action they replace and who may use them.
export const NEW_ACTIONS = {
  smelt: { base: "build", card: "s02" }, siphon: { base: "build", card: "s09" },
  ransom: { base: "build", card: "s12" }, sentence: { base: "influence", card: "s12" },
  detain: { base: "battle", card: "s14" }, barter: { base: "tax", card: "s23" },
  summon: { base: "build", legacy: "x01" }, volley: { base: "battle", legacy: "x02" },
  cultivate: { base: "build", legacy: "x10" }, regrow: { base: "repair", legacy: "x10" },
  haul: { base: "move", legacy: "x16" }, sacrifice: { base: "move", legacy: "x18" },
  annex: { base: "build", legacy: "x26" },
};
const RES_ACTION = { alloy: ["build", "repair"], fuel: ["move"], artifact: ["secure"] };

const P_ = (g, p) => g.players[p];
const declared = (g, amb) => g.markers.some((m) => m.at === amb);
const others = (g, p) => g.players.map((_, i) => i).filter((i) => i !== p);
const nextSeat = (g, p) => (p + 1) % g.n;
const uid = (g) => `b${++g.uid}`;

// ---------- setup ----------
export function actionDeck(n) {
  const d = [];
  for (const suit of Object.keys(SUITS)) for (let k = 1; k <= 7; k++) if (n === 4 || (k >= 2 && k <= 6)) d.push(`${suit}-${k}`);
  return d;
}

function newPlayer() {
  return {
    leader: null, legacies: [], res: Array(6).fill(null), vault: null, over: [], cityBoard: Array(5).fill(true), scrapped: [],
    starports: 5, ships: 15, envoys: 10, captives: {}, trophies: [], infamy: {}, owedInfamy: 0, cards: [], hand: [], renown: 0,
  };
}

// opts: { leaders: bool, legacies: bool, packLeaders, packLegacies (bools), setup: id|"random" , pool: {leaders:[ids], legacies:[ids]} }
export function newGame(s, names, opts) {
  const n = names.length;
  const setupId = opts.setup && opts.setup !== "random" ? opts.setup : shuffle(s, Object.values(SETUP).filter((x) => x.players === n && !x.expert).map((x) => x.id))[0];
  const setup = SETUP[setupId];
  if (!setup || setup.players !== n) fail("That setup card doesn't fit this many players.");
  const map = makeMap(setup.out);
  const g = {
    n, names, setup: setupId, out: setup.out, map, planetType: {}, board: Object.fromEntries(Object.keys(map).map((k) => [k, { ships: {}, buildings: [] }])),
    players: names.map(newPlayer), initiative: Math.floor(rand(s) * n), chapter: 1, deck: [], discard: [], uid: 0,
    markers: MARKERS.map(() => ({ flipped: false, at: null })), ambitionRes: null,
    council: [], councilDeck: [], councilDiscard: [], round: null, turn: null, stack: [], battle: null, logs: [], passes: 0,
    phase: "draft", draft: null, opts: { leaders: !!opts.leaders, legacies: !!opts.legacies }, result: null, seq: 0, lastRoll: null,
    scores: [],
  };
  s.game = g;
  // Two players: the covered planets' resources sit on the ambitions as a phantom third player.
  if (n === 2) {
    g.ambitionRes = { magnate: [], despot: [], conqueror: [], curator: [], seer: [] };
    const where = { alloy: "magnate", fuel: "magnate", arms: "conqueror", artifact: "curator", psi: "seer" };
    for (const [id, sys] of Object.entries(makeMapAll())) if (setup.out.includes(sys.sector) && sys.kind === "planet") g.ambitionRes[where[sys.type]].push(sys.type);
  }
  // Council: syndicates and signals shuffled; 3 face up with 2 players, 4 otherwise.
  g.councilDeck = shuffle(s, Object.keys(COUNCIL));
  for (let i = 0; i < (n === 2 ? 3 : 4); i++) refillCouncil(g, g.council.length);
  log(g, `Setup: ${setup.name} (${n} players). ${nm(g, g.initiative)} holds the initiative.`);
  if (g.opts.leaders || g.opts.legacies) startDraft(s, g, opts.pool);
  else finishSetup(s, g);
  return g;
}
function makeMapAll() { return makeMap([]); }

function startDraft(s, g, pool) {
  const k = g.n + 1;
  const leaders = g.opts.leaders ? shuffle(s, pool.leaders).slice(0, k) : [];
  const legacyDeck = g.opts.legacies ? shuffle(s, pool.legacies) : [];
  const legacies = legacyDeck.splice(0, k);
  // Reverse turn order: start right of the initiative and go counterclockwise.
  const order = Array.from({ length: g.n }, (_, i) => (g.initiative - 1 - i + g.n * 2) % g.n);
  g.draft = { leaders, legacies, legacyDeck, order, at: 0 };
  g.phase = "draft";
  log(g, "Draft: in reverse turn order, each player takes one Leader or Legacy at a time.");
}
const draftNeeds = (g, p) => ({ leader: g.opts.leaders && !P_(g, p).leader, legacy: g.opts.legacies && !P_(g, p).legacies.length });
export function draftPicker(g) {
  const d = g.draft;
  for (let tries = 0; tries < g.n * 3; tries++) {
    const p = d.order[d.at % g.n], need = draftNeeds(g, p);
    if (need.leader || need.legacy) return p;
    d.at++;
  }
  return null;
}
export function draftPick(s, g, p, card) {
  if (g.phase !== "draft") fail("The draft is over.");
  if (draftPicker(g) !== p) fail("It isn't your pick.");
  const d = g.draft, need = draftNeeds(g, p);
  if (d.leaders.includes(card)) {
    if (!need.leader) fail("You already have a Leader.");
    P_(g, p).leader = card; d.leaders = d.leaders.filter((c) => c !== card);
  } else if (d.legacies.includes(card)) {
    if (!need.legacy) fail("You already have a Legacy.");
    P_(g, p).legacies.push(card); d.legacies = d.legacies.filter((c) => c !== card);
  } else fail("That card isn't in the draft.");
  log(g, `${nm(g, p)} takes ${cardName(card)}.`);
  d.at++;
  if (draftPicker(g) === null) finishSetup(s, g);
}

function finishSetup(s, g) {
  const setup = SETUP[g.setup];
  for (let k = 0; k < g.n; k++) {
    const p = (g.initiative + k) % g.n, P = P_(g, p), seat = setup.seats[k], L = P.leader && LEADER[P.leader];
    const boxes = L ? L.start : { A: { ships: 3, building: "city" }, B: { ships: 3, building: "starport" }, C: { ships: 2, building: null } };
    for (const [key, sys] of [["A", seat.A], ["B", seat.B], ...seat.C.map((c) => ["C", c])]) {
      const b = boxes[key];
      placeShips(g, p, sys, b.ships);
      if (b.building) placeBuilding(g, p, sys, b.building, true);
    }
    const res = L ? L.res : [planetType(g, seat.A), planetType(g, seat.B)];
    res.forEach((r, i) => { if (supplyLeft(g, r) > 0) P.res[i] = r; });
  }
  // Leader setup steps, in turn order.
  for (let k = 0; k < g.n; k++) {
    const p = (g.initiative + k) % g.n, P = P_(g, p);
    if (hasAbility(P, "cryptic")) { P.infamy.alloy = P.infamy.fuel = true; P.envoys -= 2; }
    if (hasAbility(P, "greedy")) { P.infamy.alloy = true; P.envoys -= 1; }
    if (hasAbility(P, "hated")) { P.ships -= 2; P.envoys -= 3; }
    if (hasAbility(P, "decentralized")) {
      for (let t = 0; t < 2; t++) { const i = P.cityBoard.indexOf(true); if (i >= 0) { P.cityBoard[i] = false; P.scrapped.push(i); } }
    }
    if (hasAbility(P, "learned") && g.draft?.legacyDeck?.length) {
      g.stack.push({ kind: "learned", p, offer: g.draft.legacyDeck.splice(0, 5) });
    }
  }
  g.phase = "play";
  startChapter(s, g);
}

export function placeBuilding(g, p, sys, kind, fresh = true, extra = false) {
  const P = P_(g, p);
  if (kind === "city") { if (!takeCity(P)) fail("You have no cities left to build."); }
  else { if (P.starports <= 0) fail("You have no starports left to build."); P.starports--; }
  g.board[sys].buildings.push({ id: uid(g), p, kind, fresh, extra });
}

// ---------- chapters ----------
function startChapter(s, g) {
  const deck = shuffle(s, actionDeck(g.n));
  for (const P of g.players) P.hand = deck.splice(0, 6);
  g.deck = deck;
  g.markers.forEach((m) => (m.at = null));
  log(g, `Chapter ${g.chapter} begins.`);
  if (g.n === 2) g.stack.push({ kind: "mulligan", p: (g.initiative + 1) % 2 });
  else finishDeal(s, g);
}
function finishDeal(s, g) {
  g.discard = shuffle(s, [...g.discard, ...g.deck]);
  g.deck = [];
  g.passes = 0;
  beginRound(s, g);
}

export const hasCards = (g, p) => P_(g, p).hand.length > 0;
function beginRound(s, g) {
  if (!g.players.some((P) => P.hand.length)) return endChapter(s, g);
  g.round = { lead: null, plays: [], seized: null, seizeCards: [], unions: [], declared: false, done: [] };
  g.turn = { p: g.initiative, stage: "play", lead: true };
  if (!hasCards(g, g.initiative)) passInitiative(s, g);
}

function passInitiative(s, g) {
  const from = g.initiative;
  g.passes++;
  const withCards = g.players.filter((P) => P.hand.length).length;
  if (g.passes >= withCards || !withCards) {
    log(g, `${nm(g, from)} passes. Everyone with cards has passed, so the chapter ends.`);
    for (const P of g.players) { g.discard.push(...P.hand); P.hand = []; }
    return endChapter(s, g);
  }
  let q = nextSeat(g, from);
  while (!hasCards(g, q)) q = nextSeat(g, q);
  g.initiative = q;
  log(g, `${nm(g, from)} passes the initiative to ${nm(g, q)}.`);
  g.round = null;
  beginRound(s, g);
}

// ---------- playing a card ----------
export function leadNumber(g) {
  const L = g.round?.lead;
  return L ? (L.zero ? 0 : cardNum(L.card)) : 0;
}
export const leadSuit = (g) => g.round?.lead && cardSuit(g.round.lead.card);

function takeFromHand(P, c) {
  const i = P.hand.indexOf(c);
  if (i < 0) fail("You don't hold that card.");
  P.hand.splice(i, 1);
}

export function playCard(s, g, p, a) {
  const T = g.turn, P = P_(g, p);
  if (!T || T.p !== p || T.stage !== "play") fail("You can't play a card now.");
  const card = a.card;
  if (!P.hand.includes(card)) fail("You don't hold that card.");
  const suit = cardSuit(card), num = cardNum(card);
  let mode = a.mode;
  if (T.lead) mode = "lead";
  else if (!["surpass", "copy", "pivot"].includes(mode)) fail("Choose Surpass, Copy or Pivot.");
  if (mode === "surpass" && (suit !== leadSuit(g) || num <= leadNumber(g))) fail("To Surpass, play a higher card of the lead suit.");
  if (mode === "pivot" && suit === leadSuit(g)) fail("To Pivot, play a card of a different suit.");
  if (a.seize) {
    if (T.lead || g.round.seized !== null) fail("You can't seize the initiative now.");
    if (a.seize === card || !P.hand.includes(a.seize)) fail("Pick a second card to seize with.");
  }
  // Declaring checks happen before anything changes.
  const declare = a.declare || null;
  if (declare) {
    const allowed = declareOptions(g, p, card, mode);
    if (!allowed.includes(declare)) fail("You can't declare that ambition with this card.");
  }
  takeFromHand(P, card);
  if (a.seize) { takeFromHand(P, a.seize); g.round.seizeCards.push(a.seize); g.round.seized = p; log(g, `${nm(g, p)} seizes the initiative.`); }
  T.mode = mode; T.card = card; T.stage = "act"; T.prelude = true; T.returns = []; T.taxed = []; T.builtFrom = []; T.used = {}; T.pledge = null; T.bonus = {};
  T.acts = 0; T.secured = [];
  if (mode === "lead") {
    g.round.lead = { p, card, zero: false };
    g.passes = 0;
    T.suit = suit; T.pips = PIPS[suit][num];
  } else {
    g.round.plays.push({ p, card, mode, faceUp: mode !== "copy" });
    if (mode === "surpass") { T.suit = suit; T.pips = PIPS[suit][num]; }
    else if (mode === "copy") { T.suit = leadSuit(g); T.pips = 1; }
    else { T.suit = suit; T.pips = 1; }
    if (mode === "surpass" && num === 7 && g.round.seized === null && !a.seize && g.initiative !== p) { g.round.seized = p; log(g, `${nm(g, p)} surpasses with a 7 and seizes the initiative.`); }
  }
  openBonus(g, p);
  const how = { lead: "leads", surpass: "surpasses with", copy: "copies with a face-down card", pivot: "pivots with" }[mode];
  log(g, `${nm(g, p)} ${how}${mode === "copy" ? "" : ` ${SUITS[suit].name} ${num}`}.`);
  if (declare) declareAmbition(s, g, p, declare, { zero: mode === "lead" && !(hasCard(P, "s18") && ["curator", "seer"].includes(declare)) });
}

// Which ambitions a play may declare.
export function declareOptions(g, p, card, mode) {
  const P = P_(g, p), num = cardNum(card);
  if (!g.markers.some((m) => m.at === null)) return [];
  if (g.round?.declared) return [];
  const allowedMode = mode === "lead" || ((mode === "surpass" || mode === "pivot") && hasCard(P, "s25") && !g.round.declared);
  if (!allowedMode) return [];
  if (hasAbility(P, "generous") && !P.cards.some((c) => COUNCIL[c].kind === "syndicate")) return [];
  if (num === 7) return Object.keys(AMBITIONS);
  return NUMBER_AMBITION[num] ? [NUMBER_AMBITION[num]] : [];
}

export function declareAmbition(s, g, p, amb, { zero = false } = {}) {
  const P = P_(g, p);
  const free = g.markers.map((m, i) => ({ m, i, v: MARKERS[i][m.flipped ? "back" : "front"][0] })).filter((x) => x.m.at === null);
  if (!free.length) fail("Every ambition marker is already placed.");
  if (hasAbility(P, "generous")) {
    const syn = P.cards.filter((c) => COUNCIL[c].kind === "syndicate");
    if (!syn.length) fail("You need a Syndicate card to give away first.");
    const low = Math.min(...others(g, p).map((q) => P_(g, q).renown));
    const to = others(g, p).find((q) => P_(g, q).renown === low);
    g.stack.push({ kind: "generous", p, to });
  }
  const wasEmpty = !declared(g, amb);
  free.sort((a, b) => b.v - a.v);
  free[0].m.at = amb;
  if (g.round) g.round.declared = true;
  if (zero && g.round?.lead) g.round.lead.zero = true;
  log(g, `${nm(g, p)} declares ${AMBITIONS[amb].name}.`);
  if (hasAbility(P, "ambitious")) g.stack.push({ kind: "gain-any", p, why: "Hungry for More" });
  if (hasAbility(P, "bold")) g.stack.push({ kind: "bold", p });
  if (hasAbility(P, "connected") && wasEmpty && g.councilDeck.length) {
    const c = g.councilDeck.pop();
    log(g, `${nm(g, p)} secures ${cardName(c)} from the top of the Council deck.`);
    takeCouncilCard(s, g, p, c);
  }
  if (hasCard(P, "s17")) g.stack.push({ kind: "far-listen", p });
}

// ---------- turn order ----------
export function endTurn(s, g, p) {
  const T = g.turn;
  if (!T || T.p !== p || T.stage !== "act") fail("It isn't your turn.");
  if (g.stack.length) fail("Finish the current choice first.");
  endPrelude(g);
  // A player with no ships or starports on the map rebuilds 3 ships at a gate.
  if (!shipsOnMap(g, p) && !buildingsOf(g, p).some((b) => b.kind === "starport") && P_(g, p).ships > 0) {
    T.stage = "rescue";
    g.stack.push({ kind: "rescue", p });
    return;
  }
  advance(s, g);
}
function advance(s, g) {
  const T = g.turn, p = T.p;
  g.round.done.push(p);
  g.turn = null;
  // Next follower clockwise who still holds cards.
  let q = nextSeat(g, p);
  while (q !== g.initiative) {
    if (!g.round.done.includes(q) && hasCards(g, q)) { g.turn = { p: q, stage: "play", lead: false }; return; }
    q = nextSeat(g, q);
  }
  endRound(s, g);
}
function endPrelude(g) {
  const T = g.turn;
  if (T && T.prelude) { T.prelude = false; T.returns = []; }
}

function endRound(s, g) {
  const R = g.round;
  // Unions take their tucked card back into hand.
  for (const u of R.unions) {
    const P = P_(g, u.p);
    P.hand.push(u.target);
    discardCouncil(g, u.p, u.card);
    log(g, `${nm(g, u.p)} takes back their played card with ${cardName(u.card)}.`);
  }
  const back = R.unions.map((u) => u.target);
  let next = g.initiative;
  if (R.seized !== null) next = R.seized;
  else {
    const sur = R.plays.filter((x) => x.mode === "surpass");
    if (sur.length) next = sur.reduce((a, b) => (cardNum(b.card) > cardNum(a.card) ? b : a)).p;
  }
  const played = [R.lead?.card, ...R.plays.map((x) => x.card), ...R.seizeCards].filter((c) => c && !back.includes(c));
  g.discard.push(...played);
  if (next !== g.initiative) log(g, `${nm(g, next)} takes the initiative.`);
  g.initiative = next;
  g.round = null;
  if (!g.players.some((P) => P.hand.length)) return endChapter(s, g);
  beginRound(s, g);
}

// ---------- chapter end and scoring ----------
function ambitionCount(g, p, amb) {
  const P = P_(g, p);
  switch (amb) {
    case "magnate": return icons(g, p, "alloy") + icons(g, p, "fuel");
    case "despot": return captiveCount(P);
    case "conqueror": return P.trophies.length;
    case "curator": return icons(g, p, "artifact");
    case "seer": return icons(g, p, "psi");
  }
  return 0;
}
const PHANTOM = -1;
function phantomCount(g, amb) {
  if (!g.ambitionRes) return null;
  return g.ambitionRes[amb].length;
}

function endChapter(s, g) {
  g.turn = null; g.round = null;
  const lines = [];
  const scored = [];
  for (const amb of Object.keys(AMBITIONS)) {
    const ms = g.markers.map((m, i) => ({ m, i })).filter((x) => x.m.at === amb);
    if (!ms.length) continue;
    scored.push(amb);
    const first = ms.reduce((n, x) => n + MARKERS[x.i][x.m.flipped ? "back" : "front"][0], 0);
    const second = ms.reduce((n, x) => n + MARKERS[x.i][x.m.flipped ? "back" : "front"][1], 0);
    const entries = g.players.map((_, p) => ({ p, v: ambitionCount(g, p, amb) }));
    const ph = phantomCount(g, amb);
    if (ph !== null) entries.push({ p: PHANTOM, v: ph });
    const live = entries.filter((e) => e.v > 0).sort((a, b) => b.v - a.v);
    const gains = {};
    if (live.length) {
      const top = live.filter((e) => e.v === live[0].v);
      if (top.length > 1) for (const e of top) gains[e.p] = { place: 2, tied: true };
      else {
        gains[top[0].p] = { place: 1 };
        const rest = live.filter((e) => e.v < live[0].v);
        if (rest.length) {
          const sec = rest.filter((e) => e.v === rest[0].v);
          if (sec.length === 1) gains[sec[0].p] = { place: 2 };
        }
      }
    }
    for (const [ps, w] of Object.entries(gains)) {
      const p = +ps;
      if (p === PHANTOM) continue;
      const P = P_(g, p);
      const humble = (amb === "despot" && hasAbility(P, "fair")) || (amb === "seer" && hasAbility(P, "violent")) || (amb === "magnate" && hasAbility(P, "academic"));
      let gain = 0;
      if (hasAbility(P, "proud") && (w.place !== 1)) gain = 0;
      else if (humble) gain = w.place === 1 ? second : 0;
      else if (w.place === 1) gain = first + cityBonus(P);
      else gain = second;
      if (gain) { P.renown += gain; lines.push(`${nm(g, p)} +${gain} for ${AMBITIONS[amb].name}`); }
    }
  }
  log(g, scored.length ? `Scoring: ${lines.join(", ") || "nobody qualifies"}.` : "No ambitions were declared this chapter.");
  g.scores.push({ chapter: g.chapter, lines, renown: g.players.map((P) => P.renown) });
  // Clean up.
  if (scored.includes("magnate")) for (const [p, P] of g.players.entries()) if (hasAbility(P, "lavish")) discardAllRes(P, ["fuel"]);
  for (const [card, r] of Object.entries(CARTEL_RES)) {
    const h = g.players.findIndex((P) => P.cards.includes(card));
    if (h >= 0) for (const q of others(g, h)) discardAllRes(P_(g, q), [r]);
  }
  if (scored.includes("conqueror")) for (const p of g.players.keys()) returnTrophies(g, p);
  if (scored.includes("despot")) for (const p of g.players.keys()) returnCaptives(g, p);
  g.markers.forEach((m) => (m.at = null));
  const unflipped = g.markers.map((m, i) => ({ m, i })).filter((x) => !x.m.flipped);
  if (unflipped.length) unflipped.sort((a, b) => MARKERS[a.i].front[0] - MARKERS[b.i].front[0])[0].m.flipped = true;
  // Game end.
  const best = Math.max(...g.players.map((P) => P.renown));
  if (best >= WIN_AT[g.n] || g.chapter >= MAX_CHAPTERS) {
    const order = Array.from({ length: g.n }, (_, k) => (g.initiative + k) % g.n);
    const winner = order.find((p) => P_(g, p).renown === best);
    g.phase = "over";
    g.result = { winner, renown: g.players.map((P) => P.renown) };
    log(g, `${nm(g, winner)} wins with ${best} renown.`);
    return;
  }
  g.chapter++;
  // Gather every action card and deal again.
  g.discard = [];
  for (const P of g.players) P.hand = [];
  startChapter(s, g);
}
function returnTrophies(g, p) {
  for (const t of P_(g, p).trophies) returnPiece(g, t.owner, t.kind);
  P_(g, p).trophies = [];
}
function returnCaptives(g, p) {
  const P = P_(g, p);
  for (const [o, k] of Object.entries(P.captives)) returnEnvoys(g, +o, k);
  P.captives = {};
}
function returnPiece(g, owner, kind) {
  const O = P_(g, owner);
  if (kind === "ship") O.ships++;
  else if (kind === "starport") O.starports++;
  else if (kind === "city") returnCity(g, owner);
  else if (kind === "envoy") returnEnvoys(g, owner, 1);
}

// ---------- damage ----------
// Hit one piece: fresh becomes damaged, damaged is destroyed. Returns "damaged" | "destroyed".
function hitShip(g, sys, q, preferDamaged) {
  const [f, d] = shipsOf(g, sys, q);
  if (!f && !d) return null;
  if ((preferDamaged && d) || !f) { addShips(g, sys, q, 0, -1); return "destroyed"; }
  addShips(g, sys, q, -1, 1); return "damaged";
}
// Destroy a building (by seat `by`, or null). Cities bring Infamy to whoever destroyed them, and ransack if a rival's.
function destroyBuilding(s, g, sys, b, by, { trophy = true } = {}) {
  const list = g.board[sys].buildings, i = list.findIndex((x) => x.id === b.id);
  list.splice(i, 1);
  if (by !== null && by !== b.p && trophy) P_(g, by).trophies.push({ owner: b.p, kind: b.kind });
  else returnPiece(g, b.p, b.kind);
  log(g, `${nm(g, b.p)}'s ${b.kind} at ${sysLabel(g, sys)} is destroyed.`);
  if (b.kind === "city" && by !== null) {
    const types = cityTypes(g, sys);
    provokeInfamy(g, by, types);
    if (b.p !== by && !hasAbility(P_(g, b.p), "cherished")) queueRansack(g, by, b.p);
  }
}
function hitBuilding(s, g, sys, b, by) {
  if (b.fresh) { b.fresh = false; return "damaged"; }
  destroyBuilding(s, g, sys, b, by);
  return "destroyed";
}
function queueRansack(g, by, victim) {
  if (g.council.some((c) => (c.envoys[victim] ?? 0) > 0)) g.stack.push({ kind: "ransack", p: by, victim });
}
export const sysLabel = (g, sys) => (g.map[sys].kind === "gate" ? `gate ${g.map[sys].sector}` : `${sys}`);
// A gate city counts as every city type in its sector.
export function cityTypes(g, sys) {
  const m = g.map[sys];
  if (m.kind === "planet") return [planetType(g, sys)];
  const set = new Set();
  for (const [id, x] of Object.entries(g.map)) if (x.sector === m.sector && x.kind === "planet" && g.board[id].buildings.some((b) => b.kind === "city")) set.add(planetType(g, id));
  return [...set];
}

// ---------- the Council ----------
function takeCouncilCard(s, g, p, c) {
  const card = COUNCIL[c];
  if (card.kind === "syndicate") { P_(g, p).cards.push(c); g.turn?.secured?.push(c); return; }
  resolveSignal(s, g, p, c);
}
function secureSlot(s, g, p, idx, { ransack = false } = {}) {
  const slot = g.council[idx];
  if (!slot) fail("No such Council card.");
  for (const [q, k] of Object.entries(slot.envoys)) {
    if (+q === p) returnEnvoys(g, p, k);
    else if (ransack) for (let i = 0; i < k; i++) P_(g, p).trophies.push({ owner: +q, kind: "envoy" });
    else { const C = P_(g, p).captives; C[q] = (C[q] ?? 0) + k; }
  }
  g.council.splice(idx, 1);
  log(g, `${nm(g, p)} secures ${cardName(slot.card)}.`);
  takeCouncilCard(s, g, p, slot.card);
  refillCouncil(g, idx);
}
function resolveSignal(s, g, p, c) {
  const discard = () => g.councilDiscard.push(c);
  switch (COUNCIL[c].effect) {
    case "rising-tide": g.stack.push({ kind: "rising-tide", p }); discard(); break;
    case "crowds-will": if (g.markers.some((m) => m.at === null)) g.stack.push({ kind: "crowds-will", p }); discard(); break;
    case "infamy-spreads": g.stack.push({ kind: "infamy-spreads", p }); discard(); break;
    case "freedom-anthem":
      g.councilDeck.splice(Math.floor(rand(s) * (g.councilDeck.length + 1)), 0, c);
      if (citiesYouControl(g, p).length) g.stack.push({ kind: "freedom-anthem", p });
      break;
    case "syndicate-feud": {
      const back = g.councilDiscard.filter((x) => COUNCIL[x].kind === "syndicate");
      g.councilDiscard = g.councilDiscard.filter((x) => COUNCIL[x].kind !== "syndicate");
      g.councilDeck = shuffle(s, [...g.councilDeck, ...back]);
      if (others(g, p).some((q) => P_(g, q).cards.some((x) => canStealCard(g, p, q, x)))) g.stack.push({ kind: "feud", p });
      discard();
      break;
    }
    case "rallying-cry": {
      const b = g.discard.shift();
      if (b) { P_(g, p).hand.push(b); log(g, `${nm(g, p)} takes a card from the bottom of the action discard.`); }
      discard();
      break;
    }
  }
}
function citiesYouControl(g, p) {
  return Object.keys(g.board).flatMap((sys) => g.board[sys].buildings.filter((b) => b.kind === "city" && (b.p === p || controls(g, sys, p))).map((b) => ({ sys, b })));
}

// ---------- stealing ----------
export function canStealRes(g, thief, victim, r, { raid = false, guardGone = false } = {}) {
  const V = P_(g, victim), T = P_(g, thief);
  if (V.cards.includes("s22") && !guardGone) return false;
  if (hasLegacy(V, "x21") && declared(g, "curator") && countRes(T, r) > 0) return false;
  return true;
}
export function canStealCard(g, thief, victim, c, { guardGone = false } = {}) {
  const V = P_(g, victim);
  if (c !== "s22" && V.cards.includes("s22") && !guardGone) return false;
  if (hasLegacy(V, "x22") && declared(g, "curator") && countRes(V, COUNCIL[c].suit) > 0) return false;
  return true;
}
function stealCard(s, g, thief, victim, c) {
  const V = P_(g, victim);
  V.cards = V.cards.filter((x) => x !== c);
  if (c === "s22") { buryCouncil(g, c); log(g, `${nm(g, thief)} takes ${cardName(c)} from ${nm(g, victim)}, and it goes under the Council deck.`); return; }
  P_(g, thief).cards.push(c);
  log(g, `${nm(g, thief)} steals ${cardName(c)} from ${nm(g, victim)}.`);
}
function stealRes(g, thief, victim, r) {
  if (!loseRes(P_(g, victim), r)) fail("They don't hold that resource.");
  putRes(g, thief, r);
  log(g, `${nm(g, thief)} steals ${resName(r)} from ${nm(g, victim)}.`);
}

// ---------- actions ----------
// What standard actions a pip of this turn may take.
export function pipActions(g) {
  const T = g.turn;
  if (!T || T.stage !== "act") return [];
  const list = [...SUITS[T.suit].actions];
  if (T.armed && !list.includes("battle")) list.push("battle");
  return list;
}

export function doAction(s, g, p, a) {
  const T = g.turn, P = P_(g, p);
  if (!T || T.p !== p || T.stage !== "act") fail("It isn't your turn.");
  if (g.stack.length) fail("Finish the current choice first.");
  const via = a.via || null;
  let base = a.action;
  if (via) {
    const na = NEW_ACTIONS[via] ?? fail("Unknown action.");
    if (na.card && !hasCard(P, na.card)) fail(`You need ${cardName(na.card)}.`);
    if (na.legacy && !hasLegacy(P, na.legacy)) fail(`You need ${cardName(na.legacy)}.`);
    base = na.base;
  }
  if (!ACTIONS.includes(base)) fail("Unknown action.");
  // Paying for it.
  const src = a.src ?? "pip";
  let bonusKind = null;
  if (src === "pip") {
    if (T.pips <= 0) fail("You have no action pips left.");
    if (!pipActions(g).includes(base)) fail(`Your card can't ${base}.`);
    if (T.pledge && base !== T.pledge) fail(`You promised to ${T.pledge} with this action.`);
  } else if (src === "bonus") {
    if (!T.bonus[base]) fail("You have no bonus action of that kind.");
    bonusKind = base;
  } else if (typeof src === "object" && src.res !== undefined) {
    if (!T.prelude) fail("Resources can only be spent in your prelude.");
    const r = spentType(g, p, src);
    const ok = r === "psi" ? SUITS[leadSuit(g) ?? T.suit].actions : RES_ACTION[r] ?? [];
    if (!ok.includes(base)) fail(`${resName(r)} can't pay for that.`);
  } else if (typeof src === "object" && src.trophy) {
    fail("Unknown payment.");
  } else fail("Unknown payment.");
  // Run it (throws leave the state untouched because the room works on a copy).
  runAction(s, g, p, base, via, a);
  T.acts++;
  if (src === "pip") {
    endPrelude(g);
    T.pips--;
    if (T.pledge === base) T.pledge = null;
    copyPivotBonus(g, p, base, a);
  } else if (bonusKind) {
    T.bonus[bonusKind]--;
    // Using the bonus first commits the pip to the matching action.
    if (T.pips > 0 && T.bonusFor) T.pledge = T.bonusFor;
  } else spendRes(g, p, src);
}
function spentType(g, p, src) {
  const P = P_(g, p);
  const have = src.res === "vault" ? P.vault : P.res[src.res];
  if (!have) fail("That slot is empty.");
  const as = src.as ?? have;
  if (as !== have && !P.cards.some((c) => LOYAL_AS[c] === as)) fail(`You can't spend ${resName(have)} as ${resName(as)}.`);
  if (P.infamy[as] && !P.cards.some((c) => LOYAL_AS[c] === as)) fail(`Infamy stops you spending ${resName(as)} in your prelude.`);
  return as;
}
function spendRes(g, p, src) {
  const P = P_(g, p);
  let r;
  if (src.res === "vault") { r = P.vault; P.vault = null; } else { r = P.res[src.res]; P.res[src.res] = null; }
  g.turn.returns.push(r);
  g.turn.acts++;
  trimResources(g, p);
}
// Arms in the prelude: this turn's pips may also battle.
export function arm(g, p, src) {
  const T = g.turn;
  if (!T || T.p !== p || T.stage !== "act" || !T.prelude) fail("Arms can only be spent in your prelude.");
  if (spentType(g, p, src) !== "arms") fail("That isn't Arms.");
  spendRes(g, p, src);
  T.armed = true;
  openBonus(g, p);
  log(g, `${nm(g, p)} arms up: their card may battle this turn.`);
}

// Copy / Pivot leader bonuses.
function copyPivotBonus(g, p, base, a) {
  const T = g.turn, P = P_(g, p);
  if (T.mode !== "copy" && T.mode !== "pivot") return;
  if (base === "tax") {
    if (hasAbility(P, "attuned")) gainRes(g, p, "psi", " (Attuned)");
    if (hasAbility(P, "insatiable")) gainRes(g, p, "fuel", " (Hungry)");
    if (hasAbility(P, "firebrand")) gainRes(g, p, "arms", " (Agitator)");
  }
  if (base === "battle" && hasAbility(P, "tactical") && !T.used.tactical) { T.used.tactical = true; T.bonus.move = (T.bonus.move ?? 0) + 1; }
  if (base === "secure" && hasAbility(P, "charismatic") && !T.used.charismatic) { T.used.charismatic = true; T.bonus.influence = (T.bonus.influence ?? 0) + 1; }
}
// Before the pip is spent, Tactician / Charming can be used first, committing the pip.
export function openBonus(g, p) {
  const T = g.turn, P = P_(g, p);
  if (T.mode !== "copy" && T.mode !== "pivot") return;
  if (T.pips <= 0) return;
  if (hasAbility(P, "tactical") && !T.used.tactical && pipActions(g).includes("battle")) { T.used.tactical = true; T.bonus.move = 1; T.bonusFor = "battle"; }
  if (hasAbility(P, "charismatic") && !T.used.charismatic && pipActions(g).includes("secure")) { T.used.charismatic = true; T.bonus.influence = 1; T.bonusFor = "secure"; }
}

function runAction(s, g, p, base, via, a) {
  switch (via ?? base) {
    case "tax": return actTax(s, g, p, a);
    case "build": return actBuild(s, g, p, a);
    case "repair": return actRepair(g, p, a);
    case "move": return actMove(s, g, p, a);
    case "battle": return startBattle(s, g, p, a);
    case "secure": return actSecure(s, g, p, a);
    case "influence": return actInfluence(g, p, a);
    case "smelt": case "siphon": {
      const r = via === "smelt" ? "alloy" : "fuel";
      if (!gainRes(g, p, r, ` (${cardName(NEW_ACTIONS[via].card)})`)) fail(`No ${resName(r)} left in the supply.`);
      return;
    }
    case "ransom": {
      const list = a.release ?? [];
      if (!list.length) fail("Pick captives to release.");
      const P = P_(g, p);
      for (const { owner, res } of list) {
        if (!(P.captives[owner] > 0)) fail("You don't hold that captive.");
        P.captives[owner]--; if (!P.captives[owner]) delete P.captives[owner];
        returnEnvoys(g, owner, 1);
        gainRes(g, p, res, " (Ransom)");
      }
      return;
    }
    case "sentence": {
      const P = P_(g, p);
      const n = captiveCount(P);
      if (!n) fail("You hold no captives.");
      for (const [o, k] of Object.entries(P.captives)) for (let i = 0; i < k; i++) P.trophies.push({ owner: +o, kind: "envoy" });
      P.captives = {};
      log(g, `${nm(g, p)} turns ${n} captive${n > 1 ? "s" : ""} into trophies.`);
      return;
    }
    case "detain": {
      const slot = g.council[a.slot] ?? fail("Pick a Council card.");
      const rivals = rivalEnvoysOn(slot, p);
      if (!rivals) fail("No rival envoys there.");
      if (rivals >= armsIcons(g, p)) fail("You need more Arms than the rival envoys there.");
      for (const [q, k] of Object.entries(slot.envoys)) if (+q !== p) { const C = P_(g, p).captives; C[q] = (C[q] ?? 0) + k; delete slot.envoys[q]; }
      log(g, `${nm(g, p)} detains ${rivals} envoy${rivals > 1 ? "s" : ""} on ${cardName(slot.card)}.`);
      return;
    }
    case "barter": {
      const { sys } = a, b = g.board[sys]?.buildings.find((x) => x.id === a.building);
      if (!b || b.kind !== "city" || b.p === p || !controls(g, sys, p)) fail("Pick a rival city in a system you control.");
      const r = a.as ?? cityTypes(g, sys)[0], O = P_(g, b.p), P = P_(g, p);
      if (!cityTypes(g, sys).includes(r) || !countRes(O, r)) fail("They don't hold that city's resource.");
      const give = a.give;
      if (!give || !countRes(P, give) || countRes(O, give)) fail("Give them a resource they don't hold.");
      loseRes(O, r); loseRes(P, give); putRes(g, b.p, give); putRes(g, p, r);
      log(g, `${nm(g, p)} barters ${resName(give)} for ${nm(g, b.p)}'s ${resName(r)}.`);
      return;
    }
    case "summon": {
      const T = g.turn;
      if (T.used.summon) fail("Summon works once per turn.");
      const { sys } = a, b = g.board[sys]?.buildings.find((x) => x.id === a.building);
      if (!b || b.kind !== "city" || !(b.p === p || controls(g, sys, p))) fail("Pick a city you control.");
      if (!placeShips(g, p, sys, 1, true)) fail("You have no ships left.");
      T.used.summon = true;
      log(g, `${nm(g, p)} summons a ship at ${sysLabel(g, sys)}.`);
      return;
    }
    case "volley": return actVolley(s, g, p, a);
    case "cultivate": {
      const b = g.board[a.sys]?.buildings.find((x) => x.id === a.building);
      if (!b || b.p !== p || b.kind !== "city") fail("Pick one of your cities.");
      return actTax(s, g, p, a);
    }
    case "regrow": {
      const b = g.board[a.sys]?.buildings.find((x) => x.id === a.building);
      if (!b || b.p !== p) fail("Pick one of your buildings.");
      const P = P_(g, p);
      if (b.kind === "starport") { if (!takeCity(P)) fail("No cities left."); P.starports++; b.kind = "city"; }
      else { if (P.starports <= 0) fail("No starports left."); P.starports--; returnCity(g, p); b.kind = "starport"; }
      log(g, `${nm(g, p)} regrows a building at ${sysLabel(g, a.sys)} into a ${b.kind}.`);
      return;
    }
    case "haul": {
      const { from, to } = a;
      if (!adjacent(g, from, to)) fail("Those systems aren't adjacent.");
      const port = (sys) => g.board[sys]?.buildings.some((b) => b.p === p && b.kind === "starport" && b.fresh);
      if (!port(from) && !port(to)) fail("One end needs your fresh starport.");
      let moved = 0;
      for (const [qs, [f, d]] of Object.entries(a.ships ?? {})) {
        const q = +qs, [hf, hd] = shipsOf(g, from, q);
        if (f < 0 || d < 0 || f > hf || d > hd) fail("Not that many ships there.");
        addShips(g, from, q, -f, -d); addShips(g, to, q, f, d); moved += f + d;
      }
      if (!moved) fail("Pick ships to haul.");
      log(g, `${nm(g, p)} hauls ${moved} ship${moved > 1 ? "s" : ""} to ${sysLabel(g, to)}.`);
      return;
    }
    case "sacrifice": {
      const { sys, target } = a;
      if (!freshShips(g, sys, p)) fail("You need a fresh ship there.");
      if (target === p || !allShips(g, sys, target)) fail("Pick a rival ship there.");
      addShips(g, sys, p, -1, 0); P_(g, p).ships++;
      const [f, d] = shipsOf(g, sys, target);
      if (d) addShips(g, sys, target, 0, -1); else addShips(g, sys, target, -1, 0);
      P_(g, p).trophies.push({ owner: target, kind: "ship" });
      log(g, `${nm(g, p)} sacrifices a ship to destroy one of ${nm(g, target)}'s at ${sysLabel(g, sys)}.`);
      return;
    }
    case "annex": {
      if (!declared(g, "despot")) fail("Despot must be declared.");
      const b = g.board[a.sys]?.buildings.find((x) => x.id === a.building);
      if (!b || b.p === p || !controls(g, a.sys, p)) fail("Pick a rival building in a system you control.");
      const P = P_(g, p);
      if (b.kind === "city") { if (!takeCity(P)) fail("No cities left."); returnCity(g, b.p); }
      else { if (P.starports <= 0) fail("No starports left."); P.starports--; P_(g, b.p).starports++; }
      const was = b.p; b.p = p;
      log(g, `${nm(g, p)} annexes ${nm(g, was)}'s ${b.kind} at ${sysLabel(g, a.sys)}.`);
      return;
    }
  }
  fail("Unknown action.");
}

function findBuilding(g, sys, id) {
  const b = g.board[sys]?.buildings.find((x) => x.id === id);
  if (!b) fail("No such building.");
  return b;
}

function actTax(s, g, p, a) {
  const T = g.turn, P = P_(g, p), sys = a.sys;
  sysOf(g, sys);
  const communion = hasLegacy(P, "x20") && declared(g, "seer");
  let types, rival = null, key;
  if (a.building === "slot") {
    // Stirring: tax an empty slot as if it held your city.
    if (!hasAbility(P, "inspiring") || !allShips(g, sys, p) || freeSlots(g, sys) <= 0) fail("You can't tax an empty slot there.");
    types = [planetType(g, sys)]; key = `${sys}:slot`;
  } else {
    const b = findBuilding(g, sys, a.building);
    if (b.kind !== "city") fail("Only cities can be taxed.");
    if (b.p === p) {
      if (hasAbility(P, "principled")) fail("Principled: you can't tax your own cities.");
      if (hasAbility(P, "callow") && !controls(g, sys, p)) fail("Green: you must control the system to tax your own city.");
    } else {
      const ok = controls(g, sys, p) || (hasAbility(P, "inspiring") && allShips(g, sys, p) > 0) || communion;
      if (!ok) fail("You must control the system to tax a rival city.");
      rival = b.p;
      if (communion && !controls(g, sys, p) && !(hasAbility(P, "inspiring") && allShips(g, sys, p))) rival = { noCapture: b.p };
    }
    types = cityTypes(g, sys); key = b.id;
  }
  if (T.taxed.includes(key) && !(hasLegacy(P, "x23") && declared(g, "conqueror"))) fail("That city was already taxed this turn.");
  if (!types.length) fail("That city has no type to tax.");
  const r = a.as && types.includes(a.as) ? a.as : types[0];
  T.taxed.push(key);
  if (!gainRes(g, p, r, ` taxing ${sysLabel(g, sys)}`)) log(g, `${nm(g, p)} taxes ${sysLabel(g, sys)} but the ${resName(r)} supply is empty.`);
  if (typeof rival === "number" && captureEnvoy(g, p, rival)) log(g, `${nm(g, p)} captures one of ${nm(g, rival)}'s envoys.`);
  // Reshaper: pay a resource to change this planet's type for good.
  if (a.mythic !== undefined && a.mythic !== null && hasAbility(P, "mythic") && g.map[sys].kind === "planet" && !g.planetType[sys]) {
    const r2 = P.res[a.mythic];
    if (!r2) fail("Pick a resource to reshape with.");
    P.res[a.mythic] = null; trimResources(g, p);
    g.planetType[sys] = r2;
    log(g, `${nm(g, p)} reshapes ${sys} into a ${resName(r2)} world.`);
  }
  // Driven: damage the city to tax it again.
  if (a.ruthless && hasAbility(P, "ruthless") && !T.used.ruthless && a.building !== "slot") {
    T.used.ruthless = true;
    const b = findBuilding(g, sys, a.building);
    T.taxed = T.taxed.filter((k) => k !== key);
    if (!gainRes(g, p, r, " again (Driven)")) log(g, `${nm(g, p)} drives the city again, but the supply is empty.`);
    if (typeof rival === "number") captureEnvoy(g, p, rival);
    T.taxed.push(key);
    hitBuilding(s, g, sys, b, p);
  }
}

function actBuild(s, g, p, a) {
  const T = g.turn, P = P_(g, p), sys = a.sys, m = sysOf(g, sys);
  const ctl = controller(g, sys), damaged = ctl !== null && ctl !== p;
  if (a.kind === "ship") {
    const communion = hasLegacy(P, "x20") && declared(g, "seer");
    const port = g.board[sys].buildings.find((b) => b.kind === "starport" && (b.p === p || communion) && !T.builtFrom.includes(b.id) && (a.building ? b.id === a.building : true));
    if (!port) fail("You need a starport there that hasn't built a ship this turn.");
    const fresh = hasLegacy(P, "x05") || !damaged;
    if (!placeShips(g, p, sys, 1, fresh)) fail("You have no ships left.");
    T.builtFrom.push(port.id);
    log(g, `${nm(g, p)} builds a ship at ${sysLabel(g, sys)}${fresh ? "" : " (damaged)"}.`);
    if (a.ruthless && hasAbility(P, "ruthless") && !T.used.ruthless) {
      T.used.ruthless = true;
      if (placeShips(g, p, sys, 1, fresh)) log(g, `${nm(g, p)} drives the starport for another ship.`);
      hitBuilding(s, g, sys, port, p);
    }
    return;
  }
  if (a.kind !== "city" && a.kind !== "starport") fail("Build a city, starport or ship.");
  if (!allShips(g, sys, p) && !g.board[sys].buildings.some((b) => b.p === p)) fail("You need a piece of yours there.");
  let extra = false;
  if (m.kind === "gate") {
    const leg = a.kind === "city" ? "x11" : "x08";
    if (!hasLegacy(P, leg)) fail("You can't build in a gate.");
    if (g.board[sys].buildings.some((b) => b.kind === a.kind)) fail(`This gate already has a ${a.kind}.`);
  } else if (freeSlots(g, sys) <= 0) {
    // Sky Habitats: one extra city per planet, paid for with that planet's resource.
    if (a.kind !== "city" || !hasLegacy(P, "x09") || g.board[sys].buildings.some((b) => b.extra)) fail("No free building slot there.");
    const r = planetType(g, sys);
    if (!loseRes(P, r)) fail(`Sky Habitats need 1 ${resName(r)}.`);
    extra = true;
  }
  placeBuilding(g, p, sys, a.kind, !damaged, extra);
  log(g, `${nm(g, p)} builds a ${a.kind} at ${sysLabel(g, sys)}${damaged ? " (damaged)" : ""}.`);
}

function actRepair(g, p, a) {
  const sys = a.sys;
  sysOf(g, sys);
  if (a.building) {
    const b = findBuilding(g, sys, a.building);
    if (b.p !== p || b.fresh) fail("Pick one of your damaged buildings.");
    b.fresh = true;
  } else {
    const [, d] = shipsOf(g, sys, p);
    if (!d) fail("You have no damaged ship there.");
    addShips(g, sys, p, 1, -1);
  }
  log(g, `${nm(g, p)} repairs at ${sysLabel(g, sys)}.`);
}

// Move: groups = [{ path: [sys...], fresh, damaged }]. Slipstream lets ships keep going from your starport
// until they enter a planet or a gate someone else controls. Surge Engines add one step for all-fresh groups.
export function canSlipstream(g, p, from) {
  const P = P_(g, p), m = g.map[from];
  const communion = hasLegacy(P, "x20") && declared(g, "seer");
  if (hasAbility(P, "ancient")) return m.kind === "gate";
  return g.board[from].buildings.some((b) => b.kind === "starport" && (b.p === p || communion));
}
function actMove(s, g, p, a) {
  const P = P_(g, p), from = a.from;
  sysOf(g, from);
  const groups = a.groups ?? (a.to ? [{ path: [a.to], fresh: a.fresh ?? 0, damaged: a.damaged ?? 0 }] : []);
  if (!groups.length) fail("Pick where to move.");
  const [hf, hd] = shipsOf(g, from, p);
  const tf = groups.reduce((n, x) => n + (x.fresh | 0), 0), td = groups.reduce((n, x) => n + (x.damaged | 0), 0);
  if (tf + td <= 0) fail("Move at least one ship.");
  if (tf > hf || td > hd || groups.some((x) => x.fresh < 0 || x.damaged < 0)) fail("You don't have those ships there.");
  if (hasAbility(P, "disorganized") && tf + td > 2) fail("Ragtag: move at most 2 ships at a time.");
  const sling = canSlipstream(g, p, from), surge = hasLegacy(P, "x03");
  const entered = new Set();
  for (const grp of groups) {
    const path = grp.path ?? [];
    if (!path.length) fail("Each group needs a destination.");
    let at = from, can = true, surged = false;
    for (let i = 0; i < path.length; i++) {
      const nx = path[i];
      if (!adjacent(g, at, nx)) fail("Those systems aren't adjacent.");
      if (i > 0 && !can) {
        if (surge && !surged && !(grp.damaged > 0)) surged = true;
        else fail("Those ships can't move that far.");
      }
      // Slipstream continues only through gates nobody else controls (checked before moving in).
      const ctl = controller(g, nx);
      can = sling && i === 0 ? g.map[nx].kind === "gate" && (ctl === null || ctl === p) : can && g.map[nx].kind === "gate" && (ctl === null || ctl === p) && sling;
      if (surged) can = false;
      entered.add(nx);
      at = nx;
    }
  }
  for (const grp of groups) {
    const to = grp.path[grp.path.length - 1];
    addShips(g, from, p, -(grp.fresh | 0), -(grp.damaged | 0));
    addShips(g, to, p, grp.fresh | 0, grp.damaged | 0);
    log(g, `${nm(g, p)} moves ${(grp.fresh | 0) + (grp.damaged | 0)} ship${(grp.fresh | 0) + (grp.damaged | 0) > 1 ? "s" : ""} to ${sysLabel(g, to)}.`);
  }
  // Gate Docks: rivals moving into a gate you control with a fresh starport lose an envoy to you.
  for (const sys of entered) {
    if (g.map[sys].kind !== "gate") continue;
    const ctl = controller(g, sys);
    if (ctl === null || ctl === p) continue;
    if (hasLegacy(P_(g, ctl), "x08") && g.board[sys].buildings.some((b) => b.p === ctl && b.kind === "starport" && b.fresh)) {
      if (captureEnvoy(g, ctl, p)) log(g, `${nm(g, ctl)}'s gate dock captures one of ${nm(g, p)}'s envoys.`);
    }
  }
}

function actSecure(s, g, p, a, { ransack = false } = {}) {
  const P = P_(g, p), slot = g.council[a.slot] ?? fail("Pick a Council card.");
  const mine = slot.envoys[p] ?? 0;
  if (!mine) fail("You have no envoys there.");
  if (others(g, p).some((q) => (slot.envoys[q] ?? 0) >= mine)) fail("You need more envoys there than each rival.");
  if (hasAbility(P, "paranoid") && mine === 1 && COUNCIL[slot.card].kind === "syndicate") fail("Suspicious: you need more than one envoy to secure a Syndicate card.");
  secureSlot(s, g, p, a.slot);
}
function actInfluence(g, p, a) {
  const T = g.turn, P = P_(g, p);
  const slots = a.slots ?? [a.slot];
  const twice = T && (T.mode === "copy" || T.mode === "pivot") && hasAbility(P, "influential") && (a.src ?? "pip") === "pip";
  if (slots.length > (twice ? 2 : 1)) fail("Too many envoys.");
  for (const i of slots) {
    const slot = g.council[i] ?? fail("Pick a Council card.");
    if (P.envoys <= 0) fail("You have no envoys left.");
    P.envoys--;
    slot.envoys[p] = (slot.envoys[p] ?? 0) + 1;
    log(g, `${nm(g, p)} sends an envoy to ${cardName(slot.card)}.`);
  }
}
function placeEnvoy(g, p, i) {
  const P = P_(g, p), slot = g.council[i];
  if (!slot || P.envoys <= 0) return false;
  P.envoys--; slot.envoys[p] = (slot.envoys[p] ?? 0) + 1;
  return true;
}

// ---------- battle ----------
function startBattle(s, g, p, a) {
  const sys = a.sys, def = a.defender;
  sysOf(g, sys);
  if (!allShips(g, sys, p)) fail("You need ships there to battle.");
  if (def === p || def === undefined || def === null || !seatsIn(g, sys).includes(def)) fail("Pick a rival with pieces there.");
  g.battle = { att: p, def, sys, startFresh: shipsOf(g, sys, p)[1] === 0, trophies: 0, rolled: null };
  log(g, `${nm(g, p)} attacks ${nm(g, def)} at ${sysLabel(g, sys)}.`);
  const D = P_(g, def);
  // Foresight Grid: the defender may pull in fresh ships from next door.
  if (hasLegacy(D, "x15") && g.map[sys].adj.some((x) => freshShips(g, x, def) > 0)) g.stack.push({ kind: "b-sensors", p: def });
  else battleRailgun(s, g);
}
function battleRailgun(s, g) {
  const B = g.battle, D = P_(g, B.def);
  if (hasLegacy(D, "x12") && freshShips(g, B.sys, B.def) > 0) {
    const r = hitShip(g, B.sys, B.att, false);
    if (r === "destroyed") P_(g, B.def).trophies.push({ owner: B.att, kind: "ship" });
    log(g, `${nm(g, B.def)}'s coil batteries hit an attacking ship.`);
    if (!allShips(g, B.sys, B.att)) return finishBattle(s, g);
  }
  g.stack.push({ kind: "b-dice", p: B.att });
}
export function diceLimits(g) {
  const B = g.battle, A = P_(g, B.att), D = P_(g, B.def);
  let total = allShips(g, B.sys, B.att);
  if (hasAbility(A, "committed")) total += 2;
  if (hasCard(A, "s08") && g.map[B.sys].kind === "gate") total += 2;
  const defBuildings = g.board[B.sys].buildings.some((b) => b.p === B.def);
  let raid = defBuildings || !buildingsOf(g, B.def).length ? 6 : 0;
  if (!defBuildings && hasLegacy(A, "x17")) raid = Math.max(raid, 1);
  if (hasLegacy(D, "x05") && g.board[B.sys].buildings.some((b) => b.p === B.def && b.kind === "starport" && b.fresh)) raid = 0;
  return { total, raid, wary: hasAbility(A, "wary") };
}
function rollDie(s, type) { return Math.floor(rand(s) * 6); }
function battleDice(s, g, d) {
  const B = g.battle, L = diceLimits(g);
  const as = d.assault | 0, sk = d.skirmish | 0, rd = d.raid | 0;
  if (as < 0 || sk < 0 || rd < 0 || as > 6 || sk > 6 || rd > 6) fail("At most 6 dice of each type.");
  if (as + sk + rd > L.total) fail(`You can roll at most ${L.total} dice.`);
  if (as + sk + rd === 0) fail("Roll at least one die.");
  if (rd > L.raid) fail(L.raid ? `At most ${L.raid} raid die.` : "You can't roll raid dice here.");
  if (L.wary && as > sk) fail("Cautious: no more assault dice than skirmish dice.");
  B.rolls = [];
  for (const [type, k] of [["assault", as], ["skirmish", sk], ["raid", rd]]) for (let i = 0; i < k; i++) B.rolls.push({ type, face: rollDie(s, type) });
  const budget = rerollBudget(g);
  if (budget) g.stack.push({ kind: "b-reroll", p: B.att, budget });
  else afterRolls(s, g);
}
function rerollBudget(g) {
  const B = g.battle, A = P_(g, B.att);
  const b = { skirmish: 0, assault: 0, raid: 0, any: false };
  if (hasCard(A, "s13")) b.skirmish = armsIcons(g, B.att);
  if (hasLegacy(A, "x14")) b.assault = freshShips(g, B.sys, B.att);
  if (hasAbility(A, "tricky")) b.raid = new Set(A.res.filter(Boolean)).size;
  if (hasLegacy(A, "x19") && declared(g, "seer")) b.any = true;
  return b.skirmish || b.assault || b.raid || b.any ? b : null;
}
function battleReroll(s, g, idx, budget) {
  const B = g.battle;
  const want = [...new Set(idx ?? [])];
  const used = { skirmish: 0, assault: 0, raid: 0 };
  for (const i of want) { const r = B.rolls[i] ?? fail("No such die."); used[r.type]++; }
  if (!budget.any && (used.skirmish > budget.skirmish || used.assault > budget.assault || used.raid > budget.raid)) fail("You can't reroll that many of those dice.");
  for (const i of want) B.rolls[i].face = rollDie(s, B.rolls[i].type);
  if (want.length) log(g, `${nm(g, B.att)} rerolls ${want.length} di${want.length > 1 ? "ce" : "e"}.`);
  afterRolls(s, g);
}
function faces(g) {
  const B = g.battle, t = { hit: 0, self: 0, intercept: 0, bhit: 0, key: 0 };
  for (const r of B.rolls) for (const f of DICE[r.type][r.face]) t[f]++;
  return t;
}
function afterRolls(s, g) {
  const B = g.battle;
  B.faces = faces(g);
  g.lastRoll = { att: B.att, def: B.def, sys: B.sys, rolls: B.rolls.map((r) => ({ ...r })), seq: ++g.seq };
  g.stack.push({ kind: "b-assign", p: B.att });
}
// Resolve the roll. alloc: { own: "spread"|"focus", enemy: "spread"|"focus", building: "city"|"starport" }
function battleResolve(s, g, alloc = {}) {
  const B = g.battle, A = P_(g, B.att), D = P_(g, B.def), t = B.faces;
  const ownFocus = alloc.own === "focus", enemyFocus = alloc.enemy !== "spread";
  let intercepts = t.intercept;
  if (hasLegacy(D, "x04") && B.rolls.some((r) => r.type === "assault")) intercepts++;
  if (hasLegacy(A, "x06") && B.startFresh && intercepts > 0) intercepts--;
  let ownHits = t.self;
  if (intercepts > 0) {
    if (hasAbility(D, "irregular")) {
      ownHits += armsIcons(g, B.def);
      loseRes(D, "arms");
    } else ownHits += freshShips(g, B.sys, B.def);
  }
  for (let i = 0; i < ownHits; i++) {
    const r = hitShip(g, B.sys, B.att, ownFocus);
    if (!r) break;
    if (r === "destroyed") D.trophies.push({ owner: B.att, kind: "ship" });
  }
  let shipHits = t.hit, bHits = t.bhit;
  const preferKind = alloc.building === "starport" ? "starport" : "city";
  const pickBuilding = () => {
    const list = g.board[B.sys].buildings.filter((b) => b.p === B.def);
    if (!list.length) return null;
    const score = (b) => (b.kind === preferKind ? 0 : 2) + (enemyFocus ? (b.fresh ? 1 : 0) : (b.fresh ? 0 : 1));
    return list.sort((x, y) => score(x) - score(y))[0];
  };
  const hitDefender = (shipsFirst) => {
    if (shipsFirst && allShips(g, B.sys, B.def)) {
      const r = hitShip(g, B.sys, B.def, enemyFocus);
      if (r === "destroyed") { A.trophies.push({ owner: B.def, kind: "ship" }); B.trophies++; }
      return true;
    }
    const b = pickBuilding();
    if (!b) return false;
    const r = hitBuilding(s, g, B.sys, b, B.att);
    if (r === "destroyed") B.trophies++;
    return true;
  };
  for (let i = 0; i < shipHits; i++) if (!hitDefender(true)) break;
  for (let i = 0; i < bHits; i++) if (!hitDefender(false)) break;
  log(g, `Battle at ${sysLabel(g, B.sys)}: ${t.hit} hits, ${t.bhit} building hits, ${t.key} keys; the attacker takes ${ownHits} hits.`);
  B.keys = allShips(g, B.sys, B.att) > 0 ? t.key : 0;
  B.guardGone = false;
  if (B.keys > 0 && raidOptions(g).length) g.stack.push({ kind: "b-raid", p: B.att });
  else finishBattle(s, g);
}
export function raidOptions(g) {
  const B = g.battle, D = P_(g, B.def), out = [];
  if (!B || !B.keys) return out;
  const guard = D.cards.includes("s22") && !B.guardGone;
  D.res.forEach((r, i) => {
    if (r && raidCostOfSlot(i) <= B.keys && !guard && canStealRes(g, B.att, B.def, r, { guardGone: true })) out.push({ res: i, cost: raidCostOfSlot(i), what: r });
  });
  if (D.vault && 4 <= B.keys && !guard) out.push({ res: "vault", cost: 4, what: D.vault });
  for (const c of D.cards) {
    const cost = COUNCIL[c].raid;
    if (cost <= B.keys && (c === "s22" || !guard) && canStealCard(g, B.att, B.def, c, { guardGone: true })) out.push({ card: c, cost, what: c });
  }
  return out;
}
function battleRaid(s, g, choice) {
  const B = g.battle, D = P_(g, B.def);
  if (!choice) return finishBattle(s, g);
  const opt = raidOptions(g).find((o) => (choice.card ? o.card === choice.card : o.res === choice.res));
  if (!opt) fail("You can't raid that.");
  B.keys -= opt.cost;
  if (opt.card) { stealCard(s, g, B.att, B.def, opt.card); if (opt.card === "s22") B.guardGone = true; }
  else {
    let r;
    if (opt.res === "vault") { r = D.vault; D.vault = null; } else { r = D.res[opt.res]; D.res[opt.res] = null; }
    putRes(g, B.att, r);
    log(g, `${nm(g, B.att)} raids ${resName(r)} from ${nm(g, B.def)}.`);
  }
  if (B.keys > 0 && raidOptions(g).length) g.stack.push({ kind: "b-raid", p: B.att });
  else finishBattle(s, g);
}
function finishBattle(s, g) {
  const B = g.battle, A = P_(g, B.att), D = P_(g, B.def);
  if (hasLegacy(A, "x07") && shipsOf(g, B.sys, B.att)[1] > 0) addShips(g, B.sys, B.att, 1, -1);
  for (const q of [B.att, B.def]) {
    if (!hasAbility(P_(g, q), "resilient")) continue;
    const ports = Object.keys(g.board).reduce((n, sys) => n + g.board[sys].buildings.filter((b) => b.kind === "starport" && (b.p === q || controls(g, sys, q))).length, 0);
    for (let i = 0; i < ports && shipsOf(g, B.sys, q)[1] > 0; i++) addShips(g, B.sys, q, 1, -1);
  }
  if (hasAbility(D, "cherished") && B.trophies > 0 && D.envoys > 0) g.stack.push({ kind: "cherished", p: B.def });
  g.battle = null;
}

// Volley (Longshot Batteries): a ranged strike at an adjacent system. Not a battle for other effects.
function actVolley(s, g, p, a) {
  const { sys, target, defender } = a;
  const n = freshShips(g, sys, p);
  if (!n) fail("You need fresh ships to fire.");
  if (!adjacent(g, sys, target)) fail("Fire at an adjacent system.");
  if (defender === p || !seatsIn(g, target).includes(defender)) fail("Pick a rival with pieces there.");
  let hits = 0;
  const rolls = [];
  for (let i = 0; i < Math.min(6, n); i++) { const face = rollDie(s, "skirmish"); rolls.push({ type: "skirmish", face }); hits += DICE.skirmish[face].length; }
  g.lastRoll = { att: p, def: defender, sys: target, rolls, seq: ++g.seq, volley: true };
  const focus = a.enemy !== "spread";
  for (let i = 0; i < hits; i++) {
    if (allShips(g, target, defender)) {
      const r = hitShip(g, target, defender, focus);
      if (r === "destroyed") P_(g, p).trophies.push({ owner: defender, kind: "ship" });
    } else {
      const b = g.board[target].buildings.find((x) => x.p === defender);
      if (!b) break;
      hitBuilding(s, g, target, b, p);
    }
  }
  log(g, `${nm(g, p)} fires a volley at ${sysLabel(g, target)}: ${hits} hit${hits === 1 ? "" : "s"}.`);
}

// ---------- prelude card abilities ----------
export function useCard(s, g, p, a) {
  const T = g.turn, P = P_(g, p), c = a.card;
  if (!T || T.p !== p || T.stage !== "act") fail("It isn't your turn.");
  if (g.stack.length) fail("Finish the current choice first.");
  const isCouncil = P.cards.includes(c), isLegacy = P.legacies.includes(c);
  if (!isCouncil && !isLegacy) fail("You don't have that card.");
  if (!T.prelude) fail("Card abilities are used in your prelude, before your first action.");
  if (T.secured.includes(c)) fail("You can't use a card in the same prelude you secured it.");
  const discardIt = () => { if (isCouncil) discardCouncil(g, p, c); else P.legacies = P.legacies.filter((x) => x !== c); };
  const threeShips = () => {
    if (!controls(g, a.sys, p)) fail("Pick a system you control.");
    discardIt(); placeShips(g, p, a.sys, 3); log(g, `${nm(g, p)} discards ${cardName(c)} to place 3 ships at ${sysLabel(g, a.sys)}.`);
  };
  const eff = COUNCIL[c]?.effect ?? LEGACY[c]?.effect;
  switch (eff) {
    case "interest": {
      const r = INTEREST_RES[c];
      discardIt();
      let room = openSlots(P) - P.res.filter((x, i) => x && i < openSlots(P)).length, got = 0;
      while (room > 0) {
        if (gainRes(g, p, r)) { got++; room--; continue; }
        if (cartelHolder(g, r) >= 0 && supplyLeft(g, r) > 0) break;
        const victim = others(g, p).find((q) => countRes(P_(g, q), r) && canStealRes(g, p, q, r));
        if (victim === undefined) break;
        stealRes(g, p, victim, r); got++; room--;
      }
      log(g, `${nm(g, p)} cashes in ${cardName(c)} for ${got} ${resName(r)}.`);
      break;
    }
    case "cartel": {
      const r = CARTEL_RES[c], q = a.from;
      if (q === p || !P_(g, q) || !countRes(P_(g, q), r) || !canStealRes(g, p, q, r)) fail(`Pick a rival with ${resName(r)} you can steal.`);
      discardIt(); stealRes(g, p, q, r);
      break;
    }
    case "union": {
      const target = a.target;
      const faceUp = [g.round.lead?.card, ...g.round.plays.filter((x) => x.faceUp).map((x) => x.card)].filter(Boolean);
      if (!faceUp.includes(target) || cardSuit(target) !== COUNCIL[c].unionSuit) fail(`Pick a face-up ${SUITS[COUNCIL[c].unionSuit].name} card played this round.`);
      if (g.round.unions.some((u) => u.target === target)) fail("Another union already holds that card.");
      g.round.unions.push({ p, card: c, target });
      P.cards = P.cards.filter((x) => x !== c);
      log(g, `${nm(g, p)} tucks ${cardName(c)} beside ${SUITS[cardSuit(target)].name} ${cardNum(target)}.`);
      break;
    }
    case "gate-wardens": {
      discardIt();
      for (const sys of Object.keys(g.map)) if (g.map[sys].kind === "gate") placeShips(g, p, sys, 1);
      log(g, `${nm(g, p)} discards ${cardName(c)} to place a ship in every gate.`);
      break;
    }
    case "brig-jailers": case "outriders": case "marshals": threeShips(); break;
    case "loyal": if (c !== "s15") fail("That card has no prelude ability."); threeShips(); break;
    case "web-agents": {
      if (T.acts > 0) fail("Seize before anything else in your prelude.");
      if (g.initiative === p || g.round.seized !== null) fail("You can't seize the initiative now.");
      discardIt(); g.round.seized = p; log(g, `${nm(g, p)} discards ${cardName(c)} and seizes the initiative.`);
      break;
    }
    case "far-listeners": {
      const cards = a.cards ?? [];
      for (const x of cards) if (!P.hand.includes(x)) fail("You don't hold that card.");
      discardIt();
      for (const x of cards) { P.hand.splice(P.hand.indexOf(x), 1); }
      const draw = g.discard.splice(0, cards.length + 1);
      g.discard.push(...cards);
      P.hand.push(...draw);
      log(g, `${nm(g, p)} trades ${cards.length} card${cards.length === 1 ? "" : "s"} for ${draw.length} from the bottom of the action discard.`);
      break;
    }
    case "smooth-talkers": {
      const q = a.from, V = P_(g, q);
      if (q === p || !V) fail("Pick a rival.");
      if (a.take) { if (!V.cards.includes(a.take) || !canStealCard(g, p, q, a.take)) fail("You can't steal that card."); discardIt(); stealCard(s, g, p, q, a.take); }
      else { if (!countRes(V, a.res) || !canStealRes(g, p, q, a.res)) fail("You can't steal that resource."); discardIt(); stealRes(g, p, q, a.res); }
      break;
    }
    case "old-trader": discardIt(); for (const r of ["alloy", "fuel", "arms"]) gainRes(g, p, r, ` (${cardName(c)})`); break;
    case "artifact-dealer": {
      if (T.used.dealer) fail("Once per turn.");
      const r = P.res[a.slot];
      if (!r) fail("Pick a resource to trade in.");
      if (supplyLeft(g, "artifact") <= 0 && r !== "artifact") fail("No Artifacts left in the supply.");
      P.res[a.slot] = null; trimResources(g, p);
      gainRes(g, p, "artifact", ` (${cardName(c)})`);
      T.used.dealer = true;
      break;
    }
    case "seers-insight": if (!clearInfamy(g, p, "psi")) fail("You have no Psi Infamy."); discardIt(); log(g, `${nm(g, p)} clears their Psi Infamy.`); break;
    case "curators-seal": if (!clearInfamy(g, p, "artifact")) fail("You have no Artifact Infamy."); discardIt(); log(g, `${nm(g, p)} clears their Artifact Infamy.`); break;
    case "conquerors-greed": case "despots-pride":
      if (a.release !== undefined && eff === "despots-pride") return despotsPride(s, g, p, a);
      if (!clearInfamy(g, p, "arms")) fail("You have no Arms Infamy."); discardIt(); log(g, `${nm(g, p)} clears their Arms Infamy.`); break;
    case "conquerors-dread": {
      if (!declared(g, "conqueror")) fail("Conqueror must be declared.");
      const i = P.trophies.findIndex((t) => t.owner === a.trophy || a.trophy === undefined);
      if (i < 0) fail("You have no trophies.");
      if (!g.council[a.slot]) fail("Pick a Council card.");
      if (P.envoys <= 0) fail("You have no envoys left.");
      const [t] = P.trophies.splice(i, 1); returnPiece(g, t.owner, t.kind);
      placeEnvoy(g, p, a.slot);
      log(g, `${nm(g, p)} returns a trophy to send an envoy.`);
      break;
    }
    case "magnates-gambit": {
      if (!declared(g, "magnate")) fail("Magnate must be declared.");
      if (T.acts > 0) fail("Use this before anything else in your prelude.");
      if (declared(g, a.ambition) || !AMBITIONS[a.ambition]) fail("Pick an undeclared ambition.");
      if (!g.markers.some((m) => m.at === null)) fail("No ambition markers left.");
      discardAllRes(P, ["alloy", "fuel"]);
      declareAmbition(s, g, p, a.ambition, { zero: false });
      break;
    }
    case "magnates-bargain": {
      if (a.clear) {
        if (!P.infamy.alloy && !P.infamy.fuel) fail("You have no Alloy or Fuel Infamy.");
        clearInfamy(g, p, "alloy"); clearInfamy(g, p, "fuel"); discardIt(); log(g, `${nm(g, p)} clears their Alloy and Fuel Infamy.`); break;
      }
      if (!declared(g, "magnate")) fail("Magnate must be declared.");
      const r = P.res[a.slot];
      if (r !== "alloy" && r !== "fuel") fail("Pick an Alloy or Fuel to trade.");
      if (!RESOURCES.includes(a.res)) fail("Pick a resource to gain.");
      P.res[a.slot] = null; trimResources(g, p);
      g.turn.returns.push(r);
      gainRes(g, p, a.res, ` (${cardName(c)})`);
      break;
    }
    default: fail("That card has no prelude ability.");
  }
  T.acts++;
}
function despotsPride(s, g, p, a) {
  const P = P_(g, p);
  if (!declared(g, "despot")) fail("Despot must be declared.");
  const o = a.release;
  if (!(P.captives[o] > 0)) fail("You don't hold that captive.");
  const slot = g.council[a.slot] ?? fail("Pick a Council card.");
  const mine = slot.envoys[p] ?? 0;
  if (!mine || others(g, p).some((q) => (slot.envoys[q] ?? 0) >= mine)) fail("You need more envoys there than each rival.");
  P.captives[o]--; if (!P.captives[o]) delete P.captives[o];
  returnEnvoys(g, o, 1);
  secureSlot(s, g, p, a.slot);
  g.turn.acts++;
}

// ---------- decisions on the stack ----------
export function decide(s, g, p, a) {
  const d = g.stack[g.stack.length - 1];
  if (!d || d.p !== p) fail("Nothing for you to choose right now.");
  const pop = () => g.stack.pop();
  switch (d.kind) {
    case "overflow": {
      const P = P_(g, p), open = openSlots(P);
      // keep: the resource types to hold, in slot order.
      const pool = [...P.res.filter(Boolean), ...P.over];
      const keep = a.keep ?? pool.slice(0, open);
      if (keep.length > open) fail(`You can hold ${open} resources.`);
      const left = [...pool];
      for (const r of keep) { const i = left.indexOf(r); if (i < 0) fail("You don't have that to keep."); left.splice(i, 1); }
      P.res = [...keep, ...Array(6 - keep.length).fill(null)];
      P.over = [];
      if (left.length) log(g, `${nm(g, p)} discards ${left.map(resName).join(", ")} for lack of room.`);
      pop();
      return;
    }
    case "mulligan": {
      pop();
      if (a.redraw) {
        const P = P_(g, p);
        g.discard.push(...P.hand);
        P.hand = g.deck.splice(0, 6);
        log(g, `${nm(g, p)} redraws their hand.`);
      }
      return finishDeal(s, g);
    }
    case "learned": {
      const keep = a.keep ?? [];
      if (keep.length !== Math.min(2, d.offer.length) || keep.some((x) => !d.offer.includes(x)) || new Set(keep).size !== keep.length) fail("Keep exactly 2 Legacies.");
      P_(g, p).legacies.push(...keep);
      log(g, `${nm(g, p)} keeps ${keep.map(cardName).join(" and ")}.`);
      pop();
      return;
    }
    case "generous": {
      const P = P_(g, p);
      const c = a.card ?? P.cards.find((x) => COUNCIL[x].kind === "syndicate");
      if (!P.cards.includes(c) || COUNCIL[c].kind !== "syndicate") fail("Give one of your Syndicate cards.");
      P.cards = P.cards.filter((x) => x !== c);
      P_(g, d.to).cards.push(c);
      log(g, `${nm(g, p)} gives ${cardName(c)} to ${nm(g, d.to)}.`);
      pop();
      return;
    }
    case "gain-any": {
      if (!RESOURCES.includes(a.res)) fail("Pick a resource.");
      pop();
      gainRes(g, p, a.res, ` (${d.why})`);
      return;
    }
    case "bold": {
      const slots = [...new Set(a.slots ?? [])];
      pop();
      for (const i of slots) if (placeEnvoy(g, p, i)) log(g, `${nm(g, p)} sends an envoy to ${cardName(g.council[i].card)}.`);
      return;
    }
    case "far-listen": {
      if (a.target === undefined || a.target === null) { pop(); return; }
      if (d.target === undefined) {
        if (a.target === p || !P_(g, a.target)) fail("Pick a rival.");
        d.target = a.target;
        log(g, `${nm(g, p)} looks at ${nm(g, a.target)}'s hand.`);
        return;
      }
      pop();
      if (a.give && a.take) {
        const P = P_(g, p), Q = P_(g, d.target);
        if (!P.hand.includes(a.give) || !Q.hand.includes(a.take)) fail("Pick one card from each hand.");
        P.hand.splice(P.hand.indexOf(a.give), 1); Q.hand.splice(Q.hand.indexOf(a.take), 1);
        P.hand.push(a.take); Q.hand.push(a.give);
        log(g, `${nm(g, p)} swaps a card with ${nm(g, d.target)}.`);
      }
      return;
    }
    case "rescue": {
      const sys = a.sys;
      if (!g.map[sys] || g.map[sys].kind !== "gate") fail("Pick a gate.");
      pop();
      placeShips(g, p, sys, 3);
      log(g, `${nm(g, p)} returns with 3 ships at ${sysLabel(g, sys)}.`);
      if (g.turn?.stage === "rescue") advance(s, g);
      return;
    }
    case "ransack": {
      if (a.slot === null || a.slot === undefined) {
        if (g.council.some((c) => (c.envoys[d.victim] ?? 0) > 0)) fail("Pick a card with their envoys.");
        pop(); return;
      }
      const slot = g.council[a.slot];
      if (!slot || !(slot.envoys[d.victim] > 0)) fail("Pick a card with their envoys.");
      pop();
      log(g, `${nm(g, p)} plunders the Council.`);
      secureSlot(s, g, p, a.slot, { ransack: true });
      return;
    }
    case "cherished": {
      pop();
      if (a.slot !== null && a.slot !== undefined && placeEnvoy(g, p, a.slot)) log(g, `${nm(g, p)} sends an envoy to ${cardName(g.council[a.slot].card)}.`);
      return;
    }
    case "b-sensors": {
      pop();
      const B = g.battle;
      for (const { from, n } of a.moves ?? []) {
        if (!adjacent(g, from, B.sys) || n < 0 || freshShips(g, from, p) < n) fail("You can't move those ships.");
        addShips(g, from, p, -n, 0); addShips(g, B.sys, p, n, 0);
        if (n) log(g, `${nm(g, p)} rushes ${n} ship${n > 1 ? "s" : ""} into the battle.`);
      }
      return battleRailgun(s, g);
    }
    case "b-dice": { battleDice(s, g, a); g.stack.splice(g.stack.indexOf(d), 1); return; }
    case "b-reroll": { pop(); return battleReroll(s, g, a.dice, d.budget); }
    case "b-assign": { pop(); return battleResolve(s, g, a); }
    case "b-raid": { pop(); return battleRaid(s, g, a.take ?? null); }
    case "rising-tide": {
      const sec = +a.sector;
      if (!Object.values(g.map).some((m) => m.sector === sec)) fail("Pick a sector in play.");
      pop();
      for (const [id, m] of Object.entries(g.map)) if (m.sector === sec) placeShips(g, p, id, 1);
      log(g, `${nm(g, p)} places a ship in every system of sector ${sec}.`);
      return;
    }
    case "crowds-will": {
      pop();
      if (a.ambition) {
        if (!AMBITIONS[a.ambition]) fail("Pick an ambition.");
        declareAmbition(s, g, p, a.ambition, { zero: false });
      }
      return;
    }
    case "infamy-spreads": {
      pop();
      if (a.res) {
        if (!RESOURCES.includes(a.res)) fail("Pick a resource.");
        for (let k = 0; k < g.n; k++) provokeInfamy(g, (g.initiative + k) % g.n, [a.res]);
      }
      return;
    }
    case "freedom-anthem": {
      if (a.building === undefined || a.building === null) { pop(); return; }
      const hit = citiesYouControl(g, p).find((x) => x.b.id === a.building);
      if (!hit) fail("Pick a city you control.");
      pop();
      g.board[hit.sys].buildings = g.board[hit.sys].buildings.filter((b) => b.id !== hit.b.id);
      returnCity(g, hit.b.p);
      log(g, `${nm(g, p)} sends ${nm(g, hit.b.p)}'s city at ${sysLabel(g, hit.sys)} home.`);
      if (a.seize && g.round && g.initiative !== p && g.round.seized === null) { g.round.seized = p; log(g, `${nm(g, p)} seizes the initiative.`); }
      return;
    }
    case "feud": {
      if (!a.take) { pop(); return; }
      const q = a.from;
      if (q === p || !P_(g, q)?.cards.includes(a.take) || !canStealCard(g, p, q, a.take)) fail("You can't steal that card.");
      pop();
      stealCard(s, g, p, q, a.take);
      return;
    }
  }
  fail("Unknown choice.");
}

// ---------- who acts ----------
export function actor(g) {
  if (g.phase === "draft") return draftPicker(g);
  if (g.phase === "over") return null;
  if (g.stack.length) return g.stack[g.stack.length - 1].p;
  return g.turn?.p ?? null;
}

export function passTurn(s, g, p) {
  const T = g.turn;
  if (!T || T.p !== p || T.stage !== "play" || !T.lead) fail("Only the initiative holder can pass, before playing a card.");
  if (g.stack.length) fail("Finish the current choice first.");
  passInitiative(s, g);
}

export const armAction = arm;

// Castle Combo: authoritative rules engine. Pure functions over a plain JSON state.
//
// State: { code, host, phase: "lobby" | "play" | "over", players, turn, keyUsed, turnCount, messenger,
//          decks, display, discards, closed (each keyed by "castle" | "village"), results, winners, seq, events }
// Player: { id, name, color, gold, keys, tableau: [{ id, faceDown, r, c }] }
// A turn is { s.turn, s.keyUsed }: at most one key, then exactly one buy. The game ends when every
// player holds CARDS_EACH cards.

import { CARD, CARDS, SHIELDS } from "./cards.js";

export const MAX_PLAYERS = 5, MIN_PLAYERS = 2, CARDS_EACH = 9, DISPLAY = 3, GRID = 3;
const START_GOLD = 15, START_KEYS = 2, FACEDOWN_GOLD = 6, FACEDOWN_KEYS = 2, MAX_EVENTS = 150;
const SEATS = ["#e2634a", "#2f8f8a", "#d79a2b", "#7a5fc0", "#4a7fc9"];
const LOCS = ["castle", "village"];
const other = (loc) => (loc === "castle" ? "village" : "castle");
const fail = (m) => { throw Error(m); };

export function shuffle(list, rng = Math.random) {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}

// ---------- counts and scoring ----------
// A tableau entry is { id, faceDown, r, c } (state) or { card, faceDown, r, c } (view).
const cardOf = (e) => e.card ?? CARD[e.id];
const faceUp = (es) => es.filter((e) => !e.faceDown).map(cardOf);

const COUNT = {
  shield: (c, es) => faceUp(es).reduce((a, k) => a + k.shields.filter((x) => x === c.s).length, 0),
  banner: (c, es) => faceUp(es).filter((k) => k.loc === c.loc).length,
  distinct: (_, es) => new Set(faceUp(es).flatMap((k) => k.shields)).size,
  missing: (c, es) => SHIELDS.length - COUNT.distinct(c, es),
  facedown: (_, es) => es.filter((e) => e.faceDown).length,
  moves: (_, es) => faceUp(es).filter((k) => k.move).length,
};
export const countOf = (count, entries) => COUNT[count.t](count, entries);

const isCorner = (r, c) => r !== 1 && c !== 1;
const SPOT = {
  corner: isCorner,
  center: (r, c) => r === 1 && c === 1,
  edge: (r, c) => !isCorner(r, c) && !(r === 1 && c === 1),
  top: (r) => r === 0, bottom: (r) => r === 2, left: (_, c) => c === 0, right: (_, c) => c === 2, mid: (r) => r === 1,
};

// ctx: { all, stored } where all is the normalised face-up and face-down entries and stored maps purse card id to gold.
const SCORE = {
  per: (sc, e, { all }) => {
    const scope = {
      all: all,
      row: all.filter((x) => x.r === e.r),
      col: all.filter((x) => x.c === e.c),
      adj: all.filter((x) => Math.abs(x.r - e.r) + Math.abs(x.c - e.c) === 1),
    }[sc.scope];
    return sc.n * countOf(sc.per, scope);
  },
  set: (sc, e, { all }) => sc.n * Math.min(...sc.of.map((c) => countOf(c, all))),
  flat: (sc) => sc.n,
  spot: (sc, e) => (SPOT[sc.where](e.r, e.c) ? sc.n : 0),
  purse: (sc, e, { stored }) => sc.n * (stored.get(e.id) ?? 0),
};

const normalise = (tableau) => {
  const r0 = Math.min(...tableau.map((e) => e.r)), c0 = Math.min(...tableau.map((e) => e.c));
  return tableau.map((e) => ({ ...e, r: e.r - r0, c: e.c - c0 }));
};

// Live or final score of one tableau. Gold is stored on purse cards, highest value first.
export function scoreTableau(tableau, gold, keys) {
  const all = tableau.length ? normalise(tableau) : [];
  const up = all.filter((e) => !e.faceDown);
  const stored = new Map();
  let left = gold;
  for (const e of up.filter((x) => cardOf(x).score.k === "purse").sort((a, b) => cardOf(b).score.n - cardOf(a).score.n)) {
    const put = Math.min(cardOf(e).score.cap, left);
    stored.set(cardOf(e).id, put); left -= put;
  }
  const cards = up.map((e) => {
    const card = cardOf(e), row = { id: card.id, pts: SCORE[card.score.k](card.score, e, { all, stored }) };
    if (card.score.k === "purse") row.stored = stored.get(card.id);
    return row;
  });
  const storedGold = gold - left;
  return { total: cards.reduce((a, x) => a + x.pts, 0) + keys, cards, keys, purse: { stored: storedGold, wasted: left } };
}

// ---------- tableau placement ----------
const ADJ = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const at = (tableau, r, c) => tableau.find((e) => e.r === r && e.c === c);

// null when (r, c) is a legal cell for the next card, otherwise the reason.
function placementError(tableau, r, c) {
  if (!Number.isInteger(r) || !Number.isInteger(c)) return "Choose a cell for the card.";
  if (!tableau.length) return null;
  if (at(tableau, r, c)) return "That cell is already taken.";
  if (!ADJ.some(([dr, dc]) => at(tableau, r + dr, c + dc))) return "A card must touch one of your cards.";
  const rs = [...tableau.map((e) => e.r), r], cs = [...tableau.map((e) => e.c), c];
  if (Math.max(...rs) - Math.min(...rs) >= GRID || Math.max(...cs) - Math.min(...cs) >= GRID) return `Your castle must fit in a ${GRID} by ${GRID} grid.`;
  return null;
}
export function legalCells(tableau) {
  if (!tableau.length) return [{ r: 0, c: 0 }];
  const seen = new Set(), out = [];
  for (const e of tableau) for (const [dr, dc] of ADJ) {
    const r = e.r + dr, c = e.c + dc, key = r + "," + c;
    if (!seen.has(key) && !placementError(tableau, r, c)) { seen.add(key); out.push({ r, c }); }
  }
  return out;
}

// ---------- abilities ----------
// Each resolver returns grants [{ p, gold, keys }]; `nb` is the chosen neighbour's index.
const ABILITY = {
  gain: (s, pi, ab) => [{ p: pi, gold: ab.gold, keys: ab.keys }],
  all: (s, pi, ab) => s.players.map((_, p) => ({ p, gold: ab.gold, keys: ab.keys })),
  opp: (s, pi, ab) => s.players.flatMap((_, p) => (p === pi ? [] : [{ p, gold: ab.gold, keys: ab.keys }])),
  per: (s, pi, ab, nb) => {
    const sources = ab.from === "you" ? [pi] : ab.from === "neighbor" ? [nb] : s.players.flatMap((_, p) => (p === pi ? [] : [p]));
    const amount = ab.n * sources.reduce((a, p) => a + countOf(ab.per, s.players[p].tableau), 0);
    return [{ p: pi, [ab.res]: amount }];
  },
  discount: () => [],
};

export function discounts(player) {
  const d = { castle: 0, village: 0 };
  for (const e of player.tableau) {
    const ab = e.faceDown ? null : CARD[e.id].ability;
    if (ab?.k === "discount") for (const loc of LOCS) if (ab.loc === loc || ab.loc === "both") d[loc]++;
  }
  return d;
}
export const price = (player, card) => Math.max(0, card.cost - discounts(player)[card.loc]);

// ---------- room ----------
const newPlayer = (id, name, k) => ({ id, name, color: SEATS[k], gold: 0, keys: 0, tableau: [] });
const emptyBoard = () => ({ castle: [], village: [] });

export function createRoom(code, name, id) {
  return { code, host: id, phase: "lobby", players: [newPlayer(id, name, 0)], turn: 0, keyUsed: false, turnCount: 0, messenger: "village",
    decks: emptyBoard(), display: emptyBoard(), discards: emptyBoard(), closed: { castle: false, village: false },
    results: null, winners: null, seq: 0, events: [] };
}
export function join(s, name, id) {
  if (s.phase !== "lobby") fail("This game has already started.");
  if (s.players.length >= MAX_PLAYERS) fail(`This table is full (${MAX_PLAYERS} players).`);
  if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) fail("That name is taken at this table.");
  s.players.push(newPlayer(id, name, s.players.length));
}
function emit(s, e) { s.events.push({ seq: ++s.seq, ...e }); if (s.events.length > MAX_EVENTS) s.events.splice(0, s.events.length - MAX_EVENTS); }

// ---------- decks and displays ----------
function closeLocation(s, loc) {
  s.closed[loc] = true;
  s.display[loc] = []; s.decks[loc] = []; s.discards[loc] = [];
  emit(s, { t: "close", loc });
  if (s.messenger === loc && !s.closed[other(loc)]) { s.messenger = other(loc); emit(s, { t: "messenger", to: s.messenger }); }
}
// Top the display up to three, reshuffling the discard pile into the deck when it runs dry.
function refill(s, loc, rng) {
  if (s.closed[loc]) return;
  const added = [];
  while (s.display[loc].length < DISPLAY) {
    if (!s.decks[loc].length && s.discards[loc].length) { s.decks[loc] = shuffle(s.discards[loc], rng); s.discards[loc] = []; }
    if (!s.decks[loc].length) return closeLocation(s, loc);
    const id = s.decks[loc].pop();
    s.display[loc].push(id); added.push(id);
  }
  if (added.length) emit(s, { t: "refill", loc, cards: added });
}

function startGame(s, rng) {
  if (s.players.length < MIN_PLAYERS) fail(`Castle Combo needs at least ${MIN_PLAYERS} players.`);
  for (const loc of LOCS) {
    s.decks[loc] = shuffle(CARDS.filter((c) => c.loc === loc).map((c) => c.id), rng);
    s.display[loc] = []; s.discards[loc] = []; s.closed[loc] = false;
  }
  for (const p of s.players) Object.assign(p, { gold: START_GOLD, keys: START_KEYS, tableau: [] });
  Object.assign(s, { phase: "play", messenger: "village", keyUsed: false, turnCount: 0, results: null, winners: null,
    turn: Math.floor(rng() * s.players.length) });
  emit(s, { t: "start", first: s.turn });
  for (const loc of LOCS) refill(s, loc, rng);
}

// ---------- actions ----------
function grant(s, p, gold, keys, reason) {
  gold = gold ?? 0; keys = keys ?? 0;
  if (!gold && !keys) return;
  s.players[p].gold += gold; s.players[p].keys += keys;
  emit(s, { t: "gain", player: p, gold, keys, reason });
}
function setMessenger(s, to) {
  if (s.closed[to] || s.messenger === to) return;
  s.messenger = to; emit(s, { t: "messenger", to });
}

function useKey(s, pi, a, rng) {
  const p = s.players[pi];
  if (s.keyUsed) fail("You have already used a key this turn.");
  if (p.keys < 1) fail("You have no keys.");
  if (a.mode === "move") {
    if (s.closed[other(s.messenger)]) fail(`The ${other(s.messenger)} is closed, so the messenger cannot go there.`);
  } else if (a.mode !== "refresh") fail("Choose to move the messenger or to refresh the cards.");
  p.keys--; s.keyUsed = true;
  emit(s, { t: "key", player: pi, mode: a.mode });
  if (a.mode === "move") return setMessenger(s, other(s.messenger));
  const loc = s.messenger;
  s.discards[loc].push(...s.display[loc]); s.display[loc] = [];
  refill(s, loc, rng);
}

function neighbourFor(s, pi, card, a) {
  const needs = card.ability.k === "per" && card.ability.from === "neighbor";
  if (!needs) return null;
  const n = s.players.length, options = [...new Set([(pi + 1) % n, (pi + n - 1) % n])];
  if (a.neighbor == null && options.length === 1) return options[0];
  if (a.neighbor == null) fail("Choose which neighbour to count.");
  if (!options.includes(a.neighbor)) fail("You can only count the player on your left or right.");
  return a.neighbor;
}

function buy(s, pi, a, rng) {
  const p = s.players[pi], loc = s.messenger;
  if (!Number.isInteger(a.slot) || a.slot < 0 || a.slot >= s.display[loc].length) fail("Choose one of the cards at the messenger.");
  const card = CARD[s.display[loc][a.slot]], faceDown = !!a.faceDown, cost = faceDown ? 0 : price(p, card);
  if (p.gold < cost) fail(`You cannot afford ${card.name} (it costs ${cost}, you have ${p.gold}).`);
  const first = !p.tableau.length, r = first ? 0 : a.r, c = first ? 0 : a.c;
  const bad = placementError(p.tableau, r, c);
  if (bad) fail(bad);
  const nb = faceDown ? null : neighbourFor(s, pi, card, a);

  s.display[loc].splice(a.slot, 1);
  p.gold -= cost;
  p.tableau.push({ id: card.id, faceDown, r, c });
  emit(s, { t: "buy", player: pi, card: card.id, faceDown, r, c, paid: cost });
  if (faceDown) grant(s, pi, FACEDOWN_GOLD, FACEDOWN_KEYS, "face-down card");
  else {
    for (const g of ABILITY[card.ability.k](s, pi, card.ability, nb)) grant(s, g.p, g.gold, g.keys, card.name);
    if (card.move) setMessenger(s, card.move);
  }
  for (const l of LOCS) refill(s, l, rng);
  endTurn(s);
}

function endTurn(s) {
  s.turnCount++; s.keyUsed = false;
  const done = s.players.every((p) => p.tableau.length >= CARDS_EACH);
  if (done || (s.closed.castle && s.closed.village)) return finish(s);
  s.turn = (s.turn + 1) % s.players.length;
}

function finish(s) {
  const results = s.players.map((p, i) => ({ player: i, name: p.name, gold: p.gold, ...scoreTableau(p.tableau, p.gold, p.keys) }));
  const best = Math.max(...results.map((r) => r.total));
  let winners = results.filter((r) => r.total === best);
  const richest = Math.max(...winners.map((r) => r.gold));
  winners = winners.filter((r) => r.gold === richest).map((r) => r.player);
  Object.assign(s, { phase: "over", results, winners });
  emit(s, { t: "end", results, winners });
}

function rematch(s) {
  for (const p of s.players) Object.assign(p, { gold: 0, keys: 0, tableau: [] });
  Object.assign(s, { phase: "lobby", turn: 0, keyUsed: false, turnCount: 0, messenger: "village", decks: emptyBoard(), display: emptyBoard(),
    discards: emptyBoard(), closed: { castle: false, village: false }, results: null, winners: null });
}

const ACTIONS = {
  start: { phase: "lobby", host: true, wrong: "Only the host can start the game.", run: (s, pi, a, rng) => startGame(s, rng) },
  rematch: { phase: "over", host: true, wrong: "Only the host can set up a new game.", run: (s) => rematch(s) },
  key: { phase: "play", turn: true, run: useKey },
  buy: { phase: "play", turn: true, run: buy },
};

export function waitingOn(s) {
  return s.phase === "play" ? s.players[s.turn].id : null;
}

export function act(s, id, a, rng = Math.random) {
  const pi = s.players.findIndex((p) => p.id === id);
  if (pi < 0) fail("You are not seated at this table.");
  const spec = ACTIONS[a?.type] ?? fail("Unknown action.");
  if (s.phase !== spec.phase) fail(s.phase === "lobby" ? "The game has not started." : s.phase === "over" ? "The game is over." : "The game is already under way.");
  if (spec.host && s.host !== id) fail(spec.wrong);
  if (spec.turn && s.turn !== pi) fail(`It is ${s.players[s.turn].name}'s turn.`);
  spec.run(s, pi, a, rng);
}

// ---------- view ----------
export function view(s, id, online = []) {
  const you = s.players.findIndex((p) => p.id === id), me = s.players[you];
  const myTurn = s.phase === "play" && s.turn === you;
  // Face-down cards stay identified: everyone saw the card in the display before it was taken.
  const resolve = (p) => p.tableau.map((e) => ({ card: CARD[e.id], faceDown: e.faceDown, r: e.r, c: e.c }));
  return {
    code: s.code, phase: s.phase, you, isHost: s.host === id, turn: s.turn, keyUsed: s.keyUsed, turnCount: s.turnCount,
    messenger: s.messenger, closed: s.closed, seq: s.seq, events: s.events, winners: s.winners, results: s.results,
    display: { castle: s.display.castle.map((i) => CARD[i]), village: s.display.village.map((i) => CARD[i]) },
    prices: me ? Object.fromEntries(LOCS.map((l) => [l, s.display[l].map((i) => price(me, CARD[i]))])) : null,
    decks: { castle: s.decks.castle.length, village: s.decks.village.length },
    discards: Object.fromEntries(LOCS.map((l) => [l, { n: s.discards[l].length, top: CARD[s.discards[l].at(-1)] ?? null }])),
    legal: myTurn ? legalCells(me.tableau) : [],
    players: s.players.map((p) => ({
      name: p.name, color: p.color, gold: p.gold, keys: p.keys, tableau: resolve(p), discounts: discounts(p),
      score: s.phase === "lobby" ? null : scoreTableau(p.tableau, p.gold, p.keys),
      online: online.includes(p.id), host: p.id === s.host,
    })),
  };
}

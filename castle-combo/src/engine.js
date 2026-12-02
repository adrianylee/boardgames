// Castle Combo: authoritative rules engine. Pure functions over a plain JSON state.
//
// State: { code, host, phase: "lobby" | "play" | "over", players, turn, keyUsed, turnCount, messenger,
//          decks, display, discards, closed (each keyed by "castle" | "village"), results, winners, seq, events }
// Player: { id, name, color, gold, keys, tableau: [{ id, faceDown, r, c, gold }], bot?: "normal" | "hard" }
//         (entry gold sits on a purse card; bots are played by ./bot.js)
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
// A tableau entry is { id, faceDown, r, c, gold } (state) or { card, faceDown, r, c, gold } (view).
const cardOf = (e) => e.card ?? CARD[e.id];
const up = (es) => es.filter((e) => !e.faceDown);
const cardsOf = (es) => up(es).map(cardOf);
const hasDiscount = (card) => card.ability.some((ef) => ef.k === "discount");
const isPurse = (card) => card.score.k === "purse";
const goldOn = (e) => e.gold ?? 0;

// Counts run over face-up cards, except facedown, full and empty (spaces of the 3x3 grid).
const COUNT = {
  shield: (c, es) => cardsOf(es).reduce((a, k) => a + k.shields.filter((x) => c.s.includes(x)).length, 0),
  banner: (c, es) => cardsOf(es).filter((k) => k.loc === c.loc).length,
  distinct: (_, es) => new Set(cardsOf(es).flatMap((k) => k.shields)).size,
  missing: (c, es) => SHIELDS.length - COUNT.distinct(c, es),
  triples: (_, es) => SHIELDS.reduce((a, s) => a + Math.floor(COUNT.shield({ s: [s] }, es) / 3), 0),
  facedown: (_, es) => es.filter((e) => e.faceDown).length,
  full: (_, es) => es.length,
  empty: (_, es) => GRID * GRID - es.length,
  cost: (c, es) => cardsOf(es).filter((k) => k.cost === c.n).length,
  nshields: (c, es) => cardsOf(es).filter((k) => k.shields.length === c.n).length,
  discounts: (_, es) => cardsOf(es).filter(hasDiscount).length,
  purses: (_, es) => cardsOf(es).filter(isPurse).length,
  keys: (_, __, keys) => keys,
  stored: (_, es) => up(es).reduce((a, e) => a + goldOn(e), 0),
  richPurses: (c, es) => up(es).filter((e) => isPurse(cardOf(e)) && goldOn(e) >= c.min).length,
};
export const countOf = (count, entries, keys = 0) => COUNT[count.t](count, entries, keys);

const isCorner = (r, c) => r !== 1 && c !== 1;
const SPOT = {
  corner: isCorner,
  center: (r, c) => r === 1 && c === 1,
  edge: (r, c) => !isCorner(r, c) && !(r === 1 && c === 1),
  top: (r) => r === 0, bottom: (r) => r === 2, left: (_, c) => c === 0, right: (_, c) => c === 2, mid: (r) => r === 1, midcol: (_, c) => c === 1,
};

// ctx: { all, keys } where all is the normalised face-up and face-down entries.
const SCORE = {
  per: (sc, e, { all, keys }) => {
    const scope = {
      all,
      row: all.filter((x) => x.r === e.r),
      col: all.filter((x) => x.c === e.c),
      line: all.filter((x) => x.r === e.r || x.c === e.c),
    }[sc.scope];
    return sc.n * countOf(sc.per, scope, keys);
  },
  set: (sc, e, { all, keys }) => sc.n * Math.min(...sc.of.map((c) => countOf(c, all, keys))),
  group: (sc, e, { all, keys }) => sc.n * Math.floor(countOf(sc.per, all, keys) / sc.size),
  if: (sc, e, { all, keys }) => {
    const n = countOf(sc.when, all, keys);
    return (sc.test === "none" ? n === 0 : n >= 1) ? sc.n : 0;
  },
  spot: (sc, e) => (SPOT[sc.where](e.r, e.c) ? sc.n : 0),
  purse: (sc, e) => sc.n * Math.min(goldOn(e), sc.cap),
};

const normalise = (tableau) => {
  const r0 = Math.min(...tableau.map((e) => e.r)), c0 = Math.min(...tableau.map((e) => e.c));
  return tableau.map((e) => ({ ...e, r: e.r - r0, c: e.c - c0 }));
};

// Score of one tableau as it stands: gold counts only where it sits on a purse card.
export function scoreTableau(tableau, keys) {
  const all = tableau.length ? normalise(tableau) : [];
  const cards = up(all).map((e) => {
    const card = cardOf(e), row = { id: card.id, pts: SCORE[card.score.k](card.score, e, { all, keys }) };
    if (isPurse(card)) row.stored = Math.min(goldOn(e), card.score.cap);
    return row;
  });
  return { total: cards.reduce((a, x) => a + x.pts, 0) + keys, cards, keys, stored: cards.reduce((a, x) => a + (x.stored ?? 0), 0) };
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
export function discounts(player) {
  const d = { castle: 0, village: 0 };
  for (const e of player.tableau) {
    if (e.faceDown) continue;
    for (const ef of CARD[e.id].ability) if (ef.k === "discount") for (const loc of LOCS) if (ef.loc === loc || ef.loc === "both") d[loc]++;
  }
  return d;
}
export const price = (player, card) => Math.max(0, card.cost - discounts(player)[card.loc]);

const purseEntries = (p) => p.tableau.filter((e) => !e.faceDown && isPurse(CARD[e.id]));
const room = (e) => CARD[e.id].score.cap - goldOn(e);

// ---------- room ----------
const newPlayer = (id, name, k) => ({ id, name, color: SEATS[k], gold: 0, keys: 0, tableau: [] });
export const BOT_LEVELS = ["normal", "hard"];
const BOT_NAMES = ["Sir Bot", "Lady Cog", "Brother Gear", "Dame Sprocket", "Lord Widget"];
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
function addBot(s, a, rng) {
  if (!BOT_LEVELS.includes(a.level)) fail("Choose a Normal or Hard bot.");
  if (s.players.length >= MAX_PLAYERS) fail(`This table is full (${MAX_PLAYERS} players).`);
  const taken = (n) => s.players.some((p) => p.name.toLowerCase() === n.toLowerCase());
  const name = BOT_NAMES.find((n) => !taken(n)) ?? `Bot ${s.players.length + 1}`;
  const id = "bot-" + Math.floor(rng() * 36 ** 8).toString(36) + s.seq + s.players.length;
  s.players.push({ ...newPlayer(id, name, s.players.length), bot: a.level });
}
function removeBot(s, a) {
  if (!s.players[a.seat]?.bot) fail("Pick a bot to remove.");
  s.players.splice(a.seat, 1);
  s.players.forEach((p, k) => { p.color = SEATS[k]; });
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

// Gold from the supply lands on a purse card and stays there.
function store(s, pi, entry, gold) {
  if (gold <= 0) return;
  entry.gold = goldOn(entry) + gold;
  emit(s, { t: "purse", player: pi, card: entry.id, gold });
}

// Each effect runs after the card is placed. x: { nb (chosen neighbour or null), discard (display slot), reason }.
const EFFECT = {
  gain: (s, pi, ef, x) => grant(s, pi, ef.gold, ef.keys, x.reason),
  all: (s, pi, ef, x) => s.players.forEach((_, p) => grant(s, p, ef.gold, ef.keys, x.reason)),
  opp: (s, pi, ef, x) => s.players.forEach((_, p) => { if (p !== pi) grant(s, p, ef.gold, ef.keys, x.reason); }),
  per: (s, pi, ef, x) => {
    const from = ef.from === "neighbor" ? x.nb : pi;
    const amount = ef.n * countOf(ef.per, s.players[from].tableau, s.players[from].keys);
    grant(s, pi, ef.res === "gold" ? amount : 0, ef.res === "keys" ? amount : 0, x.reason);
  },
  discount: () => {},
  purses: (s, pi, ef) => { for (const e of purseEntries(s.players[pi])) store(s, pi, e, Math.min(ef.n, room(e))); },
  fill: (s, pi, ef) => {
    const gain = (e) => CARD[e.id].score.n * room(e);
    const best = purseEntries(s.players[pi]).filter((e) => room(e) > 0).sort((a, b) => gain(b) - gain(a)).slice(0, ef.count);
    for (const e of best) store(s, pi, e, room(e));
  },
  discard: (s, pi, ef, x) => {
    if (x.discard == null) return;
    const [id] = s.display[ef.loc].splice(x.discard, 1);
    s.discards[ef.loc].push(id);
    emit(s, { t: "discard", player: pi, loc: ef.loc, card: id, gained: CARD[id].cost });
    grant(s, pi, CARD[id].cost, 0, x.reason);
  },
};

function neighbourFor(s, pi, effects, a) {
  if (!effects.some((ef) => ef.k === "per" && ef.from === "neighbor")) return null;
  const n = s.players.length, options = [...new Set([(pi + 1) % n, (pi + n - 1) % n])];
  if (a.neighbor == null && options.length === 1) return options[0];
  if (a.neighbor == null) fail("Choose which neighbour to count.");
  if (!options.includes(a.neighbor)) fail("You can only count the player on your left or right.");
  return a.neighbor;
}

// The display slot to discard from for every discard effect (null when nothing is there to discard).
function discardSlot(s, effects, a, bought) {
  const ef = effects.find((e) => e.k === "discard");
  if (!ef) return null;
  const shown = s.display[ef.loc].length - (ef.loc === bought.loc ? 1 : 0);
  if (!shown) return null;
  if (!Number.isInteger(a.discard) || a.discard < 0 || a.discard >= shown) fail(`Choose a card to discard from the ${ef.loc === "castle" ? "Castle" : "Village"}.`);
  return a.discard;
}

function buy(s, pi, a, rng) {
  const p = s.players[pi], loc = s.messenger;
  if (!Number.isInteger(a.slot) || a.slot < 0 || a.slot >= s.display[loc].length) fail("Choose one of the cards at the messenger.");
  const card = CARD[s.display[loc][a.slot]], faceDown = !!a.faceDown, cost = faceDown ? 0 : price(p, card);
  if (p.gold < cost) fail(`You cannot afford ${card.name} (it costs ${cost}, you have ${p.gold}).`);
  const first = !p.tableau.length, r = first ? 0 : a.r, c = first ? 0 : a.c;
  const bad = placementError(p.tableau, r, c);
  if (bad) fail(bad);
  if (a.alt && !faceDown && !card.alt) fail(`${card.name} has no second option.`);
  const effects = faceDown ? [] : a.alt ? card.alt : card.ability;
  const x = { nb: neighbourFor(s, pi, effects, a), discard: discardSlot(s, effects, a, card), reason: card.name };

  s.display[loc].splice(a.slot, 1);
  p.gold -= cost;
  p.tableau.push({ id: card.id, faceDown, r, c, gold: 0 });
  emit(s, { t: "buy", player: pi, card: card.id, faceDown, r, c, paid: cost, alt: !!a.alt && !faceDown });
  if (faceDown) grant(s, pi, FACEDOWN_GOLD, FACEDOWN_KEYS, "face-down card");
  else {
    for (const ef of effects) EFFECT[ef.k](s, pi, ef, x);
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

// Leftover gold goes onto purse cards, highest value first, then in the order they were placed.
function placeLeftover(s, pi) {
  const p = s.players[pi];
  for (const e of purseEntries(p).sort((a, b) => CARD[b.id].score.n - CARD[a.id].score.n)) {
    const put = Math.min(room(e), p.gold);
    p.gold -= put; store(s, pi, e, put);
  }
}

function finish(s) {
  s.players.forEach((_, i) => placeLeftover(s, i));
  const results = s.players.map((p, i) => ({ player: i, name: p.name, gold: p.gold, ...scoreTableau(p.tableau, p.keys) }));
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
  addBot: { phase: "lobby", host: true, wrong: "Only the host can add bots.", run: (s, pi, a, rng) => addBot(s, a, rng) },
  removeBot: { phase: "lobby", host: true, wrong: "Only the host can remove bots.", run: (s, pi, a) => removeBot(s, a) },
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
  const resolve = (p) => p.tableau.map((e) => ({ card: CARD[e.id], faceDown: e.faceDown, r: e.r, c: e.c, gold: goldOn(e) }));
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
      score: s.phase === "lobby" ? null : scoreTableau(p.tableau, p.keys),
      bot: p.bot ?? null, online: !!p.bot || online.includes(p.id), host: p.id === s.host,
    })),
  };
}

// Party stats: places follow the scoring tiebreak, most points and then most loose gold (see finish). Equal on both shares a place.
export function result(s) {
  if (s.phase !== "over" || !s.results) return null;
  const beats = (a, b) => a.total > b.total || (a.total === b.total && a.gold > b.gold);
  return { kind: "versus", mode: null, sides: s.results.map((r) => ({ players: [s.players[r.player].id], place: 1 + s.results.filter((o) => beats(o, r)).length })) };
}

import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, waitingOn, scoreTableau, discounts, price, legalCells } from "../src/engine.js";
import { CARDS, CARD } from "../src/cards.js";

const BY_NAME = Object.fromEntries(CARDS.map((c) => [c.name, c]));
const id = (name) => (BY_NAME[name] ?? assert.fail("no card " + name)).id;

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// A started game with player 0 to move.
function table(n = 2, seed = 1) {
  const s = createRoom("TEST", "P0", "id0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  act(s, "id0", { type: "start" }, mulberry32(seed));
  s.turn = 0;
  return s;
}
const display = (s, loc, names) => { s.display[loc] = names.map(id); for (const k of s.display[loc]) for (const l of ["castle", "village"]) s.decks[l] = s.decks[l].filter((x) => x !== k); };
const give = (s, pi, cards) => { for (const [name, r, c, faceDown = false] of cards) s.players[pi].tableau.push({ id: id(name), faceDown, r, c }); };
const buy = (s, pi, slot, r = 0, c = 0, extra = {}) => act(s, "id" + pi, { type: "buy", slot, faceDown: false, r, c, ...extra });
const down = (s, pi, slot, r = 0, c = 0) => act(s, "id" + pi, { type: "buy", slot, faceDown: true, r, c });
const SNAKE = [[0, 0], [0, 1], [0, 2], [1, 2], [1, 1], [1, 0], [2, 0], [2, 1], [2, 2]];
const err = (re) => (e) => re.test(e.message);

test("lobby: join rules and starting", () => {
  const s = createRoom("T", "A", "a");
  assert.throws(() => join(s, "a", "x"), err(/name is taken/));
  assert.throws(() => act(s, "a", { type: "start" }), err(/at least 2/));
  for (const n of ["B", "C", "D", "E"]) join(s, n, n.toLowerCase());
  assert.throws(() => join(s, "F", "f"), err(/full/));
  assert.deepEqual(s.players.map((p) => p.color).length, 5);
  assert.throws(() => act(s, "b", { type: "start" }), err(/host/));
  act(s, "a", { type: "start" });
  assert.throws(() => join(s, "G", "g"), err(/already started/));
  assert.throws(() => act(s, "zzz", { type: "key", mode: "move" }), err(/not seated/));
});

test("setup: displays, decks, resources and messenger", () => {
  const s = table(3);
  assert.equal(s.phase, "play");
  for (const loc of ["castle", "village"]) {
    assert.equal(s.display[loc].length, 3);
    assert.equal(s.decks[loc].length, 36);
    assert.ok([...s.display[loc], ...s.decks[loc]].every((i) => CARD[i].loc === loc));
  }
  assert.equal(s.messenger, "village");
  assert.ok(s.players.every((p) => p.gold === 15 && p.keys === 2 && p.tableau.length === 0));
  const firsts = new Set(Array.from({ length: 30 }, (_, i) => { const t = createRoom("T", "A", "a"); join(t, "B", "b"); act(t, "a", { type: "start" }, mulberry32(i)); return t.turn; }));
  assert.deepEqual([...firsts].sort(), [0, 1]);
  assert.equal(waitingOn(s), "id0");
});

test("setup is deterministic for a given rng", () => {
  assert.deepEqual(table(4, 7).display, table(4, 7).display);
});

test("key: move the messenger, once per turn, needs a key", () => {
  const s = table();
  act(s, "id0", { type: "key", mode: "move" });
  assert.equal(s.messenger, "castle");
  assert.equal(s.players[0].keys, 1);
  assert.ok(s.keyUsed);
  assert.throws(() => act(s, "id0", { type: "key", mode: "move" }), err(/already used a key/));
  down(s, 0, 0);
  assert.equal(s.keyUsed, false);
  s.players[1].keys = 0;
  assert.throws(() => act(s, "id1", { type: "key", mode: "refresh" }), err(/no keys/));
  assert.throws(() => act(s, "id0", { type: "key", mode: "move" }), err(/turn/));
});

test("key: refresh discards the three cards and reveals three new ones", () => {
  const s = table();
  const old = [...s.display.village];
  act(s, "id0", { type: "key", mode: "refresh" });
  assert.deepEqual(s.discards.village, old);
  assert.equal(s.display.village.length, 3);
  assert.ok(s.display.village.every((i) => !old.includes(i)));
  assert.equal(s.decks.village.length, 33);
  const v = view(s, "id0");
  assert.equal(v.discards.village.n, 3);
  assert.equal(v.discards.village.top.id, old[2]);
});

test("buy: pays the cost, refills the display, passes the turn", () => {
  const s = table();
  display(s, "village", ["Sheriff Grizzle", "Farmer Turnip", "Cobbler Tack"]);
  buy(s, 0, 0);
  assert.equal(s.players[0].gold, 11);
  assert.deepEqual(s.players[0].tableau, [{ id: id("Sheriff Grizzle"), faceDown: false, r: 0, c: 0 }]);
  assert.equal(s.display.village.length, 3);
  assert.equal(s.turn, 1);
});

test("buy: discounts reduce the price to a minimum of zero, never paying out", () => {
  const s = table();
  give(s, 0, [["Candlemaker Wick", 0, 0], ["Woodcutter Timber", 0, 1]]);
  assert.deepEqual(discounts(s.players[0]), { castle: 1, village: 2 });
  display(s, "village", ["Sheriff Grizzle", "Farmer Turnip", "Cobbler Tack"]);
  buy(s, 0, 0, 0, 2);
  assert.equal(s.players[0].gold, 13);
  s.turn = 0;
  buy(s, 0, 0, 1, 0);
  assert.equal(s.players[0].gold, 13 + 2, "Farmer costs 1, discount 2: pay 0, then gain 2");
});

test("buy: a discount card does not discount its own purchase", () => {
  const s = table();
  display(s, "village", ["Candlemaker Wick", "Farmer Turnip", "Cobbler Tack"]);
  assert.equal(view(s, "id0").prices.village[0], 2);
  buy(s, 0, 0);
  assert.equal(s.players[0].gold, 13);
  assert.equal(price(s.players[0], BY_NAME["Sheriff Grizzle"]), 3);
  assert.equal(view(s, "id0").players[0].discounts.village, 1);
});

test("buy: cannot afford, invalid slot, wrong turn", () => {
  const s = table();
  display(s, "village", ["Sheriff Grizzle", "Farmer Turnip", "Cobbler Tack"]);
  s.players[0].gold = 3;
  assert.throws(() => buy(s, 0, 0), err(/cannot afford/));
  assert.throws(() => buy(s, 0, 5), err(/Choose one of the cards/));
  assert.throws(() => buy(s, 1, 0), err(/turn/));
  assert.equal(s.display.village.length, 3, "a rejected buy changes nothing");
  assert.equal(s.players[0].tableau.length, 0);
});

test("buy: only cards at the messenger's location", () => {
  const s = table();
  display(s, "castle", ["Queen Marigold", "King Barnaby", "Crown Prince Tobin"]);
  assert.equal(s.messenger, "village");
  act(s, "id0", { type: "key", mode: "move" });
  buy(s, 0, 0);
  assert.equal(s.players[0].tableau[0].id, id("Queen Marigold"));
});

test("face-down: free, +6 gold +2 keys, no ability, no messenger move", () => {
  const s = table(2);
  display(s, "village", ["Gardener Bloom", "Farmer Turnip", "Cobbler Tack"]);
  down(s, 0, 0);
  assert.equal(s.players[0].gold, 21);
  assert.equal(s.players[0].keys, 4);
  assert.equal(s.messenger, "village", "Gardener Bloom's move icon is ignored face down");
  assert.equal(s.players[0].tableau[0].faceDown, true);
  assert.equal(discounts({ tableau: [{ id: id("Candlemaker Wick"), faceDown: true, r: 0, c: 0 }] }).village, 0);
  s.players[1].gold = 0;
  down(s, 1, 0);
  assert.equal(s.players[1].gold, 6, "a broke player can still take a face-down card");
});

test("face-down cards give no ability gold, even for an all-players card", () => {
  const s = table(3);
  display(s, "village", ["Brewer Hops", "Farmer Turnip", "Cobbler Tack"]);
  down(s, 0, 0);
  assert.deepEqual(s.players.map((p) => p.gold), [21, 15, 15]);
});

test("placement: first card is stored at the origin", () => {
  const s = table();
  display(s, "village", ["Farmer Turnip", "Cobbler Tack", "Sheriff Grizzle"]);
  buy(s, 0, 0, 2, 2);
  assert.deepEqual([s.players[0].tableau[0].r, s.players[0].tableau[0].c], [0, 0]);
});

test("placement: must touch an existing card on an empty cell", () => {
  const s = table();
  give(s, 0, [["Queen Marigold", 0, 0]]);
  display(s, "village", ["Farmer Turnip", "Cobbler Tack", "Sheriff Grizzle"]);
  assert.throws(() => buy(s, 0, 0, 0, 0), err(/taken/));
  assert.throws(() => buy(s, 0, 0, 1, 1), err(/touch/));
  assert.throws(() => buy(s, 0, 0, 0, 2), err(/touch/));
  assert.throws(() => buy(s, 0, 0, 0.5, 1), err(/cell/));
  buy(s, 0, 0, -1, 0);
  assert.equal(s.players[0].tableau[1].r, -1, "relative coordinates may be negative");
});

test("placement: three in a row fit, a fourth is rejected from either end", () => {
  const s = table();
  give(s, 0, [["Queen Marigold", 0, 0], ["King Barnaby", 0, 1], ["Crown Prince Tobin", 0, 2]]);
  display(s, "village", ["Farmer Turnip", "Cobbler Tack", "Sheriff Grizzle"]);
  assert.throws(() => buy(s, 0, 0, 0, 3), err(/3 by 3/));
  assert.throws(() => buy(s, 0, 0, 0, -1), err(/3 by 3/));
  buy(s, 0, 0, 1, 1);
});

test("placement: the 3x3 bound also holds vertically and after shifting", () => {
  const t = [{ id: 1, faceDown: false, r: 5, c: 5 }, { id: 2, faceDown: false, r: 6, c: 5 }, { id: 3, faceDown: false, r: 7, c: 5 }];
  const cells = legalCells(t).map((x) => `${x.r},${x.c}`).sort();
  assert.deepEqual(cells, ["5,4", "5,6", "6,4", "6,6", "7,4", "7,6"]);
  assert.ok(!cells.includes("8,5") && !cells.includes("4,5"));
});

test("view: legal cells only on your turn", () => {
  const s = table();
  give(s, 0, [["Queen Marigold", 0, 0]]);
  assert.deepEqual(view(s, "id0").legal.map((x) => `${x.r},${x.c}`).sort(), ["-1,0", "0,-1", "0,1", "1,0"]);
  assert.deepEqual(view(s, "id1").legal, []);
});

test("ability: gain", () => {
  const s = table(3);
  s.messenger = "castle";
  display(s, "castle", ["Queen Marigold", "King Barnaby", "Crown Prince Tobin"]);
  buy(s, 0, 0);
  assert.equal(s.players[0].keys, 4);
  assert.equal(s.players[0].gold, 8);
  assert.deepEqual(s.players.slice(1).map((p) => p.keys), [2, 2]);
});

test("ability: all gives every player gold, the buyer included", () => {
  const s = table(3);
  s.messenger = "castle";
  display(s, "castle", ["King Barnaby", "Queen Marigold", "Crown Prince Tobin"]);
  buy(s, 0, 0);
  assert.deepEqual(s.players.map((p) => p.gold), [15 - 7 + 2, 17, 17]);
});

test("ability: opp gives every other player", () => {
  const s = table(3);
  s.messenger = "castle";
  display(s, "castle", ["Jester Jinglepot", "Queen Marigold", "Crown Prince Tobin"]);
  buy(s, 0, 0);
  assert.deepEqual(s.players.map((p) => p.gold), [13, 16, 16]);
  assert.equal(s.messenger, "village", "its move icon sends the messenger to the village");
});

test("ability: per counts your own tableau including the card itself", () => {
  const s = table(2);
  s.messenger = "castle";
  give(s, 0, [["Queen Marigold", 0, 0]]);
  display(s, "castle", ["Duchess Pomme", "King Barnaby", "Crown Prince Tobin"]);
  buy(s, 0, 0, 0, 1);
  assert.equal(s.players[0].gold, 15 - 5 + 3);
});

test("ability: per neighbor counts the chosen neighbour's tableau", () => {
  const mk = () => {
    const s = table(3);
    s.messenger = "castle";
    give(s, 1, [["Bishop Bramble", 0, 0]]);
    give(s, 2, [["High Priestess Ivy", 0, 0], ["Brother Barley", 0, 1]]);
    display(s, "castle", ["Pilgrim Wendell", "King Barnaby", "Crown Prince Tobin"]);
    return s;
  };
  let s = mk(); buy(s, 0, 0, 0, 0, { neighbor: 1 });
  assert.equal(s.players[0].gold, 15 - 3 + 2);
  s = mk(); buy(s, 0, 0, 0, 0, { neighbor: 2 });
  assert.equal(s.players[0].gold, 15 - 3 + 6);
});

test("ability: neighbour must be left or right, and is required beyond two players", () => {
  const s = table(4);
  s.messenger = "castle";
  display(s, "castle", ["Pilgrim Wendell", "King Barnaby", "Crown Prince Tobin"]);
  assert.throws(() => buy(s, 0, 0, 0, 0), err(/Choose which neighbour/));
  assert.throws(() => buy(s, 0, 0, 0, 0, { neighbor: 2 }), err(/left or right/));
  assert.throws(() => buy(s, 0, 0, 0, 0, { neighbor: 0 }), err(/left or right/));
  assert.equal(s.players[0].tableau.length, 0);
  buy(s, 0, 0, 0, 0, { neighbor: 3 });
  s.turn = 0; s.players[0].tableau = [];
  display(s, "castle", ["Pilgrim Wendell", "King Barnaby", "Crown Prince Tobin"]);
  buy(s, 0, 0, 0, 0, { neighbor: 1 });
});

test("ability: neighbour is implied in a two player game, and unneeded elsewhere", () => {
  const s = table(2);
  s.messenger = "castle";
  give(s, 1, [["Bishop Bramble", 0, 0]]);
  display(s, "castle", ["Pilgrim Wendell", "King Barnaby", "Crown Prince Tobin"]);
  buy(s, 0, 0);
  assert.equal(s.players[0].gold, 15 - 3 + 2);
  const t = table(4);
  display(t, "village", ["Farmer Turnip", "Cobbler Tack", "Sheriff Grizzle"]);
  buy(t, 0, 0, 0, 0, { neighbor: 2 });
});

test("ability: per opponents sums every other player's tableau", () => {
  const s = table(3);
  s.messenger = "castle";
  give(s, 0, [["Royal Guard Brick", 0, 0]]);
  give(s, 1, [["Captain Valor", 0, 0]]);
  give(s, 2, [["Archer Willa", 0, 0]]);
  display(s, "castle", ["Knight Errant Lance", "King Barnaby", "Crown Prince Tobin"]);
  buy(s, 0, 0, 0, 1);
  assert.equal(s.players[0].gold, 15 - 5 + 3);
});

test("ability: per keys", () => {
  const s = table(2);
  s.messenger = "castle";
  give(s, 0, [["Court Alchemist", 0, 0]]);
  display(s, "castle", ["Librarian Lupin", "King Barnaby", "Crown Prince Tobin"]);
  buy(s, 0, 0, 0, 1);
  assert.equal(s.players[0].keys, 2 + 2);
});

test("ability: discount is permanent and per location", () => {
  const s = table(2);
  s.messenger = "castle";
  display(s, "castle", ["Lady Fennimore", "Queen Marigold", "Crown Prince Tobin"]);
  buy(s, 0, 0);
  assert.deepEqual(discounts(s.players[0]), { castle: 1, village: 0 });
  assert.equal(view(s, "id0").prices.castle[0], 6);
  assert.equal(view(s, "id0").prices.village[0], view(s, "id0").display.village[0].cost);
});

test("messenger: a face-up move icon moves it, and a same-location icon does nothing", () => {
  const s = table(2);
  display(s, "village", ["Retired Knight Rusty", "Farmer Turnip", "Cobbler Tack"]);
  buy(s, 0, 0);
  assert.equal(s.messenger, "castle");
  assert.ok(s.events.some((e) => e.t === "messenger" && e.to === "castle"));
  s.turn = 0;
  display(s, "castle", ["Baron Bumbleby", "Queen Marigold", "Crown Prince Tobin"]);
  buy(s, 0, 0, 0, 1);
  assert.equal(s.messenger, "castle");
});

test("refill: an empty deck reshuffles that location's discard pile", () => {
  const s = table(2);
  display(s, "village", ["Sheriff Grizzle", "Farmer Turnip", "Cobbler Tack"]);
  const pile = CARDS.filter((c) => c.loc === "village" && !s.display.village.includes(c.id)).slice(0, 5).map((c) => c.id);
  s.decks.village = []; s.discards.village = [...pile];
  buy(s, 0, 0);
  assert.equal(s.display.village.length, 3);
  assert.ok(pile.includes(s.display.village[2]));
  assert.equal(s.decks.village.length, 4);
  assert.equal(s.discards.village.length, 0);
  assert.equal(s.closed.village, false);
});

test("closing: a location that cannot be refilled is removed and the messenger moves", () => {
  const s = table(2);
  s.messenger = "castle";
  display(s, "castle", ["Queen Marigold", "King Barnaby", "Crown Prince Tobin"]);
  s.decks.castle = []; s.discards.castle = [id("Baron Bumbleby")];
  buy(s, 0, 0);
  assert.equal(s.display.castle.length, 3, "the discard pile still completes it");
  s.turn = 1;
  s.decks.castle = []; s.discards.castle = [];
  s.display.castle = [id("Earl of Pudding"), id("Count Crumpet"), id("Lady Fennimore")];
  buy(s, 1, 0);
  assert.equal(s.closed.castle, true);
  assert.deepEqual([s.display.castle, s.decks.castle, s.discards.castle], [[], [], []]);
  assert.equal(s.messenger, "village");
  assert.ok(s.events.some((e) => e.t === "close" && e.loc === "castle"));
  assert.ok(view(s, "id0").closed.castle);
});

test("closing: the messenger cannot move to a closed location, but refresh still works", () => {
  const s = table(2);
  s.closed.castle = true; s.display.castle = []; s.decks.castle = []; s.discards.castle = [];
  assert.throws(() => act(s, "id0", { type: "key", mode: "move" }), err(/closed/));
  const keys = s.players[0].keys;
  act(s, "id0", { type: "key", mode: "refresh" });
  assert.equal(s.players[0].keys, keys - 1);
  display(s, "village", ["Retired Knight Rusty", "Farmer Turnip", "Cobbler Tack"]);
  buy(s, 0, 0);
  assert.equal(s.messenger, "village", "move icons no longer move it");
  assert.equal(s.players[0].gold, 15 - 3 + 3);
});

test("game ends after every player has nine cards", () => {
  const s = table(3);
  for (let round = 0; round < 9; round++) for (let p = 0; p < 3; p++) {
    assert.equal(s.phase, "play");
    assert.equal(s.turn, p);
    down(s, p, 0, ...SNAKE[round]);
  }
  assert.equal(s.phase, "over");
  assert.equal(s.turnCount, 27);
  assert.ok(s.players.every((p) => p.tableau.length === 9));
  assert.ok(s.results && s.winners.length >= 1);
  assert.equal(waitingOn(s), null);
  assert.throws(() => down(s, 0, 0), err(/over/));
  assert.ok(s.events.some((e) => e.t === "end"));
});

test("end: a player who starts later still plays exactly nine turns", () => {
  const s = table(3);
  s.turn = 2;
  let turns = 0;
  while (s.phase === "play") { const p = s.turn; down(s, p, 0, ...SNAKE[s.players[p].tableau.length]); turns++; }
  assert.equal(turns, 27);
});

test("scoring: per with every scope", () => {
  const grid = (cards) => cards.map(([name, r, c, faceDown]) => ({ id: id(name), faceDown: !!faceDown, r, c }));
  const pts = (cards, name) => scoreTableau(grid(cards), 0, 0).cards.find((x) => x.id === id(name)).pts;
  assert.equal(pts([["Queen Marigold", 0, 0]], "Queen Marigold"), 4, "all");
  assert.equal(pts([["Crown Prince Tobin", 0, 0], ["Queen Marigold", 0, 1], ["Baron Bumbleby", 1, 0]], "Crown Prince Tobin"), 9, "row counts itself and its row only");
  assert.equal(pts([["High Priestess Ivy", 0, 0], ["Brother Barley", 1, 0], ["Sister Clementine", 0, 1]], "High Priestess Ivy"), 3 * 3, "col");
  const adj = [["Marquis Muffle", 1, 1], ["Scribe Inkwell", 1, 2], ["Tutor Wimbley", 0, 1], ["Librarian Lupin", 0, 0], ["Royal Cartographer", 2, 2]];
  assert.equal(pts(adj, "Marquis Muffle"), 3 * 2, "adj: only orthogonal scholars, diagonals ignored");
  assert.equal(pts([["Abbess Honeydew", 0, 0], ["Queen Marigold", 0, 1]], "Abbess Honeydew"), 4, "adj counts every shield icon on the neighbour");
});

test("scoring: set, flat, counts and facedown", () => {
  const sc = (cards, gold = 0, keys = 0) => scoreTableau(cards.map(([n, r, c, f]) => ({ id: id(n), faceDown: !!f, r, c })), gold, keys);
  const of = (r, name) => r.cards.find((x) => x.id === id(name)).pts;
  assert.equal(of(sc([["King Barnaby", 0, 0], ["Cobbler Tack", 0, 1], ["Farmer Turnip", 0, 2]]), "King Barnaby"), 4 * 1);
  assert.equal(of(sc([["King Barnaby", 0, 0]]), "King Barnaby"), 0, "set needs both");
  assert.equal(of(sc([["Pilgrim Wendell", 0, 0]]), "Pilgrim Wendell"), 3);
  assert.equal(of(sc([["Jester Jinglepot", 0, 0]]), "Jester Jinglepot"), 4 * 5, "missing = 6 - distinct");
  assert.equal(of(sc([["Duchess Pomme", 0, 0], ["Queen Marigold", 0, 1], ["Captain Valor", 0, 2]]), "Duchess Pomme"), 2 * 2, "distinct: noble and military");
  assert.equal(of(sc([["Choir Boy Pip", 0, 0], ["Farmer Turnip", 0, 1, true], ["Cobbler Tack", 1, 0, true]]), "Choir Boy Pip"), 4);
  assert.equal(of(sc([["Town Crier Holler", 0, 0], ["Jester Jinglepot", 0, 1], ["Farmer Turnip", 0, 2]]), "Town Crier Holler"), 2, "moves");
  assert.equal(of(sc([["Lady Fennimore", 0, 0], ["Queen Marigold", 0, 1], ["Farmer Turnip", 0, 2]]), "Lady Fennimore"), 2, "banner castle");
  const withDown = sc([["Queen Marigold", 0, 0], ["Queen Marigold", 0, 1, true]]);
  assert.equal(withDown.cards.length, 1, "face-down cards score nothing and count no shields");
  assert.equal(withDown.total, 4);
  assert.equal(sc([["Farmer Turnip", 0, 0]], 40, 3).total, 1 + 3, "each key is one point; loose gold is worth nothing");
});

test("scoring: spot positions on a full grid", () => {
  const layout = [
    ["Brother Barley", 0, 0, 4], ["Royal Cartographer", 0, 1, 3], ["Wandering Nun Maud", 0, 2, 3],
    ["Knight Errant Lance", 1, 0, 5], ["Count Crumpet", 1, 1, 6], ["Map Seller Fen", 1, 2, 3],
    ["Gardener Bloom", 2, 0, 3], ["Goose Girl Gertie", 2, 1, 0], ["Pikeman Pike", 2, 2, 2],
  ];
  const r = scoreTableau(layout.map(([n, rr, c]) => ({ id: id(n), faceDown: false, r: rr, c })), 0, 0);
  for (const [n, , , want] of layout) assert.equal(r.cards.find((x) => x.id === id(n)).pts, want, n);
  const shifted = scoreTableau(layout.map(([n, rr, c]) => ({ id: id(n), faceDown: false, r: rr - 7, c: c + 4 })), 0, 0);
  assert.equal(shifted.total, r.total, "coordinates are normalised");
});

test("scoring: purse stores leftover gold, highest value first", () => {
  const cards = [["Baron Bumbleby", 0, 0], ["Earl of Pudding", 0, 1], ["Court Alchemist", 0, 2]].map(([n, r, c]) => ({ id: id(n), faceDown: false, r, c }));
  const full = scoreTableau(cards, 10, 2);
  const stored = (r, n) => r.cards.find((x) => x.id === id(n)).stored;
  assert.deepEqual([stored(full, "Earl of Pudding"), stored(full, "Court Alchemist"), stored(full, "Baron Bumbleby")], [3, 4, 3]);
  assert.equal(full.total, 6 + 8 + 3 + 2, "17 from stored gold plus 2 keys");
  assert.deepEqual(full.purse, { stored: 10, wasted: 0 });
  const lots = scoreTableau(cards, 30, 0);
  assert.deepEqual(lots.purse, { stored: 13, wasted: 17 });
  assert.equal(lots.total, 6 + 8 + 6);
  const few = scoreTableau(cards, 2, 0);
  assert.equal(few.total, 4);
  assert.equal(scoreTableau([], 5, 1).total, 1);
});

function finalTurn(golds, keys) {
  const s = table(golds.length);
  s.players.forEach((p, i) => {
    p.gold = golds[i]; p.keys = keys[i];
    SNAKE.slice(0, 8).forEach(([r, c], k) => p.tableau.push({ id: CARDS[i * 8 + k].id, faceDown: true, r, c }));
  });
  for (let p = 0; p < golds.length; p++) down(s, p, 0, 2, 2);
  return s;
}

test("tiebreak: equal points go to the player holding the most gold", () => {
  const s = finalTurn([10, 20], [3, 3]);
  assert.equal(s.phase, "over");
  assert.deepEqual(s.results.map((r) => r.total), [5, 5]);
  assert.deepEqual(s.winners, [1]);
});

test("tiebreak: still tied shares the win; more points beat more gold", () => {
  assert.deepEqual(finalTurn([10, 10, 3], [3, 3, 3]).winners, [0, 1]);
  assert.deepEqual(finalTurn([1, 50], [4, 3]).winners, [0]);
});

test("rematch: host returns everyone to the lobby and can start again", () => {
  const s = finalTurn([1, 2], [3, 3]);
  assert.throws(() => act(s, "id1", { type: "rematch" }), err(/host/));
  act(s, "id0", { type: "rematch" });
  assert.equal(s.phase, "lobby");
  assert.equal(s.players.length, 2);
  assert.ok(s.players.every((p) => p.tableau.length === 0));
  assert.throws(() => act(s, "id0", { type: "rematch" }), err(/game has not started|already|over/i));
  act(s, "id0", { type: "start" });
  assert.equal(s.phase, "play");
  assert.equal(s.display.village.length, 3);
});

test("view: hides deck order, shows displays, tableaux and scores", () => {
  const s = table(3);
  give(s, 1, [["Queen Marigold", 0, 0], ["Farmer Turnip", 0, 1, true]]);
  const v = view(s, "id2", ["id0"]);
  assert.equal(v.you, 2);
  assert.deepEqual(v.decks, { castle: 36, village: 36 });
  assert.ok(!JSON.stringify(v).includes(`"decks":{"castle":[`));
  assert.equal(v.display.village.length, 3);
  assert.equal(v.display.village[0].name, CARD[s.display.village[0]].name);
  assert.equal(v.players[1].tableau[0].card.name, "Queen Marigold");
  assert.equal(v.players[1].tableau[1].faceDown, true);
  assert.equal(v.players[1].score.total, 4 + 2, "four from the queen, two from keys");
  assert.equal(v.players[0].online, true);
  assert.equal(v.players[2].online, false);
  assert.equal(v.isHost, false);
  assert.equal(view(s, "id0").isHost, true);
  assert.equal(v.results, null);
  assert.equal(v.messenger, "village");
});

test("view: final results carry a per-player breakdown", () => {
  const s = finalTurn([10, 20], [3, 3]);
  const v = view(s, "id0");
  assert.equal(v.phase, "over");
  assert.deepEqual(v.winners, [1]);
  assert.equal(v.results[1].gold, 26);
  assert.ok(Array.isArray(v.results[0].cards));
});

test("events: buy, gain and refill are logged with increasing sequence numbers", () => {
  const s = table(2);
  s.messenger = "castle";
  display(s, "castle", ["Queen Marigold", "King Barnaby", "Crown Prince Tobin"]);
  buy(s, 0, 0);
  const types = s.events.map((e) => e.t);
  assert.ok(["start", "buy", "gain", "refill"].every((t) => types.includes(t)));
  assert.deepEqual(s.events.map((e) => e.seq), s.events.map((_, i) => i + 1));
  const b = s.events.find((e) => e.t === "buy");
  assert.deepEqual([b.player, b.card, b.faceDown, b.r, b.c, b.paid], [0, id("Queen Marigold"), false, 0, 0, 7]);
  assert.deepEqual(s.events.find((e) => e.t === "gain"), { seq: s.events.find((e) => e.t === "gain").seq, t: "gain", player: 0, gold: 0, keys: 2, reason: "Queen Marigold" });
});

function simulate(n, seed) {
  const rng = mulberry32(seed), pick = (xs) => xs[Math.floor(rng() * xs.length)];
  const s = createRoom("SIM", "P0", "id0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  act(s, "id0", { type: "start" }, rng);
  while (s.phase === "play") {
    const who = waitingOn(s), pi = s.players.findIndex((p) => p.id === who), p = s.players[pi];
    if (p.keys > 0 && rng() < 0.4) {
      const mode = !s.closed[s.messenger === "castle" ? "village" : "castle"] && rng() < 0.5 ? "move" : "refresh";
      act(s, who, { type: "key", mode }, rng);
    }
    const v = view(s, who), shown = v.display[v.messenger];
    const afford = shown.map((c, i) => i).filter((i) => v.prices[v.messenger][i] <= p.gold);
    const faceDown = !afford.length || rng() < 0.25, slot = pick(faceDown ? shown.map((c, i) => i) : afford), cell = pick(v.legal);
    const card = shown[slot], needs = !faceDown && card.ability.k === "per" && card.ability.from === "neighbor";
    const neighbor = needs && n > 2 ? pick([(pi + 1) % n, (pi + n - 1) % n]) : undefined;
    act(s, who, { type: "buy", slot, faceDown, r: cell.r, c: cell.c, neighbor }, rng);
    const ids = [...s.decks.castle, ...s.decks.village, ...s.display.castle, ...s.display.village, ...s.discards.castle, ...s.discards.village, ...s.players.flatMap((q) => q.tableau.map((e) => e.id))];
    assert.equal(new Set(ids).size, ids.length, "no card is duplicated");
    if (!s.closed.castle && !s.closed.village) assert.equal(ids.length, 78, "no card is lost");
    assert.ok(s.players.every((q) => q.gold >= 0 && q.keys >= 0));
    assert.ok(s.players.every((q) => q.tableau.length <= 9));
  }
  return s;
}

for (const n of [2, 3, 4, 5]) {
  test(`simulation: ${n} players play random legal turns to the end`, () => {
    for (let seed = 1; seed <= 25; seed++) {
      const s = simulate(n, seed * 31 + n);
      assert.equal(s.phase, "over");
      assert.ok(s.players.every((p) => p.tableau.length === 9));
      assert.equal(s.turnCount, 9 * n);
      assert.ok(s.winners.length >= 1);
      const top = Math.max(...s.results.map((r) => r.total));
      assert.ok(s.winners.every((w) => s.results[w].total === top));
    }
  });
}

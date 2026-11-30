import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, waitingOn, scoreTableau, discounts, price, legalCells, result } from "../src/engine.js";
import { CARDS, CARD, SHIELDS } from "../src/cards.js";

const BY_NAME = Object.fromEntries(CARDS.map((c) => [c.name, c]));
const id = (name) => (BY_NAME[name] ?? assert.fail("no card " + name)).id;
const CHAPLAIN_DOUBLE = CARDS.find((c) => c.name === "Chaplain" && c.shields.length === 2);
const CHAPLAIN_SINGLE = CARDS.find((c) => c.name === "Chaplain" && c.shields.length === 1);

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
const give = (s, pi, cards) => { for (const [name, r, c, faceDown = false, gold = 0] of cards) s.players[pi].tableau.push({ id: id(name), faceDown, r, c, gold }); };
const buy = (s, pi, slot, r = 0, c = 0, extra = {}) => act(s, "id" + pi, { type: "buy", slot, faceDown: false, r, c, ...extra });
const down = (s, pi, slot, r = 0, c = 0) => act(s, "id" + pi, { type: "buy", slot, faceDown: true, r, c });
const SNAKE = [[0, 0], [0, 1], [0, 2], [1, 2], [1, 1], [1, 0], [2, 0], [2, 1], [2, 2]];
const err = (re) => (e) => re.test(e.message);
const goldAt = (s, pi, name) => s.players[pi].tableau.find((e) => e.id === id(name)).gold;
const events = (s, t) => s.events.filter((e) => e.t === t);

test("deck: 78 cards that match the rulebook's shield table", () => {
  assert.equal(CARDS.length, 78);
  assert.equal(new Set(CARDS.map((c) => c.id)).size, 78);
  const count = (loc) => SHIELDS.map((s) => CARDS.filter((c) => c.loc === loc).reduce((a, c) => a + c.shields.filter((x) => x === s).length, 0));
  assert.deepEqual(count("castle"), [14, 12, 11, 8, 7, 0]);
  assert.deepEqual(count("village"), [1, 5, 6, 10, 11, 20]);
  for (const loc of ["castle", "village"]) {
    const here = CARDS.filter((c) => c.loc === loc);
    assert.equal(here.length, 39);
    assert.equal(here.filter((c) => c.move).length, 19, loc + " messenger icons");
  }
  assert.ok(CARDS.every((c) => !c.move || c.move !== c.loc), "an icon always sends the messenger to the other location");
  assert.equal(CARDS.filter((c) => c.name === "Chaplain").length, 2);
  assert.notEqual(CHAPLAIN_DOUBLE.id, CHAPLAIN_SINGLE.id);
});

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
  display(s, "village", ["Mercenary", "Squire", "Spice Merchant"]);
  buy(s, 0, 0);
  assert.equal(s.players[0].gold, 15 - 6 + 2, "Mercenary pays 6 and gains 1 per different shield (red and yellow)");
  assert.deepEqual(s.players[0].tableau, [{ id: id("Mercenary"), faceDown: false, r: 0, c: 0, gold: 0 }]);
  assert.equal(s.display.village.length, 3);
  assert.equal(s.turn, 1);
});

test("buy: discounts reduce the price to a minimum of zero, never paying out", () => {
  const s = table();
  give(s, 0, [["Chatelaine", 0, 0], ["Squire", 0, 1]]);
  assert.deepEqual(discounts(s.players[0]), { castle: 2, village: 1 });
  assert.equal(price(s.players[0], BY_NAME["Prince"]), 4);
  assert.equal(price(s.players[0], BY_NAME["Steward"]), 0, "cost 0 stays 0");
  give(s, 0, [["Baron", 0, 2]]);
  assert.deepEqual(discounts(s.players[0]), { castle: 3, village: 2 });
  display(s, "village", ["Master-at-arms", "Squire", "Spice Merchant"]);
  buy(s, 0, 0, 1, 0);
  assert.equal(s.players[0].gold, 15 + 3, "cost 2, discount 2: pay 0, then gain 1 gold per red shield (Squire and both of its own)");
});

test("buy: a discount card does not discount its own purchase", () => {
  const s = table();
  display(s, "village", ["Armorer", "Master-at-arms", "Spice Merchant"]);
  assert.equal(view(s, "id0").prices.village[0], 3);
  buy(s, 0, 0);
  assert.equal(s.players[0].gold, 12);
  assert.equal(price(s.players[0], BY_NAME["Master-at-arms"]), 1);
  assert.equal(view(s, "id0").players[0].discounts.village, 1);
  assert.equal(view(s, "id0").players[0].discounts.castle, 1);
});

test("buy: cannot afford, invalid slot, wrong turn", () => {
  const s = table();
  display(s, "village", ["Mercenary", "Squire", "Spice Merchant"]);
  s.players[0].gold = 3;
  assert.throws(() => buy(s, 0, 0), err(/cannot afford/));
  assert.throws(() => buy(s, 0, 5), err(/Choose one of the cards/));
  assert.throws(() => buy(s, 1, 0), err(/turn/));
  assert.equal(s.display.village.length, 3, "a rejected buy changes nothing");
  assert.equal(s.players[0].tableau.length, 0);
});

test("buy: only cards at the messenger's location", () => {
  const s = table();
  display(s, "castle", ["Duchess", "Knight", "Officer"]);
  assert.equal(s.messenger, "village");
  act(s, "id0", { type: "key", mode: "move" });
  buy(s, 0, 0);
  assert.equal(s.players[0].tableau[0].id, id("Duchess"));
});

test("face-down: free, +6 gold +2 keys, no ability, no messenger move", () => {
  const s = table(2);
  display(s, "village", ["Doctor", "Squire", "Spice Merchant"]);
  down(s, 0, 0);
  assert.equal(s.players[0].gold, 21);
  assert.equal(s.players[0].keys, 4);
  assert.equal(s.messenger, "village", "Doctor's messenger icon is ignored face down");
  assert.equal(s.players[0].tableau[0].faceDown, true);
  assert.equal(discounts({ tableau: [{ id: id("Squire"), faceDown: true, r: 0, c: 0 }] }).village, 0);
  s.players[1].gold = 0;
  down(s, 1, 0);
  assert.equal(s.players[1].gold, 6, "a broke player can still take a face-down card");
});

test("face-down cards give no ability, even for an all-players card", () => {
  const s = table(3);
  s.messenger = "castle";
  display(s, "castle", ["Royal Guard", "Knight", "Officer"]);
  down(s, 0, 0);
  assert.deepEqual(s.players.map((p) => p.gold), [21, 15, 15]);
  assert.deepEqual(s.players.map((p) => p.keys), [4, 2, 2]);
});

test("placement: first card is stored at the origin", () => {
  const s = table();
  display(s, "village", ["Squire", "Spice Merchant", "Beekeeper"]);
  buy(s, 0, 0, 2, 2);
  assert.deepEqual([s.players[0].tableau[0].r, s.players[0].tableau[0].c], [0, 0]);
});

test("placement: must touch an existing card on an empty cell", () => {
  const s = table();
  give(s, 0, [["Duchess", 0, 0]]);
  display(s, "village", ["Squire", "Spice Merchant", "Beekeeper"]);
  assert.throws(() => buy(s, 0, 0, 0, 0), err(/taken/));
  assert.throws(() => buy(s, 0, 0, 1, 1), err(/touch/));
  assert.throws(() => buy(s, 0, 0, 0, 2), err(/touch/));
  assert.throws(() => buy(s, 0, 0, 0.5, 1), err(/cell/));
  buy(s, 0, 0, -1, 0);
  assert.equal(s.players[0].tableau[1].r, -1, "relative coordinates may be negative");
});

test("placement: three in a row fit, a fourth is rejected from either end", () => {
  const s = table();
  give(s, 0, [["Duchess", 0, 0], ["Knight", 0, 1], ["Prince", 0, 2]]);
  display(s, "village", ["Squire", "Spice Merchant", "Beekeeper"]);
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
  give(s, 0, [["Duchess", 0, 0]]);
  assert.deepEqual(view(s, "id0").legal.map((x) => `${x.r},${x.c}`).sort(), ["-1,0", "0,-1", "0,1", "1,0"]);
  assert.deepEqual(view(s, "id1").legal, []);
});

test("ability: gain", () => {
  const s = table(3);
  s.messenger = "castle";
  display(s, "castle", ["Duchess", "Knight", "Officer"]);
  buy(s, 0, 0);
  assert.equal(s.players[0].keys, 4);
  assert.equal(s.players[0].gold, 10);
  assert.deepEqual(s.players.slice(1).map((p) => p.keys), [2, 2]);
});

test("ability: all gives every player, the buyer included", () => {
  const s = table(3);
  s.messenger = "castle";
  display(s, "castle", ["Royal Guard", "Knight", "Officer"]);
  buy(s, 0, 0);
  assert.deepEqual(s.players.map((p) => p.keys), [3, 3, 3]);
  assert.equal(s.players[0].gold, 11);
});

test("ability: opp gives every other player, and a castle messenger icon sends it to the village", () => {
  const s = table(3);
  s.messenger = "castle";
  display(s, "castle", ["His Majesty", "Knight", "Officer"]);
  buy(s, 0, 0);
  assert.deepEqual(s.players.map((p) => p.gold), [9, 16, 16]);
  assert.equal(s.messenger, "village");
});

test("ability: a list of effects all apply (His Holiness: keys for you and a rival)", () => {
  const s = table(3);
  s.messenger = "castle";
  display(s, "castle", ["His Holiness", "Knight", "Officer"]);
  buy(s, 0, 0);
  assert.deepEqual(s.players.map((p) => p.keys), [5, 3, 3]);
  assert.equal(s.players[0].gold, 8);
});

test("ability: per counts your own tableau including the card itself, any of two colours (Officer)", () => {
  const s = table(2);
  s.messenger = "castle";
  give(s, 0, [["Knight", 0, 0], ["Chatelaine", 0, 1]]);
  display(s, "castle", ["Officer", "Duchess", "Prince"]);
  buy(s, 0, 0, 0, 2);
  assert.equal(s.players[0].gold, 15 - 4 + 3, "Chatelaine discounts it to 4; Officer red + Knight red + Chatelaine blue count, the orange shield does not");
});

test("ability: per neighbour counts the chosen neighbour's tableau (Blacksmith)", () => {
  const mk = () => {
    const s = table(3);
    give(s, 1, [["Duchess", 0, 0], ["Queen Mother", 0, 1], ["Prince", 1, 0, true]]);
    give(s, 2, [["Chatelaine", 0, 0], ["Jester", 0, 1]]);
    display(s, "village", ["Blacksmith", "Squire", "Spice Merchant"]);
    return s;
  };
  let s = mk(); buy(s, 0, 0, 0, 0, { neighbor: 1 });
  assert.equal(s.players[0].gold, 15 - 5 + 4, "four blue shields, the face-down card ignored");
  s = mk(); buy(s, 0, 0, 0, 0, { neighbor: 2 });
  assert.equal(s.players[0].gold, 15 - 5 + 2);
});

test("ability: Spy counts the same neighbour for both effects", () => {
  const mk = () => {
    const s = table(3);
    give(s, 1, [["Astronomer", 0, 0], ["Knight", 0, 1]]);
    give(s, 2, [["Mercenary", 0, 0], ["General", 0, 1]]);
    display(s, "village", ["Spy", "Squire", "Spice Merchant"]);
    return s;
  };
  let s = mk(); buy(s, 0, 0, 0, 0, { neighbor: 1 });
  assert.deepEqual([s.players[0].gold, s.players[0].keys], [15 - 4 + 2, 2 + 1], "two green shields and one red");
  s = mk(); buy(s, 0, 0, 0, 0, { neighbor: 2 });
  assert.deepEqual([s.players[0].gold, s.players[0].keys], [15 - 4, 2 + 2], "no green shields and two red");
});

test("ability: neighbour must be left or right, and is required beyond two players", () => {
  const s = table(4);
  display(s, "village", ["Blacksmith", "Squire", "Spice Merchant"]);
  assert.throws(() => buy(s, 0, 0, 0, 0), err(/Choose which neighbour/));
  assert.throws(() => buy(s, 0, 0, 0, 0, { neighbor: 2 }), err(/left or right/));
  assert.throws(() => buy(s, 0, 0, 0, 0, { neighbor: 0 }), err(/left or right/));
  assert.equal(s.players[0].tableau.length, 0);
  buy(s, 0, 0, 0, 0, { neighbor: 3 });
  s.turn = 0; s.players[0].tableau = [];
  display(s, "village", ["Blacksmith", "Squire", "Spice Merchant"]);
  buy(s, 0, 0, 0, 0, { neighbor: 1 });
});

test("ability: neighbour is implied in a two player game, and unneeded elsewhere", () => {
  const s = table(2);
  give(s, 1, [["Duchess", 0, 0]]);
  display(s, "village", ["Blacksmith", "Squire", "Spice Merchant"]);
  buy(s, 0, 0);
  assert.equal(s.players[0].gold, 15 - 5 + 2);
  const t = table(4);
  display(t, "village", ["Spice Merchant", "Squire", "Beekeeper"]);
  buy(t, 0, 0, 0, 0, { neighbor: 2 });
});

test("alt: Blacksmith takes keys instead, with no neighbour needed", () => {
  const s = table(4);
  display(s, "village", ["Blacksmith", "Squire", "Spice Merchant"]);
  buy(s, 0, 0, 0, 0, { alt: true });
  assert.deepEqual([s.players[0].gold, s.players[0].keys], [10, 4]);
  assert.equal(events(s, "buy")[0].alt, true);
});

test("alt: a card without a second option rejects it, and a bad buy mutates nothing", () => {
  const s = table(3);
  display(s, "village", ["Squire", "Blacksmith", "Spice Merchant"]);
  assert.throws(() => buy(s, 0, 0, 0, 0, { alt: true }), err(/second option/));
  assert.throws(() => buy(s, 0, 1, 0, 0), err(/Choose which neighbour/));
  assert.equal(s.display.village.length, 3);
  assert.equal(s.players[0].tableau.length, 0);
  assert.equal(s.players[0].gold, 15);
});

test("alt: Banker stores gold on every purse, or takes three keys", () => {
  const mk = () => {
    const s = table(2);
    s.messenger = "castle";
    give(s, 0, [["Queen Mother", 0, 0, false, 4], ["Potter", 0, 1], ["Beekeeper", 0, 2], ["Gravedigger", 1, 0, true]]);
    display(s, "castle", ["Banker", "Knight", "Officer"]);
    return s;
  };
  let s = mk(); buy(s, 0, 0, 1, 1);
  assert.deepEqual([goldAt(s, 0, "Queen Mother"), goldAt(s, 0, "Potter"), goldAt(s, 0, "Beekeeper"), goldAt(s, 0, "Gravedigger")], [5, 2, 2, 0], "capped at 5, face-down purse ignored");
  assert.equal(s.players[0].gold, 15 - 7, "stored gold comes from the supply");
  assert.deepEqual(events(s, "purse").map((e) => [e.card, e.gold]), [[id("Queen Mother"), 1], [id("Potter"), 2], [id("Beekeeper"), 2]]);
  s = mk(); buy(s, 0, 0, 1, 1, { alt: true });
  assert.equal(s.players[0].keys, 5);
  assert.equal(goldAt(s, 0, "Queen Mother"), 4);
  assert.equal(events(s, "purse").length, 0);
});

test("ability: Innkeeper stores on every purse including itself, and gives rivals gold", () => {
  const s = table(3);
  give(s, 0, [["Queen Mother", 0, 0]]);
  display(s, "village", ["Innkeeper", "Squire", "Spice Merchant"]);
  buy(s, 0, 0, 0, 1);
  assert.deepEqual([goldAt(s, 0, "Queen Mother"), goldAt(s, 0, "Innkeeper")], [2, 2]);
  assert.deepEqual(s.players.map((p) => p.gold), [15, 17, 17]);
});

test("ability: Steward fills the two purses that gain the most points", () => {
  const s = table(2);
  s.messenger = "castle";
  give(s, 0, [["Gravedigger", 0, 0], ["Queen Mother", 0, 1], ["Potter", 0, 2]]);
  display(s, "castle", ["Steward", "Knight", "Officer"]);
  buy(s, 0, 0, 1, 1);
  assert.deepEqual([goldAt(s, 0, "Gravedigger"), goldAt(s, 0, "Queen Mother"), goldAt(s, 0, "Potter"), goldAt(s, 0, "Steward")], [8, 5, 0, 0]);
  assert.equal(s.players[0].gold, 15);
});

test("ability: Steward ties go to the earlier purse, and it can fill itself", () => {
  const s = table(2);
  s.messenger = "castle";
  give(s, 0, [["Master-at-arms", 0, 0], ["Potter", 0, 1], ["Miraculously cured!", 0, 2]]);
  display(s, "castle", ["Steward", "Knight", "Officer"]);
  buy(s, 0, 0, 1, 0);
  assert.deepEqual([goldAt(s, 0, "Master-at-arms"), goldAt(s, 0, "Potter"), goldAt(s, 0, "Miraculously cured!"), goldAt(s, 0, "Steward")], [4, 4, 0, 0]);
  const t = table(2);
  t.messenger = "castle";
  display(t, "castle", ["Steward", "Knight", "Officer"]);
  buy(t, 0, 0);
  assert.equal(goldAt(t, 0, "Steward"), 3);
});

test("ability: Executioner discards a castle card, gains its printed cost, and it goes to the pile", () => {
  const s = table(2);
  give(s, 0, [["Chatelaine", 0, 0]]);
  display(s, "castle", ["Prince", "Knight", "Steward"]);
  display(s, "village", ["Executioner", "Squire", "Spice Merchant"]);
  assert.throws(() => buy(s, 0, 0, 0, 1), err(/Choose a card to discard from the Castle/));
  assert.throws(() => buy(s, 0, 0, 0, 1, { discard: 3 }), err(/Choose a card to discard/));
  assert.equal(s.display.village.length, 3);
  buy(s, 0, 0, 0, 1, { discard: 0 });
  assert.equal(s.players[0].gold, 15 + 6, "printed cost 6, not the discounted 5");
  assert.deepEqual(s.discards.castle, [id("Prince")]);
  assert.equal(s.display.castle.length, 3, "refilled at the end of the turn");
  assert.ok(!s.display.castle.includes(id("Prince")));
  assert.deepEqual(events(s, "discard").map(({ player, loc, card, gained }) => ({ player, loc, card, gained })), [{ player: 0, loc: "castle", card: id("Prince"), gained: 6 }]);
  assert.equal(s.messenger, "castle", "village card icon sends it to the castle");
});

test("ability: a discard with an empty or closed display does nothing and needs no choice", () => {
  const s = table(2);
  s.closed.castle = true; s.display.castle = []; s.decks.castle = []; s.discards.castle = [];
  display(s, "village", ["Executioner", "Squire", "Spice Merchant"]);
  buy(s, 0, 0);
  assert.equal(s.players[0].gold, 15);
  assert.equal(events(s, "discard").length, 0);
});

test("ability: Devout counts empty spaces and Beggar counts occupied ones, face-down included", () => {
  const s = table(2);
  s.messenger = "castle";
  give(s, 0, [["Knight", 0, 0], ["Prince", 0, 1]]);
  display(s, "castle", ["Devout", "Knight", "Officer"]);
  buy(s, 0, 0, 0, 2);
  assert.equal(s.players[0].gold, 15 - 4 + 6, "nine spaces, three occupied");
  const t = table(2);
  give(t, 0, [["Knight", 0, 0], ["Prince", 0, 1], ["Duchess", 0, 2, true]]);
  display(t, "village", ["Beggar", "Squire", "Spice Merchant"]);
  buy(t, 0, 0, 1, 0);
  assert.equal(t.players[0].gold, 15 + 4);
});

test("ability: cost counts (Traveler counts cost-0 cards, Pawnbroker cost-4 cards)", () => {
  const s = table(2);
  give(s, 0, [["Squire", 0, 0], ["Spice Merchant", 0, 1], ["Beggar", 0, 2, true], ["Mercenary", 1, 0]]);
  display(s, "village", ["Traveler", "Squire", "Spice Merchant"]);
  buy(s, 0, 0, 1, 1);
  assert.equal(s.players[0].gold, 15 + 9, "Squire, Spice Merchant and Traveler itself; the face-down one is ignored");
  const t = table(2);
  t.messenger = "castle";
  give(t, 0, [["Devout", 0, 0], ["Goldsmith", 0, 1], ["Knight", 0, 2]]);
  display(t, "castle", ["Pawnbroker", "Squire", "Officer"]);
  buy(t, 0, 0, 1, 1);
  assert.equal(t.players[0].gold, 15 - 4 + 3, "Devout, Goldsmith and Pawnbroker all cost 4");
});

test("ability: Goldsmith counts two-shield cards, Chaplain (single) counts one-shield cards", () => {
  const s = table(2);
  s.messenger = "castle";
  give(s, 0, [["Duchess", 0, 0], ["Queen Mother", 0, 1], ["Knight", 0, 2]]);
  s.players[0].tableau.push({ id: CHAPLAIN_DOUBLE.id, faceDown: true, r: 1, c: 0, gold: 0 });
  display(s, "castle", ["Goldsmith", "Squire", "Officer"]);
  buy(s, 0, 0, 1, 1);
  assert.equal(s.players[0].keys, 2 + 3, "Duchess, Queen Mother and Goldsmith; the face-down Chaplain is ignored");
  const t = table(2);
  t.messenger = "castle";
  give(t, 0, [["Knight", 0, 0], ["Duchess", 0, 1]]);
  t.display.castle = [CHAPLAIN_SINGLE.id, id("Prince"), id("Officer")];
  buy(t, 0, 0, 0, 2);
  assert.equal(t.players[0].gold, 15 - 5 + 2, "Knight and the single-shield Chaplain");
});

test("ability: Miraculously cured counts purses including itself", () => {
  const s = table(2);
  give(s, 0, [["Queen Mother", 0, 0], ["Potter", 0, 1], ["Beekeeper", 0, 2, true]]);
  display(s, "village", ["Miraculously cured!", "Squire", "Spice Merchant"]);
  buy(s, 0, 0, 1, 0);
  assert.equal(s.players[0].keys, 2 + 3);
  assert.equal(s.players[0].gold, 13);
});

test("ability: discount is permanent and per location", () => {
  const s = table(2);
  s.messenger = "castle";
  display(s, "castle", ["Chatelaine", "Duchess", "Prince"]);
  buy(s, 0, 0);
  assert.deepEqual(discounts(s.players[0]), { castle: 1, village: 0 });
  assert.equal(view(s, "id0").prices.castle[0], 4);
  assert.equal(view(s, "id0").prices.village[0], view(s, "id0").display.village[0].cost);
});

test("messenger: a face-up icon sends it to the other location, a card without one leaves it", () => {
  const s = table(2);
  display(s, "village", ["Doctor", "Squire", "Spice Merchant"]);
  buy(s, 0, 0);
  assert.equal(s.messenger, "castle");
  assert.equal(s.players[0].gold, 15 - 5 + 1);
  assert.ok(events(s, "messenger").some((e) => e.to === "castle"));
  assert.equal(BY_NAME["Doctor"].move, "castle");
  assert.equal(BY_NAME["Duchess"].move, null);
  assert.equal(BY_NAME["Jester"].move, "village");
  s.turn = 0;
  display(s, "castle", ["Duchess", "Knight", "Officer"]);
  buy(s, 0, 0, 0, 1);
  assert.equal(s.messenger, "castle");
});

test("refill: an empty deck reshuffles that location's discard pile", () => {
  const s = table(2);
  display(s, "village", ["Mercenary", "Squire", "Spice Merchant"]);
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
  display(s, "castle", ["Duchess", "Knight", "Officer"]);
  s.decks.castle = []; s.discards.castle = [id("Baron")];
  buy(s, 0, 0);
  assert.equal(s.display.castle.length, 3, "the discard pile still completes it");
  s.turn = 1;
  s.decks.castle = []; s.discards.castle = [];
  s.display.castle = [id("Prince"), id("Cardinal"), id("Nun")];
  buy(s, 1, 0);
  assert.equal(s.closed.castle, true);
  assert.deepEqual([s.display.castle, s.decks.castle, s.discards.castle], [[], [], []]);
  assert.equal(s.messenger, "village");
  assert.ok(events(s, "close").some((e) => e.loc === "castle"));
  assert.ok(view(s, "id0").closed.castle);
});

test("closing: the messenger cannot move to a closed location, but refresh still works", () => {
  const s = table(2);
  s.closed.castle = true; s.display.castle = []; s.decks.castle = []; s.discards.castle = [];
  assert.throws(() => act(s, "id0", { type: "key", mode: "move" }), err(/closed/));
  const keys = s.players[0].keys;
  act(s, "id0", { type: "key", mode: "refresh" });
  assert.equal(s.players[0].keys, keys - 1);
  display(s, "village", ["Doctor", "Squire", "Spice Merchant"]);
  buy(s, 0, 0);
  assert.equal(s.messenger, "village", "icons no longer move it");
  assert.equal(s.players[0].gold, 15 - 5 + 1);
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
  assert.ok(events(s, "end").length);
});

test("end: a player who starts later still plays exactly nine turns", () => {
  const s = table(3);
  s.turn = 2;
  let turns = 0;
  while (s.phase === "play") { const p = s.turn; down(s, p, 0, ...SNAKE[s.players[p].tableau.length]); turns++; }
  assert.equal(turns, 27);
});

// ---------- scoring ----------
const grid = (cards) => cards.map(([name, r, c, faceDown, gold]) => ({ id: id(name), faceDown: !!faceDown, r, c, gold: gold ?? 0 }));
const sc = (cards, keys = 0) => scoreTableau(grid(cards), keys);
const pts = (cards, name, keys = 0) => sc(cards, keys).cards.find((x) => x.id === id(name)).pts;
// Points of one card standing at (r, c) of a full-width grid (face-down fillers fix the corners).
const spotPts = (name, r, c) => pts([[name, r, c], ...[[0, 0], [0, 2], [2, 0], [2, 2]].filter(([a, b]) => a !== r || b !== c).map(([a, b]) => ["Squire", a, b, true])], name);

test("scoring: per with every scope", () => {
  assert.equal(pts([["Chancellor", 0, 0], ["Knight", 0, 1], ["Mercenary", 1, 0]], "Chancellor"), 2 * 2, "all: two castle banners");
  assert.equal(pts([["Prince", 0, 0], ["Duchess", 0, 1], ["Spy", 1, 0], ["Jester", 1, 1]], "Prince"), 4 * 3, "row: only blue shields in its own row");
  assert.equal(pts([["Nun", 0, 0], ["Cardinal", 1, 0], ["Monk", 0, 1]], "Nun"), 3 * 2, "col: faith shields in its column");
  assert.equal(pts([["Jester", 1, 1], ["Duchess", 1, 0], ["Prince", 0, 1], ["Queen Mother", 2, 2]], "Jester"), 2 * 4, "line: row and column, the card once, the diagonal ignored");
  assert.equal(pts([["Lookout", 0, 0], ["Duchess", 1, 0], ["Spy", 2, 0], ["Nun", 0, 1]], "Lookout"), 4 * 3, "col distinct: red, blue and green in column 0");
});

test("scoring: set of two, set of three, group, and if", () => {
  assert.equal(pts([["Officer", 0, 0], ["Duchess", 0, 1]], "Officer"), 4 * 1, "min of one red and two blue");
  assert.equal(pts([["Officer", 0, 0]], "Officer"), 0, "set needs both");
  const trio = [["Her Majesty the Queen", 0, 0], ["Astronomer", 0, 1], ["Chatelaine", 0, 2], ["Spice Merchant", 1, 0]];
  assert.equal(pts(trio, "Her Majesty the Queen"), 10 * 2, "blue 2, green 2, orange 2");
  assert.equal(pts(trio.slice(0, 3), "Her Majesty the Queen"), 10 * 1, "one orange limits the set");
  assert.equal(pts(trio.slice(0, 2), "Her Majesty the Queen"), 0);
  const village = [["Brigand", 0, 0], ["Squire", 0, 1], ["Spice Merchant", 0, 2]];
  assert.equal(pts(village, "Brigand"), 7, "three village banners make one group");
  assert.equal(pts([...village, ["Beekeeper", 1, 0], ["Traveler", 1, 1]], "Brigand"), 7, "five is still one group");
  assert.equal(pts([...village, ["Beekeeper", 1, 0], ["Traveler", 1, 1], ["Farmer", 1, 2]], "Brigand"), 14);
  assert.equal(pts([["Baron", 0, 0], ["Duchess", 0, 1]], "Baron"), 10, "if none: no peasants");
  assert.equal(pts([["Baron", 0, 0], ["Beekeeper", 0, 1]], "Baron"), 0);
  assert.equal(pts([["Baron", 0, 0], ["Beekeeper", 0, 1, true]], "Baron"), 10, "a face-down peasant does not count");
  assert.equal(pts([["Carpenter", 0, 0], ["Squire", 0, 1]], "Carpenter"), 0, "if some: needs a face-down card");
  assert.equal(pts([["Carpenter", 0, 0], ["Squire", 0, 1, true]], "Carpenter"), 8);
  assert.equal(pts([["Witch", 0, 0], ["Nun", 0, 1]], "Witch"), 0);
});

test("scoring: General counts sets of three matching shields", () => {
  const cards = [["General", 0, 0], ["Knight", 0, 1], ["Lookout", 0, 2], ["Duchess", 1, 0], ["Prince", 1, 1]];
  assert.equal(pts(cards, "General"), 6 * 2, "three red and three blue");
  assert.equal(pts(cards.slice(0, 4), "General"), 6, "blue only has two");
  assert.equal(pts([...cards, ["Royal Guard", 2, 0]], "General"), 6 * 2, "four of each is still one set of each");
});

test("scoring: other counts and spots", () => {
  assert.equal(pts([["His Holiness", 0, 0]], "His Holiness"), 6 * 5, "missing shield types");
  assert.equal(pts([["Locksmith", 0, 0]], "Locksmith", 3), 3, "one per key, and the keys score again on top");
  assert.equal(sc([["Locksmith", 0, 0]], 3).total, 3 + 3);
  assert.equal(sc([["Duchess", 0, 0]], 40).total, 8 + 40, "keys only; nothing here counts loose gold");
  const withDown = sc([["Prince", 0, 0], ["Prince", 0, 1, true]]);
  assert.equal(withDown.cards.length, 1, "face-down cards score nothing and count no shields");
  assert.equal(withDown.total, 4);
  assert.equal(scoreTableau([], 1).total, 1);
  assert.equal(pts([["Alchemist", 0, 0], ["Squire", 0, 1], ["Chatelaine", 0, 2], ["Duchess", 1, 0]], "Alchemist"), 4 * 3, "cards with a discount");
  assert.equal(pts([["Pawnbroker", 0, 0], ["Devout", 0, 1], ["Knight", 0, 2]], "Pawnbroker"), 3 * 2);
  assert.equal(pts([["Traveler", 0, 0], ["Squire", 0, 1], ["Knight", 0, 2]], "Traveler"), 2 * 2);
});

test("scoring: spot positions on a full grid, including the middle column and edges", () => {
  assert.equal(spotPts("Spy", 0, 1), 6); assert.equal(spotPts("Spy", 1, 1), 6); assert.equal(spotPts("Spy", 2, 1), 6);
  assert.equal(spotPts("Spy", 1, 0), 0); assert.equal(spotPts("Spy", 0, 2), 0);
  assert.equal(spotPts("Baker", 0, 1), 3); assert.equal(spotPts("Baker", 1, 0), 3); assert.equal(spotPts("Baker", 2, 1), 3);
  assert.equal(spotPts("Baker", 1, 1), 0); assert.equal(spotPts("Baker", 0, 0), 0);
  assert.equal(spotPts("Fisherman", 2, 2), 4); assert.equal(spotPts("Fisherman", 0, 1), 0);
  assert.equal(spotPts("Spice Merchant", 1, 0), 5); assert.equal(spotPts("Spice Merchant", 0, 0), 0);
  assert.equal(spotPts("Duchess", 0, 1), 8, "top row");
  assert.equal(spotPts("Astronomer", 2, 0), 8, "left column");
  const shifted = scoreTableau(grid([["Spy", 4, 8], ["Squire", 3, 7, true], ["Squire", 5, 9, true]]), 0);
  assert.equal(shifted.cards[0].pts, 6, "coordinates are normalised");
});

test("scoring: a purse scores per gold stored on it, up to its limit", () => {
  assert.equal(pts([["Queen Mother", 0, 0, false, 3]], "Queen Mother"), 6);
  assert.equal(pts([["Queen Mother", 0, 0, false, 9]], "Queen Mother"), 10, "capped at 5");
  const r = sc([["Banker", 0, 0], ["Queen Mother", 0, 1, false, 5], ["Potter", 0, 2, false, 4], ["Gravedigger", 1, 0, true, 0]]);
  assert.equal(r.cards.find((x) => x.id === id("Banker")).pts, 9, "one point per gold stored on all purses");
  assert.equal(r.stored, 9);
  assert.equal(pts([["Patron", 0, 0], ["Queen Mother", 0, 1, false, 5], ["Potter", 0, 2, false, 4], ["Beekeeper", 1, 0, false, 5]], "Patron"), 5 * 2, "purses holding at least five");
});

// ---------- the end of the game ----------
function ending(specs, golds, keys) {
  const s = table(specs.length);
  s.players.forEach((p, i) => {
    p.gold = golds[i]; p.keys = keys[i];
    SNAKE.slice(0, 8).forEach(([r, c], k) => {
      const [name, faceDown = false, gold = 0] = specs[i][k] ?? ["Squire", true];
      p.tableau.push({ id: id(name), faceDown, r, c, gold });
    });
  });
  for (let p = 0; p < specs.length; p++) down(s, p, 0, 2, 2);
  return s;
}
const idle = [];

test("end: leftover gold is stored on purses in placement order, and Patron counts rich purses", () => {
  const s = ending([[["Patron"], ["Queen Mother"], ["Gravedigger"]], idle], [4, 0], [0, 0]);
  assert.equal(s.phase, "over");
  assert.equal(goldAt(s, 0, "Queen Mother"), 5);
  assert.equal(goldAt(s, 0, "Gravedigger"), 5);
  assert.equal(s.players[0].gold, 0);
  assert.deepEqual(events(s, "purse").map((e) => [e.player, e.gold]), [[0, 5], [0, 5]]);
  assert.equal(s.results[0].total, 10 + 10 + 10 + 2, "Queen Mother, Gravedigger, Patron for two rich purses, and two keys");
  assert.equal(s.results[0].stored, 10);
  const t = ending([[["Patron"], ["Queen Mother"], ["Gravedigger"]], idle], [0, 0], [0, 0]);
  assert.deepEqual([goldAt(t, 0, "Queen Mother"), goldAt(t, 0, "Gravedigger")], [5, 1], "the first purse fills before the next");
  assert.equal(t.results[0].total, 10 + 2 + 5 + 2, "only one purse holds five");
});

test("end: Banker scores all stored gold, and gold beyond the purses stays loose", () => {
  const s = ending([[["Banker"], ["Queen Mother"], ["Potter"]], idle], [4, 0], [0, 0]);
  assert.deepEqual([goldAt(s, 0, "Queen Mother"), goldAt(s, 0, "Potter"), s.players[0].gold], [5, 4, 1]);
  assert.equal(s.results[0].total, 10 + 8 + 9 + 2);
  assert.equal(s.results[0].gold, 1);
  assert.equal(view(s, "id0").players[0].tableau[1].gold, 5, "the view shows stored gold");
});

test("end: a face-down purse holds nothing", () => {
  const s = ending([[["Queen Mother", true]], idle], [4, 0], [0, 0]);
  assert.equal(s.players[0].gold, 10);
  assert.equal(events(s, "purse").length, 0);
});

test("tiebreak: equal points go to the most gold that is not stored on a purse", () => {
  const s = ending([[["Queen Mother"]], idle], [9, 6], [0, 10]);
  assert.deepEqual(s.results.map((r) => r.total), [12, 12]);
  assert.deepEqual(s.results.map((r) => r.gold), [10, 12]);
  assert.deepEqual(s.winners, [1], "player 0 held 15 gold in all, but only 10 is loose");
});

function finalTurn(golds, keys) {
  const s = table(golds.length);
  s.players.forEach((p, i) => {
    p.gold = golds[i]; p.keys = keys[i];
    SNAKE.slice(0, 8).forEach(([r, c], k) => p.tableau.push({ id: CARDS[i * 8 + k].id, faceDown: true, r, c, gold: 0 }));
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

test("view: hides deck order, shows displays, tableaux, stored gold and scores", () => {
  const s = table(3);
  give(s, 1, [["Duchess", 0, 0], ["Queen Mother", 0, 1, false, 4], ["Squire", 0, 2, true]]);
  const v = view(s, "id2", ["id0"]);
  assert.equal(v.you, 2);
  assert.deepEqual(v.decks, { castle: 36, village: 36 });
  assert.ok(!JSON.stringify(v).includes(`"decks":{"castle":[`));
  assert.equal(v.display.village.length, 3);
  assert.equal(v.display.village[0].name, CARD[s.display.village[0]].name);
  assert.equal(v.players[1].tableau[0].card.name, "Duchess");
  assert.equal(v.players[1].tableau[1].gold, 4);
  assert.equal(v.players[1].tableau[2].faceDown, true);
  assert.equal(v.players[1].score.total, 8 + 8 + 2, "Duchess on the top row, Queen Mother with 4 gold, two keys");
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
  display(s, "castle", ["Duchess", "Knight", "Officer"]);
  buy(s, 0, 0);
  const types = s.events.map((e) => e.t);
  assert.ok(["start", "buy", "gain", "refill"].every((t) => types.includes(t)));
  assert.deepEqual(s.events.map((e) => e.seq), s.events.map((_, i) => i + 1));
  const b = s.events.find((e) => e.t === "buy");
  assert.deepEqual([b.player, b.card, b.faceDown, b.r, b.c, b.paid], [0, id("Duchess"), false, 0, 0, 5]);
  const g = s.events.find((e) => e.t === "gain");
  assert.deepEqual({ ...g, seq: 0 }, { seq: 0, t: "gain", player: 0, gold: 0, keys: 2, reason: "Duchess" });
});

// ---------- random play ----------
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
    const card = shown[slot], a = { type: "buy", slot, faceDown, r: cell.r, c: cell.c };
    if (!faceDown) {
      if (card.alt && rng() < 0.5) a.alt = true;
      const effects = a.alt ? card.alt : card.ability;
      if (n > 2 && effects.some((ef) => ef.k === "per" && ef.from === "neighbor")) a.neighbor = pick([(pi + 1) % n, (pi + n - 1) % n]);
      const dc = effects.find((ef) => ef.k === "discard");
      if (dc) {
        const left = v.display[dc.loc].length - (dc.loc === v.messenger ? 1 : 0);
        if (left > 0) a.discard = Math.floor(rng() * left);
      }
    }
    act(s, who, a, rng);
    const ids = [...s.decks.castle, ...s.decks.village, ...s.display.castle, ...s.display.village, ...s.discards.castle, ...s.discards.village, ...s.players.flatMap((q) => q.tableau.map((e) => e.id))];
    assert.equal(new Set(ids).size, ids.length, "no card is duplicated");
    if (!s.closed.castle && !s.closed.village) assert.equal(ids.length, 78, "no card is lost");
    assert.ok(s.players.every((q) => q.gold >= 0 && q.keys >= 0));
    assert.ok(s.players.every((q) => q.tableau.length <= 9));
    for (const q of s.players) for (const e of q.tableau) {
      const purse = CARD[e.id].score.k === "purse" && !e.faceDown;
      assert.ok(purse ? e.gold >= 0 && e.gold <= CARD[e.id].score.cap : e.gold === 0, "gold only sits on face-up purses, within their limit");
    }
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
      for (const r of s.results) {
        const room = s.players[r.player].tableau.filter((e) => !e.faceDown && CARD[e.id].score.k === "purse").reduce((a, e) => a + CARD[e.id].score.cap - e.gold, 0);
        assert.ok(r.gold === 0 || room === 0, "leftover gold remains only when every purse is full");
      }
    }
  });
}

test("result: null until every player has nine cards, then places by points and loose gold", () => {
  const s = table(3);
  assert.equal(result(s), null);
  for (let round = 0; round < 9; round++) for (let p = 0; p < 3; p++) {
    assert.equal(result(s), null);
    down(s, p, 0, ...SNAKE[round]);
  }
  assert.equal(s.phase, "over");
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map((x) => x.players), [["id0"], ["id1"], ["id2"]]);
  assert.deepEqual(r.sides.flatMap((x, i) => (x.place === 1 ? [i] : [])), s.winners);
  act(s, "id0", { type: "rematch" });
  assert.equal(result(s), null);
});

test("result: a tie on points and gold shares a place; points beat gold", () => {
  assert.deepEqual(result(finalTurn([10, 10, 3], [3, 3, 3])).sides.map((x) => x.place), [1, 1, 3]);
  assert.deepEqual(result(finalTurn([1, 50], [4, 3])).sides.map((x) => x.place), [1, 2]);
  assert.deepEqual(result(finalTurn([10, 20], [3, 3])).sides.map((x) => x.place), [2, 1]);
});

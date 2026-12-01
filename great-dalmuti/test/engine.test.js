import test from "node:test";
import assert from "node:assert/strict";
import {
  createRoom, join, act, view, waitingOn, autoMove, deckFor, fullDeck, classOf, legalPlays, placeOptions, bestCards, result, JESTER,
} from "../src/engine.js";

const NAMES = ["Ana", "Ben", "Cai", "Dev", "Eli", "Fay", "Gus", "Hal"];
const seated = (n, seed = 7, opts = {}) => {
  const s = createRoom("TEST", NAMES[0], "p0", seed);
  for (let i = 1; i < n; i++) join(s, NAMES[i], "p" + i);
  act(s, "p0", { type: "opts", opts });
  act(s, "p0", { type: "start" });
  return s;
};
const dealt = (n, seed = 7, opts = {}) => {
  const s = seated(n, seed, opts);
  act(s, s.players[n - 1].id, { type: "deal" });
  return s;
};
const id = (s, i) => s.players[i].id;
// Skip the tax and revolution steps so a test can set hands by hand and begin play.
function playState(n, hands, opts = {}) {
  const s = seated(n, 3, { firstRevolution: true, ...opts });
  s.phase = "play"; s.hand = 2; s.turn = s.lead = 0; s.table = null; s.passes = 0; s.lastBy = null; s.out = [];
  s.hands = Object.fromEntries(s.players.map((p, i) => [p.id, [...hands[i]]]));
  s.inHand = s.players.map((p) => p.id);
  return s;
}
const hist = (cards) => cards.reduce((m, c) => ((m[c] = (m[c] ?? 0) + 1), m), {});

test("the deck holds 80 cards: rank r appears r times, plus two Jesters", () => {
  const d = fullDeck(), h = hist(d);
  assert.equal(d.length, 80);
  for (let r = 1; r <= 12; r++) assert.equal(h[r], r);
  assert.equal(h[JESTER], 2);
});

test("stripped decks: 4 players lose Peasants and Stonecutters (57), 5 lose Peasants (68), other counts keep 80", () => {
  assert.equal(deckFor(4, { stripped: true }).length, 57);
  assert.ok(!deckFor(4, { stripped: true }).some((c) => c === 11 || c === 12));
  assert.equal(deckFor(5, { stripped: true }).length, 68);
  assert.ok(!deckFor(5, { stripped: true }).includes(12));
  assert.ok(deckFor(5, { stripped: true }).includes(11));
  for (const n of [6, 7, 8]) assert.equal(deckFor(n, { stripped: true }).length, 80);
  assert.equal(deckFor(4, { stripped: false }).length, 80);
});

test("the deal gives out the whole deck, one card at a time from the Greater Dalmuti, for every table size", () => {
  for (let n = 4; n <= 8; n++) for (const stripped of [true, false]) {
    const s = dealt(n, 11 + n, { stripped, firstRevolution: true });
    const sizes = s.players.map((p) => s.hands[p.id].length), total = sizes.reduce((a, b) => a + b, 0);
    assert.equal(total, deckFor(n, { stripped }).length, `${n} players stripped=${stripped}`);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    // The extra cards go to the front of the table, because the deal starts with the Greater Dalmuti.
    const big = Math.max(...sizes);
    if (big !== Math.min(...sizes)) assert.equal(sizes[0], big);
    const all = s.players.flatMap((p) => s.hands[p.id]);
    assert.deepEqual(hist(all), hist(deckFor(n, { stripped })));
  }
});

test("hands are sorted and other seats see only a card count", () => {
  const s = dealt(5, 21, { firstRevolution: true });
  const v = view(s, id(s, 1), []);
  assert.deepEqual(v.myHand, [...s.hands[id(s, 1)]].sort((a, b) => a - b));
  assert.ok(v.players.every((p) => typeof p.cards === "number"));
  assert.ok(!JSON.stringify(v).includes(id(s, 2)));
});

test("class by seat: Greater and Lesser Dalmuti at the top, Peons at the bottom, Merchants between", () => {
  assert.deepEqual([0, 1, 2, 3].map((i) => classOf(i, 4)), ["Greater Dalmuti", "Lesser Dalmuti", "Lesser Peon", "Greater Peon"]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((i) => classOf(i, 7)), ["Greater Dalmuti", "Lesser Dalmuti", "Merchant", "Merchant", "Merchant", "Lesser Peon", "Greater Peon"]);
});

test("the opening draw seats the best card first, Jesters last, and ties draw again", () => {
  for (let seed = 1; seed < 60; seed++) {
    const s = seated(6, seed), first = s.draw.rounds[0];
    for (const a of first) for (const b of first) if (a.card < b.card) assert.ok(a.seat < b.seat, "a better first card never sits lower");
    assert.equal(s.players.length, 6);
    assert.equal(new Set(s.players.map((p) => p.id)).size, 6);
    assert.equal(s.phase, "deal");
  }
});

test("a tie in the opening draw is broken by drawing again", () => {
  let found = null;
  for (let seed = 1; seed < 400 && !found; seed++) { const s = seated(8, seed); if (s.draw.rounds.length > 1) found = s; }
  assert.ok(found, "some seed produces a tie");
  assert.ok(found.draw.rounds[1].length >= 2);
});

test("only the Greater Peon can deal", () => {
  const s = seated(5);
  assert.throws(() => act(s, id(s, 0), { type: "deal" }), /Greater Peon deals/);
  act(s, id(s, 4), { type: "deal" });
  assert.notEqual(s.phase, "deal");
});

// ----- taxation -----
function taxed(hands, opts = {}) {
  const n = hands.length, s = seated(n, 5, opts);
  act(s, id(s, n - 1), { type: "deal" });
  // Replace the dealt hands, then run the real tax step.
  s.hands = Object.fromEntries(s.players.map((p, i) => [p.id, [...hands[i]]]));
  if (s.phase === "revolution") act(s, s.revo.id, { type: "revolution", call: false });
  return s;
}

test("taxation: the Dalmuti hands over any two cards and gets the Peon's two best; Lesser swaps one", () => {
  const hands = [[3, 6, 6, 7, 9, 9, 9, 10, 10], [2, 5, 8, 9, 12], [4, 4, 4, 11], [7, 7, 7, 12], [JESTER, 2, 4, 6, 7, 12]];
  const s = taxed(hands, { stripped: false });
  assert.equal(s.phase, "tax");
  assert.deepEqual(waitingOn(s).sort(), [id(s, 0), id(s, 1)].sort());
  assert.throws(() => act(s, id(s, 0), { type: "tax", cards: [10] }), /exactly 2/);
  assert.throws(() => act(s, id(s, 0), { type: "tax", cards: [1, 2] }), /do not hold/);
  assert.throws(() => act(s, id(s, 2), { type: "tax", cards: [4] }), /do not give/);
  act(s, id(s, 0), { type: "tax", cards: [10, 10] });
  assert.equal(s.phase, "tax", "waits for the Lesser Dalmuti too");
  act(s, id(s, 1), { type: "tax", cards: [12] });
  assert.equal(s.phase, "play");
  // Greater Peon (seat 4) gave the Archbishop and Baroness style best cards: 2 and 4.
  assert.deepEqual(s.hands[id(s, 0)], [2, 3, 4, 6, 6, 7, 9, 9, 9]);
  assert.deepEqual(s.hands[id(s, 4)], [JESTER, 6, 7, 10, 10, 12].sort((a, b) => a - b));
  // Lesser Peon (seat 3) gave the best single card (7) and got the 12.
  assert.deepEqual(s.hands[id(s, 1)], [2, 5, 7, 8, 9]);
  assert.deepEqual(s.hands[id(s, 3)], [7, 7, 12, 12]);
  assert.equal(s.taxLog.length, 2);
  assert.deepEqual(s.taxLog[0].back, [2, 4]);
});

test("taxation treats the Jester as the worst card, so a Peon with Jesters keeps them", () => {
  assert.deepEqual(bestCards([JESTER, JESTER, 12, 11], 2), [11, 12]);
  assert.deepEqual(bestCards([JESTER, 12], 1), [12]);
});

test("a Peon holding a Jester hands over the two best cards and keeps the Jester", () => {
  const hands = [[1, 1, 5, 9, 12], [3, 3, 8, 8, 9], [6, 6, 6, 6, 7], [5, 5, 12, 12, 12], [JESTER, 1, 2, 12, 12]];
  const s = taxed(hands, { stripped: false });
  act(s, id(s, 0), { type: "tax", cards: [12, 9] });
  act(s, id(s, 1), { type: "tax", cards: [9] });
  assert.deepEqual(s.hands[id(s, 4)], [9, 12, 12, 12, JESTER].sort((a, b) => a - b));
  assert.deepEqual(s.hands[id(s, 0)], [1, 1, 1, 2, 5]);
});

test("without a Jester in hand a Dalmuti may not hand one over", () => {
  const hands = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 9, 9], [10, 10, 10], [11, 11, 11]];
  const s = taxed(hands, { stripped: false });
  assert.throws(() => act(s, id(s, 0), { type: "tax", cards: [JESTER, 4] }), /do not hold/);
});

// ----- revolution -----
function withJesters(seatIndex, n, seed, opts = {}) {
  for (let sd = seed; sd < seed + 3000; sd++) {
    const s = seated(n, sd, opts);
    act(s, id(s, n - 1), { type: "deal" });
    if (s.phase === "revolution" && seatOf(s, s.revo.id) === seatIndex) return s;
  }
  return null;
}
const seatOf = (s, pid) => s.players.findIndex((p) => p.id === pid);

test("a player dealt both Jesters may call a revolution: no tax, same seats, the Dalmuti leads", () => {
  const s = withJesters(2, 5, 1, { stripped: false });
  assert.ok(s, "found a deal where a Merchant holds both Jesters");
  const before = s.players.map((p) => p.id), hand = [...s.hands[s.revo.id]];
  assert.equal(waitingOn(s)[0], s.revo.id);
  assert.throws(() => act(s, id(s, 0), { type: "revolution", call: true }), /holding both Jesters/);
  act(s, s.revo.id, { type: "revolution", call: true });
  assert.equal(s.phase, "play");
  assert.equal(s.revolution, "revolution");
  assert.deepEqual(s.players.map((p) => p.id), before);
  assert.deepEqual(s.hands[before[2]], hand, "no cards moved");
  assert.equal(s.turn, 0);
});

test("declining a revolution leads to taxation", () => {
  const s = withJesters(2, 5, 1, { stripped: false });
  act(s, s.revo.id, { type: "revolution", call: false });
  assert.equal(s.phase, "tax");
});

test("greater revolution: the Greater Peon with both Jesters swaps every seat with its opposite", () => {
  const s = withJesters(5, 6, 1, { stripped: false });
  assert.ok(s, "found a deal where the Greater Peon holds both Jesters");
  const ids = s.players.map((p) => p.id), hands = Object.fromEntries(ids.map((x) => [x, [...s.hands[x]]]));
  act(s, s.revo.id, { type: "revolution", call: true });
  assert.equal(s.phase, "play");
  assert.equal(s.revolution, "greater");
  assert.deepEqual(s.players.map((p) => p.id), [...ids].reverse());
  assert.equal(classOf(0, 6), "Greater Dalmuti");
  assert.equal(s.players[0].id, ids[5], "the old Greater Peon is now the Greater Dalmuti");
  for (const x of ids) assert.deepEqual(s.hands[x], hands[x]);
  assert.equal(s.turn, 0);
  assert.equal(waitingOn(s)[0], ids[5]);
});

test("first deal revolution: no tax on hand one, tax from hand two", () => {
  const s = dealt(5, 9, { firstRevolution: true, stripped: false, scoring: false });
  if (s.phase === "revolution") act(s, s.revo.id, { type: "revolution", call: false });
  assert.equal(s.phase, "play");
  assert.equal(s.revolution, "first");
  assert.equal(s.taxLog, null);
  let guard = 0;
  while (s.phase === "play" && guard++ < 3000) act(s, s.players[s.turn].id, autoMove(s, s.players[s.turn].id));
  act(s, s.players[4].id, { type: "deal" });
  assert.ok(s.phase === "tax" || s.phase === "revolution", `hand two starts with taxation, got ${s.phase}`);
});

test("first deal revolution still lets the Greater Peon call a greater revolution", () => {
  const s = withJesters(5, 6, 1, { stripped: false, firstRevolution: true });
  assert.ok(s);
  assert.equal(s.phase, "revolution");
  act(s, s.revo.id, { type: "revolution", call: true });
  assert.equal(s.revolution, "greater");
});

test("first deal revolution: a non-Peon with both Jesters is not asked", () => {
  for (let sd = 1; sd < 3000; sd++) {
    const s = seated(5, sd, { firstRevolution: true, stripped: false });
    act(s, id(s, 4), { type: "deal" });
    const holder = s.players.findIndex((p) => s.hands[p.id].filter((c) => c === JESTER).length === 2);
    if (holder >= 0 && holder !== 4) { assert.equal(s.phase, "play"); return; }
  }
  assert.fail("no such deal found");
});

// ----- play -----
const P = (rank, natural, jesters = 0) => ({ type: "play", rank, natural, jesters });

test("lead a set, top it with the same number of better-ranked cards", () => {
  const s = playState(4, [[5, 5, 9], [4, 4, 5, 5, 7, 7], [3, 3, 3, 12], [6, 6, 10]]);
  act(s, id(s, 0), P(5, 2));
  assert.deepEqual(s.table, { rank: 5, n: 2, natural: 2, jesters: 0, seat: 0 });
  assert.throws(() => act(s, id(s, 2), P(3, 3)), /not your turn/);
  assert.throws(() => act(s, id(s, 1), P(7, 2)), /does not top/);
  assert.throws(() => act(s, id(s, 1), P(4, 1)), /exactly 2/);
  assert.throws(() => act(s, id(s, 1), P(5, 2)), /does not top/, "an equal rank does not top");
  act(s, id(s, 1), P(4, 2));
  assert.equal(s.turn, 2);
});

test("the leader cannot pass, and only the cards you hold can be played", () => {
  const s = playState(4, [[5, 9], [4], [3], [6]]);
  assert.throws(() => act(s, id(s, 0), { type: "pass" }), /must play/);
  assert.throws(() => act(s, id(s, 0), P(5, 2)), /do not hold/);
  assert.throws(() => act(s, id(s, 0), P(4, 1)), /do not hold/);
  assert.throws(() => act(s, id(s, 0), P(13, 0, 1)), /do not hold/);
});

test("a round ends when everyone else has passed; the last player to play leads", () => {
  const s = playState(4, [[5, 9, 9], [4, 7], [3, 11], [6, 10]]);
  act(s, id(s, 0), P(9, 1));
  act(s, id(s, 1), P(7, 1));
  act(s, id(s, 2), { type: "pass" });
  act(s, id(s, 3), { type: "pass" });
  assert.equal(s.table.rank, 7, "still two passes to go");
  act(s, id(s, 0), { type: "pass" });
  assert.equal(s.table, null, "round over");
  assert.equal(s.turn, 1);
  assert.equal(s.lead, 1);
  assert.equal(s.roundSeq, 1);
});

test("a pass does not lock you out: you may top later in the same round", () => {
  const s = playState(4, [[5, 9, 9], [4, 7], [3, 11], [6, 10]]);
  act(s, id(s, 0), P(9, 1));
  act(s, id(s, 1), { type: "pass" });
  act(s, id(s, 2), { type: "pass" });
  act(s, id(s, 3), P(6, 1));
  act(s, id(s, 0), P(5, 1));
  act(s, id(s, 1), P(4, 1));
  assert.equal(s.table.rank, 4);
  assert.equal(s.passes, 0);
});

test("Jesters: wild in a set, rank 13 alone", () => {
  const s = playState(4, [[6, 6, JESTER, 9], [3, 3, 3, 12], [2, 8], [5, 10]]);
  act(s, id(s, 0), P(6, 2, 1));
  assert.deepEqual([s.table.n, s.table.rank, s.table.jesters], [3, 6, 1]);
  assert.deepEqual(s.hands[id(s, 0)], [9]);
  act(s, id(s, 1), P(3, 3));
  assert.equal(s.table.rank, 3);
});

test("a Jester alone counts as 13: it cannot top a single Peasant, and any single card tops it", () => {
  const s = playState(4, [[JESTER, 9], [12, 11], [5], [4]]);
  act(s, id(s, 0), P(13, 0, 1));
  assert.equal(s.table.rank, 13);
  act(s, id(s, 1), P(12, 1));
  assert.equal(s.table.rank, 12, "a Peasant tops a lone Jester");
  assert.throws(() => act(s, id(s, 2), P(13, 0, 1)), /do not hold/);
  const t = playState(4, [[JESTER, 9], [12, 11], [5, JESTER], [4]]);
  act(t, id(t, 0), P(9, 1));
  act(t, id(t, 1), { type: "pass" });
  assert.throws(() => act(t, id(t, 2), P(13, 0, 1)), /does not top/);
});

test("a Jester with one natural card is a pair of that rank, not a lone 13", () => {
  const s = playState(4, [[7, JESTER, 12], [6, 6, 11], [5, 5, 10], [4, 4, 9]]);
  act(s, id(s, 0), P(7, 1, 1));
  assert.deepEqual([s.table.rank, s.table.n, s.table.jesters], [7, 2, 1]);
  assert.deepEqual(s.hands[id(s, 0)], [12]);
  assert.throws(() => act(s, id(s, 1), P(11, 1)), /exactly 2/);
  act(s, id(s, 1), P(6, 2));
  assert.equal(s.table.rank, 6);
});

test("a set must be one rank: jester only stands in, and a second Jester can join", () => {
  const s = playState(4, [[JESTER, JESTER, 8, 8], [9, 9, 9], [2], [1]]);
  assert.throws(() => act(s, id(s, 0), { type: "play", rank: 13, natural: 1, jesters: 1 }), /Jesters stand in/);
  assert.throws(() => act(s, id(s, 0), { type: "play", rank: 8, natural: 0, jesters: 2 }), /Jesters stand in/);
  act(s, id(s, 0), P(8, 2, 2));
  assert.equal(s.table.n, 4);
  assert.equal(s.hands[id(s, 0)].length, 0);
  assert.equal(s.out[0], id(s, 0));
});

test("two Jesters alone make a pair of rank 13", () => {
  const s = playState(4, [[JESTER, JESTER, 8], [9, 9], [2], [1]]);
  act(s, id(s, 0), P(13, 0, 2));
  assert.deepEqual([s.table.n, s.table.rank], [2, 13]);
  act(s, id(s, 1), P(9, 2));
  assert.equal(s.table.rank, 9);
});

test("a longer set cannot top a shorter one, and a set bigger than the lead cannot be partly played", () => {
  const s = playState(4, [[9, 9, 9, 9, 3], [8, 8, 8, 8, 8], [5, 5, 5], [6]]);
  act(s, id(s, 0), P(9, 4));
  assert.throws(() => act(s, id(s, 1), P(8, 5)), /exactly 4/);
  act(s, id(s, 1), P(8, 4));
  assert.equal(s.hands[id(s, 1)].length, 1);
});

test("going out: the first out leads nothing special; if nobody tops it the lead passes clockwise to a player with cards", () => {
  const s = playState(5, [[4], [2, 9], [7, 12], [5, 5], [1, 8]]);
  // Mirror the rulebook example: seat 0 goes out on a single, nobody tops, the lead moves to the next player with cards.
  act(s, id(s, 0), P(4, 1));
  assert.deepEqual(s.out, [id(s, 0)]);
  assert.equal(s.turn, 1);
  act(s, id(s, 1), P(2, 1));
  act(s, id(s, 2), { type: "pass" });
  act(s, id(s, 3), { type: "pass" });
  act(s, id(s, 4), P(1, 1));
  act(s, id(s, 1), { type: "pass" });
  act(s, id(s, 2), { type: "pass" });
  act(s, id(s, 3), { type: "pass" });
  assert.equal(s.table, null);
  assert.equal(s.lead, 4);
  assert.equal(s.turn, 4);
});

test("the rulebook going-out example: Anton goes out on the Dalmuti, so the lead passes to the next player with cards", () => {
  // Order: Amity(0) Cherise(1) Dana(2) Sondra(3) Anton(4). Anton plays his last card and nobody can top a 1.
  const s = playState(5, [[4], [6, 6], [9], [2, 12, 12], [1]]);
  act(s, id(s, 0), P(4, 1));
  act(s, id(s, 1), { type: "pass" });
  act(s, id(s, 2), { type: "pass" });
  act(s, id(s, 3), P(2, 1));
  act(s, id(s, 4), P(1, 1));
  assert.deepEqual(s.out, [id(s, 0), id(s, 4)]);
  act(s, id(s, 1), { type: "pass" });
  act(s, id(s, 2), { type: "pass" });
  act(s, id(s, 3), { type: "pass" });
  assert.equal(s.table, null);
  assert.equal(s.turn, 1, "the next player after Anton who still has cards, wrapping past the empty seat");
});

test("the last player holding cards is the Greater Peon, and the hand ends at once", () => {
  const s = playState(4, [[3], [2], [1], [4, 9]]);
  const ids = s.players.map((p) => p.id);
  act(s, ids[0], P(3, 1));
  act(s, ids[1], P(2, 1));
  assert.equal(s.phase, "play");
  act(s, ids[2], P(1, 1));
  assert.equal(s.phase, "deal");
  assert.deepEqual(s.results.order.map((r) => r.id), ids);
  assert.deepEqual(s.results.order.map((r) => r.points), [3, 2, 1, 0]);
  assert.equal(s.hand, 3);
});

// ----- end of hand, scoring, classes -----
test("scoring in a five-player hand: 4, 3, 2, 1, 0 points; classes follow the finishing order", () => {
  const s = playState(5, [[5], [4], [3], [2], [1]], { scoring: true, hands: 3 });
  const ids = s.players.map((p) => p.id);
  // Everyone has one card: seat 0 leads a 5 and the others top it in turn until all but the last are out.
  act(s, ids[0], P(5, 1)); // out 1st with 5? leader plays the Abbess and goes out
  act(s, ids[1], P(4, 1));
  act(s, ids[2], P(3, 1));
  act(s, ids[3], P(2, 1));
  assert.equal(s.phase, "deal");
  assert.deepEqual(s.results.order.map((r) => r.points), [4, 3, 2, 1, 0]);
  assert.deepEqual(s.players.map((p) => p.id), [ids[0], ids[1], ids[2], ids[3], ids[4]]);
  assert.equal(s.hand, 3);
  assert.deepEqual(Object.values(s.scores).sort(), [0, 1, 2, 3, 4]);
});

test("the winner of the hand becomes the Greater Dalmuti and the last out the Greater Peon; the lead passes to a player with cards", () => {
  const s = playState(4, [[7], [3, 4], [1], [9]], { scoring: false });
  const ids = s.players.map((p) => p.id);
  act(s, ids[0], P(7, 1));
  act(s, ids[1], P(3, 1));
  act(s, ids[2], P(1, 1));
  assert.deepEqual(s.out, [ids[0], ids[2]]);
  act(s, ids[3], { type: "pass" });
  act(s, ids[1], { type: "pass" });
  assert.equal(s.table, null);
  assert.equal(s.turn, 3, "seat 2 went out on an unbeaten 1, so the lead passes to the next player with cards");
  act(s, ids[3], P(9, 1));
  assert.equal(s.phase, "deal");
  assert.deepEqual(s.players.map((p) => p.id), [ids[0], ids[2], ids[3], ids[1]]);
  assert.equal(classOf(0, 4), "Greater Dalmuti");
  assert.equal(s.players[3].id, ids[1], "the last player out deals next time as the Greater Peon");
  assert.deepEqual(waitingOn(s), [ids[1]]);
});

test("scoring is optional and the game ends after the chosen number of hands with the highest total winning", () => {
  const s = seated(4, 31, { scoring: true, hands: 3, stripped: false, firstRevolution: true });
  for (let hand = 1; hand <= 3; hand++) {
    assert.equal(s.phase, "deal");
    act(s, s.players[3].id, { type: "deal" });
    if (s.phase === "revolution") act(s, s.revo.id, { type: "revolution", call: false });
    if (s.phase === "tax") { for (const p of s.tax.pairs) act(s, p.from, { type: "tax", cards: autoMove(s, p.from).cards }); }
    let guard = 0;
    while (s.phase === "play" && guard++ < 2000) act(s, s.players[s.turn].id, autoMove(s, s.players[s.turn].id));
  }
  assert.equal(s.phase, "over");
  assert.equal(s.hand, 3);
  const totals = s.final.order.map((r) => r.total);
  assert.deepEqual(totals, [...totals].sort((a, b) => b - a));
  assert.ok(s.final.winners.length >= 1);
  assert.equal(totals.reduce((a, b) => a + b, 0), 3 * (3 + 2 + 1 + 0));
});

test("without scoring the game runs until the host finishes it", () => {
  const s = seated(4, 31, { scoring: false, hands: 3, firstRevolution: true });
  for (let hand = 1; hand <= 4; hand++) {
    act(s, s.players[3].id, { type: "deal" });
    if (s.phase === "revolution") act(s, s.revo.id, { type: "revolution", call: false });
    if (s.phase === "tax") for (const p of s.tax.pairs) act(s, p.from, { type: "tax", cards: autoMove(s, p.from).cards });
    let guard = 0;
    while (s.phase === "play" && guard++ < 2000) act(s, s.players[s.turn].id, autoMove(s, s.players[s.turn].id));
    assert.equal(s.phase, "deal");
  }
  assert.throws(() => act(s, s.players.find((p) => p.id !== "p0").id, { type: "finish" }), /Only the host/);
  act(s, "p0", { type: "finish" });
  assert.equal(s.phase, "over");
  assert.deepEqual(s.final.winners, [s.players[0].id]);
});

// ----- joining a game in progress -----
test("a newcomer waits for the next deal and then sits among the Merchants", () => {
  const s = seated(5, 41, { firstRevolution: true, scoring: false });
  act(s, s.players[4].id, { type: "deal" });
  if (s.phase === "revolution") act(s, s.revo.id, { type: "revolution", call: false });
  join(s, "Newcomer", "late");
  assert.equal(s.players.length, 5);
  assert.equal(s.pending.length, 1);
  assert.equal(view(s, "late", []).pendingYou, true);
  assert.throws(() => act(s, "late", { type: "pass" }), /next deal/);
  let guard = 0;
  while (s.phase === "play" && guard++ < 2000) act(s, s.players[s.turn].id, autoMove(s, s.players[s.turn].id));
  assert.equal(s.phase, "deal");
  // With five seated players there are two Merchant gaps, so the Greater Dalmuti chooses.
  assert.ok(s.placing, "the Greater Dalmuti picks");
  assert.deepEqual(s.placing.options, placeOptions(5));
  assert.deepEqual(waitingOn(s), [s.players[0].id]);
  assert.throws(() => act(s, s.players[4].id, { type: "deal" }), /newcomer/);
  assert.throws(() => act(s, s.players[1].id, { type: "place", index: 2 }), /Greater Dalmuti picks/);
  assert.throws(() => act(s, s.players[0].id, { type: "place", index: 5 }), /not a Merchant/);
  act(s, s.players[0].id, { type: "place", index: 3 });
  assert.equal(s.players.length, 6);
  assert.equal(s.players[3].id, "late");
  assert.equal(classOf(3, 6), "Merchant");
  assert.equal(s.scores.late, 0);
  act(s, s.players[5].id, { type: "deal" });
  assert.equal(Object.keys(s.hands).length, 6);
});

test("with a single Merchant gap the newcomer is seated automatically", () => {
  const s = seated(4, 41, { firstRevolution: true });
  join(s, "Late", "late");
  assert.equal(s.players.length, 5, "joined straight away between hands");
  assert.equal(s.players[2].id, "late");
});

test("the table holds at most eight players, and names are unique", () => {
  const s = createRoom("TEST", "Ana", "p0", 1);
  for (let i = 1; i < 8; i++) join(s, "P" + i, "q" + i);
  assert.throws(() => join(s, "Extra", "x"), /full/);
  const t = createRoom("TEST", "Ana", "p0", 1);
  assert.throws(() => join(t, "ana", "x"), /taken/);
});

test("the host needs four players to start and only the host may change settings", () => {
  const s = createRoom("TEST", "Ana", "p0", 1);
  join(s, "Ben", "p1"); join(s, "Cai", "p2");
  assert.throws(() => act(s, "p0", { type: "start" }), /at least 4/);
  assert.throws(() => act(s, "p1", { type: "opts", opts: { scoring: false } }), /Only the host/);
  assert.throws(() => act(s, "p0", { type: "opts", opts: { hands: 4 } }), /Pick 3/);
  act(s, "p0", { type: "opts", opts: { hands: 10, exchange: true } });
  assert.deepEqual([s.opts.hands, s.opts.exchange], [10, true]);
});

// ----- merchant exchange -----
test("merchant exchange: the top Merchant swaps one card blindly with another Merchant", () => {
  const hands = [[1, 1, 5, 9], [2, 2, 6, 10], [3, 3, 7, 11], [4, 4, 8, 12], [5, 5, 9, 12], [6, 7, 8, 12]].map((h) => h);
  const s = taxed(hands, { stripped: false, exchange: true, firstRevolution: false });
  assert.equal(s.phase, "tax");
  assert.ok(s.tax.merchant);
  assert.equal(s.tax.merchant.from, id(s, 2));
  assert.throws(() => act(s, id(s, 3), { type: "exchange", target: 2, card: 4 }), /cannot exchange/);
  assert.throws(() => act(s, id(s, 2), { type: "exchange", target: 0, card: 3 }), /another Merchant/);
  assert.throws(() => act(s, id(s, 2), { type: "exchange", target: 3, card: 9 }), /do not hold/);
  act(s, id(s, 2), { type: "exchange", target: 3, card: 3 });
  act(s, id(s, 0), { type: "tax", cards: [9, 5] });
  assert.equal(s.phase, "tax");
  act(s, id(s, 1), { type: "tax", cards: [10] });
  assert.equal(s.phase, "play");
  const m = s.taxLog.find((e) => e.kind === "merchant");
  assert.ok(m);
  assert.equal(m.give[0], 3);
  assert.ok([4, 4, 8, 12].includes(m.back[0]));
  assert.equal(s.hands[id(s, 2)].length, 4);
  assert.equal(s.hands[id(s, 3)].length, 4);
  assert.ok(s.hands[id(s, 3)].includes(3));
  // Other seats never see the cards a pair of Merchants swapped.
  const other = view(s, id(s, 5), []).taxLog.find((e) => e.kind === "merchant");
  assert.deepEqual(other.give, [0]);
});

test("the Merchant may decline the exchange, and the step needs two Merchants", () => {
  const hands = [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5], [6, 7]];
  const s = taxed(hands, { stripped: false, exchange: true });
  act(s, id(s, 2), { type: "exchange", target: null });
  act(s, id(s, 0), { type: "tax", cards: [1, 1] });
  act(s, id(s, 1), { type: "tax", cards: [2] });
  assert.equal(s.phase, "play");
  assert.ok(!s.taxLog.some((e) => e.kind === "merchant"));
  const five = taxed([[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]], { stripped: false, exchange: true });
  assert.equal(five.tax.merchant, null, "five players have a single Merchant");
});

// ----- auto-play for a seat that is away -----
test("an away player is passed on a top, or leads their worst single card", () => {
  const s = playState(4, [[5, 9, JESTER], [4], [3], [6]]);
  assert.deepEqual(autoMove(s, id(s, 0)), { type: "play", rank: 9, natural: 1, jesters: 0 });
  act(s, id(s, 0), autoMove(s, id(s, 0)));
  assert.deepEqual(autoMove(s, id(s, 1)), { type: "pass" });
  const j = playState(4, [[JESTER], [4], [3], [6]]);
  assert.deepEqual(autoMove(j, id(j, 0)), { type: "play", rank: 13, natural: 0, jesters: 1 });
});

test("a whole game played only by auto moves finishes with legal state at every size", () => {
  for (let n = 4; n <= 8; n++) {
    const s = seated(n, 100 + n, { scoring: true, hands: 3, exchange: true });
    let steps = 0;
    while (s.phase !== "over" && steps++ < 20000) {
      const w = waitingOn(s);
      assert.ok(w.length, `someone is always awaited in ${s.phase}`);
      act(s, w[0], autoMove(s, w[0]));
      const all = s.players.flatMap((p) => s.hands[p.id] ?? []);
      if (s.phase === "play" || s.phase === "tax") assert.ok(all.length <= deckFor(n, s.opts).length);
    }
    assert.equal(s.phase, "over", `${n} players finished`);
    assert.equal(s.hand, 3);
  }
});

test("legalPlays lists exactly the sets that top the table", () => {
  const hand = [3, 3, 6, 6, 6, JESTER];
  const top = legalPlays(hand, { rank: 8, n: 2 });
  assert.deepEqual(top.map((p) => `${p.rank}:${p.natural}+${p.jesters}`).sort(), ["3:1+1", "3:2+0", "6:1+1", "6:2+0"].sort());
  assert.deepEqual(legalPlays(hand, { rank: 12, n: 1 }).map((p) => `${p.rank}:${p.natural}`).sort(), ["3:1", "6:1"]);
  assert.deepEqual(legalPlays([JESTER, JESTER], { rank: 13, n: 1 }), []);
  assert.ok(legalPlays([JESTER], null).some((p) => p.rank === 13));
});

test("no card appears or vanishes during play", () => {
  const s = seated(6, 77, { firstRevolution: true });
  act(s, s.players[5].id, { type: "deal" });
  if (s.phase === "revolution") act(s, s.revo.id, { type: "revolution", call: false });
  const total = () => s.players.reduce((k, p) => k + s.hands[p.id].length, 0);
  let played = 0, guard = 0;
  const before = total();
  while (s.phase === "play" && guard++ < 3000) {
    const pid = s.players[s.turn].id, h0 = total();
    act(s, pid, autoMove(s, pid));
    played += h0 - total();
  }
  const left = s.inHand.reduce((k, pid) => k + s.hands[pid].length, 0);
  assert.equal(played + left, before);
  assert.equal(s.phase, "deal");
});

test("result is null mid-game, then ranks by total with the game's own winners first", () => {
  const s = seated(4, 31, { scoring: true, hands: 3, stripped: false, firstRevolution: true });
  assert.equal(result(s), null);
  for (let hand = 1; hand <= 3; hand++) {
    act(s, s.players[3].id, { type: "deal" });
    if (s.phase === "revolution") act(s, s.revo.id, { type: "revolution", call: false });
    if (s.phase === "tax") for (const p of s.tax.pairs) act(s, p.from, { type: "tax", cards: autoMove(s, p.from).cards });
    let guard = 0;
    while (s.phase === "play" && guard++ < 2000) act(s, s.players[s.turn].id, autoMove(s, s.players[s.turn].id));
    if (hand < 3) assert.equal(result(s), null);
  }
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.deepEqual(r.sides.filter((x) => x.place === 1).map((x) => x.players[0]).sort(), [...s.final.winners].sort());
  assert.equal(r.sides.length, 4);
});

test("result without scoring puts only the first seat in first place", () => {
  const s = seated(4, 31, { scoring: false, hands: 3, firstRevolution: true });
  act(s, s.players[3].id, { type: "deal" });
  if (s.phase === "revolution") act(s, s.revo.id, { type: "revolution", call: false });
  if (s.phase === "tax") for (const p of s.tax.pairs) act(s, p.from, { type: "tax", cards: autoMove(s, p.from).cards });
  let guard = 0;
  while (s.phase === "play" && guard++ < 2000) act(s, s.players[s.turn].id, autoMove(s, s.players[s.turn].id));
  act(s, "p0", { type: "finish" });
  const r = result(s), first = r.sides.filter((x) => x.place === 1);
  assert.deepEqual(first.map((x) => x.players[0]), [s.players[0].id]);
  assert.ok(r.sides.every((x) => x.place >= 1 && x.place <= 4));
});

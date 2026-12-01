import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, tick, view, waitingOn, result, COUNTDOWN, IDLE } from "../src/engine.js";
import { cardId, deckCards, deckOf, colorOf, valueOf, fitsDutch, fitsPost, dutchTarget } from "../public/rules.js";

const R = 0, B = 1, Y = 2, G = 3;
const rng = (seed = 7) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const T0 = 1_000_000;

function table(n, { target } = {}) {
  const s = createRoom("ABCD", "P0", "p0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "p" + i);
  if (target) act(s, "p0", { type: "opts", target }, { now: T0 });
  return s;
}
const online = (s) => s.players.map((p) => p.id);
function started(n, opts) {
  const s = table(n, opts);
  act(s, "p0", { type: "start" }, { now: T0, rng: rng(), online: online(s) });
  tick(s, T0 + COUNTDOWN);
  return s;
}
const at = T0 + COUNTDOWN + 10;
const play = (s, id, m) => act(s, id, { type: "play", ...m }, { now: at });
const P = (s, i) => s.players[i];
// Lays out one player's piles by hand: arrays are bottom first, top last.
function lay(s, i, { blitz, posts, wood = [], hand = [] }) { Object.assign(P(s, i), { blitz, posts, wood, hand }); }

test("a deck is 40 cards: 1 to 10 in each of four colours", () => {
  const d = deckCards(3);
  assert.equal(new Set(d).size, 40);
  assert.ok(d.every((c) => deckOf(c) === 3));
  for (let c = 0; c < 4; c++) assert.deepEqual(d.filter((x) => colorOf(x) === c).map(valueOf), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test("Dutch piles climb by one in one colour; Post piles fall by one and alternate boy and girl", () => {
  assert.ok(fitsDutch(cardId(0, R, 1), null));
  assert.ok(!fitsDutch(cardId(0, R, 2), null));
  assert.ok(fitsDutch(cardId(5, R, 4), cardId(2, R, 3)), "any deck may build on any pile");
  assert.ok(!fitsDutch(cardId(0, B, 4), cardId(0, R, 3)));
  assert.ok(!fitsDutch(cardId(0, R, 5), cardId(0, R, 3)));
  assert.ok(fitsPost(cardId(0, Y, 6), cardId(0, R, 7)), "girl on boy");
  assert.ok(fitsPost(cardId(0, B, 6), cardId(0, G, 7)), "boy on girl");
  assert.ok(!fitsPost(cardId(0, B, 6), cardId(0, R, 7)), "boy on boy");
  assert.ok(!fitsPost(cardId(0, Y, 5), cardId(0, R, 7)));
});

test("two players get five Post piles, ten Blitz cards and 25 in hand, from the first set", () => {
  const s = started(2);
  for (const p of s.players) {
    assert.equal(p.posts.length, 5);
    assert.ok(p.posts.every((x) => x.length === 1));
    assert.equal(p.blitz.length, 10);
    assert.equal(p.hand.length, 25);
    assert.equal(p.wood.length, 0);
    const all = [...p.blitz, ...p.posts.flat(), ...p.hand];
    assert.deepEqual([...all].sort((a, b) => a - b), deckCards(p.deck));
  }
  assert.deepEqual(s.players.map((p) => p.deck), [0, 1]);
});

test("four players play one set with three Post piles; five to eight add the second set", () => {
  const four = started(4);
  assert.deepEqual(four.players.map((p) => p.deck), [0, 1, 2, 3]);
  assert.ok(four.players.every((p) => p.posts.length === 3 && p.hand.length === 27));
  const five = started(5);
  assert.deepEqual(five.players.map((p) => p.deck), [0, 1, 2, 3, 4]);
  const eight = started(8);
  assert.deepEqual(eight.players.map((p) => p.deck), [0, 1, 2, 3, 4, 5, 6, 7]);
  const cards = eight.players.flatMap((p) => [...p.blitz, ...p.posts.flat(), ...p.hand]);
  assert.equal(new Set(cards).size, 320, "eight distinct decks, no card twice");
  assert.equal(view(eight, "p0", online(eight), at).sets, 2);
  assert.equal(view(four, "p0", online(four), at).sets, 1);
});

test("a 1 starts a new Dutch pile and an emptied Post pile refills from the Blitz pile", () => {
  const s = started(2);
  lay(s, 0, { blitz: [cardId(0, G, 9), cardId(0, B, 8)], posts: [[cardId(0, R, 1)], [cardId(0, Y, 7)], [cardId(0, R, 5)], [cardId(0, G, 4)], [cardId(0, B, 3)]] });
  play(s, "p0", { card: cardId(0, R, 1), from: "post", fi: 0, to: "dutch", ti: null });
  assert.equal(s.piles.length, 1);
  assert.deepEqual(s.piles[0].cards, [cardId(0, R, 1)]);
  assert.deepEqual(P(s, 0).posts[0], [cardId(0, B, 8)]);
  assert.deepEqual(P(s, 0).blitz, [cardId(0, G, 9)]);
});

test("simultaneous plays on one Dutch pile: the first to reach the server wins, the second bounces untouched", () => {
  const s = started(3);
  lay(s, 0, { blitz: [cardId(0, G, 9), cardId(0, R, 1)], posts: [[cardId(0, Y, 7)], [cardId(0, B, 5)], [cardId(0, G, 4)]] });
  lay(s, 1, { blitz: [cardId(1, G, 9), cardId(1, R, 2)], posts: [[cardId(1, Y, 7)], [cardId(1, B, 5)], [cardId(1, G, 4)]] });
  lay(s, 2, { blitz: [cardId(2, G, 9), cardId(2, R, 2)], posts: [[cardId(2, Y, 7)], [cardId(2, B, 5)], [cardId(2, G, 4)]] });
  play(s, "p0", { card: cardId(0, R, 1), from: "blitz", to: "dutch", ti: null });
  const pile = s.piles[0].id;
  play(s, "p1", { card: cardId(1, R, 2), from: "blitz", to: "dutch", ti: pile });
  const before = { ...structuredClone(P(s, 2)), lastAt: 0 };
  assert.throws(() => play(s, "p2", { card: cardId(2, R, 2), from: "blitz", to: "dutch", ti: pile }), /Too slow/);
  assert.deepEqual({ ...P(s, 2), lastAt: 0 }, before, "the loser keeps the card");
  assert.deepEqual(s.piles[0].cards, [cardId(0, R, 1), cardId(1, R, 2)]);
});

test("stale or illegal moves are rejected", () => {
  const s = started(2);
  lay(s, 0, { blitz: [cardId(0, G, 9), cardId(0, R, 3)], posts: [[cardId(0, Y, 7)], [cardId(0, B, 5)], [cardId(0, G, 4)], [cardId(0, R, 9)], [cardId(0, Y, 9)]] });
  assert.throws(() => play(s, "p0", { card: cardId(0, R, 3), from: "blitz", to: "dutch", ti: null }), /Only a 1/);
  assert.throws(() => play(s, "p0", { card: cardId(0, Y, 7), from: "blitz", to: "dutch", ti: null }), /no longer on top/);
  assert.throws(() => play(s, "p0", { card: cardId(0, R, 3), from: "blitz", to: "post", ti: 1 }), /Post piles go down/);
  assert.throws(() => play(s, "p1", { card: cardId(0, R, 3), from: "blitz", to: "dutch", ti: null }), /no longer on top|Only a 1/, "you cannot play another player's cards");
});

test("plays wait for the countdown", () => {
  const s = table(2);
  act(s, "p0", { type: "start" }, { now: T0, rng: rng(), online: online(s) });
  assert.equal(s.phase, "countdown");
  const top = P(s, 0).blitz.at(-1);
  assert.throws(() => act(s, "p0", { type: "flip" }, { now: T0 + 100 }), /Not yet/);
  assert.equal(tick(s, T0 + COUNTDOWN - 1), false);
  assert.equal(tick(s, T0 + COUNTDOWN), true);
  assert.equal(s.phase, "play");
  assert.equal(P(s, 0).blitz.at(-1), top);
});

test("flipping turns three cards so the third is on top, the last flip takes what is left, then the Wood pile turns over unshuffled", () => {
  const s = started(2);
  const hand = [1, 2, 3, 4, 5].map((v) => cardId(0, R, v)); // top of the face-down hand is the end
  lay(s, 0, { blitz: [cardId(0, G, 9)], posts: P(s, 0).posts, hand: [...hand] });
  act(s, "p0", { type: "flip" }, { now: at });
  assert.deepEqual(P(s, 0).wood, [cardId(0, R, 5), cardId(0, R, 4), cardId(0, R, 3)]);
  assert.equal(P(s, 0).wood.at(-1), cardId(0, R, 3), "the third card counted ends on top");
  act(s, "p0", { type: "flip" }, { now: at });
  assert.deepEqual(P(s, 0).wood.slice(3), [cardId(0, R, 2), cardId(0, R, 1)]);
  assert.equal(P(s, 0).hand.length, 0);
  const woodBefore = [...P(s, 0).wood];
  act(s, "p0", { type: "flip" }, { now: at });
  assert.equal(P(s, 0).wood.length, 3, "an empty hand picks up the Wood pile and flips again");
  act(s, "p0", { type: "flip" }, { now: at });
  assert.deepEqual(P(s, 0).wood, woodBefore, "with no plays the same cards come round in the same order");
});

test("gridlock: with an empty hand the top Wood card can go to the bottom, never while cards remain in hand", () => {
  const s = started(2);
  lay(s, 0, { blitz: [cardId(0, G, 9)], posts: P(s, 0).posts, wood: [1, 2, 3].map((v) => cardId(0, R, v)), hand: [cardId(0, B, 1)] });
  assert.throws(() => act(s, "p0", { type: "shift" }, { now: at }), /hand/);
  P(s, 0).hand = [];
  act(s, "p0", { type: "shift" }, { now: at });
  assert.deepEqual(P(s, 0).wood, [cardId(0, R, 3), cardId(0, R, 1), cardId(0, R, 2)]);
});

test("Post to Post moves one card and the gap refills from the Blitz pile", () => {
  const s = started(3);
  lay(s, 0, { blitz: [cardId(0, G, 9), cardId(0, B, 2)], posts: [[cardId(0, Y, 7)], [cardId(0, B, 6)], [cardId(0, G, 4)]], wood: [cardId(0, R, 6)] });
  play(s, "p0", { card: cardId(0, B, 6), from: "post", fi: 1, to: "post", ti: 0 });
  assert.deepEqual(P(s, 0).posts, [[cardId(0, Y, 7), cardId(0, B, 6)], [cardId(0, B, 2)], [cardId(0, G, 4)]]);
  assert.deepEqual(P(s, 0).blitz, [cardId(0, G, 9)]);
});

test("a Wood card can build down on a Post pile", () => {
  const s = started(3);
  lay(s, 0, { blitz: [cardId(0, G, 9), cardId(0, B, 2)], posts: [[cardId(0, Y, 7)], [cardId(0, B, 6)], [cardId(0, G, 4)]], wood: [cardId(0, R, 6)] });
  play(s, "p0", { card: cardId(0, R, 6), from: "wood", to: "post", ti: 0 });
  assert.deepEqual(P(s, 0).posts[0], [cardId(0, Y, 7), cardId(0, R, 6)]);
  assert.deepEqual(P(s, 0).wood, []);
});

test("using the last Blitz card ends the round and scores +1 per Dutch card and -2 per Blitz card left", () => {
  const s = started(2);
  lay(s, 0, { blitz: [cardId(0, R, 2)], posts: [[cardId(0, R, 1)], [cardId(0, Y, 7)], [cardId(0, B, 5)], [cardId(0, G, 9)], [cardId(0, G, 3)]] });
  lay(s, 1, { blitz: [cardId(1, R, 9), cardId(1, R, 8), cardId(1, Y, 1)], posts: P(s, 1).posts });
  play(s, "p1", { card: cardId(1, Y, 1), from: "blitz", to: "dutch", ti: null });
  play(s, "p0", { card: cardId(0, R, 1), from: "post", fi: 0, to: "dutch", ti: null });
  assert.equal(s.phase, "scored", "the Blitz card refilling the Post pile was the last one: Blitz");
  assert.equal(s.blitzBy, 0);
  const r = s.rounds.at(-1);
  assert.deepEqual(r.rows.map((x) => [x.dutch, x.left, x.pts]), [[1, 0, 1], [1, 2, -3]]);
  assert.deepEqual(s.players.map((p) => p.total), [1, -3]);
  assert.throws(() => play(s, "p1", { card: cardId(1, R, 8), from: "blitz", to: "post", ti: 0 }), /round/);
});

test("two sets: a pile shared by two decks pays each owner for their own cards", () => {
  const s = started(6);
  lay(s, 4, { blitz: [cardId(4, G, 9), cardId(4, R, 3), cardId(4, R, 1)], posts: [[cardId(4, Y, 8)], [cardId(4, B, 5)], [cardId(4, G, 3)]] });
  lay(s, 5, { blitz: [cardId(5, G, 9), cardId(5, R, 2)], posts: [[cardId(5, Y, 7)], [cardId(5, B, 6)], [cardId(5, G, 4)]] });
  lay(s, 0, { blitz: [cardId(0, R, 4)], posts: [[cardId(0, Y, 8)], [cardId(0, B, 5)], [cardId(0, G, 3)]] });
  play(s, "p4", { card: cardId(4, R, 1), from: "blitz", to: "dutch", ti: null });
  const id = s.piles[0].id;
  play(s, "p5", { card: cardId(5, R, 2), from: "blitz", to: "dutch", ti: id });
  play(s, "p4", { card: cardId(4, R, 3), from: "blitz", to: "dutch", ti: id });
  play(s, "p0", { card: cardId(0, R, 4), from: "blitz", to: "dutch", ti: id });
  assert.equal(s.phase, "scored");
  const rows = s.rounds.at(-1).rows;
  assert.equal(rows[4].dutch, 2);
  assert.equal(rows[5].dutch, 1);
  assert.equal(rows[0].dutch, 1);
  assert.equal(rows[5].left, 1);
  assert.equal(rows[5].pts, -1);
});

test("a Dutch pile that reaches 10 is complete and takes no more cards", () => {
  const s = started(2);
  const pile = { id: 99, cards: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((v) => cardId(1, B, v)) };
  s.piles.push(pile);
  lay(s, 0, { blitz: [cardId(0, G, 9), cardId(0, B, 10)], posts: P(s, 0).posts });
  play(s, "p0", { card: cardId(0, B, 10), from: "blitz", to: "dutch", ti: 99 });
  assert.equal(pile.cards.length, 10);
  assert.equal(dutchTarget(cardId(1, B, 10), s.piles), null);
});

test("the game ends at the target score; the highest total wins and ties share it", () => {
  const s = started(3, { target: 50 });
  s.players[0].total = 48; s.players[1].total = 49; s.players[2].total = 10;
  lay(s, 0, { blitz: [cardId(0, R, 1)], posts: [[cardId(0, Y, 8)], [cardId(0, B, 5)], [cardId(0, G, 3)]] });
  lay(s, 1, { blitz: [cardId(1, R, 2)], posts: P(s, 1).posts });
  s.piles.push({ id: 50, cards: [cardId(2, B, 1), cardId(2, B, 2)] });
  s.piles.push({ id: 51, cards: [cardId(1, Y, 1)] });
  play(s, "p0", { card: cardId(0, R, 1), from: "blitz", to: "dutch", ti: null });
  // p0: 48 + 1 = 49 is under 50; p1: 49 + 1 - 2 = 48. Nobody reached 50: next round.
  assert.equal(s.phase, "scored");
  s.players[0].total = 75; s.players[1].total = 75; s.players[2].total = 3;
  act(s, "p0", { type: "start" }, { now: at, rng: rng(), online: online(s) });
  tick(s, at + COUNTDOWN);
  lay(s, 2, { blitz: [cardId(2, R, 1)], posts: P(s, 2).posts });
  act(s, "p2", { type: "play", card: cardId(2, R, 1), from: "blitz", to: "dutch", ti: null }, { now: at + COUNTDOWN + 5 });
  assert.equal(s.phase, "over");
  assert.deepEqual(s.players.map((p) => p.total), [55, 55, 4], "75 - 2 x 10 Blitz cards left for the first two");
  assert.deepEqual(s.winners, [0, 1]);
});

test("Ready: when every connected player is ready the countdown starts; absent players are not waited for", () => {
  const s = table(3);
  act(s, "p0", { type: "ready", on: true }, { now: T0, rng: rng(), online: ["p0", "p1"] });
  assert.equal(s.phase, "lobby");
  assert.deepEqual(waitingOn(s, T0), ["p1", "p2"]);
  act(s, "p1", { type: "ready", on: true }, { now: T0, rng: rng(), online: ["p0", "p1"] });
  assert.equal(s.phase, "countdown", "p2 is away, so the table goes without waiting");
  assert.equal(P(s, 2).blitz.length, 10, "the away player is still dealt in and their cards stay put");
  assert.equal(s.goAt, T0 + COUNTDOWN);
});

test("one player alone cannot start, and only the host starts early or changes settings", () => {
  const s = table(1);
  assert.throws(() => act(s, "p0", { type: "start" }, { now: T0, rng: rng(), online: ["p0"] }), /2 to 8/);
  join(s, "P1", "p1");
  assert.throws(() => act(s, "p1", { type: "start" }, { now: T0, rng: rng(), online: ["p0", "p1"] }), /host/);
  assert.throws(() => act(s, "p1", { type: "opts", target: 50 }, { now: T0 }), /host/);
  act(s, "p0", { type: "opts", target: 100 }, { now: T0 });
  assert.equal(s.options.target, 100);
  assert.throws(() => act(s, "p0", { type: "opts", target: 7 }, { now: T0 }), /target/i);
});

test("an idle player is who the round waits on, so they can be nudged", () => {
  const s = started(2);
  assert.deepEqual(waitingOn(s, at), []);
  act(s, "p0", { type: "flip" }, { now: at + IDLE });
  assert.deepEqual(waitingOn(s, at + IDLE + 1), ["p1"]);
});

test("seats: eight at most, unique names, and no joining in the middle of a round", () => {
  const s = table(8);
  assert.throws(() => join(s, "P9", "p9"), /full/);
  const t = table(2);
  assert.throws(() => join(t, "p1", "x"), /taken/);
  act(t, "p0", { type: "start" }, { now: T0, rng: rng(), online: online(t) });
  assert.throws(() => join(t, "Late", "late"), /between rounds/);
});

test("between rounds a newcomer takes the next free deck and starts on zero", () => {
  const s = started(4);
  lay(s, 0, { blitz: [cardId(0, R, 1)], posts: P(s, 0).posts });
  play(s, "p0", { card: cardId(0, R, 1), from: "blitz", to: "dutch", ti: null });
  assert.equal(s.phase, "scored");
  join(s, "Late", "late");
  assert.equal(s.players[4].deck, 4);
  assert.equal(s.players[4].total, 0);
});

test("the host can remove a player between rounds but not during one", () => {
  const s = table(3);
  act(s, "p0", { type: "remove", target: "p2" }, { now: T0 });
  assert.equal(s.players.length, 2);
  act(s, "p0", { type: "start" }, { now: T0, rng: rng(), online: online(s) });
  assert.throws(() => act(s, "p0", { type: "remove", target: "p1" }, { now: T0 }), /between rounds/);
});

test("removing a seat between rounds also drops their column from the round history", () => {
  const s = started(3);
  lay(s, 2, { blitz: [cardId(2, R, 1)], posts: P(s, 2).posts });
  play(s, "p2", { card: cardId(2, R, 1), from: "blitz", to: "dutch", ti: null });
  act(s, "p0", { type: "remove", seat: 1 }, { now: at });
  assert.deepEqual(s.players.map((p) => p.id), ["p0", "p2"]);
  assert.equal(s.rounds[0].rows.length, 2);
  assert.equal(s.rounds[0].by, 1, "the Blitz caller moved up a seat");
  assert.equal(s.rounds[0].rows[1].left, 0);
  assert.throws(() => act(s, "p0", { type: "remove", seat: 0 }, { now: at }), /yourself/);
});

test("the view shows every face-up card but no hand, and only you see what lies under your own tops", () => {
  const s = started(3);
  const v = view(s, "p1", online(s), at);
  assert.equal(v.you, 1);
  assert.equal(v.players[0].hand, 27);
  assert.equal(v.players[0].blitz.n, 10);
  assert.equal(v.players[0].blitz.top, P(s, 0).blitz.at(-1));
  assert.equal(v.players[0].blitz.next, undefined);
  assert.equal(v.players[1].blitz.next, P(s, 1).blitz.at(-2));
  assert.ok(!JSON.stringify(v).includes('"hand":['));
});

test("a rematch after the game clears scores and returns to the lobby", () => {
  const s = started(2, { target: 50 });
  s.phase = "over"; s.winners = [0]; s.players[0].total = 60;
  act(s, "p0", { type: "again" }, { now: at });
  assert.equal(s.phase, "lobby");
  assert.ok(s.players.every((p) => p.total === 0 && !p.ready));
  assert.equal(s.rounds.length, 0);
});

test("result is null until the game is over, then ranks players by total with ties sharing a place", () => {
  const s = started(4, { target: 50 });
  assert.equal(result(s), null);
  lay(s, 0, { blitz: [cardId(0, R, 1)], posts: [[cardId(0, R, 5)]] });
  play(s, "p0", { card: cardId(0, R, 1), from: "blitz", fi: 0, to: "dutch", ti: 0 });
  assert.equal(s.phase, "scored");
  assert.equal(result(s), null);
  s.phase = "over";
  s.players.forEach((p, i) => (p.total = [60, 60, 20, 5][i]));
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map((x) => [x.players[0], x.place]), [["p0", 1], ["p1", 1], ["p2", 3], ["p3", 4]]);
});

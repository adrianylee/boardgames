import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, waitingOn, settleBell, result, card, fiveOf, judge, compensation, ringStanding, pushRtt, rttOf,
  DECK_SIZE, FRUITS, COMP_CAP, GRACE, FLIP_GAP, LOCK_WIN, LOCK_WRONG } from "../src/engine.js";

const B = 0, S = 14, L = 28, P = 42;            // first card id of banana, strawberry, lime, plum
const PIP = { 1: 0, 2: 5, 3: 8, 4: 11, 5: 13 }; // offset of a card with that many fruit
const c = (fruit, n) => fruit + PIP[n];
const rngOf = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const ids = ["a", "b", "c", "d", "e", "f"];

// A started table whose clock the test owns. `t.flip(i)` advances time past the flip gap first.
function table(n, { variant = "classic", seed = 7 } = {}) {
  const s = createRoom("TEST", "P0", ids[0]);
  for (let i = 1; i < n; i++) join(s, "P" + i, ids[i]);
  if (variant !== "classic") act(s, ids[0], { type: "settings", variant });
  const t = { s, now: 1_000_000, rtt: {} };
  t.do = (i, a) => act(s, ids[i], a, { now: t.now, rtt: t.rtt, rng: rngOf(seed) });
  t.do(0, { type: "start" });
  t.flip = (i = s.turn) => { t.now += FLIP_GAP; return t.do(i, { type: "flip" }); };
  t.ring = (i, v = s.version) => t.do(i, { type: "ring", v });
  t.settle = (after = COMP_CAP) => { t.now += after; return settleBell(s, t.now, rngOf(seed)); };
  t.unlock = () => { t.now = Math.max(t.now, s.lockUntil); };
  t.give = (hands) => hands.forEach((h, i) => { s.players[i].draw = [...h].reverse(); }); // hands listed top card first
  t.last = (type) => s.events.filter((e) => e.t === type).at(-1);
  return t;
}
const counts = (s) => s.players.map((p) => p.draw.length);
const total = (s) => s.players.reduce((n, p) => n + p.draw.length + p.pile.length, 0);

test("the deck is 56 cards: per fruit 5 ones, 3 twos, 3 threes, 2 fours, 1 five", () => {
  assert.equal(DECK_SIZE, 56);
  for (const f of FRUITS) {
    const pips = Array.from({ length: 56 }, (_, i) => card(i)).filter((x) => x.f === f).map((x) => x.n);
    assert.deepEqual([1, 2, 3, 4, 5].map((n) => pips.filter((x) => x === n).length), [5, 3, 3, 2, 1]);
  }
});

test("all cards are dealt one at a time, starting left of the dealer, who gets the extras last", () => {
  for (const n of [2, 3, 4, 5, 6]) {
    const { s } = table(n);
    assert.equal(total(s), 56);
    const first = (s.dealer + 1) % n;
    assert.equal(s.turn, first, "the player left of the dealer starts");
    counts(s).forEach((k, i) => assert.equal(k, Math.floor(56 / n) + (((i - first + n) % n) < 56 % n ? 1 : 0)));
    assert.equal(new Set(s.players.flatMap((p) => p.draw)).size, 56);
  }
});

test("a table needs 2 to 6 players and only the host starts", () => {
  const solo = createRoom("TEST", "P0", "a");
  assert.throws(() => act(solo, "a", { type: "start" }), /at least 2/);
  const s = createRoom("TEST", "P0", "a");
  for (let i = 1; i < 6; i++) join(s, "P" + i, ids[i]);
  assert.throws(() => join(s, "P6", "g"), /full/);
  assert.throws(() => join(createRoom("TEST", "Maya", "a"), "maya", "h"), /taken/);
  assert.throws(() => act(s, "b", { type: "start" }), /host/);
  act(s, "a", { type: "start" });
  assert.throws(() => join(createRoomStarted(), "Late", "z"), /in progress/);
});
function createRoomStarted() { return table(2).s; }

test("players flip clockwise onto their own fruit pile and only the top card shows", () => {
  const t = table(3), { s } = t, first = s.turn;
  t.give([[c(B, 1), c(P, 2)], [c(S, 3)], [c(L, 4)]].map((h, i) => [...h, ...s.players[i].draw.slice(0, 3)]));
  assert.throws(() => t.do((first + 1) % 3, { type: "flip" }), /not your turn/);
  for (let k = 0; k < 4; k++) { assert.equal(s.turn, (first + k) % 3); assert.equal(t.flip(), "flipped"); }
  const v = view(s, "a", [], t.now);
  assert.deepEqual(v.players[first].pile, 2);
  assert.deepEqual(v.players[first].top, card(s.players[first].pile.at(-1)));
  assert.equal(waitingOn(s), ids[s.turn]);
});

test("exactly five of one fruit: on one card, split across cards, never six, never four", () => {
  assert.equal(fiveOf([c(B, 5), null, null]), "banana");
  assert.equal(fiveOf([c(B, 3), c(B, 2), c(S, 4)]), "banana");
  assert.equal(fiveOf([c(B, 3), c(B, 3)]), null);
  assert.equal(fiveOf([c(B, 4), c(S, 4), c(L, 4), c(P, 4)]), null);
  assert.equal(fiveOf([c(P, 1), c(P, 1), c(P, 3), c(B, 4)]), "plum");
  assert.equal(fiveOf([c(B, 5), c(B, 1)]), null, "five plus one more is six");
  assert.equal(fiveOf([null, null]), null);
});

test("a correct ring wins every fruit pile, face down under the draw pile, and the winner flips next", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(B, 3), c(L, 1)], [c(B, 2), c(L, 1)], [c(S, 1), c(L, 1)]]);
  t.flip(0); t.flip(1);
  assert.equal(t.ring(2), "rang");
  assert.equal(t.settle(), true);
  const e = t.last("bell");
  assert.deepEqual([e.ok, e.by, e.fruit, e.took], [true, 2, "banana", 2]);
  assert.deepEqual(s.players.map((p) => p.pile.length), [0, 0, 0]);
  assert.equal(s.players[2].draw.at(-1), c(S, 1), "the old draw pile stays on top");
  assert.deepEqual(s.players[2].draw.slice(0, 2).sort(), [c(B, 2), c(B, 3)].sort(), "winnings go underneath");
  assert.equal(s.turn, 2);
  assert.equal(total(s), 6);
});

test("the winner also collects their own pile and the pile of a player who dropped out", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(B, 3)], [c(B, 2), c(L, 1)], [c(S, 1), c(L, 1)]]);
  t.flip(0);
  assert.equal(s.players[0].out, true);
  t.flip(1);
  t.ring(1); t.settle();
  assert.equal(t.last("bell").took, 2);
  assert.equal(s.players[0].pile.length, 0);
  assert.equal(s.players[1].draw.length, 3);
});

test("a wrong ring pays one card to the bottom of every other player's draw pile and play carries on", () => {
  const t = table(4), { s } = t;
  s.turn = 1;
  t.give([[c(B, 1), c(L, 1), c(L, 2), c(L, 3), c(L, 4)], [c(S, 1), c(S, 2)], [c(P, 1), c(P, 2)], [c(P, 3), c(P, 4)]]);
  t.flip(1);
  t.ring(0); t.settle();
  const e = t.last("bell");
  assert.deepEqual([e.ok, e.by, e.paid], [false, 0, [1, 2, 3]]);
  assert.deepEqual(counts(s), [2, 2, 3, 3]);
  assert.equal(s.players[1].draw[0], c(B, 1), "the ringer's top card went under seat 1's pile");
  assert.equal(s.players[2].draw[0], c(L, 1));
  assert.equal(s.players[3].draw[0], c(L, 2));
  assert.equal(s.players[1].pile.length, 1, "fruit piles stay on the table");
  assert.equal(s.turn, 2, "the turn order is untouched");
});

test("a wrong ringer who cannot pay everyone pays in seat order until empty, then is out", () => {
  const t = table(4), { s } = t;
  s.turn = 0;
  t.give([[c(L, 1), c(L, 2)], [c(S, 1), c(S, 2)], [c(B, 1), c(B, 2)], [c(P, 1), c(P, 2)]]);
  t.flip(0);
  t.flip(1);
  assert.equal(s.turn, 2);
  t.ring(2); t.settle();
  assert.deepEqual(t.last("bell").paid, [3, 0], "two cards, so only the next two seats are paid");
  assert.deepEqual(counts(s), [2, 1, 0, 3]);
  assert.equal(s.players[2].out, true);
  assert.equal(t.last("out").p, 2);
  assert.equal(s.turn, 3, "the turn moves off the player who just dropped out");
});

test("penalty cards never go to players who have dropped out", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(L, 1)], [c(S, 1), c(S, 2), c(S, 3)], [c(B, 1), c(B, 2)]]);
  t.flip(0);
  t.ring(1); t.settle();
  assert.deepEqual(t.last("bell").paid, [2]);
  assert.deepEqual(counts(s), [0, 2, 3]);
});

test("flipping your last card drops you out at once: the pile stays and counts, but your rings are ignored", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(B, 5)], [c(S, 1), c(S, 2)], [c(P, 1), c(P, 2)]]);
  t.flip(0);
  assert.equal(s.players[0].out, true);
  assert.equal(s.phase, "play");
  assert.equal(t.ring(0), "out");
  assert.equal(s.bell, null);
  assert.equal(s.turn, 1);
  t.flip(1);
  assert.equal(s.turn, 2, "the eliminated seat is skipped");
  t.ring(2); t.settle();
  assert.equal(t.last("bell").ok, true, "the eliminated player's five bananas still count");
  assert.equal(s.players[2].draw.length, 4);
});

test("the last player with draw cards wins, and the ranking runs in reverse order of elimination", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(L, 1)], [c(S, 1)], [c(P, 1), c(P, 2)]]);
  t.flip(0);
  assert.equal(s.phase, "play");
  t.flip(1);
  assert.equal(s.phase, "over");
  assert.deepEqual(s.result.winners, [2]);
  assert.deepEqual(s.result.ranking.map((r) => r.p), [2, 1, 0]);
  assert.equal(s.result.reason, "last");
  assert.equal(waitingOn(s), null);
});

test("two players: a wrong ring with one card left hands the game to the other player", () => {
  const t = table(2), { s } = t;
  s.turn = 0;
  t.give([[c(L, 1), c(L, 2)], [c(S, 1)]]);
  t.flip(0);
  t.ring(1); t.settle();
  assert.equal(s.phase, "over");
  assert.deepEqual(s.result.winners, [0]);
});

test("Short & Sweet ends when two players are left and the bigger draw pile wins", () => {
  const t = table(3, { variant: "short" }), { s } = t;
  s.turn = 0;
  t.give([[c(L, 1)], [c(S, 1), c(S, 2)], [c(P, 1), c(P, 2), c(P, 3)]]);
  t.flip(0);
  assert.equal(s.phase, "over");
  assert.equal(s.result.reason, "short");
  assert.deepEqual(s.result.winners, [2]);
  assert.deepEqual(s.result.ranking.map((r) => [r.p, r.cards]), [[2, 3], [1, 2], [0, 0]]);
});

test("Short & Sweet shares the win on a tie and does nothing in a two-player game", () => {
  const t = table(3, { variant: "short" });
  t.s.turn = 0;
  t.give([[c(L, 1)], [c(S, 1), c(S, 2)], [c(P, 1), c(P, 2)]]);
  t.flip(0);
  assert.deepEqual(t.s.result.winners, [1, 2]);
  const two = table(2, { variant: "short" });
  two.flip();
  assert.equal(two.s.phase, "play");
});

test("Fruit Smoothie: once two are left, the next wrong ring loses no matter the card count", () => {
  const t = table(3, { variant: "smoothie" }), { s } = t;
  s.turn = 0;
  t.give([[c(L, 1)], [c(S, 1), c(S, 2)], [c(P, 1), c(P, 2), c(P, 3), c(P, 4), c(B, 1)]]);
  t.flip(0);
  assert.equal(s.phase, "play");
  assert.equal(s.duel, true);
  t.flip(1);
  t.ring(2); t.settle();
  assert.equal(s.phase, "over");
  assert.equal(s.result.reason, "smoothie");
  assert.deepEqual(s.result.winners, [1]);
  assert.deepEqual(s.result.ranking.map((r) => r.p), [1, 2, 0]);
  assert.equal(s.players[2].draw.length, 5, "the loser pays no penalty cards, the game is simply over");
});

test("Fruit Smoothie: before the duel a wrong ring is an ordinary penalty, and a correct ring in the duel plays on", () => {
  const t = table(3, { variant: "smoothie" }), { s } = t;
  s.turn = 0;
  t.give([[c(L, 1), c(L, 2)], [c(B, 5), c(S, 2), c(S, 1)], [c(P, 1), c(P, 2), c(P, 3)]]);
  t.ring(2); t.settle();
  assert.equal(s.phase, "play");
  assert.equal(t.last("bell").ok, false);
  t.unlock();
  s.players[0].draw = [c(L, 1)];
  t.flip(0);
  assert.equal(s.duel, true);
  t.flip(1);
  t.ring(1); t.settle();
  assert.equal(t.last("bell").ok, true);
  assert.equal(s.phase, "play");
});

test("Fruit Salad ends only when every player still in the game agrees, and most cards wins", () => {
  const t = table(3, { variant: "salad" }), { s } = t;
  t.do(0, { type: "voteEnd" });
  t.do(1, { type: "voteEnd" });
  assert.equal(s.phase, "play");
  t.do(1, { type: "voteEnd" });
  t.do(2, { type: "voteEnd" });
  assert.equal(s.phase, "play", "seat 1 withdrew");
  t.do(1, { type: "voteEnd" });
  assert.equal(s.phase, "over");
  assert.equal(s.result.reason, "salad");
  const max = Math.max(...counts(s));
  assert.deepEqual(s.result.winners, [0, 1, 2].filter((i) => s.players[i].draw.length === max));
  assert.throws(() => table(3).do(0, { type: "voteEnd" }), /Fruit Salad/);
});

test("Fruit Salad does not wait for the vote of a player who is offline", () => {
  const t = table(3, { variant: "salad" });
  act(t.s, "a", { type: "voteEnd" }, { now: t.now, online: ["a", "b"] });
  act(t.s, "b", { type: "voteEnd" }, { now: t.now, online: ["a", "b"] });
  assert.equal(t.s.phase, "over");
});

test("the host can flip for a player who is offline, and for nobody else", () => {
  const t = table(3), { s } = t;
  s.turn = 1;
  t.now += FLIP_GAP;
  assert.throws(() => act(s, "a", { type: "flip", seat: 1 }, { now: t.now, online: ["a", "b", "c"] }), /can flip their own/);
  assert.throws(() => act(s, "c", { type: "flip", seat: 1 }, { now: t.now, online: ["a", "c"] }), /Only the host/);
  assert.equal(act(s, "a", { type: "flip", seat: 1 }, { now: t.now, online: ["a", "c"] }), "flipped");
  assert.equal(s.players[1].pile.length, 1);
});

test("after the game the host reopens the lobby, can change the variant and remove a player", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(L, 1)], [c(S, 1)], [c(P, 1), c(P, 2)]]);
  t.flip(0); t.flip(1);
  assert.throws(() => t.do(1, { type: "again" }), /host/);
  t.do(0, { type: "again" });
  assert.equal(s.phase, "lobby");
  t.do(0, { type: "settings", variant: "salad" });
  t.do(0, { type: "kick", seat: 1 });
  assert.deepEqual(s.players.map((p) => p.name), ["P0", "P2"]);
  assert.throws(() => t.do(0, { type: "kick", seat: 0 }), /another player/);
  t.do(0, { type: "start" });
  assert.equal(total(s), 56);
});

// ---------- the bell ----------

test("compensation forgives the measured round trip, capped, and never goes negative", () => {
  assert.equal(compensation(40), 40);
  assert.equal(compensation(COMP_CAP), COMP_CAP);
  assert.equal(compensation(5000), COMP_CAP);
  assert.equal(compensation(-80), 0);
  assert.equal(compensation(undefined), 0);
  assert.equal(compensation("junk"), 0);
});

test("the round-trip estimate follows a steady link, ignores spikes, and tracks a real change", () => {
  const feed = (xs, from) => xs.reduce(pushRtt, from);
  assert.equal(rttOf(undefined), null);
  assert.equal(rttOf(feed([40])), 40);
  const steady = feed([40, 42, 38, 41, 40]);
  assert.equal(rttOf(steady), 40);
  assert.equal(rttOf(feed([900], steady)), 41, "one spike buys nothing");
  assert.equal(rttOf(feed([900, 700], steady)), 41, "nor do two");
  assert.equal(rttOf(feed([120, 118, 122], steady)), 118, "three probes on a slower link move it");
  assert.equal(feed([1, 2, 3, 4, 5, 6, 7]).length, 5);
  assert.deepEqual(feed([99999, -5, "junk"]), [2000, 0, 0]);
});

test("rings are ranked by arrival minus compensation, so equal reactions beat unequal wires", () => {
  const v = judge([{ p: 0, adj: 1000 + 30 - 30, fruit: "lime" }, { p: 1, adj: 1000 + 170 - 140, fruit: "lime" }, { p: 2, adj: 1000 + 60 - 20, fruit: "lime" }]);
  assert.equal(v.by, 0);
  assert.deepEqual(v.rings, [{ p: 0, ms: 0, ok: true }, { p: 1, ms: 30, ok: true }, { p: 2, ms: 40, ok: true }]);
});

test("a laggy player with the faster reaction wins even though their ring arrives last", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(B, 5), c(L, 1)], [c(S, 1), c(S, 2)], [c(P, 1), c(P, 2)]]);
  t.rtt = { b: 120, c: 10 };
  t.flip(0);
  const flipAt = t.now;
  t.now = flipAt + 10 + 200; t.ring(2);          // seat 2 reacts in 200 ms on a 10 ms link
  t.now = flipAt + 120 + 150; t.ring(1);         // seat 1 reacts in 150 ms on a 120 ms link, arriving 60 ms later
  t.settle();
  const e = t.last("bell");
  assert.equal(e.by, 1);
  assert.deepEqual(e.rings, [{ p: 1, ms: 0, ok: true }, { p: 2, ms: 50, ok: true }]);
  assert.equal(s.turn, 1);
});

test("a client that inflates its RTT gains at most the cap", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(B, 5), c(L, 1)], [c(S, 1), c(S, 2)], [c(P, 1), c(P, 2)]]);
  t.rtt = { b: 60_000, c: 0 };
  t.flip(0);
  const flipAt = t.now;
  t.now = flipAt + 200; t.ring(2);
  t.now = flipAt + 200 + COMP_CAP; t.do(1, { type: "ring", v: s.version });
  t.now += 1; settleBell(s, t.now);
  assert.equal(t.last("bell").by, 2, "arriving a full cap later is never enough");
  assert.deepEqual(t.last("bell").rings.map((r) => r.p), [2]);
});

test("the decision window is long enough: no ring arriving after it could have ranked first", () => {
  const rnd = rngOf(99);
  for (let k = 0; k < 2000; k++) {
    const firstAt = 5000, firstComp = compensation(rnd() * 400), lateAt = firstAt + COMP_CAP + rnd() * 500, lateComp = compensation(rnd() * 400);
    assert.ok(lateAt - lateComp >= firstAt - firstComp);
  }
});

test("everyone who rings inside the window is listed with their gap to the winner; later rings are stale and free", () => {
  const t = table(4), { s } = t;
  s.turn = 0;
  t.give([[c(B, 5), c(L, 1)], [c(S, 1), c(S, 2)], [c(P, 1), c(P, 2)], [c(L, 3), c(L, 4)]]);
  t.flip(0);
  const v = s.version;
  t.ring(1); t.now += 43; t.ring(3); t.now += 20; t.ring(0);
  assert.deepEqual(view(s, "a", [], t.now).bell, { rang: [1, 3, 0] });
  t.now += COMP_CAP;
  assert.equal(t.do(2, { type: "ring", v }), "locked", "the late ring closes the window first and then finds the sweep running");
  t.unlock();
  assert.equal(t.do(2, { type: "ring", v }), "stale", "and after the sweep its table is gone");
  const e = t.last("bell");
  assert.deepEqual(e.rings, [{ p: 1, ms: 0, ok: true }, { p: 3, ms: 43, ok: true }, { p: 0, ms: 63, ok: true }]);
  assert.equal(e.by, 1);
  assert.equal(s.players[2].draw.length, 2, "no penalty for being too slow");
});

test("a double ring in one window counts once", () => {
  const t = table(3);
  assert.equal(t.ring(1), "rang");
  t.now += 20;
  assert.equal(t.ring(1), "dup");
  t.settle();
  assert.equal(t.last("bell").rings.length, 1);
  assert.deepEqual(t.last("bell").paid, [2, 0]);
  assert.equal(counts(t.s).reduce((a, b) => a + b), 56);
});

test("only the earliest ringer pays when the whole window is wrong", () => {
  const t = table(3), before = counts(t.s);
  t.ring(2); t.now += 30; t.ring(0);
  t.settle();
  const e = t.last("bell");
  assert.deepEqual([e.ok, e.by], [false, 2]);
  assert.deepEqual(counts(t.s), [before[0] + 1, before[1] + 1, before[2] - 2]);
});

test("flips are locked while the bell is being decided and while cards are swept or paid", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(B, 5), c(L, 1)], [c(S, 1), c(S, 2)], [c(P, 1), c(P, 2)]]);
  t.flip(0);
  t.now += FLIP_GAP;
  t.ring(2);
  t.now += COMP_CAP - 1;
  assert.equal(t.do(1, { type: "flip" }), "wait", "window open");
  assert.equal(s.players[1].pile.length, 0);
  t.settle(1);
  assert.equal(s.lockUntil, t.now + LOCK_WIN);
  assert.equal(t.do(2, { type: "flip" }), "wait", "sweep running");
  assert.equal(t.ring(1), "locked");
  t.now += LOCK_WIN;
  assert.equal(t.do(2, { type: "flip" }), "flipped");
  t.ring(1); t.settle();
  assert.equal(s.lockUntil, t.now + LOCK_WRONG);
  assert.equal(t.do(s.turn, { type: "flip" }), "wait", "penalty running");
});

test("two flips cannot land closer together than the flip gap", () => {
  const t = table(3);
  t.flip();
  t.now += FLIP_GAP - 1;
  assert.equal(t.do(t.s.turn, { type: "flip" }), "wait");
  t.now += 1;
  assert.equal(t.do(t.s.turn, { type: "flip" }), "flipped");
  assert.ok(FLIP_GAP > GRACE, "so at most one covered table is ever inside its grace period");
});

test("race: a ring on five that lands just after the next flip still wins, and sweeps the new card too", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(B, 5), c(L, 1)], [c(B, 1), c(S, 2)], [c(P, 1), c(P, 2)]]);
  t.flip(0);
  const seen = s.version;
  t.flip(1);
  assert.equal(fiveOf(s.players.map((p) => p.pile.at(-1) ?? null)), null, "the new card made it six bananas");
  t.now += GRACE - 1;
  assert.equal(t.do(2, { type: "ring", v: seen }), "rang");
  t.settle();
  const e = t.last("bell");
  assert.deepEqual([e.ok, e.by, e.fruit, e.took], [true, 2, "banana", 2]);
});

test("race: the same ring one millisecond past the grace period is stale, with no penalty and no window", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(B, 5), c(L, 1)], [c(B, 1), c(S, 2)], [c(P, 1), c(P, 2)]]);
  t.flip(0);
  const seen = s.version;
  t.flip(1);
  t.now += GRACE;
  assert.equal(t.do(2, { type: "ring", v: seen }), "stale");
  assert.equal(s.bell, null);
  assert.deepEqual(counts(s), [1, 1, 2]);
});

test("race: grace is measured on the compensated clock, so a laggy player gets the same real deadline", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(B, 5), c(L, 1)], [c(B, 1), c(S, 2)], [c(P, 1), c(P, 2)]]);
  t.rtt = { c: 100 };
  t.flip(0);
  const seen = s.version;
  t.flip(1);
  t.now += GRACE + 99;
  assert.equal(t.do(2, { type: "ring", v: seen }), "rang");
  assert.equal(ringStanding({ version: 9, bumpedBy: "flip", flipAt: 1000 }, 8, 1000 + GRACE), "stale");
});

test("race: a ring that was wrong on the table it saw is a mistake even if the next flip made five", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(B, 3), c(L, 1)], [c(B, 2), c(S, 2)], [c(P, 1), c(P, 2)]]);
  t.flip(0);
  const seen = s.version;
  t.flip(1);
  assert.equal(fiveOf(s.players.map((p) => p.pile.at(-1) ?? null)), "banana");
  t.now += 50;
  t.do(2, { type: "ring", v: seen });
  t.settle();
  const e = t.last("bell");
  assert.deepEqual([e.ok, e.by, e.paid], [false, 2, [0, 1]]);
});

test("race: rings on the old and the new table share one window; a correct ring beats an earlier wrong one, which pays nothing", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(B, 5), c(L, 1)], [c(B, 1), c(S, 2)], [c(P, 1), c(P, 2)]]);
  t.flip(0);
  const seen = s.version;
  t.flip(1);
  t.now += 40; t.do(0, { type: "ring", v: s.version });   // six bananas: wrong
  t.now += 40; t.do(2, { type: "ring", v: seen });         // five bananas: right
  t.settle();
  const e = t.last("bell");
  assert.deepEqual([e.ok, e.by], [true, 2]);
  assert.deepEqual(e.rings, [{ p: 0, ms: -40, ok: false }, { p: 2, ms: 0, ok: true }]);
  assert.equal(s.players[0].draw.length, 1, "no penalty when somebody in the window was right");
});

test("race: a version that was replaced by a bell decision, a far older one, or a future one is stale", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(B, 5), c(L, 1)], [c(S, 1), c(S, 2)], [c(P, 1), c(P, 2)]]);
  t.flip(0);
  const seen = s.version;
  t.ring(1); t.settle();
  t.unlock();
  assert.equal(t.do(2, { type: "ring", v: seen }), "stale", "slower than the winner, after the sweep");
  assert.equal(t.do(2, { type: "ring", v: seen - 3 }), "stale");
  assert.equal(t.do(2, { type: "ring", v: s.version + 1 }), "stale");
  assert.equal(t.do(2, { type: "ring", v: "x" }), "stale");
  assert.equal(s.bell, null);
});

test("ringing on an empty table is a mistake", () => {
  const t = table(2);
  t.ring(0); t.settle();
  assert.equal(t.last("bell").ok, false);
  assert.deepEqual(counts(t.s), [27, 29]);
});

test("settling is idempotent and does nothing before the window closes", () => {
  const t = table(3);
  t.ring(1);
  assert.equal(settleBell(t.s, t.now + COMP_CAP - 1), false);
  assert.equal(settleBell(t.s, t.now + COMP_CAP), true);
  const snap = JSON.stringify(t.s);
  assert.equal(settleBell(t.s, t.now + COMP_CAP + 500), false);
  assert.equal(JSON.stringify(t.s), snap);
});

test("the view never carries a draw pile or a buried card", () => {
  const t = table(4), { s } = t;
  for (let k = 0; k < 9; k++) t.flip();
  for (const id of [...ids.slice(0, 4), "stranger"]) {
    const v = view(s, id, ["a"], t.now);
    for (const p of v.players) { assert.equal(typeof p.draw, "number"); assert.equal(typeof p.pile, "number"); }
    const shown = JSON.stringify(v);
    assert.ok(!/"id"/.test(shown), "no player ids");
    const faces = [...shown.matchAll(/"f":"(\w+)","n":(\d)/g)].length;
    assert.equal(faces, v.players.filter((p) => p.top).length + v.events.filter((e) => e.t === "flip").length);
  }
  assert.equal(view(s, "stranger").you, -1);
});

test("fuzz: random tables keep all 56 cards, keep live players stocked, and reach a winner", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const rnd = rngOf(seed), n = 2 + (seed % 5), variant = ["classic", "short", "smoothie"][seed % 3];
    const t = table(n, { variant, seed }), { s } = t;
    for (let step = 0; step < 60000 && s.phase === "play"; step++) {
      t.now += 20 + Math.floor(rnd() * 200);
      settleBell(s, t.now, rnd);
      if (s.phase !== "play") break;
      const five = fiveOf(s.players.map((p) => p.pile.at(-1) ?? null)), who = Math.floor(rnd() * n);
      if ((five && rnd() < 0.5) || rnd() < 0.04) act(s, ids[who], { type: "ring", v: s.version - (rnd() < 0.1 ? 1 : 0) }, { now: t.now, rng: rnd, rtt: { [ids[who]]: rnd() * 300 } });
      else act(s, ids[s.turn], { type: "flip" }, { now: t.now, rng: rnd });
      const all = s.players.flatMap((p) => [...p.draw, ...p.pile]);
      assert.equal(all.length, 56);
      assert.equal(new Set(all).size, 56);
      for (const p of s.players) assert.equal(p.out, p.draw.length === 0, `seed ${seed}: out means an empty draw pile`);
      if (s.phase === "play") assert.equal(s.players[s.turn].out, false, "the turn is always on a live player");
    }
    assert.equal(s.phase, "over", `seed ${seed} (${n} players, ${variant}) finished`);
    assert.ok(s.result.winners.length >= 1);
    assert.equal(s.result.ranking.length, n);
  }
});

test("result: null while the game runs, then the engine's ranking as places", () => {
  const t = table(3), { s } = t;
  s.turn = 0;
  t.give([[c(L, 1)], [c(S, 1)], [c(P, 1), c(P, 2)]]);
  t.flip(0);
  assert.equal(result(s), null);
  t.flip(1);
  assert.equal(s.phase, "over");
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides, [{ players: ["c"], place: 1 }, { players: ["b"], place: 2 }, { players: ["a"], place: 3 }]);
  t.do(0, { type: "again" });
  assert.equal(result(s), null);
});

test("result: a tie for the most cards shares first place; a player knocked out ranks below the rest", () => {
  const t = table(4, { variant: "short" }), { s } = t;
  s.turn = 0;
  t.give([[c(L, 1)], [c(S, 1), c(S, 2), c(S, 3)], [c(P, 1), c(P, 2)], [c(B, 1), c(B, 2), c(B, 3)]]);
  t.flip(0);
  assert.equal(s.phase, "play");
  s.players[3].draw = [];
  s.players[3].out = true;
  s.outOrder.push(3);
  t.flip(1);
  assert.equal(s.phase, "over");
  assert.equal(s.result.reason, "short");
  assert.deepEqual(s.result.winners, [1, 2]);
  assert.deepEqual(Object.fromEntries(result(s).sides.map((x) => [x.players[0], x.place])), { a: 4, b: 1, c: 1, d: 3 });
});

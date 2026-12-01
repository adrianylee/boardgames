import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, runs, cardPoints, score, chipsFor, result } from "../src/engine.js";

let seed = 1;
const rng = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 2 ** 32; };
function table(n, s0 = 7) {
  seed = s0;
  const s = createRoom("ABCD", "P0", "id0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  act(s, "id0", { type: "start" }, rng);
  return s;
}
const mover = (s) => s.players[s.turn].id;

test("runs group consecutive cards and only the lowest of each counts", () => {
  assert.deepEqual(runs([16, 13, 15]), [[13], [15, 16]]);
  assert.equal(cardPoints([13, 15, 16]), 28);
  assert.equal(cardPoints([13, 15, 16, 14]), 13);
  assert.equal(cardPoints([]), 0);
  assert.equal(cardPoints([35, 34, 33, 3]), 3 + 33);
  // The rulebook's worked example: 3 + 7 + 12 + 15 + 25 = 62, minus 8 chips = 54.
  assert.equal(score([3, 7, 8, 12, 13, 15, 16, 25, 26], 8), 54);
});

test("chips per player count follow the rulebook", () => {
  assert.deepEqual([3, 4, 5, 6, 7].map(chipsFor), [11, 11, 11, 9, 7]);
  for (const n of [3, 5, 6, 7]) assert.ok(table(n).players.every((p) => p.chips === chipsFor(n)));
});

test("setup removes 9 unseen cards from 3..35 and flips one", () => {
  const s = table(4);
  const all = [...s.deck, ...s.removed, s.card].sort((a, b) => a - b);
  assert.deepEqual(all, Array.from({ length: 33 }, (_, i) => i + 3));
  assert.equal(s.removed.length, 9);
  assert.equal(s.deck.length, 23);
  assert.equal(view(s, "id0").removed, null, "removed cards stay hidden during play");
});

test("only 3 to 7 players can start, and only 7 can sit", () => {
  const s = createRoom("ABCD", "A", "a"); join(s, "B", "b");
  assert.throws(() => act(s, "a", { type: "start" }), /3 to 7/);
  for (let i = 0; i < 5; i++) join(s, "X" + i, "x" + i);
  assert.throws(() => join(s, "Late", "late"), /full/);
});

test("No thanks puts a chip on the card and passes left; taking collects the pot and flips again", () => {
  const s = table(3), first = s.turn, card = s.card;
  act(s, mover(s), { type: "pass" });
  assert.equal(s.players[first].chips, 10);
  assert.equal(s.pot, 1);
  assert.equal(s.turn, (first + 1) % 3);
  act(s, mover(s), { type: "pass" });
  const taker = s.turn;
  act(s, mover(s), { type: "take" });
  assert.deepEqual(s.players[taker].cards, [card]);
  assert.equal(s.players[taker].chips, 13);
  assert.equal(s.turn, taker, "the taker flips the next card and decides again");
  assert.equal(s.pot, 0);
  assert.notEqual(s.card, card);
});

test("a player with no chips must take; out-of-turn moves are refused", () => {
  const s = table(3), p = s.players[s.turn];
  const other = s.players[(s.turn + 1) % 3];
  assert.throws(() => act(s, other.id, { type: "take" }), /not your turn/);
  p.chips = 0;
  assert.throws(() => act(s, p.id, { type: "pass" }), /must take/);
  act(s, p.id, { type: "take" });
});

test("hidden chips: others see null unless the host opens them; everything shows at the end", () => {
  const s = table(3);
  assert.equal(view(s, "id0").players[1].chips, null);
  assert.equal(view(s, "id0").players[0].chips, 11);
  s.options.openChips = true;
  assert.equal(view(s, "id0").players[1].chips, 11);
});

test("random games end when the stack is gone and score every seat", () => {
  for (let g = 0; g < 300; g++) {
    const n = 3 + (g % 5), s = table(n, 100 + g);
    let guard = 0;
    while (s.phase === "play" && guard++ < 5000) act(s, mover(s), { type: rng() < 0.35 || s.players[s.turn].chips === 0 ? "take" : "pass" });
    assert.equal(s.phase, "over");
    const taken = s.players.flatMap((p) => p.cards);
    assert.equal(taken.length, 24, "every card left after the 9 removed is taken");
    assert.equal(s.players.reduce((t, p) => t + p.chips, 0), chipsFor(n) * n, "chips are conserved");
    const best = Math.min(...s.result.rows.map((r) => r.score));
    assert.ok(s.result.winners.length >= 1 && s.result.winners.every((w) => s.result.rows[w].score === best));
    assert.ok(view(s, "id1").removed.length === 9 && view(s, "id1").players.every((p) => p.chips != null));
  }
});

test("arrivals predict the chips on the card each time it reaches a seat", () => {
  const s = table(4), t = s.turn;
  assert.deepEqual(view(s, s.players[t].id).arrivals, [0, 4, 8, 12]);
  assert.deepEqual(view(s, s.players[(t + 2) % 4].id).arrivals, [2, 6, 10, 14]);
});

test("auto-pass says No thanks for you up to the chosen limit, then hands the choice back", () => {
  const s = table(3), a = (s.turn + 1) % 3, b = (s.turn + 2) % 3, card = s.card;
  const A = s.players[a];
  act(s, A.id, { type: "auto", upTo: 4 });
  assert.equal(view(s, A.id).auto, 4);
  assert.equal(view(s, s.players[b].id).auto, null, "standing orders are private");
  act(s, mover(s), { type: "pass" });
  assert.equal(s.turn, b, "A passed automatically when the card reached them with 1 chip");
  assert.equal(A.chips, 10);
  act(s, mover(s), { type: "pass" });
  act(s, mover(s), { type: "pass" });
  assert.equal(s.pot, 5, "A's second arrival at 4 chips was paid too");
  act(s, mover(s), { type: "pass" });
  act(s, mover(s), { type: "pass" });
  assert.equal(s.turn, a, "at 7 chips the card is over A's limit, so A decides");
  assert.equal(A.auto, null);
  assert.equal(s.card, card);
});

test("auto-pass on your own turn passes at once; a take cancels every order for that card", () => {
  const s = table(3), t = s.turn, nxt = (t + 1) % 3, P = s.players[t];
  act(s, s.players[nxt].id, { type: "auto", upTo: 30 });
  act(s, P.id, { type: "auto", upTo: 0 });
  assert.equal(P.chips, 10);
  assert.equal(s.turn, (t + 2) % 3, "the next seat's order passed straight away as well");
  act(s, mover(s), { type: "take" });
  assert.equal(view(s, s.players[nxt].id).auto, null, "an order is tied to the card it was set on");
  assert.throws(() => act(s, P.id, { type: "auto", upTo: -1 }), /chip limit/);
});

test("an auto-pass order stops when the chips run out", () => {
  const s = table(3), a = (s.turn + 1) % 3, A = s.players[a];
  A.chips = 1;
  act(s, A.id, { type: "auto", upTo: 30 });
  for (let k = 0; k < 2; k++) act(s, mover(s), { type: "pass" });
  assert.equal(A.chips, 0);
  act(s, mover(s), { type: "pass" });
  assert.equal(s.turn, a);
  assert.equal(A.auto, null);
});

test("rematch deals again and moves the starting seat left", () => {
  const s = table(3);
  const first = s.starter;
  while (s.phase === "play") act(s, mover(s), { type: "take" });
  act(s, "id0", { type: "start" }, rng);
  assert.equal(s.phase, "play");
  assert.equal(s.starter, (first + 1) % 3);
  assert.ok(s.players.every((p) => p.cards.length === 0 && p.chips === 11));
});

test("party result is null mid-game; at the end the lowest score takes 1st and ties share it", () => {
  const s = table(4);
  assert.equal(result(s), null);
  while (s.phase === "play") act(s, mover(s), { type: rng() < 0.35 || s.players[s.turn].chips === 0 ? "take" : "pass" });
  const r = result(s), rows = s.result.rows;
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map((x) => x.players[0]), s.players.map((p) => p.id));
  assert.deepEqual(r.scores, Object.fromEntries(s.players.map((p, i) => [p.id, rows[i].score])));
  s.result.winners.forEach((w) => assert.equal(r.sides[w].place, 1));
  r.sides.forEach((x, i) => assert.equal(x.place, 1 + rows.filter((o) => o.score < rows[i].score).length));
  act(s, "id0", { type: "start" }, rng);
  assert.equal(result(s), null);
});

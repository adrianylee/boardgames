import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, buildDeck, scoreCards, scorePlayer, points, DECK, result } from "../src/engine.js";

let uid = 1000;
const c = (t, col = "navy") => ({ id: ++uid, t, c: col });
function table(n = 2) {
  const s = createRoom("TEST", "P0", "id0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  act(s, "id0", { type: "start" });
  s.turn = 0; s.starter = 0;
  return s;
}

test("deck: 58 cards with the rulebook's counts", () => {
  const d = buildDeck(), n = (t) => d.filter((x) => x.t === t).length;
  assert.equal(d.length, 58);
  assert.deepEqual(["crab", "boat", "fish", "swimmer", "shark", "shell", "octopus", "penguin", "sailor", "mermaid"].map(n), [9, 8, 7, 5, 5, 6, 5, 3, 2, 4]);
  assert.ok(["lighthouse", "shoal", "colony", "captain"].every((t) => n(t) === 1));
  assert.ok(DECK.mermaid.every((x) => x === "white"));
});

test("deck: colour totals match the published chart", () => {
  const tally = {};
  for (const c of buildDeck()) tally[c.c] = (tally[c.c] ?? 0) + 1;
  assert.deepEqual(tally, { navy: 9, sky: 9, black: 8, yellow: 8, green: 6, white: 4, purple: 4, grey: 4, lorange: 3, pink: 2, orange: 1 });
});

test("setup: two face-up discards, empty hands, 56 in the deck", () => {
  const s = table(3);
  assert.equal(s.deck.length, 56);
  assert.deepEqual(s.discards.map((d) => d.length), [1, 1]);
  assert.ok(s.players.every((p) => p.hand.length === 0));
});

test("scoring: duos, collectors, multipliers, mermaids, colour bonus", () => {
  assert.equal(scoreCards([c("crab"), c("crab"), c("crab"), c("boat"), c("boat"), c("fish")]).pts, 2);
  assert.equal(scoreCards([c("shark"), c("swimmer"), c("swimmer")]).pts, 1);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((k) => scoreCards(Array.from({ length: k }, () => c("shell"))).pts), [0, 2, 4, 6, 8, 10]);
  assert.deepEqual([1, 2, 3, 4, 5].map((k) => scoreCards(Array.from({ length: k }, () => c("octopus"))).pts), [0, 3, 6, 9, 12]);
  assert.deepEqual([1, 2, 3].map((k) => scoreCards(Array.from({ length: k }, () => c("penguin"))).pts), [1, 3, 5]);
  assert.deepEqual([1, 2].map((k) => scoreCards(Array.from({ length: k }, () => c("sailor"))).pts), [0, 5]);
  assert.equal(scoreCards([c("lighthouse"), c("boat"), c("boat"), c("boat")]).pts, 1 + 3);
  assert.equal(scoreCards([c("shoal"), c("fish"), c("fish")]).pts, 1 + 2);
  assert.equal(scoreCards([c("colony"), c("penguin"), c("penguin"), c("penguin")]).pts, 5 + 6, "rulebook example: 5 + 6");
  assert.equal(scoreCards([c("captain"), c("sailor"), c("sailor")]).pts, 5 + 6);
  // Rulebook example: two mermaids with 4 light blue and 3 green = 7.
  const hand = [c("mermaid", "white"), c("mermaid", "white"), ...Array.from({ length: 4 }, () => c("shell", "sky")), ...Array.from({ length: 3 }, () => c("octopus", "green"))];
  const sc = scoreCards(hand);
  assert.equal(sc.lines.find((l) => l.label === "Mermaids").pts, 7);
  assert.equal(sc.colorBonus, 4);
  assert.deepEqual(sc.mermaids, [{ c: "sky", n: 4, pts: 4 }, { c: "green", n: 3, pts: 3 }], "first mermaid counts the largest colour, the second the next");
});

test("mermaids: each names the colour it counts, extra mermaids score nothing, the view shows your next one", () => {
  const three = scoreCards([c("mermaid", "white"), c("mermaid", "white"), c("mermaid", "white"), c("shell", "navy")]);
  assert.deepEqual(three.mermaids, [{ c: "white", n: 3, pts: 3 }, { c: "navy", n: 1, pts: 1 }, { c: null, n: 0, pts: 0 }], "the white mermaids are a colour of their own");
  assert.deepEqual(scorePlayer([c("mermaid", "white"), c("boat", "navy"), c("boat", "navy")], [], new Set(["tornado"])).mermaids, [{ c: "navy", n: 2, pts: 0 }], "The Tornado: mermaids score nothing");
  const s = table();
  s.players[0].hand = [c("mermaid", "white"), c("boat", "navy"), c("boat", "navy")];
  const v = view(s, s.players[0].id);
  assert.deepEqual(v.players[0].mermaids, [{ c: "navy", n: 2, pts: 2 }]);
  assert.deepEqual(v.players[0].mermaidNext, { c: "navy", n: 2, pts: 2 }, "with two whites the first mermaid takes white, so a second would count navy");
  assert.equal(v.players[1].mermaids, null, "hidden hands stay hidden");
});

test("turn: draw two keep one; an empty discard pile must receive the discard", () => {
  const s = table();
  assert.throws(() => act(s, "id0", { type: "endTurn" }), /take a card/);
  act(s, "id0", { type: "takeDiscard", pile: 0 });
  assert.equal(s.players[0].hand.length, 1);
  act(s, "id0", { type: "endTurn" });
  act(s, "id1", { type: "drawDeck" });
  assert.equal(view(s, "id1").drawn.length, 2);
  assert.equal(view(s, "id0").drawn.length, 0, "drawn cards are private");
  const keep = s.drawn[0].id;
  assert.throws(() => act(s, "id1", { type: "keep", id: keep, pile: 1 }), /empty/);
  act(s, "id1", { type: "keep", id: keep, pile: 0 });
  assert.deepEqual(s.discards.map((d) => d.length), [1, 1]);
  assert.equal(s.deck.length, 54);
  assert.equal(view(s, "id0").players[1].hand, null, "opponent hands are hidden");
});

test("duos: boat gives another turn, fish draws, crab searches a pile, shark steals", () => {
  const s = table();
  s.players[0].hand = [c("boat"), c("boat"), c("fish"), c("fish"), c("crab"), c("crab"), c("shark"), c("swimmer")];
  s.players[1].hand = [c("shell")];
  s.step = "play";
  const ids = (t) => s.players[0].hand.filter((x) => x.t === t).map((x) => x.id).slice(0, 2);
  assert.throws(() => act(s, "id0", { type: "duo", ids: [ids("boat")[0], ids("fish")[0]] }), /duo/);
  act(s, "id0", { type: "duo", ids: ids("boat") });
  act(s, "id0", { type: "duo", ids: ids("fish") });
  assert.equal(s.deck.length, 55);
  s.discards[0].push(c("mermaid", "white"));
  act(s, "id0", { type: "duo", ids: ids("crab") });
  assert.equal(s.step, "crab");
  act(s, "id0", { type: "crabPile", pile: 0 });
  assert.equal(view(s, "id0").crab.cards.length, 2);
  assert.equal(view(s, "id1").crab.cards, null, "only the crab player sees the pile");
  act(s, "id0", { type: "crabTake", id: s.discards[0][1].id });
  assert.ok(s.players[0].hand.some((x) => x.t === "mermaid"));
  act(s, "id0", { type: "duo", ids: [ids("shark")[0], ids("swimmer")[0]] });
  assert.equal(s.step, "steal");
  act(s, "id0", { type: "steal", target: 1 });
  assert.equal(s.step, "stealPick");
  assert.throws(() => act(s, "id0", { type: "endTurn" }), /current action/);
  act(s, "id1", { type: "shuffleHand" });
  assert.equal(s.steal.shuffles, 1);
  assert.throws(() => act(s, "id0", { type: "shuffleHand" }), /Nobody/);
  act(s, "id0", { type: "stealPick", slot: 0 });
  assert.equal(s.players[1].hand.length, 0);
  assert.ok(s.players[0].hand.some((x) => x.t === "shell"), "the picked card moves to the thief");
  assert.equal(s.players[0].played.length, 4);
  act(s, "id0", { type: "endTurn" });
  assert.equal(s.turn, 0, "boat duo: the same player goes again");
  assert.equal(s.step, "draw");
});

test("STOP needs 7 points and scores everyone's cards", () => {
  const s = table();
  s.players[0].hand = [c("shell"), c("shell")]; s.step = "play";
  assert.throws(() => act(s, "id0", { type: "stop" }), /7 points/);
  s.players[0].hand = [c("shell"), c("shell"), c("shell"), c("shell"), c("penguin")];
  s.players[1].hand = [c("octopus"), c("octopus")];
  assert.equal(points(s, 0), 7);
  act(s, "id0", { type: "stop" });
  assert.equal(s.phase, "roundEnd");
  assert.deepEqual(s.players.map((p) => p.score), [7, 3]);
  assert.equal(s.starter, 1, "player to the left of the one who ended the round starts next");
  act(s, "id0", { type: "nextRound" });
  assert.equal(s.round, 2);
  assert.equal(s.turn, 1);
});

test("LAST CHANCE won: caller scores cards + colour bonus, others only colour bonus; caller is protected", () => {
  const s = table(3);
  s.players[0].hand = [c("shell", "sky"), c("shell", "sky"), c("shell", "sky"), c("shell", "navy"), c("penguin", "pink")]; s.step = "play";
  s.players[1].hand = [c("shark"), c("swimmer"), c("octopus", "green"), c("octopus", "green")];
  act(s, "id0", { type: "lastChance" });
  assert.equal(s.turn, 1);
  assert.ok(view(s, "id1").players[0].hand, "the caller's hand is revealed");
  act(s, "id1", { type: "takeDiscard", pile: 0 });
  act(s, "id1", { type: "duo", ids: ["shark", "swimmer"].map((t) => s.players[1].hand.find((x) => x.t === t).id) });
  assert.equal(s.step, "play", "nobody can be robbed: the caller is protected and P2 has no cards");
  assert.throws(() => act(s, "id1", { type: "stop" }), /already ending/);
  act(s, "id1", { type: "endTurn" });
  act(s, "id2", { type: "takeDiscard", pile: 1 });
  act(s, "id2", { type: "endTurn" });
  assert.equal(s.phase, "roundEnd");
  assert.equal(s.result.success, true);
  assert.equal(s.players[0].score, 7 + 3);
  assert.equal(s.players[1].score, s.result.rows[1].colorBonus);
  assert.equal(s.players[2].score, 1);
});

test("LAST CHANCE lost: caller scores only the colour bonus, others score their cards", () => {
  const s = table();
  s.players[0].hand = [c("shell", "sky"), c("shell", "sky"), c("shell", "navy"), c("shell", "navy"), c("penguin", "pink")]; s.step = "play";
  s.players[1].hand = [c("octopus"), c("octopus"), c("octopus"), c("octopus")];
  act(s, "id0", { type: "lastChance" });
  act(s, "id1", { type: "drawDeck" });
  act(s, "id1", { type: "keep", id: s.drawn[0].id, pile: 0 });
  act(s, "id1", { type: "endTurn" });
  assert.equal(s.result.success, false);
  assert.equal(s.players[0].score, 2);
  assert.ok(s.players[1].score >= 9);
});

test("deck running out voids the round; four mermaids win the game instantly", () => {
  const s = table();
  s.deck = s.deck.slice(0, 2);
  act(s, "id0", { type: "drawDeck" });
  act(s, "id0", { type: "keep", id: s.drawn[0].id, pile: 0 });
  act(s, "id0", { type: "endTurn" });
  assert.equal(s.phase, "roundEnd");
  assert.equal(s.result.type, "void");
  assert.deepEqual(s.players.map((p) => p.score), [0, 0]);
  const g = table();
  g.players[0].hand = [c("mermaid", "white"), c("mermaid", "white"), c("mermaid", "white")];
  g.discards[0].push(c("mermaid", "white"));
  act(g, "id0", { type: "takeDiscard", pile: 0 });
  assert.equal(g.phase, "over");
  assert.deepEqual(g.winners, [0]);
});

test("game ends at the target (2 players: 40)", () => {
  const s = table();
  s.players[0].score = 35;
  s.players[0].hand = [c("shell"), c("shell"), c("shell"), c("shell"), c("penguin")]; s.step = "play";
  act(s, "id0", { type: "stop" });
  assert.equal(s.phase, "over");
  assert.deepEqual(s.winners, [0]);
  act(s, "id0", { type: "rematch" });
  assert.equal(s.phase, "lobby");
});

test("result: null mid-game, then the winner first and the rest placed by score", () => {
  const s = table(3);
  assert.equal(result(s), null);
  s.players[0].score = 30;
  s.players[1].score = 12; s.players[2].score = 5;
  s.players[0].hand = [c("shell"), c("shell"), c("shell"), c("shell"), c("penguin")]; s.step = "play";
  s.players[1].hand = []; s.players[1].played = []; s.players[2].hand = []; s.players[2].played = [];
  act(s, "id0", { type: "stop" });
  assert.equal(s.phase, "over");
  assert.deepEqual(result(s), { kind: "versus", mode: null, sides: [{ players: ["id0"], place: 1 }, { players: ["id1"], place: 2 }, { players: ["id2"], place: 3 }] });
  act(s, "id0", { type: "rematch" });
  assert.equal(result(s), null);
});

test("result: four mermaids end the game with the caller first", () => {
  const g = table();
  g.players[0].hand = [c("mermaid", "white"), c("mermaid", "white"), c("mermaid", "white")];
  g.discards[0].push(c("mermaid", "white"));
  act(g, "id0", { type: "takeDiscard", pile: 0 });
  assert.equal(result(g).sides.find((x) => x.players[0] === "id0").place, 1);
  assert.equal(result(g).sides.find((x) => x.players[0] === "id1").place, 2);
});

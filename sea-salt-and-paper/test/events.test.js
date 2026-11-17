// Extra Pepper: who each event card goes to at the end of a round, and that a held card's rule
// applies to its holder (and only its holder) in the rounds after.
import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, points, EVENTS } from "../src/engine.js";

let nid = 5000;
const c = (t, col = "navy") => ({ id: ++nid, t, c: col });
// Three players mid-round with Extra Pepper on, no event in play, player 0 to play.
function table() {
  const s = createRoom("ABCD", "P0", "id0");
  join(s, "P1", "id1"); join(s, "P2", "id2");
  act(s, "id0", { type: "option", key: "pepper", value: true });
  act(s, "id0", { type: "option", key: "salt", value: true });
  act(s, "id0", { type: "start" });
  Object.assign(s, { turn: 0, step: "play", event: null, extraTurns: 0, lastChance: null, stung: [] });
  s.discards = [[c("boat", "navy")], [c("fish", "yellow")]];
  for (const p of s.players) { p.hand = []; p.played = []; p.event = null; p.score = 0; }
  return s;
}
// The deck runs out as player 0 ends their turn: the round ends unscored, so the award goes by the
// scores set before it.
function endRoundAt(s, scores) {
  scores.forEach((v, i) => (s.players[i].score = v));
  s.deck = []; s.turn = 0; s.step = "play";
  act(s, "id0", { type: "endTurn" });
}

const AWARD = { hermit: "fewest", sunfish: "fewest", rodeo: "fewest", shells: "fewest", kraken: "most", tornado: "most", mermaids3: "fewest", chest: "most", diodon: "most", angelfish: "fewest", dolphins: "fewest", reef: "fewest" };
test("every event card has the award direction listed here", () => {
  assert.deepEqual(Object.fromEntries(Object.entries(EVENTS).map(([k, e]) => [k, e.award])), AWARD);
});

for (const [key, award] of Object.entries(AWARD)) {
  test(`${key}: at the end of the round it goes to the player with the ${award} points and is shown to everyone`, () => {
    const s = table();
    s.event = key;
    endRoundAt(s, [12, 6, 0]);
    const to = award === "most" ? 0 : 2;
    assert.equal(s.phase, "roundEnd");
    assert.equal(s.players[to].event, key, "the card is in front of the right player");
    assert.deepEqual(s.players.filter((_, i) => i !== to).map((p) => p.event), [null, null]);
    assert.ok(s.events.some((e) => e.t === "eventWon" && e.by === to && e.event === key), "an eventWon event names the winner");
    for (const id of ["id0", "id1", "id2"]) assert.equal(view(s, id).players[to].event, key, `${id} sees who holds it`);
  });
}

test("a tie for the award discards the event card", () => {
  const s = table();
  s.event = "kraken";
  endRoundAt(s, [9, 9, 0]);
  assert.deepEqual(s.players.map((p) => p.event), [null, null, null]);
  assert.ok(s.events.some((e) => e.t === "eventDiscard" && e.event === "kraken"));
});

test("a holder keeps the card while they stay in position and loses it when overtaken", () => {
  const s = table();
  s.players[2].event = "shells"; // fewest
  endRoundAt(s, [10, 5, 1]);
  assert.equal(s.players[2].event, "shells");
  act(s, "id0", { type: "nextRound" });
  Object.assign(s, { turn: 0, step: "play", event: null });
  endRoundAt(s, [10, 0, 1]);
  assert.equal(s.players[2].event, null);
  assert.ok(s.events.some((e) => e.t === "eventLost" && e.by === 2 && e.event === "shells"));
});

// Each held card's rule, for its holder (player 0) and not for player 1.
const holding = (key) => { const s = table(); s.players[0].event = key; return s; };
const playDuo = (s, pi, cards) => { s.players[pi].hand.push(...cards); s.turn = pi; s.step = "play"; act(s, "id" + pi, { type: "duo", ids: cards.map((x) => x.id) }); };

test("held Hermit Crab: a crab pair takes one card from each discard pile", () => {
  const s = holding("hermit");
  assert.ok(view(s, "id0").myEffects.includes("hermit"));
  playDuo(s, 0, [c("crab"), c("crab")]);
  assert.deepEqual(s.players[0].hand.map((x) => x.t).sort(), ["boat", "fish"]);
  assert.equal(s.events.filter((e) => e.t === "hermitTake").length, 2);
  s.discards = [[c("boat")], [c("fish")]];
  playDuo(s, 1, [c("crab"), c("crab")]);
  assert.equal(s.step, "crab", "without the card a crab pair searches one pile");
});

test("held Sunfish: a fish pair draws two cards", () => {
  const s = holding("sunfish");
  playDuo(s, 0, [c("fish"), c("fish")]);
  assert.equal(s.players[0].hand.length, 2);
  playDuo(s, 1, [c("fish"), c("fish")]);
  assert.equal(s.players[1].hand.length, 1);
});

test("held Water Rodeo: swimmer and shark pairs become duos", () => {
  const s = holding("rodeo");
  s.players[1].hand = [c("crab")]; s.players[2].hand = [c("crab")];
  playDuo(s, 0, [c("swimmer"), c("swimmer")]);
  assert.equal(s.step, "swap");
  const t = table();
  t.players[0].hand = [c("crab")];
  assert.throws(() => playDuo(t, 1, [c("swimmer"), c("swimmer")]), /duo/i);
});

test("held Dance of the Shells: each shell scores 2", () => {
  const s = holding("shells");
  s.players[0].hand = [c("shell"), c("shell"), c("shell")]; s.players[1].hand = [c("shell"), c("shell"), c("shell")];
  assert.equal(points(s, 0), 6); assert.equal(points(s, 1), 4);
});

test("held Kraken: each octopus scores 1", () => {
  const s = holding("kraken");
  s.players[0].hand = [c("octopus"), c("octopus"), c("octopus")]; s.players[1].hand = [c("octopus"), c("octopus"), c("octopus")];
  assert.equal(points(s, 0), 3); assert.equal(points(s, 1), 6);
});

test("held Tornado: mermaids score nothing", () => {
  const s = holding("tornado");
  const hand = () => [c("mermaid", "white"), c("boat"), c("boat")];
  s.players[0].hand = hand(); s.players[1].hand = hand();
  assert.equal(points(s, 0), 1); assert.equal(points(s, 1), 3);
});

test("held Treasure Chest: 10 points to end the round", () => {
  const s = holding("chest");
  const eight = () => [c("shell"), c("shell"), c("shell"), c("shell"), c("shell"), c("crab"), c("crab")];
  s.players[0].hand = eight();
  assert.equal(points(s, 0), 9);
  assert.equal(view(s, "id0").threshold, 10);
  assert.throws(() => act(s, "id0", { type: "stop" }), /10 points/);
  s.players[1].hand = eight(); s.turn = 1; s.step = "play";
  act(s, "id1", { type: "stop" });
  assert.equal(s.phase, "roundEnd");
});

test("held Diodon Fish: no STOP, only LAST CHANCE", () => {
  const s = holding("diodon");
  s.players[0].hand = Array.from({ length: 5 }, () => c("shell"));
  assert.throws(() => act(s, "id0", { type: "stop" }), /Diodon/);
  act(s, "id0", { type: "lastChance" });
  assert.equal(s.lastChance.caller, 0);
  const t = holding("diodon");
  t.players[1].hand = Array.from({ length: 5 }, () => c("shell")); t.turn = 1;
  act(t, "id1", { type: "stop" });
  assert.equal(t.phase, "roundEnd");
});

test("held Dance of the Mermaids: three mermaids win", () => {
  const s = holding("mermaids3");
  s.players[0].hand = [c("mermaid", "white"), c("mermaid", "white")];
  s.discards[0].push(c("mermaid", "white")); s.step = "draw";
  act(s, "id0", { type: "takeDiscard", pile: 0 });
  assert.equal(s.phase, "over"); assert.deepEqual(s.winners, [0]);
  const t = holding("mermaids3");
  t.players[1].hand = [c("mermaid", "white"), c("mermaid", "white")];
  t.discards[0].push(c("mermaid", "white")); t.turn = 1; t.step = "draw";
  act(t, "id1", { type: "takeDiscard", pile: 0 });
  assert.equal(t.phase, "play");
});

test("held Angelfish: matching discard tops let the holder take one before passing", () => {
  const s = holding("angelfish");
  s.discards = [[c("fish", "sky")], [c("boat", "sky")]];
  act(s, "id0", { type: "endTurn" });
  assert.equal(s.step, "angel");
  act(s, "id0", { type: "angelPick", pile: 1 });
  assert.equal(s.players[0].hand.at(-1).t, "boat");
  assert.equal(s.turn, 1);
  s.discards = [[c("fish", "sky")], [c("boat", "sky")]]; s.step = "play";
  act(s, "id1", { type: "endTurn" });
  assert.equal(s.turn, 2, "without the card the turn passes");
});

test("held Dolphins: discarding a collection card adds the top card of the deck", () => {
  const draw = (s, pi) => {
    s.turn = pi; s.step = "draw"; s.deck.push(c("crab"), c("shell"));
    act(s, "id" + pi, { type: "drawDeck" });
    const crab = s.drawn.find((x) => x.t === "crab");
    act(s, "id" + pi, { type: "keep", id: crab.id, pile: 0 });
    return s.players[pi].hand.length;
  };
  const s = holding("dolphins");
  assert.equal(draw(s, 0), 2);
  assert.ok(s.events.some((e) => e.t === "dolphins" && e.by === 0));
  assert.equal(draw(s, 1), 1);
});

test("held Coral Reef: the holder may hide a shell and becomes immune", () => {
  const s = holding("reef");
  s.players[0].hand = [c("shell"), c("crab")];
  act(s, "id0", { type: "reef", id: s.players[0].hand[0].id });
  assert.equal(s.players[0].reef.length, 1);
  s.players[1].hand = [c("swimmer"), c("shark"), c("shell")]; s.turn = 1; s.step = "play";
  s.players[2].hand = [];
  act(s, "id1", { type: "duo", ids: s.players[1].hand.slice(0, 2).map((x) => x.id) });
  assert.equal(s.step, "play", "nobody to steal from: the holder is immune");
  assert.throws(() => act(s, "id1", { type: "reef", id: s.players[1].hand[0].id }), /Coral Reef/);
});

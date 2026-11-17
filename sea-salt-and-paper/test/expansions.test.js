import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, buildDeck, scorePlayer, points, EVENTS } from "../src/engine.js";

let nid = 1000;
const c = (t, col = "navy") => ({ id: ++nid, t, c: col });
function table(n = 2, opts = {}) {
  const s = createRoom("ABCD", "P0", "id0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  for (const [k, v] of Object.entries(opts)) act(s, "id0", { type: "option", key: k, value: v });
  act(s, "id0", { type: "start" });
  s.turn = 0; s.step = "play";
  for (const p of s.players) p.hand = [];
  return s;
}

test("Extra Salt adds 8 cards and keeps the published colour totals", () => {
  const d = buildDeck({ salt: true });
  assert.equal(d.length, 66);
  const tally = {}; for (const x of d) tally[x.c] = (tally[x.c] ?? 0) + 1;
  assert.deepEqual(tally, { navy: 10, sky: 10, black: 9, yellow: 9, green: 7, white: 5, purple: 5, grey: 4, lorange: 3, pink: 3, orange: 1 });
  assert.equal(buildDeck().length, 58);
});

test("Extra Salt scoring: cast of crabs, lobster/jellyfish combos, seahorse, starfish trios", () => {
  assert.equal(scorePlayer([c("castcrabs"), c("crab"), c("crab"), c("crab")], []).pts, 3 + 1, "1 per crab + one crab pair; the cast is not a crab");
  assert.equal(scorePlayer([c("lobster"), c("crab"), c("crab"), c("crab")], []).pts, 1 + 1, "lobster+crab, then a crab pair");
  assert.equal(scorePlayer([c("swimmer"), c("jellyfish"), c("swimmer"), c("shark")], []).pts, 2);
  // Seahorse fills the gap that gains most: 1 sailor -> 2 sailors = +5.
  const sh = scorePlayer([c("seahorse"), c("sailor"), c("shell"), c("shell")], []);
  assert.equal(sh.seahorse, "sailor");
  assert.equal(sh.pts, 5 + 2);
  assert.equal(scorePlayer([c("seahorse")], []).pts, 0, "needs at least one card of the collection");
  assert.equal(scorePlayer([c("seahorse"), c("sailor"), c("sailor")], []).pts, 5, "cannot exceed the collection maximum");
  // A starfish trio is worth 3; a lone starfish is worth nothing.
  assert.equal(scorePlayer([], [[c("boat"), c("boat"), c("starfish")]]).pts, 3);
  assert.equal(scorePlayer([c("starfish")], []).pts, 0);
});

test("Extra Salt duos: jellyfish stings opponents, lobster looks at five, starfish cancels effects", () => {
  const s = table(3, { salt: true });
  const p = s.players[0];
  p.hand = [c("swimmer"), c("jellyfish"), c("lobster"), c("crab"), c("boat"), c("boat"), c("starfish")];
  act(s, "id0", { type: "duo", ids: [p.hand[0].id, p.hand[1].id] });
  assert.deepEqual(s.stung.sort(), [1, 2]);
  const before = s.deck.length;
  act(s, "id0", { type: "duo", ids: [p.hand.find((x) => x.t === "lobster").id, p.hand.find((x) => x.t === "crab").id] });
  assert.equal(s.step, "lobster");
  assert.equal(view(s, "id0").lobster.length, 5);
  act(s, "id0", { type: "lobsterPick", id: s.lobster[2].id });
  assert.equal(s.deck.length, before - 1);
  assert.equal(s.step, "play");
  const boats = p.hand.filter((x) => x.t === "boat"), star = p.hand.find((x) => x.t === "starfish");
  act(s, "id0", { type: "duo", ids: [boats[0].id, boats[1].id, star.id] });
  assert.equal(s.extraTurns, 0, "starfish cancels the boat's extra turn");
  assert.equal(p.played.at(-1).length, 3);
  act(s, "id0", { type: "endTurn" });
  // Player 1 is stung: only the top card of the deck, no duos, no ending the round.
  assert.equal(s.turn, 1);
  assert.throws(() => act(s, "id1", { type: "takeDiscard", pile: 0 }), /stung/);
  const h = s.players[1].hand.length;
  act(s, "id1", { type: "drawDeck" });
  assert.equal(s.players[1].hand.length, h + 1);
  assert.equal(s.step, "play");
  assert.throws(() => act(s, "id1", { type: "stop" }), /stung/);
  act(s, "id1", { type: "endTurn" });
  assert.ok(!s.stung.includes(1));
});

test("Extra Pepper: an event is revealed each round and awarded by score", () => {
  const s = table(2, { pepper: true });
  assert.ok(EVENTS[s.event]);
  s.event = "kraken"; // award: most points
  s.players[0].score = 10; s.players[1].score = 0;
  s.players[0].hand = [c("octopus"), c("octopus"), c("octopus"), c("shell"), c("shell"), c("shell"), c("shell")];
  act(s, "id0", { type: "stop" });
  assert.equal(s.players[0].event, "kraken");
  assert.equal(s.phase, "roundEnd");
  assert.equal(s.result.rows[0].pts, 3 + 6, "kraken: octopuses score 1 each");
});

test("Extra Pepper: point and rule events change scoring and ending", () => {
  const s = table(2, { pepper: true });
  s.event = "shells";
  assert.equal(points(s, 0), 0);
  s.players[0].hand = [c("shell"), c("shell"), c("shell")];
  assert.equal(points(s, 0), 6, "dance of the shells: 2 each");
  s.event = "tornado"; s.players[0].hand = [c("mermaid", "white"), c("boat", "navy"), c("boat", "navy")];
  assert.equal(points(s, 0), 1, "tornado: mermaids score nothing");
  s.event = "chest"; s.players[0].hand = Array.from({ length: 4 }, () => c("shell"));
  assert.throws(() => act(s, "id0", { type: "stop" }), /10 points/);
  s.event = "diodon"; s.players[0].hand = Array.from({ length: 5 }, () => c("shell"));
  assert.throws(() => act(s, "id0", { type: "stop" }), /Diodon/);
  act(s, "id0", { type: "lastChance" });
  assert.ok(s.lastChance);
});

test("Extra Pepper: rodeo pairs, hermit crab, sunfish, coral reef immunity", () => {
  const s = table(2, { pepper: true });
  const p = s.players[0], q = s.players[1];
  s.event = "rodeo";
  q.hand = [c("penguin"), c("sailor")]; q.played = [[c("boat"), c("boat")]];
  p.hand = [c("swimmer"), c("swimmer"), c("shark"), c("shark"), c("shell")];
  act(s, "id0", { type: "duo", ids: [p.hand[0].id, p.hand[1].id] });
  assert.equal(s.step, "swap");
  act(s, "id0", { type: "swapTarget", target: 1 });
  assert.equal(view(s, "id0").swap.hand.length, 2);
  const mine = p.hand.find((x) => x.t === "shell"), theirs = q.hand[0];
  act(s, "id0", { type: "swapPick", mine: mine.id, theirs: theirs.id });
  assert.ok(p.hand.includes(theirs) && q.hand.includes(mine));
  act(s, "id0", { type: "duo", ids: p.hand.filter((x) => x.t === "shark").map((x) => x.id) });
  assert.equal(s.step, "pairSteal");
  act(s, "id0", { type: "pairSteal", target: 1, index: 0 });
  assert.equal(q.played.length, 0);
  assert.equal(p.played.length, 3);

  s.event = "hermit"; s.discards = [[c("fish")], [c("octopus")]];
  p.hand = [c("crab"), c("crab")];
  act(s, "id0", { type: "duo", ids: p.hand.map((x) => x.id) });
  assert.equal(p.hand.length, 2, "one card from each discard pile");
  s.event = "sunfish"; p.hand = [c("fish"), c("fish")];
  act(s, "id0", { type: "duo", ids: p.hand.map((x) => x.id) });
  assert.equal(p.hand.length, 2, "two cards from the deck");

  s.event = "reef"; q.hand = [c("shell"), c("crab")]; s.turn = 1; s.step = "play";
  act(s, "id1", { type: "reef", id: q.hand[0].id });
  assert.equal(q.reef.length, 1);
  s.turn = 0; s.step = "play"; p.hand = [c("swimmer"), c("shark")];
  act(s, "id0", { type: "duo", ids: p.hand.map((x) => x.id) });
  assert.equal(s.step, "play", "an immune opponent cannot be stolen from");
});

test("Extra Pepper: angelfish, dolphins and the three-mermaid win", () => {
  const s = table(2, { pepper: true });
  const p = s.players[0];
  s.event = "angelfish"; s.discards = [[c("fish", "sky")], [c("boat", "sky")]];
  act(s, "id0", { type: "endTurn" });
  assert.equal(s.step, "angel");
  act(s, "id0", { type: "angelPick", pile: 1 });
  assert.equal(s.turn, 1);
  s.turn = 0; s.step = "draw"; s.event = "dolphins";
  s.deck.push(c("crab"), c("shell"));
  act(s, "id0", { type: "drawDeck" });
  const shell = s.drawn.find((x) => x.t === "shell"), crab = s.drawn.find((x) => x.t === "crab");
  const before = p.hand.length;
  act(s, "id0", { type: "keep", id: crab.id, pile: s.discards[0].length ? (s.discards[1].length ? 0 : 1) : 0 });
  assert.equal(p.hand.length, before + 2, "discarding a collection card draws the top card");
  assert.ok(shell);
  s.event = "mermaids3"; s.step = "draw"; p.hand = [c("mermaid", "white"), c("mermaid", "white")];
  s.discards[0].push(c("mermaid", "white"));
  act(s, "id0", { type: "takeDiscard", pile: 0 });
  assert.equal(s.phase, "over");
});

test("Extra Pepper: a second card makes the player choose; holders lose cards when overtaken", () => {
  const s = table(2, { pepper: true });
  s.players[1].event = "kraken"; s.players[1].score = 20; s.players[0].score = 0;
  s.event = "chest"; // award: most points; everyone needs 10 points this round
  s.players[0].hand = Array.from({ length: 6 }, () => c("shell"));
  act(s, "id0", { type: "stop" });
  assert.deepEqual(s.eventChoice, { player: 1, cards: ["kraken", "chest"] });
  assert.throws(() => act(s, "id0", { type: "nextRound" }), /choose/);
  act(s, "id1", { type: "keepEvent", event: "chest" });
  assert.equal(s.players[1].event, "chest");
  // Player 0 overtakes: player 1 no longer has the most points and loses the card.
  s.players[0].score = 30;
  act(s, "id0", { type: "nextRound" });
  s.turn = 0; s.step = "play"; s.players[0].hand = Array.from({ length: 6 }, () => c("shell"));
  if (s.event === "chest" || s.event === "diodon") s.event = "shells";
  act(s, "id0", { type: s.event === "diodon" ? "lastChance" : "stop" });
  assert.equal(s.players[1].event === "chest", false);
});

test("random games with both expansions always end cleanly", () => {
  for (let g = 0; g < 40; g++) {
    const s = createRoom("ABCD", "P0", "id0");
    const n = 2 + (g % 3);
    for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
    act(s, "id0", { type: "option", key: "salt", value: g % 2 === 0 });
    act(s, "id0", { type: "option", key: "pepper", value: g % 4 < 2 });
    act(s, "id0", { type: "start" });
    let guard = 0;
    while (s.phase !== "over" && guard++ < 4000) {
      if (s.phase === "roundEnd") { if (s.eventChoice) act(s, s.players[s.eventChoice.player].id, { type: "keepEvent", event: s.eventChoice.cards[1] }); else act(s, "id0", { type: "nextRound" }); continue; }
      const pi = s.turn, id = s.players[pi].id, p = s.players[pi];
      const v = view(s, id);
      switch (s.step) {
        case "draw": act(s, id, Math.random() < 0.5 || !s.discards.some((d) => d.length) || s.stung.includes(pi) ? { type: "drawDeck" } : { type: "takeDiscard", pile: s.discards[0].length ? 0 : 1 }); break;
        case "keep": { const empty = s.discards.findIndex((d) => !d.length); act(s, id, { type: "keep", id: s.drawn[0].id, pile: empty >= 0 ? empty : 0 }); break; }
        case "crab": if (s.crab.pile == null) act(s, id, { type: "crabPile", pile: s.discards[0].length ? 0 : 1 }); else act(s, id, { type: "crabTake", id: s.discards[s.crab.pile][0].id }); break;
        case "steal": act(s, id, { type: "steal", target: v.stealTargets[0] }); break;
        case "stealPick": act(s, id, { type: "stealPick", slot: 0 }); break;
        case "lobster": act(s, id, { type: "lobsterPick", id: s.lobster[0].id }); break;
        case "swap": if (s.swap.target == null) act(s, id, { type: "swapTarget", target: v.stealTargets[0] }); else act(s, id, { type: "swapPick", skip: true }); break;
        case "pairSteal": { const t = v.pairTargets[0]; act(s, id, { type: "pairSteal", target: t, index: s.players[t].played.findIndex((g2) => g2.length === 2) }); break; }
        case "angel": act(s, id, { type: "angelPick", pile: 0 }); break;
        case "play": {
          if (!s.stung.includes(pi)) {
            const h = p.hand;
            let pair = null;
            for (let i = 0; i < h.length && !pair; i++) for (let j = i + 1; j < h.length && !pair; j++) { try { const tmp = structuredClone(s); act(tmp, id, { type: "duo", ids: [h[i].id, h[j].id] }); pair = [h[i].id, h[j].id]; } catch {} }
            if (pair && Math.random() < 0.7) { act(s, id, { type: "duo", ids: pair }); break; }
            try { if (points(s, pi) >= v.threshold && Math.random() < 0.4) { act(s, id, { type: Math.random() < 0.5 && !v.myEffects.includes("diodon") ? "stop" : "lastChance" }); break; } } catch {}
          }
          act(s, id, { type: "endTurn" });
        }
      }
    }
    assert.equal(s.phase, "over", `game ${g} did not finish`);
  }
});

test("the view says which collection a seahorse fills, for its holder and for everyone once revealed", () => {
  const s = table(2, { salt: true });
  const [p, q] = s.players;
  p.hand = [c("seahorse", "white"), c("sailor"), c("shell"), c("shell")];
  q.hand = [c("seahorse", "white"), c("crab")];
  assert.equal(view(s, "id0").players[0].seahorse, "sailor", "the scoring's own choice: a second sailor is worth most");
  assert.equal(view(s, "id0").players[1].seahorse, null, "a hidden hand says nothing");
  assert.equal(view(s, "id1").players[1].seahorse, null, "no collection to grow: not counting");
  q.revealed = true;
  assert.equal(view(s, "id0").players[1].seahorse, null);
  p.hand = [c("octopus"), c("octopus")];
  assert.equal(view(s, "id0").players[0].seahorseNext, "octopus", "what a seahorse would fill if it joined your hand");
});

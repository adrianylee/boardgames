import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, score, count, units, fame, canClaim, waitingOn, rank, maxPlayers, settleReveal, REVEAL_STEPS, result } from "../src/engine.js";
import { CARDS, SPIRITS } from "../public/cards.js";

const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
function table(n = 2, opts = {}, seed = 7) {
  const s = createRoom("ABCD", "P0", "id0");
  act(s, "id0", { type: "opts", opts });
  for (let i = 1; i < n; i++) join(s, "P" + i, "id" + i);
  act(s, "id0", { type: "start" }, seeded(seed));
  return s;
}
const tableau = (played, sanct = [], under = {}) => ({ played, sanct, under });
// Plays a whole game with each seat taking the first legal option, returning the final state.
function autoplay(s, rng = seeded(3), finishReveal = true) {
  for (let guard = 0; (s.phase !== "over" || (finishReveal && s.reveal.step < REVEAL_STEPS)) && guard < 2000; guard++) {
    if (s.phase === "over") { for (const p of s.players) act(s, p.id, { type: "ready" }); settleReveal(s, s.players.map((p) => p.id)); continue; }
    if (s.phase === "keep") for (const p of s.players) if (!p.kept) act(s, p.id, { type: "keep", cards: p.hand.slice(0, 3) }, rng);
    if (s.phase === "choose") for (const p of s.players) if (s.phase === "choose" && !p.choice) act(s, p.id, { type: "choose", card: p.hand[Math.floor(rng() * p.hand.length)] }, rng);
    if (s.phase === "draft") {
      const p = s.players[s.order[s.turn]], v = view(s, p.id);
      if (v.pending === "region") act(s, p.id, { type: "take", card: s.market[0] });
      else if (v.pending === "sanct") act(s, p.id, { type: "sanct", card: p.offer.at(-1) });
      else if (v.pending === "spirit") act(s, p.id, { type: "spirit", card: v.claimable[0] });
    }
  }
  return s;
}

test("catalog: 68 base Regions numbered 1-68, 45 base Sanctuaries, People from Below adds 9 + 8, 15 Meteors, 13 Spirits", () => {
  const all = Object.values(CARDS);
  const of = (set, kind) => all.filter((c) => c.set === set && c.id[0] === kind);
  assert.equal(of("base", "r").length, 68);
  assert.deepEqual(of("base", "r").map((c) => c.n).sort((a, b) => a - b), Array.from({ length: 68 }, (_, i) => i + 1));
  assert.equal(of("base", "s").length, 45);
  assert.equal(of("below", "r").length, 9);
  assert.equal(of("below", "s").length, 8);
  assert.equal(of("stars", "m").length, 15);
  assert.equal(SPIRITS.length, 13);
  for (const m of of("stars", "m")) assert.ok(CARDS["r" + m.n], `meteor ${m.n} shares a base duration`);
});

test("setup: 3 Regions each, players + 1 on the market, 7 seats only with People from Below", () => {
  for (const n of [2, 4, 6]) {
    const s = table(n);
    assert.ok(s.players.every((p) => p.hand.length === 3));
    assert.equal(s.market.length, n + 1);
    assert.equal(s.deck.length, 68 - 3 * n - (n + 1));
  }
  assert.equal(maxPlayers({ below: false }), 6);
  const s = createRoom("ABCD", "P0", "id0");
  for (let i = 1; i < 6; i++) join(s, "P" + i, "id" + i);
  assert.throws(() => join(s, "P6", "id6"), /full/);
  act(s, "id0", { type: "opts", opts: { below: true } });
  join(s, "P6", "id6");
  act(s, "id0", { type: "opts", opts: { below: false } });
  assert.ok(s.opts.below, "7 seated players keep People from Below on");
});

test("the deck holds out for 8 rounds at the largest table", () => {
  const six = autoplay(table(6, {}, 11));
  assert.equal(six.phase, "over");
  assert.ok(six.players.every((p) => p.played.length === 8));
  const seven = autoplay(table(7, { below: true, stars: true, veil: true }, 12));
  assert.ok(seven.players.every((p) => p.played.length === 8));
});

test("a higher duration than your previous Region finds 1 Sanctuary plus 1 per clue; the lowest card drafts first", () => {
  const s = table(2);
  const [a, b] = s.players;
  a.hand = ["r10", "r49", "r1"]; a.played = ["r15"]; a.sanct = ["s9"];
  b.hand = ["r5", "r2", "r3"]; b.played = ["r30"];
  const clueA = count("clue", units({ ...a, played: ["r15", "r49"] }));
  act(s, a.id, { type: "choose", card: "r49" });
  assert.deepEqual(waitingOn(s), [b.id]);
  act(s, b.id, { type: "choose", card: "r5" });
  assert.equal(a.offer.length, 1 + clueA);
  assert.equal(b.offer.length, 0, "a lower card finds nothing");
  assert.deepEqual(s.order, [1, 0]);
});

test("no Sanctuary on round 1, since there is no previous Region", () => {
  const s = table(3);
  for (const p of s.players) act(s, p.id, { type: "choose", card: p.hand[0] });
  assert.ok(s.players.every((p) => p.offer.length === 0));
});

test("a Meteor ties above the base card of the same duration", () => {
  assert.ok(rank("m27") > rank("r27"));
  assert.ok(rank("m27") < rank("r28"));
  const s = table(2, { stars: true });
  const [a, b] = s.players;
  a.hand = ["m27", "r1", "r2"]; a.played = ["r27"];
  b.hand = ["r27", "r3", "r4"]; b.played = ["m27"];
  act(s, a.id, { type: "choose", card: "m27" });
  act(s, b.id, { type: "choose", card: "r27" });
  assert.ok(a.offer.length >= 1, "meteor after the same base number finds a Sanctuary");
  assert.equal(b.offer.length, 0, "base after the meteor does not");
  assert.deepEqual(s.order, [1, 0], "the meteor drafts after the base card");
});

test("scoring: each Region sees only itself and the Regions to its right, plus every Sanctuary", () => {
  // r17: blue, needs 2 chimeras, scores 3 per stone. r1 (red) shows stone + chimera, r18 shows a chimera.
  const left = score(tableau(["r17", "r1", "r18"]));
  const r17 = left.steps.find((x) => x.id === "r17");
  assert.equal(r17.ok, true);
  assert.equal(r17.pts, 3 * count("stone", units(tableau(["r17", "r1", "r18"]))));
  const right = score(tableau(["r1", "r18", "r17"]));
  assert.equal(right.steps.find((x) => x.id === "r17").ok, false, "played last, r17 sees no chimeras");
});

test("scoring formulas: flat, per wonder, per either biome, colour set, wonder set", () => {
  const t = tableau(["r1", "r2", "r3", "r9"]);
  const us = units(t);
  assert.equal(fame({ flat: 4 }, us), 4);
  assert.equal(fame({ per: "stone", pts: 2 }, us), 2 * count("stone", us));
  assert.equal(fame({ per: ["red", "blue"], pts: 1 }, us), count("red", us) + count("blue", us));
  const four = units(tableau(["r1", "r2", "r3", "r9"].filter(Boolean)));
  assert.equal(count("colorSet", four), Math.min(...["red", "green", "blue", "yellow"].map((c) => count(c, four))));
  assert.equal(count("wonderSet", units(tableau(["r0"]))), 1);
});

test("final total adds Region fame from right to left and then every Sanctuary", () => {
  const t = tableau(["r3", "r68", "r70"], ["s5"]);
  const r = score(t);
  assert.equal(r.total, r.steps.reduce((a, x) => a + x.pts + (x.spiritPts ?? 0), 0));
  assert.equal(r.steps.at(-1).id, "s5", "sanctuaries score last");
  assert.equal(r.steps.find((x) => x.id === "r3").pts, 4);
  assert.equal(r.steps.find((x) => x.id === "r68").ok, false, "r68 needs five stones");
});

test("Under Starry Skies: Meteors and Regions sharing their last digit stay face up from the start", () => {
  // m24 scores 2 per night; r40 (night) played left of it is still seen because 40 does not end in 4, but r34 (night, ends in 4) is lit.
  const r = score(tableau(["r34", "r40", "m24", "r2"]));
  assert.equal(r.steps.find((x) => x.id === "r34").lit, true);
  assert.equal(r.steps.find((x) => x.id === "r40").lit, false);
  const m24 = r.steps.find((x) => x.id === "m24");
  assert.equal(m24.ok, true);
  assert.equal(m24.pts, 2, "only the lit night card r34 is seen, r40 stays face down");
});

test("Under Starry Skies: a destroy quest only scores by giving up Sanctuaries, and the best choice is taken", () => {
  // m7 (12 fame, destroy 1). s1 is kept for its own fame when another Sanctuary can be destroyed instead.
  const t = tableau(["r3", "m7"], ["s5", "s22"]);
  const r = score(t);
  const m7 = r.steps.find((x) => x.id === "m7");
  assert.equal(m7.pts, 12);
  assert.equal(r.destroyed.length, 1);
  const kept = r.steps.filter((x) => x.id[0] === "s").map((x) => x.id);
  assert.equal(kept.length, 1);
  const none = score(tableau(["r3", "m7"]));
  assert.equal(none.steps.find((x) => x.id === "m7").pts, 0, "no Sanctuary to destroy, no fame");
});

test("Under Starry Skies: thresholds on clues, night and yellow cards", () => {
  const nights = ["r20", "r21", "r22", "r23"];
  assert.equal(score(tableau(["m4", ...nights])).steps.find((x) => x.id === "m4").pts, 15, "five night cards counting itself");
  assert.equal(score(tableau(["m4", ...nights.slice(1)])).steps.find((x) => x.id === "m4").pts, 0);
});

test("Beyond the Veil: a Spirit already met when revealed needs one more matching card", () => {
  const s = table(2, { veil: true });
  const [a] = s.players;
  const bear = "v5";
  s.spirits = [bear]; s.vbase = { [bear]: { [a.id]: 3, [s.players[1].id]: 0 } };
  const greens = Object.values(CARDS).filter((c) => c.set === "base" && c.id[0] === "r" && c.b === "green").map((c) => c.id);
  a.played = greens.slice(0, 3);
  assert.equal(count("green", units(a)), 3);
  assert.equal(canClaim(s, a, bear), false);
  a.played.push(greens[3]);
  assert.equal(canClaim(s, a, bear), true);
});

test("Beyond the Veil: a Spirit tucks under this round's Region and scores with it", () => {
  const t = tableau(["r3", "r11", "r12"], [], { 2: "v6" });
  const r = score(t);
  const step = r.steps.find((x) => x.at === 2);
  assert.equal(step.spirit, "v6");
  assert.equal(step.spiritPts, 3);
  assert.equal(count("stone", units(t)), count("stone", units(tableau(["r3", "r11", "r12"]))) + 1, "the Spirit's wonders count");
});

test("ties go to the lowest total exploration duration", () => {
  const s = table(2);
  const [a, b] = s.players;
  Object.assign(s, { round: 8, phase: "choose" });
  a.hand = ["r2"]; b.hand = ["r1"];
  act(s, a.id, { type: "choose", card: "r2" });
  act(s, b.id, { type: "choose", card: "r1" });
  assert.equal(s.phase, "over");
  assert.equal(a.score, 0); assert.equal(b.score, 0);
  assert.deepEqual(s.winners, [1]);
});

test("advanced variant: keep 3 of 5, the rest return to the deck", () => {
  const s = table(3, { advanced: true });
  assert.equal(s.phase, "keep");
  assert.ok(s.players.every((p) => p.hand.length === 5));
  for (const p of s.players) act(s, p.id, { type: "keep", cards: p.hand.slice(1, 4) });
  assert.equal(s.phase, "choose");
  assert.ok(s.players.every((p) => p.hand.length === 3));
  assert.equal(s.deck.length + s.market.length + 9, 68);
});

test("full games with every module end with 8 Regions each and a ranked winner", () => {
  for (const [n, opts] of [[2, {}], [3, { below: true }], [4, { stars: true }], [5, { veil: true }], [7, { below: true, stars: true, veil: true, advanced: true }]]) {
    const s = autoplay(table(n, opts, n * 5));
    assert.equal(s.phase, "over");
    for (const p of s.players) {
      assert.equal(p.played.length, 8);
      assert.equal(p.hand.length, 2);
      assert.equal(p.score, score(p).total);
    }
    assert.ok(s.winners.length >= 1);
    const v = view(s, s.players[0].id);
    assert.equal(v.players[1].hand, null, "other hands stay hidden");
  }
});

test("rematch returns to the lobby with the same seats and options", () => {
  const s = autoplay(table(2, { veil: true }));
  act(s, "id0", { type: "rematch" });
  assert.equal(s.phase, "lobby");
  assert.equal(s.players.length, 2);
  assert.equal(s.opts.veil, true);
});

test("final reveal: a tile flips only once every connected player is ready, and future fame stays hidden", () => {
  const s = autoplay(table(3, { stars: true }, 21), seeded(4), false);
  const [a, b, c] = s.players, online = [a.id, b.id];
  assert.equal(s.reveal.step, 0);
  const v0 = view(s, a.id, online);
  assert.equal(v0.winners, null, "no winner before the last tile");
  assert.ok(v0.summary.players.every((r) => r.total === null && r.steps.length === 0));
  assert.ok(v0.players.every((p) => p.score === null));
  act(s, a.id, { type: "ready" });
  act(s, a.id, { type: "ready" });
  assert.equal(settleReveal(s, online), false, "waiting for the second connected player");
  assert.deepEqual(waitingOn(s), [b.id, c.id]);
  act(s, b.id, { type: "ready" });
  assert.equal(settleReveal(s, online), true, "the disconnected third player is not waited on");
  assert.equal(s.reveal.step, 1);
  assert.deepEqual(view(s, a.id, online).summary.players.map((r) => r.steps.map((st) => st.at)), [[7], [7], [7]], "only the last Region is revealed");
  assert.throws(() => act(s, a.id, { type: "rematch" }), /Finish the reveal/);
  for (let k = 1; k < REVEAL_STEPS; k++) { for (const p of s.players) act(s, p.id, { type: "ready" }); settleReveal(s, online); }
  const done = view(s, a.id, online);
  assert.ok(done.winners.length >= 1);
  assert.deepEqual(done.summary.players.map((r) => r.total), s.players.map((p) => score(p).total));
  assert.throws(() => act(s, a.id, { type: "ready" }), /finished/);
});

test("party result is null until the game is over, then ranks every player by score with the engine's winner first", () => {
  const s = table(3);
  assert.equal(result(createRoom("ABCD", "P0", "id0")), null);
  assert.equal(result(s), null);
  autoplay(s, seeded(3), false);
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides.map((x) => x.players[0]), s.players.map((p) => p.id));
  s.winners.forEach((i) => assert.equal(r.sides[i].place, 1));
  r.sides.forEach((x, i) => { if (!s.winners.includes(i)) assert.ok(x.place >= 2); });
});

test("party result gives players with lower scores a later place and ties the same place", () => {
  const s = table(4);
  autoplay(s, seeded(3), false);
  s.players.forEach((p, i) => { p.score = [30, 30, 10, 20][i]; });
  s.winners = [0];
  assert.deepEqual(result(s).sides.map((x) => x.place), [1, 2, 4, 3]);
});

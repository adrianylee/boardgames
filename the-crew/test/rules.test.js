import test from "node:test";
import assert from "node:assert/strict";
import { fullDeck, trickWinner, legalCards, commPosition, tricksPerMission } from "../src/cards.js";
import { TASKS, evaluate, dealBlocks, TASK_BY_KEY } from "../src/tasks.js";
import { MISSIONS, missionFor } from "../src/missions.js";

const find = (text) => TASKS.find((t) => t.text === text) ?? assert.fail("no task: " + text);

// plays: array of tricks, each [[player, card], ...]
function ctx(n, tricks, owner, { T = tricksPerMission(n), captain = 0, unplayed = [] } = {}) {
  const resolved = tricks.map((pl) => {
    const plays = pl.map(([p, card]) => ({ p, card }));
    return { lead: plays[0].p, plays, winner: trickWinner(plays) };
  });
  const wins = Array.from({ length: n }, () => []), cards = Array.from({ length: n }, () => []);
  resolved.forEach((tr, i) => { wins[tr.winner].push(i); cards[tr.winner].push(...tr.plays.map((x) => x.card)); });
  const over = resolved.length === T;
  return { n, T, resolved: resolved.length, over, owner, captain, tricks: resolved, wins, cards, unplayed: new Set(over ? [] : unplayed), leads: resolved.map((t) => ({ p: t.plays[0].p, card: t.plays[0].card })) };
}
const ev = (text, c, extra = {}) => evaluate({ ...find(text), ...extra }, c);

test("deck and tables", () => {
  assert.equal(fullDeck().length, 40);
  assert.equal(TASKS.length, 96);
  assert.equal(MISSIONS.length, 32);
  for (const t of TASKS) { assert.equal(t.d.length, 3); assert.ok(t.d.every((x) => x >= 1 && x <= 6), t.text); }
  assert.deepEqual([3, 4, 5].map(tricksPerMission), [13, 10, 8]);
  assert.equal(missionFor(33).diff, 18);
  assert.equal(missionFor(36).diff, 21);
});

test("trick winner and following suit", () => {
  assert.equal(trickWinner([{ p: 0, card: "g3" }, { p: 1, card: "g5" }, { p: 2, card: "g9" }]), 2);
  assert.equal(trickWinner([{ p: 0, card: "g3" }, { p: 1, card: "y9" }, { p: 2, card: "g1" }]), 0);
  assert.equal(trickWinner([{ p: 0, card: "g9" }, { p: 1, card: "s1" }, { p: 2, card: "s3" }]), 2);
  assert.equal(trickWinner([{ p: 0, card: "s2" }, { p: 1, card: "s4" }]), 1);
  assert.deepEqual(legalCards(["g1", "y2", "s1"], "g5"), ["g1"]);
  assert.deepEqual(legalCards(["y2", "s1"], "g5"), ["y2", "s1"]);
  assert.deepEqual(legalCards(["g1", "s1", "s4"], "s2"), ["s1", "s4"]);
});

test("communication positions", () => {
  const hand = ["p2", "p5", "p9", "y4", "g1", "g7", "s3"];
  assert.equal(commPosition(hand, "p9"), "top");
  assert.equal(commPosition(hand, "p2"), "bottom");
  assert.equal(commPosition(hand, "p5"), null);
  assert.equal(commPosition(hand, "y4"), "only");
  assert.equal(commPosition(hand, "s3"), null);
});

test("trick comparison tasks use bounds, not just the end", () => {
  const t = (txt, tricks, owner, o) => ev(txt, ctx(4, tricks, owner, o));
  // Player 1 wins nothing in 6 of 10 tricks while player 2 has 6: "more than everyone" is dead.
  const lots = Array.from({ length: 6 }, (_, i) => [[2, `b${i + 1}`], [0, "g1"], [1, "g2"], [3, "g3"]]);
  assert.equal(t("Win more tricks than everyone else", lots, 1), "failed");
  assert.equal(t("Win more tricks than everyone else", lots.slice(0, 2), 1), "pending");
  assert.equal(t("Win fewer tricks than everyone else", lots.slice(0, 1), 2), "pending");
  assert.equal(t("Win more tricks than the captain", lots.slice(0, 2), 1), "pending");
});

test("trick tasks", () => {
  const c = (tricks, owner) => ctx(4, tricks, owner);
  // blue 5 wins a trick that holds a 3 and a 4 off-colour
  assert.equal(ev("Win a trick with a 5", c([[[0, "b5"], [1, "b2"], [2, "y9"], [3, "g8"]]], 0)), "done");
  assert.equal(ev("Win a trick with a 5", c([[[0, "b5"], [1, "b7"], [2, "y9"], [3, "g8"]]], 0)), "pending");
  assert.equal(ev("Win a trick with a 5", c([[[0, "b5"], [1, "s1"], [2, "y9"], [3, "g8"]]], 0)), "pending");
  assert.equal(ev("Win a 5 with a 7", c([[[0, "b7"], [1, "b5"], [2, "y9"], [3, "g8"]]], 0)), "done");
  assert.equal(ev("Win a 5 with a 7", c([[[0, "b7"], [1, "b5"], [2, "y9"], [3, "g8"]]], 1)), "pending");
  assert.equal(ev("Win any 6 with another 6", c([[[0, "b6"], [1, "b2"], [2, "y6"], [3, "g8"]]], 0)), "done");
  assert.equal(ev("Win any 6 with another 6", c([[[0, "b6"], [1, "b2"], [2, "y9"], [3, "g8"]]], 0)), "pending");
  assert.equal(ev("Win a trick worth more than 23 / 28 / 31 (3 / 4 / 5 crew), no submarines", c([[[0, "b9"], [1, "b3"], [2, "y2"], [3, "g1"]]], 0)), "pending");
  assert.equal(ev("Win a trick worth more than 23 / 28 / 31 (3 / 4 / 5 crew), no submarines", c([[[0, "b9"], [1, "b9"], [2, "b9"], [3, "b9"]]], 0)), "done");
  assert.equal(ev("Win a trick worth less than 8 / 12 / 16 (3 / 4 / 5 crew), no submarines", c([[[0, "b3"], [1, "b1"], [2, "y2"], [3, "g1"]]], 0)), "done");
  assert.equal(ev("Win a trick with only even numbers", c([[[0, "b8"], [1, "b2"], [2, "y9"], [3, "g8"]]], 0)), "pending");
  assert.equal(ev("Win a trick with only even numbers", c([[[0, "b8"], [1, "b2"], [2, "y2"], [3, "g4"]]], 0)), "done");
  assert.equal(ev("Win the pink 7 with a submarine", c([[[0, "p7"], [1, "s1"], [2, "p2"], [3, "p3"]]], 1)), "done");
  assert.equal(ev("Win the pink 7 with a submarine", c([[[0, "p7"], [1, "p9"], [2, "p2"], [3, "p3"]]], 1)), "pending");
  assert.equal(ev("Win as many green as yellow cards in one trick (at least one each)", c([[[0, "g7"], [1, "y1"], [2, "p1"], [3, "b1"]]], 0)), "done");
});

test("named cards fail the moment another diver wins one", () => {
  const trick = [[0, "b1"], [1, "b2"], [2, "g1"], [3, "g2"]];
  assert.equal(ev("Win the blue 1, 2 and 3", ctx(4, [trick], 2)), "failed");
  assert.equal(ev("Win the blue 1, 2 and 3", ctx(4, [trick], 2)), "failed");
  assert.equal(ev("Win the blue 1, 2 and 3", ctx(4, [[[0, "b1"], [1, "b2"], [2, "g1"], [3, "g2"]]], 2)), "failed");
  assert.equal(ev("Win the blue 1, 2 and 3", ctx(4, [[[1, "b2"], [2, "b1"], [3, "g1"], [0, "g2"]]], 1)), "pending");
  assert.equal(ev("Win the blue 1, 2 and 3", ctx(4, [[[1, "b3"], [2, "b1"], [3, "b2"], [0, "g2"]]], 1)), "done");
  assert.equal(ev("Win the green 2 in the last trick", ctx(4, [[[0, "g2"], [1, "g1"], [2, "y1"], [3, "b1"]]], 0)), "failed");
});

test("counting tasks", () => {
  const c = (tricks, owner, unplayed = []) => ctx(4, tricks, owner, { unplayed });
  const t9 = [[0, "p9"], [1, "p1"], [2, "p2"], [3, "p3"]];
  assert.equal(ev("Win at least three 9s", c([t9], 0, ["b9", "y9", "g9"])), "pending");
  assert.equal(ev("Win at least three 9s", c([t9], 0, ["b9"])), "failed");
  assert.equal(ev("Win exactly two 9s", c([t9], 0, ["b9", "y9"])), "pending");
  assert.equal(ev("Win no pink cards", c([t9], 0, [])), "failed");
  assert.equal(ev("Win no pink cards", c([t9], 1, [])), "pending");
  assert.equal(ev("Win at least five pink cards", c([t9], 0, [])), "failed");
  assert.equal(ev("Win exactly one pink card", c([[[0, "p9"], [1, "p8"], [2, "y1"], [3, "y2"]]], 0, [])), "failed");
});

test("submarine tasks", () => {
  assert.equal(ev("Win the 1 submarine and no other", ctx(4, [[[0, "g5"], [1, "s1"], [2, "g1"], [3, "g2"]]], 1, { unplayed: ["s2", "s3", "s4"] })), "pending");
  assert.equal(ev("Win the 1 submarine and no other", ctx(4, [[[0, "g5"], [1, "s1"], [2, "g1"], [3, "g2"]], [[1, "s2"], [2, "g1"], [3, "g2"], [0, "g3"]]], 1, { unplayed: ["s3", "s4"] })), "failed");
  assert.equal(ev("Win exactly two submarines", ctx(4, [], 0, { unplayed: ["s1", "s2"] })), "pending");
  const t = find("Win exactly three submarines");
  assert.ok(dealBlocks(t, [["s1", "s2", "s3", "s4"], [], []]));
  assert.ok(!dealBlocks(t, [["s1", "s2", "s3"], ["s4"], []]));
  assert.ok(dealBlocks(find("Win the 1 submarine and no other"), [["s1", "s4", "g1"], []]));
  assert.ok(dealBlocks(find("Win the 2 submarine and no other"), [["s2", "s4"], []]));
  assert.ok(dealBlocks(find("Win exactly two submarines"), [["s2", "s3", "s4"], []]));
  assert.ok(!dealBlocks(find("Win the 3 submarine"), [["s1", "s2", "s3", "s4"], []]));
});

test("lead, avoid and position tasks", () => {
  const t1 = [[0, "p1"], [1, "p2"], [2, "p3"], [3, "p4"]];
  assert.equal(ev("Don't open a trick with a pink or green card", ctx(4, [t1], 0)), "failed");
  assert.equal(ev("Don't open a trick with a pink or green card", ctx(4, [t1], 1)), "pending");
  assert.equal(ev("Don't win any of the first three tricks", ctx(4, [t1], 3)), "failed");
  assert.equal(ev("Don't win any of the first three tricks", ctx(4, [t1], 0)), "pending");
  assert.equal(ev("Win the first trick", ctx(4, [t1], 3)), "done");
  assert.equal(ev("Win the first trick", ctx(4, [t1], 0)), "failed");
  assert.equal(ev("Win only the first trick", ctx(4, [t1, [[3, "g9"], [0, "g2"], [1, "g3"], [2, "g4"]]], 3)), "failed");
  assert.equal(ev("Don't win any 9s", ctx(4, [[[0, "y9"], [1, "y2"], [2, "y3"], [3, "y4"]]], 0)), "failed");
  assert.equal(ev("Don't win any 1s, 2s or 3s", ctx(4, [[[0, "y9"], [1, "s1"], [2, "y3"], [3, "y4"]]], 1)), "failed");
});

test("tricks in a row", () => {
  const T = (w) => [[w, "y9"], [(w + 1) % 4, "y1"], [(w + 2) % 4, "y2"], [(w + 3) % 4, "y3"]];
  assert.equal(ev("Win two tricks in a row", ctx(4, [T(0), T(1), T(0), T(0)], 0)), "done");
  assert.equal(ev("Win two tricks in a row", ctx(4, [T(0), T(1), T(0)], 0)), "pending");
  assert.equal(ev("Win exactly three tricks, all in a row", ctx(4, [T(0), T(1), T(0), T(1), T(0)], 0)), "failed");
  assert.equal(ev("Win exactly three tricks, all in a row", ctx(4, [T(0), T(0), T(0), T(1)], 0)), "pending");
  assert.equal(ev("Win exactly three tricks, all in a row", ctx(4, [T(0), T(0), T(0), T(0)], 0)), "failed");
  assert.equal(ev("Do not win two tricks in a row", ctx(4, [T(0), T(0)], 0)), "failed");
  assert.equal(ev("Do not win two tricks in a row", ctx(4, [T(0), T(1), T(0)], 0)), "pending");
  assert.equal(ev("Win X tricks (state X openly)", ctx(4, [T(0), T(0)], 0), { x: 1 }), "failed");
  assert.equal(ev("Win X tricks (state X openly)", ctx(4, [T(0), T(1)], 0), { x: 1 }), "pending");
});

test("a finished mission never leaves a task pending", () => {
  const n = 4, T = 10;
  const deck = fullDeck().filter((c) => c[0] !== "s");
  const tricks = Array.from({ length: T }, (_, i) => [[0, deck[i * 4 % 36]], [1, deck[(i * 4 + 1) % 36]], [2, deck[(i * 4 + 2) % 36]], [3, deck[(i * 4 + 3) % 36]]]);
  for (const t of TASKS) for (const owner of [0, 1, 2, 3]) {
    const r = evaluate({ ...t, x: 2 }, ctx(n, tricks, owner));
    assert.notEqual(r, "pending", `${t.text} (owner ${owner})`);
  }
});

test("mission table matches the logbook", () => {
  const m = (n) => missionFor(n);
  assert.equal(m(6).assign, "allToOne");
  assert.equal(m(9).comm, "currents");
  assert.equal(m(10).assign, "captainOrPass");
  assert.equal(m(11).comm, "rapture");
  assert.deepEqual([14, 15, 16].map((n) => m(n).rt.secs), [210, 180, 150]);
  assert.deepEqual([14, 15, 16].map((n) => m(n).rt.fallback), ["currents", "rapture", "none"]);
  assert.equal(m(26).rt.secs, 300);
  assert.equal(m(26).rt.fallbackDiff, 12);
  assert.equal(m(26).volunteers, 2);
  assert.equal(m(25).assign, "captainSkipped");
  assert.equal(m(19).assign, "captainHardest");
  assert.deepEqual([8, 12, 21, 23, 27].map((n) => m(n).assign), Array(5).fill("none"));
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 13, 17, 18, 19, 20, 22, 24, 25, 28, 29, 30, 31].map((n) => m(n).diff), [1, 2, 3, 4, 5, 5, 6, 7, 4, 8, 5, 9, 9, 9, 10, 11, 12, 12, 14, 15, 16, 17]);
  assert.ok(m(32).fixed.every((k) => TASK_BY_KEY[k] != null));
});

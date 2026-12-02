import { test } from "node:test";
import assert from "node:assert/strict";
import { parseResult, outcomes, rank, boardOf, foldBoards, seatOutcomes, winnerSeats } from "../src/stats.js";
import { result as mind } from "../../the-mind/src/engine.js";
import { result as justOne } from "../../just-one/src/engine.js";

const roster = (entries) => new Map(Object.entries(entries));
const versus = (...sides) => parseResult({ kind: "versus", sides: sides.map(([players, place]) => ({ players, place })) });

test("a win against bots only does not count", () => {
  assert.deepEqual(outcomes(versus([["a"], 1], [["bot1"], 2], [["bot2"], 3]), roster({ a: "u1" })), []);
});

test("one other person on an opposing side makes the game count, guest or not", () => {
  const r = versus([["a"], 1], [["guest"], 2]);
  assert.deepEqual(outcomes(r, roster({ a: "u1", guest: null })), [{ userId: "u1", won: true, score: null, unit: null }]);
});

test("any bot in the game means it doesn't count for anyone", () => {
  assert.deepEqual(outcomes(versus([["a"], 1], [["b"], 2], [["bot"], 3]), roster({ a: "u1", b: "u2" })), []);
  assert.deepEqual(outcomes({ kind: "coop", mode: "standard", players: ["a", "b", "bot"], success: true, reached: 5, unit: "rounds" }, roster({ a: "u1", b: "u2" })), []);
});

test("a shared first place is a win for everyone tied", () => {
  const r = versus([["a"], 1], [["b"], 1], [["c"], 3]);
  assert.deepEqual(outcomes(r, roster({ a: "u1", b: "u2", c: "u3" })).map((o) => o.won), [true, true, false]);
});

test("teammates on one side count only when a person sits on the other side", () => {
  assert.deepEqual(outcomes(versus([["a", "b"], 1], [["bot"], 2]), roster({ a: "u1", b: "u2" })), []);
  assert.equal(outcomes(versus([["a", "b"], 2], [["c"], 1]), roster({ a: "u1", b: "u2", c: null })).length, 2);
});

test("co-op counts every account when at least two people played, with how far the team got", () => {
  const r = parseResult({ kind: "coop", players: ["a", "b", "c"], success: false, reached: 6, unit: "levels" });
  assert.deepEqual(outcomes(r, roster({ a: "u1", b: null, c: "u3" })), [{ userId: "u1", won: false, score: 6, unit: "levels" }, { userId: "u3", won: false, score: 6, unit: "levels" }]);
  assert.deepEqual(outcomes(r, roster({ a: "u1" })), []);
});

test("mode defaults to standard and malformed results are rejected", () => {
  assert.equal(versus([["a"], 1], [["b"], 2]).mode, "standard");
  assert.throws(() => parseResult({ kind: "versus", sides: [{ players: ["a"], place: 1 }] }));
  assert.throws(() => parseResult({ kind: "coop", players: [] , success: true }));
});

test("The Mind succeeds at 8 of 12 levels with two players", () => {
  const players = [{ id: "a" }, { id: "b" }];
  assert.equal(mind({ phase: "lost", level: 9, maxLevel: 12, players }).success, true);
  assert.equal(mind({ phase: "lost", level: 8, maxLevel: 12, players }).success, false);
  assert.equal(mind({ phase: "play", level: 3, maxLevel: 12, players }), null);
});

test("Just One succeeds at 8 of 13 cards", () => {
  const players = [{ id: "a" }, { id: "b" }, { id: "c" }];
  assert.deepEqual([8, 7].map((score) => justOne({ phase: "over", score, players }).success), [true, false]);
});

test("each board ranks by win rate, wins, games played and score, with shared places", () => {
  const record = (username, wins, played, best, mode = "coop") => ({ username, mode, wins, played, best });
  const rows = [
    record("Most wins", 12, 20, 100),
    record("Tie B", 7, 10, 10),
    record("Tie A", 7, 10, 10),
    record("Best score", 7, 10, 11),
    record("More wins at the same rate", 14, 20, 9),
    record("Higher rate", 2, 2, 0),
    record("One loss", 0, 1, 500),
    record("Two losses", 0, 2, 10),
    record("Low score", 7, 10, -10),
    record("No score", 7, 10, null),
    record("Other mode", 0, 1, 0, "versus"),
  ];
  const placed = rank(rows).map(({ username, place }) => [username, place]);
  assert.deepEqual(placed, [
    ["Higher rate", 1], ["More wins at the same rate", 2], ["Best score", 3],
    ["Tie A", 4], ["Tie B", 4], ["Low score", 6], ["No score", 7], ["Most wins", 8],
    ["Two losses", 9], ["One loss", 10], ["Other mode", 1],
  ]);
});

test("each team member on the winning side gets a win", () => {
  const r = parseResult({ kind: "versus", mode: "versus", sides: [{ players: ["a", "b"], place: 1 }, { players: ["c", "d"], place: 2 }] });
  assert.deepEqual(outcomes(r, roster({ a: "u1", b: "u2", c: "u3", d: null })).map((o) => [o.userId, o.won]), [["u1", true], ["u2", true], ["u3", false]]);
});

test("game stats keep only declared keys, for accounts whose game counted", async () => {
  const { statRows, foldStats } = await import("../src/stats.js");
  const defs = [{ key: "stolen", agg: "sum" }, { key: "fastestWin", agg: "min" }];
  const raw = { a: { stolen: 4, fastestWin: 300, secret: 9 }, b: { stolen: 2 }, bot: { stolen: 50 } };
  const rows = statRows(raw, roster({ a: "u1", b: "u2" }), new Set(["u1"]), defs);
  assert.deepEqual(rows, [{ userId: "u1", key: "stolen", value: 4 }, { userId: "u1", key: "fastestWin", value: 300 }]);
  assert.deepEqual(statRows(raw, roster({ a: "u1" }), new Set(["u1"]), []), [], "a game without declared stats keeps none");
  const folded = foldStats([
    { username: "ana", key: "stolen", total: 9, high: 6, low: 3, mean: 4.5 },
    { username: "ana", key: "fastestWin", total: 900, high: 500, low: 400, mean: 450 },
  ], defs);
  assert.deepEqual(folded, { ana: { stolen: 9, fastestWin: 400 } });
});

test("versus results carry each player's final score, and solo runs count for their one player", async () => {
  const r = parseResult({ kind: "versus", sides: [{ players: ["a"], place: 1 }, { players: ["b"], place: 2 }], scores: { a: 120, b: 80, c: "x" } });
  assert.deepEqual(outcomes(r, roster({ a: "u1", b: "u2" })).map((o) => [o.userId, o.won, o.score]), [["u1", true, 120], ["u2", false, 80]]);
  const solo = parseResult({ kind: "solo", mode: "time-trial", players: ["a"], seconds: 83.46 });
  assert.deepEqual(outcomes(solo, roster({ a: "u1" })), [{ userId: "u1", won: true, score: 83.5, unit: "seconds" }]);
  assert.deepEqual(outcomes(solo, roster({ a: null })), [], "a guest's time is not recorded");
  assert.throws(() => parseResult({ kind: "solo", players: ["a", "b"], seconds: 10 }), "a solo run has exactly one player");
});

test("each board shows the figure its game declares: best, lowest, a running total, furthest or fastest", async () => {
  const { pickBest, scoreDef } = await import("../src/stats.js");
  const row = { kind: "versus", high: 90, low: 12, since: 40 };
  assert.equal(pickBest(row, { agg: "max" }), 90);
  assert.equal(pickBest(row, { agg: "min" }), 12);
  assert.equal(pickBest(row, { agg: "sum" }), 40, "Cactus lifetime points count only since the player's reset");
  assert.equal(pickBest(row, null), null);
  assert.equal(pickBest({ kind: "coop", high: 7, low: 1 }, null), 7);
  assert.equal(pickBest({ kind: "solo", unit: "seconds", high: 99, low: 61.2 }, null), 61.2);
  assert.equal(pickBest({ kind: "solo", unit: "points", high: 20, low: -2 }, { agg: "max" }), 20);
  const spot = { scoreModes: { "time-trial": { agg: "min" } } };
  assert.equal(scoreDef(spot, "time-trial").agg, "min");
  assert.equal(scoreDef(spot, "tower"), null);
});

test("a completed scored solo run counts as a win and preserves a negative score", () => {
  const solo = parseResult({ kind: "solo", mode: "solo", players: ["a"], score: -6 });
  assert.deepEqual(outcomes(solo, roster({ a: "u1" })), [{ userId: "u1", won: true, score: -6, unit: "points" }]);
  assert.equal(seatOutcomes(solo).get("a").score, -6);
  assert.deepEqual(winnerSeats(solo), ["a"]);
});

test("time trials rank by runs first and faster time breaks equal records", () => {
  const runner = (username, runs, best) => ({ username, kind: "solo", mode: "time-trial", unit: "seconds", played: runs, wins: runs, best });
  const rows = [runner("Fast", 1, 30), runner("Slow", 2, 90), runner("Faster", 2, 60)];
  assert.deepEqual(rank(rows).map((r) => r.username), ["Faster", "Slow", "Fast"]);
});

const twoBoards = { boards: [{ id: "standard", label: "Classic", modes: ["standard"] }, { id: "solo", label: "Time trial", modes: ["time-trial"] }] };

test("a mode with its own board keeps it; every other mode folds into the main board", () => {
  assert.equal(boardOf(twoBoards, "time-trial"), "solo");
  assert.equal(boardOf(twoBoards, "standard"), "standard");
  assert.equal(boardOf(twoBoards, "expansion"), "standard", "a variant shares the main board");
  assert.equal(boardOf({}, "anything"), "standard", "a game without boards has one");
});

test("folding adds wins and games, keeps the best and worst score, and keeps boards apart", () => {
  const rows = [
    { username: "Ana", mode: "standard", kind: "versus", wins: 2, played: 5, high: 40, low: 10, since: 50 },
    { username: "Ana", mode: "expansion", kind: "versus", wins: 1, played: 3, high: 55, low: 5, since: null },
    { username: "Ana", mode: "time-trial", kind: "solo", wins: 4, played: 4, high: 90, low: 31, since: null },
    { username: "Ben", mode: "expansion", kind: "versus", wins: 3, played: 3, high: 20, low: 20, since: 20 },
  ];
  const out = foldBoards(rows, twoBoards), find = (u, m) => out.find((r) => r.username === u && r.mode === m);
  assert.deepEqual({ ...find("Ana", "standard") }, { username: "Ana", mode: "standard", kind: "versus", wins: 3, played: 8, high: 55, low: 5, since: 50 });
  assert.equal(find("Ana", "solo").played, 4, "the time trial stays on its own board");
  assert.equal(find("Ben", "standard").wins, 3);
  assert.equal(out.length, 3);
});

test("each seat gets its own place, dead last and score; winners are seats, never names", () => {
  const r = { kind: "versus", sides: [{ players: ["a"], place: 1 }, { players: ["b"], place: 2 }, { players: ["c"], place: 3 }], scores: { a: 30, b: 20, c: 5 } };
  const o = seatOutcomes(r);
  assert.deepEqual(o.get("a"), { won: true, place: 1, last: false, score: 30 });
  assert.deepEqual(o.get("c"), { won: false, place: 3, last: true, score: 5 }, "third of three is dead last");
  assert.equal(o.get("b").last, false);
  assert.deepEqual(winnerSeats(r), ["a"]);
  assert.deepEqual(winnerSeats({ kind: "versus", sides: [{ players: ["a"], place: 1 }, { players: ["b"], place: 1 }] }), ["a", "b"], "a shared first place names both");
  assert.deepEqual(seatOutcomes({ kind: "coop", players: ["a", "b"], success: false, reached: 4, unit: "rounds" }).get("a"), { won: false, place: null, last: false, score: 4 });
  assert.deepEqual(winnerSeats({ kind: "coop", players: ["a", "b"], success: false }), [], "nobody wins a lost co-op game");
  assert.deepEqual(seatOutcomes(parseResult({ kind: "solo", players: ["a"], seconds: 42.5 })).get("a").score, 42.5);
});
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseResult, outcomes, rank } from "../src/stats.js";
import { result as mind } from "../../the-mind/src/engine.js";
import { result as justOne } from "../../just-one/src/engine.js";

const roster = (entries) => new Map(Object.entries(entries));
const versus = (...sides) => parseResult({ kind: "versus", sides: sides.map(([players, place]) => ({ players, place })) });

test("a win against bots only does not count", () => {
  assert.deepEqual(outcomes(versus([["a"], 1], [["bot1"], 2], [["bot2"], 3]), roster({ a: "u1" })), []);
});

test("one other person on an opposing side makes the game count, guest or not", () => {
  const r = versus([["a"], 1], [["guest"], 2], [["bot"], 3]);
  assert.deepEqual(outcomes(r, roster({ a: "u1", guest: null })), [{ userId: "u1", won: true, score: null, unit: null }]);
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

test("co-op boards rank by furthest reached, then games played", () => {
  const rows = [{ username: "a", kind: "coop", played: 9, wins: 0, best: 5 }, { username: "b", kind: "coop", played: 2, wins: 0, best: 8 }, { username: "c", kind: "coop", played: 4, wins: 0, best: 5 }];
  assert.deepEqual(rank(rows).map((r) => r.username), ["b", "a", "c"]);
});

test("versus boards rank by win rate, then games played", () => {
  const rows = [{ username: "a", kind: "versus", played: 4, wins: 2 }, { username: "b", kind: "versus", played: 1, wins: 1 }, { username: "c", kind: "versus", played: 8, wins: 4 }];
  assert.deepEqual(rank(rows).map((r) => r.username), ["b", "c", "a"]);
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

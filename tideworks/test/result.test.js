import assert from "node:assert/strict";
import { test } from "node:test";
import { result } from "../src/engine.js";

test("reports final scores and shares the same rank for tied players", () => {
  const players = [{ id: "a", score: 12 }, { id: "b", score: 9 }, { id: "c", score: 12 }];
  assert.equal(result({ phase: "play", players }), null);
  assert.deepEqual(result({ phase: "done", players }), {
    kind: "versus", mode: null,
    sides: [
      { players: ["a"], place: 1 },
      { players: ["b"], place: 3 },
      { players: ["c"], place: 1 },
    ],
    scores: { a: 12, b: 9, c: 12 },
  });
});

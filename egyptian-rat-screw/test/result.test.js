import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, result } from "../src/engine.js";

const NOW = 1_000_000;
function table(n) {
  const s = createRoom("TEST", "P0", "p0");
  for (let i = 1; i < n; i++) join(s, "P" + i, "p" + i);
  act(s, "p0", { type: "start" }, NOW);
  return s;
}

test("result is null before a round starts and while it is running", () => {
  const s = createRoom("TEST", "P0", "p0");
  join(s, "P1", "p1");
  assert.equal(result(s), null);
  act(s, "p0", { type: "start" }, NOW);
  assert.equal(s.phase, "play");
  assert.equal(result(s), null);
});

test("the last player holding cards takes first place and everyone else shares second", () => {
  const s = table(3);
  const all = s.players.flatMap((p) => p.hand.splice(0));
  s.players[0].hand = all.slice(0, all.length - 2);
  s.players[1].hand = [{ r: 2, s: "S", id: 900 }];
  s.players[2].hand = [{ r: 4, s: "H", id: 901 }];
  s.turn = 1;
  s.lastFlipAt = 0;
  act(s, "p1", { type: "flip" }, NOW);
  assert.equal(s.players[1].out, true);
  s.turn = 2;
  act(s, "p2", { type: "flip" }, NOW + 1000);
  assert.equal(s.phase, "play");
  assert.equal(result(s), null, "players who are out can still slap back in");
  for (const id of ["p1", "p2", "p1", "p2"]) act(s, id, { type: "slap", fromBox: true }, NOW + 5000);
  assert.equal(s.phase, "over");
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides, [{ players: ["p0"], place: 1 }, { players: ["p1"], place: 2 }, { players: ["p2"], place: 2 }]);
});

test("a draw vote ends the round without a result", () => {
  const s = table(2);
  act(s, "p0", { type: "vote", on: true, online: ["p0", "p1"] }, NOW);
  act(s, "p1", { type: "vote", on: true, online: ["p0", "p1"] }, NOW);
  assert.equal(s.phase, "lobby");
  assert.equal(result(s), null);
});

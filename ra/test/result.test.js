import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, result } from "../src/engine.js";

function endEpochByRa(s) {
  s.raCount = s.raMax - 1;
  s.bag.push("ra");
  act(s, s.players[s.turn].id, { type: "draw" });
}

test("result is null until the third epoch is scored, then places every player by score", () => {
  const s = createRoom("TEST", "A", "a");
  join(s, "B", "b"); join(s, "C", "c");
  assert.equal(result(s), null);
  act(s, "a", { type: "start" });
  assert.equal(result(s), null);
  for (let e = 1; e <= 3; e++) {
    s.players.forEach((p, i) => { p.tiles = { gold: 4 * i }; });
    endEpochByRa(s);
    if (e < 3) { assert.equal(result(s), null, "mid-game"); act(s, "a", { type: "next" }); }
  }
  assert.equal(s.phase, "over");
  assert.deepEqual(s.winners, [2]);
  assert.deepEqual(result(s), { kind: "versus", mode: null, sides: [
    { players: ["a"], place: 3 }, { players: ["b"], place: 2 }, { players: ["c"], place: 1 },
  ] });
});

test("a score tie broken by the highest sun leaves the loser in second; traders rank separately", () => {
  const s = createRoom("TEST", "A", "a");
  join(s, "B", "b");
  act(s, "a", { type: "option", key: "traders", value: true });
  act(s, "a", { type: "start" });
  s.epoch = 3;
  s.players.forEach((p) => { p.tiles = {}; p.crates = 0; });
  endEpochByRa(s);
  assert.equal(s.players[0].score, s.players[1].score);
  const r = result(s);
  assert.equal(r.mode, "traders");
  assert.deepEqual(r.sides.map((x) => x.place).sort(), [1, 2]);
  assert.equal(r.sides.find((x) => x.place === 1).players[0], s.players[s.winners[0]].id);
});

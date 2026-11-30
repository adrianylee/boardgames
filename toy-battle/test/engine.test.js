import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, view, newGame, result } from "../src/engine.js";

function table(seed = 1) {
  const s = createRoom("ABCD", "Ada", "a");
  join(s, "Bo", "b");
  newGame(s, seed);
  return s;
}
const ids = ["a", "b"];
// Put the game in a known spot: Blue to move with a chosen rack and empty board.
function fixed(s, { turn = 0, racks = [[7, 1, 2, 3], [7, 1, 2, 3]], reserve } = {}) {
  s.turn = turn; s.rack = racks.map((r) => [...r]);
  if (reserve) s.reserve = reserve.map((r) => [...r]);
  for (const k of Object.keys(s.stacks)) s.stacks[k] = [];
  s.medals = [0, 0]; s.regionsTaken = s.regionsTaken.map(() => null); s.pending = null; s.troopQ = []; s.baseQ = []; s.locked = [null, null];
}

test("setup: 24 toys each, 4 boxed, first player holds 3 and the other 4", () => {
  const s = table(7);
  for (const p of [0, 1]) assert.equal(s.reserve[p].length + s.rack[p].length + s.boxed[p].length, 24);
  assert.equal(s.rack[s.first].length, 3);
  assert.equal(s.rack[1 - s.first].length, 4);
  assert.equal(s.boxed[0].length, 4);
});

test("first placement must touch your own H.Q.", () => {
  const s = table(); fixed(s);
  const slots = view(s, "a").slots[0];
  assert.deepEqual(slots.sort(), ["bA", "bC", "bD", "bE"]);
  assert.throws(() => act(s, "a", { type: "place", rack: 0, node: "c2" }), /not open/);
});

test("Swashy ignores the connection rule for bases, not for the H.Q.", () => {
  const s = table(); fixed(s, { racks: [[4], [7]] });
  const slots = view(s, "a").slots[0];
  assert.ok(slots.includes("rA") && slots.includes("c2"));
  assert.ok(!slots.includes("HR"));
});

test("cover only strictly weaker enemies; joker covers and is covered by anything", () => {
  const s = table(); fixed(s, { racks: [[3, 5, "J"], [7]] });
  s.stacks.bC = [{ p: 1, v: 5 }];
  const v = view(s, "a");
  assert.ok(!v.slots[0].includes("bC"), "3 cannot cover 5");
  assert.ok(!v.slots[1].includes("bC"), "5 cannot cover 5");
  assert.ok(v.slots[2].includes("bC"), "joker covers 5");
  s.stacks.bC = [{ p: 1, v: "J" }];
  assert.ok(view(s, "a").slots[0].includes("bC"), "3 covers the joker");
});

test("enemy toys cut the connection", () => {
  const s = table(); fixed(s, { racks: [[7], [7]] });
  s.stacks.bC = [{ p: 0, v: 2 }];
  assert.ok(view(s, "a").slots[0].includes("c2"));
  s.stacks.bC = [{ p: 1, v: 2 }];
  assert.ok(!view(s, "a").slots[0].includes("c2"));
});

test("reaching the enemy H.Q. wins at once", () => {
  const s = table(); fixed(s, { racks: [[7], [7]] });
  for (const k of ["bC", "c2", "rC"]) s.stacks[k] = [{ p: 0, v: 1 }];
  act(s, "a", { type: "place", rack: 0, node: "HR" });
  assert.equal(s.phase, "over"); assert.equal(s.winner, 0); assert.equal(s.reason, "hq");
});

test("occupying every base of a region takes its medals, once", () => {
  const s = table(); fixed(s, { racks: [[7, 7], [7, 7]] });
  s.stacks.bC = [{ p: 0, v: 1 }]; s.stacks.c2 = [{ p: 0, v: 1 }];
  act(s, "a", { type: "place", rack: 0, node: "bD" });
  assert.equal(s.medals[0], 3);
  assert.equal(s.turn, 1);
});

test("draw 2 fills the rack; a full rack cannot draw", () => {
  const s = table(); fixed(s, { racks: [[1, 1, 1, 1, 1, 1, 1], [7]] });
  const before = s.reserve[0].length;
  act(s, "a", { type: "draw" });
  assert.equal(s.rack[0].length, 8); assert.equal(s.reserve[0].length, before - 1);
  s.turn = 0;
  assert.throws(() => act(s, "a", { type: "draw" }), /full/);
});

test("Rattlebones offers a draw, Sarge an extra placement, effects can be skipped", () => {
  const s = table(); fixed(s, { racks: [[2, 1, 7], [7]] });
  act(s, "a", { type: "place", rack: 0, node: "bC" });
  assert.equal(s.pending.kind, "extra");
  act(s, "a", { type: "effect", rack: 0, node: "bA" }); // Rattlebones as the extra toy
  assert.equal(s.pending.kind, "draw2");
  const r = s.rack[0].length;
  act(s, "a", { type: "effect" });
  assert.equal(s.rack[0].length, r + 2);
  assert.equal(s.turn, 1);
});

test("Clank knocks an adjacent visible enemy into the discard and reveals what was under it", () => {
  const s = table(); fixed(s, { racks: [[3], [7]] });
  s.stacks.c2 = [{ p: 0, v: 1 }, { p: 1, v: 6 }];
  act(s, "a", { type: "place", rack: 0, node: "bC" });
  assert.equal(s.pending.kind, "smash");
  act(s, "a", { type: "effect", node: "c2" });
  assert.deepEqual(s.stacks.c2, [{ p: 0, v: 1 }]);
  assert.deepEqual(s.discard.at(-1), { p: 1, v: 6 });
});

test("Zorp discards a random toy from the opponent's rack", () => {
  const s = table(); fixed(s, { racks: [[5], [1, 2, 3]] });
  act(s, "a", { type: "place", rack: 0, node: "bC" });
  act(s, "a", { type: "effect" });
  assert.equal(s.rack[1].length, 2); assert.equal(s.discard.length, 1);
});

test("Moat Meadow special base: return another of your toys to the rack", () => {
  const s = table(); fixed(s, { racks: [[7], [7]] });
  s.stacks.bC = [{ p: 0, v: 6 }];
  act(s, "a", { type: "place", rack: 0, node: "bB" });
  assert.equal(s.pending.kind, "retreat");
  assert.throws(() => act(s, "a", { type: "effect", node: "bB" }), /other/);
  act(s, "a", { type: "effect", node: "bC" });
  assert.deepEqual(s.rack[0], [6]);
});

test("special-base effects can be switched off for a first game", () => {
  const s = table(); s.baseEffects = false; fixed(s, { racks: [[7], [7]] });
  s.stacks.bC = [{ p: 0, v: 6 }];
  act(s, "a", { type: "place", rack: 0, node: "bB" });
  assert.equal(s.pending, null); assert.equal(s.turn, 1);
});

test("a general who can neither draw nor place ends the game and loses a medal tie", () => {
  const s = table(); fixed(s, { racks: [[7], []], reserve: [[1], []] });
  act(s, "a", { type: "draw" });
  assert.equal(s.phase, "over"); assert.equal(s.endedBy, 1); assert.equal(s.winner, 0);
});

test("view hides the opponent's rack and both reserves", () => {
  const s = table();
  const v = view(s, "a");
  assert.ok(Array.isArray(v.rack));
  assert.equal(typeof v.reserve[1], "number");
  assert.ok(!JSON.stringify(v).includes('"boxed":[['));
});

test("result is null while playing, then puts the winner first and the other general second", () => {
  const s = table(); fixed(s, { racks: [[7], [7]] });
  assert.equal(result(s), null);
  for (const k of ["bC", "c2", "rC"]) s.stacks[k] = [{ p: 0, v: 1 }];
  act(s, "a", { type: "place", rack: 0, node: "HR" });
  const r = result(s);
  assert.equal(r.kind, "versus");
  assert.equal(r.mode, null);
  assert.deepEqual(r.sides, [{ players: ["a"], place: 1 }, { players: ["b"], place: 2 }]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, partyAct, partyConfigure, members } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const names = ["Ann", "Bob", "Cy", "Di", "Ed"];
const roster = (n) => Array.from({ length: n }, (_, i) => ({ p: "p" + i, n: names[i], c: {} }));
const seat = (n, o) => seatRoom({ m: "m1", g: "decrypto", c: "ABCD", r: roster(n), b: 0, o, a: true }, { createRoom, join, configure: partyConfigure });
const begin = (s) => {
  const record = { state: s, party: { auto: true } };
  autoStart(record, s.players.map((p) => p.id), partyAct);
  return record.state;
};

test("Laser Drive and seating order from the hub reach the started table", () => {
  const s = begin(seat(4, { laser: true, teams: "seating" }));
  assert.equal(s.phase, "words", "no second setup page: the game started");
  assert.equal(s.laser, true);
  assert.deepEqual(s.players.map((p) => p.team), [0, 1, 0, 1]);
  assert.deepEqual(members(s, 0).map((p) => p.name), ["Ann", "Cy"], "lobby order decides who encrypts first");
});

test("defaults: no Laser Drive, balanced random teams, and the table still starts", () => {
  const s = begin(seat(5, {}));
  assert.equal(s.laser, false);
  assert.equal(s.phase, "words");
  assert.ok(members(s, 0).length >= 2 && members(s, 1).length >= 2);
});

test("exactly three players play the 2 + 1 variant", () => {
  for (const teams of ["random", "seating"]) {
    const s = begin(seat(3, { teams }));
    assert.equal(s.three, true);
    assert.equal(s.phase, "words");
    assert.deepEqual([members(s, 0).length, members(s, 1).length], [2, 1]);
  }
});

test("a table that is not all online does not start", () => {
  const s = seat(4, {});
  const record = { state: s, party: { auto: true } };
  autoStart(record, ["p0"], partyAct);
  assert.equal(record.state.phase, "lobby");
});

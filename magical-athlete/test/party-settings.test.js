import { test } from "node:test";
import assert from "node:assert/strict";
import { RACERS } from "../src/racers.js";
import { createRoom, join, act, partyConfigure, perRace } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const roster = (n) => Array.from({ length: n }, (_, i) => ({ p: "p" + i, n: "P" + i, c: {} }));
const seat = (n, o) => seatRoom({ m: "m1", g: "magical-athlete", c: "ABCD", r: roster(n), b: 0, o, a: true }, { createRoom, join, configure: partyConfigure });
const begin = (s) => {
  const record = { state: s, party: { auto: true } };
  autoStart(record, s.players.map((p) => p.id), act);
  return record.state;
};

test("the hub's boards, double racers and custom racers reach the started game", () => {
  const o = { board1: "muddyMadness", board2: "diceyDunes", board3: "mildMile", board4: "magneticMeadows", double: true, custom: false };
  const s = begin(seat(3, o));
  assert.notEqual(s.phase, "lobby", "no second setup page: the game started");
  assert.deepEqual(s.opts.boards, ["muddyMadness", "diceyDunes", "mildMile", "magneticMeadows"]);
  assert.equal(s.opts.double, true);
  assert.equal(perRace(s), 2);
  assert.equal(s.draft.rounds, 4);
  assert.equal(s.opts.custom, false);
  const dealt = [...s.deck, ...s.draft.line, ...s.players.flatMap((p) => p.hand)];
  assert.ok(dealt.length > 0 && dealt.every((id) => RACERS[id].set !== "custom"), "custom racers are out of the draft");
});

test("without choices the table keeps its defaults", () => {
  const s = begin(seat(2, {}));
  assert.deepEqual(s.opts.boards, ["mildMile", "wildWilds", "twistyTwirl", "whirlyWorld"]);
  assert.equal(s.opts.double, false);
  assert.equal(s.opts.custom, true);
  assert.notEqual(s.phase, "lobby");
  assert.ok([...s.deck, ...s.players.flatMap((p) => p.hand)].some((id) => RACERS[id].set === "custom"));
});

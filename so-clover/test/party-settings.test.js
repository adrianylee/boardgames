import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, configure, COLORS } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const roster = [{ p: "h", n: "Host", c: { color: COLORS[7] } }, { p: "g", n: "Guest", c: { color: COLORS[0] } }, { p: "k", n: "Kit", c: {} }];
const ticket = (o) => ({ m: "m1", g: "so-clover", c: "ABCD", r: roster, b: 0, o, a: true });
const started = (o) => {
  const record = { state: seatRoom(ticket(o), { createRoom, join, configure }), party: { auto: true } };
  autoStart(record, ["h", "g", "k"], act);
  return record.state;
};

test("the hub's decoy count and colours reach the table, which starts by itself", () => {
  const s = started({ extras: 3 });
  assert.equal(s.extras, 3);
  assert.notEqual(s.phase, "lobby", "no second setup page");
  assert.ok(s.boards.every((b) => b.candidates.length === 4 + 3), "every pool holds the four clover cards plus three decoys");
  assert.equal(s.players[0].color, COLORS[7]);
  assert.equal(s.players[1].color, COLORS[0], "a pick on another seat's default colour still wins");
  assert.equal(new Set(s.players.map((p) => p.color)).size, 3);
});

test("default is one decoy card", () => {
  const s = started({});
  assert.ok(s.boards.every((b) => b.candidates.length === 5));
});

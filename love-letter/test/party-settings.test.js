import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const roster = ["a", "b", "c"].map((p) => ({ p, n: p.toUpperCase(), c: {} }));
const ticket = { m: "m1", g: "love-letter", c: "ABCD", r: roster, b: 0, o: {}, a: true };

test("with no settings to choose, the lobby's roster is seated in order and the table starts by itself", () => {
  const record = { state: seatRoom(ticket, { createRoom, join }), party: { auto: true } };
  assert.deepEqual(record.state.players.map((p) => p.id), ["a", "b", "c"]);
  assert.equal(record.state.host, "a");
  const phase = record.state.phase;
  autoStart(record, ["a", "b"], act);
  assert.equal(record.state.phase, phase, "waits until everyone has the table open");
  autoStart(record, ["a", "b", "c"], act);
  assert.notEqual(record.state.phase, phase, "no second setup page: the game started");
});

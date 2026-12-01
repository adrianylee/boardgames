import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

test("a lobby of two seats the table and it starts by itself; the table has no settings to carry", () => {
  const ticket = { m: "m1", g: "gobblet", c: "ABCD", r: [{ p: "h", n: "Host", c: {} }, { p: "g", n: "Guest", c: {} }], b: 0, o: {}, a: true };
  const record = { state: seatRoom(ticket, { createRoom, join }), party: { auto: true } };
  assert.equal(record.state.phase, "lobby");
  autoStart(record, ["h", "g"], act);
  assert.equal(record.state.phase, "play");
  assert.deepEqual(record.state.players.map((p) => p.id), ["h", "g"]);
});

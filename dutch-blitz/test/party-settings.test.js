import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const ticket = (o) => ({ m: "m1", g: "dutch-blitz", c: "ABCD", r: [{ p: "h", n: "Host", c: {} }, { p: "g", n: "Guest", c: {} }], b: 0, o, a: true });
const seat = (o) => seatRoom(ticket(o), { createRoom, join, configure: (s, opts) => act(s, s.host, { type: "opts", target: opts.target }) });

test("the hub's target score reaches the table, which then starts by itself", () => {
  const record = { state: seat({ target: 150 }), party: { auto: true } };
  assert.equal(record.state.options.target, 150);
  autoStart(record, ["h", "g"], act);
  assert.notEqual(record.state.phase, "lobby", "no second setup page: the round was dealt");
  assert.equal(record.state.options.target, 150);
  assert.equal(seat({ target: 75 }).options.target, 75);
});

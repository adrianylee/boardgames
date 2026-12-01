import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const ticket = (o) => ({ m: "m1", g: "fake-artist", c: "ABCD", r: ["h", "g", "k", "l", "m"].map((p) => ({ p, n: p.toUpperCase(), c: {} })), b: 0, o, a: true });
const seat = (o) => seatRoom(ticket(o), { createRoom, join, configure: (s, opts) => act(s, s.host, { type: "opts", target: opts.target }) });

test("the hub's target score reaches the table, which then starts by itself", () => {
  const record = { state: seat({ target: 10 }), party: { auto: true } };
  assert.equal(record.state.opts.target, 10);
  autoStart(record, ["h", "g", "k", "l", "m"], act);
  assert.equal(record.state.phase, "play", "no second setup page: the game started");
  assert.equal(record.state.opts.target, 10);
  assert.equal(seat({ target: 5 }).opts.target, 5);
});

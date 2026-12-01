import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const ticket = (o) => ({ m: "m1", g: "ra", c: "ABCD", r: [{ p: "h", n: "Host", c: {} }, { p: "g", n: "Guest", c: {} }], b: 0, o, a: true });
const seat = (o) => seatRoom(ticket(o), { createRoom, join, configure: (s, opts) => act(s, s.host, { type: "option", key: "traders", value: !!opts.traders }) });

test("the hub's Traders choice reaches the table, which then starts by itself", () => {
  const record = { state: seat({ traders: true }), party: { auto: true } };
  assert.equal(record.state.options.traders, true, "Traders on in the hub means Traders on at the table");
  autoStart(record, ["h", "g"], act);
  assert.notEqual(record.state.phase, "lobby", "no second setup page: the game started");
  assert.equal(seat({}).options.traders, false, "without a choice the default (off) applies");
});

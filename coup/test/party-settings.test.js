import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";
import { addBot } from "../../shared/party/bots.js";

const ticket = (o, b = 0) => ({ m: "m1", g: "coup", c: "ABCD", r: [{ p: "h", n: "Host", c: {} }, { p: "g", n: "Guest", c: {} }], b, bl: "hard", o, a: true });
const seat = (t) => seatRoom(t, { createRoom, join, addBot: (s) => addBot(s, join, t.bl), configure: (s, o) => act(s, s.host, { type: "configure", variant: !!o.variant }) });

test("the hub's draft-variant choice reaches the table, which then starts by itself", () => {
  const record = { state: seat(ticket({ variant: true })), party: { auto: true } };
  assert.equal(record.state.variant, true);
  autoStart(record, ["h", "g"], act);
  assert.equal(record.state.phase, "select", "the draft opens straight away, no setup page");
  assert.equal(seat(ticket({})).variant, false, "default is off");
});

test("lobby bots are seated before configure and the table starts with them", () => {
  const record = { state: seat(ticket({ variant: false }, 2)), party: { auto: true } };
  assert.equal(record.state.players.filter((p) => p.bot).length, 2);
  autoStart(record, ["h", "g"], act);
  assert.equal(record.state.phase, "turn");
  assert.equal(record.state.players.length, 4);
});

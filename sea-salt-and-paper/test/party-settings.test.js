import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const ticket = (o) => ({ m: "m1", g: "sea-salt-and-paper", c: "ABCD", r: [{ p: "h", n: "Host", c: {} }, { p: "g", n: "Guest", c: {} }], b: 0, o, a: true });
const seat = (o) => seatRoom(ticket(o), { createRoom, join, configure: (s, opts) => { for (const key of ["salt", "pepper"]) act(s, s.host, { type: "option", key, value: !!opts[key] }); } });

test("the hub's Extra Salt and Extra Pepper choices reach the table, which then starts by itself", () => {
  const record = { state: seat({ salt: true, pepper: true }), party: { auto: true } };
  assert.deepEqual(record.state.options, { salt: true, pepper: true });
  autoStart(record, ["h", "g"], act);
  const s = record.state;
  assert.notEqual(s.phase, "lobby", "no second setup page: the game started");
  assert.equal(s.deck.length + s.discards.flat().length + s.players.reduce((n, p) => n + p.hand.length, 0) > 58, true, "the Salt cards are in the deck");
  assert.equal(s.event !== null, true, "Pepper drew a round event");
  assert.deepEqual(seat({}).options, { salt: false, pepper: false }, "without a choice both expansions are off");
});

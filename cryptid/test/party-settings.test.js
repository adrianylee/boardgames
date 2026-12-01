import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, rngFrom } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const ticket = (o) => ({ m: "m1", g: "cryptid", c: "ABCD", r: ["a", "b", "c"].map((p) => ({ p, n: p.toUpperCase(), c: {} })), b: 0, o, a: true });
const seat = (o) => seatRoom(ticket(o), { createRoom, join, configure: (s, opts) => act(s, s.host, { type: "option", advanced: !!opts.advanced }) });

test("the hub's Advanced choice reaches the table, which then starts by itself", () => {
  const record = { state: seat({ advanced: true }), party: { auto: true } };
  assert.equal(record.state.options.advanced, true);
  autoStart(record, ["a", "b", "c"], (s, id, a) => act(s, id, a, rngFrom(7)));
  const s = record.state;
  assert.equal(s.phase, "setup", "no second setup page: the game started");
  assert.equal(s.map.structures.some((x) => x.colour === "black"), true, "the advanced map carries black structures");
  assert.equal(seat({}).options.advanced, false, "without a choice the default (basic) applies");
});

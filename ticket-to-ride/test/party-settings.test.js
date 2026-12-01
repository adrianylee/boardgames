import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, configure } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const roster = [{ p: "h", n: "Host", c: { color: "green" } }, { p: "g", n: "Guest", c: { color: "red" } }];
const ticket = (o, r = roster, b = 0) => ({ m: "m1", g: "ticket-to-ride", c: "ABCD", r, b, bl: "normal", o, a: true });
const seat = (t) => seatRoom(t, { createRoom, join, addBot: (s) => act(s, s.host, { type: "addBot" }), configure });
const started = (t) => {
  const record = { state: seat(t), party: { auto: true } };
  autoStart(record, t.r.map((x) => x.p), act);
  return record.state;
};

test("the hub's map and colour picks reach the table, which starts by itself with the lobby's bots", () => {
  const s = started(ticket({ map: "nordic" }, roster, 1));
  assert.equal(s.map, "nordic");
  assert.notEqual(s.phase, "lobby", "no second setup page");
  assert.equal(s.players.length, 3);
  assert.equal(s.players[0].color, "green");
  assert.equal(s.players[1].color, "red", "a chosen colour wins over seat order");
  assert.equal(s.players[2].bot, true);
  assert.deepEqual(new Set(s.players.map((p) => p.color)).size, 3, "the bot takes a colour nobody picked");
  assert.equal(s.players[0].trains, 40, "Nordic rules: 40 carriages");
});

test("defaults: Europe and seat-order colours", () => {
  const s = started(ticket({}, [{ p: "h", n: "Host", c: {} }, { p: "g", n: "Guest", c: {} }]));
  assert.equal(s.map, "europe");
  assert.deepEqual(s.players.map((p) => p.color), ["red", "blue"]);
});

test("Nordic with too many players falls back to Europe instead of an unstartable table", () => {
  const r = ["a", "b", "c", "d"].map((p) => ({ p, n: p.toUpperCase(), c: {} }));
  assert.equal(seat(ticket({ map: "nordic" }, r)).map, "europe");
});

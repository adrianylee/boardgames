import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const ids = ["h", "g", "k"];
const ticket = (o, b = 0) => ({ m: "m1", g: "shadows-in-the-forest", c: "ABCD", r: ids.map((p) => ({ p, n: p.toUpperCase(), c: {} })), b, bl: "hard", o, a: true });
const seat = (t) => seatRoom(t, {
  createRoom, join,
  addBot: (s) => act(s, s.host, { type: "addBot", level: t.bl }),
  configure: (s, o) => { act(s, s.host, { type: "mode", mode: o.mode }); act(s, s.host, { type: "settings", lampRatio: o.lampSpeed / 100 }); },
});

test("the hub's team settings and bots reach the table, which then starts by itself", () => {
  const record = { state: seat(ticket({ mode: "team", lampSpeed: 85 }, 2)), party: { auto: true } };
  assert.equal(record.state.rules.lampRatio, 0.85);
  assert.deepEqual(record.state.bots.map((b) => b.level), ["hard", "hard"]);
  autoStart(record, ids, act);
  assert.equal(record.state.phase, "ready", "no second setup page: the game started");
  assert.equal(record.state.mode, "team");
  assert.equal(record.state.sh.filter((x) => x.bot?.level === "hard").length, 2);
});

test("solo mode reaches the table", () => {
  const record = { state: seat(ticket({ mode: "solo", lampSpeed: 65 })), party: { auto: true } };
  autoStart(record, ids, act);
  assert.equal(record.state.mode, "solo");
  assert.equal(record.state.phase, "ready");
  assert.equal(record.state.rules.lampRatio, 0.65);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, configure } from "../src/engine.js";
import { PLAYER_COLORS } from "../public/rules.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const ticket = (o, r) => ({ m: "m1", g: "scrabble", c: "ABCD", r, b: 0, o, a: true });
const started = (t) => {
  const record = { state: seatRoom(t, { createRoom, join, configure }), party: { auto: true } };
  autoStart(record, t.r.map((x) => x.p), act);
  return record.state;
};

test("the hub's dictionary mode and tile colours reach the table, which starts by itself", () => {
  const r = [{ p: "h", n: "Host", c: { color: PLAYER_COLORS[4] } }, { p: "g", n: "Guest", c: { color: PLAYER_COLORS[0] } }, { p: "k", n: "Kit", c: {} }];
  const s = started(ticket({ dictionaryMode: "house" }, r));
  assert.equal(s.dictionaryMode, "house");
  assert.equal(s.challengeMode, false, "house mode has no challenges");
  assert.notEqual(s.phase, "lobby", "no second setup page");
  assert.equal(s.players[0].color, PLAYER_COLORS[4]);
  assert.equal(s.players[1].color, PLAYER_COLORS[0], "a pick on another seat's default colour still wins");
  assert.equal(new Set(s.players.map((p) => p.color)).size, 3, "the unpicked seat gets a colour nobody holds");
});

test("table mode and defaults", () => {
  const r = [{ p: "h", n: "Host", c: {} }, { p: "g", n: "Guest", c: {} }];
  const s = started(ticket({ dictionaryMode: "table" }, r));
  assert.equal(s.dictionaryMode, "table");
  assert.equal(s.challengeMode, true);
  assert.deepEqual(s.players.map((p) => p.color), PLAYER_COLORS.slice(0, 2));
  assert.equal(started(ticket({ dictionaryMode: "ospd" }, r)).dictionaryMode, "ospd");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, stepBot, botSeat, START_CASH } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const addBot = (s) => act(s, s.host, { type: "addBot" });

test("a lobby of one person and two bots seats the bots, starts by itself and the bots play", () => {
  const ticket = { m: "m1", g: "the-estates", c: "ABCD", r: [{ p: "h", n: "Host", c: {} }], b: 2, bl: "hard", o: {}, a: true };
  const record = { state: seatRoom(ticket, { createRoom, join, addBot }), party: { auto: true } };
  assert.deepEqual(record.state.players.map((p) => p.bot), [false, true, true], "bots are seated before the table starts");
  autoStart(record, ["h"], (s, id, a) => act(s, id, a, () => 0.4));
  const s = record.state;
  assert.equal(s.phase, "play", "no second setup page: the game started");
  assert.ok(s.players.every((p) => p.cash === START_CASH));
  assert.equal(botSeat(s), 1, "the first mover is a bot");
  assert.ok(stepBot(s, () => 0.5), "the bot makes its move");
  assert.notEqual(s.stage, "choose", "the bot picked a piece, so the auction moved on");
});

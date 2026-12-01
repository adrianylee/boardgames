import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";
import { addBot, nextBotMove } from "../../shared/party/bots.js";
import { botMoves } from "../src/engine.js";

const ticket = (o, b) => ({ m: "m1", g: "no-thanks", c: "ABCD", r: [{ p: "h", n: "Host", c: {} }, { p: "g", n: "Guest", c: {} }], b, bl: "hard", o, a: true });
const seat = (o, b = 0) => seatRoom(ticket(o, b), { createRoom, join, addBot: (s) => addBot(s, join, "hard"), configure: (s, opts) => act(s, s.host, { type: "options", openChips: !!opts.openChips }) });

test("the hub's chip visibility and 2 lobby bots reach a game that starts by itself and the bots play", () => {
  const record = { state: seat({ openChips: true }, 2), party: { auto: true } };
  assert.equal(record.state.options.openChips, true);
  autoStart(record, ["h", "g"], act);
  const s = record.state;
  assert.equal(s.phase, "play", "no setup page: the game started");
  assert.equal(s.players.length, 4);
  assert.deepEqual(s.players.map((p) => p.bot ?? null), [null, null, "hard", "hard"]);
  const botTurns = new Set();
  for (let i = 0; i < 1000 && s.phase === "play"; i++) {
    const p = s.players[s.turn];
    if (p.bot) { const m = nextBotMove(s, act, botMoves); assert.ok(m, "a bot on turn has a legal move"); botTurns.add(m.id); Object.assign(s, m.next); }
    // A taker keeps the turn in No Thanks, so people pass while they have chips and the turn goes round the table.
    else act(s, p.id, { type: p.chips > 0 ? "pass" : "take" });
  }
  assert.equal(s.phase, "over");
  assert.equal(botTurns.size, 2, "both lobby bots took turns until the game ended");
});

test("chips stay hidden by default", () => {
  assert.equal(seat({}, 1).options.openChips, false);
});

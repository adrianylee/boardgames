import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, botMoves } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";
import { addBot, nextBotMove } from "../../shared/party/bots.js";
import { BIRD } from "../public/rules.js";

const ticket = (o) => ({ m: "m1", g: "wingspan", c: "ABCD", r: [{ p: "h", n: "Host", c: {} }, { p: "g", n: "Guest", c: {} }], b: 2, bl: "hard", o, a: true });
const seat = (o) => seatRoom(ticket(o), { createRoom, join, addBot: (s) => addBot(s, join, "hard"), configure: (s, opts) => act(s, s.host, { type: "opts", ...opts }) });
const sets = (s) => new Set(s.deck.map((id) => BIRD[id].set));

test("the hub's expansions and goal style reach the table, which then starts by itself with the lobby's bots", () => {
  const record = { state: seat({ europe: false, oceania: false, promos: true, goals: "friendly" }), party: { auto: true } };
  autoStart(record, ["h", "g"], act);
  const s = record.state;
  assert.equal(s.phase, "setup", "no setup page in the hub sense: the table opened on the bird-keeping step");
  assert.deepEqual(s.opts, { europe: false, oceania: false, promos: true, goals: "friendly" });
  assert.deepEqual([...sets(s)].sort(), ["b", "p"], "only base and promo birds are in the deck");
  assert.equal(s.dice, "base");
  assert.equal(s.players.length, 4);
  assert.deepEqual(s.players.map((p) => p.bot ?? null), [null, null, "hard", "hard"]);
  const m = nextBotMove(s, act, botMoves);
  assert.ok(m && s.players.find((p) => p.id === m.id).bot, "a lobby bot makes its setup choice");
});

test("defaults keep every expansion on with competitive goals", () => {
  const record = { state: seat({ europe: true, oceania: true, promos: true, goals: "compete" }), party: { auto: true } };
  autoStart(record, ["h", "g"], act);
  assert.equal(record.state.dice, "oceania");
  assert.deepEqual([...sets(record.state)].sort(), ["b", "e", "o", "p"]);
});

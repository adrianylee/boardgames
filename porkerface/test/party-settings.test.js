import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, result, botToMove, botMove, waitingSeats, MAX } from "../src/engine.js";
import { seatRoom, seatLate, autoStart, trackResult } from "../../shared/party/server.js";
import { configure } from "../src/party-settings.js";

const roster = (n) => Array.from({ length: n }, (_, i) => ({ p: `u${i}`, n: `P${i}`, c: {} }));
const ticket = (r, you, o, bots = 0) => ({ m: "m", g: "porkerface", c: "ABCD", r, b: bots, o, a: false, you });
const seatBot = (s) => act(s, s.host, { type: "addBot" });
const table = (o, humans, bots = 0) => ({
  state: seatRoom(ticket(roster(humans), "u0", o, bots), { createRoom, join, addBot: seatBot, configure }),
  party: { m: "m", g: "porkerface", auto: false, seq: 0, outbox: [] },
});

test("Pest Poker with the quick rule and the Royal variant reaches a table that waits for the host's Start", () => {
  const record = table({ mode: "pest", royal: true, loseAt: 3 }, 2, 1);
  autoStart(record, ["u0", "u1"], act);
  const s = record.state;
  assert.equal(s.phase, "lobby", "a setup table does not auto-start");
  assert.deepEqual([s.options.mode, s.options.royal, s.options.loseAt], ["pest", true, 3]);
  assert.equal(s.players.filter((p) => p.bot).length, 1, "the hub's bot holds a seat on the setup screen");
  act(s, "u0", { type: "start" });
  assert.equal(s.game.kind, "pest");
  assert.ok(s.game.cards.some((c) => c.sp === "joker"), "the royal deck is dealt");
});

test("Hogshit with jokers, standard rank order and two decks reaches the table", () => {
  const s = table({ mode: "hs", standard: true, jokers: true, twoDecks: true }, 3).state;
  act(s, "u0", { type: "start" });
  assert.equal(s.game.kind, "hs");
  assert.equal(s.game.hands.reduce((n, h) => n + h.length, 0), 2 * (52 + 2), "two decks of 52 plus two jokers each");
  assert.equal(s.game.standard, true);
});

test("without choices the default game is Pepper", () => {
  assert.deepEqual(table({ mode: "pepper" }, 3).state.options, { mode: "pepper", royal: false, loseAt: 4, standard: false, jokers: false, decks: 1 });
});

test("configure leaves the player count to Start: one pig at a Pest table is fine until the host presses Start", () => {
  const s = table({ mode: "pest" }, 1).state;
  assert.equal(s.options.mode, "pest");
  assert.throws(() => act(s, "u0", { type: "start" }), /3 to 6/);
});

test("a latecomer is seated during setup until the mode's seats are full, and the table reports each change once", () => {
  const record = table({ mode: "pepper" }, 3);
  trackResult(record, result, { join });
  const r = roster(3);
  for (let i = 3; i < MAX.pepper; i++) { r.push(roster(i + 1)[i]); assert.equal(seatLate(record, ticket(r, `u${i}`), { join }), null); }
  trackResult(record, result, { join });
  r.push(roster(7)[6]);
  assert.match(seatLate(record, ticket(r, "u6"), { join }), /full/);
  assert.deepEqual(record.party.outbox.map((x) => x.table), ["open", "full"]);
});

test("after the host's Start a late ticket is refused and the table reports that it began", () => {
  const record = table({ mode: "pepper" }, 3);
  trackResult(record, result, { join });
  act(record.state, "u0", { type: "start" });
  assert.match(seatLate(record, ticket(roster(4), "u3"), { join }), /already started/);
  trackResult(record, result, { join });
  trackResult(record, result, { join });
  assert.deepEqual(record.party.outbox.map((x) => x.table), ["open", "begun"]);
});

test("a hub bot has a seat on the setup screen and takes its turns once the host has started", () => {
  const s = table({ mode: "hs" }, 2, 1).state;
  assert.equal(botToMove(s), false, "no bot acts on the setup screen");
  act(s, "u0", { type: "start" });
  const bot = s.players.findIndex((p) => p.bot);
  assert.equal(s.game.hands.length, 3, "the bot is dealt in");
  let moved = false;
  for (let i = 0; i < 30 && !moved; i++) {
    const seat = waitingSeats(s)[0];
    if (s.players[seat].bot) { moved = true; assert.equal(botToMove(s), true); act(s, s.players[seat].id, botMove(s, seat), Date.now() + 9e4 * (i + 1)); } else act(s, s.players[seat].id, botMove(s, seat), Date.now() + 9e4 * (i + 1));
  }
  assert.ok(moved, "the bot got a turn and played it");
});

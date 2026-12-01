import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, botMoves, result } from "../src/engine.js";
import { seatRoom, seatLate, autoStart, trackResult } from "../../shared/party/server.js";
import { addBot, nextBotMove } from "../../shared/party/bots.js";
import { BIRD } from "../public/rules.js";

const person = (i) => ({ p: `p${i}`, n: `Player ${i + 1}`, c: {} });
const ticket = (r, you, o = { europe: false, oceania: false, promos: true, goals: "friendly" }, b = 2) => ({ m: "m1", g: "wingspan", c: "ABCD", r, b, bl: "hard", o, a: false, you });
const table = (r, o, b) => ({
  state: seatRoom(ticket(r, "p0", o, b), { createRoom, join, addBot: (s) => addBot(s, join, "hard"), configure: (s, opts) => act(s, s.host, { type: "opts", ...opts }) }),
  party: { m: "m1", g: "wingspan", auto: false, seq: 0, outbox: [] },
});
const sets = (s) => new Set(s.deck.map((id) => BIRD[id].set));

test("the hub's expansions, goal style and bots reach a table that waits for the host's own Start", () => {
  const record = table([person(0), person(1)]);
  autoStart(record, ["p0", "p1"], act);
  const s = record.state;
  assert.equal(s.phase, "lobby", "a setup table does not auto-start");
  assert.deepEqual(s.opts, { europe: false, oceania: false, promos: true, goals: "friendly" });
  assert.deepEqual(s.players.map((p) => p.bot ?? null), [null, null, "hard", "hard"], "the lobby's bots hold seats on the setup screen");
  assert.equal(nextBotMove(s, act, botMoves), null, "bots wait for the host in the lobby");
  act(s, "p0", { type: "start" });
  assert.equal(s.phase, "setup");
  assert.deepEqual([...sets(s)].sort(), ["b", "p"], "only base and promo birds are in the deck");
  const m = nextBotMove(s, act, botMoves);
  assert.ok(m && s.players.find((p) => p.id === m.id).bot, "a lobby bot makes its setup choice once the host started");
});

test("a latecomer is seated during setup until the five seats are taken, and the table reports each change once", () => {
  const r = [person(0), person(1)];
  const record = table(r);
  trackResult(record, result, { join });
  r.push(person(2));
  assert.equal(seatLate(record, ticket(r, "p2"), { join }), null);
  assert.equal(record.state.players.length, 5);
  r.push(person(3));
  assert.match(seatLate(record, ticket(r, "p3"), { join }), /full/);
  trackResult(record, result, { join });
  assert.deepEqual(record.party.outbox.map((x) => x.table), ["open", "full"]);
  assert.deepEqual(record.state.opts, { europe: false, oceania: false, promos: true, goals: "friendly" });
});

test("after the host's Start a late ticket is refused and the table reports that it began", () => {
  const r = [person(0), person(1)];
  const record = table(r, undefined, 0);
  trackResult(record, result, { join });
  act(record.state, "p0", { type: "start" });
  r.push(person(2));
  assert.match(seatLate(record, ticket(r, "p2"), { join }), /already started/);
  trackResult(record, result, { join });
  trackResult(record, result, { join });
  assert.deepEqual(record.party.outbox.map((x) => x.table), ["open", "begun"]);
});

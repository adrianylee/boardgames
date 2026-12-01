import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, act, view, result, waitingOn, autoMove, MAX_PLAYERS } from "../src/engine.js";
import { seatRoom, seatLate, autoStart, trackResult } from "../../shared/party/server.js";
import { configure, partyJoin } from "../src/party-settings.js";

const person = (i, c = {}) => ({ p: `u${i}`, n: `Pilot ${i + 1}`, c });
const ticket = (r, you, o = {}, b = 0) => ({ m: "m", g: "voidwake", c: "ABCD", r, b, o, a: false, you });
const addBot = (s) => act(s, s.host, { type: "addBot" });
const table = (r, o, b = 0) => ({
  state: seatRoom(ticket(r, "u0", o, b), { createRoom, join: partyJoin, addBot, configure }),
  party: { m: "m", g: "voidwake", auto: false, seq: 0, outbox: [] },
});

test("hub options and colours reach a table that waits for the host's own Start, with the lobby bot seated", () => {
  const record = table([person(0, { color: 3 }), person(1, { color: 1 })], { leaders: "base", legacies: "off", setup: "home", expert: false }, 1);
  autoStart(record, ["u0", "u1"], act);
  const s = record.state;
  assert.equal(s.phase, "lobby", "a setup table does not auto-start");
  assert.deepEqual(s.opts, { leaders: "base", legacies: "off", setup: "3-home", expert: false });
  assert.deepEqual(view(s, "u1").opts, s.opts, "a guest sees every setting");
  assert.throws(() => act(s, "u1", { type: "opts", opts: { leaders: "off" } }), /host/);
  act(s, "u0", { type: "start" });
  assert.equal(s.phase, "play");
  assert.equal(s.players.filter((p) => p.bot).length, 1, "the lobby bot plays");
  assert.equal(s.game.setup, "3-home");
  assert.ok(s.game.opts.leaders && !s.game.opts.legacies);
  const colors = (id) => s.players.find((p) => p.id === id).color;
  assert.deepEqual([colors("u0"), colors("u1")], [3, 1], "a chosen colour wins");
});

test("a hub bot takes its turns once the host has started", () => {
  const s = table([person(0)], {}, 1).state;
  assert.equal(waitingOn(s).length, 0, "nobody is owed a move on the setup screen");
  act(s, "u0", { type: "start" });
  let moved = false;
  for (let i = 0; i < 400 && !moved && s.phase === "play"; i++) {
    const [id] = waitingOn(s);
    if (!id) break;
    const bot = s.players.find((p) => p.id === id).bot;
    act(s, id, autoMove(s, id));
    moved ||= bot;
  }
  assert.ok(moved, "the bot got a turn and played it");
});

test("a setup kind with no card for this many players falls back to random; defaults match the lobby's", () => {
  assert.equal(table([person(0), person(1)], { setup: "core" }).state.opts.setup, "random", "Core Clash is a three-player card");
  assert.deepEqual(table([person(0), person(1)], {}).state.opts, { leaders: "all", legacies: "all", setup: "random", expert: false });
});

test("a latecomer is seated during setup and the setup card follows the new head count", () => {
  const r = [person(0), person(1)];
  const record = table(r, { setup: "home" });
  assert.equal(record.state.opts.setup, "2-home");
  r.push(person(2));
  assert.equal(seatLate(record, ticket(r, "u2"), { join: partyJoin }), null);
  assert.equal(record.state.opts.setup, "3-home");
  r.push(person(3));
  assert.equal(seatLate(record, ticket(r, "u3"), { join: partyJoin }), null);
  assert.equal(record.state.opts.setup, "random", "no 4-player Home Shores card, so the pick is left to chance");
  act(record.state, "u0", { type: "start" });
  assert.equal(record.state.players.length, 4);
});

test("a full table refuses, and the table reports open, full and begun once each", () => {
  const r = [person(0)];
  const record = table(r, {});
  trackResult(record, result, { join: partyJoin });
  for (let i = 1; i < MAX_PLAYERS; i++) { r.push(person(i)); assert.equal(seatLate(record, ticket(r, `u${i}`), { join: partyJoin }), null); }
  trackResult(record, result, { join: partyJoin });
  r.push(person(MAX_PLAYERS));
  assert.match(seatLate(record, ticket(r, `u${MAX_PLAYERS}`), { join: partyJoin }), /full/);
  act(record.state, "u0", { type: "start" });
  assert.match(seatLate(record, ticket(r, `u${MAX_PLAYERS}`), { join: partyJoin }), /already started/);
  trackResult(record, result, { join: partyJoin });
  trackResult(record, result, { join: partyJoin });
  assert.deepEqual(record.party.outbox.map((x) => x.table), ["open", "full", "begun"]);
});

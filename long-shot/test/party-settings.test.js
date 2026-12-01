import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, configure } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const roster = [{ p: "h", n: "Host", c: {} }, { p: "g", n: "Guest", c: {} }];
const ticket = (o, b = 0) => ({ m: "m1", g: "long-shot", c: "ABCD", r: roster, b, bl: "normal", o, a: true });
const started = (t) => {
  const record = { state: seatRoom(t, { createRoom, join, addBot: (s) => act(s, s.host, { type: "addBot" }), configure }), party: { auto: true } };
  autoStart(record, ["h", "g"], act);
  return record.state;
};

test("the hub's horse set, track event and bot pacing reach the race, which starts by itself with the lobby's bots", () => {
  const s = started(ticket({ set: "boot", event: "convention", quickBots: true }, 2));
  assert.equal(s.phase, "play", "no second setup page");
  assert.deepEqual(s.options, { set: "boot", event: "convention", quickBots: true });
  assert.equal(s.race.set, "boot");
  assert.equal(s.race.event, "convention");
  assert.ok(s.cards.every((c) => c.startsWith("boot")), "all eight horses come from the Boot set");
  assert.equal(s.players.length, 4);
  assert.equal(s.players.filter((p) => p.bot).length, 2);
});

test("defaults: a random set and no track event", () => {
  const s = started(ticket({}));
  assert.deepEqual(s.options, { set: "random", event: "off", quickBots: false });
  assert.equal(s.event, null);
});

test("random mix and random event are drawn when the race starts", () => {
  const s = started(ticket({ set: "mix", event: "random" }));
  assert.equal(s.race.set, "mix");
  assert.ok(s.event, "a random event was drawn");
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRoom } from "../src/engine.js";
import { Room } from "../src/worker.js";

const party = JSON.parse(readFileSync(new URL("../party.json", import.meta.url), "utf8"));
const defaults = Object.fromEntries(party.options.map((o) => [o.key, o.default]));
const ids = ["p0", "p1", "p2"];

async function seat(o, online) {
  globalThis.WebSocketRequestResponsePair ??= class {};
  const sockets = online.map((id) => ({ readyState: 1, deserializeAttachment: () => ({ id }), send() {}, close() {} }));
  const room = new Room({
    storage: { async get() {}, async put() {}, async setAlarm() {} },
    getWebSockets: () => sockets, setWebSocketAutoResponse() {}, blockConcurrencyWhile(f) { this.ready = f(); },
  }, {});
  await room.ctx.ready;
  const ticket = { m: "m1", g: "egyptian-rat-screw", c: "ABCD", r: ids.map((p, i) => ({ p, n: "P" + i, c: {} })), b: 0, o, a: true, you: "p0" };
  await room.fetch(new Request("https://x/api/ABCD/party", { method: "POST", body: JSON.stringify(ticket) }));
  return room.record.state;
}

test("party.json defaults are the engine's defaults, and the table has nothing left to set up", async () => {
  const fresh = createRoom("X", "A", "a").settings;
  const s = await seat(defaults, []);
  assert.deepEqual(s.settings, fresh);
  assert.equal(party.setup, false);
});

test("every hub option reaches the table and the round starts by itself", async () => {
  const o = { ...defaults, rule_doubles: false, rule_flush: true, rule_jokers: true, rule_six9: true, twoDecks: true, noHover: true, farAway: true, chances: 4, burn: 3 };
  const lobby = await seat(o, []);
  assert.equal(lobby.phase, "lobby");
  const s = await seat(o, ids);
  assert.equal(s.phase, "play", "no setup page: the round started");
  assert.deepEqual([s.settings.rules.doubles, s.settings.rules.sandwich, s.settings.rules.flush, s.settings.rules.jokers, s.settings.rules.six9, s.settings.rules.tens], [false, true, true, true, true, false]);
  assert.deepEqual([s.settings.twoDecks, s.settings.noHover, s.settings.farAway, s.settings.chances, s.settings.burn], [true, true, true, 4, 3]);
  assert.equal(s.players.every((p) => p.chances === 4), true);
  assert.equal(s.players.reduce((n, p) => n + p.hand.length, 0), 108, "two decks plus four jokers are dealt");
});

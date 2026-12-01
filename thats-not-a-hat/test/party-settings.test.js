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
  const ticket = { m: "m1", g: "thats-not-a-hat", c: "ABCD", r: ids.map((p, i) => ({ p, n: "P" + i, c: {} })), b: 0, o, a: true, you: "p0" };
  await room.fetch(new Request("https://x/api/ABCD/party", { method: "POST", body: JSON.stringify(ticket) }));
  return room.record.state;
}

test("party.json defaults are the engine's defaults, and the table has nothing left to set up", async () => {
  const s = await seat(defaults, []);
  assert.deepEqual(s.settings, createRoom("X", "A", "a").settings);
  assert.equal(party.setup, false);
});

test("every hub option reaches the table and the game starts by itself", async () => {
  const o = { oneWay: true, columns: true, rounds: true };
  assert.equal((await seat(o, [])).phase, "lobby");
  const s = await seat(o, ids);
  assert.notEqual(s.phase, "lobby", "no setup page: the game started");
  assert.deepEqual(s.settings, o);
  assert.equal(s.rounds, 3, "one round per player");
  assert.equal(new Set(s.dirs).size, 1, "every arrow points the same way");
  assert.equal(s.players.every((p) => p.gifts.length === 2), true, "everyone holds a column of two gifts");
});

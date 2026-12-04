import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { act } from "../src/engine.js";
import { Room } from "../src/worker.js";


const party = JSON.parse(readFileSync(new URL("../party.json", import.meta.url), "utf8"));
const defaults = Object.fromEntries(party.options.map((o) => [o.key, o.default]));
const ids = (n) => Array.from({ length: n }, (_, i) => "p" + i);
const settings = (s) => JSON.stringify([s.mission, s.opts]);

const ticket = (room, n, you, o = defaults) => room.fetch(new Request("https://x/api/ABCD/party", { method: "POST", body: JSON.stringify(
  { m: "m1", g: "bomb-busters", c: "ABCD", r: ids(n).map((p, i) => ({ p, n: "P" + i, c: {} })), b: 0, o, a: false, you }) }));

async function open(n = 2, o = defaults) {
  globalThis.WebSocketRequestResponsePair ??= class {};
  const sockets = ids(12).map((id) => ({ readyState: 1, deserializeAttachment: () => ({ id }), send() {}, close() {} }));
  const room = new Room({
    storage: { async get() {}, async put() {}, async setAlarm() {}, async getAlarm() { return null; }, async deleteAlarm() {} },
    getWebSockets: () => sockets, setWebSocketAutoResponse() {}, blockConcurrencyWhile(f) { this.ready = f(); },
  }, {});
  await room.ctx.ready;
  assert.equal((await ticket(room, n, "p0", o)).status, 200);
  return room;
}
const begin = async (room) => { const s = room.record.state; act(s, "p0", { type: "start" }); await room.persist(); };

test("the table opens on its own setup screen and does not start by itself", async () => {
  const room = await open(2);
  assert.equal(room.record.state.phase, "lobby");
  assert.equal(room.record.party.auto, false);
  assert.equal(room.record.state.players.length, 2);
});

test("someone who joins the hub lobby during setup gets a seat and the settings stay as they were", async () => {
  const room = await open(2);
  const before = settings(room.record.state);
  assert.equal((await ticket(room, 3, "p2")).status, 200);
  assert.deepEqual(room.record.state.players.map((p) => p.id), ids(3));
  assert.equal(settings(room.record.state), before);
});

test("a full table in setup turns the next lobby joiner away and tells the hub it is full", async () => {
  const room = await open(2);
  for (let n = 3; n <= 5; n++) assert.equal((await ticket(room, n, "p" + (n - 1))).status, 200, "seat " + n);
  assert.equal(room.record.state.players.length, 5);
  assert.equal(room.record.party.outbox.at(-1).table, "full");
  assert.equal((await ticket(room, 5 + 1, "p5")).status, 403);
  assert.equal(room.record.state.players.length, 5);
});

test("after the table's own Start nobody else is seated, and the hub hears it began once", async () => {
  const room = await open(2);
  await begin(room);
  assert.notEqual(room.record.state.phase, "lobby");
  assert.equal((await ticket(room, 3, "p2")).status, 403);
  assert.equal(room.record.state.players.length, 2);
  await room.persist();
  assert.deepEqual(room.record.party.outbox.map((x) => x.table), ["open", "begun"]);
});

test("the ticket's mission, equipment and ability pool reach the table, and the mission starts from the host's Start", async () => {
  const o = { ...defaults, mission: 5, equip: "starter", randomChar: true, pool_double: false, pool_triple: false, pool_walkie: true, pool_radar: true, pool_xray: false };
  const room = await open(3, o);
  assert.equal(room.record.state.mission, 5);
  assert.deepEqual(room.record.state.opts, { randomChar: true, charPool: ["walkie", "radar"], equip: "starter" });
  await begin(room);
  for (const p of room.record.state.players) assert.ok(["walkie", "radar"].includes(p.char), "each expert drew from the pool");
});

test("a mission that needs three experts can be set at a table of two, and the table's own Start refuses it", async () => {
  const room = await open(2, { ...defaults, mission: 34 });
  assert.equal(room.record.state.mission, 34);
  assert.throws(() => act(room.record.state, "p0", { type: "start" }), /at least 3/);
  assert.equal((await ticket(room, 3, "p2", { ...defaults, mission: 34 })).status, 200);
  await begin(room);
  assert.notEqual(room.record.state.phase, "lobby");
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Room } from "../src/worker.js";

const party = JSON.parse(readFileSync(new URL("../party.json", import.meta.url), "utf8"));
const defaults = Object.fromEntries((party.options ?? []).map((o) => [o.key, o.default]));
const GAME = "king-of-tokyo", NEED = 2, MAX = 6;
const people = (n) => Array.from({ length: n }, (_, i) => ({ p: "p" + i, n: "P" + i, c: {} }));
const ticket = (n, o = {}) => ({ m: "m1", g: GAME, c: "ABCD", r: people(n), b: 0, bl: "hard", o: defaults, a: false, you: "p" + (n - 1), ...o });

async function table() {
  globalThis.WebSocketRequestResponsePair ??= class {};
  const room = new Room({
    storage: { async get() {}, async put() {}, async setAlarm() {}, async getAlarm() { return null; }, async deleteAlarm() {} },
    getWebSockets: () => [], setWebSocketAutoResponse() {}, blockConcurrencyWhile(f) { this.ready = f(); },
  }, {});
  await room.ctx.ready;
  room.post = (t) => room.fetch(new Request("https://x/api/ABCD/party", { method: "POST", body: JSON.stringify(t) }));
  room.hostSays = (a) => room.webSocketMessage({ deserializeAttachment: () => ({ id: "p0" }), send() {}, close() {} }, JSON.stringify(a));
  return room;
}
const outbox = (room) => room.record.party.outbox.filter((x) => x.table);

test("a latecomer is seated while the table is in setup, and the table is not started for them", async () => {
  const room = await table();
  assert.equal((await room.post(ticket(1))).status, 200);
  assert.equal(room.s.phase, "lobby", "the table opens on its own setup screen");
  const late = await room.post(ticket(2));
  assert.equal(late.status, 200);
  assert.deepEqual(room.s.players.filter((p) => !p.bot).map((p) => p.id), ["p0", "p1"]);
  assert.equal(room.s.phase, "lobby", "still in setup");
  assert.equal(outbox(room).at(-1).table, "open");
});

test("the host's own Start begins the game, the table reports it once, and later tickets are refused", async () => {
  const room = await table();
  await room.post(ticket(1));
  for (let n = 2; n <= NEED; n++) assert.equal((await room.post(ticket(n))).status, 200);
  await room.hostSays({ type: "start" });
  assert.notEqual(room.s.phase, "lobby", "Start began the game");
  assert.deepEqual(outbox(room).map((x) => x.table).filter((t) => t === "begun"), ["begun"]);
  await room.hostSays({ type: "sync" });
  assert.equal(outbox(room).filter((x) => x.table === "begun").length, 1, "begun is reported once");
  const before = room.s.players.length;
  const late = await room.post(ticket(NEED + 1));
  assert.equal(late.status, 403);
  assert.equal(room.s.players.length, before);
});

test("a full table refuses the next ticket and reports full", async () => {
  const room = await table();
  await room.post(ticket(1));
  for (let n = 2; n <= MAX; n++) assert.equal((await room.post(ticket(n))).status, 200, "seat " + n);
  assert.equal(room.s.players.length, MAX);
  assert.equal(outbox(room).at(-1).table, "full");
  assert.equal((await room.post(ticket(MAX + 1))).status, 403);
  assert.equal(room.s.players.length, MAX);
});

test("the hub's tile side and monster picks wait on the setup screen with the bots, and Start begins the night", async () => {
  const room = await table();
  const r = ["gator", "nightjaw"].map((monster, i) => ({ p: "p" + i, n: "P" + i, c: { monster } }));
  await room.post(ticket(2, { r, b: 2, o: { wickedness: true, wickedSide: "green" }, you: "p0" }));
  const s = room.s;
  assert.equal(s.phase, "lobby");
  assert.equal(s.wickedSide, "green");
  assert.deepEqual(s.players.slice(0, 2).map((p) => p.monster), ["gator", "nightjaw"]);
  assert.equal(s.players.filter((p) => p.bot === "hard").length, 2, "bots are seated at the lobby's level");
  assert.equal(new Set(s.players.map((p) => p.monster)).size, 4);
  await room.hostSays({ type: "start" });
  assert.equal(room.s.phase, "roll");
  assert.equal(room.s.players.filter((p) => p.bot === "hard").length, 2, "bots still play after Start");
});

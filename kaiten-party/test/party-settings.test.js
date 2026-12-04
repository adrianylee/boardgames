import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Room } from "../src/worker.js";

const party = JSON.parse(readFileSync(new URL("../party.json", import.meta.url), "utf8"));
const defaults = Object.fromEntries((party.options ?? []).map((o) => [o.key, o.default]));
const GAME = "kaiten-party", NEED = 2, MAX = 8;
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

const custom = { menu: "custom", roll: "uramaki", appetizer1: "eel", appetizer2: "tofu", appetizer3: "onigiri", special1: "spoon", special2: "soy", dessert: "fruit", rounds: 2, pass: "alternate", gentle: true, hideScores: true };

test("the hub's custom menu, rules and colour picks wait on the setup screen with the bots, and Start serves them", async () => {
  const room = await table();
  const r = ["#e5a91a", "#ff7a59"].map((color, i) => ({ p: "p" + i, n: "P" + i, c: { color } }));
  await room.post(ticket(2, { r, b: 2, o: { ...defaults, ...custom }, you: "p0" }));
  const s = room.s;
  assert.equal(s.phase, "lobby");
  assert.deepEqual([...s.opts.menu].sort(), ["eel", "fruit", "nigiri", "onigiri", "soy", "spoon", "tofu", "uramaki"]);
  assert.equal(s.opts.preset, "custom");
  assert.deepEqual([s.opts.rounds, s.opts.pass, s.opts.gentle, s.opts.hideScores], [2, "alternate", true, true]);
  assert.deepEqual(s.players.slice(0, 2).map((p) => p.color), ["#e5a91a", "#ff7a59"], "a chosen colour wins over the seat order");
  assert.equal(s.players.filter((p) => p.bot === "hard").length, 2, "bots are seated at the lobby's level");
  await room.hostSays({ type: "start" });
  assert.notEqual(room.s.phase, "lobby");
  assert.equal(room.s.players.filter((p) => p.bot === "hard").length, 2, "bots still play after Start");
});

test("a picked menu is kept as chosen, and Start refuses one the final head count can't serve", async () => {
  const o = { ...defaults, menu: "dinner" };
  const room = await table();
  await room.post(ticket(1, { o }));
  for (let n = 2; n <= 8; n++) await room.post(ticket(n, { o }));
  assert.equal(room.s.opts.preset, "dinner", "latecomers do not rewrite the host's pick");
  await room.hostSays({ type: "start" });
  assert.equal(room.s.phase, "lobby", "Start refused the menu");
  const any = await table();
  await any.post(ticket(1, { o: { ...o, anyCount: true } }));
  assert.equal(any.s.opts.preset, "dinner");
});

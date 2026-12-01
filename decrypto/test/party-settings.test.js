import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, partyAct, partyConfigure, members } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const names = ["Ann", "Bob", "Cy", "Di", "Ed"];
const roster = (n) => Array.from({ length: n }, (_, i) => ({ p: "p" + i, n: names[i], c: {} }));
const seat = (n, o) => seatRoom({ m: "m1", g: "decrypto", c: "ABCD", r: roster(n), b: 0, o, a: true }, { createRoom, join, configure: partyConfigure });
const begin = (s) => {
  const record = { state: s, party: { auto: true } };
  autoStart(record, s.players.map((p) => p.id), partyAct);
  return record.state;
};

test("Laser Drive and seating order from the hub reach the started table", () => {
  const s = begin(seat(4, { laser: true, teams: "seating" }));
  assert.equal(s.phase, "words", "no second setup page: the game started");
  assert.equal(s.laser, true);
  assert.deepEqual(s.players.map((p) => p.team), [0, 1, 0, 1]);
  assert.deepEqual(members(s, 0).map((p) => p.name), ["Ann", "Cy"], "lobby order decides who encrypts first");
});

test("defaults: no Laser Drive, balanced random teams, and the table still starts", () => {
  const s = begin(seat(5, {}));
  assert.equal(s.laser, false);
  assert.equal(s.phase, "words");
  assert.ok(members(s, 0).length >= 2 && members(s, 1).length >= 2);
});

test("exactly three players play the 2 + 1 variant", () => {
  for (const teams of ["random", "seating"]) {
    const s = begin(seat(3, { teams }));
    assert.equal(s.three, true);
    assert.equal(s.phase, "words");
    assert.deepEqual([members(s, 0).length, members(s, 1).length], [2, 1]);
  }
});

test("a table that is not all online does not start", () => {
  const s = seat(4, {});
  const record = { state: s, party: { auto: true } };
  autoStart(record, ["p0"], partyAct);
  assert.equal(record.state.phase, "lobby");
});

import { Room } from "../src/worker.js";

globalThis.WebSocketRequestResponsePair ??= class {};
const ticket = (n, o = {}) => ({ m: "m1", g: "decrypto", c: "ABCD", r: roster12(n), b: 0, o: { laser: false, teams: "random" }, a: false, you: "p" + (n - 1), ...o });
const roster12 = (n) => Array.from({ length: n }, (_, i) => ({ p: "p" + i, n: "P" + i, c: {} }));
async function table() {
  const data = new Map();
  const room = new Room(
    {
      storage: {
        async get(k) { return structuredClone(data.get(k)); },
        async put(k, v) {
          if (typeof k === "object") for (const [key, value] of Object.entries(k)) data.set(key, structuredClone(value));
          else data.set(k, structuredClone(v));
        },
        async setAlarm() {},
        async deleteAll() { data.clear(); },
      },
      getWebSockets: () => [],
      setWebSocketAutoResponse() {},
      blockConcurrencyWhile(f) { return (this.pending = Promise.resolve(this.pending).then(f)); },
    },
    {},
  );
  await room.ctx.pending;
  room.post = (t) => room.fetch(new Request("https://x/api/ABCD/party", { method: "POST", body: JSON.stringify(t) }));
  room.says = (id, a) => room.webSocketMessage({ deserializeAttachment: () => ({ id }), serializeAttachment() {}, send() {}, close() {} }, JSON.stringify(a));
  return room;
}
const tableReports = (room) => room.record.party.outbox.filter((x) => x.table);

test("a latecomer is seated while the table is in setup, which does not start for them", async () => {
  const room = await table();
  assert.equal((await room.post(ticket(1))).status, 200);
  assert.equal((await room.post(ticket(2))).status, 200);
  assert.deepEqual(room.s.players.map((p) => p.id), ["p0", "p1"]);
  assert.equal(room.s.phase, "lobby");
  assert.equal(tableReports(room).at(-1).table, "open");
});

test("after the host's own Start a late ticket is refused and the hub hears 'begun' once", async () => {
  const room = await table();
  await room.post(ticket(1));
  for (let n = 2; n <= 4; n++) assert.equal((await room.post(ticket(n))).status, 200);
  for (let n = 0; n < 4; n++) await room.says("p" + n, { type: "ready" });
  await room.says("p0", { type: "start" });
  assert.equal(room.s.phase, "words", "the host's Start began the game");
  await room.says("p0", { type: "chat", text: "hi" });
  assert.equal(tableReports(room).filter((x) => x.table === "begun").length, 1);
  const late = await room.post(ticket(5));
  assert.equal(late.status, 403);
  assert.equal(room.s.players.length, 4);
});

test("a full table refuses the next ticket and reports full", async () => {
  const room = await table();
  await room.post(ticket(1));
  for (let n = 2; n <= 12; n++) assert.equal((await room.post(ticket(n))).status, 200, "seat " + n);
  assert.equal(tableReports(room).at(-1).table, "full");
  assert.equal((await room.post(ticket(13))).status, 403);
  assert.equal(room.s.players.length, 12);
});

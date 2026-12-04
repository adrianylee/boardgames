import test from "node:test";
import assert from "node:assert/strict";
import { Room as Cryptid } from "../../cryptid/src/worker.js";
import { Room as Scrabble } from "../src/worker.js";
import { ROOM_IDLE_MS } from "../../shared/party/idle-room.js";
import { peek } from "../../shared/party/server.js";

globalThis.WebSocketRequestResponsePair ??= class {};
const base = "https://game.test/api/ABCD/";
const initialTime = 10_000_000;

function storageFixture() {
  let saved, alarm = null;
  const storage = {
    async get() { return structuredClone(saved); },
    async put(key, value) { assert.equal(key, "room"); saved = structuredClone(value); },
    async deleteAll() { saved = undefined; },
    async setAlarm(at) { alarm = at; },
    async deleteAlarm() { alarm = null; },
    async getAlarm() { return alarm; },
  };
  return storage;
}

function socket(id) {
  return { readyState: 1, deserializeAttachment: () => ({ id }), send() {}, close() { this.readyState = 3; } };
}

async function instance(Game, storage, sockets, env = {}) {
  const room = new Game({
    storage, getWebSockets: () => sockets, setWebSocketAutoResponse() {},
    blockConcurrencyWhile(fn) { this.ready = fn(); },
  }, env);
  await room.ctx.ready;
  return room;
}

function post(room, path, body) {
  return room.fetch(new Request(base + path, { method: "POST", body: JSON.stringify(body) }));
}

function ticket(game, match = "match-one") {
  return { m: match, g: game, c: "ABCD", r: [{ p: "a", n: "Ann" }, { p: "b", n: "Bo" }], b: 0, o: {}, a: false, you: "a", exp: initialTime + 12 * 60 * 60_000 };
}

for (const [game, Game] of [["cryptid", Cryptid], ["scrabble", Scrabble]]) {
  test(game + " closes two minutes after the last player, across a restart", async (t) => {
    t.mock.method(Date, "now", () => now);
    let now = initialTime;
    const storage = storageFixture(), sockets = [socket("a"), socket("b")];
    let room = await instance(Game, storage, sockets);
    const taken = await post(room, "party", ticket(game));
    assert.equal(taken.status, 200);
    const { token } = await taken.json();
    assert.equal(await storage.getAlarm(), null, "a healthy table never wakes periodically");

    await room.webSocketClose(sockets[0]);
    assert.equal(await storage.getAlarm(), null, "a remaining player keeps the table open");
    now += 30_000;
    await room.webSocketClose(sockets[1]);
    const deadline = now + ROOM_IDLE_MS;
    assert.equal(await storage.getAlarm(), deadline);
    now += 60_000;
    assert.equal((await post(room, "resume", { token })).status, 200);
    assert.equal((await post(room, "party", ticket(game))).status, 200);
    assert.equal(await storage.getAlarm(), deadline, "requests without a WebSocket do not extend the grace");

    now = deadline;
    room = await instance(Game, storage, sockets);
    await room.alarm();
    assert.equal(room.record, null);
    assert.equal((await post(room, "resume", { token })).status, 404);
    assert.equal((await post(room, "party", ticket(game))).status, 410, "the old ticket cannot recreate the table");
    assert.equal((await post(room, "party", ticket(game, "match-two"))).status, 200, "a different match may reuse the code");
  });

  test(game + " cancels expiry when a player reconnects", async (t) => {
    t.mock.method(Date, "now", () => now);
    let now = initialTime;
    const storage = storageFixture(), sockets = [socket("a")];
    const room = await instance(Game, storage, sockets);
    assert.equal((await post(room, "party", ticket(game))).status, 200);
    await room.webSocketClose(sockets[0]);
    assert.equal(await storage.getAlarm(), now + ROOM_IDLE_MS);

    now += ROOM_IDLE_MS - 1;
    sockets.push(socket("a"));
    await room.persist();
    assert.equal(await storage.getAlarm(), null);

    now++;
    await room.alarm();
    assert.ok(room.record, "a late alarm must not close a reoccupied table");
    await room.webSocketClose(sockets[1]);
    assert.equal(await storage.getAlarm(), now + ROOM_IDLE_MS, "the next vacancy gets its own grace");
  });
}

test("closed rooms preserve pending results and report closure after them", async (t) => {
  t.mock.method(Date, "now", () => now);
  let now = initialTime, available = false;
  const reports = [];
  const env = {
    PARTY_SECRET: "local-test-key",
    PLATFORM: { async fetch(url, { body }) {
      if (!available) return new Response(null, { status: 503 });
      reports.push(peek(JSON.parse(body).token));
      return new Response(null, { status: 200 });
    } },
  };
  const storage = storageFixture(), sockets = [socket("a")];
  let room = await instance(Scrabble, storage, sockets, env);
  const credentials = await (await post(room, "party", ticket("scrabble"))).json();
  const result = { kind: "versus", sides: [{ players: ["a"], place: 1 }, { players: ["b"], place: 2 }] };
  room.record.party.outbox.push({ match: "match-one", game: "scrabble", seq: 0, result });
  await room.webSocketClose(sockets[0]);

  now += ROOM_IDLE_MS;
  await room.alarm();
  assert.equal((await post(room, "resume", { token: credentials.token })).status, 404);
  assert.deepEqual(reports, []);
  const retry = await storage.getAlarm();
  assert.equal(retry, now + 60_000);

  now = retry;
  available = true;
  room = await instance(Scrabble, storage, sockets, env);
  await room.alarm();
  assert.deepEqual(reports.map((report) => report.result ?? report.table), [result, "closed"]);
  await room.alarm();
  assert.equal(reports.length, 2, "duplicate alarms do not report closure again");
});

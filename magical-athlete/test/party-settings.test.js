import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { act, perRace } from "../src/engine.js";
import { Room } from "../src/worker.js";
import { RACERS } from "../src/racers.js";


const party = JSON.parse(readFileSync(new URL("../party.json", import.meta.url), "utf8"));
const defaults = Object.fromEntries(party.options.map((o) => [o.key, o.default]));
const ids = (n) => Array.from({ length: n }, (_, i) => "p" + i);
const settings = (s) => JSON.stringify(s.opts);

const ticket = (room, n, you, o = defaults) => room.fetch(new Request("https://x/api/ABCD/party", { method: "POST", body: JSON.stringify(
  { m: "m1", g: "magical-athlete", c: "ABCD", r: ids(n).map((p, i) => ({ p, n: "P" + i, c: {} })), b: 0, o, a: false, you }) }));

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
  for (let n = 3; n <= 8; n++) assert.equal((await ticket(room, n, "p" + (n - 1))).status, 200, "seat " + n);
  assert.equal(room.record.state.players.length, 8);
  assert.equal(room.record.party.outbox.at(-1).table, "full");
  assert.equal((await ticket(room, 8 + 1, "p8")).status, 403);
  assert.equal(room.record.state.players.length, 8);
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

test("the ticket's boards, double racers and custom racers reach the table and the game that starts from it", async () => {
  const o = { ...defaults, board1: "muddyMadness", board2: "diceyDunes", board3: "mildMile", board4: "magneticMeadows", double: true, custom: false };
  const room = await open(3, o);
  assert.deepEqual(room.record.state.opts, { boards: ["muddyMadness", "diceyDunes", "mildMile", "magneticMeadows"], double: true, custom: false });
  await begin(room);
  const s = room.record.state;
  assert.equal(perRace(s), 2);
  assert.equal(s.draft.rounds, 4);
  const dealt = [...s.deck, ...s.draft.line, ...s.players.flatMap((p) => p.hand)];
  assert.ok(dealt.length > 0 && dealt.every((id) => RACERS[id].set !== "custom"), "custom racers are out of the draft");
});

test("without choices the table keeps its defaults", async () => {
  const s = (await open(2)).record.state;
  assert.deepEqual(s.opts, { boards: ["mildMile", "wildWilds", "twistyTwirl", "whirlyWorld"], double: false, custom: true });
});

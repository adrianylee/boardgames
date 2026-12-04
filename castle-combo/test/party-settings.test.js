import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Room } from "../src/worker.js";

const party = JSON.parse(readFileSync(new URL("../party.json", import.meta.url), "utf8"));
const ids = ["p0", "p1", "p2"];

async function seat(online) {
  globalThis.WebSocketRequestResponsePair ??= class {};
  const sockets = online.map((id) => ({ readyState: 1, deserializeAttachment: () => ({ id }), send() {}, close() {} }));
  const room = new Room({
    storage: { async get() {}, async put() {}, async setAlarm() {}, async getAlarm() { return null; }, async deleteAlarm() {} },
    getWebSockets: () => sockets, setWebSocketAutoResponse() {}, blockConcurrencyWhile(f) { this.ready = f(); },
  }, {});
  await room.ctx.ready;
  const ticket = { m: "m1", g: "castle-combo", c: "ABCD", r: ids.map((p, i) => ({ p, n: "P" + i, c: {} })), b: 0, o: {}, a: true, you: "p0" };
  await room.fetch(new Request("https://x/api/ABCD/party", { method: "POST", body: JSON.stringify(ticket) }));
  return room.record.state;
}

test("the game has no setup choices, so the lobby seats everyone and the table deals by itself", async () => {
  assert.ok(!party.options?.length && !party.cosmetics?.length, "no settings, so no setup screen");
  assert.equal((await seat([])).phase, "lobby");
  const s = await seat(ids);
  assert.notEqual(s.phase, "lobby");
  assert.deepEqual(s.players.map((p) => p.id), ids);
});

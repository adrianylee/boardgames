
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { GameRoom } from "../../shared/party/game-room.js";
import { ROOM_IDLE_MS } from "../../shared/party/idle-room.js";

globalThis.WebSocketRequestResponsePair ??= class {};
const catalog = JSON.parse(readFileSync(new URL("../public/games.json", import.meta.url), "utf8"));

test("each game using the shared room transport expires an empty room and rejects its old ticket", async (t) => {
  const now = 10_000_000;
  t.mock.method(Date, "now", () => now);
  for (const { id } of catalog) {
    const path = id === "tiny-towns" ? "worker/index.js" : "src/worker.js";
    const file = new URL("../../" + id + "/" + path, import.meta.url);
    if (!existsSync(file) || !readFileSync(file, "utf8").includes("extends GameRoom")) continue;
    await t.test(id, async () => {
      const match = "abandoned-" + id;
      let stored = {
        state: { players: [] }, emptyAt: now - ROOM_IDLE_MS,
        party: { m: match, g: id, seq: 0, outbox: [], expiresAt: now + 60_000 },
      };
      let alarm;
      let ready;
      const ctx = {
        getWebSockets: () => [],
        setWebSocketAutoResponse() {},
        blockConcurrencyWhile(callback) { ready = callback(); },
        storage: {
          get: async () => structuredClone(stored),
          put: async (_key, value) => { stored = structuredClone(value); },
          deleteAll: async () => { stored = undefined; },
          getAlarm: async () => alarm ?? null,
          setAlarm: async (value) => { alarm = value; },
          deleteAlarm: async () => { alarm = null; },
        },
      };
      const { Room } = await import(file.href);
      assert.ok(Room.prototype instanceof GameRoom);
      const room = new Room(ctx, {});
      await ready;
      await room.alarm();
      assert.equal(room.record, null);
      assert.equal(stored.active, null);
      const ticket = { m: match, c: "ABCD", g: id };
      const result = await room.fetch(new Request("https://worker.test/api/ABCD/party", { method: "POST", body: JSON.stringify(ticket) }));
      assert.equal(result.status, 410);
    });
  }
});

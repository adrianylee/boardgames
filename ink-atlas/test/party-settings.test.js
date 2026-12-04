import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Room } from "../src/worker.js";

const party = JSON.parse(readFileSync(new URL("../party.json", import.meta.url), "utf8"));
const defaults = Object.fromEntries(party.options.map((o) => [o.key, o.default]));
const GAME = "ink-atlas", NEED = 2, MAX = 6;
const people = (n) => Array.from({ length: n }, (_, i) => ({ p: "p" + i, n: "P" + i, c: {} }));
const ticket = (n, o = {}) => ({ m: "m1", g: GAME, c: "ABCD", r: people(n), b: 0, bl: "hard", o: defaults, a: false, you: "p" + (n - 1), ...o });
const socket = (id) => ({ readyState: 1, deserializeAttachment: () => ({ id }), send() {}, close() {} });

async function table() {
  globalThis.WebSocketRequestResponsePair ??= class {};
  const room = new Room({
    storage: { async get() {}, async put() {}, async setAlarm() {}, async getAlarm() { return null; }, async deleteAlarm() {} },
    getWebSockets: () => [], setWebSocketAutoResponse() {}, blockConcurrencyWhile(f) { this.ready = f(); },
  }, {});
  await room.ctx.ready;
  room.post = (t) => room.fetch(new Request("https://x/api/ABCD/party", { method: "POST", body: JSON.stringify(t) }));
  room.says = (id, a) => room.webSocketMessage(socket(id), JSON.stringify(a));
  room.hostSays = (a) => room.says("p0", a);
  return room;
}
const outbox = (room) => room.record.party.outbox.filter((x) => x.table);

test("a ticket opens the setup screen, and a latecomer is seated there without starting the game", async () => {
  const room = await table();
  assert.equal((await room.post(ticket(1))).status, 200);
  assert.equal(room.s.phase, "lobby", "the table opens on its own setup screen");
  assert.deepEqual(room.s.opts, defaults, "every supplement starts off");
  const late = await room.post(ticket(2));
  assert.equal(late.status, 200);
  assert.deepEqual(room.s.players.map((p) => p.id), ["p0", "p1"]);
  assert.equal(room.s.phase, "lobby", "still in setup");
  assert.equal(outbox(room).at(-1).table, "open");
});

test("the host's own Start begins the game, the table reports it once, and later tickets are refused", async () => {
  const room = await table();
  await room.post(ticket(1));
  for (let n = 2; n <= NEED; n++) assert.equal((await room.post(ticket(n))).status, 200);
  await room.hostSays({ type: "start" });
  assert.equal(room.s.phase, "play", "Start began the game");
  assert.deepEqual(outbox(room).map((x) => x.table).filter((t) => t === "begun"), ["begun"]);
  await room.hostSays({ type: "sync" });
  assert.equal(outbox(room).filter((x) => x.table === "begun").length, 1, "begun is reported once");
  const late = await room.post(ticket(NEED + 1));
  assert.equal(late.status, 403);
  assert.equal(room.s.players.length, NEED);
});

test("a full table refuses the next ticket and reports full", async () => {
  const room = await table();
  await room.post(ticket(1));
  for (let n = 2; n <= MAX; n++) assert.equal((await room.post(ticket(n))).status, 200, "seat " + n);
  assert.equal(room.s.players.length, MAX);
  assert.equal(outbox(room).at(-1).table, "full");
  const refused = await room.post(ticket(MAX + 1));
  assert.equal(refused.status, 403);
  assert.equal((await refused.json()).error, "This table is full.");
  assert.equal(room.s.players.length, MAX);
});

test("the ticket's supplements and colour picks reach the setup screen, a latecomer's pick too", async () => {
  const room = await table();
  const r = people(1);
  r[0].c = { color: "#2e9e4f" };
  await room.post(ticket(1, { r, o: { ...defaults, wyrm: true, river: true } }));
  assert.equal(room.s.phase, "lobby");
  assert.deepEqual(room.s.opts, { ...defaults, wyrm: true, river: true });
  assert.equal(room.s.players[0].color, "#2e9e4f");
  const r2 = [...r, { p: "p1", n: "P1", c: { color: "#e46ab4" } }];
  await room.post(ticket(2, { r: r2 }));
  assert.equal(room.s.players[1].color, "#e46ab4");
  await room.hostSays({ type: "start" });
  assert.equal(room.s.game.exp.wyrm, true);
  assert.equal(room.s.game.tiles[0].id, "dsrc", "the river with the wyrm starts from the double spring");
});

test("only the host changes the setup, and everyone is sent the same settings", async () => {
  const room = await table();
  await room.post(ticket(2));
  let error = null;
  await room.webSocketMessage({ ...socket("p1"), send: (m) => { error = JSON.parse(m); } }, JSON.stringify({ type: "opts", key: "hermit", value: true }));
  assert.match(error.message, /Only the host/);
  await room.hostSays({ type: "opts", key: "hermit", value: true });
  const seen = (id) => JSON.parse(room.frame(id)).state;
  assert.equal(seen("p1").opts.hermit, true);
  assert.deepEqual(seen("p1").opts, seen("p0").opts);
  assert.deepEqual([seen("p0").isHost, seen("p1").isHost], [true, false]);
});

test("lobby bots are seated on the setup screen, and play to the end of a game once the host presses Start", async () => {
  const room = await table();
  room.ctx.getWebSockets = () => [socket("p0")];
  await room.post(ticket(1, { b: 2, o: { ...defaults, taverns: true, merchants: true, wyrm: true, river: true, hermit: true } }));
  assert.equal(room.s.phase, "lobby");
  assert.deepEqual(room.s.players.map((p) => p.bot ?? null), [null, "hard", "hard"]);
  assert.equal(JSON.parse(room.frame("p0")).state.players.filter((p) => p.bot === "hard").length, 2, "the table shows its bots");
  await room.hostSays({ type: "start" });
  assert.equal(room.s.phase, "play");
  const played = new Set();
  for (let i = 0; i < 5000 && room.s.phase === "play"; i++) {
    room.rate.clear();
    const p = room.s.players[room.s.game.current];
    if (p.bot) {
      assert.ok(room.record.botAt, "a bot's turn is booked on the alarm");
      room.record.botAt = 1; played.add(p.id); await room.alarm();
    } else {
      // The host lays the tile on the first legal spot and never places a follower.
      const { Game } = await import("../public/core/engine.js");
      const g = Game.fromJSON(room.s.game);
      const a = g.phase === "place" ? { type: "place", ...g.legalPlacements()[0] }
        : g.phase === "wyrmOrient" ? { type: "orient", dir: g.wyrmOptions()[0] }
        : g.phase === "wyrmReturn" ? { type: "roost", x: g.hoardTiles()[0].x, y: g.hoardTiles()[0].y }
        : { type: "skip" };
      await room.says(p.id, a);
    }
  }
  assert.equal(room.s.phase, "over");
  assert.equal(played.size, 2, "both lobby bots took turns");
  const report = room.record.party.outbox.find((x) => x.result);
  assert.equal(report.result.kind, "versus");
  assert.equal(report.result.sides.length, 3);
  assert.ok(room.s.game.players[1].score + room.s.game.players[2].score > 0, "the bots scored");
});

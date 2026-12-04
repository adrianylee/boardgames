import test from "node:test";
import assert from "node:assert/strict";
import * as BOARD from "../src/board/engine.js";

globalThis.WebSocketRequestResponsePair ??= class {};
const { Room, BoardRoom } = await import("../src/worker.js");

function fakeCtx() {
  const store = new Map();
  return {
    storage: { get: async (k) => store.get(k), put: async (k, v) => store.set(k, structuredClone(v)), setAlarm: async () => {}, getAlarm: async () => null, deleteAlarm: async () => {}, deleteAll: async () => store.clear() },
    getWebSockets: () => [],
    blockConcurrencyWhile: (fn) => fn(),
    setWebSocketAutoResponse() {},
  };
}
function table() {
  const env = {}, board = new BoardRoom(fakeCtx(), env), live = new Room(fakeCtx(), env);
  env.BOARDS = { idFromName: (c) => c, get: () => ({ fetch: (req) => board.fetch(req) }) };
  return { live, board };
}
const post = (room, action, body) => room.fetch(new Request(`https://x/api/ABCD/${action}`, { method: "POST", body: JSON.stringify(body) }));
const ticket = (r, you) => ({ m: "m1", g: "shadows-in-the-forest", c: "ABCD", r, b: 0, o: { mode: "team", lampSpeed: 65 }, a: false, you });
const roster = [{ p: "host", n: "Hana" }, { p: "guest", n: "Gil" }];
const ws = (id) => ({ deserializeAttachment: () => ({ id }), sent: [], send(m) { this.sent.push(JSON.parse(m)); } });

test("the host picks the board game at the table's setup and the whole table moves there", async () => {
  const { live, board } = table();
  const seats = [];
  for (const x of roster) seats.push(await (await post(live, "party", ticket(roster, x.p))).json());
  assert.equal(live.s.phase, "lobby", "the table opens on its setup screen");

  const guest = ws("guest");
  await live.webSocketMessage(guest, JSON.stringify({ type: "board" }));
  assert.match(guest.sent[0]?.message ?? "", /Only the host/, "only the host picks the game");

  await live.webSocketMessage(ws("host"), JSON.stringify({ type: "board" }));
  assert.equal(live.record.moved, true);
  assert.deepEqual(board.s.players.map((p) => p.id), ["host", "guest"], "the same people sit at the board game, host first");
  assert.equal(board.s.host, "host");
  for (const s of seats) assert.equal((await post(board, "resume", { token: s.token })).status, 200, "each seat's token works at the board game");
  assert.equal(board.record.party.auto, false, "the board game also waits for its own Start");

  const late = await post(live, "party", ticket([...roster, { p: "late", n: "Lou" }], "late"));
  assert.equal(late.status, 200, "a lobby latecomer's ticket is seated at the board game");
  assert.ok(board.s.players.some((p) => p.id === "late"));
  assert.equal((await post(live, "resume", { token: (await late.json()).token })).status, 200, "the latecomer's screen can find its way to the board game");
});

test("the board game has no bots, so a table with bots stays on the live game", async () => {
  const { live } = table();
  await post(live, "party", { ...ticket(roster, "host"), b: 1 });
  const host = ws("host");
  await live.webSocketMessage(host, JSON.stringify({ type: "board" }));
  assert.match(host.sent[0]?.message ?? "", /no bots/);
  assert.ok(!live.record.moved);
});

test("a finished board game reports the Seeker against the Shadowlings", () => {
  const s = BOARD.createRoom("ABCD", "Hana", "host");
  BOARD.join(s, "Gil", "guest"); BOARD.join(s, "Lou", "late");
  assert.equal(BOARD.result(s), null);
  Object.assign(s, { phase: "over", seeker: 1, winner: "shadows" });
  assert.deepEqual(BOARD.result(s), { kind: "versus", mode: "board", sides: [{ players: ["guest"], place: 2 }, { players: ["host", "late"], place: 1 }] });
});

import { RoomStore } from "../../shared/party/room-store.js";
import test from "node:test";
import assert from "node:assert/strict";
import { act, createRoom, join, live } from "../src/engine.js";
import { Room } from "../src/worker.js";
import { verify } from "../../shared/party/server.js";

function roomWithTwoPlayers() {
  const s = createRoom("ABCD", "Host", "host");
  join(s, "Guest", "guest");
  const writes = {};
  const room = Object.assign(Object.create(Room.prototype), {
    rate: new Map(),
    ctx: {
      getWebSockets: () => sockets,
      storage: {
        async put(_, record) { writes.record = structuredClone(record); },
        async setAlarm(at) { writes.alarm = at; },
        async getAlarm() { return writes.alarm ?? null; },
        async deleteAlarm() { delete writes.alarm; },
      },
    },
  });
  room.rooms = new RoomStore(room.ctx.storage, {});
  room.record = { state: s, emptyAt: null };
  const socket = (id) => ({
    readyState: 1,
    deserializeAttachment: () => ({ id }),
    close() { this.readyState = 3; },
    send(message) { this.message = JSON.parse(message); },
  });
  const sockets = [socket("host"), socket("guest")];
  return { room, sockets, socket, writes, s };
}

test("the authenticated host keeps permissions through setup and a reconnect", async () => {
  const { room, sockets, socket, s } = roomWithTwoPlayers();
  const [host, guest] = sockets;
  act(s, "host", { type: "start" }, () => 0.75);
  assert.equal(s.captain, 1, "the guest can be Captain");
  await room.webSocketClose(host);
  assert.equal(guest.message.state.isHost, false);
  await room.webSocketMessage(guest, JSON.stringify({ type: "abandon" }));
  assert.equal(guest.message.type, "error");

  const reconnected = socket("host");
  sockets[0] = reconnected;
  await room.webSocketMessage(reconnected, JSON.stringify({ type: "sync" }));
  assert.equal(reconnected.message.state.isHost, true);
  assert.equal(reconnected.message.state.captain, 1);
});

test("an ended room returns both players to the lobby after reloading from storage", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 100000 });
  const { room, sockets: [host, guest], writes, s } = roomWithTwoPlayers();
  act(s, "host", { type: "start" }, () => 0.75);
  await room.webSocketMessage(host, JSON.stringify({ type: "abandon" }));
  assert.equal(host.message.state.phase, "lost");
  assert.equal(guest.message.state.phase, "lost");
  const returnAt = writes.alarm;
  assert.equal(returnAt, 105000);

  t.mock.timers.tick(2000);
  await room.webSocketMessage(guest, JSON.stringify({ type: "chat", text: "Next mission?" }));
  assert.equal(writes.alarm, returnAt, "chat does not extend the delay");

  room.record = structuredClone(writes.record);
  t.mock.timers.tick(3000);
  await room.alarm();
  assert.equal(host.message.state.phase, "lobby");
  assert.equal(guest.message.state.phase, "lobby");
  assert.deepEqual(guest.message.state.result, { won: false, why: "abandoned", mission: 1 });
  assert.equal(host.message.state.isHost, true);
  assert.equal(host.message.state.record[1].lost, 1);

  await room.webSocketMessage(host, JSON.stringify({ type: "mission", n: 2 }));
  assert.equal(guest.message.state.result.mission, 1);
  await room.webSocketMessage(host, JSON.stringify({ type: "start" }));
  assert.equal(guest.message.state.phase, "setup");
  assert.equal(guest.message.state.captain, 0);
  assert.equal(guest.message.state.result, null);
});

test("the alarm also returns a room that ended before lobby deadlines existed", async () => {
  const { room, sockets: [host], s } = roomWithTwoPlayers();
  act(s, "host", { type: "start" }, () => 0.75);
  act(s, "host", { type: "abandon" });

  await room.alarm();
  assert.equal(host.message.state.phase, "lobby");
  assert.equal(host.message.state.result.mission, 1);
});

test("a party seats the ticket's host and publishes the result once before the next mission", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 100000 });
  const { room, sockets: [host, guest] } = roomWithTwoPlayers();
  const reports = [];
  room.record = null;
  room.rooms.env = room.env = {
    PARTY_SECRET: "party-test-key",
    PLATFORM: {
      async fetch(_url, request) {
        const { token } = JSON.parse(request.body);
        reports.push(await verify(room.env.PARTY_SECRET, token));
        return new Response(null, { status: reports.length === 1 ? 503 : 200 });
      },
    },
  };

  host.readyState = 3;
  const ticket = { c: "ABCD", m: "match", g: "bomb-busters", o: { mission: 1 }, r: [{ p: "host", n: "Host" }, { p: "guest", n: "Guest" }] };
  const claim = (you) => room.fetch(new Request("http://localhost/api/ABCD/party", { method: "POST", body: JSON.stringify({ ...ticket, you }) }));
  assert.equal((await claim("guest")).status, 200);
  assert.equal(room.s.phase, "lobby");
  assert.equal(room.s.host, "host");
  host.readyState = 1;
  assert.equal((await claim("host")).status, 200);
  assert.equal(room.s.phase, "setup");

  const actAs = (id, a) => room.webSocketMessage(id === "host" ? host : guest, JSON.stringify(a));
  while (room.s.phase === "setup") {
    const player = room.s.players[room.s.queue[0]];
    const seq = room.s.seq;
    await actAs(player.id, { type: "info", tile: live(player).find((tile) => tile.kind === "blue").id });
    assert.ok(room.s.seq > seq, "the game accepts the info token");
  }
  while (room.s.phase === "play") {
    const player = room.s.players[room.s.turn];
    const opponent = room.s.players[1 - room.s.turn];
    const mine = live(player).find((wire) => live(opponent).some((target) => wire.n !== target.n));
    const wrong = live(opponent).find((wire) => wire.n !== mine.n);
    const mistakes = room.s.mistakes;
    await actAs(player.id, { type: "dual", mine: mine.id, targets: [wrong.id] });
    assert.equal(room.s.mistakes, mistakes + 1, "each wrong cut advances the dial");
  }
  assert.equal(room.s.phase, "lost");
  assert.equal(reports.length, 1);
  assert.equal(reports[0].result.success, false);

  t.mock.timers.tick(5000);
  await room.alarm();
  assert.equal(guest.message.state.phase, "lobby", "the party does not auto-start again");
  assert.equal(reports.length, 2, "the failed delivery is retried");
  assert.equal(reports[0].seq, reports[1].seq, "both attempts describe one result");
  assert.equal(room.record.party.outbox.length, 0);
  await actAs("guest", { type: "start" });
  assert.equal(guest.message.type, "error");
  await actAs("host", { type: "start" });
  assert.equal(guest.message.state.phase, "setup");
  assert.equal(room.record.party.seq, 1);
  assert.equal(reports.length, 2);
});

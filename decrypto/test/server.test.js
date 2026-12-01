import { test } from "node:test";
import assert from "node:assert/strict";
import { Room } from "../src/worker.js";
class FakeSocket {
  constructor() {
    this.readyState = 1;
    this.messages = [];
  }
  serializeAttachment(a) {
    this.a = structuredClone(a);
  }
  deserializeAttachment() {
    return structuredClone(this.a);
  }
  send(m) {
    this.messages.push(JSON.parse(m));
  }
  close() {
    this.readyState = 3;
  }
}
globalThis.WebSocketPair = class {
  constructor() {
    this[0] = new FakeSocket();
    this[1] = new FakeSocket();
  }
};
globalThis.WebSocketRequestResponsePair = class {
  constructor(a, b) {
    this.request = a;
    this.response = b;
  }
};
const NativeResponse = globalThis.Response;
globalThis.Response = class extends NativeResponse {
  constructor(body, init) {
    if (init?.status === 101) {
      super(null, { status: 200 });
      this.webSocket = init.webSocket;
    } else super(body, init);
  }
};
function context() {
  const data = new Map();
  return {
    data,
    sockets: [],
    storage: {
      async get(k) {
        return structuredClone(data.get(k));
      },
      async put(k, v) {
        if (typeof k === "object") {
          for (const [key, value] of Object.entries(k)) {
            assert.ok(Buffer.byteLength(JSON.stringify(value)) < 128 * 1024);
            data.set(key, structuredClone(value));
          }
        } else data.set(k, structuredClone(v));
      },
      async setAlarm(n) {
        data.set("alarm", n);
      },
      async deleteAll() {
        data.clear();
      },
    },
    blockConcurrencyWhile(fn) {
      return (this.pending = Promise.resolve(this.pending).then(fn));
    },
    setWebSocketAutoResponse(p) {
      this.auto = p;
    },
    acceptWebSocket(w) {
      this.sockets.push(w);
    },
    getWebSockets() {
      return this.sockets.filter((s) => s.readyState === 1);
    },
    getWebSocketAutoResponseTimestamp() {
      return new Date();
    },
  };
}
const request = (path, b, cookie) =>
  new Request("https://game.test/api/TEST/" + path, {
    method: b ? "POST" : "GET",
    headers: {
      ...(b ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(path === "socket" ? { Upgrade: "websocket" } : {}),
    },
    ...(b ? { body: JSON.stringify(b) } : {}),
  });
async function init() {
  const ctx = context(),
    r = new Room(ctx, {});
  await ctx.pending;
  return { ctx, r };
}
async function create(r) {
  const res = await r.fetch(
    request("create", { name: "Host", password: "abc" }),
  );
  const session = await res.json();
  return { ...session, cookie: res.headers.get("Set-Cookie").split(";")[0] };
}
test("room password, saved-seat authentication, and privacy on WebSocket", async () => {
  const { r, ctx } = await init();
  const owner = await create(r);
  assert.equal(owner.code, "TEST");
  assert.equal(
    (await r.fetch(request("join", { name: "bad", password: "wrong" }))).status,
    403,
  );
  const jr = await r.fetch(request("join", { name: "Guest", password: "abc" }));
  const guest = await jr.json(),
    gc = jr.headers.get("Set-Cookie").split(";")[0];
  assert.equal(
    (await r.fetch(request("socket", null, "seat_TEST=forged"))).status,
    403,
  );
  await r.fetch(request("socket", null, owner.cookie));
  await r.fetch(request("socket", null, gc));
  assert.equal(ctx.getWebSockets().length, 2);
  const data = ctx.sockets[1].messages.at(-1).state;
  assert.equal(data.me, guest.id);
  assert.equal(data.password, undefined);
  assert.equal(data.sessions, undefined);
  assert.equal(data.teams[0].words, undefined);
  const resume = await r.fetch(request("resume", { token: owner.token }));
  assert.equal(resume.status, 200);
  assert.equal((await resume.json()).id, owner.id);
  assert.equal(
    (await r.fetch(request("resume", { token: "bad" }))).status,
    403,
  );
});
test("state survives object re-instantiation and auth does not trust client actor IDs", async () => {
  const { r, ctx } = await init();
  const owner = await create(r);
  const res = await r.fetch(
    request("join", { name: "Guest", password: "abc" }),
  );
  const cookie = res.headers.get("Set-Cookie").split(";")[0];
  await r.fetch(request("socket", null, cookie));
  const ws = ctx.sockets[0];
  await r.webSocketMessage(
    ws,
    JSON.stringify({
      type: "settings",
      id: owner.id,
      capacity: 6,
      three: false,
      laser: false,
    }),
  );
  assert.match(ws.messages.at(-1).message, /host/);
  assert.equal(r.s.capacity, 12);
  const restored = new Room(ctx, {});
  await ctx.pending;
  assert.equal(restored.s.players.length, 2);
  assert.equal(
    (await restored.fetch(request("resume", { token: owner.token }))).status,
    200,
  );
});
test("empty rooms are deleted after 60 seconds and live rooms survive", async () => {
  const { r, ctx } = await init();
  const owner = await create(r);
  await r.fetch(request("socket", null, owner.cookie));
  await r.alarm();
  assert.ok(r.s);
  ctx.sockets[0].close();
  await r.webSocketClose(ctx.sockets[0]);
  assert.ok(r.record.emptyAt);
  r.record.emptyAt = Date.now() - 60001;
  await r.alarm();
  assert.equal(r.record, null);
  assert.equal(ctx.data.size, 0);
  assert.equal(
    (await r.fetch(request("resume", { token: owner.token }))).status,
    404,
  );
});
test("oversized messages rejected and laser packets are team-private without storage writes", async () => {
  const { r, ctx } = await init();
  const owner = await create(r);
  const res = await r.fetch(
    request("join", { name: "Opponent", password: "abc" }),
  );
  const c = res.headers.get("Set-Cookie").split(";")[0];
  await r.fetch(request("socket", null, owner.cookie));
  await r.fetch(request("socket", null, c));
  const teammate = await r.fetch(request("join", { name: "Teammate", password: "abc" }));
  await r.fetch(request("socket", null, teammate.headers.get("Set-Cookie").split(";")[0]));
  const [a, b, peer] = ctx.sockets;
  r.s.players.find((p) => p.id === b.deserializeAttachment().id).team = 1;
  r.s.players.find((p) => p.id === peer.deserializeAttachment().id).team = 0;
  await r.webSocketMessage(a, "x".repeat(5001));
  assert.match(a.messages.at(-1).message, /large/);
  const before = JSON.stringify(ctx.data.get("room")),
    count = b.messages.length;
  for (let i = 0; i < 8; i++) {
    await r.webSocketMessage(a, JSON.stringify({
      type: "laser",
      surface: "stand",
      points: Array.from({ length: 120 }, () => [0.1234, 0.5678]),
      strokeId: `stroke-${i}`,
    }));
  }
  assert.deepEqual(peer.messages.filter((m) => m.type === "laser").map((m) => m.strokeId),
    Array.from({ length: 8 }, (_, i) => `stroke-${i}`));
  assert.equal(peer.messages.at(-1).points.length, 120);
  assert.equal(b.messages.length, count);
  assert.equal(JSON.stringify(ctx.data.get("room")), before);
});

test("large Unicode room history persists across safe storage chunks", async () => {
  const { r, ctx } = await init();
  await create(r);
  r.s.chat = Array.from({ length: 100 }, (_, i) => ({
    text: "海".repeat(500),
    id: String(i),
  }));
  await r.persist();
  assert.ok(ctx.data.get("room").chunks > 1);
  const restored = new Room(ctx, {});
  await ctx.pending;
  assert.equal(restored.s.chat[99].text, "海".repeat(500));
});

test("passed kick closes sockets and retires old credentials but allows fresh join with the same browser cookie", async () => {
  const { r, ctx } = await init();
  const sessions = [await create(r)];
  for (let i = 1; i < 4; i++) {
    const res = await r.fetch(
      request("join", { name: "P" + i, password: "abc" }),
    );
    sessions.push({
      ...(await res.json()),
      cookie: res.headers.get("Set-Cookie").split(";")[0],
    });
  }
  for (const seat of sessions)
    await r.fetch(request("socket", null, seat.cookie));
  const victim = sessions[3];
  await r.webSocketMessage(
    ctx.sockets[0],
    JSON.stringify({ type: "proposeVote", kind: "kick", target: victim.id }),
  );
  const vote = r.s.tableVote.id;
  for (const i of [1, 2])
    await r.webSocketMessage(
      ctx.sockets[i],
      JSON.stringify({ type: "tableBallot", vote, yes: true }),
    );
  assert.equal(r.s.players.length, 3);
  assert.equal(ctx.sockets[3].readyState, 3);
  assert.equal(ctx.sockets[3].messages.at(-1).type, "kicked");
  assert.equal(
    (await r.fetch(request("resume", { token: victim.token }))).status,
    403,
  );
  const rejoin = await r.fetch(
    request(
      "join",
      { name: "Returning player", password: "abc" },
      victim.cookie,
    ),
  );
  assert.equal(rejoin.status, 200);
  const fresh = await rejoin.json();
  assert.notEqual(fresh.id, victim.id);
  assert.equal(r.s.players.length, 4);
  const restored = new Room(ctx, {});
  await ctx.pending;
  assert.equal(
    (await restored.fetch(request("socket", null, victim.cookie))).status,
    403,
  );
});
test("alarm resolves unanswered table votes and broadcasts the result", async () => {
  const { r, ctx } = await init();
  const host = await create(r);
  await r.fetch(request("socket", null, host.cookie));
  for (let i = 0; i < 3; i++) {
    const player = await r.fetch(request("join", { name: "P" + i, password: "abc" }));
    await r.fetch(request("socket", null, player.headers.get("Set-Cookie").split(";")[0]));
  }
  await r.webSocketMessage(
    ctx.sockets[0],
    JSON.stringify({
      type: "proposeVote",
      kind: "kick",
      target: r.s.players[1].id,
    }),
  );
  const deadline = r.s.tableVote.deadline;
  assert.ok(ctx.data.get("alarm") <= deadline);
  r.s.tableVote.deadline = Date.now() - 1;
  await r.alarm();
  assert.equal(r.s.tableVote.resolved, true);
  assert.equal(r.s.tableVote.passed, false);
  assert.equal(
    Object.values(r.s.tableVote.votes).filter((v) => v === false).length,
    3,
  );
  assert.equal(ctx.sockets[0].messages.at(-1).state.tableVote.resolved, true);
});

test("kick votes use connected seats and recalculate on disconnect", async () => {
  const { r, ctx } = await init();
  const host = await create(r);
  await r.fetch(request("socket", null, host.cookie));
  for (const name of ["Target", "Online", "Offline"]) {
    const player = await r.fetch(request("join", { name, password: "abc" }));
    if (name !== "Offline")
      await r.fetch(request("socket", null, player.headers.get("Set-Cookie").split(";")[0]));
  }
  const target = r.s.players.find((p) => p.name === "Target");
  const online = r.s.players.find((p) => p.name === "Online");
  await r.webSocketMessage(ctx.sockets[0], JSON.stringify({
    type: "proposeVote", kind: "kick", target: target.id,
  }));
  assert.deepEqual(r.s.tableVote.electorate, [host.id, target.id, online.id]);
  await r.webSocketClose(ctx.sockets[1]);
  assert.equal(r.s.tableVote.resolved, false);
  await r.webSocketClose(ctx.sockets[2]);
  assert.equal(r.s.tableVote.passed, true);
  assert.equal(r.s.players.some((p) => p.id === target.id), false);
});
test("a lobby ticket seats its roster, opens the socket by token and reports the ended game", async () => {
  const reports = [];
  const ctx = context(),
    r = new Room(ctx, {
      PARTY_SECRET: "k",
      PLATFORM: {
        fetch: async (url, init) => {
          const token = JSON.parse(init.body).token;
          if (JSON.parse(Buffer.from(token.split(".")[0], "base64url")).result) reports.push(token);
          return new Response("{}");
        },
      },
    });
  await ctx.pending;
  const roster = ["a", "b", "c", "d"].map((p) => ({ p, n: p.toUpperCase() }));
  const ticket = (you) => ({ c: "TEST", m: "m1", g: "decrypto", a: false, r: roster, you });
  const seats = [];
  for (const p of roster) {
    const res = await r.fetch(request("party", ticket(p.p)));
    assert.equal(res.status, 200);
    seats.push(await res.json());
  }
  assert.equal(r.s.host, "a");
  assert.equal(r.s.players.length, 4);
  assert.equal(
    (await r.fetch(request("party", { ...ticket("a"), m: "other" }))).status,
    409,
  );
  assert.equal((await r.fetch(request("join", { name: "Eve" }))).status, 403);
  const socket = await r.fetch(
    new Request(`https://game.test/api/TEST/socket?token=${seats[1].token}`, {
      headers: { Upgrade: "websocket" },
    }),
  );
  assert.ok(socket.webSocket);
  assert.equal(ctx.sockets.at(-1).messages.at(-1).state.me, "b");
  assert.equal(reports.length, 0);
  r.s.phase = "ended";
  r.s.winner = r.s.players.find((p) => p.id === "c").team;
  await r.persist();
  assert.equal(reports.length, 1);
  const { verify } = await import("../../shared/party/server.js");
  const report = await verify("k", reports[0]);
  assert.equal(report.match, "m1");
  const winners = report.result.sides.find((s) => s.place === 1).players;
  assert.ok(winners.includes("c"));
  await r.persist();
  assert.equal(reports.length, 1);
});

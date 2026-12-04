import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker.js";

globalThis.WebSocketRequestResponsePair ??= class {};
const { Party } = await import("../src/party.js");

function lobby({ beforeBatch = async () => {} } = {}) {
  const store = new Map(), sql = [], sockets = [], alarms = [];
  const ctx = {
    storage: { get: async (k) => store.get(k), put: async (k, v) => store.set(k, structuredClone(v)), setAlarm: async (at) => alarms.push(at), deleteAll: async () => store.clear() },
    blockConcurrencyWhile: (fn) => fn(),
    setWebSocketAutoResponse() {},
    getWebSockets: () => sockets,
  };
  const stmt = (q) => ({ bind: (...v) => ({ run: async () => sql.push([q, v]), first: async () => null, all: async () => ({ results: [] }) }) });
  const DB = { prepare: stmt, batch: async (list) => { await beforeBatch(); for (const s of list) await s.run(); } };
  const party = new Party(ctx, { DB, PARTY_SECRET: "test-secret" });
  const call = async (action, body) => { const res = await party.fetch(new Request(`https://party/${action}`, { method: "POST", body: JSON.stringify(body) })); return { status: res.status, ...(await res.json()) }; };
  const connect = (pid) => { const ws = { readyState: 1, frames: [], deserializeAttachment: () => ({ pid }), send(m) { this.frames.push(JSON.parse(m)); }, close() { this.readyState = 3; } }; sockets.push(ws); return ws; };
  const drop = (ws) => { ws.readyState = 3; return party.webSocketClose(ws); };
  const say = (ws, msg) => party.webSocketMessage(ws, JSON.stringify(msg));
  const state = (ws) => ws.frames.filter((f) => f.type === "state").at(-1)?.state;
  const error = (ws) => ws.frames.filter((f) => f.type === "error").at(-1)?.message;
  return { party, call, connect, drop, say, state, error, sql, store, alarms };
}
const hana = { id: "u-hana", name: "Hana" }, gil = { id: "u-gil", name: "Gil" }, ines = { id: "u-ines", name: "Ines" };

// Hana hosts Azul (2 to 4 players, no setup screen) with Gil; both are connected.
async function azulLobby() {
  const l = lobby();
  const host = await l.call("create", { code: "ABCD", user: hana }), friend = await l.call("join", { user: gil });
  const hostWs = l.connect(host.pid), friendWs = l.connect(friend.pid);
  await l.say(hostWs, { type: "pick", game: "azul" });
  return { ...l, host, friend, hostWs, friendWs };
}
const finish = (l, extra = {}) => l.call("finished", { match: l.party.p.match.id, seq: 1, winners: [], bots: 0, ...extra });

test("someone can join while a setup table is full, and waits in the lobby as a spectator", async () => {
  const { party, call, connect, say, state } = lobby();
  const host = await call("create", { code: "ABCD", user: hana });
  const second = await call("join", { user: gil });
  const hostWs = connect(host.pid); connect(second.pid);
  await say(hostWs, { type: "pick", game: "the-mind" });
  await say(hostWs, { type: "start" });
  await call("table", { match: party.p.match.id, table: "full" });
  const late = await call("join", { name: "Latecomer" });
  assert.equal(late.status, 200, "the join is accepted");
  const lateWs = connect(late.pid);
  await say(lateWs, { type: "playable", on: false });
  assert.equal(state(lateWs).match.playing, false, "not seated at the full table");
  assert.equal(state(lateWs).match.full, true);
  await call("table", { match: party.p.match.id, table: "begun" });
  const later = await call("join", { name: "Even later" });
  assert.equal(later.status, 200, "and once the game has begun too");
});

test("the host starts a rematch of a finished game with everyone connected", async () => {
  const l = await azulLobby(), { party, call, connect, say, state, hostWs, friendWs, sql } = l;
  await say(hostWs, { type: "start" });
  const first = party.p.match.id;
  await say(hostWs, { type: "rematch" });
  assert.match(l.error(hostWs), /still going/, "not while the game runs");
  await finish(l);
  const late = await call("join", { user: ines }), lateWs = connect(late.pid);
  await say(friendWs, { type: "rematch" });
  assert.match(l.error(friendWs), /Only the host/);
  await say(hostWs, { type: "rematch" });
  const m = state(lateWs).match;
  assert.notEqual(party.p.match.id, first, "a new match");
  assert.equal(m.game, "azul");
  assert.equal(m.over, false);
  assert.equal(m.playing, true, "the spectator who joined meanwhile is seated");
  assert.ok(m.ticket, "with a ticket");
  assert.ok(sql.some(([q, v]) => /UPDATE matches SET status = 'closed'/.test(q) && v[1] === first), "the finished match is closed");
});

test("a rematch the lobby can't seat is refused and the finished game stays", async () => {
  const l = await azulLobby(), { party, say, drop, hostWs, friendWs } = l;
  // DNUP has no bots, so one person can't fill its table (Azul's bots would).
  await say(hostWs, { type: "pick", game: "dnup" });
  await say(hostWs, { type: "start" });
  const first = party.p.match.id;
  await finish(l);
  await drop(friendWs);
  await say(hostWs, { type: "rematch" });
  assert.match(l.error(hostWs), /DNUP is for 2–5 players/);
  assert.equal(party.p.match.id, first);
  assert.equal(party.p.match.over, true);
});

test("everyone but the host can vote for a rematch once the game is over", async () => {
  const l = await azulLobby(), { say, state, hostWs, friendWs } = l;
  await say(hostWs, { type: "start" });
  await say(friendWs, { type: "rematch-vote", yes: true });
  assert.equal(state(hostWs).match.rematch, null, "no vote while the game runs");
  await finish(l);
  await say(friendWs, { type: "rematch-vote", yes: true });
  await say(friendWs, { type: "rematch-vote", yes: true });
  assert.deepEqual(state(hostWs).match.rematch, { votes: 1, mine: false }, "one vote per person, shown to the host");
  assert.equal(state(friendWs).match.rematch.mine, true);
  await say(hostWs, { type: "rematch-vote", yes: true });
  assert.equal(state(hostWs).match.rematch.votes, 1, "the host doesn't vote");
  await say(friendWs, { type: "rematch-vote", yes: false });
  assert.equal(state(hostWs).match.rematch.votes, 0, "taken back");
});

test("when the host's grace runs out, the lobby passes to the next connected account", async () => {
  const { party, call, connect, drop, state } = lobby();
  const host = await call("create", { code: "ABCD", user: hana });
  const guest = await call("join", { name: "Guest" }), away = await call("join", { user: ines }), friend = await call("join", { user: gil });
  const hostWs = connect(host.pid), guestWs = connect(guest.pid), friendWs = connect(friend.pid);
  await drop(hostWs);
  await party.alarm();
  assert.equal(party.p.host, host.pid, "nothing changes inside the grace period");
  party.p.hostGoneAt = Date.now() - 31000;
  await party.alarm();
  assert.equal(state(guestWs).host, friend.pid, "guests and members who are away are passed over");
  assert.equal(state(friendWs).members.length, 4, "the old host keeps their place");
  assert.notEqual(away.pid, friend.pid);
});

test("the lobby closes when the host is gone and no account holder is connected", async () => {
  const { party, call, connect, drop, store } = lobby();
  const host = await call("create", { code: "ABCD", user: hana });
  const guest = await call("join", { name: "Guest" });
  await call("join", { user: gil });
  const hostWs = connect(host.pid), guestWs = connect(guest.pid);
  await drop(hostWs);
  party.p.hostGoneAt = Date.now() - 31000;
  await party.alarm();
  assert.equal(party.p, null);
  assert.equal(store.size, 0);
  assert.equal(guestWs.frames.at(-1).type, "closed");
});

test("the host hands the lobby to a connected member with an account", async () => {
  const l = await azulLobby(), { call, connect, say, state, hostWs, friendWs, host, friend } = l;
  const guest = await call("join", { name: "Guest" });
  connect(guest.pid);
  await say(friendWs, { type: "transfer", pid: friend.pid });
  assert.match(l.error(friendWs), /Only the host/);
  await say(hostWs, { type: "transfer", pid: guest.pid });
  assert.match(l.error(hostWs), /account/, "a guest can't host");
  await say(hostWs, { type: "start" });
  await say(hostWs, { type: "transfer", pid: friend.pid });
  assert.equal(state(hostWs).host, friend.pid);
  assert.equal(state(hostWs).match.tableHost, host.pid, "the running table keeps the host it started with");
  await say(hostWs, { type: "kick", pid: guest.pid });
  assert.match(l.error(hostWs), /Only the host/, "the old host has no host powers left");
});

test("a host who leaves on purpose hands over at once, or closes the lobby when nobody can take it", async () => {
  const l = await azulLobby(), { party, say, drop, hostWs, friendWs, friend } = l;
  await say(hostWs, { type: "leave" });
  assert.equal(party.p.host, friend.pid);
  await drop(hostWs);
  await say(friendWs, { type: "leave" });
  assert.equal(party.p, null, "nobody else with an account is connected");
});

test("tonight's tally lists every finished game and counts wins per person, never for bot games", async () => {
  const l = await azulLobby(), { call, connect, say, state, hostWs, friendWs, host, friend } = l;
  const guest = await call("join", { name: "Guest" }), guestWs = connect(guest.pid);
  await say(hostWs, { type: "start" });
  await finish(l, { winners: [friend.pid] });
  await finish(l, { winners: [friend.pid] });
  assert.equal(state(hostWs).tonight.games.length, 1, "a retried report adds nothing");
  await say(hostWs, { type: "rematch" });
  await finish(l, { winners: [host.pid, "bot-1"], bots: 1 });
  await say(hostWs, { type: "rematch" });
  await finish(l, { winners: [host.pid, friend.pid] });
  await finish(l, { seq: 2, winners: [guest.pid] });
  const t = state(hostWs).tonight;
  assert.deepEqual(t.games.map((g) => [g.game, g.bots, g.winners]), [["azul", 0, ["Gil"]], ["azul", 1, []], ["azul", 0, ["Hana", "Gil"]], ["azul", 0, ["Guest"]]]);
  assert.deepEqual(t.tally, [{ name: "Gil", wins: 2 }, { name: "Guest", wins: 1 }, { name: "Hana", wins: 1 }]);
  assert.deepEqual(state(guestWs).tonight.mine, { played: true, won: true }, "a guest learns they have a result worth keeping");
  assert.deepEqual(state(friendWs).tonight.mine, { played: true, won: true });
  const late = await call("join", { name: "Late" });
  assert.deepEqual(state(connectAndPoke(l, late.pid)).tonight.mine, { played: false, won: false });
});
function connectAndPoke(l, pid) { const ws = l.connect(pid); l.party.broadcast(); return ws; }

test("players at the table relay the game's status to the people waiting in the lobby", async () => {
  const l = await azulLobby(), { party, call, connect, say, state, hostWs, friendWs } = l;
  await say(hostWs, { type: "start" });
  const watcher = await call("join", { name: "Watcher" }), watchWs = connect(watcher.pid);
  const seen = hostWs.frames.length;
  await say(friendWs, { type: "status", chips: ["Round 3", "  Bag   41 ", "x".repeat(80), 4, "five"] });
  assert.deepEqual(watchWs.frames.at(-1), { type: "status", chips: ["Round 3", "Bag 41", "x".repeat(40), "4"] }, "trimmed, capped and sent to the spectator");
  assert.equal(hostWs.frames.length, seen, "the table itself isn't redrawn");
  await say(hostWs, { type: "status", chips: ["Round 4"] });
  assert.deepEqual(party.p.match.status, ["Round 3", "Bag 41", "x".repeat(40), "4"], "throttled: a second update right away is dropped");
  party.p.match.statusAt = 0;
  await say(watchWs, { type: "status", chips: ["Round 9"] });
  assert.notDeepEqual(party.p.match.status, ["Round 9"], "only players at the table report");
  await say(hostWs, { type: "status", chips: ["Round 4"] });
  await say(watchWs, { type: "playable", on: true });
  assert.deepEqual(state(watchWs).match.status, ["Round 4"], "last writer wins, and a new frame carries it");
  assert.equal(typeof state(watchWs).match.at, "number", "with the start time, for the elapsed minutes");
});

test("a waiting connected host publishes the lobby and game start removes it until everyone returns", async () => {
  const l = await azulLobby(), { party, call, say, drop, hostWs, sql } = l;
  const published = () => sql.filter(([q]) => /INSERT INTO lobby_directory/.test(q)).at(-1)?.[1];
  assert.deepEqual(published(), ["ABCD", "Hana", "azul", 2]);
  const writes = () => sql.filter(([q]) => q.includes("lobby_directory")).length;
  const before = writes();
  await say(hostWs, { type: "playable", on: true });
  assert.equal(writes(), before, "unrelated state never writes the directory");
  assert.equal((await call("join", { listed: true })).status, 401);
  await say(hostWs, { type: "start" });
  assert.match(sql.filter(([q]) => q.includes("lobby_directory")).at(-1)[0], /DELETE FROM lobby_directory/);
  const refused = await call("join", { user: ines, listed: true });
  assert.equal(refused.status, 409);
  assert.equal(party.p.members.length, 2);
  assert.equal((await call("join", { user: ines })).status, 200, "a code can still join the running lobby");
  await finish(l);
  assert.equal((await call("join", { user: ines, listed: true })).status, 409, "a finished game stays off the directory until the host returns");
  await say(hostWs, { type: "lobby" });
  assert.deepEqual(published(), ["ABCD", "Hana", "azul", 2]);
  assert.equal((await call("join", { user: ines, listed: true })).status, 200);
  await drop(hostWs);
  assert.match(sql.at(-1)[0], /DELETE FROM lobby_directory/);
});

test("a directory join cannot slip into a game while its roster is being committed", async () => {
  const { call, connect, say, party } = lobby({
    beforeBatch: () => new Promise(resolve => { release = resolve; entered(); }),
  });
  let release, entered;
  const started = new Promise(resolve => { entered = resolve; });
  const host = await call("create", { code: "ABCD", user: hana });
  const friend = await call("join", { user: gil });
  const hostWs = connect(host.pid);
  connect(friend.pid);
  await say(hostWs, { type: "pick", game: "azul" });
  const starting = say(hostWs, { type: "start" });
  await started;
  try {
    assert.equal(party.p.match, null, "the match record has not been assigned yet");
    assert.equal((await call("join", { user: ines, listed: true })).status, 409);
    assert.equal(party.p.members.length, 2);
  } finally {
    release();
    await starting;
  }
  assert.equal(party.p.match.roster.length, 2);
});

test("the open directory requires an account and resolves upgrade candidates through their lobbies", async () => {
  const waiting = { code: "ABCD", host: "Hana", game: "azul", players: 2 };
  const lookedUp = [], cleaned = [];
  const env = {
    DB: { prepare: (sql) => {
      if (sql.includes("FROM sessions")) return { bind: () => ({ first: async () => ({ id: "viewer", username: "Viewer", last_seen: Date.now() }) }) };
      if (sql.includes("WHERE host IS NULL")) return { all: async () => ({ results: [{ code: "OLDX" }, { code: "OLDY" }] }) };
      if (sql.startsWith("DELETE FROM lobby_directory")) return { bind: (code) => ({ run: async () => cleaned.push(code) }) };
      if (sql.startsWith("SELECT code, host, game, players")) return { all: async () => ({ results: [waiting] }) };
      throw Error("Unexpected query: " + sql);
    } },
    PARTIES: { idFromName: (code) => code, get: (code) => ({ fetch: async (url) => {
      lookedUp.push([code, url]); return new Response(null, { status: code === "OLDX" ? 404 : 200 });
    } }) },
  };
  const url = "https://hub.example/api/parties/open";
  assert.equal((await worker.fetch(new Request(url), env)).status, 401);
  const res = await worker.fetch(new Request(url, { headers: { Cookie: "sid=valid" } }), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await res.json(), { lobbies: [waiting] });
  assert.deepEqual(lookedUp, [["OLDX", "https://party/directory"], ["OLDY", "https://party/directory"]]);
  assert.deepEqual(cleaned, ["OLDX"]);

  const join = (headers) => worker.fetch(new Request("https://hub.example/api/party/ABCD/join", {
    method: "POST", headers, body: JSON.stringify({ listed: true }),
  }), env);
  assert.equal((await join({})).status, 401);
  assert.equal((await join({ Cookie: "sid=valid" })).status, 200);
  assert.deepEqual(lookedUp.at(-1), ["ABCD", "https://party/join"]);
});

test("an unconnected lobby expires without a socket-close event", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000 });
  const l = lobby();
  assert.equal((await l.call("create", { code: "ABCD", user: hana })).status, 200);
  assert.equal(l.alarms.at(-1), 31_000);
  t.mock.timers.setTime(30_999);
  await l.party.alarm();
  assert.ok(l.party.p);
  t.mock.timers.setTime(31_000);
  await l.party.alarm();
  assert.equal((await l.call("join", { user: gil })).status, 404);
});

test("closed table reports leave connected players in the lobby and ignore a previous match", async () => {
  const l = await azulLobby();
  await l.say(l.hostWs, { type: "start" });
  const match = l.party.p.match.id;
  await l.call("table", { table: "closed", match: "old-match" });
  assert.equal(l.party.p.match.id, match);
  await l.call("table", { table: "closed", match });
  assert.equal(l.state(l.hostWs).match, null);
  assert.equal(l.state(l.friendWs).members.filter((member) => member.online).length, 2);
  assert.ok(l.sql.some(([q, args]) => q.includes("UPDATE matches SET status") && args.includes(match)));
  assert.equal((await l.call("resume", { token: l.host.token })).pid, l.host.pid);
  assert.equal((await l.call("resume", { token: "missing" })).status, 403);
});

import { test } from "node:test";
import assert from "node:assert/strict";

globalThis.WebSocketRequestResponsePair ??= class {};
const { Party } = await import("../src/party.js");

function lobby() {
  const store = new Map(), sql = [], sockets = [];
  const ctx = {
    storage: { get: async (k) => store.get(k), put: async (k, v) => store.set(k, structuredClone(v)), setAlarm: async () => {}, deleteAll: async () => store.clear() },
    blockConcurrencyWhile: (fn) => fn(),
    setWebSocketAutoResponse() {},
    getWebSockets: () => sockets,
  };
  const DB = { prepare: (q) => ({ bind: (...v) => ({ run: async () => sql.push([q, v]), first: async () => null, all: async () => ({ results: [] }) }) }) };
  const party = new Party(ctx, { DB });
  const call = async (action, body) => (await party.fetch(new Request(`https://party/${action}`, { method: "POST", body: JSON.stringify(body) }))).json();
  // A connected member: their socket receives every broadcast.
  const connect = (pid) => { const ws = { readyState: 1, frames: [], deserializeAttachment: () => ({ pid }), send(m) { this.frames.push(JSON.parse(m)); }, close() {} }; sockets.push(ws); return ws; };
  const say = (ws, msg) => party.webSocketMessage(ws, JSON.stringify(msg));
  const state = (ws) => ws.frames.filter((f) => f.type === "state").at(-1)?.state;
  return { party, call, connect, say, state, sql };
}
const hana = { id: "u-hana", name: "Hana" }, gil = { id: "u-gil", name: "Gil" };

test("a guest who signs in becomes their account in the lobby, keeping their place", async () => {
  const { call, connect, state } = lobby();
  const host = await call("create", { code: "ABCD", user: hana });
  const guest = await call("join", { name: "Guest Gil" });
  const watch = connect(host.pid);
  connect(guest.pid);
  const again = await call("join", { token: guest.token, user: gil });
  assert.equal(again.pid, guest.pid, "same seat in the lobby");
  await new Promise((r) => setTimeout(r, 0));
  const me = state(watch).members.find((m) => m.pid === guest.pid);
  assert.equal(me.account, true, "no longer a guest");
  assert.equal(me.name, "Gil", "shows their account name");
});

test("an older entry for the same account gives way to the one that just signed in", async () => {
  const { call } = lobby();
  await call("create", { code: "ABCD", user: hana });
  const old = await call("join", { user: gil });
  const guest = await call("join", { name: "Guest" });
  await call("join", { token: guest.token, user: gil });
  const rejoinOld = await call("join", { token: old.token });
  assert.notEqual(rejoinOld.pid, old.pid, "the older entry is gone");
});

test("signing in mid-game credits the guest's seat in that game to the account", async () => {
  const { party, call, sql } = lobby();
  const host = await call("create", { code: "ABCD", user: hana });
  const guest = await call("join", { name: "Guest Gil" });
  party.p.match = { id: "m1", game: "wavelength", roster: [host.pid, guest.pid], tickets: {}, over: false, vote: null };
  await call("join", { token: guest.token, user: gil });
  assert.ok(sql.some(([q, v]) => /UPDATE match_players/.test(q) && v[0] === gil.id && v[2] === "m1" && v[3] === guest.pid));
});

test("suggestions change only when the button sends them, and everyone sees them", async () => {
  const { call, connect, say, state } = lobby();
  const host = await call("create", { code: "ABCD", user: hana });
  const friend = await call("join", { user: gil });
  const hostWs = connect(host.pid), friendWs = connect(friend.pid);
  await say(friendWs, { type: "recommend", game: "azul" });
  assert.equal(state(hostWs).members.find((m) => m.pid === friend.pid).rec, "azul", "the host's lobby shows it");
  await say(friendWs, { type: "recommend", game: null });
  assert.equal(state(hostWs).members.find((m) => m.pid === friend.pid).rec, null, "taken back");
  await say(friendWs, { type: "recommend", game: "azul" });
  await say(hostWs, { type: "pick", game: "azul" });
  assert.equal(state(hostWs).members.find((m) => m.pid === friend.pid).rec, "azul", "picking the game keeps the suggestion");
  await say(friendWs, { type: "recommend", game: "spot-it" });
  assert.equal(state(hostWs).members.find((m) => m.pid === friend.pid).rec, "spot-it", "a new suggestion replaces it");
  const guest = await call("join", { name: "Guest" });
  const guestWs = connect(guest.pid);
  await say(guestWs, { type: "recommend", game: "azul" });
  assert.match(guestWs.frames.at(-1).message, /Sign in/, "guests can't suggest");
});

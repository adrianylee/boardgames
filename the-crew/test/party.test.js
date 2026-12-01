import test from "node:test";
import assert from "node:assert/strict";
import { Room } from "../src/worker.js";
import { verify } from "../../shared/party/server.js";
import { playAttempt } from "./bot.js";

const SECRET = "test-key";
function room(online) {
  const r = Object.create(Room.prototype), reports = [];
  r.ctx = { getWebSockets: () => online.map((id) => ({ readyState: 1, deserializeAttachment: () => ({ id }), send() {} })), storage: { put: async () => {}, setAlarm: async () => {} } };
  r.env = { PARTY_SECRET: SECRET, PLATFORM: { fetch: async (_, init) => { reports.push(JSON.parse(init.body).token); return new Response("{}"); } } };
  r.record = null;
  r.rate = new Map();
  return { r, reports };
}
const ticket = (you) => ({ m: "match-1", g: "the-crew", c: "ABCD", a: true, you, r: [{ n: "Ana", p: "u1" }, { n: "ana", p: "u2" }, { n: "Bo", p: "u3" }] });
const post = (r, action, body) => r.fetch(new Request(`https://x/api/ABCD/${action}`, { method: "POST", body: JSON.stringify(body) }));
const say = (r, id, a) => r.webSocketMessage({ deserializeAttachment: () => ({ id }), send() {} }, JSON.stringify(a));

test("party seat builds the crew from the roster, refuses outsiders and lobby saving, and starts once all are aboard", async () => {
  const online = [];
  const { r } = room(online);
  const seat = await (await post(r, "party", ticket("u2"))).json();
  assert.equal(seat.code, "ABCD");
  assert.equal(seat.id, "u2");
  assert.deepEqual(r.s.players.map((p) => p.name), ["Ana", "ana 2", "Bo"], "a repeated roster name still gets a seat");
  assert.equal(r.s.host, "u1");
  assert.equal(r.s.phase, "lobby");
  assert.equal((await post(r, "join", { name: "Zed" })).status, 403);
  assert.equal((await post(r, "party", { ...ticket("u1"), m: "match-2" })).status, 409);
  assert.equal((await post(r, "party", ticket("u9"))).status, 403);
  online.push("u1", "u2", "u3");
  await say(r, "u1", { type: "save", name: "Mine", pin: "1234" });
  assert.equal(r.s.lobby.persistent, false);
  await r.persist();
  assert.equal(r.s.phase, "game", "the lobby's Start is the only Start");
  assert.notEqual(r.s.game.stage, "briefing", "the first mission begins by itself, no second Begin");
});

test("a resolved attempt sends one signed coop report through PLATFORM, and Retry re-arms it", async () => {
  const { r, reports } = room(["u1", "u2", "u3"]);
  await post(r, "party", ticket("u1"));
  const outcome = playAttempt(r.s).outcome;
  await r.persist();
  assert.equal(reports.length, 1);
  const payload = await verify(SECRET, reports[0]);
  assert.equal(payload.match, "match-1");
  assert.equal(payload.game, "the-crew");
  assert.equal(payload.seq, 0);
  assert.deepEqual(payload.result.players, ["u1", "u2", "u3"]);
  assert.equal(payload.result.success, outcome === "success");
  await r.persist();
  assert.equal(reports.length, 1, "no duplicate report");
  await say(r, "u1", outcome === "success" ? { type: "next" } : { type: "retry" });
  assert.equal(r.record.party.seq, 1);
  playAttempt(r.s);
  await r.persist();
  assert.equal(reports.length, 2);
  assert.equal((await verify(SECRET, reports[1])).seq, 1);
});

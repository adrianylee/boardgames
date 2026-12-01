import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, configure, partyAct, result, view, MAX_PLAYERS } from "../src/engine.js";
import { Room } from "../src/worker.js";
import { seatRoom, seatLate, autoStart, trackResult } from "../../shared/party/server.js";

const person = (i) => ({ p: `u${i}`, n: `Diver ${i + 1}`, c: {} });
const ticket = (r, you, o = {}) => ({ m: "m1", g: "the-crew", c: "ABCD", r, b: 0, o, a: false, you });
const table = (r, o) => ({ state: seatRoom(ticket(r, "u0", o), { createRoom, join, configure }), party: { m: "m1", g: "the-crew", auto: false, seq: 0, outbox: [] } });

test("the hub's mission order, first mission and clock reach a table that waits for the host's own Start", () => {
  const record = table([person(0), person(1), person(2)], { mode: "random", start: "14", realtime: false });
  autoStart(record, ["u0", "u1", "u2"], partyAct);
  const s = record.state;
  assert.deepEqual(s.opts, { mode: "random", start: 14, realtime: false });
  assert.equal(s.phase, "lobby", "a setup table does not auto-start");
  assert.deepEqual(view(s, "u1").opts, s.opts, "a guest sees every setting");
  assert.throws(() => act(s, "u1", { type: "opts", realtime: true }), /Only the host/);
  partyAct(s, "u0", { type: "start" });
  assert.equal(s.game.n, 14, "the chosen first mission");
  assert.equal(s.game.rt, false, "Emergency Drill plays relaxed when the host turned the clock off");
});

test("defaults keep the clock on and the first mission automatic; options leave campaign progress untouched", () => {
  const s = table([person(0), person(1), person(2)], {}).state;
  assert.deepEqual(s.opts, { mode: "sequence", start: null, realtime: true });
  const t = table([person(0), person(1), person(2)], { mode: "random", start: "5" }).state;
  assert.deepEqual(t.progress.missions, {});
  assert.equal(t.progress.totalAttempts, 0);
});

test("configure works at a table below the three divers a dive needs, and Start still insists on them", () => {
  const s = table([person(0)], { mode: "random", start: "14" }).state;
  assert.equal(s.opts.start, 14);
  assert.throws(() => act(s, "u0", { type: "start" }), /Three to five/);
});

test("latecomers fill the crew during setup, a full table refuses, and the table reports each change once", () => {
  const r = [person(0), person(1), person(2)];
  const record = table(r);
  trackResult(record, result, { join });
  for (let i = 3; i < MAX_PLAYERS; i++) { r.push(person(i)); assert.equal(seatLate(record, ticket(r, `u${i}`), { join }), null); }
  trackResult(record, result, { join });
  r.push(person(MAX_PLAYERS));
  assert.match(seatLate(record, ticket(r, `u${MAX_PLAYERS}`), { join }), /full/);
  assert.deepEqual(record.party.outbox.map((x) => x.table), ["open", "full"]);
});

test("after the host's Start a late ticket is refused and the table reports that it began", () => {
  const r = [person(0), person(1), person(2)];
  const record = table(r);
  trackResult(record, result, { join });
  partyAct(record.state, "u0", { type: "start" });
  r.push(person(3));
  assert.match(seatLate(record, ticket(r, "u3"), { join }), /already started/);
  trackResult(record, result, { join });
  trackResult(record, result, { join });
  assert.deepEqual(record.party.outbox.map((x) => x.table), ["open", "begun"]);
});

test("through the worker, a latecomer is seated while the table is in setup and refused with 403 after Start", async () => {
  const r = Object.create(Room.prototype);
  r.ctx = { getWebSockets: () => [], storage: { put: async () => {}, setAlarm: async () => {} } };
  r.env = {};
  r.record = null;
  r.rate = new Map();
  const post = (t) => r.fetch(new Request("https://x/api/ABCD/party", { method: "POST", body: JSON.stringify(t) }));
  const roster = [person(0), person(1), person(2)];
  assert.equal((await post(ticket(roster, "u1"))).status, 200);
  roster.push(person(3));
  assert.equal((await post(ticket(roster, "u3"))).status, 200);
  assert.equal(r.s.players.length, 4);
  partyAct(r.s, "u0", { type: "start" });
  roster.push(person(4));
  assert.equal((await post(ticket(roster, "u4"))).status, 403);
  assert.equal(r.s.players.length, 4);
});

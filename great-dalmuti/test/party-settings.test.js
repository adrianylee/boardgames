import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, DEFAULT_OPTS } from "../src/engine.js";
import { seatRoom, seatLate, autoStart, trackResult } from "../../shared/party/server.js";
import { configure } from "../src/party-settings.js";

const ids = ["u1", "u2", "u3", "u4", "u5", "u6"];
const roster = ids.map((p, i) => ({ p, n: `P${i}`, c: {} }));
const seat = (o, r = roster) => seatRoom({ m: "m", g: "great-dalmuti", c: "ABCD", r, b: 0, o, a: false }, { createRoom, join, configure });

test("hub options reach the setup screen, and the host starts the game", () => {
  const lobby = seat({ stripped: false, firstRevolution: true, scoring: true, hands: 10, exchange: true });
  assert.deepEqual(lobby.opts, { stripped: false, firstRevolution: true, scoring: true, hands: 10, exchange: true });
  const record = { state: lobby, party: { auto: false } };
  autoStart(record, ids, act);
  assert.equal(record.state.phase, "lobby", "the table waits on its setup screen");
  act(record.state, "u1", { type: "start" });
  assert.notEqual(record.state.phase, "lobby");
  assert.equal(record.state.players.length, 6);
  assert.equal(record.state.opts.hands, 10);
});

test("without scoring there is no hand limit, and defaults match the table's own", () => {
  assert.equal(seat({ scoring: false }).opts.scoring, false);
  assert.deepEqual(seat({}).opts, DEFAULT_OPTS);
});

const small = roster.slice(0, 2);
const table = (r = small) => ({ state: seat({ hands: 5 }, r), party: { m: "m", g: "great-dalmuti", auto: false, seq: 0, outbox: [] } });
const late = (n) => ({ you: ids[n - 1], r: roster.slice(0, n) });
const track = (record) => trackResult(record, () => null, { join });

test("a small table is configured without error, then latecomers fill it with the settings kept", () => {
  const record = table();
  for (const n of [3, 4]) assert.equal(seatLate(record, late(n), { join }), null);
  assert.deepEqual(record.state.players.map((p) => p.id), ids.slice(0, 4));
  assert.equal(record.state.opts.hands, 5);
});

test("latecomers are refused after Start and by a full table", () => {
  const record = table(roster.concat([{ p: "u7", n: "P6", c: {} }, { p: "u8", n: "P7", c: {} }]).slice(0, 8));
  assert.match(seatLate(record, { you: "u9", r: [...record.state.players.map((p) => ({ p: p.id, n: p.name })), { p: "u9", n: "Nine" }] }, { join }), /full/);
  const open = table(roster);
  act(open.state, "u1", { type: "start" });
  assert.match(seatLate(open, late(6), { join }), /already started/);
});

test("the table tells the hub when it is open, full and begun", () => {
  const record = table(roster.concat([{ p: "u7", n: "P6", c: {} }]));
  track(record);
  seatLate(record, { you: "u8", r: [...record.state.players.map((p) => ({ p: p.id, n: p.name })), { p: "u8", n: "Eight" }] }, { join });
  track(record);
  act(record.state, "u1", { type: "start" });
  track(record);
  track(record);
  assert.deepEqual(record.party.outbox.map((o) => o.table), ["open", "full", "begun"]);
});

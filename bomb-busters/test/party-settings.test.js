import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, configure } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const ids = ["h", "g", "k"];
const ticket = (o) => ({ m: "m1", g: "bomb-busters", c: "ABCD", r: ids.map((p) => ({ p, n: p.toUpperCase(), c: {} })), b: 0, o, a: true });
const seat = (o) => seatRoom(ticket(o), { createRoom, join, configure });

test("the hub's mission, equipment and ability pool reach the table, which then starts by itself", () => {
  const o = { mission: 5, equip: "starter", randomChar: true, pool_double: false, pool_triple: false, pool_walkie: true, pool_radar: true, pool_xray: false };
  const record = { state: seat(o), party: { auto: true } };
  assert.equal(record.state.mission, 5);
  assert.deepEqual(record.state.opts, { randomChar: true, charPool: ["walkie", "radar"], equip: "starter" });
  autoStart(record, ids, act);
  assert.notEqual(record.state.phase, "lobby", "no second setup page: the mission started");
  assert.equal(record.state.mission, 5);
  for (const p of record.state.players) assert.ok(["walkie", "radar"].includes(p.char), "each expert drew from the pool");
});

test("defaults match the table's own", () => {
  const s = seat({ mission: 1, equip: "all", randomChar: false, pool_double: true, pool_triple: true, pool_walkie: true, pool_radar: true, pool_xray: true });
  assert.equal(s.mission, 1);
  assert.equal(s.opts.randomChar, false);
  assert.equal(s.opts.equip, "all");
});

import test from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, configure, partyAct } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const roster = ["h", "g", "k"].map((p) => ({ p, n: p.toUpperCase(), c: {} }));
const ticket = (o) => ({ m: "m1", g: "the-crew", c: "ABCD", r: roster, b: 0, o, a: true });
const started = (o) => {
  const record = { state: seatRoom(ticket(o), { createRoom, join, configure }), party: { auto: true } };
  autoStart(record, ["h", "g", "k"], partyAct);
  return record.state;
};

test("the hub's mission order, first mission and clock reach the table, which dives by itself", () => {
  const s = started({ mode: "random", start: "14", realtime: false });
  assert.deepEqual(s.opts, { mode: "random", start: 14, realtime: false });
  assert.equal(s.phase, "game");
  assert.equal(s.game.n, 14, "the chosen first mission");
  assert.notEqual(s.game.stage, "briefing", "no second Begin: the attempt is under way");
  assert.equal(s.game.rt, false, "Emergency Drill plays relaxed when the hub turns the clock off");
});

test("real time is on by default, and automatic start picks the first mission in order", () => {
  const s = started({});
  assert.deepEqual(s.opts, { mode: "sequence", start: null, realtime: true });
  assert.equal(s.game.n, 1);
  assert.notEqual(s.game.stage, "briefing");
  assert.equal(started({ start: "15" }).game.rt, true, "Jellyfish Swarm runs on the clock");
});

test("party options leave the campaign progress untouched", () => {
  const s = started({ mode: "random", start: "5" });
  assert.deepEqual(s.progress.missions, {}, "no mission is marked cleared or skipped by choosing options");
  assert.equal(s.progress.totalAttempts, 0);
  assert.equal(s.progress.sessions, 0);
});

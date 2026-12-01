import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, configure, PALETTE } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const names = ["Host", "Ann", "Bo", "Cy"];
const ticket = (o, picks) => ({ m: "m1", g: "wavelength", c: "ABCD", r: names.map((n, i) => ({ p: "p" + i, n, c: picks[i] ?? {} })), b: 0, o, a: true });
const seat = (o, picks = []) => seatRoom(ticket(o, picks), { createRoom, join, configure });
const online = names.map((_, i) => "p" + i);

test("the hub's mode, dial option, colours and teams reach the table, which then starts by itself", () => {
  const picks = [{ color: PALETTE[5], team: 1 }, { color: PALETTE[2], team: 0 }, { color: PALETTE[9], team: 1 }, { color: PALETTE[0], team: 0 }];
  const record = { state: seat({ mode: "versus", lessExtreme: true }, picks), party: { auto: true } };
  autoStart(record, online, act);
  const s = record.state;
  assert.notEqual(s.phase, "lobby", "no second setup page: the game started");
  assert.equal(s.mode, "versus");
  assert.equal(s.lessExtreme, true);
  assert.deepEqual(s.players.map((p) => p.color), picks.map((p) => p.color));
  assert.deepEqual(s.players.map((p) => p.team), [1, 0, 1, 0]);
});

test("co-op mode is applied, and untouched teams keep the alternating default", () => {
  const defaults = names.map(() => ({ color: undefined, team: 0 }));
  const record = { state: seat({ mode: "coop" }, defaults), party: { auto: true } };
  assert.equal(record.state.mode, "coop");
  assert.equal(record.state.lessExtreme, false);
  assert.deepEqual(record.state.players.map((p) => p.team), [0, 1, 0, 1]);
  autoStart(record, online, act);
  assert.notEqual(record.state.phase, "lobby");
  const versus = { state: seat({ mode: "versus" }, defaults), party: { auto: true } };
  autoStart(versus, online, act);
  assert.notEqual(versus.state.phase, "lobby", "all-default teams balance two against two");
});

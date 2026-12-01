import { test } from "node:test";
import assert from "node:assert/strict";
import { partyLobby, LOBBY, COLORS, SETUP, setupView } from "../src/worker.js";
import { seatLate, trackResult } from "../../shared/party/server.js";

const names = ["Host", "Guest", "Third", "Fourth", "Fifth", "Sixth"];
const ticket = (n, o, colors = []) => ({ m: "m1", g: "catan", c: "ABCD", o, a: true, r: names.slice(0, n).map((name, i) => ({ p: "p" + i, n: name, c: colors[i] ? { color: colors[i] } : {} })) });
const start = (t) => {
  const r = { lobby: partyLobby(t), state: null };
  LOBBY.start(r, r.lobby.host);
  return r.state;
};

test("the hub's modes, target and colours reach the started table", () => {
  const s = start(ticket(3, { seafarers: true, ck: true, target: 12 }, [COLORS[4], COLORS[1], COLORS[5]]));
  assert.equal(s.opts.seafarers, true);
  assert.equal(s.opts.ck, true);
  assert.equal(s.opts.target, 12);
  assert.deepEqual(s.players.map((p) => p.color), [COLORS[4], COLORS[1], COLORS[5]], "a chosen colour wins over seating order");
});

test("target 0 is the mode's standard and defaults stay as before", () => {
  const s = start(ticket(2, { seafarers: false, ck: true, fixedBoard: false, target: 0 }));
  assert.equal(s.opts.target, 13);
  assert.equal(s.opts.players56, false);
  assert.deepEqual(s.players.map((p) => p.color), [COLORS[0], COLORS[1]]);
});

test("the beginner board applies only to a base 2-4 player game", () => {
  assert.equal(start(ticket(3, { fixedBoard: true })).opts.fixedBoard, true);
  assert.equal(start(ticket(3, { fixedBoard: true, seafarers: true })).opts.fixedBoard, false);
});

test("five or six players seat the 5-6 board by themselves", () => {
  const s = start(ticket(5, {}));
  assert.equal(s.opts.players56, true);
  assert.equal(s.players.length, 5);
});

test("a duplicate or unknown colour falls back to a free one", () => {
  const s = start(ticket(3, {}, [COLORS[2], COLORS[2], "#000000"]));
  assert.equal(new Set(s.players.map((p) => p.color)).size, 3);
  assert.equal(s.players[0].color, COLORS[2]);
});

const late = (n) => ({ ...ticket(n, {}), you: "p" + (n - 1) });
const table = (n) => ({ lobby: partyLobby(ticket(n, {})), state: null, party: { m: "m1", g: "catan", auto: false, seq: 0, outbox: [] } });
const track = (r) => trackResult(setupView(r), () => null, SETUP);
const tables = (r) => r.party.outbox.map((o) => o.table);

test("a latecomer is seated while the table is in setup, and a full table refuses", () => {
  const r = table(2);
  assert.equal(seatLate(setupView(r), late(3), SETUP), null);
  assert.deepEqual(r.lobby.players.map((p) => p.id), ["p0", "p1", "p2"]);
  for (const n of [4, 5, 6]) assert.equal(seatLate(setupView(r), late(n), SETUP), null);
  assert.match(seatLate(setupView(r), { ...late(6), you: "p6", r: [...late(6).r, { p: "p6", n: "Late", c: {} }] }, SETUP), /full/);
  assert.equal(r.lobby.players.length, 6);
});

test("the table reports open, full and begun, and refuses latecomers after Start", () => {
  const r = table(5);
  track(r);
  seatLate(setupView(r), late(6), SETUP);
  track(r);
  assert.deepEqual(tables(r), ["open", "full"]);
  LOBBY.start(r, r.lobby.host);
  track(r);
  track(r);
  assert.deepEqual(tables(r), ["open", "full", "begun"]);
  assert.match(seatLate(setupView(r), late(6), SETUP), /already started/);
});

test("a table that starts itself refuses latecomers", () => {
  const r = table(2);
  r.party.auto = true;
  assert.match(seatLate(setupView(r), late(3), SETUP), /already started/);
});

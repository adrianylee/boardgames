import { test } from "node:test";
import assert from "node:assert/strict";
import { partyLobby, LOBBY, COLORS } from "../src/worker.js";

const names = ["Host", "Guest", "Third", "Fourth", "Fifth"];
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

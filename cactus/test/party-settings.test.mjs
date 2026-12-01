import test from "node:test";
import assert from "node:assert/strict";
import { seatTable, claimSeat, settle } from "../src/party.js";
import { act } from "../src/rules.js";

const ticket = (n, o) => ({ m: "m1", g: "cactus", c: "ABCD", a: true, o, r: ["Ann", "Ben", "Cat", "Dee"].slice(0, n).map((name, i) => ({ p: "u" + i, n: name })) });
const online = (t) => new Set(t.r.map((p) => p.p));

test("the hub's peek count reaches the first deal, which starts by itself", () => {
  const t = ticket(3, { peek: 4 });
  const { s, party } = seatTable(t);
  assert.equal(s.peekCount, 4);
  assert.equal(s.status, "lobby");
  settle(s, party, online(t));
  assert.equal(s.status, "peek", "no second setup page: the round was dealt");
  assert.equal(s.peekCount, 4);
  assert.equal(s.players.length, 3);
});

test("zero peeks and the default both carry through", () => {
  const none = ticket(2, { peek: 0 });
  const a = seatTable(none);
  settle(a.s, a.party, online(none));
  assert.equal(a.s.peekCount, 0);
  const plain = ticket(2, {});
  const b = seatTable(plain);
  settle(b.s, b.party, online(plain));
  assert.equal(b.s.peekCount, 2);
  assert.equal(b.s.status, "peek");
});

test("the table waits for everyone on the roster", () => {
  const t = ticket(3, { peek: 1 });
  const { s, party } = seatTable(t);
  settle(s, party, new Set(["u0", "u1"]));
  assert.equal(s.status, "lobby");
  assert.ok(claimSeat(s, party, { ...t, you: "u2" }).pid);
});

const setup = (n, o = {}) => seatTable({ ...ticket(n, o), a: false });
const tableReports = (party) => party.outbox.filter((x) => x.table);

test("a latecomer is seated while the table is in setup, which does not deal for them", () => {
  const { s, party } = setup(1);
  const t = ticket(3, { peek: 2 });
  const seat = claimSeat(s, party, { ...t, a: false, you: "u2" });
  assert.ok(seat.pid);
  assert.deepEqual(s.players.map((p) => p.id), ["u0", "u2"]);
  settle(s, party, online(t));
  assert.equal(s.status, "lobby", "a setup table waits for its own Start");
  assert.equal(tableReports(party).at(-1).table, "open");
});

test("after the host's own Start a late ticket is refused and the hub hears it once", () => {
  const t = { ...ticket(3, { peek: 1 }), a: false };
  const { s, party } = seatTable(t);
  act(s, "u0", { type: "start" }, online(t));
  assert.equal(s.status, "peek");
  settle(s, party, online(t));
  settle(s, party, online(t));
  assert.equal(tableReports(party).filter((x) => x.table === "begun").length, 1);
  const late = claimSeat(s, party, { ...ticket(4, { peek: 1 }), a: false, you: "u3" });
  assert.equal(late.status, 403);
  assert.equal(s.players.length, 3);
});

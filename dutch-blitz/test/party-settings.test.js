import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, result, MAX_PLAYERS } from "../src/engine.js";
import { seatRoom, seatLate, autoStart, trackResult } from "../../shared/party/server.js";

const person = (i) => ({ p: `p${i}`, n: `Player ${i + 1}`, c: {} });
const ticket = (r, you, o = { target: 150 }) => ({ m: "m1", g: "dutch-blitz", c: "ABCD", r, b: 0, o, a: false, you });
const configure = (s, opts) => act(s, s.host, { type: "opts", target: opts.target });
const table = (r, o) => ({ state: seatRoom(ticket(r, "p0", o), { createRoom, join, configure }), party: { m: "m1", g: "dutch-blitz", auto: false, seq: 0, outbox: [] } });

test("the hub's target score reaches the table, which waits on its own setup screen for the host's Start", () => {
  const record = table([person(0), person(1)]);
  assert.equal(record.state.options.target, 150);
  autoStart(record, ["p0", "p1"], act);
  assert.equal(record.state.phase, "lobby", "a setup table does not auto-start");
});

test("a latecomer is seated during setup, a full table refuses, and the table reports each change once", () => {
  const r = [person(0), person(1)];
  const record = table(r);
  trackResult(record, result, { join });
  for (let i = 2; i < MAX_PLAYERS; i++) {
    r.push(person(i));
    assert.equal(seatLate(record, ticket(r, `p${i}`), { join }), null);
  }
  trackResult(record, result, { join });
  r.push(person(MAX_PLAYERS));
  assert.match(seatLate(record, ticket(r, `p${MAX_PLAYERS}`), { join }), /full/);
  assert.deepEqual(record.party.outbox.map((x) => x.table), ["open", "full"]);
  assert.equal(record.state.options.target, 150, "latecomers do not reset the host's choice");
});

test("after the host's Start a late ticket is refused and the table reports that it began", () => {
  const r = [person(0), person(1)];
  const record = table(r);
  trackResult(record, result, { join });
  act(record.state, "p0", { type: "start" });
  r.push(person(2));
  assert.match(seatLate(record, ticket(r, "p2"), { join }), /already started/);
  trackResult(record, result, { join });
  trackResult(record, result, { join });
  assert.deepEqual(record.party.outbox.map((x) => x.table), ["open", "begun"]);
});

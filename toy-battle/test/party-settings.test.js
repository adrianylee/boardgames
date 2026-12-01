import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, result } from "../src/engine.js";
import { seatRoom, seatLate, autoStart, trackResult } from "../../shared/party/server.js";
import { configure } from "../src/party-settings.js";

const person = (i) => ({ p: `u${i}`, n: `General ${i + 1}`, c: {} });
const ticket = (r, you, o = { map: "graveyard", baseEffects: false }) => ({ m: "m", g: "toy-battle", c: "ABCD", r, b: 0, o, a: false, you });
const table = (r, o) => ({ state: seatRoom(ticket(r, "u0", o), { createRoom, join, configure }), party: { m: "m", g: "toy-battle", auto: false, seq: 0, outbox: [] } });

test("hub map and base-effects choices reach the table, which waits for the host's own Start", () => {
  const record = table([person(0)]);
  autoStart(record, ["u0"], act);
  assert.equal(record.state.phase, "lobby", "a setup table does not auto-start");
  assert.deepEqual([record.state.terrain, record.state.baseEffects, record.state.randomTerrain], ["graveyard", false, false]);
  assert.equal(table([person(0)], { map: "random" }).state.randomTerrain, true);
  const d = seatRoom(ticket([person(0)], "u0", {}), { createRoom, join, configure });
  assert.deepEqual([d.terrain, d.randomTerrain, d.baseEffects], ["meadow", false, true]);
});

test("a latecomer takes the second seat during setup, then the table is full and says so", () => {
  const r = [person(0)];
  const record = table(r);
  trackResult(record, result, { join });
  r.push(person(1));
  assert.equal(seatLate(record, ticket(r, "u1"), { join }), null);
  r.push(person(2));
  assert.match(seatLate(record, ticket(r, "u2"), { join }), /two generals/);
  trackResult(record, result, { join });
  assert.deepEqual(record.party.outbox.map((x) => x.table), ["open", "full"]);
  assert.equal(record.state.terrain, "graveyard", "the host's map survives the latecomer");
});

test("after the host's Start a late ticket is refused and the table reports that it began", () => {
  const r = [person(0), person(1)];
  const record = table(r);
  trackResult(record, result, { join });
  act(record.state, "u0", { type: "start" });
  assert.equal(record.state.phase, "play");
  r.push(person(2));
  assert.match(seatLate(record, ticket(r, "u2"), { join }), /already started/);
  trackResult(record, result, { join });
  trackResult(record, result, { join });
  assert.deepEqual(record.party.outbox.map((x) => x.table), ["full", "begun"]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const roster = ["h", "g", "k"].map((p, i) => ({ p, n: ["Host", "Guest", "Kai"][i], c: {} }));
const ticket = (o) => ({ m: "m1", g: "faraway", c: "ABCD", r: roster, b: 0, o, a: true });
const seat = (o) => seatRoom(ticket(o), { createRoom, join, configure: (s, opts) => act(s, s.host, { type: "opts", opts }) });

test("the hub's expansions and draft choice reach the table, which then starts by itself", () => {
  const record = { state: seat({ below: true, stars: true, veil: true, advanced: true }), party: { auto: true } };
  autoStart(record, ["h", "g", "k"], act);
  const s = record.state;
  assert.deepEqual(s.opts, { below: true, stars: true, veil: true, advanced: true });
  assert.equal(s.phase, "keep", "advanced draft opens with the keep step: no setup page");
  assert.ok(s.players.every((p) => p.hand.length === 5), "advanced draft deals 5 Regions");
  assert.ok(s.deck.some((id) => id[0] === "r") && s.vdeck.length + s.spirits.length > 0, "Veil Spirits are in play");
  assert.ok(Object.values(s.opts).every(Boolean));
});

test("without choices the base game's defaults apply", () => {
  const record = { state: seat({ below: false, stars: false, veil: false, advanced: false }), party: { auto: true } };
  autoStart(record, ["h", "g", "k"], act);
  assert.deepEqual(record.state.opts, { below: false, stars: false, veil: false, advanced: false });
  assert.equal(record.state.phase, "choose");
  assert.ok(record.state.players.every((p) => p.hand.length === 3));
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, configure, COLORS } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";

const ticket = (c) => ({ m: "m1", g: "the-mind", c: "ABCD", r: c.map((x, i) => ({ p: `p${i}`, n: `P${i}`, c: x })), b: 0, o: {}, a: true });
const seat = (c) => seatRoom(ticket(c), { createRoom, join, configure });

test("each player's hub colour reaches their seat, even one another seat was given by default, and the table starts by itself", () => {
  const record = { state: seat([{ color: COLORS[1] }, { color: COLORS[0] }, {}]), party: { auto: true } };
  assert.deepEqual(record.state.players.map((p) => p.color).slice(0, 2), [COLORS[1], COLORS[0]]);
  assert.equal(new Set(record.state.players.map((p) => p.color)).size, 3, "the unpicked seat gets a colour nobody holds");
  autoStart(record, ["p0", "p1", "p2"], act);
  assert.equal(record.state.phase, "focus", "no second setup page: the game started");
  assert.deepEqual(record.state.players.map((p) => p.color).slice(0, 2), [COLORS[1], COLORS[0]]);
});

test("a colour outside the palette or taken twice is refused", () => {
  assert.throws(() => seat([{ color: "#000000" }, {}]), /palette/);
  assert.throws(() => seat([{ color: COLORS[3] }, { color: COLORS[3] }]), /taken/);
});

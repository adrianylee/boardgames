import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoom, join, act, DEFAULT_OPTS } from "../src/engine.js";
import { seatRoom, autoStart } from "../../shared/party/server.js";
import { configure } from "../src/party-settings.js";

const ids = ["u1", "u2", "u3", "u4", "u5", "u6"];
const roster = ids.map((p, i) => ({ p, n: `P${i}`, c: {} }));
const seat = (o) => seatRoom({ m: "m", g: "great-dalmuti", c: "ABCD", r: roster, b: 0, o, a: true }, { createRoom, join, configure });

test("hub options reach the table, which starts by itself", () => {
  const lobby = seat({ stripped: false, firstRevolution: true, scoring: true, hands: 10, exchange: true });
  assert.deepEqual(lobby.opts, { stripped: false, firstRevolution: true, scoring: true, hands: 10, exchange: true });
  const record = { state: lobby, party: { auto: true } };
  autoStart(record, ids, act);
  assert.notEqual(record.state.phase, "lobby", "no second setup page: the game started");
  assert.equal(record.state.players.length, 6);
  assert.equal(record.state.opts.hands, 10);
});

test("without scoring there is no hand limit, and defaults match the table's own", () => {
  assert.equal(seat({ scoring: false }).opts.scoring, false);
  assert.deepEqual(seat({}).opts, DEFAULT_OPTS);
});
